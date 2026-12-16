'use client';
import { Keyboard, ListChecks, Menu, RefreshCw, Settings } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useI18n } from '@/components/i18n/i18n-provider';
import { LanguageToggle } from '@/components/i18n/language-toggle';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useMinute } from '@/hooks/use-minute';
import { useZoneMode } from '@/hooks/use-settings';
import type { DialerStatus } from '@/hooks/use-dialer';
import type { BalanceResponse } from '@/lib/api';
import { api } from '@/lib/client';
import { formatPhoneDisplay } from '@/lib/phone';
import { germanClock } from '@/lib/opening-hours';
import { ZONE_MODES, zoneLabel } from '@/lib/time';
import type { MessageKey } from '@/lib/i18n';
import { cn } from '@/lib/utils';

export const VIEWS = ['leads', 'table', 'stats'] as const;
export type View = (typeof VIEWS)[number];
const VIEW_LABEL: Record<View, MessageKey> = { leads: 'nav.leads', table: 'nav.table', stats: 'nav.stats' };

const DOT: Record<DialerStatus['state'], { className: string; label: MessageKey }> = {
  ready: { className: 'bg-emerald-400', label: 'status.ready' },
  connecting: { className: 'bg-slate-400 animate-pulse', label: 'status.connecting' },
  offline: { className: 'bg-slate-400', label: 'status.offline' },
  error: { className: 'bg-red-500', label: 'status.error' },
};

function useBalance(refreshKey: number) {
  const [balance, setBalance] = useState<BalanceResponse | null>(null);
  useEffect(() => {
    let alive = true;
    const load = () => {
      void api
        .balance()
        .then((b) => alive && setBalance(b))
        .catch(() => alive && setBalance(null));
    };
    // After a hangup Twilio needs a few seconds to bill the call.
    const first = setTimeout(load, refreshKey ? 5000 : 0);
    const every = setInterval(load, 5 * 60_000);
    return () => {
      alive = false;
      clearTimeout(first);
      clearInterval(every);
    };
  }, [refreshKey]);
  return balance;
}

type Props = { view: View; onView: (v: View) => void; status: DialerStatus; callsEnded: number; onSynced: () => void };

export function TopBar({ view, onView, status, callsEnded, onSynced }: Props) {
  const { t, n } = useI18n();
  const [zone, setZone] = useZoneMode();
  const balance = useBalance(callsEnded);
  const [syncing, setSyncing] = useState(false);
  const dot = DOT[status.state];

  const sync = async () => {
    setSyncing(true);
    try {
      const r = await api.sync();
      toast.success(r.new ? (r.new === 1 ? t('sync.newOne') : t('sync.newMany', { n: r.new })) : t('sync.none'));
      onSynced();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('sync.failed'));
    } finally {
      setSyncing(false);
    }
  };

  return (
    <header className="flex h-12 shrink-0 items-center gap-1.5 bg-navy px-2 text-white sm:gap-4 sm:px-4">
      <MobileMenu view={view} onView={onView} status={status} />
      <span className="hidden text-sm font-semibold tracking-tight sm:inline">{t('app.name')}</span>
      <nav className="hidden items-center gap-0.5 md:flex" aria-label={t('nav.views')}>
        {VIEWS.map((v) => (
          <button
            key={v}
            onClick={() => onView(v)}
            className={cn(
              'h-8 rounded-md px-2.5 text-sm text-white/70 transition-colors hover:bg-white/10 hover:text-white',
              view === v && 'bg-white/15 text-white',
            )}
            aria-current={view === v ? 'page' : undefined}
          >
            {t(VIEW_LABEL[v])}
          </button>
        ))}
        <Link
          href="/playbooks"
          className="inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-sm whitespace-nowrap text-white/70 transition-colors hover:bg-white/10 hover:text-white"
        >
          <ListChecks className="size-4" />
          {t('nav.playbooks')}
        </Link>
      </nav>
      <div className="ml-auto flex items-center gap-1 sm:gap-3">
        <GermanTime />
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="flex h-8 items-center gap-2 rounded-md px-1.5 text-sm tabular-nums" data-testid="status">
              <span className={cn('size-2 rounded-full', dot.className)} aria-hidden />
              <span className="hidden sm:inline">{formatPhoneDisplay(status.callerId) || t('status.phone')}</span>
            </span>
          </TooltipTrigger>
          <TooltipContent className="max-w-72">
            <p className="font-medium">{t(dot.label)}</p>
            {status.message && <p>{status.message}</p>}
            <p>{t('status.regions', { edge: status.edge ?? 'frankfurt' })}</p>
          </TooltipContent>
        </Tooltip>
        {balance && (
          <Tooltip>
            <TooltipTrigger asChild>
              <span
                className={cn('text-sm whitespace-nowrap tabular-nums', balance.balance < 5 ? 'font-semibold text-red-300' : 'text-white/80')}
              >
                {n(balance.balance, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}{' '}
                {balance.currency}
              </span>
            </TooltipTrigger>
            <TooltipContent>{t('status.balance')}</TooltipContent>
          </Tooltip>
        )}
        <div className="flex h-7 items-center rounded-md bg-white/10 p-0.5 text-xs" role="group" aria-label={t('zone.label')}>
          {ZONE_MODES.map((z) => (
            <button
              key={z}
              onClick={() => setZone(z)}
              aria-pressed={zone === z}
              className={cn(
                'h-6 rounded px-2 text-white/70 transition-colors hover:text-white',
                zone === z && 'bg-white text-navy hover:text-navy',
              )}
            >
              {zoneLabel(z)}
            </button>
          ))}
        </div>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              size="icon-sm"
              variant="ghost"
              className="text-white/80 hover:bg-white/10 hover:text-white"
              onClick={() => void sync()}
              disabled={syncing}
              aria-label={t('sync.button')}
            >
              <RefreshCw className={cn(syncing && 'animate-spin')} />
            </Button>
          </TooltipTrigger>
          <TooltipContent>{t('sync.button')}</TooltipContent>
        </Tooltip>
        <LanguageToggle className="hidden md:flex" />
        <Tooltip>
          <TooltipTrigger asChild>
            <Button asChild size="icon-sm" variant="ghost" className="hidden text-white/80 hover:bg-white/10 hover:text-white md:inline-flex">
              <Link href="/settings" aria-label={t('nav.settings')}>
                <Settings />
              </Link>
            </Button>
          </TooltipTrigger>
          <TooltipContent>{t('nav.settings')}</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="hidden size-8 items-center justify-center text-white/60 md:flex" aria-label={t('shortcuts.label')}>
              <Keyboard className="size-4" />
            </span>
          </TooltipTrigger>
          <TooltipContent>
            <ShortcutList />
          </TooltipContent>
        </Tooltip>
      </div>
    </header>
  );
}

