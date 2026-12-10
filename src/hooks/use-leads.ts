'use client';
import { useCallback, useEffect, useState } from 'react';
import type { Lead, TimelineItem } from '@/lib/api';
import { api } from '@/lib/client';
import { tActive } from '@/lib/i18n';

export function useLeads() {
  const [leads, setLeads] = useState<Lead[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api
      .leads()
      .then((r) => setLeads(r.leads))
      .catch((e: unknown) => setError(e instanceof Error ? e.message : tActive('list.loadFailed')));
  }, []);
  const replace = useCallback((lead: Lead) => {
    setLeads((all) => all?.map((l) => (l.id === lead.id ? lead : l)) ?? null);
  }, []);
  return { leads, error, replace };
}

/** Timeline of one lead with a manual reload; stale responses for other leads are dropped. */
export function useTimeline(leadId: number | null) {
  const [state, setState] = useState<{ leadId: number; items: TimelineItem[] } | null>(null);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (leadId === null) return;
    let alive = true;
    api
      .timeline(leadId)
      .then((r) => alive && setState({ leadId, items: r.items }))
      .catch(() => alive && setState({ leadId, items: [] }));
    return () => {
      alive = false;
    };
  }, [leadId, version]);
  const reload = useCallback(() => setVersion((v) => v + 1), []);
  return { items: state && state.leadId === leadId ? state.items : null, reload };
}
