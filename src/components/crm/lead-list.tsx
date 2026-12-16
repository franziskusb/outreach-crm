'use client';
import { ChevronDown, Search } from 'lucide-react';
import { forwardRef, useState } from 'react';
import { useI18n } from '@/components/i18n/i18n-provider';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useMinute } from '@/hooks/use-minute';
import type { Lead } from '@/lib/api';
import { OPENING_STAGES, SALES_STAGES, type Stage } from '@/lib/domain';
import { QUICK_FILTERS, sameTag, toggleTag, type ListFilter } from '@/lib/filters';
import { germanClock, isOpen } from '@/lib/opening-hours';
import { formatDateTime, isDue, type ZoneMode } from '@/lib/time';
import { cn } from '@/lib/utils';
import { TagChip } from './lead-tags';
import { OpenDot } from './opening-status';
import { SHORTCUTS } from './top-bar';
import { StageBadge } from './stage-badge';

type Props = {
  leads: Lead[] | null;
  visible: Lead[];
  counts: { stages: Map<Stage, number>; quick: Record<string, number> };
  filter: ListFilter;
  onFilter: (f: ListFilter) => void;
  tagCounts: [string, number][];
  tags: string[];
  onTags: (tags: string[]) => void;
  openOnly: boolean;
  openCount: number;
  onOpenOnly: (on: boolean) => void;
  query: string;
  onQuery: (q: string) => void;
  selectedId: number | null;
  onSelect: (id: number) => void;
  zone: ZoneMode;
};

function Chip({ active, onClick, children, title }: { active: boolean; onClick: () => void; children: React.ReactNode; title?: string }) {
  return (
    <button
      onClick={onClick}
      title={title}
      aria-pressed={active}
      className={cn(
        'inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium whitespace-nowrap transition-colors',
        active ? 'border-primary bg-primary text-primary-foreground' : 'bg-background hover:border-primary/40 hover:bg-accent',
      )}
    >
      {children}
    </button>
  );
}

function Count({ n, active }: { n: number | undefined; active: boolean }) {
  return <span className={cn('tabular-nums', active ? 'text-primary-foreground/80' : 'text-muted-foreground')}>{n ?? 0}</span>;
}

