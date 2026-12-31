package runner

import (
	"context"
	"crypto/ed25519"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync/atomic"
	"testing"

	"connectrpc.com/connect/v2"
	"connectrpc.com/connect/v2/connecthttp"
	"github.com/google/uuid"

	domainv1 "node/internal/gen/app/domain/v1"
	runnersv1 "node/internal/gen/app/runners/v1"
	"node/internal/gen/app/runners/v1/runnersv1connect"
	"node/internal/runner/channel"
	"node/internal/runner/home"
	"node/internal/runner/identity"
	"node/internal/runner/keystore"
	"node/internal/runner/transport"
)

const goodToken = "dwe_" + "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQ" // 43 characters after the prefix

func noTailnet(context.Context) *transport.TailnetStatus { return nil }

func fileStores(t *testing.T) *KeyStores {
	t.Helper()
	folder := t.TempDir()
	return &KeyStores{
		Identity: keystore.NewFileStore(filepath.Join(folder, "identity")),
		Secrets:  keystore.NewFileStore(filepath.Join(folder, "secrets")),
	}
}

type enrolServer struct {
	*httptest.Server
	runnersv1connect.UnimplementedRunnerServiceHandler
	requests atomic.Int32
	last     *runnersv1.EnrollRunnerRequest
	problem  error
	runnerID string
}

func (s *enrolServer) EnrollRunner(_ context.Context, req *runnersv1.EnrollRunnerRequest) (*runnersv1.EnrollRunnerResponse, error) {
	s.requests.Add(1)
	s.last = req
	if s.problem != nil {
		return nil, s.problem
	}
	return &runnersv1.EnrollRunnerResponse{Runner: &domainv1.Runner{
		Id: s.runnerID, Name: req.Name, Os: req.Os, HomeFolder: channel.DefaultHomeFolder,
		MaxConcurrency: 2, State: "offline",
	}}, nil
}

func newEnrolServer(t *testing.T) *enrolServer {
	t.Helper()
	s := &enrolServer{runnerID: uuid.NewString()}
	rpc := connect.NewServer()
	runnersv1connect.RegisterRunnerServiceHandler(rpc, s)
	mux := http.NewServeMux()
	connecthttp.Mount(mux, rpc)
	s.Server = httptest.NewServer(mux)
	t.Cleanup(s.Close)
	return s
}

func machineFileExists(folder string) bool {
	_, err := os.Stat(filepath.Join(folder, home.InternalFolder, "machine.json"))
	return err == nil
}

func TestEnrolmentRegistersTheMachineAndKeepsItsKeyBeforeItsMachineFile(t *testing.T) {
	server := newEnrolServer(t)
	folder := filepath.Join(t.TempDir(), "Home")
	stores := fileStores(t)

	enrolled, err := Enroll(context.Background(), EnrollOptions{
		ServerURL: server.URL + "/", Token: goodToken, Home: folder, Name: "  MacBook  ",
		KeyStores: stores, Tailnet: noTailnet,
	})
	if err != nil {
		t.Fatal(err)
	}
	if enrolled.Runner.Id != server.runnerID {
		t.Errorf("runner id = %s", enrolled.Runner.Id)
	}
	// What the server was sent.
	if server.last.Token != goodToken || server.last.Name != "MacBook" || server.last.Os != CurrentOS() {
		t.Error("incorrect enrollment request")
	}
	public, err := channel.DecodeEd25519PublicKey(server.last.PublicKey)
	if err != nil {
		t.Fatal(err)
	}
	// What the machine kept: machine.json names the runner and the key, the key is in the store
	// and is the private half of the public key that was sent.
	machine, err := enrolled.Home.ReadMachine()
	if err != nil || machine == nil {
		t.Fatalf("ReadMachine = %v, %v", machine, err)
	}
	if machine.RunnerID != server.runnerID || machine.Name != "MacBook" || machine.ServerURL != server.URL || machine.KeyStore != keystore.File {
		t.Errorf("machine = %+v", machine)
	}
	private, err := identity.Load(context.Background(), stores.Identity, machine.KeyID)
	if err != nil {
		t.Fatal(err)
	}
	if !private.Public().(ed25519.PublicKey).Equal(public) {
		t.Error("the stored private key is not the one whose public half was registered")
	}
}

func TestTheFileKeyStoreKeepsTheKeyInAPrivateFileOfTheHomeFolder(t *testing.T) {
	server := newEnrolServer(t)
	enrolled, err := Enroll(context.Background(), EnrollOptions{
		ServerURL: server.URL, Token: goodToken, Home: filepath.Join(t.TempDir(), "Home"),
		KeyStore: keystore.File, Tailnet: noTailnet,
	})
	if err != nil {
		t.Fatal(err)
	}
	machine, _ := enrolled.Home.ReadMachine()
	if machine.KeyStore != keystore.File {
		t.Fatalf("key store = %s", machine.KeyStore)
	}
	files, err := privateFiles(t, enrolled.Home.KeyFolder())
	if err != nil || len(files) == 0 {
		t.Fatalf("key files = %v, %v", files, err)
	}
	// And it opens again from the same machine.json, which is what a start does.
	stores, err := KeyStoresFor(machine.KeyStore, enrolled.Home)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := identity.Load(context.Background(), stores.Identity, machine.KeyID); err != nil {
		t.Error(err)
	}
}

