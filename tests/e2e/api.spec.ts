import { expect, test } from '@playwright/test';
import { appointmentResponse, leadResponse, leadsResponse, tagsResponse, playbookRunResponse, playbooksResponse, statsResponse, timelineResponse } from '../../src/lib/api';

async function leadId(request: import('@playwright/test').APIRequestContext, placeId: string) {
  const { leads } = leadsResponse.parse(await (await request.get('/api/leads')).json());
  const lead = leads.find((l) => l.placeId === placeId);
  if (!lead) throw new Error(`no lead ${placeId}`);
  return lead.id;
}

test('lists all leads with the test lead first', async ({ request }) => {
  const res = await request.get('/api/leads');
  expect(res.status()).toBe(200);
  const { leads } = leadsResponse.parse(await res.json());
  expect(leads).toHaveLength(7);
  expect(leads[0]).toMatchObject({ isTest: true, name: 'Testanruf' });
});

test('validates and applies lead updates', async ({ request }) => {
  const id = await leadId(request, 'P6');
  const bad = await request.patch(`/api/leads/${id}`, { data: { stage: 'in_bearbeitung', nextContactAt: null } });
  expect(bad.status()).toBe(400);
  expect(await bad.json()).toMatchObject({ error: expect.stringContaining('nächsten Kontakt') });
  expect((await request.patch(`/api/leads/${id}`, { data: { stage: 'bogus' } })).status()).toBe(400);
  const ok = await request.patch(`/api/leads/${id}`, { data: { stage: 'in_bearbeitung', nextContactAt: '2030-01-02T08:00:00Z' } });
  expect(ok.status()).toBe(200);
  expect(leadResponse.parse(await ok.json()).lead).toMatchObject({ stage: 'in_bearbeitung', nextContactAt: '2030-01-02T08:00:00Z' });
  expect((await request.get('/api/leads/99999')).status()).toBe(404);
});

test('adds, lists and removes lead tags', async ({ request }) => {
  const id = await leadId(request, 'P4');
  expect((await request.post(`/api/leads/${id}/tags`, { data: { name: 'a,b' } })).status()).toBe(400);
  expect((await request.post('/api/leads/99999/tags', { data: { name: 'Befragung' } })).status()).toBe(404);
  const added = await request.post(`/api/leads/${id}/tags`, { data: { name: ' Befragung ' } });
  expect(added.status()).toBe(200);
  expect(leadResponse.parse(await added.json()).lead.tags).toEqual(['Befragung']);
  const { tags } = tagsResponse.parse(await (await request.get('/api/tags')).json());
  expect(tags).toContainEqual({ name: 'Befragung', count: 1 });
  const removed = await request.delete(`/api/leads/${id}/tags`, { data: { name: 'befragung' } });
  expect(leadResponse.parse(await removed.json()).lead.tags).toEqual([]);
  expect(tagsResponse.parse(await (await request.get('/api/tags')).json()).tags).toEqual([]);
});

test('maps a call and shows it in the timeline', async ({ request }) => {
  const id = await leadId(request, 'P6');
  const callSid = 'CA' + 'api'.padEnd(32, '1');
  expect((await request.post('/api/callmap', { data: { callSid, leadId: id, direction: 'outbound', record: true } })).status()).toBe(200);
  expect((await request.post('/api/callmap', { data: { callSid: 'nope', leadId: id, direction: 'outbound', record: true } })).status()).toBe(400);
  const { items } = timelineResponse.parse(await (await request.get(`/api/leads/${id}/timeline`)).json());
  expect(items.some((i) => i.type === 'call' && i.callSid === callSid)).toBe(true);
});

test('streams test lead audio and blocks path traversal', async ({ request }) => {
  const { items } = timelineResponse.parse(await (await request.get(`/api/leads/${await leadId(request, 'test')}/timeline`)).json());
  const call = items.find((i) => i.type === 'call' && i.recordings.length > 0);
  const url = call?.type === 'call' ? call.recordings[0]?.audioUrl : undefined;
  expect(url).toBeTruthy();
  const audio = await request.get(url ?? '');
  expect(audio.status()).toBe(200);
  expect(audio.headers()['content-type']).toBe('audio/mpeg');
  const ranged = await request.get(url ?? '', { headers: { Range: 'bytes=0-99' } });
  expect(ranged.status()).toBe(206);
  for (const bad of ['/api/audio/..%2Fcrm.sqlite', '/api/audio/..%2F..%2Fpackage.json', '/api/audio/2026-12-10/x.json', '/api/audio/%2Fetc%2Fpasswd']) {
    expect((await request.get(bad)).status(), bad).toBe(404);
  }
});

