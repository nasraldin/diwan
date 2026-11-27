import { Locale } from "@repo/contracts";
import { z } from "zod";

/**
 * What this Mac remembers for the window, in `preferences.json` in the data folder. The UI
 * language is chosen per device (docs/04 Device.locale), so it lives here, and the window needs
 * it before anyone signs in. No secrets. Plain module: the renderer imports its type.
 */
/**
 * Where this Mac's Moca Studio runs (first run A2): the embedded control plane, or a server the owner
 * runs (its URL after the transport check). Null until A2 is answered.
 */
export const Connection = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("this_mac") }),
  z.object({ kind: z.literal("server"), url: z.url({ protocol: /^https?$/ }) }),
]);
export type Connection = z.infer<typeof Connection>;

/** How the owner prefers to set up: talking with Moca Studio, or forms (S12 layout switch). */
export const FlowLayout = z.enum(["conversation", "step-by-step"]);
export type FlowLayout = z.infer<typeof FlowLayout>;

/**
 * How far first run got on this Mac, for resuming after a quit (docs/17 §4 Resuming): whether
 * the recovery codes were confirmed saved and whether Touch ID was added or skipped, for the
 * owner of `place` ("this_mac" or the server URL). Null once first run is done or never begun.
 */
export const FirstRunProgress = z.object({
  place: z.string().min(1),
  codesSaved: z.boolean(),
  touchIdDecided: z.boolean(),
  /**
   * The owner creation was sent but its success not yet recorded (R4-3): the owner may be this
   * Mac's. A resume treats it like "created here" (sign in, codes never confirmed → new ones).
   */
  creating: z.boolean().default(false),
});
export type FirstRunProgress = z.infer<typeof FirstRunProgress>;

export const Preferences = z.object({
  version: z.literal(1),
  locale: Locale,
  connection: Connection.nullable().default(null),
  layout: FlowLayout.default("conversation"),
  firstRun: FirstRunProgress.nullable().default(null),
});
export type Preferences = z.infer<typeof Preferences>;
