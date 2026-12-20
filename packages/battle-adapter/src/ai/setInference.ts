import { Dex } from '@pkmn/dex';
import { getSpeciesCompetitiveSets, type CompactCompetitiveSet } from '@rogue/assets/competitive-sets';
import { getSpeciesLevelUpLearnset } from '@rogue/assets/learnsets';
import type { AiSetInferenceConfig, RevealedMonIntelSnapshot } from '@rogue/shared';

export interface InferredMonHypothesis {
  weight: number;
  moves: string[];
  ability: string;
  item: string;
  nature: string;
  teraType?: string;
}

const DEFAULT_TM_STAPLES_BY_TYPE: Record<string, string[]> = {
  Normal: ['bodyslam', 'facade', 'protect', 'substitute'],
  Fire: ['flamethrower', 'fireblast', 'willowisp', 'overheat'],
  Water: ['surf', 'icebeam', 'scald', 'hydropump'],
  Grass: ['energyball', 'gigadrain', 'leafstorm', 'protect'],
  Electric: ['thunderbolt', 'voltswitch', 'thunderwave', 'discharge'],
  Ice: ['icebeam', 'blizzard', 'freezedry', 'protect'],
  Fighting: ['closecombat', 'brickbreak', 'aurasphere', 'drainpunch'],
  Poison: ['sludgebomb', 'toxic', 'poisonjab', 'venoshock'],
  Ground: ['earthquake', 'earthpower', 'stealthrock', 'rockslide'],
  Flying: ['airslash', 'bravebird', 'roost', 'uturn'],
  Psychic: ['psychic', 'psyshock', 'calmmind', 'shadowball'],
  Bug: ['uturn', 'bugbuzz', 'xscissor', 'leechlife'],
  Rock: ['rockslide', 'stoneedge', 'stealthrock', 'earthquake'],
  Ghost: ['shadowball', 'hex', 'willowisp', 'calmmind'],
  Dragon: ['dragonclaw', 'dracometeor', 'dragonpulse', 'outrage'],
  Dark: ['darkpulse', 'crunch', 'knockoff', 'suckerpunch'],
  Steel: ['flashcannon', 'ironhead', 'stealthrock', 'protect'],
  Fairy: ['moonblast', 'dazzlinggleam', 'playrough', 'calmmind'],
};

