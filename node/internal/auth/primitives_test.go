package auth

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"regexp"
	"strings"
	"testing"
	"time"

	"golang.org/x/text/unicode/norm"
)

// The cases of apps/server/src/auth/tokens.test.ts, password.test.ts, breached.test.ts and
// setup-code.test.ts, by name.

func TestTokens(t *testing.T) {
	for _, tc := range []struct {
		kind   TokenKind
		name   string
		prefix string
	}{{AccessToken, "access", "dwa_"}, {RefreshToken, "refresh", "dwr_"}, {DeviceToken, "device", "dwd_"}} {
		t.Run("a "+tc.name+" token starts with "+tc.prefix+" and is 47 characters", func(t *testing.T) {
			token := NewToken(tc.kind)
			if !regexp.MustCompile(`^`+tc.prefix+`[A-Za-z0-9_-]{43}$`).MatchString(token) || len(token) != 47 {
				t.Fatalf("token %q", token)
			}
		})
	}
	t.Run("tokens are unique", tokensAreUnique)
	t.Run("hash is 64 lowercase hex characters and stable", hashIsStable)
}

func tokensAreUnique(t *testing.T) {
	a, b := NewToken(AccessToken), NewToken(AccessToken)
	if a == b {
		t.Fatal("two tokens are equal")
	}
}

func hashIsStable(t *testing.T) {
	token := NewToken(RefreshToken)
	first, second := HashToken(token), HashToken(token)
	if !regexp.MustCompile(`^[0-9a-f]{64}$`).MatchString(first) || first != second {
		t.Fatal("hash form")
	}
	if HashToken("abc") != "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad" {
		t.Fatal("hash of abc")
	}
}

func TestPasswordHashing(t *testing.T) {
	t.Run("hash is a PHC argon2id string", func(t *testing.T) {
		if !regexp.MustCompile(`^\$argon2id\$v=19\$m=65536,t=3,p=4\$[A-Za-z0-9+/]{22}\$[A-Za-z0-9+/]{43}$`).MatchString(HashPassword("correct horse battery")) {
			t.Fatal("not the PHC form")
		}
	})
	t.Run("verify accepts the password and refuses another", func(t *testing.T) {
		h := HashPassword("correct horse battery")
		if !VerifyPassword("correct horse battery", h) || VerifyPassword("correct horse batterz", h) {
			t.Fatal("verify")
		}
	})
	t.Run("refuses a malformed PHC string", func(t *testing.T) {
		if VerifyPassword("correct horse battery", "nonsense") {
			t.Fatal("accepted nonsense")
		}
	})
	t.Run("a password signs in whether typed as NFC or NFD", func(t *testing.T) {
		p := "كلمةسرّطويلةé1"
		if !VerifyPassword(norm.NFC.String(p), HashPassword(norm.NFD.String(p))) {
			t.Fatal("NFC and NFD differ")
		}
	})
	// Written by Node's crypto.argon2 with apps/server/src/auth/password.ts's parameters.
	t.Run("a hash written by the TypeScript server verifies", func(t *testing.T) {
		const fromTS = "$argon2id$v=19$m=65536,t=3,p=4$gvIku0D38zRDJATr4EYXWg$lc1n2IalHlFYt0grcvRZA94cRQ8hX9IRXkClZJRU1Rs"
		if !VerifyPassword("correct horse battery", fromTS) || VerifyPassword("correct horse batterz", fromTS) {
			t.Fatal("the TypeScript server's hash does not verify the same way")
		}
	})
}

func TestCheckPassword(t *testing.T) {
	for _, tc := range []struct {
		name, password string
		want           PasswordCheck
	}{
		{"11 code points is too_short (Arabic counted by code point)", "أبجدهوزحطيك", PasswordTooShort},
		{"12 code points is long enough", "أبجدهوزحطيكل", PasswordOK},
		{"q1w2e3r4t5y6 is breached", "q1w2e3r4t5y6", PasswordBreached},
		{"1,025 characters is too_long, 1,024 is not", strings.Repeat("a", 1025), PasswordTooLong},
		{"1,025 characters is too_long, 1,024 is not (1,024)", "xK9#" + strings.Repeat("a", 1020), PasswordOK},
		{"a random 16-char string is ok", "j7Kd-92pQx_Lm4Zr", PasswordOK},
	} {
		t.Run(tc.name, func(t *testing.T) {
			if got := CheckPassword(tc.password); got != tc.want {
				t.Fatalf("CheckPassword = %s, want %s", got, tc.want)
			}
		})
	}
}

func breachedLines() []string {
	var data []string
	for line := range strings.Lines(breachedList) {
		line = strings.TrimRight(line, "\n")
		if line != "" && !strings.HasPrefix(line, "#") {
			data = append(data, line)
		}
	}
	return data
}

func TestBreachedPasswordList(t *testing.T) {
	t.Run("the data file has 1,212 unique sorted SHA-256 lines and the credit header", breachedListIsWellFormed)
	t.Run("finds a listed password and not an unlisted one", func(t *testing.T) {
		if !IsBreached("q1w2e3r4t5y6") || IsBreached("j7Kd-92pQx_Lm4Zr") {
			t.Fatal("lookup")
		}
	})
	// Pin the original NCSC file including its credit. Review source and licence
	// changes before updating this digest, even after the legacy server is gone.
	t.Run("the embedded list matches the reviewed source file", func(t *testing.T) {
		const want = "9257b316e48a7975699944356289914a6ce6caf0cf52291c9e579c0b6dc21af0"
		sum := sha256.Sum256([]byte(breachedList))
		if hex.EncodeToString(sum[:]) != want {
			t.Fatal("the reviewed breached-password data changed")
		}
	})
}

