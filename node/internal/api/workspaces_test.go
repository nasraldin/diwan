package api

import (
	"context"
	"strings"
	"sync"
	"testing"
	"time"

	"connectrpc.com/connect/v2"
	"connectrpc.com/connect/v2/connecthttp"
	"google.golang.org/protobuf/proto"
	"google.golang.org/protobuf/reflect/protoreflect"

	"node/internal/auth"
	domainv1 "node/internal/gen/app/domain/v1"
	ownerv1 "node/internal/gen/app/owner/v1"
	"node/internal/gen/app/owner/v1/ownerv1connect"
	peoplev1 "node/internal/gen/app/people/v1"
	usagev1 "node/internal/gen/app/usage/v1"
	"node/internal/gen/app/usage/v1/usagev1connect"
	workspacesv1 "node/internal/gen/app/workspaces/v1"
	"node/internal/gen/app/workspaces/v1/workspacesv1connect"
)

// The cases of apps/server/src/routes/workspaces.test.ts (updateOwner and workspaces) and
// usage.test.ts, carried by name, and the ADR-0032 cases the TypeScript server had no people for.

// recorded is the event log as the services see it: the events, in the order appended.
type recorded struct {
	mu   sync.Mutex
	list []auth.Event
}

func (r *recorded) Append(_ context.Context, _ auth.Executor, events ...auth.Event) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.list = append(r.list, events...)
	return nil
}

func (r *recorded) types() []string {
	r.mu.Lock()
	defer r.mu.Unlock()
	out := []string{}
	for _, e := range r.list {
		out = append(out, e.Type)
	}
	return out
}

func (r *recorded) reset() { r.mu.Lock(); r.list = nil; r.mu.Unlock() }

// homeNode is the API with DIW-966's services, recording the events they publish.
type homeNode struct {
	*node
	events     *recorded
	workspaces workspacesv1connect.WorkspaceServiceClient
	owner      ownerv1connect.OwnerServiceClient
	usage      usagev1connect.UsageServiceClient
}

func newHomeNode(t *testing.T, at time.Time) *homeNode {
	t.Helper()
	events := &recorded{}
	clock := &testClock{at: at}
	n := newNodeOn(t, database(t), clock, testFactors(t), func(o *Options) {
		o.Services.Auth.Auth.Events = events
		o.Services.Workspaces.Store.Events = events
	})
	client := connect.NewClient(connecthttp.NewTransport(n.http, n.url))
	return &homeNode{
		node: n, events: events, workspaces: workspacesv1connect.NewWorkspaceServiceClient(client),
		owner: ownerv1connect.NewOwnerServiceClient(client), usage: usagev1connect.NewUsageServiceClient(client),
	}
}

func homeRequest() *workspacesv1.CreateWorkspaceRequest {
	r := &workspacesv1.CreateWorkspaceRequest{Name: "Home", Icon: "Home", DefaultPresetId: "balanced"}
	setColour(r, "tile/indigo")
	return r
}

// setColour sets the request's colour field by its number in the schema (2).
func setColour(r *workspacesv1.CreateWorkspaceRequest, v string) {
	m := r.ProtoReflect()
	m.Set(m.Descriptor().Fields().ByNumber(2), protoreflect.ValueOfString(v))
}

func ptr[T any](v T) *T { return &v }

func TestUpdateOwnerFirstRunB2(t *testing.T) {
	t.Run("changes the timezone, working hours and update preference, and publishes owner.updated", updateOwnerFirstRunB2Case1)
	t.Run("changes only the fields sent", updateOwnerFirstRunB2Case2)
	t.Run("refuses an empty change, an unknown timezone and a signed-out caller", updateOwnerFirstRunB2Case3)
}

