import { Dex } from '@pkmn/dex';
import type { Battle, Pokemon as SimPokemon } from '@pkmn/sim';
import type { BattleGimmickId } from '@rogue/shared';
import {
  chooseEnemyAction,
  computeEffectiveTypeMultiplier,
  getTypeMultiplier,
  estimateSwitchHazardCost,
  getEffectiveStat,
  scoreStatusMove,
  type BattleSideId,
} from '../ai.js';
import { cloneBattleWithHooks, type RogueBattleHookConfig } from '../battleHooks.js';
import { isMegaSpecies, isPrimalSpecies } from '../dexLookup.js';
import {
  createSeededRng,
  registerAiSearchEngine,
  type EnemyDecisionRequest,
  type EnemyDecisionResponse,
} from './decider.js';
import { evaluateEndgameDepth } from './endgame.js';
import { evaluateBattleState } from './evaluate.js';
import { solvePayoffMatrix } from './matrixSolver.js';
import { computeHabitProbabilities, predictOpponentActions } from './opponentModel.js';
import { evaluateSpeedKoRace, isSetupSafeAndProfitable } from './speedRace.js';
import { evaluatePairwiseThreat } from './threatMatrix.js';

interface AiCandidateAction {
  choice: string;
  priorScore: number;
  accuracy: number;
  isSwitch: boolean;
  isGimmick: boolean;
}

const OHKO_MOVE_IDS = new Set(['sheercold', 'fissure', 'guillotine', 'horndrill']);
const SETUP_BOOST_MAP: Record<string, { off: number; spe: number }> = {
  swordsdance: { off: 2, spe: 0 },
  nastyplot: { off: 2, spe: 0 },
  tailglow: { off: 3, spe: 0 },
  bellydrum: { off: 6, spe: 0 },
  dragondance: { off: 1, spe: 1 },
  quiverdance: { off: 1, spe: 1 },
  shiftgear: { off: 1, spe: 2 },
  victorydance: { off: 1, spe: 1 },
  shellsmash: { off: 2, spe: 2 },
  geomancy: { off: 2, spe: 2 },
  calmmind: { off: 1, spe: 0 },
  bulkup: { off: 1, spe: 0 },
  coil: { off: 1, spe: 0 },
  workup: { off: 1, spe: 0 },
  growth: { off: 1, spe: 0 },
  clangoroussoul: { off: 1, spe: 1 },
  noretreat: { off: 1, spe: 1 },
  tidyup: { off: 1, spe: 1 },
};

function needsDoublesExplicitTarget(target: string | undefined): boolean {
  return Boolean(
    target &&
      target !== 'self' &&
      target !== 'allAdjacentFoes' &&
      target !== 'allAdjacent' &&
      target !== 'all' &&
      target !== 'allySide' &&
      target !== 'foeSide' &&
      target !== 'randomNormal' &&
      target !== 'scripted'
  );
}

function canMonDynamaxInSim(
  mon: SimPokemon,
  dynamaxAvailable: boolean,
  usedGimmickMons?: Set<SimPokemon>
): boolean {
  if (!dynamaxAvailable) return false;
  if (usedGimmickMons?.has(mon)) return false;
  const spAny = mon.species as unknown as { cannotDynamax?: boolean; isMega?: boolean; isPrimal?: boolean; forme?: string; id?: string };
  if (spAny.cannotDynamax || isMegaSpecies(spAny) || isPrimalSpecies(spAny)) return false;
  if (mon.baseSpecies.id === 'zacian' || mon.baseSpecies.id === 'zamazenta' || mon.baseSpecies.id === 'eternatus') {
    return false;
  }
  if ((mon as unknown as { terastallized?: string }).terastallized) return false;
  if ((mon.volatiles as Record<string, unknown> | undefined)?.dynamax) return false;
  return true;
}

function activateDynamaxOnClone(mon: SimPokemon): void {
  if (!mon || mon.fainted) return;
  if ((mon.volatiles as Record<string, unknown> | undefined)?.dynamax) return;
  // Showdown's native dynamax volatile onStart handles 2x maxhp/hp scaling & Max Move conversion identically to RogueBattleSession!
  mon.addVolatile('dynamax' as never);
}

/**
 * Picks best counter switch-in during a mid-turn `forceSwitch` using M1+M2 KO race.
 */
export function pickBestForceSwitch(battle: Battle, sideId: BattleSideId): string {
  const mySide = sideId === 'p1' ? battle.p1 : battle.p2;
  const foeSide = sideId === 'p1' ? battle.p2 : battle.p1;
  const req = mySide.activeRequest as
    | {
        forceSwitch?: boolean[];
        side?: { pokemon: Array<{ active: boolean; condition: string; reviving?: boolean }> };
      }
    | undefined;
  if (!req?.forceSwitch || !req.side?.pokemon) return 'default';

  const foes = foeSide.active.filter((p): p is SimPokemon => Boolean(p && !p.fainted));
  const used = new Set<number>();
  const choices: string[] = [];

  for (let i = 0; i < req.forceSwitch.length; i++) {
    if (!req.forceSwitch[i]) {
      choices.push('pass');
      continue;
    }
    const isReviving = Boolean(req.side.pokemon[i]?.reviving);
    const cands = req.side.pokemon
      .map((p, idx) => ({ p, slot: idx + 1, sim: mySide.pokemon[idx] }))
      .filter(({ p, slot }) => {
        if (p.active || used.has(slot)) return false;
        const fnt = p.condition.endsWith('fnt');
        return isReviving ? fnt : !fnt;
      });
    if (cands.length === 0) {
      choices.push('pass');
      continue;
    }
    if (!isReviving && cands.length > 1 && foes.length > 0) {
      cands.sort((a, b) => {
        const scoreMon = (sim: SimPokemon | undefined): number => {
          if (!sim) return -99;
          const { hpLossFrac, statusPenalty } = estimateSwitchHazardCost(sim, battle);
          const effHp = sim.hp / Math.max(1, sim.maxhp) - hpLossFrac;
          if (effHp <= 0.05) return -99;
          let sum = 0;
          for (const foe of foes) {
            const mToF = evaluatePairwiseThreat(battle, sim, foe, true);
            const fToM = evaluatePairwiseThreat(battle, foe, sim, false);
            const race = evaluateSpeedKoRace(battle, sim, foe, mToF, fToM);
            const revengeBonus =
              race.result === 'FAST_WIN'
                ? race.myTurnsToKO === 1
                  ? 0.55
                  : 0.25
                : race.result === 'SLOW_WIN'
                  ? 0.12
                  : 0;
            sum += race.advantageScore + revengeBonus;
          }
          return (sum / foes.length) * (0.45 + 0.55 * effHp) - statusPenalty;
        };
        return scoreMon(b.sim) - scoreMon(a.sim);
      });
    }
    used.add(cands[0].slot);
    choices.push(`switch ${cands[0].slot}`);
  }
  return choices.join(', ');
}

interface SlotMoveCand {
  token: string;
  score: number;
  accuracy: number;
  isSwitch: boolean;
  isGimmick: boolean;
  isProtect?: boolean;
  expectedDmg?: number;
  allyHurtDmg?: number;
}

