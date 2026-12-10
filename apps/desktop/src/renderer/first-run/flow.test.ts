import { describe, expect, it } from "vitest";

import {
  STEP_NUMBER,
  initialState,
  looksLikeEmail,
  nextStep,
  ownerFormProblem,
  passwordError,
  passwordStrength,
  reduce,
  resumeState,
  workingDays,
} from "./flow.js";

const fresh = () => initialState("Asia/Dubai");

function filled() {
  let state = reduce(fresh(), { type: "give_name", fullName: "  Nasr Aldin " });
  for (const [field, value] of [
    ["email", "nasr@example.com"],
    ["password", "correct horse battery staple"],
    ["confirm", "correct horse battery staple"],
  ] as const) {
    state = reduce(state, { type: "owner_field", field, value });
  }
  return state;
}

describe("first-run steps", () => {
  it("applies connection results only to the address still being checked", () => {
    const oldAddress = "https://old.example.test";
    const newAddress = "https://new.example.test";
    const server = reduce(fresh(), { type: "choose_where", where: "server" });
    const entered = reduce(server, { type: "server_input", value: oldAddress });
    const checking = reduce(entered, { type: "server_checking" });
    const oldResult = {
      type: "server_probe_finished",
      input: oldAddress,
      status: { state: "taken", url: oldAddress },
    } as const;
    const edited = reduce(checking, { type: "server_input", value: newAddress });
    expect(reduce(edited, oldResult).server.state).toBe("idle");
    const anotherCheck = reduce(edited, { type: "server_checking" });
    expect(reduce(anotherCheck, oldResult).server.state).toBe("checking");
    const newResult = {
      type: "server_probe_finished",
      input: newAddress,
      status: { state: "reachable", url: newAddress, setupCodeRequired: true },
    } as const;
    const current = reduce(anotherCheck, newResult);
    expect(current.server).toEqual({
      state: "reachable",
      url: newAddress,
      setupCodeRequired: true,
    });
  });

  it("follow docs/17 and count A2 as step 1 and B1–B1c as step 2 of 4", () => {
    const order = [];
    for (let step = fresh().step; step !== "done"; step = nextStep(step)) order.push(step);
    expect(order).toEqual([
      "welcome",
      "where",
      "owner",
      "touch_id",
      "recovery",
      "about",
      "workspace",
      "freedom",
    ]);
    expect([
      STEP_NUMBER.where,
      STEP_NUMBER.recovery,
      STEP_NUMBER.about,
      STEP_NUMBER.freedom,
    ]).toEqual([1, 2, 3, 4]);
  });

  it("resumes where this Mac's progress stopped, at B1 when only the place is chosen (U5)", () => {
    const at = (progress: { codesSaved: boolean; touchIdDecided: boolean } | null) =>
      resumeState("Asia/Dubai", { signedIn: true, where: "this_mac", ownerName: "Nasr", progress });
    // Nothing recorded on this Mac: the codes may be saved on another device, so they are
    // never replaced; B2 says where they are (UI-N3).
    expect(at(null)).toMatchObject({
      step: "about",
      resumedAt: "about",
      codesElsewhere: true,
      recoveryCodes: [],
      owner: { preferredName: "Nasr" },
    });
    // Codes shown here and never confirmed: B1b first (if not decided), then new codes.
    expect(at({ codesSaved: false, touchIdDecided: false })).toMatchObject({
      step: "touch_id",
      touchId: "offer",
      codesElsewhere: false,
    });
    expect(at({ codesSaved: false, touchIdDecided: true })).toMatchObject({
      step: "recovery",
      resumedAt: "recovery",
      recoveryCodes: [],
      codesSaved: false,
    });
    expect(at({ codesSaved: true, touchIdDecided: true })).toMatchObject({
      step: "about",
      resumedAt: "about",
    });
    expect(initialState("Asia/Dubai").resumedAt).toBeNull();
    expect(resumeState("Asia/Dubai", { signedIn: false, where: "server" }).step).toBe("owner");
    expect(resumeState("Asia/Dubai", { signedIn: false, where: null }).step).toBe("welcome");
  });

  it("tracks the furthest step across Back navigation and resets it when an earlier choice changes", () => {
    const atOwner = [
      { type: "start" } as const,
      { type: "choose_where", where: "this_mac" } as const,
      { type: "go", step: "owner" } as const,
    ].reduce(reduce, fresh());
    expect(atOwner.furthestStep).toBe("owner");

    // Going Back in Step by step keeps furthestStep so switching back to Conversation resumes.
    const backAtWhere = reduce(atOwner, { type: "go", step: "where" });
    const backAtWelcome = reduce(backAtWhere, { type: "go", step: "welcome" });
    expect(backAtWelcome.step).toBe("welcome");
    expect(backAtWelcome.furthestStep).toBe("owner");
    const restarted = reduce(backAtWelcome, { type: "start" });
    expect(restarted.furthestStep).toBe("owner");
    expect(reduce(restarted, { type: "resume_furthest" }).step).toBe("owner");

    // Explicitly changing the destination resets furthestStep to "where".
    const switchedToServer = reduce(backAtWhere, { type: "choose_where", where: "server" });
    expect(switchedToServer.furthestStep).toBe("where");
  });

  it("supports non-blocking deferred owner creation while the local service starts", () => {
    const deferred = reduce(filled(), { type: "defer_owner" });
    expect(deferred.ownerDeferred).toBe(true);
    expect(deferred.step).toBe("about");

    const aboutDeferred = reduce(deferred, { type: "defer_about" });
    expect(aboutDeferred.aboutDeferred).toBe(true);
    expect(aboutDeferred.step).toBe("workspace");

    // Background completion clears the password without kicking the owner off their current step.
    const created = reduce(aboutDeferred, {
      type: "owner_created_background",
      recoveryCodes: ["AAAAA-BBBBB"],
    });
    expect(created.ownerDeferred).toBe(false);
    expect(created.step).toBe("workspace");
    expect(created.owner.password).toBe("");
    expect(created.recoveryCodes).toEqual(["AAAAA-BBBBB"]);

    // A background refusal (e.g. breached password) returns cleanly to B1 with the field error.
    const refused = reduce(aboutDeferred, {
      type: "owner_refused",
      error: { field: "password", key: "firstRun.owner.passwordBreached" },
      breached: true,
    });
    expect(refused.ownerDeferred).toBe(false);
    expect(refused.step).toBe("owner");
    expect(refused.furthestStep).toBe("owner");
  });
});

