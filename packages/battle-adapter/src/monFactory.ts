import { Dex, type Species } from '@pkmn/dex';
import { Dex as SimDex } from '@pkmn/sim';
import { getSpeciesLevelUpLearnset } from '@rogue/assets';
import type { PokeballId, RogueMonInstance, RogueMoveSlot, StatBlock } from '@rogue/shared';
import { getEligibleEvolutionIds } from './experience.js';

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

export function isSimBattleSpecies(speciesIdOrName: string): boolean {
  const simSp = SimDex.getSpecies(speciesIdOrName);
  if (!simSp || !simSp.exists || simSp.num <= 0) return false;
  if (simSp.isMega || simSp.isPrimal || simSp.battleOnly) return false;
  return true;
}

export function calcMaxHp(baseHp: number, iv: number, ev: number, level: number): number {
  if (baseHp === 1) return 1; // Shedinja
  return Math.floor(((2 * baseHp + iv + Math.floor(ev / 4)) * level) / 100) + level + 10;
}

export function expForLevel(level: number): number {
  return Math.floor(Math.pow(level, 3));
}

export function makeMoveSlot(moveNameOrId: string): RogueMoveSlot | null {
  const simMove = SimDex.getMove(moveNameOrId);
  if (!simMove || !simMove.exists || simMove.isZ || simMove.isMax) return null;
  const m = Dex.moves.get(simMove.id);
  const src = m.exists ? m : simMove;
  return {
    id: simMove.id,
    name: simMove.name,
    type: src.type,
    category: src.category as RogueMoveSlot['category'],
    basePower: src.basePower,
    accuracy: src.accuracy,
    pp: simMove.pp,
    maxPp: simMove.pp,
  };
}

export function pickDefaultMovesForSpecies(speciesId: string, level: number): RogueMoveSlot[] {
  const species = Dex.species.get(speciesId);
  const learnset = getSpeciesLevelUpLearnset(species.id || speciesId);

  // Gather moves learned at or below `level`, keeping highest learned level per move
  const learnedMap = new Map<string, number>();
  for (const [reqLvl, moveId] of learnset) {
    if (reqLvl <= level) {
      learnedMap.set(moveId, reqLvl);
    }
  }

  const learnedSlots: Array<{ slot: RogueMoveSlot; lvl: number }> = [];
  for (const [moveId, lvl] of learnedMap.entries()) {
    const slot = makeMoveSlot(moveId);
    if (slot) {
      learnedSlots.push({ slot, lvl });
    }
  }

  // Sort from most recently learned (highest level) down to earliest
  learnedSlots.sort((a, b) => b.lvl - a.lvl || b.slot.basePower - a.slot.basePower);

  const selected: RogueMoveSlot[] = [];
  const seen = new Set<string>();
  const speciesTypes = new Set<string>(species.types ?? []);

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

  // Fallback for gimmick mons (e.g. Ditto/Transform, Unown/Hidden Power, Cosmog/Splash) or <1 move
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
  const simSp = SimDex.getSpecies(species.id);
  const abilitiesObj = (simSp.exists ? simSp.abilities : species.abilities) as unknown as Record<string, string | undefined>;
  const regular = [abilitiesObj['0'], abilitiesObj['1']].filter(
    (ab): ab is string => Boolean(ab && SimDex.getAbility(ab).exists)
  );
  const hidden = abilitiesObj['H'];
  const hasValidHidden = Boolean(hidden && !species.unreleasedHidden && SimDex.getAbility(hidden).exists);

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
  customMoves?: string[];
  uid?: string;
  minIv?: number;
  perfectIvCount?: number;
  rng?: () => number;
}

