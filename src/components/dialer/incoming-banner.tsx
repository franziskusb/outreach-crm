'use client';
import { Phone, PhoneOff } from 'lucide-react';
import { useI18n } from '@/components/i18n/i18n-provider';
import { Button } from '@/components/ui/button';
import type { IncomingCall } from '@/hooks/use-dialer';
import { formatPhoneDisplay, normalizePhone } from '@/lib/phone';

export function IncomingBanner({ call, onAccept, onDecline }: { call: IncomingCall; onAccept: () => void; onDecline: () => void }) {
  const { t } = useI18n();
  return (
    <div
      role="alertdialog"
      aria-label={t('call.incoming')}
      className="fixed inset-x-3 top-3 z-50 mx-auto flex max-w-md items-center gap-3 rounded-xl bg-navy p-3 pl-4 text-white shadow-2xl animate-in slide-in-from-top-4"
    >
      <span className="relative flex size-9 shrink-0 items-center justify-center rounded-full bg-emerald-500">
        <span className="absolute inset-0 animate-ping rounded-full bg-emerald-500/60" aria-hidden />
        <Phone className="relative size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-xs text-white/60">{t('call.callback')}</p>
        <p className="truncate text-sm font-semibold">{call.lead?.name ?? (formatPhoneDisplay(normalizePhone(call.from)) || call.from)}</p>
      </div>
      <Button size="sm" className="bg-emerald-500 text-white hover:bg-emerald-600" onClick={onAccept}>
        <Phone />
        {t('call.accept')}
      </Button>
      <Button size="icon-sm" variant="destructive" onClick={onDecline} aria-label={t('call.decline')}>
        <PhoneOff />
      </Button>
    </div>
  );
}
