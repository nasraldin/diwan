/** What a secret value is replaced with in logs and events. */
export const REDACTED = "[redacted]";

/** Values shorter than this are not treated as secrets: redacting them would mangle normal text. */
const MIN_SECRET_LENGTH = 8;

/**
 * Removes known secret values (the provider keys injected into a run) from text before it is
 * written to a log or sent as an event (docs/14 §2: “log redaction of known secret values”).
 */
export class Redactor {
  private readonly secrets: string[];

  constructor(secrets: Iterable<string>) {
    // Longest first, so a secret that contains another is replaced whole.
    this.secrets = [...new Set(secrets)]
      .filter((secret) => secret.length >= MIN_SECRET_LENGTH)
      .sort((a, b) => b.length - a.length);
  }

  text(value: string): string {
    let result = value;
    for (const secret of this.secrets) result = result.replaceAll(secret, REDACTED);
    return result;
  }

  /** Every string inside a JSON-like value, redacted. */
  value<T>(value: T): T {
    if (this.secrets.length === 0) return value;
    if (typeof value === "string") return this.text(value) as T;
    if (Array.isArray(value)) return value.map((item: unknown) => this.value(item)) as T;
    if (value !== null && typeof value === "object") {
      return Object.fromEntries(
        Object.entries(value).map(([key, item]) => [key, this.value(item)]),
      ) as T;
    }
    return value;
  }
}