// privateFiles lists the files under folder, reporting any file or folder others could read.
func privateFiles(t *testing.T, folder string) ([]string, error) {
	t.Helper()
	var files []string
	err := filepath.WalkDir(folder, func(path string, entry os.DirEntry, err error) error {
		if err != nil {
			return err
		}
		info, err := entry.Info()
		if err != nil {
			return err
		}
		want := os.FileMode(0o600)
		if entry.IsDir() {
			want = 0o700
		} else {
			files = append(files, path)
		}
		if info.Mode().Perm()&^want != 0 {
			t.Errorf("%s has mode %v, want at most %v", path, info.Mode().Perm(), want)
		}
		return nil
	})
	return files, err
}

func TestEnrolmentRefusesAnInsecureServerBeforeCreatingOrSendingAnything(t *testing.T) {
	folder := filepath.Join(t.TempDir(), "Home")
	for _, url := range []string{"http://203.0.113.5:4310", "http://server.example.com", "ftp://x", "not a url"} {
		_, err := Enroll(context.Background(), EnrollOptions{ServerURL: url, Token: goodToken, Home: folder, KeyStores: fileStores(t), Tailnet: noTailnet})
		var insecure *transport.InsecureURLError
		if !errors.As(err, &insecure) {
			t.Errorf("%s: err = %v", url, err)
		}
	}
	if _, err := os.Stat(folder); !errors.Is(err, os.ErrNotExist) {
		t.Errorf("the home folder was created: %v", err)
	}
}

func TestEnrolmentRefusesATokenThatIsNotOneBeforeSendingIt(t *testing.T) {
	server := newEnrolServer(t)
	folder := filepath.Join(t.TempDir(), "Home")
	for _, token := range []string{"", "abc", "dwe_short", goodToken + "x", "xyz_" + goodToken[4:], strings.Replace(goodToken, "a", "!", 1)} {
		_, err := Enroll(context.Background(), EnrollOptions{ServerURL: server.URL, Token: token, Home: folder, KeyStores: fileStores(t), Tailnet: noTailnet})
		var refused *EnrollmentError
		if !errors.As(err, &refused) || refused.Code != 0 || !strings.Contains(refused.Message, "dwe_") {
			t.Errorf("%q: err = %v", token, err)
		}
	}
	if server.requests.Load() != 0 {
		t.Error("a bad token was sent to the server")
	}
	if _, err := os.Stat(folder); !errors.Is(err, os.ErrNotExist) {
		t.Errorf("the home folder was created: %v", err)
	}
}

func TestEnrolmentRefusesAFolderThatAlreadyBelongsToARunner(t *testing.T) {
	server := newEnrolServer(t)
	folder := filepath.Join(t.TempDir(), "Home")
	opts := EnrollOptions{ServerURL: server.URL, Token: goodToken, Home: folder, KeyStores: fileStores(t), Tailnet: noTailnet}
	if _, err := Enroll(context.Background(), opts); err != nil {
		t.Fatal(err)
	}
	before := server.requests.Load()
	_, err := Enroll(context.Background(), opts)
	var refused *EnrollmentError
	if !errors.As(err, &refused) || !strings.Contains(refused.Message, server.runnerID) || !strings.Contains(refused.Message, "revoke it first") {
		t.Fatalf("err = %v", err)
	}
	if server.requests.Load() != before {
		t.Error("a second enrolment reached the server")
	}
}

func TestAServerThatRefusesLeavesNoKeyAndNoMachineFile(t *testing.T) {
	server := newEnrolServer(t)
	server.problem = connect.NewError(connect.CodeUnauthenticated, "enrollment_invalid")
	folder := filepath.Join(t.TempDir(), "Home")
	stores := fileStores(t)
	identityDir := t.TempDir()
	stores.Identity = keystore.NewFileStore(identityDir)

	_, err := Enroll(context.Background(), EnrollOptions{ServerURL: server.URL, Token: goodToken, Home: folder, KeyStores: stores, Tailnet: noTailnet})
	var refused *EnrollmentError
	if !errors.As(err, &refused) || refused.Code != connect.CodeUnauthenticated || !strings.Contains(refused.Message, "enrollment_invalid") {
		t.Fatalf("err = %v", err)
	}
	if machineFileExists(folder) {
		t.Error("machine.json was written for a refused enrolment")
	}
	entries, err := os.ReadDir(identityDir)
	if err != nil || len(entries) != 0 {
		t.Fatal("the refused enrollment left an identity behind")
	}
}