describe("B1 owner account", () => {
  it("takes the full name from the conversation and suggests the first name to be called", () => {
    const state = reduce(fresh(), { type: "give_name", fullName: "  Nasr Aldin " });
    expect(state.nameGiven).toBe(true);
    expect(state.owner).toMatchObject({ fullName: "Nasr Aldin", preferredName: "Nasr" });
    expect(reduce(fresh(), { type: "give_name", fullName: "   " }).nameGiven).toBe(false);
  });

  it("can be sent once every field is right", () => {
    expect(ownerFormProblem(filled(), false)).toBeNull();
    expect(ownerFormProblem(fresh(), false)?.field).toBe("fullName");
    const short = reduce(filled(), { type: "owner_field", field: "password", value: "short" });
    expect(ownerFormProblem(short, false)).toEqual({
      field: "password",
      key: "firstRun.owner.passwordShort",
    });
    const mismatch = reduce(filled(), {
      type: "owner_field",
      field: "confirm",
      value: "something else entirely",
    });
    expect(ownerFormProblem(mismatch, false)?.field).toBe("confirm");
    expect(ownerFormProblem(filled(), true)?.field).toBe("setupCode");
    const coded = reduce(filled(), {
      type: "owner_field",
      field: "setupCode",
      value: "abcd-efgh-jkmn",
    });
    expect(ownerFormProblem(coded, true)).toBeNull();
  });

  it("keeps a breached password refused until the owner changes it", () => {
    const refused = reduce(filled(), {
      type: "owner_refused",
      error: { field: "password", key: "firstRun.owner.passwordBreached" },
      breached: true,
    });
    expect(passwordError(refused)).toBe("firstRun.owner.passwordBreached");
    expect(passwordStrength(refused.owner.password, true)).toBe("Fair");
    expect(ownerFormProblem(refused, false)?.key).toBe("firstRun.owner.passwordBreached");
    const changed = reduce(refused, {
      type: "owner_field",
      field: "password",
      value: "another long passphrase here",
    });
    expect(passwordError(changed)).toBeNull();
  });

  it("forgets the password once the owner exists and moves to Touch ID", () => {
    const created = reduce(filled(), { type: "owner_created", recoveryCodes: ["AAAAA-BBBBB"] });
    expect(created.step).toBe("touch_id");
    expect(created.owner.password).toBe("");
    expect(created.owner.confirm).toBe("");
    expect(created.recoveryCodes).toEqual(["AAAAA-BBBBB"]);
  });
});

describe("passwordStrength (a hint; the server decides)", () => {
  it.each([
    ["short", "Weak"],
    ["onlylowercase", "Fair"],
    ["Mixed-case 12!", "Strong"],
    ["a long lowercase phrase", "Strong"],
    ["١٢٣٤٥٦٧٨٩٠١٢", "Fair"],
  ] as const)("%s → %s", (password, strength) => {
    expect(passwordStrength(password, false)).toBe(strength);
  });
});

describe("B1b and B2", () => {
  it("goes on to the recovery codes once Touch ID is added or skipped, not when cancelled", () => {
    const at = { ...fresh(), step: "touch_id" as const };
    expect(reduce(at, { type: "touch_id", state: "cancelled" }).step).toBe("touch_id");
    expect(reduce(at, { type: "touch_id", state: "added" }).step).toBe("recovery");
    expect(reduce(at, { type: "touch_id", state: "skipped" }).step).toBe("recovery");
  });

  it("turns the working-days answer into ISO weekdays, Sunday first", () => {
    const about = fresh().about;
    expect(workingDays(about)).toEqual([7, 1, 2, 3, 4]);
    expect(workingDays({ ...about, days: "mon_fri" })).toEqual([1, 2, 3, 4, 5]);
    expect(workingDays({ ...about, days: "custom", customDays: [3, 7, 1] })).toEqual([7, 1, 3]);
  });

  it("settles whatever was waiting when a bridge call fails", () => {
    const waiting = {
      ...fresh(),
      busy: true,
      touchId: "waiting" as const,
      server: { state: "checking" as const },
    };
    expect(reduce(waiting, { type: "touch_id_settle" })).toMatchObject({
      busy: false,
      touchId: "cancelled",
      server: { state: "idle" },
    });
  });
});

describe("looksLikeEmail", () => {
  it.each([
    ["nasr@example.com", true],
    ["a@b.c", true],
    ["a@.b.c", true],
    ["first.last@sub.example.co", true],
    ["", false],
    ["@example.com", false],
    ["nasr@", false],
    ["nasr@example", false],
    ["nasr@example.", false],
    ["nasr@.com", false],
    ["a@b@c.d", false],
    ["a b@c.d", false],
    ["a\tb@c.d", false],
    ["a\u00a0@b.c", false],
    ["a@b.c\nd", false],
  ])("%j → %s", (value, expected) => {
    expect(looksLikeEmail(value)).toBe(expected);
  });
});
