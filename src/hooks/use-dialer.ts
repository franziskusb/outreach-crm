'use client';
import { useSyncExternalStore } from 'react';
import { dialerStore, type DialerState } from '@/lib/dialer-store';

export type { ActiveCall, DialerStatus, EndedCall, IncomingCall } from '@/lib/dialer-store';

const SERVER_STATE: DialerState = {
  status: { state: 'connecting', message: null, edge: null, callerId: null },
  active: null,
  incoming: null,
  lastEnded: null,
  callError: null,
};

/** Read the tab-wide dialer; the devices themselves are started by DialerProvider in the root layout. */
export function useDialer() {
  const store = dialerStore();
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot, () => SERVER_STATE);
  return {
    ...state,
    dial: store.dial,
    hangup: store.hangup,
    toggleMute: store.toggleMute,
    accept: store.accept,
    decline: store.decline,
    setLeads: store.setLeads,
  };
}
export type Dialer = ReturnType<typeof useDialer>;