export function createRogueMon(opts: CreateMonOptions): RogueMonInstance {
  const rand = opts.rng ?? Math.random;
  let species = Dex.species.get(opts.speciesId);
  if (!species.exists || !isSimBattleSpecies(species.id)) {
    // Graceful fallback to base species or Pikachu if an unsupported form is requested
    const base = species.baseSpecies ? Dex.species.get(species.baseSpecies) : null;
    species = base && base.exists && isSimBattleSpecies(base.id) ? base : Dex.species.get('pikachu');
  }

  const minIv = Math.max(0, Math.min(31, opts.minIv ?? 10));
  const ivSpan = 32 - minIv;
  const ivs: StatBlock = {
    hp: minIv + Math.floor(rand() * ivSpan),
    atk: minIv + Math.floor(rand() * ivSpan),
    def: minIv + Math.floor(rand() * ivSpan),
    spa: minIv + Math.floor(rand() * ivSpan),
    spd: minIv + Math.floor(rand() * ivSpan),
    spe: minIv + Math.floor(rand() * ivSpan),
  };

  if (opts.perfectIvCount && opts.perfectIvCount > 0) {
    const shuffled = [...STAT_KEYS].sort(() => rand() - 0.5);
    for (let i = 0; i < Math.min(6, opts.perfectIvCount); i++) {
      ivs[shuffled[i]] = 31;
    }
  }

  const evs: StatBlock = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
  const maxHp = calcMaxHp(species.baseStats.hp, ivs.hp, evs.hp, opts.level);
  const moves =
    opts.customMoves && opts.customMoves.length > 0
      ? (opts.customMoves.map(makeMoveSlot).filter(Boolean) as RogueMoveSlot[])
      : pickDefaultMovesForSpecies(species.id, opts.level);

  const ability = pickLegalAbility(species, rand);
  const nature = NATURES[Math.floor(rand() * NATURES.length)];

  return {
    uid: opts.uid ?? `mon_${Date.now().toString(36)}_${Math.floor(rand() * 1e7).toString(36)}`,
    speciesId: species.id,
    dexNum: species.num,
    name: species.name,
    types: [...species.types],
    level: opts.level,
    exp: expForLevel(opts.level),
    nextLevelExp: expForLevel(opts.level + 1),
    maxHp,
    currentHp: maxHp,
    status: '',
    ability,
    nature,
    item: opts.item && SimDex.getItem(opts.item).exists ? SimDex.getItem(opts.item).name : '',
    shiny: Boolean(opts.shiny),
    ivs,
    evs,
    moves: moves.length > 0 ? moves : pickDefaultMovesForSpecies('pikachu', opts.level),
    pokeball: opts.pokeball ?? 'poke-ball',
    ...(() => {
      const evos = getEligibleEvolutionIds(species.id, opts.level);
      return evos.length > 0
        ? { pendingEvoSpeciesId: evos[0], pendingEvoSpeciesIds: evos }
        : {};
    })(),
  };
}

export function getMonRelearnableMoves(mon: RogueMonInstance): RogueMoveSlot[] {
  const species = Dex.species.get(mon.speciesId);
  const learnset = getSpeciesLevelUpLearnset(species.id || mon.speciesId);
  const currentIds = new Set(mon.moves.map((m) => m.id));
  const seen = new Set<string>();
  const results: Array<{ slot: RogueMoveSlot; lvl: number }> = [];

  for (const [reqLvl, moveId] of learnset) {
    if (reqLvl > mon.level) continue;
    const slot = makeMoveSlot(moveId);
    if (!slot || currentIds.has(slot.id) || seen.has(slot.id)) continue;
    seen.add(slot.id);
    results.push({ slot, lvl: reqLvl });
  }

  results.sort((a, b) => b.slot.basePower - a.slot.basePower || b.lvl - a.lvl);
  return results.slice(0, 14).map((r) => r.slot);
}

export function toShowdownSet(mon: RogueMonInstance) {
  return {
    name: mon.name,
    species: mon.name,
    item: mon.item,
    ability: mon.ability,
    moves: mon.moves.map((m) => m.name),
    nature: mon.nature,
    evs: mon.evs,
    ivs: mon.ivs,
    level: mon.level,
    shiny: mon.shiny,
  };
}
