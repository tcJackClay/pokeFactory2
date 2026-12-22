import { DUAL_EVO_TO_HELD_ITEM_ID, getHeldItemMeta, isPermanentRareHeldItem } from '@rogue/core';
import { record, type PlayerProfile, type RogueMonInstance, type RunState, type SafariMonRecord } from '@rogue/shared';

type Stock = Pick<RunState['bag'], 'heldItems' | 'evoItems'>;

// Snapshot the reviewed item and both stock tables before submission. Never
// infer the destination or expected quantity from the reply being checked.
function returnedStock(before: Stock | undefined, item: string | undefined, hub: boolean) {
  const counts = { heldItems: { ...before?.heldItems }, evoItems: { ...before?.evoItems } };
  const meta = getHeldItemMeta(item);
  const normalized = meta?.id ?? item?.toLowerCase().replace(/[^a-z0-9]/g, '');
  const dual = !hub && !meta &&
    Object.entries(DUAL_EVO_TO_HELD_ITEM_ID).find(([, id]) => id === normalized);
  const key = dual ? dual[0] : normalized;
  if (key) {
    const table = dual ? counts.evoItems : counts.heldItems;
    if (hub && !dual && isPermanentRareHeldItem(key)) {
      table[key] = 1;
    } else {
      const next = (table[key] ?? 0) + 1;
      table[key] = hub ? Math.min(99, next) : next;
    }
  }
  return {
    returnedItem: hub ? item ?? null : key || null,
    matches(after?: Stock) {
      if (after !== undefined && !record(after)) return false;
      return (['heldItems', 'evoItems'] as const).every(kind => {
        const expected = counts[kind];
        const actual = after?.[kind];
        if (actual !== undefined && !record(actual)) return false;
        // Legacy empty tables and missing zero-count keys are equivalent.
        return [...new Set([...Object.keys(expected), ...Object.keys(actual ?? {})])].every(id => {
          const value = actual && Object.hasOwn(actual, id) ? actual[id] : 0;
          return Number.isSafeInteger(value) && value >= 0 && value === (expected[id] ?? 0);
        });
      });
    },
  };
}

// The receipt proves whether an action committed. Only show a direct success
// when the result agrees with the actual members and balance the user reviewed.
export function checkPcRelease(profile: PlayerProfile, remove: readonly string[], refund: number, single?: SafariMonRecord) {
  const ids = new Set(remove);
  const retained = profile.safariMons?.filter(mon => !ids.has(mon.uid)).map(mon => mon.uid) ?? [];
  const money = profile.money + refund;
  const stock = returnedStock(profile.hubBag, single?.item, true);
  return (data: Record<string, unknown>) => {
    const next = data.profile as PlayerProfile | undefined;
    return !!next && next.money === money && next.safariMons?.length === retained.length &&
      next.safariMons.every((mon, index) => mon.uid === retained[index]) &&
      stock.matches(next.hubBag) && (!single || data.returnedItem === stock.returnedItem);
  };
}

export function checkPartyRelease(run: RunState, target: RogueMonInstance) {
  const retained = new Set(run.party.filter(m => m.uid !== target.uid).map(m => m.uid));
  const money = run.money;
  const stock = returnedStock(run.bag, target.item, false);
  return (data: Record<string, unknown>) => {
    const next = data.run as RunState | undefined;
    if (!next || next.money !== money || next.initialStarterUid !== run.initialStarterUid ||
        next.party.length !== retained.size || new Set(next.party.map(m => m.uid)).size !== retained.size ||
        next.party.some(m => !retained.has(m.uid))) return false;
    return data.returnedItem === stock.returnedItem && stock.matches(next.bag);
  };
}
