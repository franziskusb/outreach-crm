import { describe, expect, it } from 'vitest';
import { backupsToPrune } from '@/server/db/backup';

describe('backup retention', () => {
  it('keeps the newest hourly files and one per day', () => {
    const names: string[] = [];
    for (let d = 1; d <= 5; d++) for (let h = 0; h < 24; h++) names.push(`crm-202612${String(d).padStart(2, '0')}-${String(h).padStart(2, '0')}00.sqlite`);
    const doomed = backupsToPrune([...names, 'other.txt'], 48, 3);
    const kept = names.filter((n) => !doomed.includes(n));
    expect(kept).toHaveLength(48 + 1); // two full days + newest of day 3
    expect(kept).toContain('crm-20261203-2300.sqlite');
    expect(doomed).not.toContain('other.txt');
  });
});
