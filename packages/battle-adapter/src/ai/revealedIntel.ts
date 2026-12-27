import { Dex } from '@pkmn/dex';
import type { Battle, Pokemon as SimPokemon } from '@pkmn/sim';
import type { RevealedMonIntelSnapshot } from '@rogue/shared';
import type { BattleSideId } from '../ai.js';

export interface MutableRevealedMonIntel {
  speciesId: string;
  moves: string[];
  ability?: string;
  item?: string | null; // null = confirmed empty (knocked off / consumed)
  teraType?: string;
  choiceLockedMove?: string;
  dirty?: boolean;
}

function normalizeId(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/**
 * Tracks strictly PUBLIC / REVEALED information about the opponent's team during a battle
 * (moves actually used, abilities/items explicitly triggered in battle log, Terastallization).
 *
 * Optionally seeded with cross-battle Rival memory (`initialIntel`) when `battleRole === 'RIVAL'`.
 */
export class RevealedIntelTracker {
  private readonly records = new Map<string, MutableRevealedMonIntel>();
  private readonly targetSidePrefix: 'p1' | 'p2';

  constructor(
    targetSide: BattleSideId = 'p1',
    initialIntel?: Record<string, RevealedMonIntelSnapshot>
  ) {
    this.targetSidePrefix = targetSide;
    if (initialIntel) {
      for (const [uid, snap] of Object.entries(initialIntel)) {
        if (!uid || !snap) continue;
        this.records.set(uid, {
          speciesId: snap.speciesId,
          moves: Array.isArray(snap.moves) ? [...snap.moves] : [],
          ability: snap.ability,
          item: snap.item,
          teraType: snap.teraType,
          dirty: false,
        });
      }
    }
  }

  private getOrCreate(uid: string, speciesId: string): MutableRevealedMonIntel {
    let rec = this.records.get(uid);
    if (!rec) {
      rec = { speciesId: normalizeId(speciesId), moves: [], dirty: false };
      this.records.set(uid, rec);
    } else if (speciesId) {
      const cleanSp = normalizeId(speciesId);
      if (cleanSp && rec.speciesId !== cleanSp) {
        rec.speciesId = cleanSp;
        rec.dirty = true;
      }
    }
    return rec;
  }

  public recordMove(uid: string, speciesId: string, rawMove: string): void {
    if (!uid || !rawMove) return;
    const dexMove = Dex.moves.get(rawMove);
    const id = dexMove.exists ? dexMove.id : normalizeId(rawMove);
    if (!id || id === 'struggle') return;
    const rec = this.getOrCreate(uid, speciesId);
    const idx = rec.moves.indexOf(id);
    if (idx === 0) return;
    if (idx > 0) rec.moves.splice(idx, 1);
    rec.moves.unshift(id);
    if (rec.moves.length > 8) rec.moves.length = 8;
    rec.dirty = true;
  }

  public recordAbility(uid: string, speciesId: string, rawAbility: string): void {
    if (!uid || !rawAbility) return;
    const dexAb = Dex.abilities.get(rawAbility);
    const name = dexAb.exists ? dexAb.name : rawAbility.trim();
    if (!name) return;
    const rec = this.getOrCreate(uid, speciesId);
    if (rec.ability !== name) {
      rec.ability = name;
      rec.dirty = true;
    }
  }

  public recordItem(uid: string, speciesId: string, rawItem: string | null): void {
    if (!uid) return;
    const rec = this.getOrCreate(uid, speciesId);
    if (rawItem === null) {
      if (rec.item !== null) {
        rec.item = null;
        rec.dirty = true;
      }
      return;
    }
    const dexItem = Dex.items.get(rawItem);
    const name = dexItem.exists ? dexItem.name : rawItem.trim();
    if (!name) return;
    if (rec.item !== name) {
      rec.item = name;
      rec.dirty = true;
    }
  }

  public recordTera(uid: string, speciesId: string, teraType: string): void {
    if (!uid || !teraType) return;
    const rec = this.getOrCreate(uid, speciesId);
    if (rec.teraType !== teraType) {
      rec.teraType = teraType;
      rec.dirty = true;
    }
  }

  /**
   * Parses a raw Showdown protocol line and records strictly public opponent revelations.
   */
  public observeRawLogLine(
    line: string,
    resolveIdent: (ident: string) => { uid: string; speciesId: string } | null
  ): void {
    if (!line.startsWith('|')) return;
    const parts = line.split('|');
    const cmd = parts[1];
    const prefix = this.targetSidePrefix;

    if (cmd === 'move' && parts[2]?.startsWith(prefix) && parts[3]) {
      const info = resolveIdent(parts[2]);
      if (info) {
        this.recordMove(info.uid, info.speciesId, parts[3]);
      }
    } else if (cmd === '-ability' && parts[2]?.startsWith(prefix) && parts[3]) {
      const info = resolveIdent(parts[2]);
      if (info) {
        this.recordAbility(info.uid, info.speciesId, parts[3]);
      }
    } else if (cmd === '-item' && parts[2]?.startsWith(prefix) && parts[3]) {
      const info = resolveIdent(parts[2]);
      if (info) {
        this.recordItem(info.uid, info.speciesId, parts[3]);
      }
    } else if (cmd === '-enditem' && parts[2]?.startsWith(prefix)) {
      const info = resolveIdent(parts[2]);
      if (info) {
        this.recordItem(info.uid, info.speciesId, null);
      }
    } else if (cmd === '-terastallize' && parts[2]?.startsWith(prefix) && parts[3]) {
      const info = resolveIdent(parts[2]);
      if (info) {
        this.recordTera(info.uid, info.speciesId, parts[3].trim());
      }
    }

    // Also capture `[from] ability: X` and `[from] item: Y` tags attributed to target side
    for (let i = 3; i < parts.length; i++) {
      const tag = parts[i].trim();
      if (tag.startsWith('[from] ability:')) {
        const ab = tag.slice('[from] ability:'.length).trim();
        const ofTag = parts.slice(3).find((p) => p.trim().startsWith('[of] '))?.trim().slice(5).trim();
        // On absorption heals, [of] names the attacker whose move caused the heal.
        const absorbed = cmd === '-heal' && ['waterabsorb', 'voltabsorb', 'dryskin', 'eartheater'].includes(normalizeId(ab));
        const ownerIdent = (absorbed ? parts[2] : ofTag || parts[2]) || '';
        if (ownerIdent.startsWith(prefix)) {
          const info = resolveIdent(ownerIdent);
          if (info) this.recordAbility(info.uid, info.speciesId, ab);
        }
      } else if (tag.startsWith('[from] item:')) {
        const it = tag.slice('[from] item:'.length).trim();
        const ofTag = parts.slice(3).find((p) => p.trim().startsWith('[of] '))?.trim().slice(5).trim();
        const ownerIdent = ofTag || parts[2] || '';
        if (ownerIdent.startsWith(prefix)) {
          const info = resolveIdent(ownerIdent);
          if (info) this.recordItem(info.uid, info.speciesId, it);
        }
      }
    }
  }

  public getRecord(uid: string): MutableRevealedMonIntel | undefined {
    return this.records.get(uid);
  }

  /**
   * Builds an index-keyed snapshot map matching `foeSide.pokemon[idx]` order for `scrub.ts`.
   */
  public buildByPokemonIndex(
    battle: Battle,
    stage: number,
    resolveUid: (mon: SimPokemon, idx: number) => string
  ): Record<number, RevealedMonIntelSnapshot> {
    const foeSide = this.targetSidePrefix === 'p1' ? battle.p1 : battle.p2;
    const out: Record<number, RevealedMonIntelSnapshot> = {};
    foeSide.pokemon.forEach((mon, idx) => {
      const uid = resolveUid(mon, idx);
      const rec = this.records.get(uid);
      const activeIllusion = (mon as unknown as { illusion?: SimPokemon | null }).illusion;
      // Merge transient in-battle observations made while this slot was disguised under Illusion
      const transientIllRec = activeIllusion ? this.records.get(`__illusion:${idx}`) : undefined;
      const publicSpeciesId = activeIllusion ? activeIllusion.species.id : mon.species.id;
      const publicTera =
        (mon as unknown as { terastallized?: string }).terastallized ||
        transientIllRec?.teraType ||
        rec?.teraType;
      if (rec || transientIllRec) {
        const mergedMoves: string[] = [];
        for (const m of [...(transientIllRec?.moves ?? []), ...(rec?.moves ?? [])]) {
          if (!mergedMoves.includes(m)) mergedMoves.push(m);
        }
        out[idx] = {
          speciesId: publicSpeciesId,
          moves: mergedMoves,
          ability: transientIllRec?.ability ?? rec?.ability,
          item: transientIllRec?.item !== undefined ? transientIllRec.item : rec?.item,
          teraType: publicTera,
          lastSeenStage: stage,
        };
      } else if (publicTera) {
        out[idx] = {
          speciesId: publicSpeciesId,
          moves: [],
          teraType: publicTera,
          lastSeenStage: stage,
        };
      }
    });
    return out;
  }

  /**
   * Exports newly observed or updated opponent mon intel for cross-battle Rival memory (`RunState.rivalIntel`).
   */
  public exportDelta(stage: number): Record<string, RevealedMonIntelSnapshot> | undefined {
    const out: Record<string, RevealedMonIntelSnapshot> = {};
    for (const [uid, rec] of this.records.entries()) {
      if (!rec.dirty || uid.startsWith('__illusion:')) continue;
      if (rec.moves.length === 0 && !rec.ability && rec.item === undefined && !rec.teraType) continue;
      out[uid] = {
        speciesId: rec.speciesId,
        moves: [...rec.moves],
        ability: rec.ability,
        item: rec.item,
        teraType: rec.teraType,
        lastSeenStage: stage,
      };
    }
    return Object.keys(out).length > 0 ? out : undefined;
  }
}
