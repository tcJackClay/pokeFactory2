import fs from 'node:fs';
import {
  SimBattle as Battle,
  DEFAULT_AI_REMOTE_CONFIG,
  RevealedIntelTracker,
  attachRogueBattleHooks,
  buildScrubbedHypotheses,
  chooseEnemyAction,
  runAiDecisionRequest,
  sanitizeAiRemoteConfig,
  type BattleSideId,
} from '../../packages/battle-adapter/src/index.js';
import type { AiRemoteConfig, AiTierId, BattleGimmickId, DifficultyPreset } from '../../packages/shared/src/index.js';
import { runCloneFidelitySuite } from './cloneFidelity.js';
import { chooseGreedyPlayerAction } from './players/greedyPlayer.js';
import { buildPackedTeam, generateArenaMatchups, type ArenaMatchup } from './teams.js';

export type AgentKind = 'legacy' | 'greedy' | 't1' | 't2' | 't3';

function createRng(seedStr: string): () => number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return () => {
    h = (h + 0x6d2b79f5) >>> 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seedTupleFromStr(seedStr: string): [number, number, number, number] {
  const r = createRng(seedStr);
  return [
    Math.floor(r() * 65535) + 1,
    Math.floor(r() * 65535) + 1,
    Math.floor(r() * 65535) + 1,
    Math.floor(r() * 65535) + 1,
  ];
}

function applyDynamaxInArena(battle: Battle, sideId: BattleSideId, choiceStr: string): { choice: string; used: boolean } {
  if (!/\bdynamax\b/i.test(choiceStr)) return { choice: choiceStr, used: false };
  const side = sideId === 'p1' ? battle.p1 : battle.p2;
  const tokens = choiceStr.split(',').map((t) => t.trim());
  let used = false;
  const out = tokens
    .map((tok, slotIdx) => {
      if (!/\bdynamax\b/i.test(tok)) return tok;
      const mon = side.active[slotIdx];
      if (mon && !mon.fainted && !(mon.volatiles as Record<string, unknown> | undefined)?.dynamax) {
        mon.addVolatile('dynamax' as never);
        used = true;
      }
      return tok.replace(/\s+dynamax\b/i, '').trim();
    })
    .join(', ');
  return { choice: out, used };
}

function chooseAgentAction(
  agent: AgentKind,
  battle: Battle,
  sideId: BattleSideId,
  matchup: ArenaMatchup,
  rng: () => number,
  foeIntelTracker: RevealedIntelTracker,
  sideMeta: { dynamaxUsed: boolean; lastSwitchTurn: number },
  aiConfig: AiRemoteConfig = DEFAULT_AI_REMOTE_CONFIG
): { choice: string; ms: number } {
  const t0 = performance.now();
  let choice = 'default';
  const mySide = sideId === 'p1' ? battle.p1 : battle.p2;

  if (agent === 'greedy') {
    choice = chooseGreedyPlayerAction(battle, sideId, rng);
  } else if (agent === 'legacy') {
    const legacyGimmicks = sideMeta.dynamaxUsed
      ? matchup.enabledGimmicks.filter((g) => g !== 'dynamax')
      : matchup.enabledGimmicks;
    choice = chooseEnemyAction(battle, 'BOSS', {
      sideId,
      difficulty: 'BRUTAL',
      stage: matchup.stage,
      isKeyTrainer: true,
      enabledGimmicks: legacyGimmicks as BattleGimmickId[],
      aceSim: mySide.pokemon[mySide.pokemon.length - 1],
      rng,
      hookConfig: { teraEnabled: matchup.enabledGimmicks.includes('tera') },
    });
  } else {
    // T1 / T2 / T3 strictly enforce C2 fair revealed-info + scrubbed set-inference hypotheses!
    const tierId: AiTierId = agent === 't1' ? 'T1' : agent === 't2' ? 'T2' : 'T3';
    const tierParams = aiConfig.tiers[tierId];
    const req = mySide.activeRequest as { forceSwitch?: boolean[] } | undefined;
    const foeSideId: BattleSideId = sideId === 'p1' ? 'p2' : 'p1';
    const revealedByFoeIdx = foeIntelTracker.buildByPokemonIndex(
      battle,
      matchup.stage,
      (_mon, idx) => `${foeSideId}:${idx}`
    );
    const hypCount = tierId === 'T3' ? 2 : tierId === 'T2' ? 2 : 1;
    const built = buildScrubbedHypotheses({
      battle,
      aiSideId: sideId,
      revealedByFoeIdx,
      difficulty: matchup.difficulty,
      setInference: aiConfig.setInference,
      hypothesisCount: hypCount,
    });
    const res = runAiDecisionRequest({
      turn: battle.turn,
      battleSnapStr: built.hypotheses[0]?.battleSnapStr ?? JSON.stringify(battle.toJSON()),
      hypotheses: built.hypotheses,
      kind: 'BOSS',
      battleRole: matchup.role,
      tierId,
      tierParams: req?.forceSwitch ? { ...tierParams, nodeBudget: 8 } : tierParams,
      config: aiConfig,
      sideId,
      stage: matchup.stage,
      difficulty: matchup.difficulty,
      isKeyTrainer: true,
      enabledGimmicks: matchup.enabledGimmicks as BattleGimmickId[],
      dynamaxAvailable: !sideMeta.dynamaxUsed && matchup.enabledGimmicks.includes('dynamax'),
      turnsSinceLastSwitch: battle.turn - sideMeta.lastSwitchTurn,
      aceIndex: mySide.pokemon.length - 1,
      failedMoveIdsBySlot: [],
      hookConfig: { teraEnabled: matchup.enabledGimmicks.includes('tera') },
      seedStr: `${matchup.seed}:${sideId}:${tierId}`,
    });
    choice = res.choice;
  }
  const ms = performance.now() - t0;
  return { choice, ms };
}

interface SingleGameResult {
  winner: 'p1' | 'p2' | 'draw';
  turns: number;
  p1Times: number[];
  p2Times: number[];
}

function runSingleGame(
  matchup: ArenaMatchup,
  p1Agent: AgentKind,
  p2Agent: AgentKind,
  swapped: boolean,
  mirrorTeams: boolean,
  aiConfig: AiRemoteConfig
): SingleGameResult {
  const p1Team = mirrorTeams ? matchup.p1Team : swapped ? matchup.p2Team : matchup.p1Team;
  const p2Team = mirrorTeams ? structuredClone(matchup.p1Team) : swapped ? matchup.p1Team : matchup.p2Team;
  const gameSeed = `${matchup.seed}:${swapped ? 'swap' : 'norm'}`;
  const battle = new Battle({
    formatid: (matchup.doubles ? 'gen9doublescustomgame' : 'gen9customgame') as never,
    seed: seedTupleFromStr(gameSeed) as never,
    p1: { name: 'P1', team: buildPackedTeam(p1Team) as never },
    p2: { name: 'P2', team: buildPackedTeam(p2Team) as never },
  });
  const hookRng = createRng(`hook:${gameSeed}`);
  attachRogueBattleHooks(battle, {
    teraEnabled: matchup.enabledGimmicks.includes('tera'),
    rng: hookRng,
  });
  if ((battle.p1.activeRequest as { teamPreview?: boolean } | undefined)?.teamPreview) {
    battle.makeChoices('default', 'default');
  }

  if (matchup.initialWeather) {
    try {
      battle.field.setWeather(matchup.initialWeather);
    } catch {
      // ignore invalid weather
    }
  }
  if (matchup.initialTerrain) {
    try {
      battle.field.setTerrain(matchup.initialTerrain);
    } catch {
      // ignore invalid terrain
    }
  }

  const p1Rng = createRng(`p1:${gameSeed}`);
  const p2Rng = createRng(`p2:${gameSeed}`);
  const p1Times: number[] = [];
  const p2Times: number[] = [];
  // Track strictly public revelations separately for each side (p1 observes p2; p2 observes p1)
  const intelOfP2 = new RevealedIntelTracker('p2');
  const intelOfP1 = new RevealedIntelTracker('p1');
  let logCursor = 0;

  const consumeArenaLogs = () => {
    const slice = battle.log.slice(logCursor);
    logCursor = battle.log.length;
    const resolveSideIdent = (targetSide: BattleSideId) => (ident: string) => {
      const side = targetSide === 'p1' ? battle.p1 : battle.p2;
      const slotChar = ident[2];
      const slotIdx = slotChar === 'a' ? 0 : slotChar === 'b' ? 1 : 0;
      const sim = side.active[slotIdx];
      if (!sim) return null;
      const monIdx = side.pokemon.indexOf(sim);
      return { uid: `${targetSide}:${monIdx >= 0 ? monIdx : 0}`, speciesId: sim.species.id };
    };
    for (const line of slice) {
      intelOfP1.observeRawLogLine(line, resolveSideIdent('p1'));
      intelOfP2.observeRawLogLine(line, resolveSideIdent('p2'));
    }
  };
  consumeArenaLogs();

  const maxTurns = 120;
  let guardSteps = 0;
  const p1Meta = { dynamaxUsed: false, lastSwitchTurn: -99 };
  const p2Meta = { dynamaxUsed: false, lastSwitchTurn: -99 };

  while (!battle.ended && battle.turn <= maxTurns && guardSteps < 400) {
    guardSteps += 1;
    const req1 = battle.p1.activeRequest as { wait?: boolean; forceSwitch?: boolean[] } | undefined;
    const req2 = battle.p2.activeRequest as { wait?: boolean; forceSwitch?: boolean[] } | undefined;

    let c1 = '';
    let c2 = '';

    if (req1 && !req1.wait) {
      const r1 = chooseAgentAction(p1Agent, battle, 'p1', matchup, p1Rng, intelOfP2, p1Meta, aiConfig);
      c1 = r1.choice;
      p1Times.push(r1.ms);
      if (!req1.forceSwitch && /\bswitch\s+\d+/i.test(c1)) p1Meta.lastSwitchTurn = battle.turn;
    }
    if (req2 && !req2.wait) {
      const r2 = chooseAgentAction(p2Agent, battle, 'p2', matchup, p2Rng, intelOfP1, p2Meta, aiConfig);
      c2 = r2.choice;
      p2Times.push(r2.ms);
      if (!req2.forceSwitch && /\bswitch\s+\d+/i.test(c2)) p2Meta.lastSwitchTurn = battle.turn;
    }

    if (!c1 && !c2) break;

    const dm1 = c1 ? applyDynamaxInArena(battle, 'p1', c1) : { choice: '', used: false };
    const dm2 = c2 ? applyDynamaxInArena(battle, 'p2', c2) : { choice: '', used: false };
    if (dm1.used) p1Meta.dynamaxUsed = true;
    if (dm2.used) p2Meta.dynamaxUsed = true;

    try {
      battle.makeChoices(dm1.choice, dm2.choice);
    } catch {
      try {
        battle.makeChoices(c1 ? 'default' : '', c2 ? 'default' : '');
      } catch {
        break;
      }
    }
    consumeArenaLogs();
  }

  let winner: 'p1' | 'p2' | 'draw' = 'draw';
  if (battle.winner === 'P1') winner = 'p1';
  else if (battle.winner === 'P2') winner = 'p2';
  else {
    const p1Alive = battle.p1.pokemon.filter((p) => !p.fainted).length;
    const p2Alive = battle.p2.pokemon.filter((p) => !p.fainted).length;
    if (p1Alive > p2Alive) winner = 'p1';
    else if (p2Alive > p1Alive) winner = 'p2';
  }

  return { winner, turns: battle.turn, p1Times, p2Times };
}

function percentile(arr: number[], p: number): number {
  if (arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[idx];
}

function parseArgs(argv: string[]) {
  const map: Record<string, string | boolean> = {};
  for (const arg of argv) {
    if (!arg.startsWith('--')) continue;
    const eq = arg.indexOf('=');
    if (eq === -1) map[arg.slice(2)] = true;
    else map[arg.slice(2, eq)] = arg.slice(eq + 1);
  }
  return map;
}

function main() {
  const args = parseArgs(process.argv.slice(2));

  if (args.fidelity) {
    const results = runCloneFidelitySuite();
    let failed = 0;
    for (const r of results) {
      console.log(`[${r.passed ? 'PASS' : 'FAIL'}] ${r.name}: ${r.detail}`);
      if (!r.passed) failed += 1;
    }
    console.log(`\nClone Fidelity: ${results.length - failed}/${results.length} passed`);
    if (failed > 0) process.exit(1);
    if (!args.games) return;
  }

  const totalGames = Math.max(2, Number(args.games ?? 40));
  const pairCount = Math.ceil(totalGames / 2);
  const p1Agent = (String(args.p1 ?? 'legacy') as AgentKind);
  const p2Agent = (String(args.p2 ?? 'legacy') as AgentKind);
  const format = (String(args.format ?? 'mixed') as 'singles' | 'doubles' | 'mixed');
  const seed = String(args.seed ?? 'arena-v1');
  const mirrorTeams = Boolean(args['mirror-teams']);
  let aiConfig: AiRemoteConfig = DEFAULT_AI_REMOTE_CONFIG;
  if (typeof args.config === 'string' && fs.existsSync(args.config)) {
    aiConfig = sanitizeAiRemoteConfig(JSON.parse(fs.readFileSync(args.config, 'utf8')));
  }

  const matchups = generateArenaMatchups({ pairCount, format, seed });

  let aWins = 0;
  let bWins = 0;
  let draws = 0;
  let totalTurns = 0;
  const aTimes: number[] = [];
  const bTimes: number[] = [];
  const tStart = performance.now();

  for (const m of matchups) {
    // Game 1: Agent A on p1 vs Agent B on p2
    const g1 = runSingleGame(m, p1Agent, p2Agent, false, mirrorTeams, aiConfig);
    totalTurns += g1.turns;
    aTimes.push(...g1.p1Times);
    bTimes.push(...g1.p2Times);
    if (g1.winner === 'p1') aWins += 1;
    else if (g1.winner === 'p2') bWins += 1;
    else draws += 1;

    // Game 2 (mirrored teams & swapped sides): Agent B on p1 vs Agent A on p2
    const g2 = runSingleGame(m, p2Agent, p1Agent, false, mirrorTeams, aiConfig);
    totalTurns += g2.turns;
    bTimes.push(...g2.p1Times);
    aTimes.push(...g2.p2Times);
    if (g2.winner === 'p2') aWins += 1;
    else if (g2.winner === 'p1') bWins += 1;
    else draws += 1;
  }

  const played = aWins + bWins + draws;
  const scoreRate = (aWins + 0.5 * draws) / Math.max(1, played);
  const clamped = Math.min(0.999, Math.max(0.001, scoreRate));
  const eloDelta = 400 * Math.log10(clamped / (1 - clamped));
  const avgA = aTimes.reduce((s, v) => s + v, 0) / Math.max(1, aTimes.length);
  const p95A = percentile(aTimes, 95);
  const avgB = bTimes.reduce((s, v) => s + v, 0) / Math.max(1, bTimes.length);
  const p95B = percentile(bTimes, 95);
  const elapsedSec = ((performance.now() - tStart) / 1000).toFixed(1);

  console.log(`\n=== Battle Arena Summary (${played} mirrored games, ${format}, seed=${seed}) ===`);
  console.log(`Agent A (${p1Agent}) vs Agent B (${p2Agent})`);
  console.log(`  Wins: A=${aWins} (${(scoreRate * 100).toFixed(1)}%) | B=${bWins} | Draws=${draws}`);
  console.log(`  Elo Delta (A - B): ${eloDelta >= 0 ? '+' : ''}${eloDelta.toFixed(1)}`);
  console.log(`  Avg Turns: ${(totalTurns / Math.max(1, played)).toFixed(1)} | Elapsed: ${elapsedSec}s`);
  console.log(`  Agent A Decision: avg=${avgA.toFixed(2)}ms, p95=${p95A.toFixed(2)}ms`);
  console.log(`  Agent B Decision: avg=${avgB.toFixed(2)}ms, p95=${p95B.toFixed(2)}ms`);
}

main();
