import fs from 'node:fs';
import path from 'node:path';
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
import type { AiEvalWeights, AiRemoteConfig, BattleGimmickId } from '../../packages/shared/src/index.js';
import { buildPackedTeam, generateArenaMatchups, type ArenaMatchup } from './teams.js';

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

function seedTuple(seedStr: string): [number, number, number, number] {
  const r = createRng(seedStr);
  return [
    Math.floor(r() * 65535) + 1,
    Math.floor(r() * 65535) + 1,
    Math.floor(r() * 65535) + 1,
    Math.floor(r() * 65535) + 1,
  ];
}

function evaluateCandidateWeights(
  weights: AiEvalWeights,
  matchups: ArenaMatchup[],
  baselineConfig: AiRemoteConfig
): { winRate: number; wins: number; total: number; avgHpDiff: number } {
  const cfg = sanitizeAiRemoteConfig({
    ...baselineConfig,
    evalWeights: weights,
    tiers: {
      ...baselineConfig.tiers,
      // Fast deterministic evaluation budget during coordinate tuning
      T3: { ...baselineConfig.tiers.T3, nodeBudget: 64, temperature: 0.05 },
    },
  });

  let wins = 0;
  let total = 0;
  let hpDiffSum = 0;

  for (const m of matchups) {
    for (const swapped of [false, true]) {
      const p1Team = m.p1Team;
      const p2Team = structuredClone(m.p1Team);
      const t3Side: BattleSideId = swapped ? 'p2' : 'p1';
      const oppSide: BattleSideId = swapped ? 'p1' : 'p2';
      const battle = new Battle({
        formatid: (m.doubles ? 'gen9doublescustomgame' : 'gen9customgame') as never,
        seed: seedTuple(`${m.seed}:tune:${swapped}`) as never,
        p1: { name: 'P1', team: buildPackedTeam(p1Team) as never },
        p2: { name: 'P2', team: buildPackedTeam(p2Team) as never },
      });
      attachRogueBattleHooks(battle, {
        teraEnabled: m.enabledGimmicks.includes('tera'),
        rng: createRng(`hook:${m.seed}:${swapped}`),
      });
      if ((battle.p1.activeRequest as { teamPreview?: boolean } | undefined)?.teamPreview) {
        battle.makeChoices('default', 'default');
      }

      const intelOpp = new RevealedIntelTracker(oppSide);
      const rOpp = createRng(`opp:${m.seed}:${swapped}`);
      let logPos = 0;
      const meta = { p1: { dm: false, sw: -99 }, p2: { dm: false, sw: -99 } };

      let guard = 0;
      while (!battle.ended && battle.turn <= 80 && guard < 240) {
        guard += 1;
        const req1 = battle.p1.activeRequest as { wait?: boolean; forceSwitch?: boolean[] } | undefined;
        const req2 = battle.p2.activeRequest as { wait?: boolean; forceSwitch?: boolean[] } | undefined;
        let c1 = '';
        let c2 = '';

        for (const sid of ['p1', 'p2'] as const) {
          const req = sid === 'p1' ? req1 : req2;
          if (!req || req.wait) continue;
          let ch = '';
          if (sid === t3Side) {
            const rev = intelOpp.buildByPokemonIndex(battle, m.stage, (_mon, idx) => `${oppSide}:${idx}`);
            const built = buildScrubbedHypotheses({
              battle,
              aiSideId: sid,
              revealedByFoeIdx: rev,
              difficulty: m.difficulty,
              setInference: cfg.setInference,
              hypothesisCount: 2,
            });
            const res = runAiDecisionRequest({
              turn: battle.turn,
              battleSnapStr: built.hypotheses[0].battleSnapStr,
              hypotheses: built.hypotheses,
              kind: 'BOSS',
              battleRole: m.role,
              tierId: 'T3',
              tierParams: req.forceSwitch ? { ...cfg.tiers.T3, nodeBudget: 8 } : cfg.tiers.T3,
              config: cfg,
              sideId: sid,
              stage: m.stage,
              difficulty: m.difficulty,
              isKeyTrainer: true,
              enabledGimmicks: m.enabledGimmicks as BattleGimmickId[],
              dynamaxAvailable: !meta[sid].dm && m.enabledGimmicks.includes('dynamax'),
              turnsSinceLastSwitch: battle.turn - meta[sid].sw,
              aceIndex: (sid === 'p1' ? battle.p1 : battle.p2).pokemon.length - 1,
              failedMoveIdsBySlot: [],
              hookConfig: { teraEnabled: m.enabledGimmicks.includes('tera') },
              seedStr: `${m.seed}:${sid}:tune`,
            });
            ch = res.choice;
            if (!req.forceSwitch && /\bswitch\s+\d+/i.test(ch)) meta[sid].sw = battle.turn;
          } else {
            const gims = meta[sid].dm ? m.enabledGimmicks.filter((g) => g !== 'dynamax') : m.enabledGimmicks;
            const sObj = sid === 'p1' ? battle.p1 : battle.p2;
            ch = chooseEnemyAction(battle, 'BOSS', {
              sideId: sid,
              difficulty: 'BRUTAL',
              stage: m.stage,
              isKeyTrainer: true,
              enabledGimmicks: gims as BattleGimmickId[],
              aceSim: sObj.pokemon[sObj.pokemon.length - 1],
              rng: rOpp,
            });
            if (!req.forceSwitch && /\bswitch\s+\d+/i.test(ch)) meta[sid].sw = battle.turn;
          }
          if (sid === 'p1') c1 = ch;
          else c2 = ch;
        }

        for (const [sid, ch] of [['p1', c1], ['p2', c2]] as const) {
          if (/\bdynamax\b/i.test(ch)) {
            const side = sid === 'p1' ? battle.p1 : battle.p2;
            const tokens = ch.split(',').map((t) => t.trim());
            tokens.forEach((tok, idx) => {
              if (/\bdynamax\b/i.test(tok)) {
                const mon = side.active[idx];
                if (mon && !mon.fainted && !(mon.volatiles as Record<string, unknown> | undefined)?.dynamax) {
                  mon.addVolatile('dynamax' as never);
                  meta[sid].dm = true;
                }
              }
            });
          }
        }
        try {
          battle.makeChoices(c1.replace(/\s+dynamax\b/gi, ''), c2.replace(/\s+dynamax\b/gi, ''));
        } catch {
          try {
            battle.makeChoices(c1 ? 'default' : '', c2 ? 'default' : '');
          } catch {
            break;
          }
        }
        const slice = battle.log.slice(logPos);
        logPos = battle.log.length;
        for (const line of slice) {
          intelOpp.observeRawLogLine(line, (ident) => {
            const side = oppSide === 'p1' ? battle.p1 : battle.p2;
            const idx = ident[2] === 'b' ? 1 : 0;
            const mon = side.active[idx];
            return mon ? { uid: `${oppSide}:${side.pokemon.indexOf(mon)}`, speciesId: mon.species.id } : null;
          });
        }
      }

      total += 1;
      const mySide = t3Side === 'p1' ? battle.p1 : battle.p2;
      const foeSide = oppSide === 'p1' ? battle.p1 : battle.p2;
      const myHp = mySide.pokemon.reduce((s, p) => s + (p.fainted ? 0 : p.hp / Math.max(1, p.maxhp)), 0);
      const foeHp = foeSide.pokemon.reduce((s, p) => s + (p.fainted ? 0 : p.hp / Math.max(1, p.maxhp)), 0);
      hpDiffSum += myHp - foeHp;

      const winnerSide = battle.winner === 'P1' ? 'p1' : battle.winner === 'P2' ? 'p2' : 'draw';
      if (winnerSide === t3Side) wins += 1;
      else if (winnerSide === 'draw' && myHp > foeHp) wins += 0.5;
    }
  }

  return {
    winRate: wins / Math.max(1, total),
    wins,
    total,
    avgHpDiff: hpDiffSum / Math.max(1, total),
  };
}

