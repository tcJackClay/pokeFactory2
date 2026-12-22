import type { RogueMonInstance, StatBlock } from './battle.js';
import type {
  CatchingContestData, CatchingContestFieldState, ContestBattle, ContestScore, ReorderPartyRequest, RunState,
} from './run.js';

export const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
export const textId = (value: unknown): value is string => typeof value === 'string' && !!value.trim();
export const ids = (value: unknown): value is string[] => Array.isArray(value) && value.every(textId);
export const count = (value: unknown): value is number => Number.isSafeInteger(value) && Number(value) >= 0;
export const counts = (value: unknown) => record(value) && Object.entries(value).every(([key, n]) =>
  textId(key) && !['__proto__', 'prototype', 'constructor'].includes(key) && count(n));
export const charges = (value: unknown) => record(value) && Object.entries(value).every(([key, ready]) =>
  ['mega', 'zmove', 'dynamax', 'tera'].includes(key) && typeof ready === 'boolean');

function validStats(stats: StatBlock) {
  return !!stats && [stats.hp, stats.atk, stats.def, stats.spa, stats.spd, stats.spe].every(count);
}

export function validMon(mon: RogueMonInstance): boolean {
  return !!mon && [mon.uid, mon.speciesId, mon.name, mon.ability, mon.nature].every(textId) &&
    ids(mon.types) && !!mon.types.length && count(mon.level) && mon.level > 0 &&
    count(mon.currentHp) && count(mon.maxHp) && mon.maxHp > 0 && mon.currentHp <= mon.maxHp &&
    typeof mon.status === 'string' && typeof mon.item === 'string' && typeof mon.shiny === 'boolean' &&
    validStats(mon.ivs) && validStats(mon.evs) &&
    [mon.bst, mon.exp, mon.nextLevelExp, mon.dexNum].every(n => n == null || Number.isFinite(n)) &&
    [mon.pokeball, mon.pendingEvoSpeciesId, mon.teraType].every(id => id == null || typeof id === 'string') &&
    [mon.pendingEvoSpeciesIds, mon.pendingLearnMoves].every(list => list == null || ids(list)) &&
    (mon.uniqueMeta == null || (textId(mon.uniqueMeta.uniqueId) && textId(mon.uniqueMeta.rarity) &&
      ids(mon.uniqueMeta.exoticMoveIds) && [mon.uniqueMeta.titleZh, mon.uniqueMeta.exoticAbility]
        .every(s => s == null || typeof s === 'string'))) &&
    Array.isArray(mon.moves) && mon.moves.length > 0 && mon.moves.every(m => m && textId(m.id) && textId(m.name) &&
      textId(m.type) && textId(m.category) && count(m.pp) && count(m.maxPp) &&
      Number.isFinite(m.basePower) && (m.accuracy === true || Number.isFinite(m.accuracy)));
}

export function validParty(party: RogueMonInstance[], allowEmpty = false) {
  return Array.isArray(party) && (allowEmpty || party.length > 0) && party.every(validMon) &&
    new Set(party.map(m => m.uid)).size === party.length;
}

// Ignore consumed or obsolete locks in older saves, as the path selector does.
export function activeRoomId(run: RunState) {
  const id = run.activeNodeId;
  return id && !run.completedNodeIds.includes(id) && run.nodes.some(node => node.id === id) ? id : null;
}

export function matchesPartyOrder(run: RunState, expected: NonNullable<ReorderPartyRequest['expected']>) {
  return !!expected && run.id === expected.runId && run.stage === expected.stage &&
    activeRoomId(run) === expected.activeNodeId && ids(expected.partyUids) &&
    run.party.length === expected.partyUids.length &&
    run.party.every((member, index) => member.uid === expected.partyUids[index]);
}

// Keep presentation-only BST, lead order and reminder settings out of this
// comparison. Those can legitimately change between judging and collection.
export function contestBasis(run: RunState) {
  return {
    id: run.id, stage: run.stage,
    party: run.party.map(({ bst, suppressEvoPrompt, ...member }) => member)
      .sort((a, b) => a.uid < b.uid ? -1 : a.uid > b.uid ? 1 : 0),
    heals: run.bag.heals, heldItems: run.bag.heldItems ?? {}, charges: run.gimmickCharges ?? {},
    charms: run.activeCharms ?? [], curses: run.activeCurses ?? [], configLab: run.configLab ?? {},
  };
}

function validFaintList(value: unknown, reported: unknown): value is string[] {
  return count(reported) && ids(value) && value.length === reported && new Set(value).size === value.length;
}

/** The aggregate remains authoritative for scoring. A missing list is an older client. */
export function validFaintedPlayers(
  before: RogueMonInstance[], after: RogueMonInstance[], reported: unknown, fainted: unknown,
) {
  if (fainted === undefined) return true;
  if (!validFaintList(fainted, reported) || fainted.length > before.length) return false;
  const start = new Map(before.map(mon => [mon.uid, mon.currentHp]));
  if (fainted.some(uid => !start.has(uid))) return false;
  if (before.every(mon => mon.currentHp === 0) && fainted.length) return false;
  // A defeated member may have been revived or legally replaced before reporting.
  return after.every(mon => mon.currentHp !== 0 || !start.get(mon.uid) || fainted.includes(mon.uid));
}

