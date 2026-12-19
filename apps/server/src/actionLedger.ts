import { createHash, randomBytes } from 'node:crypto';
import { types } from 'node:util';
import {
  ACTION_ID, count, record, textId, validMon,
  type ActionOutcome, type RouteWildSpot, type RunState,
} from '@rogue/shared';
import type { SqliteDatabase } from './store.js';

const RECEIPTS_PER_PROFILE = 128;
export const ROUTE_REROLL = 'runs/route-reroll-wild';
type RouteReroll = {
  runId: string;
  stage: number;
  nodeId: string;
  rollCount: number;
  targetType: string;
  newSpot: RouteWildSpot;
};

export function validRerollSpot(spot: unknown, roll: number): spot is RouteWildSpot {
  if (!record(spot) || spot.isRare !== true) return false;
  const mon = spot.mon as RouteWildSpot['mon'];
  return validMon(mon) && spot.id === `wild_reroll_${roll}_${mon.speciesId}`;
}

type FinalOutcome = Exclude<ActionOutcome, 'STALE'>;
type Receipt = {
  action: string;
  request_hash: string | null;
  outcome: FinalOutcome;
  result_code: string | null;
};

export type SyncWork<T> = () => T & (T extends PromiseLike<unknown> ? never : unknown);

export function requireSync(work: Function) {
  if (types.isAsyncFunction(work)) throw new TypeError('SQLite transactions require synchronous work');
}

export function runSync<T>(work: SyncWork<T>): T {
  requireSync(work);
  const value = work();
  if (value != null && typeof (value as { then?: unknown }).then === 'function') {
    throw new TypeError('SQLite transaction returned a thenable');
  }
  return value;
}

