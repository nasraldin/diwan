import { describe, expect, it } from "vitest";

import { type Action, type FlowState, initialState, reduce, resumeState } from "./flow.js";
import {
  type Message,
  type Text,
  formatDays,
  freeTextSlot,
  interpret,
  pickable,
  soFar,
  transcript,
} from "./transcript.js";

const run = (...actions: Action[]): FlowState => actions.reduce(reduce, initialState("Asia/Dubai"));

/** A readable form of a text: the key with its arguments, or the literal. */
function show(text: Text): string {
  if ("literal" in text) return text.literal;
  if ("days" in text) return `days(${text.days.join(",")})`;
  if (text.values === undefined) return text.key;
  const args = Object.entries(text.values).map(([name, value]) => `${name}=${show(value)}`);
  return `${text.key}(${args.join(", ")})`;
}

/** One line per message, so the scripts below read like the Figma transcripts. */
function lines(messages: readonly Message[]): string[] {
  return messages.map((message) => {
    switch (message.kind) {
      case "time":
        return "time";
      case "assistant":
        return `${message.avatar ? "Moca Studio*" : "Moca Studio"}: ${show(message.text)}`;
      case "you":
        return `You: ${show(message.text)}`;
      case "where":
        return `cards(${message.selected ?? "none"}${message.active ? ", active" : ""})`;
      case "status":
        return `status ${message.tone}: ${show(message.text)}`;
      case "replies":
        return `replies${message.disabled ? " (disabled)" : ""}: ${message.replies.map((reply) => reply.id).join(" | ")}`;
    }
  });
}

const atWhere = run({ type: "start" });
const atOwner = run(
  { type: "start" },
  { type: "choose_where", where: "this_mac" },
  {
    type: "go",
    step: "owner",
  },
);
const named = reduce(atOwner, { type: "give_name", fullName: "Nasr Aldin" });
const created = reduce(named, { type: "owner_created", recoveryCodes: ["A", "B"] });
const atAbout = [
  { type: "touch_id", state: "added" } as const,
  { type: "codes_saved", saved: true } as const,
  { type: "go", step: "about" } as const,
].reduce(reduce, created);

