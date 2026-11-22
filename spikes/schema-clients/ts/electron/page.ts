// Runs in the sandboxed page: records each event the main process forwards, then reports them.
interface StreamBridge {
  onEvent(listener: (sequence: number) => void): void;
  onDone(listener: () => void): void;
  report(result: unknown): void;
}
const bridge = (window as unknown as { stream: StreamBridge }).stream;
const sequences: number[] = [];
const status = document.getElementById("status");
bridge.onEvent((sequence) => {
  sequences.push(sequence);
  if (status && sequences.length % 100 === 0) status.textContent = String(sequences.length);
});
bridge.onDone(() => {
  bridge.report({
    client: "electron",
    sequences,
    stats: { connections: 0, caughtUps: 0, heartbeats: 0, silences: 0, maxGapMs: 0 },
    // Proof the page is sandboxed: no Node.js in its world.
    userAgent: `${navigator.userAgent}; sandboxed page: ${String(
      typeof (globalThis as { require?: unknown }).require === "undefined" &&
        typeof (globalThis as { process?: unknown }).process === "undefined",
    )}`,
  });
});
