import { and, asc, desc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { AppointmentInput, AppointmentOutcomeInput, Lead, SaveResultInput, UpdateLeadInput } from '@/lib/api';
import { validateStageChange, type Stage } from '@/lib/domain';
import { nowIso } from '@/lib/time';
import type { Db } from './db/client';
import { activities, appointments, calls, leads, type LeadRow } from './db/schema';
import { getSettings } from './settings';

export class InputError extends Error {}
export class NotFoundError extends Error {}

// Raw SQL with explicit aliases: drizzle renders bare column names inside sql``, which would bind to the subquery's own table.
const lastCallAt = sql<string | null>`(select max(c.started_at) from calls c where c.lead_id = "leads"."id")`;
const upcoming = (column: 'starts_at' | 'kind') =>
  sql<string | null>`(select ${sql.raw(`a.${column}`)} from appointments a where a.lead_id = "leads"."id"
    and a.starts_at >= strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '-2 hours') order by a.starts_at limit 1)`;

const tagNames = sql<string>`(select json_group_array(t.name) from lead_tags lt join tags t on t.id = lt.tag_id
    where lt.lead_id = "leads"."id")`;

function selectLeads(db: Db) {
  return db
    .select({ row: leads, lastCallAt, apptAt: upcoming('starts_at'), apptKind: upcoming('kind'), tagNames })
    .from(leads)
    .orderBy(desc(leads.isTest), asc(leads.sortOrder), asc(leads.id));
}

type Selected = Awaited<ReturnType<ReturnType<typeof selectLeads>['all']>>[number];

const tagList = z.array(z.string()).catch([]);
/** SQLite's NOCASE only folds ASCII, so tags sort here (umlauts). */
export const byName = (a: string, b: string) => a.localeCompare(b, 'de');

function toLead({ row, lastCallAt: last, apptAt, apptKind, tagNames: names }: Selected): Lead {
  const kind = apptKind === 'setting' || apptKind === 'closing' || apptKind === 'closing2' ? apptKind : null;
  return {
    id: row.id,
    placeId: row.placeId,
    isTest: row.isTest,
    name: row.name,
    owner: row.owner,
    trades: row.trades,
    city: row.city,
    phoneE164: row.phoneE164,
    phoneDisplay: row.phoneDisplay,
    website: row.website,
    mapsUrl: row.mapsUrl,
    impressumUrl: row.impressumUrl,
    reviews: row.reviews,
    rating: row.rating,
    adsStatus: row.adsStatus,
    metaPixel: row.metaPixel,
    bookingTool: row.bookingTool,
    websiteSystem: row.websiteSystem,
    pageBuilder: row.pageBuilder,
    balanceTotal: row.balanceTotal,
    balanceYear: row.balanceYear,
    employees: row.employees,
    openingHours: row.openingHours,
    score: row.score,
    stage: row.stage,
    stageChangedAt: row.stageChangedAt,
    nextContactAt: row.nextContactAt,
    disqualifyReason: row.disqualifyReason,
    lastCallAt: last,
    nextAppointment: apptAt && kind ? { kind, startsAt: apptAt } : null,
    tags: tagList.parse(JSON.parse(names)).sort(byName),
  };
}

export function listLeads(db: Db): Lead[] {
  const showTest = Boolean(getSettings(db).testLeadPhone);
  return selectLeads(db)
    .all()
    .filter((r) => showTest || !r.row.isTest)
    .map(toLead);
}

export function getLead(db: Db, id: number): Lead {
  const row = selectLeads(db).where(eq(leads.id, id)).get();
  if (!row) throw new NotFoundError(`Lead ${id} nicht gefunden`);
  return toLead(row);
}

function requireLead(db: Db, id: number): LeadRow {
  const row = db.select().from(leads).where(eq(leads.id, id)).get();
  if (!row) throw new NotFoundError(`Lead ${id} nicht gefunden`);
  return row;
}

function applyChanges(
  db: Db,
  current: LeadRow,
  next: { stage: Stage; nextContactAt: string | null; disqualifyReason: string | null },
) {
  const check = validateStageChange(next);
  if (!check.ok) throw new InputError(check.error);
  const at = nowIso();
  const stageChanged = next.stage !== current.stage;
  db.update(leads)
    .set({
      stage: next.stage,
      nextContactAt: next.nextContactAt,
      disqualifyReason: next.stage === 'ungeeignet' ? next.disqualifyReason : current.disqualifyReason,
      ...(stageChanged ? { stageChangedAt: at } : {}),
      updatedAt: at,
    })
    .where(eq(leads.id, current.id))
    .run();
  if (stageChanged) {
    db.insert(activities)
      .values({
        leadId: current.id,
        type: 'stage_change',
        body: next.stage === 'ungeeignet' ? (next.disqualifyReason ?? '') : '',
        meta: JSON.stringify({ from: current.stage, to: next.stage }),
        createdAt: at,
      })
      .run();
  }
}

export function updateLead(db: Db, id: number, input: UpdateLeadInput): Lead {
  // better-sqlite3 transactions are synchronous on the same connection, so `db` inside is transactional.
  db.transaction(() => {
    const current = requireLead(db, id);
    applyChanges(db, current, {
      stage: input.stage ?? current.stage,
      nextContactAt: input.nextContactAt === undefined ? current.nextContactAt : input.nextContactAt,
      disqualifyReason: input.disqualifyReason === undefined ? current.disqualifyReason : input.disqualifyReason,
    });
  });
  return getLead(db, id);
}

/** The after-call panel: disposition on the call, note, stage and next contact in one transaction. */
export function saveResult(db: Db, id: number, input: SaveResultInput): Lead {
  db.transaction(() => {
    const current = requireLead(db, id);
    if (input.callSid && input.disposition) {
      db.update(calls)
        .set({ disposition: input.disposition })
        .where(and(eq(calls.callSid, input.callSid), eq(calls.leadId, id)))
        .run();
    }
    if (input.note.trim()) addNoteTx(db, id, input.note.trim());
    applyChanges(db, current, input);
  });
  return getLead(db, id);
}

function addNoteTx(db: Db, leadId: number, body: string) {
  db.insert(activities).values({ leadId, type: 'note', body, createdAt: nowIso() }).run();
}

export function addNote(db: Db, id: number, body: string): void {
  requireLead(db, id);
  addNoteTx(db, id, body);
}

export function addAppointment(db: Db, id: number, input: AppointmentInput): Lead {
  requireLead(db, id);
  db.insert(appointments).values({ leadId: id, kind: input.kind, startsAt: input.startsAt, note: input.note }).run();
  return getLead(db, id);
}

export function setAppointmentOutcome(db: Db, id: number, input: AppointmentOutcomeInput) {
  const [row] = db
    .update(appointments)
    .set({ outcome: input.outcome, updatedAt: nowIso() })
    .where(eq(appointments.id, id))
    .returning()
    .all();
  if (!row) throw new NotFoundError(`Termin ${id} nicht gefunden`);
  return { id: row.id, leadId: row.leadId, kind: row.kind, startsAt: row.startsAt, outcome: row.outcome, updatedAt: row.updatedAt };
}

export function findLeadByPhone(db: Db, e164: string): LeadRow | undefined {
  return db.select().from(leads).where(eq(leads.phoneE164, e164)).orderBy(asc(leads.id)).get();
}

/** Logged when a call starts ringing (or a callback is accepted), so unanswered calls show up too. */
export function mapCall(db: Db, input: { callSid: string; leadId: number; direction: 'outbound' | 'inbound'; record: boolean }) {
  requireLead(db, input.leadId);
  db.insert(calls)
    .values({
      callSid: input.callSid,
      leadId: input.leadId,
      direction: input.direction,
      startedAt: nowIso(),
      recorded: input.record,
      ...(input.direction === 'inbound' ? { outcome: 'angenommen' as const } : {}),
    })
    .onConflictDoUpdate({ target: calls.callSid, set: { leadId: input.leadId } })
    .run();
}
