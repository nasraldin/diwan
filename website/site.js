/* global document, window, location, matchMedia, requestAnimationFrame, IntersectionObserver */
const root = document.documentElement;
const theme = document.querySelector("#theme");
const system = matchMedia("(prefers-color-scheme: dark)");
function syncTheme() {
  const mode = root.dataset.theme ?? (system.matches ? "dark" : "light");
  root.dataset.mode = mode;
  theme.setAttribute("aria-pressed", String(mode === "dark"));
}
syncTheme();
system.addEventListener("change", syncTheme);
theme.onclick = () => {
  root.dataset.theme = root.dataset.mode === "dark" ? "light" : "dark";
  syncTheme();
  try {
    localStorage.setItem("diwan-site-theme", root.dataset.mode);
  } catch {
    // The current page still switches when browser storage is disabled.
  }
};
const menu = document.querySelector("#menu");
const nav = document.querySelector("nav");
function markSection() {
  for (const link of nav.querySelectorAll('a[href*="#"]')) {
    if (link.hash === location.hash && document.getElementById(link.hash.slice(1))) {
      link.setAttribute("aria-current", "location");
    } else link.removeAttribute("aria-current");
  }
}
markSection();
window.addEventListener("hashchange", markSection);
const downloadNav = document.querySelector(".downloadNav");
const chooseOS = document.querySelector("#chooseOS");
const osLinks = document.querySelector("#osLinks");
const wide = matchMedia("(min-width: 1130px)");
function togglePlatforms(show) {
  osLinks.hidden = !show;
  chooseOS.setAttribute("aria-expanded", String(show));
}
chooseOS.onclick = () => togglePlatforms(osLinks.hidden);
downloadNav.onpointerenter = (event) => {
  if (wide.matches && event.pointerType === "mouse") togglePlatforms(true);
};
downloadNav.onpointerleave = (event) => {
  if (wide.matches && event.pointerType === "mouse" && !osLinks.contains(document.activeElement))
    togglePlatforms(false);
};
downloadNav.onfocusout = (event) => {
  if (!downloadNav.contains(event.relatedTarget)) togglePlatforms(false);
};
downloadNav.onkeydown = (event) => {
  if (event.key === "ArrowDown" && !osLinks.contains(event.target)) {
    event.preventDefault();
    togglePlatforms(true);
    osLinks.querySelector("a").focus();
  }
};
function toggleMenu(show) {
  if (!show) togglePlatforms(false);
  nav.classList.toggle("open", show);
  menu.setAttribute("aria-expanded", String(show));
}
menu.onclick = () => {
  toggleMenu(!nav.classList.contains("open"));
  if (nav.classList.contains("open")) nav.querySelector("a").focus();
};
wide.addEventListener("change", () => toggleMenu(false));
document.addEventListener("click", (e) => {
  if (!menu.contains(e.target) && !chooseOS.contains(e.target)) toggleMenu(false);
});
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if (!osLinks.hidden) {
    togglePlatforms(false);
    chooseOS.focus();
  } else if (nav.classList.contains("open")) {
    toggleMenu(false);
    menu.focus();
  }
});
document.querySelector("#language").onclick = (e) => {
  e.currentTarget.hash = location.hash;
};
function setupTour(tour) {
  const modal = document.querySelector("dialog");
  const buttons = [...tour.querySelectorAll("[data-src]")];
  const slides = tour.querySelectorAll(".frame img");
  const caption = tour.querySelector("figcaption");
  const rotation = tour.querySelector("#rotation");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let playing = !reduced.matches;
  let current = 0;
  let timer;
  function schedule() {
    clearTimeout(timer);
    if (playing && !modal.open && !document.hidden) {
      timer = setTimeout(() => select((current + 1) % buttons.length), 5000);
    }
  }
  function select(index) {
    current = index;
    buttons.forEach((button, i) => {
      button.setAttribute("aria-pressed", String(i === index));
      slides[i].setAttribute("aria-hidden", String(i !== index));
    });
    const { src, alt } = buttons[index].dataset;
    const enlarged = modal.querySelector("img");
    enlarged.src = src;
    enlarged.alt = alt;
    caption.textContent = alt;
    schedule();
  }
  function setPlaying(enabled) {
    playing = enabled;
    rotation.dataset.playing = String(enabled);
    rotation.title = enabled ? rotation.dataset.pause : rotation.dataset.play;
    rotation.setAttribute("aria-label", rotation.title);
    caption.setAttribute("aria-live", enabled ? "off" : "polite");
    schedule();
  }
  buttons.forEach((button, i) => {
    button.onclick = () => select(i);
  });
  rotation.onclick = () => setPlaying(!playing);
  reduced.addEventListener("change", () => setPlaying(false));
  document.addEventListener("visibilitychange", schedule);
  tour.querySelector(".frame").onclick = () => {
    modal.showModal();
    schedule();
  };
  modal.onclose = schedule;
  modal.onclick = (e) => {
    if (e.target === modal || e.target.closest("button")) modal.close();
  };
  setPlaying(playing);
}
const tour = document.querySelector("#tour");
if (tour) setupTour(tour);

