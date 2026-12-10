import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { handle, readBody } from '@/server/http';
import { InputError, NotFoundError } from '@/server/leads';

const json = (body: string) => new Request('http://localhost/api', { method: 'POST', body });

describe('route helpers', () => {
  it('parses a valid body and rejects broken JSON as 400', async () => {
    expect(await readBody(json('{"n":1}'), z.object({ n: z.number() }))).toEqual({ n: 1 });
    const res = await handle(() => readBody(json('{'), z.object({})).then(() => new Response()));
    expect(res.status).toBe(400);
  });

  it('maps validation and domain errors to status codes', async () => {
    const zodRes = await handle(() => readBody(json('{"n":"x"}'), z.object({ n: z.number() })).then(() => new Response()));
    expect(zodRes.status).toBe(400);
    expect(((await zodRes.json()) as { error: string }).error).toContain('n:');
    expect((await handle(() => { throw new InputError('bad'); })).status).toBe(400);
    expect((await handle(() => { throw new NotFoundError('gone'); })).status).toBe(404);
  });

  it('hides internals on unexpected errors', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const res = await handle(() => { throw new Error('db path /secret'); });
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Interner Fehler' });
    log.mockRestore();
  });
});
