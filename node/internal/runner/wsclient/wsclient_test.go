package wsclient

import (
	"bufio"
	"context"
	"encoding/binary"
	"encoding/hex"
	"errors"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

// serve runs script on the raw connection of every upgrade, with the request that asked for it.
func serve(t *testing.T, script func(conn net.Conn, reader *bufio.Reader, req *http.Request)) string {
	t.Helper()
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		hijacker, ok := w.(http.Hijacker)
		if !ok {
			http.Error(w, "no hijack", http.StatusInternalServerError)
			return
		}
		conn, rw, err := hijacker.Hijack()
		if err != nil {
			return
		}
		defer func() { _ = conn.Close() }()
		answer := "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n" +
			"Sec-WebSocket-Accept: " + acceptKey(r.Header.Get("Sec-WebSocket-Key")) + "\r\n\r\n"
		if _, err := io.WriteString(conn, answer); err != nil {
			return
		}
		script(conn, rw.Reader, r)
	}))
	t.Cleanup(server.Close)
	return server.URL
}

func serverFrame(fin bool, opcode byte, payload []byte) []byte {
	head := opcode
	if fin {
		head |= 0x80
	}
	frame := []byte{head}
	switch n := len(payload); {
	case n < 126:
		frame = append(frame, byte(n))
	case n <= 0xFFFF:
		frame = binary.BigEndian.AppendUint16(append(frame, 126), uint16(n))
	default:
		frame = binary.BigEndian.AppendUint64(append(frame, 127), uint64(n))
	}
	return append(frame, payload...)
}

// clientFrame reads one frame the client sent and unmasks it; the client must mask.
func clientFrame(t *testing.T, reader *bufio.Reader) (opcode byte, payload []byte) {
	t.Helper()
	var head [2]byte
	if _, err := io.ReadFull(reader, head[:]); err != nil {
		t.Errorf("reading a frame head: %v", err)
		return 0, nil
	}
	if head[1]&0x80 == 0 {
		t.Error("the client sent an unmasked frame")
	}
	size := int(head[1] & 0x7F)
	switch size {
	case 126:
		var ext [2]byte
		_, _ = io.ReadFull(reader, ext[:])
		size = int(binary.BigEndian.Uint16(ext[:]))
	case 127:
		var ext [8]byte
		_, _ = io.ReadFull(reader, ext[:])
		size = int(binary.BigEndian.Uint32(ext[4:])) // the test sizes fit in 32 bits
	}
	var mask [4]byte
	_, _ = io.ReadFull(reader, mask[:])
	payload = make([]byte, size)
	_, _ = io.ReadFull(reader, payload)
	for i := range payload {
		payload[i] ^= mask[i%4]
	}
	return head[0] & 0x0F, payload
}

func dial(t *testing.T, url string, opts Options) *Conn {
	t.Helper()
	conn, err := Dial(context.Background(), url, opts)
	if err != nil {
		t.Fatalf("Dial: %v", err)
	}
	t.Cleanup(func() { _ = conn.Terminate() })
	return conn
}

func TestAcceptKeyIsTheOneTheRFCGives(t *testing.T) {
	// RFC 6455 §1.3.
	if got := acceptKey("dGhlIHNhbXBsZSBub25jZQ=="); got != "s3pPLMBiTxaQ9kYGzzhZRbK+xOo=" {
		t.Errorf("acceptKey = %q", got)
	}
}

func TestSHA1MatchesTheStandardVectors(t *testing.T) {
	long := strings.Repeat("a", 1_000)
	for message, want := range map[string]string{
		"":                      "da39a3ee5e6b4b0d3255bfef95601890afd80709",
		"abc":                   "a9993e364706816aba3e25717850c26c9cd0d89d",
		strings.Repeat("a", 55): "c1c8bbdc22796e28c0e15163d20899b65621d65a",
		strings.Repeat("a", 56): "c2db330f6083854c99d4b5bfb6e8f29f201be699",
		strings.Repeat("a", 64): "0098ba824b5c16427bd7a1122a5a442a25ec644d",
		long:                    "291e9a6c66994949b57ba5e650361e98fc36b1ba",
	} {
		sum := sha1Sum([]byte(message))
		if got := hex.EncodeToString(sum[:]); got != want {
			t.Errorf("sha1 of %d bytes = %s, want %s", len(message), got, want)
		}
	}
}

