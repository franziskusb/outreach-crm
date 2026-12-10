import { expect, it } from 'vitest';
import { GET } from '@/app/api/token/route';

it('refuses Twilio tokens under test', async () => {
  const res = await GET();
  expect(res.status).toBe(403);
});
