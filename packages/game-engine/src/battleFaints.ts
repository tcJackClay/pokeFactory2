import { getMaxPartySize } from '@rogue/core';
import { count, shedinjaSource, validFaintedPlayers, validParty, type RogueMonInstance } from '@rogue/shared';

// Ordinary captures may have already replaced one teammate. Contest claims use
// their saved pre-replacement party. Both may include an evolution's Shedinja.
function matchesRoster(before: RogueMonInstance[], after: RogueMonInstance[], limit: number, caughtUid?: string) {
  if (!validParty(before) || !validParty(after)) return false;
  if (caughtUid && before.some(mon => mon.uid === caughtUid)) return false;
  const joined = caughtUid && after.some(mon => mon.uid === caughtUid && mon.currentHp > 0);
  const missing = before.filter(prior => !after.some(mon => mon.uid === prior.uid));
  if (missing.length && (missing.length !== 1 || !joined || after.length < limit)) return false;
  const sources = new Set<string>();
  for (const mon of after) {
    const prior = before.find(member => member.uid === mon.uid);
    if (prior) {
      // A fainted member cannot evolve in the post-battle party screen.
      if (!mon.currentHp && prior.speciesId !== mon.speciesId) return false;
      continue;
    }
    if (!mon.currentHp) return false;
    if (mon.uid === caughtUid) continue;
    if (mon.speciesId !== 'shedinja' || mon.maxHp !== 1 || mon.item) return false;
    // The full-party replacement may have removed the newly evolved Ninjask.
    const source = shedinjaSource(mon, before, after) ??
      (missing[0]?.speciesId === 'nincada' && mon.uid.startsWith(`shed_${missing[0].uid}_`) ? missing[0] : undefined);
    if (!source || sources.has(source.uid)) return false;
    sources.add(source.uid);
  }
  return true;
}

export function acceptsBattleFaints(
  before: RogueMonInstance[], after: RogueMonInstance[], reported: unknown,
  fainted: unknown, caughtUid?: string, partyLimit = getMaxPartySize(),
) {
  return fainted === undefined || (matchesRoster(before, after, partyLimit, caughtUid) &&
    validFaintedPlayers(before, after, reported, fainted));
}

/** Call before applying recovery, release or roster changes to the saved team. */
export function countBattleFaints(
  before: RogueMonInstance[], after: RogueMonInstance[], reported: unknown, caughtUid?: string,
  partyLimit = getMaxPartySize(),
): number {
  const startHp = new Map(before.map(mon => [mon.uid, mon.currentHp]));
  // Unreconciled payloads cannot claim exemptions for members previously down.
  const matched = matchesRoster(before, after, partyLimit, caughtUid);
  const visible = after.filter(mon => mon.currentHp <= 0 &&
    (!matched || (startHp.get(mon.uid) ?? 0) > 0)).length;
  // A turn-zero loss cannot contain a revival. Otherwise an initially fainted
  // member can be revived and knocked out during this very battle.
  if (matched && before.every(mon => mon.currentHp === 0)) return 0;
  const limit = Math.min(getMaxPartySize(), startHp.size);
  const observed = count(reported) ? Math.min(reported, limit) : 0;
  // The session also counts distinct KOs healed before the last snapshot.
  return Math.max(visible, observed);
}
