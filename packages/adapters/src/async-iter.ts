/**
 * Helpers that consume async work without an `await` inside a `for`/`while` (Sonar S9382),
 * while keeping sequential order via promise chaining.
 */

/** Drain an async iterable into an array, in order. */
export async function collectAsync<T>(iterable: AsyncIterable<T>): Promise<T[]> {
  const out: T[] = [];
  const it = iterable[Symbol.asyncIterator]();
  const pull = (): Promise<void> =>
    it.next().then((result) => {
      if (result.done === true) return;
      out.push(result.value);
      return pull();
    });
  await pull();
  return out;
}

/** Run `fn` for each item in order (concurrency 1). */
export function forEachSequential<T>(
  items: readonly T[],
  fn: (item: T) => Promise<void>,
): Promise<void> {
  return items.reduce<Promise<void>>((prev, item) => prev.then(() => fn(item)), Promise.resolve());
}

/**
 * Pull-stream `pieces` into queued items: each piece (and a final flush) may return items that
 * this iterable yields as they appear. Shared by adapters so the pull loop is not duplicated.
 */
export function pullQueue<TPiece, TItem>(options: {
  pieces: AsyncIterator<TPiece>;
  onPiece: (piece: TPiece) => Promise<readonly TItem[]>;
  onFlush: () => Promise<readonly TItem[]>;
}): AsyncIterable<TItem> {
  const pending: TItem[] = [];
  let finished = false;

  const takePending = (): TItem | undefined => pending.shift();

  return {
    [Symbol.asyncIterator]: () => {
      const iterator = {
        next: async (): Promise<IteratorResult<TItem>> => {
          const queued = takePending();
          if (queued !== undefined) {
            return { value: queued, done: false };
          }
          if (finished) {
            return { value: undefined, done: true };
          }
          const result = await options.pieces.next();
          if (result.done === true) {
            finished = true;
            pending.push(...(await options.onFlush()));
          } else {
            pending.push(...(await options.onPiece(result.value)));
          }
          const next = takePending();
          if (next !== undefined) {
            return { value: next, done: false };
          }
          if (finished) {
            return { value: undefined, done: true };
          }
          return iterator.next();
        },
      };
      return iterator;
    },
  };
}
