import { Dex, type Species } from '@pkmn/dex';
import { getMoveDescZh } from '@rogue/assets/client';
import {
  isEvolutionBlockedByUniqueMeta,
  type RogueMonInstance,
  type RogueMoveSlot,
  type UniqueMonMeta,
} from '@rogue/shared';
import {
  getEffectiveSpeciesAbilities,
  getEffectiveSpeciesBaseStats,
  getEffectiveSpeciesTypes,
  getPatchModeMove,
  getPatchModeSpecies,
} from './balancePatch.js';
import { getEffectiveSpeciesBst } from './dexLookup.js';
import { calcMaxHp, expForLevel, getEffectiveLevelUpLearnset, isSimBattleSpecies, makeMoveSlot } from './monFactory.js';

export interface ExpGainResult {
  expGained: number;
  leveledUp: boolean;
  newLevel: number;
  capped: boolean;
  softCapped?: boolean;
  catchupApplied?: boolean;
  overLeveled?: boolean;
  canEvolveTo?: string;
  canEvolveToIds?: string[];
  autoLearnedMoves?: string[];
  queuedLearnMoves?: string[];
}

export interface ExpGainOptions {
  softLevelCap?: number;
  overLevel?: boolean;
  expMult?: number;
  patchMode?: boolean;
}

const PATCH_EVO_ITEM_MAP: Record<string, string> = {
  thunderstone: 'thunder-stone',
  waterstone: 'water-stone',
  firestone: 'fire-stone',
  leafstone: 'leaf-stone',
  icestone: 'ice-stone',
  shinystone: 'shiny-stone',
  sunstone: 'sun-stone',
  moonstone: 'moon-stone',
  duskstone: 'dusk-stone',
  dawnstone: 'dawn-stone',
  metalcoat: 'metal-coat',
  reapercloth: 'reaper-cloth',
  linkcable: 'link-cable',
};

function normalizePatchEvoItemId(raw: string): string {
  const clean = raw.toLowerCase().replace(/[^a-z0-9]/g, '');
  return PATCH_EVO_ITEM_MAP[clean] ?? raw;
}

export interface MoveLearnPreview extends RogueMoveSlot {
  shortDesc: string;
  priority: number;
}

/**
 * Authentic GBA Regional Evolution Artefact overrides (src/rogue_baked.c:297-371)
 */
const REGIONAL_EVO_ITEM_OVERRIDES: Record<string, string> = {
  raichualola: 'alola-stone',
  exeggutoralola: 'alola-stone',
  marowakalola: 'alola-stone',
  weezinggalar: 'galar-stone',
  mrmimegalar: 'galar-stone',
  typhlosionhisui: 'hisui-stone',
  samurotthisui: 'hisui-stone',
  decidueyehisui: 'hisui-stone',
  lilliganthisui: 'hisui-stone',
  braviaryhisui: 'hisui-stone',
  sliggoohisui: 'hisui-stone',
  avalugghisui: 'hisui-stone',
  // GBA Eevee day/night -> Sun/Moon Stone, Kubfu -> Water/Moon Stone, Nosepass -> Thunder Stone, Meltan -> Metal Coat
  espeon: 'sun-stone',
  umbreon: 'moon-stone',
  urshifu: 'moon-stone',
  urshifurapidstrike: 'water-stone',
  probopass: 'thunder-stone',
  melmetal: 'metal-coat',
  kingambit: 'leaders-crest',
  gholdengo: 'gimmighoul-coin',
  kleavor: 'black-augurite',
  ursaluna: 'peat-block',
  armarouge: 'auspicious-armor',
  ceruledge: 'malicious-armor',
  dipplin: 'syrupy-apple',
  archaludon: 'metal-alloy',
  sinistcha: 'unremarkable-teacup',
  sinistchamasterpiece: 'unremarkable-teacup',
};

const CUSTOM_DIRECT_EVOS: Record<string, string[]> = {
  meltan: ['Melmetal'],
  rockruff: ['Lycanroc-Dusk'], // Allow Dusk Lycanroc directly alongside Midday/Midnight
};

const SPECIAL_MOVE_USE_EVOS: Record<string, { moveId: string; fallbackLevel: number }> = {
  annihilape: { moveId: 'ragefist', fallbackLevel: 35 },
  overqwil: { moveId: 'barbbarrage', fallbackLevel: 32 },
  wyrdeer: { moveId: 'psyshieldbash', fallbackLevel: 32 },
};

const AMPED_TOXTRICITY_NATURES = new Set([
  'Hardy', 'Brave', 'Adamant', 'Naughty', 'Docile', 'Impish', 'Lax',
  'Hasty', 'Jolly', 'Naive', 'Rash', 'Sassy', 'Quirky',
]);

const GBA_SPECIAL_LEVEL_OVERRIDES: Record<string, number> = {
  marill: 10,     // GBA rogue_baked.c:246-250 (Azurill -> Marill = Lv.10)
  // 3-stage baby friendship evolutions (BST 270-405 mid-stage; final forms still gated by Evo Stones)
  pikachu: 16,
  clefairy: 16,
  jigglypuff: 16,
  togetic: 16,
  roselia: 16,
  alcremie: 30,   // GBA rogue_baked.c:388-452
  pangoro: 32,
  malamar: 30,
  runerigus: 34,  // GBA rogue_baked.c:253-268
  sirfetchd: 36,  // GBA rogue_baked.c:548-572
  mantine: 36,    // GBA rogue_baked.c:548-572
  goodra: 50,
  goodrahisui: 50,
  pawmot: 20,
  brambleghast: 20,
  rabsca: 20,
  basculegion: 36,
  basculegionf: 36,
  palafin: 38,
  maushold: 25,
  mausholdfour: 25,
  lycanrocdusk: 25,
};

function getRawEvolutionNames(current: Species): string[] {
  const base: string[] = current.evos ? [...current.evos] : [];
  const extra = CUSTOM_DIRECT_EVOS[current.id];
  if (extra) {
    for (const e of extra) {
      if (!base.includes(e)) base.push(e);
    }
  }
  return base;
}

function calcBattleStat(base: number, iv: number, ev: number, level: number, natureMult: number): number {
  const core = Math.floor(((2 * base + iv + Math.floor(ev / 4)) * level) / 100) + 5;
  return Math.floor(core * natureMult);
}

const NATURE_ATK_DEF_MULT: Record<string, { atk: number; def: number }> = {
  Lonely: { atk: 1.1, def: 0.9 },
  Brave: { atk: 1.1, def: 1 },
  Adamant: { atk: 1.1, def: 1 },
  Naughty: { atk: 1.1, def: 1 },
  Bold: { atk: 0.9, def: 1.1 },
  Relaxed: { atk: 1, def: 1.1 },
  Impish: { atk: 1, def: 1.1 },
  Lax: { atk: 1, def: 1.1 },
  Timid: { atk: 0.9, def: 1 },
  Modest: { atk: 0.9, def: 1 },
  Calm: { atk: 0.9, def: 1 },
  Mild: { atk: 1, def: 0.9 },
  Gentle: { atk: 1, def: 0.9 },
  Hasty: { atk: 1, def: 0.9 },
};

