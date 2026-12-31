package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"io"
	"log/slog"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"

	"node/internal/local"
	"node/internal/runner"
	"node/internal/runner/home"
	"node/internal/runner/wsclient"
	"node/internal/supervisor/service"
)

// The desktop sends a freshly authorized, one-use enrollment token over stdin. The
// registration request itself goes to the installed node's socket, even on a loopback setup.
func attachRunner(ctx context.Context, args []string, stdin io.Reader) error {
	fs := flag.NewFlagSet("runner attach", flag.ContinueOnError)
	dir := fs.String("home", "", "the home folder selected by the owner")
	server := fs.String("server", "", "the current local node URL")
	if _, err := parse(fs, args, 0); err != nil {
		return err
	}
	if !filepath.IsAbs(*dir) {
		return errors.New("runner home must be an absolute path")
	}
	in, err := service.Here()
	if err != nil {
		return err
	}
	cfg, err := in.Paths.StartupConfig("")
	if err != nil {
		return err
	}
	if cfg.Listen == "" || *server != "http://"+cfg.Listen {
		return errors.New("the local node address changed")
	}
	folder, err := home.Open(*dir)
	if err != nil {
		return err
	}
	if err := checkRunnerRegistration(ctx, in.Paths, folder.Root); err != nil {
		return err
	}
	if err := enrollDesktopRunner(ctx, folder, cfg, *server, stdin); err != nil {
		return err
	}
	return registerDesktopRunner(ctx, in.Paths, folder.Root)
}

func enrollDesktopRunner(ctx context.Context, folder *home.Folder, cfg service.Config, server string, stdin io.Reader) error {
	machine, err := folder.ReadMachine()
	if err != nil {
		return err
	}
	if machine != nil && machine.ServerURL != server {
		return errors.New("this runner home belongs to another node")
	}
	if machine == nil {
		token, err := io.ReadAll(io.LimitReader(stdin, 128))
		if err != nil {
			return err
		}
		transport := &http.Transport{DialContext: desktopDial(cfg)}
		defer transport.CloseIdleConnections()
		client := &http.Client{Transport: transport, Timeout: 30 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
		if _, err := runner.Enroll(ctx, runner.EnrollOptions{ServerURL: server, Token: strings.TrimSpace(string(token)), Home: folder.Root, Client: client}); err != nil {
			return err
		}
	}
	return nil
}

// The installed node supervises its enrolled runner while no desktop window is open.
func watchDesktopRunner(ctx context.Context, cfg service.Config, log *slog.Logger) {
	for ctx.Err() == nil {
		raw, err := readRunnerHome(cfg.Data)
		if err == nil {
			dir := string(raw)
			f := home.Folder{Root: dir}
			m, readErr := f.ReadMachine()
			if readErr == nil && m != nil && filepath.IsAbs(dir) && m.ServerURL == "http://"+cfg.Listen {
				err = runMachine(ctx, dir, 0, log, desktopDial(cfg), os.Getenv("DIWAN_RUN_AUTHORIZER"))
			} else {
				err = fmt.Errorf("runner home does not contain this node's enrollment")
			}
		}
		if err != nil && !errors.Is(err, os.ErrNotExist) && ctx.Err() == nil {
			log.Warn("local runner unavailable", "error", err)
		}
		select {
		case <-ctx.Done():
			return
		case <-time.After(3 * time.Second):
		}
	}
}

func desktopDial(cfg service.Config) wsclient.DialContext {
	endpoint, err := local.Parse(cfg.Local)
	return func(ctx context.Context, _, _ string) (net.Conn, error) {
		if err != nil {
			return nil, err
		}
		return local.Dial(ctx, endpoint)
	}
}

func readRunnerHome(data string) ([]byte, error) {
	root, err := os.OpenRoot(data)
	if err != nil {
		return nil, err
	}
	defer func() { _ = root.Close() }()
	return root.ReadFile("desktop-runner-home")
}
