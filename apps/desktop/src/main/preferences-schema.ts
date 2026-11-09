import { Locale } from "@diwan/contracts";
import { z } from "zod";

/**
 * What this Mac remembers for the window, in `preferences.json` in the data folder. The UI
 * language is chosen per device (docs/04 Device.locale), so it lives here, and the window needs
 * it before anyone signs in. No secrets. Plain module: the renderer imports its type.
 */
export const Preferences = z.object({
  version: z.literal(1),
  locale: Locale,
});
export type Preferences = z.infer<typeof Preferences>;
