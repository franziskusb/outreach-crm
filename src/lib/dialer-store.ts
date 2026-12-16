import type { Lead } from '@/lib/api';
import { api } from '@/lib/client';
import type { Direction } from '@/lib/domain';
import { normalizePhone } from '@/lib/phone';
import {
  describeCallError,
  describeTwilioError,
  isCallLike,
  loadDeviceFactory,
  sampleRtt,
  twilioErrorInfo,
  type CallLike,
  type DeviceLike,
} from '@/lib/twilio-client';

export type DialerStatus = {
  state: 'connecting' | 'ready' | 'offline' | 'error';
  message: string | null;
  edge: string | null;
  callerId: string | null;
};
export type ActiveCall = {
  leadId: number | null;
  leadName: string | null;
  direction: Direction;
  phase: 'dialing' | 'open';
  startedAt: number | null;
  callSid: string | null;
  muted: boolean;
  rtt: number | null;
};
export type EndedCall = { leadId: number | null; callSid: string | null; seconds: number; endedAt: number };
export type IncomingCall = { from: string; lead: Lead | null };
export type DialerState = {
  status: DialerStatus;
  active: ActiveCall | null;
  incoming: IncomingCall | null;
  lastEnded: EndedCall | null;
  callError: string | null;
};

/**
 * One store per browser tab, outside React: the two Twilio devices and the live call must survive route changes,
 * StrictMode double effects and HMR. Kept on globalThis so a hot-reloaded module reuses the running instance.
 *
 * Two devices: IE1 token for outgoing calls (edge frankfurt), US1 token registered for callbacks. See README.
 */
class DialerStore {
  private state: DialerState = {
    status: { state: 'connecting', message: null, edge: null, callerId: null },
    active: null,
    incoming: null,
    lastEnded: null,
    callError: null,
  };
  private listeners = new Set<() => void>();
  private started = false;
  private out: DeviceLike | null = null;
  private key = '';
  private call: CallLike | null = null;
  private incomingCall: CallLike | null = null;
  private leads: readonly Lead[] = [];
  record = true;

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  getSnapshot = () => this.state;
  private set(patch: Partial<DialerState> | ((s: DialerState) => Partial<DialerState>)) {
    const p = typeof patch === 'function' ? patch(this.state) : patch;
    this.state = { ...this.state, ...p };
    this.listeners.forEach((fn) => fn());
  }
  private setStatus(p: Partial<DialerStatus>) {
    this.set((s) => ({ status: { ...s.status, ...p } }));
  }
  private setActive(p: Partial<ActiveCall>) {
    this.set((s) => ({ active: s.active ? { ...s.active, ...p } : null }));
  }

  setLeads = (leads: readonly Lead[]) => {
    this.leads = leads;
  };

  /** Idempotent: devices are created once per tab and never torn down by React. */
  start() {
    if (this.started) return;
    this.started = true;
    void this.connectDevices();
  }

  private async connectDevices() {
    try {
      const [factory, tokens] = await Promise.all([loadDeviceFactory(), api.token()]);
      this.key = tokens.key;
      const edge = new URLSearchParams(window.location.search).get('edge') ?? tokens.edge;
      const out = factory(tokens.token, { edge });
      const inbound = factory(tokens.tokenIn, { edge });
      this.out = out;
      const onError = (e: unknown) => this.setStatus({ state: 'error', message: describeTwilioError(twilioErrorInfo(e)) });
      out.on('error', onError);
      inbound.on('error', onError);
      inbound.on('registered', () => this.setStatus({ state: 'ready', message: null }));
      inbound.on('unregistered', () => this.setStatus({ state: 'offline' }));
      inbound.on('incoming', (c: unknown) => {
        if (isCallLike(c)) void this.handleIncoming(c);
      });
      // Refresh in place; re-creating a Device would drop a running call.
      out.on('tokenWillExpire', () => {
        api.token().then((fresh) => {
          out.updateToken(fresh.token);
          inbound.updateToken(fresh.tokenIn);
        }, onError);
      });
      this.setStatus({ state: 'connecting', message: null, edge, callerId: tokens.callerId });
      await inbound.register();
      this.setStatus({ state: 'ready' });
    } catch (e) {
      this.started = false;
      this.setStatus({ state: 'offline', message: describeTwilioError(twilioErrorInfo(e)) });
    }
  }

