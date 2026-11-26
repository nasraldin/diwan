package service

import (
	"context"
	"errors"
	"fmt"
	"os"
	"slices"
)

// ConfigureDesktop adopts a socket-only or pre-WebAuthn installation. A desktop cannot
// take over an existing relying party or extend its list of trusted origins.
func (in *Installation) ConfigureDesktop(ctx context.Context, opts InstallOptions) (Health, error) {
	if opts.RPID == "" || len(opts.Origins) == 0 || opts.Port < 1 || opts.Port > 65535 {
		return Health{}, errors.New("desktop configuration requires a relying party, origins and a loopback port")
	}
	if err := trustFolder(in.Paths.Program); err != nil {
		return Health{}, err
	}
	before, err := ReadConfig(in.Paths.ConfigFile())
	if err != nil {
		return Health{}, err
	}
	if before.DesktopVersion > 1 {
		return Health{}, errors.New("installed node requires a newer desktop")
	}
	next := before
	next.DesktopVersion = 1
	if before.RPID == "" && len(before.Origins) == 0 {
		next.RPID, next.Origins = opts.RPID, opts.Origins
	} else if before.RPID != opts.RPID || !containsOrigins(before.Origins, opts.Origins) {
		return Health{}, errors.New("the installed node uses a different WebAuthn relying party or origins")
	}
	if next.Listen == "" {
		next.Listen = listenAddress(opts.Port)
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
	if err = writeConfig(in.Paths.ConfigFile(), next); err == nil {
		var h Health
		if before.DesktopVersion == 0 {
			var program string
			if program, err = os.Executable(); err == nil {
				h, err = in.Upgrade(ctx, program)
			}
		} else {
			h, err = in.Start(ctx)
		}
		if err == nil {
			return h, nil
		}
	}
	restore := context.WithoutCancel(ctx)
	recovery := in.Stop(restore)
	if recovery == nil {
		recovery = writeConfig(in.Paths.ConfigFile(), before)
	}
	if recovery == nil && st == StateRunning {
		_, recovery = in.Start(restore)
	}
	return Health{}, errors.Join(fmt.Errorf("configuring desktop access: %w", err), recovery)
}

func containsOrigins(configured, requested []string) bool {
	for _, origin := range requested {
		if !slices.Contains(configured, origin) {
			return false
		}
	}
	return true
}
