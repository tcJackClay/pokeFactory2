import { Dex } from '@pkmn/dex';
import type { PokeballId } from '@rogue/shared';

export const POKEBALL_MULTIPLIERS: Record<PokeballId, { nameZh: string; rate: number }> = {
  'poke-ball': { nameZh: '精灵球', rate: 1.0 },
  'great-ball': { nameZh: '超级球', rate: 1.5 },
  'ultra-ball': { nameZh: '高级球', rate: 2.0 },
  'master-ball': { nameZh: '大师球', rate: 255.0 },
  'quick-ball': { nameZh: '先机球', rate: 4.0 },
  'dusk-ball': { nameZh: '黑暗球', rate: 3.0 },
  'timer-ball': { nameZh: '计时球', rate: 4.0 },
};

export interface CaptureAttemptParams {
  ballId: PokeballId;
  currentHp: number;
  maxHp: number;
  status: string;
  turn?: number;
  isDarkRoom?: boolean;
  speciesId?: string;
  baseCatchRate?: number; // 3..255
  stage?: number; // 0..13 (mirrors Rogue_GetCurrentDifficulty)
  speciesCatchCount?: number; // repeat catches of this species in current run
  charmMultiplier?: number;
  curseMultiplier?: number;
  rng?: () => number;
}

export interface CaptureAttemptResult {
  caught: boolean;
  shakes: number; // 0..3
  ballNameZh: string;
  effectiveCatchRate: number;
  effectiveBallRate: number;
}

/**
 * Estimates authentic species base catch rate (3..255) from Dex metadata
 * when an explicit catchRate is not supplied.
 */
export function estimateSpeciesBaseCatchRate(speciesId?: string): number {
  if (!speciesId) return 120;
  const sp = Dex.species.get(speciesId);
  if (!sp.exists) return 120;
  if (sp.tags?.includes('Restricted Legendary') || sp.tags?.includes('Mythical')) return 3;
  if (sp.tags?.includes('Sub-Legendary')) return 15;
  if (sp.bst >= 580) return 45;
  if (!sp.evos?.length && sp.bst >= 480) return 60;
  if (sp.prevo && sp.evos?.length) return 120;
  if (!sp.prevo && sp.evos?.length && sp.bst <= 340) return 225;
  if (sp.bst <= 400) return 180;
  return 90;
}

/**
 * Authentic Emerald Rogue 2.0 catch rate tier multiplier & repeat-catch decay
 * (mirrors Rogue_ModifyCatchRate in src/rogue_controller.c:934-1042):
 * - Stage 0..1 (Gyms 1–2): 8×
 * - Stage 2 (Gym 3): 4×
 * - Stage 3..4 (Gyms 4–5): 3×
 * - Stage 5..7 (Gyms 6–8): 2×
 * - Stage >= 8 (Elite 4 / Champion): 1×
 * - Repeat catch decay: >4 catches -> max(0.5, start/2), >2 catches -> start
 * - Min catch rate floor: if speciesCatchCount <= 3, catchRate = max(25, catchRate)
 */
export function computeRogueModifiedCatchParams(opts: {
  startBallRate: number;
  baseCatchRate: number;
  stage?: number;
  speciesCatchCount?: number;
  charmMultiplier?: number;
  curseMultiplier?: number;
}): { effectiveCatchRate: number; effectiveBallRate: number } {
  const stage = opts.stage ?? 0;
  const catchCount = Math.max(0, opts.speciesCatchCount ?? 0);
  const startRate = opts.startBallRate;

  let tierMult = 1;
  if (stage <= 1) {
    tierMult = 8;
  } else if (stage === 2) {
    tierMult = 4;
  } else if (stage <= 4) {
    tierMult = 3;
  } else if (stage <= 7) {
    tierMult = 2;
  }

  let effectiveBallRate = startRate * tierMult;

  // Repeat-catch decay (rogue_controller.c:990-1000)
  if (catchCount > 4) {
    effectiveBallRate = Math.max(0.5, startRate / 2);
  } else if (catchCount > 2) {
    effectiveBallRate = startRate;
  }

  // Apply charms & curses
  const charmMult = opts.charmMultiplier ?? 1.0;
  const curseMult = opts.curseMultiplier ?? 1.0;
  effectiveBallRate = effectiveBallRate * charmMult * curseMult;

  // Low catch-rate floor (Snorlax = 25) while speciesCatchCount <= 3 (rogue_controller.c:1035-1040)
  let effectiveCatchRate = opts.baseCatchRate;
  if (catchCount <= 3 && effectiveCatchRate < 25) {
    effectiveCatchRate = 25;
  }

  return { effectiveCatchRate, effectiveBallRate };
}

export function calculateCaptureAttempt(params: CaptureAttemptParams): CaptureAttemptResult {
  const ball = POKEBALL_MULTIPLIERS[params.ballId] ?? POKEBALL_MULTIPLIERS['poke-ball'];
  if (params.ballId === 'master-ball') {
    return {
      caught: true,
      shakes: 3,
      ballNameZh: ball.nameZh,
      effectiveCatchRate: 255,
      effectiveBallRate: 255,
    };
  }

  let startBallRate = ball.rate;
  const turn = Math.max(1, params.turn ?? 1);
  if (params.ballId === 'quick-ball') {
    startBallRate = turn <= 1 ? 4.0 : 1.0;
  } else if (params.ballId === 'dusk-ball') {
    startBallRate = params.isDarkRoom ? 3.0 : 1.5;
  } else if (params.ballId === 'timer-ball') {
    startBallRate = Math.min(4.0, 1.0 + Math.max(0, turn - 1) * 0.35);
  }

  const rawBaseRate = params.baseCatchRate ?? estimateSpeciesBaseCatchRate(params.speciesId);
  const { effectiveCatchRate, effectiveBallRate } = computeRogueModifiedCatchParams({
    startBallRate,
    baseCatchRate: rawBaseRate,
    stage: params.stage,
    speciesCatchCount: params.speciesCatchCount,
    charmMultiplier: params.charmMultiplier,
    curseMultiplier: params.curseMultiplier,
  });

  const statusBonus =
    params.status === 'slp' || params.status === 'frz'
      ? 2.0
      : params.status
        ? 1.5
        : 1.0;

  const hpFactor = Math.max(0.1, (3 * params.maxHp - 2 * params.currentHp) / (3 * params.maxHp));
  const modifiedRate = hpFactor * effectiveCatchRate * effectiveBallRate * statusBonus;
  if (modifiedRate >= 255) {
    return {
      caught: true,
      shakes: 3,
      ballNameZh: ball.nameZh,
      effectiveCatchRate,
      effectiveBallRate,
    };
  }

  const rand = params.rng ?? Math.random;
  const shakeProb = Math.min(0.99, Math.pow(Math.max(0.001, modifiedRate) / 255, 0.25));
  let shakes = 0;
  for (let i = 0; i < 3; i++) {
    if (rand() < shakeProb) {
      shakes++;
    } else {
      return {
        caught: false,
        shakes,
        ballNameZh: ball.nameZh,
        effectiveCatchRate,
        effectiveBallRate,
      };
    }
  }
  return {
    caught: true,
    shakes: 3,
    ballNameZh: ball.nameZh,
    effectiveCatchRate,
    effectiveBallRate,
  };
}
