import type { DiwanDesktopApi } from "../main/api.js";

/** The preload bridge (src/main/preload.cts): the page's only way to the main process. */
export const desktop: DiwanDesktopApi = (window as unknown as { diwan: DiwanDesktopApi }).diwan;
