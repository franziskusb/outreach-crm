// Tiny typed i18n: flat keys, {var} placeholders, no library. Client-safe.
import { LANGUAGES, type Language } from '../settings';
import { de } from './de';
import { en } from './en';

export type MessageKey = keyof typeof de;
export type Vars = Record<string, string | number>;
export const MESSAGES: Record<Language, Record<MessageKey, string>> = { de, en };
export const LOCALES: Record<Language, string> = { de: 'de-DE', en: 'en-GB' };
export const LANG_COOKIE = 'lang';

export function isLanguage(v: unknown): v is Language {
  return LANGUAGES.some((l) => l === v);
}

export function isMessageKey(k: string): k is MessageKey {
  return k in de;
}

export function translate(lang: Language, key: MessageKey, vars?: Vars): string {
  const text = MESSAGES[lang][key];
  return vars ? text.replace(/\{(\w+)\}/g, (m, name: string) => (name in vars ? String(vars[name]) : m)) : text;
}

/** Choice in the browser (cookie) > default from settings > browser language > English. */
export function pickLanguage(input: { cookie?: string | null | undefined; setting?: string | null | undefined; acceptLanguage?: string | null | undefined }): Language {
  if (isLanguage(input.cookie)) return input.cookie;
  if (isLanguage(input.setting)) return input.setting;
  const first = input.acceptLanguage?.split(',')[0]?.trim().slice(0, 2).toLowerCase();
  return isLanguage(first) ? first : 'en';
}

// Formatting helpers outside React (time.ts, the dialer store) read the language the provider set last.
let active: Language = 'de';
export function setActiveLanguage(lang: Language): void {
  active = lang;
}
export function activeLanguage(): Language {
  return active;
}
export function activeLocale(): string {
  return LOCALES[active];
}
export function tActive(key: MessageKey, vars?: Vars): string {
  return translate(active, key, vars);
}
export function formatNumber(n: number, opts?: Intl.NumberFormatOptions): string {
  return n.toLocaleString(activeLocale(), opts);
}
