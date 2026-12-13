// Command footprint runs the DIW-951 measurements on the machine it runs on and prints a JSON
// report. For each memory profile and each event-log size: start time, memory at idle, a
// rebuild of the graph from the log (time, peak memory, disk), query latency, and the time
// from a stopped server to its first answered query (start on demand). Then the behaviour at
// the limits: one transaction larger than the transaction memory, a read larger than it, and
// (Linux) the operating system's memory limit below what Neo4j needs.
package main

import (
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"math"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"runtime"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/neo4j/neo4j-go-driver/v6/neo4j"
	"github.com/shirou/gopsutil/v4/host"
	"github.com/shirou/gopsutil/v4/mem"

	"spikes/graph-footprint/internal/eventlog"
	"spikes/graph-footprint/internal/measure"
	"spikes/graph-footprint/internal/neo"
	"spikes/graph-footprint/internal/projection"
)

const readPastTransactionMemory = "one read that collects more than the transaction memory"

var profileName = regexp.MustCompile(`^[[:alnum:]][[:alnum:]_.-]*$`)
var memorySize = regexp.MustCompile(`^[0-9]+(?i:[kmgtpe](?:i?b)?|b)?$`)

type profile struct {
	Name   string     `json:"name"`
	Limits neo.Limits `json:"limits"`
}

type sizeRun struct {
	Events           int     `json:"events"`
	LogBytes         int64   `json:"logBytes"`
	Nodes            int64   `json:"nodes"`
	Relationships    int64   `json:"relationships"`
	RebuildSeconds   float64 `json:"rebuildSeconds"`
	EventsPerSecond  float64 `json:"eventsPerSecond"`
	RebuildRSSPeak   uint64  `json:"rebuildRssBytesPeak"`
	RebuildUsedDelta int64   `json:"rebuildSystemUsedDeltaBytesPeak"`
	DiskBytes        int64   `json:"diskBytes"`
	QueryP50Ms       float64 `json:"impactQueryP50Ms"`
	QueryP95Ms       float64 `json:"impactQueryP95Ms"`
	StopMs           int64   `json:"stopMs"`
	OnDemandMs       []int64 `json:"onDemandFirstQueryMs"`
	FirstImpactMs    []int64 `json:"onDemandFirstImpactQueryMs"`
	IdleRSSWithData  uint64  `json:"idleRssBytesWithData"`
	Error            string  `json:"error,omitempty"`
}

type profileRun struct {
	Profile       profile        `json:"profile"`
	ColdStartMs   int64          `json:"coldStartEmptyMs"`
	IdleRSS       uint64         `json:"idleRssBytes"`
	IdleUsedDelta int64          `json:"idleSystemUsedDeltaBytes"`
	IdleProcesses int            `json:"idleProcesses"`
	IdleParts     []measure.Part `json:"idleParts"`
	Sizes         []sizeRun      `json:"sizes"`
	Error         string         `json:"error,omitempty"`
}

type limitRun struct {
	Case        string  `json:"case"`
	Outcome     string  `json:"outcome"`
	ErrorCode   string  `json:"errorCode,omitempty"`
	Message     string  `json:"message,omitempty"`
	ServerAlive bool    `json:"serverAliveAfter"`
	ExitStatus  string  `json:"exitStatus,omitempty"`
	Seconds     float64 `json:"seconds"`
	RecoveredMs int64   `json:"restartedAndAnsweringMs,omitempty"`
	Resumed     bool    `json:"rebuildResumedToCompletion"`
	ResumeError string  `json:"resumeError,omitempty"`
}

type report struct {
	Machine       map[string]any   `json:"machine"`
	Neo4j         string           `json:"neo4jVersion"`
	Java          string           `json:"javaVersion"`
	InstallBytes  map[string]int64 `json:"installBytes"`
	Profiles      []profileRun     `json:"profiles"`
	Limits        []limitRun       `json:"limits"`
	EditionChange string           `json:"editionChange"`
}