export const LeadList = forwardRef<HTMLInputElement, Props>(function LeadList(props, searchRef) {
  const { leads, visible, counts, filter, onFilter, tagCounts, tags, onTags, openOnly, openCount, onOpenOnly, query, onQuery, selectedId, onSelect, zone } = props;
  const { t, n } = useI18n();
  const [stagesOpen, setStagesOpen] = useState(filter.kind === 'stage');
  const [tagsOpen, setTagsOpen] = useState(tags.length > 0);
  const now = new Date();
  const clock = germanClock(useMinute());

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="space-y-3 border-b p-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            ref={searchRef}
            value={query}
            onChange={(e) => onQuery(e.target.value)}
            placeholder={t('list.search')}
            className="h-9 pl-8"
            aria-label={t('list.searchLabel')}
          />
        </div>
        {/* Segmented control: four equal cells always fit, label over count, so nothing is clipped. */}
        <div className="grid grid-cols-4 gap-0.5 rounded-lg bg-muted p-0.5" role="group" aria-label={t('list.quickFilters')} data-testid="quick-filters">
          {QUICK_FILTERS.map((f) => {
            const active = filter.kind === f;
            return (
              <button
                key={f}
                onClick={() => onFilter({ kind: f })}
                aria-pressed={active}
                className={cn(
                  'flex min-w-0 flex-col items-center justify-center rounded-md px-1 py-1 text-xs leading-tight font-medium whitespace-nowrap transition-colors',
                  active ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:bg-background/60 hover:text-foreground',
                )}
              >
                <span>{t(`filter.${f}`)}</span>{' '}
                <span className={cn('text-[11px] tabular-nums', active ? 'text-primary' : 'text-muted-foreground')}>
                  {n(counts.quick[f] ?? 0)}
                </span>
              </button>
            );
          })}
        </div>
        <div>
          <div className="flex items-center justify-between gap-2">
            <button
              onClick={() => setStagesOpen((o) => !o)}
              className="flex h-6 items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
              aria-expanded={stagesOpen}
            >
              <ChevronDown className={cn('size-3.5 transition-transform', !stagesOpen && '-rotate-90')} />
              {t('list.filterByStage')}
              {filter.kind === 'stage' && !stagesOpen && <span className="text-foreground">: {t(`stage.${filter.stage}`)}</span>}
            </button>
            <Chip active={openOnly} onClick={() => onOpenOnly(!openOnly)}>
              {t('hours.openNow')} <Count n={openCount} active={openOnly} />
            </Chip>
          </div>
          {stagesOpen && (
            <div className="mt-2 space-y-2">
              {(
                [
                  ['stageGroup.opening', OPENING_STAGES],
                  ['stageGroup.sales', SALES_STAGES],
                ] as const
              ).map(([label, stages]) => (
                <div key={label}>
                  <p className="mb-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">{t(label)}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {stages.map((s) => {
                      const active = filter.kind === 'stage' && filter.stage === s;
                      return (
                        <Chip key={s} active={active} title={t(`stage.${s}.help`)} onClick={() => onFilter(active ? { kind: 'open' } : { kind: 'stage', stage: s })}>
                          {t(`stage.${s}`)} <Count n={counts.stages.get(s)} active={active} />
                        </Chip>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
        {(tagCounts.length > 0 || tags.length > 0) && (
          <div data-testid="tag-filters">
            <button
              onClick={() => setTagsOpen((o) => !o)}
              className="flex h-6 items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
              aria-expanded={tagsOpen}
            >
              <ChevronDown className={cn('size-3.5 transition-transform', !tagsOpen && '-rotate-90')} />
              {t('list.filterByTag')}
              {tags.length > 0 && !tagsOpen && <span className="text-foreground">: {tags.join(', ')}</span>}
            </button>
            {tagsOpen && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {tagCounts.map(([name, count]) => {
                  const active = tags.some((s) => sameTag(s, name));
                  return (
                    <Chip key={name} active={active} onClick={() => onTags(toggleTag(tags, name))}>
                      {name} <Count n={count} active={active} />
                    </Chip>
                  );
                })}
                {tags
                  .filter((s) => !tagCounts.some(([name]) => sameTag(name, s)))
                  .map((s) => (
                    <Chip key={s} active onClick={() => onTags(toggleTag(tags, s))}>
                      {s} <Count n={0} active />
                    </Chip>
                  ))}
              </div>
            )}
          </div>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto" role="listbox" aria-label={t('nav.leads')} data-testid="lead-list">
        {leads === null &&
          Array.from({ length: 12 }, (_, i) => (
            <div key={i} className="flex h-16 flex-col justify-center gap-2 border-b px-4">
              <Skeleton className="h-3.5 w-2/3" />
              <Skeleton className="h-3 w-1/3" />
            </div>
          ))}
        {leads !== null && visible.length === 0 && (
          <div className="p-8 text-center text-sm text-muted-foreground">
            <p className="font-medium text-foreground">{t('list.empty')}</p>
            <p className="mt-1">{t('list.emptyHint')}</p>
          </div>
        )}
        {visible.map((l) => (
          <LeadRow key={l.id} lead={l} active={l.id === selectedId} onSelect={onSelect} zone={zone} now={now} open={isOpen(l.openingHours, clock) === true} />
        ))}
      </div>
      <div className="hidden h-9 shrink-0 items-center justify-between border-t px-3 text-xs text-muted-foreground md:flex">
        <span className="tabular-nums">{visible.length === 1 ? t('list.countOne', { n: 1 }) : t('list.countMany', { n: n(visible.length) })}</span>
        <span className="flex items-center gap-2">
          {SHORTCUTS.map(([k, label]) => (
            <span key={k} className="flex items-center gap-1">
              <kbd className="rounded border bg-muted px-1 font-mono text-[10px] text-foreground">{k}</kbd>
              {t(label)}
            </span>
          ))}
        </span>
      </div>
    </div>
  );
});

type RowProps = { lead: Lead; active: boolean; onSelect: (id: number) => void; zone: ZoneMode; now: Date; open: boolean };

function LeadRow({ lead, active, onSelect, zone, now, open }: RowProps) {
  const { t } = useI18n();
  const due = isDue(lead.nextContactAt, now);
  const meta = lead.nextAppointment
    ? t('list.appointment', { at: formatDateTime(lead.nextAppointment.startsAt, zone) })
    : lead.nextContactAt
      ? t(due ? 'list.due' : 'list.contact', { at: formatDateTime(lead.nextContactAt, zone) })
      : null;
  return (
    <button
      role="option"
      aria-selected={active}
      onClick={() => onSelect(lead.id)}
      data-lead-id={lead.id}
      className={cn(
        'relative flex h-16 w-full flex-col justify-center gap-1 border-b px-4 text-left transition-colors [content-visibility:auto] [contain-intrinsic-size:64px] hover:bg-muted',
        active && 'bg-accent hover:bg-accent',
      )}
    >
      {active && <span className="absolute inset-y-0 left-0 w-0.5 bg-primary" aria-hidden />}
      <span className="relative flex w-full items-center gap-2">
        {/* In the row padding, so names stay aligned with and without the dot. */}
        {open && (
          <span className="absolute -left-3" title={t('hours.open')} data-testid="open-dot">
            <OpenDot open />
            <span className="sr-only">{t('hours.open')}</span>
          </span>
        )}
        <span className="min-w-0 flex-1 truncate text-sm font-medium">{lead.name}</span>
        <StageBadge stage={lead.stage} tooltip={false} />
      </span>
      <span className="flex w-full items-center gap-2 text-xs text-muted-foreground">
        <span className="min-w-0 flex-1 truncate">{[lead.trades, lead.city].filter(Boolean).join(' · ')}</span>
        {lead.tags.slice(0, 2).map((name) => (
          <TagChip key={name} name={name} className="max-w-24" />
        ))}
        {lead.tags.length > 2 && <span className="shrink-0 text-[11px]">+{lead.tags.length - 2}</span>}
        {meta && <span className={cn('shrink-0 tabular-nums', due && 'font-medium text-warning')}>{meta}</span>}
      </span>
    </button>
  );
}
