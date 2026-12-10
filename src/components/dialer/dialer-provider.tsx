'use client';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useDialer } from '@/hooks/use-dialer';
import { useRecordCalls } from '@/hooks/use-settings';
import { dialerStore } from '@/lib/dialer-store';
import { ActiveCallStrip } from './active-call-strip';
import { IncomingBanner } from './incoming-banner';

/**
 * Mounted once in the root layout, so route changes never unmount the call UI.
 * The devices live in the module-level store; this only starts them and renders the global call UI.
 */
export function DialerProvider({ children }: { children: React.ReactNode }) {
  const dialer = useDialer();
  const router = useRouter();
  const [record] = useRecordCalls();
  const inCall = dialer.active !== null;

  useEffect(() => dialerStore().start(), []);
  useEffect(() => {
    dialerStore().record = record;
  }, [record]);
  useEffect(() => {
    if (!inCall) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [inCall]);

  return (
    <>
      {dialer.active && <ActiveCallStrip call={dialer.active} onHangup={dialer.hangup} onMute={dialer.toggleMute} />}
      <div className="min-h-0 flex-1">{children}</div>
      {dialer.incoming && (
        <IncomingBanner
          call={dialer.incoming}
          onAccept={() => {
            const leadId = dialer.incoming?.lead?.id;
            dialer.accept();
            if (leadId) router.push(`/?lead=${leadId}&m=detail`);
          }}
          onDecline={dialer.decline}
        />
      )}
    </>
  );
}
