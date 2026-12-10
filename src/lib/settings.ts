// Non-secret settings: shared schema for the settings API, the server merge and the settings page.
import { z } from 'zod';

export const LANGUAGES = ['de', 'en'] as const;
export type Language = (typeof LANGUAGES)[number];
export const LANGUAGE_SETTINGS = ['auto', ...LANGUAGES] as const;

/** Error messages are i18n keys, so the settings page can show them in the chosen language. */
const trimmed = (max: number) => z.string().trim().max(max, 'settings.error.tooLong');

export const settingsSchema = z.object({
  meName: trimmed(80),
  twilioIdentity: z.string().trim().regex(/^[A-Za-z0-9_.-]{1,64}$/, 'settings.error.identity'),
  testLeadName: trimmed(80).min(1, 'settings.error.required'),
  testLeadPhone: z.string().trim().regex(/^(\+[1-9]\d{6,14})?$/, 'settings.error.phone'),
  testLeadDisplay: trimmed(60),
  sheetId: z.string().trim().regex(/^[A-Za-z0-9_-]{0,100}$/, 'settings.error.sheetId'),
  sheetRange: trimmed(100).min(1, 'settings.error.required'),
  gogAccount: z.union([z.literal(''), z.email('settings.error.email')]),
  transcribePython: trimmed(500).min(1, 'settings.error.required'),
  language: z.enum(LANGUAGE_SETTINGS),
});
export type Settings = z.infer<typeof settingsSchema>;
export type SettingKey = keyof Settings;
export const SETTING_KEYS = Object.keys(settingsSchema.shape) as SettingKey[];

/** A save sends only the fields the user changed; untouched fields keep following the env. */
export const settingsPatchSchema = settingsSchema.partial().strict();
export type SettingsPatch = z.infer<typeof settingsPatchSchema>;

export const SETTING_SOURCES = ['db', 'env', 'default'] as const;
export type SettingSource = (typeof SETTING_SOURCES)[number];

export const twilioStatusSchema = z.object({
  callerId: z.string().nullable(),
  envFiles: z.array(z.object({ path: z.string(), exists: z.boolean() })),
  keys: z.array(z.object({ name: z.string(), present: z.boolean() })),
});
export type TwilioStatus = z.infer<typeof twilioStatusSchema>;

export const settingsResponse = z.object({
  settings: settingsSchema,
  sources: z.record(z.enum(SETTING_KEYS as [SettingKey, ...SettingKey[]]), z.enum(SETTING_SOURCES)),
  twilio: twilioStatusSchema,
});
export type SettingsResponse = z.infer<typeof settingsResponse>;
