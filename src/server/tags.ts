import { and, eq, sql } from 'drizzle-orm';
import type { Lead, TagCount } from '@/lib/api';
import { nowIso } from '@/lib/time';
import type { Db } from './db/client';
import { leadTags, tags } from './db/schema';
import { byName, getLead } from './leads';

const fold = (s: string) => s.toLocaleLowerCase('de');

/** SQLite's lower() only folds ASCII, so the case-insensitive match runs here (few tags). */
function findTag(db: Db, name: string) {
  return db
    .select()
    .from(tags)
    .all()
    .find((t) => fold(t.name) === fold(name));
}

export function listTags(db: Db): TagCount[] {
  return db
    .select({ name: tags.name, count: sql<number>`count(${leadTags.leadId})` })
    .from(tags)
    .leftJoin(leadTags, eq(leadTags.tagId, tags.id))
    .groupBy(tags.id)
    .all()
    .sort((a, b) => byName(a.name, b.name));
}

/** Reuses an existing tag regardless of case; adding a tag twice is a no-op. */
export function addLeadTag(db: Db, leadId: number, name: string): Lead {
  getLead(db, leadId);
  db.transaction(() => {
    const tag = findTag(db, name) ?? db.insert(tags).values({ name, createdAt: nowIso() }).returning().get();
    db.insert(leadTags).values({ leadId, tagId: tag.id, createdAt: nowIso() }).onConflictDoNothing().run();
  });
  return getLead(db, leadId);
}

/** Removes the tag from the lead and drops the tag once no lead uses it. */
export function removeLeadTag(db: Db, leadId: number, name: string): Lead {
  getLead(db, leadId);
  db.transaction(() => {
    const tag = findTag(db, name);
    if (!tag) return;
    db.delete(leadTags).where(and(eq(leadTags.leadId, leadId), eq(leadTags.tagId, tag.id))).run();
    const used = db.select({ leadId: leadTags.leadId }).from(leadTags).where(eq(leadTags.tagId, tag.id)).limit(1).get();
    if (!used) db.delete(tags).where(eq(tags.id, tag.id)).run();
  });
  return getLead(db, leadId);
}
