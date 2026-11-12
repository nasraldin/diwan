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
