export interface MatrixSolveResult {
  chosenIndex: number;
  mixedStrategy: number[];
  actionScores: number[];
  nashStrategy: number[];
  expectedValue: number;
}

/**
 * M6 Simultaneous-Move Matrix Game Solver:
 * Runs 200-iteration Regret Matching to compute an approximate Nash equilibrium
 * and blends it with Opponent-Prior Expected Value + minimax floor, then applies
 * temperature-controlled softmax sampling so BRUTAL/T3 is razor-sharp yet non-exploitable.
 */
export function solvePayoffMatrix(opts: {
  /** payoff[i][j] = utility for AI choice i vs Opponent choice j */
  payoff: number[][];
  /** Opponent action prior probabilities (length N, sum = 1) */
  oppProbs: number[];
  /** Softmax temperature: lower = sharper optimal play (T3 ~ 0.1, T2 ~ 0.3, T1 ~ 0.6) */
  temperature: number;
  rng: () => number;
  iterations?: number;
}): MatrixSolveResult {
  const M = opts.payoff.length;
  if (M === 0) {
    return { chosenIndex: 0, mixedStrategy: [], actionScores: [], nashStrategy: [], expectedValue: 0 };
  }
  const N = opts.payoff[0]?.length ?? 0;
  if (M === 1 || N === 0) {
    const ev = N > 0 ? opts.payoff[0].reduce((s, v, j) => s + v * (opts.oppProbs[j] ?? 1 / N), 0) : 0;
    return {
      chosenIndex: 0,
      mixedStrategy: [1],
      actionScores: [ev],
      nashStrategy: [1],
      expectedValue: ev,
    };
  }

  // 1. 200-iteration Regret Matching for zero-sum Nash equilibrium
  const iters = opts.iterations ?? 200;
  const regP = new Float64Array(M);
  const regQ = new Float64Array(N);
  const sumP = new Float64Array(M);
  const sumQ = new Float64Array(N);
  const curP = new Float64Array(M);
  const curQ = new Float64Array(N);

  for (let it = 0; it < iters; it++) {
    let posP = 0;
    for (let i = 0; i < M; i++) posP += regP[i] > 0 ? regP[i] : 0;
    for (let i = 0; i < M; i++) {
      curP[i] = posP > 0 ? (regP[i] > 0 ? regP[i] / posP : 0) : 1 / M;
      sumP[i] += curP[i];
    }

    let posQ = 0;
    for (let j = 0; j < N; j++) posQ += regQ[j] > 0 ? regQ[j] : 0;
    for (let j = 0; j < N; j++) {
      curQ[j] = posQ > 0 ? (regQ[j] > 0 ? regQ[j] / posQ : 0) : 1 / N;
      sumQ[j] += curQ[j];
    }

    let expectedVal = 0;
    const rowVals = new Float64Array(M);
    for (let i = 0; i < M; i++) {
      let rv = 0;
      const row = opts.payoff[i];
      for (let j = 0; j < N; j++) rv += row[j] * curQ[j];
      rowVals[i] = rv;
      expectedVal += curP[i] * rv;
    }

    for (let i = 0; i < M; i++) {
      regP[i] += rowVals[i] - expectedVal;
    }

    for (let j = 0; j < N; j++) {
      let colVal = 0;
      for (let i = 0; i < M; i++) colVal += curP[i] * opts.payoff[i][j];
      // Opponent minimizes AI payoff
      regQ[j] += expectedVal - colVal;
    }
  }

  const nashStrategy: number[] = new Array(M);
  let sumPAll = 0;
  for (let i = 0; i < M; i++) sumPAll += sumP[i];
  for (let i = 0; i < M; i++) {
    nashStrategy[i] = sumPAll > 0 ? sumP[i] / sumPAll : 1 / M;
  }

  // Compute converged time-average Nash column strategy, Opponent-Prior EV, and minimax floor
  const actionScores: number[] = new Array(M);
  const qNash = new Float64Array(N);
  let sumQAll = 0;
  for (let j = 0; j < N; j++) sumQAll += sumQ[j];
  for (let j = 0; j < N; j++) {
    qNash[j] = sumQAll > 0 ? sumQ[j] / sumQAll : opts.oppProbs[j] ?? 1 / N;
  }

  let bestScore = -Infinity;
  for (let i = 0; i < M; i++) {
    const row = opts.payoff[i];
    let ev = 0;
    let nashVal = 0;
    let floor = Infinity;
    for (let j = 0; j < N; j++) {
      const v = row[j];
      ev += v * (opts.oppProbs[j] ?? 1 / N);
      nashVal += v * qNash[j];
      if (v < floor) floor = v;
    }
    // Hybrid exploitative + minimax-safe score
    const blended = 0.62 * ev + 0.28 * nashVal + 0.10 * floor;
    actionScores[i] = blended;
    if (blended > bestScore) bestScore = blended;
  }

  // Softmax sampling with temperature (sharp on T3, softer on T1/T2)
  const temp = Math.max(0.02, opts.temperature);
  const rawW = new Array<number>(M);
  let wSum = 0;
  for (let i = 0; i < M; i++) {
    const diff = actionScores[i] - bestScore;
    // Hard-prune actions far worse than optimal so T3 never blunders
    if (temp <= 0.15 && diff < -0.35) {
      rawW[i] = 0;
      continue;
    }
    const w = Math.exp(Math.max(-30, diff / temp));
    rawW[i] = w;
    wSum += w;
  }

  const mixedStrategy = rawW.map((w) => (wSum > 0 ? w / wSum : 1 / M));
  // Small Nash mixing bonus on near-tied choices at sharp temperatures
  if (temp <= 0.2) {
    let mSum = 0;
    for (let i = 0; i < M; i++) {
      if (actionScores[i] >= bestScore - 0.12) {
        mixedStrategy[i] = 0.75 * mixedStrategy[i] + 0.25 * nashStrategy[i];
      }
      mSum += mixedStrategy[i];
    }
    if (mSum > 0) {
      for (let i = 0; i < M; i++) mixedStrategy[i] /= mSum;
    }
  }

  const roll = opts.rng();
  let acc = 0;
  let chosenIndex = 0;
  for (let i = 0; i < M; i++) {
    acc += mixedStrategy[i];
    if (roll <= acc) {
      chosenIndex = i;
      break;
    }
    chosenIndex = i;
  }

  return {
    chosenIndex,
    mixedStrategy,
    actionScores,
    nashStrategy,
    expectedValue: actionScores[chosenIndex],
  };
}