function generateSlotCandidates(opts: {
  battle: Battle;
  aiSideId: BattleSideId;
  slotIdx: number;
  maxMoves: number;
  enabledGimmicks: BattleGimmickId[];
  dynamaxAvailable: boolean;
  zMoveChargeAvailable: boolean;
  usedGimmickMons?: Set<SimPokemon>;
  ultraBurstBonusZMon?: SimPokemon | null;
  failedMoveIds?: Set<string>;
  allowSwitches: boolean;
  isBossOrKey: boolean;
}): SlotMoveCand[] {
  const {
    battle,
    aiSideId,
    slotIdx,
    maxMoves,
    enabledGimmicks,
    dynamaxAvailable,
    zMoveChargeAvailable,
    usedGimmickMons,
    ultraBurstBonusZMon,
    failedMoveIds,
    allowSwitches,
    isBossOrKey,
  } = opts;
  const mySide = aiSideId === 'p1' ? battle.p1 : battle.p2;
  const foeSide = aiSideId === 'p1' ? battle.p2 : battle.p1;
  const me = mySide.active[slotIdx];
  const isDoubles = mySide.active.length > 1;

  if (!me || me.fainted) {
    return [{ token: 'pass', score: 0, accuracy: 1, isSwitch: false, isGimmick: false }];
  }

  const req = mySide.activeRequest as
    | {
        active?: Array<{
          moves: Array<{ id: string; disabled?: boolean; target?: string }>;
          trapped?: boolean;
          maybeTrapped?: boolean;
          canMegaEvo?: boolean;
          canUltraBurst?: boolean;
          canZMove?: Array<{ move: string; target?: string } | null>;
          canDynamax?: boolean;
          canTerastallize?: string;
          maxMoves?: { maxMoves: Array<{ move: string; target?: string; disabled?: boolean }> };
        } | null>;
        side?: { pokemon: Array<{ active: boolean; condition: string }> };
      }
    | undefined;

  const slotReq = req?.active?.[slotIdx];
  const legal = (slotReq?.moves ?? me.moveSlots.map((ms) => ({ id: ms.id, disabled: ms.disabled, target: ms.target })))
    .map((m, idx) => ({ m, slot: idx + 1 }))
    .filter(({ m }) => !m.disabled);

  if (legal.length === 0) {
    return [{ token: 'move 1', score: 0, accuracy: 1, isSwitch: false, isGimmick: false }];
  }

  const foes = foeSide.active
    .map((p, idx) => ({ p, slot: idx + 1 }))
    .filter(({ p }) => p && !p.fainted);
  const primaryFoe = foes[0]?.p;
  const allyMon = isDoubles ? mySide.active[slotIdx === 0 ? 1 : 0] : undefined;

  const isAlreadyDmax = Boolean((me.volatiles as Record<string, unknown> | undefined)?.dynamax);
  // Precompute pairwise threat & KO race ONCE per living foe (avoids redundant O(moves * foes) recomputation!)
  const myThreatByFoe = new Map<SimPokemon, ReturnType<typeof evaluatePairwiseThreat>>();
  const foeThreatByFoe = new Map<SimPokemon, ReturnType<typeof evaluatePairwiseThreat>>();
  const raceByFoe = new Map<SimPokemon, ReturnType<typeof evaluateSpeedKoRace>>();
  let worstRace: ReturnType<typeof evaluateSpeedKoRace> | null = null;
  let worstMyThreat: ReturnType<typeof evaluatePairwiseThreat> | null = null;
  let worstFoeThreat: ReturnType<typeof evaluatePairwiseThreat> | null = null;
  for (const f of foes) {
    const mTh = evaluatePairwiseThreat(battle, me, f.p, true, failedMoveIds);
    const fTh = evaluatePairwiseThreat(battle, f.p, me, false);
    const rc = evaluateSpeedKoRace(battle, me, f.p, mTh, fTh);
    myThreatByFoe.set(f.p, mTh);
    foeThreatByFoe.set(f.p, fTh);
    raceByFoe.set(f.p, rc);
    if (!worstRace || rc.advantageScore < worstRace.advantageScore) {
      worstRace = rc;
      worstMyThreat = mTh;
      worstFoeThreat = fTh;
    }
  }
  const primaryRace = worstRace ?? (primaryFoe ? raceByFoe.get(primaryFoe) ?? null : null);
  const primaryMyThreat = worstMyThreat ?? (primaryFoe ? myThreatByFoe.get(primaryFoe) ?? null : null);
  const primaryFoeThreat = worstFoeThreat ?? (primaryFoe ? foeThreatByFoe.get(primaryFoe) ?? null : null);
  const allyThreatCached =
    isDoubles && allyMon && !allyMon.fainted
      ? evaluatePairwiseThreat(battle, me, allyMon, true, failedMoveIds)
      : null;

  const moveCands: SlotMoveCand[] = [];
  let bestAttackCand: { slot: number; moveId: string; targetStr: string; score: number; acc: number } | null = null;

  for (const { m, slot } of legal) {
    const dexMv = Dex.moves.get(m.id);
    if (!dexMv.exists) continue;
    const isFailedNormal = Boolean(failedMoveIds?.has(dexMv.id));
    const acc = isAlreadyDmax
      ? 1 // Max Moves never miss
      : OHKO_MOVE_IDS.has(dexMv.id)
        ? 0.3
        : dexMv.accuracy === true
          ? 1
          : (dexMv.accuracy ?? 100) / 100;

    if (dexMv.category === 'Status') {
      if (isFailedNormal) continue;
      const effTarget = m.target ?? dexMv.target;
      const statusTargets =
        isDoubles && needsDoublesExplicitTarget(effTarget) && foes.length > 0
          ? foes
          : foes.slice(0, 1);
      const bestStatusTarget = { foe: primaryFoe, slotNum: foes[0]?.slot ?? 1, score: -Infinity };
      for (const st of statusTargets.length > 0 ? statusTargets : [{ p: primaryFoe, slot: 1 }]) {
        let s = scoreStatusMove(battle, dexMv, me, st.p, {
          isDoubles,
          allyMon,
          trapped: Boolean(slotReq?.trapped || slotReq?.maybeTrapped),
        });
        // M2 Setup Gating: check against worst living foe threat so we never setup into an OHKO from foe 2 in Doubles!
        const setupMeta = SETUP_BOOST_MAP[dexMv.id];
        if (setupMeta && primaryRace && primaryMyThreat && primaryFoeThreat) {
          const safe = isSetupSafeAndProfitable(primaryRace, {
            boostsAtkOrSpa: setupMeta.off,
            boostsSpeed: setupMeta.spe,
            myThreat: primaryMyThreat,
            foeThreat: primaryFoeThreat,
          });
          if (!safe) s = Math.min(s, 8);
          else s = Math.max(s, 95);
        }
        if (s > bestStatusTarget.score) {
          bestStatusTarget.score = s;
          bestStatusTarget.foe = st.p;
          bestStatusTarget.slotNum = st.slot;
        }
      }
      const s = bestStatusTarget.score;
      if (s > 4 || legal.length <= 4) {
        const tgtStr =
          isDoubles && needsDoublesExplicitTarget(effTarget) && foes.length > 0
            ? ` +${bestStatusTarget.slotNum}`
            : '';
        const isProtectMv =
          dexMv.id === 'protect' ||
          dexMv.id === 'detect' ||
          dexMv.id === 'kingsshield' ||
          dexMv.id === 'spikyshield' ||
          dexMv.id === 'banefulbunker' ||
          dexMv.id === 'silktrap' ||
          dexMv.id === 'burningbulwark';
        moveCands.push({
          token: `move ${slot}${tgtStr}`,
          score: Math.max(15, s),
          accuracy: acc,
          isSwitch: false,
          isGimmick: false,
          isProtect: isProtectMv,
        });
      }
      continue;
    }

    if (isFailedNormal && legal.length > 1) continue;

    const effTarget = m.target ?? dexMv.target;
    const isSpreadFoes = isDoubles && effTarget === 'allAdjacentFoes';
    const isSpreadAll = isDoubles && effTarget === 'allAdjacent';
    const targetList = isDoubles && needsDoublesExplicitTarget(effTarget) && foes.length > 0 ? foes : foes.slice(0, 1);
    const loopTargets = targetList.length > 0 ? targetList : [{ p: undefined, slot: 1 }];

    for (const t of loopTargets) {
      let s = 20;
      let expectedDmg = 0;
      let allyHurtDmg = 0;
      if (isSpreadFoes || isSpreadAll) {
        // Score Doubles spread moves across ALL living foes (0.75x spread scale) minus any ally friendly-fire!
        let spreadTotal = 0;
        let koCount = 0;
        const spreadMult = foes.length > 1 ? 0.75 : 1.0;
        for (const f of foes) {
          const th = myThreatByFoe.get(f.p);
          const d = th?.moves.find((x) => x.moveId === dexMv.id);
          const dmg = (d?.expectedHpFrac ?? 0) * spreadMult;
          spreadTotal += dmg;
          if (dmg >= 0.96) koCount += 1;
        }
        expectedDmg = spreadTotal;
        let allyPenalty = 0;
        if (isSpreadAll && allyThreatCached) {
          const ad = allyThreatCached.moves.find((x) => x.moveId === dexMv.id);
          allyHurtDmg = (ad?.expectedHpFrac ?? 0) * spreadMult;
          allyPenalty = allyHurtDmg * 140;
        }
        s = spreadTotal * 110 + koCount * 140 - allyPenalty;
      } else if (t.p) {
        const th = myThreatByFoe.get(t.p);
        const d = th?.moves.find((x) => x.moveId === dexMv.id);
        const dmg = d?.expectedHpFrac ?? 0;
        expectedDmg = dmg;
        const prio = d?.priority ?? 0;
        s = dmg * 110 + (dmg >= 0.96 ? 150 + (prio > 0 ? 60 : 0) : dmg >= 0.5 ? 35 : 0);
        if (OHKO_MOVE_IDS.has(dexMv.id)) s *= 0.35;
      }
      const tgtStr = isDoubles && needsDoublesExplicitTarget(effTarget) && t.p ? ` +${t.slot}` : '';
      moveCands.push({
        token: `move ${slot}${tgtStr}`,
        score: s,
        accuracy: acc,
        isSwitch: false,
        isGimmick: false,
        expectedDmg,
        allyHurtDmg,
      });
      if (!bestAttackCand || s > bestAttackCand.score) {
        bestAttackCand = { slot, moveId: dexMv.id, targetStr: tgtStr, score: s, acc };
      }
    }
  }

  moveCands.sort((a, b) => b.score - a.score);
  const picked: SlotMoveCand[] = moveCands.slice(0, Math.max(1, maxMoves));

  // First-class Gimmick Candidates (P7): gimmicks compete directly inside the payoff matrix!
  // Strictly gated by key-battle eligibility AND 1-gimmick-per-Pokémon parity with player side.
  if (isBossOrKey && enabledGimmicks.length > 0 && picked.length > 0) {
    const topMove = picked[0];
    const gimmickCands: SlotMoveCand[] = [];
    const monUsedGimmick = Boolean(usedGimmickMons?.has(me));
    const isUltraNecroZ = me.species.id === 'necrozmaultra' && me.item === 'ultranecroziumz';
    const canMonUseNonZ = !monUsedGimmick;
    const canMonUseZ =
      (!monUsedGimmick && zMoveChargeAvailable) ||
      (isUltraNecroZ && (zMoveChargeAvailable || ultraBurstBonusZMon === me));
    const myAliveCountNow = mySide.pokemon.filter((p) => !p.fainted).length;
    const baseStats = me.species?.baseStats;
    const maxOffBase = Math.max(baseStats?.atk ?? 95, baseStats?.spa ?? 95);
    const isDefensiveLead = myAliveCountNow >= 4 && maxOffBase < 88;
    const alreadyCleanFastOHKO =
      !isDoubles &&
      primaryRace?.result === 'FAST_WIN' &&
      primaryRace.myTurnsToKO === 1 &&
      (bestAttackCand?.acc ?? 0) >= 0.95;

    // 1. Ultra Burst / Mega Evo (almost always strictly superior stats/ability -> add alongside or promote)
    if (
      canMonUseNonZ &&
      (enabledGimmicks.includes('mega') || (enabledGimmicks.includes('zmove') && zMoveChargeAvailable)) &&
      slotReq?.canUltraBurst
    ) {
      gimmickCands.push({
        token: `${topMove.token} ultra`,
        score: topMove.score + 40,
        accuracy: topMove.accuracy,
        isSwitch: false,
        isGimmick: true,
      });
    } else if (canMonUseNonZ && enabledGimmicks.includes('mega') && slotReq?.canMegaEvo) {
      gimmickCands.push({
        token: `${topMove.token} mega`,
        score: topMove.score + 35,
        accuracy: topMove.accuracy,
        isSwitch: false,
        isGimmick: true,
      });
    }

    // 2. Z-Move candidate (use bestAttackCand's target in Doubles, not hardcoded foes[0]!)
    if (canMonUseZ && enabledGimmicks.includes('zmove') && !isAlreadyDmax && slotReq?.canZMove) {
      for (const { m, slot } of legal) {
        const zInfo = slotReq.canZMove[slot - 1];
        if (!zInfo) continue;
        const dexMv = Dex.moves.get(m.id);
        if (dexMv.category === 'Status') continue;
        const zTarget = zInfo.target ?? 'normal';
        const tgtStr =
          isDoubles && needsDoublesExplicitTarget(zTarget)
            ? bestAttackCand?.targetStr || (foes[0] ? ` +${foes[0].slot}` : '')
            : '';
        gimmickCands.push({
          token: `move ${slot}${tgtStr} zmove`,
          score: (bestAttackCand?.score ?? 80) + 25,
          accuracy: 1, // Damaging Z-Moves bypass accuracy checks
          isSwitch: false,
          isGimmick: true,
        });
        break;
      }
    }

    // 3. Dynamax candidate (BOSS/Key; avoid burning Turn-1 Dynamax on low-offense support leads when >= 4 alive!)
    if (
      canMonUseNonZ &&
      enabledGimmicks.includes('dynamax') &&
      !isAlreadyDmax &&
      bestAttackCand &&
      !isDefensiveLead &&
      (me.hp > me.maxhp * 0.4 || myAliveCountNow <= 2) &&
      canMonDynamaxInSim(me, dynamaxAvailable, usedGimmickMons)
    ) {
      if (!alreadyCleanFastOHKO || myAliveCountNow <= 2) {
        gimmickCands.push({
          token: `move ${bestAttackCand.slot}${bestAttackCand.targetStr} dynamax`,
          score: bestAttackCand.score + 20,
          accuracy: 1,
          isSwitch: false,
          isGimmick: true,
        });
      }
    }

    // 4. Terastallization candidate (use bestAttackCand's target in Doubles!)
    if (
      canMonUseNonZ &&
      enabledGimmicks.includes('tera') &&
      slotReq?.canTerastallize &&
      !isMegaSpecies(me.species) &&
      !isPrimalSpecies(me.species) &&
      !isAlreadyDmax &&
      (me.hp > me.maxhp * 0.35 || myAliveCountNow <= 2) &&
      bestAttackCand
    ) {
      if (!alreadyCleanFastOHKO || myAliveCountNow <= 2) {
        const teraBlastSlot = legal.find((c) => c.m.id === 'terablast');
        const useSlot = teraBlastSlot ? teraBlastSlot.slot : bestAttackCand.slot;
        const useMv = Dex.moves.get(teraBlastSlot ? 'terablast' : bestAttackCand.moveId);
        const useTgt =
          isDoubles && needsDoublesExplicitTarget(useMv.target)
            ? bestAttackCand.targetStr || (foes[0] ? ` +${foes[0].slot}` : '')
            : '';
        gimmickCands.push({
          token: `move ${useSlot}${useTgt} terastallize`,
          score: bestAttackCand.score + 18,
          accuracy: teraBlastSlot ? 1 : bestAttackCand.acc,
          isSwitch: false,
          isGimmick: true,
        });
      }
    }

    // In Doubles, keep at most 1 top gimmick per slot so Focus-Fire & Protect lines aren't crowded out
    gimmickCands.sort((a, b) => b.score - a.score);
    for (const g of isDoubles ? gimmickCands.slice(0, 1) : gimmickCands) {
      picked.push(g);
    }
  }

  // Threat-matrix Smart Switch candidates (real coverage-aware switching!)
  const isTrapped = Boolean(slotReq?.trapped || slotReq?.maybeTrapped);
  if (allowSwitches && !isTrapped && !isAlreadyDmax && foes.length > 0 && req?.side?.pokemon) {
    const curAdv = primaryRace?.advantageScore ?? 0;
    const benchScored: Array<{ slot: number; improve: number; postHp: number }> = [];

    for (let bIdx = 0; bIdx < mySide.pokemon.length; bIdx++) {
      const bMon = mySide.pokemon[bIdx];
      if (!bMon || bMon.fainted || bMon.isActive) continue;
      const { hpLossFrac } = estimateSwitchHazardCost(bMon, battle);
      const postHp = bMon.hp / Math.max(1, bMon.maxhp) - hpLossFrac;
      if (postHp <= 0.15) continue;

      let bAdvSum = 0;
      let worstIncoming = 0;
      for (const { p: foe } of foes) {
        const bOff = evaluatePairwiseThreat(battle, bMon, foe, true);
        const bDef = evaluatePairwiseThreat(battle, foe, bMon, false);
        const bRace = evaluateSpeedKoRace(battle, bMon, foe, bOff, bDef);
        bAdvSum += bRace.advantageScore;
        if (bDef.expectedHpFrac > worstIncoming) worstIncoming = bDef.expectedHpFrac;
      }
      const bAdv = bAdvSum / foes.length;
      const improve = bAdv - curAdv;
      // Only include bench candidates that survive switch-in cleanly and genuinely improve position
      if (worstIncoming < 0.72 && (improve >= 0.25 || curAdv <= -0.75)) {
        benchScored.push({ slot: bIdx + 1, improve: improve + (0.6 - worstIncoming) * 0.4, postHp });
      }
    }

    benchScored.sort((a, b) => b.improve - a.improve);
    const maxSw = curAdv <= -0.6 ? 2 : 1;
    for (const sw of benchScored.slice(0, maxSw)) {
      picked.push({
        token: `switch ${sw.slot}`,
        score: 75 + sw.improve * 40,
        accuracy: 1,
        isSwitch: true,
        isGimmick: false,
      });
    }
  }

  // Deduplicate tokens
  const dedup = new Map<string, SlotMoveCand>();
  for (const c of picked) {
    const prev = dedup.get(c.token);
    if (!prev || c.score > prev.score) dedup.set(c.token, c);
  }
  return Array.from(dedup.values()).sort((a, b) => b.score - a.score);
}

