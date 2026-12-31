package supervisor

import (
	"testing"

	"golang.org/x/sys/windows"
)

// The launcher has already exited. Only its remaining bootstrap member
// holds the job open, and other processes must be left alone.
func TestInitdbDrainWaitsForTheLastJobMember(t *testing.T) {
	job, err := windows.CreateJobObject(nil, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = windows.CloseHandle(job) }()
	child, _ := spawn(t, "sleep")
	other, _ := spawn(t, "sleep")
	if _, err := assignInitdbJob(child, job); err != nil {
		t.Fatal(err)
	}
	if n, err := initdbJobProcesses(job); err != nil || n != 1 {
		t.Fatalf("before drain: %d active, want 1: %v", n, err)
	}
	if err := drainInitdbJob(job); err != nil {
		t.Fatal(err)
	}
	if n, err := initdbJobProcesses(job); err != nil || n != 0 {
		t.Fatalf("after drain: %d active, want 0: %v", n, err)
	}
	if !alive(t, other) {
		t.Fatal("unrelated process stopped during job cleanup")
	}
}