describe("transcript (S12 Conversation)", () => {
  it("A2 asks where to run with the two cards (47:2234)", () => {
    expect(lines(transcript(atWhere))).toEqual([
      "time",
      "Moca Studio*: firstRun.chat.where.ask",
      "Moca Studio: firstRun.chat.where.explain",
      "cards(none, active)",
    ]);
    expect(pickable(transcript(atWhere)).map((reply) => reply.id)).toEqual(["this_mac", "server"]);
  });

  it("A2 answered “On this Mac” moves on to the name (47:3545)", () => {
    expect(lines(transcript(atOwner)).slice(3)).toEqual([
      "cards(this_mac)",
      "You: firstRun.where.thisMac",
      "Moca Studio*: firstRun.chat.where.done",
      "Moca Studio: firstRun.chat.owner.askName",
    ]);
    expect(pickable(transcript(atOwner))).toEqual([]);
  });

  it("A2 server: asks the address, then each check result offers its answers (48:3675)", () => {
    const asked = reduce(atWhere, { type: "choose_where", where: "server" });
    expect(lines(transcript(asked)).slice(4)).toEqual([
      "You: firstRun.where.server",
      "Moca Studio*: firstRun.chat.server.ask",
    ]);
    const typed = reduce(asked, { type: "server_input", value: "https://moca.tailnet.example" });
    const checking = reduce(typed, { type: "server_checking" });
    expect(lines(transcript(checking)).slice(6)).toEqual([
      "You: https://moca.tailnet.example",
      "Moca Studio*: firstRun.chat.server.checking",
      "status Checking: firstRun.server.statusChecking",
    ]);
    const url = "https://moca.tailnet.example";
    const results: [FlowState["server"], string[]][] = [
      [
        { state: "reachable", url, setupCodeRequired: true },
        [
          "Moca Studio*: firstRun.chat.server.found",
          "status Success: firstRun.server.statusReachable",
          "replies: continue_server | use_this_mac",
        ],
      ],
      [
        { state: "unreachable", code: "unreachable" },
        [
          "Moca Studio*: firstRun.chat.server.unreachable",
          "status Error: firstRun.server.error.unreachable",
          "replies: check_again | use_this_mac",
        ],
      ],
      [
        { state: "unreachable", code: "tls_failed" },
        [
          "Moca Studio*: firstRun.chat.server.refused",
          "status Error: firstRun.server.error.tls_failed",
          "replies: check_again | use_this_mac",
        ],
      ],
      [
        { state: "taken", url },
        [
          "Moca Studio*: firstRun.chat.server.taken",
          "status Taken: firstRun.server.statusTaken",
          "replies: sign_in | different_server",
        ],
      ],
    ];
    for (const [status, expected] of results) {
      const state = reduce(typed, { type: "server_checked", status });
      expect(lines(transcript(state)).slice(7)).toEqual(expected);
    }
  });

  it("A2 server continued: the answer stays in the history, the answers go", () => {
    const state = [
      { type: "choose_where", where: "server" } as const,
      { type: "server_input", value: "https://a.ts.net" } as const,
      {
        type: "server_checked",
        status: { state: "reachable", url: "https://a.ts.net", setupCodeRequired: false },
      } as const,
      { type: "go", step: "owner" } as const,
    ].reduce(reduce, atWhere);
    expect(lines(transcript(state)).slice(8)).toEqual([
      "status Success: firstRun.server.statusReachable",
      "You: firstRun.steps.continue",
      "Moca Studio*: firstRun.chat.owner.askName",
    ]);
  });

  it("B1 takes the name in chat, then flags password problems (49:7805)", () => {
    expect(lines(transcript(named)).slice(-4)).toEqual([
      "Moca Studio: firstRun.chat.owner.askName",
      "You: Nasr Aldin",
      "Moca Studio*: firstRun.chat.owner.niceToMeet(name=Nasr Aldin)",
      "Moca Studio: firstRun.chat.owner.panelOpened",
    ]);
    const typing = reduce(named, { type: "owner_field", field: "password", value: "short" });
    expect(lines(transcript(typing)).at(-1)).toBe("Moca Studio: firstRun.chat.owner.panelOpened");
    const weak = reduce(typing, { type: "owner_field", field: "confirm", value: "short" });
    expect(lines(transcript(weak)).at(-1)).toBe("Moca Studio: firstRun.chat.owner.passwordShort");
    const breached = [
      { type: "owner_field", field: "password", value: "correct horse battery" } as const,
      {
        type: "owner_refused",
        error: { field: "password", key: "firstRun.owner.passwordBreached" },
        breached: true,
      } as const,
    ].reduce(reduce, named);
    expect(lines(transcript(breached)).at(-1)).toBe(
      "Moca Studio: firstRun.chat.owner.passwordBreached",
    );
  });

  it("B1b offers Touch ID; waiting and cancelled show the answer (50:10848)", () => {
    expect(lines(transcript(created)).slice(-3)).toEqual([
      "Moca Studio: firstRun.chat.touchId.created",
      "Moca Studio: firstRun.chat.touchId.offer",
      "replies: touch_id | skip_touch_id",
    ]);
    const waiting = reduce(created, { type: "touch_id", state: "waiting" });
    expect(lines(transcript(waiting)).at(-1)).toBe("You: firstRun.touchId.setUp");
    const cancelled = reduce(created, { type: "touch_id", state: "cancelled" });
    const script = transcript(cancelled);
    expect(lines(script).slice(-3)).toEqual([
      "You: firstRun.touchId.setUp",
      "Moca Studio*: firstRun.chat.touchId.cancelled",
      "replies: touch_id | skip_touch_id",
    ]);
    const last = script.at(-1);
    expect(
      last?.kind === "replies" && last.replies[0] !== undefined && show(last.replies[0].text),
    ).toBe("firstRun.touchId.tryAgain");
    const unavailable = reduce(created, { type: "touch_id", state: "unavailable" });
    expect(lines(transcript(unavailable)).slice(-2)).toEqual([
      "Moca Studio: firstRun.chat.touchId.unavailable",
      "replies: skip_touch_id",
    ]);
  });

  it("B1c asks to save the codes; ticking the box answers (50:16645)", () => {
    const recovery = reduce(created, { type: "touch_id", state: "added" });
    expect(lines(transcript(recovery)).slice(-2)).toEqual([
      "Moca Studio*: firstRun.chat.recovery.touchIdOn",
      "Moca Studio: firstRun.chat.recovery.save",
    ]);
    const saved = reduce(recovery, { type: "codes_saved", saved: true });
    expect(lines(transcript(saved)).slice(-2)).toEqual([
      "You: firstRun.recovery.saved",
      "Moca Studio*: firstRun.chat.recovery.ready",
    ]);
    const skipped = reduce(created, { type: "touch_id", state: "skipped" });
    expect(lines(transcript(skipped)).slice(-4)).toEqual([
      "Moca Studio: firstRun.chat.touchId.offer",
      "You: firstRun.touchId.skip",
      "Moca Studio*: firstRun.chat.recovery.passwordOnly",
      "Moca Studio: firstRun.chat.recovery.save",
    ]);
  });

  it("B2 asks hours, then how much to hear (51:15276)", () => {
    expect(lines(transcript(atAbout)).slice(-2)).toEqual([
      "Moca Studio: firstRun.chat.about.askHours(name=Nasr)",
      "replies: hours_sun_thu | hours_mon_fri | hours_custom",
    ]);
    const hours = reduce(atAbout, { type: "hours_answered" });
    expect(lines(transcript(hours)).slice(-4)).toEqual([
      "You: firstRun.chat.about.sunThuAnswer",
      "Moca Studio*: firstRun.chat.about.sunThuSet(hours=09:00–18:00)",
      "Moca Studio: firstRun.chat.about.askHear",
      "replies: hear_balanced | hear_needs_me_only | hear_everything",
    ]);
    const saving = reduce(hours, { type: "busy", busy: true });
    expect(lines(transcript(saving)).at(-1)).toMatch(/^replies \(disabled\)/u);
    expect(pickable(transcript(saving))).toEqual([]);
  });

  it("B3 names the workspace, B3b asks freedom and creates it (52:17024, 53:18269)", () => {
    const workspace = reduce(atAbout, { type: "go", step: "workspace" });
    expect(lines(transcript(workspace)).slice(-7)).toEqual([
      "You: firstRun.chat.about.sunThuAnswer",
      "Moca Studio*: firstRun.chat.about.sunThuSet(hours=09:00–18:00)",
      "Moca Studio: firstRun.chat.about.askHear",
      "You: firstRun.about.hear.balanced",
      "Moca Studio*: firstRun.chat.about.heard.balanced",
      "Moca Studio: firstRun.chat.workspace.ask",
      "replies: name_home | name_work | name_personal",
    ]);
    const freedom = [
      { type: "workspace", change: { name: "Home" } } as const,
      { type: "workspace_named" } as const,
      { type: "go", step: "freedom" } as const,
    ].reduce(reduce, workspace);
    expect(lines(transcript(freedom)).slice(-4)).toEqual([
      "You: Home",
      "Moca Studio*: firstRun.chat.workspace.named(name=Home)",
      "Moca Studio: firstRun.chat.freedom.ask(name=Home)",
      "replies: go_with | explain | stricter",
    ]);
    const explained = transcript(freedom, [
      {
        step: "freedom",
        you: { key: "firstRun.chat.freedom.explain" },
        assistant: [{ key: "firstRun.chat.freedom.explanation" }],
      },
    ]);
    expect(lines(explained).slice(-3)).toEqual([
      "You: firstRun.chat.freedom.explain",
      "Moca Studio*: firstRun.chat.freedom.explanation",
      "replies: go_with | explain | stricter",
    ]);
    const strict = reduce(freedom, { type: "workspace", change: { preset: "supervised" } });
    expect(lines(transcript(strict)).at(-1)).toBe("replies: go_with | explain");
    const creating = reduce(freedom, { type: "busy", busy: true });
    expect(lines(transcript(creating)).slice(-2)).toEqual([
      "You: firstRun.chat.freedom.goWith(preset=preset.balanced)",
      "Moca Studio*: firstRun.chat.freedom.creating(name=Home)",
    ]);
  });

  describe("after a restart (U5): only what this window knows", () => {
    const resume = (progress: { codesSaved: boolean; touchIdDecided: boolean } | null) =>
      resumeState("Asia/Dubai", { signedIn: true, where: "this_mac", ownerName: "Nasr", progress });

    it("at B2: no earlier answers", () => {
      expect(lines(transcript(resume({ codesSaved: true, touchIdDecided: true })))).toEqual([
        "time",
        "Moca Studio*: firstRun.chat.resumed",
        "Moca Studio: firstRun.chat.about.askHours(name=Nasr)",
        "replies: hours_sun_thu | hours_mon_fri | hours_custom",
      ]);
    });

    it("with no progress on this Mac: B2, saying the codes were set up elsewhere (UI-N3)", () => {
      expect(lines(transcript(resume(null)))).toContain(
        "Moca Studio: firstRun.chat.codesElsewhere",
      );
    });

    it("at B1b: Touch ID offered again, then new codes", () => {
      const atTouchId = resume({ codesSaved: false, touchIdDecided: false });
      expect(lines(transcript(atTouchId))).toEqual([
        "time",
        "Moca Studio*: firstRun.chat.resumed",
        "Moca Studio: firstRun.chat.touchId.offer",
        "replies: touch_id | skip_touch_id",
      ]);
      const added = reduce(atTouchId, { type: "touch_id", state: "added" });
      expect(lines(transcript(added)).slice(-4)).toEqual([
        "You: firstRun.touchId.setUp",
        "Moca Studio*: firstRun.chat.recovery.touchIdOn",
        "Moca Studio: firstRun.chat.recovery.save",
        "Moca Studio: firstRun.chat.recovery.newCodes",
      ]);
    });

    it("at B1c: says nothing about Touch ID, which may have been added before", () => {
      const atCodes = resume({ codesSaved: false, touchIdDecided: true });
      const said = lines(transcript(atCodes));
      expect(said).toEqual([
        "time",
        "Moca Studio*: firstRun.chat.resumed",
        "Moca Studio: firstRun.chat.recovery.save",
        "Moca Studio: firstRun.chat.recovery.newCodes",
      ]);
      expect(said.join("\n")).not.toMatch(/touchIdOn|passwordOnly/u);
      const signIn = soFar(atCodes)[3];
      expect(signIn).toMatchObject({
        state: "Current",
        value: { key: "firstRun.chat.soFar.codesWaiting" },
      });
      const saved = reduce(atCodes, { type: "codes_saved", saved: true });
      expect(soFar(saved)[3]?.value).toEqual({ key: "firstRun.chat.soFar.signInReady" });
    });
  });

  it("is the same for the same state (switching layouts keeps it)", () => {
    expect(transcript(atAbout)).toEqual(transcript(structuredClone(atAbout)));
  });
});