func updateOwnerFirstRunB2Case1(t *testing.T) {
	n := newHomeNode(t, time.Date(2026, 11, 22, 9, 0, 0, 0, time.UTC))
	ctx := as(t.Context(), n.signUpOwner(t).GetTokens().GetAccessToken())
	n.events.reset()
	res, err := n.owner.UpdateOwner(ctx, &ownerv1.UpdateOwnerRequest{
		Timezone:         ptr("Europe/London"),
		WorkingHours:     &domainv1.WeeklyWindow{Days: []int32{1, 2, 3, 4, 5}, Start: "08:30", End: "17:00"},
		UpdatePreference: ptr("needs_me_only"),
	})
	if err != nil {
		t.Fatal(err)
	}
	o := res.GetOwner()
	if o.GetTimezone() != "Europe/London" || o.GetUpdatePreference() != "needs_me_only" ||
		!proto.Equal(o.GetWorkingHours(), &domainv1.WeeklyWindow{Days: []int32{1, 2, 3, 4, 5}, Start: "08:30", End: "17:00"}) {
		t.Fatalf("%v", o)
	}
	if got := n.events.types(); len(got) != 1 || got[0] != "owner.updated" {
		t.Fatalf("events %v", got)
	}
	published, ok := n.events.list[0].Payload.(*domainv1.Owner)
	if !ok || !proto.Equal(published, o) {
		t.Fatalf("payload %+v want %v", n.events.list[0].Payload, o)
	}
	got, err := n.owner.GetOwner(ctx, &ownerv1.GetOwnerRequest{})
	if err != nil || !proto.Equal(got.GetOwner(), o) {
		t.Fatalf("read back: %v %v", got, err)
	}
}

func updateOwnerFirstRunB2Case2(t *testing.T) {
	n := newHomeNode(t, time.Date(2026, 11, 22, 9, 0, 0, 0, time.UTC))
	ctx := as(t.Context(), n.signUpOwner(t).GetTokens().GetAccessToken())
	res, err := n.owner.UpdateOwner(ctx, &ownerv1.UpdateOwnerRequest{UpdatePreference: ptr("everything")})
	if err != nil {
		t.Fatal(err)
	}
	w := res.GetOwner().GetWorkingHours()
	if res.GetOwner().GetUpdatePreference() != "everything" || w.GetStart() != "09:00" || w.GetEnd() != "18:00" ||
		len(w.GetDays()) != 5 || w.GetDays()[0] != 7 || res.GetOwner().GetTimezone() != "Asia/Dubai" {
		t.Fatalf("%v", res.GetOwner())
	}
}

func updateOwnerFirstRunB2Case3(t *testing.T) {
	n := newHomeNode(t, time.Date(2026, 11, 22, 9, 0, 0, 0, time.UTC))
	ctx := as(t.Context(), n.signUpOwner(t).GetTokens().GetAccessToken())
	_, err := n.owner.UpdateOwner(ctx, &ownerv1.UpdateOwnerRequest{})
	if body := ApiErrorOf(err); body.GetCode() != CodeBadRequest || body.GetIssues()[0].GetMessage() != "validation.nothingToUpdate" {
		t.Fatalf("empty: %v", err)
	}
	for _, zone := range []string{"Mars/Olympus", "Local", ""} {
		_, err := n.owner.UpdateOwner(ctx, &ownerv1.UpdateOwnerRequest{Timezone: ptr(zone)})
		if codeOf(err) != CodeBadRequest {
			t.Fatalf("zone %q: %v", zone, err)
		}
	}
	if _, err := n.owner.UpdateOwner(t.Context(), &ownerv1.UpdateOwnerRequest{Timezone: ptr("Asia/Dubai")}); codeOf(err) != CodeUnauthorized {
		t.Fatalf("anonymous: %v", err)
	}
}

func TestWorkspacesFirstRunB3(t *testing.T) {
	t.Run("is empty until the first workspace is created, then lists it and publishes workspace.updated", workspacesFirstRunB3Case1)
	t.Run("refuses a second workspace with the same name, ignoring case, and writes nothing", workspacesFirstRunB3Case2)
	t.Run("accepts only the library's colours and icons, a name of 1–40 characters and a preset", workspacesFirstRunB3Case3)
	t.Run("two creates at once: one wins, the other is told the name is taken", workspacesFirstRunB3Case4)
}

