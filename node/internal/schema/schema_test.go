package schema

import (
	"encoding/json"
	"os"
	"path/filepath"
	"reflect"
	"slices"
	"strings"
	"testing"

	validatepb "buf.build/gen/go/bufbuild/protovalidate/protocolbuffers/go/buf/validate"
	"buf.build/go/protovalidate"
	"google.golang.org/protobuf/proto"
	"google.golang.org/protobuf/reflect/protoreflect"
	"google.golang.org/protobuf/reflect/protoregistry"
	"google.golang.org/protobuf/types/descriptorpb"

	_ "node/internal/gen/app/domain/v1" // registers the domain schema
	identityv1 "node/internal/gen/app/identity/v1"
)

// fixture is packages/api-client/testdata/proto-parity.json, written from packages/contracts by
// its proto-parity test: the lists the schema must cover and every sample as Zod writes it.
type fixture struct {
	Entities              []string `json:"entities"`
	RunEventTypes         []string `json:"runEventTypes"`
	NotificationEventIDs  []string `json:"notificationEventIds"`
	DomainEventTypes      []string `json:"domainEventTypes"`
	ValidationMessageKeys []string `json:"validationMessageKeys"`
	Fixtures              []struct {
		Schema string          `json:"schema"`
		JSON   json.RawMessage `json:"json"`
	} `json:"fixtures"`
}

const domain = "app.domain.v1."

func load(t *testing.T) fixture {
	t.Helper()
	raw, err := os.ReadFile(filepath.Join("..", "..", "..", "packages", "api-client", "testdata", "proto-parity.json"))
	if err != nil {
		t.Fatal(err)
	}
	var f fixture
	if err := json.Unmarshal(raw, &f); err != nil {
		t.Fatal(err)
	}
	return f
}

func message(t *testing.T, name string) protoreflect.MessageType {
	t.Helper()
	mt, err := protoregistry.GlobalTypes.FindMessageByName(protoreflect.FullName(domain + name))
	if err != nil {
		t.Fatalf("no message %s%s in the schema", domain, name)
	}
	return mt
}

// pascal turns a value such as "tool_call" or "provider_account.updated" into "ToolCall" or
// "ProviderAccountUpdated": the name of its variant message.
func pascal(value string) string {
	var b strings.Builder
	for _, part := range strings.FieldsFunc(value, func(r rune) bool { return r == '_' || r == '.' }) {
		b.WriteString(strings.ToUpper(part[:1]) + part[1:])
	}
	return b.String()
}

// valuesOf is the `in` list of a string field's rule.
func valuesOf(t *testing.T, mt protoreflect.MessageType, field string) []string {
	t.Helper()
	fd := mt.Descriptor().Fields().ByName(protoreflect.Name(field))
	if fd == nil {
		t.Fatalf("%s has no field %s", mt.Descriptor().FullName(), field)
	}
	opts, _ := fd.Options().(*descriptorpb.FieldOptions)
	rules, _ := proto.GetExtension(opts, validatepb.E_Field).(*validatepb.FieldRules)
	return rules.GetString().GetIn()
}

func TestTheSchemaCoversEveryEntityEventAndKey(t *testing.T) {
	f := load(t)
	for _, name := range f.Entities {
		message(t, name)
	}
	if got := valuesOf(t, message(t, "RunEvent"), "type"); !slices.Equal(got, f.RunEventTypes) {
		t.Errorf("RunEvent.type = %v, want the 12 normalised types %v", got, f.RunEventTypes)
	}
	for _, typ := range f.RunEventTypes {
		message(t, "RunEvent"+pascal(typ))
	}
	if got := valuesOf(t, message(t, "Notification"), "event"); !slices.Equal(got, f.NotificationEventIDs) {
		t.Errorf("Notification.event = %v, want the 19 event ids %v", got, f.NotificationEventIDs)
	}
	if got := valuesOf(t, message(t, "DomainEvent"), "type"); !slices.Equal(got, f.DomainEventTypes) {
		t.Errorf("DomainEvent.type = %v, want the 10 variants %v", got, f.DomainEventTypes)
	}
	for _, typ := range f.DomainEventTypes {
		message(t, "DomainEvent"+pascal(typ))
	}
	if got := valuesOf(t, message(t, "ValidationMessage"), "key"); !slices.Equal(got, f.ValidationMessageKeys) {
		t.Errorf("ValidationMessage.key differs from packages/contracts' ValidationMessage:\n got %v\nwant %v", got, f.ValidationMessageKeys)
	}
	if len(f.Entities) != 24 || len(f.RunEventTypes) != 12 || len(f.NotificationEventIDs) != 19 || len(f.DomainEventTypes) != 10 {
		t.Errorf("the fixture's lists changed size: %d entities, %d run event types, %d notification ids, %d domain events",
			len(f.Entities), len(f.RunEventTypes), len(f.NotificationEventIDs), len(f.DomainEventTypes))
	}
}

