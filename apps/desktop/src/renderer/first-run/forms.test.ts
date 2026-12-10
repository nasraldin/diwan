import { describe, expect, it } from "vitest";

import { type FlowState, initialState, reduce } from "./flow.js";
import { render, stubActions } from "./test-render.js";

const {
  AboutFields,
  FreedomBody,
  OwnerFields,
  RecoveryBody,
  TouchIdBody,
  WorkspaceFields,
  aboutProblem,
  localisedSuggestion,
  needsSetupCode,
  ownerFieldErrors,
  ownerReady,
  recoveryFileText,
  weekdayName,
} = await import("./forms.js");

const fresh = (): FlowState => initialState("Asia/Dubai");

function owner(values: Partial<FlowState["owner"]>, base: FlowState = fresh()): FlowState {
  let state = base;
  for (const [field, value] of Object.entries(values)) {
    state = reduce(state, {
      type: "owner_field",
      field: field as keyof FlowState["owner"],
      value,
    });
  }
  return state;
}

const complete = {
  fullName: "Nasr Aldin",
  preferredName: "Nasr",
  email: "nasr@example.com",
  password: "correct horse battery",
  confirm: "correct horse battery",
};

const onServer = (setupCodeRequired: boolean): FlowState => ({
  ...fresh(),
  where: "server",
  server: { state: "reachable", url: "https://diwan.example.ts.net", setupCodeRequired },
});

describe("B1 owner fields", () => {
  it("shows nothing wrong until a field is left", () => {
    const state = owner({ password: "short", confirm: "other" });
    expect(ownerFieldErrors(state, new Set())).toEqual({});
  });

  it("flags a short password, a mismatch, an empty name and a partial email once left", () => {
    const state = owner({ password: "short", confirm: "other", email: "nasr@" });
    const errors = ownerFieldErrors(
      state,
      new Set(["password", "confirm", "fullName", "email"] as const),
    );
    expect(errors).toEqual({
      password: "firstRun.owner.passwordShort",
      confirm: "firstRun.owner.passwordMismatch",
      fullName: "firstRun.owner.required",
      email: "firstRun.owner.emailInvalid",
    });
  });

  it("shows the server's refusal and a breached password over the live checks", () => {
    const typed = owner(complete);
    const refused = reduce(typed, {
      type: "owner_refused",
      error: { field: "password", key: "firstRun.owner.passwordBreached" },
      breached: true,
    });
    expect(ownerFieldErrors(refused, new Set()).password).toBe("firstRun.owner.passwordBreached");
    const form = reduce(typed, {
      type: "owner_refused",
      error: { field: "form", key: "firstRun.owner.ownerExists" },
    });
    expect(ownerFieldErrors(form, new Set())).toEqual({});
  });

  it("asks for the setup code only on a server that wants one", () => {
    expect(needsSetupCode(fresh())).toBe(false);
    expect(needsSetupCode(onServer(false))).toBe(false);
    expect(needsSetupCode(onServer(true))).toBe(true);
    const state = owner(complete, onServer(true));
    expect(ownerReady(state)).toBe(false);
    expect(ownerFieldErrors(state, new Set(["setupCode"] as const)).setupCode).toBe(
      "firstRun.owner.setupCodeNeeded",
    );
    expect(ownerReady(owner({ setupCode: "ABCD-EFGH-JKMN" }, state))).toBe(true);
  });

  it("renders the page in two-column rows and the setup code field only when needed", () => {
    const page = render(OwnerFields, {
      state: owner(complete),
      actions: stubActions(),
      variant: "page",
    });
    expect(page.match(/dw-fr-form__row/g)).toHaveLength(2);
    expect(page).toContain("What should the app call you?");
    expect(page).toContain("Strong password");
    expect(page).toContain("Next: Touch ID for daily sign-in, then your recovery codes.");
    expect(page).not.toContain("Setup code");
    const panel = render(OwnerFields, {
      state: owner(complete, onServer(true)),
      actions: stubActions(),
      variant: "panel",
    });
    expect(panel).not.toContain("dw-fr-form__row");
    expect(panel).toContain("Setup code");
  });

  it("shows a refusal of the whole form as an Inline Alert", () => {
    const state = reduce(owner(complete), {
      type: "owner_refused",
      error: { field: "form", key: "firstRun.owner.ownerExists" },
    });
    const html = render(OwnerFields, { state, actions: stubActions(), variant: "panel" });
    expect(html).toContain('role="alert"');
    expect(html).toContain("This installation already has an owner. Sign in instead.");
  });
});

