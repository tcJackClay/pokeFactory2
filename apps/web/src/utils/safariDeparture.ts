import { getNatureZh, getSpeciesZh } from '@rogue/assets/client';
import { getSafariNormalPoolLimit, SAFARI_LEGEND_POOL_LIMIT } from '@rogue/core';
import type { PlayerProfile, RogueMonInstance, RunState, SafariWildPoolEntry } from '@rogue/shared';

type Reserve = Pick<PlayerProfile, 'safariWildPool' | 'hubUpgrades'>;

function capacity(profile: Reserve, legendary: boolean) {
  return legendary ? SAFARI_LEGEND_POOL_LIMIT : getSafariNormalPoolLimit(profile.hubUpgrades);
}

// Mirror insertSafariEntry without ageing or sorting the player's actual reserve.
export function nextSafariDeparture(profile: Reserve | null | undefined, legendary: boolean) {
  if (!profile) return;
  const members = profile.safariWildPool?.filter(m => m.isLegendary === legendary);
  if (!members || members.length < capacity(profile, legendary)) return;
  const aged = (m: SafariWildPoolEntry) => m.priority > 0 ? m.priority - 1 : m.priority;
  return members.reduce((first, m) => aged(m) <= aged(first) ? m : first);
}

// Use the actual membership change, including multiple arrivals in one action.
// Capturing a member into the PC by itself is never an overflow.
export function safariDepartures(before: PlayerProfile, after: PlayerProfile) {
  if (before.id !== after.id || before.safariWildPool === after.safariWildPool) return [];
  const lost: SafariWildPoolEntry[] = [];
  for (const legendary of [false, true]) {
    const old = (before.safariWildPool ?? []).filter(m => m.isLegendary === legendary);
    const current = (after.safariWildPool ?? []).filter(m => m.isLegendary === legendary);
    if (current.length < capacity(after, legendary) || current.length < old.length) continue;
    const remaining = new Set(current.map(m => m.uid));
    lost.push(...old.filter(m => !remaining.has(m.uid)));
  }
  return lost;
}

export function returnsToSafari(run: RunState, member?: RogueMonInstance) {
  if (!run.usedRandomStarter || run.randomStarterArchivedToSafari || !member) return false;
  return run.initialStarterUid === undefined
    ? member.speciesId === run.initialStarterSpeciesId
    : !!run.initialStarterUid && member.uid === run.initialStarterUid;
}

export function describeDeparture(m: SafariWildPoolEntry, actual: boolean) {
  const area = m.isLegendary ? '传说洞窟' : '原野草坪';
  const mon = `${m.shiny ? '异色' : ''}${getSpeciesZh(m.speciesId, m.name)}（${getNatureZh(m.nature)}）`;
  const { hp, atk, def, spa, spd, spe } = m.ivs;
  const ivs = `个体值 HP/攻/防/特攻/特防/速 ${hp}/${atk}/${def}/${spa}/${spd}/${spe}`;
  return `${area}已满，${actual ? `${mon}已离开` : `新成员加入时，${mon}将离开`}。\n${ivs}`;
}
