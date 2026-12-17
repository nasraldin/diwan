package api

import (
	"bytes"
	"context"
	"slices"
	"strings"
	"testing"
	"time"

	"connectrpc.com/connect/v2"
	"connectrpc.com/connect/v2/connecthttp"
	"github.com/google/uuid"

	"node/internal/auth"
	"node/internal/gen/app/auth/v1/authv1connect"
	domainv1 "node/internal/gen/app/domain/v1"
	runnersv1 "node/internal/gen/app/runners/v1"
	"node/internal/gen/app/runners/v1/runnersv1connect"
	runsv1 "node/internal/gen/app/runs/v1"
	"node/internal/gen/app/runs/v1/runsv1connect"
	"node/internal/runner/channel"
	"node/internal/runner/git/gittest"
	"node/internal/runs"
)

func rpcClients(n *node) (runsv1connect.RunServiceClient, runnersv1connect.RunnerServiceClient) {
	c := connect.NewClient(connecthttp.NewTransport(n.http, n.url))
	return runsv1connect.NewRunServiceClient(c), runnersv1connect.NewRunnerServiceClient(c)
}

func TestRunnerRPCEnrollmentAndRevocation(t *testing.T) {
	n := newNode(t)
	_, client := rpcClients(n)
	ctx := as(t.Context(), n.signUpOwner(t).GetTokens().GetAccessToken())
	issued, err := client.CreateRunnerEnrollment(ctx, &runnersv1.CreateRunnerEnrollmentRequest{})
	if err != nil || issued.GetExpiresAt() == "" {
		t.Fatal("enrollment was not issued")
	}
	_, _, key := newRunnerKey()
	req := &runnersv1.EnrollRunnerRequest{Token: issued.GetToken(), Name: " Fixture ", Os: "linux", PublicKey: "invalid"}
	if _, err := client.EnrollRunner(t.Context(), req); codeOf(err) != CodeBadRequest {
		t.Fatal("accepted invalid key")
	}
	req.PublicKey = key
	enrolled, err := client.EnrollRunner(t.Context(), req)
	if err != nil || enrolled.GetRunner().GetName() != "Fixture" {
		t.Fatalf("enroll: %v", err)
	}
	if _, err := client.EnrollRunner(t.Context(), req); codeOf(err) != CodeEnrollmentInvalid {
		t.Fatal("reused enrollment accepted")
	}
	list, err := client.ListRunners(ctx, &runnersv1.ListRunnersRequest{})
	id := enrolled.Runner.Id
	if err != nil || len(list.GetRunners()) != 1 || list.Runners[0].Id != id {
		t.Fatal("wrong runner list")
	}
	revoked, err := client.RevokeRunner(ctx, &runnersv1.RevokeRunnerRequest{RunnerId: id})
	if err != nil || revoked.GetRunner().GetId() != id {
		t.Fatal("revocation failed")
	}
	if _, err := client.RevokeRunner(ctx, &runnersv1.RevokeRunnerRequest{RunnerId: uuid.NewString()}); codeOf(err) != CodeNotFound {
		t.Fatal("missing runner")
	}
	n.clock.Advance(11 * time.Minute)
	if _, err := client.RevokeRunner(ctx, &runnersv1.RevokeRunnerRequest{RunnerId: id}); codeOf(err) != CodeReauthRequired {
		t.Fatal("revocation skipped recent authentication")
	}
	if _, err := client.CreateRunnerEnrollment(ctx, &runnersv1.CreateRunnerEnrollmentRequest{}); codeOf(err) != CodeReauthRequired {
		t.Fatal("enrollment skipped recent authentication")
	}
}

