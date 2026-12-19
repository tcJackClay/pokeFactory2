import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { getMaxPartySize } from '@rogue/core';
import { createShedinjaClone, isReachableLevelEvolution } from '@rogue/battle-adapter';
import {
  contestBasis, shedinjaSource, validContestBattle, validContestRoster, validFaintedPlayers,
  type ContestBattle, type ContestCheckpoint, type ContestScore, type CompleteNodeRequest,
  type RogueMonInstance, type RunBag, type RunState,
} from '@rogue/shared';

export const contestConflict = '捕捉大赛成绩已保存，请先领取奖励，再调整参赛队伍。';
export const contestChanged = '参赛记录已变化，请重新读取进度。';
export const alreadyCollected = '奖励已结算，请重新读取进度后继续前进。';

export function hasReservedBattle(run: RunState) {
  return !!(run.activeNodeId && run.catchingContestByNode?.[run.activeNodeId]?.settledResult?.pendingBattle);
}

export function basisDigest(run: RunState): string {
  // Compare the participating resources, never the profile or unrelated rewards.
  return createHash('sha256').update(JSON.stringify(contestBasis(run))).digest('hex');
}

// Old pages send an entire team and bag at collection time. A previously
// accepted reorder or reminder change must not be undone by that stale copy.
export function legacyBasis(run: RunState) {
  return createHash('sha256').update(JSON.stringify({
    base: contestBasis(run), bag: run.bag, order: run.party.map(m => [m.uid, m.suppressEvoPrompt]),
  })).digest('hex');
}

function eligibleMember(previous: RogueMonInstance, mon: RogueMonInstance, run: RunState) {
  if (previous.shiny !== mon.shiny || previous.nature !== mon.nature ||
      !isDeepStrictEqual(previous.ivs, mon.ivs) || !isDeepStrictEqual(previous.uniqueMeta, mon.uniqueMeta) ||
      previous.pokeball !== mon.pokeball || !isDeepStrictEqual(previous.evs, mon.evs) ||
      mon.level < previous.level || mon.level > 100 || mon.moves.length > 4 ||
      mon.moves.some(m => m.pp > m.maxPp) ||
      previous.moves.some((move, i) => mon.moves[i]?.id !== move.id || mon.moves[i].maxPp !== move.maxPp)) return false;
  if (previous.speciesId === mon.speciesId) {
    return previous.ability === mon.ability && previous.name === mon.name &&
      isDeepStrictEqual(previous.types, mon.types) && (mon.level !== previous.level || mon.moves.length === previous.moves.length);
  }
  return mon.currentHp > 0 && (!run.activeCurses?.includes('curse_everstone') &&
    isReachableLevelEvolution(previous.speciesId, mon.speciesId, mon.level,
      { ...previous, level: mon.level, moves: mon.moves }, 2));
}

function legalEvolutionClone(run: RunState, party: RogueMonInstance[], mon: RogueMonInstance) {
  const source = shedinjaSource(mon, run.party, party);
  if (!source) return false;
  const evolved = party.find(m => m.uid === source.uid)!;
  const parent = { ...source, level: evolved.level, exp: evolved.exp, nextLevelExp: evolved.nextLevelExp,
    moves: evolved.moves.slice(0, mon.moves.length) };
  const clone = createShedinjaClone(parent);
  // The suffix is clock-generated on the originating client. No inventory,
  // additional stats or new moves can be attached to the clone.
  return !!clone && mon.moves.length >= source.moves.length &&
    isDeepStrictEqual(JSON.parse(JSON.stringify({ ...clone, uid: mon.uid })), mon);
}

