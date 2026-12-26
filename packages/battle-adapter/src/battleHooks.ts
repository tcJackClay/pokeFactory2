import { Dex } from '@pkmn/dex';
import { Battle, Teams, type Pokemon as SimPokemon } from '@pkmn/sim';
import { getSpeciesZh } from '@rogue/assets/client';
import {
  ensureBalancePatchesApplied,
  getAbilityBalancePatch,
  getPatchModeMove,
  getPatchModeSpecies,
} from './balancePatch.js';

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
  /** Emerald Rogue Revised / Patch Mode (per-battle isolated stats, types, moves & Frostbite). */
  patchMode?: boolean;
  /** Serializable Frostbite markers keyed by `${sideId}:${slotIdx}` for cloned AI battles. */
  frostbiteBySideIndex?: string[];
  rng?: () => number;
  onLog?: (text: string, kind: 'status') => void;
  firstKoPartyHealRatio?: number;
}

const NATURE_STAT_MODS: Record<string, { plus?: string; minus?: string }> = {
  Lonely: { plus: 'atk', minus: 'def' },
  Brave: { plus: 'atk', minus: 'spe' },
  Adamant: { plus: 'atk', minus: 'spa' },
  Naughty: { plus: 'atk', minus: 'spd' },
  Bold: { plus: 'def', minus: 'atk' },
  Relaxed: { plus: 'def', minus: 'spe' },
  Impish: { plus: 'def', minus: 'spa' },
  Lax: { plus: 'def', minus: 'spd' },
  Timid: { plus: 'spe', minus: 'atk' },
  Hasty: { plus: 'spe', minus: 'def' },
  Jolly: { plus: 'spe', minus: 'spa' },
  Naive: { plus: 'spe', minus: 'spd' },
  Modest: { plus: 'spa', minus: 'atk' },
  Mild: { plus: 'spa', minus: 'def' },
  Quiet: { plus: 'spa', minus: 'spe' },
  Rash: { plus: 'spa', minus: 'spd' },
  Calm: { plus: 'spd', minus: 'atk' },
  Gentle: { plus: 'spd', minus: 'def' },
  Sassy: { plus: 'spd', minus: 'spe' },
  Careful: { plus: 'spd', minus: 'spa' },
};

function calcPatchBattleStat(
  base: number,
  iv: number,
  ev: number,
  level: number,
  statKey: 'atk' | 'def' | 'spa' | 'spd' | 'spe',
  natureName?: string
): number {
  const raw = Math.floor(((2 * base + iv + Math.floor(ev / 4)) * level) / 100) + 5;
  const mod = natureName ? NATURE_STAT_MODS[natureName] : undefined;
  if (mod?.plus === statKey) return Math.floor(raw * 1.1);
  if (mod?.minus === statKey) return Math.floor(raw * 0.9);
  return raw;
}

function calcPatchMaxHp(base: number, iv: number, ev: number, level: number): number {
  if (base === 1) return 1;
  return Math.floor(((2 * base + iv + Math.floor(ev / 4)) * level) / 100) + level + 10;
}

