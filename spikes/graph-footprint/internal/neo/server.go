package neo

import (
	"bufio"
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"math"
	"net"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"github.com/neo4j/neo4j-go-driver/v6/neo4j"
	"github.com/shirou/gopsutil/v4/process"
)

// Limits are the memory settings the node gives Neo4j.
type Limits struct {
	Heap, PageCache, TxTotal string // e.g. "512m"; TxTotal caps all transactions together
	// NoPreTouch drops Neo4j's default -XX:+AlwaysPreTouch, so the heap is not all committed at
	// start.
	NoPreTouch bool
}

// Server is one Neo4j installation with its own data folder.
type Server struct {
	Home, JavaHome, Dir string // Dir holds conf/, data/, logs/, run/ and the password
	Port                int
	password            string
	cmd                 *exec.Cmd
	exited              chan error
	lastExit            error // how the last process ended
	wrapped             bool  // started under a wrapper (sudo systemd-run): signal its children
}

// New prepares a server in dir: its configuration with limits, and a password set once.
func New(ctx context.Context, home, javaHome, dir string, limits Limits) (*Server, error) {
	s := &Server{Home: home, JavaHome: javaHome, Dir: dir}
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return nil, err
	}
	root, err := os.OpenRoot(dir)
	if err != nil {
		return nil, err
	}
	defer func() { _ = root.Close() }()
	for _, sub := range []string{"conf", "data", "logs", "run", "import"} {
		if err := root.MkdirAll(sub, 0o700); err != nil {
			return nil, err
		}
	}
	if s.password, err = password(root); err != nil {
		return nil, err
	}
	if s.Port, err = port(ctx, root); err != nil {
		return nil, err
	}
	if err := s.configure(root, limits); err != nil {
		return nil, err
	}
	if _, err := root.Stat("data/dbms/auth.ini"); errors.Is(err, os.ErrNotExist) {
		// neo4j-admin takes the password as an argument, so it is visible in the process list
		// while this short command runs; the product should use a channel that is not.
		if out, err := s.admin("dbms", "set-initial-password", s.password); err != nil {
			return nil, fmt.Errorf("neo: set-initial-password: %w: %s", err, out)
		}
	}
	return s, nil
}

// password reads the server's password, making one the first time.
func password(root *os.Root) (string, error) {
	if raw, err := root.ReadFile("password"); err == nil {
		return strings.TrimSpace(string(raw)), nil
	}
	key := make([]byte, 18)
	if _, err := rand.Read(key); err != nil {
		return "", err
	}
	secret := hex.EncodeToString(key)
	return secret, root.WriteFile("password", []byte(secret), 0o600)
}

// port reads the server's Bolt port, choosing a free one on 127.0.0.1 the first time.
func port(ctx context.Context, root *os.Root) (int, error) {
	if raw, err := root.ReadFile("port"); err == nil {
		return strconv.Atoi(strings.TrimSpace(string(raw)))
	}
	var lc net.ListenConfig
	ln, err := lc.Listen(ctx, "tcp", "127.0.0.1:0")
	if err != nil {
		return 0, err
	}
	p := ln.Addr().(*net.TCPAddr).Port
	if err := ln.Close(); err != nil {
		return 0, err
	}
	return p, root.WriteFile("port", []byte(strconv.Itoa(p)), 0o600)
}