describe("interpret (the composer)", () => {
  const options = [
    { id: "hours_sun_thu", label: "Sun–Thu, 9 to 6" },
    { id: "hours_mon_fri", label: "Mon–Fri, 9 to 6" },
  ] as const;

  it("picks an answer by digit or by its label", () => {
    expect(interpret(atAbout, "2", options)).toEqual({ kind: "reply", id: "hours_mon_fri" });
    expect(interpret(atAbout, " sun–thu, 9 TO 6 ", options)).toEqual({
      kind: "reply",
      id: "hours_sun_thu",
    });
    expect(interpret(atAbout, "9", options)).toEqual({ kind: "unknown", echo: true });
  });

  it("gives other text to the open question, or nowhere", () => {
    expect(interpret(atOwner, "Nasr Aldin", [])).toEqual({ kind: "name", value: "Nasr Aldin" });
    expect(interpret(named, "Nasr Aldin", [])).toMatchObject({ kind: "unknown" });
    const server = reduce(atWhere, { type: "choose_where", where: "server" });
    expect(interpret(server, "https://a.ts.net", [])).toEqual({
      kind: "server",
      value: "https://a.ts.net",
    });
    expect(freeTextSlot(reduce(server, { type: "server_checking" }))).toBeNull();
    const workspace = reduce(atAbout, { type: "go", step: "workspace" });
    expect(interpret(workspace, "Side projects", [])).toEqual({
      kind: "workspace",
      value: "Side projects",
    });
    expect(interpret(atAbout, "what can you do?", options)).toEqual({
      kind: "unknown",
      echo: true,
    });
  });

  it("never shows back what is typed during B1–B1c once the name is given (U6)", () => {
    // A password typed in the chat by mistake must not appear in the transcript.
    expect(interpret(named, "correct horse battery staple", [])).toEqual({
      kind: "unknown",
      echo: false,
    });
    expect(interpret(reduce(named, { type: "busy", busy: true }), "x", [])).toEqual({
      kind: "unknown",
      echo: false,
    });
    expect(interpret(created, "hunter2hunter2", [])).toEqual({ kind: "unknown", echo: false });
    const codes = reduce(created, { type: "touch_id", state: "skipped" });
    expect(interpret(codes, "secret", [])).toEqual({ kind: "unknown", echo: false });
    // An aside without the owner's words shows Moca Studio's answer only.
    const said = lines(
      transcript(named, [
        { step: "owner", you: null, assistant: [{ key: "firstRun.chat.unknownPrivate" }] },
      ]),
    );
    expect(said.at(-1)).toBe("Moca Studio: firstRun.chat.unknownPrivate");
    expect(said.join("\n")).not.toContain("You: correct");
  });
});

