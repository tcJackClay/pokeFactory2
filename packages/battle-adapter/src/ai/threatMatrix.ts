import { Dex } from '@pkmn/dex';
import type { Battle, Pokemon as SimPokemon } from '@pkmn/sim';
import {
  estimateExpectedDamage,
  getEffectiveMovePriority,
  type BattleSideId,
} from '../ai.js';

export interface MoveThreatDetail {
  moveId: string;
  moveSlot: number; // 1-based slot index
  minHpFrac: number;
  maxHpFrac: number;
  expectedHpFrac: number;
  maxHpPct: number;
  eff: number;
  accuracy: number;
  priority: number;
  isStatus: boolean;
}

export interface PairwiseThreat {
  bestMoveId: string;
  bestMoveSlot: number;
  minHpFrac: number;
  maxHpFrac: number;
  expectedHpFrac: number;
  maxHpPct: number;
  bestPriority: number;
  /** Best positive-priority move damage fraction against defender's current HP (0 if none). */
  priorityHpFrac: number;
  priorityMoveId: string;
  priorityMoveSlot: number;
  bestEff: number;
  moves: MoveThreatDetail[];
}

export interface ThreatMatrix {
  /** myToFoe[myMonIdx][foeMonIdx] */
  myToFoe: PairwiseThreat[][];
  /** foeToMy[foeMonIdx][myMonIdx] */
  foeToMy: PairwiseThreat[][];
}

const EMPTY_THREAT: PairwiseThreat = {
  bestMoveId: '',
  bestMoveSlot: 1,
  minHpFrac: 0,
  maxHpFrac: 0,
  expectedHpFrac: 0,
  maxHpPct: 0,
  bestPriority: 0,
  priorityHpFrac: 0,
  priorityMoveId: '',
  priorityMoveSlot: 0,
  bestEff: 0,
  moves: [],
};

/**
 * Evaluates actual move-by-move damage threat from `attacker` onto `defender`
 * using Showdown move data, abilities, items, weather, terrain, screens, and boosts.
 *
 * Unlike Legacy AI (which only checked defender's own types), this sees real coverage
 * moves (e.g., Blastoise's Ice Beam vs Garchomp) and distinguishes priority finishers.
 */
export function evaluatePairwiseThreat(
  battle: Battle,
  attacker: SimPokemon,
  defender: SimPokemon,
  respectIllusion = true,
  ignoredMoveIds?: Set<string>
): PairwiseThreat {
  if (!attacker || attacker.fainted || !defender || defender.fainted) {
    return EMPTY_THREAT;
  }

  const moves: MoveThreatDetail[] = [];
  let bestScore = -1;
  let best: MoveThreatDetail | null = null;
  let bestPrioFrac = 0;
  let bestPrioId = '';
  let bestPrioSlot = 0;
  let bestEff = 0;

  for (let i = 0; i < attacker.moveSlots.length; i++) {
    const slot = attacker.moveSlots[i];
    if (!slot || (slot.pp ?? 1) <= 0 || slot.disabled) continue;
    if (ignoredMoveIds?.has(slot.id)) continue;

    const mv = Dex.moves.get(slot.id);
    if (!mv.exists) continue;
    const prio = getEffectiveMovePriority(mv, attacker, battle);

    if (mv.category === 'Status') {
      moves.push({
        moveId: mv.id,
        moveSlot: i + 1,
        minHpFrac: 0,
        maxHpFrac: 0,
        expectedHpFrac: 0,
        maxHpPct: 0,
        eff: 0,
        accuracy: mv.accuracy === true ? 1 : (mv.accuracy ?? 100) / 100,
        priority: prio,
        isStatus: true,
      });
      continue;
    }

    const est = estimateExpectedDamage(mv, attacker, defender, undefined, battle, respectIllusion);
    // Gen 9 damage roll spans 0.85..1.00 (mean ~0.925); estimateExpectedDamage uses ~0.925 midpoint
    const minHpFrac = est.hpFrac * (0.85 / 0.925);
    const maxHpFrac = est.hpFrac * (1.0 / 0.925);
    const expectedHpFrac = est.hpFrac * est.accuracyFactor;

    const detail: MoveThreatDetail = {
      moveId: mv.id,
      moveSlot: i + 1,
      minHpFrac,
      maxHpFrac,
      expectedHpFrac,
      maxHpPct: est.maxHpFrac,
      eff: est.eff,
      accuracy: est.accuracyFactor,
      priority: prio,
      isStatus: false,
    };
    moves.push(detail);

    if (est.eff > bestEff) bestEff = est.eff;
    if (prio > 0 && expectedHpFrac > bestPrioFrac) {
      bestPrioFrac = expectedHpFrac;
      bestPrioId = mv.id;
      bestPrioSlot = i + 1;
    }

    // Prefer reliable OHKOs & high expected damage
    const rankScore =
      (minHpFrac >= 1.0 ? 10 + est.accuracyFactor * 2 + (prio > 0 ? 1 : 0) : 0) +
      expectedHpFrac;
    if (rankScore > bestScore) {
      bestScore = rankScore;
      best = detail;
    }
  }

  if (!best) {
    return { ...EMPTY_THREAT, moves };
  }

  return {
    bestMoveId: best.moveId,
    bestMoveSlot: best.moveSlot,
    minHpFrac: best.minHpFrac,
    maxHpFrac: best.maxHpFrac,
    expectedHpFrac: best.expectedHpFrac,
    maxHpPct: best.maxHpPct,
    bestPriority: best.priority,
    priorityHpFrac: bestPrioFrac,
    priorityMoveId: bestPrioId,
    priorityMoveSlot: bestPrioSlot,
    bestEff,
    moves,
  };
}

