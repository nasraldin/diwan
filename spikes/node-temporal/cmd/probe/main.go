// Command probe runs the DIW-949 test on the machine it runs on, and prints a JSON report:
//
//  1. cold start of the node (PostgreSQL created, Temporal's schema applied, worker polling);
//  2. memory and processes at idle;
//  3. a workflow with a timer; the node is killed (no clean shutdown) while the timer runs,
//     restarted, and the workflow must complete with the timer fired after the restart;
//  4. memory and processes under load (many workflows with timers at once);
//  5. a clean stop, after which no process of the node may remain.
//
// It runs the same way on macOS, Linux and Windows; the binaries are in --bin.
package main

import (
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"log/slog"
	"math"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/shirou/gopsutil/v4/host"
	"github.com/shirou/gopsutil/v4/mem"
	enumspb "go.temporal.io/api/enums/v1"
	sdkclient "go.temporal.io/sdk/client"
	sdklog "go.temporal.io/sdk/log"

	"spikes/node-temporal/internal/flow"
	"spikes/node-temporal/internal/measure"
	"spikes/node-temporal/internal/node"
	"spikes/node-temporal/internal/pg"
	"spikes/node-temporal/internal/tconf"
)

type options struct {
	bin, work, cache, mode string
	timer, settle          time.Duration
	load                   int
	loadTimer              time.Duration
}

// report is the probe's output; sizes in bytes, times in milliseconds.
type report struct {
	Mode     string           `json:"mode"`
	Machine  map[string]any   `json:"machine"`
	Binaries map[string]int64 `json:"binaryBytes"`

	ColdStartMs   int64                     `json:"coldStartMs"`
	ColdPhasesMs  map[string]int64          `json:"coldPhasesMs"`
	IdleRSSMedian uint64                    `json:"idleRssBytesMedian"`
	IdleRSSPeak   uint64                    `json:"idleRssBytesPeak"`
	IdleProcesses int                       `json:"idleProcesses"`
	IdlePSSPeak   uint64                    `json:"idlePssBytesPeak,omitempty"`
	LoadPSSPeak   uint64                    `json:"loadPssBytesPeak,omitempty"`
	IdleBreakdown map[string]measure.Sample `json:"idleBreakdown"`
	// The machine's used memory (total minus available) at idle, minus before the node started:
	// shared memory counted once, unlike the sum of resident sizes.
	IdleSystemUsedDelta int64 `json:"idleSystemUsedDeltaBytes"`
	LoadSystemUsedDelta int64 `json:"loadSystemUsedDeltaBytesPeak"`

	Crash crashReport `json:"crash"`

	LoadWorkflows int     `json:"loadWorkflows"`
	LoadSeconds   float64 `json:"loadSeconds"`
	LoadRSSPeak   uint64  `json:"loadRssBytesPeak"`
	LoadRSSMedian uint64  `json:"loadRssBytesMedian"`
	LoadProcesses int     `json:"loadProcessesPeak"`
	LoadCompleted int     `json:"loadCompleted"`

	StopMs    int64    `json:"cleanStopMs"`
	Leftovers []string `json:"leftoverProcesses"`
	Pass      bool     `json:"pass"`
	Failures  []string `json:"failures"`
}

type crashReport struct {
	TimerSeconds            float64          `json:"timerSeconds"`
	KilledAfterTimerMs      int64            `json:"killedAfterTimerStartedMs"`
	RestartMs               int64            `json:"restartMs"`
	RestartPhasesMs         map[string]int64 `json:"restartPhasesMs"`
	AdoptedPostgres         bool             `json:"adoptedPostgres"`
	AdoptedTemporal         bool             `json:"adoptedTemporal"`
	Completed               bool             `json:"completed"`
	AfterRanAfterRestart    bool             `json:"afterActivityRanAfterRestart"`
	TimerHonoured           bool             `json:"timerHonoured"`
	WorkflowSeconds         float64          `json:"workflowSeconds"`
	CompletedAfterRestartMs int64            `json:"completedAfterRestartMs"`
}

