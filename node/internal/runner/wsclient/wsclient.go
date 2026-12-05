// Package wsclient is a WebSocket client (RFC 6455) for the runner channel. It does what the
// channel needs: an outbound upgrade that sends no Origin (native clients send none; the server
// refuses a web origin it does not know), text messages, and the close code the server gives,
// which says whether the runner was refused (4401, ADR-0015).
package wsclient

import (
	"bufio"
	"context"
	"crypto/rand"
	"crypto/tls"
	"encoding/base64"
	"encoding/binary"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"strings"
	"sync"
	"time"
)

// handshakeGUID is the constant RFC 6455 §1.3 mixes into the accept key.
const handshakeGUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"

// Frame opcodes.
const (
	opContinuation byte = 0x0
	opText         byte = 0x1
	opBinary       byte = 0x2
	opClose        byte = 0x8
	opPing         byte = 0x9
	opPong         byte = 0xA
)

// StatusNoStatus is the code of a close frame that carries none (RFC 6455 §7.1.5).
const StatusNoStatus = 1005

// ErrTooLarge means a message was larger than the limit.
var ErrTooLarge = errors.New("wsclient: message too large")

// CloseError is returned by ReadMessage when the peer closes the connection.
type CloseError struct {
	Code   int
	Reason string
}

func (e *CloseError) Error() string { return fmt.Sprintf("websocket closed: %d %s", e.Code, e.Reason) }

// StatusError is returned by Dial when the server answers the upgrade with another status.
type StatusError struct{ Status int }

func (e *StatusError) Error() string {
	return fmt.Sprintf("the server answered the upgrade with status %d", e.Status)
}

// Options say how Dial connects.
type DialContext func(context.Context, string, string) (net.Conn, error)

type Options struct {
	DialContext DialContext
	// HandshakeTimeout is how long connecting and upgrading may take; 10 s when zero.
	HandshakeTimeout time.Duration
	// MaxMessage is the largest message accepted, in bytes; 1 MiB when zero.
	MaxMessage uint32
}

// Conn is a connected WebSocket. One goroutine may read while others write.
type Conn struct {
	rwc        io.ReadWriteCloser
	reader     *bufio.Reader
	maxMessage uint32

	writeMu sync.Mutex
}

// Dial upgrades a connection to rawURL, an http or https URL.
func Dial(ctx context.Context, rawURL string, opts Options) (*Conn, error) {
	timeout := opts.HandshakeTimeout
	if timeout <= 0 {
		timeout = 10 * time.Second
	}
	maxMessage := opts.MaxMessage
	if maxMessage == 0 {
		maxMessage = 1 << 20
	}
	key := make([]byte, 16)
	if _, err := rand.Read(key); err != nil {
		return nil, err
	}
	encodedKey := base64.StdEncoding.EncodeToString(key)

	ctx, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, rawURL, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Connection", "Upgrade")
	req.Header.Set("Upgrade", "websocket")
	req.Header.Set("Sec-WebSocket-Version", "13")
	req.Header.Set("Sec-WebSocket-Key", encodedKey)

	resp, err := upgradeClient(opts.DialContext).Do(req)
	if err != nil {
		return nil, err
	}
	if err := checkUpgrade(resp, encodedKey); err != nil {
		_ = resp.Body.Close()
		return nil, err
	}
	rwc, ok := resp.Body.(io.ReadWriteCloser)
	if !ok {
		_ = resp.Body.Close()
		return nil, errors.New("wsclient: the connection cannot be written to after the upgrade")
	}
	return &Conn{rwc: rwc, reader: bufio.NewReader(rwc), maxMessage: maxMessage}, nil
}

// upgradeClient is an HTTP/1.1 client for one upgrade: it follows no redirect and keeps nothing.
func upgradeClient(dial DialContext) *http.Client {
	if dial == nil {
		dial = (&net.Dialer{}).DialContext
	}
	return &http.Client{
		CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
		Transport: &http.Transport{
			DisableKeepAlives: true,
			// An empty table keeps TLS from negotiating HTTP/2, which has no upgrade.
			TLSNextProto: map[string]func(string, *tls.Conn) http.RoundTripper{},
			DialContext:  dial,
		},
	}
}

func checkUpgrade(resp *http.Response, key string) error {
	if resp.StatusCode != http.StatusSwitchingProtocols {
		return &StatusError{Status: resp.StatusCode}
	}
	if !strings.EqualFold(resp.Header.Get("Upgrade"), "websocket") || resp.Header.Get("Sec-WebSocket-Accept") != acceptKey(key) {
		return errors.New("wsclient: the server's answer to the upgrade is not a WebSocket handshake")
	}
	return nil
}