export function validContestBattle(data: ContestBattle, outcome: ContestScore['outcome']) {
  if (!data || !validParty(data.party) || !count(data.faintedInBattle) ||
      (data.faintedPlayerUids !== undefined && !validFaintList(data.faintedPlayerUids, data.faintedInBattle)) ||
      !counts(data.heals) || (data.heldItems !== undefined && !counts(data.heldItems)) ||
      (data.gimmickCharges !== undefined && !charges(data.gimmickCharges))) return false;
  const choice = data.choice;
  if (outcome !== 'CAUGHT') return choice?.kind === 'none';
  if (choice?.kind === 'replace') return textId(choice.uid) && data.party.some(m => m.uid === choice.uid);
  return ['join', 'safari', 'restricted'].includes(choice?.kind);
}

// Evolution can append a Shedinja to an otherwise complete party. Its UID
// encodes the Nincada it came from. The server separately proves legality.
export function shedinjaSource(mon: RogueMonInstance, previous: RogueMonInstance[], party: RogueMonInstance[]) {
  if (mon.speciesId !== 'shedinja') return undefined;
  return previous.find(prior => prior.speciesId === 'nincada' && mon.uid.startsWith(`shed_${prior.uid}_`) &&
    party.some(member => member.uid === prior.uid && member.speciesId === 'ninjask' && member.currentHp > 0));
}

export function validContestRoster(previous: RogueMonInstance[], party: RogueMonInstance[]) {
  if (!previous.every(prior => party.some(member => member.uid === prior.uid))) return false;
  const sources = new Set<string>();
  for (const mon of party) {
    if (previous.some(prior => prior.uid === mon.uid)) continue;
    const source = shedinjaSource(mon, previous, party);
    if (!source || sources.has(source.uid)) return false;
    sources.add(source.uid);
  }
  return true;
}

export function validContestFieldState(fs: CatchingContestFieldState | undefined, data: CatchingContestData) {
  if (fs === undefined) return true;
  if (!fs || !count(fs.ballsRemaining) || !count(fs.berriesRemaining) ||
      !ids(fs.roamingCandidateIds) || !ids(fs.fledCandidateIds) || !ids(fs.berryCalmedIds) ||
      !counts(fs.alertByCandidateId)) return false;
  const known = new Set(data.candidates.map(c => c.id));
  return fs.roamingCandidateIds.every(id => known.has(id)) &&
    fs.fledCandidateIds.every(id => known.has(id)) &&
    fs.berryCalmedIds.every(id => known.has(id));
}

export function validContest(data: CatchingContestData, score: ContestScore | undefined, run: RunState, nodeId: string) {
  if (!data || !textId(data.themeType) || !count(data.targetScore) || data.contestBalls !== 3 ||
      (data.scoringStat !== undefined && !['hp', 'atk', 'def', 'spa', 'spd', 'spe'].includes(data.scoringStat)) ||
      (data.scoringStatZh !== undefined && typeof data.scoringStatZh !== 'string') ||
      !Array.isArray(data.candidates) || !data.candidates.length ||
      !data.candidates.every(c => c && textId(c.id) && validMon(c.mon) && ids(c.types) && count(c.bst) &&
        (c.hintTier === undefined || ['S', 'A', 'B', 'C'].includes(c.hintTier))) ||
      new Set(data.candidates.map(c => c.id)).size !== data.candidates.length) return false;
  if (score === undefined) return true;
  if (!score || !['CAUGHT', 'WIN', 'FLED'].includes(score.outcome) || !textId(score.monName) ||
      !count(score.totalScore) || score.targetScore !== data.targetScore || !count(score.rewardMoney) ||
      typeof score.wonPrize !== 'boolean' || (score.prizeItemNameZh != null && !textId(score.prizeItemNameZh)) ||
      (score.awardApplied !== undefined && score.awardApplied !== true)) return false;
  const candidate = data.candidates.find(c => c.mon.speciesId === score.speciesId);
  if (!candidate) return false;
  if (score.outcome === 'CAUGHT') {
    const caught = score.caughtMon;
    if (!caught || !validMon(caught) || caught.speciesId !== score.speciesId || caught.shiny !== candidate.mon.shiny ||
        caught.level !== candidate.mon.level || Object.entries(candidate.mon.ivs)
          .some(([key, value]) => caught.ivs[key as keyof StatBlock] !== value)) return false;
  } else if (score.caughtMon != null) return false;
  const p = score.pendingBattle;
  if (p === undefined) return true; // legacy score, or already applied after an extra life
  return !score.awardApplied && validContestBattle(p, score.outcome) && p.version === 1 &&
    p.runId === run.id && p.nodeId === nodeId && textId(p.basis) && candidate.id === p.candidateId &&
    (!score.caughtMon || score.caughtMon.uid === candidate.mon.uid) &&
    validContestRoster(run.party, p.party) &&
    validFaintedPlayers(run.party, p.party, p.faintedInBattle, p.faintedPlayerUids);
}
