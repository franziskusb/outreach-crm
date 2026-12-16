// Portable SQLite schema (works on better-sqlite3 and Cloudflare D1). Timestamps are UTC ISO strings.
import { sql } from 'drizzle-orm';
import { index, integer, primaryKey, real, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import {
  ACTIVITY_TYPES,
  APPOINTMENT_KINDS,
  APPOINTMENT_OUTCOMES,
  DIRECTIONS,
  DISPOSITIONS,
  OUTCOMES,
  RECORDING_KINDS,
  REGIONS,
  STAGES,
} from '../../lib/domain';
import type { OpeningHours } from '../../lib/opening-hours';
import { PLAYBOOK_PURPOSES } from '../../lib/playbook';

const now = sql`(strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))`;

export const leads = sqliteTable(
  'leads',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    placeId: text('place_id').notNull().unique(),
    isTest: integer('is_test', { mode: 'boolean' }).notNull().default(false),
    /** Position in the sheet (score desc, reviews desc); the default sort. */
    sortOrder: integer('sort_order').notNull().default(0),
    score: integer('score'),
    name: text('name').notNull(),
    owner: text('owner'),
    trades: text('trades'),
    city: text('city'),
    phoneE164: text('phone_e164'),
    phoneDisplay: text('phone_display'),
    website: text('website'),
    mapsUrl: text('maps_url'),
    impressumUrl: text('impressum_url'),
    reviews: integer('reviews'),
    rating: real('rating'),
    adsStatus: text('ads_status'),
    metaPixel: integer('meta_pixel', { mode: 'boolean' }).notNull().default(false),
    bookingTool: integer('booking_tool', { mode: 'boolean' }).notNull().default(false),
    websiteSystem: text('website_system'),
    pageBuilder: text('page_builder'),
    /** Published balance sheet total in euros, not revenue. */
    balanceTotal: integer('balance_total'),
    balanceYear: integer('balance_year'),
    employees: integer('employees'),
    /** JSON, validated by openingHoursSchema; null when Google has none. */
    openingHours: text('opening_hours', { mode: 'json' }).$type<OpeningHours>(),
    stage: text('stage', { enum: STAGES }).notNull().default('recherchiert'),
    stageChangedAt: text('stage_changed_at'),
    nextContactAt: text('next_contact_at'),
    disqualifyReason: text('disqualify_reason'),
    createdAt: text('created_at').notNull().default(now),
    updatedAt: text('updated_at').notNull().default(now),
  },
  (t) => [index('leads_phone_idx').on(t.phoneE164), index('leads_next_contact_idx').on(t.nextContactAt)],
);

export const calls = sqliteTable(
  'calls',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    callSid: text('call_sid').notNull().unique(),
    leadId: integer('lead_id').references(() => leads.id),
    direction: text('direction', { enum: DIRECTIONS }).notNull(),
    fromNumber: text('from_number'),
    startedAt: text('started_at').notNull(),
    outcome: text('outcome', { enum: OUTCOMES }),
    durationS: integer('duration_s'),
    recorded: integer('recorded', { mode: 'boolean' }).notNull().default(false),
    disposition: text('disposition', { enum: DISPOSITIONS }),
    createdAt: text('created_at').notNull().default(now),
  },
  (t) => [index('calls_lead_idx').on(t.leadId)],
);

export const recordings = sqliteTable(
  'recordings',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    recordingSid: text('recording_sid').notNull().unique(),
    callSid: text('call_sid').notNull(),
    callId: integer('call_id').references(() => calls.id),
    leadId: integer('lead_id').references(() => leads.id),
    kind: text('kind', { enum: RECORDING_KINDS }).notNull(),
    region: text('region', { enum: REGIONS }),
    /** Relative to <DATA_DIR>/calls, e.g. 2026-12-10/184134_anruf_RE....mp3 */
    path: text('path').notNull(),
    seconds: integer('seconds'),
    channels: integer('channels').notNull().default(1),
    transcriptPath: text('transcript_path'),
    createdAt: text('created_at').notNull(),
  },
  (t) => [index('recordings_lead_idx').on(t.leadId), index('recordings_call_idx').on(t.callSid)],
);