describe("soFar (Your Moca Studio so far)", () => {
  const view = (state: FlowState) =>
    soFar(state).map((item) => `${item.state} ${show(item.value)}`);

  it("follows the Figma tables", () => {
    expect(view(atWhere)).toEqual([
      "Done firstRun.chat.soFar.languageValue",
      "Current firstRun.chat.soFar.waiting",
      "Upcoming —",
      "Upcoming —",
      "Upcoming —",
      "Upcoming —",
    ]);
    const checking = [
      { type: "choose_where", where: "server" } as const,
      { type: "server_checking" } as const,
    ].reduce(reduce, atWhere);
    expect(view(checking)[1]).toBe("Current firstRun.chat.soFar.serverChecking");
    expect(view(named).slice(1, 3)).toEqual([
      "Done firstRun.sidebar.thisMac",
      "Current firstRun.chat.soFar.ownerWaiting(name=Nasr Aldin)",
    ]);
    expect(view(created)[3]).toBe("Current firstRun.chat.soFar.touchIdSettingUp");
    const recovery = reduce(created, { type: "touch_id", state: "added" });
    expect(view(recovery)[3]).toBe("Current firstRun.chat.soFar.touchIdCodesWaiting");
    expect(view(reduce(recovery, { type: "codes_saved", saved: true }))[3]).toBe(
      "Done firstRun.chat.soFar.touchIdAndCodes",
    );
    expect(view(atAbout)[4]).toBe("Current firstRun.chat.soFar.hoursWaiting");
    const hearing = reduce(atAbout, { type: "hours_answered" });
    expect(view(hearing)[4]).toBe(
      "Current firstRun.chat.soFar.hoursHearing(days=firstRun.about.sunThu, hours=09:00–18:00)",
    );
    const custom = [
      { type: "about", change: { days: "custom", customDays: [1, 3, 7] } } satisfies Action,
      { type: "go", step: "workspace" } satisfies Action,
    ].reduce(reduce, hearing);
    expect(view(custom)[4]).toBe(
      "Done firstRun.sidebar.aboutValue(days=days(7,1,3), hours=09:00–18:00)",
    );
    expect(view(custom)[5]).toBe("Current firstRun.chat.soFar.workspaceWaiting");
    const freedom = reduce(custom, { type: "go", step: "freedom" });
    expect(view(freedom)[5]).toBe(
      "Current firstRun.chat.soFar.workspaceFreedom(name=Home, preset=preset.balanced)",
    );
  });
});

describe("formatDays", () => {
  it("names the days in the locale, Sunday first as given", () => {
    expect(formatDays([7, 1, 3], "en-GB")).toBe("Sun, Mon and Wed");
    expect(formatDays([7, 1], "ar-u-nu-latn")).toContain("الأحد");
  });
});
