import { Dex, type Species } from '@pkmn/dex';
import { Dex as SimDex } from '@pkmn/sim';
import { getMoveDescZh } from '@rogue/assets/client';
import { getSpeciesLevelUpLearnset } from '@rogue/assets/learnsets';
import type { PokeballId, RogueMonInstance, RogueMoveSlot, StatBlock } from '@rogue/shared';
import { getEffectiveSpeciesBst, isMegaSpecies } from './dexLookup.js';
import { getEligibleEvolutionIds } from './experience.js';
import {
  ensureBalancePatchesApplied,
  getBalanceLearnsetAdditions,
  getBalanceLearnsetRemovals,
  getEffectiveSpeciesAbilities,
  getEffectiveSpeciesBaseStats,
  getEffectiveSpeciesTypes,
  getPatchModeMove,
  getPatchModeSpecies,
} from './balancePatch.js';

ensureBalancePatchesApplied();

const NATURES = [
  'Hardy', 'Lonely', 'Brave', 'Adamant', 'Naughty',
  'Bold', 'Docile', 'Relaxed', 'Impish', 'Lax',
  'Timid', 'Hasty', 'Serious', 'Jolly', 'Naive',
  'Modest', 'Mild', 'Quiet', 'Bashful', 'Rash',
  'Calm', 'Gentle', 'Sassy', 'Careful', 'Quirky',
];

const TYPE_FALLBACK_MOVES: Record<string, string[]> = {
  Normal: ['Tackle', 'Quick Attack', 'Headbutt', 'Body Slam'],
  Fire: ['Ember', 'Flame Wheel', 'Flamethrower', 'Fire Blast'],
  Water: ['Water Gun', 'Water Pulse', 'Surf', 'Hydro Pump'],
  Grass: ['Vine Whip', 'Razor Leaf', 'Energy Ball', 'Leaf Storm'],
  Electric: ['Thunder Shock', 'Spark', 'Thunderbolt', 'Thunder'],
  Ice: ['Powder Snow', 'Icy Wind', 'Ice Beam', 'Blizzard'],
  Fighting: ['Karate Chop', 'Brick Break', 'Aura Sphere', 'Close Combat'],
  Poison: ['Poison Sting', 'Acid', 'Sludge Bomb', 'Gunk Shot'],
  Ground: ['Mud-Slap', 'Bulldoze', 'Earthquake', 'Earth Power'],
  Flying: ['Gust', 'Aerial Ace', 'Air Slash', 'Brave Bird'],
  Psychic: ['Confusion', 'Psybeam', 'Psychic', 'Psyshock'],
  Bug: ['Struggle Bug', 'Bug Bite', 'X-Scissor', 'Bug Buzz'],
  Rock: ['Rock Throw', 'Rock Slide', 'Power Gem', 'Stone Edge'],
  Ghost: ['Lick', 'Shadow Sneak', 'Shadow Ball', 'Phantom Force'],
  Dragon: ['Twister', 'Dragon Breath', 'Dragon Pulse', 'Draco Meteor'],
  Dark: ['Bite', 'Feint Attack', 'Dark Pulse', 'Crunch'],
  Steel: ['Metal Claw', 'Iron Head', 'Flash Cannon', 'Meteor Mash'],
  Fairy: ['Fairy Wind', 'Disarming Voice', 'Dazzling Gleam', 'Moonblast'],
};

const STAT_KEYS: Array<keyof StatBlock> = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];

/**
 * Authentic Emerald Rogue 2.0 Post-Trainer Nature EV Reward Table
 * (mirrors gNatureEvRewardStatTable in src/rogue_controller.c:6307-6335).
 * Note: GBA order is [Hp, Atk, Def, Spd(Spe), Sp.Atk, Sp.Def]; mapped here to StatBlock keys.
 */
export const NATURE_EV_REWARD_TABLE: Record<string, StatBlock> = {
  Hardy: { hp: 6, atk: 2, def: 2, spe: 4, spa: 4, spd: 4 },
  Lonely: { hp: 4, atk: 6, def: 0, spe: 4, spa: 4, spd: 4 },
  Brave: { hp: 4, atk: 6, def: 4, spe: 0, spa: 4, spd: 4 },
  Adamant: { hp: 4, atk: 6, def: 4, spe: 4, spa: 0, spd: 4 },
  Naughty: { hp: 4, atk: 6, def: 4, spe: 4, spa: 4, spd: 0 },
  Bold: { hp: 4, atk: 0, def: 6, spe: 4, spa: 4, spd: 4 },
  Docile: { hp: 6, atk: 4, def: 4, spe: 4, spa: 2, spd: 2 },
  Relaxed: { hp: 4, atk: 4, def: 6, spe: 0, spa: 4, spd: 4 },
  Impish: { hp: 4, atk: 4, def: 6, spe: 4, spa: 0, spd: 4 },
  Lax: { hp: 4, atk: 4, def: 6, spe: 4, spa: 4, spd: 0 },
  Timid: { hp: 4, atk: 0, def: 4, spe: 6, spa: 4, spd: 4 },
  Hasty: { hp: 4, atk: 4, def: 0, spe: 6, spa: 4, spd: 4 },
  Serious: { hp: 6, atk: 2, def: 4, spe: 4, spa: 2, spd: 4 },
  Jolly: { hp: 4, atk: 4, def: 4, spe: 6, spa: 0, spd: 4 },
  Naive: { hp: 4, atk: 4, def: 4, spe: 6, spa: 4, spd: 0 },
  Modest: { hp: 4, atk: 0, def: 4, spe: 4, spa: 6, spd: 4 },
  Mild: { hp: 4, atk: 4, def: 0, spe: 4, spa: 6, spd: 4 },
  Quiet: { hp: 4, atk: 4, def: 4, spe: 0, spa: 6, spd: 4 },
  Bashful: { hp: 6, atk: 4, def: 2, spe: 4, spa: 4, spd: 2 },
  Rash: { hp: 4, atk: 4, def: 4, spe: 4, spa: 6, spd: 0 },
  Calm: { hp: 4, atk: 0, def: 4, spe: 4, spa: 4, spd: 6 },
  Gentle: { hp: 4, atk: 4, def: 0, spe: 4, spa: 4, spd: 6 },
  Sassy: { hp: 4, atk: 4, def: 4, spe: 0, spa: 4, spd: 6 },
  Careful: { hp: 4, atk: 4, def: 4, spe: 4, spa: 0, spd: 6 },
  Quirky: { hp: 2, atk: 4, def: 4, spe: 4, spa: 4, spd: 4 },
};