// Shares the exact connection and transaction of ProfileStore. Receipts contain
// no payload or token. Only paid route spots have an associated result row.
export class ActionLedger {
  constructor(private readonly db: SqliteDatabase) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS action_revisions (
        profile_id TEXT PRIMARY KEY,
        revision TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS action_receipts (
        seq INTEGER PRIMARY KEY,
        profile_id TEXT NOT NULL,
        action_id TEXT NOT NULL,
        action TEXT NOT NULL,
        request_hash TEXT,
        outcome TEXT NOT NULL CHECK(outcome IN ('APPLIED','REJECTED','CANCELLED')),
        result_code TEXT,
        UNIQUE (profile_id, action_id)
      );
      CREATE INDEX IF NOT EXISTS action_recent ON action_receipts (profile_id, seq DESC);
      CREATE TABLE IF NOT EXISTS route_reroll_results (
        receipt_seq INTEGER PRIMARY KEY,
        run_id TEXT NOT NULL,
        stage INTEGER NOT NULL,
        node_id TEXT NOT NULL,
        roll_count INTEGER NOT NULL,
        target_type TEXT NOT NULL,
        spot_json TEXT NOT NULL
      );
      CREATE TRIGGER IF NOT EXISTS delete_route_reroll_result AFTER DELETE ON action_receipts
      WHEN OLD.action = '${ROUTE_REROLL}'
      BEGIN
        DELETE FROM route_reroll_results WHERE receipt_seq = OLD.seq;
      END;
    `);
  }

  revision(owner: string): string {
    const select = this.db.prepare('SELECT revision FROM action_revisions WHERE profile_id=?');
    const current = select.get(owner);
    if (current) return String(current.revision);
    this.db.prepare('INSERT OR IGNORE INTO action_revisions(profile_id, revision) VALUES (?,?)')
      .run(owner, randomBytes(16).toString('hex'));
    return String(select.get(owner)!.revision);
  }

  advance(owner: string): string {
    const revision = randomBytes(16).toString('hex');
    this.db.prepare('INSERT OR REPLACE INTO action_revisions(profile_id, revision) VALUES (?,?)')
      .run(owner, revision);
    return revision;
  }

  replaceArchive(owner: string): string {
    this.db.prepare('DELETE FROM action_receipts WHERE profile_id=?').run(owner);
    return this.advance(owner);
  }

  find(owner: string, key: string) {
    return this.db.prepare(
      'SELECT action,request_hash,outcome,result_code FROM action_receipts WHERE profile_id=? AND action_id=?'
    ).get(owner, key) as Receipt | undefined;
  }

  record(owner: string, key: string, action: string, hash: string | null, outcome: FinalOutcome, result?: string) {
    this.db.prepare(`INSERT INTO action_receipts(profile_id,action_id,action,request_hash,outcome,result_code)
      VALUES (?,?,?,?,?,?)`).run(owner, key, action, hash, outcome, result ?? null);
    this.db.prepare(`DELETE FROM action_receipts WHERE profile_id=? AND seq <=
      (SELECT seq FROM action_receipts WHERE profile_id=? ORDER BY seq DESC LIMIT 1 OFFSET ?)`)
      .run(owner, owner, RECEIPTS_PER_PROFILE);
    return this.advance(owner);
  }

  saveRouteReroll(owner: string, key: string, result: RouteReroll) {
    const { runId, stage, nodeId, rollCount, targetType, newSpot } = result;
    const inserted = this.db.prepare(`INSERT INTO route_reroll_results
      (receipt_seq,run_id,stage,node_id,roll_count,target_type,spot_json)
      SELECT seq,?,?,?,?,?,? FROM action_receipts
      WHERE profile_id=? AND action_id=? AND action=? AND outcome='APPLIED'
      RETURNING receipt_seq`).get(runId, stage, nodeId, rollCount, targetType, JSON.stringify(newSpot),
        owner, key, ROUTE_REROLL);
    if (!inserted) throw new Error('Missing applied route reroll receipt');
  }

  // A historical receipt may still be checked after leaving the room, but its
  // spot is only available in the original, unconsumed route.
  routeRerolls(run: RunState, validTypes: ReadonlySet<string>): (RouteReroll & { actionRef: string })[] {
    const { profileId, id: runId, stage, activeNodeId: nodeId, routeRerollCount: rolls } = run;
    if (!nodeId || run.status !== 'ACTIVE' || run.victoryLap?.active || !count(rolls) || !rolls ||
        run.completedNodeIds.includes(nodeId) || !run.nodes.some(n => n.id === nodeId && n.roomType === 'ROUTE')) {
      return [];
    }
    const consumed = run.routeProgressByNode?.[nodeId]?.consumedSpotIds ?? [];
    if (!Array.isArray(consumed)) return [];
    const rows = this.db.prepare(`SELECT r.action_id, s.roll_count, s.target_type, s.spot_json
      FROM action_receipts r JOIN route_reroll_results s ON s.receipt_seq=r.seq
      WHERE r.profile_id=? AND r.action=? AND r.outcome='APPLIED'
        AND s.run_id=? AND s.stage=? AND s.node_id=? AND s.roll_count BETWEEN 1 AND ?
      ORDER BY s.roll_count`).all(profileId, ROUTE_REROLL, runId, stage, nodeId, rolls);
    return rows.flatMap(row => {
      const { action_id: key, roll_count: rollCount, target_type: targetType, spot_json: json } = row;
      if (!textId(key) || !ACTION_ID.test(key) || !count(rollCount) ||
          !textId(targetType) || !validTypes.has(targetType) || typeof json !== 'string') return [];
      let newSpot: unknown;
      try { newSpot = JSON.parse(json); } catch { return []; }
      if (!validRerollSpot(newSpot, rollCount) || consumed.includes(newSpot.id)) return [];
      const actionRef = createHash('sha256').update(JSON.stringify([profileId, key])).digest('hex');
      return [{ actionRef, runId, stage, nodeId, rollCount, targetType, newSpot }];
    });
  }

  // Roll back a business refusal without losing its terminal receipt.
  business<T>(work: SyncWork<T>): T {
    this.db.exec('SAVEPOINT action_business');
    try {
      const value = runSync(work);
      this.db.exec('RELEASE action_business');
      return value;
    } catch (error) {
      this.db.exec('ROLLBACK TO action_business');
      this.db.exec('RELEASE action_business');
      throw error;
    }
  }
}
