// Minimal structural view of the Twilio Voice SDK, so the dialer can run against a stub in e2e tests.
import type { Direction } from './domain';
import { tActive } from './i18n';

export type Listener = (...args: unknown[]) => void;

export interface CallLike {
  parameters: Record<string, string>;
  readonly customParameters: Map<string, string>;
  readonly direction: string;
  status(): string;
  on(event: string, listener: Listener): unknown;
  accept(): void;
  reject(): void;
  disconnect(): void;
  mute(shouldMute?: boolean): void;
  isMuted(): boolean;
}

export interface DeviceLike {
  on(event: string, listener: Listener): unknown;
  register(): Promise<void>;
  connect(options: { params: Record<string, string> }): Promise<CallLike>;
  updateToken(token: string): void;
  destroy(): void;
}

export type DeviceFactory = (token: string, options: { edge: string }) => DeviceLike;

declare global {
  interface Window {
    /** Set by e2e tests to replace the real SDK. */
    __DIALER_DEVICE_FACTORY__?: DeviceFactory;
  }
}

export async function loadDeviceFactory(): Promise<DeviceFactory> {
  if (window.__DIALER_DEVICE_FACTORY__) return window.__DIALER_DEVICE_FACTORY__;
  // E2E builds must use the stub; never load the real SDK there.
  if (process.env.NEXT_PUBLIC_E2E === '1') throw new Error('E2E: Twilio-Stub fehlt');
  const { Device, Call } = await import('@twilio/voice-sdk');
  return (token, { edge }) =>
    new Device(token, { codecPreferences: [Call.Codec.Opus, Call.Codec.PCMU], edge, closeProtection: true });
}

export function isCallLike(value: unknown): value is CallLike {
  return (
    typeof value === 'object' &&
    value !== null &&
    'parameters' in value &&
    'customParameters' in value &&
    'accept' in value &&
    typeof value.accept === 'function'
  );
}

export function twilioErrorInfo(value: unknown): { code: number | null; message: string } {
  if (typeof value === 'object' && value !== null) {
    const code = 'code' in value && typeof value.code === 'number' ? value.code : null;
    const message = 'message' in value && typeof value.message === 'string' ? value.message : tActive('call.unknownError');
    return { code, message };
  }
  return { code: null, message: String(value) };
}

export function sampleRtt(value: unknown): number | null {
  return typeof value === 'object' && value !== null && 'rtt' in value && typeof value.rtt === 'number'
    ? value.rtt
    : null;
}

/** 31401/31208: the browser or the user blocked the microphone. */
export const MIC_ERROR_CODES: readonly number[] = [31401, 31402, 31208];

/**
 * The Dial in functions/call.js ends unanswered or busy calls after ~30 s; with answerOnBridge the SDK
 * reports that as the generic 31000 instead of a normal disconnect.
 */
export function describeCallError(
  err: { code: number | null; message: string },
  direction: Direction,
  answered: boolean,
): string {
  if (err.code === 31000 && direction === 'outbound' && !answered) return tActive('call.noAnswer');
  return describeTwilioError(err);
}

export function describeTwilioError(err: { code: number | null; message: string }): string {
  if (err.code !== null && MIC_ERROR_CODES.includes(err.code)) {
    return tActive('call.micBlocked');
  }
  return err.code ? tActive('call.twilioError', { code: err.code, message: err.message }) : err.message;
}
