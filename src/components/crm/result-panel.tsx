'use client';
import { useState } from 'react';
import { toast } from 'sonner';
import { useI18n } from '@/components/i18n/i18n-provider';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type { EndedCall } from '@/hooks/use-dialer';
import type { Lead } from '@/lib/api';
import { api } from '@/lib/client';
import {
  DISPOSITIONS,
  STAGE_REQUIRES_NEXT_CONTACT,
  STAGE_REQUIRES_REASON,
  validateStageChange,
  type Disposition,
  type Stage,
} from '@/lib/domain';
import { utcToWallTime, wallTimeToUtc, zoneFor, type ZoneMode } from '@/lib/time';
import { cn } from '@/lib/utils';
import { AppointmentDialog } from './appointment-dialog';
import { DateTimePicker } from './datetime-picker';
import { StageSelect } from './stage-select';

const QUICK_NEXT = [
  { label: 'result.tomorrow', days: 1 },
  { label: 'result.plus3', days: 3 },
  { label: 'result.plusWeek', days: 7 },
] as const;

function inDays(days: number, zone: ZoneMode): string | null {
  const tz = zoneFor(zone);
  const today = utcToWallTime(new Date().toISOString(), tz).slice(0, 10);
  const d = new Date(`${today}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return wallTimeToUtc(`${d.toISOString().slice(0, 10)}T09:00`, tz);
}

type Props = {
  lead: Lead;
  zone: ZoneMode;
  lastCall: EndedCall | null;
  onSaved: (lead: Lead, advance: boolean) => void;
  onAppointment: (lead: Lead) => void;
};

/** Disposition, note, stage and next contact after a call. Keyed by lead id, so it resets per lead. */
export function ResultPanel({ lead, zone, lastCall, onSaved, onAppointment }: Props) {
  const { t } = useI18n();
  const [disposition, setDisposition] = useState<Disposition | null>(
    lastCall && lastCall.seconds === 0 ? 'nicht_erreicht' : null,
  );
  const [stage, setStage] = useState<Stage>(lead.stage);
  const [nextContactAt, setNextContactAt] = useState<string | null>(lead.nextContactAt);
  const [reason, setReason] = useState(lead.disqualifyReason ?? '');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const needsNext = STAGE_REQUIRES_NEXT_CONTACT.includes(stage);
  const needsReason = STAGE_REQUIRES_REASON.includes(stage);

  const save = async (advance: boolean) => {
    const check = validateStageChange({ stage, nextContactAt, disqualifyReason: reason });
    if (!check.ok) {
      setError(t(`validation.${check.code}`));
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await api.saveResult(lead.id, {
        callSid: lastCall?.callSid ?? null,
        disposition,
        note,
        stage,
        nextContactAt,
        disqualifyReason: needsReason ? reason.trim() : null,
      });
      setNote('');
      toast.success(advance ? t('result.savedNext') : t('result.saved'));
      onSaved(res.lead, advance);
    } catch (e) {
      setError(e instanceof Error ? e.message : t('result.saveFailed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      className={cn('rounded-lg border bg-card p-4', lastCall && 'border-primary/50 ring-2 ring-primary/10')}
      aria-labelledby="result-title"
      data-testid="result-panel"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 id="result-title" className="text-sm font-semibold">
          {lastCall ? t('result.afterCall') : t('result.title')}
        </h2>
        <AppointmentDialog lead={lead} zone={zone} onCreated={onAppointment} />
      </div>
      <div className="grid gap-4">
        <div className="grid gap-1.5">
          <Label className="text-xs text-muted-foreground">{t('result.conversation')}</Label>
          <div className="grid grid-cols-3 gap-1 rounded-md bg-muted p-1" role="radiogroup" aria-label={t('result.conversation')}>
            {DISPOSITIONS.map((d) => (
              <button
                key={d}
                role="radio"
                aria-checked={disposition === d}
                onClick={() => setDisposition(disposition === d ? null : d)}
                className={cn(
                  'h-8 rounded px-2 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground',
                  disposition === d && 'bg-background text-foreground shadow-sm',
                )}
              >
                {t(`disposition.${d}`)}
              </button>
            ))}
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="grid content-start gap-1.5">
            <Label htmlFor="stage" className="text-xs text-muted-foreground">
              {t('result.stage')}
            </Label>
            <StageSelect id="stage" value={stage} onChange={setStage} />
          </div>
          <div className="grid content-start gap-1.5">
            <Label htmlFor="next-contact" className="text-xs text-muted-foreground">
              {t('result.nextContact')}{needsNext && <span className="text-destructive"> *</span>}
            </Label>
            <DateTimePicker
              id="next-contact"
              value={nextContactAt}
              onChange={setNextContactAt}
              zone={zone}
              invalid={needsNext && !nextContactAt && error !== null}
            />
            <div className="-ml-2 flex gap-0.5">
              {QUICK_NEXT.map((q) => (
                <Button key={q.label} type="button" variant="ghost" size="xs" className="px-2" onClick={() => setNextContactAt(inDays(q.days, zone))}>
                  {t(q.label)}
                </Button>
              ))}
            </div>
          </div>
        </div>
        {needsReason && (
          <div className="grid gap-1.5">
            <Label htmlFor="reason" className="text-xs text-muted-foreground">
              {t('result.reason')}<span className="text-destructive"> *</span>
            </Label>
            <Input id="reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t('result.reasonPlaceholder')} />
          </div>
        )}
        <div className="grid gap-1.5">
          <Label htmlFor="note" className="text-xs text-muted-foreground">
            {t('result.note')}
          </Label>
          <Textarea id="note" value={note} onChange={(e) => setNote(e.target.value)} rows={3} placeholder={t('result.notePlaceholder')} className="min-h-20 resize-y" />
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <p className="mr-auto min-h-5 text-sm text-destructive" role="alert">
            {error}
          </p>
          <Button variant="outline" onClick={() => void save(false)} disabled={saving}>
            {t('result.save')}
          </Button>
          <Button onClick={() => void save(true)} disabled={saving}>
            {t('result.saveNext')}
          </Button>
        </div>
      </div>
    </section>
  );
}
