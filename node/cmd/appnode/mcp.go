package main

import (
	"context"
	"flag"
	"io"
	"os"
	"strings"

	"node/internal/cli"
	"node/internal/mcp"
)

func mcpCommand(ctx context.Context, args []string, stdout io.Writer) error {
	fs := flag.NewFlagSet("mcp", flag.ContinueOnError)
	addr := fs.String("addr", "", "node HTTP origin; empty uses the installation's local endpoint")
	token := fs.String("token", "", "access token (or APP_ACCESS_TOKEN)")
	if _, err := parse(fs, args, 0); err != nil {
		return err
	}
	base, client, err := cli.NodeEndpoint(*addr, nil)
	if err != nil {
		return err
	}
	defer client.CloseIdleConnections()
	access := strings.TrimSpace(*token)
	if access == "" {
		access = strings.TrimSpace(os.Getenv("APP_ACCESS_TOKEN"))
	}
	return (&mcp.Server{BaseURL: base, Token: access, HTTP: client, Version: version}).Serve(ctx, os.Stdin, stdout)
}
