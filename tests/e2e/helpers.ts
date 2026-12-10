import type { Page } from '@playwright/test';

/** Replaces the Twilio SDK and the Twilio-backed routes; nothing leaves the machine. */
export async function stubTwilio(page: Page) {
  await page.route('**/api/token', (r) =>
    r.fulfill({ json: { token: 'out', tokenIn: 'in', key: 'k', edge: 'frankfurt', callerId: '+493012345699' } }),
  );
  await page.route('**/api/balance', (r) => r.fulfill({ json: { balance: 12.5, currency: 'USD' } }));
  await page.route('**/api/frame-check**', (r) => {
    const url = new URL(r.request().url()).searchParams.get('url') ?? '';
    const blocked = url.includes('blocked-example');
    return r.fulfill({
      json: { allowed: !blocked, url, reason: blocked ? 'Die Website verbietet die Einbettung (X-Frame-Options: DENY).' : null },
    });
  });
  await page.route('https://pool-example.test/**', (r) =>
    r.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><body style="margin:0;font-family:system-ui"><header style="background:#0e7490;color:#fff;padding:48px 32px"><h1 style="margin:0">Pools nach Maß</h1><p>Beratung, Planung und Bau in Freising</p></header><main style="padding:32px"><h2>Unsere Leistungen</h2><p>Schwimmbecken, Technik, Wartung.</p></main></body>',
    }),
  );
  await page.addInitScript(() => {
    // Counters the navigation test reads; a full page reload would reset them.
    const stats = { devices: 0, destroyed: 0, connects: 0, disconnects: 0 };
    Object.assign(window, { __dialerStats: stats });
    type Fn = (...args: unknown[]) => void;
    class Emitter {
      private handlers = new Map<string, Fn[]>();
      on(e: string, fn: Fn) {
        this.handlers.set(e, [...(this.handlers.get(e) ?? []), fn]);
        return this;
      }
      emit(e: string, ...args: unknown[]) {
        (this.handlers.get(e) ?? []).forEach((fn) => fn(...args));
      }
    }
    class FakeCall extends Emitter {
      parameters: Record<string, string> = {};
      customParameters = new Map<string, string>();
      direction = 'OUTGOING';
      state = 'connecting';
      private muted = false;
      status() {
        return this.state;
      }
      accept() {}
      reject() {}
      disconnect() {
        stats.disconnects++;
        this.state = 'closed';
        this.emit('disconnect');
      }
      mute(m?: boolean) {
        this.muted = m ?? true;
      }
      isMuted() {
        return this.muted;
      }
    }
    class FakeDevice extends Emitter {
      constructor() {
        super();
        stats.devices++;
      }
      register() {
        setTimeout(() => this.emit('registered'), 10);
        return Promise.resolve();
      }
      connect() {
        stats.connects++;
        const call = new FakeCall();
        setTimeout(() => {
          call.parameters.CallSid = 'CA' + 'e2e'.padEnd(32, '0');
          call.emit('ringing');
        }, 50);
        setTimeout(() => {
          call.state = 'open';
          call.emit('accept');
        }, 120);
        return Promise.resolve(call);
      }
      updateToken() {}
      destroy() {
        stats.destroyed++;
      }
    }
    window.__DIALER_DEVICE_FACTORY__ = () => new FakeDevice();
  });
}

export type DialerStats = { devices: number; destroyed: number; connects: number; disconnects: number };
export const dialerStats = (page: Page) => page.evaluate(() => Reflect.get(window, '__dialerStats') as DialerStats);