func TestRunRPCWithGoRunner(t *testing.T) {
	pool := database(t)
	server := serveAssembledNode(t, pool, AssembleConfig{Origins: []string{testOrigin}}, bytes.Repeat([]byte{2}, 32))
	rpc := connect.NewClient(connecthttp.NewTransport(server.Client(), server.URL))
	n := &node{pool: pool, url: server.URL, http: server.Client(), auth: authv1connect.NewAuthServiceClient(rpc), store: &channel.Store{DB: pool}}
	client, machines := rpcClients(n)
	token := n.signUpOwner(t).GetTokens().GetAccessToken()
	ctx := as(t.Context(), token)
	opts, id := enrollGoRunner(t, desktopClient{base: n.url, token: token})
	account, err := n.store.InsertLocalCliAccount(t.Context(), nil, id, "claude-code", "claude", "local:claude-code@Fixture")
	if err != nil {
		t.Fatal(err)
	}
	accounts, err := machines.ListProviderAccounts(ctx, &runnersv1.ListProviderAccountsRequest{})
	if err != nil || len(accounts.GetAccounts()) != 1 || accounts.Accounts[0].Id != account.Id {
		t.Fatal("missing provider account")
	}
	store := &runs.Store{DB: n.pool}
	lost := createRunnerTestRun(t, store, id, account.Id)
	startGoRunner(t, n, opts, id)
	waitForRunState(t, ctx, client, lost, "paused")
	stopped, err := client.StopRun(ctx, &runsv1.StopRunRequest{RunId: lost})
	if err != nil || stopped.GetRun().GetState() != "cancelled" {
		t.Fatalf("stop: %v", err)
	}
	checkRunRefusal(t, ctx, client, id, account.Id)
	folder := t.TempDir()
	gittest.Git(t, folder, "init", "--quiet")
	gittest.Git(t, folder, "commit", "--allow-empty", "-m", "Initial")
	first, err := client.StartRun(ctx, &runsv1.StartRunRequest{RunnerId: id, ProviderAccountId: account.Id, Folder: folder, Title: " Checkpoint ", Prompt: "Continue"})
	if err != nil || first.GetRun().GetTitle() != "Checkpoint" {
		t.Fatalf("start: %v", err)
	}
	runID := first.Run.Id
	waitForRunState(t, ctx, client, runID, "running")
	active, err := client.ListRuns(ctx, &runsv1.ListRunsRequest{})
	if err != nil || len(active.GetRuns()) != 1 || active.Runs[0].Id != runID {
		t.Fatal("wrong active runs")
	}
	if _, err := client.PauseRun(ctx, &runsv1.PauseRunRequest{RunId: runID}); err != nil {
		t.Fatal(err)
	}
	waitFor(t, func() bool {
		r, err := store.Get(t.Context(), nil, runID, false)
		return err == nil && r != nil && r.Progress.MachineDone
	}, "pause did not settle")
	next, err := client.ResumeRun(ctx, &runsv1.ResumeRunRequest{RunId: runID})
	if err != nil || next.GetRun().GetHandoffFrom() != runID {
		t.Fatalf("resume: %v", err)
	}
	waitForRunState(t, ctx, client, next.Run.Id, "succeeded")
	checkRunRPCPages(t, client, ctx, runID)
}

func waitForRunState(t *testing.T, ctx context.Context, c runsv1connect.RunServiceClient, id, state string) {
	t.Helper()
	waitFor(t, func() bool {
		r, err := c.GetRun(ctx, &runsv1.GetRunRequest{RunId: id})
		if err != nil {
			t.Fatal(err)
		}
		return r.GetRun().GetState() == state
	}, "run did not become "+state)
}

func checkRunRPCPages(t *testing.T, c runsv1connect.RunServiceClient, ctx context.Context, id string) {
	t.Helper()
	page, err := c.ListRunEvents(ctx, &runsv1.ListRunEventsRequest{RunId: id, Limit: ptr(int32(1))})
	if err != nil || len(page.GetEvents()) != 1 || page.LastSeq != 0 || !page.HasMore {
		t.Fatalf("first page: %v", err)
	}
	rest, err := c.ListRunEvents(ctx, &runsv1.ListRunEventsRequest{RunId: id, After: &page.LastSeq})
	if err != nil || len(rest.GetEvents()) == 0 || rest.Events[0].Seq != 1 || rest.HasMore {
		t.Fatalf("remaining events: %v", err)
	}
}

