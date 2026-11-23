package service

import (
	"crypto/sha256"
	"fmt"
	"os"
	"path/filepath"
	"runtime"
)

// isolateRoot is APPNODE_ROOT when it is absolute. The desktop's tests and end-to-end runs set
// it so an install does not replace the service the person already has. A relative value is
// ignored: it would otherwise land wherever the process's working directory happened to be.
func isolateRoot() string {
	root := os.Getenv("APPNODE_ROOT")
	if root == "" || !filepath.IsAbs(root) {
		return ""
	}
	return root
}

func isolated() bool { return isolateRoot() != "" }

// isolatedID keeps two test installations from sharing one service name.
func isolatedID() string {
	sum := sha256.Sum256([]byte(isolateRoot()))
	return fmt.Sprintf("%x", sum[:4])
}

// serviceLabel is the launchd label. An isolated install uses its own, so it does not boot
// out local.appnode.
func serviceLabel() string {
	if isolated() {
		return LaunchdLabel + ".isolated." + isolatedID()
	}
	return LaunchdLabel
}

// unitName is the systemd unit and the Windows service name.
func unitName() string {
	if isolated() {
		return Name + "-isolated-" + isolatedID()
	}
	return Name
}

// serviceAccount is the Windows virtual account of unitName. It matches Account when the
// install is the real one.
func serviceAccount() string { return `NT SERVICE\` + unitName() }

// isolatedPaths is the installation under APPNODE_ROOT. ok is false when that variable is unset.
func isolatedPaths() (Paths, bool) {
	root := isolateRoot()
	if root == "" {
		return Paths{}, false
	}
	def := ""
	switch runtime.GOOS {
	case "darwin":
		def = filepath.Join(root, "service", serviceLabel()+".plist")
	case "linux":
		def = filepath.Join(root, "service", unitName()+".service")
	}
	return Paths{
		Program:    filepath.Join(root, "program"),
		Data:       filepath.Join(root, "data"),
		Definition: def,
	}, true
}
