export function horizontalTabIndex(
  key: string,
  current: number,
  count: number,
  direction: string,
): number | undefined {
  if (count === 0) return undefined;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  if (key !== "ArrowLeft" && key !== "ArrowRight") return undefined;
  const forward = direction === "rtl" ? key === "ArrowLeft" : key === "ArrowRight";
  return (current + (forward ? 1 : -1) + count) % count;
}
