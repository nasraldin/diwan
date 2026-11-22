package api

import (
	"context"
	"errors"
	"strings"
	"time"
	_ "time/tzdata" // KnownTimeZone and usage day bounds: every system answers alike

	"connectrpc.com/connect/v2"

	"node/internal/auth"
	domainv1 "node/internal/gen/app/domain/v1"
	ownerv1 "node/internal/gen/app/owner/v1"
	usagev1 "node/internal/gen/app/usage/v1"
	workspacesv1 "node/internal/gen/app/workspaces/v1"
	"node/internal/usage"
	"node/internal/workspaces"
)

// The remaining built routes (DIW-966): workspaces (apps/server/src/routes/workspaces.ts), the
// owner profile (routes/owner.ts getOwner and updateOwner) and usage (routes/usage.ts). The
// access rule in the schema lets a caller in; who may do what (ADR-0032) is checked by the
// packages below, writes again under the locks they commit with.

// WorkspaceServer serves app.workspaces.v1.WorkspaceService over node/internal/workspaces.
type WorkspaceServer struct{ Store *workspaces.Store }

// ListWorkspaces is the workspaces the caller may see, oldest first.
func (s *WorkspaceServer) ListWorkspaces(ctx context.Context, _ *workspacesv1.ListWorkspacesRequest) (*workspacesv1.ListWorkspacesResponse, error) {
	c, err := caller(ctx)
	if err != nil {
		return nil, err
	}
	list, err := s.Store.List(ctx, c.UserID)
	if err != nil {
		return nil, err
	}
	out := &workspacesv1.ListWorkspacesResponse{Workspaces: []*domainv1.Workspace{}}
	for _, w := range list {
		out.Workspaces = append(out.Workspaces, w.Message())
	}
	return out, nil
}

// CreateWorkspace makes a workspace; workspace_exists when its name is taken, ignoring case.
func (s *WorkspaceServer) CreateWorkspace(ctx context.Context, req *workspacesv1.CreateWorkspaceRequest) (*workspacesv1.CreateWorkspaceResponse, error) {
	c, err := authCaller(ctx)
	if err != nil {
		return nil, err
	}
	w, err := s.Store.Create(ctx, c, workspaces.New{Name: req.GetName(), Colour: req.GetColor(), Icon: req.GetIcon(), DefaultPresetID: req.GetDefaultPresetId()})
	switch {
	case errors.Is(err, workspaces.ErrName):
		return nil, Problem(connect.CodeInvalidArgument, CodeBadRequest, &domainv1.ApiIssue{Path: []string{"body", "name"}, Message: "validation.workspaceName"})
	case errors.Is(err, workspaces.ErrExists):
		return nil, Problem(connect.CodeAlreadyExists, CodeWorkspaceExists)
	case err != nil:
		return nil, err
	}
	return &workspacesv1.CreateWorkspaceResponse{Workspace: w.Message()}, nil
}

// OwnerServer serves app.owner.v1.OwnerService over node/internal/auth.
type OwnerServer struct{ Auth *auth.Service }

func ownerOf(o *auth.OwnerProfile) *domainv1.Owner { return o.Message() }

// GetOwner is the first account's profile.
func (s *OwnerServer) GetOwner(ctx context.Context, _ *ownerv1.GetOwnerRequest) (*ownerv1.GetOwnerResponse, error) {
	c, err := caller(ctx)
	if err != nil {
		return nil, err
	}
	o, err := s.Auth.Owner(ctx, c.UserID)
	if err != nil {
		return nil, err
	}
	return &ownerv1.GetOwnerResponse{Owner: ownerOf(o)}, nil
}

// UpdateOwner changes the fields sent; at least one is needed, and a time zone must be known to
// the time zone database (packages/contracts TimeZone).
func (s *OwnerServer) UpdateOwner(ctx context.Context, req *ownerv1.UpdateOwnerRequest) (*ownerv1.UpdateOwnerResponse, error) {
	c, err := authCaller(ctx)
	if err != nil {
		return nil, err
	}
	if req.Timezone == nil && req.WorkingHours == nil && req.UpdatePreference == nil {
		return nil, Problem(connect.CodeInvalidArgument, CodeBadRequest, &domainv1.ApiIssue{Path: []string{"body"}, Message: "validation.nothingToUpdate"})
	}
	var change auth.OwnerChange
	if req.Timezone != nil {
		zone := req.GetTimezone()
		if !KnownTimeZone(zone) {
			return nil, Problem(connect.CodeInvalidArgument, CodeBadRequest, &domainv1.ApiIssue{Path: []string{"body", "timezone"}, Message: "validation.timeZone"})
		}
		change.Timezone = &zone
	}
	if req.WorkingHours != nil {
		w := req.GetWorkingHours()
		hours := auth.WorkingHours{Start: w.GetStart(), End: w.GetEnd()}
		for _, d := range w.GetDays() {
			hours.Days = append(hours.Days, int(d))
		}
		change.WorkingHours = &hours
	}
	if req.UpdatePreference != nil {
		p := req.GetUpdatePreference()
		change.UpdatePreference = &p
	}
	o, err := s.Auth.UpdateOwner(ctx, c, change)
	if err != nil {
		return nil, err
	}
	return &ownerv1.UpdateOwnerResponse{Owner: ownerOf(o)}, nil
}

