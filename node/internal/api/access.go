package api

import (
	"container/list"
	"context"
	"net"
	"net/netip"
	"regexp"
	"strings"
	"sync"
	"time"

	"connectrpc.com/connect/v2"
	"google.golang.org/protobuf/proto"
	"google.golang.org/protobuf/reflect/protoreflect"
	"google.golang.org/protobuf/types/descriptorpb"

	"node/internal/auth"
	optionsv1 "node/internal/gen/app/options/v1"
)

// AccessOf is the access rule a method declares in the schema (app.options.v1.access), or nil.
func AccessOf(method protoreflect.MethodDescriptor) *optionsv1.Access {
	if method == nil {
		return nil
	}
	opts, ok := method.Options().(*descriptorpb.MethodOptions)
	if !ok || opts == nil || !proto.HasExtension(opts, optionsv1.E_Access) {
		return nil
	}
	access, _ := proto.GetExtension(opts, optionsv1.E_Access).(*optionsv1.Access)
	if access.GetKind() == optionsv1.AccessKind_ACCESS_KIND_UNSPECIFIED {
		return nil
	}
	return access
}

func methodOf(spec connect.Spec) protoreflect.MethodDescriptor {
	m, _ := spec.Schema.(protoreflect.MethodDescriptor)
	return m
}

// Caller is who is calling: set on every request to a method that is not public.
type Caller struct {
	Session *auth.Session
	// UserID is the person the session's device belongs to.
	UserID string
}

type callerKey struct{}

// CallerFrom is the caller of a method that needs a session; ok is false for a public method.
func CallerFrom(ctx context.Context) (Caller, bool) {
	c, ok := ctx.Value(callerKey{}).(Caller)
	return c, ok
}

var bearer = regexp.MustCompile(`(?i)^Bearer +(\S+)$`)

// BearerToken is the token of an `Authorization: Bearer <token>` header.
func BearerToken(header string) string {
	if m := bearer.FindStringSubmatch(strings.TrimSpace(header)); m != nil {
		return m[1]
	}
	return ""
}

// Authenticator finds a session by its access token and the person its device belongs to.
type Authenticator interface {
	Authenticate(ctx context.Context, accessToken string) (session *auth.Session, userID string, err error)
	Now() time.Time
}

// accessInterceptor applies each method's rule (apps/server/src/auth/hook.ts): a method with no
// rule is refused to everyone (fail closed; a test also refuses one in the schema); a public
// method lets anyone in, after the per-address limit when it declares one; any other needs a
// live session, decided by auth.Decide, answered 401 with the TypeScript server's code.
func accessInterceptor(authn Authenticator, limits *RateLimiter) connect.ServerInterceptor {
	return func(next connect.ServerFunc) connect.ServerFunc {
		return func(ctx context.Context, spec connect.Spec, stream connect.ServerStream) error {
			access := AccessOf(methodOf(spec))
			if access == nil {
				return Problem(connect.CodePermissionDenied, CodeForbidden)
			}
			info, _ := connect.CallInfoForServerContext(ctx)
			if err := limited(access, info, limits); err != nil {
				return err
			}
			if access.GetKind() == optionsv1.AccessKind_ACCESS_KIND_PUBLIC {
				return next(ctx, spec, stream)
			}
			c, err := authorise(ctx, info, authn, access)
			if err != nil {
				return err
			}
			return next(context.WithValue(ctx, callerKey{}, c), spec, stream)
		}
	}
}

// limited refuses a call over its address's limit, for a method that counts against it.
func limited(access *optionsv1.Access, info *connect.CallInfo, limits *RateLimiter) error {
	if !access.GetRateLimited() {
		return nil
	}
	if wait := limits.Take(clientAddress(info)); wait > 0 {
		return retryAfter(CodeRateLimited, wait)
	}
	return nil
}

// authorise finds the caller's session and applies auth.Decide to it for a method that needs one.
func authorise(ctx context.Context, info *connect.CallInfo, authn Authenticator, access *optionsv1.Access) (Caller, error) {
	if authn == nil {
		return Caller{}, unauthorised(info, CodeUnauthorized) // a node serving public methods only
	}
	var c Caller
	if token := tokenOf(info); token != "" {
		var err error
		if c.Session, c.UserID, err = authn.Authenticate(ctx, token); err != nil {
			return Caller{}, err
		}
	}
	kind := "owner"
	if access.GetKind() == optionsv1.AccessKind_ACCESS_KIND_SESSION {
		kind = "session"
	}
	switch auth.Decide(c.Session, authn.Now(), auth.Access{Kind: kind, StepUp: access.GetStepUp()}) {
	case auth.DecisionOK:
		return c, nil
	case auth.DecisionSessionLocked:
		return Caller{}, unauthorised(info, CodeSessionLocked)
	case auth.DecisionReauthRequired:
		return Caller{}, unauthorised(info, CodeReauthRequired)
	default:
		return Caller{}, unauthorised(info, CodeUnauthorized)
	}
}

