// Package temporal is the node's one workflow engine (ADR-0026 point 5): the Temporal server
// runs inside the node's process against the node's PostgreSQL (DIW-949 decided: inside, on a
// personal installation), and a worker runs the registered definitions and steps. It is the
// only package that imports Temporal.
package temporal

import (
	"context"
	"fmt"
	"net"
	"strconv"
	"strings"
	"sync"
	"time"

	"go.temporal.io/server/common/cluster"
	"go.temporal.io/server/common/config"
	"go.temporal.io/server/common/dynamicconfig"
	"go.temporal.io/server/common/log"
	"go.temporal.io/server/common/membership/static"
	_ "go.temporal.io/server/common/persistence/sql/sqlplugin/postgresql" // the postgres12 plugin
	"go.temporal.io/server/common/primitives"
	temporalserver "go.temporal.io/server/temporal"
	"go.temporal.io/server/tools/common/schema"
	sqltool "go.temporal.io/server/tools/sql"
)

const host = "127.0.0.1"

// PostgreSQL is where the engine keeps its history: two databases in the node's cluster.
type PostgreSQL struct {
	Host, User, Password string
	Port                 int
	// Default and Visibility are the names of the engine's two databases.
	Default, Visibility string
}

// Ports are the gRPC ports of the server's four services, on 127.0.0.1. They must stay the same
// for a given pair of databases (the cluster's address is recorded there). The frontend serves
// no HTTP port: the node's SDK client and Temporal's system worker use gRPC only.
type Ports struct{ Frontend, History, Matching, Worker int }

// FreePorts picks four free ports on 127.0.0.1 and keeps them reserved until release is called.
// Call release immediately before the process that will bind them (after any slow setup such as
// schema prep); otherwise another process can take the ports and Temporal aborts with Fatal
// (DIW-975 CI: "bind: address already in use").
func FreePorts(ctx context.Context) (Ports, func(), error) {
	var lc net.ListenConfig
	var ports [4]int
	lns := make([]net.Listener, 0, 4)
	for i := range ports {
		ln, err := lc.Listen(ctx, "tcp", net.JoinHostPort(host, "0"))
		if err != nil {
			for _, open := range lns {
				_ = open.Close()
			}
			return Ports{}, nil, err
		}
		lns = append(lns, ln)
		ports[i] = ln.Addr().(*net.TCPAddr).Port
	}
	var once sync.Once
	release := func() {
		once.Do(func() {
			for _, ln := range lns {
				_ = ln.Close()
			}
		})
	}
	return Ports{Frontend: ports[0], History: ports[1], Matching: ports[2], Worker: ports[3]}, release, nil
}

func sqlConfig(pg PostgreSQL, database string) *config.SQL {
	return &config.SQL{
		PluginName:      "postgres12",
		DatabaseName:    database,
		ConnectAddr:     net.JoinHostPort(pg.Host, strconv.Itoa(pg.Port)),
		ConnectProtocol: "tcp",
		User:            pg.User,
		Password:        pg.Password,
		// One machine: few connections and few idle ones (each is a PostgreSQL process; DIW-949).
		MaxConns:        10,
		MaxIdleConns:    2,
		MaxConnLifetime: time.Hour,
	}
}

// prepareSchema creates the two databases and applies Temporal's schema, which the server module
// embeds; it does nothing that is already done, so it runs on every start.
func prepareSchema(pg PostgreSQL, logger log.Logger) error {
	for _, db := range []struct{ name, schemaName string }{
		{pg.Default, "postgresql/v12/temporal"},
		{pg.Visibility, "postgresql/v12/visibility"},
	} {
		// DoCreateDatabase overwrites the config's DatabaseName with the default database's name
		// (found in DIW-949), so it gets its own copy.
		if err := sqltool.DoCreateDatabase(sqlConfig(pg, db.name), "postgres", logger); err != nil && !alreadyExists(err) {
			return fmt.Errorf("temporal: create database %s: %w", db.name, err)
		}
		conn, err := sqltool.NewConnection(sqlConfig(pg, db.name), logger)
		if err != nil {
			return fmt.Errorf("temporal: connect to %s: %w", db.name, err)
		}
		if _, err := conn.ReadSchemaVersion(); err != nil {
			if err := schema.NewSetupSchemaTask(conn, &schema.SetupConfig{InitialVersion: "0.0"}, logger).Run(); err != nil {
				conn.Close()
				return fmt.Errorf("temporal: set up schema of %s: %w", db.name, err)
			}
		}
		err = schema.NewUpdateSchemaTask(conn, &schema.UpdateConfig{DBName: db.name, SchemaName: db.schemaName}, logger).Run()
		conn.Close()
		if err != nil {
			return fmt.Errorf("temporal: update schema of %s: %w", db.name, err)
		}
	}
	return nil
}

