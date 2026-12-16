// Reads the homepage of each lead once and stores system and page builder. Re-checks unreachable and unknown ones; pass --all for every lead.
import { eq } from 'drizzle-orm';
import { paths } from '../src/config';
import { countValues, detectWebsiteTech, UNKNOWN_SYSTEM, type WebsiteTech } from '../src/lib/website-tech';
import { openDb } from '../src/server/db/client';
import { leads } from '../src/server/db/schema';

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36';
const CONCURRENCY = 16;

const { db, close } = openDb(paths.db);
const rows = db.select().from(leads).all().filter((l) => !l.isTest && l.website && (process.argv.includes('--all') || l.websiteSystem === null || l.websiteSystem === UNKNOWN_SYSTEM));
const byUrl = new Map<string, number[]>();
for (const l of rows) if (l.website) byUrl.set(l.website, [...(byUrl.get(l.website) ?? []), l.id]);

async function check(url: string): Promise<WebsiteTech | null> {
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'de' }, signal: AbortSignal.timeout(20_000) });
    return res.ok ? detectWebsiteTech(await res.text(), res.url) : null;
  } catch {
    return null;
  }
}

const queue = [...byUrl];
const found: (string | null)[] = [];
let failed = 0;
await Promise.all(
  Array.from({ length: CONCURRENCY }, async () => {
    for (let next = queue.pop(); next; next = queue.pop()) {
      const [url, ids] = next;
      const tech = await check(url);
      if (!tech) {
        failed += ids.length;
        continue;
      }
      for (const id of ids) {
        db.update(leads).set({ websiteSystem: tech.system, pageBuilder: tech.builder }).where(eq(leads.id, id)).run();
        found.push(tech.system);
      }
    }
  }),
);
console.log(`${rows.length} leads, ${failed} not reachable`);
for (const [system, n] of countValues(found)) console.log(`${system}: ${n}`);
close();
