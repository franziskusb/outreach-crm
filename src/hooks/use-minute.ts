import { useMemo, useSyncExternalStore } from 'react';

const MINUTE = 60_000;

function subscribe(onChange: () => void): () => void {
  let timer: ReturnType<typeof setTimeout>;
  const schedule = () => {
    timer = setTimeout(() => {
      onChange();
      schedule();
    }, MINUTE - (Date.now() % MINUTE));
  };
  schedule();
  return () => clearTimeout(timer);
}

/** The current full minute; the epoch while rendering on the server, so hydration never shows a stale time. */
export function useMinute(): Date {
  const minute = useSyncExternalStore(subscribe, () => Math.floor(Date.now() / MINUTE), () => 0);
  return useMemo(() => new Date(minute * MINUTE), [minute]);
}
