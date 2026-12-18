import { Dex } from '@pkmn/dex';
import type { PokeballId } from '@rogue/shared';

export const POKEBALL_MULTIPLIERS: Record<PokeballId, { nameZh: string; rate: number }> = {
  'poke-ball': { nameZh: '精灵球', rate: 1.0 },
  'great-ball': { nameZh: '超级球', rate: 1.5 },
  'ultra-ball': { nameZh: '高级球', rate: 2.0 },
  'master-ball': { nameZh: '大师球', rate: 255.0 },
  'net-ball': { nameZh: '捕网球', rate: 3.0 },
  'dive-ball': { nameZh: '潜水球', rate: 3.5 },
  'nest-ball': { nameZh: '巢穴球', rate: 3.0 },
  'repeat-ball': { nameZh: '重复球', rate: 3.0 },
  'luxury-ball': { nameZh: '豪华球', rate: 1.0 },
  'heal-ball': { nameZh: '治愈球', rate: 1.0 },
  'quick-ball': { nameZh: '先机球', rate: 4.0 },
  'dusk-ball': { nameZh: '黑暗球', rate: 3.0 },
  'timer-ball': { nameZh: '计时球', rate: 4.0 },
  'beast-ball': { nameZh: '究极球', rate: 3.5 },
};

export interface CaptureAttemptParams {
  ballId: PokeballId;
  currentHp: number;
  maxHp: number;
  status: string;
  turn?: number;
  isDarkRoom?: boolean;
  isRoamer?: boolean;
  targetLevel?: number;
  alreadyCaughtInDex?: boolean;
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
 * Balanced Rogue catch rate tier multiplier & repeat-catch decay:
 * - Stage 0..1 (Gyms 1–2): 4×
 * - Stage 2 (Gym 3): 3×
 * - Stage 3 (Gym 4): 2×
 * - Stage 4..7 (Gyms 5–8): 1.5×
 * - Stage >= 8 (Elite 4 / Champion): 1×
 * - Repeat catch decay: >4 catches -> max(0.5, start/2), >2 catches -> start
 * - Min catch rate floor while speciesCatchCount <= 3:
 *   Legendaries (base <= 15) -> max(12, base); Non-legendaries -> max(25, base)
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
    tierMult = 4;
  } else if (stage === 2) {
    tierMult = 3;
  } else if (stage <= 3) {
    tierMult = 2;
  } else if (stage <= 7) {
    tierMult = 1.5;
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

  // Balanced catch-rate floor while speciesCatchCount <= 3 (Legendaries floor at 12, regular rare species at 25)
  let effectiveCatchRate = opts.baseCatchRate;
  if (catchCount <= 3) {
    if (effectiveCatchRate <= 15) {
      effectiveCatchRate = Math.max(12, effectiveCatchRate);
    } else if (effectiveCatchRate < 25) {
      effectiveCatchRate = 25;
    }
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

  const sp = params.speciesId ? Dex.species.get(params.speciesId) : null;
  const types: readonly string[] = sp?.exists ? sp.types : [];
  const turn = Math.max(1, params.turn ?? 1);
  let startBallRate = ball.rate;

  switch (params.ballId) {
    case 'quick-ball':
      // Authentic GBA (rogue_controller.c:963): Quick Ball gets no bonus on roamers
      startBallRate = turn <= 1 && !params.isRoamer ? 4.0 : 1.0;
      break;
    case 'dusk-ball':
      // Authentic GBA: 3.0× in dark/cave/den rooms, 1.0× outside
      startBallRate = params.isDarkRoom ? 3.0 : 1.0;
      break;
    case 'timer-ball':
      // Authentic GBA (battle_script_commands.c:10113): min(4.0, (turn + 10) / 10)
      startBallRate = Math.min(4.0, (turn + 10) / 10);
      break;
    case 'net-ball':
      startBallRate = types.includes('Water') || types.includes('Bug') ? 3.0 : 1.0;
      break;
    case 'dive-ball':
      startBallRate = types.includes('Water') ? 3.5 : 1.0;
      break;
    case 'nest-ball': {
      const lvl = Math.max(1, params.targetLevel ?? 20);
      startBallRate = Math.max(1.0, (41 - lvl) / 10);
      break;
    }
    case 'repeat-ball':
      startBallRate = params.alreadyCaughtInDex || (params.speciesCatchCount ?? 0) > 0 ? 3.0 : 1.0;
      break;
    case 'beast-ball': {
      const isUltraOrLegend = Boolean(
        sp?.exists &&
          (sp.tags?.includes('Ultra Beast') ||
            sp.tags?.includes('Restricted Legendary') ||
            sp.tags?.includes('Sub-Legendary') ||
            sp.tags?.includes('Mythical'))
      );
      startBallRate = isUltraOrLegend ? 3.5 : 0.5;
      break;
    }
    default:
      startBallRate = ball.rate;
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
  // Authentic GBA/Gen 3-9 capture uses 4 independent shake checks (BALL_3_SHAKES_SUCCESS == 4)
  for (let i = 0; i < 4; i++) {
    if (rand() < shakeProb) {
      shakes++;
    } else {
      return {
        caught: false,
        shakes: Math.min(3, shakes),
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
