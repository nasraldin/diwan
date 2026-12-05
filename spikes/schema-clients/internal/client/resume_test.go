package client

import (
	"context"
	"net"
	"net/http"
	"testing"
	"time"

	"connectrpc.com/connect/v2"
	"connectrpc.com/connect/v2/connecthttp"

	eventsv1 "spikes/schema-clients/gen/go/spike/events/v1"
	"spikes/schema-clients/gen/go/spike/events/v1/eventsv1connect"
	"spikes/schema-clients/internal/chaos"
	"spikes/schema-clients/internal/eventlog"
	"spikes/schema-clients/internal/server"
)

func listen(t *testing.T) net.Listener {
	t.Helper()
	var lc net.ListenConfig
	ln, err := lc.Listen(t.Context(), "tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	return ln
}

// start runs a log with `seed` events, a feed, the server and a chaos proxy in front of it;
// it returns the proxy's URL.
func start(t *testing.T, ctx context.Context, seed int, cfg chaos.Config) (string, *chaos.Proxy) {
	t.Helper()
	log := eventlog.New()
	for range seed {
		log.Append("seed", nil, time.Now())
	}
	go eventlog.Feed(ctx, log, 5*time.Millisecond, 300*time.Millisecond, 700*time.Millisecond)
	api := listen(t)
	svc := &server.Service{Log: log, Heartbeat: 200 * time.Millisecond}
	go func() { _ = server.Serve(ctx, api, server.Handler(svc, nil), nil) }()
	front := listen(t)
	cfg.Upstream = api.Addr().String()
	proxy := chaos.New(cfg)
	go func() { _ = proxy.Serve(ctx, front) }()
	return "http://" + front.Addr().String(), proxy
}

func h2c() *http.Client {
	// SendPingTimeout and PingTimeout make the transport ping a silent connection and drop it if
	// the ping is not answered. Without them a stalled HTTP/2 connection is reused for every new
	// stream until TCP gives up (measured in this spike: 15 silences for 3 stalls).
	transport := &http.Transport{
		Protocols: new(http.Protocols),
		HTTP2:     &http.HTTP2Config{SendPingTimeout: 500 * time.Millisecond, PingTimeout: 500 * time.Millisecond},
	}
	transport.Protocols.SetUnencryptedHTTP2(true)
	return &http.Client{Transport: transport}
}

// checkOnceInOrder fails unless got is exactly 1, 2, …, target.
func checkOnceInOrder(t *testing.T, got []uint64, target int) {
	t.Helper()
	if len(got) != target {
		t.Fatalf("received %d events, want %d", len(got), target)
	}
	for i, s := range got {
		if s != uint64(i)+1 {
			t.Fatalf("event %d has sequence %d", i, s)
		}
	}
}

// TestFollowResumesWithNoGapAndNoRepeat follows the stream through resets and stalls, over the
// Connect protocol on HTTP/1.1 and over gRPC on HTTP/2, and checks every sequence number from
// 1 to the target arrives exactly once, in order.
func TestFollowResumesWithNoGapAndNoRepeat(t *testing.T) {
	cases := []struct {
		name   string
		client func(base string) eventsv1connect.EventServiceClient
		stalls float64
	}{
		{"connect-http1", func(base string) eventsv1connect.EventServiceClient {
			return eventsv1connect.NewEventServiceClient(connect.NewClient(connecthttp.NewTransport(&http.Client{}, base)))
		}, 0.3},
		{"grpc-h2c", func(base string) eventsv1connect.EventServiceClient {
			return eventsv1connect.NewEventServiceClient(connect.NewClient(connecthttp.NewTransport(h2c(), base, connecthttp.WithGRPC())))
		}, 0.3},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			ctx, cancel := context.WithTimeout(t.Context(), 60*time.Second)
			defer cancel()
			base, proxy := start(t, ctx, 300, chaos.Config{
				MinLife: 150 * time.Millisecond, MaxLife: 600 * time.Millisecond,
				StallRatio: tc.stalls, StallFor: 5 * time.Second,
			})
			const target = 1500
			var got []uint64
			stats, err := Follow(ctx, tc.client(base), 0, 800*time.Millisecond, 20*time.Millisecond,
				func(e *eventsv1.Event) bool {
					got = append(got, e.GetSequence())
					return e.GetSequence() < target
				})
			if err != nil {
				t.Fatalf("Follow: %v (stats %+v)", err, stats)
			}
			checkOnceInOrder(t, got, target)
			counts := proxy.Counts()
			if counts.Resets == 0 || (tc.stalls > 0 && counts.Stalls == 0) || stats.Connections < 3 {
				t.Fatalf("the connection was not broken enough to test resuming: %+v %+v", counts, stats)
			}
			t.Logf("%s: %d events, %+v, proxy %+v", tc.name, len(got), stats, counts)
		})
	}
}

func TestStreamRefusesASequenceBeyondTheLog(t *testing.T) {
	ctx, cancel := context.WithTimeout(t.Context(), 10*time.Second)
	defer cancel()
	base, _ := start(t, ctx, 3, chaos.Config{MinLife: time.Hour, MaxLife: time.Hour})
	events := eventsv1connect.NewEventServiceClient(connect.NewClient(connecthttp.NewTransport(&http.Client{}, base)))
	_, err := Follow(ctx, events, 1_000_000, time.Second, 10*time.Millisecond,
		func(*eventsv1.Event) bool { return true })
	if connect.CodeOf(err) != connect.CodeOutOfRange {
		t.Fatalf("Follow beyond the log: %v, want out_of_range", err)
	}
}
