import type { BagHealItemId, PokeballId, RunState } from '@rogue/shared';
import {
  BERRY_HELD_ITEMS,
  EVO_ITEMS_CATALOG,
  pickStageHeldItem,
  TM_CATALOG,
  TR_CANDIDATE_CATALOG,
} from './items.js';

export type GameshowPrizeTier = 1 | 2 | 3;

export type GameshowPrizeGrant =
  | { kind: 'ball'; id: PokeballId; count: number; labelZh: string }
  | { kind: 'heal'; id: BagHealItemId; count: number; labelZh: string }
  | { kind: 'held'; id: string; count: number; labelZh: string }
  | { kind: 'evo'; id: string; count: number; labelZh: string }
  | { kind: 'tm'; moveId: string; count: number; labelZh: string }
  | { kind: 'tr'; moveId: string; count: number; labelZh: string };

export interface GameshowPrizeBundle {
  tier: GameshowPrizeTier;
  poolKey: string;
  money: number;
  grants: GameshowPrizeGrant[];
  summaryZh: string;
}

function hashPrizeSeed(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function pickSeeded<T>(items: readonly T[], seed: string): T {
  return items[hashPrizeSeed(seed) % items.length];
}

function formatSummary(money: number, grants: GameshowPrizeGrant[]): string {
  const parts = [`₽${money}`];
  for (const g of grants) {
    parts.push(`${g.labelZh}×${g.count}`);
  }
  return parts.join(' · ');
}

const TIER1_BALL_OPTIONS: ReadonlyArray<{ id: PokeballId; count: number; labelZh: string }> = [
  { id: 'quick-ball', count: 3, labelZh: '先机球' },
  { id: 'dusk-ball', count: 3, labelZh: '黑暗球' },
  { id: 'timer-ball', count: 3, labelZh: '计时球' },
  { id: 'great-ball', count: 4, labelZh: '超级球' },
];

const TIER1_BOOST_OPTIONS: ReadonlyArray<{ id: BagHealItemId; count: number; labelZh: string }> = [
  { id: 'x-attack', count: 2, labelZh: '力量强化' },
  { id: 'x-speed', count: 2, labelZh: '速度强化' },
  { id: 'x-sp-atk', count: 2, labelZh: '特攻强化' },
  { id: 'pp-up', count: 1, labelZh: 'PP提升剂' },
  { id: 'max-ether', count: 2, labelZh: 'PP单项全补剂' },
];

/**
 * Deterministically rolls a varied reward bundle for the given Gameshow win tier (1 | 2 | 3).
 * Uses unified item pools across all rule configurations (including Healing Flask mode).
 */
export function rollGameshowPrizeTier(
  run: Pick<RunState, 'stage' | 'bag'> & Partial<Pick<RunState, 'configLab' | 'activeCurses'>>,
  nodeSeed: string,
  tier: GameshowPrizeTier
): GameshowPrizeBundle {
  const gsScale = 1 + run.stage * 0.15;
  const noRevive = Boolean(
    run.configLab?.releaseOnFaint || run.activeCurses?.includes('curse_release_fainted')
  );

  if (tier === 1) {
    const money = Math.round(700 * gsScale);
    const roll = hashPrizeSeed(`${nodeSeed}-gs-t1-pool`) % 4;
    if (roll === 0) {
      const ball = pickSeeded(TIER1_BALL_OPTIONS, `${nodeSeed}-gs-t1-ball`);
      const grants: GameshowPrizeGrant[] = [{ kind: 'ball', ...ball }];
      return { tier, poolKey: 't1_balls', money, grants, summaryZh: formatSummary(money, grants) };
    }
    if (roll === 1) {
      const grants: GameshowPrizeGrant[] = [
        { kind: 'heal', id: 'hyper-potion', count: 2, labelZh: '厉害伤药' },
        noRevive
          ? { kind: 'heal', id: 'full-restore', count: 1, labelZh: '全复药' }
          : { kind: 'heal', id: 'revive', count: 1, labelZh: '活力碎片' },
      ];
      return { tier, poolKey: 't1_heals', money, grants, summaryZh: formatSummary(money, grants) };
    }
    if (roll === 2) {
      const berry = pickSeeded(BERRY_HELD_ITEMS, `${nodeSeed}-gs-t1-berry`);
      const grants: GameshowPrizeGrant[] = [
        { kind: 'held', id: berry.id, count: 2, labelZh: berry.nameZh },
      ];
      return { tier, poolKey: 't1_berries', money, grants, summaryZh: formatSummary(money, grants) };
    }
    const boost = pickSeeded(TIER1_BOOST_OPTIONS, `${nodeSeed}-gs-t1-boost`);
    const grants: GameshowPrizeGrant[] = [{ kind: 'heal', ...boost }];
    return { tier, poolKey: 't1_boost', money, grants, summaryZh: formatSummary(money, grants) };
  }

  if (tier === 2) {
    const money = Math.round(1400 * gsScale);
    const roll = hashPrizeSeed(`${nodeSeed}-gs-t2-pool`) % 5;
    const baseBall: GameshowPrizeGrant = { kind: 'ball', id: 'ultra-ball', count: 2, labelZh: '高级球' };
    if (roll === 0) {
      const evo = pickSeeded(EVO_ITEMS_CATALOG, `${nodeSeed}-gs-t2-evo`);
      const grants: GameshowPrizeGrant[] = [
        baseBall,
        { kind: 'evo', id: evo.id, count: 1, labelZh: evo.nameZh },
        { kind: 'heal', id: 'rare-candy', count: 1, labelZh: '神奇糖果' },
      ];
      return { tier, poolKey: 't2_evo', money, grants, summaryZh: formatSummary(money, grants) };
    }
    if (roll === 1) {
      const trA = pickSeeded(TR_CANDIDATE_CATALOG, `${nodeSeed}-gs-t2-tr1`);
      const restTrs = TR_CANDIDATE_CATALOG.filter((t) => t.moveId !== trA.moveId);
      const trB = pickSeeded(restTrs.length > 0 ? restTrs : TR_CANDIDATE_CATALOG, `${nodeSeed}-gs-t2-tr2`);
      const grants: GameshowPrizeGrant[] = [
        baseBall,
        { kind: 'tr', moveId: trA.moveId, count: 1, labelZh: `TR「${trA.nameZh}」` },
        { kind: 'tr', moveId: trB.moveId, count: 1, labelZh: `TR「${trB.nameZh}」` },
      ];
      return { tier, poolKey: 't2_tr', money, grants, summaryZh: formatSummary(money, grants) };
    }
    if (roll === 2) {
      const grants: GameshowPrizeGrant[] = [
        baseBall,
        { kind: 'heal', id: 'ability-capsule', count: 1, labelZh: '特性胶囊' },
        { kind: 'heal', id: 'full-restore', count: 1, labelZh: '全复药' },
      ];
      return { tier, poolKey: 't2_ability', money, grants, summaryZh: formatSummary(money, grants) };
    }
    if (roll === 3) {
      const grants: GameshowPrizeGrant[] = [
        baseBall,
        noRevive
          ? { kind: 'heal', id: 'full-restore', count: 2, labelZh: '全复药' }
          : { kind: 'heal', id: 'max-revive', count: 1, labelZh: '活力块' },
        { kind: 'heal', id: 'max-potion', count: 2, labelZh: '全满药' },
      ];
      return { tier, poolKey: 't2_recovery', money, grants, summaryZh: formatSummary(money, grants) };
    }
    const held = pickStageHeldItem(Math.min(13, Math.max(1, run.stage)), `${nodeSeed}-gs-t2-held`);
    const grants: GameshowPrizeGrant[] = [
      baseBall,
      { kind: 'held', id: held.id, count: 1, labelZh: held.nameZh },
    ];
    return { tier, poolKey: 't2_held', money, grants, summaryZh: formatSummary(money, grants) };
  }

  // Tier 3 (Grand Prize)
  const money = Math.round(2400 * gsScale);
  const roll = hashPrizeSeed(`${nodeSeed}-gs-t3-pool`) % 4;
  const grandBall: GameshowPrizeGrant = { kind: 'ball', id: 'ultra-ball', count: 3, labelZh: '高级球' };
  if (roll === 0) {
    const held = pickStageHeldItem(Math.min(13, run.stage + 2), `${nodeSeed}-gs-t3-held`);
    const grants: GameshowPrizeGrant[] = [
      grandBall,
      { kind: 'held', id: held.id, count: 1, labelZh: held.nameZh },
      { kind: 'heal', id: 'rare-candy', count: 2, labelZh: '神奇糖果' },
    ];
    return { tier, poolKey: 't3_gear', money, grants, summaryZh: formatSummary(money, grants) };
  }
  if (roll === 1) {
    const grants: GameshowPrizeGrant[] = [
      grandBall,
      { kind: 'heal', id: 'ability-patch', count: 1, labelZh: '特性膏药' },
      { kind: 'heal', id: 'rare-candy', count: 1, labelZh: '神奇糖果' },
    ];
    return { tier, poolKey: 't3_patch', money, grants, summaryZh: formatSummary(money, grants) };
  }
  if (roll === 2) {
    const held = pickStageHeldItem(Math.min(13, run.stage + 2), `${nodeSeed}-gs-t3-rare-held`);
    const specialBall: GameshowPrizeGrant =
      hashPrizeSeed(`${nodeSeed}-gs-t3-sball`) % 2 === 0
        ? { kind: 'ball', id: 'beast-ball', count: 2, labelZh: '究极球' }
        : { kind: 'ball', id: 'quick-ball', count: 3, labelZh: '先机球' };
    const grants: GameshowPrizeGrant[] = [
      specialBall,
      { kind: 'held', id: held.id, count: 1, labelZh: held.nameZh },
      noRevive
        ? { kind: 'heal', id: 'full-restore', count: 2, labelZh: '全复药' }
        : { kind: 'heal', id: 'max-revive', count: 1, labelZh: '活力块' },
    ];
    return { tier, poolKey: 't3_collector', money, grants, summaryZh: formatSummary(money, grants) };
  }

  const ownedTms = run.bag.tms ?? {};
  const unownedTms = TM_CATALOG.filter((tm) => !(ownedTms[tm.moveId] > 0));
  const tmPool = unownedTms.length > 0 ? unownedTms : TM_CATALOG;
  const tm = pickSeeded(tmPool, `${nodeSeed}-gs-t3-tm`);
  const held = pickStageHeldItem(Math.min(13, run.stage + 2), `${nodeSeed}-gs-t3-tm-held`);
  const grants: GameshowPrizeGrant[] = [
    grandBall,
    { kind: 'tm', moveId: tm.moveId, count: 1, labelZh: `TM「${tm.nameZh}」` },
    { kind: 'held', id: held.id, count: 1, labelZh: held.nameZh },
  ];
  return { tier, poolKey: 't3_tm', money, grants, summaryZh: formatSummary(money, grants) };
}

export function applyGameshowPrizeToRun(run: RunState, bundle: GameshowPrizeBundle): void {
  run.money += bundle.money;
  for (const g of bundle.grants) {
    if (g.kind === 'ball') {
      run.bag.balls[g.id] = (run.bag.balls[g.id] ?? 0) + g.count;
    } else if (g.kind === 'heal') {
      run.bag.heals[g.id] = (run.bag.heals[g.id] ?? 0) + g.count;
    } else if (g.kind === 'held') {
      run.bag.heldItems = run.bag.heldItems ?? {};
      run.bag.heldItems[g.id] = (run.bag.heldItems[g.id] ?? 0) + g.count;
    } else if (g.kind === 'evo') {
      run.bag.evoItems = run.bag.evoItems ?? {};
      run.bag.evoItems[g.id] = (run.bag.evoItems[g.id] ?? 0) + g.count;
    } else if (g.kind === 'tm') {
      run.bag.tms = run.bag.tms ?? {};
      run.bag.tms[g.moveId] = Math.max(1, (run.bag.tms[g.moveId] ?? 0) + g.count);
    } else if (g.kind === 'tr') {
      run.bag.trs = run.bag.trs ?? {};
      run.bag.trs[g.moveId] = (run.bag.trs[g.moveId] ?? 0) + g.count;
    }
  }
}
