import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';

const NAME = /^crm-(\d{8})-(\d{4})\.sqlite$/;

function stamp(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}-${p(d.getUTCHours())}${p(d.getUTCMinutes())}`;
}

/** Consistent online copy via VACUUM INTO (safe while the app writes). Returns the file or null if no DB yet. */
export function backupDb(dbFile: string, backupDir: string, now = new Date()): string | null {
  if (!fs.existsSync(dbFile)) return null;
  fs.mkdirSync(backupDir, { recursive: true });
  const target = path.join(backupDir, `crm-${stamp(now)}.sqlite`);
  if (fs.existsSync(target)) return target;
  const sqlite = new Database(dbFile, { readonly: true });
  try {
    sqlite.prepare('VACUUM INTO ?').run(target);
  } finally {
    sqlite.close();
  }
  return target;
}

/** Names to delete: keep the newest `hourly` files plus the newest file of each of the last `daily` days. */
export function backupsToPrune(names: readonly string[], hourly: number, daily: number): string[] {
  const sorted = names.filter((n) => NAME.test(n)).sort().reverse();
  const keep = new Set(sorted.slice(0, hourly));
  const days = new Set<string>();
  for (const name of sorted) {
    const day = NAME.exec(name)?.[1];
    if (!day || days.has(day)) continue;
    if (days.size >= daily) break;
    days.add(day);
    keep.add(name);
  }
  return sorted.filter((n) => !keep.has(n));
}

export function pruneBackups(backupDir: string, hourly: number, daily: number): number {
  if (!fs.existsSync(backupDir)) return 0;
  const doomed = backupsToPrune(fs.readdirSync(backupDir), hourly, daily);
  for (const name of doomed) fs.rmSync(path.join(backupDir, name));
  return doomed.length;
}