const platforms = document.querySelector(".platforms");
if (platforms) {
  const ua = navigator.userAgent;
  const mobile =
    /Android|iPhone|iPad|iPod|CrOS/.test(ua) ||
    (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  if (!mobile) {
    const key = /Windows NT/.test(ua)
      ? "win"
      : /Macintosh/.test(ua)
        ? "mac"
        : /Linux/.test(ua)
          ? "linux"
          : null;
    const match = platforms.querySelector('[data-os="' + key + '"]');
    if (match) {
      match.classList.add("detected");
      platforms.prepend(match);
    }
  }
}

// Keep local file previews usable and show the directory URL on Pages.
if (location.protocol !== "file:") {
  for (const link of document.querySelectorAll('a[href*="/index.html"]')) {
    if (link.origin === location.origin) link.pathname = link.pathname.replace(/index\.html$/, "");
  }
}
const archive = document.querySelector(".archive");
if (archive) {
  const entries = [...archive.querySelectorAll("article")];
  const links = archive.querySelectorAll("aside a[href*='#']");
  function showCurrent() {
    const bottom = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
    const current = bottom
      ? entries.length - 1
      : Math.max(
          0,
          entries.findLastIndex((entry) => entry.getBoundingClientRect().top <= 100),
        );
    links.forEach((link, i) => {
      if (i === current) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    });
  }
  showCurrent();
  window.addEventListener("scroll", showCurrent, { passive: true });
}

const feedback = document.querySelector(".copyStatus");
if (feedback) {
  let reset;
  for (const button of document.querySelectorAll(".command button")) {
    button.onclick = async () => {
      const code = button.previousElementSibling;
      try {
        await navigator.clipboard.writeText(code.textContent);
        feedback.textContent = feedback.dataset.success;
        button.classList.add("copied");
        setTimeout(() => button.classList.remove("copied"), 1600);
      } catch {
        const range = document.createRange();
        range.selectNodeContents(code);
        window.getSelection().removeAllRanges();
        window.getSelection().addRange(range);
        feedback.textContent = feedback.dataset.failure;
      }
      clearTimeout(reset);
      reset = setTimeout(() => (feedback.textContent = ""), 2300);
    };
  }
}

function animateMetrics(group, motion) {
  const counters = [...group.querySelectorAll("[data-count]")].map((el) => ({
    el,
    value: Number(el.dataset.count),
    digits: el.dataset.count.split(".")[1]?.length ?? 0,
  }));
  const start = performance.now();
  function tick(now) {
    const progress = motion.matches ? 1 : Math.min(1, Math.max(0, (now - start) / 1250));
    const amount = 1 - (1 - progress) ** 3;
    group.style.setProperty("--progress", amount);
    for (const { el, value, digits } of counters) el.textContent = (value * amount).toFixed(digits);
    if (progress < 1) requestAnimationFrame(tick);
  }
  tick(start);
}
const groups = document.querySelectorAll("[data-animate]");
const motion = matchMedia("(prefers-reduced-motion: reduce)");
if (groups.length && !motion.matches && "IntersectionObserver" in window) {
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer.unobserve(entry.target);
        animateMetrics(entry.target, motion);
      }
    },
    { threshold: 0.1 },
  );
  for (const group of groups) observer.observe(group);
}

function setupWorkflows(list) {
  const tabs = Array.from(list.querySelectorAll('[role="tab"]'));
  function select(selected) {
    for (const tab of tabs) {
      const active = tab === selected;
      tab.tabIndex = active ? 0 : -1;
      tab.setAttribute("aria-selected", String(active));
      document.getElementById(tab.getAttribute("aria-controls")).hidden = !active;
    }
  }
  const next = root.dir === "rtl" ? -1 : 1;
  for (const [index, tab] of tabs.entries()) {
    tab.onclick = () => {
      select(tab);
      tab.focus({ preventScroll: true });
      tab.scrollIntoView({ block: "nearest", inline: "center" });
    };
    tab.onkeydown = (event) => {
      const targets = {
        Home: 0,
        End: tabs.length - 1,
        ArrowLeft: index - next,
        ArrowRight: index + next,
      };
      if (!Object.hasOwn(targets, event.key)) return;
      event.preventDefault();
      tabs[(targets[event.key] + tabs.length) % tabs.length].click();
    };
  }
  select(tabs[0]);
  list.hidden = false;
}
const workflows = document.querySelector(".workflows");
if (workflows) setupWorkflows(workflows);
