import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, expect, it } from "vitest";

import { FileStreamCursor } from "./stream-cursor.js";

const directories: string[] = [];

afterEach(async () => {
  await Promise.all(
    directories.splice(0).map((path) => rm(path, { recursive: true, force: true })),
  );
});

async function cursor(): Promise<FileStreamCursor> {
  const directory = await mkdtemp(join(tmpdir(), "diwan-stream-cursor-"));
  directories.push(directory);
  return new FileStreamCursor(directory);
}

it("stores a server fingerprint and only resumes a cursor for that server", async () => {
  const store = await cursor();
  const server = "https://example.test";
  await Promise.all([store.save(server, 41), store.save(server, 42)]);

  expect(await readFile(store.file, "utf8")).not.toContain(server);
  expect(await store.load(server)).toBe(42);
  expect(await store.load("https://another.example.test")).toBeNull();
});

it("resumes existing version 1 cursors until the next save", async () => {
  const store = await cursor();
  const server = "https://example.test";
  await writeFile(store.file, JSON.stringify({ version: 1, serverUrl: server, seq: 40 }));
  expect(await store.load(server)).toBe(40);
  await store.save(server, 41);
  expect(await store.load(server)).toBe(41);
  expect(await readFile(store.file, "utf8")).not.toContain(server);
});

it("recovers the last valid cursor after a rejected sequence", async () => {
  const store = await cursor();
  const server = "https://example.test";
  await store.save(server, 10);
  await store.save(server, -1);
  expect(await store.load(server)).toBe(10);
  await store.save(server, 11);
  expect(await store.load(server)).toBe(11);
});

it("ignores a damaged cursor and replaces it at the next checkpoint", async () => {
  const store = await cursor();
  const server = "https://example.test";
  await writeFile(store.file, '{"version":2,');
  expect(await store.load(server)).toBeNull();
  await store.save(server, 3);
  expect(await store.load(server)).toBe(3);
});