func main() {
	work := flag.String("work", "", "an empty folder for this run")
	cache := flag.String("cache", "", "folder for downloaded archives")
	sizes := flag.String("sizes", "100000,1000000", "event-log sizes to rebuild from")
	profiles := flag.String("profiles", "xs=512m/256m/256m,s=1g/512m/512m,m=2g/1g/1g,l=4g/2g/2g,s-nopretouch=1g/512m/512m/nopretouch",
		"memory profiles: name=heap/pagecache/transactions[/nopretouch]")
	batch := flag.Int("batch", 5000, "events per transaction in a rebuild")
	limits := flag.Bool("limits", true, "run the limit cases")
	limitsOnly := flag.Bool("limits-only", false, "run only the limit cases")
	flag.Parse()
	if *work == "" {
		fmt.Fprintln(os.Stderr, "--work is required")
		os.Exit(2)
	}
	eventCounts, err := parseSizes(*sizes)
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(2)
	}
	if *batch < 1 {
		fmt.Fprintln(os.Stderr, "--batch must be positive")
		os.Exit(2)
	}
	if *cache == "" {
		*cache = filepath.Join(*work, "cache")
	}
	ctx := context.Background()
	var chosen []profile
	if *limitsOnly {
		*limits = true
	} else {
		chosen, err = parseProfiles(*profiles)
		if err != nil {
			fmt.Fprintln(os.Stderr, err)
			os.Exit(2)
		}
	}
	r, err := run(ctx, *work, *cache, eventCounts, chosen, *batch, *limits)
	out, _ := json.MarshalIndent(r, "", "  ")
	fmt.Println(string(out))
	if err != nil {
		fmt.Fprintln(os.Stderr, "footprint:", err)
		os.Exit(1)
	}
}

func parseSizes(s string) ([]int, error) {
	var out []int
	for _, part := range strings.Split(s, ",") {
		n, err := strconv.Atoi(strings.TrimSpace(part))
		if err != nil || n < 1 {
			return nil, fmt.Errorf("--sizes requires positive event counts, got %q", part)
		}
		out = append(out, n)
	}
	return out, nil
}

func parseProfiles(s string) ([]profile, error) {
	var out []profile
	seen := make(map[string]bool)
	for _, part := range strings.Split(s, ",") {
		name, spec, _ := strings.Cut(strings.TrimSpace(part), "=")
		f := strings.Split(spec, "/")
		if !profileName.MatchString(name) || !validProfileLimits(f) {
			return nil, fmt.Errorf("--profiles requires name=heap/pagecache/transactions[/nopretouch], got %q", part)
		}
		key := strings.ToLower(name)
		if seen[key] {
			return nil, fmt.Errorf("--profiles contains duplicate profile %q", name)
		}
		seen[key] = true
		out = append(out, profile{Name: name, Limits: neo.Limits{
			Heap: f[0], PageCache: f[1], TxTotal: f[2], NoPreTouch: len(f) == 4,
		}})
	}
	return out, nil
}

func validProfileLimits(fields []string) bool {
	return (len(fields) == 3 || (len(fields) == 4 && fields[3] == "nopretouch")) &&
		memorySize.MatchString(fields[0]) && memorySize.MatchString(fields[1]) && memorySize.MatchString(fields[2])
}

func machine(ctx context.Context) map[string]any {
	m := map[string]any{"goos": runtime.GOOS, "goarch": runtime.GOARCH, "cpus": runtime.NumCPU()}
	if h, err := host.InfoWithContext(ctx); err == nil {
		m["platform"], m["platformVersion"], m["kernel"] = h.Platform, h.PlatformVersion, h.KernelVersion
		m["virtualization"] = h.VirtualizationSystem + "/" + h.VirtualizationRole
	}
	if v, err := mem.VirtualMemoryWithContext(ctx); err == nil {
		m["memoryBytes"] = v.Total
	}
	return m
}

func used(ctx context.Context) int64 {
	v, err := mem.VirtualMemoryWithContext(ctx)
	if err != nil {
		return 0
	}
	return toInt64(v.Total) - toInt64(v.Available)
}

// toInt64 converts a byte count, saturating at the largest int64.
func toInt64(n uint64) int64 {
	if n > math.MaxInt64 {
		return math.MaxInt64
	}
	return int64(n)
}