  private attach(call: CallLike, base: Pick<ActiveCall, 'leadId' | 'leadName' | 'direction' | 'callSid'>) {
    this.call = call;
    this.set({ callError: null, active: { ...base, phase: 'dialing', startedAt: null, muted: false, rtt: null } });
    let startedAt: number | null = null;
    let mapped = base.direction === 'inbound';
    // The lead is fixed at dial time; switching leads in the UI never re-maps the call.
    const mapCall = () => {
      const sid = call.parameters.CallSid;
      if (mapped || !sid || base.leadId === null) return;
      mapped = true;
      // Logged on ringing, so busy and unanswered calls show up in the history too.
      void api.callmap({ callSid: sid, leadId: base.leadId, direction: 'outbound', record: this.record });
      this.setActive({ callSid: sid });
    };
    const onOpen = () => {
      mapCall();
      startedAt ??= Date.now();
      this.setActive({ phase: 'open', startedAt });
    };
    let ended = false;
    const onEnd = () => {
      if (ended) return;
      ended = true;
      if (this.call === call) this.call = null;
      this.set({
        active: null,
        lastEnded: {
          leadId: base.leadId,
          callSid: base.callSid ?? call.parameters.CallSid ?? null,
          seconds: startedAt ? Math.round((Date.now() - startedAt) / 1000) : 0,
          endedAt: Date.now(),
        },
      });
    };
    call.on('ringing', mapCall);
    call.on('accept', onOpen);
    if (call.status() === 'open') onOpen();
    call.on('disconnect', onEnd);
    call.on('cancel', onEnd);
    call.on('reject', onEnd);
    call.on('error', (e: unknown) => {
      this.set({ callError: describeCallError(twilioErrorInfo(e), base.direction, startedAt !== null) });
      onEnd();
    });
    call.on('sample', (s: unknown) => {
      const rtt = sampleRtt(s);
      if (rtt !== null) this.setActive({ rtt });
    });
  }

  private async lookupLead(e164: string | null): Promise<Lead | null> {
    if (!e164) return null;
    if (this.leads.length === 0) this.leads = (await api.leads().catch(() => ({ leads: [] }))).leads;
    return this.leads.find((l) => l.phoneE164 === e164) ?? null;
  }

  private async handleIncoming(call: CallLike) {
    if (this.call) {
      call.reject();
      return;
    }
    const from = call.customParameters.get('From') ?? call.parameters.From ?? '';
    this.incomingCall = call;
    const clear = () => {
      if (this.incomingCall !== call) return;
      this.incomingCall = null;
      this.set({ incoming: null });
    };
    call.on('cancel', clear);
    call.on('disconnect', clear);
    this.set({ incoming: { from, lead: null } });
    const lead = await this.lookupLead(normalizePhone(from));
    if (this.incomingCall === call) this.set({ incoming: { from, lead } });
  }

  accept = () => {
    const call = this.incomingCall;
    if (!call) return;
    const lead = this.state.incoming?.lead ?? null;
    const parentSid = call.customParameters.get('ParentSid') ?? null;
    this.incomingCall = null;
    this.set({ incoming: null });
    call.accept();
    this.attach(call, { leadId: lead?.id ?? null, leadName: lead?.name ?? null, direction: 'inbound', callSid: parentSid });
    if (lead && parentSid) void api.callmap({ callSid: parentSid, leadId: lead.id, direction: 'inbound', record: true });
  };

  decline = () => {
    this.incomingCall?.reject();
    this.incomingCall = null;
    this.set({ incoming: null });
  };

  dial = async (lead: Lead) => {
    const out = this.out;
    if (!out || !lead.phoneE164 || this.call) return;
    try {
      const call = await out.connect({ params: { To: lead.phoneE164, Key: this.key, Record: this.record ? '1' : '0' } });
      this.attach(call, { leadId: lead.id, leadName: lead.name, direction: 'outbound', callSid: null });
    } catch (e) {
      this.set({ callError: describeTwilioError(twilioErrorInfo(e)) });
    }
  };

  hangup = () => this.call?.disconnect();

  toggleMute = () => {
    const call = this.call;
    if (!call) return;
    call.mute(!call.isMuted());
    this.setActive({ muted: call.isMuted() });
  };
}

const holder = globalThis as typeof globalThis & { __dialerStore?: DialerStore };
export function dialerStore(): DialerStore {
  holder.__dialerStore ??= new DialerStore();
  return holder.__dialerStore;
}
