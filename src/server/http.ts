import { NextResponse } from 'next/server';
import { z } from 'zod';
import { InputError, NotFoundError } from './leads';

/** JSON response typed by the shared response schema. */
export function respond<S extends z.ZodType>(_schema: S, data: z.input<S>, status = 200): NextResponse {
  return NextResponse.json(data, { status });
}

export function fail(error: string, status: number): NextResponse {
  return NextResponse.json({ error }, { status });
}

export async function readBody<S extends z.ZodType>(req: Request, schema: S): Promise<z.output<S>> {
  const raw: unknown = await req.json().catch(() => {
    throw new InputError('Ungültiges JSON');
  });
  return schema.parse(raw) as z.output<S>;
}

export function readParams<S extends z.ZodType>(params: unknown, schema: S): z.output<S> {
  return schema.parse(params) as z.output<S>;
}

/** Maps domain and validation errors to HTTP codes; everything else is a 500 without internals. */
export async function handle(fn: () => Promise<Response> | Response): Promise<Response> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof z.ZodError) return fail(e.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '), 400);
    if (e instanceof InputError) return fail(e.message, 400);
    if (e instanceof NotFoundError) return fail(e.message, 404);
    console.error('[api]', e instanceof Error ? e.message : 'unknown error');
    return fail('Interner Fehler', 500);
  }
}
