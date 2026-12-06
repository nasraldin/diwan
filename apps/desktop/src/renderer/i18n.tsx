import { brand } from "@diwan/contracts/brand";
import { type Locale, createI18n, direction, intlLocale } from "@diwan/i18n";
import {
  type PropsWithChildren,
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";

import { desktop } from "./bridge.js";

type I18n = Awaited<ReturnType<typeof createI18n>>;

export interface Translator {
  locale: Locale;
  dir: "ltr" | "rtl";
  /** `Intl` tag for dates and numbers (Western digits in both languages). */
  intl: string;
  t: (key: string, values?: Record<string, unknown>) => string;
  /** Switches the language live and remembers it on this Mac. */
  setLocale: (locale: Locale) => Promise<void>;
}

const Context = createContext<Translator | null>(null);

/** The root element follows the language: `lang`, `dir`, and so the token language mode. */
function applyDocument(locale: Locale): void {
  document.documentElement.lang = locale;
  document.documentElement.dir = direction(locale);
  document.title = brand.name[locale];
}

/** Both catalogs are made once at start, so a switch is instant. */
export async function loadTranslations(): Promise<Record<Locale, I18n>> {
  const [en, ar] = await Promise.all([createI18n("en"), createI18n("ar")]);
  return { en, ar };
}

export function I18nProvider({
  initial,
  instances,
  children,
}: Readonly<
  PropsWithChildren<{
    initial: Locale;
    instances: Record<Locale, I18n>;
  }>
>): React.JSX.Element {
  const [locale, setLocale] = useState<Locale>(() => {
    applyDocument(initial);
    return initial;
  });
  const changeLocale = useCallback(async (next: Locale) => {
    const saved = await desktop.preferences.setLocale(next);
    applyDocument(saved.locale);
    setLocale(saved.locale);
  }, []);
  const value = useMemo<Translator>(() => {
    const instance = instances[locale];
    return {
      locale,
      dir: direction(locale),
      intl: intlLocale(locale),
      t: (key, values) => instance.t(key, values ?? {}),
      setLocale: changeLocale,
    };
  }, [locale, instances, changeLocale]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useT(): Translator {
  const value = useContext(Context);
  if (value === null) throw new Error("useT outside I18nProvider");
  return value;
}
