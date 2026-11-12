import { EventEmitter } from "node:events";

import { EmbeddedChildMessage } from "../src/embedded/protocol.js";
import type { EmbeddedProcess } from "../src/embedded/run.js";

/** A stand-in for the child's `process`: records what the server sends and how it exits. */
export class FakeProcess extends EventEmitter {
  readonly sent: EmbeddedChildMessage[] = [];
  readonly exited: Promise<number>;
  private resolveExit!: (code: number) => void;

  constructor() {
    super();
    this.exited = new Promise((resolve) => {
      this.resolveExit = resolve;
    });
  }

  asProcess(): EmbeddedProcess {
    return {
      send: (message) => {
        this.sent.push(EmbeddedChildMessage.parse(message));
        this.emit("sent", message);
        return true;
      },
      on: (event: string, listener: (message: unknown) => void) => this.on(event, listener),
      once: (event: string, listener: () => void) => this.once(event, listener),
      exit: (code: number): never => {
        this.resolveExit(code);
        return undefined as never;
      },
    };
  }

  next(type: EmbeddedChildMessage["type"]): Promise<EmbeddedChildMessage> {
    const found = this.sent.find((message) => message.type === type);
    if (found !== undefined) return Promise.resolve(found);
    return new Promise((resolve) => {
      const listener = (message: EmbeddedChildMessage) => {
        if (message.type !== type) return;
        this.off("sent", listener);
        resolve(message);
      };
      this.on("sent", listener);
    });
  }
}
