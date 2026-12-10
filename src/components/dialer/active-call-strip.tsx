'use client';
import { ArrowRight, Mic, MicOff, PhoneOff } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useI18n } from '@/components/i18n/i18n-provider';
import { Button } from '@/components/ui/button';
import type { ActiveCall } from '@/lib/dialer-store';

const clock = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** Visible on every route while a call runs. */
export function ActiveCallStrip({ call, onHangup, onMute }: { call: ActiveCall; onHangup: () => void; onMute: () => void }) {
  const { t } = useI18n();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="flex h-10 shrink-0 items-center gap-2 bg-emerald-700 px-2 text-sm text-white sm:px-4" role="status" data-testid="active-call">
      <span className="size-2 shrink-0 animate-pulse rounded-full bg-white" aria-hidden />
      <span className="min-w-0 truncate font-medium">{call.leadName ?? t('call.unknownCaller')}</span>
      <span className="shrink-0 text-white/80 tabular-nums">
        {call.phase === 'open' && call.startedAt ? clock(now - call.startedAt) : t('call.dialing')}
      </span>
      <div className="ml-auto flex shrink-0 items-center gap-1">
        {call.leadId !== null && (
          <Button asChild variant="ghost" size="sm" className="text-white hover:bg-white/15 hover:text-white">
            <Link href={`/?lead=${call.leadId}&m=detail`}>
              {t('call.toLead')}
              <ArrowRight />
            </Link>
          </Button>
        )}
        <Button
          variant="ghost"
          size="icon-sm"
          className="text-white hover:bg-white/15 hover:text-white"
          onClick={onMute}
          aria-label={call.muted ? t('call.micOn') : t('call.mute')}
          aria-pressed={call.muted}
        >
          {call.muted ? <MicOff /> : <Mic />}
        </Button>
        <Button size="sm" className="bg-white text-red-700 hover:bg-white/90" onClick={onHangup}>
          <PhoneOff />
          <span className="hidden sm:inline">{t('call.hangup')}</span>
        </Button>
      </div>
    </div>
  );
}
