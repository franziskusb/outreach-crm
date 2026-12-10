'use client';
import { useEffect, useState } from 'react';
import type { Playbook } from '@/lib/api';
import { api } from '@/lib/client';

type State = { playbooks: Playbook[]; me: { name: string } } | null;
let cache: Promise<NonNullable<State>> | null = null;

/** Playbooks change rarely; one fetch per page load, refreshed after edits via `invalidatePlaybooks`. */
export function usePlaybooks(): State {
  const [state, setState] = useState<State>(null);
  useEffect(() => {
    let alive = true;
    cache ??= api.playbooks();
    cache.then((s) => alive && setState(s)).catch(() => (cache = null));
    return () => {
      alive = false;
    };
  }, []);
  return state;
}

export function invalidatePlaybooks() {
  cache = null;
}
