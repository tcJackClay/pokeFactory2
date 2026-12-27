import { Dex } from '@pkmn/dex';
import type { Battle, Pokemon as SimPokemon } from '@pkmn/sim';
import type {
  AiSetInferenceConfig,
  DifficultyPreset,
  RevealedMonIntelSnapshot,
} from '@rogue/shared';
import type { BattleSideId } from '../ai.js';
import { getEffectiveSpeciesBaseStats, getEffectiveSpeciesTypes } from '../balancePatch.js';
import type { ScrubbedHypothesisSnapshot } from './decider.js';
import { inferMonHypotheses, type InferredMonHypothesis } from './setInference.js';

function assumedIvForDifficulty(diff: DifficultyPreset): number {
  if (diff === 'BRUTAL') return 20;
  if (diff === 'AVERAGE') return 16;
  return 12;
}

function calcAssumedHp(baseHp: number, iv: number, level: number): number {
  if (baseHp === 1) return 1; // Shedinja
  return Math.floor(((2 * baseHp + iv) * level) / 100) + level + 10;
}

function calcAssumedStat(baseStat: number, iv: number, level: number): number {
  return Math.floor(((2 * baseStat + iv) * level) / 100) + 5;
}

function buildMoveSlotObj(moveId: string) {
  const mv = Dex.moves.get(moveId);
  const actual = mv.exists ? mv : Dex.moves.get('tackle');
  const maxpp = actual.noPPBoosts ? actual.pp : Math.floor((actual.pp * 8) / 5);
  return {
    move: actual.name,
    id: actual.id,
    pp: maxpp,
    maxpp,
    target: actual.target,
    disabled: false,
    disabledSource: '',
    used: false,
  };
}

/**
 * Scrubs ALL unrevealed hidden opponent information from a serialized `@pkmn/sim` Battle JSON
 * and replaces it with deterministic assumed stats + inferred hypothesis moves/abilities/items.
 *
 * Guarantees strict C2 anti-peeking invariance:
 * Mutating opponent's unrevealed moves, item, ability, IVs, EVs, or nature produces
 * 100% byte-identical scrubbed battle snapshots.
 */
