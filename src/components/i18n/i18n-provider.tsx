'use client';
import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { LANG_COOKIE, LOCALES, setActiveLanguage, translate, type MessageKey, type Vars } from '@/lib/i18n';
import type { Language } from '@/lib/settings';

type I18n = {
  lang: Language;
  locale: string;
  setLang: (lang: Language) => void;
  t: (key: MessageKey, vars?: Vars) => string;
  /** Numbers in the chosen locale. */
  n: (value: number, opts?: Intl.NumberFormatOptions) => string;
};

const Ctx = createContext<I18n | null>(null);

/** The server picks the first language (cookie, settings, Accept-Language), so SSR and hydration agree. */
export function I18nProvider({ initial, children }: { initial: Language; children: React.ReactNode }) {
  const [lang, setLangState] = useState(() => {
    setActiveLanguage(initial);
    return initial;
  });
  const setLang = useCallback((next: Language) => {
    setActiveLanguage(next);
    document.cookie = `${LANG_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
    document.documentElement.lang = next;
    setLangState(next);
  }, []);
  const value = useMemo<I18n>(
    () => ({
      lang,
      locale: LOCALES[lang],
      setLang,
      t: (key, vars) => translate(lang, key, vars),
      n: (v, opts) => v.toLocaleString(LOCALES[lang], opts),
    }),
    [lang, setLang],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n(): I18n {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useI18n outside I18nProvider');
  return ctx;
}
