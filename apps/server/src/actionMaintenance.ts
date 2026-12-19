// Test-lab handoff only. Both services must be stopped and the continuous
// history reviewed before using this on the incoming copy. No HTTP endpoint.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { ActionLedger } from './actionLedger.js';

export function invalidateLegacyActions(dbPath: string, profileIds: readonly string[]) {
  const root = fileURLToPath(new URL('../../../.mobile-lab.local', import.meta.url));
  const file = path.resolve(dbPath);
  const relative = path.relative(root, file).split(path.sep).join('/');
  if (!/^run-[A-Za-z0-9]+\/data\/rogue\.sqlite$/.test(relative) ||
      fs.realpathSync(file) !== file || !fs.statSync(file).isFile() || fs.statSync(file).nlink !== 1) {
    throw new Error('Only an isolated lab copy can be migrated');
  }
  const owners = new Set(profileIds);
  if (!owners.size || owners.size !== profileIds.length) throw new Error('Expected a distinct list of affected owners');
  const db = new DatabaseSync(file);
  try {
    db.exec('BEGIN EXCLUSIVE');
    const exists = db.prepare('SELECT 1 FROM profiles WHERE id=?');
    if ([...owners].some(id => typeof id !== 'string' || !id || !exists.get(id))) {
      throw new Error('Missing affected owner');
    }
    const ledger = new ActionLedger(db);
    for (const owner of owners) ledger.advance(owner);
    db.exec('COMMIT');
    return { rotated: owners.size };
  } catch (error) {
    if (db.isTransaction) db.exec('ROLLBACK');
    throw error;
  } finally {
    db.close();
  }
}
