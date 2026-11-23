// Package local is how clients on the same machine reach the node without a network
// port (ADR-0023 point 7; docs/platform/node-service.md): a Unix domain socket on macOS
// and Linux, a Windows named pipe on Windows, each protected by the operating system's
// permissions so another user on the machine cannot connect and a browser page cannot
// reach the node. The command line and the desktop use this endpoint by default (DIW-973).
package local
