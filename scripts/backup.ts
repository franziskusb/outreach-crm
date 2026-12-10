import { config, paths } from '../src/config';
import { backupDb, pruneBackups } from '../src/server/db/backup';

const file = backupDb(paths.db, paths.backups);
const pruned = pruneBackups(paths.backups, config.backupKeepHourly, config.backupKeepDaily);
console.log(file ? `backup: ${file}` : `no database at ${paths.db}`);
if (pruned) console.log(`pruned ${pruned} old backups`);
