'use client';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useI18n } from '@/components/i18n/i18n-provider';
import type { Stage } from '@/lib/domain';
import { cn } from '@/lib/utils';

const TONE: Record<Stage, string> = {
  recherchiert: 'bg-slate-100 text-slate-700',
  geprueft: 'bg-sky-50 text-sky-800',
  in_bearbeitung: 'bg-blue-50 text-blue-800',
  ungeeignet: 'bg-zinc-100 text-zinc-500',
  sperrliste: 'bg-red-50 text-red-700',
  setting_termin: 'bg-indigo-50 text-indigo-800',
  follow_up: 'bg-violet-50 text-violet-800',
  qualifiziert: 'bg-amber-50 text-amber-800',
  closing_call: 'bg-blue-600 text-white',
  closing_call_2: 'bg-blue-700 text-white',
  verkauft: 'bg-emerald-600 text-white',
  nicht_verkauft: 'bg-zinc-200 text-zinc-700',
  unqualifiziert: 'bg-zinc-100 text-zinc-500',
};

export function StageBadge({ stage, className, tooltip = true }: { stage: Stage; className?: string; tooltip?: boolean }) {
  const { t } = useI18n();
  const badge = (
    <span
      title={tooltip ? undefined : t(`stage.${stage}.help`)}
      className={cn(
        'inline-flex h-5 shrink-0 items-center rounded-full px-2 text-[11px] font-medium whitespace-nowrap',
        TONE[stage],
        className,
      )}
    >
      {t(`stage.${stage}`)}
    </span>
  );
  if (!tooltip) return badge;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{badge}</TooltipTrigger>
      <TooltipContent>{t(`stage.${stage}.help`)}</TooltipContent>
    </Tooltip>
  );
}
