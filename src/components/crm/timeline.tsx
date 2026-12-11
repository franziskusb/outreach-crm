'use client';
import { useState } from 'react';
import { toast } from 'sonner';
import { ArrowRightLeft, CalendarDays, ChevronRight, ListChecks, PhoneIncoming, PhoneOutgoing, StickyNote, Voicemail } from 'lucide-react';
import { useI18n } from '@/components/i18n/i18n-provider';
import { Skeleton } from '@/components/ui/skeleton';
import { AudioPlayer } from './audio-player';
import type { PlaybookSummary, RecordingItem, TimelineItem } from '@/lib/api';
import { api } from '@/lib/client';
import { APPOINTMENT_OUTCOMES, type AppointmentOutcome } from '@/lib/domain';
import { formatDateTime, formatDuration, zoneLabel, type ZoneMode } from '@/lib/time';
import type { MessageKey } from '@/lib/i18n';
import { cn } from '@/lib/utils';

const LINE = /^\[(\d+:\d{2})\]\s+\*\*(.+?):\*\*\s*(.*)$/;

function Transcript({ text }: { text: string }) {
  const { t } = useI18n();
  const lines = text.split('\n').filter((l) => l.trim());
  return (
    <div className="mt-2 grid grid-cols-[auto_auto_1fr] gap-x-3 gap-y-1.5 rounded-md bg-muted p-3 text-sm">
      {lines.map((line, i) => {
        const m = LINE.exec(line);
        if (!m) return <p key={i} className="col-span-3">{line}</p>;
        const [, time, who, said] = m;
        return (
          <div key={i} className="contents">
            <span className="font-mono text-xs leading-5 text-muted-foreground tabular-nums">{time}</span>
            <span className={cn('leading-5 font-medium', who === 'Ich' ? 'text-primary' : 'text-foreground')}>{who === 'Ich' ? t('timeline.me') : who}</span>
            <span className="leading-5">{said}</span>
          </div>
        );
      })}
    </div>
  );
}

function Recording({ rec }: { rec: RecordingItem }) {
  const { t } = useI18n();
  return (
    <div className="mt-2">
      <AudioPlayer src={rec.audioUrl} seconds={rec.seconds} label={t('recording.label', { kind: t(`recording.${rec.kind}`) })} />
      {rec.transcript ? (
        <details className="group mt-1">
          <summary className="-ml-2 inline-flex h-7 list-none items-center gap-1 rounded-md px-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground [&::-webkit-details-marker]:hidden">
            <ChevronRight className="size-3.5 transition-transform group-open:rotate-90" />
            {t('timeline.transcript')}
          </summary>
          <Transcript text={rec.transcript} />
        </details>
      ) : (
        <p className="mt-1 h-7 text-xs leading-7 text-muted-foreground">{t('timeline.transcribing')}</p>
      )}
    </div>
  );
}

