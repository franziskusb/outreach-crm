import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { leadResponse, tagInput, tagsResponse } from '@/lib/api';
import { openDb } from '@/server/db/client';
import { leads, tags } from '@/server/db/schema';
import { getLead, listLeads, NotFoundError } from '@/server/leads';
import { addLeadTag, listTags, removeLeadTag } from '@/server/tags';

describe('tag input', () => {
  it('trims and collapses whitespace', () => {
    expect(tagInput.parse({ name: '  Befragung   neu ' })).toEqual({ name: 'Befragung neu' });
  });

  it('rejects empty, too long and comma names', () => {
    for (const name of ['', '   ', 'a'.repeat(41), 'a,b', 7]) expect(tagInput.safeParse({ name }).success).toBe(false);
    expect(tagInput.safeParse({}).success).toBe(false);
  });
});

describe('lead tags', () => {
  const { db } = openDb(path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'crm-tags-')), 'crm.sqlite'));
  const a = db.insert(leads).values({ placeId: 'A', name: 'A' }).returning().get();
  const b = db.insert(leads).values({ placeId: 'B', name: 'B' }).returning().get();

  it('starts without tags', () => {
    expect(listLeads(db).map((l) => l.tags)).toEqual([[], []]);
    expect(listTags(db)).toEqual([]);
  });

  it('adds tags, reuses existing ones ignoring case and ignores duplicates', () => {
    expect(addLeadTag(db, a.id, 'Befragung').tags).toEqual(['Befragung']);
    expect(addLeadTag(db, a.id, 'befragung').tags).toEqual(['Befragung']);
    expect(addLeadTag(db, a.id, 'Ärzte').tags).toEqual(['Ärzte', 'Befragung']);
    const lead = addLeadTag(db, b.id, 'ÄRZTE');
    expect(lead.tags).toEqual(['Ärzte']);
    expect(leadResponse.parse({ lead })).toBeTruthy();
    expect(db.select().from(tags).all()).toHaveLength(2);
  });

  it('lists tags with their lead count', () => {
    const list = listTags(db);
    expect(tagsResponse.parse({ tags: list }).tags).toEqual([
      { name: 'Ärzte', count: 2 },
      { name: 'Befragung', count: 1 },
    ]);
  });

  it('removes a tag from one lead and drops unused tags', () => {
    expect(removeLeadTag(db, a.id, 'ärzte').tags).toEqual(['Befragung']);
    expect(getLead(db, b.id).tags).toEqual(['Ärzte']);
    expect(removeLeadTag(db, a.id, 'Befragung').tags).toEqual([]);
    expect(listTags(db)).toEqual([{ name: 'Ärzte', count: 1 }]);
    expect(removeLeadTag(db, a.id, 'unbekannt').tags).toEqual([]);
  });

  it('throws for unknown leads', () => {
    expect(() => addLeadTag(db, 9999, 'X')).toThrow(NotFoundError);
    expect(() => removeLeadTag(db, 9999, 'X')).toThrow(NotFoundError);
  });
});