export function scrubBattleJsonForHypothesis(opts: {
  rawJsonStr: string;
  aiSideId: BattleSideId;
  foePublicInfo: Array<{
    publicSpeciesId: string;
    level: number;
    hpRatio: number;
    fainted: boolean;
    terastallized?: string;
    isDynamaxed: boolean;
  }>;
  hypothesesByFoeIdx: InferredMonHypothesis[];
  revealedByFoeIdx: Record<number, RevealedMonIntelSnapshot>;
  difficulty: DifficultyPreset;
  patchMode?: boolean;
}): Record<string, unknown> {
  const json = JSON.parse(opts.rawJsonStr) as Record<string, unknown>;
  const foeSideIdx = opts.aiSideId === 'p1' ? 1 : 0;

  // Strip raw inputLog (which contains full packed team sets for both sides) and message logs
  json.inputLog = [];
  json.messageLog = [];
  json.log = [];
  // Normalize PRNG seed & Turn-0 speedOrder/effectOrder so search never leaks hidden foe speed/item/ability triggers
  json.prngSeed = [1, 2, 3, 4];
  json.prng = [1, 2, 3, 4];
  json.speedOrder = [0, 1];
  json.effectOrder = 0;

  const sides = json.sides as Array<Record<string, unknown>> | undefined;
  const foeSide = sides?.[foeSideIdx];
  if (!foeSide) return json;

  const assumedIv = assumedIvForDifficulty(opts.difficulty);
  const foePokemon = Array.isArray(foeSide.pokemon) ? (foeSide.pokemon as Array<Record<string, unknown>>) : [];
  const foeTeam = Array.isArray(foeSide.team) ? (foeSide.team as Array<Record<string, unknown>>) : null;

  for (let i = 0; i < foePokemon.length; i++) {
    const mon = foePokemon[i];
    const pub = opts.foePublicInfo[i];
    const hyp = opts.hypothesesByFoeIdx[i];
    const rev = opts.revealedByFoeIdx[i];
    if (!mon || !pub || !hyp) continue;

    const sp = Dex.species.get(pub.publicSpeciesId);
    const spExists = sp.exists ? sp : Dex.species.get('pikachu');
    const effStats = getEffectiveSpeciesBaseStats(spExists.id, opts.patchMode);
    const effTypes = getEffectiveSpeciesTypes(spExists.id, opts.patchMode);
    const level = pub.level;

    // 1. Recompute purely assumed stats (neutral nature, 0 EV, difficulty-default IV; Patch Mode aware)
    const baseMaxhp = calcAssumedHp(effStats.hp, assumedIv, level);
    const maxhp = pub.isDynamaxed ? baseMaxhp * 2 : baseMaxhp;
    const hp = pub.fainted ? 0 : Math.max(1, Math.min(maxhp, Math.round(pub.hpRatio * maxhp)));
    const storedStats = {
      atk: calcAssumedStat(effStats.atk, assumedIv, level),
      def: calcAssumedStat(effStats.def, assumedIv, level),
      spa: calcAssumedStat(effStats.spa, assumedIv, level),
      spd: calcAssumedStat(effStats.spd, assumedIv, level),
      spe: calcAssumedStat(effStats.spe, assumedIv, level),
    };
    const baseStoredStats = { hp: baseMaxhp, ...storedStats };

    mon.baseMaxhp = baseMaxhp;
    mon.maxhp = maxhp;
    mon.hp = hp;
    mon.baseStoredStats = baseStoredStats;
    mon.storedStats = { ...storedStats };
    mon.speed = storedStats.spe;

    // 2. Scrub Illusion leak: if mon had active illusion, replace species/types with disguised species
    if (mon.illusion) {
      mon.species = spExists.id;
      mon.baseSpecies = spExists.id;
      mon.types = [...effTypes];
      mon.baseTypes = [...effTypes];
      mon.illusion = null;
    }

    // 3. Scrub moves & PP
    const newMoveSlots = hyp.moves.map(buildMoveSlotObj);
    mon.moveSlots = newMoveSlots;
    mon.ppUps = newMoveSlots.map(() => 0);

    // 4. Scrub ability (revealed or inferred)
    const abDex = Dex.abilities.get(hyp.ability);
    const abId = abDex.exists ? abDex.id : 'pressure';
    mon.ability = abId;
    mon.baseAbility = abId;
    mon.abilityState = { id: abId };

    // 5. Scrub item (revealed or inferred, never leaking unrevealed real item)
    const itDex = hyp.item ? Dex.items.get(hyp.item) : null;
    const itId = itDex?.exists ? itDex.id : '';
    mon.item = itId;
    mon.itemState = { id: itId };
    mon.lastItem = '';

    // 6. Scrub hidden Tera / Mega / Ultra / Hidden Power IV artifacts
    const publicTera = pub.terastallized || rev?.teraType || spExists.types[0] || 'Normal';
    mon.teraType = publicTera;
    mon.canTerastallize = pub.terastallized ? null : publicTera;
    const megaMap = itDex?.megaStone as Record<string, string> | string | undefined;
    const megaEvolves = (itDex as { megaEvolves?: string } | null)?.megaEvolves;
    mon.canMegaEvo =
      typeof megaMap === 'string' && megaEvolves === spExists.name
        ? megaMap
        : megaMap && typeof megaMap === 'object' && megaMap[spExists.name]
          ? megaMap[spExists.name]
          : null;
    mon.canUltraBurst = null;
    mon.hpType = 'Dark';
    mon.baseHpType = 'Dark';
    mon.hpPower = 60;
    mon.baseHpPower = 60;

    // 7. Scrub raw set block identically
    const cleanSet = {
      name: spExists.name,
      species: spExists.name,
      item: itDex?.exists ? itDex.name : '',
      ability: abDex.exists ? abDex.name : 'Pressure',
      moves: newMoveSlots.map((m) => m.move),
      nature: 'Serious',
      evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
      ivs: {
        hp: assumedIv,
        atk: assumedIv,
        def: assumedIv,
        spa: assumedIv,
        spd: assumedIv,
        spe: assumedIv,
      },
      level,
      shiny: false,
      teraType: publicTera,
    };
    mon.set = cleanSet;
    if (foeTeam && foeTeam[i]) {
      foeTeam[i] = { ...cleanSet };
    }
  }

  return json;
}