// KnownTimeZone is packages/contracts TimeZone: an IANA name the time zone database knows (the
// node embeds the database, so every system answers alike). "Local" and the empty name, which Go
// also accepts, are not time zones.
func KnownTimeZone(name string) bool {
	if name == "" || strings.EqualFold(name, "local") {
		return false
	}
	_, err := time.LoadLocation(name)
	return err == nil
}

// UsageServer serves app.usage.v1.UsageService over node/internal/usage, for an Owner or Admin.
type UsageServer struct {
	Auth  *auth.Service
	Store *usage.Store
	Now   func() time.Time
}

// GetUsage is today's usage in the owner's time zone.
func (s *UsageServer) GetUsage(ctx context.Context, _ *usagev1.GetUsageRequest) (*usagev1.GetUsageResponse, error) {
	c, err := caller(ctx)
	if err != nil {
		return nil, err
	}
	p, err := auth.PersonOf(ctx, s.Auth.DB, c.UserID)
	if err != nil {
		return nil, err
	}
	if !p.MayManageWorkspaces() {
		return nil, auth.ErrForbidden
	}
	now := time.Now
	if s.Now != nil {
		now = s.Now
	}
	sum, err := s.Store.Today(ctx, now())
	if err != nil {
		return nil, err
	}
	return &usagev1.GetUsageResponse{Summary: summary(sum)}, nil
}

func totals(t usage.Totals) *usagev1.UsageTotals {
	return &usagev1.UsageTotals{
		InputTokens: t.InputTokens, OutputTokens: t.OutputTokens, CacheTokens: t.CacheTokens,
		ExactCostUsd: t.ExactCostUSD, EstimatedCostUsd: t.EstimatedCostUSD, UnpricedTokens: t.UnpricedTokens, Capped: t.Capped,
	}
}

func providerAccount(a usage.Account) *domainv1.ProviderAccount {
	out := &domainv1.ProviderAccount{Id: a.ID, Provider: a.Provider, Kind: a.Kind, Label: a.Label, State: a.State, RunnerId: a.RunnerID, Limits: []*domainv1.LimitEstimate{}}
	if a.ResetAt != nil {
		at := timestamp(*a.ResetAt)
		out.ResetAt = &at
	}
	for _, l := range a.Limits {
		out.Limits = append(out.Limits, &domainv1.LimitEstimate{Window: l.Window, Limit: l.Limit, Unit: l.Unit, Confidence: l.Confidence})
	}
	return out
}

func summary(s *usage.Summary) *usagev1.UsageSummary {
	out := &usagev1.UsageSummary{
		Period: s.Period, From: timestamp(s.From), To: timestamp(s.To), TimeZone: s.TimeZone, AsOf: timestamp(s.AsOf),
		Totals: totals(s.Totals), Accounts: []*usagev1.UsageAccount{}, Runs: []*usagev1.UsageRun{}, RunCount: s.RunCount,
	}
	for _, a := range s.Accounts {
		u := &usagev1.UsageAccount{
			Account: providerAccount(a.Account), Billing: string(a.Billing), Usage: totals(a.Usage),
			RunCount: a.RunCount, LimitEvents: a.LimitEvents,
		}
		if a.LastLimit != nil {
			u.LastLimit = &usagev1.LastLimit{At: timestamp(a.LastLimit.At)}
			if a.LastLimit.ResetAt != nil {
				at := timestamp(*a.LastLimit.ResetAt)
				u.LastLimit.ResetAt = &at
			}
		}
		if r := a.Remaining; r != nil {
			u.Remaining = &usagev1.UsageRemaining{Window: r.Window, Limit: r.Limit.Limit, Unit: r.Unit, Confidence: r.Confidence, FractionLeft: r.FractionLeft}
		}
		out.Accounts = append(out.Accounts, u)
	}
	for _, r := range s.Runs {
		out.Runs = append(out.Runs, &usagev1.UsageRun{
			RunId: r.RunID, TaskKey: r.TaskKey, Title: r.Title, Adapter: r.Adapter, ProviderAccountId: r.ProviderAccountID, State: r.State, Usage: totals(r.Usage),
		})
	}
	return out
}