/**
 * Temperature sampling can pick a zero-damage row even in a known endgame.
 * Keep all probes and the original draw. Only replace a plain, type-immune
 * attack when the public rules exclude a switch or transformation.
 */
function avoidKnownImmunity(
  battle: Battle,
  req: EnemyDecisionRequest,
  sampled: AiCandidateAction,
  candidates: AiCandidateAction[],
  ranked: { i: number }[]
): string {
  if (req.playerMayTransform !== false || req.sideId !== 'p2' || req.kind === 'WILD' ||
      sampled.priorScore !== 0 || battle.p2.active.length !== 1 || battle.p1.pokemonLeft !== 1) {
    return sampled.choice;
  }
  const me = battle.p2.active[0];
  const foe = battle.p1.active[0];
  if (!me || !foe || me.fainted || foe.fainted || me.volatiles.dynamax || me.volatiles.electrify ||
      foe.item === 'ringtarget' || foe.volatiles.foresight || foe.volatiles.miracleeye ||
      battle.field.pseudoWeather.iondeluge) return sampled.choice;

  const request = battle.p2.activeRequest as { active?: Array<{ moves: Array<{ id: string; disabled?: boolean }> }> };
  const plainAttack = (candidate: AiCandidateAction) => {
    const match = /^move (\d+)$/.exec(candidate.choice);
    const slot = match && request?.active?.[0]?.moves[Number(match[1]) - 1];
    if (!slot || slot.disabled) return;
    const move = battle.dex.moves.get(slot.id);
    // Variable types, conditional attacks, pivots and moves with their own tactical benefit are out of scope.
    if (!move.exists || move.category === 'Status' || move.ignoreImmunity || move.self || move.selfSwitch ||
        move.selfdestruct || move.flags.charge || move.onModifyType || move.onTry || move.onTryMove ||
        move.onTryImmunity || move.onTryHit || move.onPrepareHit || move.onEffectiveness) return;
    return move;
  };
  const attack = plainAttack(sampled);
  if (!attack || getTypeMultiplier(attack.type, foe.getTypes()) !== 0 ||
      computeEffectiveTypeMultiplier(attack.id, attack.type, me, foe, true, battle) !== 0) return sampled.choice;

  // Reuse the search ranking. A guessed immunity from an ability or item alone never removes an attack.
  for (const { i } of ranked) {
    if (candidates[i].priorScore > 0 && plainAttack(candidates[i])) return candidates[i].choice;
  }
  return sampled.choice;
}

