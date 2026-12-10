'use client';
import { ZONE_MODES, type ZoneMode } from '@/lib/time';
import { useLocalSetting } from './use-local-setting';

export function useZoneMode() {
  return useLocalSetting<ZoneMode>('zone', 'de', (raw) => ZONE_MODES.find((z) => z === raw) ?? null);
}

/** Twilio records calls unless switched off; the choice is remembered. */
export function useRecordCalls() {
  return useLocalSetting<boolean>('recordCalls', true, (raw) => raw === 'true');
}
