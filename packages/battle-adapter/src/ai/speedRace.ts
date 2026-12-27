import type { Battle, Pokemon as SimPokemon } from '@pkmn/sim';
import { getEffectiveStat } from '../ai.js';
import type { PairwiseThreat } from './threatMatrix.js';

export type KoRaceResult = 'FAST_WIN' | 'SLOW_WIN' | 'TRADE' | 'LOSS';

export interface SpeedKoRace {
  mySpeed: number;
  foeSpeed: number;
  trickRoom: boolean;
  /** True when our best normal move acts before foe's best normal move. */
  myMovesFirst: boolean;
  /** True when our priority finisher can OHKO before foe acts. */
  myPriorityOHKO: boolean;
  /** True when foe's priority finisher can OHKO before we act. */
  foePriorityOHKO: boolean;
  myTurnsToKO: number;
  foeTurnsToKO: number;
  result: KoRaceResult;
  /** Signed tactical advantage score in [-1, +1]. */
  advantageScore: number;
}

function effectiveResidualRecovery(mon: SimPokemon, battle: Battle): number {
  let delta = 0;
  const item = (mon.item || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const ab = (mon.ability || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (item === 'leftovers') delta += 0.0625;
  if (item === 'blacksludge' && mon.getTypes().includes('Poison')) delta += 0.0625;
  if (battle.field.terrain === 'grassyterrain' && mon.isGrounded?.()) delta += 0.0625;
  if (mon.status === 'brn' && ab !== 'magicguard') delta -= 0.0625;
  const fbSet = (battle as unknown as { __patchFrostbittenMons?: Set<SimPokemon> }).__patchFrostbittenMons;
  if (!mon.status && fbSet?.has(mon) && ab !== 'magicguard') delta -= 0.0625;
  if (mon.status === 'psn' && ab !== 'magicguard' && ab !== 'poisonheal') delta -= 0.125;
  if (mon.status === 'psn' && ab === 'poisonheal') delta += 0.125;
  if (mon.status === 'tox' && ab !== 'magicguard' && ab !== 'poisonheal') delta -= 0.125;
  return delta;
}

function computeTurnsToKO(
  dmgFrac: number,
  targetHpFracOfMax: number,
  targetRecoveryPerTurn: number
): number {
  if (dmgFrac <= 0.005) return 99;
  if (dmgFrac >= 0.99) return 1;
  // Convert recovery relative to current HP
  const recovOnCurHp = targetRecoveryPerTurn / Math.max(0.05, targetHpFracOfMax);
  const netPerTurn = dmgFrac - recovOnCurHp;
  if (netPerTurn <= 0.01) return 99;
  // First hit happens before end-of-turn recovery
  if (dmgFrac >= 1) return 1;
  return 1 + Math.ceil((1 - dmgFrac) / netPerTurn);
}

/**
 * Evaluates who acts first (including Trick Room, Tailwind, Weather/Terrain speed,
 * Choice Scarf, Paralysis, and Priority) and computes exact turns-to-KO race.
 */
export function evaluateSpeedKoRace(
  battle: Battle,
  myMon: SimPokemon,
  foeMon: SimPokemon,
  myThreat: PairwiseThreat,
  foeThreat: PairwiseThreat
): SpeedKoRace {
  const mySpeed = getEffectiveStat(myMon, 'spe', battle, false);
  const foeSpeed = getEffectiveStat(foeMon, 'spe', battle, true);
  const trickRoom = Boolean((battle.field.pseudoWeather as Record<string, unknown> | undefined)?.trickroom);

  const myHpPct = myMon.hp / Math.max(1, myMon.maxhp);
  const foeHpPct = foeMon.hp / Math.max(1, foeMon.maxhp);

  const myRecov = effectiveResidualRecovery(myMon, battle);
  const foeRecov = effectiveResidualRecovery(foeMon, battle);

  const myTurnsToKO = computeTurnsToKO(myThreat.expectedHpFrac, foeHpPct, foeRecov);
  const foeTurnsToKO = computeTurnsToKO(foeThreat.expectedHpFrac, myHpPct, myRecov);

  const myPriorityOHKO = myThreat.priorityHpFrac >= 0.96;
  const foePriorityOHKO = foeThreat.priorityHpFrac >= 0.96;

  let myMovesFirst: boolean;
  if (myThreat.bestPriority !== foeThreat.bestPriority) {
    myMovesFirst = myThreat.bestPriority > foeThreat.bestPriority;
  } else if (mySpeed === foeSpeed) {
    myMovesFirst = false; // conservative on speed ties
  } else {
    myMovesFirst = trickRoom ? mySpeed < foeSpeed : mySpeed > foeSpeed;
  }

  let result: KoRaceResult;
  if (myPriorityOHKO && !foePriorityOHKO) {
    result = 'FAST_WIN';
  } else if (foePriorityOHKO && !myPriorityOHKO) {
    result = 'LOSS';
  } else if (myPriorityOHKO && foePriorityOHKO) {
    result = myMovesFirst ? 'FAST_WIN' : 'TRADE';
  } else if (myTurnsToKO < foeTurnsToKO) {
    result = myMovesFirst ? 'FAST_WIN' : 'SLOW_WIN';
  } else if (myTurnsToKO > foeTurnsToKO) {
    result = 'LOSS';
  } else {
    // Equal turns to KO: faster wins cleanly
    if (myTurnsToKO >= 99) {
      result = 'TRADE';
    } else if (mySpeed === foeSpeed && myThreat.bestPriority === foeThreat.bestPriority) {
      result = 'TRADE';
    } else {
      result = myMovesFirst ? 'FAST_WIN' : 'LOSS';
    }
  }

  // Smooth advantage score in [-1, +1]
  let advantageScore = 0;
  if (result === 'FAST_WIN') {
    advantageScore = myTurnsToKO === 1 ? 1.0 : Math.min(0.95, 0.55 + (foeTurnsToKO - myTurnsToKO) * 0.15);
  } else if (result === 'SLOW_WIN') {
    advantageScore = Math.min(0.85, 0.35 + (foeTurnsToKO - myTurnsToKO) * 0.15);
  } else if (result === 'TRADE') {
    advantageScore = Math.max(-0.25, Math.min(0.25, (myThreat.expectedHpFrac - foeThreat.expectedHpFrac) * 0.4));
  } else {
    advantageScore = foeTurnsToKO === 1 ? -1.0 : Math.max(-0.95, -0.55 - (myTurnsToKO - foeTurnsToKO) * 0.15);
  }

  return {
    mySpeed,
    foeSpeed,
    trickRoom,
    myMovesFirst,
    myPriorityOHKO,
    foePriorityOHKO,
    myTurnsToKO,
    foeTurnsToKO,
    result,
    advantageScore,
  };
}

/**
 * Checks whether clicking a setup move (e.g. Swords Dance / Nasty Plot / Dragon Dance)
 * is tactically sound:
 * - Never setup if foe can OHKO or 2HKO faster than our boosted sweep
 * - Require boosting to actually improve our KO race (or flip speed via Dragon Dance / Quiver Dance / Shell Smash)
 */
export function isSetupSafeAndProfitable(
  race: SpeedKoRace,
  opts: {
    boostsAtkOrSpa: number; // +1 or +2
    boostsSpeed: number;    // 0, +1, or +2
    myThreat: PairwiseThreat;
    foeThreat: PairwiseThreat;
  }
): boolean {
  // Never setup into an OHKO (or priority OHKO)
  if (race.foeTurnsToKO <= 1 || race.foePriorityOHKO) return false;
  // Already OHKOing faster: just take the KO!
  if (race.result === 'FAST_WIN' && race.myTurnsToKO === 1) return false;

  const mult = opts.boostsAtkOrSpa >= 2 ? 2.0 : opts.boostsAtkOrSpa === 1 ? 1.5 : 1.0;
  const boostedDmg = opts.myThreat.expectedHpFrac * mult;
  const boostedTurns = boostedDmg >= 0.98 ? 1 : boostedDmg >= 0.5 ? 2 : Math.ceil(1 / Math.max(0.05, boostedDmg));
  const speedFlipped =
    !race.trickRoom &&
    opts.boostsSpeed > 0 &&
    !race.myMovesFirst &&
    race.mySpeed * (opts.boostsSpeed >= 2 ? 2.0 : 1.5) > race.foeSpeed;

  // Surviving the setup turn leaves us taking 1 free hit -> remaining foeTurnsToKO drops by 1
  const remainingFoeTurns = race.foeTurnsToKO - 1;
  if (remainingFoeTurns <= 0) return false;

  // After setup, do we win cleanly (either faster & KO before dying, or slower & survive another hit)?
  const fasterAfterSetup = race.myMovesFirst || speedFlipped;
  const winsAfterSetup = fasterAfterSetup
    ? boostedTurns <= remainingFoeTurns
    : boostedTurns < remainingFoeTurns;

  if (!winsAfterSetup) return false;

  // Must actually improve upon our current race (or convert a slow 3HKO into a fast 1-2HKO)
  return boostedTurns < race.myTurnsToKO || (speedFlipped && race.result === 'LOSS');
}