function PlaybookAnswers({ summary, showName }: { summary: PlaybookSummary; showName: boolean }) {
  const { t } = useI18n();
  return (
    <div className="mt-2 rounded-md border bg-background p-3" data-testid="playbook-summary">
      {showName && <p className="mb-1.5 text-xs font-medium text-muted-foreground">{t('timeline.playbookNamed', { name: summary.name })}</p>}
      <dl className="grid grid-cols-[minmax(0,10rem)_1fr] gap-x-3 gap-y-1 text-sm">
        {summary.entries.map((e) => (
          <div key={e.label} className="contents">
            <dt className="truncate text-muted-foreground" title={e.label}>
              {e.label}
            </dt>
            <dd className="min-w-0 break-words">{e.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** Compact segmented control; clicking the active choice clears it again. */
function AppointmentOutcomeControl({ id, value, onChanged }: { id: number; value: AppointmentOutcome | null; onChanged: () => void }) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const choose = (outcome: AppointmentOutcome) => {
    setBusy(true);
    api
      .setAppointmentOutcome(id, { outcome: outcome === value ? null : outcome })
      .then(onChanged)
      .catch(() => toast.error(t('appt.outcomeFailed')))
      .finally(() => {
        setBusy(false);
      });
  };
  return (
    <div role="group" aria-label={t('appt.outcomeLabel')} className="mt-1.5 inline-flex flex-wrap gap-1" data-testid="appointment-outcome">
      {APPOINTMENT_OUTCOMES.map((o) => (
        <button
          key={o}
          type="button"
          aria-pressed={value === o}
          disabled={busy}
          onClick={() => {
            choose(o);
          }}
          className={cn(
            'h-6 cursor-pointer rounded-md border px-2 text-xs font-medium transition-colors disabled:cursor-wait',
            value === o ? 'border-primary bg-primary text-primary-foreground' : 'bg-background text-muted-foreground hover:bg-muted hover:text-foreground',
          )}
        >
          {t(`appt.outcome.${o}`)}
        </button>
      ))}
    </div>
  );
}

function callTitle(item: Extract<TimelineItem, { type: 'call' }>): { icon: typeof PhoneOutgoing; title: MessageKey } {
  const kind = item.recordings[0]?.kind;
  if (kind === 'mailbox') return { icon: Voicemail, title: 'recording.mailbox' };
  if (item.direction === 'inbound') return { icon: PhoneIncoming, title: 'recording.rueckruf' };
  return { icon: PhoneOutgoing, title: 'recording.anruf' };
}

function Row({ icon: Icon, tone, title, meta, at, zone, muted = false, children }: {
  icon: typeof PhoneOutgoing;
  tone: string;
  title: string;
  meta: string[];
  at: string;
  zone: ZoneMode;
  muted?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <li className={cn('relative grid grid-cols-[28px_1fr] gap-3 pb-5 last:pb-0', muted && 'opacity-60')} data-muted={muted || undefined}>
      <span className="absolute top-8 bottom-0 left-[13px] w-px bg-border" aria-hidden />
      <span className={cn('z-10 flex size-7 items-center justify-center rounded-full', tone)}>
        <Icon className="size-3.5" />
      </span>
      <div className="min-w-0 pt-0.5">
        <div className="flex items-baseline gap-3">
          <p className="min-w-0 flex-1 text-sm">
            <span className="font-medium">{title}</span>
            {meta.length > 0 && <span className="text-muted-foreground"> · {meta.join(' · ')}</span>}
          </p>
          <time dateTime={at} className="shrink-0 text-xs text-muted-foreground tabular-nums">
            {formatDateTime(at, zone)} {zoneLabel(zone)}
          </time>
        </div>
        {children}
      </div>
    </li>
  );
}

export function Timeline({ items, zone, onChanged }: { items: TimelineItem[] | null; zone: ZoneMode; onChanged: () => void }) {
  const { t } = useI18n();
  if (items === null) {
    return (
      <div className="space-y-5" aria-busy>
        {[0, 1, 2].map((i) => (
          <div key={i} className="grid grid-cols-[28px_1fr] gap-3">
            <Skeleton className="size-7 rounded-full" />
            <div className="space-y-2 pt-1">
              <Skeleton className="h-3.5 w-1/2" />
              <Skeleton className="h-9 w-full max-w-xl" />
            </div>
          </div>
        ))}
      </div>
    );
  }
  if (items.length === 0) {
    return (
      <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
        <p className="font-medium text-foreground">{t('timeline.empty')}</p>
        <p className="mt-1">{t('timeline.emptyHint')}</p>
      </div>
    );
  }
  return (
    <ol className="[&>li:last-child>span:first-child]:hidden" data-testid="timeline">
      {items.map((item) => {
        if (item.type === 'call') {
          const { icon, title } = callTitle(item);
          const meta = [
            item.outcome ? t(`outcome.${item.outcome}`) : item.direction === 'outbound' ? t('outcome.pending') : null,
            item.durationS ? formatDuration(item.durationS) : null,
            item.disposition ? t(`disposition.${item.disposition}`) : null,
          ].filter((m): m is string => m !== null);
          return (
            <Row key={item.key} icon={icon} tone="bg-primary/10 text-primary" title={t(title)} meta={meta} at={item.at} zone={zone}>
              {item.playbooks.map((p) => (
                <PlaybookAnswers key={p.runId} summary={p} showName />
              ))}
              {item.recordings.map((r) => (
                <Recording key={r.sid} rec={r} />
              ))}
            </Row>
          );
        }
        if (item.type === 'note') {
          return (
            <Row key={item.key} icon={StickyNote} tone="bg-amber-100 text-amber-800" title={t('timeline.note')} meta={[]} at={item.at} zone={zone}>
              <p className="mt-1 text-sm whitespace-pre-wrap">{item.body}</p>
            </Row>
          );
        }
        if (item.type === 'playbook') {
          return (
            <Row key={item.key} icon={ListChecks} tone="bg-sky-100 text-sky-800" title={t('timeline.playbook')} meta={[item.summary.name]} at={item.at} zone={zone}>
              <PlaybookAnswers summary={item.summary} showName={false} />
            </Row>
          );
        }
        if (item.type === 'stage_change') {
          const label = `${item.from ? t(`stage.${item.from}`) : t('stage.new')} → ${t(`stage.${item.to}`)}`;
          return (
            <Row key={item.key} icon={ArrowRightLeft} tone="bg-slate-100 text-slate-600" title={t('timeline.stage')} meta={[label]} at={item.at} zone={zone}>
              {item.reason && <p className="mt-1 text-sm text-muted-foreground">{t('timeline.reason', { reason: item.reason })}</p>}
            </Row>
          );
        }
        const noShow = item.outcome === 'nicht_erschienen';
        return (
          <Row
            key={item.key}
            icon={CalendarDays}
            tone={noShow ? 'bg-slate-100 text-slate-500' : 'bg-emerald-100 text-emerald-800'}
            title={t('appt.timelineTitle', { kind: t(`appointmentKind.${item.kind}`) })}
            meta={[`${formatDateTime(item.startsAt, zone)} ${zoneLabel(zone)}`]}
            at={item.at}
            zone={zone}
            muted={noShow}
          >
            {item.note && <p className="mt-1 text-sm">{item.note}</p>}
            <AppointmentOutcomeControl id={item.id} value={item.outcome} onChanged={onChanged} />
          </Row>
        );
      })}
    </ol>
  );
}
