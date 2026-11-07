import { z } from "zod";

import { publish } from "./registry.js";

/**
 * The 7 Status Badge values, highest priority first (docs/04 §4). Every client maps work
 * items and runs to these with the table in docs/04 §4.
 */
export const StatusBadge = publish(
  z.enum(["needs_you", "failed", "running", "in_review", "paused", "queued", "done"]),
  "StatusBadge",
);
export type StatusBadge = z.infer<typeof StatusBadge>;
