//go:build !windows

package supervisor

import (
	"errors"
	"os"
	"path/filepath"
	"testing"
)

// An interrupted or damaged installation can leave a dangling link. It looks
// absent to Stat, but creating the private staging directory must fail closed.
func TestPostgresRefusesAnObstructedStagingPathAndRecovers(t *testing.T) {
	root := t.TempDir()
	s := NewServices(root, testLogger(t), testBin(t))
	cleanup(t, s)
	if err := s.Layout.Prepare(); err != nil {
		t.Fatal(err)
	}
	target := filepath.Join(t.TempDir(), "outside")
	staging := s.Postgres.building()
	if err := os.Symlink(target, staging); err != nil {
		t.Fatal(err)
	}
	st := s.Supervisor.Start()
	if st.Phase != PhaseFailed || st.Error == nil || st.Error.Code != CodeDataDirUnwritable || st.Error.Service != "postgres" {
		t.Fatalf("expected a PostgreSQL data directory failure, got %+v", st)
	}
	if got, err := os.Readlink(staging); err != nil || got != target {
		t.Fatalf("staging link changed: %q, %v", got, err)
	}
	for _, path := range []string{target, s.Postgres.readyMarker(), filepath.Join(s.Layout.LogsDir, "initdb.log")} {
		if _, err := os.Lstat(path); !errors.Is(err, os.ErrNotExist) {
			t.Fatalf("expected %s to remain absent, got %v", path, err)
		}
	}
	s.Supervisor.Stop()
	if err := os.Remove(staging); err != nil {
		t.Fatal(err)
	}
	recovered := startServices(t, root)
	cleanup(t, recovered)
	if got := queryOne(t, recovered.Postgres.DSN(Database), "SELECT current_database()"); got != Database {
		t.Fatalf("unexpected database %q", got)
	}
}
