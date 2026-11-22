package supervisor

// DataDirLock is the data folder, held by the one node that runs on it.
type DataDirLock interface {
	// Release gives the folder back. Idempotent.
	Release() error
}

// AcquireDataDirLock takes folder for this process, so two nodes never share one PostgreSQL or
// one set of records. The lock is held by the kernel, not by a file's contents: an exclusive
// flock on the folder itself (macOS, Linux), or a lock file opened with no sharing (Windows,
// where it can be neither opened again nor moved while held). The kernel drops it when the
// process exits, however it exits, so there is no stale lock to judge or take over.
// Descriptors are close-on-exec, so children never inherit it. A held folder is
// data_dir_locked.
func AcquireDataDirLock(folder string) (DataDirLock, error) { return acquire(folder) }
