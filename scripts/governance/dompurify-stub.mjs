/**
 * Node stub for `dompurify` so Mermaid can parse diagrams without a browser.
 * Used only by check-mermaid.mjs (DIW-754). Sanitize is a no-op: we parse docs we
 * already trust in this repository, we never render them here.
 */
const noop = () => undefined;
const purify = {
  addHook: noop,
  removeHook: noop,
  removeHooks: noop,
  removeAllHooks: noop,
  sanitize(html) {
    return html;
  },
  isValidAttribute() {
    return true;
  },
  setConfig: noop,
  clearConfig: noop,
  isSupported: true,
  version: "stub",
  removed: [],
};

export default purify;
export const {
  addHook,
  removeHook,
  removeHooks,
  removeAllHooks,
  sanitize,
  isValidAttribute,
  setConfig,
  clearConfig,
  isSupported,
  version,
  removed,
} = purify;
