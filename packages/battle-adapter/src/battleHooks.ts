import { Dex } from '@pkmn/dex';
import { Battle, Teams, type Pokemon as SimPokemon } from '@pkmn/sim';
import { getSpeciesZh } from '@rogue/assets/client';
import { ensureBalancePatchesApplied, getAbilityBalancePatch } from './balancePatch.js';

export { Battle as SimBattle, Dex as SimDex, Teams as SimTeams };

export interface TeraFallbackInfo {
  teraType: string;
  originalTypes: string[];
}

export interface RogueBattleHookConfig {
  activeCharms?: string[];
  activeCurses?: string[];
  teraEnabled?: boolean;
  /** Live session WeakMap/Map keyed by SimPokemon reference (used by RogueBattleSession). */
  teraMap?: Map<SimPokemon, TeraFallbackInfo>;
  /** Serializable fallback tera info keyed by `${sideId}:${slotIdx}` (used by cloned battles). */
  teraBySideIndex?: Record<string, TeraFallbackInfo>;
  rng?: () => number;
  onLog?: (text: string, kind: 'status') => void;
}

/**
 * Exports a battle's live `teraMap` into a plain JSON-serializable map keyed by `${sideId}:${pokemonIdx}`
 * so cloned `@pkmn/sim` battles preserve fallback Terastallization STAB and SwitchIn type restoration.
 */
