import { IntlMessageFormat } from "intl-messageformat";

import { type Locale, type MessageKey, catalogs } from "./catalogs.js";
import { intlLocale } from "./locale.js";

// Element kinds of @formatjs/icu-messageformat-parser (its `TYPE` enum). That package is a
// dependency of intl-messageformat, not of ours, so the numbers are mirrored here; the
// "reads the ICU structure" test fails if they ever change.
const TYPE = {
  literal: 0,
  argument: 1,
  number: 2,
  date: 3,
  time: 4,
  select: 5,
  plural: 6,
  pound: 7,
  tag: 8,
};

interface Element {
  type: number;
  value?: string;
  options?: Record<string, { value: Element[] }>;
  pluralType?: "cardinal" | "ordinal";
  children?: Element[];
}

export interface MessageShape {
  /** Names of every argument, sorted. */
  arguments: string[];
  /** For each plural argument, its sorted selectors (`few`, `=0`…). */
  plurals: Record<string, string[]>;
  /** Plain text of the message, with ICU syntax removed (`#` becomes a digit). */
  literals: string[];
}

export function parse(locale: Locale, key: MessageKey): MessageShape {
  const ast = new IntlMessageFormat(
    catalogs[locale][key],
    intlLocale(locale),
  ).getAst() as Element[];
  const args = new Set<string>();
  const plurals: Record<string, string[]> = {};
  const literals: string[] = [];
  const walk = (elements: Element[]): void => {
    for (const element of elements) {
      if (element.type === TYPE.literal && element.value !== undefined) {
        literals.push(element.value);
        continue;
      }
      if (element.type === TYPE.pound) {
        literals.push("1");
        continue;
      }
      if (element.value !== undefined) args.add(element.value);
      if (
        element.type === TYPE.plural &&
        element.options !== undefined &&
        element.value !== undefined
      ) {
        plurals[element.value] = Object.keys(element.options).sort();
      }
      for (const option of Object.values(element.options ?? {})) walk(option.value);
      if (element.children !== undefined) walk(element.children);
    }
  };
  walk(ast);
  return { arguments: [...args].sort(), plurals, literals };
}

export const TYPE_FOR_TEST = TYPE;