// configure writes conf/neo4j.conf: Neo4j's own defaults with the browser interface and HTTP
// off, Bolt on 127.0.0.1 only, usage reports off, and the limits.
func (s *Server) configure(root *os.Root, l Limits) error {
	home, err := os.OpenRoot(s.Home)
	if err != nil {
		return err
	}
	defer func() { _ = home.Close() }()
	defaults, err := home.ReadFile("conf/neo4j.conf")
	if err != nil {
		return err
	}
	var b strings.Builder
	sc := bufio.NewScanner(strings.NewReader(string(defaults)))
	for sc.Scan() {
		line := strings.TrimSpace(sc.Text())
		if line == "" || strings.HasPrefix(line, "#") || strings.HasPrefix(line, "server.http.enabled=") ||
			strings.HasPrefix(line, "server.directories.import=") {
			continue
		}
		if l.NoPreTouch && line == "server.jvm.additional=-XX:+AlwaysPreTouch" {
			continue
		}
		b.WriteString(line + "\n")
	}
	dir := filepath.ToSlash(s.Dir)
	fmt.Fprintf(&b, `# Written by the node.
server.http.enabled=false
server.default_listen_address=127.0.0.1
server.bolt.listen_address=127.0.0.1:%d
server.directories.data=%s/data
server.directories.logs=%s/logs
server.directories.run=%s/run
server.directories.import=%s/import
dbms.usage_report.enabled=false
server.memory.heap.initial_size=%s
server.memory.heap.max_size=%s
server.memory.pagecache.size=%s
dbms.memory.transaction.total.max=%s
`, s.Port, dir, dir, dir, dir, l.Heap, l.Heap, l.PageCache, l.TxTotal)
	for _, name := range []string{"server-logs.xml", "user-logs.xml"} {
		raw, err := home.ReadFile("conf/" + name)
		if err != nil {
			return err
		}
		if err := root.WriteFile("conf/"+name, raw, 0o600); err != nil {
			return err
		}
	}
	return root.WriteFile("conf/neo4j.conf", []byte(b.String()), 0o600)
}

func (s *Server) env() []string {
	return append(os.Environ(),
		"JAVA_HOME="+s.JavaHome, "NEO4J_HOME="+s.Home, "NEO4J_CONF="+filepath.Join(s.Dir, "conf"))
}

func (s *Server) admin(args ...string) ([]byte, error) {
	cmd, err := program(filepath.Join(s.Home, "bin", "neo4j-admin"), args)
	if err != nil {
		return nil, err
	}
	cmd.Env = s.env()
	return cmd.CombinedOutput()
}

// program is the command for an executable: a program shipped in the installation, given by
// absolute path, or one found on PATH (the system's wrappers, such as systemd-run). It refuses
// anything else, so a command never comes from text the node did not choose.
func program(name string, args []string) (*exec.Cmd, error) {
	resolved := name
	if !filepath.IsAbs(name) {
		found, err := exec.LookPath(name)
		if err != nil {
			return nil, err
		}
		resolved = found
	}
	info, err := os.Stat(resolved)
	if err != nil {
		return nil, err
	}
	if !info.Mode().IsRegular() {
		return nil, fmt.Errorf("neo: %s is not a program", resolved)
	}
	return &exec.Cmd{Path: resolved, Args: append([]string{resolved}, args...)}, nil
}

// Start runs the server in the foreground as the node's child, wrapped by wrap (for example a
// memory limit from the system), and returns once Bolt answers a query.
func (s *Server) Start(ctx context.Context, wrap []string) (time.Duration, error) {
	started := time.Now()
	s.wrapped = len(wrap) > 0
	args := append(append([]string{}, wrap...), filepath.Join(s.Home, "bin", "neo4j"), "console")
	cmd, err := program(args[0], args[1:]) // not tied to ctx: the node stops it with Stop
	if err != nil {
		return 0, err
	}
	cmd.Env = s.env()
	logFile, err := os.OpenFile(s.consoleLog(), os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0o600)
	if err != nil {
		return 0, err
	}
	cmd.Stdout, cmd.Stderr = logFile, logFile
	if err := cmd.Start(); err != nil {
		_ = logFile.Close()
		return 0, err
	}
	s.cmd = cmd
	s.exited = make(chan error, 1)
	go func() {
		s.exited <- cmd.Wait()
		_ = logFile.Close()
	}()
	for {
		if err := s.Ping(ctx); err == nil {
			return time.Since(started), nil
		}
		select {
		case err := <-s.exited:
			s.exited <- err
			return 0, fmt.Errorf("neo: exited during start: %w: %s", err, s.ConsoleTail(1500))
		case <-ctx.Done():
			return 0, ctx.Err()
		case <-time.After(100 * time.Millisecond):
		}
	}
}

