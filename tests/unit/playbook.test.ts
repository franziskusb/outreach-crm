import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { activePath, playbookDefinitionSchema, renderScript, scriptSegments, summarizeAnswers, type PlaybookDefinition } from '@/lib/playbook';
import { openDb } from '@/server/db/client';
import { leads, playbooks } from '@/server/db/schema';
import { createRun, listPlaybooks, runSummaries, savePlaybook, SEEDS, seedPlaybooks, updateRun } from '@/server/playbooks';

const def: PlaybookDefinition = {
  steps: [
    {
      id: 'start',
      title: 'Start',
      nodes: [
        { type: 'say', id: 'hi', text: 'Hallo {{lead.owner}}, hier ist {{me.name}} wegen {{lead.name}}.' },
        { type: 'choice', id: 'reached', label: 'Erreicht?', options: [{ value: 'ja', label: 'Ja', goto: 'pitch' }, { value: 'nein', label: 'Nein', goto: 'end' }] },
      ],
    },
    { id: 'pitch', title: 'Pitch', nodes: [{ type: 'check', id: 'dm', label: 'Entscheider', withNote: true }], next: 'end' },
    { id: 'end', title: 'Ende', nodes: [{ type: 'text', id: 'note', label: 'Notiz' }, { type: 'number', id: 'budget', label: 'Budget', unit: '€' }, { type: 'objection', id: 'teuer', title: 'Zu teuer', response: 'Verstehe.' }] },
  ],
};

describe('playbook definition schema', () => {
  it('accepts a valid definition', () => expect(playbookDefinitionSchema.safeParse(def).success).toBe(true));
  it('rejects a branch to a missing step', () => {
    const bad = structuredClone(def);
    const choice = bad.steps[0]?.nodes[1];
    if (choice?.type === 'choice' && choice.options[0]) choice.options[0].goto = 'nirgendwo';
    const r = playbookDefinitionSchema.safeParse(bad);
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.message).toContain('nirgendwo');
  });
  it('rejects duplicate ids, unknown node types and empty playbooks', () => {
    const dup = structuredClone(def);
    dup.steps[1]?.nodes.push({ type: 'text', id: 'note', label: 'Doppelt' });
    expect(playbookDefinitionSchema.safeParse(dup).success).toBe(false);
    expect(playbookDefinitionSchema.safeParse({ steps: [{ id: 'a', title: 'A', nodes: [{ type: 'video', id: 'x' }] }] }).success).toBe(false);
    expect(playbookDefinitionSchema.safeParse({ steps: [] }).success).toBe(false);
  });
  it('validates all seeds', () => {
    expect(SEEDS.map((s) => s.slug)).toEqual(['gatekeeper', 'opening', 'setting']);
  });
});

describe('playbook helpers', () => {
  it('renders placeholders', () => {
    expect(renderScript('Hallo {{lead.owner}}, {{me.name}} / {{lead.name}}', { lead: { name: 'Lindner', owner: null }, me: { name: 'F' } })).toBe(
      'Hallo Inhaber, F / Lindner',
    );
  });
  it('follows the chosen branch', () => {
    expect(activePath(def, {})).toEqual(['start', 'pitch', 'end']);
    expect(activePath(def, { reached: 'nein' })).toEqual(['start', 'end']);
  });
  it('summarizes answered fields only', () => {
    expect(summarizeAnswers(def, { reached: 'ja', dm: { checked: true, note: 'Chef selbst' }, note: '', teuer: true, budget: 5000 })).toEqual([
      { label: 'Erreicht?', value: 'Ja' },
      { label: 'Entscheider', value: 'ja, Chef selbst' },
      { label: 'Budget', value: '5000 €' },
      { label: 'Einwand: Zu teuer', value: 'behandelt' },
    ]);
  });
});

describe('playbook storage', () => {
  const { db } = openDb(path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'crm-pb-')), 'crm.sqlite'));
  it('seeds idempotently and never overwrites edits', () => {
    seedPlaybooks(db);
    seedPlaybooks(db);
    expect(listPlaybooks(db)).toHaveLength(3);
    const gk = listPlaybooks(db)[0];
    if (!gk) throw new Error('no seed');
    savePlaybook(db, gk.id, { name: 'Mein Gatekeeper', purpose: 'gatekeeper', definition: def });
    seedPlaybooks(db);
    const after = db.select().from(playbooks).where(eq(playbooks.id, gk.id)).get();
    expect(after?.name).toBe('Mein Gatekeeper');
    expect(after?.version).toBe(2);
  });
  it('keeps the version a run was filled with', () => {
    const lead = db.insert(leads).values({ placeId: 'X', name: 'Test GmbH' }).returning().get();
    const pb = listPlaybooks(db)[0];
    if (!pb) throw new Error('no playbook');
    const run = createRun(db, lead.id, { playbookId: pb.id, callSid: null, answers: { reached: 'ja' } });
    updateRun(db, run.id, { answers: { reached: 'ja', note: 'Rückruf Freitag' } });
    savePlaybook(db, pb.id, { name: 'Umbenannt', purpose: 'gatekeeper', definition: { steps: [{ id: 'x', title: 'X', nodes: [] }] } });
    const [summary] = runSummaries(db, lead.id);
    expect(summary?.summary.name).toBe('Mein Gatekeeper');
    expect(summary?.summary.entries).toEqual([
      { label: 'Erreicht?', value: 'Ja' },
      { label: 'Notiz', value: 'Rückruf Freitag' },
    ]);
  });
});

describe('scriptSegments', () => {
  const me = { name: 'F' };
  it('marks only the surname of the owner', () => {
    expect(scriptSegments('Mit {{lead.owner}} sprechen, {{me.name}}.', { lead: { name: 'X', owner: 'Thomas Becker' }, me })).toEqual([
      { text: 'Mit ' },
      { text: 'Thomas ' },
      { text: 'Becker', strong: true },
      { text: ' sprechen, F.' },
    ]);
  });
  it('marks a single-word owner and leaves the fallback plain', () => {
    expect(scriptSegments('{{lead.owner}}', { lead: { name: 'X', owner: 'Becker' }, me })).toEqual([{ text: 'Becker', strong: true }]);
    expect(scriptSegments('Hallo {{ lead.owner }}', { lead: { name: 'X', owner: null }, me })).toEqual([{ text: 'Hallo ' }, { text: 'Inhaber' }]);
  });
});
