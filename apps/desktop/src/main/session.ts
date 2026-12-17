import { OwnerSession as ClientSession, type OwnerSessionOptions } from "@diwan/api-client/desktop";
import { serverUrl } from "../server-connection/server-connection.js";
import { socketFetch } from "../node/socket.js";
export type { RouteInput } from "@diwan/api-client/desktop";

export class OwnerSession extends ClientSession {
  constructor(
    options: Omit<OwnerSessionOptions, "transport"> &
      Partial<Pick<OwnerSessionOptions, "transport">>,
  ) {
    super({ transport: serverUrl, ...options });
  }
  setLocalSocket(path: string | null): void {
    this.setLocalFetch(path === null ? null : socketFetch(path));
  }
}