export const activities = sqliteTable(
  'activities',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    leadId: integer('lead_id')
      .notNull()
      .references(() => leads.id),
    type: text('type', { enum: ACTIVITY_TYPES }).notNull(),
    body: text('body').notNull().default(''),
    /** JSON for stage changes ({ from, to }); plain text otherwise. */
    meta: text('meta'),
    /** Idempotency key for imported rows. */
    sourceKey: text('source_key').unique(),
    createdAt: text('created_at').notNull().default(now),
  },
  (t) => [index('activities_lead_idx').on(t.leadId)],
);

export const appointments = sqliteTable(
  'appointments',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    leadId: integer('lead_id')
      .notNull()
      .references(() => leads.id),
    kind: text('kind', { enum: APPOINTMENT_KINDS }).notNull(),
    startsAt: text('starts_at').notNull(),
    note: text('note'),
    outcome: text('outcome', { enum: APPOINTMENT_OUTCOMES }),
    createdAt: text('created_at').notNull().default(now),
    // Nullable without default: SQLite cannot add a column with a non-constant default.
    updatedAt: text('updated_at'),
  },
  (t) => [index('appointments_starts_idx').on(t.startsAt)],
);

/** Free-form labels; names are unique ignoring case (enforced in src/server/tags.ts). */
export const tags = sqliteTable('tags', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull().unique(),
  createdAt: text('created_at').notNull().default(now),
});

export const leadTags = sqliteTable(
  'lead_tags',
  {
    leadId: integer('lead_id')
      .notNull()
      .references(() => leads.id),
    tagId: integer('tag_id')
      .notNull()
      .references(() => tags.id),
    createdAt: text('created_at').notNull().default(now),
  },
  (t) => [primaryKey({ columns: [t.leadId, t.tagId] }), index('lead_tags_tag_idx').on(t.tagId)],
);

export type LeadRow = typeof leads.$inferSelect;
export type CallRow = typeof calls.$inferSelect;
export type RecordingRow = typeof recordings.$inferSelect;
export type ActivityRow = typeof activities.$inferSelect;
export type AppointmentRow = typeof appointments.$inferSelect;

export const playbooks = sqliteTable('playbooks', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  /** Stable key for seeded playbooks. */
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  purpose: text('purpose', { enum: PLAYBOOK_PURPOSES }).notNull(),
  version: integer('version').notNull().default(1),
  /** JSON, validated by playbookDefinitionSchema. */
  definition: text('definition').notNull(),
  /** Hash of the seeded definition; differs from the current one once the user edited it. */
  seedHash: text('seed_hash'),
  createdAt: text('created_at').notNull().default(now),
  updatedAt: text('updated_at').notNull().default(now),
});

/** Every saved version, so old runs render with the definition they were filled with. */
export const playbookVersions = sqliteTable(
  'playbook_versions',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    playbookId: integer('playbook_id')
      .notNull()
      .references(() => playbooks.id),
    version: integer('version').notNull(),
    name: text('name').notNull(),
    definition: text('definition').notNull(),
    createdAt: text('created_at').notNull().default(now),
  },
  (t) => [uniqueIndex('playbook_versions_unique').on(t.playbookId, t.version)],
);

export const playbookRuns = sqliteTable(
  'playbook_runs',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    leadId: integer('lead_id')
      .notNull()
      .references(() => leads.id),
    callId: integer('call_id').references(() => calls.id),
    playbookId: integer('playbook_id')
      .notNull()
      .references(() => playbooks.id),
    playbookVersion: integer('playbook_version').notNull(),
    /** JSON, validated by answersSchema. */
    answers: text('answers').notNull().default('{}'),
    createdAt: text('created_at').notNull().default(now),
    updatedAt: text('updated_at').notNull().default(now),
  },
  (t) => [index('playbook_runs_lead_idx').on(t.leadId)],
);

export type PlaybookRow = typeof playbooks.$inferSelect;
export type PlaybookRunRow = typeof playbookRuns.$inferSelect;

/** Non-secret settings edited in the UI; one JSON value per key, validated by settingsSchema. */
export const settings = sqliteTable('settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updatedAt: text('updated_at').notNull().default(now),
});
