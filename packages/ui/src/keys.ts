/** Keep distinct identities stable while still rendering repeated legacy labels or series. */
export function keyedItems<T>(
  items: readonly T[],
  identity: (item: T) => string,
): { item: T; key: string }[] {
  const occurrences = new Map<string, number>();
  return items.map((item) => {
    const id = identity(item);
    const occurrence = occurrences.get(id) ?? 0;
    occurrences.set(id, occurrence + 1);
    return { item, key: JSON.stringify([id, occurrence]) };
  });
}
