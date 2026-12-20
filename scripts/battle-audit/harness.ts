import assert from 'node:assert/strict';
import {
  createRogueMon,
  RogueBattleSession,
} from '../../packages/battle-adapter/src/index.js';
import type {
  BattleConfig,
  BattleGimmickId,
  BattlePlayerAction,
  BattleSnapshot,
  RogueMonInstance,
  StatBlock,
} from '../../packages/shared/src/index.js';

export type AuditCategoryId =
  | 'types-moves'
  | 'weather-terrain'
  | 'abilities'
  | 'field-items'
  | 'gimmicks-doubles'
  | 'hp-safety'
  | 'deep-mechanics'
  | 'multi-round';

export interface AuditRunOptions {
  rounds: number;
  seed: string;
  verbose: boolean;
  failFast: boolean;
}

export interface AuditCaseDef {
  id: string;
  name: string;
  tags?: string[];
  run: (opts: AuditRunOptions) => void | Promise<void>;
}

export interface AuditSuiteDef {
  id: AuditCategoryId;
  title: string;
  description: string;
  buildCases: (opts: AuditRunOptions) => AuditCaseDef[];
}

export interface AuditCaseResult {
  category: AuditCategoryId;
  id: string;
  name: string;
  tags: string[];
  status: 'pass' | 'fail';
  durationMs: number;
  error?: string;
}

export interface AuditSuiteResult {
  id: AuditCategoryId;
  title: string;
  passed: number;
  failed: number;
  durationMs: number;
  cases: AuditCaseResult[];
}

export interface AuditReport {
  generatedAt: string;
  seed: string;
  rounds: number;
  totalPassed: number;
  totalFailed: number;
  totalDurationMs: number;
  suites: AuditSuiteResult[];
}

export interface TestMonSpec {
  speciesId: string;
  level?: number;
  moves: string[];
  ability?: string;
  forceAbility?: string;
  item?: string;
  nature?: string;
  teraType?: string;
  gigantamax?: boolean;
  status?: string;
  currentHpRatio?: number;
  ivs?: Partial<StatBlock>;
  evs?: Partial<StatBlock>;
  uid?: string;
}

const FIXED_IVS: StatBlock = { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 };

let monSeq = 1;

/**
 * Deterministic mon builder for battle audits: fixes IVs to 31 and nature to Hardy
 * unless overridden so damage comparisons isolate the exact mechanic under test.
 */
export function makeTestMon(spec: TestMonSpec): RogueMonInstance {
  const mon = createRogueMon({
    speciesId: spec.speciesId,
    level: spec.level ?? 50,
    customMoves: spec.moves,
    ability: spec.ability,
    item: spec.item,
    nature: spec.nature ?? 'Hardy',
    teraType: spec.teraType,
    gigantamax: spec.gigantamax,
    fixedIv: 31,
    uid: spec.uid ?? `audit_${spec.speciesId}_${monSeq++}`,
  });

  if (spec.ivs) {
    mon.ivs = { ...FIXED_IVS, ...spec.ivs };
  }

  if (spec.forceAbility) {
    mon.ability = spec.forceAbility;
  }
  if (spec.evs) {
    mon.evs = {
      hp: spec.evs.hp ?? 0,
      atk: spec.evs.atk ?? 0,
      def: spec.evs.def ?? 0,
      spa: spec.evs.spa ?? 0,
      spd: spec.evs.spd ?? 0,
      spe: spec.evs.spe ?? 0,
    };
  }
  if (spec.status) {
    mon.status = spec.status;
  }
  if (typeof spec.currentHpRatio === 'number') {
    mon.currentHp =
      spec.currentHpRatio <= 0
        ? 0
        : Math.max(1, Math.min(mon.maxHp, Math.floor(mon.maxHp * spec.currentHpRatio)));
  }
  return mon;
}

export function createAuditSession(
  playerParty: RogueMonInstance[],
  enemyParty: RogueMonInstance[],
  overrides: Partial<BattleConfig> = {}
): RogueBattleSession {
  const config: BattleConfig = {
    kind: overrides.kind ?? 'TRAINER',
    enemyName: overrides.enemyName ?? 'BattleAuditTester',
    levelCap: overrides.levelCap ?? 100,
    softLevelCap: overrides.softLevelCap ?? 100,
    difficulty: overrides.difficulty ?? 'AVERAGE',
    overLevel: true,
    evGain: false,
    expAll: false,
    battleSeed: overrides.battleSeed ?? 'battle-audit-fixed-seed',
    ...overrides,
  };
  return new RogueBattleSession(playerParty, enemyParty, config);
}

/**
 * Measures deterministic damage dealt by player move slot 1 against a passive Splash target
 * over `samples` distinct seeds, returning the median damage (filters out 1/24 random crits!).
 */
