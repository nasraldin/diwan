import { z } from "zod";

import { readJson, writeFileAtomic } from "./files.js";
import { freePort, isPortFree } from "./processes.js";

export const PORT_NAMES = [
  "postgres",
  "temporal",
  "temporalHttp",
  "temporalMetrics",
  "server",
] as const;
export type PortName = (typeof PORT_NAMES)[number];

const Port = z.number().int().min(1).max(65_535);
const StateFile = z.object({
  ports: z.partialRecord(z.enum(PORT_NAMES), Port).default({}),
});
type StateFile = z.infer<typeof StateFile>;

/**
 * Small persisted facts about this data folder: the loopback ports chosen on the first run.
 * They are kept so that URLs stay the same across restarts, and replaced only when another
 * program has taken one.
 */
export class ControlPlaneState {
  private readonly path: string;
  private data: StateFile = { ports: {} };

  constructor(path: string) {
    this.path = path;
  }

  /** Reads the file; a missing or damaged one starts empty (ports are chosen again). */
  async load(): Promise<void> {
    const parsed = StateFile.safeParse(await readJson(this.path));
    this.data = parsed.success ? parsed.data : { ports: {} };
  }

  get ports(): Readonly<Partial<Record<PortName, number>>> {
    return this.data.ports;
  }

  /**
   * The port for `name`: the one recorded if it is still free, else `preferred` if free, else
   * any free port. The choice is saved.
   */
  async port(name: PortName, preferred?: number): Promise<number> {
    const recorded = this.data.ports[name];
    if (recorded !== undefined && (await isPortFree(recorded))) return recorded;
    const chosen =
      preferred !== undefined && preferred !== recorded && (await isPortFree(preferred))
        ? preferred
        : await this.freePortNotRecorded();
    await this.save({ ...this.data.ports, [name]: chosen });
    return chosen;
  }

  /** Replaces a port another program took between the check and the bind. */
  async replacePort(name: PortName): Promise<number> {
    const chosen = await this.freePortNotRecorded();
    await this.save({ ...this.data.ports, [name]: chosen });
    return chosen;
  }

  private async freePortNotRecorded(): Promise<number> {
    const taken = new Set(Object.values(this.data.ports));
    for (;;) {
      const port = await freePort();
      if (!taken.has(port)) return port;
    }
  }

  private async save(ports: StateFile["ports"]): Promise<void> {
    this.data = { ...this.data, ports };
    await writeFileAtomic(this.path, `${JSON.stringify(this.data, null, 2)}\n`);
  }
}