func workspacesFirstRunB3Case1(t *testing.T) {
	n := newHomeNode(t, time.Date(2026, 11, 22, 9, 0, 0, 0, time.UTC))
	ctx := as(t.Context(), n.signUpOwner(t).GetTokens().GetAccessToken())
	list, err := n.workspaces.ListWorkspaces(ctx, &workspacesv1.ListWorkspacesRequest{})
	if err != nil || len(list.GetWorkspaces()) != 0 {
		t.Fatalf("%v %v", list, err)
	}
	n.events.reset()
	res, err := n.workspaces.CreateWorkspace(ctx, homeRequest())
	if err != nil {
		t.Fatal(err)
	}
	w := res.GetWorkspace()
	if w.GetName() != "Home" || w.GetColor() != "tile/indigo" || w.GetIcon() != "Home" || w.GetDefaultPresetId() != "balanced" || w.ArchivedAt != nil {
		t.Fatalf("%v", w)
	}
	list, err = n.workspaces.ListWorkspaces(ctx, &workspacesv1.ListWorkspacesRequest{})
	if err != nil || len(list.GetWorkspaces()) != 1 || list.GetWorkspaces()[0].GetId() != w.GetId() {
		t.Fatalf("%v %v", list, err)
	}
	if got := n.events.types(); len(got) != 1 || got[0] != "workspace.updated" {
		t.Fatalf("events %v", got)
	}
	if published := n.events.list[0].Payload.(*domainv1.Workspace); published.GetId() != w.GetId() || published.GetName() != "Home" {
		t.Fatalf("payload %+v", published)
	}
}

func workspacesFirstRunB3Case2(t *testing.T) {
	n := newHomeNode(t, time.Date(2026, 11, 22, 9, 0, 0, 0, time.UTC))
	ctx := as(t.Context(), n.signUpOwner(t).GetTokens().GetAccessToken())
	if _, err := n.workspaces.CreateWorkspace(ctx, homeRequest()); err != nil {
		t.Fatal(err)
	}
	n.events.reset()
	again := homeRequest()
	again.Name = " home "
	if _, err := n.workspaces.CreateWorkspace(ctx, again); codeOf(err) != CodeWorkspaceExists {
		t.Fatalf("%v", err)
	}
	if got := n.events.types(); len(got) != 0 {
		t.Fatalf("events %v", got)
	}
	// The same name typed with a decomposed accent is the same folder name (NFC).
	cafe := homeRequest()
	cafe.Name = "Café"
	if _, err := n.workspaces.CreateWorkspace(ctx, cafe); err != nil {
		t.Fatal(err)
	}
	cafe.Name = "Café"
	if _, err := n.workspaces.CreateWorkspace(ctx, cafe); codeOf(err) != CodeWorkspaceExists {
		t.Fatalf("decomposed: %v", err)
	}
}

func workspacesFirstRunB3Case3(t *testing.T) {
	n := newHomeNode(t, time.Date(2026, 11, 22, 9, 0, 0, 0, time.UTC))
	ctx := as(t.Context(), n.signUpOwner(t).GetTokens().GetAccessToken())
	for i, change := range []func(*workspacesv1.CreateWorkspaceRequest){
		func(r *workspacesv1.CreateWorkspaceRequest) { setColour(r, "#ff0000") },
		func(r *workspacesv1.CreateWorkspaceRequest) { r.Icon = "Skull" },
		func(r *workspacesv1.CreateWorkspaceRequest) { r.Name = "  " },
		func(r *workspacesv1.CreateWorkspaceRequest) { r.Name = strings.Repeat("x", 41) },
		func(r *workspacesv1.CreateWorkspaceRequest) { r.DefaultPresetId = "yolo" },
		func(r *workspacesv1.CreateWorkspaceRequest) { r.Name = "Work/Home" },
		func(r *workspacesv1.CreateWorkspaceRequest) { r.Name = ".." },
		func(r *workspacesv1.CreateWorkspaceRequest) { r.Name = ".hidden" },
		func(r *workspacesv1.CreateWorkspaceRequest) { r.Name = "C:" },
		func(r *workspacesv1.CreateWorkspaceRequest) { r.Name = "Tab\there" },
	} {
		req := homeRequest()
		change(req)
		if _, err := n.workspaces.CreateWorkspace(ctx, req); codeOf(err) != CodeBadRequest {
			t.Fatalf("case %d (%v): %v", i, req, err)
		}
	}
	if _, err := n.workspaces.CreateWorkspace(t.Context(), homeRequest()); codeOf(err) != CodeUnauthorized {
		t.Fatalf("anonymous: %v", err)
	}
}

