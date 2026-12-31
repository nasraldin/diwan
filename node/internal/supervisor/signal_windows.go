//go:build windows

package supervisor

import (
	"errors"
	"os"
	"strconv"
	"syscall"
	"time"

	"golang.org/x/sys/windows"
)

// signal on Windows kills another process (TerminateProcess) for os.Kill. Windows has no other
// signals, but PostgreSQL emulates them: each of its processes listens on a named pipe,
// \\.\pipe\pgsignal_<pid>, for one byte, the signal's number, and answers with it, which is
// how pg_ctl stops it. Any other signal goes there, so a postmaster asked to stop does a fast
// shutdown and its children exit with it (a kill of the postmaster alone leaves them running,
// holding its files). A process with no such pipe (not PostgreSQL) reports false. Nothing is run.
func signal(pid int32, sig os.Signal) bool {
	if sig != os.Kill {
		return pgSignal(pid, sig)
	}
	p, err := os.FindProcess(int(pid))
	if err != nil {
		return false
	}
	defer func() { _ = p.Release() }()
	return p.Kill() == nil
}

// pgSignal sends sig to the PostgreSQL process pid through its signal pipe and reports whether it
// answered. The pipe serves one caller at a time, so a busy pipe is tried again for a second.
func pgSignal(pid int32, sig os.Signal) bool {
	num, ok := sig.(syscall.Signal)
	if !ok || num <= 0 || num > 255 {
		return false
	}
	name := `\\.\pipe\pgsignal_` + strconv.Itoa(int(pid))
	path, err := windows.UTF16PtrFromString(name)
	if err != nil {
		return false
	}
	deadline := time.Now().Add(time.Second)
	for {
		// Identification only: the pipe's server runs as the service's account, which may
		// impersonate a client; this command may be an administrator's, whose rights it must
		// not lend. And the server must be the process identified, not another one that made
		// a pipe of that name.
		h, err := windows.CreateFile(path, windows.GENERIC_READ|windows.GENERIC_WRITE, 0, nil,
			windows.OPEN_EXISTING, windows.SECURITY_SQOS_PRESENT|windows.SECURITY_IDENTIFICATION, 0)
		if err == nil {
			var server uint32
			if windows.GetNamedPipeServerProcessId(h, &server) != nil || int64(server) != int64(pid) {
				_ = windows.CloseHandle(h)
				return false
			}
			answer := make([]byte, 1)
			var n uint32
			werr := windows.WriteFile(h, []byte{byte(num)}, &n, nil)
			rerr := windows.ReadFile(h, answer, &n, nil)
			_ = windows.CloseHandle(h)
			return werr == nil && rerr == nil && n == 1 && answer[0] == byte(num)
		}
		if !errors.Is(err, windows.ERROR_PIPE_BUSY) || time.Now().After(deadline) {
			return false
		}
		time.Sleep(20 * time.Millisecond)
	}
}
