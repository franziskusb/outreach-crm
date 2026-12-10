'use client';
import { RotateCcw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useI18n } from '@/components/i18n/i18n-provider';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { usePlaybooks } from '@/hooks/use-playbooks';
import type { Lead, Playbook, PlaybookRun } from '@/lib/api';
import { api } from '@/lib/client';
import { SALES_STAGES } from '@/lib/domain';
import type { AnswerValue, Answers, PlaybookPurpose } from '@/lib/playbook';
import { PlaybookRunner } from './playbook-runner';

function defaultPurpose(lead: Lead): PlaybookPurpose {
  return (SALES_STAGES as readonly string[]).includes(lead.stage) ? 'setting' : 'gatekeeper';
}

type SaveState = 'idle' | 'saving' | 'saved' | 'error';

/** The "Leitfaden": pick a playbook, fill it during the call, answers autosave to a run. */
export function PlaybookPanel({ lead, callSid }: { lead: Lead; callSid: string | null }) {
  const { t } = useI18n();
  const data = usePlaybooks();
  const [runs, setRuns] = useState<PlaybookRun[] | null>(null);
  const [playbookId, setPlaybookId] = useState<number | null>(null);
  // Playbooks the user restarted: ignore their earlier runs; the counter remounts the session.
  const [restarted, setRestarted] = useState<{ ids: number[]; count: number }>({ ids: [], count: 0 });

  useEffect(() => {
    let alive = true;
    api
      .runs(lead.id)
      .then((r) => alive && setRuns(r.runs))
      .catch(() => alive && setRuns([]));
    return () => {
      alive = false;
    };
  }, [lead.id]);

  if (!data || !runs) {
    return (
      <div className="grid gap-3" aria-busy>
        <Skeleton className="h-9 w-64" />
        <Skeleton className="h-7 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  }
  if (data.playbooks.length === 0) return <p className="text-sm text-muted-foreground">{t('playbook.none')}</p>;
  const latestRun = runs[0];
  const chosen =
    data.playbooks.find((p) => p.id === playbookId) ??
    data.playbooks.find((p) => p.id === latestRun?.playbookId) ??
    data.playbooks.find((p) => p.purpose === defaultPurpose(lead)) ??
    data.playbooks[0];
  if (!chosen) return null;
  // Continue the latest run of this playbook unless it belongs to another call.
  const run = restarted.ids.includes(chosen.id)
    ? null
    : (runs.find((r) => r.playbookId === chosen.id && (r.callSid === null || callSid === null || r.callSid === callSid)) ?? null);

  return (
    <PlaybookSession
      key={`${chosen.id}-${restarted.count}`}
      lead={lead}
      playbooks={data.playbooks}
      playbook={chosen}
      me={data.me}
      run={run}
      callSid={callSid}
      onPick={setPlaybookId}
      onRunSaved={(saved) => setRuns((all) => [saved, ...(all ?? []).filter((r) => r.id !== saved.id)])}
      onRestart={() => setRestarted((r) => ({ ids: [...r.ids, chosen.id], count: r.count + 1 }))}
    />
  );
}

function PlaybookSession(props: {
  lead: Lead;
  playbooks: Playbook[];
  playbook: Playbook;
  me: { name: string };
  run: PlaybookRun | null;
  callSid: string | null;
  onPick: (id: number) => void;
  onRunSaved: (run: PlaybookRun) => void;
  onRestart: () => void;
}) {
  const { lead, playbooks, playbook, me, run, callSid, onPick, onRunSaved, onRestart } = props;
  const { t } = useI18n();
  const [answers, setAnswers] = useState<Answers>(run?.answers ?? {});
  const [save, setSave] = useState<SaveState>('idle');
  const runIdRef = useRef<number | null>(run?.id ?? null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef<Answers | null>(null);

  const flush = async () => {
    const next = pending.current;
    if (!next) return;
    pending.current = null;
    setSave('saving');
    try {
      const saved =
        runIdRef.current === null
          ? (await api.createRun(lead.id, { playbookId: playbook.id, callSid, answers: next })).run
          : (await api.updateRun(runIdRef.current, { answers: next, callSid })).run;
      runIdRef.current = saved.id;
      setSave('saved');
      onRunSaved(saved);
    } catch {
      setSave('error');
    }
  };
  const flushRef = useRef(flush);
  useEffect(() => {
    flushRef.current = flush;
  });
  // Save what is pending when the lead or playbook changes.
  useEffect(() => () => void flushRef.current(), []);

  const onChange = (id: string, value: AnswerValue | undefined) => {
    setAnswers((prev) => {
      const next = Object.fromEntries(Object.entries(prev).filter(([k]) => k !== id));
      if (value !== undefined) next[id] = value;
      pending.current = next;
      return next;
    });
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void flushRef.current(), 600);
  };

  return (
    <div className="grid gap-4" data-testid="playbook-panel">
      <div className="flex items-center gap-2">
        <Select value={String(playbook.id)} onValueChange={(v) => onPick(Number(v))}>
          <SelectTrigger className="h-9 min-w-0 flex-1" aria-label={t('playbook.choose')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent position="popper">
            {playbooks.map((p) => (
              <SelectItem key={p.id} value={String(p.id)}>
                {p.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <span className="ml-auto text-xs text-muted-foreground tabular-nums" aria-live="polite" data-testid="playbook-save">
          {save === 'saving' ? t('playbook.saving') : save === 'saved' ? t('playbook.saved') : save === 'error' ? t('playbook.notSaved') : ''}
        </span>
        {run && (
          <Button variant="ghost" size="icon-sm" onClick={onRestart} aria-label={t('playbook.restart')} title={t('playbook.restart')}>
            <RotateCcw />
          </Button>
        )}
      </div>
      <PlaybookRunner
        definition={playbook.definition}
        answers={answers}
        onChange={onChange}
        ctx={{ lead: { name: lead.name, owner: lead.owner }, me }}
      />
    </div>
  );
}
