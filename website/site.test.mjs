import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import "./build.mjs";

const output = "website/dist";
const read = (file) =>
  readFileSync(join(output, file, file.endsWith("/") ? "index.html" : ""), "utf8");
for (const locale of ["ar", "en"]) {
  const rtl = locale === "ar";
  const urlFor = (page, arabic = rtl) => {
    const prefix = arabic ? "ar/" : "";
    return page === "index" ? prefix || "./" : prefix + page + "/";
  };
  test(locale + " homepage pairs five workflow tabs with distinct Notch characters", () => {
    const html = read(urlFor("index"));
    const tabs = html.split('role="tab"').slice(1);
    const panels = html.split('role="tabpanel"').slice(1);
    const characters = ["robot", "mariam", "monkey", "omar", "talin"];
    assert.equal(tabs.length, characters.length);
    assert.equal(panels.length, characters.length);
    for (const [index, character] of characters.entries()) {
      const tab = tabs[index].split(">")[0];
      const panel = panels[index].split("</ul>")[0];
      const id = tab.match(/id="([^"]+)"/)[1];
      const target = tab.match(/aria-controls="([^"]+)"/)[1];
      assert.ok(tab.includes(`aria-selected="${index === 0}"`));
      assert.ok(tab.includes(`tabindex="${index === 0 ? 0 : -1}"`));
      assert.ok(panel.includes(`id="${target}"`));
      assert.ok(panel.includes(`aria-labelledby="${id}"`));
      assert.ok(panel.includes(`data-character="${character}"`));
      for (const part of ["body", "head", "leftArm", "rightArm"]) {
        assert.ok(panel.includes(`<img class="${part}" src="${character}.png"`));
      }
      const sheet = readFileSync(join(output, character + ".png"));
      assert.equal(sheet.readUInt32BE(16), 460);
      assert.equal(sheet.readUInt32BE(20), 4 * 460);
      assert.equal(panel.split("<li>").length - 1, 3);
    }
  });
  test(locale + " pages work under a repository subpath", () => {
    for (const page of [
      "index",
      "editions",
      "privacy",
      "guide",
      "downloads",
      "desktop",
      "ios",
      "android",
      "release-notes",
      "cli",
      "benchmarks",
      "use-cases/security",
      "use-cases/coding",
      "terms",
      "contact-sales",
      "about",
    ]) {
      const current = urlFor(page);
      const html = read(current);
      const base = current === "./" ? "" : "../".repeat(current.split("/").length - 1);
      assert.equal(html.match(/<base href="([^"]+)"/)?.[1] ?? "", base);
      assert.ok(html.includes(`rel="canonical" href="${current}"`));
      assert.ok(html.includes(`hreflang="${rtl ? "en" : "ar"}" href="${urlFor(page, !rtl)}"`));
      assert.ok(html.includes('lang="' + locale + '" dir="' + (rtl ? "rtl" : "ltr") + '"'));
      const language = html.match(/<a id="language"[^>]*href="([^"]+)"/);
      assert.equal(language?.[1], urlFor(page, !rtl));
      const flat = ["index", "editions", "guide", "privacy"].includes(page);
      const legacy = (flat ? page : page + "/index") + (rtl ? "-ar.html" : ".html");
      const old = read(legacy);
      assert.ok(old.includes(`rel="canonical" href="${current}"`));
      assert.equal(old.split("<main")[1], html.split("<main")[1]);
      const footer = html.split("<footer>")[1];
      const header = html.split("<header>")[1].split("</header>")[0];
      assert.ok(footer.includes('href="' + urlFor("contact-sales") + '"'));
      assert.ok(!header.includes('href="' + urlFor("guide") + '"'));
      assert.ok(footer.includes('href="' + urlFor("guide") + '"'));
      const tools = header.split('<div class="tools">')[1];
      assert.match(tools, /id="language".*id="theme".*class="github".*id="menu"/s);
      const groups = footer.split("<section>").slice(1);
      assert.equal(groups.length, 4);
      assert.ok(groups[0].includes('href="' + urlFor("about") + '"'));
      for (const [index, route] of [
        "editions",
        "use-cases/security",
        "benchmarks",
        "terms",
      ].entries()) {
        const href = 'href="' + urlFor(route) + '"';
        assert.ok(groups[index].includes(href));
        if (index === 0 || index === 2) assert.ok(!header.includes(href));
      }
      assert.doesNotMatch(html, /undefined|\{brand\}/);
      for (const [, url] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
        if (url === base) continue;
        if (page === "contact-sales" && url === "mailto:ns@nasraldin.com") continue;
        if (URL.canParse(url)) {
          const { origin, pathname } = new URL(url);
          assert.equal(origin, "https://github.com", url);
          assert.match(pathname, /^\/nasraldin\/diwan(?:\/|$)/, url);
          continue;
        }
        assert.doesNotMatch(url, /^(?:\/|\.\.|\w+:)/);
        const [file, anchor] = url.split("#");
        assert.doesNotMatch(file, /\.html$/);
        if (file.endsWith("/")) {
          assert.ok(existsSync(join(output, file, "index.html")), url);
          if (anchor) assert.equal(file.startsWith("ar/"), rtl, url);
        } else assert.ok(existsSync(join(output, file)), url);
        if (anchor) {
          const target = file || current;
          const alternate = rtl ? target.slice(3) || "./" : "ar/" + (target === "./" ? "" : target);
          for (const path of [target, alternate]) {
            assert.ok(read(path).includes('id="' + anchor + '"'), path + "#" + anchor);
          }
        }
      }
    }
  });
  test(
    locale + " home separates feature concepts from the beta and includes the sync illustration",
    () => {
      const html = read(urlFor("index"));
      const previews = html.match(/<section class="concepts".*?<\/section>/s)[0];
      assert.equal((previews.match(/<article>/g) ?? []).length, 4);
      assert.match(html, /<section id="sync".*?<img src="sync.svg"/s);
      assert.ok(html.includes('href="' + urlFor("use-cases/security") + '"'));
      assert.equal(html.toLowerCase().includes("vivaldi"), false);
    },
  );
  test(locale + " homepage links its three promises to features, preferences and privacy", () => {
    const home = read(urlFor("index"));
    const cards = home.match(/<div class="expectCards">(.*?)<\/div>/s)[1];
    assert.deepEqual(
      [...cards.matchAll(/<a href="([^"]+)">/g)].map((match) => match[1]),
      [urlFor("index") + "#features", urlFor("index") + "#locale", urlFor("privacy")],
    );
    assert.ok(home.indexOf('id="meet"') < home.indexOf(cards));
    assert.ok(home.indexOf(cards) < home.indexOf('id="features"'));
  });
  test(locale + " use cases share a menu and link to nested pages", () => {
    for (const key of ["coding", "security"]) {
      const file = urlFor("use-cases/" + key);
      const page = read(file);
      const menu = page.split('id="caseLinks"')[1].split("</div>")[0];
      assert.ok(menu.includes('href="' + file + '" aria-current="page"'));
      assert.ok(menu.includes('href="' + urlFor("use-cases/coding") + '"'));
      assert.ok(menu.includes('href="' + urlFor("use-cases/security") + '"'));
    }
    const old = read(rtl ? "security/index-ar.html" : "security/index.html");
    assert.ok(old.includes('id="report"'));
    assert.ok(old.includes(`rel="canonical" href="${urlFor("use-cases/security")}"`));
  });
  test(locale + " coding compares prototype metrics and demonstrates a fix", () => {
    const html = read(urlFor("use-cases/coding")).split("<main")[1].split("</main>")[0];
    assert.equal(html.split('role="tablist"').length - 1, 2);
    assert.equal(html.split('role="tabpanel"').length - 1, 6);
    assert.equal(html.split('class="chart"').length - 1, 6);
    assert.equal(html.split("<article>").length - 1, 6);
    assert.ok(html.includes('data-character="robot"'));
    for (const route of ["contact-sales", "downloads", "benchmarks"])
      assert.ok(html.includes('href="' + urlFor(route) + '"'));
  });
  test(locale + " security explains privacy and links to the local privacy page", () => {
    const section = read(urlFor("use-cases/security")).match(
      /<section id="privacy".*?<\/section>/s,
    )?.[0];
    assert.ok(section?.includes('href="' + urlFor("privacy") + '"'));
    assert.ok(section.includes('src="privacy.svg"'));
    assert.ok(read("privacy.svg").includes("<svg"));
    assert.match(section, locale === "ar" ? /نحترم خصوصيتك/ : /We respect your privacy/);
  });
  test(locale + " security reviews sit between privacy and private reporting", () => {
    const file = urlFor("use-cases/security");
    const page = read(file);
    const start = page.indexOf('id="reviews"');
    const end = page.indexOf('id="report"');
    assert.ok(start > page.indexOf('id="privacy"') && end > start);
    const reviews = page.slice(start, end);
    assert.ok(reviews.includes(`href="${file}#reviewTasks"`));
    assert.ok(reviews.includes('id="reviewTasks"'));
    assert.ok(reviews.includes(`href="${urlFor("downloads")}"`));
    assert.ok(reviews.includes(`href="${urlFor("contact-sales")}"`));
    assert.equal(reviews.split('class="reviewer"').length - 1, 3);
    const tasks = reviews.split('class="reviewTask"').slice(1);
    assert.equal(tasks.length, 3);
    assert.deepEqual(
      tasks.map((task) => task.split("<li>").length - 1),
      [6, 5, 4],
    );
    assert.match(reviews, rtl ? /نخطّط لإضافة الفحص المدمج/ : /Built-in scanning is planned/);
    assert.ok(reviews.includes(rtl ? "ابدأ على جهازك" : "Start on your machine"));
    assert.ok(reviews.includes(rtl ? "شغّل الفحوصات تلقائيًا مع فريقك" : "Automate with your team"));
  });
  test(locale + " security examples pair two cases with a labelled review prompt", () => {
    const page = read(urlFor("use-cases/security"));
    const examples = page.split('class="reviewExamples">')[1].split('class="reviewStart"')[0];
    const [cases, quote] = examples.split('<figure class="reviewQuote">');
    assert.equal(cases.split("<h4>").length - 1, 2);
    assert.ok(quote.includes('data-character="monkey"'));
    assert.ok(quote.includes("<blockquote>"));
    assert.ok(quote.includes("<figcaption>– " + (rtl ? "مثال على طلب" : "Example prompt")));
  });
  test(locale + " security links lead to the policy and private reporting instructions", () => {
    const file = urlFor("use-cases/security");
    const page = read(file);
    assert.ok(page.includes('href="' + file + '#report"'));
    assert.ok(read(urlFor("privacy")).includes('href="' + file + '"'));
    assert.ok(page.includes('href="https://github.com/nasraldin/diwan/security"'));
    assert.ok(page.includes('href="https://github.com/nasraldin/diwan/blob/main/SECURITY.md"'));
    assert.doesNotMatch(page, /issues\/new|advisories\/new|<form/);
    assert.equal((page.match(/<details>/g) ?? []).length, 3);
  });
  test(
    locale + " CLI provides a build for each platform and describes the offline commands",
    () => {
      const html = read(urlFor("cli"));
      if (html.includes('class="cliBuild"')) {
        for (const os of ["darwin", "linux", "windows"]) {
          for (const arch of ["amd64", "arm64"]) {
            assert.ok(
              html.includes(`/diwan-`) &&
                html.includes(`-${os}-${arch}.${os === "windows" ? "zip" : "tar.gz"}"`),
            );
          }
        }
      } else {
        assert.ok(html.includes("go -C node build -o ../dist/cli/diwan ./cmd/appnode"));
        assert.ok(html.includes("go -C node build -o ../dist/cli/diwan.exe ./cmd/appnode"));
      }
      assert.doesNotMatch(html, /download[^"]*\/appnode-/);
      const commandList = readFileSync("node/internal/cli/run.go", "utf8")
        .split("const usageText = ")[1]
        .split("`")[1];
      const commands = Array.from(html.matchAll(/<code>diwan (\w+)<\/code>/g), (m) => m[1]);
      assert.doesNotMatch(html, /<code>appnode |aria-label="[^"]*appnode /);
      assert.equal(new Set(commands).size, 6);
      for (const command of commands) assert.ok(commandList.includes(command));
      assert.match(
        html,
        /class="github" href="https:\/\/github.com\/nasraldin\/diwan" aria-label="[^"]+"/,
      );
    },
  );
  test(locale + " benchmark values are available before animation", () => {
    const html = read(urlFor("benchmarks"));
    const values = Array.from(html.matchAll(/data-count="([\d.]+)">([^<]+)/g), (m) => {
      assert.equal(m[1], m[2]);
      return Number(m[1]);
    });
    assert.equal(values.length, 39);
    assert.deepEqual(values.slice(0, 9), [3, 200, 5, 2.6, 2.2, 3.2, 1.3, 18.8, 19.3]);
    assert.equal((html.match(/class="track"/g) ?? []).length, 36);
  });
  test(locale + " changelog keeps the release-notes route and current menu state", () => {
    const label = rtl ? "سجل التغييرات" : "Changelog";
    const url = urlFor("release-notes");
    const menu = (file) => read(file).match(/<nav id="nav">(.*?)<\/nav>/s)[1];
    assert.ok(menu(url).includes(`href="${url}" aria-current="page">${label}</a>`));
    assert.ok(menu(urlFor("index")).includes(`href="${url}">${label}</a>`));
    assert.doesNotMatch(menu(urlFor("index")), /aria-current/);
  });
  test(locale + " downloads link all desktop installers and checksums", () => {
    const html = read(urlFor("downloads"));
    const logos = [...html.split("<main")[1].matchAll(/class="platformLogo" src="([^"]+)"/g)].map(
      (match) => match[1],
    );
    assert.deepEqual(logos, [
      "apple.svg",
      "windows.svg",
      "linux.png",
      "app-store.png",
      "google-play.svg",
    ]);
    const files = Array.from(
      html.matchAll(
        /href="https:\/\/github.com\/nasraldin\/diwan\/releases\/download\/v([^/]+)\/([^"]+)"/g,
      ),
      ([, version, file]) => file.replace("diwan-" + version + "-", ""),
    );
    assert.deepEqual(
      files.sort(),
      [
        "SHA256SUMS.txt",
        "macos-arm64.dmg",
        "windows-arm64-setup.exe",
        "windows-x64-setup.exe",
        "linux-amd64.deb",
        "linux-arm64.deb",
        "linux-arm64.AppImage",
        "linux-x86_64.AppImage",
      ].sort(),
    );
    assert.ok(read(urlFor("index")).includes('href="' + urlFor("downloads") + '"'));
  });
  test(locale + " Downloads keeps a direct link and three platform destinations", () => {
    const picker = read(urlFor("index")).match(/<div class="downloadNav">.*?<\/div><\/div>/s)[0];
    assert.ok(picker.startsWith('<div class="downloadNav"><a href="' + urlFor("downloads") + '"'));
    for (const [os, count] of Object.entries({
      desktop: 7,
      ios: 0,
      android: 0,
    })) {
      const url = urlFor(os);
      assert.ok(picker.includes('href="' + url + '"'));
      const page = read(url);
      assert.ok(page.includes('href="' + url + '" aria-current="page"'));
      assert.equal((page.match(/class="package"/g) ?? []).length, count);
      if (!count) assert.doesNotMatch(page, /releases\/download|apps\.apple|play\.google/);
    }
    assert.equal(picker.match(/<a /g).length, 4);
    const desktop = read(urlFor("desktop"));
    for (const [name, count] of Object.entries({ macos: 1, windows: 2, linux: 4 })) {
      assert.ok(desktop.includes('href="' + urlFor("desktop") + "#" + name + '"'));
      const section = desktop.split('<section id="' + name + '"')[1].split("</section>")[0];
      assert.equal(section.match(/class="package"/g).length, count);
      assert.ok(section.includes("install-" + name + ".md"));
    }
  });
  test(locale + " Enterprise contact uses a local email draft and an accessible fallback", () => {
    const route = urlFor("contact-sales");
    const label = rtl ? "تواصل معنا" : "Talk to us";
    for (const origin of ["use-cases/security", "editions"]) {
      const main = read(urlFor(origin)).split("<main")[1].split("</main>")[0];
      assert.ok(main.includes('href="' + route + '"'));
      assert.ok(main.includes(label));
    }
    const html = read(route).split("<main")[1].split("</main>")[0];
    assert.ok(html.includes('<h2 id="salesTitle">' + label + "</h2>"));
    assert.ok(html.includes('href="mailto:ns@nasraldin.com"'));
    assert.equal(html.split("data-character=").length - 1, 4);
    for (const field of ["given-name", "family-name", "organization", "email"]) {
      assert.ok(html.includes('autocomplete="' + field + '"'));
    }
    assert.match(html, /<input type="email"[^>]+required>/);
    assert.ok(html.includes("<select required>"));
    assert.ok(html.includes(rtl ? "أفضّل عدم الإفصاح" : "Prefer not to say"));
    assert.doesNotMatch(html, / action=|<input[^>]* value=/);
  });
  test(locale + " About explains the name, desktop beta and team plans", () => {
    const page = read(urlFor("about"));
    const story = page.split("<main")[1].split("</main>")[0];
    assert.match(story, rtl ? /لماذا اخترنا اسم ديوان/ : /Why the name Diwan/);
    assert.match(story, rtl ? /سطح المكتب التجريبي/ : /desktop beta/);
    assert.match(story, rtl ? /نخطّط لإتاحة التعاون/ : /plan is to include collaboration/);
    assert.equal(story.split("data-character=").length - 1, 5);
    for (const file of ["privacy", "editions", "downloads"]) {
      assert.ok(story.includes('href="' + urlFor(file) + '"'));
    }
  });
  test(locale + " terms cover provider responsibilities in native disclosures", () => {
    const html = read(urlFor("terms")).split("<main")[1].split("</main>")[0];
    assert.equal(html.match(/<details>/g)?.length, 10);
    assert.equal(html.match(/<summary>/g)?.length, 10);
    assert.match(html, rtl ? /مزوّدو النماذج/ : /model providers/);
    assert.match(html, rtl ? /رسوم المزوّد/ : /Provider fees/);
    assert.ok(html.includes('href="' + urlFor("privacy") + '"'));
    assert.ok(html.includes("/blob/main/LICENSE"));
    assert.ok(html.includes('type="search"'));
    assert.ok(html.includes('id="termsTools" hidden'));
  });
  test(locale + " privacy explains four data flows and leads to Downloads", () => {
    const story = read(urlFor("privacy"));
    assert.equal(story.match(/class="storyRow"/g).length, 4);
    assert.ok(story.includes('src="privacy.svg"'));
    const cta = read(urlFor("privacy")).match(/<section class="privacyCta">.*?<\/section>/s)[0];
    assert.ok(cta.includes('href="' + urlFor("downloads") + '"'));
  });
  test(locale + " mobile cards are visible without store links", () => {
    const html = read(urlFor("downloads"));
    const cards = [...html.matchAll(/<section class="platform planned">(.*?)<\/section>/gs)];
    assert.equal(cards.length, 2);
    assert.match(cards[0][1], /iOS/);
    assert.match(cards[1][1], /Android/);
    for (const card of cards) assert.doesNotMatch(card[1], /<a |<button/);
  });
  test(locale + " notes list the current download first and link each release", () => {
    const html = read(urlFor("release-notes"));
    const tags = Array.from(html.matchAll(/<article id="([^"]+)"/g), (m) => m[1]);
    assert.ok(tags.length >= 2);
    assert.ok(read(urlFor("downloads")).includes("/releases/download/" + tags[0] + "/"));
    for (const tag of tags) {
      assert.ok(html.includes('href="' + urlFor("release-notes") + "#" + tag + '"'));
      assert.ok(html.includes("/releases/tag/" + tag));
    }
  });
  test(locale + " hero leads straight to Meet Diwan and screenshots stay on Desktop", () => {
    const home = read(urlFor("index"));
    const hero = home.split('<section class="hero">')[1].split("</section>")[0];
    assert.doesNotMatch(hero, /<p>/);
    assert.match(hero, /<\/h1>\s*<div class="actions">/);
    const lead = home.split('id="meetTitle"')[1].split("</p>")[0];
    assert.match(lead, /Claude Code.*Codex/);
    assert.ok(home.includes(`href="${urlFor("index")}#meet"`));
    assert.match(home, /<\/section>\s*<section id="meet"/);
    assert.doesNotMatch(home, /\.jpg|<dialog|id="rotation"/);
    const desktop = read(urlFor("desktop"));
    const sources = Array.from(desktop.matchAll(/class="appShot" src="([^"]+)"/g), (m) => m[1]);
    assert.equal(new Set(sources).size, 3);
    for (const src of sources) {
      assert.equal(src.endsWith("-arabic.jpg"), rtl);
      assert.deepEqual(
        readFileSync(join(output, src)),
        readFileSync(join("docs/user-guide/images", src)),
      );
    }
  });
}

