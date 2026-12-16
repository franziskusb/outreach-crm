// Copies the Google opening hours from leads/places.jsonl into the leads. Local file only, no API call; run it again after a new lead scan.
import fs from 'node:fs';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { paths } from '../src/config';
import { fromGooglePeriods, googlePeriodsSchema } from '../src/lib/opening-hours';
import { openDb } from '../src/server/db/client';
import { leads } from '../src/server/db/schema';

const recordSchema = z.object({
  place: z.object({ id: z.string(), regularOpeningHours: z.object({ periods: googlePeriodsSchema }).optional() }),
});

const { db, close } = openDb(paths.db);
let updated = 0;
for (const line of fs.readFileSync(paths.places, 'utf8').split('\n')) {
  if (!line.trim()) continue;
  const { place } = recordSchema.parse(JSON.parse(line));
  if (!place.regularOpeningHours) continue;
  updated += db.update(leads).set({ openingHours: fromGooglePeriods(place.regularOpeningHours.periods) }).where(eq(leads.placeId, place.id)).run().changes;
}
console.log(`${updated} leads with opening hours`);
close();
