// Copies the files tsc does not emit (the renderer page) into dist.
import { cp } from "node:fs/promises";

await cp(
  new URL("../src/renderer/", import.meta.url),
  new URL("../dist/renderer/", import.meta.url),
  {
    recursive: true,
  },
);
