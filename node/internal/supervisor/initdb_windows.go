package supervisor

import (
	"context"
	"errors"
	"os/exec"
	"reflect"
	"runtime"
	"syscall"
	"time"
	"unsafe"

	"golang.org/x/sys/windows"
)

// initdb re-executes with a restricted token and starts bootstrap postgres processes.
// Enrol it before its first instruction so the node's exit stops the entire tree.
// The postmaster uses a separate launch path and survives the node by design.
func startInitdb(ctx context.Context, cmd *exec.Cmd) (func() error, error) {
	job, err := windows.CreateJobObject(nil, nil)
	if err != nil {
		return nil, err
	}
	closeJob := func() { _ = windows.CloseHandle(job) }
	limits := windows.JOBOBJECT_EXTENDED_LIMIT_INFORMATION{}
	limits.BasicLimitInformation.LimitFlags = windows.JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
	// The Windows wrappers take a numeric address. Pin the Go buffer for the
	// entire call so the address remains valid even if the stack grows.
	var pin runtime.Pinner
	pin.Pin(&limits)
	defer pin.Unpin()
	if _, err := windows.SetInformationJobObject(job, windows.JobObjectExtendedLimitInformation,
		reflect.ValueOf(&limits).Pointer(), uint32(unsafe.Sizeof(limits))); err != nil {
		closeJob()
		return nil, err
	}
	cmd.SysProcAttr = &syscall.SysProcAttr{CreationFlags: windows.CREATE_SUSPENDED}
	cmd.Cancel = func() error { return windows.TerminateJobObject(job, 1) }
	if err := cmd.Start(); err != nil {
		closeJob()
		return nil, err
	}
	if err := enrolInitdb(ctx, cmd, job); err != nil {
		_ = cmd.Process.Kill()
		_ = cmd.Wait()
		closeJob()
		return nil, err
	}
	return func() error {
		defer closeJob()
		err := cmd.Wait()
		return errors.Join(err, drainInitdbJob(job))
	}, nil
}

// Wait reaps the launcher only. Bootstrap children can still hold data.init
// open after termination was requested. Keep the job until its last member
// exits, even when the startup context has already expired.
func drainInitdbJob(job windows.Handle) error {
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	active, err := initdbJobProcesses(job)
	if err != nil || active == 0 {
		return err
	}
	if err := windows.TerminateJobObject(job, 1); err != nil {
		return err
	}
	for {
		active, err = initdbJobProcesses(job)
		if err != nil || active == 0 {
			return err
		}
		if !sleep(ctx, 20*time.Millisecond) {
			return ctx.Err()
		}
	}
}

func initdbJobProcesses(job windows.Handle) (uint32, error) {
	// JOBOBJECT_BASIC_ACCOUNTING_INFORMATION from winnt.h.
	var info struct {
		totalUserTime, totalKernelTime, periodUserTime, periodKernelTime int64
		pageFaults, totalProcesses, activeProcesses, terminatedProcesses uint32
	}
	var pin runtime.Pinner
	pin.Pin(&info)
	defer pin.Unpin()
	err := windows.QueryInformationJobObject(job, windows.JobObjectBasicAccountingInformation,
		reflect.ValueOf(&info).Pointer(), uint32(unsafe.Sizeof(info)), nil)
	return info.activeProcesses, err
}

func assignInitdbJob(cmd *exec.Cmd, job windows.Handle) (uint32, error) {
	var pid uint32
	var assignErr error
	if err := cmd.Process.WithHandle(func(handle uintptr) {
		process := windows.Handle(handle)
		pid, assignErr = windows.GetProcessId(process)
		if assignErr == nil {
			assignErr = windows.AssignProcessToJobObject(job, process)
		}
	}); err != nil {
		return 0, err
	}
	return pid, assignErr
}

func enrolInitdb(ctx context.Context, cmd *exec.Cmd, job windows.Handle) error {
	pid, err := assignInitdbJob(cmd, job)
	if err != nil {
		return err
	}
	if err := ctx.Err(); err != nil {
		return err
	}
	return resumeInitdbThread(pid)
}

// os/exec owns the process handle and closes the primary thread handle. While the
// process is suspended, its primary thread is the only thread it has created.
var processIDOfThread = windows.NewLazySystemDLL("kernel32.dll").NewProc("GetProcessIdOfThread")

func resumeInitdbThread(pid uint32) error {
	snapshot, err := windows.CreateToolhelp32Snapshot(windows.TH32CS_SNAPTHREAD, 0)
	if err != nil {
		return err
	}
	defer func() { _ = windows.CloseHandle(snapshot) }()
	var entry windows.ThreadEntry32
	entry.Size = uint32(unsafe.Sizeof(entry))
	for err := windows.Thread32First(snapshot, &entry); err == nil; err = windows.Thread32Next(snapshot, &entry) {
		if entry.OwnerProcessID == pid {
			thread, err := windows.OpenThread(windows.THREAD_SUSPEND_RESUME|windows.THREAD_QUERY_LIMITED_INFORMATION, false, entry.ThreadID)
			if err != nil {
				return err
			}
			defer func() { _ = windows.CloseHandle(thread) }()
			owner, _, _ := processIDOfThread.Call(uintptr(thread))
			if owner != uintptr(pid) {
				return errors.New("initdb's suspended thread changed ownership")
			}
			_, err = windows.ResumeThread(thread)
			return err
		}
	}
	return errors.New("initdb's suspended thread was not found")
}
