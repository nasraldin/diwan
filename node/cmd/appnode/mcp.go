package main

import (
	"context"
	"errors"
	"flag"
	"io"
	"net/http"
	"os"
	"strings"
	"time"

	"node/internal/local"
	"node/internal/mcp"
	"node/internal/supervisor/service"
)

func mcpCommand(ctx context.Context, args []string, stdout io.Writer) error {
	fs := flag.NewFlagSet("mcp", flag.ContinueOnError)
	addr := fs.String("addr", "", "node HTTP origin; empty uses the installation's local endpoint")
	token := fs.String("token", "", "access token (or APP_ACCESS_TOKEN)")
	if _, err := parse(fs, args, 0); err != nil {
		return err
	}
	base, client, err := mcpEndpoint(*addr)
	if err != nil {
		return err
	}
	access := strings.TrimSpace(*token)
	if access == "" {
		access = strings.TrimSpace(os.Getenv("APP_ACCESS_TOKEN"))
	}
	return (&mcp.Server{BaseURL: base, Token: access, HTTP: client, Version: version}).Serve(ctx, os.Stdin, stdout)
}

func mcpEndpoint(addr string) (string, *http.Client, error) {
	if strings.TrimSpace(addr) != "" {
		return strings.TrimRight(strings.TrimSpace(addr), "/"), &http.Client{Timeout: 30 * time.Second}, nil
	}
	in, err := service.Here()
	if err != nil {
		return "", nil, err
	}
	cfg, err := service.ReadConfig(in.Paths.ConfigFile())
	if err != nil {
		return "", nil, err
	}
	if cfg.Local != "" {
		return local.BaseURL(), local.Client(cfg.LocalEndpoint(), 30*time.Second), nil
	}
	if cfg.Listen != "" {
		return "http://" + cfg.Listen, &http.Client{Timeout: 30 * time.Second}, nil
	}
	return "", nil, errors.New("no node address (pass --addr or install the node)")
}
