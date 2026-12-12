package supervisor

import (
	"context"
	"errors"
	"os/exec"
	"syscall"
	"unsafe"

	"golang.org/x/sys/windows"
)

// initdb re-executes with a restricted token and starts bootstrap postgres processes.
// Enrol it before its first instruction so the node's exit stops the entire tree.
// The postmaster uses a separate launch path and survives the node by design.
func startInitdb(ctx context.Context, cmd *exec.Cmd) (func(), error) {
	job, err := windows.CreateJobObject(nil, nil)
	if err != nil {
		return nil, err
	}
	closeJob := func() { _ = windows.CloseHandle(job) }
	limits := windows.JOBOBJECT_EXTENDED_LIMIT_INFORMATION{}
	limits.BasicLimitInformation.LimitFlags = windows.JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
	if _, err := windows.SetInformationJobObject(job, windows.JobObjectExtendedLimitInformation,
		uintptr(unsafe.Pointer(&limits)), uint32(unsafe.Sizeof(limits))); err != nil {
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
	return closeJob, nil
}

func enrolInitdb(ctx context.Context, cmd *exec.Cmd, job windows.Handle) error {
	var assignErr error
	if err := cmd.Process.WithHandle(func(handle uintptr) {
		assignErr = windows.AssignProcessToJobObject(job, windows.Handle(handle))
	}); err != nil {
		return err
	}
	if assignErr != nil {
		return assignErr
	}
	if err := ctx.Err(); err != nil {
		return err
	}
	return resumeInitdbThread(uint32(cmd.Process.Pid))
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