function main() {
  const argv = process.argv.slice(2);
  const getArg = (name: string, def: string) => {
    const f = argv.find((a) => a.startsWith(`--${name}=`));
    return f ? f.slice(name.length + 3) : def;
  };
  const pairs = Math.max(4, Number(getArg('pairs', '8')));
  const rounds = Math.max(1, Number(getArg('rounds', '2')));
  const seed = getArg('seed', 'tune-v2');
  const outPath = getArg('out', '');

  const matchups = generateArenaMatchups({
    pairCount: pairs,
    format: 'mixed',
    seed,
  });

  let bestWeights: AiEvalWeights = { ...DEFAULT_AI_REMOTE_CONFIG.evalWeights };
  let bestScore = evaluateCandidateWeights(bestWeights, matchups, DEFAULT_AI_REMOTE_CONFIG);
  console.log(
    `[Baseline] winRate=${(bestScore.winRate * 100).toFixed(1)}% (${bestScore.wins}/${bestScore.total}) avgHpDiff=${bestScore.avgHpDiff.toFixed(2)}`
  );

  const tunableKeys: Array<{ key: keyof AiEvalWeights; step: number; min: number; max: number }> = [
    { key: 'alive', step: 0.14, min: 0.05, max: 0.8 },
    { key: 'matchup', step: 0.18, min: 0.15, max: 1.5 },
    { key: 'boost', step: 0.14, min: 0.1, max: 1.0 },
    { key: 'gimmick', step: 0.15, min: 0.1, max: 1.0 },
    { key: 'hazard', step: 0.14, min: 0.08, max: 0.9 },
    { key: 'speed', step: 0.14, min: 0.1, max: 1.0 },
  ];

  for (let r = 0; r < rounds; r++) {
    const scale = Math.pow(0.7, r);
    console.log(`\n--- Tuning Round ${r + 1}/${rounds} (stepScale=${scale.toFixed(2)}) ---`);
    for (const dim of tunableKeys) {
      for (const dir of [+1, -1]) {
        const nextVal = Math.max(
          dim.min,
          Math.min(dim.max, Math.round((bestWeights[dim.key] + dir * dim.step * scale) * 100) / 100)
        );
        if (nextVal === bestWeights[dim.key]) continue;
        const trial: AiEvalWeights = { ...bestWeights, [dim.key]: nextVal };
        const res = evaluateCandidateWeights(trial, matchups, DEFAULT_AI_REMOTE_CONFIG);
        const compositeNew = res.winRate * 100 + res.avgHpDiff * 4;
        const compositeBest = bestScore.winRate * 100 + bestScore.avgHpDiff * 4;
        const improved = compositeNew > compositeBest + 0.25;
        console.log(
          `  ${dim.key}=${nextVal.toFixed(2)} -> winRate=${(res.winRate * 100).toFixed(1)}% avgHpDiff=${res.avgHpDiff.toFixed(2)} ${improved ? '[ACCEPT]' : ''}`
        );
        if (improved) {
          bestWeights = trial;
          bestScore = res;
        }
      }
    }
  }

  console.log('\n=== Tuned Weights Result ===');
  console.log(JSON.stringify(bestWeights, null, 2));
  console.log(`Final: winRate=${(bestScore.winRate * 100).toFixed(1)}% (${bestScore.wins}/${bestScore.total}) avgHpDiff=${bestScore.avgHpDiff.toFixed(2)}`);

  if (outPath) {
    const full = path.resolve(process.cwd(), outPath);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(
      full,
      JSON.stringify({ ...DEFAULT_AI_REMOTE_CONFIG, evalWeights: bestWeights }, null, 2),
      'utf8'
    );
    console.log(`Saved tuned config to ${full}`);
  }
}

main();
