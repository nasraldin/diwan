package server

import (
	"context"
	"crypto/tls"
	"errors"
	"net"
	"net/http"
	"time"
)

// TLS says how to serve HTTPS: the certificate, and whether to offer HTTP/1.1 only (each
// stream on its own TCP connection, as a WebSocket is) instead of HTTP/2 and HTTP/1.1.
type TLS struct {
	Cert      tls.Certificate
	HTTP1Only bool
}

// Serve answers on ln until ctx ends: HTTP/1.1 and cleartext HTTP/2 (for gRPC) when t is nil,
// HTTPS otherwise. The spike listens on loopback only; the caller passes a 127.0.0.1 listener.
func Serve(ctx context.Context, ln net.Listener, handler http.Handler, t *TLS) error {
	protocols := new(http.Protocols)
	protocols.SetHTTP1(true)
	srv := &http.Server{Handler: handler, Protocols: protocols, ReadHeaderTimeout: 10 * time.Second}
	if t == nil {
		protocols.SetUnencryptedHTTP2(true)
	} else {
		next := []string{"h2", "http/1.1"}
		if t.HTTP1Only {
			next = []string{"http/1.1"}
		} else {
			protocols.SetHTTP2(true)
		}
		srv.TLSConfig = &tls.Config{Certificates: []tls.Certificate{t.Cert}, MinVersion: tls.VersionTLS12, NextProtos: next}
		ln = tls.NewListener(ln, srv.TLSConfig)
	}
	go func() {
		<-ctx.Done()
		// The serving context has ended; the shutdown gets two seconds of its own.
		shutdown, cancel := context.WithTimeout(context.WithoutCancel(ctx), 2*time.Second)
		defer cancel()
		_ = srv.Shutdown(shutdown)
		_ = srv.Close()
	}()
	if err := srv.Serve(ln); err != nil && !errors.Is(err, http.ErrServerClosed) {
		return err
	}
	return nil
}