const MAX_PER_STAT_EVS = 252;
const MAX_TOTAL_EVS = 510;

/**
 * Awards post-trainer nature-aligned EVs to a single Pokémon and recalculates its Max HP
 * (mirrors MonGainRewardEVs in src/rogue_controller.c:6339-6415).
 */
export function applyPostTrainerNatureEvGain(mon: RogueMonInstance, patchMode = false): number {
  const table = NATURE_EV_REWARD_TABLE[mon.nature] ?? NATURE_EV_REWARD_TABLE.Hardy;
  const evs: StatBlock = {
    hp: mon.evs?.hp ?? 0,
    atk: mon.evs?.atk ?? 0,
    def: mon.evs?.def ?? 0,
    spa: mon.evs?.spa ?? 0,
    spd: mon.evs?.spd ?? 0,
    spe: mon.evs?.spe ?? 0,
  };

  let totalEvs = evs.hp + evs.atk + evs.def + evs.spa + evs.spd + evs.spe;
  if (totalEvs >= MAX_TOTAL_EVS) return 0;

  const heldNorm = (mon.item || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const multiplier = heldNorm === 'machobrace' ? 2 : 1;
  let gainedTotal = 0;

  for (const key of STAT_KEYS) {
    if (totalEvs >= MAX_TOTAL_EVS) break;
    let inc = (table[key] ?? 0) * multiplier;
    if (inc <= 0) continue;
    if (totalEvs + inc > MAX_TOTAL_EVS) {
      inc = MAX_TOTAL_EVS - totalEvs;
    }
    if (evs[key] + inc > MAX_PER_STAT_EVS) {
      inc = MAX_PER_STAT_EVS - evs[key];
    }
    if (inc <= 0) continue;
    evs[key] += inc;
    totalEvs += inc;
    gainedTotal += inc;
  }

  if (gainedTotal > 0) {
    mon.evs = evs;
    const sp = Dex.species.get(mon.speciesId);
    if (sp.exists) {
      const effectiveBase = getEffectiveSpeciesBaseStats(mon.speciesId, patchMode);
      const nextMaxHp = calcMaxHp(effectiveBase.hp, mon.ivs.hp, evs.hp, mon.level);
      const hpDiff = Math.max(0, nextMaxHp - mon.maxHp);
      mon.maxHp = nextMaxHp;
      if (mon.currentHp > 0) {
        mon.currentHp = Math.min(nextMaxHp, mon.currentHp + hpDiff);
      }
    }
  }
  return gainedTotal;
}

export function isSimBattleSpecies(speciesIdOrName: string): boolean {
  const simSp = SimDex.species.get(speciesIdOrName);
  if (!simSp || !simSp.exists || simSp.num <= 0) return false;
  if (simSp.isNonstandard === 'CAP' || simSp.isNonstandard === 'Custom') return false;
  if (isMegaSpecies(simSp) || simSp.isPrimal || simSp.battleOnly || simSp.forme?.startsWith('Mega')) return false;
  return true;
}

const ARCEUS_PLATE_FORM_MAP: Record<string, string> = {
  flameplate: 'arceusfire',
  splashplate: 'arceuswater',
  zapplate: 'arceuselectric',
  meadowplate: 'arceusgrass',
  icicleplate: 'arceusice',
  fistplate: 'arceusfighting',
  toxicplate: 'arceuspoison',
  earthplate: 'arceusground',
  skyplate: 'arceusflying',
  mindplate: 'arceuspsychic',
  insectplate: 'arceusbug',
  stoneplate: 'arceusrock',
  spookyplate: 'arceusghost',
  dracoplate: 'arceusdragon',
  dreadplate: 'arceusdark',
  ironplate: 'arceussteel',
  pixieplate: 'arceusfairy',
};

const SILVALLY_MEMORY_FORM_MAP: Record<string, string> = {
  firememory: 'silvallyfire',
  watermemory: 'silvallywater',
  electricmemory: 'silvallyelectric',
  grassmemory: 'silvallygrass',
  icememory: 'silvallyice',
  fightingmemory: 'silvallyfighting',
  poisonmemory: 'silvallypoison',
  groundmemory: 'silvallyground',
  flyingmemory: 'silvallyflying',
  psychicmemory: 'silvallypsychic',
  bugmemory: 'silvallybug',
  rockmemory: 'silvallyrock',
  ghostmemory: 'silvallyghost',
  dragonmemory: 'silvallydragon',
  darkmemory: 'silvallydark',
  steelmemory: 'silvallysteel',
  fairymemory: 'silvallyfairy',
};

const GENESECT_DRIVE_FORM_MAP: Record<string, string> = {
  burndrive: 'genesectburn',
  chilldrive: 'genesectchill',
  dousedrive: 'genesectdouse',
  shockdrive: 'genesectshock',
};

/**
 * Maps held-item form-change species to their authentic out-of-battle Showdown species ID
 * (Giratina-Origin, Dialga-Origin, Palkia-Origin, Ogerpon Masks, Arceus 17 Plates,
 * Silvally 17 Memories, Genesect 4 Drives; note Zacian/Zamazenta Crowned
 * are native Gen 9 battleOnly switch-in transforms when holding Rusted Sword/Shield).
 */
export function resolveHeldItemFormSpecies(speciesId: string, item?: string): string {
  const sp = speciesId.toLowerCase().replace(/[^a-z0-9]/g, '');
  const it = (item || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (sp === 'giratina' || sp === 'giratinaorigin') {
    return it === 'griseousorb' || it === 'griseouscore' ? 'giratinaorigin' : 'giratina';
  }
  if (sp === 'dialga' || sp === 'dialgaorigin') {
    return it === 'adamantcrystal' ? 'dialgaorigin' : 'dialga';
  }
  if (sp === 'palkia' || sp === 'palkiaorigin') {
    return it === 'lustrousglobe' ? 'palkiaorigin' : 'palkia';
  }
  if (
    sp === 'ogerpon' ||
    sp === 'ogerponwellspring' ||
    sp === 'ogerponhearthflame' ||
    sp === 'ogerponcornerstone'
  ) {
    if (it === 'wellspringmask') return 'ogerponwellspring';
    if (it === 'hearthflamemask') return 'ogerponhearthflame';
    if (it === 'cornerstonemask') return 'ogerponcornerstone';
    return 'ogerpon';
  }
  if (sp === 'arceus' || sp.startsWith('arceus')) {
    return ARCEUS_PLATE_FORM_MAP[it] ?? 'arceus';
  }
  if (sp === 'silvally' || sp.startsWith('silvally')) {
    return SILVALLY_MEMORY_FORM_MAP[it] ?? 'silvally';
  }
  if (sp === 'genesect' || sp.startsWith('genesect')) {
    return GENESECT_DRIVE_FORM_MAP[it] ?? 'genesect';
  }
  return sp;
}

/**
 * Synchronizes a RogueMonInstance's species/types/ability/teraType when equipping or unequipping
 * a form-changing held item (Creation Orbs/Crystals, Ogerpon Masks, Arceus Plates, Silvally Memories, Genesect Drives).
 */
export function syncHeldItemFormOnMon(mon: RogueMonInstance): boolean {
  const nextId = resolveHeldItemFormSpecies(mon.speciesId, mon.item);
  if (nextId === mon.speciesId.toLowerCase().replace(/[^a-z0-9]/g, '')) return false;
  const target = Dex.species.get(nextId);
  if (!target.exists || !isSimBattleSpecies(target.id)) return false;

  const oldMaxHp = mon.maxHp;
  const newMaxHp = calcMaxHp(target.baseStats.hp, mon.ivs.hp, mon.evs.hp, mon.level);
  mon.speciesId = target.id;
  mon.dexNum = target.num;
  mon.name = target.name;
  mon.types = [...target.types];
  mon.ability = mon.uniqueMeta?.exoticAbility || target.abilities[0] || mon.ability;
  mon.abilitySlot = '0';
  mon.maxHp = newMaxHp;
  if (mon.currentHp > 0) {
    const ratio = oldMaxHp > 0 ? mon.currentHp / oldMaxHp : 1;
    mon.currentHp = Math.max(1, Math.min(newMaxHp, Math.round(newMaxHp * ratio)));
  }
  // Fixed Tera types for Ogerpon Mask forms
  if (target.id === 'ogerpon') mon.teraType = 'Grass';
  else if (target.id === 'ogerponwellspring') mon.teraType = 'Water';
  else if (target.id === 'ogerponhearthflame') mon.teraType = 'Fire';
  else if (target.id === 'ogerponcornerstone') mon.teraType = 'Rock';
  return true;
}

export function calcMaxHp(baseHp: number, iv: number, ev: number, level: number): number {
  if (baseHp === 1) return 1; // Shedinja
  return Math.floor(((2 * baseHp + iv + Math.floor(ev / 4)) * level) / 100) + level + 10;
}

export function expForLevel(level: number): number {
  return Math.floor(Math.pow(level, 3));
}

export function makeMoveSlot(moveNameOrId: string, patchMode?: boolean): RogueMoveSlot | null {
  const simMove = SimDex.moves.get(moveNameOrId);
  if (!simMove || !simMove.exists || simMove.isZ || simMove.isMax) return null;
  const m = Dex.moves.get(simMove.id);
  const src = m.exists ? m : simMove;
  const pm = getPatchModeMove(simMove.id, patchMode);
  const maxPp = pm?.pp ?? simMove.pp;
  return {
    id: simMove.id,
    name: simMove.name,
    type: pm?.t ?? src.type,
    category: (pm?.cat ?? src.category) as RogueMoveSlot['category'],
    basePower: pm?.bp ?? (simMove.id === 'return' ? 102 : src.basePower),
    accuracy: pm?.acc ?? src.accuracy,
    pp: maxPp,
    maxPp,
  };
}

export function getEffectiveLevelUpLearnset(speciesId: string, patchMode?: boolean): Array<[number, string]> {
  const sp = Dex.species.get(speciesId);
  const spId = sp.exists ? sp.id : speciesId;
  let baseList = getSpeciesLevelUpLearnset(spId);
  if (baseList.length === 0 && sp.exists && sp.baseSpecies && sp.baseSpecies !== sp.name) {
    const base = Dex.species.get(sp.baseSpecies);
    if (base.exists) {
      const baseLs = getSpeciesLevelUpLearnset(base.id);
      if (baseLs.length > 0) baseList = baseLs;
    }
  }
  const pm = getPatchModeSpecies(spId, patchMode);
  if (pm?.lu && pm.lu.length > 0) {
    if (pm.lm === 'R') {
      return pm.lu.map(([lvl, mv]) => [lvl, mv]);
    }
    // MERGE mode: combine base + patch entries without duplicate (level, moveId)
    const seen = new Set(baseList.map(([l, m]) => `${l}:${m}`));
    const merged: Array<[number, string]> = [...baseList];
    for (const [lvl, mv] of pm.lu) {
      const k = `${lvl}:${mv}`;
      if (!seen.has(k)) {
        seen.add(k);
        merged.push([lvl, mv]);
      }
    }
    merged.sort((a, b) => a[0] - b[0]);
    return merged;
  }
  return baseList;
}

export function pickDefaultMovesForSpecies(
  speciesId: string,
  level: number,
  patchMode?: boolean
): RogueMoveSlot[] {
  const species = Dex.species.get(speciesId);
  const learnset = getEffectiveLevelUpLearnset(species.id || speciesId, patchMode);

  // Gather moves learned at or below `level`, keeping highest learned level per move
  const learnedMap = new Map<string, number>();
  for (const [reqLvl, moveId] of learnset) {
    if (reqLvl <= level) {
      learnedMap.set(moveId, reqLvl);
    }
  }

  const learnedSlots: Array<{ slot: RogueMoveSlot; lvl: number }> = [];
  for (const [moveId, lvl] of learnedMap.entries()) {
    const slot = makeMoveSlot(moveId, patchMode);
    if (slot) {
      learnedSlots.push({ slot, lvl });
    }
  }

  // Sort from most recently learned (highest level) down to earliest
  learnedSlots.sort((a, b) => b.lvl - a.lvl || b.slot.basePower - a.slot.basePower);

  const selected: RogueMoveSlot[] = [];
  const seen = new Set<string>();
  const speciesTypes = new Set<string>(getEffectiveSpeciesTypes(species.id || speciesId, patchMode));

  const addSlot = (s?: RogueMoveSlot | null) => {
    if (!s || seen.has(s.id) || selected.length >= 4) return;
    seen.add(s.id);
    selected.push(s);
  };

  if (learnedSlots.length > 0) {
    // 1. Guarantee best available STAB damaging move
    const bestStab = [...learnedSlots]
      .filter(({ slot }) => slot.category !== 'Status' && slot.basePower > 0 && speciesTypes.has(slot.type))
      .sort((a, b) => b.slot.basePower - a.slot.basePower || b.lvl - a.lvl)[0];
    if (bestStab) addSlot(bestStab.slot);

    // 2. Guarantee best secondary damaging move (second STAB or coverage)
    const bestDamaging = [...learnedSlots]
      .filter(({ slot }) => slot.category !== 'Status' && slot.basePower > 0 && !seen.has(slot.id))
      .sort((a, b) => b.slot.basePower - a.slot.basePower || b.lvl - a.lvl)[0];
    if (bestDamaging) addSlot(bestDamaging.slot);

    // 3. Fill remaining slots with the most recently learned moves at current level
    for (const { slot } of learnedSlots) {
      if (selected.length >= 4) break;
      addSlot(slot);
    }
  }

  // Explicit authentic signature moves for gimmick species whose level-up learnset is empty
  if (selected.length === 0) {
    if (species.id === 'ditto') {
      addSlot(makeMoveSlot('Transform'));
    } else if (species.id === 'unown') {
      addSlot(makeMoveSlot('Hidden Power'));
    } else if (species.id === 'smeargle') {
      addSlot(makeMoveSlot('Sketch'));
    }
  }

  // Fallback for other gimmick mons or <1 move
  if (selected.length === 0) {
    for (const type of species.types) {
      const pool = TYPE_FALLBACK_MOVES[type] ?? TYPE_FALLBACK_MOVES.Normal;
      const tier = level < 16 ? 0 : level < 30 ? 1 : level < 48 ? 2 : 3;
      addSlot(makeMoveSlot(pool[Math.min(tier, pool.length - 1)]));
      if (tier > 0) addSlot(makeMoveSlot(pool[tier - 1]));
    }
    addSlot(makeMoveSlot('Tackle'));
  }

  return selected;
}

function pickLegalAbility(species: Species, rand: () => number): string {
  const simSp = SimDex.species.get(species.id);
  const abilitiesObj = (simSp.exists ? simSp.abilities : species.abilities) as unknown as Record<string, string | undefined>;
  const regular = [abilitiesObj['0'], abilitiesObj['1']].filter(
    (ab): ab is string => Boolean(ab && SimDex.abilities.get(ab).exists)
  );
  const hidden = abilitiesObj['H'];
  const hasValidHidden = Boolean(hidden && !species.unreleasedHidden && SimDex.abilities.get(hidden).exists);

  if (hasValidHidden && hidden && (regular.length === 0 || rand() < 0.18)) {
    return hidden;
  }
  if (regular.length > 0) {
    return regular[Math.floor(rand() * regular.length)];
  }
  return 'Pressure';
}

export interface CreateMonOptions {
  speciesId: string;
  level: number;
  shiny?: boolean;
  pokeball?: PokeballId;
  item?: string;
  ability?: string;
  nature?: string;
  customMoves?: string[];
  uid?: string;
  minIv?: number;
  fixedIv?: number;
  perfectIvCount?: number;
  teraType?: string;
  gigantamax?: boolean;
  patchMode?: boolean;
  rng?: () => number;
}

export function createRogueMon(opts: CreateMonOptions): RogueMonInstance {
  const rand = opts.rng ?? Math.random;
  const patchMode = Boolean(opts.patchMode);
  let species = Dex.species.get(opts.speciesId);
  if (!species.exists || !isSimBattleSpecies(species.id)) {
    // Graceful fallback to base species or Pikachu if an unsupported form is requested
    const base = species.baseSpecies ? Dex.species.get(species.baseSpecies) : null;
    species = base && base.exists && isSimBattleSpecies(base.id) ? base : Dex.species.get('pikachu');
  }

  const minIv = Math.max(0, Math.min(31, opts.minIv ?? 10));
  const ivSpan = 32 - minIv;
  const fixedIvVal =
    typeof opts.fixedIv === 'number' ? Math.max(0, Math.min(31, Math.round(opts.fixedIv))) : null;
  const ivs: StatBlock =
    fixedIvVal !== null
      ? { hp: fixedIvVal, atk: fixedIvVal, def: fixedIvVal, spa: fixedIvVal, spd: fixedIvVal, spe: fixedIvVal }
      : {
          hp: minIv + Math.floor(rand() * ivSpan),
          atk: minIv + Math.floor(rand() * ivSpan),
          def: minIv + Math.floor(rand() * ivSpan),
          spa: minIv + Math.floor(rand() * ivSpan),
          spd: minIv + Math.floor(rand() * ivSpan),
          spe: minIv + Math.floor(rand() * ivSpan),
        };

  if (opts.perfectIvCount && opts.perfectIvCount > 0) {
    const shuffled = [...STAT_KEYS];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    for (let i = 0; i < Math.min(6, opts.perfectIvCount); i++) {
      ivs[shuffled[i]] = 31;
    }
  }

  const evs: StatBlock = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
  const effectiveBaseStats = getEffectiveSpeciesBaseStats(species.id, patchMode);
  const effectiveTypes = getEffectiveSpeciesTypes(species.id, patchMode);
  const effectiveAbilities = getEffectiveSpeciesAbilities(species.id, patchMode);
  const maxHp = calcMaxHp(effectiveBaseStats.hp, ivs.hp, evs.hp, opts.level);
  const moves =
    opts.customMoves && opts.customMoves.length > 0
      ? (opts.customMoves.map((mv) => makeMoveSlot(mv, patchMode)).filter(Boolean) as RogueMoveSlot[])
      : pickDefaultMovesForSpecies(species.id, opts.level, patchMode);

  const legalAbilities = [effectiveAbilities[0], effectiveAbilities[1], effectiveAbilities.H].filter(
    (a): a is string => Boolean(a)
  );
  const defaultPool = [effectiveAbilities[0], effectiveAbilities[1]].filter((a): a is string => Boolean(a));
  const pickedFallback =
    defaultPool.length > 0
      ? defaultPool[Math.floor(rand() * defaultPool.length)]
      : pickLegalAbility(species, rand);
  const ability =
    opts.ability && legalAbilities.includes(opts.ability) && SimDex.abilities.get(opts.ability).exists
      ? opts.ability
      : patchMode
        ? pickedFallback
        : pickLegalAbility(species, rand);
  const nature =
    opts.nature && NATURES.includes(opts.nature)
      ? opts.nature
      : NATURES[Math.floor(rand() * NATURES.length)];

  const generatedUid = opts.rng
    ? `mon_${species.id}_${Math.floor(rand() * 0x100000000).toString(36)}_${Math.floor(rand() * 0x1000000).toString(36)}`
    : `mon_${Date.now().toString(36)}_${Math.floor(rand() * 1e7).toString(36)}`;

  const effectiveBst = patchMode
    ? effectiveBaseStats.hp +
      effectiveBaseStats.atk +
      effectiveBaseStats.def +
      effectiveBaseStats.spa +
      effectiveBaseStats.spd +
      effectiveBaseStats.spe
    : getEffectiveSpeciesBst(
        species.id,
        opts.item && SimDex.items.get(opts.item).exists ? SimDex.items.get(opts.item).name : '',
        ability
      );

  return {
    uid: opts.uid ?? generatedUid,
    speciesId: species.id,
    dexNum: species.num,
    name: species.name,
    types: [...effectiveTypes],
    level: opts.level,
    exp: expForLevel(opts.level),
    nextLevelExp: expForLevel(opts.level + 1),
    maxHp,
    currentHp: maxHp,
    status: '',
    ability,
    bst: effectiveBst,
    nature,
    item: opts.item && SimDex.items.get(opts.item).exists ? SimDex.items.get(opts.item).name : '',
    shiny: Boolean(opts.shiny),
    ivs,
    evs,
    moves: moves.length > 0 ? moves : pickDefaultMovesForSpecies('pikachu', opts.level, patchMode),
    pokeball: opts.pokeball ?? 'poke-ball',
    teraType:
      species.id === 'terapagos'
        ? 'Stellar'
        : species.id === 'ogerponwellspring'
          ? 'Water'
          : species.id === 'ogerponhearthflame'
            ? 'Fire'
            : species.id === 'ogerponcornerstone'
              ? 'Rock'
              : species.id === 'ogerpon'
                ? 'Grass'
                : opts.teraType || effectiveTypes[0] || species.types[0] || 'Normal',
    ...(opts.gigantamax ? { gigantamax: true } : {}),
    ...(() => {
      const evos = getEligibleEvolutionIds(species.id, opts.level, undefined, patchMode);
      return evos.length > 0
        ? { pendingEvoSpeciesId: evos[0], pendingEvoSpeciesIds: evos }
        : {};
    })(),
  };
}

/**
 * Walks the evolution chain back to the 1st-stage egg species
 * (mirrors GBA Rogue_GetEggSpecies in src/rogue_controller.c).
 * Preserves battle-valid 1st-stage species; leaves legendaries/mythicals untouched.
 */
export function getBaseEggSpeciesId(speciesId: string): string {
  let cur = Dex.species.get(speciesId);
  if (!cur.exists) return speciesId;
  const visited = new Set<string>([cur.id]);
  while (cur.prevo) {
    const prev = Dex.species.get(cur.prevo);
    if (!prev.exists || visited.has(prev.id) || !isSimBattleSpecies(prev.id)) break;
    visited.add(prev.id);
    cur = prev;
  }
  return cur.id;
}

const LEARNSET_CACHE = new Map<string, Map<string, string[]>>();

function getLearnsetForSpeciesRaw(speciesId: string, patchMode?: boolean): Map<string, string[]> {
  const key = speciesId.toLowerCase().replace(/[^a-z0-9]/g, '');
  const cacheKey = patchMode ? `${key}:P` : key;
  const cached = LEARNSET_CACHE.get(cacheKey);
  if (cached) return cached;

  const merged = new Map<string, string[]>();
  const learnsetsDb = (SimDex as unknown as { data?: { Learnsets?: Record<string, { learnset?: Record<string, string[]> }> } }).data?.Learnsets ?? {};

  const visited = new Set<string>();
  const queue: string[] = [key];
  while (queue.length > 0) {
    const curId = queue.shift()!;
    if (!curId || visited.has(curId)) continue;
    visited.add(curId);

    const entry = learnsetsDb[curId]?.learnset;
    if (entry) {
      for (const [mvId, sources] of Object.entries(entry)) {
        const prev = merged.get(mvId);
        if (prev) {
          for (const s of sources) if (!prev.includes(s)) prev.push(s);
        } else {
          merged.set(mvId, [...sources]);
        }
      }
    }

    for (const rawAdd of getBalanceLearnsetAdditions(curId)) {
      const mvId = rawAdd.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (!mvId) continue;
      const prev = merged.get(mvId);
      if (prev) {
        if (!prev.includes('B')) prev.push('B');
      } else {
        merged.set(mvId, ['B']);
      }
    }

    for (const rawRem of getBalanceLearnsetRemovals(curId)) {
      const mvId = rawRem.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (mvId) merged.delete(mvId);
    }

    if (patchMode) {
      const pm = getPatchModeSpecies(curId, true);
      if (pm?.tm) {
        for (const rawMv of pm.tm) {
          const mvId = rawMv.toLowerCase().replace(/[^a-z0-9]/g, '');
          if (!mvId) continue;
          const prev = merged.get(mvId);
          if (prev) {
            if (!prev.includes('P')) prev.push('P');
          } else {
            merged.set(mvId, ['P']);
          }
        }
      }
      if (pm?.lu) {
        for (const [, rawMv] of pm.lu) {
          const mvId = rawMv.toLowerCase().replace(/[^a-z0-9]/g, '');
          if (!mvId) continue;
          const prev = merged.get(mvId);
          if (prev) {
            if (!prev.includes('PL')) prev.push('PL');
          } else {
            merged.set(mvId, ['PL']);
          }
        }
      }
    }

    const sp = Dex.species.get(curId);
    if (sp.exists) {
      if (sp.prevo) {
        const preId = Dex.species.get(sp.prevo).id;
        if (preId && !visited.has(preId)) queue.push(preId);
      }
      if (sp.baseSpecies && sp.baseSpecies !== sp.name) {
        const baseId = Dex.species.get(sp.baseSpecies).id;
        if (baseId && !visited.has(baseId)) queue.push(baseId);
      }
    }
  }

  LEARNSET_CACHE.set(cacheKey, merged);
  return merged;
}

/**
 * Authentic @pkmn/sim learnset check (walks species -> prevo -> baseSpecies).
 * Replaces crude STAB/type guessing for TM/TR/Tutor compatibility.
 */
export function canSpeciesLearnMove(
  speciesId: string,
  moveId: string,
  patchMode?: boolean
): boolean {
  const spKey = speciesId.toLowerCase().replace(/[^a-z0-9]/g, '');
  const mvKey = moveId.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!mvKey) return false;
  if (spKey === 'mew' || spKey === 'smeargle') return true;
  const ls = getLearnsetForSpeciesRaw(spKey, patchMode);
  if (ls.has(mvKey)) return true;
  // Emerald Rogue EX TM01 Return compatibility for Gen 8-9 species (which lack historical Gen 1-7 Return entries)
  if (mvKey === 'return' && ls.has('facade')) return true;
  // Also accept level-up learnset asset fallback (including baseSpecies fallback for alt forms)
  return getEffectiveLevelUpLearnset(spKey, patchMode).some(([, id]) => id === mvKey);
}

/**
 * Authentic GBA Rogue_CalculateMovePrice (src/rogue_baked.c:1632-1722)
 * Computes dynamic Tutor/TR price from accuracy, PP, power & competitive role.
 */
export function calculateTutorMovePrice(moveId: string): number {
  const mv = Dex.moves.get(moveId);
  if (!mv.exists) return 1500;
  let score = 0;
  const acc = mv.accuracy === true ? 100 : mv.accuracy;
  score += acc >= 100 ? 400 : acc >= 90 ? 300 : acc >= 80 ? 200 : 100;
  score += Math.min(600, Math.round((mv.pp || 10) * 20));
  if (mv.category === 'Status') {
    score += 900;
  } else {
    score += Math.min(1800, Math.round((mv.basePower || 40) * 15));
  }
  if ((mv.priority ?? 0) > 0) score += 400;
  return Math.max(1000, Math.min(4500, Math.round(score / 100) * 100));
}

export interface TutorMoveEntry extends RogueMoveSlot {
  price: number;
  source: 'egg' | 'tutor';
}

function getEffectiveTutorSortPower(slot: RogueMoveSlot): number {
  const id = slot.id;
  if (id === 'acrobatics') return 110;
  if (id === 'tripleaxel') return 120;
  if (id === 'scaleshot') return 100;
  if (id === 'weatherball' || id === 'terrainpulse') return 95;
  if (id === 'grassknot' || id === 'lowkick' || id === 'heavyslam' || id === 'heatcrash' || id === 'gyroball') return 90;
  if (id === 'rockblast' || id === 'iciclespear' || id === 'bulletseed' || id === 'pinmissile') return 85;
  if (id === 'rapidspin' || id === 'storedpower' || id === 'powertrip' || id === 'grassyglide' || id === 'fakeout') return 85;
  if (id === 'dualwingbeat' || id === 'drainingkiss' || id === 'trailblaze' || id === 'flamecharge') return 80;
  if (id === 'icywind' || id === 'snarl' || id === 'electroweb' || id === 'nuzzle') return 75;
  const dexMv = Dex.moves.get(id);
  if ((dexMv.priority ?? 0) > 0 && slot.basePower >= 30) return slot.basePower + 40;
  return slot.basePower;
}

/**
 * Authentic GBA Emerald Rogue Move Tutor list (src/party_menu.c:2024-2050, src/rogue_controller.c:8752)
 * Returns ALL legal non-level-up teachable moves for the species (Egg 'E', Tutor 'T', TM/HM 'M',
 * and Balance Patch 'B'), excluding already-known moves & any caller-specified TM/TR exclusion set.
 * No artificial 28-move truncation (matches GBA `capacity = 0`).
 */
export function getSpeciesTutorMoves(
  mon: RogueMonInstance,
  excludeMoveIds: ReadonlySet<string> = new Set(),
  patchMode?: boolean
): TutorMoveEntry[] {
  const ls = getLearnsetForSpeciesRaw(mon.speciesId, patchMode);
  const currentIds = new Set(mon.moves.map((m) => m.id));
  const seen = new Set<string>();
  const results: TutorMoveEntry[] = [];

  for (const [mvId, sources] of ls.entries()) {
    if (currentIds.has(mvId) || excludeMoveIds.has(mvId) || seen.has(mvId)) continue;
    const isEgg = sources.some((s) => s.includes('E'));
    const isTutor = sources.some((s) => s.includes('T'));
    const isTm = sources.some((s) => s.endsWith('M'));
    const isBalance = sources.includes('B') || sources.includes('P');
    if (!isEgg && !isTutor && !isTm && !isBalance) continue;
    const slot = makeMoveSlot(mvId, patchMode);
    if (!slot) continue;
    seen.add(slot.id);
    results.push({
      ...slot,
      price: calculateTutorMovePrice(mvId),
      source: isEgg ? 'egg' : 'tutor',
    });
  }

  results.sort(
    (a, b) =>
      getEffectiveTutorSortPower(b) - getEffectiveTutorSortPower(a) ||
      b.price - a.price ||
      a.name.localeCompare(b.name)
  );
  return results;
}

export function getMonRelearnableMoves(mon: RogueMonInstance, patchMode?: boolean): RogueMoveSlot[] {
  const species = Dex.species.get(mon.speciesId);
  const learnset = getEffectiveLevelUpLearnset(species.id || mon.speciesId, patchMode);
  const currentIds = new Set(mon.moves.map((m) => m.id));
  const seen = new Set<string>();
  const uniqueSlots: RogueMoveSlot[] = [];
  const results: Array<{ slot: RogueMoveSlot; lvl: number }> = [];

  // Always allow free in-run relearning of this Unique Pokémon's cross-species exotic moves!
  for (const mvId of mon.uniqueMeta?.exoticMoveIds ?? []) {
    const slot = makeMoveSlot(mvId, patchMode);
    if (!slot || currentIds.has(slot.id) || seen.has(slot.id)) continue;
    seen.add(slot.id);
    uniqueSlots.push(slot);
  }

  for (const [reqLvl, moveId] of learnset) {
    if (reqLvl > mon.level) continue;
    const slot = makeMoveSlot(moveId, patchMode);
    if (!slot || currentIds.has(slot.id) || seen.has(slot.id)) continue;
    seen.add(slot.id);
    results.push({ slot, lvl: reqLvl });
  }

  results.sort((a, b) => b.slot.basePower - a.slot.basePower || b.lvl - a.lvl);
  return [...uniqueSlots, ...results.map((r) => r.slot)].slice(0, 36);
}

export type DexSpeciesMoveSource = 'level' | 'tm' | 'egg' | 'tutor';

export interface DexSpeciesMoveEntry {
  id: string;
  name: string;
  type: string;
  category: 'Physical' | 'Special' | 'Status';
  basePower: number;
  pp: number;
  accuracy: number | true;
  priority: number;
  source: DexSpeciesMoveSource;
  level?: number;
  shortDesc: string;
}

const DEX_SPECIES_MOVES_CACHE = new Map<string, DexSpeciesMoveEntry[]>();

/**
 * Returns the full categorized learnset (Level-up, TM, Egg, Tutor) for Pokédex Moves tab,
 * sharing the exact same `@rogue/assets/learnsets` + `@pkmn/sim` truth as battle & Move Dojo.
 */
export function getDexSpeciesMoves(speciesId: string, patchMode = false): DexSpeciesMoveEntry[] {
  const key = speciesId.toLowerCase().replace(/[^a-z0-9]/g, '');
  const cacheKey = `${key}:${patchMode ? 1 : 0}`;
  const cached = DEX_SPECIES_MOVES_CACHE.get(cacheKey);
  if (cached) return cached;

  const entries: DexSpeciesMoveEntry[] = [];
  const seen = new Set<string>();
  const removed = new Set(getBalanceLearnsetRemovals(key));

  const toEntry = (
    moveId: string,
    source: DexSpeciesMoveSource,
    level?: number
  ): DexSpeciesMoveEntry | null => {
    const cleanId = moveId.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (removed.has(cleanId)) return null;
    const m = Dex.moves.get(cleanId);
    if (!m.exists || m.isZ || m.isMax || m.isNonstandard === 'CAP') return null;
    const pm = getPatchModeMove(m.id, patchMode);
    return {
      id: m.id,
      name: m.name,
      type: pm?.t ?? m.type,
      category: ((pm?.cat ?? m.category) as 'Physical' | 'Special' | 'Status') || 'Status',
      basePower: pm?.bp !== undefined ? pm.bp : (m.basePower || 0),
      pp: pm?.pp !== undefined ? Math.max(1, pm.pp) : Math.max(1, m.pp || 10),
      accuracy: pm?.acc !== undefined ? pm.acc : m.accuracy,
      priority: pm?.prio !== undefined ? pm.prio : (m.priority || 0),
      source,
      ...(level !== undefined ? { level } : {}),
      shortDesc: getMoveDescZh(m.id, m.shortDesc || ''),
    };
  };

  // 1. Level-up learnset (keep earliest level per move, honoring Patch Mode learnset overrides)
  const levelMap = new Map<string, number>();
  for (const [lvl, mvId] of getEffectiveLevelUpLearnset(key, patchMode)) {
    const prev = levelMap.get(mvId);
    if (prev === undefined || lvl < prev) {
      levelMap.set(mvId, lvl);
    }
  }
  const levelEntries: DexSpeciesMoveEntry[] = [];
  for (const [mvId, lvl] of levelMap.entries()) {
    const e = toEntry(mvId, 'level', lvl);
    if (e) {
      seen.add(e.id);
      levelEntries.push(e);
    }
  }
  levelEntries.sort((a, b) => (a.level ?? 0) - (b.level ?? 0) || b.basePower - a.basePower);
  entries.push(...levelEntries);

  // 2. TM / Egg / Tutor from authentic @pkmn/sim learnset DB + Patch Mode TM & Champions balance additions
  const rawLearnset = getLearnsetForSpeciesRaw(key);
  const tmEntries: DexSpeciesMoveEntry[] = [];
  const eggEntries: DexSpeciesMoveEntry[] = [];
  const tutorEntries: DexSpeciesMoveEntry[] = [];
  for (const [mvId, sources] of rawLearnset.entries()) {
    if (seen.has(mvId)) continue;
    const isTm = sources.some((s) => /\d+M/.test(s));
    const isEgg = sources.some((s) => /\d+E/.test(s));
    const isTutor = sources.some((s) => /\d+T/.test(s));
    const src: DexSpeciesMoveSource | null = isTm ? 'tm' : isEgg ? 'egg' : isTutor ? 'tutor' : null;
    if (!src) continue;
    const e = toEntry(mvId, src);
    if (!e) continue;
    seen.add(e.id);
    if (src === 'tm') tmEntries.push(e);
    else if (src === 'egg') eggEntries.push(e);
    else tutorEntries.push(e);
  }

  for (const extraMv of getBalanceLearnsetAdditions(key)) {
    const cleanExtra = extraMv.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (seen.has(cleanExtra)) continue;
    const e = toEntry(cleanExtra, 'tutor');
    if (e) {
      seen.add(e.id);
      tutorEntries.push(e);
    }
  }

  if (patchMode) {
    const patchEntry = getPatchModeSpecies(key, true);
    for (const patchTm of patchEntry?.tm ?? []) {
      const cleanTm = patchTm.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (seen.has(cleanTm)) continue;
      const e = toEntry(cleanTm, 'tm');
      if (e) {
        seen.add(e.id);
        tmEntries.push(e);
      }
    }
  }

  const byPower = (a: DexSpeciesMoveEntry, b: DexSpeciesMoveEntry) =>
    b.basePower - a.basePower || a.name.localeCompare(b.name);
  tmEntries.sort(byPower);
  eggEntries.sort(byPower);
  tutorEntries.sort(byPower);

  entries.push(...tmEntries, ...eggEntries, ...tutorEntries);
  DEX_SPECIES_MOVES_CACHE.set(cacheKey, entries);
  return entries;
}

export function toShowdownSet(mon: RogueMonInstance) {
  const resolvedId = resolveHeldItemFormSpecies(mon.speciesId, mon.item);
  const resolvedSp = Dex.species.get(resolvedId);
  const effectiveSpecies = resolvedSp.exists && isSimBattleSpecies(resolvedSp.id) ? resolvedSp.name : mon.name;
  const effectiveAbility =
    resolvedId !== mon.speciesId.toLowerCase().replace(/[^a-z0-9]/g, '') && resolvedSp.exists
      ? resolvedSp.abilities[0] || mon.ability
      : mon.ability;
  const effectiveTeraType =
    resolvedId === 'terapagos'
      ? 'Stellar'
      : resolvedId === 'ogerponwellspring'
        ? 'Water'
        : resolvedId === 'ogerponhearthflame'
          ? 'Fire'
          : resolvedId === 'ogerponcornerstone'
            ? 'Rock'
            : resolvedId === 'ogerpon'
              ? 'Grass'
              : mon.teraType || mon.types?.[0] || 'Normal';
  return {
    name: mon.name,
    species: effectiveSpecies,
    item: mon.item,
    ability: effectiveAbility,
    moves: mon.moves.map((m) => m.name),
    nature: mon.nature,
    evs: mon.evs,
    ivs: mon.ivs,
    level: mon.level,
    happiness: 255,
    shiny: mon.shiny,
    teraType: effectiveTeraType,
    ...(mon.gigantamax ? { gigantamax: true } : {}),
  };
}