type footprintProbe struct {
	work, home, javaHome string
	batch                int
}

func run(ctx context.Context, work, cache string, sizes []int, profiles []profile, batch int, limits bool) (report, error) {
	r := report{Machine: machine(ctx), Neo4j: neo.Version, Java: neo.JavaVersion,
		EditionChange: "not run: by the owner's decision of 22 November 2026 only Community Edition is used, so no store written by the commercial edition exists to open; the fallback, the time to rebuild the graph from the event log, is measured in each profile's sizes"}
	home, javaHome, err := neo.Install(ctx, filepath.Join(work, "install"), cache)
	if err != nil {
		return r, err
	}
	probe := footprintProbe{work: work, home: home, javaHome: javaHome, batch: batch}
	n, j := neo.InstallBytes(home, javaHome)
	r.InstallBytes = map[string]int64{"neo4j": n, "java": j}
	logs := map[int]string{}
	for _, size := range sizes {
		path := filepath.Join(work, fmt.Sprintf("events-%d.jsonl", size))
		if err := eventlog.Generate(path, size, 950951); err != nil {
			return r, err
		}
		logs[size] = path
	}
	for _, p := range profiles {
		r.Profiles = append(r.Profiles, probe.runProfile(ctx, p, sizes, logs))
	}
	if limits {
		r.Limits = probe.runLimits(ctx, logs[slices.Max(sizes)])
	}
	return r, nil
}

func (p footprintProbe) runProfile(ctx context.Context, profile profile, sizes []int, logs map[int]string) profileRun {
	pr := profileRun{Profile: profile}
	for i, size := range sizes {
		dir := filepath.Join(p.work, "db-"+profile.Name+"-"+strconv.Itoa(size))
		baseline := used(ctx)
		s, err := neo.New(ctx, p.home, p.javaHome, dir, profile.Limits)
		if err != nil {
			pr.Error = err.Error()
			return pr
		}
		startup, err := s.Start(ctx, nil)
		if err != nil {
			pr.Error = err.Error()
			return pr
		}
		if i == 0 {
			// Idle, empty: after the JVM has settled.
			pr.ColdStartMs = startup.Milliseconds()
			time.Sleep(20 * time.Second)
			sample := measure.Tree(ctx, []int32{s.PID()})
			pr.IdleRSS, pr.IdleProcesses = sample.RSSBytes, sample.Processes
			pr.IdleUsedDelta = used(ctx) - baseline
			pr.IdleParts = measure.Parts(ctx, s.PID())
		}
		pr.Sizes = append(pr.Sizes, runSize(ctx, s, size, logs[size], p.batch, baseline))
		_, _ = s.Stop(2 * time.Minute)
		_ = os.RemoveAll(filepath.Join(dir, "data")) // keep the disk free for the next run
	}
	return pr
}

