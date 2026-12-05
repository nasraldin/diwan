import {
  ProviderAccountList,
  Run,
  type RunEvent,
  type RunnerTool,
  UsageSummary,
} from "@diwan/contracts";
import pg from "pg";
import { afterEach, describe, expect, it } from "vitest";

import { authHeaders } from "../../test/auth.js";
import { createTestClock } from "../../test/clock.js";
import { ChannelClient, TOOLS, enrollTestRunner, hello, signedAnswer } from "../../test/runner.js";
import { type TestServer, startTestServer } from "../../test/server.js";

const servers: TestServer[] = [];
const clients: ChannelClient[] = [];

afterEach(async () => {
  await Promise.all(clients.splice(0).map((client) => client.close()));
  await Promise.all(servers.splice(0).map((server) => server.stop()));
});

async function until(predicate: () => Promise<boolean> | boolean, ms = 5_000): Promise<void> {
  const deadline = Date.now() + ms;
  while (!(await predicate())) {
    if (Date.now() > deadline) throw new Error("timed out");
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
}

/** Claude Code and Codex both signed in on the machine. */
const BOTH: RunnerTool[] = TOOLS.map((tool) =>
  tool.name === "codex" ? { ...tool, signedIn: true, status: "signed_in" } : tool,
);

/**
 * A server whose clock reads 14:00 on 10 November in Dubai (the owner's time zone), the owner
 * signed in, and one machine with Claude Code and Codex signed in.
 */
async function setup(now = "2026-11-10T10:00:00Z") {
  const clock = createTestClock(new Date(now));
  const server = await startTestServer({ clock });
  servers.push(server);
  const enrolled = await enrollTestRunner(server);
  const client = new ChannelClient(
    server.url,
    signedAnswer(enrolled.runnerId, enrolled.keys.privateKey),
  );
  clients.push(client);
  expect(await client.settled()).toBe("welcome");
  client.send(hello(BOTH));
  const call = (path: string, init: RequestInit = {}) =>
    fetch(`${server.url}${path}`, {
      ...init,
      headers: {
        ...authHeaders(enrolled.accessToken),
        ...(init.body === undefined ? {} : { "content-type": "application/json" }),
      },
    });
  const accounts: Record<"claude" | "codex", string> = { claude: "", codex: "" };
  await until(async () => {
    const list = ProviderAccountList.parse(
      await (await call("/v1/provider-accounts")).json(),
    ).accounts;
    for (const account of list) {
      if (account.provider === "claude" || account.provider === "codex") {
        accounts[account.provider] = account.id;
      }
    }
    return accounts.claude !== "" && accounts.codex !== "";
  });
  const start = async (provider: "claude" | "codex", title: string) => {
    const response = await call("/v1/runs", {
      method: "POST",
      body: JSON.stringify({
        runnerId: enrolled.runnerId,
        providerAccountId: accounts[provider],
        folder: "/Users/layla/Projects/Ajrly",
        title,
        prompt: "Work on it.",
      }),
    });
    expect(response.status).toBe(201);
    return Run.parse(await response.json());
  };
  /** The machine sends a run's events and the server stores them. */
  const send = async (runId: string, events: RunEvent[]) => {
    const last = Math.max(...events.map((each) => each.seq));
    client.send({ kind: "run.events", runId, events });
    await until(() =>
      client.messages.some(
        (message) => message.kind === "run.ack" && message.runId === runId && message.seq >= last,
      ),
    );
  };
  const usage = async () => {
    const response = await call("/v1/usage");
    expect(response.status).toBe(200);
    return UsageSummary.parse(await response.json());
  };
  const getRun = async (id: string) => Run.parse(await (await call(`/v1/runs/${id}`)).json());
  return { server, clock, call, start, send, usage, getRun, accounts };
}

const event = (runId: string, seq: number, at: string, type: RunEvent["type"], payload: unknown) =>
  ({ runId, seq, at, type, payload }) as RunEvent;
const tokens = (
  input: number,
  output: number,
  cache: number,
  costUsd: number | null,
  exact: boolean,
) => ({
  inputTokens: input,
  outputTokens: output,
  cacheTokens: cache,
  costUsd,
  exact,
});

describe("usage capture and the Usage view (DIW-114)", () => {
  it("counts today in the owner's time zone, by account, from each usage event's time", async () => {
    const { start, send, usage, getRun, accounts } = await setup();
    const run = await start("claude", "Refund rules for partial cancellations");
    await send(run.id, [
      event(run.id, 0, "2026-11-09T19:00:00.000Z", "started", {
        adapter: "claude-code",
        adapterVersion: "2.1.4",
      }),
      // 23:59:59 on 9 November in Dubai: yesterday.
      event(run.id, 1, "2026-11-09T19:59:59.000Z", "usage", tokens(5_000, 100, 0, 1, true)),
      // 00:00 on 10 November in Dubai: today.
      event(run.id, 2, "2026-11-09T20:00:00.000Z", "usage", tokens(1_200, 340, 60, 0.42, true)),
      event(run.id, 3, "2026-11-10T09:00:00.000Z", "usage", tokens(800, 60, 0, 0.1, true)),
    ]);

    const summary = await usage();
    expect(summary).toMatchObject({
      period: "today",
      from: "2026-11-09T20:00:00.000Z",
      to: "2026-11-10T20:00:00.000Z",
      timeZone: "Asia/Dubai",
      asOf: "2026-11-10T10:00:00.000Z",
      runCount: 1,
    });
    // Micro-dollar sums: 0.42 + 0.1 is exactly 0.52 (in floating point 0.52 too, by luck; the
    // projection test proves the many-small-costs case).
    expect(summary.totals).toEqual({
      inputTokens: 2_000,
      outputTokens: 400,
      cacheTokens: 60,
      exactCostUsd: 0.52,
      estimatedCostUsd: 0,
      unpricedTokens: 0,
      capped: false,
    });
    const claude = summary.accounts.find((each) => each.account.id === accounts.claude);
    expect(claude).toMatchObject({
      billing: "api",
      runCount: 1,
      limitEvents: 0,
      lastLimit: null,
      remaining: null,
      usage: summary.totals,
    });
    // An account with no usage today is listed with zeros, its billing not known yet.
    const codex = summary.accounts.find((each) => each.account.id === accounts.codex);
    expect(codex).toMatchObject({ billing: "unknown", runCount: 0, usage: { inputTokens: 0 } });
    expect(summary.runs).toEqual([
      {
        runId: run.id,
        taskKey: run.taskKey,
        title: "Refund rules for partial cancellations",
        adapter: "claude-code",
        providerAccountId: accounts.claude,
        state: "running",
        usage: summary.totals,
      },
    ]);
    // The run itself carries all its usage, yesterday's too.
    expect((await getRun(run.id)).usage).toEqual({
      inputTokens: 7_000,
      outputTokens: 500,
      cacheTokens: 60,
      costUsd: 1.52,
      exact: true,
      capped: false,
    });
  });

  it("replays seven days of runner usage into the run while the Usage response counts only today", async () => {
    const { start, send, usage, getRun } = await setup("2026-11-26T10:00:00Z");
    const run = await start("claude", "Seven-day usage fixture");
    const week = Array.from({ length: 7 }, (_, day) => {
      const at = new Date(Date.UTC(2026, 10, 20 + day, 9)).toISOString();
      return event(run.id, day, at, "usage", tokens(100 * (day + 1), 10, 0, 0.25, true));
    });
    await send(run.id, week);

    const [today, recorded] = await Promise.all([usage(), getRun(run.id)]);
    expect(today.from).toBe("2026-11-25T20:00:00.000Z");
    expect(today.runCount).toBe(1);
    expect(today.totals).toMatchObject({ inputTokens: 700, outputTokens: 10, exactCostUsd: 0.25 });
    expect(recorded.usage).toMatchObject({ inputTokens: 2_800, outputTokens: 70, costUsd: 1.75 });
  });

  it("rolls over at the owner's midnight", async () => {
    // 23:55 in Dubai.
    const { clock, start, send, usage } = await setup("2026-11-10T19:55:00Z");
    const run = await start("claude", "Receipts");
    await send(run.id, [
      event(run.id, 0, "2026-11-10T19:50:00.000Z", "usage", tokens(100, 10, 0, 0.05, true)),
    ]);
    expect((await usage()).totals.exactCostUsd).toBe(0.05);
    clock.advance(6 * 60_000); // 00:01 in Dubai: a new day
    const tomorrow = await usage();
    expect(tomorrow.from).toBe("2026-11-10T20:00:00.000Z");
    expect(tomorrow.totals.exactCostUsd).toBe(0);
    expect(tomorrow.runs).toEqual([]);
    expect(tomorrow.runCount).toBe(0);
  });

  it("keeps a subscription's cost as an estimate, Codex's tokens unpriced, and never counts a replay twice", async () => {
    const { start, send, usage, getRun, accounts } = await setup();
    const claudeRun = await start("claude", "Subscription work");
    const codexRun = await start("codex", "Codex work");
    const subscription = event(
      claudeRun.id,
      0,
      "2026-11-10T08:00:00.000Z",
      "usage",
      tokens(1_000, 200, 0, 0.3, false),
    );
    await send(claudeRun.id, [subscription]);
    await send(claudeRun.id, [subscription]); // replayed after a reconnect
    await send(codexRun.id, [
      event(codexRun.id, 0, "2026-11-10T08:30:00.000Z", "usage", tokens(900, 40, 300, null, false)),
    ]);

    const summary = await usage();
    expect(summary.totals).toEqual({
      inputTokens: 1_900,
      outputTokens: 240,
      cacheTokens: 300,
      exactCostUsd: 0,
      estimatedCostUsd: 0.3,
      unpricedTokens: 1_240,
      capped: false,
    });
    const byId = new Map(summary.accounts.map((each) => [each.account.id, each]));
    expect(byId.get(accounts.claude)).toMatchObject({
      billing: "subscription",
      usage: { estimatedCostUsd: 0.3, exactCostUsd: 0 },
      // Nothing learned yet: no remaining figure is made up.
      remaining: null,
    });
    expect(byId.get(accounts.codex)).toMatchObject({
      billing: "subscription",
      usage: { unpricedTokens: 1_240, exactCostUsd: 0, estimatedCostUsd: 0 },
    });
    // The runs that cost the most first; unpriced ones after, by tokens.
    expect(summary.runs.map((each) => each.runId)).toEqual([claudeRun.id, codexRun.id]);
    expect((await getRun(codexRun.id)).usage.costUsd).toBeNull();
    expect((await getRun(claudeRun.id)).usage).toMatchObject({ costUsd: 0.3, exact: false });
  });

  it("shows the latest limit, counts limit events, and estimates what is left of a learned limit", async () => {
    const { server, start, send, usage, accounts } = await setup();
    const run = await start("claude", "Limited work");
    await send(run.id, [
      event(
        run.id,
        0,
        "2026-11-10T07:00:00.000Z",
        "usage",
        tokens(300_000, 100_000, 20_000, 2, false),
      ),
      event(run.id, 1, "2026-11-10T09:10:00.000Z", "rate_limited", {
        resetAt: "2026-11-10T11:00:00.000Z",
      }),
    ]);
    await until(async () => {
      const state = (await usage()).runs[0]?.state;
      return state === "rate_limited" || state === "paused";
    });
    let claude = (await usage()).accounts.find((each) => each.account.id === accounts.claude);
    expect(claude).toMatchObject({
      billing: "subscription",
      limitEvents: 1,
      lastLimit: { at: "2026-11-10T09:10:00.000Z", resetAt: "2026-11-10T11:00:00.000Z" },
      remaining: null,
    });

    // A learned limit (DIW-213 learns them): 1M tokens per 5 hours, 420k used since 05:00 UTC.
    const admin = new pg.Client({ connectionString: server.database.url });
    await admin.connect();
    await admin.query(`UPDATE provider_accounts SET limits = $1 WHERE id = $2`, [
      JSON.stringify([{ window: "5h", limit: 1_000_000, unit: "tokens", confidence: 0.6 }]),
      accounts.claude,
    ]);
    await admin.end();
    claude = (await usage()).accounts.find((each) => each.account.id === accounts.claude);
    expect(claude?.remaining).toEqual({
      window: "5h",
      limit: 1_000_000,
      unit: "tokens",
      confidence: 0.6,
      fractionLeft: expect.closeTo(0.58, 10) as number,
    });
  });

  it("sums past int64 and past 2^53 − 1 without failing or rounding silently (DIW-114 security review)", async () => {
    const { server, start, send, usage, accounts } = await setup();
    const run = await start("claude", "Huge usage");
    await send(run.id, [
      event(run.id, 0, "2026-11-10T08:00:00.000Z", "usage", tokens(1, 1, 1, 0.01, true)),
    ]);
    // Rows the contract would never let in, written straight to the table: the sums must still
    // come back (numeric, not int64) and say they are capped.
    const admin = new pg.Client({ connectionString: server.database.url });
    await admin.connect();
    const max = "9223372036854775807"; // int64
    for (let seq = 1; seq <= 3; seq += 1) {
      await admin.query(
        `INSERT INTO usage_records (run_id, seq, provider_account_id, at, input_tokens, output_tokens, cache_tokens, cost_micro_usd, exact)
         VALUES ($1, $2, $3, '2026-11-10T08:00:00Z', $4, $4, $4, $4, true)`,
        [run.id, 100 + seq, accounts.claude, max],
      );
    }
    await admin.end();
    const summary = await usage();
    expect(summary.totals).toMatchObject({
      inputTokens: Number.MAX_SAFE_INTEGER,
      exactCostUsd: Number.MAX_SAFE_INTEGER / 1_000_000,
      capped: true,
    });
    expect(summary.accounts.find((each) => each.account.id === accounts.claude)?.usage.capped).toBe(
      true,
    );
    expect(summary.runs[0]?.usage.capped).toBe(true);
    // Just past 2^53 − 1 but well inside int64: capped too, not rounded.
    const fresh = await setup();
    const small = await fresh.start("claude", "Past 2^53");
    await fresh.send(small.id, [
      event(small.id, 0, "2026-11-10T08:00:00.000Z", "usage", tokens(1, 0, 0, null, false)),
    ]);
    const second = new pg.Client({ connectionString: fresh.server.database.url });
    await second.connect();
    await second.query(
      `INSERT INTO usage_records (run_id, seq, provider_account_id, at, input_tokens, output_tokens, cache_tokens, cost_micro_usd, exact)
       VALUES ($1, 1, $2, '2026-11-10T08:00:00Z', $3, 0, 0, NULL, false)`,
      [small.id, fresh.accounts.claude, String(Number.MAX_SAFE_INTEGER)],
    );
    await second.end();
    expect((await fresh.usage()).totals).toMatchObject({
      inputTokens: Number.MAX_SAFE_INTEGER,
      unpricedTokens: Number.MAX_SAFE_INTEGER,
      capped: true,
    });
  });

  it("is empty but complete on a day with no usage, and needs a signed-in owner", async () => {
    const { server, usage } = await setup();
    const summary = await usage();
    expect(summary.totals).toEqual({
      inputTokens: 0,
      outputTokens: 0,
      cacheTokens: 0,
      exactCostUsd: 0,
      estimatedCostUsd: 0,
      unpricedTokens: 0,
      capped: false,
    });
    expect(summary.runs).toEqual([]);
    expect(summary.accounts.length).toBeGreaterThanOrEqual(2);
    expect((await fetch(`${server.url}/v1/usage`)).status).toBe(401);
    expect(
      (await fetch(`${server.url}/v1/usage?period=week`, { headers: {} })).status,
    ).toBeGreaterThanOrEqual(400);
  });
});
