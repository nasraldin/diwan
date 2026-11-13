import { z } from "zod";

import { ScopeLevel } from "../entities/policy.js";
import type { Risk } from "../primitives.js";
import { ValidationMessage } from "../messages.js";
import { publish } from "../registry.js";

/** Clients that render a setting. */
export const Surface = publish(z.enum(["desktop", "web", "ios", "cli"]), "Surface");
export type Surface = z.infer<typeof Surface>;

/** A dotted setting key such as `notifications.quietHours`. */
export const SettingKey = z
  .string()
  .regex(/^[a-z][a-zA-Z0-9]*(\.[a-z][a-zA-Z0-9]*)+$/, ValidationMessage.settingKey);

export interface SettingInput<T extends z.ZodType> {
  key: string;
  type: T;
  default: z.input<T>;
  /** Scopes the setting may be set at, from `global` down. */
  scopes: readonly [ScopeLevel, ...ScopeLevel[]];
  /** How much harm a wrong value can do; high-risk changes ask for confirmation. */
  risk: Risk;
  surface: readonly [Surface, ...Surface[]];
}

export interface SettingDefinition<T extends z.ZodType = z.ZodType> {
  readonly key: string;
  readonly type: T;
  readonly default: z.output<T>;
  readonly scopes: readonly ScopeLevel[];
  readonly risk: Risk;
  readonly surface: readonly Surface[];
  /** i18n message key of the label (`settings.<key>.label`), in packages/i18n. */
  readonly labelKey: string;
  /** i18n message key of the one-line description (`settings.<key>.description`). */
  readonly descriptionKey: string;
}

/** Thrown when a setting definition contradicts itself. */
export class SettingDefinitionError extends Error {
  constructor(key: string, reason: string) {
    super(`Setting "${key}": ${reason}`);
    this.name = "SettingDefinitionError";
  }
}

/**
 * Declares one setting (docs/07 §1). Clients render settings screens from these definitions.
 * Labels and descriptions live in packages/i18n under the derived keys.
 */
export function defineSetting<T extends z.ZodType>(input: SettingInput<T>): SettingDefinition<T> {
  if (!SettingKey.safeParse(input.key).success) {
    throw new SettingDefinitionError(input.key, "key must be dotted camelCase segments");
  }
  if (new Set(input.scopes).size !== input.scopes.length) {
    throw new SettingDefinitionError(input.key, "scopes must not repeat");
  }
  const order = input.scopes.map((scope) => ScopeLevel.options.indexOf(scope));
  if (order.some((rank, index) => index > 0 && rank < (order[index - 1] ?? -1))) {
    throw new SettingDefinitionError(
      input.key,
      "scopes must run from global down (docs/07 §2: global, workspace, project, …)",
    );
  }
  const parsedDefault = input.type.safeParse(input.default);
  if (!parsedDefault.success) {
    throw new SettingDefinitionError(
      input.key,
      `default does not match its type: ${parsedDefault.error.message}`,
    );
  }
  return Object.freeze({
    key: input.key,
    type: input.type,
    default: parsedDefault.data,
    scopes: Object.freeze([...input.scopes]),
    risk: input.risk,
    surface: Object.freeze([...input.surface]),
    labelKey: `settings.${input.key}.label`,
    descriptionKey: `settings.${input.key}.description`,
  });
}
