import type { Lead } from './api';
import { isStage, OPEN_STAGES, type Stage } from './domain';
import { isDue } from './time';

export const QUICK_FILTERS = ['open', 'due', 'appointments', 'all'] as const;
export type QuickFilter = (typeof QUICK_FILTERS)[number];
export type ListFilter = { kind: QuickFilter } | { kind: 'stage'; stage: Stage };

export function parseFilter(raw: string | null): ListFilter {
  if (raw?.startsWith('stage:')) {
    const stage = raw.slice(6);
    if (isStage(stage)) return { kind: 'stage', stage };
  }
  const quick = QUICK_FILTERS.find((f) => f === raw);
  return { kind: quick ?? 'open' };
}

export function serializeFilter(filter: ListFilter): string {
  return filter.kind === 'stage' ? `stage:${filter.stage}` : filter.kind;
}

export function matchesFilter(lead: Lead, filter: ListFilter, now: Date): boolean {
  switch (filter.kind) {
    case 'open':
      return lead.isTest || OPEN_STAGES.includes(lead.stage);
    case 'due':
      return isDue(lead.nextContactAt, now);
    case 'appointments':
      return lead.nextAppointment !== null;
    case 'all':
      return true;
    case 'stage':
      return lead.stage === filter.stage;
  }
}

function normalize(s: string): string {
  return s.toLocaleLowerCase('de').normalize('NFD').replace(/\p{Diacritic}/gu, '');
}

export function matchesSearch(lead: Lead, query: string): boolean {
  const q = normalize(query.trim());
  if (!q) return true;
  const digits = q.replace(/\D/g, '');
  const hay = normalize([lead.name, lead.owner, lead.trades, lead.city].filter(Boolean).join(' '));
  if (q.split(/\s+/).every((word) => hay.includes(word))) return true;
  return digits.length >= 4 && (lead.phoneE164 ?? '').replace(/\D/g, '').includes(digits.replace(/^0/, ''));
}

export function applyFilters(leads: readonly Lead[], filter: ListFilter, query: string, now: Date): Lead[] {
  const out = leads.filter((l) => matchesFilter(l, filter, now) && matchesSearch(l, query));
  if (filter.kind === 'due') out.sort((a, b) => (a.nextContactAt ?? '').localeCompare(b.nextContactAt ?? ''));
  if (filter.kind === 'appointments') {
    out.sort((a, b) => (a.nextAppointment?.startsAt ?? '').localeCompare(b.nextAppointment?.startsAt ?? ''));
  }
  return out;
}

/** The lead after `currentId` in the list as it was before saving (the current lead may drop out of it). */
export function nextLeadId(visibleBeforeSave: readonly Lead[], currentId: number): number | null {
  const i = visibleBeforeSave.findIndex((l) => l.id === currentId);
  return visibleBeforeSave[i + 1]?.id ?? null;
}

export function countBy(leads: readonly Lead[], now: Date) {
  const stages = new Map<Stage, number>();
  for (const l of leads) if (!l.isTest) stages.set(l.stage, (stages.get(l.stage) ?? 0) + 1);
  return {
    stages,
    quick: Object.fromEntries(
      QUICK_FILTERS.map((f) => [f, leads.filter((l) => matchesFilter(l, { kind: f }, now)).length]),
    ),
  };
}