function cleanId(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function getDefaultLegalAbility(speciesId: string): string {
  const sp = Dex.species.get(speciesId);
  if (!sp.exists) return 'Pressure';
  return sp.abilities['0'] || sp.abilities['1'] || sp.abilities['H'] || 'Pressure';
}

const JUNK_LOW_TIER_MOVES = new Set([
  'tackle', 'scratch', 'pound', 'growl', 'tailwhip', 'leer', 'sandattack', 'stringshot',
  'harden', 'withdraw', 'defensecurl', 'splash', 'bite', 'slash', 'furyattack', 'furyswipes',
  'doublekick', 'quickattack', 'peck', 'gust', 'ember', 'watergun', 'vinewhip', 'thundershock',
  'confusion', 'dig', 'dive', 'bounce', 'fly', 'skullbash', 'takeDown', 'takedown', 'slam',
  'hyperfang', 'headbutt', 'stomp', 'metalclaw', 'dragonbreath', 'twister', 'mudslap',
]);

function scoreLearnsetMoveCombatUtility(moveId: string, speciesTypes: readonly string[], level: number): number {
  const mv = Dex.moves.get(moveId);
  if (!mv.exists) return 0;
  if (mv.category === 'Status') {
    const highUtilStatus = new Set([
      'swordsdance', 'dragondance', 'nastyplot', 'calmmind', 'quiverdance', 'shellsmash',
      'bulkup', 'coil', 'shiftgear', 'roost', 'recover', 'slackoff', 'softboiled', 'moonlight',
      'synthesis', 'morningsun', 'protect', 'stealthrock', 'spikes', 'toxicspikes', 'stickyweb',
      'willowisp', 'thunderwave', 'toxic', 'spore', 'sleeppowder', 'hypnosis', 'yawn',
      'taunt', 'encore', 'defog', 'substitute', 'trickroom', 'tailwind', 'auroraveil',
      'reflect', 'lightscreen', 'partingshot', 'batonpass', 'haze',
    ]);
    return highUtilStatus.has(mv.id) ? 1.15 : 0.25;
  }
  const bp = mv.basePower || 40;
  const stab = speciesTypes.includes(mv.type) ? 1.35 : 1.0;
  const junkMult = level >= 35 && JUNK_LOW_TIER_MOVES.has(mv.id) ? 0.35 : 1.0;
  const prioBonus = mv.priority > 0 ? 0.25 : 0;
  return ((bp / 85) * stab + prioBonus) * junkMult;
}

function getLevelUpCandidateMoves(speciesId: string, level: number): Array<{ id: string; recencyWeight: number }> {
  const sp = Dex.species.get(speciesId);
  const spTypes = sp.exists ? sp.types : ['Normal'];
  const direct = getSpeciesLevelUpLearnset(speciesId);
  const baseLearnset =
    direct.length > 0
      ? direct
      : sp.exists && sp.baseSpecies
        ? getSpeciesLevelUpLearnset(sp.baseSpecies)
        : [];
  const learned: string[] = [];
  for (const [lvl, mv] of baseLearnset) {
    if (lvl <= level) {
      const id = cleanId(mv);
      const dexMv = Dex.moves.get(id);
      if (dexMv.exists) {
        const prevIdx = learned.indexOf(id);
        if (prevIdx !== -1) learned.splice(prevIdx, 1);
        learned.push(id);
      }
    }
  }
  // Keep up to the 10 most recently learned moves, weighted by BOTH recency AND real combat power
  const recent = learned.slice(-10).reverse();
  return recent
    .map((id, idx) => {
      const recency = idx < 4 ? 1.0 - idx * 0.1 : 0.52 - (idx - 4) * 0.05;
      const combat = scoreLearnsetMoveCombatUtility(id, spTypes, level);
      return { id, recencyWeight: recency * (0.45 + 0.55 * combat) };
    })
    .sort((a, b) => b.recencyWeight - a.recencyWeight);
}

function scoreCompetitiveSetCompatibility(
  set: CompactCompetitiveSet,
  revealedMoves: Set<string>,
  revealedAbility?: string,
  revealedItem?: string | null
): number {
  let score = 1.0;
  if (revealedMoves.size > 0) {
    let matches = 0;
    for (const m of set.m) {
      if (revealedMoves.has(cleanId(m))) matches += 1;
    }
    score *= 0.25 + matches * 1.5;
  }
  if (revealedAbility && set.a) {
    score *= cleanId(set.a) === cleanId(revealedAbility) ? 2.0 : 0.4;
  }
  if (revealedItem && set.i) {
    score *= cleanId(set.i) === cleanId(revealedItem) ? 2.0 : 0.5;
  }
  return score;
}

/**
 * Pure 3-source weighted set inference (C2 fair information model):
 * Uses ONLY public speciesId, level, format (singles/doubles), and revealed opponent info.
 * Never reads unrevealed moves, items, abilities, IVs, EVs, or nature.
 */
export function inferMonHypotheses(opts: {
  speciesId: string;
  level: number;
  doubles: boolean;
  revealed?: RevealedMonIntelSnapshot;
  config: AiSetInferenceConfig;
  count?: number;
}): InferredMonHypothesis[] {
  const count = Math.max(1, Math.min(3, opts.count ?? 2));
  const sp = Dex.species.get(opts.speciesId);
  const spTypes = sp.exists ? sp.types : ['Normal'];
  const revealedMovesList = (opts.revealed?.moves ?? [])
    .map(cleanId)
    .filter((id) => Dex.moves.get(id).exists)
    .slice(0, 4);
  const revealedMoveSet = new Set(revealedMovesList);

  const revealedAbility = opts.revealed?.ability;
  const revealedItem = opts.revealed?.item; // undefined = unknown, null = confirmed empty, string = confirmed item
  const revealedTera = opts.revealed?.teraType;

  // Source 1: Level-Up Learnset (default weight 0.50)
  const levelUpEntries = getLevelUpCandidateMoves(opts.speciesId, opts.level);
  const levelUpPool = levelUpEntries.map((e) => e.id);

  // Source 2: Competitive Sets (default weight 0.35)
  const preferFmt: 's' | 'd' = opts.doubles ? 'd' : 's';
  const rawCompSets = getSpeciesCompetitiveSets(opts.speciesId, preferFmt);
  const compSets =
    rawCompSets.length > 0
      ? rawCompSets
      : sp.exists && sp.baseSpecies
        ? getSpeciesCompetitiveSets(sp.baseSpecies, preferFmt)
        : [];
  const rankedComp = compSets
    .map((set) => ({
      set,
      compat: scoreCompetitiveSetCompatibility(set, revealedMoveSet, revealedAbility, revealedItem),
    }))
    .sort((a, b) => b.compat - a.compat);

  // Source 3: TM Coverage Staples (default weight 0.15)
  const tmPool: string[] = [];
  for (const t of spTypes) {
    for (const mv of DEFAULT_TM_STAPLES_BY_TYPE[t] ?? []) {
      if (!tmPool.includes(mv) && Dex.moves.get(mv).exists) {
        tmPool.push(mv);
      }
    }
  }
  // Blend popular competitive moves into TM coverage pool too
  for (const rc of rankedComp.slice(0, 4)) {
    for (const mv of rc.set.m) {
      const id = cleanId(mv);
      if (!tmPool.includes(id) && Dex.moves.get(id).exists) {
        tmPool.push(id);
      }
    }
  }

  // Build weighted score map for every candidate unrevealed move
  const moveScores = new Map<string, number>();
  const addScore = (id: string, delta: number) => {
    if (!id || revealedMoveSet.has(id)) return;
    moveScores.set(id, (moveScores.get(id) ?? 0) + delta);
  };

  for (const e of levelUpEntries) {
    addScore(e.id, opts.config.levelUpWeight * e.recencyWeight);
  }
  const topCompTotal = rankedComp.slice(0, 5).reduce((s, x) => s + x.compat, 0) || 1;
  for (const rc of rankedComp.slice(0, 5)) {
    const share = rc.compat / topCompTotal;
    for (const mv of rc.set.m) {
      addScore(cleanId(mv), opts.config.competitiveWeight * share);
    }
  }
  for (let i = 0; i < tmPool.length; i++) {
    addScore(tmPool[i], opts.config.tmWeight * (1 / (1 + i * 0.25)));
  }

  const sortedUnrevealed = Array.from(moveScores.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => id);

  const fillMoves = (preferredPool: string[]): string[] => {
    const out = [...revealedMovesList];
    for (const mv of preferredPool) {
      if (out.length >= 4) break;
      if (!out.includes(mv) && Dex.moves.get(mv).exists) out.push(mv);
    }
    for (const mv of sortedUnrevealed) {
      if (out.length >= 4) break;
      if (!out.includes(mv) && Dex.moves.get(mv).exists) out.push(mv);
    }
    if (out.length === 0) out.push('tackle');
    return out;
  };

  const defaultAb = revealedAbility ?? getDefaultLegalAbility(opts.speciesId);
  const resolveItem = (suggested?: string): string => {
    if (revealedItem === null) return '';
    if (typeof revealedItem === 'string') return revealedItem;
    // Never hallucinate unrevealed Mega Stones or Z-Crystals that would falsely grant gimmicks
    if (suggested) {
      const it = Dex.items.get(suggested);
      if (it.exists && !it.megaStone && !it.zMove) {
        return it.name;
      }
    }
    return '';
  };

  const hypotheses: InferredMonHypothesis[] = [];
  const bestComp = rankedComp[0]?.set;

  // Hypothesis 1: Top competitive set blended with revealed & strongest learnset moves
  // Ensures critical TM coverage threats (e.g., Politoed Ice Beam, Fighting Rock Slide) are ALWAYS visible in mid/late game!
  const h1Pool =
    bestComp && opts.level >= 40
      ? [...bestComp.m.map(cleanId), ...sortedUnrevealed, ...levelUpPool]
      : [...sortedUnrevealed.slice(0, 4), ...levelUpPool];
  const h1Moves = fillMoves(h1Pool);
  hypotheses.push({
    weight: Math.max(0.25, opts.config.competitiveWeight + opts.config.levelUpWeight * 0.45),
    moves: h1Moves,
    ability: revealedAbility ?? bestComp?.a ?? defaultAb,
    item: resolveItem(bestComp?.i),
    nature: 'Serious',
    teraType: revealedTera,
  });

  // Hypothesis 2: Strongest level-up + secondary competitive / coverage branch
  if (count >= 2) {
    const altComp = rankedComp[1]?.set ?? bestComp;
    const h2Pool =
      opts.level >= 40
        ? [...levelUpPool.slice(0, 4), ...(altComp ? altComp.m.map(cleanId) : []), ...tmPool]
        : [...(altComp ? altComp.m.map(cleanId) : []), ...levelUpPool.slice(0, 4), ...tmPool];
    const h2Moves = fillMoves(h2Pool);
    hypotheses.push({
      weight: Math.max(0.2, opts.config.levelUpWeight * 0.55 + opts.config.tmWeight),
      moves: h2Moves,
      ability: revealedAbility ?? altComp?.a ?? defaultAb,
      item: resolveItem(altComp?.i),
      nature: 'Serious',
      teraType: revealedTera,
    });
  }

  // Hypothesis 3: Deeper learnset + staple coverage branch
  if (count >= 3) {
    const h3Pool = [...levelUpPool.slice(0, 6), ...tmPool, ...sortedUnrevealed];
    const h3Moves = fillMoves(h3Pool);
    hypotheses.push({
      weight: Math.max(0.1, opts.config.tmWeight + opts.config.levelUpWeight * 0.25),
      moves: h3Moves,
      ability: revealedAbility ?? defaultAb,
      item: resolveItem(rankedComp[0]?.set.i),
      nature: 'Serious',
      teraType: revealedTera,
    });
  }

  // Normalize weights to sum = 1
  const totalW = hypotheses.reduce((s, h) => s + h.weight, 0) || 1;
  for (const h of hypotheses) {
    h.weight = h.weight / totalW;
  }

  return hypotheses;
}
