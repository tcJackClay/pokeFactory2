import { getSelectableNodeIds } from '@rogue/core';
import {
  BATTLE_FORMATS, ROOM_TYPES, activeRoomId, charges, count, counts, ids, matchesPartyOrder, record,
  textId, validContest, validContestFieldState, validMon, validParty, type ReorderPartyRequest,
  type AchievementUnlockNotice, type AdventureNode, type EnterNodeResponse, type FallenMonRecord, type PlayerProfile,
  type RogueMonInstance, type RunState, type VictoryLapDefeatedRecord,
} from '@rogue/shared';
import {
  validChoices, validRoom, validScout, validRentalOrder, validQuizSession, validShopHistory,
} from './roomValidation';
export { validQuizSession, validRentalOrder };
import { progressUi } from '../data/uiStrings';

const CHECKPOINT_TIMEOUT = 12_000;
type Request = (url: string, init: RequestInit) => Promise<Response>;
export type RoomStep = 'honey-tree-bait' | 'catching-contest-submit' | 'catching-contest-throw' | 'victory-lap' |
  'victory-lap/report' | 'battle-sim-start' | 'sign-buy-intel' | 'shop-buy' | 'boss-prep-heal' |
  'reststop-randoman-trade' | 'reorder-party';
export type RoomResult = { run: RunState; profile?: PlayerProfile };
export type SaveRoomStep = <T extends RoomResult>(
  action: RoomStep, body: unknown, accept?: (value: T) => boolean,
) => Promise<T>;

// Only an explicit rejection lets the caller keep offering the current action.
// A timeout or unreadable success can follow a committed write.
export class CheckpointRejected extends Error {}

// Metadata belongs to the parsed response, never to a saved profile or run.
const stamps = new WeakMap<object, { key: string | null; revision: string | null }>();
export const checkpointStamp = (value: unknown) => value && typeof value === 'object' ? stamps.get(value) : undefined;

