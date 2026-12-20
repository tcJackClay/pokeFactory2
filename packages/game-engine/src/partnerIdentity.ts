import {
  textId, type PlayerProfile, type RogueMonInstance, type RunState, type SafariMonRecord,
} from '@rogue/shared';
import { getSpeciesLineageIds } from '@rogue/battle-adapter';

export const memberChanged = '搭档或队伍已变化，请重新读取进度后再选择。';

// Species-only saves and an inferred default keep their original fallback.
// A specific selection must still refer to exactly the PC record the player saw.
export function matchesPcSelection(
  profile: PlayerProfile, uid: string | undefined, selected: SafariMonRecord | undefined,
  speciesId?: string,
) {
  if (!uid || !profile.safariMons?.length) return true;
  return selected?.uid === uid && (!speciesId || selected.speciesId === speciesId) &&
    profile.safariMons.filter(m => m.uid === uid).length === 1;
}

export function distinctMembers(members: readonly { uid: string }[]) {
  return Array.isArray(members) && members.every(member => textId(member?.uid)) &&
    new Set(members.map(member => member.uid)).size === members.length;
}

// Never infer an absent starter's identity from its species. Evolution and
// held forms change species, but the run binding and individual traits stay.
export function validPartnerTransition(run: RunState, after: RogueMonInstance[], caught?: RogueMonInstance | null) {
  const uid = run.initialStarterUid;
  if (uid === undefined) return true;
  if (!textId(uid) || !distinctMembers(run.party) || !distinctMembers(after)) return false;
  if (caught && (!textId(caught.uid) || caught.uid === uid || run.party.some(m => m.uid === caught.uid))) return false;
  const current = after.find(m => m.uid === uid);
  if (!current) return true;
  const previous = run.party.find(m => m.uid === uid);
  return !!previous && previous.shiny === current.shiny && previous.nature === current.nature &&
    !!previous.ivs && !!current.ivs && Object.entries(previous.ivs)
      .every(([k, value]) => current.ivs[k as keyof typeof current.ivs] === value);
}

export function isInitialStarter(run: RunState, member: RogueMonInstance) {
  return run.initialStarterUid === undefined
    ? member.speciesId === run.initialStarterSpeciesId
    : textId(run.initialStarterUid) && member.uid === run.initialStarterUid;
}

export function checkAndMarkPartnerFainted(run: RunState, party: RunState['party'], faintedPlayerUids?: string[]) {
  if (run.stats.partnerFainted) return;
  if (run.initialStarterUid !== undefined) {
    const uid = run.initialStarterUid;
    if (faintedPlayerUids?.includes(uid) || party.some(m => m.uid === uid && m.currentHp <= 0)) {
      run.stats.partnerFainted = true;
    }
    return;
  }
  if (!run.initialStarterSpeciesId) return;
  const normalize = (id: string) => id.toLowerCase().replace(/[^a-z0-9]/g, '');
  const starterLineage = new Set(getSpeciesLineageIds(run.initialStarterSpeciesId).map(normalize));
  starterLineage.add(normalize(run.initialStarterSpeciesId));
  if (party.some(mon => mon.currentHp <= 0 && starterLineage.has(normalize(mon.speciesId)))) {
    run.stats.partnerFainted = true;
  }
}
