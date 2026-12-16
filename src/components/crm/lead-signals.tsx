'use client';
import { Star } from 'lucide-react';
import { useI18n } from '@/components/i18n/i18n-provider';
import type { Lead } from '@/lib/api';
import type { MessageKey, Vars } from '@/lib/i18n';
import { EURO } from '@/lib/company-size';
import type { ZoneMode } from '@/lib/time';
import { cn } from '@/lib/utils';
import { websiteTechLabel } from '@/lib/website-tech';
import { OpeningStatus } from './opening-status';

type Signal = { label: MessageKey; vars?: Vars; hot: boolean };

/** Sales hooks from the research data, strongest first. */
export function leadSignals(lead: Lead): Signal[] {
  const out: Signal[] = [];
  const ads = lead.adsStatus ?? '';
  if (ads.startsWith('läuft')) out.push({ label: 'signal.adsRunning', hot: true });
  else if (ads.startsWith('bis')) out.push({ label: 'signal.adsUntil', vars: { status: ads }, hot: false });
  else if (ads === 'Tag') out.push({ label: 'signal.adsTag', hot: false });
  if (lead.metaPixel) out.push({ label: 'signal.metaPixel', hot: false });
  if (!lead.isTest) out.push({ label: lead.bookingTool ? 'signal.booking' : 'signal.noBooking', hot: !lead.bookingTool });
  return out;
}

export function LeadSignals({ lead, zone }: { lead: Lead; zone: ZoneMode }) {
  const { t, n } = useI18n();
  const quiet = [
    lead.balanceTotal !== null && lead.balanceYear !== null && t('signal.balance', { amount: n(lead.balanceTotal, EURO), year: lead.balanceYear }),
    lead.employees !== null && t('signal.employees', { n: n(lead.employees) }),
    websiteTechLabel(lead),
  ].filter((x): x is string => Boolean(x));
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {leadSignals(lead).map((s) => (
        <span
          key={s.label}
          className={cn(
            'inline-flex h-6 items-center rounded-md px-2 text-xs font-medium whitespace-nowrap',
            s.hot ? 'bg-primary text-primary-foreground' : 'bg-secondary text-secondary-foreground',
          )}
        >
          {t(s.label, s.vars)}
        </span>
      ))}
      {lead.reviews !== null && (
        <span className="inline-flex h-6 items-center gap-1 rounded-md bg-secondary px-2 text-xs font-medium whitespace-nowrap">
          <Star className="size-3 fill-amber-400 text-amber-400" aria-hidden />
          {t('signal.reviews', { rating: lead.rating === null ? '' : n(lead.rating), n: n(lead.reviews) })}
        </span>
      )}
      {lead.openingHours && <OpeningStatus hours={lead.openingHours} zone={zone} />}
      {quiet.map((text) => (
        <span key={text} className="inline-flex h-6 items-center px-1 text-xs whitespace-nowrap text-muted-foreground">
          {text}
        </span>
      ))}
    </div>
  );
}