/**
 * Computes full team-vs-team pairwise threat matrices for one battle snapshot.
 */
export function computeThreatMatrix(
  battle: Battle,
  aiSideId: BattleSideId,
  failedMoveIdsBySlot?: Array<Set<string> | string[]>
): ThreatMatrix {
  const mySide = aiSideId === 'p1' ? battle.p1 : battle.p2;
  const foeSide = aiSideId === 'p1' ? battle.p2 : battle.p1;

  const myToFoe: PairwiseThreat[][] = mySide.pokemon.map((myMon) => {
    const activeSlotIdx = mySide.active.indexOf(myMon);
    const failedRaw = activeSlotIdx >= 0 ? failedMoveIdsBySlot?.[activeSlotIdx] : undefined;
    const failedSet = failedRaw
      ? failedRaw instanceof Set
        ? failedRaw
        : new Set(failedRaw)
      : undefined;
    return foeSide.pokemon.map((foeMon) =>
      evaluatePairwiseThreat(battle, myMon, foeMon, true, failedSet)
    );
  });

  const foeToMy: PairwiseThreat[][] = foeSide.pokemon.map((foeMon) =>
    mySide.pokemon.map((myMon) =>
      evaluatePairwiseThreat(battle, foeMon, myMon, false)
    )
  );

  return { myToFoe, foeToMy };
}

/**
 * Risk-aware blend across multiple hypothesis threat evaluations:
 * `(1 - riskBlend) * weightedExpected + riskBlend * worstCaseFoeThreat`.
 */
export function blendFoeThreatRisk(
  threats: Array<{ weight: number; threat: PairwiseThreat }>,
  riskBlend: number
): PairwiseThreat {
  if (threats.length === 0) return EMPTY_THREAT;
  if (threats.length === 1) return threats[0].threat;

  const wSum = threats.reduce((s, x) => s + x.weight, 0) || 1;
  let expMin = 0;
  let expMax = 0;
  let expVal = 0;
  let expPct = 0;
  let expPrio = 0;
  let worst = threats[0].threat;

  for (const item of threats) {
    const w = item.weight / wSum;
    expMin += w * item.threat.minHpFrac;
    expMax += w * item.threat.maxHpFrac;
    expVal += w * item.threat.expectedHpFrac;
    expPct += w * item.threat.maxHpPct;
    expPrio += w * item.threat.priorityHpFrac;
    if (item.threat.expectedHpFrac > worst.expectedHpFrac) {
      worst = item.threat;
    }
  }

  const r = Math.max(0, Math.min(1, riskBlend));
  return {
    ...worst,
    minHpFrac: (1 - r) * expMin + r * worst.minHpFrac,
    maxHpFrac: (1 - r) * expMax + r * worst.maxHpFrac,
    expectedHpFrac: (1 - r) * expVal + r * worst.expectedHpFrac,
    maxHpPct: (1 - r) * expPct + r * worst.maxHpPct,
    priorityHpFrac: (1 - r) * expPrio + r * worst.priorityHpFrac,
  };
}