func runSize(ctx context.Context, s *neo.Server, size int, log string, batch int, baseline int64) sizeRun {
	sr := sizeRun{Events: size}
	if st, err := os.Stat(log); err == nil {
		sr.LogBytes = st.Size()
	}
	d, err := s.Driver()
	if err != nil {
		sr.Error = err.Error()
		return sr
	}
	sampler := measure.Start(ctx, 500*time.Millisecond, func() []int32 { return []int32{s.PID()} })
	stopUsed, usedPeak := watchUsed(ctx, baseline)
	res, err := projection.Rebuild(ctx, d, log, batch)
	peak := sampler.Stop()
	close(stopUsed)
	sr.RebuildUsedDelta = <-usedPeak
	sr.RebuildRSSPeak = peak.RSSBytes
	sr.RebuildSeconds = res.Duration.Seconds()
	if sr.RebuildSeconds > 0 {
		sr.EventsPerSecond = float64(res.Events) / sr.RebuildSeconds
	}
	if err != nil {
		sr.Error = "rebuild: " + err.Error()
		_ = d.Close(ctx)
		return sr
	}
	sr.Nodes, sr.Relationships, _ = projection.Counts(ctx, d)
	var failed int
	sr.QueryP50Ms, sr.QueryP95Ms, failed = impactLatency(ctx, d, size, 50)
	if failed > 0 {
		sr.Error = fmt.Sprintf("%d of 50 impact queries failed", failed)
	}
	_ = d.Close(ctx)
	time.Sleep(10 * time.Second)
	sr.IdleRSSWithData = measure.Tree(ctx, []int32{s.PID()}).RSSBytes

	// Start on demand: stop, start, time to the first answered query, three times.
	for range 3 {
		stopped, err := s.Stop(2 * time.Minute)
		sr.StopMs = stopped.Milliseconds()
		if err != nil {
			sr.Error = err.Error()
			return sr
		}
		sr.DiskBytes = s.DiskBytes()
		startup, err := s.Start(ctx, nil)
		if err != nil {
			sr.Error = err.Error()
			return sr
		}
		sr.OnDemandMs = append(sr.OnDemandMs, startup.Milliseconds())
		d, err := s.Driver()
		if err != nil {
			sr.Error = err.Error()
			return sr
		}
		began := time.Now()
		res, err := neo4j.ExecuteQuery(ctx, d, projection.ImpactQuery, map[string]any{"key": "T-0000001"}, neo4j.EagerResultTransformer)
		_ = d.Close(ctx)
		// A failed or empty answer is not a time to the first answer.
		if err != nil || len(res.Records) == 0 {
			sr.Error = fmt.Sprintf("first impact query after a start: error %v, %d rows", err, recordCount(res))
			return sr
		}
		sr.FirstImpactMs = append(sr.FirstImpactMs, startup.Milliseconds()+time.Since(began).Milliseconds())
	}
	return sr
}

func watchUsed(ctx context.Context, baseline int64) (chan struct{}, chan int64) {
	stop, out := make(chan struct{}), make(chan int64, 1)
	go func() {
		var top int64
		for {
			top = max(top, used(ctx)-baseline)
			select {
			case <-stop:
				out <- top
				return
			case <-time.After(500 * time.Millisecond):
			}
		}
	}()
	return stop, out
}

// impactLatency runs the impact query for n tasks spread over the graph; failed queries are
// counted, not left out of the percentiles silently.
func impactLatency(ctx context.Context, d neo4j.Driver, events, n int) (p50, p95 float64, failed int) {
	tasks := max(events/60, 2) // about one task per 60 events in the sample
	var ms []float64
	for i := range n {
		key := fmt.Sprintf("T-%07d", 1+(i*tasks/n))
		began := time.Now()
		if _, err := neo4j.ExecuteQuery(ctx, d, projection.ImpactQuery, map[string]any{"key": key}, neo4j.EagerResultTransformer); err != nil {
			failed++
			continue
		}
		ms = append(ms, float64(time.Since(began).Microseconds())/1000)
	}
	if len(ms) == 0 {
		return 0, 0, failed
	}
	slices.Sort(ms)
	return ms[len(ms)/2], ms[len(ms)*95/100], failed
}