test('stores playbook runs and summarizes them', async ({ request }) => {
  const id = await leadId(request, 'P5');
  const { playbooks } = playbooksResponse.parse(await (await request.get('/api/playbooks')).json());
  expect(playbooks.map((p) => p.slug)).toEqual(['gatekeeper', 'opening', 'setting']);
  const setting = playbooks.find((p) => p.slug === 'setting');
  const check = setting?.definition.steps.flatMap((s) => s.nodes).find((n) => n.type === 'check');
  if (!setting || !check) throw new Error('setting playbook without checks');
  const created = await request.post(`/api/leads/${id}/playbook-runs`, { data: { playbookId: setting.id, callSid: null, answers: {} } });
  expect(created.status()).toBe(201);
  const { run } = playbookRunResponse.parse(await created.json());
  expect((await request.patch(`/api/playbook-runs/${run.id}`, { data: { answers: { 'Bad Id!': true } } })).status()).toBe(400);
  const upd = await request.patch(`/api/playbook-runs/${run.id}`, { data: { answers: { [check.id]: { checked: true, note: 'passt' } } } });
  expect(playbookRunResponse.parse(await upd.json()).run.playbookVersion).toBe(setting.version);
  const { items } = timelineResponse.parse(await (await request.get(`/api/leads/${id}/timeline`)).json());
  const entry = items.find((i) => i.type === 'playbook');
  expect(entry?.type === 'playbook' && entry.summary.entries[0]?.value).toBe('ja, passt');
  const invalid = await request.put(`/api/playbooks/${setting.id}`, {
    data: { name: 'x', purpose: 'setting', definition: { steps: [{ id: 'a', title: 'A', nodes: [], next: 'fehlt' }] } },
  });
  expect(invalid.status()).toBe(400);
});

test('computes stats', async ({ request }) => {
  const stats = statsResponse.parse(await (await request.get('/api/stats')).json());
  expect(stats.totals.calls).toBeGreaterThanOrEqual(13);
  expect(stats.funnel.find((f) => f.stage === 'qualifiziert')?.count).toBe(1);
  expect(stats.sales).toMatchObject({ settingsBooked: 2, settingsHeld: 0, showRate: null, closeRate: null });
});

test('validates and stores appointment outcomes', async ({ request }) => {
  const id = await leadId(request, 'P5');
  const { items } = timelineResponse.parse(await (await request.get(`/api/leads/${id}/timeline`)).json());
  const appt = items.find((i) => i.type === 'appointment');
  if (appt?.type !== 'appointment') throw new Error('P5 without appointment');
  expect(appt.outcome).toBeNull();
  const url = `/api/appointments/${appt.id}`;
  for (const data of [{ outcome: 'held' }, {}, { outcome: '' }]) {
    expect((await request.patch(url, { data })).status(), JSON.stringify(data)).toBe(400);
  }
  expect((await request.patch('/api/appointments/99999', { data: { outcome: 'stattgefunden' } })).status()).toBe(404);
  expect((await request.patch('/api/appointments/abc', { data: { outcome: 'stattgefunden' } })).status()).toBe(400);
  const ok = await request.patch(url, { data: { outcome: 'verschoben' } });
  expect(ok.status()).toBe(200);
  expect(appointmentResponse.parse(await ok.json()).appointment).toMatchObject({ id: appt.id, outcome: 'verschoben' });
  // Cleared again so the UI spec starts without outcomes.
  const cleared = await request.patch(url, { data: { outcome: null } });
  expect(appointmentResponse.parse(await cleared.json()).appointment.outcome).toBeNull();
});

test('never hands out a Twilio token in e2e', async ({ request }) => {
  expect((await request.get('/api/token')).status()).toBe(403);
});
