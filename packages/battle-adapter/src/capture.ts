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
  baseCatchRate?: number; // 3..255, default 120
  charmMultiplier?: number;
}

export interface CaptureAttemptResult {
  caught: boolean;
  shakes: number; // 0..3
  ballNameZh: string;
}

export function calculateCaptureAttempt(params: CaptureAttemptParams): CaptureAttemptResult {
  const ball = POKEBALL_MULTIPLIERS[params.ballId] ?? POKEBALL_MULTIPLIERS['poke-ball'];
  if (params.ballId === 'master-ball') {
    return { caught: true, shakes: 3, ballNameZh: ball.nameZh };
  }

  let effectiveBallRate = ball.rate;
  const turn = Math.max(1, params.turn ?? 1);
  if (params.ballId === 'quick-ball') {
    effectiveBallRate = turn <= 1 ? 4.0 : 1.0;
  } else if (params.ballId === 'dusk-ball') {
    effectiveBallRate = params.isDarkRoom ? 3.0 : 1.5;
  } else if (params.ballId === 'timer-ball') {
    effectiveBallRate = Math.min(4.0, 1.0 + Math.max(0, turn - 1) * 0.35);
  }

  const baseRate = params.baseCatchRate ?? 120;
  const statusBonus =
    params.status === 'slp' || params.status === 'frz'
      ? 2.0
      : params.status
        ? 1.5
        : 1.0;

  const hpFactor = Math.max(0.1, (3 * params.maxHp - 2 * params.currentHp) / (3 * params.maxHp));
  const charmMult = params.charmMultiplier ?? 1.0;

  const modifiedRate = hpFactor * baseRate * effectiveBallRate * statusBonus * charmMult;
  if (modifiedRate >= 255) {
    return { caught: true, shakes: 3, ballNameZh: ball.nameZh };
  }

  const shakeProb = Math.min(0.99, Math.pow(modifiedRate / 255, 0.25));
  let shakes = 0;
  for (let i = 0; i < 3; i++) {
    if (Math.random() < shakeProb) {
      shakes++;
    } else {
      return { caught: false, shakes, ballNameZh: ball.nameZh };
    }
  }
  return { caught: true, shakes: 3, ballNameZh: ball.nameZh };
}