function generateAiCandidates(opts: {
  battle: Battle;
  aiSideId: BattleSideId;
  aiK: number;
  enabledGimmicks: BattleGimmickId[];
  dynamaxAvailable: boolean;
  zMoveChargeAvailable: boolean;
  usedGimmickMons?: Set<SimPokemon>;
  ultraBurstBonusZMon?: SimPokemon | null;
  failedMoveIdsBySlot: string[][];
  isBossOrKey: boolean;
  seedDoublesHeuristic?: boolean;
}): AiCandidateAction[] {
  const {
    battle,
    aiSideId,
    aiK,
    enabledGimmicks,
    dynamaxAvailable,
    zMoveChargeAvailable,
    usedGimmickMons,
    ultraBurstBonusZMon,
    failedMoveIdsBySlot,
    isBossOrKey,
    seedDoublesHeuristic = false,
  } = opts;
  const mySide = aiSideId === 'p1' ? battle.p1 : battle.p2;
  const isDoubles = mySide.active.length > 1;

  if (!isDoubles) {
    const s0 = generateSlotCandidates({
      battle,
      aiSideId,
      slotIdx: 0,
      maxMoves: 4, // Never prematurely prune any of the 4 legal moves in Singles!
      enabledGimmicks,
      dynamaxAvailable,
      zMoveChargeAvailable,
      usedGimmickMons,
      ultraBurstBonusZMon,
      failedMoveIds: failedMoveIdsBySlot[0] ? new Set(failedMoveIdsBySlot[0]) : undefined,
      allowSwitches: true,
      isBossOrKey,
    });
    // Preserve natural score ordering while ensuring top switch isn't crowded out at root (cap >= 4)
    const cap = Math.min(aiK, 6);
    const selected = s0.slice(0, cap);
    if (cap >= 4) {
      const topSwitch = s0.find((c) => c.isSwitch);
      if (topSwitch && !selected.some((c) => c.isSwitch) && selected.length === cap) {
        selected[cap - 1] = topSwitch;
      }
    }
    return selected.map((c) => ({
      choice: c.token,
      priorScore: c.score,
      accuracy: c.accuracy,
      isSwitch: c.isSwitch,
      isGimmick: c.isGimmick,
    }));
  }

  // Doubles: build diverse joint tuples (normal Focus-Fire, Split-Fire, Protect/Support, and at most 2 Gimmick lines)
  const slotCap = Math.min(3, Math.max(2, Math.ceil(aiK * 0.5)));
  const s0All = generateSlotCandidates({
    battle,
    aiSideId,
    slotIdx: 0,
    maxMoves: slotCap + 1,
    enabledGimmicks,
    dynamaxAvailable,
    zMoveChargeAvailable,
    usedGimmickMons,
    ultraBurstBonusZMon,
    failedMoveIds: failedMoveIdsBySlot[0] ? new Set(failedMoveIdsBySlot[0]) : undefined,
    allowSwitches: true,
    isBossOrKey,
  });
  const s1All = generateSlotCandidates({
    battle,
    aiSideId,
    slotIdx: 1,
    maxMoves: slotCap + 1,
    enabledGimmicks,
    dynamaxAvailable,
    zMoveChargeAvailable,
    usedGimmickMons,
    ultraBurstBonusZMon,
    failedMoveIds: failedMoveIdsBySlot[1] ? new Set(failedMoveIdsBySlot[1]) : undefined,
    allowSwitches: true,
    isBossOrKey,
  });

  // Separate top diverse non-gimmick (attacks across targets + Protect/Switch) and gimmick slot actions!
  const pickDiverseSlot = (list: SlotMoveCand[]) => {
    const out: SlotMoveCand[] = [];
    const seenTok = new Set<string>();
    const add = (c?: SlotMoveCand) => {
      if (!c || seenTok.has(c.token)) return;
      seenTok.add(c.token);
      out.push(c);
    };
    const normals = list.filter((c) => !c.isGimmick);
    for (const c of normals.slice(0, 2)) add(c);
    // Ensure Protect or Switch isn't crowded out by 4 single-target attack permutations
    const protectCand = normals.find((c) => c.isProtect);
    const switchCand = normals.find((c) => c.isSwitch);
    const altTargetCand = normals.find((c) => !seenTok.has(c.token) && !c.isSwitch && !c.isProtect);
    add(altTargetCand);
    if (protectCand && out.length < 4) add(protectCand);
    else if (switchCand && out.length < 4) add(switchCand);
    add(list.find((c) => c.isGimmick));
    return out;
  };
  const s0 = pickDiverseSlot(s0All);
  const s1 = pickDiverseSlot(s1All);

  const jointNormal: AiCandidateAction[] = [];
  const jointGimmick: AiCandidateAction[] = [];
  const hasMegaOrUltra = (tok: string) => /\b(mega|ultra)\b/i.test(tok);
  const ultraNeedsZ = !enabledGimmicks.includes('mega');
  for (const a0 of s0) {
    for (const a1 of s1) {
      if (a0.isSwitch && a1.isSwitch && a0.token === a1.token) continue;
      const sameGimmick =
        (hasMegaOrUltra(a0.token) && hasMegaOrUltra(a1.token)) ||
        (/\bzmove\b/i.test(a0.token) && /\bzmove\b/i.test(a1.token)) ||
        (ultraNeedsZ &&
          ((/\bultra\b/i.test(a0.token) && /\bzmove\b/i.test(a1.token)) ||
            (/\bzmove\b/i.test(a0.token) && /\bultra\b/i.test(a1.token)))) ||
        (/\bdynamax\b/i.test(a0.token) && /\bdynamax\b/i.test(a1.token)) ||
        (/\bterastallize\b/i.test(a0.token) && /\bterastallize\b/i.test(a1.token));
      if (sameGimmick) continue;
      // Smart Doubles coordination:
      // 1. Reward true 2-hit Focus-Fire KOs, penalize wasting a 2nd attack onto a target already OHKO'd!
      // 2. Reward Protect + all-adjacent spread (Earthquake/Surf/Discharge) synergy!
      const t0 = a0.token.match(/\+(\d)/)?.[1];
      const t1 = a1.token.match(/\+(\d)/)?.[1];
      let coordBonus = 0;
      if (!a0.isSwitch && !a1.isSwitch && !a0.isProtect && !a1.isProtect && t0 && t1 && t0 === t1) {
        const d0 = a0.expectedDmg ?? 0;
        const d1 = a1.expectedDmg ?? 0;
        if (d0 >= 1.02 || d1 >= 1.02) {
          coordBonus -= 45; // Avoid double-targeting an already-OHKO'd foe
        } else if (d0 + d1 >= 0.94 && d0 > 0.15 && d1 > 0.15) {
          coordBonus += 35; // True coordinated Focus-Fire KO!
        } else {
          coordBonus += 10;
        }
      }
      if ((a0.allyHurtDmg ?? 0) >= 0.18 && a1.isProtect) coordBonus += 35 + (a0.allyHurtDmg ?? 0) * 90;
      if ((a1.allyHurtDmg ?? 0) >= 0.18 && a0.isProtect) coordBonus += 35 + (a1.allyHurtDmg ?? 0) * 90;
      const entry: AiCandidateAction = {
        choice: `${a0.token}, ${a1.token}`,
        priorScore: a0.score + a1.score + coordBonus,
        accuracy: (a0.accuracy + a1.accuracy) * 0.5,
        isSwitch: a0.isSwitch || a1.isSwitch,
        isGimmick: a0.isGimmick || a1.isGimmick,
      };
      if (entry.isGimmick) jointGimmick.push(entry);
      else jointNormal.push(entry);
    }
  }
  // Seed once at root depth with scrubbed-clone heuristic Doubles line so Spread/Protect/Helping-Hand combos are never missed
  if (seedDoublesHeuristic) {
    try {
      const heurChoice = chooseEnemyAction(battle, 'BOSS', {
        sideId: aiSideId,
        difficulty: 'BRUTAL',
        stage: 12,
        isKeyTrainer: isBossOrKey,
        enabledGimmicks: isBossOrKey
          ? dynamaxAvailable
            ? enabledGimmicks
            : enabledGimmicks.filter((g) => g !== 'dynamax')
          : [],
        dynamaxAvailable,
        zMoveChargeAvailable,
        usedGimmickMons,
        ultraBurstBonusZSim: ultraBurstBonusZMon,
        aceSim: mySide.pokemon[mySide.pokemon.length - 1],
        failedMoveIdsBySlot,
        rng: () => 0.5,
      });
      if (heurChoice && heurChoice !== 'default' && !jointNormal.some((x) => x.choice === heurChoice) && !jointGimmick.some((x) => x.choice === heurChoice)) {
        const isGim = /\b(mega|ultra|zmove|dynamax|terastallize)\b/i.test(heurChoice);
        const isSw = /\bswitch\s+\d+/i.test(heurChoice);
        const seeded: AiCandidateAction = {
          choice: heurChoice,
          priorScore: 9999,
          accuracy: 1,
          isSwitch: isSw,
          isGimmick: isGim,
        };
        if (isGim) jointGimmick.unshift(seeded);
        else jointNormal.unshift(seeded);
      }
    } catch {
      // Non-fatal; rely on generated tuples
    }
  }

  jointNormal.sort((a, b) => b.priorScore - a.priorScore);
  jointGimmick.sort((a, b) => b.priorScore - a.priorScore);
  const maxTotal = Math.min(6, Math.max(4, aiK));
  const gimmickSlots = Math.min(2, jointGimmick.length);
  const normalSlots = Math.max(2, maxTotal - gimmickSlots);
  return [...jointNormal.slice(0, normalSlots), ...jointGimmick.slice(0, gimmickSlots)].slice(0, maxTotal);
}