func TestCancelledEnrollmentClearsTheProvisionalIdentity(t *testing.T) {
	ctx, cancel := context.WithCancel(t.Context())
	defer cancel()
	identityDir := t.TempDir()
	stores := fileStores(t)
	stores.Identity = keystore.NewFileStore(identityDir)
	server := httptest.NewServer(http.HandlerFunc(func(_ http.ResponseWriter, request *http.Request) {
		if _, err := io.Copy(io.Discard, request.Body); err != nil {
			t.Error(err)
		}
		entries, err := os.ReadDir(identityDir)
		if err != nil || len(entries) != 1 {
			t.Error("the runner sent enrollment before saving its identity")
		}
		cancel()
		<-request.Context().Done()
	}))
	t.Cleanup(server.Close)
	folder := filepath.Join(t.TempDir(), "Home")
	_, err := Enroll(ctx, EnrollOptions{ServerURL: server.URL, Token: goodToken, Home: folder, KeyStores: stores, Tailnet: noTailnet})
	if !errors.Is(err, context.Canceled) || machineFileExists(folder) {
		t.Fatalf("cancelled enrollment did not stop cleanly: %v", err)
	}
	entries, err := os.ReadDir(identityDir)
	if err != nil || len(entries) != 0 {
		t.Fatal("the cancelled enrollment left an identity behind")
	}
}

func TestAServerAnswerThatIsNotARunnerIsRefused(t *testing.T) {
	server := newEnrolServer(t)
	server.runnerID = "not-a-uuid"
	folder := filepath.Join(t.TempDir(), "Home")
	if _, err := Enroll(context.Background(), EnrollOptions{ServerURL: server.URL, Token: goodToken, Home: folder, KeyStores: fileStores(t), Tailnet: noTailnet}); err == nil {
		t.Fatal("an answer that is not a runner was accepted")
	}
	if machineFileExists(folder) {
		t.Error("machine.json was written")
	}
}

// failingStore refuses every write: the key cannot be kept.
type failingStore struct{ keystore.Store }

func (failingStore) Set(context.Context, string, string) error {
	return errors.New("the keychain is locked")
}

func TestWhenTheKeyCannotBeKeptNoMachineFileIsWritten(t *testing.T) {
	server := newEnrolServer(t)
	folder := filepath.Join(t.TempDir(), "Home")
	stores := fileStores(t)
	stores.Identity = failingStore{stores.Identity}

	_, err := Enroll(context.Background(), EnrollOptions{ServerURL: server.URL, Token: goodToken, Home: folder, KeyStores: stores, Tailnet: noTailnet})
	if err == nil || !strings.Contains(err.Error(), "locked") {
		t.Fatalf("err = %v", err)
	}
	if machineFileExists(folder) {
		t.Error("a machine.json without its key was written")
	}
	if got := server.requests.Load(); got != 0 {
		t.Errorf("the server received %d enrollment requests after the key store refused the identity", got)
	}
}

func TestTheEnrolmentTokenIsNotSentWhereARedirectPoints(t *testing.T) {
	var reached atomic.Bool
	elsewhere := httptest.NewServer(http.HandlerFunc(func(http.ResponseWriter, *http.Request) { reached.Store(true) }))
	defer elsewhere.Close()
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		http.Redirect(w, r, elsewhere.URL+runnersv1connect.RunnerServiceEnrollRunnerProcedure, http.StatusTemporaryRedirect)
	}))
	defer server.Close()
	_, err := Enroll(context.Background(), EnrollOptions{ServerURL: server.URL, Token: goodToken, Home: filepath.Join(t.TempDir(), "Home"), KeyStores: fileStores(t), Tailnet: noTailnet})
	var refused *EnrollmentError
	if !errors.As(err, &refused) || refused.Code == 0 {
		t.Fatalf("err = %v", err)
	}
	if reached.Load() {
		t.Error("the redirect was followed with the token")
	}
}

func TestMachineNamesAndOperatingSystems(t *testing.T) {
	for host, want := range map[string]string{
		"MacBook.local": "MacBook", "server": "server", ".local": "Machine", "": "Machine", "   ": "Machine",
		strings.Repeat("é", 70): strings.Repeat("é", 64),
	} {
		if got := nameFromHost(host); got != want {
			t.Errorf("nameFromHost(%q) = %q, want %q", host, got, want)
		}
	}
	for goos, want := range map[string]string{"darwin": "macos", "windows": "windows", "linux": "linux", "freebsd": "linux"} {
		if got := osName(goos); got != want {
			t.Errorf("osName(%q) = %q, want %q", goos, got, want)
		}
	}
	if _, err := machineName(strings.Repeat("x", 65)); err == nil {
		t.Error("a 65-character name was accepted")
	}
}
