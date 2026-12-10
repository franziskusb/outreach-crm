import { createHash } from 'node:crypto';
import { and, asc, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import type { CreateRunInput, Playbook, PlaybookInput, PlaybookRun, PlaybookSummary, UpdateRunInput } from '@/lib/api';
import {
  answersSchema,
  PLAYBOOK_PURPOSES,
  playbookDefinitionSchema,
  summarizeAnswers,
  type PlaybookDefinition,
} from '@/lib/playbook';
import { nowIso } from '@/lib/time';
import type { Db } from '../db/client';
import { calls, playbookRuns, playbooks, playbookVersions, type PlaybookRow, type PlaybookRunRow } from '../db/schema';
import { NotFoundError } from '../leads';
import gatekeeper from './seed/gatekeeper.json';
import opening from './seed/opening.json';
import setting from './seed/setting.json';

const seedSchema = z.object({
  slug: z.string(),
  name: z.string(),
  purpose: z.enum(PLAYBOOK_PURPOSES),
  definition: playbookDefinitionSchema,
});
export const SEEDS = [gatekeeper, opening, setting].map((s) => seedSchema.parse(s));

const hash = (def: PlaybookDefinition) => createHash('sha1').update(JSON.stringify(def)).digest('hex');

function parseDefinition(json: string): PlaybookDefinition {
  return playbookDefinitionSchema.parse(JSON.parse(json));
}

function toPlaybook(row: PlaybookRow): Playbook {
  const definition = parseDefinition(row.definition);
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    purpose: row.purpose,
    version: row.version,
    definition,
    edited: row.seedHash === null || row.seedHash !== hash(definition),
    updatedAt: row.updatedAt,
  };
}

function writeVersion(db: Db, playbookId: number, version: number, name: string, definition: string) {
  db.insert(playbookVersions).values({ playbookId, version, name, definition }).onConflictDoNothing().run();
}

/** Insert missing seeds; refresh a seed only while the user has not edited it. Never overwrites edits. */
export function seedPlaybooks(db: Db): void {
  db.transaction(() => {
    for (const seed of SEEDS) {
      const json = JSON.stringify(seed.definition);
      const seedHash = hash(seed.definition);
      const row = db.select().from(playbooks).where(eq(playbooks.slug, seed.slug)).get();
      if (!row) {
        const created = db
          .insert(playbooks)
          .values({ slug: seed.slug, name: seed.name, purpose: seed.purpose, definition: json, seedHash })
          .returning()
          .get();
        writeVersion(db, created.id, 1, seed.name, json);
        continue;
      }
      const unedited = row.seedHash !== null && row.seedHash === hash(parseDefinition(row.definition));
      if (unedited && row.seedHash !== seedHash) {
        const version = row.version + 1;
        db.update(playbooks).set({ definition: json, seedHash, version, updatedAt: nowIso() }).where(eq(playbooks.id, row.id)).run();
        writeVersion(db, row.id, version, row.name, json);
      }
    }
  });
}

export function listPlaybooks(db: Db): Playbook[] {
  return db.select().from(playbooks).orderBy(asc(playbooks.id)).all().map(toPlaybook);
}

/** Saving always creates a new version; runs keep the version they were filled with. */
export function savePlaybook(db: Db, id: number, input: PlaybookInput): Playbook {
  const row = db.select().from(playbooks).where(eq(playbooks.id, id)).get();
  if (!row) throw new NotFoundError(`Leitfaden ${id} nicht gefunden`);
  const json = JSON.stringify(input.definition);
  const version = row.version + 1;
  db.transaction(() => {
    db.update(playbooks)
      .set({ name: input.name, purpose: input.purpose, definition: json, version, updatedAt: nowIso() })
      .where(eq(playbooks.id, id))
      .run();
    writeVersion(db, id, version, input.name, json);
  });
  return toPlaybook({ ...row, name: input.name, purpose: input.purpose, definition: json, version });
}

export function createPlaybook(db: Db, input: PlaybookInput): Playbook {
  const base = input.name.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'leitfaden';
  let slug = base;
  for (let i = 2; db.select().from(playbooks).where(eq(playbooks.slug, slug)).get(); i++) slug = `${base}-${i}`;
  const json = JSON.stringify(input.definition);
  const row = db.insert(playbooks).values({ slug, name: input.name, purpose: input.purpose, definition: json }).returning().get();
  writeVersion(db, row.id, 1, input.name, json);
  return toPlaybook(row);
}

function callIdFor(db: Db, callSid: string | null | undefined): number | null {
  if (!callSid) return null;
  return db.select({ id: calls.id }).from(calls).where(eq(calls.callSid, callSid)).get()?.id ?? null;
}

function toRun(db: Db, row: PlaybookRunRow): PlaybookRun {
  const callSid = row.callId ? (db.select({ sid: calls.callSid }).from(calls).where(eq(calls.id, row.callId)).get()?.sid ?? null) : null;
  return {
    id: row.id,
    leadId: row.leadId,
    callSid,
    playbookId: row.playbookId,
    playbookVersion: row.playbookVersion,
    answers: answersSchema.catch({}).parse(JSON.parse(row.answers)),
    updatedAt: row.updatedAt,
  };
}

export function listRuns(db: Db, leadId: number): PlaybookRun[] {
  return db
    .select()
    .from(playbookRuns)
    .where(eq(playbookRuns.leadId, leadId))
    .orderBy(desc(playbookRuns.updatedAt), desc(playbookRuns.id))
    .all()
    .map((r) => toRun(db, r));
}

export function createRun(db: Db, leadId: number, input: CreateRunInput): PlaybookRun {
  const pb = db.select().from(playbooks).where(eq(playbooks.id, input.playbookId)).get();
  if (!pb) throw new NotFoundError(`Leitfaden ${input.playbookId} nicht gefunden`);
  const row = db
    .insert(playbookRuns)
    .values({
      leadId,
      callId: callIdFor(db, input.callSid),
      playbookId: pb.id,
      playbookVersion: pb.version,
      answers: JSON.stringify(input.answers),
    })
    .returning()
    .get();
  return toRun(db, row);
}

export function updateRun(db: Db, runId: number, input: UpdateRunInput): PlaybookRun {
  const row = db.select().from(playbookRuns).where(eq(playbookRuns.id, runId)).get();
  if (!row) throw new NotFoundError(`Lauf ${runId} nicht gefunden`);
  const callId = row.callId ?? callIdFor(db, input.callSid);
  const updated = db
    .update(playbookRuns)
    .set({ answers: JSON.stringify(input.answers), callId, updatedAt: nowIso() })
    .where(eq(playbookRuns.id, runId))
    .returning()
    .get();
  return toRun(db, updated ?? row);
}

/** Answered fields of each run, rendered with the version it was filled with. */
export function runSummaries(db: Db, leadId: number): { callId: number | null; at: string; summary: PlaybookSummary }[] {
  const rows = db
    .select({ run: playbookRuns, version: playbookVersions })
    .from(playbookRuns)
    .innerJoin(
      playbookVersions,
      and(eq(playbookVersions.playbookId, playbookRuns.playbookId), eq(playbookVersions.version, playbookRuns.playbookVersion)),
    )
    .where(eq(playbookRuns.leadId, leadId))
    .all();
  return rows.flatMap(({ run, version }) => {
    const entries = summarizeAnswers(parseDefinition(version.definition), answersSchema.catch({}).parse(JSON.parse(run.answers)));
    if (entries.length === 0) return [];
    return [{ callId: run.callId, at: run.createdAt, summary: { runId: run.id, name: version.name, entries } }];
  });
}
