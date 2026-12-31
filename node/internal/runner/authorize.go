package runner

import (
	"context"
	"encoding/json"
	"errors"
	"os"
	"path/filepath"

	"node/internal/runner/channel"
	"node/internal/runner/home"
	"node/internal/runner/program"
)

// Authorizer checks local consent on every admission, including resumed runs.
type Authorizer func(context.Context, channel.RunSpec) error

var errAuthorizationDenied = errors.New("local run authorization denied")

// Check binds the approved folder to the reservation. A retargeted link or
// replacement directory cannot redirect a delayed consent to another checkout.
func (a Authorizer) Check(ctx context.Context, spec *channel.RunSpec) (os.FileInfo, error) {
	if a == nil || ctx.Err() != nil {
		return nil, errAuthorizationDenied
	}
	if spec.Folder == nil {
		return nil, a(ctx, *spec)
	}
	original := *spec.Folder
	canonical, err := filepath.EvalSymlinks(original)
	if err != nil || !filepath.IsAbs(canonical) {
		return nil, errAuthorizationDenied
	}
	identity, err := os.Stat(canonical)
	if err != nil || !identity.IsDir() {
		return nil, errAuthorizationDenied
	}
	spec.Folder = &canonical
	if err := a(ctx, *spec); err != nil || ctx.Err() != nil {
		return nil, errAuthorizationDenied
	}
	current, err := os.Stat(original)
	if err != nil || !os.SameFile(identity, current) {
		return nil, errAuthorizationDenied
	}
	return identity, nil
}

// The trusted local program is selected by the device owner, never the server.
// It must resolve the current signed-in identity, verify entitlement and approve
// the exact enrollment, project and destination. Do not disclose secrets or prompts.
func localAuthorization(path string, machine *home.Machine) Authorizer {
	return func(ctx context.Context, spec channel.RunSpec) error {
		if !filepath.IsAbs(path) || spec.RunID == "" || spec.ProviderAccountID == "" || spec.Adapter == "" ||
			spec.Folder == nil || !filepath.IsAbs(*spec.Folder) || spec.Project == "" || spec.Workspace == "" {
			return errAuthorizationDenied
		}
		request, err := json.Marshal(map[string]string{
			"serverUrl": machine.ServerURL, "runnerId": machine.RunnerID, "runId": spec.RunID,
			"providerAccountId": spec.ProviderAccountID, "adapter": spec.Adapter,
			"workspace": spec.Workspace, "project": spec.Project, "folder": *spec.Folder,
		})
		if err != nil {
			return errAuthorizationDenied
		}
		result := program.Run(ctx, path, nil, program.Options{Input: string(request) + "\n", MaxOutput: 4096})
		if result.Code != 0 || ctx.Err() != nil {
			return errAuthorizationDenied
		}
		return nil
	}
}
