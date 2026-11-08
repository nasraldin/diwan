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

/**
 * Every secret value this runner process has injected into a run. Anything that leaves the
 * process — messages to the server and the runner's own log — is scrubbed against it.
 */
export class SecretRegistry {
  private readonly values = new Set<string>();
  private redactor = new Redactor([]);

  add(value: string): void {
    if (this.values.has(value)) return;
    this.values.add(value);
    this.redactor = new Redactor(this.values);
  }

  text(value: string): string {
    return this.redactor.text(value);
  }
}

const LOG_METHODS = new Set(["trace", "debug", "info", "warn", "error", "fatal"]);

/** A log argument with every string scrubbed; errors become plain objects with scrubbed text. */
function scrub(value: unknown, redact: (text: string) => string, depth = 0): unknown {
  if (typeof value === "string") return redact(value);
  if (depth > 8 || value === null || typeof value !== "object") return value;
  if (value instanceof Error) {
    const code = (value as NodeJS.ErrnoException).code;
    return {
      type: value.name,
      message: redact(value.message),
      ...(value.stack === undefined ? {} : { stack: redact(value.stack) }),
      ...(code === undefined ? {} : { code }),
      ...(value.cause === undefined ? {} : { cause: scrub(value.cause, redact, depth + 1) }),
    };
  }
  if (Array.isArray(value)) return value.map((item: unknown) => scrub(item, redact, depth + 1));
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [key, scrub(item, redact, depth + 1)]),
  );
}

/**
 * The runner's logger, scrubbing every message, field and error (message, stack, cause) through
 * `redact` before pino sees it. Children are scrubbed too, so no call site can bypass it.
 */
export function redactingLogger<L extends object>(logger: L, redact: (text: string) => string): L {
  return new Proxy(logger, {
    get(target, property, receiver) {
      const value: unknown = Reflect.get(target, property, receiver);
      if (typeof value !== "function") return value;
      if (property === "child") {
        return (...args: unknown[]) =>
          redactingLogger(
            (value as (...a: unknown[]) => L).apply(
              target,
              args.map((arg) => scrub(arg, redact)),
            ),
            redact,
          );
      }
      if (typeof property === "string" && LOG_METHODS.has(property)) {
        return (...args: unknown[]) =>
          (value as (...a: unknown[]) => unknown).apply(
            target,
            args.map((arg) => scrub(arg, redact)),
          );
      }
      return value;
    },
  });
}
