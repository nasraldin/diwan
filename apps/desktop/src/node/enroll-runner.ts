import { execFile } from "node:child_process";

/** Only the main process handles the one-use token. stdin keeps it out of process listings. */
export function attachRunner(
  binary: string,
  root: string | undefined,
  url: string,
  home: string,
  token: string,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const env = { ...process.env };
    if (root === undefined) delete env["DIWAN_NODE_ROOT"];
    else env["DIWAN_NODE_ROOT"] = root;
    const child = execFile(
      binary,
      ["runner", "attach", "--home", home, "--server", url],
      {
        env,
        timeout: 90_000,
        windowsHide: true,
      },
      (error) => {
        if (error) reject(new Error("local runner registration failed"));
        else resolve();
      },
    );
    child.stdin?.on("error", () => undefined);
    child.stdin?.end(token);
  });
}
