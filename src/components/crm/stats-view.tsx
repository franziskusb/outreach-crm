'use client';
import { useEffect, useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ComposedChart, Line, XAxis, YAxis } from 'recharts';
import { useI18n } from '@/components/i18n/i18n-provider';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/ui/chart';
import { Skeleton } from '@/components/ui/skeleton';
import type { StatsResponse } from '@/lib/api';
import { api } from '@/lib/client';
import { OUTCOMES } from '@/lib/domain';
import type { MessageKey, Vars } from '@/lib/i18n';

const OUTCOME_COLORS = ['var(--chart-2)', 'var(--chart-3)', 'var(--chart-5)', 'var(--chart-4)', 'var(--chart-6)'] as const;
type T = (key: MessageKey, vars?: Vars) => string;
const chartConfigs = (t: T) => ({
  outcome: {
    ...Object.fromEntries(OUTCOMES.map((o, i) => [o, { label: t(`outcome.${o}`), color: OUTCOME_COLORS[i] }])),
    offen: { label: t('stats.statusOpen'), color: '#cbd5e1' },
  } satisfies ChartConfig,
  count: { count: { label: t('stats.count'), color: 'var(--chart-1)' } } satisfies ChartConfig,
  daily: {
    rate: { label: t('stats.rate'), color: 'var(--chart-1)' },
    settings: { label: t('stats.settings'), color: 'var(--chart-2)' },
  } satisfies ChartConfig,
});

/** "2026-12-10" as a short day in the UI locale (10.12. / 10/12). */
const shortDay = (day: string, locale: string) =>
  new Intl.DateTimeFormat(locale, { day: '2-digit', month: '2-digit', timeZone: 'UTC' }).format(new Date(`${day}T12:00:00Z`));
const percent = (n: number, locale: string) => new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 }).format(n);

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <Card className="gap-1 py-4">
      <CardContent className="px-4">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
      </CardContent>
    </Card>
  );
}

type Step = { title: string; rate: { label: string; value: number | null; hint?: string }; counts: { label: string; value: number }[] };

