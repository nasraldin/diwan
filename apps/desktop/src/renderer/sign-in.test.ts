import { describe, expect, it, vi } from "vitest";

// sign-in.tsx reaches the preload bridge when it loads; the reducer under test never calls it.
vi.stubGlobal("window", { app: {} });
const { render } = await import("./first-run/test-render.js");
const { SignIn, escapeMode, initialSignInState, signInReducer } = await import("./sign-in.js");
type State = ReturnType<typeof initialSignInState>;

const NOW = 1_000_000;
const withTouchId = (touchId: boolean): State =>
  signInReducer(initialSignInState(null), { type: "available", touchId });

describe("S12 Sign in state", () => {
  it.each(["en", "ar"] as const)(
    "shows the password immediately when no passkey is bound in %s",
    (locale) => {
      const props = { reason: null, ownerName: null, host: null };
      expect(render(SignIn, { ...props, passkeyHere: false }, locale)).toContain('type="password"');
      expect(render(SignIn, { ...props, passkeyHere: true }, locale)).not.toContain(
        'type="password"',
      );
    },
  );

  it.each(["en", "ar"] as const)(
    "offers Continue instead of a password when local unlock is available in %s",
    (locale) => {
      const html = render(
        SignIn,
        {
          reason: null,
          ownerName: "Nasr",
          host: null,
          passkeyHere: false,
          localUnlock: true,
        },
        locale,
      );
      expect(html).not.toContain('type="password"');
      expect(html).toContain(locale === "en" ? "Continue" : "متابعة");
      expect(html).not.toContain(locale === "en" ? "No password was set" : "لم تُضبط كلمة مرور");
    },
  );

  it("starts on Continue when local unlock is set and no passkey is bound", () => {
    expect(initialSignInState(null, false, true)).toMatchObject({
      mode: "continue",
      localUnlock: true,
      passkeyHere: false,
      touchId: false,
    });
  });

  it.each(["en", "ar"] as const)("uses the globe LocaleMenu in the top corner in %s", (locale) => {
    const html = render(
      SignIn,
      { reason: null, ownerName: null, host: null, passkeyHere: false },
      locale,
    );
    expect(html).toContain("dw-locale-menu");
    expect(html).not.toContain("dw-language-switch");
  });

  it("starts on Touch ID when this Mac has it, and on the password when it does not", () => {
    expect(initialSignInState(null)).toMatchObject({ touchId: null, notice: null, lock: null });
    expect(withTouchId(true).mode).toBe("touchId");
    expect(withTouchId(false).mode).toBe("password");
  });

  it("says why this Mac was signed out, as a message key", () => {
    expect(initialSignInState("expired").notice).toEqual({
      key: "error.unauthorized",
      tone: "info",
    });
    expect(initialSignInState("expired", false, true).notice).toBeNull();
    expect(initialSignInState("locked").notice).toEqual({
      key: "error.session_locked",
      tone: "info",
    });
  });

  it("does not offer Touch ID without a platform authenticator", () => {
    const state = signInReducer(withTouchId(false), { type: "mode", mode: "touchId" });
    expect(state.mode).toBe("password");
  });

  it("goes back to the Touch ID state quietly when the sheet is cancelled", () => {
    const waiting = signInReducer(withTouchId(true), { type: "start", attempt: "passkey" });
    expect(waiting.pending).toBe("passkey");
    const back = signInReducer(waiting, { type: "cancelled" });
    expect(back).toMatchObject({ mode: "touchId", pending: null, notice: null });
  });

  it("shows a Touch ID failure as an error line", () => {
    const state = signInReducer(withTouchId(true), {
      type: "failed",
      attempt: "passkey",
      failure: { passkey: "failed" },
      now: NOW,
    });
    expect(state.notice).toEqual({ key: "signIn.passkeyFailed", tone: "error" });
    expect(state.mode).toBe("touchId");
  });

  it("falls back to the password when Touch ID turns out to be unavailable or there is no passkey", () => {
    const unavailable = signInReducer(withTouchId(true), {
      type: "failed",
      attempt: "passkey",
      failure: { passkey: "unavailable" },
      now: NOW,
    });
    expect(unavailable).toMatchObject({ touchId: false, mode: "password" });
    const none = signInReducer(withTouchId(true), {
      type: "failed",
      attempt: "passkey",
      failure: { code: "no_passkey", retryAfterSeconds: null },
      now: NOW,
    });
    expect(none).toMatchObject({ touchId: false, mode: "password" });
    expect(none.notice?.key).toBe("error.no_passkey");
  });

  it("marks a wrong password and a wrong recovery code on the field, and clears it on typing", () => {
    const wrong = signInReducer(withTouchId(false), {
      type: "failed",
      attempt: "password",
      failure: { code: "unauthorized", retryAfterSeconds: null },
      now: NOW,
    });
    expect(wrong.fieldError).toBe("signIn.wrongPassword");
    expect(signInReducer(wrong, { type: "edited" }).fieldError).toBeNull();
    const code = signInReducer(
      signInReducer(withTouchId(false), { type: "mode", mode: "recovery" }),
      {
        type: "failed",
        attempt: "recovery",
        failure: { code: "unauthorized", retryAfterSeconds: null },
        now: NOW,
      },
    );
    expect(code.fieldError).toBe("signIn.wrongRecoveryCode");
  });

  it("shows other server errors as their error.* message", () => {
    const state = signInReducer(withTouchId(false), {
      type: "failed",
      attempt: "password",
      failure: { code: "unavailable", retryAfterSeconds: null },
      now: NOW,
    });
    expect(state.notice).toEqual({ key: "error.unavailable", tone: "error" });
    expect(state.fieldError).toBeNull();
  });

  it("locks for the server's time, back on Touch ID, and unlocks when it has passed", () => {
    const password = signInReducer(withTouchId(true), { type: "mode", mode: "password" });
    const locked = signInReducer(password, {
      type: "failed",
      attempt: "password",
      failure: { code: "too_many_attempts", retryAfterSeconds: 300 },
      now: NOW,
    });
    expect(locked.lock).toEqual({ until: NOW + 300_000, minutes: 5 });
    expect(locked.mode).toBe("touchId");
    expect(signInReducer(locked, { type: "tick", now: NOW + 299_999 }).lock).not.toBeNull();
    expect(signInReducer(locked, { type: "tick", now: NOW + 300_000 }).lock).toBeNull();
  });

  it("rounds a part of a minute up, and stays on the password without Touch ID", () => {
    const locked = signInReducer(withTouchId(false), {
      type: "failed",
      attempt: "password",
      failure: { code: "too_many_attempts", retryAfterSeconds: 61 },
      now: NOW,
    });
    expect(locked.lock?.minutes).toBe(2);
    expect(locked.mode).toBe("password");
  });

  it("locks for a minute when too_many_attempts arrives without retryAfterSeconds", () => {
    const locked = signInReducer(withTouchId(false), {
      type: "failed",
      attempt: "password",
      failure: { code: "too_many_attempts", retryAfterSeconds: null },
      now: NOW,
    });
    expect(locked.lock).toEqual({ until: NOW + 60_000, minutes: 1 });
    expect(locked.notice).toBeNull();
  });

  it("keeps the mode while an attempt is waiting", () => {
    const waiting = signInReducer(withTouchId(true), { type: "start", attempt: "passkey" });
    expect(signInReducer(waiting, { type: "mode", mode: "password" }).mode).toBe("touchId");
  });

  it("keeps why this Mac was signed out across modes, but not a failure", () => {
    const expired = signInReducer(initialSignInState("expired"), {
      type: "available",
      touchId: true,
    });
    expect(signInReducer(expired, { type: "mode", mode: "password" }).notice?.key).toBe(
      "error.unauthorized",
    );
    const failed = signInReducer(withTouchId(true), {
      type: "failed",
      attempt: "passkey",
      failure: { passkey: "failed" },
      now: NOW,
    });
    expect(signInReducer(failed, { type: "mode", mode: "password" }).notice).toBeNull();
  });

  it("leads with the password when no passkey of the owner's is bound to this Mac (U9)", () => {
    const state = signInReducer(initialSignInState(null, false), {
      type: "available",
      touchId: true,
    });
    expect(state.mode).toBe("password");
    // Touch ID stays one button away: the owner may have a passkey this Mac does not know of.
    expect(signInReducer(state, { type: "mode", mode: "touchId" }).mode).toBe("touchId");
    const locked = signInReducer(state, {
      type: "failed",
      attempt: "password",
      failure: { code: "too_many_attempts", retryAfterSeconds: 60 },
      now: NOW,
    });
    expect(locked.mode).toBe("password");
  });

  it("switches to the password for good after no_passkey (U9)", () => {
    const none = signInReducer(withTouchId(true), {
      type: "failed",
      attempt: "passkey",
      failure: { code: "no_passkey", retryAfterSeconds: null },
      now: NOW,
    });
    expect(none).toMatchObject({ mode: "password", passkeyHere: false, touchId: false });
    expect(signInReducer(none, { type: "mode", mode: "touchId" }).mode).toBe("password");
  });

  it("asks for the two-step code after a right password, and marks a wrong code on it (U9)", () => {
    const asked = signInReducer(withTouchId(false), {
      type: "failed",
      attempt: "password",
      failure: { code: "totp_required", retryAfterSeconds: null },
      now: NOW,
    });
    expect(asked).toMatchObject({
      mode: "password",
      twoStep: true,
      fieldError: null,
      notice: null,
    });
    const wrong = signInReducer(signInReducer(asked, { type: "start", attempt: "password" }), {
      type: "failed",
      attempt: "password",
      failure: { code: "unauthorized", retryAfterSeconds: null },
      now: NOW,
    });
    expect(wrong).toMatchObject({ twoStep: true, fieldError: "validation.twoStepCodeWrong" });
    // Leaving the password (for a recovery code) asks for both again when coming back.
    const away = signInReducer(wrong, { type: "mode", mode: "recovery" });
    expect(signInReducer(away, { type: "mode", mode: "password" }).twoStep).toBe(false);
  });
});

describe("S12 Sign in: Esc goes back", () => {
  it("goes from the recovery code to Touch ID, or to the password without Touch ID", () => {
    expect(escapeMode("recovery", true, false, "Escape")).toBe("touchId");
    expect(escapeMode("recovery", false, false, "Escape")).toBe("password");
    expect(escapeMode("recovery", null, false, "Escape")).toBe("password");
  });

  it("goes from the password to Touch ID only when this Mac has it", () => {
    expect(escapeMode("password", true, false, "Escape")).toBe("touchId");
    expect(escapeMode("password", false, false, "Escape")).toBeNull();
  });

  it("does nothing on Touch ID, while an attempt is waiting, or for another key", () => {
    expect(escapeMode("touchId", true, false, "Escape")).toBeNull();
    expect(escapeMode("recovery", true, true, "Escape")).toBeNull();
    expect(escapeMode("recovery", true, false, "Enter")).toBeNull();
  });
});