func TestRunRPCRefusals(t *testing.T) {
	f := newUsageFixture(t, "2026-11-22T10:00:00Z")
	client, machines := rpcClients(f.node)
	viewer, _ := f.join(t, f.ctx, "viewer@example.com", auth.RoleViewer)
	if _, err := client.ListRuns(viewer, &runsv1.ListRunsRequest{}); codeOf(err) != CodeForbidden {
		t.Fatal("viewer listed installation runs")
	}
	if _, err := machines.ListRunners(viewer, &runnersv1.ListRunnersRequest{}); codeOf(err) != CodeForbidden {
		t.Fatal("viewer listed installation runners")
	}
	id := uuid.NewString()
	if _, err := client.GetRun(f.ctx, &runsv1.GetRunRequest{RunId: id}); codeOf(err) != CodeNotFound {
		t.Fatal("missing run")
	}
	if _, err := client.ListRuns(f.ctx, &runsv1.ListRunsRequest{Scope: ptr("all")}); codeOf(err) != CodeBadRequest {
		t.Fatal("invalid scope")
	}
	if _, err := client.ListRunEvents(f.ctx, &runsv1.ListRunEventsRequest{RunId: id, After: ptr(0.5)}); codeOf(err) != CodeBadRequest {
		t.Fatal("fractional cursor")
	}
	if _, err := client.ListRunEvents(f.ctx, &runsv1.ListRunEventsRequest{RunId: id, Limit: ptr(int32(501))}); codeOf(err) != CodeBadRequest {
		t.Fatal("oversized page")
	}
	req := &runsv1.StartRunRequest{RunnerId: id, ProviderAccountId: f.claude, Folder: "relative", Title: "Task", Prompt: "Inspect"}
	if _, err := client.StartRun(f.ctx, req); codeOf(err) != CodeBadRequest {
		t.Fatal("relative path")
	}
	req.Folder = "C:\\project"
	if _, err := client.StartRun(f.ctx, req); codeOf(err) != CodeNotFound {
		t.Fatalf("unknown machine: %v", err)
	}
	req.Title = " "
	if _, err := client.StartRun(f.ctx, req); codeOf(err) != CodeBadRequest {
		t.Fatal("blank title")
	}
	runID := f.start(t, f.claude, "Active")
	if _, err := client.ResumeRun(f.ctx, &runsv1.ResumeRunRequest{RunId: runID}); codeOf(err) != CodeRunNotPaused {
		t.Fatalf("unexpected refusal: %v", err)
	}
}

func TestRunRPCInstallationAccess(t *testing.T) {
	f := newUsageFixture(t, "2026-11-22T10:00:00Z")
	client, machines := rpcClients(f.node)
	member, _ := f.join(t, f.ctx, "member@example.com", auth.RoleMember)
	admin, _ := f.join(t, f.ctx, "admin@example.com", auth.RoleAdmin)
	id := f.start(t, f.claude, "Active")
	if _, err := client.GetRun(member, &runsv1.GetRunRequest{RunId: id}); codeOf(err) != CodeForbidden {
		t.Fatal("member read an installation run")
	}
	if _, err := client.StopRun(member, &runsv1.StopRunRequest{RunId: id}); codeOf(err) != CodeForbidden {
		t.Fatal("member stopped an installation run")
	}
	if _, err := machines.ListProviderAccounts(member, &runnersv1.ListProviderAccountsRequest{}); codeOf(err) != CodeForbidden {
		t.Fatal("member listed installation accounts")
	}
	if _, err := machines.CreateRunnerEnrollment(member, &runnersv1.CreateRunnerEnrollmentRequest{}); codeOf(err) != CodeForbidden {
		t.Fatal("member issued an enrolment code")
	}
	run, err := client.GetRun(admin, &runsv1.GetRunRequest{RunId: id})
	if err != nil || run.GetRun().GetState() != "running" {
		t.Fatalf("administrator could not read the unchanged run: %v", err)
	}
}

func checkRunRefusal(t *testing.T, ctx context.Context, client runsv1connect.RunServiceClient, machine, account string) {
	t.Helper()
	folder := t.TempDir()
	_, err := client.StartRun(ctx, &runsv1.StartRunRequest{RunnerId: machine, ProviderAccountId: account, Folder: folder, Title: "Missing repository", Prompt: "Inspect"})
	body := ApiErrorOf(err)
	if body.GetCode() != CodeRunRefused || len(body.GetIssues()) != 1 || strings.Contains(body.String(), folder) {
		t.Fatal("expected one safe reason for refusing a folder outside Git")
	}
	issue := body.GetIssues()[0]
	if !slices.Equal(issue.GetPath(), []string{"runner", "worktree_failed"}) || issue.GetMessage() != "validation.runRefusedWorktreeFailed" {
		t.Fatal("missing worktree refusal key")
	}
	recent, err := client.ListRuns(ctx, &runsv1.ListRunsRequest{Scope: ptr("recent")})
	if err != nil || !slices.ContainsFunc(recent.GetRuns(), func(r *domainv1.Run) bool {
		return r.GetTitle() == "Missing repository" && r.GetState() == "failed"
	}) {
		t.Fatal("refused run was not recorded as failed")
	}
}

