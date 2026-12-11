import { existsSync, readFileSync } from "node:fs";
import { join, posix } from "node:path";

/** Markdown `[text](url)` at `i`, or null. */
function takeMarkdownLink(title, i) {
  if (title[i] !== "[") return null;
  const close = title.indexOf("]", i + 1);
  if (close === -1 || title[close + 1] !== "(") return null;
  const end = title.indexOf(")", close + 2);
  if (end === -1) return null;
  return { text: title.slice(i + 1, close), next: end + 1 };
}

/** HTML tag at `i` (same line), or null. */
function takeHtmlTag(title, i) {
  if (title[i] !== "<") return null;
  const gt = title.indexOf(">", i + 1);
  if (gt === -1 || title.slice(i + 1, gt).includes("\n")) return null;
  return { next: gt + 1 };
}

/** Drop Markdown links and HTML tags from a heading title (no nested-quantifier regex). */
function stripHeadingMarkup(title) {
  let out = "";
  let i = 0;
  while (i < title.length) {
    const link = takeMarkdownLink(title, i);
    if (link !== null) {
      out += link.text;
      i = link.next;
      continue;
    }
    const tag = takeHtmlTag(title, i);
    if (tag !== null) {
      i = tag.next;
      continue;
    }
    out += title[i];
    i += 1;
  }
  return out;
}

/** GitHub heading slug base for one Markdown line, or null if it is not a heading. */
function headingSlugBase(line) {
  let level = 0;
  while (level < 6 && line[level] === "#") level += 1;
  if (level === 0 || level >= line.length) return null;
  const afterHash = line[level];
  if (afterHash !== " " && afterHash !== "\t") return null;
  let title = line.slice(level).trim();
  while (title.endsWith("#")) title = title.slice(0, -1).trimEnd();
  return stripHeadingMarkup(title)
    .toLowerCase()
    .replaceAll(/[^\p{L}\p{N}\p{M}\p{Pc} -]/gu, "")
    .replaceAll(" ", "-");
}

/** First unused GitHub-style slug for `base` in `found`. */
function uniqueSlug(found, base) {
  let slug = base;
  let suffix = 0;
  while (found.has(slug)) {
    suffix += 1;
    slug = `${base}-${suffix}`;
  }
  return slug;
}

/** Lines outside fenced code blocks, with their Markdown line numbers. */
function* markdownLines(text) {
  let fence = null;
  for (const [index, line] of text.split("\n").entries()) {
    const marker = /^\s*(`{3,}|~{3,})/.exec(line);
    if (marker !== null) {
      if (fence === null) fence = marker[1][0];
      else if (marker[1][0] === fence) fence = null;
    } else if (fence === null) {
      yield { line, number: index + 1 };
    }
  }
}

function headingsIn(text) {
  const found = new Set();
  for (const { line } of markdownLines(text)) {
    const base = headingSlugBase(line);
    if (base !== null) found.add(uniqueSlug(found, base));
  }
  for (const [, id] of text.matchAll(/<a\s+(?:id|name)="([^"]+)"/g)) found.add(id);
  return found;
}

/** Validate local Markdown links against the repository files and their GitHub-style anchors. */
export function checkMarkdownLinks(root, markdown, report) {
  const read = (path) => readFileSync(join(root, path), "utf8");
  const anchorCache = new Map();
  const anchors = (path) => {
    if (!anchorCache.has(path)) anchorCache.set(path, headingsIn(read(path)));
    return anchorCache.get(path);
  };

  for (const path of markdown) {
    for (const { line, number } of markdownLines(read(path))) {
      const outsideInlineCode = line.replace(/`[^`]*`/g, "");
      for (const [, raw] of outsideInlineCode.matchAll(
        /\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g,
      )) {
        if (/^[a-z][a-z0-9+.-]*:/i.test(raw)) continue;
        const [file, fragment] = raw.split("#");
        let target;
        let heading;
        try {
          target = decodeURIComponent(file.split("?")[0]);
          heading = fragment === undefined ? "" : decodeURIComponent(fragment).toLowerCase();
        } catch {
          report(`${path}:${number}`, "malformed escape in Markdown link");
          continue;
        }
        let resolved;
        if (target.length === 0) resolved = path;
        else if (target.startsWith("/")) resolved = target.slice(1);
        else resolved = posix.normalize(posix.join(posix.dirname(path), target));
        if (!existsSync(join(root, resolved))) {
          report(`${path}:${number}`, `broken link ${raw}`);
        } else if (heading.length > 0 && /\.mdc?$/.test(resolved)) {
          if (!anchors(resolved).has(heading)) {
            report(`${path}:${number}`, `no heading for ${raw}`);
          }
        }
      }
    }
  }
}