export function measureMedianDamage(
  buildSession: (seed: string) => RogueBattleSession,
  moveSlot = 1,
  samples = 7,
  baseSeed = 'dmg'
): { median: number; min: number; max: number; samples: number[]; firstSnapshot: BattleSnapshot; afterSnapshot: BattleSnapshot } {
  const values: number[] = [];
  let firstSnapshot!: BattleSnapshot;
  let afterSnapshot!: BattleSnapshot;

  for (let i = 0; i < samples; i++) {
    const session = buildSession(`${baseSeed}-${i}`);
    const before = session.getSnapshot();
    const hpBefore = before.enemyActive?.hp ?? 0;
    const after = session.submitAction({ type: 'move', moveSlot });
    const hpAfter = after.enemyActive?.hp ?? 0;
    values.push(Math.max(0, hpBefore - hpAfter));
    if (i === 0) {
      firstSnapshot = before;
      afterSnapshot = after;
    }
  }

  const sorted = [...values].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  return {
    median,
    min: sorted[0],
    max: sorted[sorted.length - 1],
    samples: values,
    firstSnapshot,
    afterSnapshot,
  };
}

/**
 * Asserts that `actual / baseline` falls within `[expectedRatio * (1 - tol), expectedRatio * (1 + tol)]`.
 * Default tolerance 0.16 easily accommodates Pokemon's 0.85..1.00 random damage roll when taking medians.
 */
export function assertRatio(
  actual: number,
  baseline: number,
  expectedRatio: number,
  label: string,
  tolerance = 0.16
): void {
  assert.ok(baseline > 0, `${label}: baseline damage must be > 0 (got ${baseline})`);
  const ratio = actual / baseline;
  const lo = expectedRatio * (1 - tolerance);
  const hi = expectedRatio * (1 + tolerance);
  assert.ok(
    ratio >= lo && ratio <= hi,
    `${label}: expected ratio ~${expectedRatio.toFixed(2)} (${lo.toFixed(2)}..${hi.toFixed(2)}), got ${ratio.toFixed(3)} (actual=${actual}, baseline=${baseline})`
  );
}

/**
 * Verifies core battle snapshot invariants that must hold after EVERY turn in ANY battle.
 */
export function assertSnapshotInvariants(snap: BattleSnapshot, context: string): void {
  // 1. JSON serialization must always succeed (UI/IPC safety)
  const serialized = JSON.stringify(snap);
  assert.ok(serialized.length > 0, `${context}: snapshot failed JSON serialization`);
  assert.ok(!serialized.includes(':NaN'), `${context}: snapshot contains NaN`);

  // 2. Turn & party counts
  assert.ok(Number.isInteger(snap.turn) && snap.turn >= 1, `${context}: invalid turn=${snap.turn}`);
  assert.ok(snap.enemyPartyRemaining >= 0 && snap.enemyPartyRemaining <= snap.enemyPartyTotal,
    `${context}: enemyPartyRemaining (${snap.enemyPartyRemaining}) out of [0, ${snap.enemyPartyTotal}]`);

  // 3. Active mons HP/MaxHP/fainted invariants
  for (const mon of [...snap.playerActives, ...snap.enemyActives]) {
    assert.ok(Number.isInteger(mon.hp) && mon.hp >= 0 && mon.hp <= mon.maxHp,
      `${context}: active ${mon.name} invalid HP ${mon.hp}/${mon.maxHp}`);
    assert.equal(mon.fainted, mon.hp === 0,
      `${context}: active ${mon.name} fainted=${mon.fainted} mismatches hp=${mon.hp}`);
  }

  // 4. Party member UID uniqueness & HP bounds
  const seenUids = new Set<string>();
  for (const pm of snap.playerParty) {
    assert.ok(!seenUids.has(pm.uid), `${context}: duplicate playerParty uid ${pm.uid}`);
    seenUids.add(pm.uid);
    assert.ok(Number.isInteger(pm.hp) && pm.hp >= 0 && pm.hp <= pm.maxHp,
      `${context}: party ${pm.name} invalid HP ${pm.hp}/${pm.maxHp}`);
    assert.equal(pm.fainted, pm.hp === 0,
      `${context}: party ${pm.name} fainted=${pm.fainted} mismatches hp=${pm.hp}`);
  }

  // 5. Move PP, living-party & controlled-slot HP safety when ongoing
  if (snap.outcome === 'ONGOING') {
    const anyLivingPlayer = snap.playerParty.some((m) => !m.fainted && m.hp > 0);
    assert.ok(anyLivingPlayer, `${context}: ONGOING battle has no living player pokemon (possible 0-HP lock)`);
    assert.ok(snap.enemyPartyRemaining > 0, `${context}: ONGOING battle has 0 living enemies`);
    if (!snap.forceSwitch && !snap.reviving) {
      const controlled = snap.playerActives[snap.activeControlSlot] ?? snap.playerActives[0];
      assert.ok(
        controlled && !controlled.fainted && controlled.hp > 0,
        `${context}: controlled active slot ${snap.activeControlSlot} is fainted/0-HP while exposing moves`
      );
      assert.ok(snap.availableMoves.length > 0, `${context}: ONGOING non-forceSwitch must expose availableMoves`);
      for (const mv of snap.availableMoves) {
        assert.ok(mv.pp >= 0 && mv.pp <= mv.maxPp, `${context}: move ${mv.id} invalid PP ${mv.pp}/${mv.maxPp}`);
      }
    }
  }

  // 6. Log text hygiene
  for (const entry of snap.logs) {
    assert.ok(typeof entry.text === 'string' && entry.text.trim().length > 0, `${context}: empty battle log entry`);
    assert.ok(!entry.text.includes('undefined') && !entry.text.includes('NaN'),
      `${context}: corrupted log text: "${entry.text}"`);
  }
}

