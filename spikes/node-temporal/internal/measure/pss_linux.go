//go:build linux

package measure

import (
	"bufio"
	"os"
	"strconv"
	"strings"
)

// pss is the process's proportional set size from /proc/<pid>/smaps_rollup: each shared page
// is divided among the processes that map it, so a sum over processes counts it once.
func pss(pid int32) uint64 {
	f, err := os.Open("/proc/" + strconv.Itoa(int(pid)) + "/smaps_rollup")
	if err != nil {
		return 0
	}
	defer func() { _ = f.Close() }()
	sc := bufio.NewScanner(f)
	for sc.Scan() {
		if rest, ok := strings.CutPrefix(sc.Text(), "Pss:"); ok {
			kb, _ := strconv.ParseUint(strings.TrimSpace(strings.TrimSuffix(strings.TrimSpace(rest), "kB")), 10, 64)
			return kb * 1024
		}
	}
	return 0
}