func main() {
	var o options
	flag.StringVar(&o.bin, "bin", ".", "folder with node and temporald")
	flag.StringVar(&o.work, "work", "", "an empty folder for this run")
	flag.StringVar(&o.cache, "cache", "", "folder for downloaded archives, kept between runs")
	flag.StringVar(&o.mode, "mode", "embedded", "embedded or external")
	flag.DurationVar(&o.timer, "timer", 30*time.Second, "the workflow's timer in the crash test")
	flag.DurationVar(&o.settle, "settle", 15*time.Second, "wait after start before reading idle memory")
	flag.IntVar(&o.load, "load", 200, "workflows started at once in the load test")
	flag.DurationVar(&o.loadTimer, "load-timer", 5*time.Second, "each load workflow's timer")
	flag.Parse()
	// exec looks a bare name up in PATH: the programs are given by absolute path.
	if abs, err := filepath.Abs(o.bin); err == nil {
		o.bin = abs
	}
	r, err := run(context.Background(), o)
	if err != nil {
		r.Failures = append(r.Failures, err.Error())
	}
	r.Pass = len(r.Failures) == 0
	out, _ := json.MarshalIndent(r, "", "  ")
	fmt.Println(string(out))
	if !r.Pass {
		os.Exit(1)
	}
}

func exeName(name string) string {
	if runtime.GOOS == "windows" {
		return name + ".exe"
	}
	return name
}

func size(path string) int64 {
	st, err := os.Stat(path)
	if err != nil {
		return -1
	}
	return st.Size()
}

func machine(ctx context.Context) map[string]any {
	m := map[string]any{"goos": runtime.GOOS, "goarch": runtime.GOARCH, "cpus": runtime.NumCPU()}
	if h, err := host.InfoWithContext(ctx); err == nil {
		m["platform"], m["platformVersion"], m["kernel"], m["kernelArch"] = h.Platform, h.PlatformVersion, h.KernelVersion, h.KernelArch
		m["virtualization"] = h.VirtualizationSystem + "/" + h.VirtualizationRole
	}
	if v, err := mem.VirtualMemoryWithContext(ctx); err == nil {
		m["memoryBytes"] = v.Total
	}
	return m
}

// nodeProc is a running node started by the probe.
type nodeProc struct {
	cmd   *exec.Cmd
	ready node.Ready
	ms    int64
}

func startNode(ctx context.Context, o options, data string) (*nodeProc, error) {
	readyPath := filepath.Join(data, node.ReadyFile)
	_ = os.Remove(readyPath)
	logFile, err := node.AppendIn(data, node.NodeLog)
	if err != nil {
		return nil, err
	}
	defer func() { _ = logFile.Close() }()
	program := "node"
	if o.mode == "external" {
		program = "nodeworker" // the node without the Temporal server
	}
	cmd := ownProgram(ctx, filepath.Join(o.bin, exeName(program)), "--data", data, "--cache", o.cache,
		"--mode", o.mode, "--temporald", filepath.Join(o.bin, exeName("temporald")))
	cmd.Stdout, cmd.Stderr = logFile, logFile
	started := time.Now()
	if err := cmd.Start(); err != nil {
		return nil, err
	}
	exited := make(chan error, 1)
	go func() { exited <- cmd.Wait() }()
	deadline := time.After(5 * time.Minute)
	for {
		if raw, err := node.ReadIn(data, node.ReadyFile); err == nil {
			var ready node.Ready
			if json.Unmarshal(raw, &ready) == nil && ready.PID == cmd.Process.Pid {
				p := &nodeProc{cmd: cmd, ready: ready, ms: time.Since(started).Milliseconds()}
				go func() { _ = drain(exited) }() // keep reaping
				return p, nil
			}
		}
		select {
		case err := <-exited:
			return nil, fmt.Errorf("node exited before it was ready: %w: %s", err, logTail(filepath.Join(data, node.NodeLog), 1500))
		case <-deadline:
			_ = cmd.Process.Kill()
			return nil, errors.New("node not ready in 5 minutes")
		case <-time.After(50 * time.Millisecond):
		}
	}
}