// ReadMessage reads the next text or binary message. It answers pings itself. When the peer
// closes, it returns a *CloseError.
func (c *Conn) ReadMessage() (data []byte, isBinary bool, err error) {
	var message []byte
	var kind byte
	for {
		fin, opcode, payload, err := c.readFrame()
		if err != nil {
			return nil, false, err
		}
		switch opcode {
		case opPing:
			err = c.writeFrame(opPong, payload)
		case opPong:
		case opClose:
			return nil, false, c.peerClosed(payload)
		case opText, opBinary:
			if kind != 0 {
				return nil, false, errors.New("wsclient: a new message began inside another")
			}
			kind, message = opcode, payload
		case opContinuation:
			message, err = c.continued(kind, message, payload)
		default:
			err = fmt.Errorf("wsclient: unknown frame type %d", opcode)
		}
		if err != nil {
			return nil, false, err
		}
		if fin && opcode <= opBinary {
			return message, kind == opBinary, nil
		}
	}
}

// continued adds a continuation frame's payload to a message in progress.
func (c *Conn) continued(kind byte, message, payload []byte) ([]byte, error) {
	if kind == 0 {
		return nil, errors.New("wsclient: a continuation with nothing to continue")
	}
	if len(message)+len(payload) > int(c.maxMessage) {
		return nil, ErrTooLarge
	}
	return append(message, payload...), nil
}

// peerClosed answers the peer's close frame and reports it.
func (c *Conn) peerClosed(payload []byte) error {
	closeErr := &CloseError{Code: StatusNoStatus}
	if len(payload) >= 2 {
		closeErr.Code = int(binary.BigEndian.Uint16(payload))
		closeErr.Reason = string(payload[2:])
	}
	_ = c.writeFrame(opClose, payload)
	_ = c.rwc.Close()
	return closeErr
}

// readFrame reads one frame. A server frame must not be masked.
func (c *Conn) readFrame() (fin bool, opcode byte, payload []byte, err error) {
	var head [2]byte
	if _, err := io.ReadFull(c.reader, head[:]); err != nil {
		return false, 0, nil, err
	}
	fin, opcode = head[0]&0x80 != 0, head[0]&0x0F
	if head[0]&0x70 != 0 || head[1]&0x80 != 0 {
		return false, 0, nil, errors.New("wsclient: the server sent a frame with reserved bits or a mask")
	}
	size, err := c.frameSize(head[1] & 0x7F)
	if err != nil {
		return false, 0, nil, err
	}
	if opcode >= opClose && (size > 125 || !fin) {
		return false, 0, nil, errors.New("wsclient: a control frame is too long or fragmented")
	}
	payload = make([]byte, size)
	if _, err := io.ReadFull(c.reader, payload); err != nil {
		return false, 0, nil, err
	}
	return fin, opcode, payload, nil
}

// frameSize reads the payload length that follows the first two bytes, refusing one over the limit.
func (c *Conn) frameSize(short byte) (uint64, error) {
	size := uint64(short)
	switch short {
	case 126:
		var ext [2]byte
		if _, err := io.ReadFull(c.reader, ext[:]); err != nil {
			return 0, err
		}
		size = uint64(binary.BigEndian.Uint16(ext[:]))
	case 127:
		var ext [8]byte
		if _, err := io.ReadFull(c.reader, ext[:]); err != nil {
			return 0, err
		}
		size = binary.BigEndian.Uint64(ext[:])
	}
	if size > uint64(c.maxMessage) {
		return 0, ErrTooLarge
	}
	return size, nil
}

// WriteText sends one text message.
func (c *Conn) WriteText(data []byte) error { return c.writeFrame(opText, data) }

// writeFrame sends one whole frame, masked as a client's frames must be.
func (c *Conn) writeFrame(opcode byte, payload []byte) error {
	var mask [4]byte
	if _, err := rand.Read(mask[:]); err != nil {
		return err
	}
	frame := make([]byte, 0, 14+len(payload))
	frame = append(frame, 0x80|opcode)
	switch n := len(payload); {
	case n < 126:
		frame = append(frame, 0x80|byte(n))
	case n <= 0xFFFF:
		frame = binary.BigEndian.AppendUint16(append(frame, 0x80|126), uint16(n))
	default:
		frame = binary.BigEndian.AppendUint64(append(frame, 0x80|127), uint64(n))
	}
	frame = append(frame, mask[:]...)
	for i, b := range payload {
		frame = append(frame, b^mask[i%4])
	}
	c.writeMu.Lock()
	defer c.writeMu.Unlock()
	_, err := c.rwc.Write(frame)
	return err
}

// Close tells the peer the connection is ending, with a status code. It does not wait: the
// peer's own close arrives at ReadMessage as a *CloseError.
func (c *Conn) Close(code uint16, reason string) error {
	// A control frame carries at most 125 bytes: the code and 123 of reason.
	reason = reason[:min(len(reason), 123)]
	payload := binary.BigEndian.AppendUint16(nil, code)
	return c.writeFrame(opClose, append(payload, reason...))
}

// Terminate closes the connection without a closing handshake.
func (c *Conn) Terminate() error { return c.rwc.Close() }
