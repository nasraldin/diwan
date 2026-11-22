// Package projection builds the knowledge graph from the event log: constraints first, then
// the events in batches, one UNWIND query per event type in each batch. Every write is a MERGE,
// so applying the same events twice changes nothing; a rebuild can resume anywhere.
package projection

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/neo4j/neo4j-go-driver/v6/neo4j"

	"spikes/graph-footprint/internal/eventlog"
)

var constraints = []string{
	"CREATE CONSTRAINT task_key IF NOT EXISTS FOR (n:Task) REQUIRE n.key IS UNIQUE",
	"CREATE CONSTRAINT person_key IF NOT EXISTS FOR (n:Person) REQUIRE n.key IS UNIQUE",
	"CREATE CONSTRAINT run_key IF NOT EXISTS FOR (n:Run) REQUIRE n.key IS UNIQUE",
	"CREATE CONSTRAINT file_path IF NOT EXISTS FOR (n:File) REQUIRE n.path IS UNIQUE",
	"CREATE CONSTRAINT commit_sha IF NOT EXISTS FOR (n:Commit) REQUIRE n.sha IS UNIQUE",
	"CREATE CONSTRAINT decision_key IF NOT EXISTS FOR (n:Decision) REQUIRE n.key IS UNIQUE",
	"CREATE CONSTRAINT doc_path IF NOT EXISTS FOR (n:Doc) REQUIRE n.path IS UNIQUE",
}

// writes are the projection of each event type.
var writes = map[string]string{
	"task.created":  "UNWIND $rows AS r MERGE (t:Task {key: r.task}) SET t.title = r.title, t.seq = r.at",
	"task.assigned": "UNWIND $rows AS r MERGE (p:Person {key: r.person}) MERGE (t:Task {key: r.task}) MERGE (p)-[:ASSIGNED]->(t)",
	"task.depends":  "UNWIND $rows AS r MERGE (a:Task {key: r.task}) MERGE (b:Task {key: r.on}) MERGE (a)-[:DEPENDS_ON]->(b)",
	"run.started":   "UNWIND $rows AS r MERGE (x:Run {key: r.run}) SET x.agent = r.agent MERGE (t:Task {key: r.task}) MERGE (x)-[:FOR]->(t)",
	"run.touched":   "UNWIND $rows AS r MERGE (x:Run {key: r.run}) MERGE (f:File {path: r.file}) MERGE (x)-[:TOUCHED]->(f)",
	"commit.made": "UNWIND $rows AS r MERGE (c:Commit {sha: r.commit}) MERGE (x:Run {key: r.run}) MERGE (c)-[:FROM]->(x) " +
		"WITH c, r UNWIND r.files AS path MERGE (f:File {path: path}) MERGE (c)-[:CHANGED]->(f)",
	"decision.recorded": "UNWIND $rows AS r MERGE (d:Decision {key: r.decision}) " +
		"WITH d, r UNWIND r.tasks AS task MERGE (t:Task {key: task}) MERGE (d)-[:GOVERNS]->(t)",
	"doc.linked": "UNWIND $rows AS r MERGE (d:Doc {path: r.doc}) MERGE (f:File {path: r.file}) MERGE (d)-[:DESCRIBES]->(f)",
}

// order applies node-creating types first within a batch.
var order = []string{"task.created", "task.assigned", "task.depends", "run.started", "run.touched", "commit.made", "decision.recorded", "doc.linked"}

// Result is what a rebuild did.
type Result struct {
	Events   int           `json:"events"`
	Batches  int           `json:"batches"`
	Duration time.Duration `json:"durationNs"`
}

// Rebuild applies the whole log in batches of batchSize events.
func Rebuild(ctx context.Context, d neo4j.Driver, log string, batchSize int) (Result, error) {
	started := time.Now()
	if err := ensureConstraints(ctx, d); err != nil {
		return Result{}, err
	}
	var res Result
	batch := map[string][]map[string]any{}
	count := 0
	flush := func() error {
		if count == 0 {
			return nil
		}
		if err := apply(ctx, d, batch); err != nil {
			return err
		}
		res.Batches++
		batch, count = map[string][]map[string]any{}, 0
		return nil
	}
	err := eventlog.Read(log, func(e eventlog.Event) error {
		if _, ok := writes[e.Type]; !ok {
			return fmt.Errorf("unknown event type %q at %d", e.Type, e.Seq)
		}
		batch[e.Type] = append(batch[e.Type], e.Data)
		count++
		res.Events++
		if count >= batchSize {
			return flush()
		}
		return nil
	})
	if err == nil {
		err = flush()
	}
	res.Duration = time.Since(started)
	return res, err
}

// apply writes one batch in one transaction.
func apply(ctx context.Context, d neo4j.Driver, batch map[string][]map[string]any) error {
	session := d.NewSession(ctx, neo4j.SessionConfig{AccessMode: neo4j.AccessModeWrite})
	defer func() { _ = session.Close(ctx) }()
	_, err := session.ExecuteWrite(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		for _, t := range order {
			rows := batch[t]
			if len(rows) == 0 {
				continue
			}
			if _, err := tx.Run(ctx, writes[t], map[string]any{"rows": rows}); err != nil {
				return nil, err
			}
		}
		return nil, nil
	})
	return err
}

// ImpactQuery is a typical read: the tasks whose runs touched the same files as a task's runs.
const ImpactQuery = "MATCH (t:Task {key: $key})<-[:FOR]-(:Run)-[:TOUCHED]->(f:File)<-[:TOUCHED]-(:Run)-[:FOR]->(other:Task) " +
	"WHERE other <> t RETURN other.key AS task, count(DISTINCT f) AS shared ORDER BY shared DESC LIMIT 10"

// Counts returns the number of nodes and relationships.
func Counts(ctx context.Context, d neo4j.Driver) (nodes, rels int64, err error) {
	r, err := neo4j.ExecuteQuery(ctx, d,
		"CALL () { MATCH (n) RETURN count(n) AS n } CALL () { MATCH ()-[r]->() RETURN count(r) AS r } RETURN n, r",
		nil, neo4j.EagerResultTransformer)
	if err != nil {
		return 0, 0, err
	}
	n, _ := r.Records[0].Get("n")
	m, _ := r.Records[0].Get("r")
	return n.(int64), m.(int64), nil
}

// ensureConstraints creates every constraint. A server stopped while it was building a
// constraint's index can leave the index without the constraint (measured in DIW-951: killed by
// the system during the first rebuild); "IF NOT EXISTS" does not cover an index of the same
// name, so that index is dropped and the constraint created again.
func ensureConstraints(ctx context.Context, d neo4j.Driver) error {
	for _, c := range constraints {
		_, err := neo4j.ExecuteQuery(ctx, d, c, nil, neo4j.EagerResultTransformer)
		var ne *neo4j.Neo4jError
		if errors.As(err, &ne) && ne.Code == "Neo.ClientError.Schema.IndexWithNameAlreadyExists" {
			name := strings.Fields(c)[2] // CREATE CONSTRAINT <name> IF NOT EXISTS …
			if _, err = neo4j.ExecuteQuery(ctx, d, "DROP INDEX "+name+" IF EXISTS", nil, neo4j.EagerResultTransformer); err == nil {
				_, err = neo4j.ExecuteQuery(ctx, d, c, nil, neo4j.EagerResultTransformer)
			}
		}
		if err != nil {
			return err
		}
	}
	return nil
}
