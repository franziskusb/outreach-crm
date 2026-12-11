// Single source of truth for the pipeline vocabulary, shared by server and client.

export const OPENING_STAGES = ['recherchiert', 'geprueft', 'in_bearbeitung', 'ungeeignet', 'sperrliste'] as const;
export const SALES_STAGES = [
  'setting_termin',
  'follow_up',
  'qualifiziert',
  'closing_call',
  'closing_call_2',
  'verkauft',
  'nicht_verkauft',
  'unqualifiziert',
] as const;
export const STAGES = [...OPENING_STAGES, ...SALES_STAGES] as const;
export type Stage = (typeof STAGES)[number];

/** Stages that only make sense with extra data. */
export const STAGE_REQUIRES_NEXT_CONTACT: readonly Stage[] = ['in_bearbeitung'];
export const STAGE_REQUIRES_REASON: readonly Stage[] = ['ungeeignet'];
/** Stages still worth calling, used by the default "Offen" list. */
export const OPEN_STAGES: readonly Stage[] = ['recherchiert', 'geprueft', 'in_bearbeitung'];

export const DISPOSITIONS = ['nicht_erreicht', 'sekretariat', 'entscheider'] as const;
export type Disposition = (typeof DISPOSITIONS)[number];

/** Twilio call status of the leg to the lead, mapped to what we show. */
export const OUTCOMES = ['angenommen', 'besetzt', 'nicht_angenommen', 'fehlgeschlagen', 'aufgelegt'] as const;
export type Outcome = (typeof OUTCOMES)[number];
export const OUTCOME_LABEL: Record<Outcome, string> = {
  angenommen: 'angenommen',
  besetzt: 'besetzt',
  nicht_angenommen: 'nicht angenommen',
  fehlgeschlagen: 'fehlgeschlagen',
  aufgelegt: 'aufgelegt vor Annahme',
};
export const TWILIO_STATUS_TO_OUTCOME: Readonly<Record<string, Outcome>> = {
  completed: 'angenommen',
  busy: 'besetzt',
  'no-answer': 'nicht_angenommen',
  failed: 'fehlgeschlagen',
  canceled: 'aufgelegt',
};

export const DIRECTIONS = ['outbound', 'inbound'] as const;
export type Direction = (typeof DIRECTIONS)[number];

export const RECORDING_KINDS = ['anruf', 'rueckruf', 'mailbox'] as const;
export type RecordingKind = (typeof RECORDING_KINDS)[number];

export const APPOINTMENT_KINDS = ['setting', 'closing', 'closing2'] as const;
export type AppointmentKind = (typeof APPOINTMENT_KINDS)[number];

/** What happened to an appointment; null until marked. */
export const APPOINTMENT_OUTCOMES = ['stattgefunden', 'nicht_erschienen', 'verschoben'] as const;
export type AppointmentOutcome = (typeof APPOINTMENT_OUTCOMES)[number];

export const ACTIVITY_TYPES = ['note', 'stage_change', 'appointment'] as const;
export type ActivityType = (typeof ACTIVITY_TYPES)[number];

export const REGIONS = ['ie1', 'us1'] as const;
export type Region = (typeof REGIONS)[number];

export function isStage(value: string): value is Stage {
  return (STAGES as readonly string[]).includes(value);
}

/** `code` lets the UI translate the message; `error` is the German text the API returns. */
export type StageCheck = { ok: true } | { ok: false; code: 'needsNextContact' | 'needsReason'; error: string };

/** Business rules for a stage change, shared by the form and the API. */
export function validateStageChange(input: {
  stage: Stage;
  nextContactAt: string | null;
  disqualifyReason: string | null;
}): StageCheck {
  if (STAGE_REQUIRES_NEXT_CONTACT.includes(input.stage) && !input.nextContactAt) {
    return { ok: false, code: 'needsNextContact', error: 'In Bearbeitung braucht einen nächsten Kontakt.' };
  }
  if (STAGE_REQUIRES_REASON.includes(input.stage) && !input.disqualifyReason?.trim()) {
    return { ok: false, code: 'needsReason', error: 'Ungeeignet braucht einen Grund.' };
  }
  return { ok: true };
}

/** Old sheet "Phase" values from the Python version, mapped to the new pipeline. */
export const LEGACY_PHASE_TO_STAGE: Readonly<Record<string, Stage>> = {
  '': 'recherchiert',
  recherchiert: 'recherchiert',
  geprüft: 'geprueft',
  'nicht erreicht': 'in_bearbeitung',
  Rückruf: 'in_bearbeitung',
  später: 'in_bearbeitung',
  angerufen: 'in_bearbeitung',
  Termin: 'setting_termin',
  'kein Bedarf': 'ungeeignet',
  Sperrliste: 'sperrliste',
};