// runLimits drives Neo4j past its limits and records what it does.
func (p footprintProbe) runLimits(ctx context.Context, log string) []limitRun {
	var out []limitRun
	small := neo.Limits{Heap: "512m", PageCache: "256m", TxTotal: "128m"}
	dir := filepath.Join(p.work, "db-limits")
	s, err := neo.New(ctx, p.home, p.javaHome, dir, small)
	if err != nil {
		return []limitRun{{Case: "setup", Outcome: err.Error()}}
	}
	if _, err := s.Start(ctx, nil); err != nil {
		return []limitRun{{Case: "setup", Outcome: err.Error()}}
	}
	d, _ := s.Driver()
	// A rebuild in one transaction per 200,000 events: the transaction outgrows 128 MB.
	began := time.Now()
	_, err = projection.Rebuild(ctx, d, log, 200_000)
	out = append(out, outcome("one transaction larger than dbms.memory.transaction.total.max (128m)", err, began, s, ctx))
	// The same log in normal batches succeeds, so the graph has data for the read case; without
	// it the read case would read nothing and prove nothing.
	if _, err := projection.Rebuild(ctx, d, log, p.batch); err != nil {
		out = append(out, limitRun{Case: readPastTransactionMemory, Outcome: "not run: the graph could not be built: " + truncate(err.Error(), 300)})
		_ = d.Close(ctx)
		_, _ = s.Stop(2 * time.Minute)
		return out
	}
	if nodes, _, err := projection.Counts(ctx, d); err != nil || nodes == 0 {
		out = append(out, limitRun{Case: readPastTransactionMemory, Outcome: fmt.Sprintf("not run: the graph has %d nodes (%v)", nodes, err)})
		_ = d.Close(ctx)
		_, _ = s.Stop(2 * time.Minute)
		return out
	}
	began = time.Now()
	_, err = neo4j.ExecuteQuery(ctx, d, "MATCH (r:Run)-[:TOUCHED]->(f:File) RETURN collect({run: r.key, file: f.path, agent: r.agent}) AS all", nil, neo4j.EagerResultTransformer)
	out = append(out, outcome(readPastTransactionMemory, err, began, s, ctx))
	_ = d.Close(ctx)
	_, _ = s.Stop(2 * time.Minute)
	if runtime.GOOS == "linux" {
		// Heap and page cache above the system's limit, then inside it with little room left.
		out = append(out, p.osLimit(ctx, log, "a",
			neo.Limits{Heap: "512m", PageCache: "512m", TxTotal: "256m"}, "900M"))
		out = append(out, p.osLimit(ctx, log, "b",
			neo.Limits{Heap: "512m", PageCache: "256m", TxTotal: "256m"}, "900M"))
	}
	return out
}

func outcome(name string, err error, began time.Time, s *neo.Server, ctx context.Context) limitRun {
	l := limitRun{Case: name, Seconds: time.Since(began).Seconds()}
	if err == nil {
		l.Outcome = "succeeded"
	} else if code := neo4jCode(err.Error()); code != "" {
		// The driver retries what Neo4j calls transient, then wraps the last error.
		l.Outcome, l.ErrorCode, l.Message = "refused", code, truncate(err.Error(), 300)
	} else {
		l.Outcome = "refused"
		var ne *neo4j.Neo4jError
		if errors.As(err, &ne) {
			l.ErrorCode, l.Message = ne.Code, truncate(ne.Msg, 300)
		} else {
			l.Message = truncate(err.Error(), 300)
		}
	}
	l.ServerAlive = s.Ping(ctx) == nil
	return l
}

// osLimit runs Neo4j in a systemd scope whose memory limit is below its heap, page cache and
// the JVM's own memory, rebuilds until the kernel stops it, then restarts it without the
// limit and finishes the rebuild (every write is a MERGE, so it resumes where it was).
func (p footprintProbe) osLimit(ctx context.Context, log, name string, limits neo.Limits, memoryMax string) limitRun {
	l := limitRun{Case: fmt.Sprintf("the system's memory limit (systemd MemoryMax=%s) with heap %s and page cache %s", memoryMax, limits.Heap, limits.PageCache)}
	dir := filepath.Join(p.work, "db-oslimit-"+name)
	s, err := neo.New(ctx, p.home, p.javaHome, dir, limits)
	if err != nil {
		l.Outcome = err.Error()
		return l
	}
	user := os.Getenv("USER")
	// A transient scope with the limit, as the node's own user; env passes Neo4j's settings
	// through sudo, which resets the environment.
	wrap := []string{"sudo", "systemd-run", "--scope", "--quiet", "-p", "MemoryMax=" + memoryMax, "-p", "MemorySwapMax=0",
		"--uid=" + user, "env", "JAVA_HOME=" + p.javaHome, "NEO4J_HOME=" + p.home, "NEO4J_CONF=" + filepath.Join(dir, "conf")}
	began := time.Now()
	if _, err := s.Start(ctx, wrap); err != nil {
		l.Outcome, l.Seconds = "did not start under the limit", time.Since(began).Seconds()
		if i := strings.Index(err.Error(), "exit status"); i >= 0 {
			l.ExitStatus = strings.SplitN(err.Error()[i:], ":", 2)[0]
		}
		l.Message = "kernel: " + kernelOOM(ctx) + " | neo4j.log: " + tailFile(filepath.Join(dir, "logs", "neo4j.log"), 700) +
			" | console: " + s.ConsoleTail(500)
		return l
	}
	l.Outcome, l.ExitStatus = rebuildUntilStopped(ctx, s, log, p.batch)
	l.Seconds = time.Since(began).Seconds()
	l.ServerAlive = s.Ping(ctx) == nil
	if l.ServerAlive {
		_, _ = s.Stop(2 * time.Minute)
	}
	l.Message = kernelOOM(ctx)
	l.RecoveredMs, l.Resumed, l.ResumeError = p.restartAndResume(ctx, dir, limits, log)
	return l
}

