import assert from "node:assert/strict";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";

import { Code, ConnectError, createRouterTransport } from "@connectrpc/connect";

import { follow } from "./follow.ts";
import { EventService } from "./gen/spike/events/v1/events_pb.ts";

const options = { after: 0n, watchdogMs: 1000, backoffMs: 1 };

test("resumes after a failed connection without replaying already read events", async () => {
  const cursors: bigint[] = [];
  const transport = createRouterTransport((router) =>
    router.service(EventService, {
      async *streamEvents({ afterSequence }) {
        cursors.push(afterSequence);
        if (afterSequence === 0n) {
          await Promise.resolve();
          yield { item: { case: "event", value: { sequence: 1n } } };
          throw new ConnectError("connection closed", Code.Unavailable);
        }
        yield { item: { case: "caughtUp", value: { sequence: 1n } } };
        yield { item: { case: "heartbeat", value: { latestSequence: 1n } } };
        yield { item: { case: "event", value: { sequence: 2n } } };
      },
    }),
  );
  const events: bigint[] = [];
  const stats = await follow(transport, {
    ...options,
    onEvent: ({ sequence }) => events.push(sequence) < 2,
  });
  assert.deepEqual(cursors, [0n, 1n]);
  assert.deepEqual(events, [1n, 2n]);
  assert.equal(stats.connections, 2);
  assert.equal(stats.caughtUps, 1);
  assert.equal(stats.heartbeats, 1);
  assert.equal(stats.silences, 0);
});

test("reconnects when a stream goes silent", async () => {
  let calls = 0;
  const transport = createRouterTransport((router) =>
    router.service(EventService, {
      async *streamEvents(_, { signal }) {
        if (++calls === 1) {
          await delay(1000, null, { signal });
          return;
        }
        yield { item: { case: "event", value: { sequence: 1n } } };
      },
    }),
  );
  const stats = await follow(transport, { ...options, watchdogMs: 50, onEvent: () => false });
  assert.equal(stats.connections, 2);
  assert.equal(stats.silences, 1);
});

test("rejects an out-of-range cursor and a gap in the stream", async () => {
  const transport = createRouterTransport((router) =>
    router.service(EventService, {
      async *streamEvents({ afterSequence }) {
        await Promise.resolve();
        if (afterSequence > 0n) throw new ConnectError("unknown cursor", Code.OutOfRange);
        yield { item: { case: "event", value: { sequence: 2n } } };
      },
    }),
  );
  const onEvent = () => assert.fail("out-of-sequence event reached the listener");
  await assert.rejects(follow(transport, { ...options, onEvent }), /received sequence 2 after 0/);
  await assert.rejects(
    follow(transport, { ...options, after: 99n, onEvent }),
    (error: unknown) => error instanceof ConnectError && error.code === Code.OutOfRange,
  );
});

test("cancels a pending reconnect", async () => {
  const controller = new AbortController();
  let calls = 0;
  const transport = createRouterTransport((router) =>
    router.service(EventService, {
      async *streamEvents() {
        calls++;
        await Promise.resolve();
      },
    }),
  );
  const result = follow(transport, {
    ...options,
    backoffMs: 1000,
    onEvent: () => false,
    signal: controller.signal,
  });
  const rejected = assert.rejects(result, /aborted/);
  await delay(20);
  controller.abort();
  await rejected;
  assert.equal(calls, 1);
});
