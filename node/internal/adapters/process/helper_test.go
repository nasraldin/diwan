package process

import (
	"bufio"
	"fmt"
	"os"
	"os/signal"
	"strconv"
	"strings"
	"syscall"
	"testing"
	"time"
)

// The tests start this test program again as the agent: TestMain turns it into one of the
// behaviours below when its first argument is helperFlag. It behaves the same on every system,
// and does not depend on the shell or on what a signal was set to when this program started.
const helperFlag = "--helper"

func TestMain(m *testing.M) {
	if len(os.Args) > 2 && os.Args[1] == helperFlag {
		runHelper(os.Args[2], os.Args[3:])
		os.Exit(0)
	}
	os.Exit(m.Run())
}

func number(text string) int {
	n, err := strconv.Atoi(text)
	if err != nil {
		panic(err)
	}
	return n
}

// block waits to be killed.
func block() {
	time.Sleep(time.Hour)
}

func runHelper(name string, args []string) {
	switch name {
	case "exit":
		os.Exit(number(args[0]))
	case "lines":
		fmt.Println("one")
		fmt.Fprintln(os.Stderr, "warn")
		fmt.Print("two\nthree")
		os.Exit(3)
	case "echo-stdin":
		line, _ := bufio.NewReader(os.Stdin).ReadString('\n')
		fmt.Println("got " + strings.TrimSpace(line))
	case "ready":
		fmt.Println("ready")
		block()
	case "sleep":
		block()
	case "spawn-child":
		spawnChild()
		block()
	case "spawn-orphan":
		spawnChild()
	case "ignore-term":
		signal.Ignore(syscall.SIGTERM)
		fmt.Println("ready")
		block()
	case "on-interrupt":
		trap := make(chan os.Signal, 1)
		signal.Notify(trap, syscall.SIGINT)
		fmt.Println("ready")
		<-trap
		fmt.Println("interrupted")
		os.Exit(130)
	default:
		runOutputHelper(name, args)
	}
}

// spawnChild starts a child that outlives nothing on purpose: it sleeps until it is killed. Its
// own output goes nowhere, so it never holds the agent's pipes open. Its pid is printed.
func spawnChild() {
	exe, err := os.Executable()
	if err != nil {
		panic(err)
	}
	child := newCommand(exe, exe, []string{helperFlag, "sleep"})
	if err := child.Start(); err != nil {
		panic(err)
	}
	fmt.Println(child.Process.Pid)
}

func runOutputHelper(name string, args []string) {
	switch name {
	case "flood":
		line := strings.Repeat("x", number(args[1]))
		out := bufio.NewWriter(os.Stdout)
		for i := range number(args[0]) {
			_, _ = fmt.Fprintf(out, "%d %s\n", i, line)
		}
		_ = out.Flush()
	case "no-newline":
		fmt.Print(strings.Repeat("z", number(args[0])))
		fmt.Print("\nend\n")
	case "both-streams":
		text := strings.Repeat("x", number(args[0]))
		fmt.Print(text)
		fmt.Fprint(os.Stderr, text)
	case "late-newline":
		fmt.Print(strings.Repeat("a", number(args[0])))
		time.Sleep(100 * time.Millisecond)
		fmt.Print(strings.Repeat("b", number(args[1])) + "\n")
	case "lines-then-partial":
		fmt.Print(strings.Repeat(strings.Repeat("l", 99)+"\n", 3000))
		fmt.Print(strings.Repeat("p", 900000))
		_, _ = bufio.NewReader(os.Stdin).ReadString('\n')
		fmt.Print("\n")
	case "flood-until-interrupt":
		_ = os.Stderr.Close() // stderr closes first, so one stream is already done when output pauses
		trap := make(chan os.Signal, 1)
		signal.Notify(trap, syscall.SIGINT)
		go func() { <-trap; os.Exit(0) }()
		line := strings.Repeat("x", 1000) + "\n"
		for {
			for range 2000 {
				fmt.Print(line)
			}
			time.Sleep(5 * time.Millisecond)
		}
	default:
		panic("unknown helper " + name)
	}
}

// start runs the helper behaviour name as the agent. The race detector would hold a program that
// exits by itself for a second (GORACE=atexit_sleep_ms), which these tests have no use for.
func start(t *testing.T, name string, args ...string) *Agent {
	t.Helper()
	exe, err := os.Executable()
	if err != nil {
		t.Fatal(err)
	}
	agent, err := Start(exe, append([]string{helperFlag, name}, args...), Options{
		Dir: t.TempDir(),
		Env: []string{
			"PATH=" + os.Getenv("PATH"),
			"GORACE=atexit_sleep_ms=0",
			"GOCOVERDIR=" + t.TempDir(),
		},
	})
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _, _ = agent.Terminate(100 * time.Millisecond) })
	return agent
}

func collect(agent *Agent) []Line {
	var lines []Line
	for line := range agent.Output() {
		lines = append(lines, line)
	}
	return lines
}

func texts(lines []Line, stream Stream) []string {
	var out []string
	for _, line := range lines {
		if line.Stream == stream {
			out = append(out, line.Text)
		}
	}
	return out
}

func waitFor(t *testing.T, what string, ready func() bool) {
	t.Helper()
	deadline := time.Now().Add(5 * time.Second)
	for !ready() {
		if time.Now().After(deadline) {
			t.Fatalf("timed out waiting for %s", what)
		}
		time.Sleep(20 * time.Millisecond)
	}
}

// first is the first line of the agent's output.
func first(t *testing.T, agent *Agent) Line {
	t.Helper()
	for line := range agent.Output() {
		return line
	}
	t.Fatal("the output ended without a line")
	return Line{}
}
