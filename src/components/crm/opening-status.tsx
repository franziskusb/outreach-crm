'use client';
import { useI18n } from '@/components/i18n/i18n-provider';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useMinute } from '@/hooks/use-minute';
import { germanClock, groupWeek, isOpen, nextChange, type OpeningHours } from '@/lib/opening-hours';
import { utcToWallTime, zoneFor, type ZoneMode } from '@/lib/time';
import { cn } from '@/lib/utils';

export function OpenDot({ open }: { open: boolean }) {
  return <span className={cn('block size-2 shrink-0 rounded-full', open ? 'bg-success' : 'bg-muted-foreground/40')} aria-hidden />;
}

/** "geöffnet bis 12:00" in the chosen zone, with the whole week on hover. */
export function OpeningStatus({ hours, zone }: { hours: OpeningHours; zone: ZoneMode }) {
  const { t, locale } = useI18n();
  const now = useMinute();
  const open = isOpen(hours, germanClock(now)) ?? false;
  const change = nextChange(hours, now);
  // 2026-06-01 is a Monday.
  const weekday = (day: number) => new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, 5, day)));
  const at = (iso: string) => {
    const wall = utcToWallTime(iso, zoneFor(zone));
    const sameDay = wall.slice(0, 10) === utcToWallTime(now.toISOString(), zoneFor(zone)).slice(0, 10);
    return sameDay ? wall.slice(11) : `${weekday(new Date(`${wall.slice(0, 10)}T00:00:00Z`).getUTCDay() || 7)} ${wall.slice(11)}`;
  };
  const label = change ? t(open ? 'hours.openUntil' : 'hours.closedUntil', { at: at(change) }) : t(open ? 'hours.open' : 'hours.closed');
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="inline-flex h-6 items-center gap-1.5 px-1 text-xs whitespace-nowrap text-muted-foreground" data-testid="opening-status">
          <OpenDot open={open} />
          {label}
        </span>
      </TooltipTrigger>
      <TooltipContent>
        {groupWeek(hours).map((g) => (
          <p key={g.from} className="tabular-nums">
            {g.from === g.to ? weekday(g.from) : `${weekday(g.from)}–${weekday(g.to)}`} {g.times}
          </p>
        ))}
        <p className="opacity-70">{t('hours.source')}</p>
      </TooltipContent>
    </Tooltip>
  );
}
