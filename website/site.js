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
const language = document.querySelector("#language");
function markSection() {
  language.hash = location.hash;
  for (const link of nav.querySelectorAll('a[href*="#"]')) {
    if (link.hash === location.hash && document.getElementById(link.hash.slice(1))) {
      link.setAttribute("aria-current", "location");
    } else link.removeAttribute("aria-current");
  }
}
markSection();
window.addEventListener("hashchange", markSection);
const wide = matchMedia("(min-width: 1130px)");
const toggles = nav.querySelectorAll("button[aria-controls]");
function setDropdown(toggle, show) {
  document.getElementById(toggle.getAttribute("aria-controls")).hidden = !show;
  toggle.setAttribute("aria-expanded", String(show));
}
function closeDropdowns() {
  for (const toggle of toggles) setDropdown(toggle, false);
}
for (const toggle of toggles) {
  const group = toggle.parentElement;
  const links = document.getElementById(toggle.getAttribute("aria-controls"));
  function open() {
    closeDropdowns();
    setDropdown(toggle, true);
  }
  let openedOnHover = false;
  toggle.onclick = () => {
    if (links.hidden || openedOnHover) open();
    else setDropdown(toggle, false);
    openedOnHover = false;
  };
  group.onpointerenter = (event) => {
    // Hover must never hide a link that still has keyboard focus.
    if (nav.querySelector(":is(#caseLinks, #osLinks):focus-within")) return;
    if (wide.matches && event.pointerType === "mouse" && links.hidden) {
      open();
      openedOnHover = true;
    }
  };
  group.onpointerleave = (event) => {
    if (wide.matches && event.pointerType === "mouse" && !links.contains(document.activeElement))
      setDropdown(toggle, false);
  };
  group.onfocusout = (event) => {
    if (!group.contains(event.relatedTarget)) setDropdown(toggle, false);
  };
  group.onkeydown = (event) => {
    if (event.key === "ArrowDown" && !links.contains(event.target)) {
      event.preventDefault();
      open();
      links.querySelector("a").focus();
    }
  };
}
function toggleMenu(show) {
  if (!show) closeDropdowns();
  nav.classList.toggle("open", show);
  menu.setAttribute("aria-expanded", String(show));
}
menu.onclick = () => {
  toggleMenu(!nav.classList.contains("open"));
  if (nav.classList.contains("open")) nav.querySelector("a").focus();
};
wide.addEventListener("change", () => toggleMenu(false));
document.addEventListener("click", (e) => {
  if (!menu.contains(e.target) && !e.target.closest("nav button")) toggleMenu(false);
});
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  const expanded = nav.querySelector('button[aria-expanded="true"]');
  if (expanded) {
    closeDropdowns();
    expanded.focus();
  } else if (nav.classList.contains("open")) {
    toggleMenu(false);
    menu.focus();
  }
});
document.addEventListener("focusin", (event) => {
  if (nav.classList.contains("open") && event.target !== menu && !nav.contains(event.target))
    toggleMenu(false);
});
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

