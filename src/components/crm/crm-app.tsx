'use client';
import { PanelRightOpen } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { useI18n } from '@/components/i18n/i18n-provider';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { useDialer } from '@/hooks/use-dialer';
import { useLeads, useTimeline } from '@/hooks/use-leads';
import { useMinute } from '@/hooks/use-minute';
import { useZoneMode } from '@/hooks/use-settings';
import { useShortcuts } from '@/hooks/use-shortcuts';
import { useUrlState } from '@/hooks/use-url-state';
import type { Lead } from '@/lib/api';
import { applyFilters, countBy, countTags, nextLeadId, parseFilter, parseTags, serializeFilter, serializeTags, type ListFilter } from '@/lib/filters';
import { germanClock, isOpen } from '@/lib/opening-hours';
import { cn } from '@/lib/utils';
import { LeadDetail } from './lead-detail';
import { LeadList } from './lead-list';
import { TopBar, VIEWS, type View } from './top-bar';
import { WebsitePreview } from './website-preview';

const LeadTable = dynamic(() => import('./lead-table').then((m) => m.LeadTable), { ssr: false });
const StatsView = dynamic(() => import('./stats-view').then((m) => m.StatsView), { ssr: false });

export function CrmApp() {
  const { t } = useI18n();
  const [params, setParams] = useUrlState();
  const view: View = VIEWS.find((v) => v === params.get('view')) ?? 'leads';
  const filter = parseFilter(params.get('f'));
  const tagsKey = params.get('tags');
  const selectedId = Number(params.get('lead')) || null;
  const openOnly = params.get('open') === '1';
  const mobileDetail = params.get('m') === 'detail';

  const { leads, error, replace } = useLeads();
  const [zone] = useZoneMode();
  const dialer = useDialer();
  const { setLeads } = dialer;
  useEffect(() => {
    if (leads) setLeads(leads);
  }, [leads, setLeads]);
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [previewOpen, setPreviewOpen] = useState(true);
  const [previewSheet, setPreviewSheet] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const timeline = useTimeline(selectedId);

  const filterKey = serializeFilter(filter);
  // "Due" is evaluated when the data changes, not on every render.
  const now = useMemo(() => (leads ? new Date() : new Date(0)), [leads]);
  const filtered = useMemo(
    () => (leads ? applyFilters(leads, parseFilter(filterKey), deferredQuery, now, parseTags(tagsKey)) : []),
    [leads, filterKey, deferredQuery, now, tagsKey],
  );
  const minute = useMinute();
  const openNow = useMemo(() => {
    const at = germanClock(minute);
    return filtered.filter((l) => isOpen(l.openingHours, at));
  }, [filtered, minute]);
  const visible = openOnly ? openNow : filtered;
  const counts = useMemo(() => countBy(leads ?? [], now), [leads, now]);
  const tagCounts = useMemo(() => countTags(leads ?? []), [leads]);
  const lead = leads?.find((l) => l.id === selectedId) ?? null;

  const select = (id: number) => setParams({ lead: String(id), m: 'detail', view: 'leads' });
  const setFilter = (f: ListFilter) => setParams({ f: serializeFilter(f) });

  // Desktop: open the first lead so the screen is never empty.
  useEffect(() => {
    if (view === 'leads' && selectedId === null && visible[0] && window.matchMedia('(min-width: 768px)').matches) {
      setParams({ lead: String(visible[0].id) });
    }
  }, [view, selectedId, visible, setParams]);

  // Callback rings: jump to the lead if we know the number.
  const incomingLeadId = dialer.incoming?.lead?.id;
  useEffect(() => {
    if (incomingLeadId && !dialer.active) setParams({ lead: String(incomingLeadId), m: 'detail', view: 'leads' });
  }, [incomingLeadId, dialer.active, setParams]);

  // After a hangup, pick up outcome, recording and transcript as they arrive.
  const ended = dialer.lastEnded;
  const reloadTimeline = timeline.reload;
  useEffect(() => {
    if (!ended || ended.leadId !== selectedId) return;
    const delays = ended.seconds ? [4000, 30_000, 90_000, 150_000] : [4000];
    const timers = delays.map((ms) => setTimeout(reloadTimeline, ms));
    return () => timers.forEach(clearTimeout);
  }, [ended, selectedId, reloadTimeline]);

  const goNext = (fromList: Lead[] = visible) => {
    if (!selectedId) return;
    const next = nextLeadId(fromList, selectedId);
    if (next) select(next);
  };
  const onLeadChanged = (changed: Lead, advance: boolean) => {
    const before = visible;
    replace(changed);
    if (advance) goNext(before);
  };

  useShortcuts({
    c: () => lead && !dialer.active && void dialer.dial(lead),
    n: () => !dialer.active && goNext(),
    '/': () => searchRef.current?.focus(),
  });

  const listColumn = (
    <LeadList
      ref={searchRef}
      leads={leads}
      visible={visible}
      counts={counts}
      filter={filter}
      onFilter={setFilter}
      tagCounts={tagCounts}
      tags={parseTags(tagsKey)}
      onTags={(next) => setParams({ tags: serializeTags(next) })}
      openOnly={openOnly}
      openCount={openNow.length}
      onOpenOnly={(on) => setParams({ open: on ? '1' : null })}
      query={query}
      onQuery={setQuery}
      selectedId={selectedId}
      onSelect={select}
      zone={zone}
    />
  );

  return (
    <TooltipProvider delayDuration={300}>
      <div className="flex h-full flex-col">
        <TopBar view={view} onView={(v) => setParams({ view: v === 'leads' ? null : v })} status={dialer.status} callsEnded={ended?.endedAt ?? 0} onSynced={reloadTimeline} />
        {error && <p className="bg-destructive px-4 py-2 text-sm text-white">{error}</p>}
        {view === 'table' && <LeadTable leads={leads} zone={zone} onOpen={select} />}
        {view === 'stats' && <StatsView />}
        {view === 'leads' && (
          <div className="flex min-h-0 flex-1">
            <aside className={cn('w-full shrink-0 border-r md:block md:w-80 lg:w-[22rem]', mobileDetail && lead ? 'hidden' : 'block')}>
              {listColumn}
            </aside>
            <main className={cn('min-w-0 flex-1 overflow-y-auto', mobileDetail && lead ? 'block' : 'hidden md:block')}>
              {lead ? (
                <LeadDetail
                  key={lead.id}
                  lead={lead}
                  zone={zone}
                  dialer={dialer}
                  timeline={timeline.items}
                  onReloadTimeline={reloadTimeline}
                  onLeadChanged={onLeadChanged}
                  onBack={() => setParams({ m: null })}
                  onOpenPreview={() => setPreviewSheet(true)}
                />
              ) : (
                <div className="flex h-full items-center justify-center p-8 text-sm text-muted-foreground">
                  {leads ? t('list.selectLead') : ''}
                </div>
              )}
            </main>
            {lead && (
              <aside className={cn('hidden shrink-0 border-l xl:block', previewOpen ? 'w-[26rem] 2xl:w-[34rem]' : 'w-12')}>
                {previewOpen ? (
                  <WebsitePreview url={lead.website} onCollapse={() => setPreviewOpen(false)} />
                ) : (
                  <div className="flex justify-center pt-2">
                    <Button variant="ghost" size="icon-sm" onClick={() => setPreviewOpen(true)} aria-label={t('detail.openPreview')}>
                      <PanelRightOpen />
                    </Button>
                  </div>
                )}
              </aside>
            )}
          </div>
        )}
        <Sheet open={previewSheet} onOpenChange={setPreviewSheet}>
          <SheetContent side="bottom" className="h-[85dvh] gap-0 p-0">
            <SheetTitle className="sr-only">{t('preview.title')}</SheetTitle>
            {lead && <WebsitePreview url={lead.website} />}
          </SheetContent>
        </Sheet>
        <Toaster position="bottom-center" />
      </div>
    </TooltipProvider>
  );
}
