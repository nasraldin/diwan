import context from "./context.json" with { type: "json" };

/**
 * What a translator, the text editor and the validator know about one message
 * (`context.json`, docs/21 §3). Every field is optional.
 */
export interface MessageContext {
  /** Where the message appears: screen id and component, such as `S03 · Approval card`. */
  readonly where?: readonly string[];
  /** A note for translators. */
  readonly note?: string;
  /** Characters that fit at the designed width; longer text is a warning (docs/21 §5). */
  readonly maxLength?: number;
  /** A safety label (docs/21 §9): never empty, never equal to another key in its `group`. */
  readonly protected?: boolean;
  /** The protected group, such as `approval`. Required when `protected` is true. */
  readonly group?: string;
  /** A sample value for every argument, for previews, length checks and the format fixture. */
  readonly args?: Readonly<Record<string, string | number>>;
  /**
   * Glossary keys whose English term appears in this message in another sense (the session
   * “locked”, not a locked policy), so the glossary check skips them here.
   */
  readonly unrelatedTerms?: readonly string[];
  /**
   * For a `glossary.*` key: other accepted forms of the term per language, such as an
   * Arabic broken plural («الأجهزة المتصلة» for «جهاز متصل»).
   */
  readonly forms?: Readonly<Record<string, readonly string[]>>;
}

/** Context for every message that has some, by key. */
export type CatalogContext = Readonly<Record<string, MessageContext>>;

/** The built-in context, `src/context.json` (also exported as `@diwan/i18n/context.json`). */
export const catalogContext: CatalogContext = context;
