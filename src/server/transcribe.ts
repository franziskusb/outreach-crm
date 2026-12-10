import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { paths } from '@/config';

/** Start transcribe.py (mlx-whisper, Python only) detached; it writes <file>.md next to the mp3. */
export function transcribeAsync(mp3: string, python: string): void {
  // A bare command such as "python3" is resolved via PATH; an explicit path must exist.
  if (python.includes('/') && !fs.existsSync(python)) return;
  const log = fs.openSync(`${mp3}.log`, 'w');
  const child = spawn(python, [paths.transcribeScript, mp3], {
    detached: true,
    stdio: ['ignore', 'ignore', log],
  });
  child.on('error', (e) => console.error('[transcribe]', e.message));
  child.unref();
  fs.closeSync(log);
}