export function serializeTeraMap(
  battle: Battle,
  teraMap?: Map<SimPokemon, TeraFallbackInfo>
): Record<string, TeraFallbackInfo> | undefined {
  if (!teraMap || teraMap.size === 0) return undefined;
  const out: Record<string, TeraFallbackInfo> = {};
  for (const side of [battle.p1, battle.p2]) {
    side.pokemon.forEach((mon, idx) => {
      const info = teraMap.get(mon);
      if (info) {
        out[`${side.id}:${idx}`] = {
          teraType: info.teraType,
          originalTypes: [...info.originalTypes],
        };
      }
    });
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

/**
 * Installs unified Showdown `runEvent` + `fieldEvent` interceptors for:
 * 1. Authentic Gen 9 Terastallization STAB & SwitchIn persistence (fallback when native terastallized is absent)
 * 2. Authentic GBA in-run Battle Charms & Curses (Crit, Torment, Adaptability, Serene Grace,
 *    Flinch, Priority, Move-only Endure, Pressure, Unaware)
 *
 * Shared between live `RogueBattleSession` instances and sandbox cloned `Battle` instances so
 * 1-ply probes and multi-turn turn searches match live battle rules 100%.
 */
export function attachRogueBattleHooks(battle: Battle, cfg: RogueBattleHookConfig): void {
  ensureBalancePatchesApplied();
  const origRunEvent = battle.runEvent.bind(battle);
  const teraEnabled = Boolean(cfg.teraEnabled);
  const charms = cfg.activeCharms ?? [];
  const curses = cfg.activeCurses ?? [];
  const rng = cfg.rng ?? Math.random;
  const countOf = (arr: string[], id: string) => arr.filter((x) => x === id).length;

  // Balance Patch: Flash Fire -> Fire Boost persists through Mega Evolution until switch-out/faint
  const flashFirePatch = getAbilityBalancePatch('flashfire');
  const stalwartPatch = getAbilityBalancePatch('stalwart');
  const toxicBoostPatch = getAbilityBalancePatch('toxicboost');
  const fireBoostedMons = new Set<SimPokemon>();
  const syncFireBoostSnapshot = () => {
    if (!flashFirePatch?.persistFireBoostThroughMega) return;
    for (const mon of [...battle.p1.active, ...battle.p2.active]) {
      if (!mon) continue;
      if (mon.fainted) {
        fireBoostedMons.delete(mon);
      } else if (mon.volatiles?.flashfire) {
        fireBoostedMons.add(mon);
      }
    }
  };
  syncFireBoostSnapshot();

  // Build effective teraMap (combining live Map and deserialized side:index entries)
  const teraMapRef: Map<SimPokemon, TeraFallbackInfo> = cfg.teraMap ?? new Map();
  if (cfg.teraBySideIndex) {
    for (const side of [battle.p1, battle.p2]) {
      side.pokemon.forEach((mon, idx) => {
        const entry = cfg.teraBySideIndex?.[`${side.id}:${idx}`];
        if (entry && !teraMapRef.has(mon)) {
          teraMapRef.set(mon, {
            teraType: entry.teraType,
            originalTypes: [...entry.originalTypes],
          });
        }
      });
    }
  }

  const p1Crit = countOf(charms, 'charm_crit');
  const p2Crit = countOf(curses, 'curse_crit');
  const p1Torment = charms.includes('charm_torment');
  const p2Torment = curses.includes('curse_torment');
  const p1Adapt = countOf(charms, 'charm_adaptability');
  const p2Adapt = countOf(curses, 'curse_adaptability');
  const p1Grace = countOf(charms, 'charm_grace');
  const p2Grace = countOf(curses, 'curse_grace');
  const p1Flinch = countOf(charms, 'charm_flinch');
  const p2Flinch = countOf(curses, 'curse_flinch');
  const p1Priority = countOf(charms, 'charm_priority');
  const p2Priority = countOf(curses, 'curse_priority');
  const p1Endure = countOf(charms, 'charm_endure');
  const p2Endure = countOf(curses, 'curse_endure');
  const p1Pressure = countOf(charms, 'charm_pressure');
  const p2Pressure = countOf(curses, 'curse_pressure');
  const p1Unaware = charms.includes('charm_unaware');
  const p2Unaware = curses.includes('curse_unaware');
  const pressureChargedMoves = new WeakSet<object>();

  const sideOf = (mon: unknown): 'p1' | 'p2' | null => {
    const id = (mon as SimPokemon | undefined)?.side?.id;
    return id === 'p1' || id === 'p2' ? id : null;
  };

  // Hook fieldEvent('SwitchIn') so Torment Charm/Curse & fallback Tera fire immediately on every mid-battle switch-in
  const battleAny = battle as unknown as {
    fieldEvent?: (eventid: string, targets?: SimPokemon[]) => void;
  };
  if (typeof battleAny.fieldEvent === 'function') {
    const origFieldEvent = battleAny.fieldEvent.bind(battle);
    battleAny.fieldEvent = (eventid: string, targets?: SimPokemon[]) => {
      origFieldEvent(eventid, targets);
      if (eventid === 'SwitchIn') {
        const list =
          Array.isArray(targets) && targets.length > 0
            ? targets
            : [...battle.p1.active, ...battle.p2.active].filter((p): p is SimPokemon => Boolean(p && !p.fainted));
        for (const simTarget of list) {
          if (!simTarget || simTarget.fainted) continue;
          if (teraEnabled && !(simTarget as unknown as { terastallized?: string }).terastallized) {
            const info = teraMapRef.get(simTarget);
            if (info) simTarget.setType(info.teraType, true);
          }
          const tSide = sideOf(simTarget);
          if (tSide === 'p2' && p1Torment && !simTarget.volatiles?.torment) {
            simTarget.addVolatile('torment' as never);
          } else if (tSide === 'p1' && p2Torment && !simTarget.volatiles?.torment) {
            simTarget.addVolatile('torment' as never);
          }
        }
      }
    };
  }

  battle.runEvent = ((
    eventid: string,
    target?: unknown,
    source?: unknown,
    sourceEffect?: { type?: string; category?: string; id?: string; effectType?: string } | null,
    relayVar?: unknown,
    onEffect?: unknown,
    fastExit?: unknown
  ) => {
    const res = origRunEvent(
      eventid,
      target as never,
      source as never,
      sourceEffect as never,
      relayVar as never,
      onEffect as never,
      fastExit as never
    );

    // Track SwitchOut / Faint to clear persisted Fire Boost, and snapshot active Flash Fire volatiles
    if (flashFirePatch?.persistFireBoostThroughMega) {
      if ((eventid === 'SwitchOut' || eventid === 'Faint') && target) {
        fireBoostedMons.delete(target as SimPokemon);
      } else if (eventid === 'TryHit' || eventid === 'AfterMega' || eventid === 'BeforeTurn') {
        syncFireBoostSnapshot();
      }
    }

    // Balance Patch: Toxic Boost physical power multiplier (1.5x -> 2.0x while poisoned)
    // Note: in @pkmn/sim, runEvent('BasePower', attacker, defender, move, bp) passes attacker as `target`!
    if (
      eventid === 'BasePower' &&
      typeof res === 'number' &&
      target &&
      sourceEffect?.category === 'Physical' &&
      toxicBoostPatch?.physicalPoisonPowerMultiplier &&
      toxicBoostPatch?.nativePhysicalPoisonMultiplier
    ) {
      const simAtk = target as SimPokemon;
      if (
        typeof simAtk.hasAbility === 'function' &&
        simAtk.hasAbility('toxicboost') &&
        (simAtk.status === 'psn' || simAtk.status === 'tox')
      ) {
        return Math.round(
          (res * toxicBoostPatch.physicalPoisonPowerMultiplier) /
            toxicBoostPatch.nativePhysicalPoisonMultiplier
        );
      }
    }

    // Balance Patch: Flash Fire -> Fire Boost persists 1.5x Fire attack multiplier after Mega Evolution
    if (
      (eventid === 'ModifyAtk' || eventid === 'ModifySpA') &&
      typeof res === 'number' &&
      target &&
      sourceEffect?.type === 'Fire' &&
      flashFirePatch?.persistFireBoostThroughMega
    ) {
      const simAtk = target as SimPokemon;
      if (
        fireBoostedMons.has(simAtk) &&
        !simAtk.fainted &&
        typeof simAtk.hasAbility === 'function' &&
        !simAtk.hasAbility('flashfire')
      ) {
        return Math.floor(res * 1.5);
      }
    }

    // 1. Authentic GBA Crit Chance Charm/Curse (+1 stage per stack, NEVER +2 focusenergy!)
    if (eventid === 'ModifyCritRatio' && typeof res === 'number' && target) {
      const atkSide = sideOf(target);
      if (atkSide === 'p1' && p1Crit > 0) return res + p1Crit;
      if (atkSide === 'p2' && p2Crit > 0) return res + p2Crit;
    }

    // 2. Serene Grace + Flinch Charm/Curse (ModifyMove injects flinch secondary even on moves without native secondaries!)
    if (eventid === 'ModifyMove' && target && relayVar && typeof relayVar === 'object') {
      const simAtk = target as SimPokemon;
      const mv = relayVar as {
        type?: string;
        category?: string;
        forceSTAB?: boolean;
        flags?: Record<string, number>;
        secondary?: { chance?: number; volatileStatus?: string } | null;
        secondaries?: Array<{ chance?: number; volatileStatus?: string }> | null;
      };
      // Balance Patch (Champions v1.3.0): Stalwart ignores targets' Substitute (without bypassing screens)
      if (
        stalwartPatch?.bypassSubstitute &&
        typeof simAtk.hasAbility === 'function' &&
        simAtk.hasAbility('stalwart')
      ) {
        mv.flags = { ...(mv.flags ?? {}), bypasssub: 1 };
      }
      if (teraEnabled && !(simAtk as unknown as { terastallized?: string }).terastallized) {
        const info = teraMapRef.get(simAtk);
        if (info && mv.type && mv.category !== 'Status') {
          if (mv.type === info.teraType || info.originalTypes.includes(mv.type)) {
            mv.forceSTAB = true;
          }
        }
      }
      const atkSide = sideOf(simAtk);
      const graceStacks = atkSide === 'p1' ? p1Grace : atkSide === 'p2' ? p2Grace : 0;
      if (graceStacks > 0) {
        const mult = 1 + graceStacks * (atkSide === 'p1' ? 0.75 : 0.5);
        if (mv.secondary && typeof mv.secondary.chance === 'number') {
          mv.secondary.chance = Math.min(100, Math.round(mv.secondary.chance * mult));
        }
        if (Array.isArray(mv.secondaries)) {
          for (const sec of mv.secondaries) {
            if (sec && typeof sec.chance === 'number') {
              sec.chance = Math.min(100, Math.round(sec.chance * mult));
            }
          }
        }
      }
      const flinchStacks = atkSide === 'p1' ? p1Flinch : atkSide === 'p2' ? p2Flinch : 0;
      if (flinchStacks > 0 && mv.category !== 'Status') {
        const chance = Math.min(90, flinchStacks * (atkSide === 'p1' ? 15 : 10));
        const alreadyHasFlinch =
          mv.secondary?.volatileStatus === 'flinch' ||
          (Array.isArray(mv.secondaries) && mv.secondaries.some((s) => s?.volatileStatus === 'flinch'));
        if (!alreadyHasFlinch) {
          if (!Array.isArray(mv.secondaries)) {
            mv.secondaries = mv.secondary ? [mv.secondary] : [];
          }
          mv.secondaries.push({ chance, volatileStatus: 'flinch' });
        }
      }
    }

    // 3. Adaptability Charm/Curse & Fallback Tera STAB via authentic @pkmn/sim ModifySTAB hook!
    if (eventid === 'ModifySTAB' && typeof res === 'number' && target) {
      const simAtk = target as SimPokemon;
      let stab = res;
      const mvType = (sourceEffect as { type?: string } | null)?.type;
      if (teraEnabled && !(simAtk as unknown as { terastallized?: string }).terastallized) {
        const info = teraMapRef.get(simAtk);
        if (info && mvType) {
          if (mvType === info.teraType && info.originalTypes.includes(info.teraType)) {
            stab = Math.max(stab, 2.0);
          } else if (mvType === info.teraType || info.originalTypes.includes(mvType)) {
            stab = Math.max(stab, 1.5);
          }
        }
      }
      const atkSide = sideOf(simAtk);
      const adaptStacks = atkSide === 'p1' ? p1Adapt : atkSide === 'p2' ? p2Adapt : 0;
      if (adaptStacks > 0 && stab > 1) {
        stab = Math.min(3.0, stab + adaptStacks * 0.5);
      }
      return stab;
    }

    // 4. Priority Charm (15%/stack) / Priority Curse (10%/stack) — Quick Claw fractional priority
    if (eventid === 'FractionalPriority' && typeof res === 'number' && target) {
      const atkSide = sideOf(target);
      const prioStacks = atkSide === 'p1' ? p1Priority : atkSide === 'p2' ? p2Priority : 0;
      if (prioStacks > 0) {
        const prob = Math.min(0.9, prioStacks * (atkSide === 'p1' ? 0.15 : 0.1));
        if (rng() < prob) {
          return res + 0.1;
        }
      }
    }

    // 5. Endure Charm (40%/stack, cap 90%) / Endure Curse (20% flat) — direct damaging Moves ONLY
    if (
      eventid === 'Damage' &&
      typeof res === 'number' &&
      target &&
      sourceEffect?.effectType === 'Move' &&
      sourceEffect?.category !== 'Status'
    ) {
      const simDef = target as SimPokemon;
      if (simDef.hp > 1 && res >= simDef.hp) {
        const defSide = sideOf(simDef);
        const endStacks = defSide === 'p1' ? p1Endure : defSide === 'p2' ? p2Endure : 0;
        if (endStacks > 0) {
          const prob = defSide === 'p1' ? Math.min(0.9, endStacks * 0.4) : 0.2;
          if (rng() < prob) {
            if (cfg.onLog) {
              const defZh = getSpeciesZh(simDef.species.id, simDef.name);
              cfg.onLog(
                defSide === 'p1'
                  ? `【挺住护符】我方 ${defZh} 咬牙挺住了致命一击！`
                  : `【挺住诅咒】敌方 ${defZh} 挺住了致命一击！`,
                'status'
              );
            }
            return simDef.hp - 1;
          }
        }
      }
    }

    // 6. Pressure Charm (+1 PP cost on enemy) / Pressure Curse (+1 PP cost on player)
    if (eventid === 'DeductPP' && source) {
      const atkSide = sideOf(source);
      const extra = atkSide === 'p2' ? p1Pressure : atkSide === 'p1' ? p2Pressure : 0;
      if (extra > 0) {
        const baseExtra = typeof res === 'number' ? res : 0;
        if (sourceEffect && typeof sourceEffect === 'object') {
          if (!pressureChargedMoves.has(sourceEffect)) {
            pressureChargedMoves.add(sourceEffect);
            return baseExtra + extra;
          }
        } else {
          return baseExtra + extra;
        }
      }
    }

    // 7. Unaware Charm / Unaware Curse via authentic ModifyBoost hook
    if (eventid === 'ModifyBoost' && res && typeof res === 'object' && target) {
      const boostMon = target as SimPokemon;
      const boostSide = sideOf(boostMon);
      const activeAtk = battle.activePokemon;
      const activeDef = battle.activeTarget;
      const boosts = { ...(res as Record<string, number>) };
      if (p1Unaware && boostSide === 'p2') {
        if (activeAtk && sideOf(activeAtk) === 'p1' && activeDef === boostMon) {
          boosts.def = 0;
          boosts.spd = 0;
          boosts.evasion = 0;
          return boosts;
        }
        if (activeAtk === boostMon && activeDef && sideOf(activeDef) === 'p1') {
          boosts.atk = 0;
          boosts.def = 0;
          boosts.spa = 0;
          boosts.accuracy = 0;
          return boosts;
        }
      }
      if (p2Unaware && boostSide === 'p1') {
        if (activeAtk && sideOf(activeAtk) === 'p2' && activeDef === boostMon) {
          boosts.def = 0;
          boosts.spd = 0;
          boosts.evasion = 0;
          return boosts;
        }
        if (activeAtk === boostMon && activeDef && sideOf(activeDef) === 'p2') {
          boosts.atk = 0;
          boosts.def = 0;
          boosts.spa = 0;
          boosts.accuracy = 0;
          return boosts;
        }
      }
    }

    return res;
  }) as typeof battle.runEvent;
}

/**
 * Rehydrates a serialized `@pkmn/sim` Battle JSON snapshot and re-attaches all Rogue custom hooks
 * (Charms, Curses, fallback Tera STAB/SwitchIn) so sandbox simulations match live battles identically.
 */
export function cloneBattleWithHooks(
  battleSnapStr: string,
  hookConfig?: Omit<RogueBattleHookConfig, 'teraMap' | 'onLog'>
): Battle {
  ensureBalancePatchesApplied();
  const clone = Battle.fromJSON(JSON.parse(battleSnapStr));
  attachRogueBattleHooks(clone, hookConfig ?? {});
  return clone;
}