test("hero waves animate only when motion is allowed", () => {
  assert.doesNotMatch(read("waves.svg"), /animation|@keyframes/);
  assert.match(
    read("style.css"),
    /@media \(prefers-reduced-motion: no-preference\)\s*\{\s*\.art\s*\{\s*--waves: url\(waves-motion\.svg\)/,
  );
  const groups = [...read("waves-motion.svg").matchAll(/<g [^>]*>(.*?)<\/g>/gs)];
  assert.equal(groups.length, 2);
  for (const group of groups) {
    const offsets = Array.from(group[1].matchAll(/animation-delay:([-\d.]+)s/g), (m) => m[1]);
    assert.equal(new Set(offsets).size, 64);
  }
});

test("both hero waves fade out before they overlap", () => {
  for (const file of ["waves.svg", "waves-motion.svg"]) {
    const svg = read(file);
    assert.match(svg, /translate\(1440 45\) scale\(-1 1\)/);
    for (const id of ["violet", "coral"]) {
      assert.ok(svg.includes(`stroke="url(#${id})"`));
      const gradient = svg.split(`<linearGradient id="${id}"`)[1].split("</linearGradient>")[0];
      assert.match(gradient, /gradientUnits="userSpaceOnUse" x1="390" x2="720"/);
      assert.match(gradient, /<stop offset="1" [^>]*stop-opacity="0"/);
    }
  }
});

test("the supervision lab ships intact and uses only local examples", () => {
  const lab = read("supervision.html");
  assert.equal(lab, readFileSync("docs/diwan/visuals/lab.html", "utf8"));
  for (const id of ["mission", "routing", "budget", "dashboard"]) {
    assert.ok(lab.includes(`<section id="${id}">`));
  }
  assert.doesNotMatch(lab, /<script[^>]*src=|https?:\/\/|fetch\(|localStorage|sessionStorage/i);
});

test("the security examples ship intact without network or device access", () => {
  const lab = read("security-lab.html");
  assert.equal(lab, readFileSync("docs/diwan/visuals/security.html", "utf8"));
  for (const id of ["sharing", "permissions", "isolation"]) {
    assert.ok(lab.includes(`<section id="${id}">`));
  }
  assert.doesNotMatch(
    lab,
    /<script[^>]*src=|https?:\/\/|fetch\(|localStorage|showDirectoryPicker/i,
  );
});

test("resource examples ship intact with local simulation only", () => {
  const lab = read("resource-lab.html");
  assert.equal(lab, readFileSync("docs/diwan/visuals/resources.html", "utf8"));
  for (const id of ["profiles", "fit", "grant", "room", "move", "reset"]) {
    assert.ok(lab.includes(`id="${id}"`));
  }
  assert.doesNotMatch(
    lab,
    /<script[^>]*src=|https?:\/\/|fetch\(|localStorage|showDirectoryPicker/i,
  );
});

test("storage lab ships intact with four offline simulations", () => {
  const lab = read("storage-lab.html");
  assert.equal(lab, readFileSync("docs/diwan/visuals/storage.html", "utf8"));
  for (const id of ["volume", "context", "cleanup", "history"]) {
    assert.ok(lab.includes(`<section id="${id}">`));
  }
  assert.doesNotMatch(
    lab,
    /<script[^>]*src=|https?:\/\/|fetch\(|localStorage|showDirectoryPicker/i,
  );
});

test("AI lab ships intact with three offline simulations", () => {
  const lab = read("ai-lab.html");
  assert.equal(lab, readFileSync("docs/diwan/visuals/ai.html", "utf8"));
  for (const id of ["routing", "cost", "capacity"]) {
    assert.ok(lab.includes(`<section id="${id}">`));
  }
  assert.doesNotMatch(
    lab,
    /<script[^>]*src=|https?:\/\/|fetch\(|localStorage|showDirectoryPicker/i,
  );
});

test("Extension lab ships intact with four offline simulations", () => {
  const lab = read("extensions-lab.html");
  assert.equal(lab, readFileSync("docs/diwan/visuals/extensions.html", "utf8"));
  for (const id of ["tools", "memory", "permissions", "market"]) {
    assert.ok(lab.includes(`<section id="${id}">`));
  }
  assert.doesNotMatch(
    lab,
    /<script[^>]*src=|https?:\/\/|fetch\(|localStorage|showDirectoryPicker/i,
  );
});

test("Network lab ships intact with four offline simulations", () => {
  const lab = read("network-lab.html");
  assert.equal(lab, readFileSync("docs/diwan/visuals/network.html", "utf8"));
  for (const id of ["heartbeat", "traffic", "profiles", "recovery"]) {
    assert.ok(lab.includes(`<section id="${id}">`));
  }
  assert.doesNotMatch(
    lab,
    /<script[^>]*src=|https?:\/\/|fetch\(|localStorage|showDirectoryPicker/i,
  );
});

test("Reliability lab ships intact with six offline simulations", () => {
  const lab = read("reliability-lab.html");
  assert.equal(lab, readFileSync("docs/diwan/visuals/reliability.html", "utf8"));
  for (const id of ["memory", "profiles", "storage", "recovery", "bundle", "slo"]) {
    assert.ok(lab.includes(`<section id="${id}">`));
  }
  assert.doesNotMatch(
    lab,
    /<script[^>]*src=|https?:\/\/|fetch\(|localStorage|showDirectoryPicker/i,
  );
});

test("Distribution lab ships intact with three offline simulations", () => {
  const lab = read("distribution-lab.html");
  assert.equal(lab, readFileSync("docs/diwan/visuals/distribution.html", "utf8"));
  for (const id of ["install", "delta", "rollback"]) {
    assert.ok(lab.includes(`<section id="${id}">`));
  }
  assert.doesNotMatch(
    lab,
    /<script[^>]*src=|https?:\/\/|fetch\(|localStorage|showDirectoryPicker/i,
  );
});

test("Recovery lab ships intact with six offline simulations", () => {
  const lab = read("recovery-lab.html");
  assert.equal(lab, readFileSync("docs/diwan/visuals/recovery.html", "utf8"));
  for (const id of ["space", "timeline", "profiles", "scheduler", "center", "drill"]) {
    assert.ok(lab.includes(`<section id="${id}">`));
  }
  assert.doesNotMatch(
    lab,
    /<script[^>]*src=|https?:\/\/|fetch\(|localStorage|showDirectoryPicker/i,
  );
});

test("Identity lab ships intact with four offline simulations", () => {
  const lab = read("identity-lab.html");
  assert.equal(lab, readFileSync("docs/diwan/visuals/identity.html", "utf8"));
  for (const id of ["switcher", "sharing", "permissions", "offboarding"]) {
    assert.ok(lab.includes(`<section id="${id}">`));
  }
  assert.doesNotMatch(
    lab,
    /<script[^>]*src=|https?:\/\/|fetch\(|localStorage|showDirectoryPicker/i,
  );
});

test("Workspace lab ships intact with six offline simulations", () => {
  const lab = read("workspace-lab.html");
  assert.equal(lab, readFileSync("docs/diwan/visuals/workspace.html", "utf8"));
  for (const id of ["switcher", "designer", "builder", "tokens", "updates", "routing"]) {
    assert.ok(lab.includes(`<section id="${id}">`));
  }
  assert.doesNotMatch(
    lab,
    /<script[^>]*src=|https?:\/\/|fetch\(|localStorage|showDirectoryPicker/i,
  );
});

test("Session lab ships intact with eight offline simulations", () => {
  const lab = read("sessions-lab.html");
  assert.equal(lab, readFileSync("docs/diwan/visuals/sessions.html", "utf8"));
  for (const id of [
    "mission",
    "context",
    "streams",
    "control",
    "storage",
    "center",
    "profiles",
    "recovery",
  ]) {
    assert.ok(lab.includes(`<section id="${id}">`));
  }
  assert.doesNotMatch(
    lab,
    /<script[^>]*src=|https?:\/\/|fetch\(|localStorage|showDirectoryPicker/i,
  );
});

test("Project lab ships intact with seven offline simulations", () => {
  const lab = read("projects-lab.html");
  assert.equal(lab, readFileSync("docs/diwan/visuals/projects.html", "utf8"));
  for (const id of ["task", "board", "conflict", "queue", "storage", "profiles", "solutions"]) {
    assert.ok(lab.includes(`<section id="${id}">`));
  }
  assert.doesNotMatch(
    lab,
    /<script[^>]*src=|https?:\/\/|fetch\(|localStorage|showDirectoryPicker/i,
  );
});

test("Environment lab ships intact with seven offline simulations", () => {
  const lab = read("environments-lab.html");
  assert.equal(lab, readFileSync("docs/diwan/visuals/environments.html", "utf8"));
  for (const id of [
    "boundary",
    "placement",
    "disk",
    "capacity",
    "profiles",
    "recovery",
    "cleanup",
  ]) {
    assert.ok(lab.includes(`<section id="${id}">`));
  }
  assert.doesNotMatch(
    lab,
    /<script[^>]*src=|https?:\/\/|fetch\(|localStorage|showDirectoryPicker/i,
  );
});

test("Quality lab ships intact with five offline simulations", () => {
  const lab = read("quality-lab.html");
  assert.equal(lab, readFileSync("docs/diwan/visuals/quality.html", "utf8"));
  for (const id of ["gates", "selection", "mutation", "profiles", "center"]) {
    assert.ok(lab.includes(`<section id="${id}">`));
  }
  assert.doesNotMatch(
    lab,
    /<script[^>]*src=|https?:\/\/|fetch\(|localStorage|showDirectoryPicker/i,
  );
});

test("Delivery lab ships intact with four offline simulations", () => {
  const lab = read("devops-lab.html");
  assert.equal(lab, readFileSync("docs/diwan/visuals/devops.html", "utf8"));
  for (const id of ["canary", "recovery", "profiles", "center"]) {
    assert.ok(lab.includes(`<section id="${id}">`));
  }
  assert.doesNotMatch(
    lab,
    /<script[^>]*src=|https?:\/\/|fetch\(|localStorage|showDirectoryPicker/i,
  );
});

test("Infrastructure lab ships intact with seven offline simulations", () => {
  const lab = read("infrastructure-lab.html");
  assert.equal(lab, readFileSync("docs/diwan/visuals/infrastructure.html", "utf8"));
  for (const id of ["center", "cluster", "impact", "disk", "slo", "capacity", "operations"]) {
    assert.ok(lab.includes(`<section id="${id}">`));
  }
  assert.doesNotMatch(
    lab,
    /<script[^>]*src=|https?:\/\/|fetch\(|localStorage|showDirectoryPicker/i,
  );
});

test("Interaction lab ships intact with nine offline simulations", () => {
  const lab = read("interaction-lab.html");
  assert.equal(lab, readFileSync("docs/diwan/visuals/interaction.html", "utf8"));
  for (const id of [
    "inspector",
    "pixels",
    "proof",
    "journal",
    "grants",
    "takeover",
    "healing",
    "matrix",
    "center",
  ]) {
    assert.ok(lab.includes(`<section id="${id}">`));
  }
  assert.doesNotMatch(
    lab,
    /<script[^>]*src=|https?:\/\/|fetch\(|localStorage|showDirectoryPicker/i,
  );
});

test("Workflow lab ships intact with seven offline simulations", () => {
  const lab = read("workflow-lab.html");
  assert.equal(lab, readFileSync("docs/diwan/visuals/workflow.html", "utf8"));
  for (const id of [
    "builder",
    "schedule",
    "invoice",
    "retry",
    "approval",
    "center",
    "evaluation",
  ]) {
    assert.ok(lab.includes(`<section id="${id}">`));
  }
  assert.doesNotMatch(
    lab,
    /<script[^>]*src=|https?:\/\/|fetch\(|localStorage|showDirectoryPicker/i,
  );
});

test("Review lab ships intact, bilingual and offline", () => {
  const lab = read("reviews-lab.html");
  assert.equal(lab, readFileSync("docs/diwan/visuals/reviews.html", "utf8"));
  for (const id of ["P01", "P11", "P22", "P40", "P42", "P58"]) {
    assert.ok(lab.includes(id));
  }
  assert.ok(lab.includes("ستة قرارات تحت الضغط"));
  assert.doesNotMatch(lab, /<script[^>]*src=|https?:\/\/|fetch\(|localStorage/i);
});
