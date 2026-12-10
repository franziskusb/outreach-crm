import fs from 'node:fs';
import { Readable } from 'node:stream';
import { paths } from '@/config';
import { fail } from '@/server/http';
import { resolveInside } from '@/server/paths';

export const dynamic = 'force-dynamic';

function fileStream(file: string, range?: { start: number; end: number }): ReadableStream<Uint8Array> {
  // Readable.toWeb is typed as ReadableStream<any>; file streams yield Buffers (Uint8Array).
  return Readable.toWeb(fs.createReadStream(file, range)) as ReadableStream<Uint8Array>;
}

export async function GET(req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const { path: segments } = await ctx.params;
  const file = resolveInside(paths.calls, segments.map((s) => decodeURIComponent(s)).join('/'), '.mp3');
  if (!file) return fail('Nicht gefunden', 404);
  const size = fs.statSync(file).size;
  const headers = { 'Content-Type': 'audio/mpeg', 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, max-age=3600' };
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get('range') ?? '');
  if (range && (range[1] || range[2])) {
    const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    if (start > end || start >= size) {
      return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
    }
    return new Response(fileStream(file, { start, end }), {
      status: 206,
      headers: { ...headers, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': String(end - start + 1) },
    });
  }
  return new Response(fileStream(file), { status: 200, headers: { ...headers, 'Content-Length': String(size) } });
}
