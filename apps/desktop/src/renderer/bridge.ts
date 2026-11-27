import type { DesktopApi } from "../main/api.js";

/** The preload bridge (src/main/preload.cts): the page's only way to the main process. */
export const desktop: DesktopApi = (window as unknown as { app: DesktopApi }).app;