function applyDynamaxTokensIfPresent(battle: Battle, sideId: BattleSideId, choiceStr: string): string {
  if (!/\bdynamax\b/i.test(choiceStr)) return choiceStr;
  const side = sideId === 'p1' ? battle.p1 : battle.p2;
  const tokens = choiceStr.split(',').map((t) => t.trim());
  return tokens
    .map((tok, slotIdx) => {
      if (!/\bdynamax\b/i.test(tok)) return tok;
      const mon = side.active[slotIdx];
      if (mon && !mon.fainted) {
        activateDynamaxOnClone(mon);
      }
      return tok.replace(/\s+dynamax\b/i, '').trim();
    })
    .join(', ');
}

function installDeterministicRollFilter(battle: Battle): void {
  const origRun = battle.runEvent.bind(battle);
  battle.runEvent = ((
    eventid: string,
    target?: unknown,
    source?: unknown,
    sourceEffect?: unknown,
    relayVar?: unknown,
    onEffect?: unknown,
    fastExit?: unknown
  ) => {
    const res = origRun(
      eventid,
      target as never,
      source as never,
      sourceEffect as never,
      relayVar as never,
      onEffect as never,
      fastExit as never
    );
    // Neutralize random crits (still allow guaranteed-crit moves like Frost Breath / Wicked Blow)
    if (eventid === 'ModifyCritRatio' && typeof res === 'number' && res < 3) {
      return -99;
    }
    // Neutralize random misses on Pass 1 (expected accuracy penalty is applied analytically!)
    if (eventid === 'ModifyMove' && relayVar && typeof relayVar === 'object') {
      const mv = relayVar as { id?: string; accuracy?: number | true };
      if (mv.id && !OHKO_MOVE_IDS.has(mv.id) && typeof mv.accuracy === 'number') {
        mv.accuracy = true;
      }
    }
    return res;
  }) as typeof battle.runEvent;
}

