package auth

import (
	"context"
	"encoding/json"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"

	domainv1 "node/internal/gen/app/domain/v1"
)

// Person is who a session acts for: their id, their role (ADR-0032) and whether they are the
// installation's first account, the one the Owner contract describes.
type Person struct {
	ID, Role string
	First    bool
}

// MayManageWorkspaces is ADR-0032: an Owner or an Admin manages workspaces; a Member or a Viewer
// works in, or reads, the ones granted to them.
func (p Person) MayManageWorkspaces() bool { return p.Role == RoleOwner || p.Role == RoleAdmin }

// PersonOf is the person a session's user id names, for a read; ErrForbidden when they are gone
// or removed (the session was authenticated a moment ago, so this is a race with a removal).
func PersonOf(ctx context.Context, x Executor, userID string) (Person, error) {
	return person(ctx, x, userID, "")
}

func person(ctx context.Context, x Executor, userID, lock string) (Person, error) {
	var p Person
	var removed *time.Time
	err := x.QueryRow(ctx, `SELECT u.id::text, u.role, u.removed_at, EXISTS (SELECT 1 FROM owner o WHERE o.owner_id = u.id)
		FROM users u WHERE u.id = $1`+lock, userID).Scan(&p.ID, &p.Role, &removed, &p.First)
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && removed != nil) {
		return Person{}, ErrForbidden
	}
	return p, err
}

// AsCaller runs work in one transaction once the caller is re-checked under the locks it commits
// with, as every write of the TypeScript server does (apps/server/src/auth/transaction.ts): the
// session must still carry the request's access token and be unlocked, and the person must still
// be in the installation. work gets the person, read under those locks, so a role lowered while
// the request waited is the role it sees.
func AsCaller[T any](ctx context.Context, s *Service, c Caller, work func(tx Executor, p Person) (T, error)) (T, error) {
	return withCaller(ctx, s, c, Access{Kind: "owner"}, func(tx Executor, userID string, _ attemptTable) (T, error) {
		p, err := person(ctx, tx, userID, " FOR SHARE OF u")
		if err != nil {
			var zero T
			return zero, err
		}
		return work(tx, p)
	})
}

// WorkingHours are the owner's working days (ISO, 1 Monday … 7 Sunday) and hours ("09:00"), as
// the owner table and packages/contracts WeeklyWindow keep them.
type WorkingHours struct {
	Days  []int  `json:"days"`
	Start string `json:"start"`
	End   string `json:"end"`
}

// OwnerProfile is the first account as packages/contracts Owner describes it.
type OwnerProfile struct {
	ID, FullName, PreferredName, Email string
	Passkeys                           []Passkey
	Timezone                           string
	WorkingHours                       WorkingHours
	UpdatePreference                   string
	CreatedAt                          time.Time
	TwoStepEnabled                     bool
}

// Message is the owner as the schema writes it (app.domain.v1.Owner): what the API returns and
// what owner.updated carries after a profile change.
func (o *OwnerProfile) Message() *domainv1.Owner {
	out := &domainv1.Owner{
		Id: o.ID, FullName: o.FullName, PreferredName: o.PreferredName, Email: o.Email, Passkeys: []*domainv1.Passkey{},
		Timezone: o.Timezone, UpdatePreference: o.UpdatePreference, CreatedAt: timestampOf(o.CreatedAt), TwoStepEnabled: o.TwoStepEnabled,
		WorkingHours: &domainv1.WeeklyWindow{Start: o.WorkingHours.Start, End: o.WorkingHours.End},
	}
	for _, d := range o.WorkingHours.Days {
		out.WorkingHours.Days = append(out.WorkingHours.Days, int32(min(max(d, 1), 7))) // the schema keeps 1–7
	}
	for i := range o.Passkeys {
		out.Passkeys = append(out.Passkeys, passkeyMessage(&o.Passkeys[i]))
	}
	return out
}