// pids are the node, the postmaster (its backends are its children) and temporald.
func pids(data string, nodePID int) func() []int32 {
	return func() []int32 {
		list := []int32{pid32(nodePID)}
		if raw, err := node.ReadIn(data, filepath.Join("pg", "data", "postmaster.pid")); err == nil {
			first, _, _ := strings.Cut(string(raw), "\n")
			if pid, ok := parsePID(first); ok {
				list = append(list, pid)
			}
		}
		if raw, err := node.ReadIn(data, node.TemporalPIDFile); err == nil {
			if pid, ok := parsePID(string(raw)); ok {
				list = append(list, pid)
			}
		}
		return list
	}
}

// parsePID reads a process id as gopsutil takes it.
func parsePID(text string) (int32, bool) {
	pid, err := strconv.ParseInt(strings.TrimSpace(text), 10, 32)
	if err != nil {
		return 0, false
	}
	return int32(pid), true
}

// pid32 is a process id from os.Process as gopsutil takes it (0, no process, if out of range).
func pid32(pid int) int32 {
	if pid < 0 || pid > math.MaxInt32 {
		return 0
	}
	return int32(pid)
}

func dial(frontend string) (sdkclient.Client, error) {
	return sdkclient.Dial(sdkclient.Options{HostPort: frontend, Namespace: tconf.Namespace, Logger: sdklog.NewStructuredLogger(slog.New(slog.DiscardHandler))})
}

// session is one run of the probe: its options, its folder, and the node it drives.
type session struct {
	o        options
	data     string
	baseline int64
	r        *report
	n        *nodeProc
}

func run(ctx context.Context, o options) (r report, err error) {
	r.Mode = o.mode
	r.Machine = machine(ctx)
	r.Binaries = binaries(o)
	if o.work == "" {
		return r, errors.New("--work is required")
	}
	if o.cache == "" {
		o.cache = filepath.Join(o.work, "cache")
	}
	data := filepath.Join(o.work, "data")
	if err := os.MkdirAll(data, 0o700); err != nil {
		return r, err
	}
	// The PostgreSQL binaries are unpacked before the clock starts: a cold start is a first
	// start after installation, not a download.
	if _, err := pg.Install(filepath.Join(data, "pg", "bin-"+pg.Version), o.cache); err != nil {
		return r, err
	}
	s := &session{o: o, data: data, baseline: used(ctx), r: &r}
	for _, step := range []func(context.Context) error{s.coldStart, s.idle, s.crash, s.load, s.cleanStop} {
		if err := step(ctx); err != nil {
			return r, err
		}
	}
	return r, nil
}

func binaries(o options) map[string]int64 {
	if o.mode == "external" {
		return map[string]int64{
			"nodeworker": size(filepath.Join(o.bin, exeName("nodeworker"))),
			"temporald":  size(filepath.Join(o.bin, exeName("temporald"))),
		}
	}
	return map[string]int64{"node": size(filepath.Join(o.bin, exeName("node")))}
}

// 1. Cold start.
func (s *session) coldStart(ctx context.Context) error {
	n, err := startNode(ctx, s.o, s.data)
	if err != nil {
		return err
	}
	s.n = n
	s.r.ColdStartMs, s.r.ColdPhasesMs = n.ms, n.ready.PhasesMs
	return nil
}

// 2. Idle.
func (s *session) idle(ctx context.Context) error {
	time.Sleep(s.o.settle)
	sampler := measure.Start(ctx, time.Second, pids(s.data, s.n.cmd.Process.Pid))
	time.Sleep(10 * time.Second)
	peak, median := sampler.Stop()
	s.r.IdleSystemUsedDelta = used(ctx) - s.baseline
	s.r.IdleRSSMedian, s.r.IdleRSSPeak, s.r.IdleProcesses = median, peak.RSSBytes, peak.Processes
	s.r.IdlePSSPeak = peak.PSSBytes
	s.r.IdleBreakdown = map[string]measure.Sample{}
	names := []string{"node", "postgres", "temporald"}
	for i, pid := range pids(s.data, s.n.cmd.Process.Pid)() {
		s.r.IdleBreakdown[names[min(i, 2)]] = measure.Tree(ctx, []int32{pid})
	}
	return nil
}