const SHOWDOWN_EVO_ITEM_TO_ID: Record<string, string> = {
  'fire stone': 'fire-stone',
  'water stone': 'water-stone',
  'thunder stone': 'thunder-stone',
  'leaf stone': 'leaf-stone',
  'moon stone': 'moon-stone',
  'sun stone': 'sun-stone',
  'shiny stone': 'shiny-stone',
  'dusk stone': 'dusk-stone',
  'dawn stone': 'dawn-stone',
  'ice stone': 'ice-stone',
  "king's rock": 'kings-rock',
  'metal coat': 'metal-coat',
  'dragon scale': 'dragon-scale',
  'up-grade': 'upgrade',
  upgrade: 'upgrade',
  'dubious disc': 'dubious-disc',
  protector: 'protector',
  electirizer: 'electirizer',
  magmarizer: 'magmarizer',
  'reaper cloth': 'reaper-cloth',
  'prism scale': 'prism-scale',
  'razor claw': 'razor-claw',
  'razor fang': 'razor-fang',
  'oval stone': 'oval-stone',
  'whipped dream': 'whipped-dream',
  sachet: 'sachet',
  'deep sea tooth': 'deep-sea-tooth',
  'deep sea scale': 'deep-sea-scale',
  'sweet apple': 'sweet-apple',
  'tart apple': 'tart-apple',
  'cracked pot': 'cracked-pot',
  'chipped pot': 'cracked-pot',
  'black augurite': 'black-augurite',
  'peat block': 'peat-block',
  'auspicious armor': 'auspicious-armor',
  'malicious armor': 'malicious-armor',
  'galarica cuff': 'galarica-cuff',
  'galarica wreath': 'galarica-wreath',
  'syrupy apple': 'syrupy-apple',
  'metal alloy': 'metal-alloy',
  'unremarkable teacup': 'unremarkable-teacup',
  'masterpiece teacup': 'unremarkable-teacup',
};

/**
 * Maps a target evolution species to its authentic GBA evolution item ID (or null if level-up/friendship).
 */
export function getRequiredEvoItemId(targetSpecies: Species): string | null {
  if (REGIONAL_EVO_ITEM_OVERRIDES[targetSpecies.id]) {
    return REGIONAL_EVO_ITEM_OVERRIDES[targetSpecies.id];
  }
  if (targetSpecies.evoItem) {
    const mapped = SHOWDOWN_EVO_ITEM_TO_ID[targetSpecies.evoItem.toLowerCase()];
    if (mapped) return mapped;
    return targetSpecies.evoItem.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  }
  if (targetSpecies.evoType === 'trade') {
    return 'link-cable';
  }
  return null;
}

/**
 * Returns true if evolving into `targetSpecies` requires an Evolution Stone, Link Cable (trade),
 * Regional Artefact, or held item in GBA Emerald Rogue (not pure level-up).
 */
export function isItemOrTradeEvolution(targetSpecies: Species): boolean {
  if (REGIONAL_EVO_ITEM_OVERRIDES[targetSpecies.id]) {
    return true;
  }
  return (
    targetSpecies.evoType === 'useItem' ||
    targetSpecies.evoType === 'trade' ||
    targetSpecies.evoType === 'levelHold' ||
    Boolean(targetSpecies.evoItem)
  );
}

/**
 * Computes the effective Rogue evolution level threshold for any target evolution.
 * Authentic GBA: Stone/Trade/Held-item evolutions strictly require their item (never bypass via free level-up).
 */
