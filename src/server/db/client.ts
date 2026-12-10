import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { drizzle, type BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { paths } from '@/config';
import { seedPlaybooks } from '../playbooks';
import { getSettings, syncTestLead } from '../settings';
import * as schema from './schema';

export type Db = BetterSQLite3Database<typeof schema>;

export function openDb(file: string, migrationsFolder = paths.migrations): { db: Db; close: () => void } {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const sqlite = new Database(file);
  sqlite.pragma('journal_mode = WAL');
  sqlite.pragma('foreign_keys = ON');
  sqlite.pragma('busy_timeout = 5000');
  const db = drizzle(sqlite, { schema });
  migrate(db, { migrationsFolder });
  return { db, close: () => sqlite.close() };
}

// One connection per process; survives dev hot reloads.
const holder = globalThis as typeof globalThis & { __crmDb?: Db };

export function getDb(): Db {
  if (!holder.__crmDb) {
    holder.__crmDb = openDb(paths.db).db;
    seedPlaybooks(holder.__crmDb);
    syncTestLead(holder.__crmDb, getSettings(holder.__crmDb));
  }
  return holder.__crmDb;
}