func breachedListIsWellFormed(t *testing.T) {
	data := breachedLines()
	if !strings.Contains(breachedList, "CC BY 4.0") || len(data) != 1212 || len(breached()) != 1212 {
		t.Fatalf("%d lines", len(data))
	}
	line := regexp.MustCompile(`^[0-9A-F]{64}$`)
	for i, l := range data {
		if !line.MatchString(l) || (i > 0 && data[i-1] >= l) {
			t.Fatalf("line %d: %q", i, l)
		}
	}
}

var setupNow = time.Date(2026, 11, 22, 9, 0, 0, 0, time.UTC)

var setupForm = regexp.MustCompile(`^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$`)

func newSetup(t *testing.T, now time.Time) (*SetupCode, string, time.Time) {
	t.Helper()
	var printed []string
	var at time.Time
	s := NewSetupCode(now, func(code string, expiresAt time.Time) { printed = append(printed, code); at = expiresAt })
	if len(printed) != 1 {
		t.Fatal("show was not called once")
	}
	return s, printed[0], at
}

func TestSetupCode(t *testing.T) {
	for _, c := range []struct {
		name string
		run  func(*testing.T)
	}{
		{"prints one Crockford XXXX-XXXX-XXXX code, once, valid for 60 minutes", setupPrintsOneCode},
		{"codes differ between servers", setupCodesDiffer},
		{"matches without being used up, and is single use once consumed", setupIsSingleUse},
		{"is refused at 60 minutes", setupExpires},
		{"accepts any case, spaces or no separators, and O, I, L for 0, 1, 1", setupAcceptsLooseInput},
		{"does not keep the code in readable form", setupKeepsNoCode},
	} {
		t.Run(c.name, c.run)
	}
}

func setupPrintsOneCode(t *testing.T) {
	_, code, at := newSetup(t, setupNow)
	if !setupForm.MatchString(code) || at.Sub(setupNow) != 60*time.Minute {
		t.Fatalf("%q %v", code, at)
	}
}

func setupCodesDiffer(t *testing.T) {
	seen := map[string]bool{}
	for range 50 {
		_, code, _ := newSetup(t, setupNow)
		seen[code] = true
	}
	if len(seen) != 50 {
		t.Fatal("repeated codes")
	}
}

func setupIsSingleUse(t *testing.T) {
	s, code, _ := newSetup(t, setupNow)
	before := s.Active(setupNow) && s.Matches(code, setupNow) && s.Matches(code, setupNow)
	wrongRefused := !s.Matches("0000-0000-0000", setupNow) && !s.Consume("0000-0000-0000", setupNow)
	consumed := s.Consume(code, setupNow)
	after := !s.Consume(code, setupNow) && !s.Matches(code, setupNow) && !s.Active(setupNow)
	if !before || !wrongRefused || !consumed || !after {
		t.Fatal("single use")
	}
}

func setupExpires(t *testing.T) {
	s, code, _ := newSetup(t, setupNow)
	if !s.Matches(code, setupNow.Add(SetupCodeTTL-time.Millisecond)) {
		t.Fatal("refused before the hour")
	}
	later := setupNow.Add(SetupCodeTTL)
	if s.Active(later) || s.Matches(code, later) || s.Consume(code, later) {
		t.Fatal("accepted at the hour")
	}
}

func setupAcceptsLooseInput(t *testing.T) {
	s, code, _ := newSetup(t, setupNow)
	loose := strings.NewReplacer("0", "o", "1", "i", "-", "  ").Replace(strings.ToLower(code))
	if !s.Matches(loose, setupNow) || !s.Matches(strings.ReplaceAll(code, "-", ""), setupNow) {
		t.Fatal("loose input refused")
	}
}

func setupKeepsNoCode(t *testing.T) {
	s, code, _ := newSetup(t, setupNow)
	b, _ := json.Marshal(s)
	for _, out := range []string{string(b), s.String()} {
		if strings.Contains(out, code) || strings.Contains(out, strings.ReplaceAll(code, "-", "")) {
			t.Fatalf("code readable in %s", out)
		}
	}
}

func TestNormaliseSetupCode(t *testing.T) {
	for in, want := range map[string]string{"abcd-efgh-jkmn": "ABCD-EFGH-JKMN", " 0O1I L234 5678 ": "0011-1234-5678", "ABCDEFGHJKMN": "ABCD-EFGH-JKMN"} {
		t.Run("reads "+in+" as "+want, func(t *testing.T) {
			if got := NormaliseSetupCode(in); got != want {
				t.Fatalf("%q", got)
			}
		})
	}
	for _, in := range []string{"", "ABCD-EFGH-JKM", "ABCD-EFGH-JKMNP", "ABCD-EFGH-JKMU", "ABCD_EFGH_JKMN"} {
		t.Run("refuses "+in, func(t *testing.T) {
			if NormaliseSetupCode(in) != "" {
				t.Fatal("accepted")
			}
		})
	}
}