func workspacesFirstRunB3Case4(t *testing.T) {
	n := newHomeNode(t, time.Date(2026, 11, 22, 9, 0, 0, 0, time.UTC))
	token := n.signUpOwner(t).GetTokens().GetAccessToken()
	errs := make([]error, 4)
	var wg sync.WaitGroup
	for i := range errs {
		// One ClientContext (and client) per call: Connect mutates both under the call.
		ctx := as(t.Context(), token)
		client := workspacesv1connect.NewWorkspaceServiceClient(connect.NewClient(connecthttp.NewTransport(n.http, n.url)))
		wg.Go(func() { _, errs[i] = client.CreateWorkspace(ctx, homeRequest()) })
	}
	wg.Wait()
	won := 0
	for _, err := range errs {
		switch codeOf(err) {
		case "":
			won++
		case CodeWorkspaceExists:
		default:
			t.Fatalf("%v", err)
		}
	}
	if won != 1 {
		t.Fatalf("%d won", won)
	}
}

// join invites an address with a role and signs the new person in; their context.
func (n *homeNode) join(t *testing.T, ownerCtx context.Context, email, role string) (context.Context, string) {
	t.Helper()
	inv, err := n.people.Invite(ownerCtx, &peoplev1.InviteRequest{Email: email, Role: role})
	if err != nil {
		t.Fatal(err)
	}
	joined, err := n.people.AcceptInvitation(t.Context(), &peoplev1.AcceptInvitationRequest{
		Token: inv.GetToken(), FullName: "Sam " + role, PreferredName: "Sam", Password: "another long passphrase", Device: mac,
	})
	if err != nil {
		t.Fatal(err)
	}
	return as(t.Context(), joined.GetSignIn().GetTokens().GetAccessToken()), joined.GetPerson().GetId()
}

// ADR-0032 for workspaces, the owner profile and usage: who may do what, refused as forbidden.
func TestWhoMayUseWorkspacesTheOwnerProfileAndUsage(t *testing.T) {
	n := newHomeNode(t, time.Date(2026, 11, 22, 9, 0, 0, 0, time.UTC))
	a := &authority{n: n, owner: as(t.Context(), n.signUpOwner(t).GetTokens().GetAccessToken())}
	a.admin, _ = n.join(t, a.owner, "admin@example.com", "admin")
	a.member, a.memberID = n.join(t, a.owner, "member@example.com", "member")
	a.viewer, _ = n.join(t, a.owner, "viewer@example.com", "viewer")
	t.Run("an Admin makes workspaces and sees every one", a.case1)
	t.Run("a Member or a Viewer makes none", a.case2)
	t.Run("a Member sees only the workspaces granted to them, while the grant holds", a.case3)
	t.Run("only the first account reads or changes the owner profile", a.case4)
	t.Run("an Owner or Admin reads usage; a Member or Viewer does not", a.case5)
	t.Run("a person whose role is lowered loses what the role gave", a.case6)
}

// authority is an installation with one person of each role.
type authority struct {
	n                            *homeNode
	owner, admin, member, viewer context.Context
	memberID                     string
}

func (a *authority) case1(t *testing.T) {
	if _, err := a.n.workspaces.CreateWorkspace(a.admin, homeRequest()); err != nil {
		t.Fatal(err)
	}
	work := homeRequest()
	work.Name = "Work"
	if _, err := a.n.workspaces.CreateWorkspace(a.owner, work); err != nil {
		t.Fatal(err)
	}
	list, err := a.n.workspaces.ListWorkspaces(a.admin, &workspacesv1.ListWorkspacesRequest{})
	if err != nil || len(list.GetWorkspaces()) != 2 {
		t.Fatalf("%v %v", list, err)
	}
}