func TestDialSendsNoOriginAndExchangesTextMessages(t *testing.T) {
	url := serve(t, func(conn net.Conn, reader *bufio.Reader, req *http.Request) {
		if origin := req.Header.Get("Origin"); origin != "" {
			t.Errorf("the client sent Origin %q", origin)
		}
		opcode, payload := clientFrame(t, reader)
		if opcode != opText {
			t.Errorf("opcode = %d", opcode)
		}
		_, _ = conn.Write(serverFrame(true, opText, append([]byte("echo:"), payload...)))
	})
	conn := dial(t, url, Options{})
	if err := conn.WriteText([]byte("hello")); err != nil {
		t.Fatal(err)
	}
	data, isBinary, err := conn.ReadMessage()
	if err != nil || isBinary || string(data) != "echo:hello" {
		t.Fatalf("ReadMessage = %q, %v, %v", data, isBinary, err)
	}
}

func TestLargeMessagesAreFramedWithBothLengthForms(t *testing.T) {
	for _, size := range []int{125, 126, 65_535, 65_536, 200_000} {
		payload := []byte(strings.Repeat("x", size))
		url := serve(t, func(conn net.Conn, reader *bufio.Reader, _ *http.Request) {
			_, got := clientFrame(t, reader)
			_, _ = conn.Write(serverFrame(true, opText, got))
		})
		conn := dial(t, url, Options{MaxMessage: 1 << 20})
		if err := conn.WriteText(payload); err != nil {
			t.Fatal(err)
		}
		data, _, err := conn.ReadMessage()
		if err != nil || len(data) != size {
			t.Fatalf("size %d: got %d bytes, %v", size, len(data), err)
		}
	}
}

func TestTheCloseCodeAndReasonReachTheCaller(t *testing.T) {
	url := serve(t, func(conn net.Conn, reader *bufio.Reader, _ *http.Request) {
		_, _ = conn.Write(serverFrame(true, opClose, append(binary.BigEndian.AppendUint16(nil, 4401), "refused"...)))
		if opcode, _ := clientFrame(t, reader); opcode != opClose {
			t.Errorf("the client answered a close with opcode %d", opcode)
		}
	})
	conn := dial(t, url, Options{})
	_, _, err := conn.ReadMessage()
	var closeErr *CloseError
	if !errors.As(err, &closeErr) || closeErr.Code != 4401 || closeErr.Reason != "refused" {
		t.Fatalf("err = %v", err)
	}
}

func TestACloseWithoutACodeIsNoStatus(t *testing.T) {
	url := serve(t, func(conn net.Conn, _ *bufio.Reader, _ *http.Request) {
		_, _ = conn.Write(serverFrame(true, opClose, nil))
	})
	_, _, err := dial(t, url, Options{}).ReadMessage()
	var closeErr *CloseError
	if !errors.As(err, &closeErr) || closeErr.Code != StatusNoStatus {
		t.Fatalf("err = %v", err)
	}
}

func TestAPingIsAnsweredAndAFragmentedMessageIsJoined(t *testing.T) {
	ponged := make(chan string, 1)
	url := serve(t, func(conn net.Conn, reader *bufio.Reader, _ *http.Request) {
		_, _ = conn.Write(serverFrame(false, opText, []byte("one ")))
		_, _ = conn.Write(serverFrame(true, opPing, []byte("are you there")))
		_, _ = conn.Write(serverFrame(true, opContinuation, []byte("two")))
		opcode, payload := clientFrame(t, reader)
		if opcode == opPong {
			ponged <- string(payload)
		}
	})
	conn := dial(t, url, Options{})
	data, _, err := conn.ReadMessage()
	if err != nil || string(data) != "one two" {
		t.Fatalf("ReadMessage = %q, %v", data, err)
	}
	select {
	case payload := <-ponged:
		if payload != "are you there" {
			t.Errorf("pong payload = %q", payload)
		}
	case <-time.After(5 * time.Second):
		t.Error("no pong")
	}
}

