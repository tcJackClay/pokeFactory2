import { Dex } from '@pkmn/dex';
import { Battle, type Pokemon as SimPokemon } from '@pkmn/sim';
import type { BattleGimmickId, BattleKind, DifficultyPreset } from '@rogue/shared';
import { getAbilityBalancePatch, getPatchModeMove } from './balancePatch.js';
import { cloneBattleWithHooks, type RogueBattleHookConfig } from './battleHooks.js';
import { isMegaSpecies, isPrimalSpecies } from './dexLookup.js';

export type BattleSideId = 'p1' | 'p2';

export interface EnemyAiContext {
  difficulty?: DifficultyPreset;
  stage?: number;
  isKeyTrainer?: boolean;
  enabledGimmicks?: BattleGimmickId[];
  /** Explicit Dynamax availability flag (matches RogueBattleSession.enemyDynamaxUsed). */
  dynamaxAvailable?: boolean;
  /** Explicit regular Z-Move charge flag (distinct from Ultra Burst bonus Z). */
  zMoveChargeAvailable?: boolean;
  /** Pokémon on this AI side that have already triggered a battle gimmick in this battle (1-gimmick-per-mon). */
  usedGimmickMons?: Set<SimPokemon>;
  /** Ultra Necrozma retaining its 1 signature Z-Move after Z-funded Ultra Burst. */
  ultraBurstBonusZSim?: SimPokemon | null;
  aceSim?: SimPokemon | null;
  failedMoveIdsBySlot?: Array<Set<string> | string[]>;
  /** Stable key for voluntary-switch cooldowns when each decision has a fresh public copy. */
  switchHistory?: object;
  disableSimProbe?: boolean;
  rng?: () => number;
  /** Side that this AI controls (defaults to 'p2'; 'p1' is supported for mirrored Arena benchmarks & opponent modeling). */
  sideId?: BattleSideId;
  /** Optional Rogue custom hooks to re-attach on cloned battles during sandbox probes. */
  hookConfig?: Omit<RogueBattleHookConfig, 'teraMap' | 'onLog'>;
}

/**
 * Authentic Emerald Rogue 2.0 Smart Switch activation curve
 * (mirrors Rogue_ShouldTrainerSmartSwitch in src/rogue_trainers.c:544-598).
 */
export function shouldTrainerSmartSwitch(ctx?: EnemyAiContext): boolean {
  const diff = ctx?.difficulty ?? 'AVERAGE';
  const stage = ctx?.stage ?? 0;
  const isKey = Boolean(ctx?.isKeyTrainer);

  if (diff === 'BRUTAL') return true;
  if (diff === 'AVERAGE') return isKey ? stage >= 4 : stage >= 8;
  // EASY
  return isKey && stage >= 12;
}

export function getTypeMultiplier(moveType: string, defenderTypes: readonly string[]): number {
  let mult = 1;
  for (const defType of defenderTypes) {
    const typeInfo = Dex.types.get(defType);
    if (!typeInfo.exists) continue;
    const dmgTaken = typeInfo.damageTaken[moveType];
    if (dmgTaken === 1) mult *= 2;
    else if (dmgTaken === 2) mult *= 0.5;
    else if (dmgTaken === 3) mult *= 0;
  }
  return mult;
}

const ATE_ABILITY_TYPE: Record<string, string> = {
  aerilate: 'Flying',
  pixilate: 'Fairy',
  refrigerate: 'Ice',
  galvanize: 'Electric',
  dragonize: 'Dragon',
};

const ATE_EXEMPT_MOVES = new Set([
  'judgment',
  'multiattack',
  'naturalgift',
  'revelationdance',
  'technoblast',
  'terrainpulse',
  'weatherball',
]);

/**
 * Resolves the effective move type after Weather Ball, Terrain Pulse, Tera Blast,
 * and attacker type-changing abilities (-ate, Normalize, Liquid Voice).
 */
