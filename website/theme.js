/* global document, matchMedia, location */
// Old bookmarks still render without scripts. On Pages, move to the clean URL.
const canonical = document.querySelector('link[rel="canonical"]');
if (location.protocol !== "file:" && new URL(canonical.href).pathname !== location.pathname) {
  location.replace(canonical.href + location.search + location.hash);
}
try {
  const mode = localStorage.getItem("diwan-site-theme");
  if (mode === "light" || mode === "dark") document.documentElement.dataset.theme = mode;
} catch {
  // Fall back to the system preference.
}
document.documentElement.dataset.mode =
  document.documentElement.dataset.theme ??
  (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