func TestRunRPCAndHTTPAfterRevocation(t *testing.T) {
	f := newUsageFixture(t, "2026-11-22T10:00:00Z")
	client, machines := rpcClients(f.node)
	desktop := desktopClient{base: f.url}
	desktop.request(t, "GET", "/v1/runs", nil, 401)
	login := desktop.request(t, "POST", "/v1/auth/sign-in/password", map[string]any{
		"password": ownerPassword, "device": mac,
	}, 200)
	desktop.token = login.nestedString("tokens", "accessToken")
	id := f.start(t, f.claude, "Interrupted")
	path := "/v1/runs/" + id
	if _, err := machines.RevokeRunner(f.ctx, &runnersv1.RevokeRunnerRequest{RunnerId: f.runner}); err != nil {
		t.Fatal(err)
	}
	if desktop.request(t, "GET", path, nil, 200).body["pauseReason"] != "machine_revoked" {
		t.Fatal("desktop did not see the machine revocation")
	}
	refusal := desktop.request(t, "POST", path+"/resume", nil, 409)
	_, err := client.ResumeRun(f.ctx, &runsv1.ResumeRunRequest{RunId: id})
	if refusal.code() != CodeRunMachineRemoved || codeOf(err) != refusal.code() {
		t.Fatal("resume did not report the removed machine on both transports")
	}
	recent, err := client.ListRuns(f.ctx, &runsv1.ListRunsRequest{Scope: ptr("recent")})
	if err != nil || len(recent.GetRuns()) != 1 || recent.Runs[0].GetState() != "paused" {
		t.Fatal("refused resume changed the original run or created a successor")
	}
	desktop.request(t, "POST", path+"/stop", nil, 200)
	_, err = client.PauseRun(f.ctx, &runsv1.PauseRunRequest{RunId: id})
	if codeOf(err) != CodeRunNotActive || desktop.request(t, "POST", path+"/stop", nil, 409).code() != CodeRunNotActive {
		t.Fatal("ended run accepted further controls")
	}
}

// A missing machine distinguishes a valid request (404) from a validation
// refusal (400) without starting work or writing any runs.
func TestRunStartLengthParity(t *testing.T) {
	n := newNode(t)
	token := n.signUpOwner(t).GetTokens().GetAccessToken()
	desktop := desktopClient{base: n.url, token: token}
	client, _ := rpcClients(n)
	ctx := as(t.Context(), token)
	id := uuid.NewString()
	title, prompt := strings.Repeat("a", 200), strings.Repeat("b", 20000)
	for _, tc := range []struct {
		name, title, prompt string
		status              int
		code                string
	}{
		{"padded limits", " " + title + "\t", "\n" + prompt + " ", 404, CodeNotFound},
		{"long title", title + "a", prompt, 400, CodeBadRequest},
		{"long prompt", title, prompt + "b", 400, CodeBadRequest},
		{"blank title", "  ", prompt, 400, CodeBadRequest},
		{"blank prompt", title, "\t", 400, CodeBadRequest},
	} {
		t.Run(tc.name, func(t *testing.T) {
			req := &runsv1.StartRunRequest{RunnerId: id, ProviderAccountId: id, Folder: "/repo", Title: tc.title, Prompt: tc.prompt}
			desktop.request(t, "POST", "/v1/runs", map[string]string{"runnerId": id, "providerAccountId": id, "folder": req.Folder, "title": tc.title, "prompt": tc.prompt}, tc.status)
			if _, err := client.StartRun(ctx, req); codeOf(err) != tc.code {
				t.Fatalf("Connect got %s, want %s", codeOf(err), tc.code)
			}
		})
	}
}