// alreadyExists is PostgreSQL's duplicate_database (42P04), from a node that restarts.
func alreadyExists(err error) bool {
	return strings.Contains(err.Error(), "already exists") || strings.Contains(err.Error(), "42P04")
}

// service is a service on 127.0.0.1, gRPC only (HTTPPort 0: no HTTP listener).
func service(port int) config.Service {
	var s config.Service
	s.RPC.GRPCPort = port
	s.RPC.BindOnIP = host
	return s
}

func serverConfig(pg PostgreSQL, p Ports, k *keys) *config.Config {
	var c config.Config
	c.Global.TLS = k.serverTLS()
	c.Global.Membership.MaxJoinDuration = 30 * time.Second
	c.Global.Membership.BroadcastAddress = host
	c.Persistence.DefaultStore = "default"
	c.Persistence.VisibilityStore = "visibility"
	c.Persistence.NumHistoryShards = 4
	c.Persistence.DataStores = map[string]config.DataStore{
		"default":    {SQL: sqlConfig(pg, pg.Default)},
		"visibility": {SQL: sqlConfig(pg, pg.Visibility)},
	}
	frontend := net.JoinHostPort(host, strconv.Itoa(p.Frontend))
	c.ClusterMetadata = &cluster.Config{
		FailoverVersionIncrement: 10,
		MasterClusterName:        "active",
		CurrentClusterName:       "active",
		ClusterInformation: map[string]cluster.ClusterInformation{
			"active": {Enabled: true, InitialFailoverVersion: 1, RPCAddress: frontend},
		},
	}
	c.DCRedirectionPolicy.Policy = "noop"
	c.Services = map[string]config.Service{
		"frontend": service(p.Frontend),
		"history":  service(p.History),
		"matching": service(p.Matching),
		"worker":   service(p.Worker),
	}
	c.Archival.History.State = "disabled"
	c.Archival.Visibility.State = "disabled"
	c.NamespaceDefaults.Archival.History.State = "disabled"
	c.NamespaceDefaults.Archival.Visibility.State = "disabled"
	c.PublicClient.HostPort = frontend
	return &c
}

// startServer prepares the schema and starts every Temporal service in this process, each
// requiring a certificate from k on its port.
func startServer(pg PostgreSQL, p Ports, releasePorts func(), k *keys) (temporalserver.Server, error) {
	logger := log.NewZapLogger(log.BuildZapLogger(log.Config{Level: "error", Format: "json"}))
	if err := prepareSchema(pg, logger); err != nil {
		return nil, err
	}
	// Free the reserved ports only now: prepareSchema can take seconds (DIW-975).
	if releasePorts != nil {
		releasePorts()
	}
	hosts := func(port int) static.Hosts {
		return static.SingleLocalHost(net.JoinHostPort(host, strconv.Itoa(port)))
	}
	server, err := temporalserver.NewServer(
		temporalserver.WithConfig(serverConfig(pg, p, k)),
		temporalserver.ForServices(temporalserver.DefaultServices),
		temporalserver.WithStaticHosts(map[primitives.ServiceName]static.Hosts{
			primitives.FrontendService: hosts(p.Frontend),
			primitives.HistoryService:  hosts(p.History),
			primitives.MatchingService: hosts(p.Matching),
			primitives.WorkerService:   hosts(p.Worker),
		}),
		temporalserver.WithLogger(logger),
		temporalserver.WithDynamicConfigClient(dynamicconfig.StaticClient{}),
	)
	if err != nil {
		return nil, fmt.Errorf("temporal: %w", err)
	}
	if err := server.Start(); err != nil {
		return nil, fmt.Errorf("temporal: start: %w", err)
	}
	return server, nil
}
