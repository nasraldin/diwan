import assert from "node:assert/strict";
import { test } from "node:test";

import { poll } from "./poll.mjs";

test("polls in order until a result is accepted", async () => {
  let count = 0;
  const result = await poll(() => ++count, {
    accept: (value) => value >= 3,
    intervalMs: 1,
    attempts: 5,
  });
  assert.equal(result, 3);
  assert.equal(count, 3);
});

test("returns the most recent status when the attempts are used", async () => {
  let count = 0;
  const result = await poll(() => ({ answers: false, sequence: ++count }), {
    accept: (status) => status.answers,
    intervalMs: 1,
    attempts: 2,
  });
  assert.deepEqual(result, { answers: false, sequence: 2 });
});

test("does not read a status after the deadline", async () => {
  assert.equal(await poll(() => assert.fail(), { intervalMs: 1, deadline: Date.now() }), undefined);
});

test("returns a failed read to its caller", async () => {
  await assert.rejects(
    poll(
      () => {
        throw new Error("connection failed");
      },
      { intervalMs: 1 },
    ),
    /connection failed/,
  );
});

test("cancels a pending poll without another attempt", async () => {
  const controller = new AbortController();
  let attempts = 0;
  const result = poll(
    () => {
      attempts++;
      return false;
    },
    { intervalMs: 1000, signal: controller.signal },
  );
  controller.abort();
  await assert.rejects(result, { name: "AbortError" });
  assert.equal(attempts, 1);
});