export function serializeFrostbiteSet(battle: Battle): string[] | undefined {
  const set = (battle as unknown as { __patchFrostbittenMons?: Set<SimPokemon> }).__patchFrostbittenMons;
  if (!set || set.size === 0) return undefined;
  const out: string[] = [];
  for (const side of [battle.p1, battle.p2]) {
    side.pokemon.forEach((mon, idx) => {
      if (set.has(mon) && !mon.fainted) out.push(`${side.id}:${idx}`);
    });
  }
  return out.length > 0 ? out : undefined;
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
  // Cloned battles already carry the opponent's faint count. Never re-arm a spent bonus.
  let firstKoHeal = battle.p2.totalFainted ? 0 : cfg.firstKoPartyHealRatio;
  const teraEnabled = Boolean(cfg.teraEnabled);
  const patchMode = Boolean(cfg.patchMode);
  const charms = cfg.activeCharms ?? [];
  const curses = cfg.activeCurses ?? [];
  const rng = cfg.rng ?? Math.random;
  const countOf = (arr: string[], id: string) => arr.filter((x) => x === id).length;

  // Emerald Rogue Revised / Patch Mode per-battle state (strictly isolated from Standard mode!)
  // Must stay non-enumerable so @pkmn/sim Battle.toJSON() serialization never trips on a Set reference.
  const frostbittenMons = new Set<SimPokemon>();
  Object.defineProperty(battle, '__patchFrostbittenMons', {
    value: frostbittenMons,
    enumerable: false,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(battle, '__patchMode', {
    value: patchMode,
    enumerable: false,
    configurable: true,
    writable: true,
  });
  if (patchMode && Array.isArray(cfg.frostbiteBySideIndex)) {
    for (const token of cfg.frostbiteBySideIndex) {
      const [sId, rawIdx] = token.split(':');
      const side = sId === 'p1' ? battle.p1 : sId === 'p2' ? battle.p2 : null;
      const mon = side?.pokemon[Number(rawIdx)];
      if (mon && !mon.fainted) frostbittenMons.add(mon);
    }
  }
  const patchedPpMons = new WeakSet<SimPokemon>();
  const patchedStatsSpecies = new WeakMap<SimPokemon, string>();
  let lastFrostbiteResidualTurn = -1;

  const applyPatchModeToSimMon = (simMon: SimPokemon | undefined | null, forceType = true) => {
    if (!patchMode || !simMon) return;
    const spId = simMon.species?.id;
    if (!spId) return;
    const patch = getPatchModeSpecies(spId, true);
    if (patch) {
      // 1. Apply revised types unless currently Terastallized
      if (
        forceType &&
        patch.t &&
        patch.t.length > 0 &&
        !(simMon as unknown as { terastallized?: string }).terastallized &&
        !teraMapRef.has(simMon)
      ) {
        simMon.setType(patch.t as never, true);
      }
      // 2. Apply revised base stats once per species form (re-runs after Mega Evolution)
      if (patch.bs && patch.bs.length === 6 && patchedStatsSpecies.get(simMon) !== spId) {
        patchedStatsSpecies.set(simMon, spId);
        const set = simMon.set;
        const ivs = set?.ivs ?? { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 };
        const evs = set?.evs ?? { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
        const lvl = simMon.level || 50;
        const nat = set?.nature;
        const [bHp, bAtk, bDef, bSpa, bSpd, bSpe] = patch.bs;
        const nextStored = {
          atk: calcPatchBattleStat(bAtk, ivs.atk ?? 31, evs.atk ?? 0, lvl, 'atk', nat),
          def: calcPatchBattleStat(bDef, ivs.def ?? 31, evs.def ?? 0, lvl, 'def', nat),
          spa: calcPatchBattleStat(bSpa, ivs.spa ?? 31, evs.spa ?? 0, lvl, 'spa', nat),
          spd: calcPatchBattleStat(bSpd, ivs.spd ?? 31, evs.spd ?? 0, lvl, 'spd', nat),
          spe: calcPatchBattleStat(bSpe, ivs.spe ?? 31, evs.spe ?? 0, lvl, 'spe', nat),
        };
        const monAny = simMon as unknown as {
          baseStoredStats: Record<string, number>;
          storedStats: Record<string, number>;
          baseMaxhp: number;
          maxhp: number;
          hp: number;
        };
        monAny.baseStoredStats = { ...nextStored };
        monAny.storedStats = { ...nextStored };
        const newMaxHp = calcPatchMaxHp(bHp, ivs.hp ?? 31, evs.hp ?? 0, lvl);
        if (newMaxHp > 0 && newMaxHp !== monAny.maxhp) {
          const prevMax = Math.max(1, monAny.maxhp);
          const ratio = simMon.fainted ? 0 : Math.min(1, monAny.hp / prevMax);
          monAny.baseMaxhp = newMaxHp;
          monAny.maxhp = newMaxHp;
          if (!simMon.fainted) {
            monAny.hp = Math.max(1, Math.min(newMaxHp, Math.round(newMaxHp * ratio)));
          }
        }
      }
    }
    // 3. Apply revised PP caps once per mon (e.g. Recover 5 -> 10, Ice Beam 10 -> 15)
    // Preserve legitimate player PP Ups within [mp.pp, floor(mp.pp * 8 / 5)] and partial PP!
    if (!patchedPpMons.has(simMon)) {
      patchedPpMons.add(simMon);
      for (const slot of simMon.moveSlots) {
        const mp = getPatchModeMove(slot.id, true);
        if (mp?.pp !== undefined && mp.pp > 0) {
          const maxAllowed = Math.floor((mp.pp * 8) / 5);
          if (slot.maxpp < mp.pp || slot.maxpp > maxAllowed) {
            const wasFull = slot.maxpp > 0 && slot.pp >= slot.maxpp;
            slot.maxpp = mp.pp;
            slot.pp = wasFull ? mp.pp : Math.min(mp.pp, slot.pp);
          }
        }
      }
    }
  };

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
  if (patchMode) {
    for (const side of [battle.p1, battle.p2]) {
      for (const mon of side.pokemon) {
        applyPatchModeToSimMon(mon, true);
      }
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

  const applyFrostbiteResidual = () => {
    if (!patchMode || battle.turn <= 0 || lastFrostbiteResidualTurn === battle.turn) return;
    lastFrostbiteResidualTurn = battle.turn;
    const weather = String(battle.field?.weather || '').toLowerCase();
    for (const mon of [...battle.p1.active, ...battle.p2.active]) {
      if (!mon || mon.fainted || !frostbittenMons.has(mon)) continue;
      // Hydration in Rain & Shed Skin (1/3 chance) cure Frostbite at turn end
      if (typeof mon.hasAbility === 'function') {
        if (mon.hasAbility('hydration') && (weather === 'raindance' || weather === 'primordialsea')) {
          frostbittenMons.delete(mon);
          if (cfg.onLog) {
            cfg.onLog(`【湿润之躯】${getSpeciesZh(mon.species.id, mon.name)} 的冻伤被雨水治愈了！`, 'status');
          }
          continue;
        }
        if (mon.hasAbility('shedskin') && rng() < 1 / 3) {
          frostbittenMons.delete(mon);
          if (cfg.onLog) {
            cfg.onLog(`【蜕皮】${getSpeciesZh(mon.species.id, mon.name)} 的冻伤痊愈了！`, 'status');
          }
          continue;
        }
        if (mon.hasAbility('magicguard')) continue;
      }
      const chip = Math.max(1, Math.floor(mon.maxhp / 16));
      battle.damage(chip, mon, mon, Dex.conditions.get('brn') as never);
      if (cfg.onLog) {
        const zh = getSpeciesZh(mon.species.id, mon.name);
        cfg.onLog(`【冻伤】${zh} 因冻伤受到了 ${chip} 点伤害！`, 'status');
      }
    }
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
          if (patchMode) {
            applyPatchModeToSimMon(simTarget, true);
          }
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
      if (patchMode && eventid === 'Residual') {
        applyFrostbiteResidual();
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
    // Patch Mode: Frostbite counts as a non-volatile status — prevent stacking another major status (except Rest, which cures Frostbite)
    if (patchMode && eventid === 'SetStatus' && target && frostbittenMons.has(target as SimPokemon)) {
      const effId = String(sourceEffect?.id || '').toLowerCase();
      if (effId === 'rest') {
        frostbittenMons.delete(target as SimPokemon);
      } else {
        return false;
      }
    }

    const res = origRunEvent(
      eventid,
      target as never,
      source as never,
      sourceEffect as never,
      relayVar as never,
      onEffect as never,
      fastExit as never
    );

    if (eventid === 'Faint' && firstKoHeal && (target as SimPokemon | undefined)?.side === battle.p2) {
      // Apply before the next action, even in doubles. A full party still spends its one trigger.
      const ratio = firstKoHeal;
      firstKoHeal = 0;
      let restored = false;
      for (const mon of battle.p1.pokemon) {
        if (mon.fainted || mon.hp <= 0 || !mon.heal(Math.ceil(mon.maxhp * ratio))) continue;
        restored = true;
        if (mon.isActive) battle.add('-heal', mon, mon.getHealth, '[silent]');
      }
      if (restored) battle.add('-firstkoheal');
    }

    // Patch Mode: re-apply revised types/stats on AfterMega, clear Frostbite on Faint/Natural Cure/Cure moves,
    // handle Frostbite SpA halving, end-of-turn 1/16 chip, and Revised Move priority/hit hooks
    if (patchMode) {
      if (eventid === 'AfterMega' && target) {
        applyPatchModeToSimMon(target as SimPokemon, true);
      }
      if (eventid === 'Faint' && target) {
        frostbittenMons.delete(target as SimPokemon);
      }
      if (eventid === 'SwitchOut' && target) {
        const swMon = target as SimPokemon;
        if (typeof swMon.hasAbility === 'function' && swMon.hasAbility('naturalcure')) {
          frostbittenMons.delete(swMon);
        }
      }
      if (eventid === 'ModifyPriority' && typeof res === 'number' && sourceEffect?.id) {
        const pm = getPatchModeMove(sourceEffect.id, true);
        if (pm?.prio !== undefined) {
          return pm.prio;
        }
      }
      if (eventid === 'ModifySpA' && typeof res === 'number' && target) {
        if (frostbittenMons.has(target as SimPokemon)) {
          return Math.max(1, Math.floor(res * 0.5));
        }
      }
      if (eventid === 'Hit' && target && sourceEffect) {
        const effId = String(sourceEffect.id || '').toLowerCase();
        // Party & self status-curing moves clear Frostbite cleanly
        if (effId === 'healbell' || effId === 'aromatherapy' || effId === 'sparklyswirl') {
          const cureSide = (source as SimPokemon | undefined)?.side ?? (target as SimPokemon | undefined)?.side;
          if (cureSide) {
            let curedAny = false;
            for (const m of cureSide.pokemon) {
              if (frostbittenMons.delete(m)) curedAny = true;
            }
            if (curedAny && cfg.onLog) {
              cfg.onLog(`【状态治愈】队伍中的冻伤状态解除了！`, 'status');
            }
          }
        } else if (
          effId === 'rest' ||
          effId === 'refresh' ||
          effId === 'junglehealing' ||
          effId === 'lunarblessing' ||
          effId === 'takeheart'
        ) {
          const tMon = target as SimPokemon;
          if (frostbittenMons.delete(tMon) && cfg.onLog && effId !== 'rest') {
            cfg.onLog(`【状态治愈】${getSpeciesZh(tMon.species.id, tMon.name)} 的冻伤解除了！`, 'status');
          }
        }

        const fbChance = (sourceEffect as { __frostbiteChance?: number }).__frostbiteChance;
        if (typeof fbChance === 'number' && fbChance > 0) {
          const defSim = target as SimPokemon;
          const hasSub = Boolean((defSim.volatiles as Record<string, unknown> | undefined)?.substitute);
          const hasSafeguard = Boolean((defSim.side?.sideConditions as Record<string, unknown> | undefined)?.safeguard);
          const mistyBlocked = Boolean(
            battle.field?.isTerrain?.('mistyterrain') &&
              (typeof defSim.isGrounded === 'function' ? defSim.isGrounded() : true)
          );
          const immuneByAbility =
            typeof defSim.hasAbility === 'function' &&
            (defSim.hasAbility('shielddust') ||
              defSim.hasAbility('purifyingsalt') ||
              defSim.hasAbility('comatose') ||
              defSim.hasAbility('goodasgold'));
          const immuneByItem =
            typeof defSim.hasItem === 'function' && defSim.hasItem('covertcloak');
          if (
            !defSim.fainted &&
            !defSim.status &&
            !frostbittenMons.has(defSim) &&
            !hasSub &&
            !hasSafeguard &&
            !mistyBlocked &&
            !immuneByAbility &&
            !immuneByItem &&
            typeof defSim.hasType === 'function' &&
            !defSim.hasType('Ice')
          ) {
            if (rng() * 100 < fbChance) {
              const defZh = getSpeciesZh(defSim.species.id, defSim.name);
              if (typeof defSim.hasItem === 'function' && defSim.hasItem('lumberry')) {
                const eatFn = (defSim as unknown as { eatItem?: (force?: boolean) => boolean }).eatItem;
                if (typeof eatFn === 'function') eatFn.call(defSim, true);
                if (cfg.onLog) {
                  cfg.onLog(`【木子果】${defZh} 吃下木子果解除了冻伤！`, 'status');
                }
              } else {
                frostbittenMons.add(defSim);
                if (cfg.onLog) {
                  cfg.onLog(`【冻伤】${defZh} 陷入了冻伤状态（特攻减半）！`, 'status');
                }
              }
            }
          }
        }
      }
      if (eventid === 'Residual') {
        applyFrostbiteResidual();
      }
    }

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
        id?: string;
        type?: string;
        category?: string;
        basePower?: number;
        accuracy?: number | true;
        priority?: number;
        willCrit?: boolean;
        recoil?: [number, number];
        forceSwitch?: boolean;
        forceSTAB?: boolean;
        flags?: Record<string, number>;
        self?: unknown;
        onAfterHit?: unknown;
        secondary?: { chance?: number; status?: string; volatileStatus?: string; boosts?: Record<string, number>; self?: { boosts?: Record<string, number> } } | null;
        secondaries?: Array<{ chance?: number; status?: string; volatileStatus?: string; boosts?: Record<string, number>; self?: { boosts?: Record<string, number> } }> | null;
        __frostbiteChance?: number;
      };
      // Emerald Rogue Revised / Patch Mode per-battle move overrides (strictly isolated!)
      if (patchMode && mv.id) {
        const pm = getPatchModeMove(mv.id, true);
        if (pm) {
          if (pm.bp !== undefined) mv.basePower = pm.bp;
          if (pm.acc !== undefined) mv.accuracy = pm.acc;
          if (pm.t !== undefined) mv.type = pm.t;
          if (pm.cat !== undefined) mv.category = pm.cat;
          if (pm.prio !== undefined) mv.priority = pm.prio;
          if (pm.crit) mv.willCrit = true;
          if (pm.recoil33) mv.recoil = [1, 3];
          if (pm.forceSwitch) mv.forceSwitch = true;
          if (pm.noSec) {
            mv.secondary = null;
            mv.secondaries = null;
            mv.self = null;
            mv.onAfterHit = undefined;
          }
          if (pm.sec !== undefined) {
            if (pm.sec <= 0) {
              mv.secondary = null;
              mv.secondaries = null;
            } else {
              if (mv.secondary) mv.secondary = { ...mv.secondary, chance: pm.sec };
              if (Array.isArray(mv.secondaries) && mv.secondaries.length > 0) {
                mv.secondaries = mv.secondaries.map((s, idx) =>
                  idx === 0 && s ? { ...s, chance: pm.sec } : s
                );
              }
            }
          }
          if (pm.status) {
            const ch = pm.sec ?? mv.secondary?.chance ?? 30;
            mv.secondary = { chance: ch, status: pm.status };
            mv.secondaries = [mv.secondary];
          }
          if (pm.selfAtkUp) {
            mv.secondary = { chance: pm.sec ?? 10, self: { boosts: { atk: 1 } } };
            mv.secondaries = [mv.secondary];
          }
          if (pm.spdDrop1) {
            mv.secondary = { chance: 100, boosts: { spd: -1 } };
            mv.secondaries = [mv.secondary];
          }
          if (pm.fb) {
            const origChance =
              pm.sec ??
              mv.secondary?.chance ??
              (Array.isArray(mv.secondaries) ? mv.secondaries[0]?.chance : undefined) ??
              10;
            const sereneMult =
              pm.sec !== undefined && typeof simAtk.hasAbility === 'function' && simAtk.hasAbility('serenegrace')
                ? 2
                : 1;
            mv.__frostbiteChance = Math.min(100, Math.round(origChance * sereneMult));
            // Remove native Freeze ('frz') so Frostbite replaces it cleanly
            if (mv.secondary?.status === 'frz') mv.secondary = null;
            if (Array.isArray(mv.secondaries)) {
              const filtered = mv.secondaries.filter((s) => s?.status !== 'frz');
              mv.secondaries = filtered.length > 0 ? filtered : null;
            }
          }
        }
      }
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
        if (typeof mv.__frostbiteChance === 'number') {
          mv.__frostbiteChance = Math.min(100, Math.round(mv.__frostbiteChance * mult));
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