function setupTabs(list) {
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
      if (tab.tabIndex === 0)
        playGesture(
          document.getElementById(tab.getAttribute("aria-controls")).querySelector(".rig"),
        );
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
for (const list of document.querySelectorAll('[role="tablist"]')) setupTabs(list);

// The Notch rig uses the same neck and shoulder pivots for all five gestures.
function playGesture(rig) {
  if (!rig || motion.matches || !rig.querySelector("img").naturalWidth) return;
  const { head, leftArm, rightArm } = Object.fromEntries(
    Array.from(rig.children, (part) => [part.className, part]),
  );
  for (const animation of rig.getAnimations({ subtree: true })) animation.cancel();
  function move(part, duration, poses, iterations = 1) {
    part.animate(
      poses.map((transform) => ({ transform, easing: "ease-in-out" })),
      { duration, iterations },
    );
  }
  switch (rig.dataset.character) {
    case "robot":
      move(head, 1450, [
        "none",
        "translateY(3%) rotate(-8deg)",
        "translateY(3%) rotate(-8deg)",
        "rotate(2deg)",
        "none",
      ]);
      move(rightArm, 1050, ["none", "rotate(-15deg)", "rotate(3deg)", "none"]);
      move(leftArm, 1200, ["none", "rotate(9deg)", "none"]);
      break;
    case "mariam":
      move(head, 1550, ["none", "translateY(-1%) rotate(9deg)", "rotate(7deg)", "none"]);
      move(leftArm, 1250, ["none", "rotate(8deg)", "none"]);
      move(rightArm, 1250, ["none", "rotate(-8deg)", "none"]);
      break;
    case "monkey":
      // Keep the feet planted during the crouch, then slow on ascent and accelerate down.
      rig.animate(
        [
          { transform: "translateY(4.35%)", easing: "ease-in" },
          { transform: "translateY(4.35%) scaleY(.95)", offset: 0.17, easing: "ease-out" },
          { transform: "translateY(-4%)", offset: 0.48, easing: "ease-in" },
          { transform: "translateY(4.35%)", offset: 0.79, easing: "ease-out" },
          { transform: "translateY(4.35%) scaleY(.94)", offset: 0.86, easing: "ease-out" },
          { transform: "translateY(4.35%)" },
        ],
        { duration: 800, iterations: 2 },
      );
      move(leftArm, 800, ["none", "rotate(-26deg)", "rotate(18deg)", "rotate(-12deg)", "none"], 2);
      move(rightArm, 800, ["none", "rotate(25deg)", "rotate(-12deg)", "rotate(10deg)", "none"], 2);
      move(head, 800, ["none", "rotate(-6deg)", "rotate(5deg)", "none"], 2);
      break;
    case "omar":
      move(head, 620, ["none", "translateY(2.8%) rotate(-3deg)", "none"], 2);
      break;
    case "talin":
      move(leftArm, 360, ["none", "rotate(34deg)", "none"], 4);
      move(rightArm, 360, ["none", "rotate(-34deg)", "none"], 4);
      move(head, 720, ["none", "translateY(1.5%) rotate(4deg)", "none"], 2);
      break;
  }
}

const rigs = document.querySelectorAll(".rig");
if (rigs.length && "IntersectionObserver" in window) {
  const visible = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.intersectionRatio >= 0.65) playGesture(entry.target);
      }
    },
    { threshold: 0.65 },
  );
  for (const rig of rigs) {
    const image = rig.querySelector("img");
    const observe = () => visible.observe(rig);
    if (image.complete) observe();
    else image.addEventListener("load", observe, { once: true });
    rig.onpointerenter = () => playGesture(rig);
  }
  motion.addEventListener("change", () => {
    if (!motion.matches) return;
    for (const rig of rigs) {
      for (const animation of rig.getAnimations({ subtree: true })) animation.cancel();
    }
  });
}

const termsTools = document.querySelector("#termsTools");
if (termsTools) {
  const search = termsTools.querySelector("input");
  const toggle = termsTools.querySelector("button");
  const topics = Array.from(document.querySelectorAll(".termsList details"));
  const empty = document.querySelector("#termsEmpty");
  const visibleTopics = () => topics.filter((topic) => !topic.hidden);
  function updateToggle() {
    const visible = visibleTopics();
    empty.hidden = visible.length > 0;
    toggle.hidden = !empty.hidden;
    toggle.textContent = visible.every((topic) => topic.open)
      ? toggle.dataset.collapse
      : toggle.dataset.expand;
  }
  toggle.onclick = () => {
    const visible = visibleTopics();
    const expand = visible.some((topic) => !topic.open);
    for (const topic of visible) topic.open = expand;
  };
  for (const topic of topics) topic.ontoggle = updateToggle;
  function normalise(text) {
    return text
      .toLowerCase()
      .replace(/[\u064b-\u065f]/gu, "")
      .trim();
  }
  search.oninput = () => {
    const query = normalise(search.value);
    for (const topic of topics) {
      topic.hidden = !normalise(topic.textContent).includes(query);
      topic.open = !!query && !topic.hidden;
    }
    updateToggle();
  };
  termsTools.hidden = false;
}

const salesForm = document.querySelector("#salesForm");
if (salesForm) {
  const inbox = document.querySelector("#salesInbox");
  salesForm.onsubmit = (event) => {
    event.preventDefault();
    const lines = Array.from(
      salesForm.querySelectorAll("label"),
      (label) => label.querySelector("span").textContent + ": " + label.control.value.trim(),
    );
    const subject = encodeURIComponent(salesForm.dataset.subject);
    const body = encodeURIComponent(lines.join("\r\n") + "\r\n\r\n");
    location.href = inbox.href + "?subject=" + subject + "&body=" + body;
  };
  salesForm.hidden = false;
}
