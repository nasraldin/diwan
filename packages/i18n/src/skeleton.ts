/**
 * Folding for the protected-label checks (docs/21 §9): two safety labels must never *look*
 * the same, and a safety label must never *look* empty.
 *
 * This is a bounded, documented subset of the Unicode confusable skeleton (UTS #39), written
 * out here because the full confusables data is not available without a new dependency. It
 * covers what can make two labels of a built-in or pack language look alike: compatibility
 * forms (NFKC), case, combining marks, invisible characters and fillers, Latin/Cyrillic/Greek
 * homoglyphs, look-alike digits and letter pairs, and the Arabic-script letter variants.
 * Folding too much only makes the check stricter (a false duplicate), never weaker.
 */

/**
 * Characters that take no room and show nothing: controls, format characters (bidi marks and
 * isolates, ZWJ, ZWNJ), unassigned and private-use code points, every combining mark (Khmer
 * inherent vowels, the combining grapheme joiner, variation selectors), and the Hangul
 * fillers, Mongolian vowel separator and braille blank, which Unicode calls letters or
 * symbols. The one definition behind empty text, lengths and label skeletons.
 */
const INVISIBLE = /[\p{Cc}\p{Cf}\p{Cs}\p{Co}\p{Cn}\p{M}\u115F\u1160\u180E\u2800\u3164\uFFA0]/gu;
/** Spaces: they take room but show nothing. */
const SPACE = /[\s\p{Z}]/gu;

/** Whether the text shows at least one character: a letter, digit, punctuation or symbol. */
export function hasVisibleText(text: string): boolean {
  return /[\p{L}\p{N}\p{P}\p{S}]/u.test(
    text.normalize("NFKD").replace(INVISIBLE, "").replace(SPACE, ""),
  );
}

/** Characters a reader sees, spaces included and invisible characters not, in code points. */
export function visibleLength(text: string): number {
  const shown = text.replace(INVISIBLE, "");
  // Code points, not UTF-16 units: a surrogate pair is one character.
  return shown.length - (shown.match(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g)?.length ?? 0);
}

/**
 * Capitals that look like a Latin capital or another letter (Unicode confusables), folded
 * before case so that lower-casing can't turn them into a letter that looks different
 * (Greek Η → η, but it reads as H).
 */
const CAPITALS: Readonly<Record<string, string>> = {
  // Latin
  I: "l",
  // Greek
  Α: "A",
  Β: "B",
  Ε: "E",
  Ζ: "Z",
  Η: "H",
  Ι: "l",
  Κ: "K",
  Μ: "M",
  Ν: "N",
  Ο: "O",
  Ρ: "P",
  Τ: "T",
  Υ: "Y",
  Χ: "X",
  // Cyrillic
  А: "A",
  В: "B",
  Е: "E",
  Ѕ: "S",
  І: "l",
  Ї: "l",
  Ј: "J",
  К: "K",
  М: "M",
  Н: "H",
  О: "O",
  Р: "P",
  С: "C",
  Т: "T",
  У: "Y",
  Ү: "Y",
  Х: "X",
  Ԛ: "Q",
  Ԝ: "W",
  Ӏ: "l",
};

/** Look-alikes folded to one Latin letter or digit after lower-casing. */
const HOMOGLYPHS: Readonly<Record<string, string>> = {
  // Cyrillic
  а: "a",
  в: "b",
  е: "e",
  ё: "e",
  к: "k",
  м: "m",
  н: "h",
  о: "o",
  р: "p",
  с: "c",
  т: "t",
  у: "y",
  х: "x",
  ѕ: "s",
  і: "l",
  ї: "l",
  ј: "j",
  ԁ: "d",
  ԛ: "q",
  ԝ: "w",
  һ: "h",
  ӏ: "l",
  // Greek
  α: "a",
  β: "b",
  γ: "y",
  ε: "e",
  η: "n",
  ι: "l",
  κ: "k",
  ν: "v",
  ο: "o",
  ρ: "p",
  τ: "t",
  υ: "u",
  χ: "x",
  ω: "w",
  // Latin and digits
  i: "l",
  ı: "l",
  "1": "l",
  "|": "l",
  "0": "o",
  ɡ: "g",
  ɑ: "a",
  ʏ: "y",
  // Arabic script: letter variants, Persian and Urdu forms, Arabic-Indic and Persian digits
  ى: "ي",
  ی: "ي",
  ې: "ي",
  ے: "ي",
  ة: "ه",
  ۀ: "ه",
  ہ: "ه",
  ھ: "ه",
  ک: "ك",
  ڪ: "ك",
  ٱ: "ا",
  "٠": "o",
  "١": "l",
  "٢": "2",
  "٣": "3",
  "٤": "4",
  "٥": "5",
  "٦": "6",
  "٧": "7",
  "٨": "8",
  "٩": "9",
  "۰": "o",
  "۱": "l",
  "۲": "2",
  "۳": "3",
  "۴": "4",
  "۵": "5",
  "۶": "6",
  "۷": "7",
  "۸": "8",
  "۹": "9",
};

/** Letter pairs that read as one letter at UI sizes (UTS #39: `rn` → `m`, `vv` → `w`). */
const PAIRS: readonly (readonly [RegExp, string])[] = [
  [/rn/g, "m"],
  [/vv/g, "w"],
  [/cl/g, "d"],
];

/**
 * The skeleton of a label: equal skeletons mean the labels can look the same. Spacing,
 * case, marks (so hamza and madda forms of alef fold to alef), tatweel and invisible
 * characters do not count.
 */
export function labelSkeleton(text: string, tag: string): string {
  const base = text
    .normalize("NFKC")
    .normalize("NFKD")
    .replace(INVISIBLE, "")
    .replace(SPACE, "")
    .replaceAll("\u0640", "");
  let folded = "";
  for (const char of base) folded += CAPITALS[char] ?? char;
  folded = folded.toLocaleLowerCase(tag);
  let mapped = "";
  for (const char of folded) mapped += HOMOGLYPHS[char] ?? char;
  for (const [pattern, replacement] of PAIRS) mapped = mapped.replace(pattern, replacement);
  return mapped.normalize("NFC");
}
