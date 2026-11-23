// Package workspaces holds workspaces (docs/04 Workspace): listing the ones a person may see and
// making them (apps/server/src/workspaces and routes/workspaces.ts, DIW-966). Projects come with
// their own task.
package workspaces

import (
	"context"
	"crypto/rand"
	"errors"
	"fmt"
	"regexp"
	"strings"
	"time"
	"unicode"
	"unicode/utf16"

	"golang.org/x/text/unicode/norm"
	"google.golang.org/protobuf/reflect/protoreflect"

	"node/internal/auth"
	domainv1 "node/internal/gen/app/domain/v1"
)

// Workspace is a top-level grouping (Work, Home) with its own defaults.
type Workspace struct {
	ID, Name, Colour, Icon, DefaultPresetID string
	ArchivedAt                              *time.Time
}

// Message is the workspace as the schema writes it (app.domain.v1.Workspace): what the API
// returns and what workspace.updated carries.
func (w Workspace) Message() *domainv1.Workspace {
	m := &domainv1.Workspace{Id: w.ID, Name: w.Name, Icon: w.Icon, DefaultPresetId: w.DefaultPresetID}
	m.ProtoReflect().Set(workspaceField(fieldColour), protoreflect.ValueOfString(w.Colour))
	if w.ArchivedAt != nil {
		at := w.ArchivedAt.UTC().Format("2006-01-02T15:04:05.000Z07:00")
		m.ArchivedAt = &at
	}
	return m
}

// The workspaces table's columns are the schema's Workspace fields, by name and in order (both
// are docs/04's Workspace), so the queries name them from the schema.
const (
	fieldID = iota + 1
	fieldName
	fieldColour
	fieldIcon
	fieldPreset
	fieldArchived
)

func workspaceField(number protoreflect.FieldNumber) protoreflect.FieldDescriptor {
	return (&domainv1.Workspace{}).ProtoReflect().Descriptor().Fields().ByNumber(number)
}

// columns lists the table's columns for fields, in that order.
func columns(fields ...protoreflect.FieldNumber) string {
	names := make([]string, len(fields))
	for i, f := range fields {
		names[i] = string(workspaceField(f).Name())
	}
	return strings.Join(names, ", ")
}

var (
	selected = columns(fieldID, fieldName, fieldColour, fieldIcon, fieldPreset, fieldArchived)
	inserted = columns(fieldID, fieldName, fieldColour, fieldIcon, fieldPreset)
)

// New is a workspace to make.
type New struct {
	Name, Colour, Icon, DefaultPresetID string
}

// ErrExists: a workspace has this name already, ignoring case (each has its own folder).
var ErrExists = errors.New("workspaces: a workspace has this name already")

// ErrName: the name is not one a folder can have (packages/contracts WorkspaceName).
var ErrName = errors.New("workspaces: not a workspace name")

// Store reads and writes the workspaces table.
type Store struct {
	DB   auth.Beginner
	Auth *auth.Service
	// Events gets workspace.updated in the transaction that makes the workspace; nil publishes
	// nothing.
	Events auth.Events
	Now    func() time.Time
}

func (s *Store) now() time.Time {
	if s.Now != nil {
		return s.Now()
	}
	return time.Now()
}

// List is the workspaces the person may see, oldest first, archived ones included: every one for
// an Owner or Admin; for a Member or Viewer, those granted to them by a membership in force
// (ADR-0032). Projects have no table yet, so a workspace grant is the only one that shows one.
func (s *Store) List(ctx context.Context, userID string) ([]Workspace, error) {
	p, err := auth.PersonOf(ctx, s.DB, userID)
	if err != nil {
		return nil, err
	}
	query := `SELECT ` + selected + ` FROM workspaces ORDER BY created_at, id`
	args := []any{}
	if !p.MayManageWorkspaces() {
		query = `SELECT ` + selected + ` FROM workspaces w WHERE EXISTS (
			SELECT 1 FROM memberships m WHERE m.workspace_id = w.id AND m.user_id = $1 AND m.revoked_at IS NULL)
			ORDER BY created_at, id`
		args = append(args, p.ID)
	}
	rows, err := s.DB.Query(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []Workspace{}
	for rows.Next() {
		var w Workspace
		if err := rows.Scan(&w.ID, &w.Name, &w.Colour, &w.Icon, &w.DefaultPresetID, &w.ArchivedAt); err != nil {
			return nil, err
		}
		out = append(out, w)
	}
	return out, rows.Err()
}

// Create makes a workspace and publishes workspace.updated with it, in one transaction that
// commits only for a session still valid then, and for an Owner or Admin. ErrExists when another
// workspace has the same name, ignoring case: the unique index decides, so two at once cannot
// both win.
func (s *Store) Create(ctx context.Context, c auth.Caller, in New) (*Workspace, error) {
	name, err := Name(in.Name)
	if err != nil {
		return nil, err
	}
	id, err := newID()
	if err != nil {
		return nil, err
	}
	return auth.AsCaller(ctx, s.Auth, c, func(tx auth.Executor, p auth.Person) (*Workspace, error) {
		if !p.MayManageWorkspaces() {
			return nil, auth.ErrForbidden
		}
		w := Workspace{ID: id, Name: name, Colour: in.Colour, Icon: in.Icon, DefaultPresetID: in.DefaultPresetID}
		tag, err := tx.Exec(ctx, `INSERT INTO workspaces (`+inserted+`, created_at)
			VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT DO NOTHING`, w.ID, w.Name, w.Colour, w.Icon, w.DefaultPresetID, s.now())
		if err != nil {
			return nil, fmt.Errorf("workspaces: insert: %w", err)
		}
		if tag.RowsAffected() == 0 {
			return nil, ErrExists
		}
		if s.Events != nil {
			if err := s.Events.Append(ctx, tx, auth.Event{Type: "workspace.updated", Payload: w.Message()}); err != nil {
				return nil, err
			}
		}
		return &w, nil
	})
}

// nameRule is packages/contracts WorkspaceName's characters: no slash, backslash, colon or
// control character, and not starting with a dot (a folder name on every system).
var nameRule = regexp.MustCompile(`^[^./\\:\x00-\x1f\x7f][^/\\:\x00-\x1f\x7f]*$`)

// Name is a workspace name as packages/contracts WorkspaceName reads it: trimmed as JavaScript
// trims (white space and U+FEFF), in NFC (so a decomposed accent is the same name), then 1 to 40
// UTF-16 code units, as Zod counts a string's length, of characters a folder name can hold.
func Name(raw string) (string, error) {
	name := norm.NFC.String(strings.TrimFunc(raw, func(r rune) bool { return unicode.IsSpace(r) || r == '\uFEFF' }))
	if n := len(utf16.Encode([]rune(name))); n < 1 || n > 40 || !nameRule.MatchString(name) {
		return "", ErrName
	}
	return name, nil
}

func newID() (string, error) {
	b := make([]byte, 16)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	b[6] = b[6]&0x0f | 0x40
	b[8] = b[8]&0x3f | 0x80
	return fmt.Sprintf("%x-%x-%x-%x-%x", b[0:4], b[4:6], b[6:8], b[8:10], b[10:16]), nil
}