export function resolveEffectiveMoveType(
  moveId: string,
  baseMoveType: string,
  attacker?: SimPokemon | null,
  battle?: Battle,
  plannedTeraType?: string
): { moveType: string; ateBoost: boolean } {
  const cleanMoveId = moveId.toLowerCase().replace(/[^a-z0-9]/g, '');
  const dexMv = Dex.moves.get(cleanMoveId);
  const atkAbility = (attacker?.ability || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const atkItem = (attacker?.item || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const fieldWeather = String(battle?.field?.weather || '').toLowerCase();
  const fieldTerrain = String(battle?.field?.terrain || '').toLowerCase();

  let moveType = baseMoveType;
  let ateBoost = false;

  if (cleanMoveId === 'weatherball' && atkItem !== 'utilityumbrella') {
    if (atkAbility === 'megasol' || fieldWeather === 'sunnyday' || fieldWeather === 'desolateland') moveType = 'Fire';
    else if (fieldWeather === 'raindance' || fieldWeather === 'primordialsea') moveType = 'Water';
    else if (fieldWeather === 'sandstorm') moveType = 'Rock';
    else if (fieldWeather === 'hail' || fieldWeather === 'snow' || fieldWeather === 'snowscape') moveType = 'Ice';
  } else if (cleanMoveId === 'terrainpulse' && attacker?.isGrounded?.()) {
    if (fieldTerrain === 'electricterrain') moveType = 'Electric';
    else if (fieldTerrain === 'grassyterrain') moveType = 'Grass';
    else if (fieldTerrain === 'mistyterrain') moveType = 'Fairy';
    else if (fieldTerrain === 'psychicterrain') moveType = 'Psychic';
  } else if (cleanMoveId === 'terablast') {
    const activeTera = plannedTeraType || attacker?.terastallized;
    if (activeTera && activeTera !== 'Stellar') {
      moveType = activeTera;
    }
  }

  const activeTeraForAte = plannedTeraType || attacker?.terastallized;
  if (atkAbility === 'normalize') {
    moveType = 'Normal';
    ateBoost = true;
  } else if (
    moveType === 'Normal' &&
    ATE_ABILITY_TYPE[atkAbility] &&
    !ATE_EXEMPT_MOVES.has(cleanMoveId) &&
    !(cleanMoveId === 'terablast' && Boolean(activeTeraForAte))
  ) {
    moveType = ATE_ABILITY_TYPE[atkAbility];
    ateBoost = true;
  } else if (atkAbility === 'liquidvoice' && dexMv.flags?.sound) {
    moveType = 'Water';
  }

  return { moveType, ateBoost };
}

/**
 * Computes effective type multiplier accounting for attacker/defender abilities, held items,
 * and special move overrides (Levitate, Earth Eater, Water Absorb, Flash Fire, Wonder Guard,
 * Air Balloon, Freeze-Dry, Thousand Arrows, Scrappy, Mold Breaker, -ate abilities, Thick Fat, etc.).
 */
export function computeEffectiveTypeMultiplier(
  moveId: string,
  baseMoveType: string,
  attacker?: SimPokemon | null,
  defender?: SimPokemon | null,
  respectIllusion = false,
  battle?: Battle
): number {
  if (!defender) return 1;
  const illusionTarget = respectIllusion
    ? (defender as unknown as { illusion?: SimPokemon | null }).illusion
    : null;
  const defenderTypes = illusionTarget ? illusionTarget.getTypes() : defender.getTypes();
  const atkAbility = (attacker?.ability || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const defAbility = illusionTarget
    ? ''
    : (defender.ability || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const defItem = illusionTarget
    ? ''
    : (defender.item || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const cleanMoveId = moveId.toLowerCase().replace(/[^a-z0-9]/g, '');
  const dexMv = Dex.moves.get(cleanMoveId);

  const { moveType } = resolveEffectiveMoveType(cleanMoveId, baseMoveType, attacker, battle);

  const ignoresDefAbility =
    atkAbility === 'moldbreaker' ||
    atkAbility === 'teravolt' ||
    atkAbility === 'turboblaze' ||
    cleanMoveId === 'sunsteelstrike' ||
    cleanMoveId === 'moongeistbeam' ||
    cleanMoveId === 'photongeyser';

  // Being Ground-type does NOT force grounding (Flygon/Claydol have Levitate; Ground mons can hold Air Balloon!)
  const hasGravity = Boolean((battle?.field?.pseudoWeather as Record<string, unknown> | undefined)?.gravity);
  const forcedGrounded =
    hasGravity ||
    defItem === 'ironball' ||
    Boolean((defender.volatiles as Record<string, unknown>)?.smackdown) ||
    Boolean((defender.volatiles as Record<string, unknown>)?.ingrain);
  const isAirborneByVolatile =
    !forcedGrounded &&
    (Boolean((defender.volatiles as Record<string, unknown>)?.magnetrise) ||
      Boolean((defender.volatiles as Record<string, unknown>)?.telekinesis));

  let mult = 1;
  if ((cleanMoveId === 'thousandarrows' || forcedGrounded) && moveType === 'Ground') {
    for (const dt of defenderTypes) {
      if (dt === 'Flying') continue; // Grounded Flying targets & Thousand Arrows take neutral Ground damage
      mult *= getTypeMultiplier('Ground', [dt]);
    }
  } else {
    for (const dt of defenderTypes) {
      if (cleanMoveId === 'freezedry' && dt === 'Water') {
        mult *= 2;
        continue;
      }
      if ((atkAbility === 'scrappy' || atkAbility === 'mindseye') && dt === 'Ghost' && (moveType === 'Normal' || moveType === 'Fighting')) {
        continue;
      }
      mult *= getTypeMultiplier(moveType, [dt]);
    }
  }

  if (mult === 0) return 0;

  // Defender held-item & volatile immunities
  if (moveType === 'Ground' && cleanMoveId !== 'thousandarrows' && !forcedGrounded) {
    if (defItem === 'airballoon' || isAirborneByVolatile) {
      return 0;
    }
  }

  // Defender ability immunities / modifiers (unless ignored by Mold Breaker)
  if (!ignoresDefAbility) {
    // Earth Eater absorbs Ground moves EVEN through Thousand Arrows & Iron Ball!
    if (moveType === 'Ground' && defAbility === 'eartheater') {
      return 0;
    }
    if (
      moveType === 'Ground' &&
      (defAbility === 'levitate' || defAbility === 'eelevate') &&
      !forcedGrounded &&
      cleanMoveId !== 'thousandarrows'
    ) {
      return 0;
    }
    if (moveType === 'Water' && (defAbility === 'waterabsorb' || defAbility === 'stormdrain' || defAbility === 'dryskin')) {
      return 0;
    }
    if (moveType === 'Electric' && (defAbility === 'voltabsorb' || defAbility === 'lightningrod' || defAbility === 'motordrive')) {
      return 0;
    }
    if (moveType === 'Fire' && (defAbility === 'flashfire' || defAbility === 'wellbakedbody')) {
      return 0;
    }
    if (moveType === 'Grass' && defAbility === 'sapsipper') {
      return 0;
    }
    if (defAbility === 'wonderguard' && mult <= 1) {
      return 0;
    }
    if (defAbility === 'soundproof' && dexMv.flags?.sound) {
      return 0;
    }
    if (defAbility === 'bulletproof' && dexMv.flags?.bullet) {
      return 0;
    }
    if (defAbility === 'windrider' && dexMv.flags?.wind) {
      return 0;
    }
    if (defAbility === 'purifyingsalt' && moveType === 'Ghost') {
      mult *= 0.5;
    }
    if (defAbility === 'thickfat' && (moveType === 'Fire' || moveType === 'Ice')) {
      mult *= 0.5;
    }
    if (defAbility === 'heatproof' && moveType === 'Fire') {
      mult *= 0.5;
    }
    if (defAbility === 'dryskin' && moveType === 'Fire') {
      mult *= 1.25;
    }
    if (defAbility === 'fluffy' && moveType === 'Fire') {
      mult *= 2;
    }
    if (defAbility === 'waterbubble' && moveType === 'Fire') {
      mult *= 0.5;
    }
    if ((defAbility === 'filter' || defAbility === 'solidrock' || defAbility === 'prismarmor') && mult > 1) {
      mult *= 0.75;
    }
  }

  // Attacker Tinted Lens doubles resisted hits
  if (atkAbility === 'tintedlens' && mult < 1) {
    mult *= 2;
  }

  return mult;
}

interface SimActiveMoveReq {
  id: string;
  target?: string;
  disabled?: boolean;
}

function needsExplicitTarget(moveTarget?: string): boolean {
  return (
    moveTarget === 'normal' ||
    moveTarget === 'any' ||
    moveTarget === 'adjacentFoe' ||
    moveTarget === 'adjacentAlly' ||
    moveTarget === 'adjacentAllyOrSelf'
  );
}

function boostStageMult(stage: number): number {
  const s = Math.max(-6, Math.min(6, Math.round(stage || 0)));
  return s >= 0 ? (2 + s) / 2 : 2 / (2 - s);
}

export function getEffectiveStat(
  mon: SimPokemon,
  stat: 'atk' | 'def' | 'spa' | 'spd' | 'spe',
  battle?: Battle,
  respectIllusion = false
): number {
  const illusionTarget = respectIllusion
    ? (mon as unknown as { illusion?: SimPokemon | null }).illusion
    : null;
  const effectiveSpecies = illusionTarget ? illusionTarget.species : mon.species;
  const stored = illusionTarget
    ? undefined
    : (mon as unknown as { storedStats?: Record<string, number> }).storedStats?.[stat];
  const base =
    typeof stored === 'number' && stored > 0
      ? stored
      : Math.floor(((2 * (effectiveSpecies.baseStats[stat] || 70) + 31) * mon.level) / 100) + 5;
  const stage = (mon.boosts as unknown as Record<string, number> | undefined)?.[stat] ?? 0;
  let val = base * boostStageMult(stage);

  const ab = illusionTarget ? '' : (mon.ability || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const item = illusionTarget ? '' : (mon.item || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const weather = String(battle?.field?.weather || '').toLowerCase();
  const types = illusionTarget ? illusionTarget.getTypes() : mon.getTypes();

  if (stat === 'atk') {
    if (ab === 'hugepower' || ab === 'purepower') val *= 2.0;
    if (ab === 'hustle' || ab === 'gorillatactics') val *= 1.5;
    if (ab === 'guts' && mon.status) val *= 1.5;
    if (ab === 'toxicboost' && (mon.status === 'psn' || mon.status === 'tox')) {
      val *= getAbilityBalancePatch('toxicboost')?.physicalPoisonPowerMultiplier ?? 1.5;
    }
    if (item === 'choiceband') val *= 1.5;
    if (item === 'thickclub' && (effectiveSpecies.id === 'marowak' || effectiveSpecies.id === 'marowakalola' || effectiveSpecies.id === 'cubone')) val *= 2.0;
    if (item === 'lightball' && effectiveSpecies.id === 'pikachu') val *= 2.0;
  } else if (stat === 'spa') {
    const fbSet = (
      (battle ?? (mon as unknown as { battle?: Battle }).battle) as
        | { __patchFrostbittenMons?: Set<SimPokemon> }
        | undefined
    )?.__patchFrostbittenMons;
    if (fbSet?.has(mon)) val *= 0.5;
    if (item === 'choicespecs') val *= 1.5;
    if (item === 'lightball' && effectiveSpecies.id === 'pikachu') val *= 2.0;
  } else if (stat === 'def') {
    if (ab === 'furcoat') val *= 2.0;
    if (ab === 'marvelscale' && mon.status) val *= 1.5;
    if (item === 'eviolite' && effectiveSpecies.evos && effectiveSpecies.evos.length > 0) val *= 1.5;
    if ((weather === 'snow' || weather === 'snowscape') && types.includes('Ice')) val *= 1.5;
  } else if (stat === 'spd') {
    if (item === 'assaultvest') val *= 1.5;
    if (item === 'eviolite' && effectiveSpecies.evos && effectiveSpecies.evos.length > 0) val *= 1.5;
    if (weather === 'sandstorm' && types.includes('Rock')) val *= 1.5;
  } else if (stat === 'spe') {
    if (mon.status === 'par' && ab !== 'quickfeet') val *= 0.5;
    if (ab === 'quickfeet' && mon.status) val *= 1.5;
    if (item === 'choicescarf') val *= 1.5;
    if (item === 'ironball') val *= 0.5;
    if (ab === 'unburden' && !item && Boolean((mon.volatiles as Record<string, unknown> | undefined)?.unburden)) {
      val *= 2.0;
    }
    if (Boolean((mon.side?.sideConditions as Record<string, unknown> | undefined)?.tailwind)) {
      val *= 2.0;
    }
    if (ab === 'chlorophyll' && (weather === 'sunnyday' || weather === 'desolateland')) val *= 2.0;
    if (ab === 'swiftswim' && (weather === 'raindance' || weather === 'primordialsea')) val *= 2.0;
    if (ab === 'sandrush' && weather === 'sandstorm') val *= 2.0;
    if (ab === 'slushrush' && (weather === 'hail' || weather === 'snow' || weather === 'snowscape')) val *= 2.0;
    if (ab === 'surgesurfer' && String(battle?.field?.terrain || '').toLowerCase() === 'electricterrain') val *= 2.0;
  }
  return Math.max(1, val);
}

/**
 * Authentic Gen 8 Max Move base power conversion table (Fighting/Poison capped lower at 70–100).
 */
export function getMaxMoveBasePower(dexMove: ReturnType<typeof Dex.moves.get>): number {
  if (dexMove.category === 'Status') return 0;
  const bp = dexMove.basePower || 0;
  const isFightOrPoison = dexMove.type === 'Fighting' || dexMove.type === 'Poison';
  if (bp <= 0) return isFightOrPoison ? 75 : 100;
  if (isFightOrPoison) {
    if (bp <= 40) return 70;
    if (bp <= 50) return 75;
    if (bp <= 60) return 80;
    if (bp <= 70) return 85;
    if (bp <= 100) return 90;
    if (bp <= 140) return 95;
    return 100;
  }
  if (bp <= 40) return 90;
  if (bp <= 50) return 100;
  if (bp <= 60) return 110;
  if (bp <= 70) return 120;
  if (bp <= 100) return 130;
  if (bp <= 140) return 140;
  return 150;
}

export function getZMoveBasePower(
  dexMove: ReturnType<typeof Dex.moves.get>,
  zMoveIdOrName?: string
): number {
  if (zMoveIdOrName) {
    const zDex = Dex.moves.get(zMoveIdOrName);
    // Generic type Z-Moves have placeholder basePower=1 in @pkmn/dex; signature Z-Moves carry their real >=100 BP
    if (zDex.exists && zDex.category !== 'Status' && zDex.basePower > 1) {
      return zDex.basePower;
    }
  }
  const explicit = (dexMove as unknown as { zMove?: { basePower?: number } }).zMove?.basePower;
  if (typeof explicit === 'number' && explicit > 0) return explicit;
  const bp = dexMove.basePower || 0;
  if (bp <= 0) return 0;
  if (bp <= 55) return 100;
  if (bp <= 65) return 120;
  if (bp <= 75) return 140;
  if (bp <= 85) return 160;
  if (bp <= 95) return 175;
  if (bp <= 100) return 180;
  if (bp <= 110) return 185;
  if (bp <= 125) return 190;
  if (bp <= 130) return 195;
  return 200;
}

const NON_SUPPRESSIBLE_ABILITIES = new Set([
  'neutralizinggas', 'multitype', 'stancechange', 'schooling', 'comatose', 'shieldsdown',
  'disguise', 'rkssystem', 'battlebond', 'powerconstruct', 'iceface', 'gulpmissile',
  'asoneglastrier', 'asonespectrier', 'zerotohero', 'commander', 'protosynthesis',
  'quarkdrive', 'orichalcumpulse', 'hadronengine', 'terashell', 'terashift', 'teraformzero',
]);

export function isAbilitySuppressed(mon: SimPokemon, battle?: Battle): boolean {
  const ab = (mon.ability || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!ab || NON_SUPPRESSIBLE_ABILITIES.has(ab)) return false;
  if (Boolean((mon.volatiles as Record<string, unknown> | undefined)?.gastroacid)) return true;
  if (battle) {
    const activeAll = [...(battle.p1?.active ?? []), ...(battle.p2?.active ?? [])];
    const hasGas = activeAll.some(
      (p) =>
        p &&
        !p.fainted &&
        (p.ability || '').toLowerCase().replace(/[^a-z0-9]/g, '') === 'neutralizinggas'
    );
    if (hasGas) return true;
  }
  return false;
}

export function isMoveAbilityDelayed(
  moveData: ReturnType<typeof Dex.moves.get>,
  attacker: SimPokemon,
  battle?: Battle
): boolean {
  if (isAbilitySuppressed(attacker, battle)) return false;
  const atkAb = (attacker.ability || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (atkAb === 'myceliummight' && moveData.category === 'Status') return true;
  if (atkAb === 'stall') return true;
  return false;
}

export function getEffectiveMovePriority(
  moveData: ReturnType<typeof Dex.moves.get>,
  attacker: SimPokemon,
  battle?: Battle
): number {
  let prio = moveData.priority ?? 0;
  const suppressed = isAbilitySuppressed(attacker, battle);
  const atkAb = suppressed ? '' : (attacker.ability || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (atkAb === 'prankster' && moveData.category === 'Status') prio += 1;
  if (atkAb === 'galewings' && moveData.type === 'Flying' && attacker.hp >= attacker.maxhp) prio += 1;
  if (atkAb === 'triage' && moveData.flags?.heal) prio += 3;
  if (moveData.id === 'grassyglide' && String(battle?.field?.terrain || '').toLowerCase() === 'grassyterrain' && attacker.isGrounded?.()) {
    prio += 1;
  }
  return prio;
}

function isSingleOrMultiFoeMonTarget(target?: string): boolean {
  return (
    target !== 'self' &&
    target !== 'allySide' &&
    target !== 'allies' &&
    target !== 'allyTeam' &&
    target !== 'adjacentAlly' &&
    target !== 'adjacentAllyOrSelf' &&
    target !== 'foeSide' &&
    target !== 'all'
  );
}

export function isPriorityBlockedAgainstTarget(
  moveData: ReturnType<typeof Dex.moves.get>,
  attacker: SimPokemon,
  defender: SimPokemon,
  battle?: Battle,
  respectIllusion = false
): boolean {
  // Self, Ally, Entry Hazards (foeSide), and Field-wide moves (all: Weather/Trick Room/Haze) are NEVER blocked by Psychic Terrain / Queenly Majesty / Dazzling / Armor Tail!
  if (!isSingleOrMultiFoeMonTarget(moveData.target)) return false;
  const prio = getEffectiveMovePriority(moveData, attacker, battle);
  if (prio <= 0) return false;
  const fieldTerrain = String(battle?.field?.terrain || '').toLowerCase();
  if (fieldTerrain === 'psychicterrain' && defender.isGrounded?.()) {
    return true;
  }
  const atkAb = isAbilitySuppressed(attacker, battle)
    ? ''
    : (attacker.ability || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const ignoresDefAbility =
    atkAb === 'moldbreaker' ||
    atkAb === 'teravolt' ||
    atkAb === 'turboblaze' ||
    (atkAb === 'myceliummight' && moveData.category === 'Status') ||
    moveData.id === 'sunsteelstrike' ||
    moveData.id === 'moongeistbeam' ||
    moveData.id === 'photongeyser';
  if (ignoresDefAbility) return false;
  const defSide = defender.side?.active ?? [defender];
  for (const mon of defSide) {
    if (!mon || mon.fainted) continue;
    const illusion = respectIllusion ? (mon as unknown as { illusion?: SimPokemon | null }).illusion : null;
    if (illusion) continue;
    if (isAbilitySuppressed(mon, battle)) continue;
    const ab = (mon.ability || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    if (ab === 'dazzling' || ab === 'queenlymajesty' || ab === 'armortail') {
      return true;
    }
  }
  return false;
}

const OHKO_MOVES = new Set(['sheercold', 'horndrill', 'guillotine', 'fissure']);
const SELF_DESTRUCT_MOVES = new Set(['explosion', 'selfdestruct', 'mistyexplosion']);

export function estimateExpectedDamage(
  moveData: ReturnType<typeof Dex.moves.get>,
  attacker: SimPokemon,
  defender: SimPokemon,
  overridePower?: number,
  battle?: Battle,
  respectIllusion = true,
  plannedTeraType?: string
): { damage: number; hpFrac: number; maxHpFrac: number; eff: number; accuracyFactor: number } {
  const patchMode = Boolean(
    ((battle ?? (attacker as unknown as { battle?: Battle }).battle) as { __patchMode?: boolean } | undefined)
      ?.__patchMode
  );
  const patchMove = !overridePower ? getPatchModeMove(moveData.id, patchMode) : undefined;
  const effCategory = patchMove?.cat ?? moveData.category;
  if (effCategory === 'Status') {
    return { damage: 0, hpFrac: 0, maxHpFrac: 0, eff: 1, accuracyFactor: 1 };
  }

  const mvId = moveData.id;
  const atkItem = (attacker.item || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const illusionTarget = respectIllusion
    ? (defender as unknown as { illusion?: SimPokemon | null }).illusion
    : null;
  const defItem = illusionTarget ? '' : (defender.item || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const defAb = illusionTarget ? '' : (defender.ability || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const defTypes = illusionTarget ? illusionTarget.getTypes() : defender.getTypes();
  const fieldWeather = String(battle?.field?.weather || '').toLowerCase();
  const fieldTerrain = String(battle?.field?.terrain || '').toLowerCase();
  const atkAb = (attacker.ability || '').toLowerCase().replace(/[^a-z0-9]/g, '');

  // Turn-1-only priority moves (Fake Out / First Impression) ALWAYS fail when activeMoveActions > 0 (D8)
  if (!overridePower && (mvId === 'fakeout' || mvId === 'firstimpression')) {
    const moveActions = (attacker as unknown as { activeMoveActions?: number }).activeMoveActions ?? 0;
    if (moveActions > 0) {
      return { damage: 0, hpFrac: 0, maxHpFrac: 0, eff: 0, accuracyFactor: 1 };
    }
  }

  // Conditional-failure moves (Layer 1 CheckBadMove)
  if (!overridePower) {
    if (mvId === 'futuresight' || mvId === 'doomdesire') {
      const defPos = (defender as unknown as { position?: number }).position ?? 0;
      const slotConds = (defender.side as unknown as { slotConditions?: Array<Record<string, unknown>> })?.slotConditions;
      if (slotConds?.[defPos]?.futuremove) {
        return { damage: 0, hpFrac: 0, maxHpFrac: 0, eff: 0, accuracyFactor: 1 };
      }
    }
    if (mvId === 'synchronoise') {
      const atkTypes = attacker.getTypes();
      const sharesType = atkTypes.some((t) => defTypes.includes(t));
      if (!sharesType) {
        return { damage: 0, hpFrac: 0, maxHpFrac: 0, eff: 0, accuracyFactor: 1 };
      }
    }
    if (mvId === 'belch') {
      if (!(attacker as unknown as { ateBerry?: boolean }).ateBerry) {
        return { damage: 0, hpFrac: 0, maxHpFrac: 0, eff: 0, accuracyFactor: 1 };
      }
    }
    if (mvId === 'snore') {
      if (attacker.status !== 'slp' && atkAb !== 'comatose') {
        return { damage: 0, hpFrac: 0, maxHpFrac: 0, eff: 0, accuracyFactor: 1 };
      }
    }
    if (mvId === 'spitup') {
      const stockpile = (attacker.volatiles as Record<string, { layers?: number } | undefined>)?.stockpile;
      if (!stockpile || (stockpile.layers ?? 0) <= 0) {
        return { damage: 0, hpFrac: 0, maxHpFrac: 0, eff: 0, accuracyFactor: 1 };
      }
    }
    if (mvId === 'naturalgift') {
      const itemData = atkItem ? Dex.items.get(atkItem) : null;
      if (!itemData?.exists || !itemData.isBerry) {
        return { damage: 0, hpFrac: 0, maxHpFrac: 0, eff: 0, accuracyFactor: 1 };
      }
    }
    if (mvId === 'hyperspacefury' && attacker.species.id !== 'hoopaunbound') {
      return { damage: 0, hpFrac: 0, maxHpFrac: 0, eff: 0, accuracyFactor: 1 };
    }
    if (mvId === 'aurawheel' && !attacker.species.id.startsWith('morpeko')) {
      return { damage: 0, hpFrac: 0, maxHpFrac: 0, eff: 0, accuracyFactor: 1 };
    }
    if (mvId === 'poltergeist' && !defItem) {
      return { damage: 0, hpFrac: 0, maxHpFrac: 0, eff: 0, accuracyFactor: 1 };
    }
    if (mvId === 'fling' && !atkItem) {
      return { damage: 0, hpFrac: 0, maxHpFrac: 0, eff: 0, accuracyFactor: 1 };
    }
    if (mvId === 'steelroller' && !fieldTerrain) {
      return { damage: 0, hpFrac: 0, maxHpFrac: 0, eff: 0, accuracyFactor: 1 };
    }
    if (mvId === 'dreameater' && defender.status !== 'slp') {
      return { damage: 0, hpFrac: 0, maxHpFrac: 0, eff: 0, accuracyFactor: 1 };
    }
    if (mvId === 'doubleshock' && !attacker.getTypes().includes('Electric')) {
      return { damage: 0, hpFrac: 0, maxHpFrac: 0, eff: 0, accuracyFactor: 1 };
    }
    if (mvId === 'burnup' && !attacker.getTypes().includes('Fire')) {
      return { damage: 0, hpFrac: 0, maxHpFrac: 0, eff: 0, accuracyFactor: 1 };
    }
    if (mvId === 'lastresort') {
      const moveActions = (attacker as unknown as { activeMoveActions?: number }).activeMoveActions ?? 0;
      if (attacker.moveSlots.length <= 1 || moveActions < attacker.moveSlots.length - 1) {
        return { damage: 0, hpFrac: 0, maxHpFrac: 0, eff: 0, accuracyFactor: 1 };
      }
    }
    if (SELF_DESTRUCT_MOVES.has(mvId) && battle) {
      const anyDamp = [...battle.p1.active, ...battle.p2.active].some(
        (m) => m && !m.fainted && (m.ability || '').toLowerCase().replace(/[^a-z0-9]/g, '') === 'damp'
      );
      if (anyDamp) {
        return { damage: 0, hpFrac: 0, maxHpFrac: 0, eff: 0, accuracyFactor: 1 };
      }
    }
  }

  // Priority-blocking Psychic Terrain / Dazzling / Queenly Majesty / Armor Tail (D17)
  if (!overridePower && isPriorityBlockedAgainstTarget(moveData, attacker, defender, battle, respectIllusion)) {
    return { damage: 0, hpFrac: 0, maxHpFrac: 0, eff: 0, accuracyFactor: 1 };
  }

  // Dynamic & ability-shifted move type (D18)
  const baseMvType = patchMove?.t ?? moveData.type;
  const { moveType, ateBoost } = overridePower
    ? { moveType: baseMvType, ateBoost: false }
    : resolveEffectiveMoveType(mvId, baseMvType, attacker, battle, plannedTeraType);

  // Primal weather complete evaporations
  if (fieldWeather === 'desolateland' && moveType === 'Water') {
    return { damage: 0, hpFrac: 0, maxHpFrac: 0, eff: 0, accuracyFactor: 1 };
  }
  if (fieldWeather === 'primordialsea' && moveType === 'Fire') {
    return { damage: 0, hpFrac: 0, maxHpFrac: 0, eff: 0, accuracyFactor: 1 };
  }

  const eff = computeEffectiveTypeMultiplier(mvId, moveType, attacker, defender, respectIllusion, battle);
  if (eff === 0) {
    return { damage: 0, hpFrac: 0, maxHpFrac: 0, eff: 0, accuracyFactor: 1 };
  }

  const curHp = Math.max(1, defender.hp);
  const maxHp = Math.max(1, defender.maxhp);

  // OHKO moves: true 0.30 base acc + level / Sturdy / Sheer Cold Ice immunity (D24)
  if (!overridePower && OHKO_MOVES.has(mvId)) {
    if (defAb === 'sturdy' || attacker.level < defender.level) {
      return { damage: 0, hpFrac: 0, maxHpFrac: 0, eff: 0, accuracyFactor: 0 };
    }
    if (mvId === 'sheercold' && defTypes.includes('Ice')) {
      return { damage: 0, hpFrac: 0, maxHpFrac: 0, eff: 0, accuracyFactor: 0 };
    }
    const ohkoAcc = Math.min(0.8, Math.max(0.2, (30 + (attacker.level - defender.level)) / 100));
    return { damage: curHp, hpFrac: 1.0, maxHpFrac: curHp / maxHp, eff: 1, accuracyFactor: ohkoAcc };
  }

  const rawAcc = patchMove?.acc ?? moveData.accuracy;
  const acc = rawAcc === true || overridePower ? 100 : Number(rawAcc || 100);
  const accuracyFactor = Math.max(0.3, Math.min(1, acc / 100));

  // Fixed-damage & HP-relative moves (Seismic Toss, Night Shade, Super Fang, Endeavor, Counter/Mirror Coat, Final Gambit)
  if (!overridePower) {
    if (mvId === 'seismictoss' || mvId === 'nightshade') {
      const fixedDmg = attacker.level || 50;
      return { damage: fixedDmg, hpFrac: fixedDmg / curHp, maxHpFrac: fixedDmg / maxHp, eff: 1, accuracyFactor };
    }
    if (mvId === 'superfang' || mvId === 'naturesmadness' || mvId === 'ruination') {
      const fixedDmg = Math.max(1, Math.floor(curHp / 2));
      return { damage: fixedDmg, hpFrac: fixedDmg / curHp, maxHpFrac: fixedDmg / maxHp, eff: 1, accuracyFactor };
    }
    if (mvId === 'endeavor') {
      const fixedDmg = Math.max(0, defender.hp - attacker.hp);
      if (fixedDmg <= 0) return { damage: 0, hpFrac: 0, maxHpFrac: 0, eff: 0, accuracyFactor: 1 };
      return { damage: fixedDmg, hpFrac: fixedDmg / curHp, maxHpFrac: fixedDmg / maxHp, eff: 1, accuracyFactor };
    }
    if (mvId === 'counter' || mvId === 'mirrorcoat') {
      // Only modestly valuable when defender matches attack profile; never treat as reliable 45 BP attack
      const dAtk = getEffectiveStat(defender, 'atk', battle, respectIllusion);
      const dSpa = getEffectiveStat(defender, 'spa', battle, respectIllusion);
      const match = mvId === 'counter' ? dAtk >= dSpa : dSpa >= dAtk;
      if (!match || attacker.hp <= attacker.maxhp * 0.2) {
        return { damage: 0, hpFrac: 0, maxHpFrac: 0, eff: 0, accuracyFactor: 1 };
      }
      const estDmg = Math.floor(attacker.maxhp * 0.45);
      return { damage: estDmg, hpFrac: estDmg / curHp, maxHpFrac: estDmg / maxHp, eff: 1, accuracyFactor: 0.55 };
    }
    if (mvId === 'finalgambit') {
      const fixedDmg = attacker.hp;
      return { damage: fixedDmg, hpFrac: fixedDmg / curHp, maxHpFrac: fixedDmg / maxHp, eff: 1, accuracyFactor };
    }
    if (mvId === 'dragonrage') {
      return { damage: 40, hpFrac: 40 / curHp, maxHpFrac: 40 / maxHp, eff: 1, accuracyFactor };
    }
    if (mvId === 'sonicboom') {
      return { damage: 20, hpFrac: 20 / curHp, maxHpFrac: 20 / maxHp, eff: 1, accuracyFactor };
    }
  }

  let bp = overridePower ?? (patchMove?.bp ?? (moveData.basePower || 45));

  if (!overridePower) {
    // Conditional & dynamic base power moves
    if (mvId === 'acrobatics') {
      bp = !atkItem || atkItem === 'flyinggem' ? 110 : 55;
    } else if (mvId === 'return') {
      bp = Math.max(1, Math.floor(((attacker.happiness ?? 255) * 10) / 25));
    } else if (mvId === 'facade') {
      bp = attacker.status ? 140 : 70;
    } else if (mvId === 'hex') {
      bp = defender.status ? 130 : 65;
    } else if (mvId === 'venoshock') {
      bp = defender.status === 'psn' || defender.status === 'tox' ? 130 : 65;
    } else if (mvId === 'knockoff') {
      bp = defItem ? 97.5 : 65;
    } else if (mvId === 'brine') {
      bp = defender.hp * 2 <= defender.maxhp ? 130 : 65;
    } else if (mvId === 'storedpower' || mvId === 'powertrip') {
      const posBoosts = Object.values(attacker.boosts ?? {}).reduce((s, v) => s + (v > 0 ? v : 0), 0);
      bp = 20 + 20 * posBoosts;
    } else if (mvId === 'eruption' || mvId === 'waterspout' || mvId === 'dragonenergy') {
      bp = Math.max(1, Math.floor((150 * attacker.hp) / Math.max(1, attacker.maxhp)));
    } else if (mvId === 'flail' || mvId === 'reversal') {
      const pct = (attacker.hp * 48) / Math.max(1, attacker.maxhp);
      bp = pct < 2 ? 200 : pct < 5 ? 150 : pct < 10 ? 100 : pct < 17 ? 80 : pct < 33 ? 40 : 20;
    } else if (mvId === 'weatherball' && moveType !== 'Normal') {
      bp = 100;
    } else if (mvId === 'terrainpulse' && moveType !== 'Normal') {
      bp = 100;
    } else if (mvId === 'expandingforce' && fieldTerrain === 'psychicterrain' && attacker.isGrounded?.()) {
      bp = 120;
    } else if (mvId === 'risingvoltage' && fieldTerrain === 'electricterrain' && defender.isGrounded?.()) {
      bp = 140;
    } else if (mvId === 'tripleaxel') {
      bp = 120; // 20 + 40 + 60 escalating 3-hit
    } else if (mvId === 'triplekick') {
      bp = 60; // 10 + 20 + 30 escalating 3-hit
    } else if (mvId === 'lowkick' || mvId === 'grassknot') {
      const w = Dex.species.get((illusionTarget ?? defender).species.id).weightkg ?? 50;
      bp = w < 10 ? 20 : w < 25 ? 40 : w < 50 ? 60 : w < 100 ? 80 : w < 200 ? 100 : 120;
    } else if (mvId === 'heavyslam' || mvId === 'heatcrash') {
      const aw = Dex.species.get(attacker.species.id).weightkg ?? 50;
      const dw = Math.max(0.1, Dex.species.get((illusionTarget ?? defender).species.id).weightkg ?? 50);
      const ratio = aw / dw;
      bp = ratio >= 5 ? 120 : ratio >= 4 ? 100 : ratio >= 3 ? 80 : ratio >= 2 ? 60 : 40;
    } else if (mvId === 'gyroball') {
      const aSpe = Math.max(1, getEffectiveStat(attacker, 'spe', battle));
      const dSpe = getEffectiveStat(defender, 'spe', battle, respectIllusion);
      bp = Math.min(150, Math.floor((25 * dSpe) / aSpe) + 1);
    } else if (mvId === 'electroball') {
      const aSpe = getEffectiveStat(attacker, 'spe', battle);
      const dSpe = Math.max(1, getEffectiveStat(defender, 'spe', battle, respectIllusion));
      const ratio = aSpe / dSpe;
      bp = ratio >= 4 ? 150 : ratio >= 3 ? 120 : ratio >= 2 ? 80 : ratio >= 1 ? 60 : 40;
    }

    // Apply Technician PER HIT before multihit multiplication (D18)
    if (atkAb === 'technician' && bp <= 60) {
      bp *= 1.5;
    }
    if (ateBoost) {
      bp *= 1.2;
    }
    if (moveData.multihit && mvId !== 'tripleaxel' && mvId !== 'triplekick') {
      const mh = moveData.multihit;
      if (Array.isArray(mh)) {
        bp *= atkAb === 'skilllink' ? mh[1] : (mh[0] + mh[1]) / 2;
      } else if (typeof mh === 'number' && mh > 1) {
        bp *= mh;
      }
    }
  }

  // Tera Blast uses Physical Attack when Atk > SpA while Terastallized
  const activeTera = plannedTeraType || attacker.terastallized;
  const isTeraBlastPhysical =
    !overridePower &&
    mvId === 'terablast' &&
    Boolean(activeTera) &&
    getEffectiveStat(attacker, 'atk', battle) > getEffectiveStat(attacker, 'spa', battle);
  const isPhysical = effCategory === 'Physical' || isTeraBlastPhysical;

  let atkStat: number;
  if (!overridePower && mvId === 'bodypress') {
    atkStat = getEffectiveStat(attacker, 'def', battle);
  } else if (!overridePower && mvId === 'foulplay') {
    atkStat = getEffectiveStat(defender, 'atk', battle, respectIllusion);
  } else {
    atkStat = getEffectiveStat(attacker, isPhysical ? 'atk' : 'spa', battle);
  }
  if (atkAb === 'firemane' && moveType === 'Fire') {
    atkStat *= 1.5;
  }
  const targetsPhysicalDef =
    isPhysical || (!overridePower && (mvId === 'psyshock' || mvId === 'psystrike' || mvId === 'secretsword'));
  const defStat = getEffectiveStat(defender, targetsPhysicalDef ? 'def' : 'spd', battle, respectIllusion);
  const lvl = attacker.level || 50;
  let dmg = (((2 * lvl) / 5 + 2) * bp * (atkStat / Math.max(1, defStat))) / 50 + 2;

  // Dual Tera + Base-Type STAB calculation (D18)
  const baseTypes = (attacker as unknown as { baseTypes?: string[] }).baseTypes ?? attacker.getTypes();
  const hasBaseStab = baseTypes.includes(moveType);
  const hasTeraStab = Boolean(activeTera && activeTera === moveType);
  if (hasBaseStab && hasTeraStab) {
    dmg *= atkAb === 'adaptability' ? 2.25 : 2.0;
  } else if (hasBaseStab || hasTeraStab) {
    dmg *= atkAb === 'adaptability' ? 2.0 : 1.5;
  }

  if (isPhysical && attacker.status === 'brn' && atkAb !== 'guts' && mvId !== 'facade') {
    dmg *= 0.5;
  }
  if (atkItem === 'lifeorb') {
    dmg *= 1.3;
  }

  // Weather damage modifiers (Mega Sol treats attacker's moves as if Sun were active)
  if (atkItem !== 'utilityumbrella') {
    if (atkAb === 'megasol' || fieldWeather === 'sunnyday' || fieldWeather === 'desolateland') {
      if (moveType === 'Fire') dmg *= 1.5;
      else if (moveType === 'Water') dmg *= 0.5;
    } else if (fieldWeather === 'raindance' || fieldWeather === 'primordialsea') {
      if (moveType === 'Water') dmg *= 1.5;
      else if (moveType === 'Fire') dmg *= 0.5;
    }
  }

  // Terrain damage modifiers
  if (fieldTerrain === 'electricterrain' && moveType === 'Electric' && attacker.isGrounded?.()) dmg *= 1.3;
  if (fieldTerrain === 'psychicterrain' && moveType === 'Psychic' && attacker.isGrounded?.()) dmg *= 1.3;
  if (fieldTerrain === 'grassyterrain') {
    if (moveType === 'Grass' && attacker.isGrounded?.()) dmg *= 1.3;
    if ((mvId === 'earthquake' || mvId === 'bulldoze' || mvId === 'magnitude') && defender.isGrounded?.()) dmg *= 0.5;
  }
  if (fieldTerrain === 'mistyterrain' && moveType === 'Dragon' && defender.isGrounded?.()) dmg *= 0.5;

  // Defender screens & defensive abilities
  const defSideCond = (defender.side?.sideConditions ?? {}) as Record<string, unknown>;
  if (atkAb !== 'infiltrator' && mvId !== 'brickbreak' && mvId !== 'psychicfangs') {
    const isDoubles = (battle?.p1?.active?.length ?? 1) > 1;
    const screenMult = isDoubles ? 0.67 : 0.5;
    if (defSideCond.auroraveil) dmg *= screenMult;
    else if (isPhysical && defSideCond.reflect) dmg *= screenMult;
    else if (!isPhysical && defSideCond.lightscreen) dmg *= screenMult;
  }
  const ignoresDefAbility =
    atkAb === 'moldbreaker' ||
    atkAb === 'teravolt' ||
    atkAb === 'turboblaze' ||
    mvId === 'sunsteelstrike' ||
    mvId === 'moongeistbeam' ||
    mvId === 'photongeyser';
  if (!ignoresDefAbility) {
    if (defAb === 'icescales' && !isPhysical) dmg *= 0.5;
    if ((defAb === 'fluffy' || defAb === 'auraguard') && moveData.flags?.contact) dmg *= 0.5;
    if (defAb === 'multiscale' && defender.hp >= defender.maxhp) dmg *= 0.5;
  }
  if (defAb === 'shadowshield' && defender.hp >= defender.maxhp) dmg *= 0.5;

  dmg *= eff;

  return {
    damage: dmg,
    hpFrac: dmg / curHp,
    maxHpFrac: dmg / maxHp,
    eff,
    accuracyFactor,
  };
}

const SELF_HEAL_MOVES = new Set([
  'recover', 'roost', 'softboiled', 'slackoff', 'milkdrink', 'moonlight',
  'morningsun', 'synthesis', 'shoreup', 'strengthsap', 'rest', 'healorder',
  'lifedew', 'junglehealing', 'wish', 'slackoff', 'synthesis', 'purify', 'swallow',
]);

const WEATHER_HEAL_MOVES = new Set(['synthesis', 'morningsun', 'moonlight']);

const PROTECT_MOVES = new Set([
  'protect', 'detect', 'kingsshield', 'spikyshield', 'banefulbunker',
  'obstruct', 'silktrap', 'burningbulwark', 'endure', 'maxguard',
]);

const DOUBLES_SUPPORT_ONLY_MOVES = new Set([
  'helpinghand', 'coaching', 'instruct', 'followme', 'ragepowder',
  'allyswitch', 'wideguard', 'quickguard', 'afteryou', 'quash',
  'spotlight', 'healpulse', 'floralhealing', 'decorate', 'aromaticmist', 'holdhands',
]);

const PURE_NOOP_MOVES = new Set(['splash', 'celebrate', 'holdhands', 'happyhour']);

const CHOICE_ITEM_IDS = new Set(['choiceband', 'choicespecs', 'choicescarf']);

const HAZARD_MOVES = new Set(['stealthrock', 'spikes', 'toxicspikes', 'stickyweb']);
const SIDE_SUPPORT_MOVES = new Set(['reflect', 'lightscreen', 'auroraveil', 'tailwind']);
const WEATHER_SETTER_MAP: Record<string, string[]> = {
  sunnyday: ['sunnyday', 'desolateland'],
  raindance: ['raindance', 'primordialsea'],
  sandstorm: ['sandstorm'],
  hail: ['hail', 'snow', 'snowscape'],
  snowscape: ['hail', 'snow', 'snowscape'],
};
const TERRAIN_SETTER_IDS = new Set(['electricterrain', 'grassyterrain', 'mistyterrain', 'psychicterrain']);
const CONFUSION_STATUS_MOVES = new Set(['confuseray', 'supersonic', 'sweetkiss', 'flatter', 'swagger', 'teeterdance']);
const HIGH_TIER_SETUP_MOVES = new Set([
  'shellsmash', 'quiverdance', 'shiftgear', 'dragondance', 'victorydance', 'tidyup',
  'swordsdance', 'nastyplot', 'tailglow', 'geomancy', 'bellydrum', 'filletaway',
  'noretreat', 'clangoroussoul', 'coil', 'bulkup', 'calmmind', 'workup', 'growth',
]);
const DEFENSIVE_SETUP_MOVES = new Set([
  'irondefense', 'acidarmor', 'barrier', 'amnesia', 'cosmicpower', 'stockpile', 'cottonguard', 'defendorder',
]);
const STATUS_PIVOT_MOVES = new Set(['teleport', 'partingshot', 'chillyreception', 'shedtail', 'batonpass']);
const DELAYED_DAMAGE_MOVES = new Set(['futuresight', 'doomdesire']);
const REACTIVE_PROBE_EXEMPT_MOVES = new Set([
  'suckerpunch', 'thunderclap', 'upperhand', 'counter', 'mirrorcoat', 'metalburst',
  'comeuppance', 'bide', 'mefirst', 'snatch', 'magiccoat', 'encore', 'disable',
  'spite', 'grudge', 'destinybond', 'protect', 'detect', 'kingsshield', 'spikyshield',
  'banefulbunker', 'obstruct', 'silktrap', 'burningbulwark', 'endure', 'maxguard',
  'wideguard', 'quickguard', 'craftyshield', 'matblock', 'helpinghand', 'followme',
  'ragepowder', 'allyswitch', 'afteryou', 'quash', 'spotlight', 'instruct', 'copycat',
  'mirrormove', 'assist', 'focuspunch', 'shelltrap', 'beakblast',
]);

interface SimMoveProbeResult {
  failed: boolean;
  exactDamage: number;
  isPreparing: boolean;
}

/**
 * Lightweight 1-Ply @pkmn/sim Sandbox Probe (Plan 1 Hybrid AI):
 * Executes a candidate move in a cloned Battle snapshot with guaranteed accuracy & no crit
 * to obtain authoritative Gen 9 fail/immune legality and exact damage (~1.5ms/probe).
 */
function probeMoveWithSim(
  battleSnapStr: string,
  activeIdx: number,
  moveId: string,
  targetSlotIdx: number,
  sideId: BattleSideId = 'p2',
  hookConfig?: Omit<RogueBattleHookConfig, 'teraMap' | 'onLog'>
): SimMoveProbeResult | null {
  try {
    const clone = cloneBattleWithHooks(battleSnapStr, hookConfig);
    const mySide = sideId === 'p1' ? clone.p1 : clone.p2;
    const foeSide = sideId === 'p1' ? clone.p2 : clone.p1;
    const foeId = sideId === 'p1' ? 'p2' : 'p1';
    const atk = mySide.active[activeIdx];
    const def = foeSide.active[targetSlotIdx] ?? foeSide.active.find((p) => p && !p.fainted);
    if (!atk || atk.fainted || !def || def.fainted) return null;

    const activeMv = clone.dex.getActiveMove(moveId);
    if (!activeMv || !activeMv.exists) return null;
    // Make probe deterministic (ignore accuracy miss / random crits; structural fails still fire!)
    activeMv.accuracy = true;
    (activeMv as unknown as { willCrit?: boolean }).willCrit = false;

    const hpBefore = def.hp;
    const logStart = clone.log.length;
    clone.actions.useMove(activeMv, atk, { target: def });
    const newLogs = clone.log.slice(logStart);

    const isPreparing = newLogs.some((l) => l.startsWith('|-prepare|'));
    const blockedByProtect = newLogs.some(
      (l) => l.startsWith('|-activate|') && /protect|detect|shield|bunker|bulwark|obstruct|silktrap|maxguard/i.test(l)
    );
    const failed =
      !blockedByProtect &&
      !isPreparing &&
      newLogs.some(
        (l) =>
          l.startsWith('|-fail|') ||
          l.startsWith(`|-immune|${foeId}`) ||
          l.startsWith('|-notarget|') ||
          l.startsWith('|-nothing|')
      );
    const exactDamage = Math.max(0, hpBefore - def.hp);
    return { failed, exactDamage, isPreparing };
  } catch {
    return null;
  }
}

interface StatusScoreContext {
  isDoubles: boolean;
  allyMon?: SimPokemon;
  trapped?: boolean;
  justSwitchedIn?: boolean;
  switchCooldownReady?: boolean;
  bestBenchImprove?: number;
}

export function scoreStatusMove(
  battle: Battle,
  moveData: ReturnType<typeof Dex.moves.get>,
  attacker: SimPokemon,
  defender: SimPokemon | undefined,
  ctx: StatusScoreContext
): number {
  const { isDoubles, allyMon, trapped, justSwitchedIn, switchCooldownReady = true, bestBenchImprove = 0 } = ctx;
  const id = moveData.id;
  const hpRatio = attacker.hp / Math.max(1, attacker.maxhp);
  const foeHpRatio = defender ? defender.hp / Math.max(1, defender.maxhp) : 1;
  // Low-HP foe decay: when target is <35% HP, prioritize finishing attacks over slow setup/status/hazards
  const lowFoeDecay = foeHpRatio < 0.35 ? 0.35 : 1;
  const attackerTypes = attacker.getTypes();
  const defIllusion = defender ? (defender as unknown as { illusion?: SimPokemon | null }).illusion : null;
  const defenderTypes = defender ? (defIllusion ? defIllusion.getTypes() : defender.getTypes()) : ['Normal'];
  const atkAbility = isAbilitySuppressed(attacker, battle)
    ? ''
    : (attacker.ability || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const ignoresDefAbility =
    atkAbility === 'myceliummight' ||
    atkAbility === 'moldbreaker' ||
    atkAbility === 'teravolt' ||
    atkAbility === 'turboblaze';
  const rawDefAbility =
    defIllusion || !defender || isAbilitySuppressed(defender, battle)
      ? ''
      : (defender.ability || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const defAbility = ignoresDefAbility ? '' : rawDefAbility;
  const defItem = defIllusion ? '' : (defender?.item || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const atkItem = (attacker.item || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const terrain = String(battle.field.terrain || '').toLowerCase();
  const weather = String(battle.field.weather || '').toLowerCase();
  const defVolatiles = (defender?.volatiles ?? {}) as Record<string, unknown>;
  const atkVolatiles = (attacker.volatiles ?? {}) as Record<string, unknown>;
  const moveAcc = moveData.accuracy === true ? 1 : Math.max(0.35, Math.min(1, Number(moveData.accuracy || 100) / 100));

  // 0. Pure no-op moves & Sleep Talk awake / Dark Void wrong species / Stuff Cheeks no berry
  if (PURE_NOOP_MOVES.has(id)) return 0;
  if (id === 'sleeptalk' && attacker.status !== 'slp' && atkAbility !== 'comatose') return 0;
  if (id === 'darkvoid' && attacker.species.id !== 'darkrai') return 0;
  if (id === 'stuffcheeks') {
    const itemMeta = atkItem ? Dex.items.get(atkItem) : null;
    if (!itemMeta?.exists || !itemMeta.isBerry) return 0;
  }

  // 0a. Choice-item guard: never lock into non-Trick/Sleep Talk status moves (D11)
  if (CHOICE_ITEM_IDS.has(atkItem) && id !== 'trick' && id !== 'switcheroo' && id !== 'sleeptalk') {
    return 0;
  }

  // 0b. Doubles-only support moves: 0 in Singles or when Doubles ally is fainted (D9)
  if (DOUBLES_SUPPORT_ONLY_MOVES.has(id)) {
    if (!isDoubles || !allyMon || allyMon.fainted) return 0;
    return id === 'followme' || id === 'ragepowder' ? 46 : 40;
  }

  // 0c. Turn-1-only Mat Block
  if (id === 'matblock') {
    const moveActions = (attacker as unknown as { activeMoveActions?: number }).activeMoveActions ?? 0;
    if (moveActions > 0) return 0;
    return isDoubles ? 56 : 10;
  }

  // 0d. Opponent-targeted status move immunities: Prankster vs Dark (single/foe mon ONLY, NOT foeSide/all!), Psychic Terrain/Dazzling, Good as Gold, Magic Bounce (D17)
  const targetsFoeMon = isSingleOrMultiFoeMonTarget(moveData.target);
  const targetsFoe = targetsFoeMon || moveData.target === 'foeSide';
  if (targetsFoeMon && defender) {
    if (atkAbility === 'prankster' && defenderTypes.includes('Dark')) return 0;
    if (isPriorityBlockedAgainstTarget(moveData, attacker, defender, battle, true)) return 0;
    if (defAbility === 'goodasgold') return 0;
  }
  if (targetsFoe && defender) {
    if (defAbility === 'magicbounce' && moveData.flags?.reflectable) return 0;
  }

  // 1. Self-healing moves: check Heal Block, duplicate Wish, Rest wake-up support & weather attenuation
  if (SELF_HEAL_MOVES.has(id)) {
    if (Boolean(atkVolatiles.healblock)) return 0;
    if (id === 'swallow') {
      const stockpile = atkVolatiles.stockpile as { layers?: number } | undefined;
      if (!stockpile || (stockpile.layers ?? 0) <= 0) return 0;
    }
    if (id === 'wish') {
      const atkPos = (attacker as unknown as { position?: number }).position ?? 0;
      const mySlots = (attacker.side as unknown as { slotConditions?: Array<Record<string, unknown>> })?.slotConditions;
      if (mySlots?.[atkPos]?.wish) return 0;
    }
    if (id === 'rest') {
      if (atkAbility === 'insomnia' || atkAbility === 'vitalspirit' || atkAbility === 'purifyingsalt' || atkAbility === 'comatose') {
        return 0;
      }
      if ((terrain === 'electricterrain' || terrain === 'mistyterrain') && attacker.isGrounded?.()) {
        return 0;
      }
      const hasWakeSupport =
        atkItem === 'chestoberry' ||
        atkItem === 'lumberry' ||
        atkAbility === 'naturalcure' ||
        atkAbility === 'shedskin' ||
        atkAbility === 'earlybird' ||
        attacker.moveSlots.some((ms) => ms.id === 'sleeptalk');
      if (hpRatio >= 0.65) return 0;
      if (hpRatio <= 0.42) return hasWakeSupport ? 86 : 32;
      return hasWakeSupport ? 48 : 14;
    }
    if (id === 'strengthsap' && defender) {
      if (defAbility === 'sapsipper' || defAbility === 'clearbody' || defAbility === 'whitesmoke' || defAbility === 'fullmetalbody' || defAbility === 'mirrorarmor' || defAbility === 'contrary') {
        return 0;
      }
      if ((defender.boosts?.atk ?? 0) <= -6) return 0;
    }
    const weatherPenalty =
      WEATHER_HEAL_MOVES.has(id) && atkAbility === 'megasol' && atkItem !== 'utilityumbrella'
        ? 1.15
        : WEATHER_HEAL_MOVES.has(id) &&
            (weather === 'raindance' || weather === 'primordialsea' || weather === 'sandstorm' || weather === 'hail' || weather === 'snow' || weather === 'snowscape')
          ? 0.55
          : 1;
    if (hpRatio >= 0.75) return 2;
    if (hpRatio <= 0.48) return Math.round(92 * weatherPenalty);
    const slowerThanFoe = defender ? getEffectiveStat(attacker, 'spe', battle) < getEffectiveStat(defender, 'spe', battle, true) : false;
    if (hpRatio <= 0.62 && slowerThanFoe) return Math.round(62 * weatherPenalty);
    return Math.round(28 * weatherPenalty);
  }

  // 2. Protect / Detect / Max Guard: never double-Protect; discount vs Piercing Drill / Unseen Fist
  if (PROTECT_MOVES.has(id)) {
    const stalled = Boolean(atkVolatiles.stall);
    if (stalled) return 1;
    if (defAbility === 'piercingdrill' || defAbility === 'unseenfist') {
      return isDoubles ? 16 : 6;
    }
    return isDoubles ? 38 : 16;
  }

  // 3. Entry Hazards: check existing foe sideConditions, Magic Bounce (unless ignored by Mycelium Might/Mold Breaker), remaining mons & low-HP finish decay
  const mySide = attacker.side;
  const foeSide = mySide.id === 'p1' ? battle.p2 : battle.p1;
  if (HAZARD_MOVES.has(id)) {
    if (
      !ignoresDefAbility &&
      foeSide.active.some(
        (p) =>
          p &&
          !p.fainted &&
          !isAbilitySuppressed(p, battle) &&
          (p.ability || '').toLowerCase().replace(/[^a-z0-9]/g, '') === 'magicbounce'
      )
    ) {
      return 0;
    }
    const foeLiving = foeSide.pokemon.filter((p) => !p.fainted).length;
    if (foeLiving <= 1) return 0;
    const sc = foeSide.sideConditions as Record<string, { layers?: number } | undefined>;
    if (id === 'stealthrock' && sc.stealthrock) return 0;
    if (id === 'stickyweb' && sc.stickyweb) return 0;
    if (id === 'spikes' && (sc.spikes?.layers ?? 0) >= 3) return 0;
    if (id === 'toxicspikes' && (sc.toxicspikes?.layers ?? 0) >= 2) return 0;
    const baseHazard = battle.turn <= 2 ? 74 : foeLiving >= 3 ? 52 : 28;
    return Math.round(baseHazard * lowFoeDecay);
  }

  // 4. Side screens / Tailwind / Trick Room: match opponent Atk/SpA & check active conditions
  if (SIDE_SUPPORT_MOVES.has(id)) {
    const sc = mySide.sideConditions as Record<string, unknown>;
    if (sc[id]) return 0;
    if (id === 'auroraveil') {
      if (weather !== 'hail' && weather !== 'snow' && weather !== 'snowscape') return 0;
      return Math.round(76 * lowFoeDecay);
    }
    if (id === 'reflect' && defender) {
      const foePhys = getEffectiveStat(defender, 'atk', battle, true) >= getEffectiveStat(defender, 'spa', battle, true);
      return Math.round((foePhys ? 72 : 30) * lowFoeDecay);
    }
    if (id === 'lightscreen' && defender) {
      const foeSpec = getEffectiveStat(defender, 'spa', battle, true) >= getEffectiveStat(defender, 'atk', battle, true);
      return Math.round((foeSpec ? 72 : 30) * lowFoeDecay);
    }
    if (id === 'tailwind') {
      const mySpe = getEffectiveStat(attacker, 'spe', battle);
      const foeSpe = defender ? getEffectiveStat(defender, 'spe', battle, true) : 100;
      if (isDoubles) return Math.round(74 * lowFoeDecay);
      return mySpe < foeSpe ? Math.round(62 * lowFoeDecay) : 16;
    }
    return Math.round(64 * lowFoeDecay);
  }
  if (id === 'trickroom') {
    const trActive = Boolean((battle.field.pseudoWeather as Record<string, unknown> | undefined)?.trickroom);
    if (trActive) return 0;
    const mySpe = getEffectiveStat(attacker, 'spe', battle);
    const foeSpe = defender ? getEffectiveStat(defender, 'spe', battle, true) : 100;
    return mySpe < foeSpe ? Math.round(72 * lowFoeDecay) : 4;
  }

  // 4b. Weather & Terrain setters: strictly 0 if already active or overridden by Primal weather
  if (WEATHER_SETTER_MAP[id]) {
    if (weather === 'desolateland' || weather === 'primordialsea' || weather === 'deltastream') return 0;
    if (WEATHER_SETTER_MAP[id].includes(weather)) return 0;
    const benefits =
      (id === 'sunnyday' && (atkAbility === 'chlorophyll' || attackerTypes.includes('Fire') || attacker.moveSlots.some((m) => Dex.moves.get(m.id).type === 'Fire'))) ||
      (id === 'raindance' && (atkAbility === 'swiftswim' || attackerTypes.includes('Water') || attacker.moveSlots.some((m) => Dex.moves.get(m.id).type === 'Water'))) ||
      (id === 'sandstorm' && (atkAbility === 'sandrush' || attackerTypes.includes('Rock'))) ||
      ((id === 'hail' || id === 'snowscape') && (atkAbility === 'slushrush' || attackerTypes.includes('Ice') || attacker.moveSlots.some((m) => m.id === 'auroraveil')));
    return Math.round((benefits ? 54 : 10) * lowFoeDecay);
  }
  if (TERRAIN_SETTER_IDS.has(id)) {
    if (terrain === id) return 0;
    const matchType = id === 'electricterrain' ? 'Electric' : id === 'grassyterrain' ? 'Grass' : id === 'psychicterrain' ? 'Psychic' : 'Fairy';
    const benefits = attackerTypes.includes(matchType) || attacker.moveSlots.some((m) => Dex.moves.get(m.id).type === matchType);
    return Math.round((benefits ? 50 : 10) * lowFoeDecay);
  }

  // 4c. Disruption / Anti-Setup / Hazard Removal (Haze, Roar/Whirlwind, Defog, Taunt)
  if (id === 'haze') {
    const foeBoosts = Object.values(defender?.boosts ?? {}).reduce((s, v) => s + (v > 0 ? v : 0), 0);
    const myBoosts = Object.values(attacker.boosts ?? {}).reduce((s, v) => s + (v > 0 ? v : 0), 0);
    if (foeBoosts >= 2 && foeBoosts > myBoosts) return 84;
    return 0;
  }
  if (id === 'roar' || id === 'whirlwind') {
    const foeLiving = foeSide.pokemon.filter((p) => !p.fainted).length;
    if (foeLiving <= 1 || defAbility === 'suctioncups' || Boolean(defVolatiles.ingrain)) return 0;
    const foeBoosts = Object.values(defender?.boosts ?? {}).reduce((s, v) => s + (v > 0 ? v : 0), 0);
    if (foeBoosts >= 2) return 82;
    const foeHazards = foeSide.sideConditions as Record<string, unknown>;
    if (foeHazards.stealthrock || foeHazards.spikes) return 34;
    return 8;
  }
  if (id === 'defog') {
    const mySc = mySide.sideConditions as Record<string, unknown>;
    const foeSc = foeSide.sideConditions as Record<string, unknown>;
    const hasMyHazards = Boolean(mySc.stealthrock || mySc.spikes || mySc.toxicspikes || mySc.stickyweb);
    const hasFoeScreens = Boolean(foeSc.reflect || foeSc.lightscreen || foeSc.auroraveil);
    const myBench = mySide.pokemon.filter((p) => !p.fainted && !p.isActive).length;
    if ((hasMyHazards && myBench > 0) || hasFoeScreens) return Math.round(70 * lowFoeDecay);
    return 0;
  }

  // 5. Status infliction (Paralyze, Burn, Poison/Toxic, Sleep, Yawn): accuracy-scaled + anti-backfire abilities
  if ((moveData.status || id === 'yawn') && defender) {
    if (defender.status) return 0;
    if (Boolean(defVolatiles.substitute)) return 0;
    if (id === 'yawn' && Boolean(defVolatiles.yawn)) return 0;
    const defSideCond = (defender.side?.sideConditions ?? {}) as Record<string, unknown>;
    if (defSideCond.safeguard && atkAbility !== 'infiltrator') return 0;
    if (terrain === 'mistyterrain' && defender.isGrounded?.()) return 0;
    const isPowder = Boolean(moveData.flags?.powder);
    if (isPowder && (defenderTypes.includes('Grass') || defAbility === 'overcoat' || defItem === 'safetygoggles')) return 0;
    if (defAbility === 'purifyingsalt' || defAbility === 'goodasgold' || rawDefAbility === 'comatose') return 0;

    const st = id === 'yawn' ? 'slp' : moveData.status;
    // Anti-backfire check: never gift Guts / Poison Heal / Quick Feet / Marvel Scale / Toxic Boost / Flare Boost!
    if (st === 'par') {
      if (defenderTypes.includes('Electric') || defAbility === 'limber' || rawDefAbility === 'quickfeet' || rawDefAbility === 'guts' || rawDefAbility === 'marvelscale') return 0;
      if (moveData.type === 'Electric') {
        if (defenderTypes.includes('Ground') || defAbility === 'voltabsorb' || defAbility === 'lightningrod' || defAbility === 'motordrive') {
          return 0;
        }
      }
      const foeFaster = getEffectiveStat(defender, 'spe', battle, true) > getEffectiveStat(attacker, 'spe', battle);
      return Math.round((foeFaster ? 76 : 44) * moveAcc * lowFoeDecay);
    }
    if (st === 'brn') {
      if (
        defenderTypes.includes('Fire') ||
        defAbility === 'waterveil' ||
        defAbility === 'waterbubble' ||
        defAbility === 'thermalexchange' ||
        rawDefAbility === 'guts' ||
        rawDefAbility === 'flareboost' ||
        rawDefAbility === 'marvelscale' ||
        (moveData.type === 'Fire' && (defAbility === 'flashfire' || defAbility === 'wellbakedbody'))
      ) {
        return 0;
      }
      const foePhys = getEffectiveStat(defender, 'atk', battle, true) >= getEffectiveStat(defender, 'spa', battle, true);
      if (rawDefAbility === 'magicguard' && !foePhys) return 0;
      return Math.round((foePhys ? 82 : 34) * moveAcc * lowFoeDecay);
    }
    if (st === 'psn' || st === 'tox') {
      if (
        rawDefAbility === 'poisonheal' ||
        rawDefAbility === 'magicguard' ||
        rawDefAbility === 'guts' ||
        rawDefAbility === 'toxicboost' ||
        rawDefAbility === 'marvelscale' ||
        rawDefAbility === 'quickfeet'
      ) {
        return 0;
      }
      if (
        atkAbility !== 'corrosion' &&
        (defenderTypes.includes('Poison') || defenderTypes.includes('Steel') || defAbility === 'immunity' || defAbility === 'pastelveil')
      ) {
        return 0;
      }
      return Math.round((st === 'tox' ? 68 : 46) * moveAcc * lowFoeDecay);
    }
    if (st === 'slp') {
      if (defAbility === 'insomnia' || defAbility === 'vitalspirit' || defAbility === 'sweetveil') return 0;
      if (terrain === 'electricterrain' && defender.isGrounded?.()) return 0;
      return Math.round((id === 'yawn' ? 66 : 88) * moveAcc * lowFoeDecay);
    }
  }

  // 5b. Confusion moves: dedup, Substitute/Misty/Own Tempo immunity, no Swagger on physical foes
  if (CONFUSION_STATUS_MOVES.has(id) && defender) {
    if (Boolean(defVolatiles.confusion) || Boolean(defVolatiles.substitute) || defAbility === 'owntempo') return 0;
    const defSideCond = (defender.side?.sideConditions ?? {}) as Record<string, unknown>;
    if (defSideCond.safeguard && atkAbility !== 'infiltrator') return 0;
    if (terrain === 'mistyterrain' && defender.isGrounded?.()) return 0;
    if (id === 'swagger') {
      const foePhys = getEffectiveStat(defender, 'atk', battle, true) >= getEffectiveStat(defender, 'spa', battle, true);
      const hasFoulPlay = attacker.moveSlots.some((m) => m.id === 'foulplay');
      if (foePhys && !hasFoulPlay) return 0;
    }
    return Math.round(36 * moveAcc * lowFoeDecay);
  }

  // 6. Tiered Self-boosting setup moves (with Atk/SpA/Spe relevance & anti-double-dance guard)
  if (id === 'noretreat') {
    if (atkVolatiles.noretreat) return 0;
    return hpRatio >= 0.5 ? Math.round(78 * lowFoeDecay) : 10;
  }
  if (id === 'bellydrum') {
    if (hpRatio <= 0.55 || (attacker.boosts?.atk ?? 0) >= 6) return 0;
    return Math.round(82 * lowFoeDecay);
  }
  if (id === 'filletaway') {
    if (hpRatio <= 0.55 || (attacker.boosts?.atk ?? 0) >= 4) return 0;
    return Math.round(82 * lowFoeDecay);
  }
  if (id === 'clangoroussoul') {
    if (hpRatio <= 0.4 || (attacker.boosts?.atk ?? 0) >= 2) return 0;
    return Math.round(74 * lowFoeDecay);
  }
  if (id === 'curse') {
    if (attackerTypes.includes('Ghost')) {
      if (!defender || Boolean(defVolatiles.curse) || hpRatio <= 0.55) return 0;
      return Math.round(58 * lowFoeDecay);
    }
    // Non-Ghost Curse = Atk+1, Def+1, Spe-1
    const hasPhys = attacker.moveSlots.some((m) => Dex.moves.get(m.id).category === 'Physical');
    if (!hasPhys || (attacker.boosts?.atk ?? 0) >= 2 || hpRatio < 0.5) return 6;
    return Math.round(((attacker.boosts?.atk ?? 0) >= 1 ? 38 : 66) * lowFoeDecay);
  }
  if (id === 'stockpile') {
    const layers = (atkVolatiles.stockpile as { layers?: number } | undefined)?.layers ?? 0;
    if (layers >= 3 || hpRatio < 0.45) return 0;
    return Math.round((layers === 0 ? 48 : 28) * lowFoeDecay);
  }

  const selfBoosts = moveData.boosts && moveData.target === 'self' ? moveData.boosts : null;
  if (selfBoosts) {
    const boostedEntries = Object.entries(selfBoosts).filter(([, v]) => typeof v === 'number' && v > 0);
    if (boostedEntries.length > 0) {
      const statsBoosted = boostedEntries.map(([k]) => k);
      const hasPhysMove = attacker.moveSlots.some((m) => Dex.moves.get(m.id).category === 'Physical');
      const hasSpecMove = attacker.moveSlots.some((m) => Dex.moves.get(m.id).category === 'Special');
      const onlyAtk = statsBoosted.every((s) => s === 'atk');
      const onlySpa = statsBoosted.every((s) => s === 'spa');
      const onlySpe = statsBoosted.every((s) => s === 'spe');
      if (onlyAtk && !hasPhysMove) return 0;
      if (onlySpa && !hasSpecMove) return 0;
      if (onlySpe && defender && getEffectiveStat(attacker, 'spe', battle) >= getEffectiveStat(defender, 'spe', battle, true)) {
        return 4;
      }

      const curBoosts = attacker.boosts as unknown as Record<string, number>;
      const alreadyAtTwo = boostedEntries.every(([stat]) => (curBoosts[stat] ?? 0) >= 2);
      if (alreadyAtTwo) return 4;
      const alreadyAtOne = boostedEntries.every(([stat]) => (curBoosts[stat] ?? 0) >= 1);
      if (alreadyAtOne && hpRatio < 0.75) return 10;

      const foeThreat = Math.max(
        ...defenderTypes.map((ft) => computeEffectiveTypeMultiplier(ft.toLowerCase(), ft, defender, attacker, false, battle))
      );
      if (hpRatio < 0.48) return 6;
      if (foeThreat >= 2 && defender && getEffectiveStat(defender, 'spe', battle, true) > getEffectiveStat(attacker, 'spe', battle)) {
        return 10;
      }

      const totalBoostGain = boostedEntries.reduce((sum, [, v]) => sum + Number(v || 0), 0);
      let baseSetupScore: number;
      if (HIGH_TIER_SETUP_MOVES.has(id)) {
        baseSetupScore = alreadyAtOne ? 44 : hpRatio >= 0.68 && foeThreat <= 1 ? 76 : 42;
      } else if (DEFENSIVE_SETUP_MOVES.has(id) || totalBoostGain >= 2) {
        const hasSynergy = attacker.moveSlots.some((m) => m.id === 'bodypress' || m.id === 'storedpower' || SELF_HEAL_MOVES.has(m.id));
        const raw = hasSynergy ? 64 : 46;
        baseSetupScore = alreadyAtOne ? Math.min(34, raw - 18) : hpRatio >= 0.65 && foeThreat <= 1 ? raw : 26;
      } else {
        // Weak +1 single-stat moves (Harden, Withdraw, Defense Curl, Meditate, Sharpen): NEVER outscore real attacks!
        baseSetupScore = alreadyAtOne ? 4 : 10;
      }
      return Math.round(baseSetupScore * lowFoeDecay);
    }
  }

  // 6b. Foe stat-dropping moves (Growl, Leer, Screech, Charm, Eerie Impulse, Sand Attack, etc.)
  const foeDrops = moveData.boosts && targetsFoe ? moveData.boosts : null;
  if (foeDrops && defender) {
    if (
      Boolean(defVolatiles.substitute) ||
      defAbility === 'clearbody' ||
      defAbility === 'whitesmoke' ||
      defAbility === 'fullmetalbody' ||
      defAbility === 'mirrorarmor' ||
      defAbility === 'contrary' ||
      defAbility === 'defiant' ||
      defAbility === 'competitive'
    ) {
      return 0;
    }
    const dropEntries = Object.entries(foeDrops).filter(([, v]) => typeof v === 'number' && v < 0);
    if (dropEntries.length > 0) {
      const defBoosts = defender.boosts as unknown as Record<string, number>;
      const allCapped = dropEntries.every(([s]) => (defBoosts[s] ?? 0) <= -6);
      if (allCapped) return 0;
      const totalDrop = dropEntries.reduce((sum, [, v]) => sum + Math.abs(Number(v || 0)), 0);
      if (totalDrop >= 2) {
        const dropsAtk = dropEntries.some(([s]) => s === 'atk');
        const dropsSpa = dropEntries.some(([s]) => s === 'spa');
        const dropsSpe = dropEntries.some(([s]) => s === 'spe');
        const foePhys = getEffectiveStat(defender, 'atk', battle, true) >= getEffectiveStat(defender, 'spa', battle, true);
        const foeFaster = getEffectiveStat(defender, 'spe', battle, true) > getEffectiveStat(attacker, 'spe', battle);
        if ((dropsAtk && foePhys) || (dropsSpa && !foePhys) || (dropsSpe && foeFaster)) {
          return Math.round(44 * moveAcc * lowFoeDecay);
        }
        return Math.round(24 * moveAcc * lowFoeDecay);
      }
      // Weak -1 debuffs (Growl, Tail Whip, Leer, Sand Attack): very low priority
      return Math.round(12 * moveAcc * lowFoeDecay);
    }
  }

  // 7. Tactical pivot, suicide-support & utility status moves
  if (id === 'substitute') {
    if (atkVolatiles.substitute || hpRatio <= 0.3) return 0;
    return Math.round(48 * lowFoeDecay);
  }
  if (id === 'leechseed') {
    if (!defender || defenderTypes.includes('Grass') || defAbility === 'sapsipper' || Boolean(defVolatiles.leechseed) || Boolean(defVolatiles.substitute)) {
      return 0;
    }
    return Math.round(64 * moveAcc * lowFoeDecay);
  }
  if (id === 'taunt') {
    if (Boolean(defVolatiles.taunt)) return 0;
    return Math.round((foeHpRatio > 0.5 ? 50 : 18) * lowFoeDecay);
  }
  if (id === 'encore' || id === 'disable' || id === 'torment' || id === 'healblock' || id === 'embargo') {
    if (Boolean(defVolatiles[id])) return 0;
    if (id === 'embargo' && !defItem) return 0;
    if ((id === 'encore' || id === 'disable') && !(defender as unknown as { lastMove?: unknown })?.lastMove) return 0;
    return Math.round(38 * lowFoeDecay);
  }
  if (id === 'focusenergy' || id === 'ingrain' || id === 'aquaring' || id === 'magnetrise' || id === 'imprison' || id === 'charge') {
    if (Boolean(atkVolatiles[id])) return 0;
    if (id === 'charge' && !attacker.moveSlots.some((m) => Dex.moves.get(m.id).type === 'Electric' && Dex.moves.get(m.id).category !== 'Status')) {
      return 0;
    }
    return 18;
  }
  if (id === 'destinybond') {
    const lastMv = (attacker as unknown as { lastMove?: { id?: string } })?.lastMove?.id;
    if (Boolean(atkVolatiles.destinybond) || lastMv === 'destinybond') return 0;
    const faster = defender ? getEffectiveStat(attacker, 'spe', battle) >= getEffectiveStat(defender, 'spe', battle, true) : false;
    return hpRatio <= 0.35 && faster ? 66 : 10;
  }
  if (id === 'perishsong') {
    const livingAllies = mySide.pokemon.filter((p) => !p.fainted).length;
    if (Boolean(defVolatiles.perishsong) || livingAllies <= 1) return 0;
    return 24;
  }
  if (id === 'memento' || id === 'healingwish' || id === 'lunardance') {
    const validBench = mySide.pokemon.some((p) => {
      if (p === attacker || p.isActive || p.fainted) return false;
      if (id === 'memento') return p.hp > p.maxhp * 0.35;
      return p.hp < p.maxhp * 0.7 || Boolean(p.status);
    });
    if (!validBench || hpRatio > 0.35) return 0;
    return 68;
  }
  if (id === 'attract') {
    if (!defender || Boolean(defVolatiles.attract) || defAbility === 'oblivious' || defAbility === 'aromaveil') return 0;
    if (!attacker.gender || !defender.gender || attacker.gender === defender.gender) return 0;
    return 32;
  }
  if (id === 'trick' || id === 'switcheroo') {
    if (!defender || !atkItem) return 0;
    if (defAbility === 'stickyhold' || defItem === 'boosterenergy' || defItem.endsWith('ite') || defItem.endsWith('iumz') || CHOICE_ITEM_IDS.has(defItem)) {
      return 0;
    }
    if (CHOICE_ITEM_IDS.has(atkItem) || atkItem === 'flameorb' || atkItem === 'toxicorb') {
      return Math.round(56 * lowFoeDecay);
    }
    return 0;
  }
  if (id === 'partingshot' || id === 'chillyreception' || id === 'shedtail' || id === 'teleport') {
    if (trapped) return 0;
    const hasHealthyBench = mySide.pokemon.some(
      (p) => p !== attacker && !p.isActive && !p.fainted && p.hp > p.maxhp * 0.35
    );
    if (!hasHealthyBench) return 0;
    if (id === 'shedtail' && hpRatio <= 0.55) return 0;
    // Anti-ping-pong guard: never spam Teleport/Pivot immediately after switching in or during switch cooldown!
    if (justSwitchedIn || !switchCooldownReady) {
      return id === 'teleport' ? 0 : 12;
    }
    const foeThreat = Math.max(
      ...defenderTypes.map((ft) => computeEffectiveTypeMultiplier(ft.toLowerCase(), ft, defender, attacker, false, battle))
    );
    if (id === 'teleport') {
      // Teleport is -6 priority (takes a free hit first!): only pivot out when genuinely threatened with a better bench, or dramatically outmatched!
      if (foeThreat >= 2 && bestBenchImprove >= 0.5 && hpRatio > 0.35) return 64;
      if (bestBenchImprove >= 1.8 && hpRatio > 0.5) return 42;
      return 6;
    }
    return foeThreat >= 2 ? 84 : bestBenchImprove >= 0.6 ? 56 : 28;
  }
  if (id === 'batonpass') {
    const curBoosts = Object.values(attacker.boosts ?? {}).reduce((s, v) => s + (v > 0 ? v : 0), 0);
    const hasHealthyBench = mySide.pokemon.some(
      (p) => p !== attacker && !p.isActive && !p.fainted && p.hp > p.maxhp * 0.35
    );
    if (curBoosts < 2 || !hasHealthyBench || justSwitchedIn) return 0;
    return hpRatio < 0.55 ? 115 : 78;
  }
  // Low fallback (10 instead of 32) so unrecognized status moves never outscore real attacks!
  return 10;
}

const OFFENSIVE_PIVOT_MOVES = new Set(['uturn', 'voltswitch', 'flipturn']);
const lastVoluntarySwitchTurnBySide = new WeakMap<object, number>();

/**
 * Estimates entry hazard HP loss fraction (and Toxic Spikes pressure) for switching a bench mon into its own side.
 * Respects Heavy-Duty Boots, Magic Guard, Flying/Levitate/Air Balloon grounding, and Poison absorption.
 */
export function estimateSwitchHazardCost(
  mon: SimPokemon,
  _battle?: Battle
): { hpLossFrac: number; statusPenalty: number } {
  const item = (mon.item || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const ab = (mon.ability || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (item === 'heavydutyboots' || ab === 'magicguard') {
    return { hpLossFrac: 0, statusPenalty: 0 };
  }

  const sc = (mon.side?.sideConditions ?? {}) as Record<string, { layers?: number } | undefined>;
  const myTypes = mon.getTypes();
  const isGrounded = !myTypes.includes('Flying') && ab !== 'levitate' && ab !== 'eelevate' && item !== 'airballoon';

  let hpLossFrac = 0;
  if (sc.stealthrock) {
    const rockEff = getTypeMultiplier('Rock', myTypes);
    hpLossFrac += 0.125 * rockEff;
  }
  if (sc.spikes && isGrounded) {
    const layers = Number(sc.spikes.layers ?? 1);
    hpLossFrac += layers >= 3 ? 0.25 : layers === 2 ? 0.167 : 0.125;
  }

  let statusPenalty = 0;
  if (sc.toxicspikes && isGrounded) {
    if (myTypes.includes('Poison')) {
      statusPenalty = -0.35; // Grounded Poison absorbs Toxic Spikes for the whole team!
    } else if (!myTypes.includes('Steel') && !mon.status && ab !== 'immunity' && ab !== 'purifyingsalt') {
      const layers = Number(sc.toxicspikes.layers ?? 1);
      statusPenalty = layers >= 2 ? 0.65 : 0.35;
    }
  }

  return { hpLossFrac, statusPenalty };
}

export function scoreBenchMatchupMulti(
  mon: Battle['p2']['pokemon'][number],
  foes: SimPokemon[],
  battle: Battle,
  isSwitchIn: boolean
): number {
  const myTypes = mon.getTypes();
  const hpRatio = mon.hp / Math.max(1, mon.maxhp);
  let effectiveHpRatio = hpRatio;
  let hazardStatusPenalty = 0;

  if (isSwitchIn) {
    const { hpLossFrac, statusPenalty } = estimateSwitchHazardCost(mon, battle);
    effectiveHpRatio = hpRatio - hpLossFrac;
    hazardStatusPenalty = statusPenalty;
    // Never willingly switch a Pokémon in to immediately faint to Stealth Rock / Spikes
    if (effectiveHpRatio <= 0.05) {
      return -99;
    }
  }

  const targetList = foes.length > 0 ? foes : [undefined];
  let totalScore = 0;
  for (const foe of targetList) {
    const foeIllusion = foe ? (foe as unknown as { illusion?: SimPokemon | null }).illusion : null;
    const foeTypes = foe ? (foeIllusion ? foeIllusion.getTypes() : foe.getTypes()) : ['Normal'];
    let offScore = 0;
    for (const mvSlot of mon.moveSlots) {
      if ((mvSlot.pp ?? 1) <= 0) continue;
      const mv = Dex.moves.get(mvSlot.id);
      if (mv.category === 'Status') continue;
      const { moveType } = resolveEffectiveMoveType(mv.id, mv.type, mon, battle);
      const rawEff = foe
        ? computeEffectiveTypeMultiplier(mv.id, moveType, mon, foe, true, battle)
        : getTypeMultiplier(moveType, foeTypes);
      // Fixed-damage moves (Seismic Toss / Night Shade / Dragon Rage / Sonic Boom) do NOT gain 2x type effectiveness or STAB!
      const isFixedDmg = mv.id === 'seismictoss' || mv.id === 'nightshade' || mv.id === 'dragonrage' || mv.id === 'sonicboom';
      const eff = isFixedDmg ? (rawEff > 0 ? 1 : 0) : rawEff;
      const stab = !isFixedDmg && myTypes.includes(moveType) ? 1.5 : 1;
      const monAb = (mon.ability || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      const switchInAbilityBoost =
        isSwitchIn && monAb === 'specialorder' && mv.category === 'Special' ? 1.35 : 1;
      offScore = Math.max(offScore, eff * stab * switchInAbilityBoost);
    }
    let defPenalty = 1;
    for (const ft of foeTypes) {
      // Respect Levitate / Earth Eater / Flash Fire / Water Absorb / Sap Sipper when judging incoming threat (D18)
      const incoming = computeEffectiveTypeMultiplier(ft.toLowerCase(), ft, foe, mon, false, battle);
      defPenalty = Math.max(defPenalty, incoming);
    }
    totalScore += offScore * 2 - defPenalty;
  }

  const avgMatchup = totalScore / targetList.length;
  return avgMatchup * (0.45 + 0.55 * Math.max(0, effectiveHpRatio)) - hazardStatusPenalty;
}

/**
 * 6-Dimensional Emerald Rogue AI supporting Singles, Doubles, Human-Like Smart Switching
 * (Hazard-Aware, Choice-Lock/Immunity Escape, Stat-Drop Retreat, Doubles Switch, Anti-Ping-Pong),
 * Real Expected Damage, OHKO/Priority Finishing, Pivot Moves, Semantic Status Filtering,
 * Doubles Focus-Fire + Friendly-Fire Avoidance, and Smart Z-Move/Dynamax/Mega Timing.
 */
export function chooseEnemyAction(battle: Battle, kind: BattleKind, aiCtx?: EnemyAiContext): string {
  const sideId: BattleSideId = aiCtx?.sideId ?? 'p2';
  const mySide = sideId === 'p1' ? battle.p1 : battle.p2;
  const foeSide = sideId === 'p1' ? battle.p2 : battle.p1;
  const req = mySide.activeRequest as
    | {
        forceSwitch?: boolean[];
        active?: Array<{
          moves: SimActiveMoveReq[];
          trapped?: boolean;
          maybeTrapped?: boolean;
          canMegaEvo?: boolean;
          canUltraBurst?: boolean;
          canZMove?: Array<{ move: string; target?: string } | null>;
          canDynamax?: boolean;
          canTerastallize?: string;
          maxMoves?: { maxMoves: Array<{ move: string; target?: string; disabled?: boolean }> };
        } | null>;
        side?: { pokemon: Array<{ active: boolean; condition: string; reviving?: boolean }> };
      }
    | undefined;

  if (!req) return 'default';
  const rand = aiCtx?.rng ?? Math.random;
  const difficulty = aiCtx?.difficulty ?? 'AVERAGE';
  const isBossOrKey = kind === 'BOSS' || Boolean(aiCtx?.isKeyTrainer);

  const isDoubles = mySide.active.length > 1;
  const smartSwitch =
    kind !== 'WILD' &&
    shouldTrainerSmartSwitch({
      difficulty,
      stage: aiCtx?.stage,
      isKeyTrainer: isBossOrKey,
    });

  const livingPlayerSlots = foeSide.active
    .map((p, idx) => ({ p, slot: idx + 1 }))
    .filter(({ p }) => p && !p.fainted);
  const livingPlayerMons = livingPlayerSlots.map((x) => x.p);
  const primaryFoe = livingPlayerSlots[0]?.p;

  // Handle forced switch(es) — supports Revival Blessing (`reviving: true`) & smartSwitch hazard-aware counter picking
  if (req.forceSwitch && req.side?.pokemon) {
    const usedSlots = new Set<number>();
    const choices: string[] = [];

    for (let i = 0; i < req.forceSwitch.length; i++) {
      if (!req.forceSwitch[i]) {
        choices.push('pass');
        continue;
      }
      const isReviving = Boolean(req.side.pokemon[i]?.reviving);
      const candidates = req.side.pokemon
        .map((p, idx) => ({ p, slot: idx + 1, simMon: mySide.pokemon[idx] }))
        .filter(({ p, slot }) => {
          if (p.active || usedSlots.has(slot)) return false;
          const isFainted = p.condition.endsWith('fnt');
          return isReviving ? isFainted : !isFainted;
        });
      if (candidates.length > 0) {
        let chosen = candidates[0];
        if (!isReviving && smartSwitch && candidates.length > 1) {
          candidates.sort(
            (a, b) =>
              (b.simMon ? scoreBenchMatchupMulti(b.simMon, livingPlayerMons, battle, true) : -99) -
              (a.simMon ? scoreBenchMatchupMulti(a.simMon, livingPlayerMons, battle, true) : -99)
          );
          chosen = candidates[0];
        }
        usedSlots.add(chosen.slot);
        choices.push(`switch ${chosen.slot}`);
      } else {
        choices.push('pass');
      }
    }
    return choices.join(', ');
  }

  const activeReqs = req.active ?? [];
  if (activeReqs.length === 0) return 'default';

  // Difficulty-scaled noise: EASY plays looser; BRUTAL/BOSS play tight tactical lines
  const noiseScale =
    difficulty === 'EASY'
      ? 26
      : difficulty === 'AVERAGE'
        ? isBossOrKey
          ? 6
          : 12
        : 1; // BRUTAL

  const choices: string[] = [];
  const usedVoluntarySwitchSlots = new Set<number>();
  let switchedThisTurn = false;
  let usedMegaThisTurn = false;
  let usedZThisTurn = false;
  let usedDmaxThisTurn = false;
  let usedTeraThisTurn = false;
  const aceSim = aiCtx?.aceSim ?? mySide.pokemon[mySide.pokemon.length - 1];
  const livingEnemiesCount = mySide.pokemon.filter((p) => !p.fainted).length;
  const switchHistory = aiCtx?.switchHistory ?? mySide;
  const lastSwitchTurn = lastVoluntarySwitchTurnBySide.get(switchHistory) ?? -99;

  let battleSnapStr: string | null = null;
  let totalSimProbesUsed = 0;
  const simProbeCache = new Map<string, SimMoveProbeResult | null>();
  const canUseSimProbe = kind !== 'WILD' && !aiCtx?.disableSimProbe;
  const getSimProbe = (
    slotIdx: number,
    moveId: string,
    targetMon: SimPokemon | undefined,
    targetSlotNum: number
  ): SimMoveProbeResult | null => {
    if (!canUseSimProbe || !targetMon) return null;
    // Never peek through player's active Illusion!
    const hasIllusion = Boolean((targetMon as unknown as { illusion?: SimPokemon | null }).illusion);
    if (hasIllusion) return null;
    const key = `${slotIdx}:${moveId}:${targetSlotNum}`;
    if (simProbeCache.has(key)) return simProbeCache.get(key) ?? null;
    if (totalSimProbesUsed >= 8) return null;
    if (!battleSnapStr) {
      try {
        battleSnapStr = JSON.stringify(battle.toJSON());
      } catch {
        return null;
      }
    }
    totalSimProbesUsed += 1;
    const res = probeMoveWithSim(battleSnapStr, slotIdx, moveId, Math.max(0, targetSlotNum - 1), sideId, aiCtx?.hookConfig);
    simProbeCache.set(key, res);
    return res;
  };

  for (let activeIdx = 0; activeIdx < activeReqs.length; activeIdx++) {
    const slotReq = activeReqs[activeIdx];
    const enemyActive = mySide.active[activeIdx];
    if (!slotReq || !enemyActive || enemyActive.fainted) {
      choices.push('pass');
      continue;
    }

    const legal = (slotReq.moves ?? [])
      .map((m, idx) => ({ m, slot: idx + 1 }))
      .filter(({ m }) => !m.disabled);

    if (legal.length === 0) {
      choices.push('move 1');
      continue;
    }

    const allyIdx = activeIdx === 0 ? 1 : 0;
    const allyMon = isDoubles ? mySide.active[allyIdx] : undefined;

    // Human-like Voluntary Smart Switch (Singles & Doubles, max 1 switch/turn, hazard-aware, anti-ping-pong)
    const positiveBoostTotal = Object.values(enemyActive.boosts ?? {}).reduce(
      (sum, val) => sum + (val > 0 ? val : 0),
      0
    );
    const isDynamaxActive = Boolean((enemyActive.volatiles as Record<string, unknown> | undefined)?.dynamax);
    const maxThreatTaken =
      livingPlayerMons.length > 0
        ? Math.max(
            ...livingPlayerMons.flatMap((foe) => {
              const foeIllusion = (foe as unknown as { illusion?: SimPokemon | null }).illusion;
              const foeTypes = foeIllusion ? foeIllusion.getTypes() : foe.getTypes();
              return foeTypes.map((ft) =>
                computeEffectiveTypeMultiplier(ft.toLowerCase(), ft, foe, enemyActive, false, battle)
              );
            })
          )
        : 1;

    const slotFailedRaw = aiCtx?.failedMoveIdsBySlot?.[activeIdx];
    const slotFailedMoves: Set<string> = slotFailedRaw
      ? slotFailedRaw instanceof Set
        ? slotFailedRaw
        : new Set(slotFailedRaw)
      : new Set<string>();
    const cooldownReady = battle.turn - lastSwitchTurn >= 2;
    // Use activeMoveActions === 0 (activeTurns is already incremented to 1 before request!) (D10)
    const justSwitchedIn =
      ((enemyActive as unknown as { activeMoveActions?: number }).activeMoveActions ?? 0) === 0 && battle.turn > 1;
    const isTrappedNow = Boolean(slotReq.trapped || slotReq.maybeTrapped);

    // Precompute best bench improvement once so both Smart Switch & Teleport/Pivot share the same matchup awareness
    let bestBenchImprove = 0;
    if (req.side?.pokemon && livingPlayerMons.length > 0) {
      const currScoreForPivot = scoreBenchMatchupMulti(enemyActive, livingPlayerMons, battle, false);
      for (let bIdx = 0; bIdx < req.side.pokemon.length; bIdx++) {
        const bp = req.side.pokemon[bIdx];
        const bSim = mySide.pokemon[bIdx];
        if (!bp || bp.active || bp.condition.endsWith('fnt') || !bSim || bSim.hp <= bSim.maxhp * 0.35) continue;
        const bScore = scoreBenchMatchupMulti(bSim, livingPlayerMons, battle, true);
        bestBenchImprove = Math.max(bestBenchImprove, bScore - currScoreForPivot);
      }
    }
    const statusCtx: StatusScoreContext = {
      isDoubles,
      allyMon,
      trapped: isTrappedNow,
      justSwitchedIn,
      switchCooldownReady: cooldownReady,
      bestBenchImprove,
    };

    let myBestAttackEff = 0;
    let hasDamagingMove = false;
    let bestStatusUtil = 0;
    let hasSafeFastPivot = false;
    const mySpe = getEffectiveStat(enemyActive, 'spe', battle);
    const fastestFoeSpe = livingPlayerMons.reduce((mx, f) => Math.max(mx, getEffectiveStat(f, 'spe', battle, true)), 0);

    for (const c of legal) {
      if (slotFailedMoves.has(c.m.id)) continue;
      const md = Dex.moves.get(c.m.id);
      if (md.category === 'Status') {
        bestStatusUtil = Math.max(bestStatusUtil, scoreStatusMove(battle, md, enemyActive, primaryFoe, statusCtx));
      } else {
        hasDamagingMove = true;
        const { moveType } = resolveEffectiveMoveType(md.id, md.type, enemyActive, battle);
        for (const foe of livingPlayerMons) {
          const eff = computeEffectiveTypeMultiplier(md.id, moveType, enemyActive, foe, true, battle);
          if (eff > myBestAttackEff) myBestAttackEff = eff;
          if (OFFENSIVE_PIVOT_MOVES.has(md.id) && eff > 0 && mySpe >= fastestFoeSpe && maxThreatTaken < 4) {
            hasSafeFastPivot = true;
          }
        }
      }
    }

    const choiceLockedStatus =
      Boolean((enemyActive.volatiles as Record<string, unknown> | undefined)?.choicelock) &&
      !hasDamagingMove &&
      bestStatusUtil < 55;
    const walledZeroDamage =
      (hasDamagingMove && myBestAttackEff === 0 && bestStatusUtil < 55) || choiceLockedStatus;
    const lethal4xWeak = maxThreatTaken >= 4 && myBestAttackEff < 2;
    const atkBoost = enemyActive.boosts?.atk ?? 0;
    const spaBoost = enemyActive.boosts?.spa ?? 0;
    const primaryStatDropped =
      (enemyActive.baseStoredStats.atk >= enemyActive.baseStoredStats.spa && atkBoost <= -2) ||
      (enemyActive.baseStoredStats.spa >= enemyActive.baseStoredStats.atk && spaBoost <= -2);

    const canAttemptSwitch =
      smartSwitch &&
      !switchedThisTurn &&
      !isDynamaxActive &&
      !isTrappedNow &&
      req.side?.pokemon &&
      livingPlayerMons.length > 0 &&
      (walledZeroDamage || (positiveBoostTotal < 2 && !justSwitchedIn && cooldownReady));

    if (canAttemptSwitch) {
      const shouldEvaluateBench =
        walledZeroDamage ||
        lethal4xWeak ||
        (primaryStatDropped && !hasSafeFastPivot) ||
        (maxThreatTaken >= 2 &&
          myBestAttackEff <= (isDoubles ? 0.5 : 1) &&
          !hasSafeFastPivot &&
          (difficulty === 'BRUTAL' || isBossOrKey || battle.turn % 2 === 0));

      if (shouldEvaluateBench) {
        const bench = (req.side?.pokemon ?? [])
          .map((p, idx) => ({ p, slot: idx + 1, simMon: mySide.pokemon[idx] }))
          .filter(({ p, slot, simMon }) => {
            if (p.active || p.condition.endsWith('fnt') || usedVoluntarySwitchSlots.has(slot) || !simMon) {
              return false;
            }
            const { hpLossFrac } = estimateSwitchHazardCost(simMon, battle);
            const postHpRatio = simMon.hp / Math.max(1, simMon.maxhp) - hpLossFrac;
            return postHpRatio > (walledZeroDamage ? 0.15 : 0.35);
          });

        if (bench.length > 0) {
          bench.sort(
            (a, b) =>
              scoreBenchMatchupMulti(b.simMon, livingPlayerMons, battle, true) -
              scoreBenchMatchupMulti(a.simMon, livingPlayerMons, battle, true)
          );
          const bestBench = bench[0];
          const bestBenchScore = scoreBenchMatchupMulti(bestBench.simMon, livingPlayerMons, battle, true);
          const currScore = scoreBenchMatchupMulti(enemyActive, livingPlayerMons, battle, false);
          // Prevent A <-> B switch oscillation when walled: only bypass cooldown if bench can actually hit a foe!
          let benchCanDamageFoe = false;
          for (const mvSlot of bestBench.simMon.moveSlots) {
            if ((mvSlot.pp ?? 1) <= 0) continue;
            const bmv = Dex.moves.get(mvSlot.id);
            if (bmv.category === 'Status') continue;
            const { moveType } = resolveEffectiveMoveType(bmv.id, bmv.type, bestBench.simMon, battle);
            if (livingPlayerMons.some((f) => computeEffectiveTypeMultiplier(bmv.id, moveType, bestBench.simMon, f, true, battle) > 0)) {
              benchCanDamageFoe = true;
              break;
            }
          }
          const allowWalledBypass = walledZeroDamage && benchCanDamageFoe;
          const requiredMargin = allowWalledBypass
            ? 0.2
            : lethal4xWeak || primaryStatDropped
              ? 1.1
              : isDoubles
                ? 1.6
                : 1.4;
          if (
            (allowWalledBypass || (!justSwitchedIn && cooldownReady)) &&
            bestBenchScore > -50 &&
            bestBenchScore >= currScore + requiredMargin
          ) {
            usedVoluntarySwitchSlots.add(bestBench.slot);
            switchedThisTurn = true;
            lastVoluntarySwitchTurnBySide.set(switchHistory, battle.turn);
            choices.push(`switch ${bestBench.slot}`);
            continue;
          }
        }
      }
    }

    const hasHealthyBenchForPivot = Boolean(
      req.side?.pokemon?.some((p, idx) => {
        if (p.active || p.condition.endsWith('fnt')) return false;
        const sm = mySide.pokemon[idx];
        return Boolean(sm && sm.hp > sm.maxhp * 0.35);
      })
    );

    const allowedGimmicks = isBossOrKey ? (aiCtx?.enabledGimmicks ?? []) : [];
    const monUsedGimmick = Boolean(aiCtx?.usedGimmickMons?.has(enemyActive));
    const isUltraNecrozmaZ =
      enemyActive.species.id === 'necrozmaultra' && enemyActive.item === 'ultranecroziumz';
    const regularZAvailable =
      allowedGimmicks.includes('zmove') && (aiCtx?.zMoveChargeAvailable ?? true);
    const hasUltraBonusZHere =
      isUltraNecrozmaZ &&
      allowedGimmicks.includes('zmove') &&
      aiCtx?.ultraBurstBonusZSim === enemyActive;
    const canMonUseNonZ = !monUsedGimmick;
    const canMonUseZ =
      (!monUsedGimmick && regularZAvailable) ||
      (isUltraNecrozmaZ && (regularZAvailable || hasUltraBonusZHere));
    const isAlreadyDmax = Boolean((enemyActive.volatiles as Record<string, unknown>)?.dynamax);
    const liveMaxMoves =
      slotReq.maxMoves?.maxMoves ??
      ((enemyActive as unknown as { getDynamaxRequest?: (skip?: boolean) => { maxMoves?: Array<{ move: string; target?: string; disabled?: boolean }> } | null }).getDynamaxRequest?.(true)?.maxMoves);
    const plannedTeraType =
      allowedGimmicks.includes('tera') &&
      slotReq.canTerastallize &&
      !usedTeraThisTurn &&
      isBossOrKey &&
      canMonUseNonZ &&
      !isMegaSpecies(enemyActive.species) &&
      !isPrimalSpecies(enemyActive.species) &&
      !isAlreadyDmax
        ? slotReq.canTerastallize
        : undefined;

    let picked = legal[0];
    let pickedTargetSlot = livingPlayerSlots[0]?.slot ?? 1;
    let pickedUseZ = false;

    if (kind === 'WILD') {
      picked = legal[Math.floor(rand() * legal.length)];
      const randTarget = livingPlayerSlots[Math.floor(rand() * Math.max(1, livingPlayerSlots.length))];
      pickedTargetSlot = randTarget?.slot ?? 1;
    } else {
      let bestScore = -Infinity;
      const dangerousSpread = new Set<string>();
      const saferHit = { score: 0, candidate: picked, target: pickedTargetSlot, useZ: false };
      const consider = (candidate: typeof picked, target: number, score: number, useZ: boolean) => {
        if (score > bestScore) {
          bestScore = score;
          picked = candidate;
          pickedTargetSlot = target;
          pickedUseZ = useZ;
        }
        // Reuse the score and target. Re-scoring would consume another random draw.
        if (!allyMon || score <= saferHit.score || (!useZ && dangerousSpread.has(candidate.m.id))) return;
        if (Dex.moves.get(candidate.m.id).category === 'Status') return;
        saferHit.score = score;
        saferHit.candidate = candidate;
        saferHit.target = target;
        saferHit.useZ = useZ;
      };

      const scoreMoveAgainstTarget = (
        baseMoveData: ReturnType<typeof Dex.moves.get>,
        targetEntry: { p: SimPokemon; slot: number } | undefined,
        useZPower: boolean,
        useMaxMoveSlot?: { move: string; target?: string } | null,
        teraPreviewType?: string,
        zMoveName?: string
      ): number => {
        const noise = rand() * noiseScale;

        // When Dynamaxed, score the ACTUAL Max Move (Max Guard vs single-target Max attack!) (D9)
        const moveData =
          useMaxMoveSlot && useMaxMoveSlot.move
            ? Dex.moves.get(useMaxMoveSlot.move)
            : baseMoveData;

        // Layer 0 Live Matchup Failure Memory: never repeat a move that already failed/immuned in this matchup!
        if (!useZPower && !useMaxMoveSlot && slotFailedMoves.has(moveData.id)) {
          return 0;
        }

        // Layer 2 Lightweight @pkmn/sim 1-Ply Sandbox Probe (authoritative fail/immune + exact hit damage)
        const simProbe =
          !useZPower && !useMaxMoveSlot && targetEntry?.p && !REACTIVE_PROBE_EXEMPT_MOVES.has(moveData.id)
            ? getSimProbe(activeIdx, moveData.id, targetEntry.p, targetEntry.slot)
            : null;
        if (simProbe?.failed) {
          return 0;
        }

        if (moveData.category === 'Status') {
          const baseStatusScore = scoreStatusMove(battle, moveData, enemyActive, targetEntry?.p, statusCtx);
          if (useZPower) {
            // Only grant Status Z-Move bonus when the base Status move is actually legal/useful (D24)
            return baseStatusScore > 0 ? baseStatusScore + 22 + noise : 0;
          }
          return baseStatusScore > 0 ? baseStatusScore + noise : 0;
        }

        const overrideBp = useZPower
          ? getZMoveBasePower(baseMoveData, zMoveName)
          : useMaxMoveSlot
            ? getMaxMoveBasePower(baseMoveData)
            : undefined;
        const effectiveTargetKind = useMaxMoveSlot?.target ?? (useZPower ? 'normal' : moveData.target);
        const isSpreadFoes = !useZPower && !useMaxMoveSlot && effectiveTargetKind === 'allAdjacentFoes';
        const isAllAdjacent = !useZPower && !useMaxMoveSlot && effectiveTargetKind === 'allAdjacent';

        // Self-KO moves (Explosion/Self-Destruct/Misty Explosion): NEVER suicide as last mon! (D17)
        if (!useZPower && !useMaxMoveSlot && SELF_DESTRUCT_MOVES.has(baseMoveData.id)) {
          if (livingEnemiesCount <= 1) return 0;
        }

        const evalSingle = (foe: SimPokemon, spreadScale = 1, probeOverride?: SimMoveProbeResult | null): number => {
          const est = estimateExpectedDamage(
            useMaxMoveSlot ? { ...baseMoveData, id: moveData.id, type: moveData.type, priority: 0, accuracy: true } as ReturnType<typeof Dex.moves.get> : baseMoveData,
            enemyActive,
            foe,
            overrideBp,
            battle,
            true,
            teraPreviewType
          );
          if (est.eff === 0) return 0;

          let effectiveHpFrac = est.hpFrac;
          let effectiveMaxHpFrac = est.maxHpFrac;
          const isDelayed = !useZPower && !useMaxMoveSlot && DELAYED_DAMAGE_MOVES.has(baseMoveData.id);
          if (
            probeOverride &&
            !probeOverride.isPreparing &&
            !isDelayed &&
            !OHKO_MOVES.has(baseMoveData.id) &&
            !teraPreviewType
          ) {
            if (probeOverride.exactDamage <= 0) {
              // Engine confirmed 0 real damage (e.g., hidden immunity / Synchronoise / Belch / Spit Up / Wonder Guard)
              return 0;
            }
            const curFoeHp = Math.max(1, foe.hp);
            const maxFoeHp = Math.max(1, foe.maxhp);
            effectiveHpFrac = probeOverride.exactDamage / curFoeHp;
            effectiveMaxHpFrac = probeOverride.exactDamage / maxFoeHp;
          }

          const scaledHpFrac = effectiveHpFrac * spreadScale;
          const scaledMaxHpFrac = effectiveMaxHpFrac * spreadScale;
          let s: number;
          const effPrio = overrideBp ? 0 : getEffectiveMovePriority(baseMoveData, enemyActive, battle);
          if (scaledHpFrac >= 0.95 && !isDelayed) {
            s = 220 + 60 * est.accuracyFactor + Math.min(10, scaledHpFrac * 2);
            if (effPrio > 0) {
              // Sucker Punch / Thunderclap are conditional priority: slightly discount vs passive foes
              const isConditionalPrio =
                baseMoveData.id === 'suckerpunch' || baseMoveData.id === 'thunderclap' || baseMoveData.id === 'upperhand';
              s += isConditionalPrio ? 45 : 80;
            }
          } else if (scaledHpFrac >= 0.5 && !isDelayed) {
            // Rebuilt 2HKO finishing pressure: blends maxHpFrac & remaining-HP pressure so low-HP foes get finished cleanly!
            s = Math.max(Math.min(160, scaledMaxHpFrac * 115) + 20, 62 + Math.min(1, scaledHpFrac) * 42) * est.accuracyFactor;
          } else {
            s = Math.min(140, scaledMaxHpFrac * 115) * est.accuracyFactor;
          }

          const atkAbNorm = (enemyActive.ability || '').toLowerCase().replace(/[^a-z0-9]/g, '');
          const foeAbNorm = (foe.ability || '').toLowerCase().replace(/[^a-z0-9]/g, '');
          // Spicy Spray burns any attacker on damaging hit; slightly deter non-KO physical hits when burn hurts
          if (
            foeAbNorm === 'spicyspray' &&
            !enemyActive.status &&
            est.hpFrac < 0.95 &&
            !enemyActive.getTypes().includes('Fire') &&
            atkAbNorm !== 'guts' &&
            atkAbNorm !== 'flareboost' &&
            atkAbNorm !== 'waterveil' &&
            atkAbNorm !== 'waterbubble' &&
            atkAbNorm !== 'purifyingsalt' &&
            atkAbNorm !== 'thermalexchange' &&
            atkAbNorm !== 'magicguard' &&
            getEffectiveStat(enemyActive, 'atk', battle) >= getEffectiveStat(enemyActive, 'spa', battle)
          ) {
            s *= 0.86;
          }
          // Delayed attacks (Future Sight / Doom Desire): discount vs instant damage & strongly discount on low-HP foes
          if (isDelayed) {
            const foeHpRatio = foe.hp / Math.max(1, foe.maxhp);
            s *= foeHpRatio < 0.4 ? 0.3 : 0.68;
          }
          // 2-turn telegraph charge moves (Fly / Dig / Solar Beam outside Sun) slight discount; Mega Sol fires Solar moves in 1 turn
          if (
            probeOverride?.isPreparing &&
            !(atkAbNorm === 'megasol' && (baseMoveData.id === 'solarbeam' || baseMoveData.id === 'solarblade'))
          ) {
            s *= 0.84;
          }
          // Focus Punch disruption risk unless behind Substitute or foe asleep/frozen
          if (!useZPower && !useMaxMoveSlot && baseMoveData.id === 'focuspunch') {
            const behindSub = Boolean((enemyActive.volatiles as Record<string, unknown>)?.substitute);
            const foeIncap = foe.status === 'slp' || foe.status === 'frz';
            if (!behindSub && !foeIncap) s *= 0.35;
          }
          // Heavily penalize Self-Destruct/Explosion when still healthy (>35% HP) so AI doesn't throw away full-HP mons
          if (!useZPower && !useMaxMoveSlot && SELF_DESTRUCT_MOVES.has(baseMoveData.id)) {
            const hpRatio = enemyActive.hp / Math.max(1, enemyActive.maxhp);
            if (hpRatio > 0.35) s -= 130;
          }
          // Tactical pivot bonus (U-turn / Volt Switch / Flip Turn) when disadvantaged and healthy bench exists (respect cooldown)
          if (
            !useZPower &&
            !useMaxMoveSlot &&
            OFFENSIVE_PIVOT_MOVES.has(baseMoveData.id) &&
            hasHealthyBenchForPivot &&
            !justSwitchedIn &&
            cooldownReady
          ) {
            if (maxThreatTaken >= 2 || primaryStatDropped) {
              s += 36;
            } else {
              s += 12;
            }
          }
          // Prefer non-Z slightly when ordinary move ALREADY guarantees a 100% accurate OHKO (save Z-Move for tougher foe!)
          if (useZPower && livingPlayerSlots.length > 0 && foeSide.pokemon.filter((p) => !p.fainted).length > 1) {
            const plain = estimateExpectedDamage(baseMoveData, enemyActive, foe, undefined, battle, true);
            if (plain.hpFrac >= 1.05 && plain.accuracyFactor >= 0.95) {
              s -= 35;
            }
          }
          return s;
        };

        if (isDoubles && (isSpreadFoes || isAllAdjacent)) {
          const spreadScale = livingPlayerSlots.length > 1 ? 0.75 : 1;
          let total = 0;
          for (const foeEntry of livingPlayerSlots) {
            total += evalSingle(foeEntry.p, spreadScale, null);
          }
          // Friendly-fire avoidance for Earthquake / Surf / Discharge / Explosion!
          if (isAllAdjacent && allyMon && !allyMon.fainted) {
            const allyAb = (allyMon.ability || '').toLowerCase().replace(/[^a-z0-9]/g, '');
            if (allyAb !== 'telepathy') {
              const allyEst = estimateExpectedDamage(baseMoveData, enemyActive, allyMon, undefined, battle, false);
              if (allyEst.eff > 0) {
                total -= allyEst.hpFrac >= 0.9 ? 220 : allyEst.maxHpFrac * 130;
                // An opposing KO bonus can outweigh the flat penalty even when
                // the spread hit is also likely to knock out our own partner.
                if (allyEst.hpFrac * spreadScale >= 0.9) dangerousSpread.add(baseMoveData.id);
              }
            }
          }
          return total > 0 ? total + noise : 0;
        }

        if (!targetEntry) return noise;
        const singleScore = evalSingle(targetEntry.p, 1, simProbe);
        return singleScore > 0 ? singleScore + noise : 0;
      };

      const targetList =
        livingPlayerSlots.length > 0 ? livingPlayerSlots : [{ p: undefined as unknown as SimPokemon, slot: 1 }];

      for (const candidate of legal) {
        const moveData = Dex.moves.get(candidate.m.id);
        const maxMoveSlot = isAlreadyDmax ? liveMaxMoves?.[candidate.slot - 1] ?? null : null;
        if (isAlreadyDmax && maxMoveSlot?.disabled) continue;

        const canUseZHere =
          isBossOrKey &&
          canMonUseZ &&
          !isAlreadyDmax &&
          allowedGimmicks.includes('zmove') &&
          !usedZThisTurn &&
          Boolean(slotReq.canZMove?.[candidate.slot - 1]);

        const baseTargetKind = maxMoveSlot?.target ?? candidate.m.target;
        const baseTargets =
          isDoubles && needsExplicitTarget(baseTargetKind)
            ? targetList
            : [targetList[0]];

        for (const tEntry of baseTargets) {
          const baseScore = scoreMoveAgainstTarget(
            moveData,
            tEntry.p ? tEntry : undefined,
            false,
            maxMoveSlot,
            moveData.id === 'terablast' ? plannedTeraType : undefined
          );
          consider(candidate, tEntry.slot, baseScore, false);
        }

        if (canUseZHere) {
          const zTargetKind = slotReq.canZMove?.[candidate.slot - 1]?.target ?? 'normal';
          const zTargets =
            isDoubles && needsExplicitTarget(zTargetKind)
              ? targetList
              : [targetList[0]];
          const zMoveName = slotReq.canZMove?.[candidate.slot - 1]?.move;
          for (const tEntry of zTargets) {
            const zScore = scoreMoveAgainstTarget(
              moveData,
              tEntry.p ? tEntry : undefined,
              true,
              null,
              undefined,
              zMoveName
            );
            consider(candidate, tEntry.slot, zScore, true);
          }
        }
      }
      if (!pickedUseZ && dangerousSpread.has(picked.m.id) && saferHit.score > 0) {
        picked = saferHit.candidate;
        pickedTargetSlot = saferHit.target;
        pickedUseZ = saferHit.useZ;
      }
    }

    let gimmickSuffix = '';
    const pickedMoveData = Dex.moves.get(picked.m.id);
    // Share anti-ping-pong cooldown across BOTH voluntary switches and pivot moves (Teleport / Parting Shot / U-turn / etc.)!
    if (
      kind !== 'WILD' &&
      (STATUS_PIVOT_MOVES.has(pickedMoveData.id) || OFFENSIVE_PIVOT_MOVES.has(pickedMoveData.id))
    ) {
      lastVoluntarySwitchTurnBySide.set(switchHistory, battle.turn);
    }
    const spDmaxCheck = enemyActive.species as unknown as { cannotDynamax?: boolean };
    const cannotDmaxSpecies =
      Boolean(spDmaxCheck.cannotDynamax) ||
      enemyActive.baseSpecies.id === 'zacian' ||
      enemyActive.baseSpecies.id === 'zamazenta' ||
      enemyActive.baseSpecies.id === 'eternatus';
    const canEnemyDmaxNow =
      isBossOrKey &&
      canMonUseNonZ &&
      aiCtx?.dynamaxAvailable !== false &&
      allowedGimmicks.includes('dynamax') &&
      !isAlreadyDmax &&
      !cannotDmaxSpecies &&
      !isMegaSpecies(enemyActive.species) &&
      !isPrimalSpecies(enemyActive.species) &&
      !(enemyActive as unknown as { terastallized?: string }).terastallized &&
      pickedMoveData.category !== 'Status' &&
      Boolean(
        slotReq.canDynamax ||
          (enemyActive as unknown as { getDynamaxRequest?: (skip?: boolean) => { maxMoves?: unknown[] } | null }).getDynamaxRequest?.(true)?.maxMoves?.length
      );
    if (kind !== 'WILD' && isBossOrKey && allowedGimmicks.length > 0) {
      const ultraFundedByMega = allowedGimmicks.includes('mega') && !usedMegaThisTurn;
      const ultraFundedByZ = regularZAvailable && !usedZThisTurn;
      if (canMonUseNonZ && slotReq.canUltraBurst && (ultraFundedByMega || ultraFundedByZ)) {
        gimmickSuffix = ' ultra';
        if (ultraFundedByMega) usedMegaThisTurn = true;
        else usedZThisTurn = true;
      } else if (canMonUseNonZ && allowedGimmicks.includes('mega') && slotReq.canMegaEvo && !usedMegaThisTurn) {
        gimmickSuffix = ' mega';
        usedMegaThisTurn = true;
      } else if (canMonUseZ && pickedUseZ && allowedGimmicks.includes('zmove') && slotReq.canZMove?.[picked.slot - 1] && !usedZThisTurn) {
        gimmickSuffix = ' zmove';
        usedZThisTurn = true;
      } else if (
        canEnemyDmaxNow &&
        !usedDmaxThisTurn
      ) {
        // Reserve Dynamax for the Boss's Ace or G-Max specialist on a damaging turn! (D9, D10)
        const isAceOrGmax =
          enemyActive === aceSim ||
          Boolean((enemyActive as unknown as { canGigantamax?: unknown }).canGigantamax);
        if (livingEnemiesCount <= 1 || (isAceOrGmax && livingEnemiesCount <= 2)) {
          gimmickSuffix = ' dynamax';
          usedDmaxThisTurn = true;
        }
      } else if (
        canMonUseNonZ &&
        allowedGimmicks.includes('tera') &&
        slotReq.canTerastallize &&
        !usedTeraThisTurn &&
        !isMegaSpecies(enemyActive.species) &&
        !isPrimalSpecies(enemyActive.species) &&
        !isAlreadyDmax &&
        enemyActive.hp > enemyActive.maxhp * 0.2
      ) {
        const isAce = enemyActive === aceSim;
        const teraType = slotReq.canTerastallize;
        const teraWeakToFoe = livingPlayerMons.some((f) => {
          const fi = (f as unknown as { illusion?: SimPokemon | null }).illusion;
          return (fi ? fi.getTypes() : f.getTypes()).some((ft) => getTypeMultiplier(ft, [teraType]) >= 2);
        });
        const teraHelpsAttack = pickedMoveData.category !== 'Status' && (pickedMoveData.type === teraType || pickedMoveData.id === 'terablast');
        if (
          (livingEnemiesCount <= 1 || isAce || (livingEnemiesCount <= 2 && enemyActive.hp <= enemyActive.maxhp * 0.75)) &&
          (!teraWeakToFoe || teraHelpsAttack)
        ) {
          gimmickSuffix = ' terastallize';
          usedTeraThisTurn = true;
        }
      }
    }

    let effectiveTarget: string | undefined = picked.m.target;
    if ((gimmickSuffix === ' dynamax' || isAlreadyDmax) && liveMaxMoves?.[picked.slot - 1]) {
      effectiveTarget = liveMaxMoves[picked.slot - 1]?.target;
    } else if (gimmickSuffix === ' zmove' && slotReq.canZMove?.[picked.slot - 1]) {
      effectiveTarget = slotReq.canZMove[picked.slot - 1]?.target;
    }

    if (isDoubles && effectiveTarget && needsExplicitTarget(effectiveTarget)) {
      if (effectiveTarget === 'adjacentAlly') {
        // ALWAYS emit -allySlot even if ally is fainted so @pkmn/sim never throws "needs a target" (D9)
        choices.push(`move ${picked.slot} -${allyIdx + 1}${gimmickSuffix}`);
      } else if (effectiveTarget === 'adjacentAllyOrSelf') {
        choices.push(`move ${picked.slot} -${activeIdx + 1}${gimmickSuffix}`);
      } else {
        choices.push(`move ${picked.slot} +${pickedTargetSlot}${gimmickSuffix}`);
      }
    } else {
      choices.push(`move ${picked.slot}${gimmickSuffix}`);
    }
  }

  return choices.join(', ');
}