/**
 * Generates K scrubbed determinized battle snapshots representing the top inferred
 * hypotheses for the opponent's active + bench team.
 */
export function buildScrubbedHypotheses(opts: {
  battle: Battle;
  aiSideId: BattleSideId;
  revealedByFoeIdx: Record<number, RevealedMonIntelSnapshot>;
  difficulty: DifficultyPreset;
  setInference: AiSetInferenceConfig;
  hypothesisCount?: number;
  patchMode?: boolean;
}): {
  hypotheses: ScrubbedHypothesisSnapshot[];
  inferredByFoeIdx: InferredMonHypothesis[][];
} {
  const foeSide = opts.aiSideId === 'p1' ? opts.battle.p2 : opts.battle.p1;
  const doubles = opts.battle.p1.active.length > 1;
  const count = Math.max(1, Math.min(3, opts.hypothesisCount ?? 2));
  const patchMode =
    opts.patchMode ?? Boolean((opts.battle as unknown as { __patchMode?: boolean }).__patchMode);

  // Extract strictly PUBLIC info per foe pokemon (respecting active Illusion!)
  const foePublicInfo = foeSide.pokemon.map((mon: SimPokemon) => {
    const ill = (mon as unknown as { illusion?: SimPokemon | null }).illusion;
    const publicSpeciesId = ill ? ill.species.id : mon.species.id;
    const level = ill ? ill.level : mon.level;
    const hpRatio = mon.fainted ? 0 : mon.hp / Math.max(1, mon.maxhp);
    const terastallized = (mon as unknown as { terastallized?: string }).terastallized;
    const isDynamaxed = Boolean((mon.volatiles as Record<string, unknown> | undefined)?.dynamax);
    return {
      publicSpeciesId,
      level,
      hpRatio,
      fainted: mon.fainted,
      terastallized,
      isDynamaxed,
    };
  });

  // Infer per-mon hypotheses strictly from public info + revealed intel
  const inferredByFoeIdx: InferredMonHypothesis[][] = foePublicInfo.map((pub, idx) =>
    inferMonHypotheses({
      speciesId: pub.publicSpeciesId,
      level: pub.level,
      doubles,
      revealed: opts.revealedByFoeIdx[idx],
      config: opts.setInference,
      count,
    })
  );

  const rawJsonStr = JSON.stringify(opts.battle.toJSON());
  const hypotheses: ScrubbedHypothesisSnapshot[] = [];

  for (let hIdx = 0; hIdx < count; hIdx++) {
    const chosenPerMon = inferredByFoeIdx.map((list) => list[Math.min(hIdx, list.length - 1)]);
    // Weight of joint hypothesis comes from the active lead's hypothesis weight (or average of active foes)
    const activeIndices = foeSide.active
      .map((a) => (a ? foeSide.pokemon.indexOf(a) : -1))
      .filter((idx) => idx >= 0);
    const weight =
      activeIndices.length > 0
        ? activeIndices.reduce((s, idx) => s + (chosenPerMon[idx]?.weight ?? 1 / count), 0) / activeIndices.length
        : 1 / count;

    const scrubbedObj = scrubBattleJsonForHypothesis({
      rawJsonStr,
      aiSideId: opts.aiSideId,
      foePublicInfo,
      hypothesesByFoeIdx: chosenPerMon,
      revealedByFoeIdx: opts.revealedByFoeIdx,
      difficulty: opts.difficulty,
      patchMode,
    });

    hypotheses.push({
      weight,
      battleSnapStr: JSON.stringify(scrubbedObj),
    });
  }

  // Normalize hypothesis weights
  const totalW = hypotheses.reduce((s, h) => s + h.weight, 0) || 1;
  for (const h of hypotheses) {
    h.weight = h.weight / totalW;
  }

  return { hypotheses, inferredByFoeIdx };
}
