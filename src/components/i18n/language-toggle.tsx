'use client';
import { Languages } from 'lucide-react';
import { LANGUAGES } from '@/lib/settings';
import { cn } from '@/lib/utils';
import { useI18n } from './i18n-provider';

/** Two-letter DE/EN switch; the choice is kept in a cookie. */
export function LanguageToggle({ className, tone = 'dark' }: { className?: string; tone?: 'dark' | 'light' }) {
  const { lang, setLang, t } = useI18n();
  return (
    <div
      className={cn('flex h-7 items-center rounded-md p-0.5 text-xs', tone === 'dark' ? 'bg-white/10' : 'bg-muted', className)}
      role="group"
      aria-label={t('lang.label')}
      data-testid="language-toggle"
    >
      {/* Sets it apart from the DE/Local time zone switch next to it. */}
      <Languages className={cn('mx-1 size-3.5 shrink-0', tone === 'dark' ? 'text-white/60' : 'text-muted-foreground')} aria-hidden />
      {LANGUAGES.map((l) => (
        <button
          key={l}
          onClick={() => setLang(l)}
          aria-pressed={lang === l}
          title={t(`lang.${l}`)}
          className={cn(
            'h-6 cursor-pointer rounded px-2 uppercase transition-colors',
            tone === 'dark' ? 'text-white/70 hover:text-white' : 'text-muted-foreground hover:text-foreground',
            lang === l && (tone === 'dark' ? 'bg-white text-navy hover:text-navy' : 'bg-background text-foreground shadow-sm'),
          )}
        >
          {l}
        </button>
      ))}
    </div>
  );
}
