// Package engine runs the Temporal server as a library against the node's PostgreSQL: it
// creates the two databases, applies Temporal's own schema (embedded in the server module),
// and starts every service in this process, bound to 127.0.0.1. The same code runs inside the
// node (embedded) and as the separate program cmd/temporald (for the comparison).
package engine

import (
	"fmt"
	"net"
	"strconv"
	"strings"
	"time"

	"go.temporal.io/server/common/cluster"
	"go.temporal.io/server/common/config"
	"go.temporal.io/server/common/dynamicconfig"
	"go.temporal.io/server/common/log"
	"go.temporal.io/server/common/membership/static"
	_ "go.temporal.io/server/common/persistence/sql/sqlplugin/postgresql" // the postgres12 plugin
	"go.temporal.io/server/common/primitives"
	"go.temporal.io/server/temporal"
	"go.temporal.io/server/tools/common/schema"
	sqltool "go.temporal.io/server/tools/sql"

	"spikes/node-temporal/internal/tconf"
)

// Options and Ports are tconf's; the aliases keep this package's callers short.
type (
	Options = tconf.Options
	Ports   = tconf.Ports
)

const host = "127.0.0.1"

func sqlConfig(o Options, database string) *config.SQL {
	return &config.SQL{
		PluginName:      "postgres12",
		DatabaseName:    database,
		ConnectAddr:     net.JoinHostPort(host, strconv.Itoa(o.PGPort)),
		ConnectProtocol: "tcp",
		User:            "appnode",
		Password:        o.Password,
		// A personal installation: few connections, few idle ones (each is a PostgreSQL process).
		MaxConns:        10,
		MaxIdleConns:    2,
		MaxConnLifetime: time.Hour,
	}
}

// PrepareSchema creates the databases and applies Temporal's schema; it does nothing that is
// already done, so it runs on every start.
func PrepareSchema(o Options, logger log.Logger) error {
	for _, db := range []struct{ name, schemaName string }{
		{"temporal", "postgresql/v12/temporal"},
		{"temporal_visibility", "postgresql/v12/visibility"},
	} {
		cfg := sqlConfig(o, db.name)
		// DoCreateDatabase overwrites the config's DatabaseName with the default database's
		// name, so it gets its own copy.
		if err := sqltool.DoCreateDatabase(sqlConfig(o, db.name), "postgres", logger); err != nil && !isAlreadyExists(err) {
			return fmt.Errorf("create database %s: %w", db.name, err)
		}
		conn, err := sqltool.NewConnection(cfg, logger)
		if err != nil {
			return fmt.Errorf("connect to %s: %w", db.name, err)
		}
		if _, err := conn.ReadSchemaVersion(); err != nil {
			setup := schema.NewSetupSchemaTask(conn, &schema.SetupConfig{InitialVersion: "0.0"}, logger)
			if err := setup.Run(); err != nil {
				conn.Close()
				return fmt.Errorf("set up schema of %s: %w", db.name, err)
			}
		}
		update := schema.NewUpdateSchemaTask(conn, &schema.UpdateConfig{DBName: db.name, SchemaName: db.schemaName}, logger)
		err = update.Run()
		conn.Close()
		if err != nil {
			return fmt.Errorf("update schema of %s: %w", db.name, err)
		}
	}
	return nil
}

// isAlreadyExists is PostgreSQL's duplicate_database (42P04), from a node that restarts.
func isAlreadyExists(err error) bool {
	return err != nil && (strings.Contains(err.Error(), "already exists") || strings.Contains(err.Error(), "42P04"))
}

func service(port int, httpPort int) config.Service {
	var s config.Service
	s.RPC.GRPCPort = port
	s.RPC.BindOnIP = host
	s.RPC.HTTPPort = httpPort
	return s
}

func serverConfig(o Options) *config.Config {
	var c config.Config
	c.Global.Membership.MaxJoinDuration = 30 * time.Second
	c.Global.Membership.BroadcastAddress = host
	c.Persistence.DefaultStore = "default"
	c.Persistence.VisibilityStore = "visibility"
	c.Persistence.NumHistoryShards = 4
	c.Persistence.DataStores = map[string]config.DataStore{
		"default":    {SQL: sqlConfig(o, "temporal")},
		"visibility": {SQL: sqlConfig(o, "temporal_visibility")},
	}
	frontend := net.JoinHostPort(host, strconv.Itoa(o.Ports.Frontend))
	c.ClusterMetadata = &cluster.Config{
		FailoverVersionIncrement: 10,
		MasterClusterName:        "active",
		CurrentClusterName:       "active",
		ClusterInformation: map[string]cluster.ClusterInformation{
			"active": {
				Enabled:                true,
				InitialFailoverVersion: 1,
				RPCAddress:             frontend,
				HTTPAddress:            net.JoinHostPort(host, strconv.Itoa(o.Ports.FrontendHTTP)),
			},
		},
	}
	c.DCRedirectionPolicy.Policy = "noop"
	c.Services = map[string]config.Service{
		"frontend": service(o.Ports.Frontend, o.Ports.FrontendHTTP),
		"history":  service(o.Ports.History, 0),
		"matching": service(o.Ports.Matching, 0),
		"worker":   service(o.Ports.Worker, 0),
	}
	c.Archival.History.State = "disabled"
	c.Archival.Visibility.State = "disabled"
	c.NamespaceDefaults.Archival.History.State = "disabled"
	c.NamespaceDefaults.Archival.Visibility.State = "disabled"
	c.PublicClient.HostPort = frontend
	return &c
}

// Start prepares the schema and starts the server in this process. It is a tconf.Embed.
func Start(o Options) (tconf.Server, error) {
	logger := newLogger(o.Logger)
	if err := PrepareSchema(o, logger); err != nil {
		return nil, err
	}
	hosts := func(port int) static.Hosts { return static.SingleLocalHost(net.JoinHostPort(host, strconv.Itoa(port))) }
	server, err := temporal.NewServer(
		temporal.WithConfig(serverConfig(o)),
		temporal.ForServices(temporal.DefaultServices),
		temporal.WithStaticHosts(map[primitives.ServiceName]static.Hosts{
			primitives.FrontendService: hosts(o.Ports.Frontend),
			primitives.HistoryService:  hosts(o.Ports.History),
			primitives.MatchingService: hosts(o.Ports.Matching),
			primitives.WorkerService:   hosts(o.Ports.Worker),
		}),
		temporal.WithLogger(logger),
		temporal.WithDynamicConfigClient(dynamicconfig.StaticClient{}),
	)
	if err != nil {
		return nil, err
	}
	if err := server.Start(); err != nil {
		return nil, err
	}
	return server, nil
}