func tokenOf(info *connect.CallInfo) string {
	if info == nil {
		return ""
	}
	return BearerToken(info.RequestHeader().Get("Authorization"))
}

// unauthorised is a 401 with the challenge RFC 6750 asks for.
func unauthorised(info *connect.CallInfo, code string) error {
	if info != nil {
		info.ResponseHeader().Set("WWW-Authenticate", "Bearer")
	}
	return Problem(connect.CodeUnauthenticated, code)
}

// clientAddress is the caller's IP address, without the port: the transport's peer, never a
// header a client could set (the node is not behind a proxy that would set one).
func clientAddress(info *connect.CallInfo) string {
	if info == nil {
		return ""
	}
	if host, _, err := net.SplitHostPort(info.PeerAddr); err == nil {
		return host
	}
	return info.PeerAddr
}

// RateLimiter is a token bucket per client (sourceKey: an IPv4 address, or an IPv6 /64) for
// unauthenticated sign-in work (sign-in, first account, refresh, accepting an invitation). It is
// the answer to the question DIW-956 left open: the per-account lock stays as the TypeScript
// server has it, and this limit, keyed by the source, stops one client from trying many accounts
// or locking people out quickly.
//
// Its table is a hard cap (MaxBuckets) kept in least-recently-used order, so every Take is O(1):
// a lookup, a move to the front, and, on a full table, one eviction from the back. The back is
// the bucket idle longest; any bucket idle for Burst×Every (a minute by default) has refilled, so
// evicting it changes nothing for its client. Only a client among more than MaxBuckets distinct
// sources within that time can lose a partly used bucket; Resets counts those evictions.
type RateLimiter struct {
	// Burst attempts are allowed at once, refilling at one per Every.
	Burst int
	Every time.Duration
	Now   func() time.Time
	// MaxBuckets caps the table; 0 means DefaultMaxBuckets.
	MaxBuckets int

	mu      sync.Mutex
	order   *list.List // of *bucket, most recently used first
	buckets map[string]*list.Element
	// Evictions counts buckets dropped to make room; Resets those dropped before they had
	// refilled (each gives its client a full bucket again).
	Evictions, Resets int
}

type bucket struct {
	key    string
	tokens float64
	at     time.Time
}

// DefaultMaxBuckets is the table's cap when MaxBuckets is 0.
const DefaultMaxBuckets = 10_000

// sourceKey is the client a request counts against: an IPv4 address (an IPv4-mapped IPv6 address
// as its IPv4 form), or the /64 of an IPv6 address, the smallest block a provider gives one
// customer, so one client cannot get a new bucket from each address it holds.
func sourceKey(address string) string {
	addr, err := netip.ParseAddr(address)
	if err != nil {
		return address
	}
	addr = addr.Unmap().WithZone("")
	if addr.Is4() {
		return addr.String()
	}
	prefix, _ := addr.Prefix(64)
	return prefix.String()
}

// Take uses one attempt for address, or says how long until one is free.
func (l *RateLimiter) Take(address string) time.Duration {
	if l == nil {
		return 0
	}
	l.mu.Lock()
	defer l.mu.Unlock()
	now := l.Now()
	b := l.bucketFor(sourceKey(address), now)
	b.tokens = min(float64(l.Burst), b.tokens+now.Sub(b.at).Seconds()/l.Every.Seconds())
	b.at = now
	if b.tokens >= 1 {
		b.tokens--
		return 0
	}
	return time.Duration((1 - b.tokens) * float64(l.Every))
}

// bucketFor finds key's bucket, or makes it (full), evicting the least recently used bucket
// when the table is at its cap.
func (l *RateLimiter) bucketFor(key string, now time.Time) *bucket {
	if l.buckets == nil {
		l.buckets, l.order = map[string]*list.Element{}, list.New()
	}
	if el, ok := l.buckets[key]; ok {
		l.order.MoveToFront(el)
		return el.Value.(*bucket)
	}
	limit := l.MaxBuckets
	if limit <= 0 {
		limit = DefaultMaxBuckets
	}
	if l.order.Len() >= limit {
		oldest := l.order.Back()
		old := l.order.Remove(oldest).(*bucket)
		delete(l.buckets, old.key)
		l.Evictions++
		if old.tokens+now.Sub(old.at).Seconds()/l.Every.Seconds() < float64(l.Burst) {
			l.Resets++
		}
	}
	b := &bucket{key: key, tokens: float64(l.Burst), at: now}
	l.buckets[key] = l.order.PushFront(b)
	return b
}

// size is the number of buckets kept.
func (l *RateLimiter) size() int {
	l.mu.Lock()
	defer l.mu.Unlock()
	return len(l.buckets)
}
