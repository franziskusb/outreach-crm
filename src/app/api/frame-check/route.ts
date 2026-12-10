import { frameCheckQuery, frameCheckResponse } from '@/lib/api';
import { checkFrameHeaders } from '@/lib/frame';
import { handle, readParams, respond } from '@/server/http';

export const dynamic = 'force-dynamic';

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36';

export function GET(req: Request) {
  return handle(async () => {
    const reqUrl = new URL(req.url);
    const { url } = readParams(Object.fromEntries(reqUrl.searchParams), frameCheckQuery);
    try {
      const res = await fetch(url, { redirect: 'follow', headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(8000) });
      await res.body?.cancel();
      const verdict = checkFrameHeaders(
        { xFrameOptions: res.headers.get('x-frame-options'), csp: res.headers.get('content-security-policy') },
        reqUrl.origin,
      );
      return respond(frameCheckResponse, {
        allowed: verdict.allowed,
        url: res.url || url,
        reason: verdict.allowed ? null : verdict.reason,
      });
    } catch {
      return respond(frameCheckResponse, { allowed: false, url, reason: 'Die Website ist gerade nicht erreichbar.' });
    }
  });
}