// rebuildUntilStopped rebuilds from the log until it finishes or the server stops by itself.
func rebuildUntilStopped(ctx context.Context, s *neo.Server, log string, batch int) (outcome, exit string) {
	d, err := s.Driver()
	if err != nil {
		return "no driver: " + err.Error(), ""
	}
	defer func() { _ = d.Close(ctx) }()
	rebuilt := make(chan error, 1)
	go func() { _, err := projection.Rebuild(ctx, d, log, batch); rebuilt <- err }()
	select {
	case err := <-s.Exited():
		// The rebuild then fails on the closed connection; its error says nothing more.
		if rerr := <-rebuilt; rerr == nil {
			return "stopped by the system after the rebuild finished", fmt.Sprint(err)
		}
		return "stopped by the system during the rebuild", fmt.Sprint(err)
	case err := <-rebuilt:
		if err == nil {
			return "the rebuild finished inside the limit", ""
		}
		return "the rebuild failed: " + truncate(err.Error(), 300), ""
	}
}

// restartAndResume is the node's reaction: restart without the limit and finish the rebuild.
func (p footprintProbe) restartAndResume(ctx context.Context, dir string, limits neo.Limits, log string) (int64, bool, string) {
	s, err := neo.New(ctx, p.home, p.javaHome, dir, limits)
	if err != nil {
		return 0, false, err.Error()
	}
	up, err := s.Start(ctx, nil)
	if err != nil {
		return 0, false, "restart: " + truncate(err.Error(), 400)
	}
	defer func() { _, _ = s.Stop(2 * time.Minute) }()
	d, err := s.Driver()
	if err != nil {
		return up.Milliseconds(), false, err.Error()
	}
	defer func() { _ = d.Close(ctx) }()
	if _, err := projection.Rebuild(ctx, d, log, p.batch); err != nil {
		return up.Milliseconds(), false, truncate(err.Error(), 400)
	}
	return up.Milliseconds(), true, ""
}

func truncate(s string, n int) string {
	if len(s) > n {
		return s[:n] + "…"
	}
	return s
}

// neo4jCode finds a Neo4j status code (Neo.<Classification>.<Category>.<Title>) in a message.
func neo4jCode(msg string) string {
	i := strings.Index(msg, "Neo.")
	if i < 0 {
		return ""
	}
	end := i
	for end < len(msg) && (msg[end] == '.' || msg[end] >= 'A' && msg[end] <= 'Z' || msg[end] >= 'a' && msg[end] <= 'z') {
		end++
	}
	return msg[i:end]
}

// kernelOOM is the kernel's last out-of-memory lines, if any.
func kernelOOM(ctx context.Context) string {
	out, _ := exec.CommandContext(ctx, "sh", "-c", "sudo dmesg 2>/dev/null | grep -i -E 'killed process|oom-kill|memory cgroup out of memory' | tail -3").Output()
	return truncate(strings.TrimSpace(string(out)), 600)
}

// tailFile is the end of a log file, read through an os.Root on its folder.
func tailFile(path string, n int) string {
	root, err := os.OpenRoot(filepath.Dir(path))
	if err != nil {
		return ""
	}
	defer func() { _ = root.Close() }()
	raw, err := root.ReadFile(filepath.Base(path))
	if err != nil {
		return ""
	}
	if len(raw) > n {
		raw = raw[len(raw)-n:]
	}
	return string(raw)
}

func recordCount(res *neo4j.EagerResult) int {
	if res == nil {
		return 0
	}
	return len(res.Records)
}