function simulateJointTurn(opts: {
  snapStr: string;
  aiSideId: BattleSideId;
  aiChoice: string;
  oppChoice: string;
  aiAcc: number;
  baseVal: number;
  hookConfig: Omit<RogueBattleHookConfig, 'teraMap' | 'onLog' | 'rng'>;
  evalWeights: EnemyDecisionRequest['config']['evalWeights'];
  aceIndex: number;
  playerUsedHeal?: boolean;
  aiDynamaxAvailable?: boolean;
  aiEnabledGimmicks?: BattleGimmickId[];
  aiUsedGimmickMonIndices?: number[];
  aiUltraBurstBonusZMonIndex?: number;
  seedTuple: [number, number, number, number];
  deterministicRoll: boolean;
}): {
  clone: Battle;
  value: number;
  postUsedGimmickMonIndices: number[];
  postUltraBurstBonusZMonIndex?: number;
} | null {
  try {
    const hookRng = createSeededRng(`h:${opts.seedTuple.join(',')}`);
    const clone = cloneBattleWithHooks(opts.snapStr, {
      ...opts.hookConfig,
      rng: hookRng,
    });
    // Set deterministic PRNG seed per branch
    (clone as unknown as { prng: { seed: [number, number, number, number] } }).prng.seed = [...opts.seedTuple];
    if (opts.deterministicRoll) {
      installDeterministicRollFilter(clone);
    }

    const aiSide = opts.aiSideId === 'p1' ? clone.p1 : clone.p2;
    const trackedUsed = new Set<SimPokemon>(
      (opts.aiUsedGimmickMonIndices ?? [])
        .map((idx) => aiSide.pokemon[idx])
        .filter((p): p is SimPokemon => Boolean(p))
    );
    let trackedBonusZ: SimPokemon | null =
      typeof opts.aiUltraBurstBonusZMonIndex === 'number' && opts.aiUltraBurstBonusZMonIndex >= 0
        ? aiSide.pokemon[opts.aiUltraBurstBonusZMonIndex] ?? null
        : null;
    const aiSlots = opts.aiChoice.split(',').map((t) => t.trim());
    aiSlots.forEach((tok, slotIdx) => {
      const gm = /\b(mega|ultra|zmove|dynamax|terastallize)\b/i.exec(tok);
      if (!gm) return;
      const actor = aiSide.active[slotIdx];
      if (!actor) return;
      trackedUsed.add(actor);
      const kind = gm[1].toLowerCase();
      if (kind === 'ultra' && !(opts.aiEnabledGimmicks ?? []).includes('mega')) {
        trackedBonusZ = actor;
      } else if (kind === 'zmove' && trackedBonusZ === actor) {
        trackedBonusZ = null;
      }
    });

    const aiNorm = applyDynamaxTokensIfPresent(clone, opts.aiSideId, opts.aiChoice);
    const foeSideId: BattleSideId = opts.aiSideId === 'p1' ? 'p2' : 'p1';
    const oppNorm = applyDynamaxTokensIfPresent(clone, foeSideId, opts.oppChoice);

    const p1Choice = opts.aiSideId === 'p1' ? aiNorm : oppNorm;
    const p2Choice = opts.aiSideId === 'p1' ? oppNorm : aiNorm;

    clone.makeChoices(p1Choice, p2Choice);

    // Resolve any immediate mid-turn forceSwitch cleanly using M1+M2 counter picking
    let guard = 0;
    while (!clone.ended && guard < 4) {
      const r1 = clone.p1.activeRequest as { forceSwitch?: boolean[]; wait?: boolean } | undefined;
      const r2 = clone.p2.activeRequest as { forceSwitch?: boolean[]; wait?: boolean } | undefined;
      const c1 = r1?.forceSwitch ? pickBestForceSwitch(clone, 'p1') : '';
      const c2 = r2?.forceSwitch ? pickBestForceSwitch(clone, 'p2') : '';
      if (!c1 && !c2) break;
      try {
        clone.makeChoices(c1, c2);
      } catch {
        break;
      }
      guard += 1;
    }

    const postUsedGimmickMonIndices: number[] = [];
    aiSide.pokemon.forEach((p, idx) => {
      if (trackedUsed.has(p)) postUsedGimmickMonIndices.push(idx);
    });
    const postBonusZIdx = trackedBonusZ ? aiSide.pokemon.indexOf(trackedBonusZ) : -1;

    const usedDmax = /\bdynamax\b/i.test(opts.aiChoice);
    const postAiDynamaxAvailable = Boolean(opts.aiDynamaxAvailable) && !usedDmax;
    let val = evaluateBattleState(clone, {
      aiSideId: opts.aiSideId,
      weights: opts.evalWeights,
      aceIndex: opts.aceIndex,
      playerUsedHeal: opts.playerUsedHeal,
      aiDynamaxAvailable: postAiDynamaxAvailable,
    });

    // Analytic accuracy expectation on deterministic roll pass:
    // Penalizes shaky low-acc moves realistically (~1 full free hit lost on miss)
    if (opts.deterministicRoll && opts.aiAcc < 0.999) {
      const missFloor = opts.baseVal - 1.25;
      val = opts.aiAcc * val + (1 - opts.aiAcc) * Math.min(val, missFloor);
    }

    return {
      clone,
      value: val,
      postUsedGimmickMonIndices,
      ...(postBonusZIdx >= 0 ? { postUltraBurstBonusZMonIndex: postBonusZIdx } : {}),
    };
  } catch {
    return null;
  }
}

/**
 * M4 Simultaneous-Turn Matrix Search Engine (T1 / T2 / T3):
 * 1. Builds AI candidates (top moves + Mega/Ultra/Z/Dynamax/Tera variants + coverage switches)
 * 2. Predicts top opponent candidates with habit-adjusted priors (M3)
 * 3. Runs iterative-deepening determinized simulations across scrubbed hypotheses within `nodeBudget`
 * 4. Expands Endgame 2–3 ply search when total living mons <= 4
 * 5. Solves payoff matrix via Regret Matching + hybrid EV/Nash with tier `temperature` (M6)
 */