// Every sample, read into its message (and, for a union, into its envelope and its typed
// variant), passes the schema's rules and is written back as exactly the JSON Zod wrote.
func TestEverySampleRoundTripsToTheSameJSON(t *testing.T) {
	validator, err := protovalidate.New()
	if err != nil {
		t.Fatal(err)
	}
	for _, s := range load(t).Fixtures {
		typ, names := messagesFor(s.Schema, s.JSON)
		for _, name := range names {
			t.Run(name+"/"+typ, func(t *testing.T) { roundTrip(t, validator, name, s.JSON) })
		}
	}
}

// messagesFor is the sample's type, if it has one, and the messages it is read into: its own, and
// for a RunEvent or DomainEvent also the typed variant of its type.
func messagesFor(schema string, sample json.RawMessage) (string, []string) {
	var head struct {
		Type string `json:"type"`
	}
	_ = json.Unmarshal(sample, &head)
	if schema == "RunEvent" || schema == "DomainEvent" {
		return head.Type, []string{schema, schema + pascal(head.Type)}
	}
	return head.Type, []string{schema}
}

func roundTrip(t *testing.T, validator protovalidate.Validator, name string, sample json.RawMessage) {
	t.Helper()
	m := message(t, name).New().Interface()
	if err := UnmarshalJSON(sample, m); err != nil {
		t.Fatalf("read: %v", err)
	}
	if err := validator.Validate(m); err != nil {
		t.Fatalf("a valid sample breaks the schema's rules: %v", err)
	}
	out, err := MarshalJSON(m)
	if err != nil {
		t.Fatal(err)
	}
	var want, got any
	_ = json.Unmarshal(sample, &want)
	_ = json.Unmarshal(out, &got)
	if !reflect.DeepEqual(want, got) {
		t.Fatalf("written back differently:\n got %s\nwant %s", out, sample)
	}
}

// A nullable field left unset is written as null, an omit-when-empty one is left out, and an
// ordinary field with presence is left out; reading null gives unset.
func TestNullsAndOmissionsBothWays(t *testing.T) {
	m := &identityv1.Membership{
		Id: "00000000-0000-4000-8000-000000000001", UserId: "00000000-0000-4000-8000-000000000002",
		WorkspaceId: proto.String("00000000-0000-4000-8000-000000000003"),
		GrantedBy:   "00000000-0000-4000-8000-000000000002", GrantedAt: "2026-11-22T07:00:00Z",
	}
	out, err := MarshalJSON(m)
	if err != nil {
		t.Fatal(err)
	}
	var got map[string]any
	_ = json.Unmarshal(out, &got)
	if v, ok := got["revokedAt"]; !ok || v != nil {
		t.Errorf("revokedAt (nullable, unset) = %v, present %t; want null", v, ok)
	}
	if _, ok := got["projectId"]; ok {
		t.Errorf("projectId (optional, unset) was written: %s", out)
	}
	var back identityv1.Membership
	if err := UnmarshalJSON(out, &back); err != nil || back.RevokedAt != nil || !proto.Equal(&back, m) {
		t.Fatalf("read back %v (%v), want %v", &back, err, m)
	}
	validator, _ := protovalidate.New()
	if err := validator.Validate(&identityv1.Membership{Id: m.Id, UserId: m.UserId, GrantedBy: m.GrantedBy, GrantedAt: m.GrantedAt}); err == nil {
		t.Error("a membership with neither a workspace nor a project was accepted")
	}
	if err := validator.Validate(&identityv1.User{Id: m.Id, FullName: "A", PreferredName: "A", Email: "a@example.com", Role: "superuser", CreatedAt: m.GrantedAt}); err == nil {
		t.Error("a role outside owner, admin, member, viewer was accepted")
	}
}

// The legacy entity suite removes the first field of each valid sample.
// Pin the field by name so a JSON key reorder cannot change the test.
func TestEntityRejectsMissingField(t *testing.T) {
	validator, err := protovalidate.New()
	if err != nil {
		t.Fatal(err)
	}
	f := load(t)
	for _, name := range f.Entities {
		t.Run(name, func(t *testing.T) {
			for _, sample := range f.Fixtures {
				if sample.Schema == name {
					checkMissingField(t, validator, name, sample.JSON)
					return
				}
			}
			t.Fatal("missing entity sample")
		})
	}
}

func checkMissingField(t *testing.T, validator protovalidate.Validator, name string, sample json.RawMessage) {
	t.Helper()
	field := "id"
	switch name {
	case "SetupChecklist", "WorkspaceCodeHostDefaults":
		field = "workspaceId"
	case "ProjectClone":
		field = "projectId"
	case "RunEvent", "UsageRecord":
		field = "runId"
	case "Setting":
		field = "key"
	}
	var data map[string]json.RawMessage
	if err := json.Unmarshal(sample, &data); err != nil {
		t.Fatal(err)
	}
	if _, ok := data[field]; !ok {
		t.Fatalf("sample has no %s", field)
	}
	delete(data, field)
	raw, err := json.Marshal(data)
	if err != nil {
		t.Fatal(err)
	}
	m := message(t, name).New().Interface()
	if err := UnmarshalJSON(raw, m); err != nil {
		t.Fatal(err)
	}
	if validator.Validate(m) == nil {
		t.Errorf("accepted an entity without %s", field)
	}
}
