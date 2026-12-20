import {
  calcMaxHp,
  canSpeciesLearnMove,
  createRogueMon,
  getDexSpeciesById,
  makeMoveSlot,
  sanitizeUniqueMeta,
} from '@rogue/battle-adapter';
import {
  calculateRunScore,
  calculateTrainerRank,
  calculateVictoryLapRewards,
  getCharacterCardById,
  normalizeVictoryLapDifficulty,
  resolveEquippedTrainerSprite,
} from '@rogue/core';
import type {
  BattleFormat,
  BattleGimmickId,
  HallOfFameChampion,
  PlayerProfile,
  RogueMonInstance,
  RunState,
  StatBlock,
  VictoryLapDifficulty,
  VictoryLapOpponentMatch,
  VictoryLapSettlement,
} from '@rogue/shared';
import type { LocalProfileStore } from './storage.js';

function createDeterministicRng(seedStr: string): () => number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let state = h >>> 0 || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const VALID_NATURES = new Set([
  'Hardy', 'Lonely', 'Brave', 'Adamant', 'Naughty',
  'Bold', 'Docile', 'Relaxed', 'Impish', 'Lax',
  'Timid', 'Hasty', 'Serious', 'Jolly', 'Naive',
  'Modest', 'Mild', 'Quiet', 'Bashful', 'Rash',
  'Calm', 'Gentle', 'Sassy', 'Careful', 'Quirky',
]);

const GIMMICK_LEGAL_MOVES: Record<string, string[]> = {
  ditto: ['transform'],
  unown: ['hiddenpower'],
  smeargle: ['sketch'],
};

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' && Number.isFinite(val) ? Math.floor(val) : fallback;
  return Math.max(min, Math.min(max, n));
}

function sanitizeIvs(ivs?: Partial<StatBlock>): StatBlock {
  return {
    hp: clampInt(ivs?.hp, 0, 31, 15),
    atk: clampInt(ivs?.atk, 0, 31, 15),
    def: clampInt(ivs?.def, 0, 31, 15),
    spa: clampInt(ivs?.spa, 0, 31, 15),
    spd: clampInt(ivs?.spd, 0, 31, 15),
    spe: clampInt(ivs?.spe, 0, 31, 15),
  };
}

function sanitizeEvs(evs?: Partial<StatBlock>): StatBlock {
  const keys: Array<keyof StatBlock> = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
  const out: StatBlock = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
  let remaining = 510;
  for (const k of keys) {
    const raw = clampInt(evs?.[k], 0, 252, 0);
    const capped = Math.min(raw, remaining);
    out[k] = capped;
    remaining -= capped;
  }
  return out;
}

/**
 * Strictly audits & normalizes a real player's Hall of Fame squad to Lv.100:
 * - Rejects nonexistent species (falls back cleanly if invalid)
 * - Clamps IVs to 0..31 and EVs to 0..252 (total <= 510)
 * - Enforces authentic species ability slots (blocks tampered abilities like Wonder Guard on random mons)
 * - Enforces legal learnable moves & authentic PP bounds (blocks tampered illegal moves / 999 PP)
 * - Preserves authentic shiny, nature, held items, Tera & G-Max flags
 */
