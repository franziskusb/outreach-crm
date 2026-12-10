import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { resolveInside } from '@/server/paths';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'calls-'));
fs.mkdirSync(path.join(root, '2026-12-10'));
fs.writeFileSync(path.join(root, '2026-12-10/a.mp3'), 'x');
fs.writeFileSync(path.join(root, '2026-12-10/a.json'), '{}');
const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'secret-'));
fs.writeFileSync(path.join(outside, 'b.mp3'), 'x');
fs.symlinkSync(path.join(outside, 'b.mp3'), path.join(root, 'link.mp3'));

describe('audio path guard', () => {
  it('serves mp3 files inside the root', () => expect(resolveInside(root, '2026-12-10/a.mp3', '.mp3')).not.toBeNull());
  it.each(['../secret/b.mp3', '2026-12-10/../../x.mp3', '/etc/passwd', '2026-12-10/a.json', 'missing.mp3', 'link.mp3', 'a\0.mp3'])(
    'rejects %s',
    (p) => expect(resolveInside(root, p, '.mp3')).toBeNull(),
  );
});
