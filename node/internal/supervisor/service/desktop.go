package service

import (
	"context"
	"errors"
	"fmt"
	"os"
	"slices"
)

// ConfigureDesktop sets up desktop access to the current local service. A desktop cannot
// take over an existing relying party or extend its list of trusted origins.
func (in *Installation) ConfigureDesktop(ctx context.Context, opts InstallOptions) (Health, error) {
	if opts.RPID == "" || len(opts.Origins) == 0 || opts.Port < 1 || opts.Port > 65535 {
		return Health{}, errors.New("desktop configuration requires a relying party, origins and a loopback port")
	}
	if err := in.Paths.checkPreviousInstall(); err != nil {
		return Health{Service: StateInstallBlocked, Problem: err.Error()}, err
	}
	if err := trustFolder(in.Paths.Program); err != nil {
		return Health{}, err
	}
	before, err := ReadConfig(in.Paths.ConfigFile())
	if err != nil {
		return Health{}, err
	}
	next, err := desktopConfig(before, opts)
	if err != nil {
		return Health{}, err
	}
	if before.DesktopVersion == next.DesktopVersion && before.Listen == next.Listen && before.RPID == next.RPID {
		return in.Status(ctx), nil
	}
	st, err := in.manager.state(ctx)
	if err != nil {
		return Health{}, err
	}
	if st != StateStopped {
		if err := in.Stop(ctx); err != nil {
			return Health{}, err
		}
	}
	h, err := in.applyDesktopConfig(ctx, before, next)
	if err == nil {
		return h, nil
	}
	return Health{}, errors.Join(fmt.Errorf("configuring desktop access: %w", err), in.restoreDesktopConfig(context.WithoutCancel(ctx), before, st))
}

func desktopConfig(before Config, opts InstallOptions) (Config, error) {
	if before.DesktopVersion > 1 {
		return Config{}, errors.New("installed node requires a newer desktop")
	}
	next := before
	next.DesktopVersion = 1
	if before.RPID == "" && len(before.Origins) == 0 {
		next.RPID, next.Origins = opts.RPID, opts.Origins
	} else if before.RPID != opts.RPID || !containsOrigins(before.Origins, opts.Origins) {
		return Config{}, errors.New("the installed node uses a different WebAuthn relying party or origins")
	}
	if next.Listen == "" {
		next.Listen = listenAddress(opts.Port)
	}
	return next, nil
}

func (in *Installation) applyDesktopConfig(ctx context.Context, before, next Config) (Health, error) {
	if err := writeConfig(in.Paths.ConfigFile(), next); err != nil {
		return Health{}, err
	}
	if before.DesktopVersion != 0 {
		return in.Start(ctx)
	}
	program, err := os.Executable()
	if err != nil {
		return Health{}, err
	}
	return in.Upgrade(ctx, program)
}

func (in *Installation) restoreDesktopConfig(restore context.Context, before Config, st State) error {
	recovery := in.Stop(restore)
	if recovery == nil {
		recovery = writeConfig(in.Paths.ConfigFile(), before)
	}
	if recovery == nil && st == StateRunning {
		_, recovery = in.Start(restore)
	}
	return recovery
}

func containsOrigins(configured, requested []string) bool {
	for _, origin := range requested {
		if !slices.Contains(configured, origin) {
			return false
		}
	}
	return true
}
