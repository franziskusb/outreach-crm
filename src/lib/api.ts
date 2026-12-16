// Request and response contracts for every route. Server handlers parse inputs with these schemas,
// the client parses responses with them, so both sides share one definition.
import { z } from 'zod';
import {
  APPOINTMENT_KINDS,
  APPOINTMENT_OUTCOMES,
  DIRECTIONS,
  DISPOSITIONS,
  OUTCOMES,
  RECORDING_KINDS,
  STAGES,
} from './domain';
import { openingHoursSchema } from './opening-hours';
import { answersSchema, PLAYBOOK_PURPOSES, playbookDefinitionSchema } from './playbook';

const isoUtc = z.iso.datetime({ offset: true });
const id = z.coerce.number().int().positive();

export const leadSchema = z.object({
  id: z.number().int(),
  placeId: z.string(),
  isTest: z.boolean(),
  name: z.string(),
  owner: z.string().nullable(),
  trades: z.string().nullable(),
  city: z.string().nullable(),
  phoneE164: z.string().nullable(),
  phoneDisplay: z.string().nullable(),
  website: z.string().nullable(),
  mapsUrl: z.string().nullable(),
  impressumUrl: z.string().nullable(),
  reviews: z.number().nullable(),
  rating: z.number().nullable(),
  adsStatus: z.string().nullable(),
  metaPixel: z.boolean(),
  bookingTool: z.boolean(),
  websiteSystem: z.string().nullable(),
  pageBuilder: z.string().nullable(),
  balanceTotal: z.number().nullable(),
  balanceYear: z.number().nullable(),
  employees: z.number().nullable(),
  openingHours: openingHoursSchema.nullable(),
  score: z.number().nullable(),
  stage: z.enum(STAGES),
  stageChangedAt: z.string().nullable(),
  nextContactAt: z.string().nullable(),
  disqualifyReason: z.string().nullable(),
  lastCallAt: z.string().nullable(),
  nextAppointment: z.object({ kind: z.enum(APPOINTMENT_KINDS), startsAt: z.string() }).nullable(),
  /** Tag names, sorted. */
  tags: z.array(z.string()),
});
export type Lead = z.infer<typeof leadSchema>;

/** Commas separate tags in the URL, so a name cannot contain one. */
export const tagName = z
  .string()
  .transform((s) => s.trim().replace(/\s+/g, ' '))
  .pipe(z.string().min(1).max(40).regex(/^[^,]+$/, 'Kein Komma im Tag'));
export const tagInput = z.object({ name: tagName });
export type TagInput = z.infer<typeof tagInput>;
export const tagsResponse = z.object({ tags: z.array(z.object({ name: z.string(), count: z.number().int() })) });
export type TagCount = z.infer<typeof tagsResponse>['tags'][number];

export const recordingItemSchema = z.object({
  sid: z.string(),
  kind: z.enum(RECORDING_KINDS),
  seconds: z.number().nullable(),
  audioUrl: z.string(),
  transcript: z.string().nullable(),
});
export type RecordingItem = z.infer<typeof recordingItemSchema>;

export const playbookSummarySchema = z.object({
  runId: z.number().int(),
  name: z.string(),
  entries: z.array(z.object({ label: z.string(), value: z.string() })),
});
export type PlaybookSummary = z.infer<typeof playbookSummarySchema>;

export const timelineItemSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('call'),
    key: z.string(),
    at: z.string(),
    callSid: z.string(),
    direction: z.enum(DIRECTIONS),
    outcome: z.enum(OUTCOMES).nullable(),
    durationS: z.number().nullable(),
    disposition: z.enum(DISPOSITIONS).nullable(),
    recordings: z.array(recordingItemSchema),
    playbooks: z.array(playbookSummarySchema),
  }),
  z.object({ type: z.literal('playbook'), key: z.string(), at: z.string(), summary: playbookSummarySchema }),
  z.object({ type: z.literal('note'), key: z.string(), at: z.string(), body: z.string() }),
  z.object({
    type: z.literal('stage_change'),
    key: z.string(),
    at: z.string(),
    from: z.enum(STAGES).nullable(),
    to: z.enum(STAGES),
    reason: z.string().nullable(),
  }),
  z.object({
    type: z.literal('appointment'),
    key: z.string(),
    at: z.string(),
    id: z.number().int(),
    kind: z.enum(APPOINTMENT_KINDS),
    startsAt: z.string(),
    note: z.string().nullable(),
    outcome: z.enum(APPOINTMENT_OUTCOMES).nullable(),
  }),
]);
export type TimelineItem = z.infer<typeof timelineItemSchema>;

export const leadIdParams = z.object({ id });

export const updateLeadInput = z.object({
  stage: z.enum(STAGES).optional(),
  nextContactAt: isoUtc.nullable().optional(),
  disqualifyReason: z.string().max(500).nullable().optional(),
});
export type UpdateLeadInput = z.infer<typeof updateLeadInput>;

export const saveResultInput = z.object({
  callSid: z.string().startsWith('CA').nullable(),
  disposition: z.enum(DISPOSITIONS).nullable(),
  note: z.string().max(5000),
  stage: z.enum(STAGES),
  nextContactAt: isoUtc.nullable(),
  disqualifyReason: z.string().max(500).nullable(),
});
export type SaveResultInput = z.infer<typeof saveResultInput>;

export const noteInput = z.object({ body: z.string().trim().min(1).max(5000) });
export type NoteInput = z.infer<typeof noteInput>;

