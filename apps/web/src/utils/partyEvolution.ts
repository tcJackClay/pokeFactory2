import { getItemEvolutionsForMon, getMonPendingEvoIds } from '@rogue/battle-adapter/battle';
import { DUAL_EVO_TO_HELD_ITEM_ID, getEvoItemMeta } from '@rogue/core';
import type { RogueMonInstance, RunState } from '@rogue/shared';

export interface ReadyEvoItemOption {
  targetSpeciesId: string;
  itemId: string;
  itemNameZh: string;
  stockQty: number;
  usable: boolean;
}

export interface PartyReadyEvoEntry {
  mon: RogueMonInstance;
  levelTargets: string[];
  itemOptions: ReadyEvoItemOption[];
}

export function getPartyReadyEvoEntries(
  run: RunState,
  includeSuppressed = true
): PartyReadyEvoEntry[] {
  if (run.activeCurses?.includes('curse_everstone')) return [];
  const entries: PartyReadyEvoEntry[] = [];
  const evoStoneStock = run.bag.evoItems?.['evo-stone'] ?? 0;

  const isPatch = Boolean(run.patchMode);
  for (const mon of run.party) {
    if (mon.currentHp <= 0) continue;
    if (!includeSuppressed && mon.suppressEvoPrompt) continue;
    const levelTargets = getMonPendingEvoIds(mon, isPatch);
    const equippedNorm = mon.item ? mon.item.toLowerCase().replace(/[^a-z0-9]/g, '') : '';
    const rawItemPairs = getItemEvolutionsForMon(mon.speciesId, isPatch);
    const itemOptions: ReadyEvoItemOption[] = [];
    for (const pair of rawItemPairs) {
      const exactStock = run.bag.evoItems?.[pair.itemId] ?? 0;
      const dualHeldId = DUAL_EVO_TO_HELD_ITEM_ID[pair.itemId];
      const dualHeldStock = dualHeldId ? (run.bag.heldItems?.[dualHeldId] ?? 0) : 0;
      const dualEquipped = Boolean(dualHeldId && equippedNorm === dualHeldId);
      const totalStock = exactStock + dualHeldStock + (dualEquipped ? 1 : 0);
      const usable = totalStock > 0 || evoStoneStock > 0;
      if (!usable) continue;
      const meta = getEvoItemMeta(pair.itemId);
      itemOptions.push({
        targetSpeciesId: pair.targetSpeciesId,
        itemId: totalStock > 0 ? pair.itemId : 'evo-stone',
        itemNameZh: totalStock > 0 ? (meta?.nameZh ?? pair.itemId) : '通用进化石',
        stockQty: totalStock > 0 ? totalStock : evoStoneStock,
        usable: true,
      });
    }
    if (levelTargets.length > 0 || itemOptions.length > 0) {
      entries.push({ mon, levelTargets, itemOptions });
    }
  }
  return entries;
}