export function normalizePartyToLevel100(party: RogueMonInstance[]): RogueMonInstance[] {
  const sanitized: RogueMonInstance[] = [];
  for (let idx = 0; idx < Math.min(6, party.length); idx++) {
    const raw = party[idx];
    if (!raw || typeof raw.speciesId !== 'string') continue;
    const sp = getDexSpeciesById(raw.speciesId);
    if (!sp) continue;

    const ivs = sanitizeIvs(raw.ivs);
    const evs = sanitizeEvs(raw.evs);
    const maxHp = calcMaxHp(sp.baseStats.hp, ivs.hp, evs.hp, 100);

    // Validate optional Unique Lab metadata against authoritative exotic whitelists
    const cleanUnique = sanitizeUniqueMeta(raw.uniqueMeta);

    // Legal ability check against species' authentic ability slots OR validated Unique exotic ability
    const legalAbilities = Object.values(sp.abilities ?? {}).filter(Boolean);
    const rawAbility = typeof raw.ability === 'string' ? raw.ability.trim() : '';
    const safeAbility =
      cleanUnique?.exoticAbility && rawAbility.toLowerCase() === cleanUnique.exoticAbility.toLowerCase()
        ? cleanUnique.exoticAbility
        : rawAbility && legalAbilities.some((a) => a.toLowerCase() === rawAbility.toLowerCase())
          ? legalAbilities.find((a) => a.toLowerCase() === rawAbility.toLowerCase())!
          : (cleanUnique?.exoticAbility ?? legalAbilities[0] ?? 'Pressure');

    // Legal nature check
    const rawNature = typeof raw.nature === 'string' ? raw.nature.trim() : '';
    const safeNature = VALID_NATURES.has(rawNature) ? rawNature : 'Hardy';

    // Legal move check (species learnset + gimmick exceptions + validated Unique exotic moves + PP cap)
    const gimmickAllow = new Set([
      ...(GIMMICK_LEGAL_MOVES[sp.id] ?? []),
      ...(cleanUnique?.exoticMoveIds ?? []),
    ]);
    const seenMoves = new Set<string>();
    const safeMoves: RogueMonInstance['moves'] = [];
    for (const mv of raw.moves ?? []) {
      if (safeMoves.length >= 4) break;
      const cleanId = (mv?.id ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
      if (!cleanId || seenMoves.has(cleanId)) continue;
      if (!gimmickAllow.has(cleanId) && !canSpeciesLearnMove(sp.id, cleanId)) continue;
      const slot = makeMoveSlot(cleanId);
      if (!slot || slot.id !== cleanId) continue;
      seenMoves.add(cleanId);
      const basePp = Math.max(1, slot.maxPp || 5);
      const maxLegalPp = Math.max(basePp, Math.floor((basePp * 8) / 5));
      const safeMaxPp = clampInt(mv.maxPp, basePp, maxLegalPp, basePp);
      safeMoves.push({
        ...slot,
        pp: safeMaxPp,
        maxPp: safeMaxPp,
      });
    }

    const finalMoves =
      safeMoves.length > 0
        ? safeMoves
        : createRogueMon({ speciesId: sp.id, level: 100 }).moves.map((mv) => ({
            ...mv,
            pp: mv.maxPp,
          }));

    const safeItem =
      typeof raw.item === 'string' ? raw.item.trim().slice(0, 40) : '';

    sanitized.push({
      ...structuredClone(raw),
      uid: `vl_${sp.id}_${sanitized.length}`,
      speciesId: sp.id,
      dexNum: sp.num,
      name: sp.name,
      types: [...sp.types],
      level: 100,
      maxHp,
      currentHp: maxHp,
      status: '',
      ability: safeAbility,
      nature: safeNature,
      item: safeItem,
      ivs,
      evs,
      moves: finalMoves,
      shiny: Boolean(raw.shiny),
      ...(cleanUnique ? { uniqueMeta: cleanUnique } : { uniqueMeta: undefined }),
    });
  }
  return sanitized;
}

export function getRunAppearanceSnapshot(run: RunState, profile: PlayerProfile) {
  const equippedCardId = run.equippedCardId || profile.equippedCardId || 'brendan';
  const equippedLookId = run.equippedLookId !== undefined ? run.equippedLookId : (profile.equippedLookId ?? null);
  const trainerSprite =
    run.trainerSprite || resolveEquippedTrainerSprite(profile, equippedCardId);
  return {
    nickname: profile.nickname,
    equippedCardId,
    equippedLookId,
    trainerSprite,
    equippedTitleId: run.equippedTitleId !== undefined ? run.equippedTitleId : (profile.equippedTitleId ?? null),
    equippedFrameId: run.equippedFrameId ?? profile.equippedFrameId ?? 'classic_mint',
    equippedBadgeIds: Array.isArray(run.equippedBadgeIds)
      ? run.equippedBadgeIds.slice(0, 3)
      : Array.isArray(profile.equippedBadgeIds)
        ? profile.equippedBadgeIds.slice(0, 3)
        : [],
    trainerRank: typeof run.trainerRank === 'number' ? run.trainerRank : calculateTrainerRank(profile).rank,
  };
}

export function buildHallOfFameChampionInput(
  run: RunState,
  profile: PlayerProfile,
  score: number,
  clearedAt: string
): Omit<HallOfFameChampion, 'id' | 'isActivePool'> {
  const difficulty = normalizeVictoryLapDifficulty(run.difficulty);
  const normalizedParty = normalizePartyToLevel100(run.party);
  const appearance = getRunAppearanceSnapshot(run, profile);
  return {
    profileId: profile.id,
    ...appearance,
    difficulty,
    battleFormat: run.battleFormat,
    campaignId: run.campaignId || 'standard',
    seed: run.seed,
    score,
    bestStreak: 0,
    party: normalizedParty,
    partySpeciesIds: normalizedParty.map((m) => m.speciesId),
    partyShinyFlags: normalizedParty.map((m) => Boolean(m.shiny)),
    enabledGimmicks: Array.isArray(run.enabledGimmicks) ? [...run.enabledGimmicks] : [],
    clearedAt,
  };
}

const ADJACENT_DIFFICULTIES: Record<VictoryLapDifficulty, VictoryLapDifficulty[]> = {
  EASY: ['AVERAGE', 'BRUTAL'],
  AVERAGE: ['BRUTAL'],
  BRUTAL: ['AVERAGE'],
};

function buildOpponentMatch(
  champ: HallOfFameChampion,
  opts: {
    matchNumber: number;
    playerDifficulty: VictoryLapDifficulty;
    isSelfMirror: boolean;
    isMilestoneBoss: boolean;
  }
): VictoryLapOpponentMatch {
  const card = getCharacterCardById(champ.equippedCardId || 'brendan');
  const enemyTeam = normalizePartyToLevel100(champ.party);
  const partySpeciesIds =
    champ.partySpeciesIds?.length > 0 ? champ.partySpeciesIds : enemyTeam.map((m) => m.speciesId);
  const partyShinyFlags =
    champ.partyShinyFlags?.length === partySpeciesIds.length
      ? champ.partyShinyFlags
      : enemyTeam.map((m) => Boolean(m.shiny));

  return {
    matchNumber: opts.matchNumber,
    championId: champ.id,
    profileId: champ.profileId,
    nickname: champ.nickname,
    equippedCardId: champ.equippedCardId || 'brendan',
    equippedTitleId: champ.equippedTitleId ?? null,
    equippedFrameId: champ.equippedFrameId ?? 'classic_mint',
    equippedBadgeIds: Array.isArray(champ.equippedBadgeIds) ? champ.equippedBadgeIds.slice(0, 3) : [],
    trainerRank: champ.trainerRank,
    trainerSprite: champ.trainerSprite || card.trainerSprite,
    sourceDifficulty: champ.difficulty,
    battleFormat: champ.battleFormat,
    campaignId: champ.campaignId,
    bestStreak: champ.bestStreak,
    score: champ.score,
    isSelfMirror: opts.isSelfMirror,
    isCrossDifficulty: !opts.isSelfMirror && champ.difficulty !== opts.playerDifficulty,
    isMilestoneBoss: opts.isMilestoneBoss,
    partySpeciesIds,
    partyShinyFlags,
    enemyTeam,
    enabledGimmicks: (champ.enabledGimmicks ?? []) as BattleGimmickId[],
  };
}

function weightedPick<T>(items: T[], weights: number[], rng: () => number): T {
  const total = weights.reduce((s, w) => s + Math.max(0.01, w), 0);
  let roll = rng() * total;
  for (let i = 0; i < items.length; i++) {
    roll -= Math.max(0.01, weights[i]);
    if (roll <= 0) return items[i];
  }
  return items[items.length - 1];
}

function preferFormat(pool: HallOfFameChampion[], battleFormat: BattleFormat): HallOfFameChampion[] {
  const exact = pool.filter((c) => c.battleFormat === battleFormat && (battleFormat !== 'DOUBLES' || c.party.length >= 2));
  if (exact.length > 0) return exact;
  if (battleFormat === 'DOUBLES') {
    const multi = pool.filter((c) => c.party.length >= 2);
    if (multi.length > 0) return multi;
  }
  return pool;
}

export interface PickVictoryLapOpponentOptions {
  seed: string;
  difficulty: VictoryLapDifficulty;
  battleFormat: BattleFormat;
  profileId: string;
  currentRunChampionId?: string;
  matchNumber: number;
  streak: number;
  cycle: number;
  defeatedChampionIds: string[];
  selfMirrorUsed: boolean;
}

export interface PickVictoryLapOpponentResult {
  opponent: VictoryLapOpponentMatch | null;
  nextCycle: number;
  nextDefeatedChampionIds: string[];
  selfMirrorTriggered: boolean;
  cycleResetNotice?: string;
}

/**
 * 100% Real-Player Victory Lap Opponent Matcher (Zero NPC Fallback):
 * - Milestone Boss every 5th match (Top 3 -> Top 10 Victory Lap Legends)
 * - 15% Former Self Egg from match 4+ (max 1 per run, excluding milestone boss)
 * - Priority 1: Same difficulty active pool (tiered by streak: 1-3 Fresh, 4-6 Mid, 7+ Top 20 Legends)
 * - Priority 2: Adjacent -> remaining difficulties active pool (Cross-difficulty real players)
 * - Priority 3: Player's own historical snapshots (or current cleared snapshot on solo-server cold start)
 * - Priority 4: Full-pool sweep reset (clears defeatedChampionIds, increments cycle, re-runs from Priority 1)
 */
export function pickNextVictoryLapOpponent(
  store: LocalProfileStore,
  opts: PickVictoryLapOpponentOptions
): PickVictoryLapOpponentResult {
  const runPick = (
    defeatedIds: string[],
    cycleNum: number,
    resetNotice?: string
  ): PickVictoryLapOpponentResult | null => {
    const defeatedSet = new Set(defeatedIds);
    const rng = createDeterministicRng(
      `${opts.seed}-vl-m${opts.matchNumber}-c${cycleNum}-s${opts.streak}`
    );
    const isMilestoneBoss = opts.matchNumber > 0 && opts.matchNumber % 5 === 0;

    // 1. Milestone Boss (5 / 10 / 15...): Target Top 3 (fallback Top 10) real Legends in this difficulty
    if (isMilestoneBoss) {
      const topRanks = store.getVictoryLapLeaderboard(opts.difficulty, 10);
      const resolveCandidate = (entries: typeof topRanks): HallOfFameChampion[] => {
        const list: HallOfFameChampion[] = [];
        for (const r of entries) {
          if (r.profileId === opts.profileId) continue;
          const byId = store.getHallOfFameChampionById(r.championId);
          if (byId && !defeatedSet.has(byId.id) && byId.party.length > 0) {
            list.push(byId);
          }
        }
        return list;
      };
      const top3 = resolveCandidate(topRanks.slice(0, 3));
      const bossPool = top3.length > 0 ? top3 : resolveCandidate(topRanks.slice(3, 10));
      if (bossPool.length > 0) {
        const chosen = bossPool[Math.floor(rng() * bossPool.length)];
        return {
          opponent: buildOpponentMatch(chosen, {
            matchNumber: opts.matchNumber,
            playerDifficulty: opts.difficulty,
            isSelfMirror: false,
            isMilestoneBoss: true,
          }),
          nextCycle: cycleNum,
          nextDefeatedChampionIds: defeatedIds,
          selfMirrorTriggered: false,
          cycleResetNotice: resetNotice,
        };
      }
    }

    // 2. 15% "Former Self" Fate Mirror Egg (match >= 4, non-milestone, max 1 per Victory Lap)
    if (opts.matchNumber >= 4 && !isMilestoneBoss && !opts.selfMirrorUsed) {
      const histSelf = store
        .getPlayerHistoricalChampions(opts.profileId, opts.currentRunChampionId)
        .filter((c) => !defeatedSet.has(c.id) && c.party.length > 0);
      if (histSelf.length > 0 && rng() < 0.15) {
        const chosen = histSelf[Math.floor(rng() * histSelf.length)];
        return {
          opponent: buildOpponentMatch(chosen, {
            matchNumber: opts.matchNumber,
            playerDifficulty: opts.difficulty,
            isSelfMirror: true,
            isMilestoneBoss: false,
          }),
          nextCycle: cycleNum,
          nextDefeatedChampionIds: defeatedIds,
          selfMirrorTriggered: true,
          cycleResetNotice: resetNotice,
        };
      }
    }

    // 3. Priority 1: Same difficulty active real-player pool (excluding self & already defeated)
    const sameDiffAll = store
      .getActiveHallOfFameChampions(opts.difficulty)
      .filter((c) => c.profileId !== opts.profileId && !defeatedSet.has(c.id) && c.party.length > 0);

    if (sameDiffAll.length > 0) {
      const formatPreferred = preferFormat(sameDiffAll, opts.battleFormat);
      let chosen: HallOfFameChampion;

      if (formatPreferred.length >= 4) {
        const top20Ids = new Set(
          store.getVictoryLapLeaderboard(opts.difficulty, 20).map((r) => r.profileId)
        );
        if (opts.matchNumber <= 3) {
          // Matches 1-3: Fresh Rolling Zone weighted by recency
          const fresh = formatPreferred.filter((c) => !top20Ids.has(c.profileId) || c.bestStreak <= 2);
          const bucket = (fresh.length > 0 ? fresh : formatPreferred).sort((a, b) =>
            b.clearedAt.localeCompare(a.clearedAt)
          );
          const weights = bucket.map((_, idx) => Math.max(1, bucket.length - idx));
          chosen = weightedPick(bucket, weights, rng);
        } else if (opts.matchNumber <= 6) {
          // Matches 4-6: Mid-Tier (streak >= 3 or upper-half score)
          const sortedByScore = [...formatPreferred].sort((a, b) => b.score - a.score);
          const medianScore = sortedByScore[Math.floor(sortedByScore.length / 2)]?.score ?? 0;
          const mid = formatPreferred.filter((c) => c.bestStreak >= 3 || c.score >= medianScore);
          const bucket = mid.length > 0 ? mid : formatPreferred;
          chosen = bucket[Math.floor(rng() * bucket.length)];
        } else {
          // Match 7+: Top 20 Legends prioritized
          const legends = formatPreferred.filter((c) => top20Ids.has(c.profileId));
          const bucket = legends.length > 0 ? legends : formatPreferred;
          const weights = bucket.map((c) => Math.max(1, c.bestStreak + 1));
          chosen = weightedPick(bucket, weights, rng);
        }
      } else {
        chosen = formatPreferred[Math.floor(rng() * formatPreferred.length)];
      }

      return {
        opponent: buildOpponentMatch(chosen, {
          matchNumber: opts.matchNumber,
          playerDifficulty: opts.difficulty,
          isSelfMirror: false,
          isMilestoneBoss,
        }),
        nextCycle: cycleNum,
        nextDefeatedChampionIds: defeatedIds,
        selfMirrorTriggered: false,
        cycleResetNotice: resetNotice,
      };
    }

    // 4. Priority 2: Cross-difficulty active real-player pools (adjacent first, then remaining)
    for (const altDiff of ADJACENT_DIFFICULTIES[opts.difficulty]) {
      const altPool = store
        .getActiveHallOfFameChampions(altDiff)
        .filter((c) => c.profileId !== opts.profileId && !defeatedSet.has(c.id) && c.party.length > 0);
      if (altPool.length > 0) {
        const preferred = preferFormat(altPool, opts.battleFormat);
        const chosen = preferred[Math.floor(rng() * preferred.length)];
        return {
          opponent: buildOpponentMatch(chosen, {
            matchNumber: opts.matchNumber,
            playerDifficulty: opts.difficulty,
            isSelfMirror: false,
            isMilestoneBoss,
          }),
          nextCycle: cycleNum,
          nextDefeatedChampionIds: defeatedIds,
          selfMirrorTriggered: false,
          cycleResetNotice: resetNotice,
        };
      }
    }

    // 5. Priority 3: Own historical cleared snapshots -> current cleared snapshot (100% real player)
    const ownAll = store
      .getPlayerHistoricalChampions(opts.profileId)
      .filter((c) => !defeatedSet.has(c.id) && c.party.length > 0);
    if (ownAll.length > 0) {
      const olderOwn = ownAll.filter((c) => c.id !== opts.currentRunChampionId);
      const pool = olderOwn.length > 0 ? olderOwn : ownAll;
      const chosen = pool[Math.floor(rng() * pool.length)];
      return {
        opponent: buildOpponentMatch(chosen, {
          matchNumber: opts.matchNumber,
          playerDifficulty: opts.difficulty,
          isSelfMirror: true,
          isMilestoneBoss,
        }),
        nextCycle: cycleNum,
        nextDefeatedChampionIds: defeatedIds,
        selfMirrorTriggered: true,
        cycleResetNotice: resetNotice,
      };
    }

    return null;
  };

  // Attempt with current undefeated window
  const direct = runPick(opts.defeatedChampionIds, opts.cycle);
  if (direct) return direct;

  // Priority 4: All real players in DB defeated in current cycle -> reset window & start next cycle!
  if (opts.defeatedChampionIds.length > 0) {
    const nextCycle = opts.cycle + 1;
    const notice = `🔥 已横扫全服现役冠军，开启第 ${nextCycle} 轮巡礼！`;
    const swept = runPick([], nextCycle, notice);
    if (swept) return swept;
  }

  return {
    opponent: null,
    nextCycle: opts.cycle,
    nextDefeatedChampionIds: opts.defeatedChampionIds,
    selfMirrorTriggered: false,
  };
}

/**
 * Authentic GBA Rogue_EventScript_AttemptPostGymHeal for Victory Lap:
 * - Wins 1..14: heals all LIVING party mons to full HP/PP & clean status (fainted mons stay fainted, never released)
 * - Win 15+: endurance milestone disables free post-battle heal
 */
export function applyVictoryLapPostWinHeal(
  party: RogueMonInstance[],
  newStreak: number
): RogueMonInstance[] {
  if (newStreak >= 15) {
    return party;
  }
  return party.map((m) =>
    m.currentHp > 0
      ? {
          ...m,
          currentHp: m.maxHp,
          status: '',
          moves: m.moves.map((mv) => ({ ...mv, pp: mv.maxPp })),
        }
      : m
  );
}

/**
 * Finalizes Victory Lap upon defeat or in-battle surrender:
 * - Never increments hallOfFameCount (anti-farm!)
 * - Awards capped Victory Lap money, supplies, and one-time 5/10/15 milestones per difficulty
 * - Records personal best streak into per-difficulty Victory Lap Leaderboard
 */
export function settleVictoryLapOutcome(
  store: LocalProfileStore,
  run: RunState,
  profile: PlayerProfile
): VictoryLapSettlement {
  const vl = run.victoryLap!;
  const difficulty = vl.difficulty;
  const totalWins = vl.streak;
  const claimedMap = profile.victoryLapMilestoneClaimed ?? {};
  const alreadyClaimed = claimedMap[difficulty] ?? [];

  const rewards = calculateVictoryLapRewards(totalWins, alreadyClaimed);
  if (rewards.newlyClaimedMilestones.length > 0) {
    profile.victoryLapMilestoneClaimed = {
      ...claimedMap,
      [difficulty]: Array.from(new Set([...alreadyClaimed, ...rewards.newlyClaimedMilestones])).sort(
        (a, b) => a - b
      ),
    };
  }

  profile.money += rewards.hubMoneyAwarded;
  profile.buildingSupplies += rewards.totalSuppliesAwarded;

  const settledAt = new Date().toISOString();
  const championId = run.hallOfFameChampionId || '';
  const score = run.settlement?.score ?? calculateRunScore(run);

  let isNewPersonalBest = false;
  let previousBestStreak = profile.victoryLapBestStreakByDifficulty?.[difficulty] ?? 0;

  if (totalWins > 0 && championId) {
    const appearance = getRunAppearanceSnapshot(run, profile);
    const rankRes = store.recordVictoryLapResult({
      profileId: profile.id,
      championId,
      ...appearance,
      difficulty,
      battleFormat: run.battleFormat,
      campaignId: run.campaignId || 'standard',
      seed: run.seed,
      bestStreak: totalWins,
      score,
      partySpeciesIds: run.party.map((m) => m.speciesId).slice(0, 6),
      partyShinyFlags: run.party.map((m) => Boolean(m.shiny)).slice(0, 6),
      achievedAt: settledAt,
    });
    isNewPersonalBest = rankRes.isNewBest || totalWins > previousBestStreak;
    previousBestStreak = Math.max(previousBestStreak, rankRes.previousBest);
  }

  if (totalWins > (profile.victoryLapBestStreakByDifficulty?.[difficulty] ?? 0)) {
    profile.victoryLapBestStreakByDifficulty = {
      ...(profile.victoryLapBestStreakByDifficulty ?? {}),
      [difficulty]: totalWins,
    };
  }

  const settlement: VictoryLapSettlement = {
    difficulty,
    totalWins,
    isNewPersonalBest,
    previousBestStreak,
    hubMoneyAwarded: rewards.hubMoneyAwarded,
    buildingSuppliesAwarded: rewards.baseSuppliesAwarded,
    milestoneSuppliesAwarded: rewards.milestoneSuppliesAwarded,
    newlyClaimedMilestones: rewards.newlyClaimedMilestones,
    defeatedOpponents: [...vl.defeatedHistory],
    settledAt,
  };

  vl.active = false;
  vl.currentOpponent = null;
  vl.settlement = settlement;
  run.status = 'VICTORY';

  return settlement;
}

/**
 * Self-heals an active Victory Lap run whose currentOpponent became null (e.g. after
 * migrating mid-Victory-Lap with an empty local Hall of Fame pool). Preserves the
 * player's exact streak, party, and bag without touching action revisions.
 */
export function healStuckVictoryLapOpponent(
  store: LocalProfileStore,
  profileId: string
): RunState | null {
  const run = store.getActiveRun(profileId);
  if (!run || run.status !== 'ACTIVE' || !run.victoryLap?.active || run.victoryLap.currentOpponent) {
    return null;
  }
  const vl = run.victoryLap;
  const nextPick = pickNextVictoryLapOpponent(store, {
    seed: run.seed,
    difficulty: vl.difficulty,
    battleFormat: run.battleFormat,
    profileId,
    currentRunChampionId: run.hallOfFameChampionId,
    matchNumber: vl.streak + 1,
    streak: vl.streak,
    cycle: vl.cycle,
    defeatedChampionIds: vl.defeatedChampionIds,
    selfMirrorUsed: vl.selfMirrorUsed,
  });
  if (!nextPick.opponent) {
    return null;
  }
  return store.runInTransaction(() => {
    vl.cycle = nextPick.nextCycle;
    vl.defeatedChampionIds = nextPick.nextDefeatedChampionIds;
    if (nextPick.selfMirrorTriggered) vl.selfMirrorUsed = true;
    vl.cycleResetNotice = nextPick.cycleResetNotice;
    vl.currentOpponent = nextPick.opponent;
    return store.saveRun(run);
  });
}
