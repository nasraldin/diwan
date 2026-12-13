// Runs in the sandboxed page: records each event the main process forwards, then reports them.
interface StreamBridge {
  sandboxed: boolean;
  onEvent(listener: (sequence: number) => void): void;
  onDone(listener: () => void): void;
  report(result: unknown): void;
}
const bridge = (window as unknown as { stream: StreamBridge }).stream;
const sequences: number[] = [];
const counter = document.getElementById("status");
bridge.onEvent((sequence) => {
  sequences.push(sequence);
  if (counter && sequences.length % 100 === 0) counter.textContent = String(sequences.length);
});
bridge.onDone(() => {
  const sandboxed =
    bridge.sandboxed &&
    (globalThis as { require?: unknown }).require === undefined &&
    (globalThis as { process?: unknown }).process === undefined;
  bridge.report({
    client: "electron",
    sequences,
    stats: { connections: 0, caughtUps: 0, heartbeats: 0, silences: 0, maxGapMs: 0 },
    // Proof the page is sandboxed: no Node.js in its world.
    userAgent: `${navigator.userAgent}; sandboxed page: ${String(sandboxed)}`,
    error: sandboxed ? undefined : "Electron renderer isolation failed.",
  });
});