export function getEffectiveEvoLevel(
  currentSpecies: Species,
  targetSpecies: Species,
  mon?: RogueMonInstance,
  patchMode?: boolean
): number {
  const patchEvos = getPatchModeSpecies(currentSpecies.id, patchMode)?.ev;
  if (patchEvos && patchEvos.length > 0) {
    const hit = patchEvos.find((e) => e.to === targetSpecies.id);
    if (hit) {
      if (hit.item) return 999; // Strictly item-triggered in Patch Mode (e.g. Eevee -> Shiny Stone Sylveon, Rockruff -> Sun/Moon/Dusk Stone)
      if (typeof hit.lvl === 'number' && hit.lvl > 0) return hit.lvl;
      if (hit.move) {
        if (mon && mon.moves.some((m) => m.id === hit.move)) return 15;
        return 38;
      }
      if (hit.friend) return 20;
    }
  }

  if (isItemOrTradeEvolution(targetSpecies)) {
    return 999; // Strictly item-triggered (GBA rogue_baked.c:491-499)
  }

  // Shedinja is NEVER a selectable direct evolution; it auto-clones on Nincada -> Ninjask
  if (targetSpecies.id === 'shedinja') {
    return 999;
  }

  // Authentic GBA Sylveon (rogue_baked.c:574-576): strictly requires knowing a Fairy-type move!
  if (targetSpecies.id === 'sylveon') {
    if (!mon) return 999;
    return mon.moves.some((m) => m.type === 'Fairy') ? 15 : 999;
  }

  // Authentic GBA explicit special level overrides (Azurill 10, Alcremie 30, Runerigus 34, Sirfetch'd/Mantine 36, Palafin 38, etc.)
  if (GBA_SPECIAL_LEVEL_OVERRIDES[targetSpecies.id] !== undefined) {
    return GBA_SPECIAL_LEVEL_OVERRIDES[targetSpecies.id];
  }

  // Hisui & Gen 9 move-use evolutions (Annihilape / Overqwil / Wyrdeer): evolve early when knowing move, else GBA fallback level
  const specialMoveEvo = SPECIAL_MOVE_USE_EVOS[targetSpecies.id];
  if (specialMoveEvo) {
    if (mon && mon.moves.some((m) => m.id === specialMoveEvo.moveId)) {
      return 20;
    }
    return specialMoveEvo.fallbackLevel;
  }

  // Authentic GBA Move-based evolutions (evoType === 'levelMove'):
  // Evolve immediately if knowing the required move, OR fallback to GBA ModifyKnowMoveEvo max(38, learnLvl)
  if (targetSpecies.evoType === 'levelMove') {
    const reqMoveId = (targetSpecies.evoMove ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
    if (mon && reqMoveId && mon.moves.some((m) => m.id === reqMoveId)) {
      return typeof targetSpecies.evoLevel === 'number' && targetSpecies.evoLevel > 0
        ? targetSpecies.evoLevel
        : 20;
    }
    const learnEntry = reqMoveId
      ? getEffectiveLevelUpLearnset(currentSpecies.id).find(([, mvId]) => mvId === reqMoveId)
      : undefined;
    const gbaFallback = Math.max(38, learnEntry ? learnEntry[0] : 38);
    return typeof targetSpecies.evoLevel === 'number' && targetSpecies.evoLevel > gbaFallback
      ? targetSpecies.evoLevel
      : gbaFallback;
  }

  if (typeof targetSpecies.evoLevel === 'number' && targetSpecies.evoLevel > 0) {
    return targetSpecies.evoLevel;
  }

  // Authentic GBA Friendship evolutions (non-Eevee, rogue_baked.c:486-489): uniformly Lv.30 (Azurill handled above at Lv.10)
  if (targetSpecies.evoType === 'levelFriendship') {
    return 30;
  }

  // Never let unknown 'other' / 'levelExtra' evolutions leak into free Lv.28 auto-evolution!
  if (targetSpecies.evoType === 'other' || targetSpecies.evoType === 'levelExtra') {
    return 999;
  }

  // Baby -> Basic stage fallback
  if (targetSpecies.evos && targetSpecies.evos.length > 0 && !currentSpecies.prevo) {
    return 16;
  }

  // 3-stage final evolution fallback
  if (currentSpecies.prevo) {
    return Math.max(32, (currentSpecies.evoLevel ?? 18) + 12);
  }

  return 30;
}

/**
 * Returns all valid battle-compatible evolution target species IDs that `speciesId` qualifies for at `level`.
 */
export function getEligibleEvolutionIds(
  speciesId: string,
  level: number,
  mon?: RogueMonInstance,
  patchMode?: boolean
): string[] {
  if (isEvolutionBlockedByUniqueMeta(mon?.uniqueMeta)) {
    return [];
  }
  // Held Everstone suppresses level-up evolution
  if (mon?.item && mon.item.toLowerCase().replace(/[^a-z0-9]/g, '') === 'everstone') {
    return [];
  }
  const current = Dex.species.get(speciesId);
  const rawEvos = current.exists ? getRawEvolutionNames(current) : [];
  if (!current.exists || rawEvos.length === 0) {
    return [];
  }

  const eligible: string[] = [];
  for (const evoName of rawEvos) {
    const target = Dex.species.get(evoName);
    if (!target.exists || (target.isNonstandard && target.isNonstandard !== 'Past')) continue;
    if (!isSimBattleSpecies(target.id)) continue;

    // Authentic Tyrogue Atk vs Def split at Lv.20
    if (current.id === 'tyrogue' && mon) {
      const mult = NATURE_ATK_DEF_MULT[mon.nature] ?? { atk: 1, def: 1 };
      const curStats = getEffectiveSpeciesBaseStats(current.id, patchMode);
      const atkStat = calcBattleStat(curStats.atk, mon.ivs.atk, mon.evs.atk, level, mult.atk);
      const defStat = calcBattleStat(curStats.def, mon.ivs.def, mon.evs.def, level, mult.def);
      if (target.id === 'hitmonlee' && !(atkStat > defStat)) continue;
      if (target.id === 'hitmonchan' && !(atkStat < defStat)) continue;
      if (target.id === 'hitmontop' && !(atkStat === defStat)) continue;
    }

    // Authentic Toxel nature split (Amped vs Low-Key)
    if (current.id === 'toxel' && mon) {
      const isAmped = AMPED_TOXTRICITY_NATURES.has(mon.nature);
      if (target.id === 'toxtricity' && !isAmped) continue;
      if (target.id === 'toxtricitylowkey' && isAmped) continue;
    }

    const reqLevel = getEffectiveEvoLevel(current, target, mon, patchMode);
    if (level >= reqLevel) {
      eligible.push(target.id);
    }
  }
  return eligible;
}

export function refreshPendingEvolutions(mon: RogueMonInstance, patchMode?: boolean): string[] {
  const eligible = getEligibleEvolutionIds(mon.speciesId, mon.level, mon, patchMode);
  if (eligible.length > 0) {
    mon.pendingEvoSpeciesIds = eligible;
    mon.pendingEvoSpeciesId = eligible[0];
  } else {
    mon.pendingEvoSpeciesIds = undefined;
    mon.pendingEvoSpeciesId = undefined;
  }
  return eligible;
}

/**
 * Always re-validates live against `getEligibleEvolutionIds` so stale pre-fix `pendingEvoSpeciesIds`
 * caches can NEVER trigger item/trade evolutions without their required item!
 */
export function getMonPendingEvoIds(mon: RogueMonInstance, patchMode?: boolean): string[] {
  if (mon.currentHp <= 0) return [];
  return getEligibleEvolutionIds(mon.speciesId, mon.level, mon, patchMode);
}

/**
 * Authentic GBA CreateShedinja (src/evolution_scene.c:556-602):
 * Clones a Nincada evolving into Ninjask into a 1-HP Shedinja when an empty party slot is available.
 */
export function createShedinjaClone(sourceNincada: RogueMonInstance): RogueMonInstance | null {
  const shed = Dex.species.get('shedinja');
  if (!shed.exists || !isSimBattleSpecies('shedinja')) return null;
  return {
    ...structuredClone(sourceNincada),
    uid: `shed_${sourceNincada.uid}_${Date.now().toString(36).slice(-4)}`,
    speciesId: shed.id,
    dexNum: shed.num,
    name: shed.name,
    types: [...shed.types],
    ability: shed.abilities[0] || 'Wonder Guard',
    abilitySlot: '0',
    maxHp: 1,
    currentHp: 1,
    status: '',
    item: '',
    uniqueMeta: undefined,
    pendingEvoSpeciesId: undefined,
    pendingEvoSpeciesIds: undefined,
    pendingLearnMoves: undefined,
  };
}

export function getMoveLearnPreview(moveId: string, patchMode = false): MoveLearnPreview | null {
  const slot = makeMoveSlot(moveId, patchMode);
  if (!slot) return null;
  const dexMv = Dex.moves.get(slot.id);
  const pm = patchMode ? getPatchModeMove(slot.id, true) : undefined;
  return {
    ...slot,
    shortDesc: getMoveDescZh(slot.id, dexMv.exists ? dexMv.shortDesc : ''),
    priority: typeof pm?.prio === 'number' ? pm.prio : dexMv.exists ? dexMv.priority : 0,
  };
}

function enqueueOrAutoLearnMove(
  mon: RogueMonInstance,
  moveId: string,
  autoLearned: string[],
  queued: string[],
  prioritize = false,
  patchMode = false
) {
  const slot = makeMoveSlot(moveId, patchMode);
  if (!slot) return;
  if (mon.moves.some((m) => m.id === slot.id)) return;

  if (mon.moves.length < 4) {
    mon.moves.push(slot);
    autoLearned.push(slot.id);
    return;
  }

  const pending = Array.isArray(mon.pendingLearnMoves) ? [...mon.pendingLearnMoves] : [];
  if (pending.includes(slot.id)) return;
  const MAX_PENDING_MOVES = 6;
  if (pending.length < MAX_PENDING_MOVES) {
    if (prioritize) pending.unshift(slot.id);
    else pending.push(slot.id);
    mon.pendingLearnMoves = pending;
    queued.push(slot.id);
  } else if (prioritize) {
    pending.pop();
    pending.unshift(slot.id);
    mon.pendingLearnMoves = pending;
    queued.push(slot.id);
  }
}

export function learnOrReplaceMove(
  mon: RogueMonInstance,
  moveId: string,
  replaceSlotIndex: number | 'skip',
  patchMode = false
): boolean {
  const slot = makeMoveSlot(moveId, patchMode);
  const cleanId = slot?.id ?? moveId.toLowerCase().replace(/[^a-z0-9]/g, '');
  const pending = Array.isArray(mon.pendingLearnMoves) ? [...mon.pendingLearnMoves] : [];
  const nextPending = pending.filter((id) => id !== cleanId);

  if (replaceSlotIndex === 'skip') {
    mon.pendingLearnMoves = nextPending.length > 0 ? nextPending : undefined;
    return true;
  }

  if (!slot) return false;
  if (mon.moves.some((m) => m.id === slot.id)) {
    mon.pendingLearnMoves = nextPending.length > 0 ? nextPending : undefined;
    return true;
  }

  if (mon.moves.length < 4) {
    mon.moves.push(slot);
  } else if (replaceSlotIndex >= 0 && replaceSlotIndex < mon.moves.length) {
    mon.moves[replaceSlotIndex] = slot;
  } else {
    return false;
  }

  mon.pendingLearnMoves = nextPending.length > 0 ? nextPending : undefined;
  return true;
}

export function calculateDefeatExp(defeatedLevel: number, defeatedBst: number, isTrainer: boolean): number {
  const baseYield = Math.max(50, Math.round(defeatedBst * 0.35));
  const trainerBonus = isTrainer ? 1.5 : 1.0;
  return Math.max(15, Math.floor((baseYield * defeatedLevel * trainerBonus) / 5));
}

export function applyExpGain(
  mon: RogueMonInstance,
  amount: number,
  levelCap: number,
  options?: ExpGainOptions
): ExpGainResult {
  const hardCap = Math.min(100, Math.max(5, Math.floor(levelCap)));
  const softCap = Math.min(hardCap, Math.max(5, Math.floor(options?.softLevelCap ?? hardCap)));
  const allowOverLevel = Boolean(options?.overLevel);

  const patchMode = Boolean(options?.patchMode);

  if (mon.currentHp <= 0 || mon.level >= 100) {
    const existing = getMonPendingEvoIds(mon, patchMode);
    return {
      expGained: 0,
      leveledUp: false,
      newLevel: mon.level,
      capped: mon.level >= hardCap,
      canEvolveTo: existing[0],
      canEvolveToIds: existing,
    };
  }

  let effectiveAmount = Math.max(0, Math.floor(amount));
  let maxTargetLevel = softCap;
  let catchupApplied = false;
  let overLeveled = false;

  if (mon.level < softCap) {
    // Authentic Emerald Rogue 2.0 catch-up EXP (rogue_controller.c:851-857):
    // Under the current soft level cap, immediately award enough EXP to reach softCap.
    const neededForSoftCap = Math.max(0, expForLevel(softCap) - mon.exp);
    if (neededForSoftCap > effectiveAmount) {
      effectiveAmount = neededForSoftCap;
      catchupApplied = true;
    }
    maxTargetLevel = softCap;
  } else if (mon.level < hardCap) {
    // Reached current soft cap (rogue_controller.c:849-858): pause EXP until post-battle soft cap rises.
    const existing = refreshPendingEvolutions(mon, patchMode);
    return {
      expGained: 0,
      leveledUp: false,
      newLevel: mon.level,
      capped: true,
      softCapped: true,
      canEvolveTo: undefined,
      canEvolveToIds: existing,
    };
  } else if (allowOverLevel) {
    // Authentic CONFIG_TOGGLE_OVER_LVL (rogue_controller.c:861-864): 34% of next level per KO (scaled by EXP Charm / Wally card).
    const currLvExp = expForLevel(mon.level);
    const nextLvExp = expForLevel(mon.level + 1);
    const mult = Math.max(0.5, options?.expMult ?? 1);
    effectiveAmount = Math.max(1, Math.floor((nextLvExp - currLvExp) * 0.34 * mult));
    maxTargetLevel = 100;
    overLeveled = true;
  } else {
    const existing = refreshPendingEvolutions(mon, patchMode);
    return {
      expGained: 0,
      leveledUp: false,
      newLevel: mon.level,
      capped: true,
      canEvolveTo: undefined,
      canEvolveToIds: existing,
    };
  }

  const oldLevel = mon.level;
  const prevEligibleCount = getMonPendingEvoIds(mon, patchMode).length;
  mon.exp += effectiveAmount;
  let leveledUp = false;

  while (mon.level < maxTargetLevel && mon.level < 100 && mon.exp >= mon.nextLevelExp) {
    mon.level += 1;
    mon.nextLevelExp = expForLevel(mon.level + 1);
    leveledUp = true;

    const baseStats = getEffectiveSpeciesBaseStats(mon.speciesId, options?.patchMode);
    const oldMaxHp = mon.maxHp;
    const newMaxHp = calcMaxHp(baseStats.hp, mon.ivs.hp, mon.evs.hp, mon.level);
    mon.maxHp = newMaxHp;
    if (mon.currentHp > 0) {
      mon.currentHp = Math.min(newMaxHp, mon.currentHp + Math.max(1, newMaxHp - oldMaxHp));
    }
  }

  // Prevent overflow EXP past softCap/hardCap when not currently over-leveling
  if (!overLeveled && mon.level >= maxTargetLevel && mon.level < 100) {
    const capFloor = expForLevel(mon.level);
    if (mon.exp > capFloor) {
      mon.exp = capFloor;
    }
  }

  const autoLearnedMoves: string[] = [];
  const queuedLearnMoves: string[] = [];

  if (leveledUp) {
    const learnset = getEffectiveLevelUpLearnset(mon.speciesId, patchMode);
    for (const [reqLvl, moveId] of learnset) {
      if (reqLvl > oldLevel && reqLvl <= mon.level) {
        enqueueOrAutoLearnMove(mon, moveId, autoLearnedMoves, queuedLearnMoves, false, patchMode);
      }
    }
  }

  const eligible = refreshPendingEvolutions(mon, options?.patchMode);
  const newlyUnlockedEvo = eligible.length > 0 && prevEligibleCount === 0 ? eligible[0] : undefined;

  return {
    expGained: effectiveAmount,
    leveledUp,
    newLevel: mon.level,
    capped: !allowOverLevel && mon.level >= maxTargetLevel,
    softCapped: !allowOverLevel && mon.level >= softCap && mon.level < hardCap,
    catchupApplied,
    overLeveled,
    canEvolveTo: newlyUnlockedEvo,
    canEvolveToIds: eligible,
    autoLearnedMoves,
    queuedLearnMoves,
  };
}

/**
 * Exact +1 level-up for Rare Candy (bypasses both soft-cap catch-up multi-level jumps
 * and the 34% battle over-level EXP clamp so 1 candy ALWAYS equals strictly +1 level).
 */
export function applyRareCandyLevelUp(
  mon: RogueMonInstance,
  maxLevel: number,
  patchMode?: boolean
): ExpGainResult {
  const cap = Math.min(100, Math.max(5, Math.floor(maxLevel)));
  if (mon.currentHp <= 0 || mon.level >= cap || mon.level >= 100) {
    const existing = refreshPendingEvolutions(mon, patchMode);
    return {
      expGained: 0,
      leveledUp: false,
      newLevel: mon.level,
      capped: mon.level >= cap,
      canEvolveTo: existing[0],
      canEvolveToIds: existing,
    };
  }

  const oldLevel = mon.level;
  const nextLevel = oldLevel + 1;
  const prevEligibleCount = getMonPendingEvoIds(mon, patchMode).length;
  const targetExp = expForLevel(nextLevel);
  const expGained = Math.max(1, targetExp - mon.exp);

  mon.level = nextLevel;
  mon.exp = targetExp;
  mon.nextLevelExp = expForLevel(nextLevel + 1);

  const baseStats = getEffectiveSpeciesBaseStats(mon.speciesId, patchMode);
  const oldMaxHp = mon.maxHp;
  const newMaxHp = calcMaxHp(baseStats.hp, mon.ivs.hp, mon.evs.hp, mon.level);
  mon.maxHp = newMaxHp;
  if (mon.currentHp > 0) {
    mon.currentHp = Math.min(newMaxHp, mon.currentHp + Math.max(1, newMaxHp - oldMaxHp));
  }

  const autoLearnedMoves: string[] = [];
  const queuedLearnMoves: string[] = [];
  const learnset = getEffectiveLevelUpLearnset(mon.speciesId, patchMode);
  for (const [reqLvl, moveId] of learnset) {
    if (reqLvl > oldLevel && reqLvl <= mon.level) {
      enqueueOrAutoLearnMove(mon, moveId, autoLearnedMoves, queuedLearnMoves, false, patchMode);
    }
  }

  const eligible = refreshPendingEvolutions(mon, patchMode);
  const newlyUnlockedEvo = eligible.length > 0 && prevEligibleCount === 0 ? eligible[0] : undefined;

  return {
    expGained,
    leveledUp: true,
    newLevel: mon.level,
    capped: mon.level >= cap,
    canEvolveTo: newlyUnlockedEvo,
    canEvolveToIds: eligible,
    autoLearnedMoves,
    queuedLearnMoves,
  };
}

/**
 * Returns direct battle-compatible evolution targets along with their exact required GBA Evo Item ID.
 */
export function getItemEvolutionsForMon(
  speciesId: string,
  patchMode?: boolean,
  uniqueMeta?: UniqueMonMeta
): Array<{ targetSpeciesId: string; itemId: string }> {
  if (isEvolutionBlockedByUniqueMeta(uniqueMeta)) {
    return [];
  }
  const current = Dex.species.get(speciesId);
  const rawEvos = current.exists ? getRawEvolutionNames(current) : [];
  if (!current.exists || rawEvos.length === 0) {
    return [];
  }
  const patchEvos = getPatchModeSpecies(current.id, patchMode)?.ev;
  const patchByTarget = patchEvos ? new Map(patchEvos.map((e) => [e.to, e])) : null;

  const out: Array<{ targetSpeciesId: string; itemId: string }> = [];
  for (const evoName of rawEvos) {
    const target = Dex.species.get(evoName);
    if (!target.exists || (target.isNonstandard && target.isNonstandard !== 'Past')) continue;
    if (!isSimBattleSpecies(target.id)) continue;
    const patchHit = patchByTarget?.get(target.id);
    if (patchHit) {
      if (patchHit.item) {
        out.push({ targetSpeciesId: target.id, itemId: normalizePatchEvoItemId(patchHit.item) });
      }
      continue;
    }
    const reqItem = getRequiredEvoItemId(target);
    if (!reqItem) continue;
    out.push({ targetSpeciesId: target.id, itemId: reqItem });
  }
  return out;
}

/**
 * Returns direct battle-compatible evolution targets that legitimately evolve via
 * Evolution Stone / Link Cable / Regional Artefact / Held-Item catalyst.
 */
export function getItemEvolutionIds(
  speciesId: string,
  evoItemId?: string,
  patchMode?: boolean,
  uniqueMeta?: UniqueMonMeta
): string[] {
  const pairs = getItemEvolutionsForMon(speciesId, patchMode, uniqueMeta);
  if (!evoItemId || evoItemId === 'evo-stone') {
    return pairs.map((p) => p.targetSpeciesId);
  }
  return pairs.filter((p) => p.itemId === evoItemId).map((p) => p.targetSpeciesId);
}

export interface HubEvolutionOption {
  targetSpeciesId: string;
  kind: 'level' | 'item';
  reqLevel?: number;
  itemId?: string;
  requiresFairyMove?: boolean;
  eligible: boolean;
  blockedByEverstone?: boolean;
}

/**
 * Returns all valid direct evolution paths (level/friendship/move + evolution stone/item)
 * for a Hub PC partner at `hubLevel`, sharing one canonical truth between server and Web UI.
 */
export function getHubEvolutionOptions(
  speciesId: string,
  hubLevel: number,
  opts?: {
    mon?: RogueMonInstance;
    uniqueMeta?: UniqueMonMeta;
    item?: string;
    evoItemBag?: Record<string, number>;
    patchMode?: boolean;
  }
): HubEvolutionOption[] {
  const effectiveUniqueMeta = opts?.uniqueMeta ?? opts?.mon?.uniqueMeta;
  if (isEvolutionBlockedByUniqueMeta(effectiveUniqueMeta)) return [];
  const current = Dex.species.get(speciesId);
  const rawEvos = current.exists ? getRawEvolutionNames(current) : [];
  if (!current.exists || rawEvos.length === 0) return [];

  const patchMode = Boolean(opts?.patchMode);
  const heldKey = (opts?.mon?.item || opts?.item || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const holdingEverstone = heldKey === 'everstone';
  const eligibleLevelIds = new Set(getEligibleEvolutionIds(speciesId, hubLevel, opts?.mon, patchMode));
  const itemByTarget = new Map(
    getItemEvolutionsForMon(speciesId, patchMode, effectiveUniqueMeta).map((p) => [p.targetSpeciesId, p.itemId])
  );

  const out: HubEvolutionOption[] = [];
  for (const evoName of rawEvos) {
    const target = Dex.species.get(evoName);
    if (!target.exists || (target.isNonstandard && target.isNonstandard !== 'Past')) continue;
    if (!isSimBattleSpecies(target.id) || target.id === 'shedinja') continue;

    const reqItem = itemByTarget.get(target.id);
    if (reqItem) {
      const stock = opts?.evoItemBag?.[reqItem] ?? 0;
      out.push({
        targetSpeciesId: target.id,
        kind: 'item',
        itemId: reqItem,
        eligible: stock > 0,
      });
      continue;
    }

    if (current.id === 'toxel' && opts?.mon) {
      const isAmped = AMPED_TOXTRICITY_NATURES.has(opts.mon.nature);
      if (target.id === 'toxtricity' && !isAmped) continue;
      if (target.id === 'toxtricitylowkey' && isAmped) continue;
    }

    if (target.id === 'sylveon') {
      const knowsFairy = Boolean(opts?.mon?.moves.some((m) => m.type === 'Fairy'));
      out.push({
        targetSpeciesId: target.id,
        kind: 'level',
        reqLevel: 15,
        requiresFairyMove: true,
        eligible: !holdingEverstone && knowsFairy && hubLevel >= 15 && eligibleLevelIds.has(target.id),
        ...(holdingEverstone ? { blockedByEverstone: true } : {}),
      });
      continue;
    }

    const reqLevel = getEffectiveEvoLevel(current, target, opts?.mon, patchMode);
    if (reqLevel >= 999) continue;

    out.push({
      targetSpeciesId: target.id,
      kind: 'level',
      reqLevel,
      eligible: !holdingEverstone && eligibleLevelIds.has(target.id),
      ...(holdingEverstone ? { blockedByEverstone: true } : {}),
    });
  }
  return out;
}

/**
 * Returns ALL direct battle-compatible evolution targets for a species.
 */
export function getDirectEvolutionIds(speciesId: string): string[] {
  const current = Dex.species.get(speciesId);
  const rawEvos = current.exists ? getRawEvolutionNames(current) : [];
  if (!current.exists || rawEvos.length === 0) {
    return [];
  }
  const out: string[] = [];
  for (const evoName of rawEvos) {
    const target = Dex.species.get(evoName);
    if (!target.exists || (target.isNonstandard && target.isNonstandard !== 'Past')) continue;
    if (!isSimBattleSpecies(target.id)) continue;
    out.push(target.id);
  }
  return out;
}

export function evolveRogueMon(
  mon: RogueMonInstance,
  targetSpeciesId?: string,
  useEvoStone = false,
  evoItemId?: string,
  patchMode?: boolean
): boolean {
  // Never allow fainted Pokemon to evolve & self-revive (also protects curse_release_fainted)
  if (mon.currentHp <= 0) return false;
  if (isEvolutionBlockedByUniqueMeta(mon.uniqueMeta)) return false;

  const candidates = useEvoStone
    ? getItemEvolutionIds(mon.speciesId, evoItemId, patchMode, mon.uniqueMeta)
    : getMonPendingEvoIds(mon, patchMode);
  if (candidates.length === 0) return false;

  const chosenId = targetSpeciesId
    ? candidates.find((id) => id === targetSpeciesId.toLowerCase().replace(/[^a-z0-9]/g, '')) ??
      (candidates.includes(targetSpeciesId) ? targetSpeciesId : undefined)
    : candidates[0];

  if (!chosenId) return false;

  const prevSpeciesId = mon.speciesId;
  const prevMovesSet = new Set(getEffectiveLevelUpLearnset(prevSpeciesId, patchMode).map(([, m]) => m));

  const target = Dex.species.get(chosenId);
  if (!target.exists || !isSimBattleSpecies(target.id)) return false;

  const prevSpecies = Dex.species.get(prevSpeciesId);
  const targetStats = getEffectiveSpeciesBaseStats(target.id, patchMode);
  const targetTypes = getEffectiveSpeciesTypes(target.id, patchMode);
  const targetAbilities = getEffectiveSpeciesAbilities(target.id, patchMode);
  const prevAbilities = getEffectiveSpeciesAbilities(prevSpeciesId, patchMode);
  const oldMaxHp = mon.maxHp;
  const newMaxHp = calcMaxHp(targetStats.hp, mon.ivs.hp, mon.evs.hp, mon.level);

  // Preserve original ability slot (0 / 1 / H) across evolution, AND ALWAYS preserve explicit Unique Lab exoticAbility
  let nextAbility = targetAbilities[0] || mon.ability;
  let resolvedSlot: '0' | '1' | 'H' = mon.abilitySlot ?? '0';
  if (mon.uniqueMeta?.exoticAbility) {
    nextAbility = mon.uniqueMeta.exoticAbility;
  } else if (prevSpecies.exists) {
    const prevSlot = (['0', '1', 'H'] as const).find(
      (k) => prevAbilities[k] && prevAbilities[k] === mon.ability
    );
    if (!prevSlot && mon.ability) {
      // Legacy exotic ability without uniqueMeta: preserve verbatim across evolution!
      nextAbility = mon.ability;
    } else {
      if (prevSlot === '0' || prevSlot === '1' || prevSlot === 'H') {
        resolvedSlot = prevSlot;
      }
      if (resolvedSlot && targetAbilities[resolvedSlot]) {
        nextAbility = targetAbilities[resolvedSlot]!;
      } else if (prevSlot === 'H' && targetAbilities.H) {
        nextAbility = targetAbilities.H;
      }
    }
  }

  mon.speciesId = target.id;
  mon.dexNum = target.num;
  mon.name = target.name;
  mon.types = [...targetTypes];
  mon.ability = nextAbility;
  mon.abilitySlot = resolvedSlot;
  mon.bst = patchMode
    ? targetStats.hp + targetStats.atk + targetStats.def + targetStats.spa + targetStats.spd + targetStats.spe
    : getEffectiveSpeciesBst(mon.speciesId, mon.item, mon.ability);
  if (mon.gigantamax && !target.canGigantamax) {
    mon.gigantamax = undefined;
  }
  mon.maxHp = newMaxHp;
  if (mon.currentHp > 0) {
    mon.currentHp = Math.min(newMaxHp, mon.currentHp + Math.max(0, newMaxHp - oldMaxHp));
  }

  // Check newly available signature / STAB moves upon evolution;
  // filter out Lv.1 high-power relearn moves (>65 BP) at low/mid levels to match GBA pacing
  const newLearnset = getEffectiveLevelUpLearnset(target.id, patchMode);
  const newSpeciesTypes = new Set<string>(targetTypes);
  const evoCandidateMoves = newLearnset
    .filter(([lvl, mvId]) => lvl <= mon.level && !prevMovesSet.has(mvId) && !mon.moves.some((m) => m.id === mvId))
    .map(([lvl, mvId]) => ({ lvl, slot: makeMoveSlot(mvId, patchMode) }))
    .filter((x): x is { lvl: number; slot: RogueMoveSlot } => Boolean(x.slot))
    .filter(({ lvl, slot }) => !(lvl <= 1 && mon.level < 35 && slot.basePower > 65))
    .sort((a, b) => {
      const aStab = newSpeciesTypes.has(a.slot.type) ? 1 : 0;
      const bStab = newSpeciesTypes.has(b.slot.type) ? 1 : 0;
      return bStab - aStab || b.slot.basePower - a.slot.basePower || b.lvl - a.lvl;
    });

  const autoDummy: string[] = [];
  const queueDummy: string[] = [];
  for (const cand of evoCandidateMoves.slice(0, 2)) {
    enqueueOrAutoLearnMove(mon, cand.slot.id, autoDummy, queueDummy, true, patchMode);
  }

  refreshPendingEvolutions(mon, patchMode);
  return true;
}

/**
 * Checks whether `targetSpeciesId` is reachable from `fromSpeciesId` via 1..maxSteps legal level-up evolutions
 * at or below `level` (fixes multi-stage catch-up EXP jumps like Caterpie Lv.5 -> Metapod -> Butterfree Lv.12).
 */
export function isReachableLevelEvolution(
  fromSpeciesId: string,
  targetSpeciesId: string,
  level: number,
  mon?: RogueMonInstance,
  maxSteps = 2,
  patchMode = false
): boolean {
  const cleanFrom = fromSpeciesId.toLowerCase().replace(/[^a-z0-9]/g, '');
  const cleanTarget = targetSpeciesId.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (cleanFrom === cleanTarget) return true;
  const queue: Array<{ id: string; depth: number }> = [{ id: cleanFrom, depth: 0 }];
  const visited = new Set<string>([cleanFrom]);
  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (cur.depth >= maxSteps) continue;
    const nexts = getEligibleEvolutionIds(cur.id, level, cur.depth === 0 ? mon : undefined, patchMode);
    for (const nextId of nexts) {
      if (nextId === cleanTarget) return true;
      if (!visited.has(nextId)) {
        visited.add(nextId);
        queue.push({ id: nextId, depth: cur.depth + 1 });
      }
    }
  }
  return false;
}

/**
 * Authentic Keldeo Resolute Forme sync: switches Keldeo <-> Keldeo-Resolute when knowing Secret Sword.
 */
export function syncKeldeoResoluteForm(mon: RogueMonInstance): boolean {
  const cleanId = mon.speciesId.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (cleanId !== 'keldeo' && cleanId !== 'keldeoresolute') return false;
  const knowsSecretSword = mon.moves.some((m) => m.id === 'secretsword');
  const desiredId = knowsSecretSword ? 'keldeoresolute' : 'keldeo';
  if (cleanId === desiredId) return false;
  const target = Dex.species.get(desiredId);
  if (!target.exists || !isSimBattleSpecies(target.id)) return false;
  mon.speciesId = target.id;
  mon.name = target.name;
  mon.types = [...target.types];
  return true;
}

/**
 * Changes a Pokémon's battle form (Rotom, Shaymin, Genies, Hoopa, Deoxys, Oricorio, Kyurem, Necrozma, Zygarde Cube, Calyrex).
 * Supports `:pc` suffix on Zygarde targets (`zygarde:pc`, `zygarde10:pc`) to enable Power Construct!
 */
export interface DexEvolutionEdge {
  fromId: string;
  toId: string;
  kind: 'level' | 'item' | 'move' | 'special';
  reqLevel?: number;
  earlyMoveLevel?: number;
  itemId?: string;
  reqMoveId?: string;
  requiresFairyMove?: boolean;
  noteZh?: string;
}

const DEX_EVO_TREE_CACHE = new Map<string, DexEvolutionEdge[]>();

/**
 * Builds the complete family evolution tree for any species (walking back to its root prevo,
 * then traversing all forward branches) with exact Emerald Rogue evolution conditions.
 */
export function getDexSpeciesEvolutionTree(
  speciesId: string,
  patchMode = false
): DexEvolutionEdge[] {
  const inputSp = Dex.species.get(speciesId);
  if (!inputSp.exists) return [];

  // For Mega/Primal/battle-only forms, inspect the underlying base species' evolution line
  let root = inputSp;
  if (root.battleOnly && root.baseSpecies) {
    const base = Dex.species.get(root.baseSpecies);
    if (base.exists) root = base;
  }
  let guard = 0;
  while (root.prevo && guard++ < 4) {
    const pre = Dex.species.get(root.prevo);
    if (!pre.exists) break;
    root = pre;
  }

  const cacheKey = `${root.id}:${patchMode ? 1 : 0}`;
  const cached = DEX_EVO_TREE_CACHE.get(cacheKey);
  if (cached) return cached;

  const edges: DexEvolutionEdge[] = [];
  const visited = new Set<string>([root.id]);
  const queue: string[] = [root.id];

  while (queue.length > 0) {
    const curId = queue.shift()!;
    const curSp = Dex.species.get(curId);
    if (!curSp.exists) continue;
    const patchEvos = patchMode ? getPatchModeSpecies(curSp.id, true)?.ev : undefined;
    const rawEvos = getRawEvolutionNames(curSp);
    const seenTargets = new Set<string>();
    const evoCandidates: string[] = [...rawEvos];
    if (patchEvos) {
      for (const pe of patchEvos) {
        if (!evoCandidates.some((n) => Dex.species.get(n).id === pe.to)) {
          evoCandidates.push(pe.to);
        }
      }
    }

    for (const evoName of evoCandidates) {
      const target = Dex.species.get(evoName);
      if (!target.exists || (target.isNonstandard && target.isNonstandard !== 'Past')) continue;
      if (!isSimBattleSpecies(target.id) || seenTargets.has(target.id)) continue;
      seenTargets.add(target.id);

      const patchHit = patchEvos?.find((e) => e.to === target.id);
      if (target.id === 'shedinja') {
        edges.push({
          fromId: curSp.id,
          toId: target.id,
          kind: 'special',
          reqLevel: 20,
          noteZh: 'Lv.20 进化且队伍有空位附赠',
        });
      } else if (patchHit) {
        if (patchHit.item) {
          edges.push({
            fromId: curSp.id,
            toId: target.id,
            kind: 'item',
            itemId: normalizePatchEvoItemId(patchHit.item),
          });
        } else if (typeof patchHit.lvl === 'number' && patchHit.lvl > 0) {
          edges.push({
            fromId: curSp.id,
            toId: target.id,
            kind: 'level',
            reqLevel: patchHit.lvl,
          });
        } else if (patchHit.move) {
          edges.push({
            fromId: curSp.id,
            toId: target.id,
            kind: 'move',
            reqLevel: 38,
            reqMoveId: patchHit.move.toLowerCase().replace(/[^a-z0-9]/g, ''),
            earlyMoveLevel: 15,
          });
        } else if (patchHit.friend) {
          edges.push({
            fromId: curSp.id,
            toId: target.id,
            kind: 'level',
            reqLevel: 20,
            noteZh:
              patchHit.friend === 'day'
                ? 'Lv.20 · 白天'
                : patchHit.friend === 'night'
                  ? 'Lv.20 · 夜晚'
                  : 'Lv.20 · 亲密',
          });
        }
      } else {
        const reqItem = getRequiredEvoItemId(target);
        if (reqItem) {
          edges.push({
            fromId: curSp.id,
            toId: target.id,
            kind: 'item',
            itemId: reqItem,
          });
        } else if (target.id === 'sylveon') {
          edges.push({
            fromId: curSp.id,
            toId: target.id,
            kind: 'move',
            reqLevel: 15,
            requiresFairyMove: true,
            noteZh: 'Lv.15+ 且学会妖精系招式',
          });
        } else if (curSp.id === 'tyrogue') {
          edges.push({
            fromId: curSp.id,
            toId: target.id,
            kind: 'level',
            reqLevel: 20,
            noteZh:
              target.id === 'hitmonlee'
                ? 'Lv.20 · 攻>防'
                : target.id === 'hitmonchan'
                  ? 'Lv.20 · 攻<防'
                  : 'Lv.20 · 攻=防',
          });
        } else if (curSp.id === 'toxel') {
          edges.push({
            fromId: curSp.id,
            toId: target.id,
            kind: 'level',
            reqLevel: 30,
            noteZh: target.id === 'toxtricity' ? 'Lv.30 · 高调性格' : 'Lv.30 · 低调性格',
          });
        } else if (SPECIAL_MOVE_USE_EVOS[target.id]) {
          const spec = SPECIAL_MOVE_USE_EVOS[target.id];
          edges.push({
            fromId: curSp.id,
            toId: target.id,
            kind: 'move',
            reqLevel: spec.fallbackLevel,
            reqMoveId: spec.moveId,
            earlyMoveLevel: 20,
          });
        } else if (target.evoType === 'levelMove' && target.evoMove) {
          const reqMoveId = target.evoMove.toLowerCase().replace(/[^a-z0-9]/g, '');
          const fallbackLvl = getEffectiveEvoLevel(curSp, target, undefined, patchMode);
          const earlyLvl =
            typeof target.evoLevel === 'number' && target.evoLevel > 0 ? target.evoLevel : 20;
          edges.push({
            fromId: curSp.id,
            toId: target.id,
            kind: 'move',
            reqLevel: fallbackLvl < 999 ? fallbackLvl : 38,
            reqMoveId,
            earlyMoveLevel: earlyLvl,
          });
        } else {
          const reqLevel = getEffectiveEvoLevel(curSp, target, undefined, patchMode);
          if (reqLevel < 999) {
            edges.push({
              fromId: curSp.id,
              toId: target.id,
              kind: 'level',
              reqLevel,
            });
          }
        }
      }

      if (!visited.has(target.id)) {
        visited.add(target.id);
        queue.push(target.id);
      }
    }
  }

  DEX_EVO_TREE_CACHE.set(cacheKey, edges);
  return edges;
}

export function changeRogueMonForm(
  mon: RogueMonInstance,
  targetSpeciesId: string,
  patchMode = false
): boolean {
  if (mon.currentHp <= 0) return false;
  const wantPowerConstruct = targetSpeciesId.endsWith(':pc');
  const rawTargetId = wantPowerConstruct ? targetSpeciesId.slice(0, -3) : targetSpeciesId;
  const target = Dex.species.get(rawTargetId);
  if (!target.exists || !isSimBattleSpecies(target.id)) return false;

  const prevSpecies = Dex.species.get(mon.speciesId);
  const prevAbilities = prevSpecies.exists ? getEffectiveSpeciesAbilities(prevSpecies.id, patchMode) : null;
  const prevAbilityCount = prevAbilities
    ? new Set((['0', '1', 'H'] as const).map((k) => prevAbilities[k]).filter(Boolean)).size
    : 0;
  let savedSlot: '0' | '1' | 'H' | undefined = mon.abilitySlot;
  if (prevAbilities && (prevAbilityCount > 1 || !savedSlot)) {
    const matched = (['0', '1', 'H'] as const).find(
      (k) => prevAbilities[k] && prevAbilities[k] === mon.ability
    );
    if (matched) savedSlot = matched;
  }

  const targetBaseStats = getEffectiveSpeciesBaseStats(target.id, patchMode);
  const targetTypes = getEffectiveSpeciesTypes(target.id, patchMode);
  const targetAbilities = getEffectiveSpeciesAbilities(target.id, patchMode);

  const oldMaxHp = mon.maxHp;
  const newMaxHp = calcMaxHp(targetBaseStats.hp, mon.ivs.hp, mon.evs.hp, mon.level);
  mon.speciesId = target.id;
  mon.dexNum = target.num;
  mon.name = target.name;
  mon.types = [...targetTypes];
  if (mon.uniqueMeta?.exoticAbility) {
    mon.ability = mon.uniqueMeta.exoticAbility;
  } else if (target.id === 'zygarde' || target.id === 'zygarde10') {
    mon.ability = wantPowerConstruct ? 'Power Construct' : (targetAbilities[0] || 'Aura Break');
    mon.abilitySlot = wantPowerConstruct ? undefined : '0';
  } else {
    if (savedSlot) mon.abilitySlot = savedSlot;
    mon.ability =
      (savedSlot && targetAbilities[savedSlot]) || targetAbilities[0] || mon.ability;
  }
  mon.maxHp = newMaxHp;
  mon.bst = getEffectiveSpeciesBst(mon.speciesId, mon.item, mon.ability, patchMode);
  if (mon.currentHp > 0) {
    const ratio = oldMaxHp > 0 ? mon.currentHp / oldMaxHp : 1;
    mon.currentHp = Math.max(1, Math.min(newMaxHp, Math.round(newMaxHp * ratio)));
  }

  // Authentic form-bound signature move swapping (Rotom, Kyurem, Necrozma, Calyrex)
  const formMoveGroups: Array<{
    prefix: string;
    moveByForm: Record<string, string>;
  }> = [
    {
      prefix: 'rotom',
      moveByForm: {
        rotomheat: 'overheat',
        rotomwash: 'hydropump',
        rotomfrost: 'blizzard',
        rotomfan: 'airslash',
        rotommow: 'leafstorm',
      },
    },
    {
      prefix: 'kyurem',
      moveByForm: {
        kyuremblack: 'freezeshock',
        kyuremwhite: 'iceburn',
      },
    },
    {
      prefix: 'necrozma',
      moveByForm: {
        necrozmaduskmane: 'sunsteelstrike',
        necrozmadawnwings: 'moongeistbeam',
      },
    },
    {
      prefix: 'calyrex',
      moveByForm: {
        calyrexice: 'glaciallance',
        calyrexshadow: 'astralbarrage',
      },
    },
  ];

  for (const grp of formMoveGroups) {
    if (!target.id.startsWith(grp.prefix)) continue;
    const allSigMoves = new Set(Object.values(grp.moveByForm));
    const sigMove = grp.moveByForm[target.id];
    const existingSigIdx = mon.moves.findIndex((m) => allSigMoves.has(m.id));
    if (sigMove) {
      const slot = makeMoveSlot(sigMove, patchMode);
      if (slot && !mon.moves.some((m) => m.id === sigMove)) {
        if (existingSigIdx >= 0) {
          mon.moves[existingSigIdx] = slot;
        } else if (mon.moves.length < 4) {
          mon.moves.push(slot);
        } else {
          mon.moves[3] = slot;
        }
      }
    } else if (existingSigIdx >= 0 && mon.moves.length > 1) {
      mon.moves.splice(existingSigIdx, 1);
    }
    break;
  }
  return true;
}
