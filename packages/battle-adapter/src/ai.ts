import { Dex } from '@pkmn/dex';
import type { Battle, Pokemon as SimPokemon } from '@pkmn/sim';
import type { BattleGimmickId, BattleKind, DifficultyPreset } from '@rogue/shared';

export interface EnemyAiContext {
  difficulty?: DifficultyPreset;
  stage?: number;
  isKeyTrainer?: boolean;
  enabledGimmicks?: BattleGimmickId[];
  aceSim?: SimPokemon | null;
  rng?: () => number;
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
};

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
    if (fieldWeather === 'sunnyday' || fieldWeather === 'desolateland') moveType = 'Fire';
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

  if (atkAbility === 'normalize') {
    moveType = 'Normal';
    ateBoost = true;
  } else if (moveType === 'Normal' && ATE_ABILITY_TYPE[atkAbility]) {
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
  if (cleanMoveId === 'thousandarrows' && moveType === 'Ground') {
    for (const dt of defenderTypes) {
      if (dt === 'Flying') continue; // Hits Flying neutrally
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
    if (moveType === 'Ground' && defAbility === 'levitate' && !forcedGrounded && cleanMoveId !== 'thousandarrows') {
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

function getEffectiveStat(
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
    if (item === 'choiceband') val *= 1.5;
    if (item === 'thickclub' && (effectiveSpecies.id === 'marowak' || effectiveSpecies.id === 'marowakalola' || effectiveSpecies.id === 'cubone')) val *= 2.0;
    if (item === 'lightball' && effectiveSpecies.id === 'pikachu') val *= 2.0;
  } else if (stat === 'spa') {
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

export function getZMoveBasePower(dexMove: ReturnType<typeof Dex.moves.get>): number {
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

function getEffectiveMovePriority(
  moveData: ReturnType<typeof Dex.moves.get>,
  attacker: SimPokemon,
  battle?: Battle
): number {
  let prio = moveData.priority ?? 0;
  const atkAb = (attacker.ability || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (atkAb === 'prankster' && moveData.category === 'Status') prio += 1;
  if (atkAb === 'galewings' && moveData.type === 'Flying' && attacker.hp >= attacker.maxhp) prio += 1;
  if (atkAb === 'triage' && moveData.flags?.heal) prio += 3;
  if (moveData.id === 'grassyglide' && String(battle?.field?.terrain || '').toLowerCase() === 'grassyterrain' && attacker.isGrounded?.()) {
    prio += 1;
  }
  return prio;
}

function isPriorityBlockedAgainstTarget(
  moveData: ReturnType<typeof Dex.moves.get>,
  attacker: SimPokemon,
  defender: SimPokemon,
  battle?: Battle,
  respectIllusion = false
): boolean {
  const prio = getEffectiveMovePriority(moveData, attacker, battle);
  if (prio <= 0) return false;
  const fieldTerrain = String(battle?.field?.terrain || '').toLowerCase();
  if (fieldTerrain === 'psychicterrain' && defender.isGrounded?.()) {
    return true;
  }
  const atkAb = (attacker.ability || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const ignoresDefAbility =
    atkAb === 'moldbreaker' ||
    atkAb === 'teravolt' ||
    atkAb === 'turboblaze' ||
    moveData.id === 'sunsteelstrike' ||
    moveData.id === 'moongeistbeam' ||
    moveData.id === 'photongeyser';
  if (ignoresDefAbility) return false;
  const defSide = defender.side?.active ?? [defender];
  for (const mon of defSide) {
    if (!mon || mon.fainted) continue;
    const illusion = respectIllusion ? (mon as unknown as { illusion?: SimPokemon | null }).illusion : null;
    if (illusion) continue;
    const ab = (mon.ability || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    if (ab === 'dazzling' || ab === 'queenlymajesty' || ab === 'armortail') {
      return true;
    }
  }
  return false;
}

const OHKO_MOVES = new Set(['sheercold', 'horndrill', 'guillotine', 'fissure']);
const SELF_DESTRUCT_MOVES = new Set(['explosion', 'selfdestruct', 'mistyexplosion']);

function estimateExpectedDamage(
  moveData: ReturnType<typeof Dex.moves.get>,
  attacker: SimPokemon,
  defender: SimPokemon,
  overridePower?: number,
  battle?: Battle,
  respectIllusion = true,
  plannedTeraType?: string
): { damage: number; hpFrac: number; maxHpFrac: number; eff: number; accuracyFactor: number } {
  if (moveData.category === 'Status') {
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

  // Conditional-failure moves (D24)
  if (!overridePower) {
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
      if (moveActions === 0) {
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
  const { moveType, ateBoost } = overridePower
    ? { moveType: moveData.type, ateBoost: false }
    : resolveEffectiveMoveType(mvId, moveData.type, attacker, battle, plannedTeraType);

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

  const acc = moveData.accuracy === true || overridePower ? 100 : Number(moveData.accuracy || 100);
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

  let bp = overridePower ?? (moveData.basePower || 45);

  if (!overridePower) {
    // Conditional & dynamic base power moves
    if (mvId === 'acrobatics') {
      bp = !atkItem || atkItem === 'flyinggem' ? 110 : 55;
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
  const isPhysical = moveData.category === 'Physical' || isTeraBlastPhysical;

  let atkStat: number;
  if (!overridePower && mvId === 'bodypress') {
    atkStat = getEffectiveStat(attacker, 'def', battle);
  } else if (!overridePower && mvId === 'foulplay') {
    atkStat = getEffectiveStat(defender, 'atk', battle, respectIllusion);
  } else {
    atkStat = getEffectiveStat(attacker, isPhysical ? 'atk' : 'spa', battle);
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

  // Weather damage modifiers
  if (atkItem !== 'utilityumbrella') {
    if (fieldWeather === 'sunnyday' || fieldWeather === 'desolateland') {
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
  if (defAb === 'icescales' && !isPhysical) dmg *= 0.5;
  if (defAb === 'fluffy' && moveData.flags?.contact) dmg *= 0.5;
  if ((defAb === 'multiscale' || defAb === 'shadowshield') && defender.hp >= defender.maxhp) dmg *= 0.5;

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
  'lifedew', 'junglehealing', 'wish',
]);

const PROTECT_MOVES = new Set([
  'protect', 'detect', 'kingsshield', 'spikyshield', 'banefulbunker',
  'obstruct', 'silktrap', 'burningbulwark', 'endure', 'maxguard',
]);

const DOUBLES_SUPPORT_ONLY_MOVES = new Set([
  'helpinghand', 'coaching', 'instruct', 'followme', 'ragepowder',
  'allyswitch', 'wideguard', 'quickguard', 'afteryou', 'quash',
  'spotlight', 'healpulse', 'floralhealing', 'decorate', 'aromaticmist', 'holdhands',
]);

const CHOICE_ITEM_IDS = new Set(['choiceband', 'choicespecs', 'choicescarf']);

const HAZARD_MOVES = new Set(['stealthrock', 'spikes', 'toxicspikes', 'stickyweb']);
const SIDE_SUPPORT_MOVES = new Set(['reflect', 'lightscreen', 'auroraveil', 'tailwind']);

function scoreStatusMove(
  battle: Battle,
  moveData: ReturnType<typeof Dex.moves.get>,
  attacker: SimPokemon,
  defender: SimPokemon | undefined,
  isDoubles: boolean,
  allyMon?: SimPokemon
): number {
  const id = moveData.id;
  const hpRatio = attacker.hp / Math.max(1, attacker.maxhp);
  const attackerTypes = attacker.getTypes();
  const defIllusion = defender ? (defender as unknown as { illusion?: SimPokemon | null }).illusion : null;
  const defenderTypes = defender ? (defIllusion ? defIllusion.getTypes() : defender.getTypes()) : ['Normal'];
  const defAbility = defIllusion ? '' : (defender?.ability || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const defItem = defIllusion ? '' : (defender?.item || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const atkAbility = (attacker.ability || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const atkItem = (attacker.item || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const terrain = String(battle.field.terrain || '').toLowerCase();
  const defVolatiles = (defender?.volatiles ?? {}) as Record<string, unknown>;
  const atkVolatiles = (attacker.volatiles ?? {}) as Record<string, unknown>;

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

  // 0d. Opponent-targeted status move immunities: Prankster vs Dark, Psychic Terrain/Dazzling, Good as Gold, Magic Bounce (D17)
  const targetsFoe =
    moveData.target !== 'self' &&
    moveData.target !== 'allySide' &&
    moveData.target !== 'allies' &&
    moveData.target !== 'allyTeam' &&
    moveData.target !== 'adjacentAlly' &&
    moveData.target !== 'adjacentAllyOrSelf';
  if (targetsFoe && defender) {
    if (atkAbility === 'prankster' && defenderTypes.includes('Dark')) return 0;
    if (isPriorityBlockedAgainstTarget(moveData, attacker, defender, battle, true)) return 0;
    if (defAbility === 'goodasgold' && moveData.target !== 'foeSide') return 0;
    if (defAbility === 'magicbounce' && moveData.flags?.reflectable) return 0;
  }

  // 1. Self-healing moves: never heal at near-full HP; check Rest sleep-blocks & Strength Sap blocks
  if (SELF_HEAL_MOVES.has(id)) {
    if (id === 'rest') {
      if (atkAbility === 'insomnia' || atkAbility === 'vitalspirit' || atkAbility === 'purifyingsalt' || atkAbility === 'comatose') {
        return 0;
      }
      if ((terrain === 'electricterrain' || terrain === 'mistyterrain') && attacker.isGrounded?.()) {
        return 0;
      }
    }
    if (id === 'strengthsap' && defender) {
      if (defAbility === 'sapsipper' || defAbility === 'clearbody' || defAbility === 'whitesmoke' || defAbility === 'fullmetalbody' || defAbility === 'mirrorarmor' || defAbility === 'contrary') {
        return 0;
      }
      if ((defender.boosts?.atk ?? 0) <= -6) return 0;
    }
    if (hpRatio >= 0.72) return 2;
    if (hpRatio <= 0.45) return 96;
    return 32;
  }

  // 2. Protect / Detect / Max Guard: never double-Protect; modest tactical value in Doubles
  if (PROTECT_MOVES.has(id)) {
    const stalled = Boolean(atkVolatiles.stall);
    if (stalled) return 1;
    return isDoubles ? 38 : 16;
  }

  // 3. Entry Hazards: check existing player sideConditions, Magic Bounce & remaining player Pokémon
  if (HAZARD_MOVES.has(id)) {
    if (battle.p1.active.some((p) => p && !p.fainted && (p.ability || '').toLowerCase().replace(/[^a-z0-9]/g, '') === 'magicbounce')) {
      return 0;
    }
    const p1Living = battle.p1.pokemon.filter((p) => !p.fainted).length;
    if (p1Living <= 1) return 0;
    const sc = battle.p1.sideConditions as Record<string, { layers?: number } | undefined>;
    if (id === 'stealthrock' && sc.stealthrock) return 0;
    if (id === 'stickyweb' && sc.stickyweb) return 0;
    if (id === 'spikes' && (sc.spikes?.layers ?? 0) >= 3) return 0;
    if (id === 'toxicspikes' && (sc.toxicspikes?.layers ?? 0) >= 2) return 0;
    return battle.turn <= 2 ? 78 : 54;
  }

  // 4. Side screens / Tailwind / Trick Room: never cast if already active
  if (SIDE_SUPPORT_MOVES.has(id)) {
    const sc = battle.p2.sideConditions as Record<string, unknown>;
    if (sc[id]) return 0;
    if (id === 'auroraveil') {
      const w = (battle.field.weather || '').toLowerCase();
      if (w !== 'hail' && w !== 'snow' && w !== 'snowscape') return 0;
    }
    return 74;
  }
  if (id === 'trickroom') {
    const trActive = Boolean((battle.field.pseudoWeather as Record<string, unknown> | undefined)?.trickroom);
    if (trActive) return 0;
    const mySpe = getEffectiveStat(attacker, 'spe', battle);
    const foeSpe = defender ? getEffectiveStat(defender, 'spe', battle, true) : 100;
    return mySpe < foeSpe ? 72 : 4;
  }

  // 5. Status infliction (Paralyze, Burn, Poison/Toxic, Sleep, Yawn): strict immunity & duplicate checks (D17)
  if ((moveData.status || id === 'yawn') && defender) {
    if (defender.status) return 0;
    if (Boolean(defVolatiles.substitute)) return 0;
    if (id === 'yawn' && Boolean(defVolatiles.yawn)) return 0;
    const defSideCond = (defender.side?.sideConditions ?? {}) as Record<string, unknown>;
    if (defSideCond.safeguard && atkAbility !== 'infiltrator') return 0;
    if (terrain === 'mistyterrain' && defender.isGrounded?.()) return 0;
    const isPowder = Boolean(moveData.flags?.powder);
    if (isPowder && (defenderTypes.includes('Grass') || defAbility === 'overcoat' || defItem === 'safetygoggles')) return 0;
    if (defAbility === 'purifyingsalt' || defAbility === 'goodasgold' || defAbility === 'comatose') return 0;

    const st = id === 'yawn' ? 'slp' : moveData.status;
    if (st === 'par') {
      if (defenderTypes.includes('Electric') || defAbility === 'limber') return 0;
      if (moveData.type === 'Electric') {
        if (defenderTypes.includes('Ground') || defAbility === 'voltabsorb' || defAbility === 'lightningrod' || defAbility === 'motordrive') {
          return 0;
        }
      }
      const foeFaster = getEffectiveStat(defender, 'spe', battle, true) > getEffectiveStat(attacker, 'spe', battle);
      return foeFaster ? 78 : 48;
    }
    if (st === 'brn') {
      if (
        defenderTypes.includes('Fire') ||
        defAbility === 'waterveil' ||
        defAbility === 'waterbubble' ||
        defAbility === 'thermalexchange' ||
        (moveData.type === 'Fire' && (defAbility === 'flashfire' || defAbility === 'wellbakedbody'))
      ) {
        return 0;
      }
      const foePhys = getEffectiveStat(defender, 'atk', battle, true) >= getEffectiveStat(defender, 'spa', battle, true);
      return foePhys ? 82 : 42;
    }
    if (st === 'psn' || st === 'tox') {
      if (
        atkAbility !== 'corrosion' &&
        (defenderTypes.includes('Poison') || defenderTypes.includes('Steel') || defAbility === 'immunity' || defAbility === 'pastelveil')
      ) {
        return 0;
      }
      return st === 'tox' ? 70 : 50;
    }
    if (st === 'slp') {
      if (defAbility === 'insomnia' || defAbility === 'vitalspirit' || defAbility === 'sweetveil') return 0;
      if (terrain === 'electricterrain' && defender.isGrounded?.()) return 0;
      return id === 'yawn' ? 68 : 90;
    }
  }

  // 6. Self-boosting setup moves (Swords Dance, Dragon Dance, Belly Drum, No Retreat, Fillet Away, etc.)
  if (id === 'noretreat') {
    if (atkVolatiles.noretreat) return 0;
    return hpRatio >= 0.5 ? 82 : 12;
  }
  if (id === 'bellydrum') {
    if (hpRatio <= 0.55 || (attacker.boosts?.atk ?? 0) >= 6) return 0;
    return 86;
  }
  if (id === 'filletaway') {
    if (hpRatio <= 0.55 || (attacker.boosts?.atk ?? 0) >= 4) return 0;
    return 86;
  }
  if (id === 'clangoroussoul') {
    if (hpRatio <= 0.4 || (attacker.boosts?.atk ?? 0) >= 2) return 0;
    return 78;
  }
  const selfBoosts = moveData.boosts && moveData.target === 'self' ? moveData.boosts : null;
  if (selfBoosts) {
    const boostedEntries = Object.entries(selfBoosts).filter(([, v]) => typeof v === 'number' && v > 0);
    if (boostedEntries.length > 0) {
      const curBoosts = attacker.boosts as unknown as Record<string, number>;
      const alreadyHigh = boostedEntries.every(([stat]) => (curBoosts[stat] ?? 0) >= 2);
      if (alreadyHigh) return 6;
      const foeThreat = Math.max(
        ...defenderTypes.map((ft) => computeEffectiveTypeMultiplier(ft.toLowerCase(), ft, defender, attacker, false, battle))
      );
      if (hpRatio < 0.45) return 8;
      if (foeThreat >= 2 && defender && getEffectiveStat(defender, 'spe', battle, true) > getEffectiveStat(attacker, 'spe', battle)) {
        return 14;
      }
      return hpRatio >= 0.68 && foeThreat <= 1 ? 80 : 44;
    }
  }

  // 7. Tactical pivot & utility status moves
  if (id === 'substitute') {
    if (atkVolatiles.substitute || hpRatio <= 0.3) return 0;
    return 52;
  }
  if (id === 'leechseed') {
    if (!defender || defenderTypes.includes('Grass') || defAbility === 'sapsipper' || Boolean(defVolatiles.leechseed) || Boolean(defVolatiles.substitute)) {
      return 0;
    }
    return 66;
  }
  if (id === 'taunt' && Boolean(defVolatiles.taunt)) return 0;
  if (id === 'trick' || id === 'switcheroo') {
    if (!defender || !atkItem) return 0;
    if (defAbility === 'stickyhold' || defItem === 'boosterenergy' || defItem.endsWith('ite') || defItem.endsWith('iumz') || CHOICE_ITEM_IDS.has(defItem)) {
      return 0;
    }
    if (CHOICE_ITEM_IDS.has(atkItem) || atkItem === 'flameorb' || atkItem === 'toxicorb') {
      return 58;
    }
    return 0;
  }
  if (id === 'partingshot' || id === 'chillyreception' || id === 'shedtail' || id === 'teleport') {
    const hasHealthyBench = battle.p2.pokemon.some(
      (p) => p !== attacker && !p.isActive && !p.fainted && p.hp > p.maxhp * 0.35
    );
    if (!hasHealthyBench) return 0;
    if (id === 'shedtail' && hpRatio <= 0.55) return 0;
    const foeThreat = Math.max(
      ...defenderTypes.map((ft) => computeEffectiveTypeMultiplier(ft.toLowerCase(), ft, defender, attacker, false, battle))
    );
    return foeThreat >= 2 ? 96 : 62;
  }
  if (id === 'batonpass') {
    const curBoosts = Object.values(attacker.boosts ?? {}).reduce((s, v) => s + (v > 0 ? v : 0), 0);
    const hasHealthyBench = battle.p2.pokemon.some(
      (p) => p !== attacker && !p.isActive && !p.fainted && p.hp > p.maxhp * 0.35
    );
    if (curBoosts < 2 || !hasHealthyBench) return 0;
    return hpRatio < 0.55 ? 115 : 82;
  }
  return 32;
}

const OFFENSIVE_PIVOT_MOVES = new Set(['uturn', 'voltswitch', 'flipturn']);
const lastVoluntarySwitchTurnByBattle = new WeakMap<Battle, number>();

/**
 * Estimates entry hazard HP loss fraction (and Toxic Spikes pressure) for switching a bench mon into p2's side.
 * Respects Heavy-Duty Boots, Magic Guard, Flying/Levitate/Air Balloon grounding, and Poison absorption.
 */
function estimateSwitchHazardCost(
  mon: Battle['p2']['pokemon'][number],
  battle: Battle
): { hpLossFrac: number; statusPenalty: number } {
  const item = (mon.item || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const ab = (mon.ability || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (item === 'heavydutyboots' || ab === 'magicguard') {
    return { hpLossFrac: 0, statusPenalty: 0 };
  }

  const sc = (battle.p2.sideConditions ?? {}) as Record<string, { layers?: number } | undefined>;
  const myTypes = mon.getTypes();
  const isGrounded = !myTypes.includes('Flying') && ab !== 'levitate' && item !== 'airballoon';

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

function scoreBenchMatchupMulti(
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
      const eff = foe
        ? computeEffectiveTypeMultiplier(mv.id, moveType, mon, foe, true, battle)
        : getTypeMultiplier(moveType, foeTypes);
      const stab = myTypes.includes(moveType) ? 1.5 : 1;
      offScore = Math.max(offScore, eff * stab);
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
  const req = battle.p2.activeRequest as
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

  const isDoubles = battle.p2.active.length > 1;
  const smartSwitch =
    kind !== 'WILD' &&
    shouldTrainerSmartSwitch({
      difficulty,
      stage: aiCtx?.stage,
      isKeyTrainer: isBossOrKey,
    });

  const livingPlayerSlots = battle.p1.active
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
        .map((p, idx) => ({ p, slot: idx + 1, simMon: battle.p2.pokemon[idx] }))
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
  const aceSim = aiCtx?.aceSim ?? battle.p2.pokemon[battle.p2.pokemon.length - 1];
  const livingEnemiesCount = battle.p2.pokemon.filter((p) => !p.fainted).length;
  const lastSwitchTurn = lastVoluntarySwitchTurnByBattle.get(battle) ?? -99;

  for (let activeIdx = 0; activeIdx < activeReqs.length; activeIdx++) {
    const slotReq = activeReqs[activeIdx];
    const enemyActive = battle.p2.active[activeIdx];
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
    const allyMon = isDoubles ? battle.p2.active[allyIdx] : undefined;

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

    let myBestAttackEff = 0;
    let hasDamagingMove = false;
    let bestStatusUtil = 0;
    let hasSafeFastPivot = false;
    const mySpe = getEffectiveStat(enemyActive, 'spe', battle);
    const fastestFoeSpe = livingPlayerMons.reduce((mx, f) => Math.max(mx, getEffectiveStat(f, 'spe', battle, true)), 0);

    for (const c of legal) {
      const md = Dex.moves.get(c.m.id);
      if (md.category === 'Status') {
        bestStatusUtil = Math.max(bestStatusUtil, scoreStatusMove(battle, md, enemyActive, primaryFoe, isDoubles, allyMon));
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

    const cooldownReady = battle.turn - lastSwitchTurn >= 2;
    // Use activeMoveActions === 0 (activeTurns is already incremented to 1 before request!) (D10)
    const justSwitchedIn =
      ((enemyActive as unknown as { activeMoveActions?: number }).activeMoveActions ?? 0) === 0 && battle.turn > 1;
    const canAttemptSwitch =
      smartSwitch &&
      !switchedThisTurn &&
      !isDynamaxActive &&
      !slotReq.trapped &&
      !slotReq.maybeTrapped &&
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
          .map((p, idx) => ({ p, slot: idx + 1, simMon: battle.p2.pokemon[idx] }))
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
            lastVoluntarySwitchTurnByBattle.set(battle, battle.turn);
            choices.push(`switch ${bestBench.slot}`);
            continue;
          }
        }
      }
    }

    const hasHealthyBenchForPivot = Boolean(
      req.side?.pokemon?.some((p, idx) => {
        if (p.active || p.condition.endsWith('fnt')) return false;
        const sm = battle.p2.pokemon[idx];
        return Boolean(sm && sm.hp > sm.maxhp * 0.35);
      })
    );

    const allowedGimmicks = aiCtx?.enabledGimmicks ?? [];
    const isAlreadyDmax = Boolean((enemyActive.volatiles as Record<string, unknown>)?.dynamax);
    const liveMaxMoves =
      slotReq.maxMoves?.maxMoves ??
      ((enemyActive as unknown as { getDynamaxRequest?: (skip?: boolean) => { maxMoves?: Array<{ move: string; target?: string; disabled?: boolean }> } | null }).getDynamaxRequest?.(true)?.maxMoves);
    const plannedTeraType =
      allowedGimmicks.includes('tera') && slotReq.canTerastallize && !usedDmaxThisTurn && isBossOrKey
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

      const scoreMoveAgainstTarget = (
        baseMoveData: ReturnType<typeof Dex.moves.get>,
        targetEntry: { p: SimPokemon; slot: number } | undefined,
        useZPower: boolean,
        useMaxMoveSlot?: { move: string; target?: string } | null,
        teraPreviewType?: string
      ): number => {
        const noise = rand() * noiseScale;

        // When Dynamaxed, score the ACTUAL Max Move (Max Guard vs single-target Max attack!) (D9)
        const moveData =
          useMaxMoveSlot && useMaxMoveSlot.move
            ? Dex.moves.get(useMaxMoveSlot.move)
            : baseMoveData;

        if (moveData.category === 'Status') {
          const baseStatusScore = scoreStatusMove(battle, moveData, enemyActive, targetEntry?.p, isDoubles, allyMon);
          if (useZPower) {
            // Only grant Status Z-Move bonus when the base Status move is actually legal/useful (D24)
            return baseStatusScore > 0 ? baseStatusScore + 22 + noise : 0;
          }
          return baseStatusScore + noise;
        }

        const overrideBp = useZPower
          ? getZMoveBasePower(baseMoveData)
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

        const evalSingle = (foe: SimPokemon, spreadScale = 1): number => {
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
          const scaledHpFrac = est.hpFrac * spreadScale;
          const scaledMaxHpFrac = est.maxHpFrac * spreadScale;
          let s: number;
          const effPrio = overrideBp ? 0 : getEffectiveMovePriority(baseMoveData, enemyActive, battle);
          if (scaledHpFrac >= 0.95) {
            s = 220 + 60 * est.accuracyFactor + Math.min(10, scaledHpFrac * 2);
            if (effPrio > 0) {
              // Sucker Punch / Thunderclap are conditional priority: slightly discount vs passive foes
              const isConditionalPrio =
                baseMoveData.id === 'suckerpunch' || baseMoveData.id === 'thunderclap' || baseMoveData.id === 'upperhand';
              s += isConditionalPrio ? 45 : 80;
            }
          } else {
            s = Math.min(160, scaledMaxHpFrac * 115) * est.accuracyFactor;
            if (scaledHpFrac >= 0.5) {
              s += 20;
            }
          }
          // Heavily penalize Self-Destruct/Explosion when still healthy (>35% HP) so AI doesn't throw away full-HP mons
          if (!useZPower && !useMaxMoveSlot && SELF_DESTRUCT_MOVES.has(baseMoveData.id)) {
            const hpRatio = enemyActive.hp / Math.max(1, enemyActive.maxhp);
            if (hpRatio > 0.35) s -= 130;
          }
          // Tactical pivot bonus (U-turn / Volt Switch / Flip Turn) when disadvantaged and healthy bench exists
          if (!useZPower && !useMaxMoveSlot && OFFENSIVE_PIVOT_MOVES.has(baseMoveData.id) && hasHealthyBenchForPivot) {
            if (maxThreatTaken >= 2 || primaryStatDropped) {
              s += 38;
            } else {
              s += 14;
            }
          }
          // Prefer non-Z slightly when ordinary move ALREADY guarantees a 100% accurate OHKO (save Z-Move for tougher foe!)
          if (useZPower && livingPlayerSlots.length > 0 && battle.p1.pokemon.filter((p) => !p.fainted).length > 1) {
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
            total += evalSingle(foeEntry.p, spreadScale);
          }
          // Friendly-fire avoidance for Earthquake / Surf / Discharge / Explosion!
          if (isAllAdjacent && allyMon && !allyMon.fainted) {
            const allyAb = (allyMon.ability || '').toLowerCase().replace(/[^a-z0-9]/g, '');
            if (allyAb !== 'telepathy') {
              const allyEst = estimateExpectedDamage(baseMoveData, enemyActive, allyMon, undefined, battle, false);
              if (allyEst.eff > 0) {
                total -= allyEst.hpFrac >= 0.9 ? 220 : allyEst.maxHpFrac * 130;
              }
            }
          }
          return total + noise;
        }

        if (!targetEntry) return noise;
        return evalSingle(targetEntry.p, 1) + noise;
      };

      const targetList =
        livingPlayerSlots.length > 0 ? livingPlayerSlots : [{ p: undefined as unknown as SimPokemon, slot: 1 }];

      for (const candidate of legal) {
        const moveData = Dex.moves.get(candidate.m.id);
        const maxMoveSlot = isAlreadyDmax ? liveMaxMoves?.[candidate.slot - 1] ?? null : null;
        if (isAlreadyDmax && maxMoveSlot?.disabled) continue;

        const canUseZHere =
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
          if (baseScore > bestScore) {
            bestScore = baseScore;
            picked = candidate;
            pickedTargetSlot = tEntry.slot;
            pickedUseZ = false;
          }
        }

        if (canUseZHere) {
          const zTargetKind = slotReq.canZMove?.[candidate.slot - 1]?.target ?? 'normal';
          const zTargets =
            isDoubles && needsExplicitTarget(zTargetKind)
              ? targetList
              : [targetList[0]];
          for (const tEntry of zTargets) {
            const zScore = scoreMoveAgainstTarget(moveData, tEntry.p ? tEntry : undefined, true, null);
            if (zScore > bestScore) {
              bestScore = zScore;
              picked = candidate;
              pickedTargetSlot = tEntry.slot;
              pickedUseZ = true;
            }
          }
        }
      }
    }

    let gimmickSuffix = '';
    const pickedMoveData = Dex.moves.get(picked.m.id);
    const canEnemyDmaxNow =
      allowedGimmicks.includes('dynamax') &&
      !isAlreadyDmax &&
      pickedMoveData.category !== 'Status' &&
      Boolean(
        slotReq.canDynamax ||
          (!enemyActive.species.isMega &&
            !(enemyActive as unknown as { terastallized?: string }).terastallized &&
            (enemyActive as unknown as { getDynamaxRequest?: (skip?: boolean) => { maxMoves?: unknown[] } | null }).getDynamaxRequest?.(true)?.maxMoves?.length)
      );
    if (kind !== 'WILD' && allowedGimmicks.length > 0) {
      if ((allowedGimmicks.includes('mega') || allowedGimmicks.includes('zmove')) && slotReq.canUltraBurst && !usedMegaThisTurn) {
        gimmickSuffix = ' ultra';
        usedMegaThisTurn = true;
      } else if (allowedGimmicks.includes('mega') && slotReq.canMegaEvo && !usedMegaThisTurn) {
        gimmickSuffix = ' mega';
        usedMegaThisTurn = true;
      } else if (pickedUseZ && allowedGimmicks.includes('zmove') && slotReq.canZMove?.[picked.slot - 1] && !usedZThisTurn) {
        gimmickSuffix = ' zmove';
        usedZThisTurn = true;
      } else if (
        canEnemyDmaxNow &&
        !usedDmaxThisTurn &&
        isBossOrKey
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
        allowedGimmicks.includes('tera') &&
        slotReq.canTerastallize &&
        !usedDmaxThisTurn &&
        isBossOrKey &&
        !enemyActive.species.isMega &&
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
          usedDmaxThisTurn = true;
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