describe("B1b Touch ID body", () => {
  it("says Touch ID is not available, with the Cancelled look", () => {
    const html = render(TouchIdBody, {
      state: { ...fresh(), touchId: "unavailable" },
      actions: stubActions(),
      variant: "page",
    });
    expect(html).toContain("Touch ID isn’t available");
    expect(html).toContain('data-tone="warning"');
  });

  it("shows the waiting line and a refused registration", () => {
    const waiting = render(TouchIdBody, {
      state: { ...fresh(), touchId: "waiting" },
      actions: stubActions(),
      variant: "panel",
    });
    expect(waiting).toContain("Touch the sensor…");
    const refused = render(TouchIdBody, {
      state: { ...fresh(), touchId: "cancelled", error: "error.reauth_required" },
      actions: stubActions(),
      variant: "panel",
    });
    expect(refused).toContain('data-tone="error"');
    expect(refused).not.toContain("Touch ID isn’t set up");
  });

  it("asks for the password when the sign-in is too old to add a passkey (U4)", () => {
    const state = reduce(fresh(), { type: "reauth", for: "passkey" });
    for (const locale of ["en", "ar"] as const) {
      const html = render(TouchIdBody, { state, actions: stubActions(), variant: "panel" }, locale);
      expect(html).toContain('type="password"');
      expect(html).toContain('autoComplete="current-password"');
    }
    const en = render(TouchIdBody, { state, actions: stubActions(), variant: "page" });
    expect(en).toContain("It’s been a while since you signed in.");
    expect(en).toContain("Confirm");
    const wrong = render(TouchIdBody, {
      state: reduce(fresh(), { type: "reauth", for: "passkey", error: "signIn.wrongPassword" }),
      actions: stubActions(),
      variant: "panel",
    });
    expect(wrong).toContain("That password isn’t right. Try again.");
    // The prompt is for the passkey only: B1b without it shows no password field.
    expect(
      render(TouchIdBody, { state: fresh(), actions: stubActions(), variant: "panel" }),
    ).not.toContain('type="password"');
  });
});

describe("B1c recovery codes", () => {
  const codes = ["ABCDE-FGHJK", "KLMNP-QRSTV"];

  it("writes a header line, a note and the numbered codes", () => {
    const t = (key: string, values?: Record<string, unknown>) =>
      `${key}${values === undefined ? "" : JSON.stringify(values)}`;
    expect(recoveryFileText(t, "nasr@example.com", codes)).toBe(
      [
        'firstRun.recovery.fileTitle{"email":"nasr@example.com"}',
        "firstRun.recovery.fileNote",
        "",
        "01  ABCDE-FGHJK",
        "02  KLMNP-QRSTV",
        "",
      ].join("\n"),
    );
  });

  it("shows the real codes and the helper until they are saved", () => {
    const state = { ...fresh(), recoveryCodes: codes };
    const html = render(RecoveryBody, { state, actions: stubActions(), variant: "page" });
    expect(html).toContain("KLMNP-QRSTV");
    expect(html).toContain("Tick the box once your codes are somewhere safe.");
    const saved = render(RecoveryBody, {
      state: { ...state, codesSaved: true },
      actions: stubActions(),
      variant: "page",
    });
    expect(saved).not.toContain("Tick the box");
  });
});

