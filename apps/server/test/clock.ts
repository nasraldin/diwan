/** A clock tests move by hand; pass `clock.now` as the server's `now`. */
export interface TestClock {
  // Properties, not methods: `clock.now` is passed around unbound.
  now: () => Date;
  advance: (ms: number) => void;
}

/** Starts at `start` (default 2026-11-08T07:00:00Z) and moves only when told to. */
export function createTestClock(start = new Date("2026-11-08T07:00:00Z")): TestClock {
  let current = start.getTime();
  return {
    now: () => new Date(current),
    advance: (ms: number) => {
      current += ms;
    },
  };
}
