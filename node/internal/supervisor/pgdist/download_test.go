package pgdist

import (
	"archive/zip"
	"bytes"
	"crypto/sha256"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
)

// Test packages run at once and each may download the archive into the same cache: two
// downloads into one name both succeed and leave the whole file, with nothing else behind.
func TestTwoDownloadsAtOnceBothSucceed(t *testing.T) {
	body := make([]byte, 1<<20)
	for i := range body {
		body[i] = byte(i)
	}
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		_, _ = w.Write(body)
	}))
	defer srv.Close()
	dir := t.TempDir()
	to := filepath.Join(dir, "archive.jar")
	digest := fmt.Sprintf("%x", sha256.Sum256(body))
	var wg sync.WaitGroup
	errs := make([]error, 8)
	for i := range errs {
		wg.Go(func() { errs[i] = download(t.Context(), srv.URL, to, digest) })
	}
	wg.Wait()
	for i, err := range errs {
		if err != nil {
			t.Fatalf("download %d: %v", i, err)
		}
	}
	root, err := os.OpenRoot(dir)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = root.Close() }()
	got, err := root.ReadFile(filepath.Base(to))
	if err != nil {
		t.Fatal(err)
	}
	if len(got) != len(body) {
		t.Fatalf("the file has %d bytes, want %d", len(got), len(body))
	}
	entries, err := os.ReadDir(dir)
	if err != nil {
		t.Fatal(err)
	}
	if len(entries) != 1 {
		t.Fatalf("left behind: %v", entries)
	}
}

func TestDownloadPublishesOnlyACompleteArchive(t *testing.T) {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /complete", func(w http.ResponseWriter, _ *http.Request) {
		_, _ = io.WriteString(w, "complete archive")
	})
	mux.HandleFunc("GET /partial", func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Length", "1000")
		_, _ = io.WriteString(w, "partial archive")
	})
	mux.HandleFunc("GET /wrong", func(w http.ResponseWriter, _ *http.Request) {
		_, _ = io.WriteString(w, "different complete archive")
	})
	server := httptest.NewServer(mux)
	t.Cleanup(server.Close)

	cache := t.TempDir()
	root, err := os.OpenRoot(cache)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = root.Close() }()
	archive := filepath.Join(cache, "postgres.jar")
	digest := fmt.Sprintf("%x", sha256.Sum256([]byte("complete archive")))
	if err := download(t.Context(), server.URL+"/complete", archive, digest); err != nil {
		t.Fatal(err)
	}
	for _, endpoint := range []string{"/partial", "/missing", "/wrong"} {
		t.Run(endpoint, func(t *testing.T) {
			if err := download(t.Context(), server.URL+endpoint, archive, digest); err == nil {
				t.Fatal("incomplete download succeeded")
			}
			content, err := root.ReadFile("postgres.jar")
			if err != nil || string(content) != "complete archive" {
				t.Fatalf("download replaced the cached archive, read error %v", err)
			}
			entries, err := os.ReadDir(cache)
			if err != nil || len(entries) != 1 {
				t.Fatalf("partial download remained in the cache: %v, %v", entries, err)
			}
		})
	}
}

func TestReusesTheVerifiedArchiveAndRefreshesCorruptCacheEntries(t *testing.T) {
	const content = "pinned archive"
	digest := fmt.Sprintf("%x", sha256.Sum256([]byte(content)))
	var requests atomic.Int32
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		requests.Add(1)
		_, _ = io.WriteString(w, content)
	}))
	t.Cleanup(server.Close)
	archive := filepath.Join(t.TempDir(), "cache", "postgres.jar")
	for range 2 {
		if err := cacheArchive(t.Context(), server.URL, archive, digest); err != nil {
			t.Fatal(err)
		}
	}
	if got := requests.Load(); got != 1 {
		t.Fatalf("made %d requests for the same archive, want 1", got)
	}
	if err := os.WriteFile(archive, []byte("corrupt cached file"), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := cacheArchive(t.Context(), server.URL, archive, digest); err != nil {
		t.Fatal(err)
	}
	if got := requests.Load(); got != 2 {
		t.Fatalf("made %d requests after replacing a damaged archive, want 2", got)
	}
	if err := verify(archive, digest); err != nil {
		t.Fatal(err)
	}
}

func TestFetchArchiveReturnsThePinnedFixtureFromTheSharedCache(t *testing.T) {
	base, err := os.UserCacheDir()
	if err != nil {
		t.Fatal(err)
	}
	cache := filepath.Join(base, "appnode-tests")
	archive, err := FetchArchive(t.Context(), cache)
	if err != nil {
		t.Fatal(err)
	}
	platform, _ := Archive()
	want := filepath.Join(cache, fmt.Sprintf("embedded-postgres-binaries-%s-%s.jar", platform, Version))
	if archive != want {
		t.Fatalf("archive = %q, want %q", archive, want)
	}
}

func TestFetchArchiveRejectsAFileInPlaceOfTheCacheDirectory(t *testing.T) {
	dir := t.TempDir()
	root, err := os.OpenRoot(dir)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = root.Close() }()
	const name = "postgres-cache"
	const existing = "keep this file"
	if err := root.WriteFile(name, []byte(existing), 0o600); err != nil {
		t.Fatal(err)
	}

	archive, err := FetchArchive(t.Context(), filepath.Join(dir, name))
	if err == nil || archive != "" {
		t.Fatal("an unusable cache should fail without returning an archive")
	}
	contents, err := root.ReadFile(name)
	if err != nil || string(contents) != existing {
		t.Fatalf("existing cache path changed after a failed download: %v", err)
	}
}

func TestAValidJarWithoutAPostgresArchiveIsRefused(t *testing.T) {
	var buf bytes.Buffer
	jar := zip.NewWriter(&buf)
	if _, err := jar.Create("META-INF/MANIFEST.MF"); err != nil {
		t.Fatal(err)
	}
	if err := jar.Close(); err != nil {
		t.Fatal(err)
	}
	path := filepath.Join(t.TempDir(), "without-postgres.jar")
	if err := os.WriteFile(path, buf.Bytes(), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := unpack(path, t.TempDir()); err == nil || !strings.Contains(err.Error(), "no .txz") {
		t.Fatalf("unexpected result %v", err)
	}
}