describe("B2 about you", () => {
  it("turns Continue off for unreadable times or custom days with none chosen", () => {
    const { about } = fresh();
    expect(aboutProblem(about)).toBeNull();
    expect(aboutProblem({ ...about, end: "6pm" })).toBe("firstRun.about.timeInvalid");
    expect(aboutProblem({ ...about, days: "custom", customDays: [] })).toBe(
      "firstRun.about.noDays",
    );
  });

  it("names weekdays in the locale, Sunday as ISO 7", () => {
    expect(weekdayName("en", 7)).toBe("Sun");
    expect(weekdayName("en", 1, "long")).toBe("Monday");
    expect(weekdayName("ar", 7)).toBe("الأحد");
  });

  it("uses the same uniquely coloured hear cards in both page and panel modes", () => {
    const state = fresh();
    const page = render(AboutFields, { state, actions: stubActions(), variant: "page" });
    const panel = render(AboutFields, { state, actions: stubActions(), variant: "panel" });
    for (const html of [page, panel]) {
      expect(html.match(/dw-fr-hear__card"/g)).toHaveLength(3);
      expect(html).toContain('data-tone="amber"');
      expect(html).toContain('data-tone="iris"');
      expect(html).toContain('data-tone="teal"');
      expect(html).toContain("Also finished tasks and change requests ready for review.");
      expect(html).toContain('role="combobox"');
      expect(html).toContain('aria-autocomplete="list"');
    }
  });

  it("offers the seven days as chips for custom hours", () => {
    const state = { ...fresh(), about: { ...fresh().about, days: "custom" as const } };
    const html = render(AboutFields, { state, actions: stubActions(), variant: "panel" });
    expect(html.match(/class="dw-chip"/g)).toHaveLength(7);
    expect(html).toContain('data-type="added"');
  });
});

describe("B3 workspace fields", () => {
  it("follows the language for a suggested name, never for the owner's own", () => {
    expect(localisedSuggestion("Home", "ar")).toBe("المنزل");
    expect(localisedSuggestion("العمل", "en")).toBe("Work");
    expect(localisedSuggestion("المنزل", "ar")).toBeNull();
    expect(localisedSuggestion("Garage", "ar")).toBeNull();
  });

  it("shows the chosen suggestion as Added, seven colours and six icons", () => {
    const html = render(WorkspaceFields, {
      state: fresh(),
      actions: stubActions(),
      variant: "page",
    });
    expect(html.match(/data-type="added"/g)).toHaveLength(1);
    expect(html.match(/dw-colour-swatch"/g)).toHaveLength(7);
    expect(html.match(/dw-icon-cell"/g)).toHaveLength(6);
  });
});

describe("B3b agent freedom", () => {
  const modes = (html: string) => [...html.matchAll(/data-mode="(\w+)"/g)].map((match) => match[1]);

  it("shows what agents do alone under Balanced, then the protected actions, read-only", () => {
    const html = render(FreedomBody, { state: fresh(), actions: stubActions(), variant: "panel" });
    expect(html.match(/dw-preset-tile"/g)).toHaveLength(3);
    expect(html).toContain("What agents do alone");
    expect(html).toContain("Reset to Balanced");
    expect(html).toContain("Run tests and CI");
    expect(html).toContain("Merge to main");
    expect(html).toContain("Read or change secrets");
    expect(html).toContain("Deploy to production");
    // docs/07 §4 and §8, in Figma's row order. Merge to main and the protected actions are locked.
    expect(modes(html)).toEqual(["auto", "auto", "auto", "notify", "ask", "ask", "off", "ask"]);
    expect(html.match(/dw-mode-menu__trigger[^>]*disabled=""/g)).toHaveLength(8);
    expect(html.match(/aria-label="Locked"/g)).toHaveLength(3);
    expect(html).toContain("Locked in every preset.");
    // Nothing points to a Settings screen that is not built yet (U8).
    expect(html).not.toContain("Settings");
  });

  it("follows the chosen preset and never moves a locked action", () => {
    const at = (preset: "supervised" | "autopilot") =>
      modes(
        render(FreedomBody, {
          state: reduce(fresh(), { type: "workspace", change: { preset } }),
          actions: stubActions(),
          variant: "panel",
        }),
      );
    expect(at("supervised")).toEqual(["ask", "ask", "ask", "ask", "ask", "ask", "off", "ask"]);
    expect(at("autopilot")).toEqual([
      "auto",
      "auto",
      "auto",
      "auto",
      "notify",
      "ask",
      "off",
      "ask",
    ]);
  });

  it("renders in Arabic", () => {
    const html = render(
      FreedomBody,
      { state: fresh(), actions: stubActions(), variant: "page" },
      "ar",
    );
    expect(html).toContain("قراءة الأسرار أو تغييرها");
  });
});

describe("B1c after a restart (U5)", () => {
  const resumed = { ...fresh(), step: "recovery" as const, recoveryCodes: [] };

  it("shows that new codes are being made, with nothing to tick yet", () => {
    const html = render(RecoveryBody, { state: resumed, actions: stubActions(), variant: "panel" });
    expect(html).toContain("Making your new recovery codes…");
    expect(html).not.toContain("I’ve saved my recovery codes somewhere safe");
    expect(html).not.toContain("Download .txt");
  });

  it("asks for the password when the sign-in is too old, and offers Try again after a failure", () => {
    const reauth = reduce(resumed, { type: "reauth", for: "codes" });
    const html = render(RecoveryBody, { state: reauth, actions: stubActions(), variant: "page" });
    expect(html).toContain("Confirm it’s you");
    expect(html).toContain('type="password"');
    const failed = reduce(resumed, { type: "error", key: "error.unavailable" });
    const retry = render(RecoveryBody, { state: failed, actions: stubActions(), variant: "page" });
    expect(retry).toContain("Try again");
    expect(retry).not.toContain("Making your new recovery codes…");
  });
});
