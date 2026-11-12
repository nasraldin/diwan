/**
 * Text that comes from an agent or its tools (commands, summaries, paths, questions, error
 * messages) is untrusted: it must show what really happened and nothing else (docs/14 §2). These
 * helpers make it safe to show, and keep what they replace visible as `\ufffd` (U+FFFD) or a Control
 * Picture, so the owner can see an attempt was made.
 */

/** The most combining marks kept on one character; Arabic needs at most three (shadda, haraka, …). */
const MAX_MARKS = 4;
/** A combining mark: counted against {@link MAX_MARKS}. */
const MARK = /\p{M}/u;
/**
 * Characters that are not a visible base of their own: grapheme extenders (zero-width non-joiner,
 * tag characters), default-ignorable and format characters (zero-width space and joiner, word
 * joiner, byte order mark, soft hyphen, Mongolian vowel separator, bidi marks…) and the emoji
 * skin-tone modifiers. They neither count nor end a run of marks, so they cannot be slipped
 * between marks to get past the cap; only a visible base character starts a new count.
 */
const JOINING =
  /^(?:\p{Grapheme_Extend}|\p{Default_Ignorable_Code_Point}|\p{Cf}|\p{Emoji_Modifier})$/u;

/**
 * Text with at most {@link MAX_MARKS} combining marks on any one character, however they are
 * interleaved with joiners: stacked marks spill over nearby lines. The rest of a stack, joiners
 * included, becomes one `\ufffd` (U+FFFD).
 */
function capMarks(text: string): string {
  let out = "";
  let marks = 0;
  let cut = false;
  for (const char of text) {
    if (MARK.test(char)) {
      marks += 1;
      if (marks > MAX_MARKS) {
        if (!cut) out += "\ufffd";
        cut = true;
        continue;
      }
    } else if (JOINING.test(char)) {
      if (cut) continue;
    } else {
      marks = 0;
      cut = false;
    }
    out += char;
  }
  return out;
}

/**
 * Bidi embeddings, overrides and isolates (LRE, RLE, PDF, LRO, RLO, LRI, RLI, FSI, PDI). They
 * reorder the characters that follow, even inside a `<bdi>`, so `notes\u202etxt.exe` reads as
 * `notesexe.txt`. The bidi *marks* (LRM, RLM, ALM) only place neutral characters and correct
 * Arabic needs them, so the page keeps those. What remains: inside its own `<bdi>`, agent text can
 * still use them to reverse a run of digits and neutrals (`x RLM 1 2 3 RLM` shows `3 2 1`); it
 * cannot reorder letters.
 */
const BIDI_FORMATTING = /[\u202a-\u202e\u2066-\u2069]/g;

/** Agent text for the page (React renders it as text, never markup): no reordering, no zalgo. */
export function displayText(text: string): string {
  return capMarks(text).replace(BIDI_FORMATTING, "\ufffd");
}

/**
 * Code points xterm.js would act on instead of printing, or that hide or reorder text: C0 controls,
 * DEL, C1 controls (xterm.js reads U+009B as CSI and U+009D as OSC), the Unicode line and paragraph
 * separators, all bidi controls, marks included (xterm.js has no bidi, so they are invisible there
 * and only good for spoofing; the terminal is always left to right), and characters that print
 * nothing: soft hyphen, Mongolian vowel separator, zero-width space and non-joiner, word joiner and
 * invisible operators, the byte order mark and tag characters. The zero-width joiner stays: emoji
 * need it.
 */
const UNSAFE =
  // eslint-disable-next-line no-control-regex -- matching control characters is the point.
  /[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u180e\u200b\u200c\u200e\u200f\u2028\u2029\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff\u{e0000}-\u{e007f}]/gu;

/**
 * Agent text made inert for the run's terminal: it cannot move the cursor, erase or overwrite
 * lines, start a new line, change styles, set the title, make links or reach the clipboard, and
 * cannot hide or reorder characters. A C0 control becomes its Control Picture (`␛`, `␍`, `␊`, `␇`,
 * `␈`, `␀`), DEL `␡`, a tab a space, anything else from {@link UNSAFE} `\ufffd`, and marks past
 * {@link MAX_MARKS} on one character `\ufffd`.
 */
export function inertText(text: string): string {
  return capMarks(text).replace(UNSAFE, (char) => {
    const code = char.codePointAt(0) ?? 0;
    if (code === 0x09) return " ";
    if (code < 0x20) return String.fromCodePoint(0x2400 + code);
    if (code === 0x7f) return "\u2421";
    return "\ufffd";
  });
}

/** Characters the terminal draws two cells wide: emoji and East Asian wide or full-width forms. */
const WIDE =
  /[\p{Emoji_Presentation}\u1100-\u115f\u2e80-\u303e\u3041-\u33ff\u3400-\u4dbf\u4e00-\u9fff\ua000-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe4f\uff00-\uff60\uffe0-\uffe6\u{20000}-\u{3fffd}]/u;
/** Characters that take no cell of their own: combining marks and the zero-width joiner. */
const ZERO_WIDTH = /[\p{M}\u200d]/u;

/** How many terminal cells a character takes, as xterm.js counts them for these ranges. */
function cells(char: string): number {
  if (ZERO_WIDTH.test(char)) return 0;
  return WIDE.test(char) ? 2 : 1;
}

/**
 * Text cut to fit one terminal row of `columns` cells, ending in `…` when it was cut, so the owner
 * can see there is more (the Timeline has all of it). The terminal also has auto-wrap off, so even
 * a miscounted character can never push text onto a row of its own.
 */
export function fitRow(text: string, columns: number): string {
  let width = 0;
  let cut = -1;
  let index = 0;
  for (const char of text) {
    width += cells(char);
    if (cut === -1 && width > columns - 1) cut = index;
    if (width > columns) return `${text.slice(0, cut)}…`;
    index += char.length;
  }
  return text;
}