/** Always Germany time, independent of the zone switch. */
function GermanTime() {
  const { t } = useI18n();
  const now = useMinute();
  if (now.getTime() === 0) return null;
  return (
    <span className="hidden items-baseline gap-1.5 text-sm whitespace-nowrap xl:flex" data-testid="german-time">
      <span className="text-white/60">{t('zone.germany')}</span>
      <span className="font-semibold tabular-nums">{germanClock(now).time}</span>
    </span>
  );
}

export const SHORTCUTS = [
  ['C', 'shortcuts.call'],
  ['N', 'shortcuts.next'],
  ['/', 'shortcuts.search'],
] as const satisfies readonly (readonly [string, MessageKey])[];

export function ShortcutList() {
  const { t } = useI18n();
  return (
    <ul className="grid gap-1">
      {SHORTCUTS.map(([key, label]) => (
        <li key={key} className="flex items-center gap-2">
          <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded border bg-muted px-1 font-mono text-[11px] text-foreground">
            {key}
          </kbd>
          {t(label)}
        </li>
      ))}
    </ul>
  );
}

/** Below md the views, the playbook editor and the own caller number live in a sheet. */
function MobileMenu({ view, onView, status }: { view: View; onView: (v: View) => void; status: DialerStatus }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const dot = DOT[status.state];
  const item = 'flex h-11 w-full items-center rounded-md px-3 text-left text-sm font-medium hover:bg-muted';
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button size="icon-sm" variant="ghost" className="text-white hover:bg-white/10 hover:text-white md:hidden" aria-label={t('nav.menu')}>
          <Menu />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="w-72 gap-0 p-0">
        <SheetHeader className="border-b">
          <SheetTitle>{t('app.name')}</SheetTitle>
          <SheetDescription className="flex items-center gap-2 tabular-nums">
            <span className={cn('size-2 rounded-full', dot.className)} aria-hidden />
            {formatPhoneDisplay(status.callerId) || t('status.phone')} · {t(dot.label)}
          </SheetDescription>
        </SheetHeader>
        <nav className="grid gap-0.5 p-2" aria-label={t('nav.views')}>
          {VIEWS.map((v) => (
            <button
              key={v}
              className={cn(item, view === v && 'bg-accent hover:bg-accent')}
              aria-current={view === v ? 'page' : undefined}
              onClick={() => {
                onView(v);
                setOpen(false);
              }}
            >
              {t(VIEW_LABEL[v])}
            </button>
          ))}
          <Link href="/playbooks" className={cn(item, 'gap-2')}>
            <ListChecks className="size-4" />
            {t('nav.playbooks')}
          </Link>
          <Link href="/settings" className={cn(item, 'gap-2')}>
            <Settings className="size-4" />
            {t('nav.settings')}
          </Link>
        </nav>
        <div className="flex items-center justify-between border-t px-5 py-3 text-sm">
          <span className="text-muted-foreground">{t('lang.label')}</span>
          <LanguageToggle tone="light" />
        </div>
      </SheetContent>
    </Sheet>
  );
}
