import { Owner, OwnerRecord, RecoveryCodeSet, SignInResult, TotpEnrolment } from "@diwan/contracts";
import pg from "pg";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";

import {
  MAC,
  OWNER,
  authHeaders,
  expectStoredRecoveryCodes,
  signUpOwner,
} from "../../test/auth.js";
import { type TestClock, createTestClock } from "../../test/clock.js";
import { type TestServer, startTestServer } from "../../test/server.js";
import { totpCode } from "../auth/totp.js";

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const STEP_MS = 30 * SECOND;

const servers: TestServer[] = [];

afterEach(async () => {
  await Promise.all(servers.splice(0).map((server) => server.stop()));
});

interface Setup {
  server: TestServer;
  clock: TestClock;
  owner: Awaited<ReturnType<typeof signUpOwner>>;
  headers: Record<string, string>;
}

async function setup(): Promise<Setup> {
  const clock = createTestClock();
  const server = await startTestServer({ clock });
  servers.push(server);
  const owner = await signUpOwner(server);
  return { server, clock, owner, headers: authHeaders(owner.tokens.accessToken) };
}

function post(server: TestServer, path: string, body?: unknown, headers = {}): Promise<Response> {
  return fetch(`${server.url}${path}`, {
    method: "POST",
    headers: body === undefined ? headers : { "content-type": "application/json", ...headers },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

async function json<T>(response: Response, status: number, parse: (value: unknown) => T) {
  const body: unknown = await response.json();
  expect(response.status, JSON.stringify(body)).toBe(status);
  return parse(body);
}

async function sql<T>(server: TestServer, text: string, values: unknown[] = []): Promise<T[]> {
  const client = new pg.Client({ connectionString: server.database.url });
  await client.connect();
  try {
    return (await client.query(text, values)).rows as T[];
  } finally {
    await client.end();
  }
}

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function base32Decode(text: string): Buffer {
  const bytes: number[] = [];
  let bits = 0;
  let value = 0;
  for (const char of text) {
    value = (value << 5) | BASE32.indexOf(char);
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

const stepAt = (clock: TestClock): number => Math.floor(clock.now().getTime() / STEP_MS);
const codeAt = (secret: Buffer, clock: TestClock): string => totpCode(secret, stepAt(clock));
const otherCode = (code: string): string => (code === "000000" ? "111111" : "000000");

/** 400 with the one issue a wrong, used or unmatched code gets. */
async function expectWrongCode(response: Response): Promise<void> {
  expect(response.status).toBe(400);
  expect(await response.json()).toEqual({
    code: "bad_request",
    issues: [{ path: ["body", "code"], message: "validation.twoStepCodeWrong" }],
    retryAfterSeconds: null,
  });
}

async function enrol(server: TestServer, headers: Record<string, string>) {
  const enrolment = await json(await post(server, "/v1/auth/totp", undefined, headers), 200, (v) =>
    TotpEnrolment.parse(v),
  );
  return { enrolment, secret: base32Decode(enrolment.secret) };
}

/** Enrols and confirms with the current code; returns the raw secret and the code used. */
async function enableTotp({ server, clock, headers }: Setup) {
  const { enrolment, secret } = await enrol(server, headers);
  const code = codeAt(secret, clock);
  const owner = await json(
    await post(server, "/v1/auth/totp/confirm", { code }, headers),
    200,
    (v) => Owner.parse(v),
  );
  expect(owner.twoStepEnabled).toBe(true);
  return { enrolment, secret, code };
}

function newDeviceSignIn(server: TestServer, twoStepCode: string): Promise<Response> {
  return post(server, "/v1/auth/sign-in/password", {
    password: OWNER.password,
    twoStepCode,
    device: { ...MAC, name: "Office iMac" },
    credential: null,
  });
}

/**
 * Every text-like (text, varchar, char, json, jsonb, array) and bytea column in `public` that
 * contains one of these; text-like columns are compared as `::text`.
 */
/**
 * Every text-like or bytea column in the public schema that contains any of the needles. One
 * connection and one query per column: a connection per probe made this scan hundreds of
 * connect/disconnect round trips, which took over the test timeout on a busy machine.
 */
async function findEverywhere(server: TestServer, text: string[], bytes: Buffer[]) {
  const client = new pg.Client({ connectionString: server.database.url });
  await client.connect();
  try {
    const columns = (
      await client.query<{ table_name: string; column_name: string; data_type: string }>(
        `SELECT table_name, column_name, data_type FROM information_schema.columns
         WHERE table_schema = 'public'
           AND data_type IN ('text', 'character varying', 'character', 'json', 'jsonb', 'ARRAY', 'bytea')`,
      )
    ).rows;
    for (const type of ["bytea", "jsonb", "ARRAY"]) {
      expect(
        columns.some((column) => column.data_type === type),
        type,
      ).toBe(true);
    }
    const hits: string[] = [];
    for (const { table_name: table, column_name: column, data_type: type } of columns) {
      const needles: unknown[] = type === "bytea" ? bytes : text.map((value) => `%${value}%`);
      if (needles.length === 0) continue;
      const where =
        type === "bytea"
          ? `EXISTS (SELECT 1 FROM unnest($1::bytea[]) AS needle WHERE position(needle in "${column}") > 0)`
          : `"${column}"::text LIKE ANY($1::text[])`;
      const { rows } = await client.query<{ n: string }>(
        `SELECT count(*) AS n FROM "${table}" WHERE ${where}`,
        [needles],
      );
      if (rows[0]?.n !== "0") hits.push(`${table}.${column}`);
    }
    return hits;
  } finally {
    await client.end();
  }
}

describe("two-step sign-in setup", () => {
  it("TOTP secret is encrypted at rest; only secretRef is stored", async () => {
    const context = await setup();
    const { server } = context;
    const { enrolment, secret } = await enableTotp(context);

    const record = OwnerRecord.parse(await server.auth.store.getOwnerRecord());
    expect(z.uuid().safeParse(record.totp?.secretRef).success).toBe(true);
    const rows = await sql<{ id: string; purpose: string }>(
      server,
      "SELECT id, purpose FROM secrets",
    );
    expect(rows).toEqual([{ id: record.totp?.secretRef, purpose: "totp" }]);
    expect(await sql(server, "SELECT totp_pending_secret_ref FROM owner")).toEqual([
      { totp_pending_secret_ref: null },
    ]);

    const text = [enrolment.secret, enrolment.secret.toLowerCase(), secret.toString("hex")];
    expect(await findEverywhere(server, text, [secret])).toEqual([]);
    // The scan does find what is there, in text and bytea columns alike.
    const [stored] = await sql<{ ciphertext: Buffer }>(server, "SELECT ciphertext FROM secrets");
    expect(await findEverywhere(server, ["totp"], [stored?.ciphertext ?? Buffer.alloc(1)])).toEqual(
      expect.arrayContaining(["secrets.purpose", "secrets.ciphertext"]),
    );
  });

  it("the pending secret is encrypted at rest too", async () => {
    const { server, headers } = await setup();
    const { enrolment, secret } = await enrol(server, headers);
    expect(await sql(server, "SELECT purpose FROM secrets")).toEqual([{ purpose: "totp_pending" }]);
    expect(await findEverywhere(server, [enrolment.secret], [secret])).toEqual([]);
  });

  it("the enrolment secret is never returned again", async () => {
    const context = await setup();
    const { server, clock, headers } = context;
    const head = await server.eventLog.head();
    const { enrolment, secret } = await enrol(server, headers);
    expect(enrolment.otpauthUri).toContain(`secret=${enrolment.secret}`);
    // Starting does not turn it on, and tells no one.
    const before = await json(await fetch(`${server.url}/v1/owner`, { headers }), 200, (v) =>
      Owner.parse(v),
    );
    expect(before.twoStepEnabled).toBe(false);
    expect((await server.eventLog.list(head, 100)).events).toEqual([]);

    const confirm = await post(
      server,
      "/v1/auth/totp/confirm",
      { code: codeAt(secret, clock) },
      headers,
    );
    const confirmText = await confirm.text();
    expect(confirm.status).toBe(200);
    expect(confirmText).not.toContain(enrolment.secret);

    const me = await fetch(`${server.url}/v1/owner`, { headers });
    const meText = await me.text();
    expect(meText).not.toContain(enrolment.secret);
    const owner = Owner.parse(JSON.parse(meText));
    expect(owner.twoStepEnabled).toBe(true);
    expect(JSON.parse(meText)).not.toHaveProperty("totp");

    const { events } = await server.eventLog.list(head, 100);
    expect(events.map((event) => event.type)).toEqual(["owner.updated"]);
    expect(Owner.parse(events[0]?.payload).twoStepEnabled).toBe(true);
    expect(JSON.stringify(events)).not.toContain(enrolment.secret);
  });

  it("a TOTP code cannot be reused", async () => {
    const context = await setup();
    const { server, clock, headers } = context;
    const { secret, code } = await enableTotp(context);
    // The step that confirmed is used up: for sign-in, for disabling and for confirming again.
    expect((await newDeviceSignIn(server, code)).status).toBe(401);
    await expectWrongCode(await post(server, "/v1/auth/totp/disable", { code }, headers));
    await expectWrongCode(await post(server, "/v1/auth/totp/confirm", { code }, headers));

    clock.advance(STEP_MS);
    const next = codeAt(secret, clock);
    const signedIn = await json(await newDeviceSignIn(server, next), 200, (v) =>
      SignInResult.parse(v),
    );
    expect(signedIn.owner.twoStepEnabled).toBe(true);
    await expectWrongCode(await post(server, "/v1/auth/totp/disable", { code: next }, headers));
    clock.advance(STEP_MS);
    const owner = await json(
      await post(server, "/v1/auth/totp/disable", { code: codeAt(secret, clock) }, headers),
      200,
      (v) => Owner.parse(v),
    );
    expect(owner.twoStepEnabled).toBe(false);
  });

  it("disable needs a valid code", async () => {
    const context = await setup();
    const { server, clock, headers } = context;
    const { secret } = await enableTotp(context);
    clock.advance(STEP_MS);
    const current = codeAt(secret, clock);

    await expectWrongCode(
      await post(server, "/v1/auth/totp/disable", { code: otherCode(current) }, headers),
    );
    const format = await post(server, "/v1/auth/totp/disable", { code: "12ab" }, headers);
    expect(format.status).toBe(400);
    expect(await format.json()).toMatchObject({
      issues: [{ path: ["body", "code"], message: "validation.twoStepCode" }],
    });
    // Wrong codes here do not feed the sign-in lock (the session is signed in already).
    expect(await sql(server, "SELECT failed_attempts FROM owner")).toEqual([
      { failed_attempts: 0 },
    ]);
    expect((await sql(server, "SELECT id FROM secrets")).length).toBe(1);

    const head = await server.eventLog.head();
    const owner = await json(
      await post(server, "/v1/auth/totp/disable", { code: current }, headers),
      200,
      (v) => Owner.parse(v),
    );
    expect(owner.twoStepEnabled).toBe(false);
    const { events } = await server.eventLog.list(head, 100);
    expect(events.map((event) => event.type)).toEqual(["owner.updated"]);
    expect(await sql(server, "SELECT id FROM secrets")).toEqual([]);
    expect(
      await sql(
        server,
        "SELECT totp_secret_ref, totp_pending_secret_ref, totp_confirmed_at, totp_last_used_step FROM owner",
      ),
    ).toEqual([
      {
        totp_secret_ref: null,
        totp_pending_secret_ref: null,
        totp_confirmed_at: null,
        totp_last_used_step: null,
      },
    ]);
    // A new device signs in without a code again.
    expect((await newDeviceSignIn(server, "000000")).status).toBe(200);
    // Nothing left to turn off.
    clock.advance(STEP_MS);
    await expectWrongCode(
      await post(server, "/v1/auth/totp/disable", { code: codeAt(secret, clock) }, headers),
    );
  });

  it("confirm needs a code from the newest pending secret", async () => {
    const { server, clock, headers } = await setup();
    // No enrolment started.
    await expectWrongCode(await post(server, "/v1/auth/totp/confirm", { code: "123456" }, headers));

    const first = await enrol(server, headers);
    const second = await enrol(server, headers);
    expect(second.enrolment.secret).not.toBe(first.enrolment.secret);
    // Starting again replaces the pending secret.
    expect(await sql(server, "SELECT purpose FROM secrets")).toEqual([{ purpose: "totp_pending" }]);
    const firstCode = codeAt(first.secret, clock);
    const secondCode = codeAt(second.secret, clock);
    if (firstCode !== secondCode) {
      await expectWrongCode(
        await post(server, "/v1/auth/totp/confirm", { code: firstCode }, headers),
      );
    }
    await expectWrongCode(
      await post(server, "/v1/auth/totp/confirm", { code: otherCode(secondCode) }, headers),
    );
    const owner = await json(
      await post(server, "/v1/auth/totp/confirm", { code: secondCode }, headers),
      200,
      (v) => Owner.parse(v),
    );
    expect(owner.twoStepEnabled).toBe(true);
  });

  it("a new secret needs two-step sign-in turned off first", async () => {
    const context = await setup();
    const { server, clock, headers } = context;
    const old = await enableTotp(context);
    const oldRef = OwnerRecord.parse(await server.auth.store.getOwnerRecord()).totp?.secretRef;
    // While it is on, a fresh session cannot swap the secret without a current code.
    const again = await post(server, "/v1/auth/totp", undefined, headers);
    expect(again.status).toBe(409);
    expect(await again.json()).toEqual({
      code: "two_step_enabled",
      issues: [],
      retryAfterSeconds: null,
    });
    expect(await sql(server, "SELECT id, purpose FROM secrets")).toEqual([
      { id: oldRef, purpose: "totp" },
    ]);

    clock.advance(STEP_MS);
    await json(
      await post(server, "/v1/auth/totp/disable", { code: codeAt(old.secret, clock) }, headers),
      200,
      (v) => Owner.parse(v),
    );
    const fresh = await enrol(server, headers);
    await json(
      await post(server, "/v1/auth/totp/confirm", { code: codeAt(fresh.secret, clock) }, headers),
      200,
      (v) => Owner.parse(v),
    );
    const record = OwnerRecord.parse(await server.auth.store.getOwnerRecord());
    expect(record.totp?.secretRef).not.toBe(oldRef);
    expect(await sql(server, "SELECT id, purpose FROM secrets")).toEqual([
      { id: record.totp?.secretRef, purpose: "totp" },
    ]);
    clock.advance(STEP_MS);
    const oldCode = codeAt(old.secret, clock);
    if (oldCode !== codeAt(fresh.secret, clock)) {
      expect((await newDeviceSignIn(server, oldCode)).status).toBe(401);
    }
    expect((await newDeviceSignIn(server, codeAt(fresh.secret, clock))).status).toBe(200);
  });

  it("two-step changes need a recent sign-in", async () => {
    const { server, clock, headers } = await setup();
    clock.advance(11 * MINUTE);
    for (const path of ["/v1/auth/totp", "/v1/auth/recovery-codes"]) {
      const response = await post(server, path, undefined, headers);
      expect(response.status).toBe(401);
      expect(await response.json()).toMatchObject({ code: "reauth_required" });
    }
    for (const path of ["/v1/auth/totp/confirm", "/v1/auth/totp/disable"]) {
      const response = await post(server, path, { code: "123456" }, headers);
      expect(response.status).toBe(401);
      expect(await response.json()).toMatchObject({ code: "reauth_required" });
    }
  });
});

describe("recovery codes", () => {
  it("regenerating recovery codes invalidates the old ones", async () => {
    const { server, owner, headers } = await setup();
    const set = await json(
      await post(server, "/v1/auth/recovery-codes", undefined, headers),
      200,
      (v) => RecoveryCodeSet.parse(v),
    );
    expect(set.codes).toHaveLength(10);
    expect(new Set(set.codes).size).toBe(10);
    for (const code of set.codes) expect(owner.recoveryCodes.codes).not.toContain(code);
    await expectStoredRecoveryCodes(server, set.codes);

    const recover = (recoveryCode: string) =>
      post(server, "/v1/auth/sign-in/recovery-code", {
        recoveryCode,
        device: MAC,
        credential: null,
      });
    expect((await recover(owner.recoveryCodes.codes[0] ?? "")).status).toBe(401);
    const result = await json(await recover(set.codes[0] ?? ""), 200, (v) => SignInResult.parse(v));
    expect(result.recoveryCodesLeft).toBe(9);

    // Only hashes are stored, ten of them.
    const rows = await sql<{ hash: string }>(server, "SELECT hash FROM recovery_codes");
    expect(rows).toHaveLength(10);
    expect(await findEverywhere(server, set.codes, [])).toEqual([]);
    expect(await findEverywhere(server, [rows[0]?.hash ?? "-"], [])).toEqual([
      "recovery_codes.hash",
    ]);
  });
});