export async function requestCheckpoint<T>(
  request: Request, url: string, owner: AbortSignal, body?: unknown, timeout = CHECKPOINT_TIMEOUT,
): Promise<T> {
  owner.throwIfAborted();
  const controller = new AbortController();
  const stop = () => controller.abort(owner.reason);
  owner.addEventListener('abort', stop, { once: true });
  const timer = setTimeout(() => controller.abort(new Error(progressUi.timeout)), timeout);
  const { signal } = controller;
  const read = async () => {
    const response = await request(url, body === undefined
      ? { signal, cache: 'no-store' }
      : { signal, method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const data = await response.json();
    signal.throwIfAborted();
    const key = response.headers?.get?.('x-action-id') ?? null;
    const revision = response.headers?.get?.('x-action-revision') ?? null;
    const rejected = data?.code === 'ACTION_REJECTED' && data?.outcome === 'REJECTED' &&
      !!key && !!revision && response.status >= 400 && response.status < 500;
    const legacy = !key && !data?.outcome && (!data?.code || data.code === 'ACTION_LOCAL') &&
      [400, 409, 422].includes(response.status);
    if ((rejected || legacy) && typeof data?.error === 'string') {
      throw new CheckpointRejected(data.error || progressUi.rejected);
    }
    if (response.status !== 200 || !data || typeof data !== 'object') throw new Error(progressUi.readFailed);
    stamps.set(data, { key, revision });
    return data as T;
  };
  // The timeout covers response.json() as well as waiting for the headers.
  let interrupted: () => void;
  const aborted = new Promise<never>((_, reject) => {
    interrupted = () => reject(signal.reason);
    signal.addEventListener('abort', interrupted, { once: true });
  });
  try {
    return await Promise.race([read(), aborted]);
  } finally {
    clearTimeout(timer);
    owner.removeEventListener('abort', stop);
    signal.removeEventListener('abort', interrupted!);
  }
}

const texts = (...values: unknown[]) => values.every(value => value == null || typeof value === 'string');
const flags = (...values: unknown[]) => values.every(value => value == null || typeof value === 'boolean');
const optionalCounts = (...values: unknown[]) => values.every(value => value == null || count(value));

function validNode(node: AdventureNode) {
  return !!node && textId(node.id) && Number.isInteger(node.depth) && Number.isInteger(node.lane) &&
    ROOM_TYPES.includes(node.roomType) && ids(node.nextIds) && typeof node.visited === 'boolean' &&
    texts(node.routeTypeHint, node.subType) && (node.gridY == null || Number.isInteger(node.gridY));
}

function validHistory(list: VictoryLapDefeatedRecord[]) {
  return Array.isArray(list) && list.every(o => o && count(o.matchNumber) && ids(o.partySpeciesIds) &&
    textId(o.nickname) && texts(o.championId, o.equippedCardId, o.sourceDifficulty) && flags(o.isSelfMirror));
}

function validSummary(run: RunState) {
  const summary = run.settlement;
  const score = summary?.scoreBreakdown;
  const contract = score?.contractStatus;
  const lap = run.victoryLap?.settlement;
  return (summary == null || (typeof summary.isVictory === 'boolean' &&
      [summary.hubMoneyAwarded, summary.buildingSuppliesAwarded, summary.score, summary.roomsCleared,
        summary.badges, summary.battlesWon, summary.difficultyRate].every(Number.isFinite) &&
      optionalCounts(summary.safariBallsAwarded, summary.berryRoundsMatured, summary.berriesMatured))) &&
    (score == null || ([score.baseTotal, score.totalMult, score.difficultyMult, score.additivePoolMult,
        score.finalScore].every(Number.isFinite) && textId(score.difficultyLabelZh) &&
      Array.isArray(score.baseItems) && score.baseItems.every(row => row && textId(row.labelZh) &&
        Number.isFinite(row.points) && texts(row.detailZh)) &&
      Array.isArray(score.additiveModifiers) && score.additiveModifiers.every(row => row &&
        textId(row.labelZh) && Number.isFinite(row.deltaPct)) &&
      (contract == null || (typeof contract.hasContract === 'boolean' && typeof contract.intact === 'boolean' &&
        typeof contract.labelZh === 'string' && typeof contract.statusZh === 'string' && Number.isFinite(contract.bonusPct))))) &&
    (lap == null || ([lap.totalWins, lap.hubMoneyAwarded, lap.previousBestStreak, lap.buildingSuppliesAwarded,
        lap.milestoneSuppliesAwarded].every(count) && Array.isArray(lap.newlyClaimedMilestones) &&
      lap.newlyClaimedMilestones.every(count) && validHistory(lap.defeatedOpponents))) &&
    (run.partySnapshots == null || (Array.isArray(run.partySnapshots) && run.partySnapshots.every(snap =>
      snap && ids(snap.speciesIds) && count(snap.stage) && textId(snap.labelZh))));
}

function validLap(lap: NonNullable<RunState['victoryLap']>) {
  const opp = lap.currentOpponent;
  return !!opp && count(lap.streak) && count(lap.cycle) && textId(opp.nickname) && count(opp.matchNumber) &&
    Number.isFinite(opp.score) && validParty(opp.enemyTeam) && ids(opp.partySpeciesIds) &&
    optionalCounts(opp.bestStreak) && texts(opp.trainerSprite, opp.equippedCardId, opp.equippedTitleId,
      opp.equippedFrameId, lap.milestoneNotice, lap.cycleResetNotice) &&
    (lap.defeatedHistory == null || validHistory(lap.defeatedHistory)) &&
    [opp.equippedBadgeIds, opp.enabledGimmicks].every(list => list == null || ids(list)) &&
    (opp.partyShinyFlags == null || (Array.isArray(opp.partyShinyFlags) &&
      opp.partyShinyFlags.every(flag => typeof flag === 'boolean')));
}

function validLockedRoom(run: RunState, node: AdventureNode) {
  const key = node.id;
  if (node.roomType === 'RESTSTOP') return validShopHistory(run, key);
  if (node.roomType === 'ROUTE' || node.roomType === 'TEAM_HIDEOUT') {
    const p = run.routeProgressByNode?.[key];
    return p === undefined || (record(p) && [p.claimedItemIds, p.claimedEventIds, p.clearedTrainerIds,
      p.discoveredWildIds, p.consumedSpotIds].every(list => list == null || ids(list)) &&
      optionalCounts(p.deckCursor) && (p.wildRepeatCounts == null || counts(p.wildRepeatCounts)));
  }
  if (node.roomType === 'CATCHING_CONTEST') {
    const c = run.catchingContestByNode?.[key];
    return c === undefined || (!!c && validContest(c.data, c.settledResult, run, key) &&
      validContestFieldState(c.fieldState, c.data));
  }
  if (node.roomType === 'BATTLE_SIM') {
    const s = run.battleSimStateByNode?.[key];
    return s === undefined || (!!s && validRentalOrder(s.rentalParty, s.rentalParty) && validParty(s.enemyTeam) &&
      textId(s.enemyName) && textId(s.itemPrizeId) && textId(s.itemPrizeNameZh) && texts(s.trainerSprite, s.lockedTargetMonUid) &&
      (s.lockedWager == null || ['money', 'held_item', 'iv_boost'].includes(s.lockedWager)));
  }
  if (node.roomType === 'HONEY_TREE') {
    const t = run.honeyTreeEncounterByNode?.[key];
    return t === undefined || (!!t && validMon(t.mon) && ids(t.baitTypes) && typeof t.usedPaidBait === 'boolean');
  }
  if (node.roomType === 'GAMESHOW') {
    const session = run.gameshowSessionByNode?.[key];
    return session === undefined || (!!session && validQuizSession({ ...session, currentPrizeZh: '' }, 3));
  }
  if (node.roomType === 'LAB') {
    const lab = run.labOffersByNode?.[key];
    return lab === undefined || (!!lab && Array.isArray(lab.offers) && lab.offers.every(validMon) && typeof lab.hasFallen === 'boolean');
  }
  return true;
}

function validFallen(list?: FallenMonRecord[]) {
  return list == null || (Array.isArray(list) && list.every(m => m && textId(m.speciesId) &&
    textId(m.name) && count(m.level) && count(m.stage) && texts(m.heldItemReturned)));
}

export function validResultDetails(data: {
  newlyUnlocked?: AchievementUnlockNotice[]; releasedMons?: FallenMonRecord[];
  battleSimSummaryZh?: string; gameshowSummaryZh?: string; extraLifeTriggered?: boolean; profile: PlayerProfile;
}) {
  const notices = data.newlyUnlocked;
  const pool = data.profile?.safariWildPool;
  return texts(data.battleSimSummaryZh, data.gameshowSummaryZh) && flags(data.extraLifeTriggered) && validFallen(data.releasedMons) &&
    (notices == null || (Array.isArray(notices) && notices.every(n => n && textId(n.questId) && textId(n.nameZh) &&
      typeof n.descriptionZh === 'string' && count(n.rewardMoney) && count(n.rewardSupplies)))) &&
    (pool == null || (Array.isArray(pool) && pool.every(m => m && textId(m.uid) && textId(m.speciesId) &&
      typeof m.shiny === 'boolean' && m.ivs && [m.ivs.hp, m.ivs.atk, m.ivs.def, m.ivs.spa, m.ivs.spd, m.ivs.spe].every(count))));
}

export function validRun(run: RunState | undefined, profileId: string, runId?: string): run is RunState {
  if (!run || !textId(run.id) || run.profileId !== profileId || (runId && run.id !== runId) ||
      !['ACTIVE', 'VICTORY', 'DEFEAT'].includes(run.status) || !count(run.stage) || !count(run.badges) ||
      !count(run.money) || !count(run.levelCap) || !BATTLE_FORMATS.includes(run.battleFormat) ||
      !validParty(run.party, run.status !== 'ACTIVE') || !counts(run.bag?.balls) || !counts(run.bag?.heals) ||
      [run.bag.heldItems, run.bag.evoItems, run.bag.tms, run.bag.trs].some(v => v != null && !counts(v)) ||
      !Array.isArray(run.nodes) || !run.nodes.every(validNode) || !ids(run.completedNodeIds) ||
      !texts(run.activeNodeId, run.currentNodeId)) return false;
  const nodes = new Set(run.nodes.map(n => n.id));
  if (nodes.size !== run.nodes.length || run.nodes.some(n => n.nextIds.some(id => !nodes.has(id)))) return false;
  const stats = run.stats;
  if (!stats || ![stats.battlesWon, stats.monsCaught, stats.faintedCount, stats.shinyCaught, stats.legendsCaught].every(count) ||
      !optionalCounts(stats.roomsCleared, stats.totalMoneySpent, stats.maxPartySizeReached, stats.maxMonBstUsed) ||
      (stats.rainbowBrokenTypes != null && !ids(stats.rainbowBrokenTypes)) || !validFallen(run.fallenMons)) return false;
  // A prior room or a half-cleared victory lap must never outrank a saved ending.
  if (run.status !== 'ACTIVE') return validSummary(run);
  if ([run.activeCharms, run.activeCurses, run.enabledGimmicks, run.equippedBadgeIds, run.honeyBaitAttractedNodes,
      run.honeyTreeBaitTypes, run.daycarePhoneUsedNodes, run.randomanUsedNodes, run.courierUsedNodes].some(list => list != null && !ids(list)) ||
      !flags(run.healingFlaskEnabled, run.enemyGimmicksEnabled, run.victoryLap?.active) ||
      !optionalCounts(run.flaskCharges, run.flaskMaxCharges) || (run.gimmickCharges != null && !charges(run.gimmickCharges)) ||
      (run.configLab != null && (!record(run.configLab) || !flags(run.configLab.expAll, run.configLab.overLevel,
        run.configLab.releaseOnFaint, run.configLab.evGain, run.configLab.bagWipe)))) return false;
  if (run.victoryLap?.active) return validLap(run.victoryLap);
  if (!texts(run.evilTeamNameZh) || [run.shopBoughtRareByNode, run.routeProgressByNode,
       run.battleSimStateByNode, run.catchingContestByNode, run.honeyTreeEncounterByNode,
       run.gameshowSessionByNode, run.labOffersByNode, run.signIntelBought].some(map => map != null && !record(map)) ||
      (run.signIntelBought && !Object.values(run.signIntelBought).every(validScout))) return false;
  const locked = run.nodes.find(n => n.id === run.activeNodeId && !run.completedNodeIds.includes(n.id));
  return !locked || validLockedRoom(run, locked);
}

export function readRunCheckpoint(value: unknown, profileId: string) {
  const { run, selectableNodeIds: choices } =
    (value ?? {}) as { run?: RunState | null; selectableNodeIds?: unknown };
  if (!ids(choices) || new Set(choices).size !== choices.length) throw new Error(progressUi.invalid);
  if (run === null && !choices.length) return { run, selectableNodeIds: choices, resume: null };
  if (!run || !validRun(run, profileId)) throw new Error(progressUi.invalid);
  // Ended runs may deliberately retain an activeNodeId. Never enter it again.
  if (run.status !== 'ACTIVE' || run.victoryLap?.active) {
    return { run, selectableNodeIds: [], resume: null };
  }
  if (!validChoices(run, choices)) throw new Error(progressUi.invalid);
  const locked = run.nodes.find(n => n.id === run.activeNodeId && choices.includes(n.id));
  return { run, selectableNodeIds: choices, resume: locked && locked.roomType !== 'PASS' ? locked : null };
}

// An encounter can be entered without an updatedRun payload. Its server-side
// room lock still applies until the player confirms the result.
export function quickLeadChange(run: RunState, fromIndex: number, roomId?: string) {
  const expected = {
    runId: run.id, stage: run.stage, activeNodeId: roomId ?? activeRoomId(run),
    partyUids: run.party.map(member => member.uid),
  };
  const request: ReorderPartyRequest = { fromIndex, toIndex: 0, expected };
  const partyUids = [...expected.partyUids];
  [partyUids[0], partyUids[fromIndex]] = [partyUids[fromIndex], partyUids[0]];
  const id = expected.activeNodeId;
  const score = id ? run.catchingContestByNode?.[id]?.settledResult : undefined;
  const accept = ({ ok, run: next }: RoomResult & { ok?: boolean }) =>
    ok === true && next.status === 'ACTIVE' && !next.victoryLap?.active &&
    next.profileId === run.profileId && (next.currentNodeId ?? null) === (run.currentNodeId ?? null) &&
    matchesPartyOrder(next, { ...expected, partyUids }) &&
    (!id || !score || JSON.stringify(next.catchingContestByNode?.[id]?.settledResult) === JSON.stringify(score));
  return { request, accept };
}

export function validEntry(data: EnterNodeResponse, run: RunState, node: AdventureNode) {
  const active = data?.updatedRun ?? run;
  if (data?.node?.id !== node.id || data.roomType !== node.roomType || !validNode(data.node) ||
      !getSelectableNodeIds(run).includes(node.id) ||
      data.node.roomType !== node.roomType || !run.nodes.some(n => n.id === node.id && n.roomType === node.roomType) ||
      (data.updatedRun !== undefined && (!validRun(data.updatedRun, run.profileId, run.id) ||
        !active.nodes.some(n => n.id === node.id && n.roomType === node.roomType))) ||
      active.status !== 'ACTIVE' || active.stage !== run.stage) return false;
  if (node.roomType !== 'PASS' && (data.passCompleted || active.completedNodeIds.includes(node.id) ||
      (data.updatedRun && data.updatedRun.activeNodeId !== node.id))) return false;
  // Re-entry may reveal newly saved progress from another tab, never erase it.
  const prior = run.catchingContestByNode?.[node.id]?.settledResult;
  if (node.roomType === 'CATCHING_CONTEST' && prior) {
    const next = data.catchingContestSettled;
    if (!next || prior.speciesId !== next.speciesId || prior.outcome !== next.outcome ||
        prior.rewardMoney !== next.rewardMoney || prior.totalScore !== next.totalScore ||
        (prior.awardApplied && !next.awardApplied) ||
        (prior.pendingBattle && !next.awardApplied &&
          JSON.stringify(prior.pendingBattle) !== JSON.stringify(next.pendingBattle))) return false;
  }
  return validRoom(data, active);
}

export function resumeHint(run: RunState, node: AdventureNode) {
  if (node.roomType === 'ROUTE') {
    return run.routeProgressByNode?.[node.id] ? progressUi.routeStep : progressUi.routeStart;
  }
  if (node.roomType === 'CATCHING_CONTEST' && run.catchingContestByNode?.[node.id]?.settledResult) {
    const score = run.catchingContestByNode[node.id].settledResult;
    return score?.awardApplied ? progressUi.prizeComplete :
      score?.pendingBattle ? progressUi.continuePrize : progressUi.judging;
  }
  return ['TEAM_HIDEOUT', 'BOSS', 'BATTLE_SIM', 'CATCHING_CONTEST', 'HONEY_TREE', 'MINIBOSS',
    'LEGENDARY', 'WILD_DEN'].includes(node.roomType) ? progressUi.encounter : progressUi.event;
}

export function captureReceipt(mon: RogueMonInstance, before: PlayerProfile, after: PlayerProfile, run: RunState) {
  // A new Safari record gets a fresh ID. A full pool can evict another member without growing.
  const prior = new Set(Array.isArray(before.safariWildPool) ? before.safariWildPool.map(entry => entry?.uid) : []);
  const safari = after.safariWildPool?.some(entry => !prior.has(entry.uid) && entry.speciesId === mon.speciesId &&
    !!entry.shiny === !!mon.shiny && Object.entries(mon.ivs).every(([k, v]) => entry.ivs?.[k as keyof typeof mon.ivs] === v));
  const joined = run.party.some(member => member.uid === mon.uid);
  if (joined) return safari ? progressUi.joined : progressUi.joinedOnly;
  return safari ? progressUi.safariOnly : progressUi.checkCapture;
}