function validHeldItems(run: RunState, party: RogueMonInstance[], candidateItem?: string) {
  const normalize = (item?: string) => (item ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
  let stealable = normalize(candidateItem);
  for (const member of party) {
    const before = normalize(run.party.find(m => m.uid === member.uid)?.item);
    const after = normalize(member.item);
    if (before === after || (!after && before.endsWith('berry'))) continue;
    if (!before && after && after === stealable && member.currentHp > 0) stealable = '';
    else return false;
  }
  return true;
}

// The only post-battle stock increases before a replacement are the adapter's
// Pickup rewards. A surviving empty-handed Pickup user can find one item.
function validInventory(run: RunState, battle: ContestBattle, outcome: ContestScore['outcome']) {
  const eligible = outcome === 'FLED' ? [] : battle.party.filter(mon =>
    mon.currentHp > 0 && !mon.item && run.party.some(prior =>
      prior.uid === mon.uid && prior.ability.toLowerCase().replace(/[^a-z]/g, '') === 'pickup'));
  const levels = eligible.map(mon => mon.level).sort((a, b) => b - a);
  const requirements: Record<string, number> = {
    potion: 1, 'super-potion': 10, 'hyper-potion': 25, 'full-restore': 40, 'rare-candy': 45,
  };
  const rewards: number[] = [];
  for (const [bagKey, items] of [['heals', battle.heals], ['heldItems', battle.heldItems ?? {}]] as const) {
    const prior: Record<string, number> = run.bag[bagKey] ?? {};
    for (const [id, quantity] of Object.entries(items)) {
      const increase = quantity - (prior[id] ?? 0);
      if (increase <= 0) continue;
      const level = bagKey === 'heals' ? requirements[id] : id === 'leftovers' ? 55 : undefined;
      if (!Number.isInteger(level) || increase > levels.length - rewards.length) return false;
      for (let i = 0; i < increase; i++) rewards.push(level!);
    }
  }
  return rewards.sort((a, b) => b - a).every((level, i) => levels[i] >= level);
}

function validChoice(run: RunState, battle: ContestBattle, score: ContestScore) {
  if (score.outcome !== 'CAUGHT') return battle.choice.kind === 'none';
  const caught = score.caughtMon;
  if (!caught || battle.party.some(mon => mon.uid === caught.uid)) return false;
  const { party, choice } = battle;
  const living = party.filter(mon => mon.currentHp > 0);
  if (run.activeCurses?.includes('curse_species_clause') && living.some(mon => mon.speciesId === caught.speciesId)) {
    return choice.kind === 'restricted';
  }
  const occupied = run.configLab?.releaseOnFaint || run.activeCurses?.includes('curse_release_fainted')
    ? living : party;
  if (occupied.length < getMaxPartySize(run.activeCurses)) return choice.kind === 'join';
  return choice.kind === 'safari' || (choice.kind === 'replace' && occupied.some(m => m.uid === choice.uid));
}

export function reserveContestBattle(run: RunState, nodeId: string, candidateId: string,
  score: ContestScore, battle: ContestBattle, expected: unknown): ContestCheckpoint | null {
  if (!isDeepStrictEqual(expected, contestBasis(run)) || !validContestBattle(battle, score.outcome) ||
      !validContestRoster(run.party, battle.party) || battle.faintedInBattle > run.party.length ||
      !validFaintedPlayers(run.party, battle.party, battle.faintedInBattle, battle.faintedPlayerUids)) return null;
  const release = run.configLab?.releaseOnFaint || run.activeCurses?.includes('curse_release_fainted');
  const candidate = run.catchingContestByNode?.[nodeId]?.data.candidates.find(c => c.id === candidateId);
  if (!candidate || candidate.mon.speciesId !== score.speciesId ||
      (battle.party.length > run.party.length &&
        battle.party.filter(m => !release || m.currentHp > 0).length > getMaxPartySize(run.activeCurses)) ||
      !battle.party.every(mon => {
        const prior = run.party.find(m => m.uid === mon.uid);
        return prior ? eligibleMember(prior, mon, run) : legalEvolutionClone(run, battle.party, mon);
      }) || !validHeldItems(run, battle.party, candidate.mon.item) ||
      !validChoice(run, battle, score) || !validInventory(run, battle, score.outcome)) return null;
  return {
    version: 1, runId: run.id, nodeId, candidateId, basis: basisDigest(run),
    party: battle.party, choice: battle.choice, heals: battle.heals, heldItems: battle.heldItems,
    faintedInBattle: battle.faintedInBattle, gimmickCharges: battle.gimmickCharges,
    ...(battle.faintedPlayerUids === undefined ? {} : { faintedPlayerUids: [...battle.faintedPlayerUids] }),
  };
}

export function contestClaimError(run: RunState, body: CompleteNodeRequest, score?: ContestScore): string | undefined {
  if (body.contestRunId !== undefined && body.contestRunId !== run.id) return contestChanged;
  if (body.contestAction !== undefined && (body.contestRunId !== run.id ||
      !['claim', 'continue', 'legacy'].includes(body.contestAction))) return contestChanged;
  if (score?.awardApplied) {
    if (body.contestAction !== 'continue' || body.contestRunId !== run.id) return alreadyCollected;
  } else if (body.contestAction === 'continue') return contestChanged;
  if (body.contestAction && !score) return contestChanged;
  if (body.contestAction === 'claim' && !score?.pendingBattle) return contestChanged;
  if (body.contestAction === 'legacy' && score?.pendingBattle) return contestChanged;
  if (score?.pendingBattle && score.pendingBattle.basis !== basisDigest(run)) return contestChanged;
  if (score && body.outcome !== score.outcome) return contestChanged;
  return undefined;
}

export function applyContestReservation(run: RunState, checkpoint: ContestCheckpoint,
  caught: RogueMonInstance | null, returnItem: (bag: RunBag, item?: string) => unknown) {
  const bag: RunBag = {
    ...run.bag, balls: { ...run.bag.balls }, heals: { ...checkpoint.heals },
    heldItems: checkpoint.heldItems ? { ...checkpoint.heldItems } : undefined,
    evoItems: run.bag.evoItems ? { ...run.bag.evoItems } : undefined,
  };
  const { choice } = checkpoint;
  const order = run.party.map(m => m.uid);
  const party = checkpoint.party.map(member => {
    const current = run.party.find(m => m.uid === member.uid);
    if (!current) order.push(member.uid); // validated evolution clone
    if (caught && choice.kind === 'replace' && member.uid === choice.uid) {
      if (member.item) returnItem(bag, member.item);
      order[order.indexOf(choice.uid)] = caught.uid;
      return structuredClone(caught);
    }
    return { ...member, suppressEvoPrompt: current ? current.suppressEvoPrompt : member.suppressEvoPrompt };
  });
  if (caught && choice.kind === 'join') party.push(structuredClone(caught));
  // Keep the committed order for the existing species/release rules. Map
  // survivors back to the player's latest lead order only after those rules.
  const reorder = (members: RogueMonInstance[]) => {
    const rank = (m: RogueMonInstance) => {
      const i = order.indexOf(m.uid);
      return i < 0 ? order.length : i;
    };
    return [...members].sort((a, b) => rank(a) - rank(b));
  };
  return { bag, party, reorder };
}
