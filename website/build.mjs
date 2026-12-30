import { readFileSync, copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { ICONS } from "../packages/ui/src/icons.ts";
import brand from "../config/brand.json" with { type: "json" };
import en from "../packages/i18n/src/locales/en.json" with { type: "json" };
import ar from "../packages/i18n/src/locales/ar.json" with { type: "json" };

const repo = "https://github.com/nasraldin/diwan";
const docs = repo + "/blob/main/docs/";
const releases = [
  {
    tag: "v0.1.0-beta.84",
    date: "2026-12-15",
    title: "title84",
    summary: "summary84",
    changes: [
      ["runsLabel", "runs84"],
      ["machinesLabel", "machines84"],
    ],
  },
  {
    tag: "v0.1.0-beta.83",
    date: "2026-12-15",
    title: "title83",
    summary: "summary83",
    changes: [
      ["verified", "resume83"],
      ["verified", "bounds83"],
      ["documentation", "docs83"],
    ],
  },
  {
    tag: "v0.1.0-beta.82",
    date: "2026-12-13",
    title: "title82",
    summary: "summary82",
    changes: [
      ["setupLabel", "owner82"],
      ["shellLabel", "home82"],
    ],
  },
];
const version = releases[0].tag;
const systems = {
  desktop: "desktop",
  iosPlan: "ios",
  androidPlan: "android",
};
const directories = {
  ...systems,
  security: "use-cases/security",
  coding: "use-cases/coding",
  terms: "terms",
  sales: "contact-sales",
  about: "about",
  cli: "cli",
  benchmarks: "benchmarks",
  downloads: "downloads",
  notes: "release-notes",
};

const pages = [
  ...Object.keys(systems),
  "security",
  "coding",
  "cli",
  "benchmarks",
  "notes",
  "downloads",
  "index",
  "editions",
  "guide",
  "privacy",
  "terms",
  "sales",
  "about",
];
const releaseFiles = repo + "/releases/download/" + version + "/";
const platformLogos = {
  mac: "apple.svg",
  win: "windows.svg",
  linux: "linux.png",
  iosPlan: "app-store.png",
  androidPlan: "google-play.svg",
};
function platformLogo(key) {
  return `<img class="platformLogo" src="${platformLogos[key]}" width="36" height="36" alt="">`;
}
const platforms = [
  {
    key: "mac",
    os: "macOS",
    packages: [["macos-arm64.dmg", "Apple silicon", 144]],
  },
  {
    key: "win",
    os: "Windows",
    packages: [
      ["windows-x64-setup.exe", "x64", 143],
      ["windows-arm64-setup.exe", "Arm64", 135],
    ],
  },
  {
    key: "linux",
    os: "Linux",
    packages: [
      ["linux-amd64.deb", "x64", 123],
      ["linux-arm64.deb", "Arm64", 116],
      ["linux-x86_64.AppImage", "x64", 141],
      ["linux-arm64.AppImage", "Arm64", 140],
    ],
  },
];
const phones = [
  { key: "iosPlan", os: "iOS &amp; iPadOS" },
  { key: "androidPlan", os: "Android" },
];

const workflows = [
  ["task", "Folder", "robot"],
  ["progress", "Activity", "mariam"],
  ["reviewWork", "Branch", "monkey"],
  ["steer", "Sliders", "omar"],
  ["costs", "Usage", "talin"],
];

function characterRig(character) {
  return `<span class="rig" data-character="${character}">
        ${["body", "head", "leftArm", "rightArm"].map((part) => `<img class="${part}" src="${character}.png" alt="" loading="lazy">`).join("")}
      </span>`;
}

function aboutPage(t, path, button) {
  const team = ["monkey", "mariam", "robot", "omar", "talin"].map(characterRig).join("");
  function chapter(key, link = "") {
    return `<section class="chapter">
      <h2>${t(key)}</h2>
      <div><p>${t(key + "Body")}</p><p>${t(key + "More")}</p>${link}</div>
    </section>`;
  }
  return `<section class="devHero">
    <div class="art" aria-hidden="true"></div>
    <h1>${t("aboutTitle")}</h1><p>${t("aboutLead")}</p>
    <div class="aboutTeam" aria-hidden="true">${team}</div>
  </section>
  <div class="aboutStory">
    ${chapter("aboutProblem")}
    <section class="aboutName">
      <img src="diwan-symbol-color.svg" alt="" width="112" height="112">
      <div><h2>${t("aboutName")}</h2>
      <p>${t("aboutNameBody")}</p>
      <strong>${t("aboutNameMore")}</strong></div>
    </section>
    ${chapter("aboutToday", `<a href="${path("privacy")}">${t("privacyLink")}${icon("Shield")}</a>`)}
    ${chapter("aboutFuture", `<a href="${path("editions")}">${t("editionTitle")}</a>`)}
    <div class="actions">${button(path("downloads"), "downloadDiwan", "Download")}${button(repo, "source", "External")}</div>
  </div>`;
}

function salesPage(t) {
  const inbox = "ns@nasraldin.com";
  const benefits = ["Identity", "Policy", "Fleet", "Support"]
    .map(
      (topic) =>
        `<li>${icon("Check")}<div><strong>${t("sales" + topic)}</strong> ${t("sales" + topic + "Body")}</div></li>`,
    )
    .join("");
  const team = ["mariam", "robot", "omar", "talin"].map(characterRig).join("");
  const field = (key, autocomplete, type = "text") =>
    `<label><span>${t("sales" + key)}</span><input type="${type}" autocomplete="${autocomplete}" dir="${type === "email" ? "ltr" : "auto"}" maxlength="${type === "email" ? 254 : 80}" required></label>`;
  const ranges = ["Low", "Medium", "High", "Large", "Skip"]
    .map((key) => `<option>${t("sales" + key)}</option>`)
    .join("");
  return `<section class="salesPitch">
    <h1>${t("sales")}</h1>
    <p>${t("salesLead")}</p>
    <ul>${benefits}</ul>
    <div class="salesTeam" aria-hidden="true">${team}</div>
    </section>
    <section class="salesCard">
    <h2 id="salesTitle">${t("reviewContact")}</h2>
    <form id="salesForm" aria-labelledby="salesTitle" data-subject="${t("salesSubject")}" hidden>
      <div class="salesNames">${field("First", "given-name")}${field("Last", "family-name")}</div>
      ${field("Company", "organization")}
      ${field("Email", "email", "email")}
      <label><span>${t("salesSpend")}</span><select required>
        <option value="" disabled selected>${t("salesChoose")}</option>${ranges}
      </select></label>
      <button class="button" type="submit">${icon("Mail")}${t("salesDraft")}</button>
      <p>${t("salesHint")}</p>
    </form>
    <a id="salesInbox" dir="ltr" href="mailto:${inbox}">${inbox}</a>
    </section>`;
}

function termsPage(t, path, dateLabel) {
  const updated = "2026-12-16";
  const topics = [
    ["Scope", "File Code"],
    ["Models", "Cloud"],
    ["Access", "Key"],
    ["Use", "Shield"],
    ["Data", "Lock", path("privacy"), "privacy"],
    ["Fees", "Usage"],
    ["Review", "Security Check"],
    ["Rights", "File Code", repo + "/blob/main/LICENSE", "license"],
    ["Warranty", "Shield"],
    ["Changes", "Clock"],
  ];
  const sections = topics.map(([topic, glyph, url, label]) => {
    const key = "terms" + topic;
    return `<details>
      <summary>${icon(glyph)}${t(key)}${icon("Chevron Down")}</summary>
      <p>${t(key + "Body")}</p>
      ${url ? `<a href="${url}">${t(label)}${icon("External")}</a>` : ""}
    </details>`;
  });
  return `<section class="termsIntro">
    <div><small>${t("termsUpdated")} · <time datetime="${updated}">${dateLabel(updated)}</time></small>
    <h1>${t("terms")}</h1><p>${t("termsLead")}</p></div>
    <span class="termsArt" aria-hidden="true">${characterRig("robot")}<span>${icon("Security Check")}</span></span>
    </section>
    <div id="termsTools" hidden>
      <label>${icon("Search")}<input type="search" aria-label="${t("termsSearch")}" placeholder="${t("termsSearch")}"></label>
      <button type="button" data-expand="${t("termsOpen")}" data-collapse="${t("termsClose")}">${t("termsOpen")}</button>
    </div>
    <p id="termsEmpty" role="status" hidden>${t("termsEmpty")}</p>
    <div class="termsList"><div>${sections.slice(0, 5).join("")}</div><div>${sections.slice(5).join("")}</div></div>`;
}

function reviewActions(t, path, button) {
  return `<div class="reviewActions"><a class="button" href="${path("sales")}">${t("reviewContact")}</a>${button(path("downloads"), "download", "Download")}</div>`;
}

function securityReviews(t, path, button) {
  const checks = [
    ["appChecks", "Shield", 6],
    ["testChecks", "Terminal", 5],
    ["alertChecks", "Search", 4],
  ];
  const team = ["mariam", "robot", "omar"]
    .map(
      (name, i) =>
        `<span class="reviewer">${characterRig(name)}<span>${icon(checks[i][1])}</span></span>`,
    )
    .join("");
  const cards = checks
    .map(
      ([key, glyph, count]) => `<article class="reviewTask">
    <div>${icon(glyph)}<h4>${t(key)}</h4><p>${t(key + "Body")}</p></div>
    <ul>${Array.from({ length: count }, (_, i) => `<li>${icon("Check")}${t(key + (i + 1))}</li>`).join("")}</ul>
  </article>`,
    )
    .join("");
  return `<section class="securityReviews" id="reviews" aria-labelledby="reviewsTitle">
    <div class="reviewIntro">
      <div><small>${t("reviewLabel")}</small><h2 id="reviewsTitle">${t("reviewHeadline")}</h2>
      <p>${t("reviewLead")}</p>
      <a href="${path("security")}#reviewTasks">${t("reviewJump")}${icon("Arrow Down")}</a></div>
      <div class="reviewTeam" aria-hidden="true">${team}</div>
    </div>
    <h3>${t("reviewWhere")}</h3><p>${t("reviewWhereLead")}</p>
    <div class="reviewSteps">
      <div>${icon("Laptop")}<h4>${t("reviewLocal")}</h4><p>${t("reviewLocalBody")}</p></div>
      ${icon("Arrow Right")}
      <div>${icon("Branch")}<h4>${t("reviewCI")}</h4><p>${t("reviewCIBody")}</p></div>
    </div>
    <h3 id="reviewTasks">${t("reviewTasks")}</h3><p>${t("reviewScope")}</p>
    ${cards}
    <h3 id="reviewExamplesTitle">${t("reviewExamples")}</h3>
    <div class="reviewExamples">
      <div class="reviewCases">
        <div><h4>${t("reviewPrompt")}</h4><p>${t("reviewSample")}</p></div>
        <div><h4>${t("reviewDemo")}</h4><p>${t("reviewDemoBody")}</p></div>
      </div>
      <figure class="reviewQuote">
        <span class="reviewGuardian" aria-hidden="true">${characterRig("monkey")}${icon("Security Check")}</span>
        <blockquote>${t("reviewQuote")}</blockquote>
        <figcaption>– ${t("reviewQuoteLabel")}</figcaption>
      </figure>
    </div>
    <h3 class="reviewStart">${t("reviewStart")}</h3>
    ${reviewActions(t, path, button)}
  </section>`;
}

function meetDiwan(t, path) {
  const tabs = workflows.map(
    ([key, glyph], i) =>
      `<button role="tab" id="tab-${key}" aria-controls="panel-${key}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}">${icon(glyph)}<span>${t(key)}</span><span>${t(key + "Short")}</span></button>`,
  );
  const panels = workflows.map(
    ([key, , character]) =>
      `<div class="workflow" role="tabpanel" id="panel-${key}" aria-labelledby="tab-${key}" tabindex="0">
      <span class="portrait" aria-hidden="true">${characterRig(character)}</span>
      <div><h3>${t(key + "Title")}</h3>
      ${key === "task" ? `<a href="${path("guide")}">${t("guide")}</a>` : ""}</div>
      <ul>${[1, 2, 3].map((n) => `<li>${icon("Check")}${t(key + n)}</li>`).join("")}</ul>
    </div>`,
  );
  return `<section id="meet" class="meet" aria-labelledby="meetTitle">
    <h2 id="meetTitle">${t("meet")}</h2><p>${t("meetLead")}</p>
    <div class="workflows" role="tablist" aria-labelledby="meetTitle" hidden>${tabs.join("")}</div>
    ${panels.join("")}
  </section>`;
}

const concepts = { sync: "Retry", tiling: "Sidebar", spaces: "Workspace", translate: "Globe" };
const features = {
  local: "Folder",
  watch: "Activity",
  controls: "Sliders",
  spend: "Usage",
  setup: "Laptop",
  locale: "Globe",
};
function icon(name) {
  const { d, strokeWidth } = ICONS[name];
  return `<svg aria-hidden="true" viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" stroke-width="${strokeWidth}" stroke-linejoin="round" stroke-linecap="round"><path d="${d}"/></svg>`;
}

const cliSystems = [
  ["macos", "macOS", "darwin", "apple.svg"],
  ["linux", "Ubuntu", "linux", "linux.png"],
  ["windows", "Windows", "windows", "windows.svg"],
];
const modes = ["embedded", "external"];
const reports = cliSystems.map(([id, label]) => ({
  label,
  results: modes.map((mode) =>
    JSON.parse(readFileSync(`spikes/node-temporal/results/${id}-${mode}.json`, "utf8")),
  ),
}));

const metrics = [
  ["cold", "seconds", 1, (r) => r.coldStartMs / 1000],
  ["restart", "seconds", 2, (r) => r.crash.restartMs / 1000],
  ["idle", "megabytes", 0, (r) => r.idleRssBytesMedian / 1048576],
  ["peak", "megabytes", 0, (r) => r.loadRssBytesPeak / 1048576],
  ["elapsed", "seconds", 1, (r) => r.loadSeconds],
  ["shutdown", "seconds", 1, (r) => r.cleanStopMs / 1000],
];

function count(value) {
  return `<span class="counter"><span class="srOnly">${value}</span><span aria-hidden="true" data-count="${value}">${value}</span></span>`;
}

function chart(t, [key, unit, digits, read]) {
  const max = Math.max(...reports.flatMap(({ results }) => results.map(read)));
  const rows = reports
    .map(({ label, results }) => {
      const bars = results
        .map((sample, i) => {
          const value = read(sample);
          if (!Number.isFinite(value) || value <= 0) throw new Error("Missing measurement: " + key);
          return `<div class="barRow"><span class="srOnly">${t(i ? "separate" : "embedded")}</span>
 <div class="track"><div style="width:${((100 * value) / max).toFixed(2)}%"></div></div>
 <bdi>${count(value.toFixed(digits))}</bdi></div>`;
        })
        .join("");
      return `<div class="series"><bdi>${label}</bdi><div>${bars}</div></div>`;
    })
    .join("");
  return `<section class="chart" data-animate><h3>${t(key)} <small>${t(unit)}</small></h3>${rows}</section>`;
}

function codingArt(lang) {
  return `<div class="delivery" aria-hidden="true">
    <svg viewBox="0 0 600 330" fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="round" stroke-linecap="round">
      <ellipse cx="315" cy="293" rx="268" ry="10" fill="var(--shadow)" stroke="none"/>
      <path d="M106 244V72Q106 44 134 44H373Q396 44 396 69V244Z" fill="var(--paper)"/>
      <path d="M396 244V72H442Q468 72 478 94L514 167Q568 171 568 206V236Q568 245 554 245Z" fill="var(--paper)"/>
      <path d="M415 97H444Q452 97 459 111L483 161Q488 172 475 172H415Z" fill="var(--iris)" fill-opacity=".16"/>
      <path d="M106 210H396V231H106Z" fill="var(--iris)" stroke="none"/>
      <path d="M418 189h18M554 196v15h14M56 86h30M33 109h53M64 132h22"/>
      ${[209, 486].map((x) => `<circle cx="${x}" cy="253" r="38" fill="var(--paper)"/><circle cx="${x}" cy="253" r="16" fill="var(--iris)" stroke="none"/>`).join("")}
      <path d="M18 231H85V291H18Z" fill="var(--paper)"/><path d="M43 231v18h17v-18" fill="var(--iris)"/>
    </svg>
    ${["light", "dark"].map((mode) => `<img class="${mode}" src="diwan-lockup-${lang}-on-${mode}.svg" alt="">`).join("")}
    ${characterRig("robot")}
  </div>`;
}

function codingPage(t, path, button, lang) {
  const actions = reviewActions(t, path, button);
  function tabs(id, items) {
    const controls = items.map(
      ([label]) =>
        `<button role="tab" id="${label}Tab" aria-controls="${label}Panel">${t(label)}</button>`,
    );
    const panels = items.map(
      ([label, body]) =>
        `<div role="tabpanel" tabindex="0" id="${label}Panel" aria-labelledby="${label}Tab">${body}</div>`,
    );
    return `<div class="codeTabs" role="tablist" aria-labelledby="${id}" hidden>${controls.join("")}</div>${panels.join("")}`;
  }
  const comparisons = ["codingStartup", "codingMemory", "codingLoad"].map((label, i) => [
    label,
    `<div class="charts">${metrics
      .slice(i * 2, i * 2 + 2)
      .map((metric) => chart(t, metric))
      .join("")}</div>`,
  ]);
  const cards = [
    ["codingReview", "File Code", "reviewWork"],
    ["codingMaintain", "Sliders"],
    ["codingSecurity", "Shield"],
    ["codingBuild", "Terminal"],
  ]
    .map(
      ([key, glyph, title]) =>
        `<article>${icon(glyph)}<h3>${t(title ?? key)}</h3><p>${t(key + "Body")}</p>
     <ul>${[1, 2, 3].map((i) => `<li>${icon("Check")}${t(key + i)}</li>`).join("")}</ul></article>`,
    )
    .join("");
  const example = (title, body) =>
    `<div class="terminal" dir="ltr"><div class="terminalTop"><span></span><bdi>${title}</bdi></div>${body}</div>`;
  const demos = [
    [
      "codingPrompt",
      example(
        "Claude Code · Codex",
        `<div dir="auto">${t("codingPromptBody")}</div><span class="cursor" aria-hidden="true"></span>`,
      ),
    ],
    [
      "codingDiff",
      example(
        "search.js",
        `<pre>function search(items, query) {
  const text = query.trim();
<del>- if (!text) return [];</del>
<ins>+ if (!text) return items;</ins>
  return items.filter(item =&gt; item.includes(text));
}</pre>`,
      ),
    ],
    [
      "codingTests",
      example(
        "search.test.js",
        `<code>node --test search.test.js</code><samp>✓ search(items, "")<br>✓ search(items, "   ")<br>✓ search(items, "diwan")</samp>`,
      ),
    ],
  ];
  return `<section class="codingHero"><div><small>${t("codingTag")}</small><h1>${t("codingTitle")}<br><span>${t("codingAccent")}</span></h1>
    <p>${t("codingLead")}</p>${actions}</div>${codingArt(lang)}</section>
    <section class="codingBench"><h2 id="codeBench">${t("codingBench")}</h2><p>${t("codingBenchLead")}</p>
    ${tabs("codeBench", comparisons)}
    <div class="legend"><span>${t("embedded")}</span><span>${t("separate")}</span></div>
    <a href="${path("benchmarks")}">${t("method")}${icon("External")}</a></section>
    <section><h2>${t("codingTasks")}</h2><div class="codeCards">${cards}</div></section>
    <section><div class="costIntro"><div><h2>${t("codingCosts")}</h2><p>${t("codingCostsLead")}</p></div><span aria-hidden="true">${characterRig("mariam")}</span></div>
    <div class="codeCards">${["codingTokens", "codingEstimates"].map((key, i) => `<article>${icon(i ? "Usage" : "Clock")}<h3>${t(key)}</h3><p>${t(key + "Body")}</p></article>`).join("")}</div></section>
    <section><h2 id="codeDemo">${t("codingDemo")}</h2><p>${t("codingDemoLead")}</p>${tabs("codeDemo", demos)}</section>
    <section class="codeStart"><h2>${t("reviewStart")}</h2>${actions}</section>`;
}

function benchmarks({ t, repo, icon, dateLabel }) {
  const stats = [
    ["systems", reports.length],
    ["jobs", reports[0].results[0].loadWorkflows],
    ["timer", 5],
  ];
  return `<section class="devHero"><div class="art" aria-hidden="true"></div>
 <small>${t("benchmarks")} · <time datetime="2026-11-22">${dateLabel("2026-11-22")}</time></small>
 <h1>${t("benchTitle")} <span>${t("benchAccent")}</span></h1><p>${t("benchIntro")}</p>
 <div class="stats" data-animate>${stats.map(([key, value]) => `<div><strong>${count(value)}${key === "timer" ? " " + t("seconds") : ""}</strong>${t(key)}</div>`).join("")}</div></section>
 <div class="devBody"><h2>${t("comparison")}</h2><p>${t("lower")}</p>
 <div class="legend"><span>${t("embedded")}</span><span>${t("separate")}</span></div>
 <div class="charts">${metrics.map((metric) => chart(t, metric)).join("")}</div>
 <section class="method"><h2>${t("method")}</h2><bdi>Apple M1 Max · Arm64 · Temporal 1.32.2 · PostgreSQL 18.7</bdi>
 <p>${t("methodBody")}</p><p>${t("limits")}</p>
 <a href="${repo}/tree/main/spikes/node-temporal#measurements">${t("report")}${icon("External")}</a></section></div>`;
}

function cli({ t, icon, releaseFiles, version, repo, path }) {
  function command(cmd) {
    return `<div class="command" dir="ltr"><code>${brand.slug} ${cmd}</code>
  <button aria-label="${t("copyCommand")} ${brand.slug} ${cmd}" title="${t("copyCommand")}">${icon("Copy")}${icon("Check")}</button></div>`;
  }
  const published = releases[0].cli === true;
  const builds = cliSystems
    .map(([id, label, os, logo]) => {
      const links = ["amd64", "arm64"]
        .map((cpu) => {
          const ext = os === "windows" ? "zip" : "tar.gz";
          const file = `${brand.slug}-${version.slice(1)}-${os}-${cpu}.${ext}`;
          return `<a href="${releaseFiles}${file}">${icon("Download")}<bdi>${cpu === "amd64" ? "x64" : "Arm64"}</bdi></a>`;
        })
        .join("");
      return `<section class="cliBuild" data-os="${id === "macos" ? "mac" : id}"><h3><img class="platformLogo" src="${logo}" alt="" width="30" height="30"><bdi>${id === "linux" ? "Linux" : label}</bdi></h3><div>${links}</div></section>`;
    })
    .join("");
  return `<section class="devHero"><div class="art" aria-hidden="true"></div>
 <div><small>${t("cli")} · <bdi>${published ? version : "dev"}</bdi></small>
 <h1>${t("cliTitle")}<br><span>${t("cliAccent")}</span></h1>
 <p>${t("cliIntro")}</p><a class="button" href="${path("cli")}#builds">${published ? icon("Download") + t("getCli") : t("buildCli")}</a></div>
 <div class="terminal" dir="ltr"><div class="terminalTop"><span></span>${brand.slug}</div>
 ${command("version")}<samp>${published ? version.slice(1) : "dev"}</samp>
 ${command("status")}<span class="cursor" aria-hidden="true"></span></div></section>
 <div class="devBody"><section id="builds"><h2>${t("firstCommand")}</h2>${
   published
     ? `<p>${t("getBinary")}</p><div class="builds">${builds}</div>`
     : `<p>${t("cliBuildSteps")}</p>
 <div dir="ltr"><code>go -C node run ./_tools/preparetemporal</code></div>
 <div dir="ltr">macOS / Linux · <code>go -C node build -o ../${brand.slug} ./cmd/appnode</code></div>
 <div dir="ltr">Windows · <code>go -C node build -o ../${brand.slug}.exe ./cmd/appnode</code></div>`
 }
 <p>${t("checkVersion")}</p><a href="${path("guide")}">${t("guide")}${icon("Laptop")}</a></section>
 <section class="commands"><h2>${t("cmds")}</h2><p>${t("cmdIntro")}</p>
 ${["version", "status", "doctor", "logs", "start", "stop"].map((cmd) => `<div class="reference">${command(cmd)}<p>${t(cmd + "Cmd")}</p></div>`).join("")}
 <a href="${repo}/tree/main/node/internal/cli">${t("cliSource")}${icon("External")}</a></section></div>
 <div role="status" class="copyStatus" data-success="${t("copied")}" data-failure="${t("copyManually")}"></div>`;
}

const output = "website/dist/";
mkdirSync(output, { recursive: true });
function copy(path, target = path.split("/").at(-1)) {
  copyFileSync(path, output + target);
}
for (const file of ["style.css", "theme.js", "site.js"]) copy("website/" + file);
for (const file of Object.values(platformLogos)) copy("website/logos/" + file);
copy("website/logos/github.svg");
copy("website/security.svg");
copy("website/privacy.svg");
copy("website/sync.svg");
copy("docs/diwan/visuals/lab.html", "supervision.html");
copy("docs/diwan/visuals/security.html", "security-lab.html");
copy("docs/diwan/visuals/resources.html", "resource-lab.html");
copy("docs/diwan/visuals/storage.html", "storage-lab.html");
copy("docs/diwan/visuals/ai.html", "ai-lab.html");
copy("docs/diwan/visuals/extensions.html", "extensions-lab.html");
copy("docs/diwan/visuals/network.html", "network-lab.html");
copy("docs/diwan/visuals/reliability.html", "reliability-lab.html");
copy("docs/diwan/visuals/distribution.html", "distribution-lab.html");
copy("docs/diwan/visuals/recovery.html", "recovery-lab.html");
copy("docs/diwan/visuals/identity.html", "identity-lab.html");
copy("docs/diwan/visuals/workspace.html", "workspace-lab.html");
copy("docs/diwan/visuals/sessions.html", "sessions-lab.html");
copy("docs/diwan/visuals/projects.html", "projects-lab.html");
copy("docs/diwan/visuals/environments.html", "environments-lab.html");
copy("docs/diwan/visuals/quality.html", "quality-lab.html");
copy("docs/diwan/visuals/devops.html", "devops-lab.html");
copy("docs/diwan/visuals/infrastructure.html", "infrastructure-lab.html");
copy("docs/diwan/visuals/interaction.html", "interaction-lab.html");
copy("docs/diwan/visuals/workflow.html", "workflow-lab.html");
copy("docs/diwan/visuals/reviews.html", "reviews-lab.html");
for (const [, , character] of workflows) copy(`website/characters/${character}.png`);
copy("website/logos/octicons-license.txt");
const mono = "packages/ui/node_modules/@fontsource/ibm-plex-mono/";
copy(mono + "files/ibm-plex-mono-latin-400-normal.woff2");
copy(mono + "LICENSE", "mono-license.txt");
copy("brand/svg/diwan-favicon.svg");
copy("brand/svg/diwan-symbol-color.svg");
const fonts = "packages/ui/node_modules/@fontsource-variable/readex-pro/";
copy(fonts + "LICENSE", "font-license.txt");
for (const subset of ["latin", "arabic"])
  copy(fonts + "files/readex-pro-" + subset + "-wght-normal.woff2");
writeFileSync(output + ".nojekyll", "");
for (const [lang, catalog] of Object.entries({ en, ar })) {
  const rtl = lang === "ar";
  const name = brand.name[lang];
  const path = (page, arabic = rtl) => {
    if (page === "index") return arabic ? "ar/" : "./";
    return (arabic ? "ar/" : "") + (directories[page] ?? page) + "/";
  };
  function t(key) {
    const value = catalog["site." + key];
    if (!value) throw new Error("Missing site." + key);
    return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");
  }
  for (const mode of ["dark", "light"]) copy(`brand/svg/diwan-lockup-${lang}-on-${mode}.svg`);
  const logo = `<a class="logo" aria-label="${name}" href="${path("index")}">${["light", "dark"].map((mode) => `<img alt="" class="${mode}" src="diwan-lockup-${lang}-on-${mode}.svg">`).join("")}</a>`;
  const button = (href, label, glyph) =>
    `<a href="${href}" class="button">${icon(glyph)}${t(label)}</a>`;
  const section = (title, body) => `<h2>${t(title)}</h2><p>${t(body)}</p>`;
  function installers(packages) {
    const links = packages
      .map(([file, cpu, size]) => {
        const extension = file.split(".").at(-1);
        return `<a class="package" href="${releaseFiles}diwan-${version.slice(1)}-${file}">${icon("Download")}<bdi>${cpu}</bdi><span><bdi>.${extension} · ${size} MB</bdi></span></a>`;
      })
      .join("");
    return `<div class="packages">${links}</div>`;
  }
  const cards = platforms
    .map(({ key, os, packages }) => {
      return `<section class="platform" data-os="${key}">
    <div><div class="platformHeading">${platformLogo(key)}<h2><bdi>${os}</bdi></h2><small>${t("detected")}</small></div>
    <p>${t(key + "Req")}</p>${installers(packages)}</div>
    <div class="instructions"><strong>${t("afterDownload")}</strong><p>${t(key + "Help")}</p>
    <a href="${docs}user-guide/install-${os.toLowerCase()}.md">${t("installGuide")}${icon("External")}</a></div></section>`;
    })
    .join("");
  const mobileCards = phones
    .map(
      ({ os, key }) =>
        `<section class="platform planned"><div class="platformHeading">${platformLogo(key)}<h2><bdi>${os}</bdi></h2><small>${t(key === "iosPlan" ? "planned" : "onHold")}</small></div><p>${t(key)}</p></section>`,
    )
    .join("");
  function phonePage({ key, os }) {
    return `<div class="device" data-os="${key}">
      <section class="deviceHero"><div><small>${platformLogo(key)}${t(key === "iosPlan" ? "planned" : "onHold")}</small>
      <h1>${t("diwanFor")} <span><bdi>${os}</bdi></span></h1>
      <p>${t(key + "Lead")}</p><p>${t(key)}</p>${button(path("downloads"), "allDownloads", "Laptop")}</div>
      <figure><div class="deviceArt"><div class="handset" aria-hidden="true"><img src="diwan-symbol-color.svg" alt=""><strong>${name}</strong></div></div><figcaption>${t("mobilePreview")}</figcaption></figure></section></div>`;
  }
  function desktopSection({ key, os, packages }) {
    const [shot, file] = {
      mac: ["timeline", "run-timeline"],
      win: ["home", "home-running"],
      linux: ["terminal", "run-terminal"],
    }[key];
    const src = file + (rtl ? "-arabic" : "") + ".jpg";
    copy("docs/user-guide/images/" + src);
    const id = os.toLowerCase();
    return `<section id="${id}" data-os="${key}" class="deviceHero ${key}">
      <div><h2>${platformLogo(key)}<bdi>${os}</bdi></h2><p>${t(key + "Lead")}</p>
      <strong>${t(key + "Req")}</strong>${installers(packages)}
      <div class="deviceHelp"><p>${t(key + "Help")}</p><a href="${docs}user-guide/install-${id}.md">${t("installGuide")}${icon("External")}</a></div></div>
      <figure><div class="deviceArt"><img class="appShot" src="${src}" width="1440" height="900" alt="${t(shot + "Alt")}"></div><figcaption>${t("deskPreview")} · ${t(shot)}</figcaption></figure></section>`;
  }
  const privacyTopics = [
    ["privateLocal", "Laptop", "Folder"],
    ["privateCloud", "Cloud", "Terminal"],
    ["privateMeter", "Usage", "Activity"],
    ["privateWeb", "Globe", "Moon"],
  ];
  const story = privacyTopics
    .map(
      ([key, glyph, accent]) => `<section class="storyRow">
    <div class="storyArt" aria-hidden="true">${icon(glyph)}${icon(accent)}</div>
    <div><h2>${t(key)}</h2><p>${t(key + "Body")}</p><p>${t(key + "More")}</p></div></section>`,
    )
    .join("");
  const dateLabel = (date, monthOnly = false) =>
    new Intl.DateTimeFormat(rtl ? "ar-AE-u-nu-latn" : "en-US", {
      month: "long",
      year: "numeric",
      day: monthOnly ? undefined : "numeric",
      timeZone: "UTC",
    }).format(new Date(date));
  const jump = (tag) => path("notes") + "#" + tag;
  const releaseIndex = releases
    .map(({ tag, date }, index) => {
      const newMonth = date.slice(0, 7) !== releases[index - 1]?.date.slice(0, 7);
      return `${newMonth ? `<small>${dateLabel(date, true)}</small>` : ""}<a href="${jump(tag)}"><bdi>${tag}</bdi><time datetime="${date}">${date.slice(-2)}</time></a>`;
    })
    .join("");
  const github = (href) =>
    `<a class="github" href="${href}" aria-label="${t("source")}" title="${t("source")}"><img src="github.svg" alt="" width="23" height="23"></a>`;
  const entries = releases
    .map(
      ({ tag, title, summary, date, changes }) =>
        `<article id="${tag}">
      <time datetime="${date}">${dateLabel(date)}</time>
      <h2><a href="${jump(tag)}"><bdi>${tag}</bdi></a></h2>
      <h3>${t(title)}</h3><p>${t(summary)}</p>
      <dl>${changes.map(([label, detail]) => `<div><dt>${t(label)}</dt><dd>${t(detail)}</dd></div>`).join("")}</dl>
      ${github(repo + "/releases/tag/" + tag)}
    </article>`,
    )
    .join("");
  const protections = [
    ["Laptop", "localConnection", "connectionBody"],
    ["Key", "ownerAccess", "ownerAccessBody"],
    ["Cloud", "providerAccess", "providerBody"],
  ];
  const reporting = [
    ["reportChannel", "channelBody"],
    ["reportDetails", "detailsBody"],
    ["reportRedact", "redactBody"],
  ];
  function featureCards(items) {
    return Object.entries(items)
      .map(
        ([key, glyph]) =>
          `<article${key === "locale" ? ' id="locale"' : ""}>${icon(glyph)}<div><h3>${t(key)}</h3><p>${t(key + "Body")}</p></div></article>`,
      )
      .join("");
  }
  const main = {
    ...Object.fromEntries(phones.map((phone) => [phone.key, phonePage(phone)])),
    desktop: `<div class="device"><div class="deskIntro">
      <a class="badge" href="${path("notes")}"><i></i>${t("beta")} <bdi>${version}</bdi></a>
      <h1>${t("desktopTitle")}</h1><p>${t("desktopLead")}</p>
      <div class="deskLinks">${platforms.map(({ key, os }) => `<a class="button" data-os="${key}" href="${path("desktop")}#${os.toLowerCase()}">${platformLogo(key)}<bdi>${os}</bdi></a>`).join("")}</div></div>
      ${platforms.map(desktopSection).join("")}
      <div class="deskLinks"><a href="${releaseFiles}SHA256SUMS.txt">${t("checksums")}${icon("Shield")}</a>${button(path("downloads"), "allDownloads", "Download")}</div></div>`,
    security: `<section class="devHero"><div class="art" aria-hidden="true"></div>
    <div><small>${icon("Shield")}${t("securityNav")}</small>
    <h1>${t("secureTitle")}<br><span>${t("secureAccent")}</span></h1>
    <p>${t("secureIntro")}</p>
    ${button(path("security") + "#report", "reportLink", "Bug")}</div>
    <img class="shield" src="security.svg" alt="" width="520" height="440"></section>
    <div class="devBody">
    <section class="safeguards"><h2>${t("protection")}</h2>
    <div class="grid">${protections.map(([glyph, title, body]) => `<article>${icon(glyph)}<h3>${t(title)}</h3><p>${t(body)}</p></article>`).join("")}</div>
    <a href="${docs}14-security-and-privacy.md">${t("securityDocs")}${icon("External")}</a></section>
    <section id="privacy" aria-labelledby="privacyTitle">
    <img src="privacy.svg" alt="" width="440" height="340" loading="lazy">
    <div><h2 id="privacyTitle">${t("privacyTitle")}</h2>
    <p>${t("privacyDesktop")}</p><p>${t("privacyWeb")}</p>
    ${button(path("privacy"), "privacyLink", "Shield")}</div></section>
    ${securityReviews(t, path, button)}
    <section id="report"><div><h2>${t("reportTitle")}</h2><p>${t("reportIntro")}</p>
    ${button(repo + "/blob/main/SECURITY.md", "security", "Shield")}
    <a href="${repo}/security">${t("securityTab")}${icon("External")}</a></div>
    <ol>${reporting.map(([title, body]) => `<li><h3>${t(title)}</h3><p>${t(body)}</p></li>`).join("")}</ol></section>
    <section class="securityFaq"><h2>${t("faq")}</h2>
    ${["support", "scope", "response"].map((key) => `<details><summary>${t(key + "Title")}</summary><p>${t(key + "Body")}</p></details>`).join("")}</section></div>`,

    cli: cli({ t, icon, releaseFiles, version, repo, path }),
    benchmarks: benchmarks({ t, icon, repo, dateLabel }),
    notes: `<section class="notesHero">
    <div class="art" aria-hidden="true"></div>
    <div><h1>${t("notes")}</h1><p>${t("notesIntro")}</p>${button(path("downloads"), "downloads", "Download")}</div>
    <a class="latest" href="${jump(version)}"><img src="diwan-symbol-color.svg" alt=""><small>${t("latestBeta")}</small><bdi>${version}</bdi>${t(releases[0].title)}</a>
    </section>
    <div class="archive"><aside><strong>${t("history")}</strong>${releaseIndex}<a href="${repo}/releases">${t("releases")}${icon("External")}</a></aside>
    <div>${entries}</div></div>`,
    downloads: `<div class="art" aria-hidden="true"></div>
    <div class="downloadIntro"><a class="badge" href="${path("notes")}"><i></i>${t("beta")} <bdi>${version}</bdi></a>
    <h1>${t("choose")} <span>${t("platform")}</span></h1>
    <p>${t("downloadIntro")}</p>
    <div class="releaseLinks"><a href="${path("notes")}">${t("notes")}${icon("Release")}</a>
    <a href="${repo}/releases">${t("releases")}${icon("External")}</a>
    <a href="${releaseFiles}SHA256SUMS.txt">${t("checksums")}${icon("Shield")}</a></div></div>
    <div class="platforms">${cards}${mobileCards}</div>`,

    index: `<section class="hero">
 <div class="art" aria-hidden="true"></div>
 <a class="badge" href="${path("notes")}"><i></i>${t("beta")} <bdi>${version}</bdi>${icon("Release")}</a>
 <h1>${t("headline")}<br><span>${t("accent")}</span></h1>
 <div class="actions">${button(path("downloads"), "download", "Download")}${button(path("index") + "#meet", "howItWorks", "Arrow Down")}</div>
 </section>
 ${meetDiwan(t, path)}
 <section class="expect" aria-labelledby="expectTitle">
 <h2 id="expectTitle">${t("expectTitle")}</h2>
 <div class="expectCards">${[
   ["inControl", path("index") + "#features"],
   ["personal", path("index") + "#locale"],
   ["private", path("privacy")],
 ]
   .map(([key, href]) => `<a href="${href}"><h3>${t(key)}</h3><p>${t(key + "Body")}</p></a>`)
   .join("")}</div></section>
 <section id="features"><h2>${t("featureTitle")}<br>${t("featureEnd")}</h2>
 <div class="grid">${featureCards(features)}</div>
 ${button(path("editions"), "next", "Branch")}</section>
 <section class="concepts" aria-labelledby="conceptsTitle">
 <h2 id="conceptsTitle">${t("concepts")}</h2><p>${t("conceptsLead")}</p>
 <div class="previewGrid">${featureCards(concepts)}</div>
 </section>
 <section id="sync" aria-labelledby="syncTitle">
 <div><small>${t("syncPreview")}</small><h2 id="syncTitle">${t("syncTitle")}</h2>
 <p>${t("syncLead")}</p>${button(path("security"), "syncSecurity", "Shield")}</div>
 <img src="sync.svg" width="600" height="440" alt=""></section>`,
    editions: `<small>${t("editions")}</small><h1>${t("editionTitle")}</h1><h2>${t("community")}</h2><h3>${t("current")}</h3><p>${t("currentBody")}</p>
 <h3>${t("future")}</h3><ul>${["planA", "planB", "planC"].map((key) => `<li>${t(key)}</li>`).join("")}</ul>
 ${section("enterprise", "enterpriseBody")}<div class="salesActions">${button(path("sales"), "reviewContact", "Mail")}${button(docs + "15-roadmap-and-tasks.md", "roadmap", "External")}</div>`,
    guide: `<small>${t("guide")}</small><h1>${t("install")}</h1><p>${t("installBody")}</p>
 ${button(path("downloads"), "downloads", "Download")}
 <div class="systems">${["macOS", "Windows", "Linux"].map((os) => `<a href="${docs}user-guide/install-${os.toLowerCase()}.md"><bdi>${os}</bdi>${icon("External")}</a>`).join("")}</div>
 ${section("first", "firstBody")}<a href="${docs}user-guide/README.md">${t("docs")} ${icon("External")}</a>
 <h2 id="faq">${t("faq")}</h2>${["offline", "cost", "team"].map((k) => `<details><summary>${t(k)}</summary><p>${t(k + "Body")}</p></details>`).join("")}`,
    coding: codingPage(t, path, button, lang),
    about: aboutPage(t, path, button),
    sales: salesPage(t),
    terms: termsPage(t, path, dateLabel),
    privacy: `<section class="storyHero"><div><h1>${t("privacyTitle")}</h1><p>${t("privacyLead")}</p></div>
      <img src="privacy.svg" alt="" width="440" height="340"></section>
      ${story}<section class="privacyCta"><h2>${t("ownTitle")}</h2><p>${t("ownBody")}</p>${button(path("downloads"), "downloadDiwan", "Download")}</section>`,
  };
  for (const page of pages) {
    const canonical = path(page);
    const suffix = rtl ? "-ar.html" : ".html";
    const legacy = (directories[page] ? directories[page] + "/index" : page) + suffix;
    const files = new Set([canonical === "./" ? "index.html" : canonical + "index.html", legacy]);
    if (page === "security") files.add("security/index" + suffix);
    const other = path(page, !rtl);
    function menuLink(target, label = target, fragment = "", glyph = "") {
      const current = page === target && !fragment ? ' aria-current="page"' : "";
      return `<a href="${path(target)}${fragment}"${current}>${glyph ? icon(glyph) : ""}${t(label)}</a>`;
    }
    const device = phones.find(({ key }) => key === page);
    const description =
      device || ["about", "coding", "privacy", "terms", "sales", "desktop"].includes(page)
        ? page + "Lead"
        : ({ security: "secureIntro", cli: "cliIntro", benchmarks: "benchIntro" }[page] ?? "intro");
    const useCases = `<div class="caseNav">
    <button id="chooseCase" aria-expanded="false" aria-controls="caseLinks">${t("useCases")}${icon("Chevron Down")}</button>
    <div id="caseLinks" hidden>${menuLink("coding", "coding", "", "File Code")}${menuLink("security", "securityNav", "", "Shield")}</div></div>`;
    const picker = `<div class="downloadNav">${menuLink("downloads")}
    <button id="chooseOS" aria-label="${t("chooseOS")}" aria-expanded="false" aria-controls="osLinks">${icon("Chevron Down")}</button>
    <div id="osLinks" hidden><a href="${path("desktop")}"${page === "desktop" ? ' aria-current="page"' : ""}>${icon("Laptop")}${t("desktop")}</a>${phones.map(({ key, os }) => `<a data-os="${key}" href="${path(key)}"${page === key ? ' aria-current="page"' : ""}>${platformLogo(key)}<bdi>${os}</bdi></a>`).join("")}</div></div>`;
    const title = device
      ? t("diwanFor") + " " + device.os
      : page === "index"
        ? t("headline") + " " + t("accent")
        : t(page);
    for (const file of files) {
      const depth = file.split("/").length - 1;
      mkdirSync(dirname(output + file), { recursive: true });
      writeFileSync(
        output + file,
        `<!doctype html>
 <html lang="${lang}" dir="${rtl ? "rtl" : "ltr"}"><head><meta charset="utf-8">
 <meta name="viewport" content="width=device-width,initial-scale=1">
 ${depth ? `<base href="${"../".repeat(depth)}">` : ""}
 <link rel="canonical" href="${canonical}">
 <title>${name} · ${title}</title><meta name="description" content="${t(description)}">
 <link rel="alternate" hreflang="${rtl ? "en" : "ar"}" href="${other}">
 <link rel="icon" href="diwan-favicon.svg"><script src="theme.js"></script>
 <link rel="stylesheet" href="style.css"><script defer src="site.js"></script></head>
 <body><header>${logo}
 <nav id="nav">${menuLink("index", "features", "#features")}${menuLink("cli")}${useCases}${picker}${menuLink("guide", "faq", "#faq")}${menuLink("notes", "changelog")}</nav>
 <div class="tools"><a id="language" lang="${rtl ? "en" : "ar"}" href="${other}">${icon("Globe")}${(rtl ? en : ar)["site.language"]}</a>
 <button id="theme" aria-label="${t("theme")}">${icon("Moon")}${icon("Sun")}</button>
 ${github(repo)}
 <button id="menu" aria-label="${t("menu")}" aria-expanded="false" aria-controls="nav">${icon("List")}</button></div></header>
 <main class="${page}">${main[page]}</main>
 <footer>
 <div class="footerBrand">${logo}${menuLink("sales", "reviewContact")}${github(repo)}</div>
 <section><h2>${t("product")}</h2>${menuLink("about")}${menuLink("index", "features", "#features")}${menuLink("editions")}${menuLink("downloads")}${menuLink("cli")}</section>
 <section><h2>${t("useCases")}</h2>${menuLink("coding")}${menuLink("security", "securityNav")}</section>
 <section><h2>${t("resources")}</h2>${menuLink("guide")}${menuLink("guide", "faq", "#faq")}${menuLink("benchmarks")}${menuLink("notes", "changelog")}</section>
 <section><h2>${t("legal")}</h2>${menuLink("privacy")}${menuLink("terms")}<a href="${repo}/blob/main/LICENSE">${t("license")}</a></section>
 </footer></body></html>`,
      );
    }
  }
}

// Fade each fan to transparent at the midpoint before it reaches the opposite wave.
function fan(color, flip, animated) {
  const lines = Array.from({ length: 64 }, (_, i) => {
    const t = i / 63;
    // Offset neighbouring lines so the crest travels through the ribbon.
    const delay = flip ? 6 - t * 4 : t * 4;
    const offset = animated ? ` style="animation-delay:-${delay.toFixed(3)}s"` : "";
    return `<path${offset} d="M-20 ${70 + t * 310} C220 ${60 + t * 480} 270 ${590 - t * 400} 545 ${500 - t * 70} S760 600 880 670"/>`;
  });
  const id = flip ? "coral" : "violet";
  return `<defs>
    <linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="390" x2="720">
      <stop stop-color="${color}"/>
      <stop offset="1" stop-color="${color}" stop-opacity="0"/>
    </linearGradient>
  </defs><g stroke="url(#${id})" transform="${flip ? "translate(1440 45) scale(-1 1)" : ""}">${lines.join("")}</g>`;
}
const ripple = `<style>
  @keyframes ripple {
    0%, 100% { transform: translateY(-32px) skewY(4deg); }
    50% { transform: translateY(32px) skewY(-4deg); }
  }
  path { animation: ripple 10s ease-in-out infinite; }
  g:last-child path { animation-duration: 12s; }
</style>`;

for (const animated of [false, true]) {
  writeFileSync(
    output + (animated ? "waves-motion.svg" : "waves.svg"),
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1440 720" preserveAspectRatio="none" fill="none" stroke-width="1" stroke-opacity=".34">
    ${animated ? ripple : ""}
    ${fan("#9071f5", false, animated)}${fan("#f08a87", true, animated)}</svg>`,
  );
}