func TestAMessageOverTheLimitIsRefused(t *testing.T) {
	url := serve(t, func(conn net.Conn, _ *bufio.Reader, _ *http.Request) {
		_, _ = conn.Write(serverFrame(true, opText, []byte(strings.Repeat("x", 100))))
	})
	_, _, err := dial(t, url, Options{MaxMessage: 99}).ReadMessage()
	if !errors.Is(err, ErrTooLarge) {
		t.Fatalf("err = %v", err)
	}
}

func TestFragmentsThatAddUpOverTheLimitAreRefused(t *testing.T) {
	url := serve(t, func(conn net.Conn, _ *bufio.Reader, _ *http.Request) {
		_, _ = conn.Write(serverFrame(false, opText, []byte(strings.Repeat("x", 60))))
		_, _ = conn.Write(serverFrame(true, opContinuation, []byte(strings.Repeat("x", 60))))
	})
	_, _, err := dial(t, url, Options{MaxMessage: 100}).ReadMessage()
	if !errors.Is(err, ErrTooLarge) {
		t.Fatalf("err = %v", err)
	}
}

func TestAMaskedServerFrameIsAProtocolError(t *testing.T) {
	url := serve(t, func(conn net.Conn, _ *bufio.Reader, _ *http.Request) {
		_, _ = conn.Write([]byte{0x81, 0x80, 1, 2, 3, 4})
	})
	if _, _, err := dial(t, url, Options{}).ReadMessage(); err == nil {
		t.Fatal("a masked frame from the server was accepted")
	}
}

func TestCloseSendsTheCodeAndReason(t *testing.T) {
	got := make(chan []byte, 1)
	url := serve(t, func(_ net.Conn, reader *bufio.Reader, _ *http.Request) {
		if opcode, payload := clientFrame(t, reader); opcode == opClose {
			got <- payload
		}
	})
	if err := dial(t, url, Options{}).Close(1000, "stopping"); err != nil {
		t.Fatal(err)
	}
	select {
	case payload := <-got:
		if binary.BigEndian.Uint16(payload) != 1000 || string(payload[2:]) != "stopping" {
			t.Errorf("close payload = %v", payload)
		}
	case <-time.After(5 * time.Second):
		t.Error("the server saw no close")
	}
}

func TestAnAnswerThatIsNotAnUpgradeIsAStatusError(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		http.Error(w, "no", http.StatusForbidden)
	}))
	defer server.Close()
	_, err := Dial(context.Background(), server.URL, Options{})
	var status *StatusError
	if !errors.As(err, &status) || status.Status != http.StatusForbidden {
		t.Fatalf("err = %v", err)
	}
}

func TestARedirectIsNotFollowed(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		http.Redirect(w, r, "http://127.0.0.1:1/elsewhere", http.StatusFound)
	}))
	defer server.Close()
	_, err := Dial(context.Background(), server.URL, Options{})
	var status *StatusError
	if !errors.As(err, &status) || status.Status != http.StatusFound {
		t.Fatalf("err = %v", err)
	}
}

func TestAWrongAcceptKeyIsRefused(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Upgrade", "websocket")
		w.Header().Set("Connection", "Upgrade")
		w.Header().Set("Sec-WebSocket-Accept", "AAAAAAAAAAAAAAAAAAAAAAAAAAA=")
		w.WriteHeader(http.StatusSwitchingProtocols)
	}))
	defer server.Close()
	if _, err := Dial(context.Background(), server.URL, Options{}); err == nil {
		t.Fatal("a wrong Sec-WebSocket-Accept was accepted")
	}
}

func TestDialFailsWhenNothingListens(t *testing.T) {
	listener, err := (&net.ListenConfig{}).Listen(context.Background(), "tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	url := "http://" + listener.Addr().String()
	_ = listener.Close()
	if _, err := Dial(context.Background(), url, Options{HandshakeTimeout: 2 * time.Second}); err == nil {
		t.Fatal("Dial succeeded with nothing listening")
	}
}