// PID is the server process (the wrapper's, when wrapped), as gopsutil numbers processes.
func (s *Server) PID() int32 {
	pid := s.cmd.Process.Pid
	if pid < 0 || pid > math.MaxInt32 {
		return 0
	}
	return int32(pid)
}

// Exited is closed with the process's exit error when it stops by itself.
func (s *Server) Exited() <-chan error { return s.exited }

// Stop asks the server to shut down (SIGTERM) and waits.
func (s *Server) Stop(timeout time.Duration) (time.Duration, error) {
	if s.cmd == nil {
		return 0, nil
	}
	started := time.Now()
	s.signal(false)
	select {
	case s.lastExit = <-s.exited:
	case <-time.After(timeout):
		s.signal(true)
		select {
		case s.lastExit = <-s.exited:
		case <-time.After(30 * time.Second):
			return time.Since(started), errors.New("neo: did not stop, even when killed")
		}
		return time.Since(started), errors.New("neo: did not stop in time; killed")
	}
	s.cmd = nil
	return time.Since(started), nil
}

// Driver opens a Bolt driver to the server.
func (s *Server) Driver() (neo4j.Driver, error) {
	return neo4j.NewDriver("bolt://127.0.0.1:"+strconv.Itoa(s.Port), neo4j.BasicAuth("neo4j", s.password, ""))
}

// Ping runs one query.
func (s *Server) Ping(ctx context.Context) error {
	d, err := s.Driver()
	if err != nil {
		return err
	}
	defer func() { _ = d.Close(ctx) }()
	_, err = neo4j.ExecuteQuery(ctx, d, "RETURN 1", nil, neo4j.EagerResultTransformer)
	return err
}

// DiskBytes is the size of the data folder.
func (s *Server) DiskBytes() int64 { return du(filepath.Join(s.Dir, "data")) }

// InstallBytes is the size of the Neo4j and Java folders.
func InstallBytes(home, javaHome string) (int64, int64) { return du(home), du(javaHome) }

func du(root string) int64 {
	var total int64
	_ = filepath.WalkDir(root, func(_ string, d os.DirEntry, err error) error {
		if err == nil && !d.IsDir() {
			if info, err := d.Info(); err == nil {
				total += info.Size()
			}
		}
		return nil
	})
	return total
}

// ConsoleTail is the end of the server's console output, to say why it stopped.
func (s *Server) ConsoleTail(n int) string {
	raw, err := os.ReadFile(s.consoleLog())
	if err != nil {
		return ""
	}
	if len(raw) > n {
		raw = raw[len(raw)-n:]
	}
	return string(raw)
}

func (s *Server) consoleLog() string { return filepath.Join(s.Dir, "logs", "console.log") }

// signal asks the server to stop (or kills it). Under a wrapper such as `sudo systemd-run` the
// direct child is root's and refuses our signals, so every process below it that runs as this
// user (Neo4j's launcher and server) is signalled instead.
func (s *Server) signal(kill bool) {
	send := func(p *os.Process) {
		if kill {
			_ = p.Kill()
		} else {
			_ = terminate(p)
		}
	}
	if !s.wrapped {
		send(s.cmd.Process)
		return
	}
	for _, pid := range descendants(s.PID()) {
		if p, err := os.FindProcess(int(pid)); err == nil {
			send(p)
		}
	}
}

// descendants lists every process below pid.
func descendants(pid int32) []int32 {
	root, err := process.NewProcess(pid)
	if err != nil {
		return nil
	}
	var out []int32
	var walk func(p *process.Process)
	walk = func(p *process.Process) {
		children, _ := p.Children()
		for _, c := range children {
			out = append(out, c.Pid)
			walk(c)
		}
	}
	walk(root)
	return out
}