/**
 * Inspects internal @pkmn/sim state to guarantee zero HP-lock / zombie / faintQueued desyncs.
 */
export function assertSimHpSafety(session: RogueBattleSession, context: string): void {
  const b = (session as unknown as {
    battle: {
      ended: boolean;
      p1: { pokemon: Array<{ name: string; hp: number; maxhp: number; fainted: boolean; faintQueued: boolean; isActive: boolean }>; active: Array<{ name: string; hp: number; fainted: boolean; isActive: boolean } | null> };
      p2: { pokemon: Array<{ name: string; hp: number; maxhp: number; fainted: boolean; faintQueued: boolean; isActive: boolean }>; active: Array<{ name: string; hp: number; fainted: boolean; isActive: boolean } | null> };
    };
  }).battle;

  for (const sideLabel of ['p1', 'p2'] as const) {
    const side = b[sideLabel];
    for (const mon of side.pokemon) {
      assert.ok(
        !(mon.hp <= 0 && !mon.fainted),
        `${context}: ${sideLabel} ${mon.name} has hp=${mon.hp} with fainted=false (0-HP lock!)`
      );
      assert.ok(
        !(!mon.fainted && mon.faintQueued),
        `${context}: ${sideLabel} ${mon.name} has faintQueued=true while unfainted (revive faint-lock!)`
      );
    }
    if (!b.ended) {
      for (const act of side.active) {
        if (!act) continue;
        assert.ok(
          act.fainted || act.isActive,
          `${context}: ${sideLabel} active ${act.name} has hp=${act.hp}, fainted=false, isActive=false (zombie HP-lock!)`
        );
      }
    }
  }
}

export function seededRng(seedStr: string): () => number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return () => {
    h += 0x6d2b79f5;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Picks a legal action for the player in an automated multi-round stress battle.
 */
export function pickAutoPlayerAction(snap: BattleSnapshot, rand: () => number): BattlePlayerAction {
  if (snap.forceSwitch || snap.reviving) {
    const candidates = snap.playerParty.filter((m) =>
      snap.reviving ? m.fainted : !m.fainted && !m.active
    );
    const chosen = candidates[Math.floor(rand() * candidates.length)] ?? snap.playerParty[0];
    return { type: 'switch', partySlot: chosen.slotIndex };
  }

  const usable = snap.availableMoves.filter((m) => !m.disabled);
  const chosenMove = usable.length > 0
    ? usable[Math.floor(rand() * usable.length)]
    : snap.availableMoves[0];

  let targetSlot: number | undefined;
  if (snap.doubles) {
    const aliveFoes = snap.enemyActives
      .map((m, i) => ({ m, slot: i + 1 }))
      .filter((x) => !x.m.fainted);
    if (chosenMove.target === 'adjacentAlly') {
      targetSlot = snap.activeControlSlot === 0 ? -2 : -1;
    } else if (
      chosenMove.target === 'normal' ||
      chosenMove.target === 'any' ||
      chosenMove.target === 'adjacentFoe'
    ) {
      targetSlot = aliveFoes[Math.floor(rand() * aliveFoes.length)]?.slot ?? 1;
    }
  }

  let gimmick: BattleGimmickId | undefined;
  const gs = snap.gimmickState;
  if (gs && rand() < 0.35) {
    if (gs.canMega) gimmick = 'mega';
    else if (gs.canTera) gimmick = 'tera';
    else if (gs.canDynamax) gimmick = 'dynamax';
    else if (gs.canZMove && gs.zMoveNames?.[chosenMove.slotIndex - 1]) gimmick = 'zmove';
  }

  return {
    type: 'move',
    moveSlot: chosenMove?.slotIndex ?? 1,
    ...(targetSlot !== undefined ? { targetSlot } : {}),
    ...(gimmick ? { gimmick } : {}),
  };
}
