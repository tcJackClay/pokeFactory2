import type { Battle } from '@pkmn/sim';
import type { AiEvalWeights, BattleGimmickId } from '@rogue/shared';
import type { BattleSideId } from '../ai.js';
import type { RogueBattleHookConfig } from '../battleHooks.js';
import { evaluateBattleState } from './evaluate.js';
import { solvePayoffMatrix } from './matrixSolver.js';
import { predictOpponentActions, type HabitProbabilities } from './opponentModel.js';

export interface EndgameStepCallbacks {
  generateTopAiChoices: (battle: Battle, maxCount: number) => Array<{ choice: string; accuracy: number }>;
  simulateOneTurn: (
    snapStr: string,
    aiChoice: string,
    oppChoice: string,
    aiAcc: number,
    baseVal: number,
    seedTuple: [number, number, number, number],
    deterministicRoll: boolean
  ) => { clone: Battle; value: number } | null;
}

/**
 * M6 Endgame Deepener (2–3 ply):
 * Invoked when total living Pokémon across both sides <= 4 and remaining `nodeBudget` allows.
 * Expands top AI choices × top Opponent choices recursively so 1v1, 1v2, and 2v2 endgames
 * time Protect, Recover, Priority, Tera, and sacrifices accurately.
 */
export function evaluateEndgameDepth(opts: {
  battle: Battle;
  depth: number;
  aiSideId: BattleSideId;
  weights: AiEvalWeights;
  aceIndex?: number;
  playerUsedHeal?: boolean;
  aiDynamaxAvailable?: boolean;
  habits: HabitProbabilities;
  enabledGimmicks: BattleGimmickId[];
  hookConfig: Omit<RogueBattleHookConfig, 'teraMap' | 'onLog' | 'rng'>;
  budgetRef: { remaining: number };
  callbacks: EndgameStepCallbacks;
  rng: () => number;
  /** Wall-clock guard shared with runMatrixSearchDecision so 2-3 ply search never breaches hardTimeoutMs. */
  isTimeExpired?: () => boolean;
}): number {
  const {
    battle,
    depth,
    aiSideId,
    weights,
    aceIndex,
    playerUsedHeal,
    aiDynamaxAvailable,
    habits,
    budgetRef,
    callbacks,
    rng,
    isTimeExpired,
  } = opts;
  if (battle.ended || depth <= 0 || budgetRef.remaining <= 1 || isTimeExpired?.()) {
    return evaluateBattleState(battle, { aiSideId, weights, aceIndex, playerUsedHeal, aiDynamaxAvailable });
  }

  let snapStr = '';
  try {
    snapStr = JSON.stringify(battle.toJSON());
  } catch {
    return evaluateBattleState(battle, { aiSideId, weights, aceIndex, playerUsedHeal, aiDynamaxAvailable });
  }

  const baseVal = evaluateBattleState(battle, { aiSideId, weights, aceIndex, playerUsedHeal, aiDynamaxAvailable });
  const aiCands = callbacks.generateTopAiChoices(battle, 2);
  const oppCands = predictOpponentActions({
    battle,
    aiSideId,
    oppK: 2,
    habits,
  });

  if (aiCands.length === 0 || oppCands.length === 0) {
    return baseVal;
  }

  const payoff: number[][] = [];
  for (let i = 0; i < aiCands.length; i++) {
    const row: number[] = [];
    for (let j = 0; j < oppCands.length; j++) {
      if (budgetRef.remaining <= 0 || isTimeExpired?.()) {
        row.push(baseVal);
        continue;
      }
      budgetRef.remaining -= 1;
      const sim = callbacks.simulateOneTurn(
        snapStr,
        aiCands[i].choice,
        oppCands[j].choice,
        aiCands[i].accuracy,
        baseVal,
        [10 + depth * 7 + i, 20 + j, 30, 40],
        true
      );
      if (!sim) {
        row.push(baseVal);
        continue;
      }
      if (sim.clone.ended || depth <= 1 || budgetRef.remaining < 4 || isTimeExpired?.()) {
        row.push(sim.value);
      } else {
        const usedDmaxStep = /\bdynamax\b/i.test(aiCands[i].choice);
        const deepVal = evaluateEndgameDepth({
          ...opts,
          battle: sim.clone,
          depth: depth - 1,
          aiDynamaxAvailable: Boolean(aiDynamaxAvailable) && !usedDmaxStep,
        });
        // Discount slightly by 0.96 per ply so faster wins are strictly preferred
        row.push(deepVal * 0.96 + sim.value * 0.04);
      }
    }
    payoff.push(row);
  }

  const solved = solvePayoffMatrix({
    payoff,
    oppProbs: oppCands.map((o) => o.prob),
    temperature: 0.05,
    rng,
    iterations: 80,
  });

  return solved.expectedValue;
}
