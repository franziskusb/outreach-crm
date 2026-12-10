'use client';
import { Mic, MicOff, Phone, PhoneOff } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useI18n } from '@/components/i18n/i18n-provider';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import type { Dialer } from '@/hooks/use-dialer';
import { useRecordCalls } from '@/hooks/use-settings';
import type { Lead } from '@/lib/api';
import { cn } from '@/lib/utils';

function useTicker(active: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [active]);
  return now;
}

const clock = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** Mobile: pinned to the bottom edge for the thumb. Desktop: inline under the header. */
export function CallBar({ lead, dialer }: { lead: Lead; dialer: Dialer }) {
  const { t } = useI18n();
  const [record, setRecord] = useRecordCalls();
  const { active, status, callError, lastEnded } = dialer;
  const mine = active !== null && active.leadId === lead.id;
  const busyElsewhere = active !== null && !mine;
  const now = useTicker(mine && active.phase === 'open');
  const ready = status.state === 'ready' || status.state === 'error';

  let line: string;
  if (mine && active.phase === 'open' && active.startedAt) {
    line = `${record ? t('call.recording') : ''}${clock(now - active.startedAt)}${active.rtt ? t('call.ping', { ms: Math.round(active.rtt) }) : ''}`;
  } else if (mine) line = t('call.dialing');
  else if (busyElsewhere) line = t('call.busyElsewhere');
  else if (callError) line = callError;
  else if (lastEnded?.leadId === lead.id) {
    line = lastEnded.seconds
      ? t('call.endedAfter', { time: clock(lastEnded.seconds * 1000) })
      : t('call.notAnswered');
  } else if (!lead.phoneE164) line = t('call.noPhone');
  else if (!ready) line = status.message ?? t('call.twilioConnecting');
  else line = '';

  return (
    <div
      className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/95 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur md:static md:z-auto md:border-0 md:bg-transparent md:p-0 md:backdrop-blur-none"
      data-testid="call-bar"
    >
      <div className="flex items-center gap-3">
        {mine ? (
          <>
            <Button variant="destructive" size="lg" className="h-11 flex-1 md:flex-none" onClick={dialer.hangup}>
              <PhoneOff />
              {t('call.hangup')}
            </Button>
            <Button
              variant="outline"
              size="icon-lg"
              className="size-11"
              onClick={dialer.toggleMute}
              aria-pressed={active.muted}
              aria-label={active.muted ? t('call.unmute') : t('call.mute')}
            >
              {active.muted ? <MicOff /> : <Mic />}
            </Button>
          </>
        ) : (
          <Button
            size="lg"
            className="h-11 flex-1 bg-emerald-600 text-white hover:bg-emerald-700 md:flex-none md:px-8"
            disabled={!lead.phoneE164 || busyElsewhere || !ready}
            onClick={() => void dialer.dial(lead)}
          >
            <Phone />
            {t('call.call')}
          </Button>
        )}
        <div className="hidden min-w-0 flex-1 md:block">
          <p className={cn('truncate text-sm', mine ? 'font-medium tabular-nums' : 'text-muted-foreground', callError && !mine && 'text-destructive')}>
            {line}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Checkbox id="record" checked={record} onCheckedChange={(v) => setRecord(v === true)} disabled={mine} />
          <Label htmlFor="record" className="text-sm whitespace-nowrap">
            {t('call.record')}
          </Label>
        </div>
      </div>
      {line && <p className={cn('mt-2 truncate text-xs text-muted-foreground md:hidden', mine && 'tabular-nums')}>{line}</p>}
    </div>
  );
}
