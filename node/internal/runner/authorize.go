package runner

import (
	"context"
	"encoding/json"
	"errors"
	"path/filepath"

	"node/internal/runner/channel"
	"node/internal/runner/home"
	"node/internal/runner/program"
)

// The trusted local program is selected by the device owner, never the server.
// It must resolve the current signed-in identity, verify entitlement and approve
// the exact enrollment, project and destination. Do not disclose secrets or prompts.
func localAuthorization(path string, machine *home.Machine) func(context.Context, channel.RunSpec) error {
	return func(ctx context.Context, spec channel.RunSpec) error {
		denied := errors.New("local run authorization denied")
		if !filepath.IsAbs(path) || spec.RunID == "" || spec.ProviderAccountID == "" || spec.Adapter == "" ||
			spec.Folder == nil || !filepath.IsAbs(*spec.Folder) || spec.Project == "" || spec.Workspace == "" {
			return denied
		}
		folder, err := filepath.EvalSymlinks(*spec.Folder)
		if err != nil {
			return denied
		}
		request, err := json.Marshal(map[string]string{
			"serverUrl": machine.ServerURL, "runnerId": machine.RunnerID, "runId": spec.RunID,
			"providerAccountId": spec.ProviderAccountID, "adapter": spec.Adapter,
			"workspace": spec.Workspace, "project": spec.Project, "folder": folder,
		})
		if err != nil {
			return denied
		}
		result := program.Run(ctx, path, nil, program.Options{Input: string(request) + "\n", MaxOutput: 4096})
		if result.Code != 0 || ctx.Err() != nil {
			return denied
		}
		return nil
	}
}
