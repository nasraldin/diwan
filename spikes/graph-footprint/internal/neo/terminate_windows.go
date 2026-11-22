//go:build windows

package neo

import "os"

// terminate stops the process: Windows has no SIGTERM to send another process, so the node's
// Windows supervision (DIW-985) needs Neo4j's own service control instead; the spike measures
// on Linux and macOS only.
func terminate(p *os.Process) error { return p.Kill() }
