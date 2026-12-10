import { config, paths } from '@/config';
import { backupDb, pruneBackups } from './db/backup';
import { getDb } from './db/client';
import { syncRecordings } from './sync';

const holder = globalThis as typeof globalThis & { __crmJobs?: boolean };

function runBackup() {
  try {
    backupDb(paths.db, paths.backups);
    pruneBackups(paths.backups, config.backupKeepHourly, config.backupKeepDaily);
  } catch (e) {
    console.error('[backup]', e instanceof Error ? e.message : e);
  }
}

function runSync() {
  syncRecordings(getDb()).catch((e: unknown) => console.error('[sync]', e instanceof Error ? e.message : e));
}

/** Backup at start and hourly, recording sync every minute. One set of timers per process, also under HMR. */
export function startJobs(): void {
  if (holder.__crmJobs) return;
  holder.__crmJobs = true;
  runBackup(); // before migrations touch the file
  getDb();
  if (!config.jobsEnabled) return;
  setInterval(runBackup, config.backupIntervalMs).unref();
  runSync();
  setInterval(runSync, config.syncIntervalMs).unref();
}