func (a *authority) case2(t *testing.T) {
	for _, ctx := range []context.Context{a.member, a.viewer} {
		req := homeRequest()
		req.Name = "Mine"
		if _, err := a.n.workspaces.CreateWorkspace(ctx, req); codeOf(err) != CodeForbidden {
			t.Fatalf("%v", err)
		}
	}
}

func (a *authority) case3(t *testing.T) {
	list, err := a.n.workspaces.ListWorkspaces(a.member, &workspacesv1.ListWorkspacesRequest{})
	if err != nil || len(list.GetWorkspaces()) != 0 {
		t.Fatalf("before a grant: %v %v", list, err)
	}
	var homeID, ownerID string
	if err := a.n.pool.QueryRow(t.Context(), `SELECT id::text FROM workspaces WHERE name = 'Home'`).Scan(&homeID); err != nil {
		t.Fatal(err)
	}
	if err := a.n.pool.QueryRow(t.Context(), `SELECT owner_id::text FROM owner`).Scan(&ownerID); err != nil {
		t.Fatal(err)
	}
	if _, err := a.n.pool.Exec(t.Context(), `INSERT INTO memberships (id, user_id, workspace_id, granted_by) VALUES (gen_random_uuid(), $1, $2, $3)`, a.memberID, homeID, ownerID); err != nil {
		t.Fatal(err)
	}
	list, err = a.n.workspaces.ListWorkspaces(a.member, &workspacesv1.ListWorkspacesRequest{})
	if err != nil || len(list.GetWorkspaces()) != 1 || list.GetWorkspaces()[0].GetId() != homeID {
		t.Fatalf("granted Home: %v %v", list, err)
	}
	if _, err := a.n.pool.Exec(t.Context(), `UPDATE memberships SET revoked_at = now() WHERE user_id = $1`, a.memberID); err != nil {
		t.Fatal(err)
	}
	list, err = a.n.workspaces.ListWorkspaces(a.member, &workspacesv1.ListWorkspacesRequest{})
	if err != nil || len(list.GetWorkspaces()) != 0 {
		t.Fatalf("after the grant is revoked: %v %v", list, err)
	}
}

func (a *authority) case4(t *testing.T) {
	for _, ctx := range []context.Context{a.admin, a.member} {
		if _, err := a.n.owner.GetOwner(ctx, &ownerv1.GetOwnerRequest{}); codeOf(err) != CodeForbidden {
			t.Fatalf("get: %v", err)
		}
		if _, err := a.n.owner.UpdateOwner(ctx, &ownerv1.UpdateOwnerRequest{Timezone: ptr("UTC")}); codeOf(err) != CodeForbidden {
			t.Fatalf("update: %v", err)
		}
	}
	if _, err := a.n.owner.GetOwner(a.owner, &ownerv1.GetOwnerRequest{}); err != nil {
		t.Fatal(err)
	}
}

func (a *authority) case5(t *testing.T) {
	for _, ctx := range []context.Context{a.owner, a.admin} {
		if _, err := a.n.usage.GetUsage(ctx, &usagev1.GetUsageRequest{}); err != nil {
			t.Fatal(err)
		}
	}
	for _, ctx := range []context.Context{a.member, a.viewer} {
		if _, err := a.n.usage.GetUsage(ctx, &usagev1.GetUsageRequest{}); codeOf(err) != CodeForbidden {
			t.Fatalf("%v", err)
		}
	}
}

func (a *authority) case6(t *testing.T) {
	var adminID string
	if err := a.n.pool.QueryRow(t.Context(), `SELECT id::text FROM users WHERE email = 'admin@example.com'`).Scan(&adminID); err != nil {
		t.Fatal(err)
	}
	if _, err := a.n.people.ChangeRole(a.owner, &peoplev1.ChangeRoleRequest{PersonId: adminID, Role: "viewer"}); err != nil {
		t.Fatal(err)
	}
	req := homeRequest()
	req.Name = "After"
	if _, err := a.n.workspaces.CreateWorkspace(a.admin, req); codeOf(err) != CodeForbidden {
		t.Fatalf("lowered to viewer: %v", err)
	}
}