export const appointmentInput = z.object({
  kind: z.enum(APPOINTMENT_KINDS),
  startsAt: isoUtc,
  note: z.string().max(2000).nullable(),
});
export type AppointmentInput = z.infer<typeof appointmentInput>;

export const appointmentIdParams = z.object({ id });
/** null clears the outcome again. */
export const appointmentOutcomeInput = z.object({ outcome: z.enum(APPOINTMENT_OUTCOMES).nullable() });
export type AppointmentOutcomeInput = z.infer<typeof appointmentOutcomeInput>;
export const appointmentResponse = z.object({
  appointment: z.object({
    id: z.number().int(),
    leadId: z.number().int(),
    kind: z.enum(APPOINTMENT_KINDS),
    startsAt: z.string(),
    outcome: z.enum(APPOINTMENT_OUTCOMES).nullable(),
    updatedAt: z.string().nullable(),
  }),
});

export const callmapInput = z.object({
  callSid: z.string().startsWith('CA'),
  leadId: z.number().int().positive(),
  direction: z.enum(DIRECTIONS),
  record: z.boolean(),
});
export type CallmapInput = z.infer<typeof callmapInput>;

export const frameCheckQuery = z.object({ url: z.url({ protocol: /^https?$/ }) });

export const okSchema = z.object({ ok: z.literal(true) });
export const errorSchema = z.object({ error: z.string() });

export const tokenResponse = z.object({
  token: z.string(),
  tokenIn: z.string(),
  key: z.string(),
  edge: z.string(),
  callerId: z.string(),
});
export type TokenResponse = z.infer<typeof tokenResponse>;

export const balanceResponse = z.object({ balance: z.number(), currency: z.string() });
export type BalanceResponse = z.infer<typeof balanceResponse>;

export const frameCheckResponse = z.object({
  allowed: z.boolean(),
  url: z.string(),
  reason: z.string().nullable(),
});
export type FrameCheckResponse = z.infer<typeof frameCheckResponse>;

export const syncResponse = z.object({ new: z.number().int() });
export const leadsResponse = z.object({ leads: z.array(leadSchema) });
export const leadResponse = z.object({ lead: leadSchema });
export const timelineResponse = z.object({ items: z.array(timelineItemSchema) });

const count = z.number().int();
const outcomeCounts = z.object({
  angenommen: count,
  besetzt: count,
  nicht_angenommen: count,
  fehlgeschlagen: count,
  aufgelegt: count,
  offen: count,
}) satisfies z.ZodType<Record<(typeof OUTCOMES)[number] | 'offen', number>>;
export const statsResponse = z.object({
  callsPerDay: z.array(outcomeCounts.extend({ day: z.string() })),
  dispositions: z.array(z.object({ disposition: z.enum(DISPOSITIONS), count: z.number().int() })),
  funnel: z.array(z.object({ stage: z.enum(STAGES), count: z.number().int() })),
  daily: z.array(
    z.object({
      day: z.string(),
      calls: z.number().int(),
      decisionMakers: z.number().int(),
      rate: z.number(),
      settings: z.number().int(),
    }),
  ),
  totals: z.object({ calls: z.number().int(), decisionMakers: z.number().int(), settings: z.number().int() }),
  /** Course funnel: cold call, first meeting (setting), consultation (closing), sale. Rates are null without a denominator. */
  sales: z.object({
    calls: count,
    decisionMakers: count,
    reachRate: z.number().nullable(),
    settingsBooked: count,
    settingsHeld: count,
    settingsNoShow: count,
    showRate: z.number().nullable(),
    closingsBooked: count,
    schedulingRate: z.number().nullable(),
    closingsHeld: count,
    sold: count,
    closeRate: z.number().nullable(),
  }),
});
export type StatsResponse = z.infer<typeof statsResponse>;

export const playbookSchema = z.object({
  id: z.number().int(),
  slug: z.string(),
  name: z.string(),
  purpose: z.enum(PLAYBOOK_PURPOSES),
  version: z.number().int(),
  definition: playbookDefinitionSchema,
  edited: z.boolean(),
  updatedAt: z.string(),
});
export type Playbook = z.infer<typeof playbookSchema>;
export const playbooksResponse = z.object({ playbooks: z.array(playbookSchema), me: z.object({ name: z.string() }) });
export const playbookResponse = z.object({ playbook: playbookSchema });
export const playbookIdParams = z.object({ id });
export const playbookInput = z.object({
  name: z.string().trim().min(1).max(120),
  purpose: z.enum(PLAYBOOK_PURPOSES),
  definition: playbookDefinitionSchema,
});
export type PlaybookInput = z.infer<typeof playbookInput>;

export const playbookRunSchema = z.object({
  id: z.number().int(),
  leadId: z.number().int(),
  callSid: z.string().nullable(),
  playbookId: z.number().int(),
  playbookVersion: z.number().int(),
  answers: answersSchema,
  updatedAt: z.string(),
});
export type PlaybookRun = z.infer<typeof playbookRunSchema>;
export const playbookRunsResponse = z.object({ runs: z.array(playbookRunSchema) });
export const playbookRunResponse = z.object({ run: playbookRunSchema });
export const createRunInput = z.object({
  playbookId: z.number().int().positive(),
  callSid: z.string().startsWith('CA').nullable(),
  answers: answersSchema,
});
export type CreateRunInput = z.infer<typeof createRunInput>;
export const updateRunInput = z.object({ answers: answersSchema, callSid: z.string().startsWith('CA').nullable().optional() });
export type UpdateRunInput = z.infer<typeof updateRunInput>;