// 3. Kill during the timer, restart, and the workflow completes.
func (s *session) crash(ctx context.Context) error {
	c, err := dial(s.n.ready.Frontend)
	if err != nil {
		return err
	}
	id := "crash-" + strconv.FormatInt(time.Now().UnixNano(), 36)
	started := time.Now()
	crashRun, err := c.ExecuteWorkflow(ctx, sdkclient.StartWorkflowOptions{ID: id, TaskQueue: flow.TaskQueue}, flow.Timer, s.o.timer)
	if err != nil {
		c.Close()
		return err
	}
	timerAt, err := waitTimerStarted(ctx, c, id)
	c.Close()
	if err != nil {
		return err
	}
	time.Sleep(2 * time.Second)
	s.r.Crash.TimerSeconds = s.o.timer.Seconds()
	s.r.Crash.KilledAfterTimerMs = time.Since(timerAt).Milliseconds()
	if err := s.n.cmd.Process.Kill(); err != nil { // no clean shutdown
		return err
	}
	time.Sleep(time.Second) // the process is gone; its ports and files are as a crash leaves them
	restartAt := time.Now()
	if s.n, err = startNode(ctx, s.o, s.data); err != nil {
		return fmt.Errorf("restart: %w", err)
	}
	s.r.Crash.RestartMs, s.r.Crash.RestartPhasesMs = s.n.ms, s.n.ready.PhasesMs
	s.r.Crash.AdoptedPostgres, s.r.Crash.AdoptedTemporal = s.n.ready.AdoptedPG, s.n.ready.AdoptedTmp
	if c, err = dial(s.n.ready.Frontend); err != nil {
		return err
	}
	defer c.Close()
	var result flow.Result
	waitCtx, cancel := context.WithTimeout(ctx, s.o.timer+3*time.Minute)
	err = c.GetWorkflow(waitCtx, id, crashRun.GetRunID()).Get(waitCtx, &result)
	cancel()
	if err != nil {
		s.r.Failures = append(s.r.Failures, "crash workflow: "+err.Error())
		return nil
	}
	s.r.Crash.Completed = true
	s.r.Crash.WorkflowSeconds = time.Since(started).Seconds()
	s.r.Crash.CompletedAfterRestartMs = time.Since(restartAt).Milliseconds()
	s.r.Crash.AfterRanAfterRestart = result.After.After(restartAt)
	s.r.Crash.TimerHonoured = result.After.Sub(result.Before) >= s.o.timer
	if !s.r.Crash.AfterRanAfterRestart || !s.r.Crash.TimerHonoured {
		s.r.Failures = append(s.r.Failures, fmt.Sprintf("crash workflow ran wrongly: %+v", result))
	}
	return nil
}

// 4. Load.
func (s *session) load(ctx context.Context) error {
	c, err := dial(s.n.ready.Frontend)
	if err != nil {
		return err
	}
	defer c.Close()
	sampler := measure.Start(ctx, 250*time.Millisecond, pids(s.data, s.n.cmd.Process.Pid))
	loadStart := time.Now()
	stopUsed, loadUsed := watchUsed(ctx, s.baseline)
	var wg sync.WaitGroup
	var mu sync.Mutex
	for i := range s.o.load {
		wf, err := c.ExecuteWorkflow(ctx, sdkclient.StartWorkflowOptions{
			ID: fmt.Sprintf("load-%d-%d", loadStart.UnixNano(), i), TaskQueue: flow.TaskQueue,
		}, flow.Timer, s.o.loadTimer)
		if err != nil {
			s.r.Failures = append(s.r.Failures, "load start: "+err.Error())
			break
		}
		wg.Go(func() {
			waitCtx, cancel := context.WithTimeout(ctx, 5*time.Minute)
			defer cancel()
			var out flow.Result
			if wf.Get(waitCtx, &out) == nil {
				mu.Lock()
				s.r.LoadCompleted++
				mu.Unlock()
			}
		})
	}
	wg.Wait()
	close(stopUsed)
	s.r.LoadSystemUsedDelta = <-loadUsed
	s.r.LoadWorkflows, s.r.LoadSeconds = s.o.load, time.Since(loadStart).Seconds()
	lp, lm := sampler.Stop()
	s.r.LoadRSSPeak, s.r.LoadRSSMedian, s.r.LoadProcesses = lp.RSSBytes, lm, lp.Processes
	s.r.LoadPSSPeak = lp.PSSBytes
	if s.r.LoadCompleted != s.o.load {
		s.r.Failures = append(s.r.Failures, fmt.Sprintf("load: %d of %d completed", s.r.LoadCompleted, s.o.load))
	}
	return nil
}

