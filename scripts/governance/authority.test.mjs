import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";

// Executable conformance fixtures for the target contracts. They exercise real SQLite
// transactions, not a production service, a provider or a distributed deployment.
function database(t) {
  const dir = mkdtempSync(join(tmpdir(), "diwan-authority-"));
  const connections = [];
  t.after(() => {
    for (const db of connections) if (db.isOpen) db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  return () => {
    const db = new DatabaseSync(join(dir, "authority.db"), { timeout: 0 });
    connections.push(db);
    db.exec("PRAGMA journal_mode = WAL");
    return db;
  };
}

// Force overlap without relying on the OS scheduler. A lock failure alone is insufficient.
// Retry the losing statement after COMMIT and verify the durable fence rejects it.
function contend(writer, commit, rival) {
  writer.exec("BEGIN IMMEDIATE");
  assert.equal(commit().changes, 1);
  assert.throws(rival, { errcode: 5 }); // SQLITE_BUSY
  writer.exec("COMMIT");
  assert.equal(rival().changes, 0);
}

test("one task edit at revision N commits one journal entry and one outbox record", (t) => {
  const open = database(t);
  const a = open();
  const b = open();
  a.exec(`
    CREATE TABLE task (id INTEGER PRIMARY KEY, revision INTEGER, title TEXT);
    CREATE TABLE journal (task INTEGER, revision INTEGER);
    CREATE TABLE outbox (task INTEGER, revision INTEGER);
    INSERT INTO task VALUES (1, 7, 'draft');
    CREATE TRIGGER edited AFTER UPDATE ON task BEGIN
      INSERT INTO journal VALUES (new.id, new.revision);
      INSERT INTO outbox VALUES (new.id, new.revision);
    END;
  `);
  const edit = "UPDATE task SET title=?, revision=revision+1 WHERE id=1 AND revision=?";
  const observed = b.prepare("SELECT revision FROM task WHERE id=1").get().revision;
  contend(
    a,
    () => a.prepare(edit).run("accepted", observed),
    () => b.prepare(edit).run("stale", observed),
  );
  assert.equal(b.prepare("SELECT title FROM task").get().title, "accepted");
  for (const table of ["task", "journal", "outbox"]) {
    assert.deepEqual(
      b
        .prepare("SELECT revision FROM " + table)
        .all()
        .map((row) => row.revision),
      [8],
    );
  }
});

test("renewed scheduler epoch fences a late runtime settlement and checkpoint", (t) => {
  const open = database(t);
  const scheduler = open();
  const runtime = open();
  scheduler.exec(`
    CREATE TABLE lease (task INTEGER PRIMARY KEY, epoch INTEGER);
    CREATE TABLE attempt (task INTEGER, epoch INTEGER, checkpoint TEXT, PRIMARY KEY(task,epoch));
    INSERT INTO lease VALUES (1,7);
    INSERT INTO attempt VALUES (1,7,NULL);
  `);
  const settle = runtime.prepare(`UPDATE attempt SET checkpoint=? WHERE task=1 AND epoch=?
    AND checkpoint IS NULL AND epoch=(SELECT epoch FROM lease WHERE task=1)`);
  contend(
    scheduler,
    () => scheduler.prepare("UPDATE lease SET epoch=8 WHERE task=1 AND epoch=7").run(),
    () => settle.run("late", 7),
  );
  const create = runtime.prepare(
    "INSERT INTO attempt SELECT task,epoch,NULL FROM lease WHERE task=1 AND epoch=?",
  );
  assert.equal(create.run(7).changes, 0);
  assert.equal(create.run(8).changes, 1);
  assert.equal(settle.run("current", 8).changes, 1);
  assert.equal(
    runtime.prepare("SELECT checkpoint FROM attempt WHERE epoch=7").get().checkpoint,
    null,
  );
});

test("different workflows contend for the same protected deployment target", (t) => {
  const open = database(t);
  const a = open();
  const b = open();
  a.exec(`CREATE TABLE deployment (
    tenant TEXT, environment TEXT, target TEXT, workflow TEXT,
    PRIMARY KEY(tenant,environment,target)
  ) STRICT`);
  const claim = "INSERT INTO deployment VALUES ('tenant','production',?,?) ON CONFLICT DO NOTHING";
  contend(
    a,
    () => a.prepare(claim).run("route", "release"),
    () => b.prepare(claim).run("route", "rollback"),
  );
  assert.equal(b.prepare(claim).run("unrelated", "rollback").changes, 1);
  assert.equal(
    b.prepare("SELECT workflow FROM deployment WHERE target='route'").get().workflow,
    "release",
  );
});

test("operation identity excludes day partitions and rejects a changed replay", (t) => {
  const open = database(t);
  const first = open();
  first.exec(`CREATE TABLE operations (
    tenant TEXT, project TEXT, operation TEXT, payload TEXT NOT NULL, day TEXT,
    PRIMARY KEY (tenant, project, operation)
  ) STRICT;
  CREATE TRIGGER guard_payload BEFORE INSERT ON operations WHEN EXISTS (
    SELECT 1 FROM operations WHERE tenant=new.tenant AND project=new.project
      AND operation=new.operation AND payload<>new.payload
  ) BEGIN SELECT RAISE(ABORT, 'conflicting replay'); END;`);
  const submit = "INSERT INTO operations VALUES ('tenant',?,'op',?,?) ON CONFLICT DO NOTHING";
  assert.equal(first.prepare(submit).run("project", "start", "2026-12-31").changes, 1);
  first.close();
  const retry = open().prepare(submit);
  assert.equal(retry.run("project", "start", "2027-01-01").changes, 0);
  assert.throws(() => retry.run("project", "delete", "2027-01-01"), /conflicting replay/);
  assert.equal(retry.run("other", "start", "2027-01-01").changes, 1);
});

test("billing identity survives midnight and restart, with attribution and signed corrections", (t) => {
  const open = database(t);
  let db = open();
  db.exec(`CREATE TABLE ledger (
    tenant TEXT, provider TEXT, account TEXT, line TEXT, adjustment TEXT,
    operation TEXT NOT NULL, attempt TEXT NOT NULL, cents INTEGER NOT NULL, day TEXT,
    PRIMARY KEY (tenant,provider,account,line,adjustment)
  ) STRICT`);
  function post(day, account, operation, attempt, cents, adjustment = "original") {
    const identity = ["tenant", "provider", account, "42"];
    const lookup = db.prepare(`SELECT operation, attempt, cents FROM ledger
      WHERE tenant=? AND provider=? AND account=? AND line=? AND adjustment=?`);
    if (adjustment !== "original") {
      const original = lookup.get(...identity, "original");
      if (original?.operation !== operation || original.attempt !== attempt) return "quarantine";
    }
    const result = db
      .prepare("INSERT INTO ledger VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT DO NOTHING")
      .run(...identity, adjustment, operation, attempt, cents, day);
    if (result.changes) return "posted";
    const prior = lookup.get(...identity, adjustment);
    return prior.operation === operation && prior.attempt === attempt && prior.cents === cents
      ? "replay"
      : "quarantine";
  }
  const first = "2026-12-31";
  const next = "2027-01-01";
  assert.equal(post(first, "a", "op", "attempt-1", 700), "posted");
  assert.equal(post(first, "b", "op", "attempt-2", 800), "posted");
  db.close();
  db = open();
  assert.equal(post(next, "a", "op", "attempt-1", 700), "replay");
  assert.equal(post(next, "a", "other", "attempt-1", 700), "quarantine");
  assert.equal(post(next, "a", "op", "attempt-2", 700), "quarantine");
  assert.equal(post(next, "a", "op", "attempt-1", 701), "quarantine");
  assert.equal(post(next, "c", "op", "attempt-1", -50, "credit"), "quarantine");
  assert.equal(post(next, "a", "op", "attempt-1", -50, "credit"), "posted");
  assert.equal(post(next, "a", "op", "attempt-1", -50, "credit"), "replay");
  assert.deepEqual(
    db
      .prepare("SELECT SUM(cents) AS total FROM ledger GROUP BY day ORDER BY day")
      .all()
      .map((row) => row.total),
    [1500, -50],
  );
});
