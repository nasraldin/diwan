package local

import "runtime"

// CurrentUserSID is this process's user SID on Windows (empty elsewhere). Stored in node.json
// so a service running as NT SERVICE\diwan-node can grant the installer connect rights.
func CurrentUserSID() (string, error) {
	if runtime.GOOS != "windows" {
		return "", nil
	}
	return currentUserSID()
}
