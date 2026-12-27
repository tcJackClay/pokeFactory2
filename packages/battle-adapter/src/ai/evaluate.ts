import type { Battle, Pokemon as SimPokemon } from '@pkmn/sim';
import type { AiEvalWeights } from '@rogue/shared';
import { getEffectiveStat, getTypeMultiplier, type BattleSideId } from '../ai.js';
import { evaluateSpeedKoRace } from './speedRace.js';
import { evaluatePairwiseThreat } from './threatMatrix.js';

export interface EvaluateContext {
  aiSideId: BattleSideId;
  weights: AiEvalWeights;
  aceIndex?: number;
  playerUsedHeal?: boolean;
  /** True when the AI side still has its Dynamax available (not yet spent in this battle). */
  aiDynamaxAvailable?: boolean;
}

function monBaseValue(mon: SimPokemon, isAce: boolean, aceProtect: number): number {
  const bst = mon.species?.bst ?? 500;
  // Normalize BST around 500 into [0.8, 1.3] so high-BST sweepers are valued slightly higher
  const bstFactor = Math.max(0.8, Math.min(1.3, 0.8 + ((bst - 380) / 300) * 0.5));
  return bstFactor + (isAce ? aceProtect * 0.5 : 0);
}

function statusPenalty(mon: SimPokemon): number {
  if (mon.fainted) return 0;
  const ab = (mon.ability || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const fbSet = (
    (mon as unknown as { battle?: { __patchFrostbittenMons?: Set<SimPokemon> } }).battle
  )?.__patchFrostbittenMons;
  const isFrostbitten = Boolean(fbSet?.has(mon));
  if (!mon.status) {
    if (!isFrostbitten) return 0;
    const isSpec = (mon.baseStoredStats?.spa ?? 100) >= (mon.baseStoredStats?.atk ?? 100);
    return isSpec ? 0.58 : ab === 'magicguard' ? 0.05 : 0.2;
  }
  const st = mon.status;
  if (st === 'slp' || st === 'frz') return 0.72;
  if (st === 'brn') {
    if (ab === 'guts' || ab === 'flareboost' || ab === 'quickfeet') return -0.2;
    const isPhys = (mon.baseStoredStats?.atk ?? 100) >= (mon.baseStoredStats?.spa ?? 100);
    return isPhys ? 0.58 : ab === 'magicguard' ? 0.05 : 0.2;
  }
  if (st === 'par') {
    if (ab === 'quickfeet' || ab === 'guts') return 0.1;
    return 0.45;
  }
  if (st === 'tox') {
    if (ab === 'poisonheal') return -0.3;
    if (ab === 'magicguard') return 0.05;
    if (ab === 'guts' || ab === 'toxicboost') return 0.05;
    return 0.42;
  }
  if (st === 'psn') {
    if (ab === 'poisonheal') return -0.3;
    if (ab === 'magicguard' || ab === 'guts' || ab === 'toxicboost') return 0.05;
    return 0.22;
  }
  return 0.15;
}

function hazardPressureAgainstSide(side: Battle['p1']): number {
  const sc = (side.sideConditions ?? {}) as Record<string, { layers?: number } | undefined>;
  const bench = side.pokemon.filter((p) => !p.fainted && !p.isActive);
  if (bench.length === 0) return 0;

  let pressure = 0;
  for (const mon of bench) {
    const item = (mon.item || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const ab = (mon.ability || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    if (item === 'heavydutyboots' || ab === 'magicguard') continue;
    const types = mon.getTypes();
    const grounded = !types.includes('Flying') && ab !== 'levitate' && item !== 'airballoon';
    if (sc.stealthrock) {
      pressure += 0.125 * getTypeMultiplier('Rock', types);
    }
    if (sc.spikes && grounded) {
      const layers = sc.spikes.layers ?? 1;
      pressure += layers >= 3 ? 0.25 : layers === 2 ? 0.167 : 0.125;
    }
    if (sc.toxicspikes && grounded && !types.includes('Poison') && !types.includes('Steel') && !mon.status) {
      pressure += (sc.toxicspikes.layers ?? 1) >= 2 ? 0.24 : 0.14;
    }
    if (sc.stickyweb && grounded) {
      pressure += 0.12;
    }
  }
  return Math.min(2.5, pressure);
}

function screenValueForSide(side: Battle['p1']): number {
  const sc = (side.sideConditions ?? {}) as Record<string, { duration?: number } | undefined>;
  let val = 0;
  if (sc.auroraveil) val += 0.65;
  else {
    if (sc.reflect) val += 0.35;
    if (sc.lightscreen) val += 0.35;
  }
  if (sc.tailwind) val += 0.55;
  return val;
}

function gimmickReserveForSide(side: Battle['p1'], dynamaxAvailable?: boolean): number {
  let score = 0;
  const sideAny = side as unknown as {
    zMoveUsed?: boolean;
  };
  const alive = side.pokemon.filter((p) => !p.fainted);
  if (alive.length === 0) return 0;

  // Strong early-game conservation curve so AI saves Tera/Dynamax/Z-Move for high-leverage swing turns
  // (e.g., Ace sweep, flipping an OHKO death into a KO, or late-game clinch) rather than burning on Turn 1 fodder!
  const earlyScale = alive.length >= 4 ? 1.45 : alive.length === 3 ? 1.05 : alive.length === 2 ? 0.6 : 0.2;

  if (!sideAny.zMoveUsed && alive.some((p) => (p.item || '').toLowerCase().endsWith('iumz'))) {
    score += 0.5 * earlyScale;
  }
  if (dynamaxAvailable) {
    score += 0.68 * earlyScale;
  }
  const sideAlreadyTera = side.pokemon.some((p) =>
    Boolean((p as unknown as { terastallized?: string }).terastallized)
  );
  if (
    !sideAlreadyTera &&
    alive.some((p) => Boolean((p as unknown as { canTerastallize?: string | null }).canTerastallize))
  ) {
    score += 0.65 * earlyScale;
  }
  // Mega Evolution has zero opportunity cost once active -> minimal reserve so Mega triggers eagerly
  if (alive.some((p) => Boolean(p.canMegaEvo))) {
    score += 0.04;
  }
  return score;
}

/**
 * M5 Unified Board Evaluation Function:
 * Returns a signed tactical score from `aiSideId`'s perspective.
 * Terminal win = +1000, terminal loss = -1000.
 * Non-terminal states combine nonlinear HP (hp^0.8), alive count, active KO race & matchup,
 * speed control, boosts, hazards/screens, status, gimmick economy, ace protection, and player heal reserve.
 */
export function evaluateBattleState(battle: Battle, ctx: EvaluateContext): number {
  const mySide = ctx.aiSideId === 'p1' ? battle.p1 : battle.p2;
  const foeSide = ctx.aiSideId === 'p1' ? battle.p2 : battle.p1;
  const w = ctx.weights;

  const myAlive = mySide.pokemon.filter((p) => !p.fainted);
  const foeAlive = foeSide.pokemon.filter((p) => !p.fainted);

  // Terminal states
  if (battle.ended || myAlive.length === 0 || foeAlive.length === 0) {
    if (foeAlive.length === 0 && myAlive.length > 0) {
      return 1000 - battle.turn * 0.05;
    }
    if (myAlive.length === 0 && foeAlive.length > 0) {
      return -1000 + battle.turn * 0.05;
    }
    // Mutual KO / tie
    return 0;
  }

  const aceMon =
    typeof ctx.aceIndex === 'number'
      ? mySide.pokemon[ctx.aceIndex]
      : mySide.pokemon[mySide.pokemon.length - 1];

  // 1. Mostly-linear HP value (prevents panic-switching 10% HP fodder into healthy sweepers!)
  // Small nonlinear bump only at healthy ranges + mild alive bonus cleanly encourages sacrificing low-HP fodder
  let myHpVal = 0;
  let foeHpVal = 0;
  for (const m of myAlive) {
    const frac = Math.max(0, Math.min(1, m.hp / Math.max(1, m.maxhp)));
    myHpVal += frac * monBaseValue(m, m === aceMon, w.aceProtect);
  }
  for (const f of foeAlive) {
    const frac = Math.max(0, Math.min(1, f.hp / Math.max(1, f.maxhp)));
    // Player Heal Reserve: when player is known to use healing items, low-HP living foes stay more dangerous
    const healAdj = ctx.playerUsedHeal && frac < 0.4 ? w.playerHealReserve * 0.35 : 0;
    foeHpVal += (frac + healAdj) * monBaseValue(f, false, 0);
  }
  const hpTerm = (myHpVal - foeHpVal) * w.hp;

  // 2. Alive mon differential (modest KO bonus so AI still finishes kills without panic-saving 10% fodder!)
  const aliveTerm = (myAlive.length - foeAlive.length) * w.alive;

  // 3. Active Matchup & KO Race (provides effective 2-ply tactical vision at 1-ply cost!)
  const myActives = mySide.active.filter((p): p is SimPokemon => Boolean(p && !p.fainted));
  const foeActives = foeSide.active.filter((p): p is SimPokemon => Boolean(p && !p.fainted));
  let matchupSum = 0;
  let speedSum = 0;
  let boostSum = 0;
  const pairCount = Math.max(1, myActives.length * foeActives.length);

  const trickRoom = Boolean((battle.field.pseudoWeather as Record<string, unknown> | undefined)?.trickroom);

  for (const m of myActives) {
    let bestRaceAdv = -1;
    let avgThreatRatio = 0;
    const mySpe = getEffectiveStat(m, 'spe', battle, false);

    for (const f of foeActives) {
      const mToF = evaluatePairwiseThreat(battle, m, f, true);
      const fToM = evaluatePairwiseThreat(battle, f, m, false);
      const race = evaluateSpeedKoRace(battle, m, f, mToF, fToM);
      if (race.advantageScore > bestRaceAdv) bestRaceAdv = race.advantageScore;

      const foeSpe = getEffectiveStat(f, 'spe', battle, true);
      const outspeeds = trickRoom ? mySpe < foeSpe : mySpe > foeSpe;
      speedSum += outspeeds ? 0.5 : mySpe === foeSpe ? 0 : -0.5;
      avgThreatRatio += Math.min(1.5, mToF.expectedHpFrac) - Math.min(1.5, fToM.expectedHpFrac);
    }

    matchupSum += bestRaceAdv * 0.7 + (avgThreatRatio / Math.max(1, foeActives.length)) * 0.35;

    // Stat boosts on active mon (recognizes mixed attackers' SpA/Atk boosts & high-boost sweep urgency)
    const mHpFrac = m.hp / Math.max(1, m.maxhp);
    const mBoosts = m.boosts ?? {};
    const isPhys = (m.baseStoredStats?.atk ?? 100) >= (m.baseStoredStats?.spa ?? 100);
    const maxPosOff = Math.max(mBoosts.atk ?? 0, mBoosts.spa ?? 0);
    const offBoost = maxPosOff > 0 ? maxPosOff : isPhys ? (mBoosts.atk ?? 0) : (mBoosts.spa ?? 0);
    const defBoost = ((mBoosts.def ?? 0) + (mBoosts.spd ?? 0)) * 0.45;
    const speBoost = (mBoosts.spe ?? 0) * 0.85;
    const survivalScale = bestRaceAdv <= -0.95 ? 0.15 : 0.35 + 0.65 * mHpFrac;
    boostSum += (offBoost * 0.75 + defBoost + speBoost) * survivalScale;

    // Modest active Dynamax carryover (2x HP & Max Move damage/boosts are ALREADY reflected in sim state!)
    const dmaxVol = (m.volatiles as Record<string, { turns?: number } | undefined> | undefined)?.dynamax;
    if (dmaxVol) {
      const remTurns = Math.max(1, dmaxVol.turns ?? 2);
      matchupSum += 0.1 * remTurns * mHpFrac;
    }
  }

  for (const f of foeActives) {
    const fHpFrac = f.hp / Math.max(1, f.maxhp);
    const fBoosts = f.boosts ?? {};
    const isPhys = (f.baseStoredStats?.atk ?? 100) >= (f.baseStoredStats?.spa ?? 100);
    const maxPosOff = Math.max(fBoosts.atk ?? 0, fBoosts.spa ?? 0);
    const offBoost = maxPosOff > 0 ? maxPosOff : isPhys ? (fBoosts.atk ?? 0) : (fBoosts.spa ?? 0);
    const defBoost = ((fBoosts.def ?? 0) + (fBoosts.spd ?? 0)) * 0.45;
    const speBoost = (fBoosts.spe ?? 0) * 0.85;
    boostSum -= (offBoost * 0.75 + defBoost + speBoost) * (0.35 + 0.65 * fHpFrac);
    const fDmax = (f.volatiles as Record<string, { turns?: number } | undefined> | undefined)?.dynamax;
    if (fDmax) {
      const remTurns = Math.max(1, fDmax.turns ?? 2);
      matchupSum -= 0.1 * remTurns * fHpFrac;
    }
  }

  const matchupTerm = (matchupSum / Math.max(1, myActives.length)) * w.matchup * 1.85;
  const speedTerm = (speedSum / pairCount) * w.speed;
  const boostTerm = Math.max(-3.0, Math.min(3.0, boostSum * 0.65)) * w.boost;

  // 4. Hazards & Screens (scaled meaningfully so Turn-1 Stealth Rock / Sticky Web beat weak chip!)
  const hazardDiff =
    hazardPressureAgainstSide(foeSide) -
    hazardPressureAgainstSide(mySide) +
    screenValueForSide(mySide) -
    screenValueForSide(foeSide);
  const hazardTerm = hazardDiff * w.hazard * 1.45;

  // 5. Status Conditions
  let statusDiff = 0;
  for (const f of foeAlive) statusDiff += statusPenalty(f);
  for (const m of myAlive) statusDiff -= statusPenalty(m);
  const statusTerm = statusDiff * w.status;

  // 6. Gimmick Economy (strong conservation early; triggers decisively on big swing turns or late-game Ace)
  const myUsedDmaxNow = myActives.some((m) => Boolean((m.volatiles as Record<string, unknown> | undefined)?.dynamax));
  const myDmaxStillAvail = Boolean(ctx.aiDynamaxAvailable) && !myUsedDmaxNow;
  const gimmickTerm = (gimmickReserveForSide(mySide, myDmaxStillAvail) - gimmickReserveForSide(foeSide, false)) * w.gimmick * 0.95;

  return hpTerm + aliveTerm + matchupTerm + speedTerm + boostTerm + hazardTerm + statusTerm + gimmickTerm;
}
