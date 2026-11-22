package local

import (
	"context"
	"net"
	"net/http"
	"time"
)

// Host is the HTTP Host local clients send. It is loopback, so the API's host guard accepts it
// (node/internal/api.Guard); browsers never dial the socket or the pipe.
const Host = "localhost"

// BaseURL is the URL prefix a Connect or HTTP client uses with [Transport].
func BaseURL() string { return "http://" + Host }

// Transport dials the local endpoint for every connection. Use it with [BaseURL].
func Transport(e Endpoint) *http.Transport {
	return &http.Transport{
		DialContext: func(ctx context.Context, _, _ string) (net.Conn, error) {
			return Dial(ctx, e)
		},
		DisableCompression: true,
	}
}

// Client is an HTTP client that reaches the node only through the local endpoint.
func Client(e Endpoint, timeout time.Duration) *http.Client {
	return &http.Client{Transport: Transport(e), Timeout: timeout}
}
