'use client';
import { ArrowLeft, ExternalLink, Globe, MapPin, Scale } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { useI18n } from '@/components/i18n/i18n-provider';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { PlaybookPanel } from '@/components/playbook/playbook-panel';
import type { Dialer } from '@/hooks/use-dialer';
import type { Lead, TimelineItem } from '@/lib/api';
import { api } from '@/lib/client';
import type { ZoneMode } from '@/lib/time';
import { CallBar } from './call-bar';
import { LeadSignals } from './lead-signals';
import { LeadTagEditor } from './lead-tags';
import { ResultPanel } from './result-panel';
import { StageBadge } from './stage-badge';
import { Timeline } from './timeline';

type Props = {
  lead: Lead;
  zone: ZoneMode;
  dialer: Dialer;
  timeline: TimelineItem[] | null;
  onReloadTimeline: () => void;
  onLeadChanged: (lead: Lead, advance: boolean) => void;
  onBack: () => void;
  onOpenPreview: () => void;
};

function ExtLink({ href, icon: Icon, children }: { href: string; icon: typeof Globe; children: React.ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-sm text-primary hover:bg-accent"
    >
      <Icon className="size-3.5" />
      {children}
    </a>
  );
}

export function LeadDetail({ lead, zone, dialer, timeline, onReloadTimeline, onLeadChanged, onBack, onOpenPreview }: Props) {
  const { t } = useI18n();
  const [note, setNote] = useState('');
  const lastCall = dialer.lastEnded?.leadId === lead.id ? dialer.lastEnded : null;
  const myCall = dialer.active?.leadId === lead.id ? dialer.active : null;
  const callSid = myCall?.callSid ?? lastCall?.callSid ?? null;
  const [tab, setTab] = useState<'playbook' | 'result'>('result');
  // Script while talking, result form once the call is over (state adjusted during render, not in an effect).
  const inCall = myCall !== null;
  const endedAt = lastCall?.endedAt ?? null;
  const [seen, setSeen] = useState({ inCall, endedAt });
  if (seen.inCall !== inCall || seen.endedAt !== endedAt) {
    setSeen({ inCall, endedAt });
    if (inCall && !seen.inCall) setTab('playbook');
    else if (endedAt !== null && endedAt !== seen.endedAt) setTab('result');
  }

  const addNote = async () => {
    if (!note.trim()) return;
    try {
      await api.addNote(lead.id, { body: note });
      setNote('');
      onReloadTimeline();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('detail.noteFailed'));
    }
  };

  return (
    <article className="mx-auto w-full max-w-3xl px-4 pt-3 pb-[calc(7rem+env(safe-area-inset-bottom))] md:px-8 md:pt-0 md:pb-10" data-testid="lead-detail">
      <div className="mb-2 flex items-center justify-between md:hidden">
        <Button variant="ghost" size="sm" className="-ml-2" onClick={onBack}>
          <ArrowLeft />
          {t('detail.back')}
        </Button>
        {lead.website && (
          <Button variant="outline" size="sm" onClick={onOpenPreview}>
            <Globe />
            {t('detail.website')}
          </Button>
        )}
      </div>
      {/* Identity and call button stay in view while the timeline scrolls (desktop). */}
      <div className="bg-background md:sticky md:top-0 md:z-20 md:-mx-8 md:border-b md:px-8 md:pt-6 md:pb-4">
      <header className="space-y-3">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-semibold tracking-tight text-balance md:text-2xl">{lead.name}</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {[lead.owner ?? t('detail.ownerUnknown'), lead.trades, lead.city].filter(Boolean).join(' · ')}
            </p>
          </div>
          <StageBadge stage={lead.stage} className="mt-1.5" />
        </div>
        <LeadSignals lead={lead} zone={zone} />
        <LeadTagEditor lead={lead} onChanged={(l) => onLeadChanged(l, false)} />
        <div className="flex flex-wrap items-center gap-x-1 gap-y-1">
          <a
            href={lead.phoneE164 ? `tel:${lead.phoneE164}` : undefined}
            className="mr-2 text-lg font-semibold tabular-nums"
            data-testid="phone"
          >
            {lead.phoneDisplay ?? t('detail.noNumber')}
          </a>
          {lead.website && (
            <ExtLink href={lead.website} icon={ExternalLink}>
              {t('detail.website')}
            </ExtLink>
          )}
          {lead.mapsUrl && (
            <ExtLink href={lead.mapsUrl} icon={MapPin}>
              {t('detail.maps')}
            </ExtLink>
          )}
          {lead.impressumUrl && (
            <ExtLink href={lead.impressumUrl} icon={Scale}>
              {t('detail.imprint')}
            </ExtLink>
          )}
        </div>
      </header>
      <div className="mt-4">
        <CallBar lead={lead} dialer={dialer} />
      </div>
      </div>
      <Tabs value={tab} onValueChange={(v) => setTab(v === 'playbook' ? 'playbook' : 'result')} className="mt-6 gap-3">
        <TabsList className="h-9">
          <TabsTrigger value="result" className="px-4">
            {t('detail.tabResult')}
          </TabsTrigger>
          <TabsTrigger value="playbook" className="px-4">
            {t('detail.tabPlaybook')}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="result">
          <ResultPanel
            key={`${lead.id}-${lastCall?.endedAt ?? 0}`}
            lead={lead}
            zone={zone}
            lastCall={lastCall}
            onSaved={(l, advance) => {
              onLeadChanged(l, advance);
              if (!advance) onReloadTimeline();
            }}
            onAppointment={(l) => {
              onLeadChanged(l, false);
              onReloadTimeline();
            }}
          />
        </TabsContent>
        <TabsContent value="playbook" forceMount className="rounded-lg border bg-card p-4 data-[state=inactive]:hidden">
          <PlaybookPanel lead={lead} callSid={callSid} />
        </TabsContent>
      </Tabs>
      <section className="mt-8" aria-labelledby="timeline-title">
        <div className="mb-4 flex items-center justify-between">
          <h2 id="timeline-title" className="text-sm font-semibold">
            {t('detail.history')}
          </h2>
          {timeline && timeline.length > 0 && <span className="text-xs text-muted-foreground tabular-nums">{timeline.length === 1 ? t('detail.entriesOne') : t('detail.entriesMany', { n: timeline.length })}</span>}
        </div>
        <form
          className="mb-6 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void addNote();
          }}
        >
          <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('detail.addNote')} aria-label={t('detail.addNote')} />
          <Button type="submit" variant="secondary" disabled={!note.trim()}>
            {t('detail.add')}
          </Button>
        </form>
        <Timeline items={timeline} zone={zone} onChanged={onReloadTimeline} />
      </section>
    </article>
  );
}
