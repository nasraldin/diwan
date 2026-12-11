import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { chromium } from "playwright-core";
import { expect, it } from "vitest";

const image = process.env["APP_E2E_APPIMAGE"] ?? "";

it.runIf(image)(
  "opens onboarding and keeps one window when the packaged desktop is relaunched",
  async () => {
    const dir = await mkdtemp(join(tmpdir(), "diwan-packaged-"));
    const child = spawn(
      image,
      ["--remote-debugging-address=127.0.0.1", "--remote-debugging-port=0"],
      {
        env: { ...process.env, APP_DATA_DIR: dir },
        stdio: ["ignore", "ignore", "pipe"],
      },
    );
    const closed = once(child, "close");
    const lines = createInterface({ input: child.stderr });
    const deadline = setTimeout(() => child.kill("SIGKILL"), 60_000);
    try {
      for await (const line of lines) {
        const endpoint =
          /DevTools listening on (ws:\/\/127\.0\.0\.1:\d+\/devtools\/browser\/\S+)/.exec(line)?.[1];
        if (!endpoint) continue;
        const browser = await chromium.connectOverCDP(endpoint);
        try {
          const context = browser.contexts()[0];
          if (!context) throw new Error("Packaged desktop has no browser context");
          const page = context.pages()[0] ?? (await context.waitForEvent("page"));
          await page.locator(".dw-flow").waitFor({ state: "visible" });
          await page.locator('.dw-flow__brand button[data-variant="prominent"]').click();
          const firstChoice = page.locator('input[type="radio"]').first();
          await firstChoice.waitFor({ state: "attached" });

          const second = spawn(image, [], {
            env: { ...process.env, APP_DATA_DIR: dir },
            signal: AbortSignal.timeout(20_000),
            stdio: "ignore",
          });
          const exited = await new Promise<{ code: number | null; signal: NodeJS.Signals | null }>(
            (resolve, reject) => {
              second.once("exit", (code, signal) => {
                resolve({ code, signal });
              });
              second.once("error", reject);
            },
          );
          expect(exited).toEqual({ code: 0, signal: null });
          expect(context.pages()).toHaveLength(1);
          expect(await firstChoice.isVisible()).toBe(true);
          return;
        } finally {
          await browser.close();
        }
      }
      throw new Error("Packaged desktop exited before its renderer was available");
    } finally {
      lines.close();
      child.kill();
      try {
        await closed;
      } finally {
        clearTimeout(deadline);
        await rm(dir, { force: true, recursive: true });
      }
    }
  },
);
