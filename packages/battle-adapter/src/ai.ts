import { Dex } from '@pkmn/dex';
import type { Battle, Pokemon as SimPokemon } from '@pkmn/sim';
import type { BattleGimmickId, BattleKind, DifficultyPreset } from '@rogue/shared';

export interface EnemyAiContext {
  difficulty?: DifficultyPreset;
  stage?: number;
  isKeyTrainer?: boolean;
  enabledGimmicks?: BattleGimmickId[];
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

  if (diff === 'BRUTAL' || diff === 'CUSTOM') return true;
  if (diff === 'HARD') return isKey ? stage >= 2 : stage >= 4;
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
 * Computes effective type multiplier accounting for attacker/defender abilities, held items,
 * and special move overrides (Levitate, Water Absorb, Flash Fire, Wonder Guard, Air Balloon,
 * Freeze-Dry, Thousand Arrows, Scrappy, Mold Breaker, -ate abilities, Thick Fat, etc.).
 */
export function computeEffectiveTypeMultiplier(
  moveId: string,
  baseMoveType: string,
  attacker?: SimPokemon | null,
  defender?: SimPokemon | null,
  respectIllusion = false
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

  // Attacker type-changing abilities
  let moveType = baseMoveType;
  if (atkAbility === 'normalize') {
    moveType = 'Normal';
  } else if (moveType === 'Normal' && ATE_ABILITY_TYPE[atkAbility]) {
    moveType = ATE_ABILITY_TYPE[atkAbility];
  } else if (atkAbility === 'liquidvoice') {
    if (dexMv.flags?.sound) moveType = 'Water';
  }

  const ignoresDefAbility =
    atkAbility === 'moldbreaker' ||
    atkAbility === 'teravolt' ||
    atkAbility === 'turboblaze' ||
    cleanMoveId === 'sunsteelstrike' ||
    cleanMoveId === 'moongeistbeam' ||
    cleanMoveId === 'photongeyser';

  const isGrounded =
    defenderTypes.includes('Ground') ||
    defItem === 'ironball' ||
    Boolean((defender.volatiles as Record<string, unknown>)?.smackdown) ||
    Boolean((defender.volatiles as Record<string, unknown>)?.ingrain);

  // Special move type-chart overrides
  if (cleanMoveId === 'thousandarrows' && moveType === 'Ground') {
    let mult = 1;
    for (const dt of defenderTypes) {
      if (dt === 'Flying') continue; // Hits Flying neutrally
      mult *= getTypeMultiplier('Ground', [dt]);
    }
    return mult;
  }

  let mult = 1;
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

  if (mult === 0) return 0;

  // Defender held-item immunities
  if (moveType === 'Ground' && defItem === 'airballoon' && !isGrounded && cleanMoveId !== 'thousandarrows') {
    return 0;
  }

  // Defender ability immunities / modifiers (unless ignored by Mold Breaker)
  if (!ignoresDefAbility) {
    if (moveType === 'Ground' && (defAbility === 'levitate' || defAbility === 'eartheater') && !isGrounded && cleanMoveId !== 'thousandarrows') {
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

function getEffectiveStat(mon: SimPokemon, stat: 'atk' | 'def' | 'spa' | 'spd' | 'spe'): number {
  const stored = (mon as unknown as { storedStats?: Record<string, number> }).storedStats?.[stat];
  const base =
    typeof stored === 'number' && stored > 0
      ? stored
      : Math.floor(((2 * (mon.species.baseStats[stat] || 70) + 31) * mon.level) / 100) + 5;
  const stage = (mon.boosts as unknown as Record<string, number> | undefined)?.[stat] ?? 0;
  let val = base * boostStageMult(stage);
  if (stat === 'spe' && mon.status === 'par') val *= 0.5;
  return Math.max(1, val);
}

function getZMoveBasePower(dexMove: ReturnType<typeof Dex.moves.get>): number {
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

function estimateExpectedDamage(
  moveData: ReturnType<typeof Dex.moves.get>,
  attacker: SimPokemon,
  defender: SimPokemon,
  overridePower?: number,
  battle?: Battle
): { damage: number; hpFrac: number; maxHpFrac: number; eff: number; accuracyFactor: number } {
  if (moveData.category === 'Status') {
    return { damage: 0, hpFrac: 0, maxHpFrac: 0, eff: 1, accuracyFactor: 1 };
  }

  const mvId = moveData.id;
  const atkItem = (attacker.item || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const defItem = (defender.item || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const fieldWeather = String(battle?.field?.weather || '');
  const fieldTerrain = String(battle?.field?.terrain || '');

  // Poltergeist fails completely if target holds no item
  if (!overridePower && mvId === 'poltergeist' && !defItem) {
    return { damage: 0, hpFrac: 0, maxHpFrac: 0, eff: 0, accuracyFactor: 1 };
  }

  // Dynamic move type (Weather Ball, Terrain Pulse, Tera Blast)
  let moveType: string = moveData.type;
  if (!overridePower && mvId === 'weatherball' && atkItem !== 'utilityumbrella') {
    if (fieldWeather === 'sunnyday' || fieldWeather === 'desolateland') moveType = 'Fire';
    else if (fieldWeather === 'raindance' || fieldWeather === 'primordialsea') moveType = 'Water';
    else if (fieldWeather === 'sandstorm') moveType = 'Rock';
    else if (fieldWeather === 'hail' || fieldWeather === 'snow' || fieldWeather === 'snowscape') moveType = 'Ice';
  } else if (!overridePower && mvId === 'terrainpulse' && attacker.isGrounded?.()) {
    if (fieldTerrain === 'electricterrain') moveType = 'Electric';
    else if (fieldTerrain === 'grassyterrain') moveType = 'Grass';
    else if (fieldTerrain === 'mistyterrain') moveType = 'Fairy';
    else if (fieldTerrain === 'psychicterrain') moveType = 'Psychic';
  } else if (!overridePower && mvId === 'terablast' && attacker.terastallized && attacker.terastallized !== 'Stellar') {
    moveType = attacker.terastallized;
  }

  const eff = computeEffectiveTypeMultiplier(mvId, moveType, attacker, defender);
  if (eff === 0) {
    return { damage: 0, hpFrac: 0, maxHpFrac: 0, eff: 0, accuracyFactor: 1 };
  }

  const curHp = Math.max(1, defender.hp);
  const maxHp = Math.max(1, defender.maxhp);
  const acc = moveData.accuracy === true || overridePower ? 100 : Number(moveData.accuracy || 100);
  const accuracyFactor = Math.max(0.4, Math.min(1, acc / 100));

  // Fixed-damage moves (Seismic Toss, Night Shade, Super Fang, Nature's Madness, Ruination)
  if (!overridePower) {
    if (mvId === 'seismictoss' || mvId === 'nightshade') {
      const fixedDmg = attacker.level || 50;
      return { damage: fixedDmg, hpFrac: fixedDmg / curHp, maxHpFrac: fixedDmg / maxHp, eff: 1, accuracyFactor };
    }
    if (mvId === 'superfang' || mvId === 'naturesmadness' || mvId === 'ruination') {
      const fixedDmg = Math.max(1, Math.floor(curHp / 2));
      return { damage: fixedDmg, hpFrac: fixedDmg / curHp, maxHpFrac: fixedDmg / maxHp, eff: 1, accuracyFactor };
    }
  }

  let bp = overridePower ?? (moveData.basePower || 45);
  const atkAb = (attacker.ability || '').toLowerCase().replace(/[^a-z0-9]/g, '');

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
      const w = Dex.species.get(defender.species.id).weightkg ?? 50;
      bp = w < 10 ? 20 : w < 25 ? 40 : w < 50 ? 60 : w < 100 ? 80 : w < 200 ? 100 : 120;
    } else if (mvId === 'heavyslam' || mvId === 'heatcrash') {
      const aw = Dex.species.get(attacker.species.id).weightkg ?? 50;
      const dw = Math.max(0.1, Dex.species.get(defender.species.id).weightkg ?? 50);
      const ratio = aw / dw;
      bp = ratio >= 5 ? 120 : ratio >= 4 ? 100 : ratio >= 3 ? 80 : ratio >= 2 ? 60 : 40;
    } else if (mvId === 'gyroball') {
      const aSpe = Math.max(1, getEffectiveStat(attacker, 'spe'));
      const dSpe = getEffectiveStat(defender, 'spe');
      bp = Math.min(150, Math.floor((25 * dSpe) / aSpe) + 1);
    } else if (mvId === 'electroball') {
      const aSpe = getEffectiveStat(attacker, 'spe');
      const dSpe = Math.max(1, getEffectiveStat(defender, 'spe'));
      const ratio = aSpe / dSpe;
      bp = ratio >= 4 ? 150 : ratio >= 3 ? 120 : ratio >= 2 ? 80 : ratio >= 1 ? 60 : 40;
    } else if (moveData.multihit) {
      const mh = moveData.multihit;
      if (Array.isArray(mh)) {
        bp *= atkAb === 'skilllink' ? mh[1] : (mh[0] + mh[1]) / 2;
      } else if (typeof mh === 'number' && mh > 1) {
        bp *= mh;
      }
    }
    if (atkAb === 'technician' && bp <= 60) {
      bp *= 1.5;
    }
  }

  const isPhysical = moveData.category === 'Physical';
  // Stat-swapping moves: Body Press (attacker Def), Foul Play (defender Atk), Psyshock/Psystrike/Secret Sword (defender Def)
  let atkStat: number;
  if (!overridePower && mvId === 'bodypress') {
    atkStat = getEffectiveStat(attacker, 'def');
  } else if (!overridePower && mvId === 'foulplay') {
    atkStat = getEffectiveStat(defender, 'atk');
  } else {
    atkStat = getEffectiveStat(attacker, isPhysical ? 'atk' : 'spa');
  }
  const targetsPhysicalDef =
    isPhysical || (!overridePower && (mvId === 'psyshock' || mvId === 'psystrike' || mvId === 'secretsword'));
  const defStat = getEffectiveStat(defender, targetsPhysicalDef ? 'def' : 'spd');
  const lvl = attacker.level || 50;
  let dmg = (((2 * lvl) / 5 + 2) * bp * (atkStat / Math.max(1, defStat))) / 50 + 2;

  const atkTypes = attacker.getTypes();
  if (atkTypes.includes(moveType)) {
    dmg *= atkAb === 'adaptability' ? 2.0 : 1.5;
  }
  if (isPhysical && attacker.status === 'brn' && atkAb !== 'guts' && mvId !== 'facade') {
    dmg *= 0.5;
  }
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
  'obstruct', 'silktrap', 'burningbulwark', 'endure',
]);

const HAZARD_MOVES = new Set(['stealthrock', 'spikes', 'toxicspikes', 'stickyweb']);
const SIDE_SUPPORT_MOVES = new Set(['reflect', 'lightscreen', 'auroraveil', 'tailwind']);

function scoreStatusMove(
  battle: Battle,
  moveData: ReturnType<typeof Dex.moves.get>,
  attacker: SimPokemon,
  defender: SimPokemon | undefined,
  isDoubles: boolean
): number {
  const id = moveData.id;
  const hpRatio = attacker.hp / Math.max(1, attacker.maxhp);
  const attackerTypes = attacker.getTypes();
  const defenderTypes = defender ? defender.getTypes() : ['Normal'];
  const defAbility = (defender?.ability || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const atkAbility = (attacker.ability || '').toLowerCase().replace(/[^a-z0-9]/g, '');

  // 1. Self-healing moves: never heal at near-full HP; high priority below 50% HP
  if (SELF_HEAL_MOVES.has(id)) {
    if (hpRatio >= 0.72) return 2;
    if (hpRatio <= 0.45) return 96;
    return 32;
  }

  // 2. Protect / Detect: never double-Protect; modest tactical value in Doubles
  if (PROTECT_MOVES.has(id)) {
    const stalled = Boolean((attacker.volatiles as Record<string, unknown>)?.stall);
    if (stalled) return 1;
    return isDoubles ? 38 : 16;
  }

  // 3. Entry Hazards: check existing player sideConditions & remaining player Pokémon
  if (HAZARD_MOVES.has(id)) {
    const p1Living = battle.p1.pokemon.filter((p) => !p.fainted).length;
    if (p1Living <= 1) return 0; // No switch-ins left!
    const sc = battle.p1.sideConditions as Record<string, { layers?: number } | undefined>;
    if (id === 'stealthrock' && sc.stealthrock) return 0;
    if (id === 'stickyweb' && sc.stickyweb) return 0;
    if (id === 'spikes' && (sc.spikes?.layers ?? 0) >= 3) return 0;
    if (id === 'toxicspikes' && (sc.toxicspikes?.layers ?? 0) >= 2) return 0;
    return battle.turn <= 2 ? 78 : 54;
  }

  // 4. Side screens / Tailwind: never cast if already active on enemy side
  if (SIDE_SUPPORT_MOVES.has(id)) {
    const sc = battle.p2.sideConditions as Record<string, unknown>;
    if (sc[id]) return 0;
    if (id === 'auroraveil') {
      const w = (battle.field.weather || '').toLowerCase();
      if (w !== 'hail' && w !== 'snow') return 0;
    }
    return 74;
  }

  // 5. Status infliction (Paralyze, Burn, Poison/Toxic, Sleep): strict immunity & duplicate checks
  if (moveData.status && defender) {
    if (defender.status) return 0;
    if (Boolean((defender.volatiles as Record<string, unknown>)?.substitute)) return 0;
    const isPowder = Boolean(moveData.flags?.powder);
    if (isPowder && (defenderTypes.includes('Grass') || defAbility === 'overcoat')) return 0;
    if (defAbility === 'purifyingsalt' || defAbility === 'goodasgold') return 0;

    const st = moveData.status;
    if (st === 'par') {
      if (defenderTypes.includes('Electric') || defAbility === 'limber') return 0;
      if (moveData.type === 'Electric' && defenderTypes.includes('Ground')) return 0;
      const foeFaster = getEffectiveStat(defender, 'spe') > getEffectiveStat(attacker, 'spe');
      return foeFaster ? 78 : 48;
    }
    if (st === 'brn') {
      if (defenderTypes.includes('Fire') || defAbility === 'waterveil' || defAbility === 'waterbubble') return 0;
      const foePhys = getEffectiveStat(defender, 'atk') >= getEffectiveStat(defender, 'spa');
      return foePhys ? 82 : 42;
    }
    if (st === 'psn' || st === 'tox') {
      if (
        atkAbility !== 'corrosion' &&
        (defenderTypes.includes('Poison') || defenderTypes.includes('Steel') || defAbility === 'immunity')
      ) {
        return 0;
      }
      return st === 'tox' ? 70 : 50;
    }
    if (st === 'slp') {
      if (defAbility === 'insomnia' || defAbility === 'vitalspirit' || defAbility === 'sweetveil') return 0;
      const terrain = (battle.field.terrain || '').toLowerCase();
      if (terrain === 'electricterrain' || terrain === 'mistyterrain') return 0;
      return 90;
    }
  }

  // 6. Self-boosting setup moves (Swords Dance, Dragon Dance, Calm Mind, Nasty Plot, etc.)
  const selfBoosts = moveData.boosts && moveData.target === 'self' ? moveData.boosts : null;
  if (selfBoosts) {
    const boostedEntries = Object.entries(selfBoosts).filter(([, v]) => typeof v === 'number' && v > 0);
    if (boostedEntries.length > 0) {
      const curBoosts = attacker.boosts as unknown as Record<string, number>;
      const alreadyHigh = boostedEntries.every(([stat]) => (curBoosts[stat] ?? 0) >= 2);
      if (alreadyHigh) return 6;
      const foeThreat = Math.max(...defenderTypes.map((ft) => getTypeMultiplier(ft, attackerTypes)));
      if (hpRatio < 0.45) return 8;
      if (foeThreat >= 2 && getEffectiveStat(defender ?? attacker, 'spe') > getEffectiveStat(attacker, 'spe')) {
        return 14;
      }
      return hpRatio >= 0.68 && foeThreat <= 1 ? 80 : 44;
    }
  }

  // 7. Tactical pivot & utility status moves (Parting Shot, Chilly Reception, Shed Tail, Baton Pass, Taunt, Leech Seed)
  if (id === 'leechseed' && defenderTypes.includes('Grass')) return 0;
  if (id === 'taunt' && Boolean((defender?.volatiles as Record<string, unknown>)?.taunt)) return 0;
  if (id === 'partingshot' || id === 'chillyreception' || id === 'shedtail' || id === 'teleport') {
    const hasHealthyBench = battle.p2.pokemon.some(
      (p) => p !== attacker && !p.isActive && !p.fainted && p.hp > p.maxhp * 0.35
    );
    if (!hasHealthyBench) return 0;
    if (id === 'shedtail' && hpRatio <= 0.55) return 0;
    const foeThreat = Math.max(...defenderTypes.map((ft) => getTypeMultiplier(ft, attackerTypes)));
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
  return 36;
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
    const foeTypes = foe ? foe.getTypes() : ['Normal'];
    let offScore = 0;
    for (const mvSlot of mon.moveSlots) {
      if ((mvSlot.pp ?? 1) <= 0) continue;
      const mv = Dex.moves.get(mvSlot.id);
      if (mv.category === 'Status') continue;
      const eff = foe
        ? computeEffectiveTypeMultiplier(mv.id, mv.type, mon, foe)
        : getTypeMultiplier(mv.type, foeTypes);
      const stab = myTypes.includes(mv.type) ? 1.5 : 1;
      offScore = Math.max(offScore, eff * stab);
    }
    let defPenalty = 1;
    for (const ft of foeTypes) {
      defPenalty = Math.max(defPenalty, getTypeMultiplier(ft, myTypes));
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
        side?: { pokemon: Array<{ active: boolean; condition: string }> };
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

  // Handle forced switch(es) — when smartSwitch is enabled, pick best hazard-aware counter across ALL living foes
  if (req.forceSwitch && req.side?.pokemon) {
    const usedSlots = new Set<number>();
    const choices: string[] = [];

    for (let i = 0; i < req.forceSwitch.length; i++) {
      if (!req.forceSwitch[i]) {
        choices.push('pass');
        continue;
      }
      const candidates = req.side.pokemon
        .map((p, idx) => ({ p, slot: idx + 1, simMon: battle.p2.pokemon[idx] }))
        .filter(({ p, slot }) => !p.active && !p.condition.endsWith('fnt') && !usedSlots.has(slot));
      if (candidates.length > 0) {
        let chosen = candidates[0];
        if (smartSwitch && candidates.length > 1) {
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

  // Difficulty-scaled noise: EASY plays looser; HARD/BRUTAL/BOSS play tight tactical lines
  const noiseScale =
    difficulty === 'EASY'
      ? 26
      : difficulty === 'AVERAGE'
        ? isBossOrKey
          ? 6
          : 12
        : difficulty === 'HARD'
          ? isBossOrKey
            ? 2
            : 4
          : 1; // BRUTAL / CUSTOM

  const choices: string[] = [];
  const usedVoluntarySwitchSlots = new Set<number>();
  let switchedThisTurn = false;
  let usedMegaThisTurn = false;
  let usedZThisTurn = false;
  let usedDmaxThisTurn = false;
  const aceSim = battle.p2.pokemon[battle.p2.pokemon.length - 1];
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

    const attackerTypes = enemyActive.getTypes();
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
            ...livingPlayerMons.flatMap((foe) =>
              foe.getTypes().map((ft) => getTypeMultiplier(ft, attackerTypes))
            )
          )
        : 1;

    let myBestAttackEff = 0;
    let hasDamagingMove = false;
    let bestStatusUtil = 0;
    let hasSafeFastPivot = false;
    const mySpe = getEffectiveStat(enemyActive, 'spe');
    const fastestFoeSpe = livingPlayerMons.reduce((mx, f) => Math.max(mx, getEffectiveStat(f, 'spe')), 0);

    for (const c of legal) {
      const md = Dex.moves.get(c.m.id);
      if (md.category === 'Status') {
        bestStatusUtil = Math.max(bestStatusUtil, scoreStatusMove(battle, md, enemyActive, primaryFoe, isDoubles));
      } else {
        hasDamagingMove = true;
        for (const foe of livingPlayerMons) {
          const eff = computeEffectiveTypeMultiplier(md.id, md.type, enemyActive, foe);
          if (eff > myBestAttackEff) myBestAttackEff = eff;
          if (OFFENSIVE_PIVOT_MOVES.has(md.id) && eff > 0 && mySpe >= fastestFoeSpe && maxThreatTaken < 4) {
            hasSafeFastPivot = true;
          }
        }
      }
    }

    const walledZeroDamage = hasDamagingMove && myBestAttackEff === 0 && bestStatusUtil < 55;
    const lethal4xWeak = maxThreatTaken >= 4 && myBestAttackEff < 2;
    const atkBoost = enemyActive.boosts?.atk ?? 0;
    const spaBoost = enemyActive.boosts?.spa ?? 0;
    const primaryStatDropped =
      (enemyActive.baseStoredStats.atk >= enemyActive.baseStoredStats.spa && atkBoost <= -2) ||
      (enemyActive.baseStoredStats.spa >= enemyActive.baseStoredStats.atk && spaBoost <= -2);

    const cooldownReady = battle.turn - lastSwitchTurn >= 2;
    const justSwitchedIn = (enemyActive.activeTurns ?? 0) === 0 && battle.turn > 1;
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
          (difficulty === 'BRUTAL' || difficulty === 'HARD' || isBossOrKey || battle.turn % 2 === 0));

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
          const requiredMargin = walledZeroDamage
            ? 0.2
            : lethal4xWeak || primaryStatDropped
              ? 1.1
              : isDoubles
                ? 1.6
                : 1.4;
          if (bestBenchScore > -50 && bestBenchScore >= currScore + requiredMargin) {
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
        moveData: ReturnType<typeof Dex.moves.get>,
        targetEntry: { p: SimPokemon; slot: number } | undefined,
        useZPower: boolean
      ): number => {
        const noise = rand() * noiseScale;

        if (moveData.category === 'Status') {
          if (useZPower) {
            // Status Z-Moves grant bonus effects on top of status utility
            return scoreStatusMove(battle, moveData, enemyActive, targetEntry?.p, isDoubles) + 22 + noise;
          }
          return scoreStatusMove(battle, moveData, enemyActive, targetEntry?.p, isDoubles) + noise;
        }

        const zBp = useZPower ? getZMoveBasePower(moveData) : undefined;
        const isSpreadFoes = !useZPower && moveData.target === 'allAdjacentFoes';
        const isAllAdjacent = !useZPower && moveData.target === 'allAdjacent';

        const evalSingle = (foe: SimPokemon, spreadScale = 1): number => {
          const est = estimateExpectedDamage(moveData, enemyActive, foe, zBp, battle);
          if (est.eff === 0) return 0;
          const scaledHpFrac = est.hpFrac * spreadScale;
          const scaledMaxHpFrac = est.maxHpFrac * spreadScale;
          let s: number;
          // OHKO Finisher + Priority Snipe: once a move KOs, overkill is worthless — favor accuracy & priority!
          if (scaledHpFrac >= 0.95) {
            s = 220 + 60 * est.accuracyFactor + Math.min(10, scaledHpFrac * 2);
            if ((moveData.priority ?? 0) > 0) {
              s += 80; // Priority finish secures KO before faster foe can act!
            }
          } else {
            // Core damage score (100% maxHP = ~115 pts, scaled by reliability)
            s = Math.min(160, scaledMaxHpFrac * 115) * est.accuracyFactor;
            if (scaledHpFrac >= 0.5) {
              s += 20;
            }
          }
          // Tactical pivot bonus (U-turn / Volt Switch / Flip Turn) when disadvantaged and healthy bench exists
          if (!useZPower && OFFENSIVE_PIVOT_MOVES.has(moveData.id) && hasHealthyBenchForPivot) {
            if (maxThreatTaken >= 2 || primaryStatDropped) {
              s += 38;
            } else {
              s += 14;
            }
          }
          // Prefer non-Z slightly when ordinary move ALREADY guarantees a 100% accurate OHKO (save Z-Move for tougher foe!)
          if (useZPower && livingPlayerSlots.length > 0 && battle.p1.pokemon.filter((p) => !p.fainted).length > 1) {
            const plain = estimateExpectedDamage(moveData, enemyActive, foe, undefined, battle);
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
              const allyEst = estimateExpectedDamage(moveData, enemyActive, allyMon, undefined, battle);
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
        const canUseZHere =
          allowedGimmicks.includes('zmove') &&
          !usedZThisTurn &&
          Boolean(slotReq.canZMove?.[candidate.slot - 1]);

        const candidateTargets =
          isDoubles && moveData.category !== 'Status' && needsExplicitTarget(candidate.m.target)
            ? targetList
            : [targetList[0]];

        for (const tEntry of candidateTargets) {
          const baseScore = scoreMoveAgainstTarget(moveData, tEntry.p ? tEntry : undefined, false);
          if (baseScore > bestScore) {
            bestScore = baseScore;
            picked = candidate;
            pickedTargetSlot = tEntry.slot;
            pickedUseZ = false;
          }
          if (canUseZHere) {
            const zScore = scoreMoveAgainstTarget(moveData, tEntry.p ? tEntry : undefined, true);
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
    const canEnemyDmaxNow =
      allowedGimmicks.includes('dynamax') &&
      Boolean(
        slotReq.canDynamax ||
          (!enemyActive.species.isMega &&
            !(enemyActive as unknown as { terastallized?: string }).terastallized &&
            !(enemyActive.volatiles as Record<string, unknown>)?.dynamax &&
            (enemyActive as unknown as { getDynamaxRequest?: (skip?: boolean) => { maxMoves?: unknown[] } | null }).getDynamaxRequest?.(true)?.maxMoves?.length)
      );
    if (kind !== 'WILD' && allowedGimmicks.length > 0) {
      if (allowedGimmicks.includes('mega') && slotReq.canUltraBurst && !usedMegaThisTurn) {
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
        // Reserve Dynamax for the Boss's Ace or G-Max specialist (never waste on Turn 1 fodder!)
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
        !(enemyActive.volatiles as Record<string, unknown>)?.dynamax
      ) {
        const isAce = enemyActive === aceSim;
        if (livingEnemiesCount <= 1 || isAce || (livingEnemiesCount <= 2 && enemyActive.hp <= enemyActive.maxhp * 0.75)) {
          gimmickSuffix = ' terastallize';
          usedDmaxThisTurn = true;
        }
      }
    }

    const isAlreadyDmax = Boolean((enemyActive.volatiles as Record<string, unknown>)?.dynamax);
    const liveMaxMoves =
      slotReq.maxMoves?.maxMoves ??
      ((enemyActive as unknown as { getDynamaxRequest?: (skip?: boolean) => { maxMoves?: Array<{ move: string; target?: string }> } | null }).getDynamaxRequest?.(true)?.maxMoves);
    let effectiveTarget: string | undefined = picked.m.target;
    if ((gimmickSuffix === ' dynamax' || isAlreadyDmax) && liveMaxMoves?.[picked.slot - 1]) {
      effectiveTarget = liveMaxMoves[picked.slot - 1]?.target;
    } else if (gimmickSuffix === ' zmove' && slotReq.canZMove?.[picked.slot - 1]) {
      effectiveTarget = slotReq.canZMove[picked.slot - 1]?.target;
    }

    if (isDoubles && effectiveTarget && needsExplicitTarget(effectiveTarget)) {
      if (effectiveTarget === 'adjacentAlly') {
        if (allyMon && !allyMon.fainted) {
          choices.push(`move ${picked.slot} -${allyIdx + 1}${gimmickSuffix}`);
        } else {
          choices.push(`move ${picked.slot}${gimmickSuffix}`);
        }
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
