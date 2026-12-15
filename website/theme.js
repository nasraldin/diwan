/* global document, matchMedia */
try {
  const mode = localStorage.getItem("diwan-site-theme");
  if (mode === "light" || mode === "dark") document.documentElement.dataset.theme = mode;
} catch {
  // Fall back to the system preference.
}
document.documentElement.dataset.mode =
  document.documentElement.dataset.theme ??
  (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