func passkeyMessage(p *Passkey) *domainv1.Passkey {
	out := &domainv1.Passkey{
		Id: p.ID, Name: p.Name, PublicKey: p.PublicKey, Counter: float64(p.Counter), Transports: p.Transports,
		DeviceId: p.DeviceID, DeviceType: p.DeviceType, BackedUp: p.BackedUp, CreatedAt: timestampOf(p.CreatedAt),
	}
	if p.LastUsedAt != nil {
		at := timestampOf(*p.LastUsedAt)
		out.LastUsedAt = &at
	}
	return out
}

func timestampOf(t time.Time) string { return t.UTC().Format("2006-01-02T15:04:05.000Z07:00") }

// OwnerChange is what UpdateOwner may change; nil fields stay as they are.
type OwnerChange struct {
	Timezone         *string
	WorkingHours     *WorkingHours
	UpdatePreference *string
}

// ErrNoOwner: the installation has no first account yet.
var ErrNoOwner = errors.New("auth: no owner")

// Owner reads the first account's profile; ErrForbidden for anyone but the first account
// (ADR-0032: the Owner contract keeps its meaning, and it carries their passkeys).
func (s *Service) Owner(ctx context.Context, userID string) (*OwnerProfile, error) {
	p, err := PersonOf(ctx, s.DB, userID)
	if err != nil {
		return nil, err
	}
	if !p.First {
		return nil, ErrForbidden
	}
	return ownerProfile(ctx, s.DB)
}

// UpdateOwner changes the first account's time zone, working hours or update preference, and
// publishes owner.updated with the profile, in the transaction that changes it. Only the first
// account may.
func (s *Service) UpdateOwner(ctx context.Context, c Caller, change OwnerChange) (*OwnerProfile, error) {
	hours, err := hoursJSON(change.WorkingHours)
	if err != nil {
		return nil, err
	}
	return AsCaller(ctx, s, c, func(tx Executor, p Person) (*OwnerProfile, error) {
		if !p.First {
			return nil, ErrForbidden
		}
		if _, err := tx.Exec(ctx, `UPDATE owner SET
			timezone = coalesce($1, timezone),
			working_hours = coalesce($2::jsonb, working_hours),
			update_preference = coalesce($3, update_preference)
			WHERE id = 1`, change.Timezone, hours, change.UpdatePreference); err != nil {
			return nil, wrap("update owner", err)
		}
		profile, err := ownerProfile(ctx, tx)
		if err != nil {
			return nil, err
		}
		return profile, s.publish(ctx, tx, Event{Type: "owner.updated", Payload: profile.Message()})
	})
}

// hoursJSON is the hours as the owner table keeps them; nil for no change.
func hoursJSON(h *WorkingHours) ([]byte, error) {
	if h == nil {
		return nil, nil
	}
	return json.Marshal(*h)
}

// publish appends events in tx when the service has an event log.
func (s *Service) publish(ctx context.Context, tx Executor, events ...Event) error {
	if s.Events == nil {
		return nil
	}
	return s.Events.Append(ctx, tx, events...)
}

func ownerProfile(ctx context.Context, x Executor) (*OwnerProfile, error) {
	var o OwnerProfile
	var hours []byte
	err := x.QueryRow(ctx, `SELECT owner_id::text, full_name, preferred_name, email, timezone, working_hours,
		update_preference, created_at, totp_secret_ref IS NOT NULL AND totp_confirmed_at IS NOT NULL FROM owner WHERE id = 1`).
		Scan(&o.ID, &o.FullName, &o.PreferredName, &o.Email, &o.Timezone, &hours, &o.UpdatePreference, &o.CreatedAt, &o.TwoStepEnabled)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNoOwner
	}
	if err != nil {
		return nil, err
	}
	if err := json.Unmarshal(hours, &o.WorkingHours); err != nil {
		return nil, err
	}
	if o.Passkeys, err = passkeysOf(ctx, x, o.ID); err != nil {
		return nil, err
	}
	return &o, nil
}
