import { StreamCloseCode } from "@diwan/contracts";
import type { WebSocket } from "ws";

interface Entry {
  sessionId: string;
  deviceId: string;
}

/**
 * The open event streams of this server, by session and device, so that ending a session
 * (sign-out, revoke, refresh reuse) closes its streams at once instead of at the next ping.
 */
export class StreamRegistry {
  private readonly sockets = new Map<WebSocket, Entry>();

  add(sessionId: string, socket: WebSocket, deviceId: string): void {
    this.sockets.set(socket, { sessionId, deviceId });
  }

  remove(socket: WebSocket): void {
    this.sockets.delete(socket);
  }

  /** Closes every stream of a session or of a device with `code`; returns how many. */
  close(where: { sessionId: string } | { deviceId: string }, code: number): number {
    let closed = 0;
    for (const [socket, entry] of [...this.sockets]) {
      const match =
        "sessionId" in where
          ? entry.sessionId === where.sessionId
          : entry.deviceId === where.deviceId;
      if (!match) continue;
      this.sockets.delete(socket);
      socket.close(code, REASONS[code] ?? "session ended");
      closed += 1;
    }
    return closed;
  }

  /** Open streams, for tests and diagnostics. */
  get size(): number {
    return this.sockets.size;
  }
}

// Close reasons are for logs and debugging; clients branch on the code (StreamCloseCode).
const REASONS: Record<number, string> = {
  [StreamCloseCode.sessionEnded]: "session ended",
  [StreamCloseCode.sessionLocked]: "session locked",
};