// watchUsed records the peak of the machine's used memory above baseline until stop is closed.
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
			case <-time.After(250 * time.Millisecond):
			}
		}
	}()
	return stop, out
}

// 5. Clean stop: nothing of the node may remain.
func (s *session) cleanStop(ctx context.Context) error {
	nodePID := pid32(s.n.cmd.Process.Pid)
	before := pids(s.data, s.n.cmd.Process.Pid)()
	stopAt := time.Now()
	if err := os.WriteFile(filepath.Join(s.data, node.StopFile), nil, 0o600); err != nil {
		return err
	}
	for time.Since(stopAt) < 2*time.Minute {
		if measure.Tree(ctx, []int32{nodePID}).Processes == 0 {
			break
		}
		time.Sleep(100 * time.Millisecond)
	}
	s.r.StopMs = time.Since(stopAt).Milliseconds()
	time.Sleep(time.Second)
	for _, pid := range before {
		if measure.Tree(ctx, []int32{pid}).Processes > 0 {
			s.r.Leftovers = append(s.r.Leftovers, strconv.Itoa(int(pid)))
		}
	}
	if len(s.r.Leftovers) > 0 {
		s.r.Failures = append(s.r.Failures, "processes left after a clean stop: "+strings.Join(s.r.Leftovers, ","))
	}
	return nil
}

// waitTimerStarted waits until the workflow's history has its TimerStarted event.
func waitTimerStarted(ctx context.Context, c sdkclient.Client, id string) (time.Time, error) {
	deadline := time.Now().Add(time.Minute)
	for time.Now().Before(deadline) {
		it := c.GetWorkflowHistory(ctx, id, "", false, enumspb.HISTORY_EVENT_FILTER_TYPE_ALL_EVENT)
		for it.HasNext() {
			e, err := it.Next()
			if err != nil {
				break
			}
			if e.GetEventType() == enumspb.EVENT_TYPE_TIMER_STARTED {
				return e.GetEventTime().AsTime(), nil
			}
		}
		time.Sleep(100 * time.Millisecond)
	}
	return time.Time{}, errors.New("the workflow's timer did not start in a minute")
}

// used is the machine's used memory: total minus available.
func used(ctx context.Context) int64 {
	v, err := mem.VirtualMemoryWithContext(ctx)
	if err != nil {
		return 0
	}
	if v.Available >= v.Total {
		return 0
	}
	d := v.Total - v.Available
	if d > math.MaxInt64 {
		return math.MaxInt64
	}
	return int64(d)
}

// ownProgram is one of the spike's own programs, from --bin; args never pass through a shell.
func ownProgram(ctx context.Context, path string, args ...string) *exec.Cmd {
	cmd := exec.CommandContext(ctx, path)
	cmd.Args = append(cmd.Args, args...)
	return cmd
}

// drain receives the node's exit after the probe has stopped waiting for it.
func drain(exited <-chan error) error { return <-exited }

// logTail is the end of a log file, so a failure in a VM that is then deleted says why.
func logTail(path string, n int) string {
	dir, name := filepath.Split(path)
	root, err := os.OpenRoot(dir)
	if err != nil {
		return ""
	}
	defer func() { _ = root.Close() }()
	raw, err := root.ReadFile(name)
	if err != nil {
		return ""
	}
	if len(raw) > n {
		raw = raw[len(raw)-n:]
	}
	return string(raw)
}