/** Course funnel: one column per step, headline rate on top, the counts it is built from below. */
function SalesFunnel({ sales }: { sales: StatsResponse['sales'] }) {
  const { t, n, locale } = useI18n();
  const rate = (v: number | null) => (v === null ? '–' : percent(v, locale));
  const steps: Step[] = [
    {
      title: t('stats.step.calls'),
      rate: { label: t('stats.reachRate'), value: sales.reachRate },
      counts: [
        { label: t('stats.dials'), value: sales.calls },
        { label: t('stats.decisionMakers'), value: sales.decisionMakers },
      ],
    },
    {
      title: t('stats.step.settings'),
      rate: { label: t('stats.showRate'), value: sales.showRate, hint: t('stats.showTarget') },
      counts: [
        { label: t('stats.booked'), value: sales.settingsBooked },
        { label: t('stats.held'), value: sales.settingsHeld },
        { label: t('stats.noShow'), value: sales.settingsNoShow },
      ],
    },
    {
      title: t('stats.step.scheduling'),
      rate: { label: t('stats.schedulingRate'), value: sales.schedulingRate },
      counts: [
        { label: t('stats.closingsBooked'), value: sales.closingsBooked },
        { label: t('stats.settingsHeld'), value: sales.settingsHeld },
      ],
    },
    {
      title: t('stats.step.closing'),
      rate: { label: t('stats.closeRate'), value: sales.closeRate },
      counts: [
        { label: t('stats.closingsHeld'), value: sales.closingsHeld },
        { label: t('stats.sold'), value: sales.sold },
      ],
    },
  ];
  return (
    <Card className="gap-4" data-testid="sales-funnel">
      <CardHeader>
        <CardTitle className="text-sm">{t('stats.sales')}</CardTitle>
        <CardDescription>{t('stats.salesHint')}</CardDescription>
      </CardHeader>
      <CardContent>
        <ol className="grid gap-x-6 gap-y-6 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((s, i) => (
            <li key={s.title} className="min-w-0 border-t pt-3 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-4 lg:first:border-l-0 lg:first:pl-0">
              <p className="text-xs font-medium text-muted-foreground">
                <span className="tabular-nums">{i + 1}.</span> {s.title}
              </p>
              <p className="mt-2 text-xs text-muted-foreground">{s.rate.label}</p>
              <p className="text-2xl font-semibold tabular-nums">{rate(s.rate.value)}</p>
              {s.rate.hint && <p className="text-xs text-muted-foreground">{s.rate.hint}</p>}
              <dl className="mt-3 grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 text-sm">
                {s.counts.map((c) => (
                  <div key={c.label} className="contents">
                    <dt className="min-w-0 text-muted-foreground">{c.label}</dt>
                    <dd className="text-right font-medium tabular-nums">{n(c.value)}</dd>
                  </div>
                ))}
              </dl>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}

function ChartCard({ title, description, children, empty }: { title: string; description: string; children: React.ReactNode; empty: boolean }) {
  const { t } = useI18n();
  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle className="text-sm">{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        {empty ? (
          <div className="flex h-56 items-center justify-center rounded-md border border-dashed text-sm text-muted-foreground">
            {t('stats.noData')}
          </div>
        ) : (
          children
        )}
      </CardContent>
    </Card>
  );
}

export function StatsView() {
  const { t, n, locale } = useI18n();
  const configs = useMemo(() => chartConfigs(t), [t]);
  const day = (v: unknown) => (typeof v === 'string' ? shortDay(v, locale) : String(v));
  const pct = (v: number) => percent(v, locale);
  const [stats, setStats] = useState<StatsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api
      .stats()
      .then(setStats)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : null));
  }, []);

  if (error !== null) return <p className="p-8 text-sm text-destructive">{error || t('stats.unavailable')}</p>;
  if (!stats) {
    return (
      <div className="grid gap-4 p-4 md:grid-cols-2 md:p-6">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-72" />
        ))}
      </div>
    );
  }

  const { totals } = stats;
  const funnel = stats.funnel.map((f) => ({ ...f, label: t(`stage.${f.stage}`) }));
  const dispositions = stats.dispositions.map((d) => ({ ...d, label: t(`disposition.${d.disposition}`) }));
  const noCalls = stats.callsPerDay.length === 0;

  return (
    <div className="min-h-0 flex-1 overflow-y-auto" data-testid="stats">
      <div className="mx-auto grid max-w-6xl grid-cols-1 gap-4 p-4 md:p-6">
        <div>
          <h1 className="text-lg font-semibold">{t('stats.title')}</h1>
          <p className="text-sm text-muted-foreground">{t('stats.subtitle')}</p>
        </div>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <Kpi label={t('stats.calls')} value={n(totals.calls)} />
          <Kpi label={t('stats.decisionMakers')} value={n(totals.decisionMakers)} />
          <Kpi label={t('stats.rate')} value={totals.calls ? pct(totals.decisionMakers / totals.calls) : '–'} />
          <Kpi label={t('stats.settings')} value={n(totals.settings)} />
        </div>
        <SalesFunnel sales={stats.sales} />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <ChartCard title={t('stats.callsPerDay')} description={t('stats.callsPerDayHint')} empty={noCalls}>
            <ChartContainer config={configs.outcome} className="h-64 w-full">
              <BarChart data={stats.callsPerDay} accessibilityLayer>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="day" tickFormatter={day} tickLine={false} axisLine={false} />
                <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={28} />
                <ChartTooltip content={<ChartTooltipContent labelFormatter={day} />} />
                <ChartLegend content={<ChartLegendContent className="flex-wrap gap-x-4 gap-y-1 [&>div]:whitespace-nowrap" />} />
                {[...OUTCOMES, 'offen' as const].map((o, i, all) => (
                  <Bar key={o} dataKey={o} stackId="a" fill={`var(--color-${o})`} radius={i === all.length - 1 ? [4, 4, 0, 0] : 0} />
                ))}
              </BarChart>
            </ChartContainer>
          </ChartCard>
          <ChartCard title={t('stats.dispositions')} description={t('stats.dispositionsHint')} empty={dispositions.every((d) => d.count === 0)}>
            <ChartContainer config={configs.count} className="h-64 w-full">
              <BarChart data={dispositions} accessibilityLayer>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="label" tickLine={false} axisLine={false} />
                <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={28} />
                <ChartTooltip content={<ChartTooltipContent hideLabel />} />
                <Bar dataKey="count" fill="var(--color-count)" radius={4} />
              </BarChart>
            </ChartContainer>
          </ChartCard>
          <ChartCard title={t('stats.pipeline')} description={t('stats.pipelineHint')} empty={funnel.every((f) => f.count === 0)}>
            <ChartContainer config={configs.count} className="w-full" style={{ height: funnel.length * 28 + 16, aspectRatio: 'auto' }}>
              <BarChart data={funnel} layout="vertical" margin={{ left: 8, right: 24 }} accessibilityLayer>
                <XAxis type="number" hide />
                {/* Wide enough for the longest stage label on one line ("In Bearbeitung", "Closing Call 2"). */}
                <YAxis type="category" dataKey="label" width={140} interval={0} tick={{ fontSize: 12 }} tickLine={false} axisLine={false} />
                <ChartTooltip content={<ChartTooltipContent hideLabel />} />
                <Bar dataKey="count" fill="var(--color-count)" radius={4} barSize={16} label={{ position: 'right', className: 'fill-foreground text-xs' }} />
              </BarChart>
            </ChartContainer>
          </ChartCard>
          <ChartCard title={t('stats.daily')} description={t('stats.dailyHint')} empty={noCalls}>
            <ChartContainer config={configs.daily} className="h-64 w-full">
              <ComposedChart data={stats.daily} accessibilityLayer>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="day" tickFormatter={day} tickLine={false} axisLine={false} />
                <YAxis yAxisId="rate" tickFormatter={pct} domain={[0, 1]} tickLine={false} axisLine={false} width={52} />
                <YAxis yAxisId="settings" orientation="right" allowDecimals={false} tickLine={false} axisLine={false} width={28} />
                <ChartTooltip
                  content={
                    <ChartTooltipContent
                      labelFormatter={day}
                      formatter={(value, name) => (
                        <span className="flex w-full justify-between gap-4">
                          <span className="text-muted-foreground">{name === 'rate' ? t('stats.rate') : t('stats.settings')}</span>
                          <span className="font-medium tabular-nums">{name === 'rate' && typeof value === 'number' ? pct(value) : String(value)}</span>
                        </span>
                      )}
                    />
                  }
                />
                <ChartLegend content={<ChartLegendContent className="flex-wrap gap-x-4 gap-y-1 [&>div]:whitespace-nowrap" />} />
                <Bar yAxisId="settings" dataKey="settings" fill="var(--color-settings)" radius={[4, 4, 0, 0]} />
                <Line yAxisId="rate" dataKey="rate" stroke="var(--color-rate)" strokeWidth={2} dot={{ r: 3 }} type="monotone" />
              </ComposedChart>
            </ChartContainer>
          </ChartCard>
        </div>
      </div>
    </div>
  );
}
