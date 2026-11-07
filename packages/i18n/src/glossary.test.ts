import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { type MessageKey, catalogs } from "./catalogs.js";

/** An English UI term and its Arabic, as docs/glossary.md writes them. */
interface Term {
  en: string;
  ar: string;
  line: number;
}

const clean = (cell: string): string => cell.replaceAll(/[*`]/g, "").trim();

/**
 * Reads every term from the glossary tables: the English and Arabic columns ("English",
 * "English (UI)", "Term (EN)" and "Arabic", "Arabic (UI)"), split on " / " where a cell holds
 * two terms, and the "*Term* (عربي)" pairs written inside other cells.
 */
function readGlossary(markdown: string): { terms: Term[]; tables: number } {
  const terms: Term[] = [];
  let tables = 0;
  let columns: { en: number; ar: number } | null = null;
  markdown.split("\n").forEach((raw, index) => {
    const line = index + 1;
    if (!raw.startsWith("|")) {
      columns = null;
      return;
    }
    const cells = raw
      .split("|")
      .slice(1, -1)
      .map((cell) => cell.trim());
    if (columns === null) {
      const en = cells.findIndex((cell) => /^(English|Term \(EN\))/.test(cell));
      const ar = cells.findIndex((cell) => cell.startsWith("Arabic"));
      columns = { en, ar };
      if (en >= 0 && ar >= 0) tables += 1;
      return;
    }
    if (cells.every((cell) => /^-+$/.test(cell))) return;
    for (const match of raw.matchAll(/\*([^*]+)\* \(([^)]+)\)/g)) {
      terms.push({ en: clean(match[1] ?? ""), ar: clean(match[2] ?? ""), line });
    }
    if (columns.en < 0 || columns.ar < 0) return;
    // "Change request (PR / MR)": the bracket names the host's own term, not a UI label.
    const enCell = clean(cells[columns.en] ?? "").replace(/\s*\([^)]*\)/g, "");
    const arCell = clean(cells[columns.ar] ?? "");
    const en = enCell.split(" / ");
    const ar = arCell.split(" / ");
    expect(ar.length, `glossary.md:${String(line)} pairs English and Arabic terms one to one`).toBe(
      en.length,
    );
    en.forEach((term, i) => terms.push({ en: term, ar: ar[i] ?? "", line }));
  });
  return { terms, tables };
}

const { terms: glossary, tables } = readGlossary(
  readFileSync(new URL("../../../docs/glossary.md", import.meta.url), "utf8"),
);
const keys = Object.keys(catalogs.en) as MessageKey[];

describe("docs/glossary.md", () => {
  it("is read: every table is found", () => {
    // Structure, agents, control, statuses, navigation, severities and guided flows.
    expect(tables).toBe(7);
    expect(glossary.length).toBeGreaterThan(0);
  });

  it.each(glossary.map((term) => [`${term.en} · ${term.ar}`, term] as const))(
    "%s has a key with exactly these English and Arabic texts",
    (_label, term) => {
      const match = keys.find(
        (key) => catalogs.en[key] === term.en && catalogs.ar[key] === term.ar,
      );
      expect(match, `glossary.md:${String(term.line)}`).toBeDefined();
    },
  );

  it("every glossary.* key is a glossary term", () => {
    const pairs = new Set(glossary.map((term) => `${term.en}\u0000${term.ar}`));
    for (const key of keys.filter((k) => k.startsWith("glossary."))) {
      expect(pairs.has(`${catalogs.en[key]}\u0000${catalogs.ar[key]}`), key).toBe(true);
    }
  });
});