export function runMatrixSearchDecision(req: EnemyDecisionRequest): EnemyDecisionResponse {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const elapsed = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0;

  const hyps =
    req.hypotheses && req.hypotheses.length > 0
      ? req.hypotheses
      : [{ weight: 1, battleSnapStr: req.battleSnapStr }];

  const rng = createSeededRng(`${req.seedStr}:t${req.turn}:search`);
  const primaryClone = cloneBattleWithHooks(hyps[0].battleSnapStr, {
    ...req.hookConfig,
    rng,
  });

  const aiK = req.tierParams.aiK ?? 4;
  const oppK = req.tierParams.oppK ?? 4;
  const maxSeeds = req.tierParams.seeds ?? 1;
  const endgameDepth = req.tierParams.endgameDepth ?? 1;
  const temperature = req.tierParams.temperature ?? 0.25;
  const nodeBudget = Math.max(4, req.tierParams.nodeBudget ?? 64);

  // Quick check: if forced switch, delegate to M1+M2 counter switcher
  const mySide = req.sideId === 'p1' ? primaryClone.p1 : primaryClone.p2;
  const myReq = mySide.activeRequest as { forceSwitch?: boolean[] } | undefined;
  if (myReq?.forceSwitch) {
    return {
      choice: pickBestForceSwitch(primaryClone, req.sideId),
      ms: elapsed(),
      fallback: false,
      timedOut: false,
      nodesEvaluated: 1,
    };
  }

  const habits = computeHabitProbabilities(req.config.playerModelPrior, req.habitModel);
  const dynamaxAvailable = Boolean(
    req.dynamaxAvailable ?? req.enabledGimmicks.includes('dynamax')
  );
  const zMoveChargeAvailable = Boolean(
    req.zMoveChargeAvailable ?? req.enabledGimmicks.includes('zmove')
  );
  const rootUsedGimmickMons = new Set<SimPokemon>(
    (req.usedGimmickMonIndices ?? [])
      .map((idx) => mySide.pokemon[idx])
      .filter((p): p is SimPokemon => Boolean(p))
  );
  const rootUltraBurstBonusZMon =
    typeof req.ultraBurstBonusZMonIndex === 'number' && req.ultraBurstBonusZMonIndex >= 0
      ? mySide.pokemon[req.ultraBurstBonusZMonIndex] ?? null
      : null;
  const aiCands = generateAiCandidates({
    battle: primaryClone,
    aiSideId: req.sideId,
    aiK,
    enabledGimmicks: req.enabledGimmicks,
    dynamaxAvailable,
    zMoveChargeAvailable,
    usedGimmickMons: rootUsedGimmickMons,
    ultraBurstBonusZMon: rootUltraBurstBonusZMon,
    failedMoveIdsBySlot: req.failedMoveIdsBySlot,
    isBossOrKey: req.isKeyTrainer,
    seedDoublesHeuristic: true,
  });

  if (aiCands.length === 0) {
    const fallbackChoice = chooseEnemyAction(primaryClone, req.kind, {
      sideId: req.sideId,
      difficulty: req.difficulty,
      stage: req.stage,
      isKeyTrainer: req.isKeyTrainer,
      enabledGimmicks: req.enabledGimmicks,
      dynamaxAvailable,
      zMoveChargeAvailable,
      usedGimmickMons: rootUsedGimmickMons,
      ultraBurstBonusZSim: rootUltraBurstBonusZMon,
      rng,
      hookConfig: req.hookConfig,
    });
    return {
      choice: fallbackChoice,
      ms: elapsed(),
      fallback: true,
      timedOut: false,
      nodesEvaluated: 1,
    };
  }

  if (aiCands.length === 1) {
    return {
      choice: aiCands[0].choice,
      ms: elapsed(),
      fallback: false,
      timedOut: false,
      nodesEvaluated: 1,
    };
  }

  const oppCands = predictOpponentActions({
    battle: primaryClone,
    aiSideId: req.sideId,
    oppK: Math.min(oppK, 3),
    habits,
  });

  const baseVal = evaluateBattleState(primaryClone, {
    aiSideId: req.sideId,
    weights: req.config.evalWeights,
    aceIndex: req.aceIndex,
    playerUsedHeal: req.playerUsedHeal,
    aiDynamaxAvailable: dynamaxAvailable,
  });

  // Anti-oscillation voluntary switch tempo penalty (0 if walled with no good attacking move)
  const turnsSinceSwitch = req.turnsSinceLastSwitch ?? 99;
  const bestAttackPrior = aiCands.reduce((mx, c) => (!c.isSwitch ? Math.max(mx, c.priorScore) : mx), 0);
  const switchTempoPenalty =
    bestAttackPrior < 18
      ? 0 // Walled / zero damage -> free escape!
      : turnsSinceSwitch <= 1
        ? 0.58
        : turnsSinceSwitch === 2
          ? 0.30
          : 0.16;

  const M = aiCands.length;
  const N = Math.max(1, oppCands.length);
  const payoffSum: number[][] = Array.from({ length: M }, () => new Array(N).fill(0));
  const payoffWeight: number[][] = Array.from({ length: M }, () => new Array(N).fill(0));
  const primaryClones: Array<
    Array<{
      clone: Battle;
      postUsedGimmickMonIndices: number[];
      postUltraBurstBonusZMonIndex?: number;
    } | null>
  > = Array.from({ length: M }, () => new Array(N).fill(null));

  const budgetRef = { remaining: nodeBudget };
  let nodesUsed = 0;
  const softTimeLimitMs = Math.max(150, req.config.hardTimeoutMs * 0.72);

  // Pass 1: Deterministic roll across all (aiCand, oppCand) on Primary Hypothesis
  const h0 = hyps[0];
  for (let i = 0; i < M; i++) {
    for (let j = 0; j < N; j++) {
      if (budgetRef.remaining <= 0 || elapsed() > softTimeLimitMs) break;
      budgetRef.remaining -= 1;
      nodesUsed += 1;
      const sim = simulateJointTurn({
        snapStr: h0.battleSnapStr,
        aiSideId: req.sideId,
        aiChoice: aiCands[i].choice,
        oppChoice: oppCands[j].choice,
        aiAcc: aiCands[i].accuracy,
        baseVal,
        hookConfig: req.hookConfig,
        evalWeights: req.config.evalWeights,
        aceIndex: req.aceIndex,
        playerUsedHeal: req.playerUsedHeal,
        aiDynamaxAvailable: dynamaxAvailable,
        aiEnabledGimmicks: req.enabledGimmicks,
        aiUsedGimmickMonIndices: req.usedGimmickMonIndices,
        aiUltraBurstBonusZMonIndex: req.ultraBurstBonusZMonIndex,
        seedTuple: [100 + req.turn * 17 + i, 200 + j * 13, 307, 409],
        deterministicRoll: true,
      });
      if (sim) {
        const adj = sim.value - (aiCands[i].isSwitch ? switchTempoPenalty : 0);
        payoffSum[i][j] += adj * h0.weight;
        payoffWeight[i][j] += h0.weight;
        primaryClones[i][j] = {
          clone: sim.clone,
          postUsedGimmickMonIndices: sim.postUsedGimmickMonIndices,
          postUltraBurstBonusZMonIndex: sim.postUltraBurstBonusZMonIndex,
        };
      } else {
        payoffSum[i][j] += (baseVal - 5) * h0.weight;
        payoffWeight[i][j] += h0.weight;
      }
    }
  }

  // Normalize Pass 1 primary payoff matrix first
  const payoff: number[][] = Array.from({ length: M }, (_, i) =>
    Array.from({ length: N }, (_, j) =>
      payoffWeight[i][j] > 0 ? payoffSum[i][j] / payoffWeight[i][j] : baseVal - 5
    )
  );

  // Pass 2: Baseline-relative Secondary Hypothesis Risk-Blending (C2 determinized coverage hedge)
  // Computes each top row's delta under secondary hypothesis's OWN opponent moves (zero column misalignment,
  // zero positive-sign inversion, and 60% fewer clones!)
  const riskBlend = req.config.setInference.riskBlend;
  if (hyps.length > 1 && budgetRef.remaining >= 6 && elapsed() < softTimeLimitMs * 0.58) {
    const rowOrder = Array.from({ length: M }, (_, i) => {
      let ev = 0;
      for (let j = 0; j < N; j++) ev += payoff[i][j] * oppCands[j].prob;
      return { i, ev };
    }).sort((a, b) => b.ev - a.ev);

    const topAiIndices = rowOrder.slice(0, Math.min(M, 3)).map((x) => x.i);
    const topOppLimit = 2;

    for (let hIdx = 1; hIdx < Math.min(hyps.length, 2); hIdx++) {
      const hyp = hyps[hIdx];
      const hypClone = cloneBattleWithHooks(hyp.battleSnapStr, { ...req.hookConfig, rng });
      const baseValHyp = evaluateBattleState(hypClone, {
        aiSideId: req.sideId,
        weights: req.config.evalWeights,
        aceIndex: req.aceIndex,
        playerUsedHeal: req.playerUsedHeal,
        aiDynamaxAvailable: dynamaxAvailable,
      });
      const hypOpp = predictOpponentActions({
        battle: hypClone,
        aiSideId: req.sideId,
        oppK: topOppLimit,
        habits,
      });
      const hProbSum = hypOpp.reduce((s, o) => s + o.prob, 0) || 1;
      const hypWeightRatio = hyp.weight / Math.max(0.05, h0.weight + hyp.weight);

      for (const i of topAiIndices) {
        if (budgetRef.remaining < hypOpp.length || elapsed() > softTimeLimitMs * 0.68) break;
        let evHyp = 0;
        let simCount = 0;
        for (let j = 0; j < hypOpp.length; j++) {
          budgetRef.remaining -= 1;
          nodesUsed += 1;
          const sim = simulateJointTurn({
            snapStr: hyp.battleSnapStr,
            aiSideId: req.sideId,
            aiChoice: aiCands[i].choice,
            oppChoice: hypOpp[j].choice,
            aiAcc: aiCands[i].accuracy,
            baseVal: baseValHyp,
            hookConfig: req.hookConfig,
            evalWeights: req.config.evalWeights,
            aceIndex: req.aceIndex,
            playerUsedHeal: req.playerUsedHeal,
            aiDynamaxAvailable: dynamaxAvailable,
            aiEnabledGimmicks: req.enabledGimmicks,
            aiUsedGimmickMonIndices: req.usedGimmickMonIndices,
            aiUltraBurstBonusZMonIndex: req.ultraBurstBonusZMonIndex,
            seedTuple: [500 + hIdx * 31 + i, 600 + j * 19, 701, 809],
            deterministicRoll: true,
          });
          if (sim) {
            const adj = sim.value - (aiCands[i].isSwitch ? switchTempoPenalty : 0);
            evHyp += (adj - baseValHyp) * (hypOpp[j].prob / hProbSum);
            simCount += 1;
          }
        }
        if (simCount === hypOpp.length) {
          const evH0Delta = rowOrder.find((r) => r.i === i)!.ev - baseVal;
          const diff = evHyp - evH0Delta;
          // Downside risk aversion (always subtracts when secondary hypothesis is worse, regardless of sign!)
          const riskAdjDiff = diff < 0 ? diff * (1 + riskBlend * 0.4) : diff * 0.75;
          const rowShift = riskAdjDiff * hypWeightRatio;
          for (let j = 0; j < N; j++) {
            payoff[i][j] += rowShift;
          }
        }
      }
    }
  }

  // Pass 3: Budget-Exact Margin-Gated 2-Ply Lookahead (+ 3-Ply Endgame when totalLiving <= 3)!
  // Skips 2-ply completely when #1 Pass-1 choice already dominates #2 by >= 1.35 points (cuts latency ~2.5x!).
  const prelimRows = Array.from({ length: M }, (_, i) => ({
    i,
    ev: payoff[i].reduce((s, v, j) => s + v * oppCands[j].prob, 0),
  })).sort((a, b) => b.ev - a.ev);
  const topGap = prelimRows.length >= 2 ? prelimRows[0].ev - prelimRows[1].ev : 99;
  const needsDeepTiebreak = topGap < 1.35;

  const totalLiving =
    primaryClone.p1.pokemon.filter((p) => !p.fainted).length +
    primaryClone.p2.pokemon.filter((p) => !p.fainted).length;
  const isDoublesBattle = mySide.active.length > 1;
  // Never burn 64 clones on 3-ply in Doubles (2x slower per clone); keep Doubles fast & crisp at 2-ply!
  const isTrueEndgame3Ply = !isDoublesBattle && needsDeepTiebreak && totalLiving <= 3 && endgameDepth >= 3 && budgetRef.remaining >= 85;
  const targetLookaheadDepth = isTrueEndgame3Ply
    ? 2 // 2x2x(2x2) = 16 nodes/branch x 4 branches = 64 nodes
    : needsDeepTiebreak && endgameDepth >= 2 && maxSeeds >= 2 && budgetRef.remaining >= 20
      ? 1 // 2x2 branches x 4 nodes = 16 nodes (~25ms, completes 100%!)
      : 0;

  let finalPayoff = payoff;
  let finalAiIndices = Array.from({ length: M }, (_, i) => i);
  let finalOppProbs = oppCands.map((o) => o.prob);

  if (targetLookaheadDepth >= 1 && elapsed() < softTimeLimitMs * 0.72) {
    const kDeep = Math.min(M, isTrueEndgame3Ply ? 2 : topGap < 0.55 && M >= 3 && budgetRef.remaining >= 28 ? 3 : 2);
    const nDeep = Math.min(N, 2);
    const topRows = prelimRows.slice(0, kDeep).map((x) => x.i);
    const deepSubPayoff: number[][] = Array.from({ length: kDeep }, () => new Array(nDeep).fill(baseVal));
    let completedAllDeep = true;

    for (let ri = 0; ri < kDeep; ri++) {
      const origI = topRows[ri];
      for (let j = 0; j < nDeep; j++) {
        const postEntry = primaryClones[origI][j];
        if (!postEntry) {
          deepSubPayoff[ri][j] = payoff[origI][j];
          continue;
        }
        const postClone = postEntry.clone;
        if (postClone.ended) {
          deepSubPayoff[ri][j] = payoff[origI][j];
          continue;
        }
        if (budgetRef.remaining < 4 || elapsed() > softTimeLimitMs * 0.92) {
          completedAllDeep = false;
          deepSubPayoff[ri][j] = payoff[origI][j];
          continue;
        }
        const usedDmaxStep1 = /\bdynamax\b/i.test(aiCands[origI].choice);
        const usedMegaStep1 = /\bmega\b/i.test(aiCands[origI].choice);
        const usedUltraStep1 = /\bultra\b/i.test(aiCands[origI].choice);
        const usedZStep1 = /\bzmove\b/i.test(aiCands[origI].choice);
        const usedTeraStep1 = /\bterastallize\b/i.test(aiCands[origI].choice);
        const postDmaxAvail = dynamaxAvailable && !usedDmaxStep1;
        const postMegaAvail = req.enabledGimmicks.includes('mega') && !usedMegaStep1 && !usedUltraStep1;
        const ultraSpentZ = usedUltraStep1 && !req.enabledGimmicks.includes('mega');
        const postZChargeAvail = zMoveChargeAvailable && !usedZStep1 && !ultraSpentZ;
        const postHasBonusZ = typeof postEntry.postUltraBurstBonusZMonIndex === 'number';
        const postEnabledGimmicks = req.enabledGimmicks.filter((g) => {
          if (g === 'mega') return postMegaAvail;
          if (g === 'zmove') return postZChargeAvail || postHasBonusZ;
          if (g === 'dynamax') return postDmaxAvail;
          if (g === 'tera') return !usedTeraStep1;
          return true;
        });
        const deepVal = evaluateEndgameDepth({
          battle: postClone,
          depth: targetLookaheadDepth,
          aiSideId: req.sideId,
          weights: req.config.evalWeights,
          aceIndex: req.aceIndex,
          playerUsedHeal: req.playerUsedHeal,
          aiDynamaxAvailable: postDmaxAvail,
          habits,
          enabledGimmicks: postEnabledGimmicks,
          hookConfig: req.hookConfig,
          budgetRef,
          rng,
          isTimeExpired: () => elapsed() > softTimeLimitMs * 0.95,
          callbacks: {
            generateTopAiChoices: (b, maxCount) => {
              const bSide = req.sideId === 'p1' ? b.p1 : b.p2;
              const bUsed = new Set<SimPokemon>(
                postEntry.postUsedGimmickMonIndices
                  .map((idx) => bSide.pokemon[idx])
                  .filter((p): p is SimPokemon => Boolean(p))
              );
              const bBonusZ =
                typeof postEntry.postUltraBurstBonusZMonIndex === 'number'
                  ? bSide.pokemon[postEntry.postUltraBurstBonusZMonIndex] ?? null
                  : null;
              return generateAiCandidates({
                battle: b,
                aiSideId: req.sideId,
                aiK: maxCount,
                enabledGimmicks: postEnabledGimmicks,
                dynamaxAvailable: postDmaxAvail,
                zMoveChargeAvailable: postZChargeAvail,
                usedGimmickMons: bUsed,
                ultraBurstBonusZMon: bBonusZ,
                failedMoveIdsBySlot: [],
                isBossOrKey: req.isKeyTrainer,
              })
                .slice(0, maxCount)
                .map((c) => ({ choice: c.choice, accuracy: c.accuracy }));
            },
            simulateOneTurn: (snapStr, aiChoice, oppChoice, aiAcc, bVal, seedTuple, det) => {
              nodesUsed += 1;
              return simulateJointTurn({
                snapStr,
                aiSideId: req.sideId,
                aiChoice,
                oppChoice,
                aiAcc,
                baseVal: bVal,
                hookConfig: req.hookConfig,
                evalWeights: req.config.evalWeights,
                aceIndex: req.aceIndex,
                playerUsedHeal: req.playerUsedHeal,
                aiDynamaxAvailable: postDmaxAvail,
                aiEnabledGimmicks: postEnabledGimmicks,
                aiUsedGimmickMonIndices: postEntry.postUsedGimmickMonIndices,
                aiUltraBurstBonusZMonIndex: postEntry.postUltraBurstBonusZMonIndex,
                seedTuple,
                deterministicRoll: det,
              });
            },
          },
        });
        if (elapsed() > softTimeLimitMs * 0.95) {
          completedAllDeep = false;
        }
        const adjDeep = deepVal - (aiCands[origI].isSwitch ? switchTempoPenalty : 0);
        // Preserve secondary-hypothesis risk delta from Pass 2 while anchoring on 2-ply continuation!
        deepSubPayoff[ri][j] = adjDeep * 0.80 + payoff[origI][j] * 0.20;
      }
    }

    if (completedAllDeep) {
      finalPayoff = deepSubPayoff;
      finalAiIndices = topRows;
      const subOpp = oppCands.slice(0, nDeep).map((o) => o.prob);
      const subSum = subOpp.reduce((s, v) => s + v, 0) || 1;
      finalOppProbs = subOpp.map((v) => v / subSum);
    }
  }

  const solved = solvePayoffMatrix({
    payoff: finalPayoff,
    oppProbs: finalOppProbs,
    temperature,
    rng,
    iterations: 200,
  });

  const chosenOrigIdx = finalAiIndices[solved.chosenIndex] ?? 0;
  return {
    choice: avoidKnownImmunity(primaryClone, req, aiCands[chosenOrigIdx] ?? aiCands[0], aiCands, prelimRows),
    ms: elapsed(),
    fallback: false,
    timedOut: false,
    nodesEvaluated: nodesUsed,
  };
}

// Auto-register as the active search engine for Worker & SyncSearchDecider!
registerAiSearchEngine(runMatrixSearchDecision);
