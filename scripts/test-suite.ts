import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { DatabaseSync } from 'node:sqlite';
import assert from 'node:assert/strict';
import test, { describe } from 'node:test';
import './profile-session.test.js';
import './profile-interactions.test.js';
import './action-commit.test.js';
import './action-client.test.js';
import './safari-interaction.test.js';
import './field-release.test.js';
import './individual-ownership.test.js';
import './run-recovery.test.js';
import './contest-checkpoint.test.js';
import './battle-revive.test.js';
import './battle-entry.test.js';
import './battle-faints.test.js';
import {
  COMPETITIVE_SETS,
  getAbilityDescZh,
  getAbilityZh,
  getBattleSpeciesZh,
  getItemSpriteUrl,
  getItemZh,
  getMoveDescZh,
  getMoveZh,
  getPokemonCryUrl,
  getPokemonSpriteUrls,
  getSpeciesCompetitiveSets,
  getSpeciesZh,
  normalizeShowdownSpriteId,
  PATCH_MODE_MOVES,
  PATCH_MODE_SPECIES,
  POKEDEX_VARIANTS,
  QUESTS,
  resolveLocalTrainerSpriteKey,
  resolvePokemonCrySlug,
  TRAINERS,
} from '../packages/assets/src/index.js';
import {
  applyExpGain,
  applyPostTrainerNatureEvGain,
  applyRareCandyLevelUp,
  buildUniqueMonFromOffer,
  calculateAuthenticRouteTrainerLevel,
  calculateCaptureAttempt,
  canReachKantoOriginSpecies,
  canSpeciesLearnMove,
  changeRogueMonForm,
  chooseEnemyAction,
  computeEffectiveTypeMultiplier,
  computeRogueModifiedCatchParams,
  countHoneyTreeMatchingSpecies,
  createEncounterRng,
  createRogueMon,
  createRunLegendaryPlan,
  createRunTrainerPlan,
  createShedinjaClone,
  evolveRogueMon,
  evolveSpeciesForStage,
  expForLevel,
  generateGameshowQuiz,
  generateGameshowQuizSuite,
  generateRentalParty,
  generateTrainerEncounter,
  generateWildEncounter,
  getBaseEggSpeciesId,
  getDexSpeciesEvolutionTree,
  getDexSpeciesMoves,
  getEffectiveLevelUpLearnset,
  getEffectiveSpeciesAbilities,
  getEffectiveSpeciesBaseStats,
  getEffectiveSpeciesBst,
  getEffectiveSpeciesTypes,
  getEligibleEvolutionIds,
  getHubEvolutionOptions,
  getItemEvolutionIds,
  getItemEvolutionsForMon,
  getMaxMoveBasePower,
  getMonPendingEvoIds,
  getMonRelearnableMoves,
  getMoveLearnPreview,
  getSpeciesForwardLineageTypes,
  getSpeciesLineageIds,
  getSpeciesPatchDiffSummary,
  getSpeciesSelfAndPrevoIds,
  getSpeciesTutorMoves,
  getVariantSpeciesPools,
  isKantoOriginSpecies,
  isLegendaryOrMythicalSpecies,
  isReachableLevelEvolution,
  isSimBattleSpecies,
  learnOrReplaceMove,
  makeMoveSlot,
  pickEvilTeamForSeed,
  pickLabAdoptionPair,
  refreshPendingEvolutions,
  getDexSpeciesById,
  resolveHeldItemFormSpecies,
  RogueBattleSession,
  shouldUseCompetitiveSet,
  SimDex,
  syncHeldItemFormOnMon,
  syncKeldeoResoluteForm,
  toShowdownSet,
} from '../packages/battle-adapter/src/index.js';
import {
  COMMON_SORT_OPTIONS,
  DEFAULT_COMMON_POKEMON_FILTER,
  PC_SORT_OPTIONS,
  buildNormalizedSpeciesIdSet,
  comparePokemonSortMetrics,
  countAdvancedPanelFilters,
  formatSortMetricBadge,
  getDefaultSortDirection,
  isSpeciesInNormalizedSet,
  matchesCommonPokemonFilters,
  toggleTypeSelection,
} from '../apps/web/src/utils/pokemonFilters.js';
import {
  ACHIEVEMENTS_CATALOG,
  ALL_ACHIEVEMENTS_CATALOG,
  MASTERY_ACHIEVEMENTS_CATALOG,
  MASTERY_QUEST_MONEY_REWARD,
  advanceLevelOffsetAfterBattle,
  applyGameshowPrizeToRun,
  buildHubMartCatalog,
  CARD_FRAMES_CATALOG,
  CHARACTER_CARDS,
  canUnlockCardByAchievement,
  computeLegacyCardSuppliesRefund,
  countMasteredFamilies,
  createEmptyHubBag,
  createRunBagFromHubSnapshot,
  DEFAULT_LEVEL_OFFSET_STEP,
  EVO_ITEMS_CATALOG,
  explainPostRunHubRewards,
  FORM_CHANGE_ITEMS_CATALOG,
  FRONTIER_PEDESTALS_CATALOG,
  GENERATIONS_CATALOG,
  GMAX_CAPABLE_SPECIES,
  getAchievementById,
  getAchievementProgress,
  getMasteryAchievementsForSpecies,
  getCatchRateCharmMultiplier,
  getCharacterCardById,
  getTitleById,
  getGimmickConsumableMeta,
  getGimmickRequirementForHeldItem,
  getHeldItemZh,
  getMasteryUnlockItemsForSpecies,
  getProgressSyncTargetLevel,
  getRareCandyAllowance,
  getWildChainShinyOdds,
  grantAchievementRewardsToProfile,
  hashSeed,
  syncClaimedAchievementCosmetics,
  HELD_ITEMS_CATALOG,
  HONOR_BADGES_CATALOG,
  HUB_UPGRADES_CATALOG,
  isGenerationsUnlocked,
  LARGE_COIN_CASE_PRICE,
  MAX_LARGE_COIN_CASES,
  MAX_SMALL_COIN_CASES,
  MEGA_STONES_CATALOG,
  ORTHODOX_GENERATION_IDS,
  RARE_FORM_HELD_ITEMS_CATALOG,
  resolveGenerationByVariantKey,
  rollDarkDealOffering,
  rollGameshowPrizeTier,
  rollRandomInRunCurse,
  rollRunTrPool,
  SAFARI_REFRESH_COST,
  SAFARI_SHOP_CATALOG,
  SMALL_COIN_CASE_PRICE,
  TERA_SHARDS_CATALOG,
  TITLES_CATALOG,
  PERMANENT_TM_MOVE_IDS,
  buildTutorExcludeSet,
  TM_CATALOG,
  TOWN_ABILITY_CAPSULE_PRICE,
  TOWN_ABILITY_PATCH_PRICE,
  TR_CANDIDATE_CATALOG,
  TOWN_DISTRICTS_CATALOG,
  TOWN_STYLES_CATALOG,
  UNIQUE_LAB_SIGNALS_CATALOG,
  Z_CRYSTALS_CATALOG,
  buildReststopShopItems,
  calculatePostRunHubLevelGain,
  calculatePostRunHubRewards,
  calculateRunScore,
  calculateRunScoreBreakdown,
  calculateTrainerRank,
  computeQuestRewards,
  TRAINER_RANK_MAX,
  createInitialRunBag,
  createRunSchedule,
  evaluateCardLeaderboardContract,
  evaluateQuestUnlocks,
  generateStagePath,
  getSelectableNodeIds,
  getBerryYieldPerRound,
  getBountyMultiplier,
  getDaycareExpShareRatio,
  getDaycareExpSlotCount,
  getHubShopDiscount,
  getHubStartMoneyBonus,
  getMaxFlaskCharges,
  getMaxPartySize,
  getMaxStartCharms,
  getMaxStartPartners,
  getReststopShelfUnlocks,
  getSafariMaxRoamers,
  getSafariNormalPoolLimit,
  getShopPriceMultiplier,
  getTownDistrictStatus,
  getUnlockedGimmicks,
  hasSafariRadar,
  isCampaignsUnlocked,
  calculateVictoryLapRewards,
  isDoublesUnlocked,
  isHardDifficultyUnlocked,
  isHealingFlaskUnlocked,
  isLabDexRulesUnlocked,
  isRankedDifficulty,
  isValidNatureName,
  NATURE_MINTS_CATALOG,
  normalizeRankedDifficulty,
  normalizeVictoryLapDifficulty,
  pickStageHeldItem,
  reviewPcCleanup,
  VALID_NATURE_NAMES,
} from '../packages/rogue-core/src/index.js';
import {
  createTestGameServer as createGameServer,
  FileBackedLocalStore as ProfileStore,
} from './testStoreHelper.js';
import { SlimCloudStore } from '../apps/server/src/slimStore.js';
import {
  clampBattleMoneyDelta,
  sanitizeImportedProfile,
  generateTransferCode,
  normalizeTransferCode,
  SAVE_SCHEMA_VERSION,
  signSaveExportPayload,
  verifySaveExportSignature,
} from '../packages/game-engine/src/saveSecurity.js';
import {
  applyVictoryLapPostWinHeal,
  buildHallOfFameChampionInput,
  normalizePartyToLevel100,
  pickNextVictoryLapOpponent,
  settleVictoryLapOutcome,
} from '../packages/game-engine/src/victoryLap.js';
import {
  buildUniqueMonFromOffer,
  estimateExpectedDamage,
  estimateSwitchHazardCost,
  isMegaSpecies,
  isPrimalSpecies,
  resolveEffectiveMoveType,
  rollUniqueLabOffers,
  sanitizeUniqueMeta,
  scoreBenchMatchupMulti,
  scoreStatusMove,
  SimDex,
  tickUniqueLabOffersAfterRun,
} from '../packages/battle-adapter/src/index.js';
import { equipEnemyGimmickGear } from '../packages/game-engine/src/engine.js';
import {
  getCharmCurseMeta,
  classifyPcBoxBucket,
  getMegaStoneForSpecies,
  getMegaStonesForSpecies,
  getPcBoxBucketCapacity,
  getPcBoxBucketCounts,
  getUniqueLabMaxLocked,
  getUniqueLabSlotCount,
  getUniqueLabUnlockedRarities,
  planPcDuplicateCleanup,
  UNIQUE_LAB_SIGNALS_CATALOG,
} from '../packages/rogue-core/src/index.js';
import type { RunState, VictoryLapDifficulty } from '../packages/shared/src/index.js';

describe('@rogue/core rules & DAG invariants', () => {
  test('generateStagePath produces connected 5-layer DAG ending in BOSS for all 14 stages', () => {
    for (let stage = 0; stage < 14; stage++) {
      const nodes = generateStagePath('TEST-SEED-2026', stage, 5);
      const byId = new Map(nodes.map((n) => [n.id, n]));
      const roots = nodes.filter((n) => n.depth === 0);
      const bosses = nodes.filter((n) => n.depth === 4);
      assert.ok(roots.length >= 1 && roots.length <= 3, `Expected 1..3 start nodes at stage ${stage}`);
      assert.equal(bosses.length, 1);
      assert.equal(bosses[0].roomType, 'BOSS');
      assert.ok(typeof bosses[0].rngSeed === 'number', 'Boss node must carry deterministic rngSeed');

      // BFS reachability from all depth-0 roots to every node & BOSS
      const visited = new Set<string>();
      const queue = roots.map((r) => r.id);
      while (queue.length > 0) {
        const cur = queue.shift()!;
        if (visited.has(cur)) continue;
        visited.add(cur);
        const node = byId.get(cur)!;
        assert.ok(typeof node.rngSeed === 'number', `Node ${node.id} must carry deterministic rngSeed`);
        if (node.roomType === 'SIGN') {
          assert.equal(node.rngSeed, bosses[0].rngSeed, 'SIGN must share BOSS rngSeed');
        }
        for (const nxt of node.nextIds) queue.push(nxt);
      }
      assert.equal(visited.size, nodes.length, `All nodes must be reachable at stage ${stage}`);
      assert.ok(visited.has(bosses[0].id), `BOSS must be reachable at stage ${stage}`);
    }
  });

  test('charms, curses, shop multiplier, and stackable party size limits match authentic GBA formulas', () => {
    assert.equal(getMaxPartySize([]), 6);
    assert.equal(getMaxPartySize(['curse_party_limit']), 5);
    assert.equal(getMaxPartySize(['curse_party_limit', 'curse_party_limit']), 4);
    assert.equal(getMaxPartySize(Array(6).fill('curse_party_limit')), 1);
    assert.ok(Math.abs(getShopPriceMultiplier(['charm_shop_discount'], []) - 0.5) < 1e-6);
    assert.ok(Math.abs(getShopPriceMultiplier([], ['curse_shop_tax']) - 1.4) < 1e-6);
    assert.ok(Math.abs(getShopPriceMultiplier(['charm_shop_discount'], ['curse_shop_tax']) - 0.9) < 1e-6);
    assert.equal(getBountyMultiplier(['charm_shop_discount'], ['curse_everstone']), 1.0);
    assert.ok(Math.abs(getCatchRateCharmMultiplier(['charm_catching'], []) - 3.0) < 1e-6);
  });

  test('buildReststopShopItems follows authentic GBA SHOP, BATTLE, DAYCARE, and FULL subroom division', () => {
    const shop = buildReststopShopItems('SHOP', 'S1', 1, 3);
    const battle = buildReststopShopItems('BATTLE', 'S1', 1, 3);
    const daycare = buildReststopShopItems('DAYCARE', 'S1', 1, 3);
    const full = buildReststopShopItems('FULL', 'S1', 1, 3);

    // Authentic GBA: SHOP sells Balls + Medicine + TMs/TRs (NO Held Items, NO Nurse)
    assert.ok(shop.some((i) => i.category === 'tm') && shop.some((i) => i.category === 'tr'));
    assert.equal(shop.some((i) => i.category === 'held_item'), false);
    // Authentic GBA: BATTLE sells Held Items + Enhancers + Evo Items (NO TMs, NO Nurse)
    assert.ok(battle.some((i) => i.category === 'held_item') && battle.some((i) => i.category === 'evo_item'));
    assert.equal(battle.some((i) => i.category === 'tm'), false);
    // Authentic GBA: DAYCARE sells Nurse Heal + Berries + Mints
    assert.ok(daycare.some((i) => i.id === 'service_heal_all') && daycare.some((i) => i.category === 'daycare'));
    // FULL combines everything
    assert.ok(full.some((i) => i.category === 'tm') && full.some((i) => i.category === 'held_item'));
  });

  test('evaluateQuestUnlocks honors strict roomType gating on MAP_SPECIFIC_EVENT', () => {
    const hideoutAch = ACHIEVEMENTS_CATALOG.find((q) => q.id === 'blasting_off');
    assert.ok(hideoutAch, 'blasting_off achievement should exist');

    const baseRun: RunState = {
      id: 'run_1',
      profileId: 'p1',
      seed: 'S1',
      status: 'ACTIVE',
      stage: 6,
      badges: 6,
      levelCap: 75,
      difficulty: 'BRUTAL',
      battleFormat: 'SINGLES',
      pokedexVariant: 'POKEDEX_VARIANT_ROGUE_MODERN',
      evilTeamId: 'TEAM_PLASMA',
      campaignId: 'standard',
      activeCharms: [],
      activeCurses: [],
      money: 2000,
      party: [createRogueMon({ speciesId: 'treecko', level: 50 })],
      bag: createInitialRunBag(),
      nodes: [],
      currentNodeId: null,
      completedNodeIds: [],
      stats: { battlesWon: 10, monsCaught: 3, shinyCaught: 0, legendsCaught: 0, faintedCount: 0 },
      startedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // Wrong room -> should NOT unlock
    const wrongRoom = evaluateQuestUnlocks([hideoutAch], new Set(), 'MAP_SPECIFIC_EVENT', baseRun, {
      roomType: 'ROUTE',
    });
    assert.equal(wrongRoom.length, 0);

    // Hideout Admin (defeatedEvilTeamBoss not set) -> should NOT unlock blasting_off (C13)
    const adminOnly = evaluateQuestUnlocks([hideoutAch], new Set(), 'MAP_SPECIFIC_EVENT', baseRun, {
      roomType: 'TEAM_HIDEOUT',
    });
    assert.equal(adminOnly.length, 0);

    // Hideout Leader defeated -> SHOULD unlock
    const bossRun: RunState = {
      ...baseRun,
      stats: { ...baseRun.stats, defeatedEvilTeamBoss: true },
    };
    const okUnlock = evaluateQuestUnlocks([hideoutAch], new Set(), 'MAP_SPECIFIC_EVENT', bossRun, {
      roomType: 'TEAM_HIDEOUT',
    });
    assert.equal(okUnlock.length, 1);
    assert.equal(okUnlock[0].questId, 'blasting_off');
    assert.ok(calculateRunScore(bossRun) > 1000);
  });
});

describe('@rogue/battle-adapter combat, evolution, and dynamic encounters', () => {
  test('special Pokéballs, multi-branch evolution, and 4-slot move replacement work end-to-end', () => {
    const master = calculateCaptureAttempt({
      ballId: 'master-ball',
      currentHp: 100,
      maxHp: 100,
      status: '',
    });
    assert.equal(master.caught, true);

    // Authentic GBA: Espeon/Umbreon/Vaporeon/etc. strictly require their Evolution Stones; Sylveon requires a Fairy move!
    const eevee = createRogueMon({ speciesId: 'eevee', level: 36, customMoves: ['Tackle', 'Quick Attack'] });
    assert.deepEqual(getMonPendingEvoIds(eevee), []);
    const stoneBranches = getItemEvolutionsForMon('eevee');
    assert.ok(stoneBranches.some((b) => b.targetSpeciesId === 'vaporeon' && b.itemId === 'water-stone'));
    assert.ok(stoneBranches.some((b) => b.targetSpeciesId === 'umbreon' && b.itemId === 'moon-stone'));
    assert.equal(evolveRogueMon(eevee, 'umbreon', true, 'moon-stone'), true);
    assert.equal(eevee.speciesId, 'umbreon');

    const mon = createRogueMon({ speciesId: 'torchic', level: 8 });
    applyExpGain(mon, 5000, 25);
    if (mon.pendingLearnMoves && mon.pendingLearnMoves.length > 0) {
      const targetMove = mon.pendingLearnMoves[0];
      assert.equal(learnOrReplaceMove(mon, targetMove, 0), true);
      assert.equal(mon.moves[0].id, targetMove);
    }
  });

  test('RogueBattleSession enforces curse_no_battle_heal and parses held-item logs', () => {
    const s = new RogueBattleSession(
      [createRogueMon({ speciesId: 'gardevoir', level: 50, item: 'Life Orb', customMoves: ['Moonblast'] })],
      [createRogueMon({ speciesId: 'garchomp', level: 50, item: 'Focus Sash', customMoves: ['Stealth Rock'] })],
      {
        kind: 'TRAINER',
        enemyName: '测试训练家',
        levelCap: 60,
        activeCurses: ['curse_no_battle_heal'],
      }
    );

    const healBlocked = s.submitAction({ type: 'heal', itemId: 'potion' });
    assert.ok(healBlocked.logs.some((l) => l.text.includes('禁药诅咒')));

    const afterTurn = s.submitAction({ type: 'move', moveSlot: 1 });
    assert.ok(afterTurn.logs.some((l) => l.text.includes('生命宝珠') || l.text.includes('气势披带')));
  });

  test('dynamic wild, legendary, typed boss, rental team, and gameshow generators succeed', () => {
    const kanto = POKEDEX_VARIANTS.find((v) => v.key === 'POKEDEX_VARIANT_KANTO_RBY')!;
    const wild = generateWildEncounter({
      seed: 'UNIT-KANTO',
      pokedexVariant: kanto.key,
      stage: 0,
      levelCap: 15,
      diffBonus: 0,
      roomType: 'ROUTE',
      doubles: false,
      shinyCharm: false,
    });
    assert.ok(kanto.speciesIds.includes(wild.enemyTeam[0].speciesId));

    const legend = generateWildEncounter({
      seed: 'UNIT-LEGEND',
      pokedexVariant: 'POKEDEX_VARIANT_HOENN_RSE',
      stage: 10,
      levelCap: 100,
      diffBonus: 0,
      roomType: 'LEGENDARY',
      doubles: false,
      shinyCharm: false,
    });
    assert.equal(isLegendaryOrMythicalSpecies(legend.enemyTeam[0].speciesId), true);

    const champ = generateTrainerEncounter({
      seed: 'UNIT-CHAMP',
      pokedexVariant: 'POKEDEX_VARIANT_ROGUE_MODERN',
      stage: 13,
      levelCap: 100,
      diffBonus: 2,
      roomType: 'BOSS',
      doubles: true,
    });
    assert.equal(champ.enemyTeam.length, 6);
    assert.ok(champ.enemyTeam.every((m) => Boolean(m.item)));

    const rental = generateRentalParty('UNIT-RENTAL', 'POKEDEX_VARIANT_ROGUE_MODERN', 50, 3);
    assert.equal(rental.length, 3);

    const quiz = generateGameshowQuiz('UNIT-QUIZ', 'POKEDEX_VARIANT_ROGUE_MODERN');
    assert.equal(quiz.options.filter((o) => o.isQuizCorrect).length, 1);
  });
});

describe('@rogue/server SQLite ProfileStore persistence', () => {
  test('persists profiles, active runs, and sorted campaign leaderboard in :memory: SQLite', () => {
    const store = new ProfileStore(':memory:');
    try {
      const p = store.createGuest('SQLiteTester');
      assert.equal(p.nickname, 'SQLiteTester');
      assert.deepEqual(p.masteredSpeciesIds, []);

      p.masteredSpeciesIds = ['sceptile', 'gardevoir'];
      store.saveProfile(p);
      const reloaded = store.get(p.id);
      assert.deepEqual(reloaded?.masteredSpeciesIds, ['sceptile', 'gardevoir']);

      store.addLeaderboardEntry({
        profileId: p.id,
        nickname: p.nickname,
        equippedCardId: p.equippedCardId,
        campaignId: 'classic',
        victory: true,
        badges: 14,
        battlesWon: 40,
        monsCaught: 12,
        score: 25000,
        partySpeciesIds: ['sceptile'],
        finishedAt: new Date().toISOString(),
      });
      store.addLeaderboardEntry({
        profileId: p.id,
        nickname: p.nickname,
        equippedCardId: p.equippedCardId,
        campaignId: 'classic',
        victory: false,
        badges: 4,
        battlesWon: 12,
        monsCaught: 3,
        score: 8000,
        partySpeciesIds: ['treecko'],
        finishedAt: new Date().toISOString(),
      });

      const lb = store.getLeaderboard('classic');
      assert.equal(lb.length, 2);
      assert.equal(lb[0].score, 25000);
      assert.equal(lb[1].score, 8000);

      // Phase 9: fresh guest has empty showcase team & profile token verification works
      const fresh = store.createGuest('FreshGuest');
      assert.deepEqual(fresh.bestPartySpeciesIds, []);
      const tok = store.getOrCreateToken(fresh.id);
      assert.equal(store.verifyToken(fresh.id, tok), true);
      assert.equal(store.verifyToken(fresh.id, 'wrong-token'), false);
    } finally {
      store.close();
    }
  });
});

describe('Phase 9 audit remediation regression suite', () => {
  test('Reststop individual evo items appear in BATTLE/FULL & zh_dict has no pre-evo collisions', () => {
    const shopItems = buildReststopShopItems('BATTLE', 'EVO-KEY-CHECK', 1, 3, true, false, {
      partyNeededEvoItems: ['water-stone', 'link-cable'],
    });
    assert.ok(shopItems.some((i) => i.category === 'evo_item' && i.itemKey === 'water-stone'));
    assert.ok(shopItems.some((i) => i.category === 'evo_item' && i.itemKey === 'link-cable'));

    assert.equal(getSpeciesZh('rattata'), '小拉达');
    assert.equal(getSpeciesZh('raticate'), '拉达');
    assert.equal(getSpeciesZh('cleffa'), '皮宝宝');
    assert.equal(getSpeciesZh('clefairy'), '皮皮');
    assert.equal(getSpeciesZh('clefable'), '皮可西');
    assert.equal(getSpeciesZh('jigglypuff'), '胖丁');
    assert.equal(getSpeciesZh('wigglytuff'), '胖可丁');
    assert.equal(getSpeciesZh('pikachuoriginalcap'), '初始帽皮卡丘');
    assert.equal(getSpeciesZh('voltorbhisuian'), '洗翠霹雳电球');
    assert.equal(getSpeciesZh('ninetalesalola'), '阿罗拉九尾');
  });

  test('evolveRogueMon preserves Hidden Ability slot across evolution', () => {
    const torchic = createRogueMon({ speciesId: 'torchic', level: 16 });
    torchic.ability = 'Speed Boost'; // Hidden Ability ('H')
    assert.equal(evolveRogueMon(torchic, 'combusken'), true);
    assert.equal(torchic.ability, 'Speed Boost');
  });

  test('Doubles wild battle allows capture once only 1 living wild enemy remains & curse_release_fainted retains fainted mon for server settlement', () => {
    const party = [
      createRogueMon({ speciesId: 'rayquaza', level: 50, item: 'Leftovers', customMoves: ['Hyper Voice', 'Dragon Claw'] }),
      createRogueMon({ speciesId: 'kyogre', level: 50, customMoves: ['Surf'] }),
    ];
    const wilds = [
      createRogueMon({ speciesId: 'caterpie', level: 5, customMoves: ['Splash'] }),
      createRogueMon({ speciesId: 'weedle', level: 5, customMoves: ['Splash'] }),
    ];
    const s = new RogueBattleSession(party, wilds, {
      kind: 'WILD',
      enemyName: '野生双打',
      levelCap: 60,
      doubles: true,
      activeCurses: ['curse_release_fainted'],
    });
    // Both wilds alive -> cannot catch yet
    assert.equal(s.getSnapshot().canCatch, false);

    // Manually faint 1 enemy & verify export keeps fainted player mon intact for server item return
    party[0].currentHp = 0;
    const synced = s.exportSyncedPartyWithItemRestore();
    assert.equal(synced.party.length, 2, 'client export must keep fainted mons so server applyReleaseOnFaint can return held items');
  });

  test('Quest state machine enforces failedQuestIds guards and starter evolution lineage', () => {
    const trueTactics = QUESTS.find((q) => q.id === 'true_tactics');
    const faithful = QUESTS.find((q) => q.id === 'faithful_partner');
    assert.ok(trueTactics, 'true_tactics quest must exist');

    const run: RunState = {
      id: 'run_q9',
      profileId: 'p9',
      seed: 'Q9',
      status: 'ACTIVE',
      stage: 13,
      badges: 14,
      levelCap: 100,
      difficulty: 'AVERAGE',
      battleFormat: 'SINGLES',
      pokedexVariant: 'POKEDEX_VARIANT_ROGUE_MODERN',
      evilTeamId: 'TEAM_AQUA',
      campaignId: 'standard',
      initialPartnerSpeciesId: 'treecko',
      activeCharms: [],
      activeCurses: [],
      failedQuestIds: [],
      money: 5000,
      party: [createRogueMon({ speciesId: 'sceptile', level: 100 })],
      bag: createInitialRunBag(),
      nodes: [],
      currentNodeId: null,
      completedNodeIds: [],
      stats: { battlesWon: 35, monsCaught: 5, shinyCaught: 0, legendsCaught: 0, faintedCount: 1 },
      startedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // Because faintedCount === 1, true_tactics (no-faint challenge) MUST NOT unlock at Hall of Fame
    const hof = evaluateQuestUnlocks(
      [trueTactics, ...(faithful ? [faithful] : [])],
      new Set(),
      'ENTER_HALL_OF_FAME',
      run,
      { getSpeciesLineageIds }
    );
    assert.equal(hof.some((u) => u.questId === 'true_tactics'), false);
    if (faithful) {
      // Sceptile is in treecko's evolution lineage -> faithful_partner SHOULD unlock
      assert.equal(hof.some((u) => u.questId === 'faithful_partner'), true);
    }
  });
});

describe('Phase 10 Battle Gimmicks (Mega / Z-Move / Dynamax / Tera), Healing Flask & Frontier Unlocks', () => {
  test('Challenge Frontier requires first Hall of Fame clear (hallOfFameCount >= 1) to become BUILDABLE', () => {
    assert.equal(
      getTownDistrictStatus([], [], 'challenge_frontier', { hallOfFameCount: 0 }),
      'LOCKED'
    );
    assert.equal(
      getTownDistrictStatus([], [], 'challenge_frontier', { hallOfFameCount: 1 }),
      'BUILDABLE'
    );
    assert.equal(
      getTownDistrictStatus(['challenge_frontier'], [], 'challenge_frontier', { hallOfFameCount: 1 }),
      'BUILT'
    );
  });

  test('Mega Evolution, Z-Move, Dynamax/G-Max, and Terastallization all activate authentically & respect enabledGimmicks gate', () => {
    // 1. Mega Evolution gated off vs gated on
    const zardMegaOff = new RogueBattleSession(
      [createRogueMon({ speciesId: 'charizard', level: 50, item: 'Charizardite X', customMoves: ['Flamethrower'] })],
      [createRogueMon({ speciesId: 'blastoise', level: 50, customMoves: ['Splash'] })],
      { kind: 'TRAINER', enemyName: '测试', levelCap: 60, enabledGimmicks: [] }
    );
    assert.equal(zardMegaOff.getSnapshot().gimmickState?.canMega, false);

    const zardMegaOn = new RogueBattleSession(
      [createRogueMon({ speciesId: 'charizard', level: 50, item: 'Charizardite X', customMoves: ['Flamethrower'] })],
      [createRogueMon({ speciesId: 'blastoise', level: 50, customMoves: ['Splash'] })],
      { kind: 'TRAINER', enemyName: '测试', levelCap: 60, enabledGimmicks: ['mega'] }
    );
    assert.equal(zardMegaOn.getSnapshot().gimmickState?.canMega, true);
    const afterMega = zardMegaOn.submitAction({ type: 'move', moveSlot: 1, gimmick: 'mega' });
    assert.equal(afterMega.playerActive?.speciesId, 'charizardmegax');
    assert.equal(afterMega.playerActive?.isMega, true);
    assert.ok(afterMega.logs.some((l) => l.text.includes('超级进化')));

    // 2. Z-Move activation
    const pikaZ = new RogueBattleSession(
      [createRogueMon({ speciesId: 'pikachu', level: 50, item: 'Electrium Z', customMoves: ['Thunderbolt'] })],
      [createRogueMon({ speciesId: 'snorlax', level: 50, customMoves: ['Splash'] })],
      { kind: 'TRAINER', enemyName: '测试', levelCap: 60, enabledGimmicks: ['zmove'] }
    );
    assert.equal(pikaZ.getSnapshot().gimmickState?.canZMove, true);
    const afterZ = pikaZ.submitAction({ type: 'move', moveSlot: 1, gimmick: 'zmove' });
    assert.ok(afterZ.logs.some((l) => l.text.includes('Z 力量')));
    assert.equal(afterZ.gimmickState?.canZMove, false);

    // 3. Gigantamax / Dynamax activation
    const zardGmax = new RogueBattleSession(
      [createRogueMon({ speciesId: 'charizard', level: 50, item: 'Leftovers', gigantamax: true, customMoves: ['Flamethrower'] })],
      [createRogueMon({ speciesId: 'snorlax', level: 50, customMoves: ['Splash'] })],
      { kind: 'BOSS', enemyName: '馆主', levelCap: 60, enabledGimmicks: ['dynamax'] }
    );
    const preMaxHp = zardGmax.getSnapshot().playerActive!.maxHp;
    assert.equal(zardGmax.getSnapshot().gimmickState?.canDynamax, true);
    const afterDmax = zardGmax.submitAction({ type: 'move', moveSlot: 1, gimmick: 'dynamax' });
    assert.equal(afterDmax.playerActive?.isDynamaxed, true);
    assert.equal(afterDmax.gimmickState?.dynamaxTurnsLeft, 2, 'Dynamax should expose 2 remaining turns after turn 1');
    assert.ok(afterDmax.playerActive!.maxHp > preMaxHp, 'Dynamax should boost max HP');
    assert.ok(afterDmax.logs.some((l) => l.text.includes('极巨化')));

    // 4. Terastallization activation (defensive pure Tera type + 1-per-battle limit)
    const zardTera = new RogueBattleSession(
      [createRogueMon({ speciesId: 'charizard', level: 50, item: 'Leftovers', teraType: 'Water', customMoves: ['Flamethrower'] })],
      [createRogueMon({ speciesId: 'blastoise', level: 50, customMoves: ['Surf'] })],
      { kind: 'TRAINER', enemyName: '测试', levelCap: 60, enabledGimmicks: ['tera'] }
    );
    assert.equal(zardTera.getSnapshot().gimmickState?.canTera, true);
    const afterTera = zardTera.submitAction({ type: 'move', moveSlot: 1, gimmick: 'tera' });
    assert.deepEqual(afterTera.playerActive?.types, ['Water']);
    assert.equal(afterTera.playerActive?.terastallizedType, 'Water');
    assert.equal(afterTera.gimmickState?.canTera, false);
    assert.ok(afterTera.logs.some((l) => l.text.includes('太晶化为【水】属性')));

    // 5. Independent per-gimmick charge (1 charge each, glowing=true / grayed=false),
    // per-mon non-stacking & one-click full recharge via 'gimmick-charge' (星愿充能核, Rival-only drop)!
    const teamAll4 = [
      createRogueMon({ speciesId: 'charizard', level: 50, item: 'Charizardite X', customMoves: ['Flamethrower'] }),
      createRogueMon({ speciesId: 'snorlax', level: 50, customMoves: ['Splash'] }),
      createRogueMon({ speciesId: 'garchomp', level: 50, teraType: 'Dragon', customMoves: ['Splash'] }),
    ];
    const tankFoe = [createRogueMon({ speciesId: 'blissey', level: 100, customMoves: ['Soft-Boiled'] })];
    const coex = new RogueBattleSession(teamAll4, tankFoe, {
      kind: 'BOSS',
      enemyName: '馆主',
      levelCap: 60,
      enabledGimmicks: ['mega', 'zmove', 'dynamax', 'tera'],
      gimmickCharges: { mega: true, zmove: true, dynamax: true, tera: false },
      battleSeed: 'PLAN-B-COEX-1',
    });
    const initCoex = coex.getSnapshot();
    const enabled = initCoex.gimmickState?.enabledInBattle ?? [];
    assert.equal(enabled.includes('dynamax'), true, 'Dynamax must be enabled alongside Tera');
    assert.equal(enabled.includes('tera'), true, 'Tera must be enabled alongside Dynamax');
    assert.deepEqual(initCoex.gimmickState?.charges, { mega: true, zmove: true, dynamax: true, tera: false });

    // Turn 1: Charizard Mega Evolves -> ONLY mega charge flips false; zmove & dynamax stay glowing!
    const t1 = coex.submitAction({ type: 'move', moveSlot: 1, gimmick: 'mega' });
    assert.deepEqual(t1.gimmickCharges, { mega: false, zmove: true, dynamax: true, tera: false });
    assert.equal(t1.gimmickState?.canDynamax, false, 'Already-Mega mon must NOT be allowed to stack Dynamax');

    // Turn 2-3: Switch to Snorlax -> Dynamax flips ONLY dynamax charge false; zmove remains true!
    coex.submitAction({ type: 'switch', partySlot: 2 });
    const t3 = coex.submitAction({ type: 'move', moveSlot: 1, gimmick: 'dynamax' });
    assert.deepEqual(t3.gimmickCharges, { mega: false, zmove: true, dynamax: false, tera: false });
    assert.equal(t3.gimmickState?.canTera, false, 'Dynamaxed mon cannot stack Tera');

    // Turn 4: Switch to Garchomp -> tera started depleted (false), so Tera is locked until recharged!
    const t4 = coex.submitAction({ type: 'switch', partySlot: 3 });
    assert.equal(t4.gimmickState?.charges?.tera, false);
    assert.equal(t4.gimmickState?.canTera, false, 'Depleted tera charge must lock Terastallization');

    // Turn 5: 'gimmick-charge' (星愿充能核) is strictly out-of-battle only (fieldOnly) -> rejected cleanly in battle!
    const turnBeforeCharge = t4.turn;
    const t5 = coex.submitAction({ type: 'heal', itemId: 'gimmick-charge' });
    assert.deepEqual(t5.gimmickCharges, { mega: false, zmove: true, dynamax: false, tera: false });
    assert.equal(t5.gimmickState?.canTera, false, 'Field-only gimmick-charge must NOT recharge in battle');
    assert.equal(t5.turn, turnBeforeCharge, 'Rejected field-only gimmick-charge must NOT consume a battle turn');
    assert.ok(t5.logs.some((l) => l.text.includes('星愿充能核') && l.text.includes('战斗外')));

    // Confirm 星愿充能核 is strictly Rival-only (never sold in Reststop Shop)
    const noChargeShop = buildReststopShopItems('FULL', 'NO-CHARGE-SHOP', 1, 8, true, true, {
      enabledGimmicks: ['mega', 'zmove', 'dynamax', 'tera'],
      partySpeciesIds: ['charizard'],
      partyMoveTypes: ['Fire'],
    });
    assert.equal(noChargeShop.some((i) => i.itemKey === 'gimmick-charge'), false, 'gimmick-charge must NOT be sold in shops');
  });

  test('Reststop shop stocks gimmick items ONLY when corresponding pedestals are active & gimmick quests enforce BagContainsItemsAND/OR', () => {
    const plainShop = buildReststopShopItems('SHOP', 'G-SHOP', 1, 2, false, false, {
      enabledGimmicks: [],
      partySpeciesIds: ['charmander'],
      partyMoveTypes: ['Fire'],
    });
    assert.equal(plainShop.some((i) => i.meta?.gimmickKind), false);

    const fullGimmickShop = buildReststopShopItems('BATTLE', 'G-SHOP', 1, 5, false, true, {
      enabledGimmicks: ['mega', 'zmove', 'dynamax', 'tera'],
      partySpeciesIds: ['charmander'],
      partyMoveTypes: ['Fire'],
    });
    assert.ok(fullGimmickShop.some((i) => i.itemKey === 'charizarditex'), 'Party-aware Mega Stone should appear at Stage 5+ BATTLE reststop');
    assert.ok(fullGimmickShop.some((i) => i.meta?.gimmickKind === 'z_crystal'), 'Z-Crystal should appear');
    assert.ok(fullGimmickShop.some((i) => i.meta?.gimmickKind === 'tera_shard'), 'Tera Shard should appear');
    assert.ok(fullGimmickShop.some((i) => i.meta?.gimmickKind === 'max_mushrooms'), 'Max Mushrooms should appear');

    const gimmickQuestIds = ['gimmick_mega_clear', 'gimmick_all_clear', 'flask_challenge_clear'];
    const targetQuests = ACHIEVEMENTS_CATALOG.filter((q) => gimmickQuestIds.includes(q.id));
    const baseRun: RunState = {
      id: 'run_gm',
      profileId: 'p_gm',
      seed: 'GM',
      status: 'ACTIVE',
      stage: 13,
      badges: 14,
      levelCap: 100,
      difficulty: 'AVERAGE',
      battleFormat: 'SINGLES',
      pokedexVariant: 'POKEDEX_VARIANT_ROGUE_MODERN',
      campaignId: 'standard',
      activeCharms: [],
      activeCurses: [],
      enabledGimmicks: [],
      enemyGimmicksEnabled: false,
      healingFlaskEnabled: false,
      money: 2000,
      party: [createRogueMon({ speciesId: 'charizard', level: 100 })],
      bag: createInitialRunBag(),
      nodes: [],
      currentNodeId: null,
      completedNodeIds: [],
      stats: { battlesWon: 30, monsCaught: 5, shinyCaught: 0, legendsCaught: 0, faintedCount: 0 },
      startedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // Normal run without gimmicks -> ZERO gimmick/flask quests unlock!
    const noneUnlocked = evaluateQuestUnlocks(targetQuests, new Set(), 'ENTER_HALL_OF_FAME', baseRun);
    assert.equal(noneUnlocked.length, 0, 'Normal run must NOT unlock gimmick/flask challenge quests');

    // Run with Mega Ring -> unlocks gimmick_mega_clear ONLY
    const megaUnlocked = evaluateQuestUnlocks(targetQuests, new Set(), 'ENTER_HALL_OF_FAME', {
      ...baseRun,
      enabledGimmicks: ['mega'],
    });
    assert.deepEqual(
      megaUnlocked.map((u) => u.questId),
      ['gimmick_mega_clear']
    );

    // Run with Mega + Enemy Gimmick Bounty Toggle + Healing Flask -> unlocks all 3!
    const allUnlocked = evaluateQuestUnlocks(targetQuests, new Set(), 'ENTER_HALL_OF_FAME', {
      ...baseRun,
      enabledGimmicks: ['mega', 'zmove', 'dynamax', 'tera'],
      enemyGimmicksEnabled: true,
      healingFlaskEnabled: true,
    });
    assert.equal(allUnlocked.length, 3);
    assert.ok(allUnlocked.some((u) => u.questId === 'gimmick_all_clear'));
    assert.ok(allUnlocked.some((u) => u.questId === 'flask_challenge_clear'));
  });
});

describe('Phase 11 Fainting, Switch Identity & Dynamax HP Regression Suite', () => {
  test('Lead faints -> switch in Bench B -> win: ONLY Lead has 0 HP, Bench B survives & gets EXP for ALL enemy KOs', () => {
    const treecko = createRogueMon({
      uid: 'u_treecko',
      speciesId: 'treecko',
      level: 5,
      item: 'Leftovers',
      customMoves: ['Splash'],
    });
    const torchic = createRogueMon({
      uid: 'u_torchic',
      speciesId: 'torchic',
      level: 50,
      item: 'Choice Specs',
      nature: 'Modest',
      customMoves: ['Flamethrower'],
    });
    const mudkip = createRogueMon({
      uid: 'u_mudkip',
      speciesId: 'mudkip',
      level: 20,
      customMoves: ['Water Gun'],
    });

    const torchicStartExp = torchic.exp;
    const treeckoStartExp = treecko.exp;

    const enemy1 = createRogueMon({ speciesId: 'dragonite', level: 40, customMoves: ['Hyper Beam'] });
    const enemy2 = createRogueMon({ speciesId: 'caterpie', level: 10, customMoves: ['Splash'] });
    // Lower enemy1 HP? Actually give enemy1 weak Defense/low HP or let Torchic OHKO enemy1 -> let's use lv 25 Caterpie? No, enemy1 must KO Treecko Lv.5!
    // Level 30 Scyther with Aerial Ace OHKOs Treecko Lv.5 and gets OHKO'd by Torchic Lv.40 Flamethrower!
    const foeA = createRogueMon({ speciesId: 'scyther', level: 30, customMoves: ['Aerial Ace'] });
    const foeB = createRogueMon({ speciesId: 'caterpie', level: 15, customMoves: ['Splash'] });

    const s = new RogueBattleSession([treecko, torchic, mudkip], [foeA, foeB], {
      kind: 'TRAINER',
      enemyName: '换人测试训练家',
      levelCap: 60,
      overLevel: true,
      expAll: false,
    });

    // Turn 1: Treecko uses Splash, Scyther OHKOs Treecko -> forced switch!
    const t1 = s.submitAction({ type: 'move', moveSlot: 1 });
    assert.equal(t1.forceSwitch, true, 'Treecko fainting must trigger forceSwitch');
    assert.equal(t1.faintedInBattle, 1);

    // Switch in Torchic (now slot 2) -> Showdown swaps p1.pokemon to [Torchic, Treecko, Mudkip]!
    const afterSwitch = s.submitAction({ type: 'switch', partySlot: 2 });
    assert.equal(afterSwitch.playerActive?.uid, 'u_torchic', 'HUD active uid must stay Torchic after swap');

    // Torchic OHKOs Scyther -> enemy switches in Caterpie at p2.pokemon[0]!
    const afterKo1 = s.submitAction({ type: 'move', moveSlot: 1 });
    const expAfterKo1 = afterKo1.expGainedTotal;
    assert.ok(expAfterKo1 > 0, 'First enemy KO must award EXP');

    // Torchic OHKOs Caterpie -> WIN!
    const afterKo2 = s.submitAction({ type: 'move', moveSlot: 1 });
    assert.equal(afterKo2.outcome, 'WIN');
    assert.ok(afterKo2.expGainedTotal > expAfterKo1, 'Second enemy KO after enemy switch must ALSO award EXP');
    assert.equal(afterKo2.faintedInBattle, 1);

    const exported = s.exportSyncedPartyWithItemRestore().party;
    assert.equal(exported.length, 3);
    assert.equal(exported[0].uid, 'u_treecko');
    assert.equal(exported[1].uid, 'u_torchic');
    assert.equal(exported[2].uid, 'u_mudkip');

    // CRITICAL ASSERTIONS: Treecko (who fainted) has 0 HP; Torchic & Mudkip (who survived) have >0 HP!
    assert.equal(exported[0].currentHp, 0, 'Fainted Treecko MUST have 0 HP');
    assert.ok(exported[1].currentHp > 0, 'Surviving Torchic MUST NOT be marked 0 HP after swap!');
    assert.ok(exported[2].currentHp > 0, 'Bench Mudkip MUST remain healthy!');

    // EXP went to Torchic (active winner), NOT fainted Treecko!
    assert.equal(exported[0].exp, treeckoStartExp, 'Fainted Treecko must not steal EXP');
    assert.ok(exported[1].exp > torchicStartExp, 'Active Torchic must receive EXP after switching in');
    // Keep unused references clean
    assert.ok(enemy1 && enemy2);
  });

  test('Winning a battle while Dynamaxed restores baseMaxHp instead of permanently doubling maxHp', () => {
    const zard = createRogueMon({
      uid: 'u_zard_dmax',
      speciesId: 'charizard',
      level: 50,
      nature: 'Modest',
      customMoves: ['Flamethrower'],
    });
    const baseMaxHp = zard.maxHp;
    const s = new RogueBattleSession(
      [zard],
      [createRogueMon({ speciesId: 'caterpie', level: 5, customMoves: ['Tackle'] })],
      { kind: 'BOSS', enemyName: '极巨馆主', levelCap: 50, evGain: false, enabledGimmicks: ['dynamax'] }
    );
    const snap = s.submitAction({ type: 'move', moveSlot: 1, gimmick: 'dynamax' });
    assert.equal(snap.outcome, 'WIN');
    const synced = s.exportSyncedPartyWithItemRestore().party[0];
    assert.equal(synced.maxHp, baseMaxHp, 'Post-battle maxHp must remain baseMaxHp, never doubled');
    assert.ok(synced.currentHp > 0 && synced.currentHp <= baseMaxHp);
  });

  test('Progressive unlock gates (difficulty, campaigns, dex/rules, 2-tier flask) & base perks compute accurately', () => {
    assert.equal(isHardDifficultyUnlocked([]), false);
    assert.equal(isDoublesUnlocked([]), false);
    assert.equal(isCampaignsUnlocked([]), false);
    assert.equal(isLabDexRulesUnlocked([]), false);
    assert.equal(isHardDifficultyUnlocked(['town_square_school']), true);
    assert.equal(isDoublesUnlocked(['town_square_school']), true);
    assert.equal(isCampaignsUnlocked(['town_square_school']), false);
    assert.equal(isCampaignsUnlocked(['town_square_school', 'town_square_campaigns']), true);
    assert.equal(isLabDexRulesUnlocked(['town_lab_dex_rules']), true);

    // Progressive Healing Flask capped strictly at 3 charges
    assert.equal(isHealingFlaskUnlocked([]), false);
    assert.equal(getMaxFlaskCharges([]), 0);
    assert.equal(isHealingFlaskUnlocked(['town_berry_flask']), true);
    assert.equal(getMaxFlaskCharges(['town_berry_flask']), 1);
    assert.equal(getMaxFlaskCharges(['town_berry_flask', 'town_berry_flask_plus']), 2);
    assert.equal(
      getMaxFlaskCharges(['town_berry_flask', 'town_berry_flask_plus', 'town_berry_flask_max']),
      3
    );

    // Unified Berry Field yield per cleared stage round
    assert.equal(getBerryYieldPerRound([], []), 0);
    assert.equal(getBerryYieldPerRound(['berry_field'], []), 3);
    assert.equal(getBerryYieldPerRound(['berry_field'], ['town_berry_harvest']), 6);
    assert.equal(
      getBerryYieldPerRound(['berry_field'], ['town_berry_harvest', 'town_berry_harvest_plus']),
      10
    );

    assert.equal(getHubShopDiscount([], []), 1);
    assert.equal(getHubShopDiscount(['marts'], []), 0.95);
    assert.equal(getHubShopDiscount(['marts'], ['hub_marts_stock']), 0.9);

    assert.equal(getHubStartMoneyBonus([], []), 0);
    assert.equal(getHubStartMoneyBonus(['market'], []), 400);
    assert.equal(getHubStartMoneyBonus(['market'], ['hub_market_bank'], { small: 2, large: 1 }), 12400);

    // Plan A individual Frontier gimmick pedestals
    assert.deepEqual(getUnlockedGimmicks([]), []);
    assert.deepEqual(getUnlockedGimmicks(['frontier_gimmick_mega', 'frontier_gimmick_tera']), [
      'mega',
      'tera',
    ]);
  });

  test('In-run Reststop shelves are purely Stage-driven (never locked by Hub Marts) & exclude Bottle Cap (王冠特训)', () => {
    const stage0Shop = buildReststopShopItems('SHOP', 'STAGE-SEED', 1, 0, false, false);
    const stage5Full = buildReststopShopItems('FULL', 'STAGE-SEED', 1, 5, false, false);
    const stage11Shop = buildReststopShopItems('SHOP', 'STAGE-SEED', 1, 11, false, false);

    // Authentic GBA: no in-run Bottle Cap / 王冠特训 anywhere
    assert.equal(stage5Full.some((i) => i.id === 'daycare_iv_boost'), false);
    // Stage 0 SHOP: only Poké Ball (<=200), Potion + Revive, Tier 1 TMs/TRs (never Master Ball or Quick Ball)
    assert.equal(stage0Shop.some((i) => i.itemKey === 'poke-ball'), true);
    assert.equal(stage0Shop.some((i) => i.itemKey === 'quick-ball'), false);
    assert.equal(stage0Shop.some((i) => i.category === 'tm'), true);
    // Stage 5 FULL: TMs, Held Items, Mints, Full Restore all unlock purely by stage!
    assert.equal(stage5Full.some((i) => i.category === 'tm'), true);
    assert.equal(stage5Full.some((i) => i.category === 'held_item'), true);
    assert.equal(stage5Full.some((i) => i.meta?.daycareAction === 'mint'), true);
    assert.equal(stage5Full.some((i) => i.itemKey === 'full-restore'), false); // Stage 5 maxHeal = 2300 < 3000
    // Stage 11 SHOP: Quick/Dusk/Timer/Beast/Master Ball + Full Restore unlock by Stage 11 (E4)!
    assert.equal(stage11Shop.some((i) => i.itemKey === 'quick-ball'), true);
    assert.equal(stage11Shop.some((i) => i.itemKey === 'master-ball'), true);
    assert.equal(stage11Shop.some((i) => i.itemKey === 'full-restore'), true);
  });

  test('Plan A Enemy Gimmicks toggle grants +30% settlement rewards only when enabled', () => {
    const baseRun: RunState = {
      id: 'run_plan_a',
      profileId: 'p_test',
      seed: 'PLAN-A',
      status: 'VICTORY',
      stage: 12,
      badges: 8,
      levelCap: 100,
      difficulty: 'AVERAGE',
      battleFormat: 'SINGLES',
      campaignId: 'standard',
      activeCharms: [],
      activeCurses: [],
      enabledGimmicks: ['mega'],
      enemyGimmicksEnabled: false,
      money: 2000,
      party: [],
      bag: createInitialRunBag(),
      nodes: [],
      currentNodeId: null,
      completedNodeIds: [],
      stats: {
        battlesWon: 20,
        monsCaught: 5,
        shinyCaught: 0,
        legendsCaught: 0,
        faintedCount: 0,
        roomsCleared: 30,
      },
      startedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const normalSettle = calculatePostRunHubRewards(baseRun, true, 10000);
    const boostedSettle = calculatePostRunHubRewards(
      { ...baseRun, enemyGimmicksEnabled: true },
      true,
      10000
    );
    assert.equal(normalSettle.enemyGimmickBonus, undefined);
    assert.equal(boostedSettle.enemyGimmickBonus, true);
    assert.equal(boostedSettle.hubMoneyAwarded, Math.round(normalSettle.hubMoneyAwarded * 1.3));
    assert.equal(boostedSettle.buildingSuppliesAwarded, Math.round(normalSettle.buildingSuppliesAwarded * 1.3));
    assert.equal(boostedSettle.safariBallsAwarded ?? 0, 0);
  });

  test('Dual-currency town curve: buildings cost 0 Gold (long-term Supplies curve) & new guest starts at 0 Supplies / 1000 Gold', () => {
    for (const d of TOWN_DISTRICTS_CATALOG) {
      assert.equal(d.costMoney, 0, `District ${d.id} must cost 0 Gold (Supplies only)`);
    }
    for (const u of HUB_UPGRADES_CATALOG) {
      assert.equal(u.costMoney, 0, `Upgrade ${u.id} must cost 0 Gold (Supplies only)`);
    }
    const totalSupplies =
      TOWN_DISTRICTS_CATALOG.reduce((sum, d) => sum + d.costSupplies, 0) +
      HUB_UPGRADES_CATALOG.reduce((sum, u) => sum + u.costSupplies, 0);
    assert.ok(
      totalSupplies >= 350 && totalSupplies <= 500,
      `Expected ~434 total supplies curve for 20-25 runs, got ${totalSupplies}`
    );

    // Safari Gold shop & Town pre-run supplies catalog sanity
    assert.equal(SAFARI_REFRESH_COST, 300);
    assert.ok(SAFARI_SHOP_CATALOG.some((s) => s.id === 'safari' && s.price === 150 && s.bundlePrice === 650));
    assert.ok(SAFARI_SHOP_CATALOG.some((s) => s.id === 'master' && s.price === 8000));
    assert.equal(TOWN_STYLES_CATALOG.length, 5);
    assert.equal(TOWN_STYLES_CATALOG.find((s) => s.id === 'wooden')?.price, 0);
    assert.ok((TOWN_STYLES_CATALOG.find((s) => s.id === 'champion_hall')?.price ?? 0) >= 30000);

    // Progression gates: Authentic GBA 1-starter in Singles (even with daycare), 2-starter ONLY in Doubles
    assert.equal(getMaxStartPartners([], []), 1);
    assert.equal(getMaxStartPartners(['daycare'], [], 'SINGLES'), 1);
    assert.equal(getMaxStartPartners(['daycare'], [], 'DOUBLES'), 2);
    assert.equal(getMaxStartCharms([]), 0);
    assert.equal(getMaxStartCharms(['frontier_gimmick_mega']), 0);
    assert.equal(getSafariMaxRoamers([]), 5);
    assert.equal(getSafariMaxRoamers(['hub_safari_expand']), 8);
    assert.equal(getSafariNormalPoolLimit([]), 30);
    assert.equal(getSafariNormalPoolLimit(['hub_safari_expand']), 50);
    assert.equal(hasSafariRadar(['hub_safari_radar']), true);

    // Fresh guest profile starts at 0 Supplies, 1000 Gold, starter Safari bag, empty wild pool
    const store = new ProfileStore(':memory:');
    try {
      const p = store.createGuest('EconomyCurveTester');
      assert.equal(p.buildingSupplies, 0);
      assert.equal(p.money, 1000);
      assert.equal(p.safariBag?.safari, 3);
      assert.equal(p.safariBag?.razz, 1);
      assert.deepEqual(p.safariWildPool, []);
      assert.deepEqual(p.pendingPreRunSupplies, []);
      assert.deepEqual(p.unlockedTownStyles, ['wooden']);

      // Legacy migration refunds removed upgrades without loss
      const legacy = {
        ...p,
        hubUpgrades: ['town_market_blender', 'town_lab_starter_iv_plus', 'hub_daycare_partner'] as unknown as typeof p.hubUpgrades,
      };
      const migrated = store.saveProfile(legacy);
      assert.equal(migrated.buildingSupplies, 32); // 8 + 14 + 10 refunded
      assert.equal(migrated.hubUpgrades?.length, 0);
      assert.ok(migrated.townDistricts?.includes('daycare'));
    } finally {
      store.close();
    }
  });

  test('P0 quest trigger bug fixes & smooth linear post-run Building Supplies (no 5-badge freeze)', () => {
    const care = ACHIEVEMENTS_CATALOG.find((q) => q.id === 'care_tactics')!;
    const smart = ACHIEVEMENTS_CATALOG.find((q) => q.id === 'smart_tactics')!;
    const elite = ACHIEVEMENTS_CATALOG.find((q) => q.id === 'elite_four')!;
    const dbl = ACHIEVEMENTS_CATALOG.find((q) => q.id === 'doubles_champion')!;
    assert.ok(care && smart && elite && dbl);

    const makeRun = (overrides: Partial<RunState>): RunState => ({
      id: 'run_q',
      profileId: 'p1',
      seed: 'Q-FIX',
      status: 'ACTIVE',
      stage: 0,
      badges: 1,
      levelCap: 25,
      difficulty: 'AVERAGE',
      battleFormat: 'SINGLES',
      campaignId: 'standard',
      activeCharms: [],
      activeCurses: [],
      money: 2000,
      party: [createRogueMon({ speciesId: 'treecko', level: 20 })],
      initialStarterSpeciesId: 'treecko',
      bag: createInitialRunBag(),
      nodes: [],
      currentNodeId: null,
      completedNodeIds: [],
      stats: {
        battlesWon: 5,
        monsCaught: 0,
        shinyCaught: 0,
        legendsCaught: 0,
        faintedCount: 0,
        partnerFainted: false,
        roomsCleared: 6,
      },
      startedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      ...overrides,
    });

    // care_tactics must NOT trigger at 1 badge, MUST trigger at 4 badges (and reject partnerFainted!)
    assert.equal(evaluateQuestUnlocks([care], new Set(), 'EARN_BADGE', makeRun({ badges: 1 })).length, 0);
    assert.equal(evaluateQuestUnlocks([care], new Set(), 'EARN_BADGE', makeRun({ badges: 4 })).length, 1);

    // smart_tactics must NOT trigger at 7 badges, MUST trigger at 8 badges
    assert.equal(evaluateQuestUnlocks([smart], new Set(), 'EARN_BADGE', makeRun({ badges: 7 })).length, 0);
    assert.equal(evaluateQuestUnlocks([smart], new Set(), 'EARN_BADGE', makeRun({ badges: 8 })).length, 1);

    // elite_four must NOT trigger at 9 badges, MUST trigger at 12 badges
    assert.equal(evaluateQuestUnlocks([elite], new Set(), 'EARN_BADGE', makeRun({ badges: 9 })).length, 0);
    assert.equal(evaluateQuestUnlocks([elite], new Set(), 'EARN_BADGE', makeRun({ badges: 12 })).length, 1);

    // doubles_champion must reject SINGLES and accept DOUBLES
    assert.equal(
      evaluateQuestUnlocks([dbl], new Set(), 'ENTER_HALL_OF_FAME', makeRun({ battleFormat: 'SINGLES' })).length,
      0
    );
    assert.equal(
      evaluateQuestUnlocks([dbl], new Set(), 'ENTER_HALL_OF_FAME', makeRun({ battleFormat: 'DOUBLES' })).length,
      1
    );

    // All curated achievements have positive gold rewards and valid 4-category taxonomy (96 permanent + 1 seasonal)
    assert.equal(ACHIEVEMENTS_CATALOG.length, 97);
    assert.equal(ACHIEVEMENTS_CATALOG.filter((q) => !q.flags.includes('SEASONAL_EVENT')).length, 96);
    for (const q of ACHIEVEMENTS_CATALOG) {
      assert.ok(computeQuestRewards(q).money > 0, `Achievement ${q.id} must grant Gold`);
    }

    // Rainbow Mode achievement (Taste the Rainbow) + rewards + +15% leaderboard score modifier
    const rainbowAch = ACHIEVEMENTS_CATALOG.find((q) => q.id === 'taste_the_rainbow')!;
    assert.ok(rainbowAch, 'taste_the_rainbow achievement must exist');
    assert.equal(
      evaluateQuestUnlocks([rainbowAch], new Set(), 'ENTER_HALL_OF_FAME', makeRun({ configLab: { expAll: true, overLevel: false, rainbowMode: false } })).length,
      0
    );
    assert.equal(
      evaluateQuestUnlocks([rainbowAch], new Set(), 'ENTER_HALL_OF_FAME', makeRun({ configLab: { expAll: true, overLevel: false, rainbowMode: true } })).length,
      1
    );
    const rainbowRew = computeQuestRewards(rainbowAch);
    assert.equal(rainbowRew.money, 10000);
    assert.equal(rainbowRew.supplies, 18);
    assert.equal(rainbowRew.titleId, 'title_rainbow_walker');
    assert.equal(rainbowRew.frameId, 'rainbow_shuffle');
    assert.equal(rainbowRew.badgeId, 'badge_rainbow');
    const rbScore = calculateRunScoreBreakdown(
      makeRun({
        status: 'VICTORY',
        badges: 13,
        stage: 13,
        configLab: { expAll: true, overLevel: false, evGain: true, releaseOnFaint: true, rainbowMode: true },
      })
    );
    assert.equal(
      rbScore.additiveModifiers.some((m) => m.labelZh === '彩虹模式'),
      false,
      'Rainbow Mode is a fun shuffle mode with 0% score inflation (rewards via achievement & cosmetics)'
    );

    // Smooth linear post-run supplies: 5 < 6 < 7 < 8 badges (no 5-badge freeze!) & victory = 15
    const s5 = calculatePostRunHubRewards(makeRun({ badges: 5, stage: 5 }), false, 5000).buildingSuppliesAwarded;
    const s6 = calculatePostRunHubRewards(makeRun({ badges: 6, stage: 6 }), false, 6000).buildingSuppliesAwarded;
    const s8 = calculatePostRunHubRewards(makeRun({ badges: 8, stage: 8 }), false, 8000).buildingSuppliesAwarded;
    const sWin = calculatePostRunHubRewards(makeRun({ badges: 13, stage: 13 }), true, 20000).buildingSuppliesAwarded;
    assert.equal(s5, 5);
    assert.equal(s6, 6);
    assert.equal(s8, 8);
    assert.equal(sWin, 15);
  });

  test('Unique Lab Signal uses isolated sub-seed RNG (zero drift on main encounter RNG) and returns triggeredUniqueSignalId', () => {
    const sig = UNIQUE_LAB_SIGNALS_CATALOG[0]!; // Surfing Pikachu
    const base = generateWildEncounter({
      seed: 'SEED-ISOLATION-TEST-42',
      pokedexVariant: 'POKEDEX_VARIANT_ROGUE_MODERN',
      stage: 2,
      levelCap: 35,
      diffBonus: 0,
      roomType: 'ROUTE',
      subType: 'AVERAGE',
      routeTypeHint: 'Grass',
      doubles: false,
      shinyCharm: false,
    });
    const withSignalMiss = generateWildEncounter({
      seed: 'SEED-ISOLATION-TEST-42',
      pokedexVariant: 'POKEDEX_VARIANT_ROGUE_MODERN',
      stage: 2,
      levelCap: 35,
      diffBonus: 0,
      roomType: 'ROUTE',
      subType: 'AVERAGE',
      routeTypeHint: 'Grass',
      doubles: false,
      shinyCharm: false,
      uniqueSignals: [sig],
      uniqueRollChance: 0, // force miss to prove zero RNG drift on main stream
    });
    assert.equal(withSignalMiss.triggeredUniqueSignalId, undefined);
    assert.equal(withSignalMiss.enemyTeam[0].speciesId, base.enemyTeam[0].speciesId);
    assert.equal(withSignalMiss.enemyTeam[0].nature, base.enemyTeam[0].nature);
    assert.equal(withSignalMiss.enemyTeam[0].ability, base.enemyTeam[0].ability);
    assert.equal(withSignalMiss.enemyTeam[0].shiny, base.enemyTeam[0].shiny);
    assert.deepEqual(withSignalMiss.enemyTeam[0].ivs, base.enemyTeam[0].ivs);
    assert.deepEqual(
      withSignalMiss.enemyTeam[0].moves.map((m) => m.id),
      base.enemyTeam[0].moves.map((m) => m.id)
    );

    const withSignalHit = generateWildEncounter({
      seed: 'SEED-ISOLATION-TEST-42',
      pokedexVariant: 'POKEDEX_VARIANT_ROGUE_MODERN',
      stage: 2,
      levelCap: 35,
      diffBonus: 0,
      roomType: 'WILD_DEN',
      doubles: false,
      shinyCharm: false,
      uniqueSignals: [sig],
      uniqueRollChance: 1, // force hit
    });
    assert.equal(withSignalHit.triggeredUniqueSignalId, sig.id);
    assert.equal(withSignalHit.enemyTeam[0].speciesId, sig.speciesId);
    assert.equal(withSignalHit.enemyTeam[0].ability, sig.ability);
    assert.equal(withSignalHit.enemyTeam[0].moves[0].id, sig.signatureMoveId);
  });

  test('Batch 1 Battle Engine: authentic base PP (no 1.6x inflation), Struggle at 0 PP, ability immunities & revive pokemonLeft', () => {
    const gible = createRogueMon({
      uid: 'u_gible_pp',
      speciesId: 'gible',
      level: 12,
      customMoves: ['Tackle', 'Dragon Breath', 'Dragon Dance', 'Earthquake'],
    });
    const foe = createRogueMon({
      speciesId: 'gastly', // Levitate -> immune to Ground!
      level: 12,
      customMoves: ['Lick'],
    });
    foe.ability = 'Levitate';

    const session = new RogueBattleSession([gible], [foe], {
      kind: 'WILD',
      enemyName: '野生 鬼斯',
      levelCap: 15,
      battleSeed: 'BATCH1-PP-SEED',
    });
    const snap = session.getSnapshot();
    const tackle = snap.availableMoves.find((m) => m.id === 'tackle')!;
    const dBreath = snap.availableMoves.find((m) => m.id === 'dragonbreath')!;
    const dDance = snap.availableMoves.find((m) => m.id === 'dragondance')!;
    const eq = snap.availableMoves.find((m) => m.id === 'earthquake')!;

    assert.equal(tackle.maxPp, 35, 'Tackle maxPp must stay 35, NOT 56 (1.6x Showdown PP Max)');
    assert.equal(dBreath.maxPp, 20, 'Dragon Breath maxPp must stay 20, NOT 32');
    assert.equal(dDance.maxPp, 20, 'Dragon Dance maxPp must stay 20, NOT 32');
    assert.equal(eq.effectiveness, 0, 'Earthquake vs Levitate Gastly must show 0x immunity');

    // Struggle at 0 PP must remain clickable (disabled === false)
    const zeroPpMon = createRogueMon({
      uid: 'u_zero_pp',
      speciesId: 'snorlax',
      level: 30,
      customMoves: ['Tackle'],
    });
    zeroPpMon.moves[0].pp = 0;
    const struggleSession = new RogueBattleSession(
      [zeroPpMon],
      [createRogueMon({ speciesId: 'magikarp', level: 5, customMoves: ['Splash'] })],
      { kind: 'WILD', enemyName: '野生 鲤鱼王', levelCap: 35, battleSeed: 'STRUGGLE-TEST' }
    );
    const struggleSnap = struggleSession.getSnapshot();
    assert.equal(struggleSnap.availableMoves[0].id, 'struggle');
    assert.equal(struggleSnap.availableMoves[0].disabled, false, 'Struggle must NOT be disabled at 0 PP');
    const afterStruggle = struggleSession.submitAction({ type: 'move', moveSlot: 1 });
    assert.ok(afterStruggle.turn >= 2 || afterStruggle.outcome === 'WIN');

    // Revive increments pokemonLeft so battle continues instead of false defeat
    const leadMon = createRogueMon({ uid: 'u_lead_rev', speciesId: 'magikarp', level: 5, customMoves: ['Splash'] });
    const faintedBench = createRogueMon({ uid: 'u_bench_rev', speciesId: 'charizard', level: 40, customMoves: ['Flamethrower'] });
    faintedBench.currentHp = 0;
    const revSession = new RogueBattleSession(
      [leadMon, faintedBench],
      [createRogueMon({ speciesId: 'pikachu', level: 15, customMoves: ['Quick Attack'] })],
      { kind: 'TRAINER', enemyName: '测试训练家', levelCap: 50, battleSeed: 'REVIVE-TEST' }
    );
    const afterRev = revSession.submitAction({ type: 'heal', itemId: 'revive' });
    const benchView = afterRev.playerParty.find((p) => p.uid === 'u_bench_rev')!;
    assert.equal(benchView.fainted, false, 'Revive must revive fainted bench mon');
    assert.ok(benchView.hp > 0);
    assert.notEqual(afterRev.outcome, 'LOSE', 'Battle must not falsely end in LOSE after reviving bench mon');
  });

  test('Batch 1 Tera persistence across switch-out, Doubles 2v2 Helping Hand & fainted evo guard', () => {
    const zard = createRogueMon({ uid: 'u_tera_zard', speciesId: 'charizard', level: 50, customMoves: ['Flamethrower'] });
    const blastoise = createRogueMon({ uid: 'u_tera_blast', speciesId: 'blastoise', level: 50, customMoves: ['Surf'] });
    zard.teraType = 'Water';
    const foe = createRogueMon({ speciesId: 'snorlax', level: 40, customMoves: ['Splash'] });
    const teraSession = new RogueBattleSession([zard, blastoise], [foe], {
      kind: 'TRAINER',
      enemyName: '太晶测试',
      levelCap: 55,
      enabledGimmicks: ['tera'],
      battleSeed: 'TERA-SWITCH-TEST',
    });
    const t1 = teraSession.submitAction({ type: 'move', moveSlot: 1, gimmick: 'tera' });
    assert.deepEqual(t1.playerActive?.types, ['Water']);
    // Switch out to Blastoise then back to Charizard -> Water Tera type MUST persist!
    teraSession.submitAction({ type: 'switch', partySlot: 2 });
    const backIn = teraSession.submitAction({ type: 'switch', partySlot: 2 });
    assert.equal(backIn.playerActive?.uid, 'u_tera_zard');
    assert.deepEqual(backIn.playerActive?.types, ['Water'], 'Terastallized type must survive switch-out & switch-in');

    // Doubles battle with Helping Hand (adjacentAlly) + Enemy Dynamax must NOT crash
    const d1 = createRogueMon({ uid: 'u_d1', speciesId: 'pikachu', level: 30, customMoves: ['Helping Hand', 'Thunderbolt'] });
    const d2 = createRogueMon({ uid: 'u_d2', speciesId: 'charizard', level: 30, customMoves: ['Heat Wave', 'Flamethrower'] });
    const e1 = createRogueMon({ speciesId: 'squirtle', level: 20, customMoves: ['Water Gun'] });
    const e2 = createRogueMon({ speciesId: 'bulbasaur', level: 20, customMoves: ['Vine Whip'] });
    const dblSession = new RogueBattleSession([d1, d2], [e1, e2], {
      kind: 'BOSS',
      enemyName: '双打测试馆主',
      levelCap: 35,
      doubles: true,
      enabledGimmicks: ['dynamax'],
      enemyGimmicksEnabled: true,
      battleSeed: 'DOUBLES-TEST',
    });
    dblSession.submitAction({ type: 'move', moveSlot: 1 }); // Helping Hand (adjacentAlly)
    const afterDbl = dblSession.submitAction({ type: 'move', moveSlot: 1, targetSlot: 1 }); // Heat Wave
    assert.ok(afterDbl.turn >= 2 || afterDbl.outcome === 'WIN');

    // Fainted mon must NEVER evolve and self-revive
    const faintedChar = createRogueMon({ speciesId: 'charmander', level: 20 });
    faintedChar.currentHp = 0;
    assert.equal(evolveRogueMon(faintedChar, 'charmeleon'), false, 'Fainted mon must not evolve');
    assert.equal(faintedChar.currentHp, 0);
  });

  test('Batch 2 Determinism, Box Legends in 3-Legend schedule & GBA Safari egg species devolution', () => {
    const plan = createRunLegendaryPlan('BOX-LEGEND-SEED', 'POKEDEX_VARIANT_ROGUE_MODERN');
    assert.equal(plan.legendarySpeciesIds.length, 6);
    assert.equal(new Set(plan.legendarySpeciesIds).size, 6);

    // GBA Rogue_GetEggSpecies devolution
    assert.equal(getBaseEggSpeciesId('garchomp'), 'gible');
    assert.equal(getBaseEggSpeciesId('charizard'), 'charmander');
    assert.equal(getBaseEggSpeciesId('pikachu'), 'pichu');
    assert.equal(getBaseEggSpeciesId('rayquaza'), 'rayquaza');

    // Deterministic UID & IVs when rng is supplied
    const mA = createRogueMon({ speciesId: 'gible', level: 12, perfectIvCount: 3, rng: createEncounterRng('DET-MON-1') });
    const mB = createRogueMon({ speciesId: 'gible', level: 12, perfectIvCount: 3, rng: createEncounterRng('DET-MON-1') });
    assert.equal(mA.uid, mB.uid);
    assert.deepEqual(mA.ivs, mB.ivs);
  });

  test('Batch 3 Evo Stone item/trade-only gate, Lv.1 high-power filter & 3-tier TM/Held/Gimmick pacing', () => {
    // Pure level-up evolution (Gible -> Gabite) MUST be rejected by Evo Stone!
    assert.deepEqual(getItemEvolutionIds('gible'), []);
    const gible = createRogueMon({ speciesId: 'gible', level: 10 });
    assert.equal(evolveRogueMon(gible, 'gabite', true), false, 'Evo Stone must NOT skip pure level-up evolution');
    assert.equal(gible.speciesId, 'gible');

    // Item evolution (Eevee -> Vaporeon, Growlithe -> Arcanine) MUST be accepted by Evo Stone!
    assert.ok(getItemEvolutionIds('eevee').includes('vaporeon'));
    const eevee = createRogueMon({ speciesId: 'eevee', level: 12 });
    assert.equal(evolveRogueMon(eevee, 'vaporeon', true), true);
    assert.equal(eevee.speciesId, 'vaporeon');

    // Evolving Growlithe Lv.15 to Arcanine must NOT auto-learn 120-BP Lv.1 Flare Blitz
    const growlithe = createRogueMon({ speciesId: 'growlithe', level: 15 });
    assert.equal(evolveRogueMon(growlithe, 'arcanine', true), true);
    assert.equal(
      growlithe.moves.some((m) => m.id === 'flareblitz'),
      false,
      'Low-level Arcanine must not auto-learn Lv.1 120-BP Flare Blitz'
    );

    // Stage 0 SHOP & BATTLE reststop authentic GBA division
    const stage0Shop = buildReststopShopItems('SHOP', 'S0-SHOP', 1, 0, true, true, {
      enabledGimmicks: ['mega', 'zmove', 'dynamax', 'tera'],
      partySpeciesIds: ['charizard'],
      partyMoveTypes: ['Fire'],
    });
    assert.equal(stage0Shop.some((i) => i.id === 'service_heal_all'), false, 'SHOP must not have free heal');
    assert.equal(stage0Shop.some((i) => i.isRare), false, 'SHOP must not sell gimmick/rare gear');
    const stage0Tms = stage0Shop.filter((i) => i.category === 'tm');
    assert.ok(stage0Tms.length > 0, 'Stage 0 SHOP must offer Tier 1 TMs');
    for (const tm of stage0Tms) {
      const meta = TM_CATALOG.find((t) => t.moveId === tm.itemKey);
      assert.equal(meta?.tier, 1, `Stage 0 SHOP TM ${tm.itemKey} must be Tier 1`);
    }

    const stage0Battle = buildReststopShopItems('BATTLE', 'S0-BATTLE', 1, 0, true, false);
    assert.equal(stage0Battle.some((i) => i.id === 'service_heal_all'), false, 'BATTLE must not have free heal');
    assert.ok(stage0Battle.some((i) => i.category === 'held_item'), 'BATTLE offers Held Items');
    assert.ok(stage0Battle.some((i) => i.category === 'evo_item'), 'BATTLE offers Individual Evo Items');

    const stage2Daycare = buildReststopShopItems('DAYCARE', 'S2-DAY', 1, 2, true, true);
    assert.equal(stage2Daycare.some((i) => i.id === 'service_heal_all'), true, 'DAYCARE keeps free heal');
    assert.ok(stage2Daycare.some((i) => i.meta?.daycareAction === 'mint'), 'DAYCARE sells Mints');

    for (let i = 0; i < 30; i++) {
      const s0Drop = pickStageHeldItem(0, `DROP-S0-${i}`);
      assert.equal(s0Drop.tier, 1, `Stage 0 drop ${s0Drop.id} must be Tier 1`);
    }
  });
});

describe('Phase 12 GBA Full Item & Unlock System Alignment Suite', () => {
  test('Curated Achievement rewards grant Titles/Badges/Cards & Mastery unlocks Mega/Z/Tera catalogs', () => {
    const champ = ACHIEVEMENTS_CATALOG.find((q) => q.id === 'champion');
    assert.ok(champ, 'champion achievement must exist');
    const chRew = computeQuestRewards(champ);
    assert.equal(chRew.titleId, 'title_hof_rookie');
    assert.equal(chRew.cardId, 'steven');

    const trueLegend = ACHIEVEMENTS_CATALOG.find((q) => q.id === 'true_legend');
    assert.ok(trueLegend, 'true_legend achievement must exist');
    assert.equal(computeQuestRewards(trueLegend).titleId, 'title_legend_catcher');

    // Mastery unlocks: Groudon -> Red Orb, Zacian -> Rusted Sword, Mimikyu -> Mimikium Z, Charizard -> X/Y stones
    assert.ok(getMasteryUnlockItemsForSpecies('groudon').includes('redorb'));
    assert.ok(getMasteryUnlockItemsForSpecies('zacian').includes('rustedsword'));
    assert.ok(getMasteryUnlockItemsForSpecies('mimikyu').includes('mimikiumz'));
    assert.ok(getMasteryUnlockItemsForSpecies('charizard').includes('charizarditex'));
    assert.ok(MEGA_STONES_CATALOG.length >= 49);
    assert.ok(Z_CRYSTALS_CATALOG.length >= 34);
    assert.ok(TERA_SHARDS_CATALOG.some((t) => t.id === 'terashard_stellar'));
    assert.ok(HELD_ITEMS_CATALOG.length >= 70);
    assert.ok(EVO_ITEMS_CATALOG.some((e) => e.id === 'alola-stone'));
  });

  test('Hub Bag snapshot carry-in restores intact after run & respects bagWipe toggle', () => {
    const hubBag = createEmptyHubBag();
    hubBag.balls['ultra-ball'] = 5;
    hubBag.heldItems['leftovers'] = 1;
    hubBag.tms.push('earthquake');
    hubBag.evoItems['fire-stone'] = 2;
    hubBag.coinCases = { small: 2, large: 1 };

    const carried = createRunBagFromHubSnapshot(hubBag, false);
    assert.equal(carried.balls['ultra-ball'], 5);
    assert.equal(carried.heldItems?.leftovers, 1);
    assert.equal(carried.tms?.earthquake, 1);
    assert.equal(carried.evoItems?.['fire-stone'], 2);

    // Consuming inside run NEVER mutates Hub Bag!
    carried.balls['ultra-ball'] = 0;
    delete carried.heldItems?.leftovers;
    assert.equal(hubBag.balls['ultra-ball'], 5);
    assert.equal(hubBag.heldItems.leftovers, 1);

    // bagWipe=true starts clean basic bag
    const wiped = createRunBagFromHubSnapshot(hubBag, true);
    assert.equal(wiped.balls['poke-ball'], 5);
    assert.equal(wiped.balls['ultra-ball'], 0);
    assert.equal(wiped.heals.potion, 1);
    assert.equal(Object.keys(wiped.tms ?? {}).length, 0);

    // Hub Mart catalog gates by Hub Mart upgrades & unlockedShopItems
    const store = new ProfileStore(':memory:');
    try {
      const p = store.createGuest('HubMartTester');
      p.townDistricts = ['town_square', 'prof_lab', 'safari_zone', 'marts', 'market'];
      p.hubUpgrades = ['hub_marts_stock', 'town_marts_pokeballs', 'town_marts_pokeballs_plus', 'town_marts_tms', 'town_marts_held', 'hub_market_bank'];
      p.unlockedShopItems = ['master-ball', 'redorb', 'sitrusberry'];
      const mart = buildHubMartCatalog(p);
      assert.ok(mart.some((e) => e.itemKey === 'master-ball'), 'Quest-unlocked Master Ball appears in Hub Mart');
      assert.ok(mart.some((e) => e.itemKey === 'redorb'), 'Mastery-unlocked Red Orb appears in Hub Mart');
      assert.ok(mart.some((e) => e.category === 'coin_case' && e.itemKey === 'large'), 'Bank sells reusable Large Coin Case');
    } finally {
      store.close();
    }
  });

  test('Real @pkmn/sim learnset compatibility, Egg/Tutor moves, Form Changers, 50-TR roll & Dark Deal pairing', () => {
    assert.equal(canSpeciesLearnMove('charizard', 'flamethrower'), true);
    assert.equal(canSpeciesLearnMove('charizard', 'surf'), false);
    assert.equal(canSpeciesLearnMove('mew', 'surf'), true);

    const charmander = createRogueMon({ speciesId: 'charmander', level: 10 });
    const tutorMoves = getSpeciesTutorMoves(charmander);
    assert.ok(tutorMoves.length > 0, 'Charmander should have authentic Egg/Tutor moves');

    const rotom = createRogueMon({ speciesId: 'rotom', level: 30 });
    assert.equal(changeRogueMonForm(rotom, 'rotomwash'), true);
    assert.equal(rotom.speciesId, 'rotomwash');
    assert.ok(rotom.moves.some((m) => m.id === 'hydropump'), 'Rotom-Wash auto-grants Hydro Pump');

    const trPool = rollRunTrPool('TR-TEST-SEED');
    assert.equal(trPool.length, 50);
    assert.deepEqual(trPool, rollRunTrPool('TR-TEST-SEED'), '50-TR pool is deterministic by run seed');

    const deal = rollDarkDealOffering('DEAL-SEED-1', [], []);
    assert.equal(deal.charms.length, 3);
    const charmPairs = new Set(deal.charms.map((c) => c.pairedEffect).filter(Boolean));
    assert.equal(charmPairs.has(deal.hiddenCurse.pairedEffect), false, 'Dark Deal curse never matches offered charm effect');
  });

  test('Hub Cultivation & Commerce: Coin Case start-money bonus & ProfileStore partner item/customMoveIds persistence', () => {
    const baseBonus = getHubStartMoneyBonus(['town_square', 'market'], ['hub_market_bank']);
    const withCases = getHubStartMoneyBonus(
      ['town_square', 'market'],
      ['hub_market_bank'],
      { small: 3, large: 2 }
    );
    assert.equal(withCases - baseBonus, 3 * 1000 + 2 * 10000, 'Coin Cases add 1000/small + 10000/large to start money');

    const store = new ProfileStore(':memory:');
    try {
      const p = store.createGuest('CultivatePersistence');
      p.hubBag = createEmptyHubBag();
      p.hubBag.tms.push('flamethrower');
      p.hubBag.heldItems.leftovers = 2;
      p.hubBag.coinCases = { small: 2, large: 1 };
      p.safariMons = [
        {
          uid: 'mon_a',
          speciesId: 'charmander',
          dexNum: 4,
          name: 'Charmander',
          nature: 'Timid',
          ability: 'Blaze',
          ivs: { hp: 31, atk: 12, def: 20, spa: 31, spd: 25, spe: 31 },
          shiny: false,
          pokeball: 'poke-ball',
          item: 'Choice Specs',
          customMoveIds: ['flamethrower', 'dragonpulse', 'ember', 'growl'],
          caughtAt: new Date().toISOString(),
        },
      ];
      store.saveProfile(p);
      const reloaded = store.get(p.id)!;
      assert.equal(reloaded.safariMons?.[0].item, 'Choice Specs');
      assert.deepEqual(reloaded.safariMons?.[0].customMoveIds, ['flamethrower', 'dragonpulse', 'ember', 'growl']);
      assert.deepEqual(reloaded.hubBag?.tms, ['flamethrower']);
      assert.equal(reloaded.hubBag?.heldItems.leftovers, 2);
      assert.equal(reloaded.hubBag?.coinCases.small, 2);
      assert.equal(reloaded.hubBag?.coinCases.large, 1);
    } finally {
      store.close();
    }
  });
});

describe('Phase 13 In-Run Audit Remediation Suite (Crit/Items/Sleep, Evolutions, Shiny, Party UX)', () => {
  test('Batch 1: charm_crit does NOT inject +2 focusenergy, Dire Hit & X-Attack work at full HP, and pre-battle Sleep wakes up', () => {
    const lead = createRogueMon({
      uid: 'u_crit_lead',
      speciesId: 'scizor',
      level: 50,
      customMoves: ['Bullet Punch', 'Swords Dance'],
    });
    const foe = createRogueMon({ speciesId: 'snorlax', level: 50, customMoves: ['Splash'] });
    const session = new RogueBattleSession([lead], [foe], {
      kind: 'TRAINER',
      enemyName: '暴击测试',
      levelCap: 55,
      activeCharms: ['charm_crit'],
      battleSeed: 'CRIT-CHARM-TEST',
    });
    const initSnap = session.getSnapshot();
    assert.equal(
      initSnap.playerActives[0]?.volatiles?.some((v) => v.id === 'focusenergy'),
      false,
      'charm_crit must NOT inject +2 focusenergy volatile'
    );
    // Dire Hit at 100% HP must succeed and apply focusenergy
    const afterDire = session.submitAction({ type: 'heal', itemId: 'dire-hit' });
    assert.equal(
      afterDire.playerActives[0]?.volatiles?.some((v) => v.id === 'focusenergy'),
      true,
      'dire-hit must work at full HP and grant focusenergy'
    );
    // X-Attack at 100% HP must succeed and grant +2 atk
    const afterXAtk = session.submitAction({ type: 'heal', itemId: 'x-attack' });
    assert.equal(afterXAtk.playerActives[0]?.boosts?.atk, 2, 'x-attack must grant +2 atk');

    // Pre-battle Sleep MUST wake up within 4 turns (never NaN infinite sleep!)
    const sleeper = createRogueMon({
      uid: 'u_sleeper',
      speciesId: 'snorlax',
      level: 50,
      customMoves: ['Tackle'],
    });
    sleeper.status = 'slp';
    const sleepyFoe = createRogueMon({ speciesId: 'blissey', level: 50, customMoves: ['Splash'] });
    const slpSession = new RogueBattleSession([sleeper], [sleepyFoe], {
      kind: 'TRAINER',
      enemyName: '睡眠测试',
      levelCap: 55,
      battleSeed: 'SLEEP-WAKE-TEST',
    });
    let wokeUp = false;
    for (let t = 0; t < 5; t++) {
      const s = slpSession.submitAction({ type: 'move', moveSlot: 1 });
      if (s.playerActives[0]?.status !== 'slp') {
        wokeUp = true;
        break;
      }
    }
    assert.equal(wokeUp, true, 'Pre-battle persisted Sleep must wake up instead of NaN soft-lock');
  });

  test('Batch 2: Strict item/move/stat/nature evolution gates, stale cache defense, Shedinja clone, Rotom & Genie form fixes', () => {
    const eevee = createRogueMon({ speciesId: 'eevee', level: 35, customMoves: ['Tackle', 'Quick Attack'] });
    assert.deepEqual(getMonPendingEvoIds(eevee), [], 'Eevee without Fairy move must NOT level-evolve into Espeon/Umbreon/Sylveon');
    assert.deepEqual(getItemEvolutionIds('eevee', 'sun-stone'), ['espeon']);
    assert.deepEqual(getItemEvolutionIds('eevee', 'moon-stone'), ['umbreon']);

    const fairyEevee = createRogueMon({ speciesId: 'eevee', level: 20, customMoves: ['Charm', 'Tackle'] });
    assert.deepEqual(getMonPendingEvoIds(fairyEevee), ['sylveon']);

    const kubfu = createRogueMon({ speciesId: 'kubfu', level: 40 });
    assert.deepEqual(getMonPendingEvoIds(kubfu), [], 'Kubfu must NOT evolve without Moon/Water Stone');
    assert.deepEqual(getItemEvolutionIds('kubfu', 'moon-stone'), ['urshifu']);
    assert.deepEqual(getItemEvolutionIds('kubfu', 'water-stone'), ['urshifurapidstrike']);

    const nosepass = createRogueMon({ speciesId: 'nosepass', level: 40 });
    assert.deepEqual(getMonPendingEvoIds(nosepass), [], 'Nosepass must NOT evolve without Thunder Stone');
    assert.deepEqual(getItemEvolutionIds('nosepass', 'thunder-stone'), ['probopass']);

    assert.deepEqual(getItemEvolutionIds('meltan', 'metal-coat'), ['melmetal']);

    const stalePika = createRogueMon({ speciesId: 'pikachu', level: 35 });
    stalePika.pendingEvoSpeciesIds = ['raichu'];
    stalePika.pendingEvoSpeciesId = 'raichu';
    assert.deepEqual(getMonPendingEvoIds(stalePika), [], 'Stale pendingEvoSpeciesIds must be ignored');

    const nincada = createRogueMon({ speciesId: 'nincada', level: 20 });
    assert.deepEqual(getMonPendingEvoIds(nincada), ['ninjask']);
    const shed = createShedinjaClone(nincada);
    assert.ok(shed && shed.speciesId === 'shedinja' && shed.maxHp === 1 && shed.currentHp === 1);

    const tyrAtk = createRogueMon({ speciesId: 'tyrogue', level: 20, nature: 'Adamant', fixedIv: 31 });
    assert.deepEqual(getMonPendingEvoIds(tyrAtk), ['hitmonlee']);
    const tyrDef = createRogueMon({ speciesId: 'tyrogue', level: 20, nature: 'Bold', fixedIv: 31 });
    assert.deepEqual(getMonPendingEvoIds(tyrDef), ['hitmonchan']);
    const toxAmp = createRogueMon({ speciesId: 'toxel', level: 30, nature: 'Adamant' });
    assert.deepEqual(getMonPendingEvoIds(toxAmp), ['toxtricity']);
    const toxLow = createRogueMon({ speciesId: 'toxel', level: 30, nature: 'Timid' });
    assert.deepEqual(getMonPendingEvoIds(toxLow), ['toxtricitylowkey']);

    const lando = createRogueMon({ speciesId: 'landorus', level: 60 });
    lando.ability = 'Sheer Force';
    lando.abilitySlot = 'H';
    assert.equal(changeRogueMonForm(lando, 'landorustherian'), true);
    assert.equal(changeRogueMonForm(lando, 'landorus'), true);
    assert.equal(lando.ability, 'Sheer Force', 'Landorus form toggle must preserve Hidden Ability');

    const rotom = createRogueMon({ speciesId: 'rotom', level: 40 });
    assert.equal(changeRogueMonForm(rotom, 'rotomwash'), true);
    assert.ok(rotom.moves.some((m) => m.id === 'hydropump'));
    assert.equal(changeRogueMonForm(rotom, 'rotomheat'), true);
    assert.ok(rotom.moves.some((m) => m.id === 'overheat'));
    assert.equal(rotom.moves.some((m) => m.id === 'hydropump'), false, 'Rotom Heat must replace Hydro Pump');

    for (const activeId of ['hisui-stone', 'black-augurite', 'peat-block', 'auspicious-armor', 'malicious-armor', 'leaders-crest', 'gimmighoul-coin', 'galarica-wreath', 'syrupy-apple', 'metal-alloy', 'unremarkable-teacup']) {
      assert.equal(EVO_ITEMS_CATALOG.some((e) => e.id === activeId), true, `${activeId} must be active in Gen 9 catalog`);
    }
  });

  test('Batch 3: Balanced shiny odds curve & chain cap 1/16 invariant', () => {
    assert.equal(getWildChainShinyOdds(0, false), 100);
    assert.equal(getWildChainShinyOdds(0, true), 50);
    assert.equal(getWildChainShinyOdds(48, false), 16);
    assert.equal(getWildChainShinyOdds(24, true), 16);
    assert.equal(getWildChainShinyOdds(99, true), 16, 'Chain shiny odds must never break 1/16 cap');

    let shinies = 0;
    for (let i = 0; i < 200; i++) {
      const enc = generateWildEncounter({
        seed: `SHINY-CHECK-${i}`,
        pokedexVariant: 'POKEDEX_VARIANT_ROGUE_MODERN',
        stage: 3,
        levelCap: 45,
        diffBonus: 0,
        roomType: 'WILD_DEN',
        doubles: false,
        shinyResearch: true,
      });
      if (enc.enemyTeam[0]?.shiny) shinies++;
    }
    assert.ok(shinies <= 25, `Wild Den w/ Research shiny count (${shinies}/200) must reflect balanced ~4% rate, not old 24%`);
  });

  test('Sprite Resolver: base species never falsely hyphenated (marshadow/regice/doublade/yanmega) & alt forms properly hyphenated', () => {
    for (const baseId of ['marshadow', 'regice', 'doublade', 'yanmega', 'pikachu', 'groudon']) {
      assert.equal(normalizeShowdownSpriteId(baseId), baseId, `${baseId} must NOT be hyphenated`);
      const urls = getPokemonSpriteUrls({ speciesId: baseId, variant: 'gen5' });
      assert.ok(
        urls.some((u) => u.endsWith(`/gen5/${baseId}.png`)),
        `${baseId} must resolve to /gen5/${baseId}.png, got ${urls.join(', ')}`
      );
    }
    const formPairs: Array<[string, string]> = [
      ['calyrexshadow', 'calyrex-shadow'],
      ['aegislashblade', 'aegislash-blade'],
      ['rotomwash', 'rotom-wash'],
      ['raichualola', 'raichu-alola'],
      ['charizardmegax', 'charizard-megax'],
      ['urshifurapidstrike', 'urshifu-rapidstrike'],
      ['landorustherian', 'landorus-therian'],
      ['deoxysattack', 'deoxys-attack'],
    ];
    for (const [raw, expected] of formPairs) {
      assert.equal(normalizeShowdownSpriteId(raw), expected, `${raw} must hyphenate to ${expected}`);
    }
  });
});

describe('Phase 14 Special Rooms Overhaul (Gameshow, Honey Tree, Hideout, Battle Sim)', () => {
  test('Gameshow suite generates 3 deduplicated multi-mode rounds (silhouette/cry/stat) & DAG shuffle prevents tail starvation', () => {
    const suite = generateGameshowQuizSuite('GS-SUITE-SEED-99', 'POKEDEX_VARIANT_ROGUE_MODERN', 3);
    assert.equal(suite.length, 3);
    const modes = new Set(suite.map((r) => r.mode));
    assert.ok(modes.has('silhouette'), 'Suite must include silhouette mode');
    assert.ok(modes.has('cry'), 'Suite must include cry mode');
    assert.equal(modes.size, 3, 'All 3 rounds must use distinct question modes');

    const allSpIds = suite.flatMap((r) => r.options.map((o) => o.speciesId));
    assert.equal(new Set(allSpIds).size, allSpIds.length, 'Species across 3 Gameshow rounds must be deduplicated');
    for (const r of suite) {
      assert.ok(r.options.some((o) => o.id === r.correctOptionId), 'Correct option must exist in options');
      assert.equal(r.details.length, r.options.length, 'Every option must have a stat breakdown detail');
    }

    // Verify GAMESHOW actually spawns across early stages (not starved at optionalSpecials tail)
    let gsSpawns = 0;
    for (let i = 0; i < 40; i++) {
      const nodes = generateStagePath(`GS-DAG-${i}`, 2, 5, 'standard');
      if (nodes.some((n) => n.roomType === 'GAMESHOW')) gsSpawns++;
    }
    assert.ok(gsSpawns >= 8, `GAMESHOW should spawn reliably across 40 Stage-2 DAGs, got ${gsSpawns}`);
  });

  test('Honey Tree paid precision bait: all 18 types match counts, dual-type intersection, 3x31 IV & guaranteed held item', () => {
    const matchInfo = countHoneyTreeMatchingSpecies('POKEDEX_VARIANT_ROGUE_MODERN', 4, ['Dragon', 'Ground']);
    assert.ok(matchInfo.exactDualCount > 0, 'Dragon+Ground must find dual-type species (e.g. Gible/Flygon line)');

    const enc = generateWildEncounter({
      seed: 'HONEY-PAID-DUAL-42',
      pokedexVariant: 'POKEDEX_VARIANT_ROGUE_MODERN',
      stage: 4,
      levelCap: 50,
      diffBonus: 0,
      roomType: 'HONEY_TREE',
      routeTypeHint: 'Ground',
      routeTypeHints: ['Dragon', 'Ground'],
      honeyPaidBait: true,
      doubles: false,
      shinyCharm: false,
    });
    const mon = enc.enemyTeam[0];
    assert.ok(mon, 'Paid Honey Tree bait must return a wild mon');
    assert.ok(mon.types.includes('Dragon') && mon.types.includes('Ground'), `Expected Dragon+Ground mon, got ${mon.speciesId} (${mon.types.join('/')})`);
    const ivVals = Object.values(mon.ivs);
    assert.ok(ivVals.filter((v) => v === 31).length >= 3, `Paid Honey Tree mon must have >= 3 perfect IVs, got ${JSON.stringify(mon.ivs)}`);
    assert.ok(Boolean(mon.item), 'Paid Honey Tree mon must hold a guaranteed item');
  });

  test('Evil Team Hideout: Grunt/Admin/Leader roles use authentic team sprites & weather, and Rocket quest unlocks cleanly', () => {
    const grunt = generateTrainerEncounter({
      seed: 'HIDEOUT-GRUNT-1',
      pokedexVariant: 'POKEDEX_VARIANT_ROGUE_MODERN',
      evilTeamId: 'TEAM_AQUA',
      stage: 2,
      levelCap: 35,
      diffBonus: 0,
      roomType: 'TEAM_HIDEOUT',
      hideoutRole: 'GRUNT',
      doubles: false,
    });
    assert.equal(grunt.trainerSprite, 'aquagrunt');
    assert.ok(grunt.enemyName.includes('海洋队'));

    const admin = generateTrainerEncounter({
      seed: 'HIDEOUT-ADMIN-1',
      pokedexVariant: 'POKEDEX_VARIANT_ROGUE_MODERN',
      evilTeamId: 'TEAM_AQUA',
      stage: 2,
      levelCap: 35,
      diffBonus: 0,
      roomType: 'TEAM_HIDEOUT',
      hideoutRole: 'ADMIN',
      doubles: false,
    });
    assert.equal(admin.trainerSprite, 'aqua_admin_m');
    assert.equal(admin.kind, 'BOSS');

    const leader = generateTrainerEncounter({
      seed: 'HIDEOUT-LEADER-1',
      pokedexVariant: 'POKEDEX_VARIANT_ROGUE_MODERN',
      evilTeamId: 'TEAM_AQUA',
      stage: 6,
      levelCap: 70,
      diffBonus: 0,
      roomType: 'TEAM_HIDEOUT',
      hideoutRole: 'LEADER',
      doubles: false,
    });
    assert.equal(leader.initialWeather, 'raindance');
    assert.equal(leader.kind, 'BOSS');

    // Hideout boss defeat unlocks blasting_off strictly on TEAM_HIDEOUT MAP_SPECIFIC_EVENT
    const hideoutAch = ACHIEVEMENTS_CATALOG.find((q) => q.id === 'blasting_off');
    assert.ok(hideoutAch, 'blasting_off must exist in ACHIEVEMENTS_CATALOG');
    const mockRocketRun = {
      id: 'r_rocket',
      profileId: 'p1',
      seed: 'S',
      status: 'ACTIVE',
      stage: 6,
      badges: 6,
      levelCap: 70,
      difficulty: 'AVERAGE',
      battleFormat: 'SINGLES',
      campaignId: 'standard',
      evilTeamId: 'TEAM_ROCKET',
      activeCharms: [],
      activeCurses: [],
      money: 1000,
      party: [createRogueMon({ speciesId: 'pikachu', level: 50 })],
      bag: createInitialRunBag(),
      nodes: [],
      currentNodeId: null,
      completedNodeIds: [],
      stats: { battlesWon: 10, monsCaught: 3, shinyCaught: 0, legendsCaught: 0, faintedCount: 0, defeatedEvilTeamBoss: true },
      startedAt: '',
      updatedAt: '',
    } as any;
    const hideoutRouteReject = evaluateQuestUnlocks([hideoutAch!], new Set(), 'MAP_SPECIFIC_EVENT', mockRocketRun, {
      roomType: 'ROUTE',
    });
    assert.equal(hideoutRouteReject.length, 0, 'blasting_off must NOT trigger outside TEAM_HIDEOUT');
    const rocketUnlocked = evaluateQuestUnlocks([hideoutAch!], new Set(), 'MAP_SPECIFIC_EVENT', mockRocketRun, {
      roomType: 'TEAM_HIDEOUT',
    });
    assert.equal(rocketUnlocked.length, 1, 'blasting_off must trigger on TEAM_HIDEOUT MAP_SPECIFIC_EVENT');
  });

  test('Battle Sim: player rental & enemy teams match level, competitive tier, and 31 IV parity', () => {
    const rental = generateRentalParty('SIM-PARITY-77', 'POKEDEX_VARIANT_ROGUE_MODERN', 25, 3, 1);
    const enemy = generateTrainerEncounter({
      seed: 'SIM-PARITY-77',
      pokedexVariant: 'POKEDEX_VARIANT_ROGUE_MODERN',
      stage: 1,
      levelCap: 25,
      diffBonus: 0,
      roomType: 'BATTLE_SIM',
      doubles: false,
    });
    assert.equal(rental.length, 3);
    assert.equal(enemy.enemyTeam.length, 3);
    assert.equal(rental[0].level, enemy.enemyTeam[0].level, 'Rental and enemy must have equal level');
    for (const m of [...rental, ...enemy.enemyTeam]) {
      assert.equal(m.ivs.hp, 31);
      assert.equal(m.ivs.spe, 31);
      assert.ok(Boolean(m.item), 'Every Battle Sim mon must hold a tactical item');
    }
  });

  test('Strict Legendary Isolation (Plan B) & Shrine -1 vs 4-Mon Campaign parity', () => {
    // 1 Shrine curse_party_limit = -1 (6 -> 5); 4-mon campaign stacks 2x (6 -> 4)
    assert.equal(getMaxPartySize(['curse_party_limit']), 5, 'Single Shrine curse must reduce max party by 1 (6 -> 5)');
    assert.equal(getMaxPartySize(['curse_party_limit', 'curse_party_limit']), 4, 'Two stacks must reduce max party to 4');
    assert.equal(isLegendaryOrMythicalSpecies('walkingwake'), true, 'Legendary Paradoxes (Walking Wake, etc.) must be excluded from regular wild pools');
    assert.equal(isLegendaryOrMythicalSpecies('nihilego'), true, 'Ultra Beast must be excluded from regular wild pools');

    // Non-legendary rooms must NEVER spawn any legendary/mythical/UB/paradox across 80 rolls
    for (const rt of ['ROUTE', 'WILD_DEN', 'HONEY_TREE', 'CATCHING_CONTEST'] as const) {
      for (let i = 0; i < 20; i++) {
        const enc = generateWildEncounter({
          seed: `NO-LEGEND-${rt}-${i}`,
          pokedexVariant: 'POKEDEX_VARIANT_ROGUE_MODERN',
          stage: (i % 10),
          levelCap: 50,
          diffBonus: 0,
          roomType: rt,
          doubles: false,
          shinyCharm: false,
        });
        for (const m of enc.enemyTeam) {
          assert.equal(
            isLegendaryOrMythicalSpecies(m.speciesId),
            false,
            `${rt} must NEVER spawn legendary ${m.speciesId}`
          );
        }
      }
    }
  });
});

describe('Special Abilities: Illusion, Imposter, Wonder Guard, Battle Formes & Immunities', () => {
  const makeTestMon = (opts: {
    speciesId: string;
    level: number;
    shiny?: boolean;
    ability?: string;
    moves?: string[];
  }) => {
    const m = createRogueMon({
      speciesId: opts.speciesId,
      level: opts.level,
      shiny: opts.shiny,
      customMoves: opts.moves,
    });
    if (opts.ability) m.ability = opts.ability;
    return m;
  };

  test('Zoroark Illusion: disguises player & enemy sprites/shiny, hides enemy spoilers, reveals & logs on hit', () => {
    const pZoroark = makeTestMon({
      speciesId: 'zoroark',
      level: 50,
      shiny: false,
      ability: 'Illusion',
      moves: ['nightdaze'],
    });
    const pPikachu = makeTestMon({
      speciesId: 'pikachu',
      level: 50,
      shiny: true,
      moves: ['thunderbolt'],
    });
    const eSnorlax = makeTestMon({
      speciesId: 'snorlax',
      level: 50,
      moves: ['splash'],
    });

    // 1. Player Illusion: shows disguised sprite & shiny while preserving player's real types & ability
    const playerIllusionSession = new RogueBattleSession([pZoroark, pPikachu], [eSnorlax], {
      kind: 'TRAINER',
      enemyName: '测试训练家',
      levelCap: 50,
      battleSeed: 'ILLUSION-P1',
    });
    const pSnap = playerIllusionSession.getSnapshot();
    assert.equal(pSnap.playerActives[0]?.speciesId, 'pikachu', 'Player Zoroark must display disguised Pikachu sprite');
    assert.equal(pSnap.playerActives[0]?.dexNum, 25);
    assert.equal(pSnap.playerActives[0]?.shiny, true, 'Player Illusion must mirror disguised teammate shiny state');
    assert.deepEqual(pSnap.playerActives[0]?.types, ['Dark'], 'Player still sees own real Dark typing');
    assert.equal(pSnap.playerActives[0]?.ability, '幻觉');

    // 2. Enemy Illusion: disguises sprite/shiny/types/ability, hides effectiveness & opening log spoilers, breaks on hit
    const pMachamp = makeTestMon({
      speciesId: 'machamp',
      level: 50,
      ability: 'No Guard',
      moves: ['tackle', 'brickbreak', 'psychic'],
    });
    const eZoroark = makeTestMon({
      speciesId: 'zoroark',
      level: 50,
      shiny: false,
      ability: 'Illusion',
      moves: ['splash'],
    });
    const eCharizard = makeTestMon({
      speciesId: 'charizard',
      level: 50,
      shiny: true,
      moves: ['flamethrower'],
    });

    const enemyIllusionSession = new RogueBattleSession([pMachamp], [eZoroark, eCharizard], {
      kind: 'TRAINER',
      enemyName: '幻影训练家',
      levelCap: 50,
      battleSeed: 'ILLUSION-P2',
    });
    const beforeSnap = enemyIllusionSession.getSnapshot();
    assert.equal(beforeSnap.enemyActives[0]?.speciesId, 'charizard', 'Enemy Zoroark must appear as Charizard');
    assert.equal(beforeSnap.enemyActives[0]?.dexNum, 6);
    assert.equal(beforeSnap.enemyActives[0]?.shiny, true, 'Enemy Zoroark must inherit Charizard shiny state');
    assert.deepEqual(beforeSnap.enemyActives[0]?.types, ['Fire', 'Flying'], 'Enemy Illusion must hide real Dark type');
    assert.equal(beforeSnap.enemyActives[0]?.ability, '', 'Enemy Illusion must hide ability before breaking');
    assert.equal(
      beforeSnap.logs.some((l) => l.text.includes('索罗亚克')),
      false,
      'Opening logs must not leak Zoroark identity'
    );
    const brickBreakBefore = beforeSnap.availableMoves.find((m) => m.id === 'brickbreak');
    const psychicBefore = beforeSnap.availableMoves.find((m) => m.id === 'psychic');
    assert.equal(brickBreakBefore?.effectiveness, 0.5, 'Fighting move preview must match disguised Fire/Flying (0.5x)');
    assert.equal(psychicBefore?.effectiveness, 1, 'Psychic move preview must match disguised Fire/Flying (1x)');

    // Hit with Tackle (slot 1) to break Illusion without OHKO
    enemyIllusionSession.submitAction({ type: 'MOVE', slotIndex: 1 });
    const afterSnap = enemyIllusionSession.getSnapshot();
    assert.equal(afterSnap.enemyActives[0]?.speciesId, 'zoroark', 'Hitting enemy Zoroark must reveal true form');
    assert.deepEqual(afterSnap.enemyActives[0]?.types, ['Dark']);
    assert.equal(afterSnap.enemyActives[0]?.shiny, false);
    assert.equal(afterSnap.enemyActives[0]?.ability, '幻觉');
    const psychicAfter = afterSnap.availableMoves.find((m) => m.id === 'psychic');
    assert.equal(psychicAfter?.effectiveness, 0, 'After Illusion breaks, Psychic preview reflects Dark immunity (0x)');
    assert.ok(
      afterSnap.logs.some((l) => l.text.includes('幻觉') && l.text.includes('破灭') && l.text.includes('索罗亚克')),
      'Breaking enemy Illusion must emit Chinese reveal log'
    );
  });

  test('Ditto default Transform & Imposter: preserves 5/5 copied PP, copies shiny, keeps Ditto in bench & post-battle sync', () => {
    const defaultDitto = createRogueMon({ speciesId: 'ditto', level: 25 });
    assert.equal(defaultDitto.moves[0]?.id, 'transform', 'Default Ditto must learn Transform');
    const defaultUnown = createRogueMon({ speciesId: 'unown', level: 25 });
    assert.equal(defaultUnown.moves[0]?.id, 'hiddenpower', 'Default Unown must learn Hidden Power');
    const defaultSmeargle = createRogueMon({ speciesId: 'smeargle', level: 25 });
    assert.equal(defaultSmeargle.moves[0]?.id, 'sketch', 'Default Smeargle must learn Sketch');

    const pDitto = makeTestMon({
      speciesId: 'ditto',
      level: 50,
      shiny: false,
      ability: 'Imposter',
      moves: ['transform'],
    });
    const eCharizard = makeTestMon({
      speciesId: 'charizard',
      level: 50,
      shiny: true,
      moves: ['flamethrower', 'airslash'],
    });

    const session = new RogueBattleSession([pDitto], [eCharizard], {
      kind: 'WILD',
      enemyName: '野生的 喷火龙',
      levelCap: 50,
      battleSeed: 'IMPOSTER-TEST',
    });
    const snap = session.getSnapshot();
    assert.equal(snap.playerActives[0]?.speciesId, 'charizard', 'Imposter Ditto must transform into Charizard on entry');
    assert.equal(snap.playerActives[0]?.shiny, true, 'Transformed Ditto must mirror target shiny state');
    assert.deepEqual(snap.playerActives[0]?.types, ['Fire', 'Flying']);
    assert.equal(snap.availableMoves[0]?.id, 'flamethrower');
    assert.equal(snap.availableMoves[0]?.pp, 5, 'Imposter copied move slot 0 must keep authentic 5 PP');
    assert.equal(snap.availableMoves[0]?.maxPp, 5, 'Imposter copied move slot 0 must keep authentic 5 maxPP');
    assert.equal(snap.playerParty[0]?.speciesId, 'ditto', 'Bench party drawer must still display Ditto');
    assert.ok(
      snap.logs.some((l) => l.text.includes('变身成了') && l.text.includes('喷火龙')),
      'Turn-0 Imposter must emit Chinese transform log'
    );

    const synced = session.exportSyncedParty();
    assert.equal(synced[0]?.speciesId, 'ditto', 'Post-battle sync must keep Ditto species intact');
    assert.equal(synced[0]?.moves[0]?.id, 'transform', 'Post-battle sync must keep original Transform move');
  });

  test('Shedinja Wonder Guard: 1 HP invariant, fainted level-up guard, immunity log & Mold Breaker bypass', () => {
    const shedinja = makeTestMon({ speciesId: 'shedinja', level: 20, ability: 'Wonder Guard' });
    assert.equal(shedinja.maxHp, 1);
    assert.equal(shedinja.currentHp, 1);

    // Alive Shedinja leveling up MUST stay at 1/1 HP
    const aliveExpRes = applyExpGain(shedinja, 50000, 30);
    assert.equal(aliveExpRes.leveledUp, true);
    assert.equal(shedinja.maxHp, 1);
    assert.equal(shedinja.currentHp, 1);

    // Fainted Shedinja must NOT revive or gain EXP on level-up attempt
    shedinja.currentHp = 0;
    const faintedExpRes = applyExpGain(shedinja, 50000, 40);
    assert.equal(faintedExpRes.leveledUp, false);
    assert.equal(shedinja.maxHp, 1);
    assert.equal(shedinja.currentHp, 0, 'Fainted Shedinja must stay at 0 HP on level-up');

    // Wonder Guard blocks non-SE Thunderbolt and logs ability immunity
    const pPikachu = makeTestMon({
      speciesId: 'pikachu',
      level: 50,
      moves: ['thunderbolt', 'ember'],
    });
    const eShedinja = makeTestMon({
      speciesId: 'shedinja',
      level: 50,
      ability: 'Wonder Guard',
      moves: ['splash'],
    });
    const wgSession = new RogueBattleSession([pPikachu], [eShedinja], {
      kind: 'WILD',
      enemyName: '野生的 脱壳忍者',
      levelCap: 50,
      battleSeed: 'WG-TEST',
    });
    const wgSnap = wgSession.getSnapshot();
    assert.equal(wgSnap.availableMoves.find((m) => m.id === 'thunderbolt')?.effectiveness, 0);
    assert.equal(wgSnap.availableMoves.find((m) => m.id === 'ember')?.effectiveness, 2);

    wgSession.submitAction({ type: 'MOVE', slotIndex: 1 }); // Thunderbolt
    const wgAfter = wgSession.getSnapshot();
    assert.equal(wgAfter.enemyActives[0]?.hp, 1, 'Wonder Guard must block Thunderbolt damage');
    assert.ok(
      wgAfter.logs.some((l) => l.text.includes('神奇守护') && l.text.includes('无效')),
      'Wonder Guard block must emit Chinese ability immunity log'
    );

    // Mold Breaker bypasses Wonder Guard preview
    const pHaxorus = makeTestMon({
      speciesId: 'haxorus',
      level: 50,
      ability: 'Mold Breaker',
      moves: ['earthquake'],
    });
    const mbSession = new RogueBattleSession(
      [pHaxorus],
      [makeTestMon({ speciesId: 'shedinja', level: 50, ability: 'Wonder Guard', moves: ['splash'] })],
      {
        kind: 'WILD',
        enemyName: '野生的 脱壳忍者',
        levelCap: 50,
        battleSeed: 'MB-WG-TEST',
      }
    );
    const mbSnap = mbSession.getSnapshot();
    assert.equal(
      mbSnap.availableMoves.find((m) => m.id === 'earthquake')?.effectiveness,
      0.5,
      'Mold Breaker must bypass Wonder Guard immunity in effectiveness calculation'
    );
  });

  test('Battle Formes sprite resolver, Disguise/Stance Change/Schooling/Protean & Sound/Bullet/Wind/Salt immunities', () => {
    const expectedFormes: Record<string, string> = {
      mimikyubusted: 'mimikyu-busted',
      wishiwashischool: 'wishiwashi-school',
      eiscuenoice: 'eiscue-noice',
      morpekohangry: 'morpeko-hangry',
      miniormeteor: 'minior-meteor',
      greninjaash: 'greninja-ash',
      cramorantgulping: 'cramorant-gulping',
      cramorantgorging: 'cramorant-gorging',
    };
    for (const [raw, expected] of Object.entries(expectedFormes)) {
      assert.equal(normalizeShowdownSpriteId(raw), expected, `${raw} must normalize to ${expected}`);
    }
    for (const base of ['marshadow', 'regice', 'doublade', 'yanmega', 'mimikyu', 'wishiwashi', 'eiscue', 'morpeko', 'minior', 'greninja', 'cramorant']) {
      assert.equal(normalizeShowdownSpriteId(base), base, `Base species ${base} must not be falsely split`);
    }

    // Schooling (turn-0 forme change)
    const pWishi = makeTestMon({ speciesId: 'wishiwashi', level: 50, ability: 'Schooling', moves: ['watergun'] });
    const eDummy = makeTestMon({ speciesId: 'snorlax', level: 50, moves: ['splash'] });
    const schoolSession = new RogueBattleSession([pWishi], [eDummy], {
      kind: 'WILD',
      enemyName: '野生的 卡比兽',
      levelCap: 50,
      battleSeed: 'SCHOOL-TEST',
    });
    const schoolSnap = schoolSession.getSnapshot();
    assert.equal(schoolSnap.playerActives[0]?.speciesId, 'wishiwashischool');
    assert.ok(schoolSnap.logs.some((l) => l.text.includes('鱼群形态')));

    // Disguise (Mimikyu -> Mimikyu-Busted)
    const pMachamp = makeTestMon({ speciesId: 'machamp', level: 50, ability: 'No Guard', moves: ['rockthrow'] });
    const eMimikyu = makeTestMon({ speciesId: 'mimikyu', level: 50, ability: 'Disguise', moves: ['splash'] });
    const disguiseSession = new RogueBattleSession([pMachamp], [eMimikyu], {
      kind: 'WILD',
      enemyName: '野生的 谜拟丘',
      levelCap: 50,
      battleSeed: 'DISGUISE-TEST',
    });
    disguiseSession.submitAction({ type: 'MOVE', slotIndex: 1 });
    const disguiseAfter = disguiseSession.getSnapshot();
    assert.equal(disguiseAfter.enemyActives[0]?.speciesId, 'mimikyubusted');
    assert.ok(disguiseAfter.logs.some((l) => l.text.includes('画皮')));
    assert.ok(disguiseAfter.logs.some((l) => l.text.includes('现形形态')));

    // Stance Change (Aegislash -> Aegislash-Blade)
    const pAegi = makeTestMon({ speciesId: 'aegislash', level: 50, ability: 'Stance Change', moves: ['shadowball'] });
    const stanceSession = new RogueBattleSession([pAegi], [makeTestMon({ speciesId: 'snorlax', level: 50, moves: ['splash'] })], {
      kind: 'WILD',
      enemyName: '野生的 卡比兽',
      levelCap: 50,
      battleSeed: 'STANCE-TEST',
    });
    stanceSession.submitAction({ type: 'MOVE', slotIndex: 1 });
    const stanceAfter = stanceSession.getSnapshot();
    assert.equal(stanceAfter.playerActives[0]?.speciesId, 'aegislashblade');
    assert.ok(stanceAfter.logs.some((l) => l.text.includes('刀剑形态')));

    // Protean (Greninja -> Ice typechange)
    const pGreninja = makeTestMon({ speciesId: 'greninja', level: 50, ability: 'Protean', moves: ['icebeam'] });
    const proteanSession = new RogueBattleSession([pGreninja], [makeTestMon({ speciesId: 'snorlax', level: 50, moves: ['splash'] })], {
      kind: 'WILD',
      enemyName: '野生的 卡比兽',
      levelCap: 50,
      battleSeed: 'PROTEAN-TEST',
    });
    proteanSession.submitAction({ type: 'MOVE', slotIndex: 1 });
    const proteanAfter = proteanSession.getSnapshot();
    assert.deepEqual(proteanAfter.playerActives[0]?.types, ['Ice']);
    assert.ok(proteanAfter.logs.some((l) => l.text.includes('属性变成了【冰】')));

    // Special ability immunity/modifier previews (Soundproof, Bulletproof, Wind Rider, Purifying Salt)
    const attacker = makeTestMon({
      speciesId: 'mew',
      level: 50,
      moves: ['hypervoice', 'shadowball', 'heatwave'],
    });
    const soundSnap = new RogueBattleSession(
      [attacker],
      [makeTestMon({ speciesId: 'electrode', level: 50, ability: 'Soundproof', moves: ['splash'] })],
      { kind: 'WILD', enemyName: '顽皮雷弹', levelCap: 50, battleSeed: 'AB-SOUND' }
    ).getSnapshot();
    assert.equal(soundSnap.availableMoves.find((m) => m.id === 'hypervoice')?.effectiveness, 0);

    const bulletSnap = new RogueBattleSession(
      [attacker],
      [makeTestMon({ speciesId: 'chesnaught', level: 50, ability: 'Bulletproof', moves: ['splash'] })],
      { kind: 'WILD', enemyName: '布里卡隆', levelCap: 50, battleSeed: 'AB-BULLET' }
    ).getSnapshot();
    assert.equal(bulletSnap.availableMoves.find((m) => m.id === 'shadowball')?.effectiveness, 0);

    const windSnap = new RogueBattleSession(
      [attacker],
      [makeTestMon({ speciesId: 'brambleghast', level: 50, ability: 'Wind Rider', moves: ['splash'] })],
      { kind: 'WILD', enemyName: '怖纳噬草', levelCap: 50, battleSeed: 'AB-WIND' }
    ).getSnapshot();
    assert.equal(windSnap.availableMoves.find((m) => m.id === 'heatwave')?.effectiveness, 0);

    const saltSnap = new RogueBattleSession(
      [attacker],
      [makeTestMon({ speciesId: 'garganacl', level: 50, ability: 'Purifying Salt', moves: ['splash'] })],
      { kind: 'WILD', enemyName: '盐石巨灵', levelCap: 50, battleSeed: 'AB-SALT' }
    ).getSnapshot();
    assert.equal(saltSnap.availableMoves.find((m) => m.id === 'shadowball')?.effectiveness, 0.5);
  });
});

describe('Hall of Fame & Real-Player Victory Lap Suite', () => {
  const makeChampParty = (speciesId: string, shiny = false) =>
    normalizePartyToLevel100([
      createRogueMon({ speciesId, level: 82, shiny, item: 'Leftovers', customMoves: ['flamethrower', 'dragonpulse'] }),
      createRogueMon({ speciesId: 'pikachu', level: 80, item: 'Light Ball', customMoves: ['thunderbolt'] }),
    ]);

  test('60-slot dual-zone rolling pool (Top 20 Legends locked + 40 newest FIFO), single-slot overwrite & nickname sync', () => {
    const store = new ProfileStore(':memory:');
    try {
      // Seed 20 Top-20 Legends with earliest timestamps (2026-01-01..20)
      const legendIds: string[] = [];
      for (let i = 1; i <= 20; i++) {
        const p = store.createGuest(`传奇王者-${i}`);
        const day = String(i).padStart(2, '0');
        const c = store.recordHallOfFameChampion({
          profileId: p.id,
          nickname: p.nickname,
          equippedCardId: 'brendan',
          difficulty: 'BRUTAL',
          battleFormat: 'SINGLES',
          campaignId: 'standard',
          score: 5000 + i * 10,
          bestStreak: 0,
          party: makeChampParty('garchomp', true),
          partySpeciesIds: ['garchomp', 'pikachu'],
          partyShinyFlags: [true, false],
          enabledGimmicks: ['mega'],
          clearedAt: `2026-01-${day}T00:00:00.000Z`,
        });
        store.recordVictoryLapResult({
          profileId: p.id,
          championId: c.id,
          nickname: p.nickname,
          equippedCardId: 'brendan',
          difficulty: 'BRUTAL',
          battleFormat: 'SINGLES',
          campaignId: 'standard',
          bestStreak: 10 + i,
          score: 5000 + i * 10,
          partySpeciesIds: ['garchomp', 'pikachu'],
          achievedAt: `2026-01-${day}T01:00:00.000Z`,
        });
        legendIds.push(p.id);
      }

      // Add 41 fresh non-Top-20 players (2026-02-01..41) -> total 61; oldest fresh (#1) MUST be evicted, all 20 Legends MUST stay!
      const freshProfiles: string[] = [];
      for (let i = 1; i <= 41; i++) {
        const p = store.createGuest(`新锐玩家-${i}`);
        freshProfiles.push(p.id);
        const ts = new Date(Date.UTC(2026, 1, 1, i, 0, 0)).toISOString();
        store.recordHallOfFameChampion({
          profileId: p.id,
          nickname: p.nickname,
          equippedCardId: 'may',
          difficulty: 'BRUTAL',
          battleFormat: 'SINGLES',
          campaignId: 'standard',
          score: 3000 + i,
          bestStreak: 0,
          party: makeChampParty('charizard'),
          partySpeciesIds: ['charizard', 'pikachu'],
          partyShinyFlags: [false, false],
          enabledGimmicks: [],
          clearedAt: ts,
        });
      }

      const activePool = store.getActiveHallOfFameChampions('BRUTAL');
      assert.equal(activePool.length, 60, 'Active pool must cap strictly at 60 slots');
      const activeProfileSet = new Set(activePool.map((c) => c.profileId));
      for (const lid of legendIds) {
        assert.ok(activeProfileSet.has(lid), `Top 20 Legend ${lid} must remain locked in active pool`);
      }
      assert.equal(activeProfileSet.has(freshProfiles[0]), false, 'Oldest non-Top-20 fresh player must be evicted FIFO');
      assert.equal(activeProfileSet.has(freshProfiles[40]), true, 'Newest fresh player must stay in active pool');

      // Single-slot overwrite per (profileId, difficulty) & Lv.100 normalization check
      const pRe = store.get(freshProfiles[40])!;
      const reClear = store.recordHallOfFameChampion({
        profileId: pRe.id,
        nickname: pRe.nickname,
        equippedCardId: 'may',
        difficulty: 'BRUTAL',
        battleFormat: 'SINGLES',
        campaignId: 'standard',
        score: 9999,
        bestStreak: 0,
        party: makeChampParty('lucario', true),
        partySpeciesIds: ['lucario', 'pikachu'],
        partyShinyFlags: [true, false],
        enabledGimmicks: ['tera'],
        clearedAt: '2026-03-01T00:00:00.000Z',
      });
      assert.equal(reClear.party[0].level, 100, 'Snapshot must normalize party to Lv.100');
      assert.equal(reClear.party[0].shiny, true, 'Snapshot must preserve shiny state');
      assert.equal(reClear.party[0].item, 'Leftovers', 'Snapshot must preserve real held item');
      const activeForRe = store.getActiveHallOfFameChampions('BRUTAL').filter((c) => c.profileId === pRe.id);
      assert.equal(activeForRe.length, 1, 'Re-clearing same difficulty must keep only 1 active slot per player');
      assert.equal(activeForRe[0].id, reClear.id);
      const histForRe = store.getPlayerHistoricalChampions(pRe.id, reClear.id);
      assert.equal(histForRe.length, 1, 'Previous clear must move into historical archive for Former Self mirrors');

      // Nickname sync propagates to Hall of Fame & Victory Lap Rankings
      const legend1 = store.get(legendIds[0])!;
      legend1.nickname = '真冠军阿响';
      store.saveProfile(legend1);
      store.syncProfileIdentityToHallOfFame(legend1);
      const updatedRank = store.getVictoryLapLeaderboard('BRUTAL', 30).find((r) => r.profileId === legend1.id);
      assert.equal(updatedRank?.nickname, '真冠军阿响');
      const updatedHof = store.getActiveHallOfFameChampions('BRUTAL').find((c) => c.profileId === legend1.id);
      assert.equal(updatedHof?.nickname, '真冠军阿响');
    } finally {
      store.close();
    }
  });

  test('4-difficulty independent rankings, never-downgrade streak & 100% real-player matcher (zero NPCs, Former Self, sweep reset, milestone boss)', () => {
    const store = new ProfileStore(':memory:');
    try {
      // 1. Solo-server cold start: ONLY 1 player cleared -> matches own real cleared snapshot (zero fake NPC!)
      const pSolo = store.createGuest('首通勇者');
      const cSolo = store.recordHallOfFameChampion({
        profileId: pSolo.id,
        nickname: pSolo.nickname,
        equippedCardId: 'brendan',
        difficulty: 'AVERAGE',
        battleFormat: 'SINGLES',
        campaignId: 'standard',
        score: 4200,
        bestStreak: 0,
        party: makeChampParty('blaziken'),
        partySpeciesIds: ['blaziken', 'pikachu'],
        partyShinyFlags: [false, false],
        enabledGimmicks: [],
        clearedAt: '2026-04-01T00:00:00.000Z',
      });
      const soloPick = pickNextVictoryLapOpponent(store, {
        seed: 'VL-SOLO',
        difficulty: 'AVERAGE',
        battleFormat: 'SINGLES',
        profileId: pSolo.id,
        currentRunChampionId: cSolo.id,
        matchNumber: 1,
        streak: 0,
        cycle: 1,
        defeatedChampionIds: [],
        selfMirrorUsed: false,
      });
      assert.ok(soloPick.opponent, 'Solo-server real-player pool must still yield a real opponent');
      assert.equal(soloPick.opponent!.championId, cSolo.id);
      assert.equal(soloPick.opponent!.isSelfMirror, true);

      // 2. Add another AVERAGE player + a BRUTAL player -> Priority 1 (same diff) -> Priority 2 (cross diff) -> Priority 3 (self) -> Priority 4 (cycle reset)
      const pAvg2 = store.createGuest('标准冠军B');
      const cAvg2 = store.recordHallOfFameChampion({
        profileId: pAvg2.id,
        nickname: pAvg2.nickname,
        equippedCardId: 'may',
        difficulty: 'AVERAGE',
        battleFormat: 'SINGLES',
        campaignId: 'standard',
        score: 6000,
        bestStreak: 0,
        party: makeChampParty('swampert'),
        partySpeciesIds: ['swampert', 'pikachu'],
        partyShinyFlags: [false, false],
        enabledGimmicks: [],
        clearedAt: '2026-04-02T00:00:00.000Z',
      });
      const pBrutal = store.createGuest('残酷魔王');
      const cBrutal = store.recordHallOfFameChampion({
        profileId: pBrutal.id,
        nickname: pBrutal.nickname,
        equippedCardId: 'steven',
        difficulty: 'BRUTAL',
        battleFormat: 'SINGLES',
        campaignId: 'standard',
        score: 9000,
        bestStreak: 0,
        party: makeChampParty('metagross', true),
        partySpeciesIds: ['metagross', 'pikachu'],
        partyShinyFlags: [true, false],
        enabledGimmicks: ['mega'],
        clearedAt: '2026-04-03T00:00:00.000Z',
      });

      // Match 1: picks same-difficulty real player pAvg2
      const pick1 = pickNextVictoryLapOpponent(store, {
        seed: 'VL-CHAIN',
        difficulty: 'AVERAGE',
        battleFormat: 'SINGLES',
        profileId: pSolo.id,
        currentRunChampionId: cSolo.id,
        matchNumber: 1,
        streak: 0,
        cycle: 1,
        defeatedChampionIds: [],
        selfMirrorUsed: false,
      });
      assert.equal(pick1.opponent?.championId, cAvg2.id);
      assert.equal(pick1.opponent?.isCrossDifficulty, false);

      // Match 2 (after defeating cAvg2): cross-difficulty pulls real player pBrutal
      const pick2 = pickNextVictoryLapOpponent(store, {
        seed: 'VL-CHAIN',
        difficulty: 'AVERAGE',
        battleFormat: 'SINGLES',
        profileId: pSolo.id,
        currentRunChampionId: cSolo.id,
        matchNumber: 2,
        streak: 1,
        cycle: 1,
        defeatedChampionIds: [cAvg2.id],
        selfMirrorUsed: false,
      });
      assert.equal(pick2.opponent?.championId, cBrutal.id);
      assert.equal(pick2.opponent?.isCrossDifficulty, true);

      // Match 3 (after defeating all other real players): pulls Former Self mirror
      const pick3 = pickNextVictoryLapOpponent(store, {
        seed: 'VL-CHAIN',
        difficulty: 'AVERAGE',
        battleFormat: 'SINGLES',
        profileId: pSolo.id,
        currentRunChampionId: cSolo.id,
        matchNumber: 3,
        streak: 2,
        cycle: 1,
        defeatedChampionIds: [cAvg2.id, cBrutal.id],
        selfMirrorUsed: false,
      });
      assert.equal(pick3.opponent?.championId, cSolo.id);
      assert.equal(pick3.opponent?.isSelfMirror, true);

      // Match 4 (all 3 real champions defeated -> full-pool sweep reset to Cycle 2!)
      const pick4 = pickNextVictoryLapOpponent(store, {
        seed: 'VL-CHAIN',
        difficulty: 'AVERAGE',
        battleFormat: 'SINGLES',
        profileId: pSolo.id,
        currentRunChampionId: cSolo.id,
        matchNumber: 4,
        streak: 3,
        cycle: 1,
        defeatedChampionIds: [cAvg2.id, cBrutal.id, cSolo.id],
        selfMirrorUsed: true,
      });
      assert.equal(pick4.nextCycle, 2, 'Full pool sweep must increment cycle to 2');
      assert.ok(pick4.cycleResetNotice?.includes('第 2 轮巡礼'));
      assert.equal(pick4.opponent?.championId, cAvg2.id);

      // Match 5 Milestone Boss: pulls Top 3 Legend from AVERAGE ranking
      store.recordVictoryLapResult({
        profileId: pAvg2.id,
        championId: cAvg2.id,
        nickname: pAvg2.nickname,
        equippedCardId: 'may',
        difficulty: 'AVERAGE',
        battleFormat: 'SINGLES',
        campaignId: 'standard',
        bestStreak: 12,
        score: 6000,
        partySpeciesIds: ['swampert', 'pikachu'],
        achievedAt: '2026-04-04T00:00:00.000Z',
      });
      // Lower streak later MUST NOT downgrade personal best 12!
      const downgradeAttempt = store.recordVictoryLapResult({
        profileId: pAvg2.id,
        championId: cAvg2.id,
        nickname: pAvg2.nickname,
        equippedCardId: 'may',
        difficulty: 'AVERAGE',
        battleFormat: 'SINGLES',
        campaignId: 'standard',
        bestStreak: 4,
        score: 9999,
        partySpeciesIds: ['swampert', 'pikachu'],
        achievedAt: '2026-04-05T00:00:00.000Z',
      });
      assert.equal(downgradeAttempt.isNewBest, false);
      assert.equal(store.getVictoryLapLeaderboard('AVERAGE')[0]?.bestStreak, 12, 'Personal best streak must never downgrade');
      assert.equal(store.getVictoryLapLeaderboard('BRUTAL').length, 0, 'Different difficulties must maintain isolated leaderboards');

      const pick5 = pickNextVictoryLapOpponent(store, {
        seed: 'VL-BOSS5',
        difficulty: 'AVERAGE',
        battleFormat: 'SINGLES',
        profileId: pSolo.id,
        currentRunChampionId: cSolo.id,
        matchNumber: 5,
        streak: 4,
        cycle: 2,
        defeatedChampionIds: [],
        selfMirrorUsed: true,
      });
      assert.equal(pick5.opponent?.isMilestoneBoss, true);
      assert.equal(pick5.opponent?.championId, cAvg2.id);
    } finally {
      store.close();
    }
  });

  test('GBA Victory Lap heal rule (living healed wins 1-14, fainted stay 0 HP, win 15+ no free heal) & reward anti-farm caps', () => {
    const monA = createRogueMon({ speciesId: 'garchomp', level: 100 });
    const monB = createRogueMon({ speciesId: 'pikachu', level: 100 });
    monA.currentHp = 20;
    monA.status = 'par';
    monA.moves[0].pp = 1;
    monB.currentHp = 0; // Fainted mon stays fainted (never released, never free-revived)

    const afterWin4 = applyVictoryLapPostWinHeal([monA, monB], 4);
    assert.equal(afterWin4[0].currentHp, afterWin4[0].maxHp, 'Living mon must heal to full HP on wins 1..14');
    assert.equal(afterWin4[0].status, '');
    assert.equal(afterWin4[0].moves[0].pp, afterWin4[0].moves[0].maxPp);
    assert.equal(afterWin4[1].currentHp, 0, 'Fainted mon must stay at 0 HP (not auto-revived)');

    // Win 15+ stops automatic free post-battle heal
    afterWin4[0].currentHp = 45;
    const afterWin15 = applyVictoryLapPostWinHeal(afterWin4, 15);
    assert.equal(afterWin15[0].currentHp, 45, 'Win 15+ endurance mode must stop automatic free post-battle heal');

    // Reward caps & one-time milestones
    const r5 = calculateVictoryLapRewards(5, []);
    assert.equal(r5.hubMoneyAwarded, 1500);
    assert.equal(r5.baseSuppliesAwarded, 2);
    assert.equal(r5.milestoneSuppliesAwarded, 10);
    assert.deepEqual(r5.newlyClaimedMilestones, [5]);

    const r30 = calculateVictoryLapRewards(30, [5]);
    assert.equal(r30.hubMoneyAwarded, 6000, 'Victory Lap gold must cap at 6000G');
    assert.equal(r30.baseSuppliesAwarded, 12, 'Victory Lap base supplies must cap at 12');
    assert.deepEqual(r30.newlyClaimedMilestones, [10, 15], 'Already claimed 5-win milestone must not double-pay');
    assert.equal(r30.milestoneSuppliesAwarded, 55);

    // settleVictoryLapOutcome NEVER increments hallOfFameCount
    const store = new ProfileStore(':memory:');
    try {
      const profile = store.createGuest('防刷测试');
      profile.hallOfFameCount = 1;
      store.saveProfile(profile);
      const champ = store.recordHallOfFameChampion({
        profileId: profile.id,
        nickname: profile.nickname,
        equippedCardId: 'brendan',
        difficulty: 'BRUTAL',
        battleFormat: 'SINGLES',
        campaignId: 'standard',
        score: 5500,
        bestStreak: 0,
        party: makeChampParty('garchomp'),
        partySpeciesIds: ['garchomp', 'pikachu'],
        partyShinyFlags: [false, false],
        enabledGimmicks: [],
        clearedAt: '2026-05-01T00:00:00.000Z',
      });
      const dummyRun = {
        id: 'run_vl_test',
        profileId: profile.id,
        seed: 'VL-SETTLE',
        status: 'ACTIVE',
        stage: 12,
        badges: 12,
        levelCap: 100,
        difficulty: 'BRUTAL' as VictoryLapDifficulty,
        battleFormat: 'SINGLES',
        campaignId: 'standard',
        pokedexVariant: 'POKEDEX_VARIANT_ROGUE_MODERN',
        activeCharms: [],
        activeCurses: [],
        money: 0,
        party: makeChampParty('garchomp'),
        bag: createInitialRunBag(),
        nodes: [],
        currentNodeId: null,
        completedNodeIds: [],
        hallOfFameChampionId: champ.id,
        settlement: {
          isVictory: true,
          roomsCleared: 48,
          badges: 12,
          battlesWon: 50,
          difficultyRate: 350,
          hubMoneyAwarded: 15000,
          buildingSuppliesAwarded: 15,
          score: 5500,
          settledAt: '2026-05-01T00:00:00.000Z',
        },
        victoryLap: {
          active: true,
          difficulty: 'BRUTAL' as VictoryLapDifficulty,
          streak: 6,
          cycle: 1,
          selfMirrorUsed: false,
          defeatedChampionIds: [champ.id],
          defeatedHistory: [],
          currentOpponent: null,
        },
        stats: { battlesWon: 56, monsCaught: 10, trainersDefeated: 20, roomsCleared: 48 },
        startedAt: '2026-05-01T00:00:00.000Z',
        updatedAt: '2026-05-01T00:00:00.000Z',
      } as unknown as RunState;

      const res = settleVictoryLapOutcome(store, dummyRun, profile);
      assert.equal(profile.hallOfFameCount, 1, 'Victory Lap settlement must NEVER increment hallOfFameCount');
      assert.equal(res.totalWins, 6);
      assert.equal(res.hubMoneyAwarded, 1800);
      assert.equal(res.buildingSuppliesAwarded, 4);
      assert.equal(res.milestoneSuppliesAwarded, 10);
      assert.equal(profile.victoryLapBestStreakByDifficulty?.BRUTAL, 6);
      assert.equal(store.getVictoryLapLeaderboard('BRUTAL')[0]?.bestStreak, 6);
    } finally {
      store.close();
    }
  });

  test('Security hardening: Hall of Fame legality audit clamps tampered IV/EV/Ability/Moves & ProfileStore token lookup', () => {
    const tamperedGarchomp = createRogueMon({ speciesId: 'garchomp', level: 100 });
    tamperedGarchomp.ivs = { hp: 999, atk: -10, def: 31, spa: 31, spd: 31, spe: 999 };
    tamperedGarchomp.evs = { hp: 252, atk: 252, def: 252, spa: 252, spd: 252, spe: 252 };
    tamperedGarchomp.ability = 'Wonder Guard';
    tamperedGarchomp.moves = [
      { id: 'roaroftime', name: 'Roar of Time', type: 'Dragon', category: 'Special', basePower: 150, accuracy: 90, pp: 999, maxPp: 999 },
      { id: 'earthquake', name: 'Earthquake', type: 'Ground', category: 'Physical', basePower: 100, accuracy: 100, pp: 999, maxPp: 999 },
    ];
    const fakeMon = { ...structuredClone(tamperedGarchomp), speciesId: 'hackedfakemon999' };

    const audited = normalizePartyToLevel100([tamperedGarchomp, fakeMon]);
    assert.equal(audited.length, 1, 'Nonexistent species must be stripped by Hall of Fame legality audit');
    const clean = audited[0];
    assert.equal(clean.ivs.hp, 31, 'Tampered 999 IV must clamp to 31');
    assert.equal(clean.ivs.atk, 0, 'Negative IV must clamp to 0');
    const evSum = clean.evs.hp + clean.evs.atk + clean.evs.def + clean.evs.spa + clean.evs.spd + clean.evs.spe;
    assert.ok(evSum <= 510, `Total EVs must be <= 510, got ${evSum}`);
    assert.notEqual(clean.ability, 'Wonder Guard', 'Illegal Wonder Guard on Garchomp must be replaced');
    assert.equal(clean.moves.some((m) => m.id === 'roaroftime'), false, 'Illegal Roar of Time on Garchomp must be stripped');
    const eq = clean.moves.find((m) => m.id === 'earthquake');
    assert.ok(eq, 'Legal Earthquake must be preserved');
    assert.ok(eq!.maxPp <= 16, `Tampered 999 PP must clamp to legal 1.6x cap (<=16), got ${eq!.maxPp}`);

    const store = new ProfileStore(':memory:');
    try {
      const p = store.createGuest('安全校验测试');
      assert.equal(store.hasToken(p.id), true);
      const token = store.getOrCreateToken(p.id);
      assert.equal(store.verifyToken(p.id, token), true);
      assert.equal(store.verifyToken(p.id, 'wrong-token-value'), false);
      assert.equal(store.getProfileIdByToken(token), p.id);
      assert.equal(store.getProfileIdByToken('invalid-token-value'), null);
    } finally {
      store.close();
    }
  });
});

describe('Combat AI, Enemy Gimmicks, Rival Diversity & Gym Leader Type Suite', () => {
  test('Default ROGUE_MODERN dex: diverse Rivals (0% Pokabbie lock), 100% typed Gym Leaders, 0/115 signature ace mismatches', () => {
    const rivalSet = new Set<string>();
    for (let i = 0; i < 25; i++) {
      const plan = createRunTrainerPlan({
        seed: `DIVERSITY-${i}`,
        pokedexVariant: 'POKEDEX_VARIANT_ROGUE_MODERN',
        starterSpeciesId: 'charmander',
      });
      assert.notEqual(plan.rivalTrainerId, 'rogue_pokabbie', 'Rainbow ROGUE_MODERN must never lock onto MISC_RAINBOW_EXCLUDE Pokabbie');
      rivalSet.add(plan.rivalTrainerId);

      // All 8 Gym Leaders MUST have real specialty types (ZERO NONE-type REGION_ROGUE protagonists) and be unique
      const gymIds = new Set<string>();
      const gymTypes = new Set<string>();
      for (let s = 0; s < 8; s++) {
        const boss = TRAINERS.find((t) => t.id === plan.bossTrainerIds[s]);
        assert.ok(boss, `Gym ${s + 1} boss must exist`);
        assert.ok(
          boss!.typeAssignment && boss!.typeAssignment !== 'NONE',
          `Gym ${s + 1} boss ${boss!.id} must have a real specialty type, got ${boss!.typeAssignment}`
        );
        assert.equal(gymTypes.has(boss!.typeAssignment), false, `Gym 1-8 must deduplicate types (${boss!.typeAssignment})`);
        gymIds.add(boss!.id);
        gymTypes.add(boss!.typeAssignment);
      }

      // Elite Four (Stage 8..11) in Modern Rogue MUST use pure Elite Four members (no dual-tagged Gym Leaders)
      // and NEVER repeat a trainer already fought in Gym 1..8
      const eliteTypes = new Set<string>();
      for (let s = 8; s < 12; s++) {
        const elite = TRAINERS.find((t) => t.id === plan.bossTrainerIds[s]);
        assert.ok(elite, `Elite ${s - 7} boss must exist`);
        assert.equal(
          elite!.classFlags.some((f) => f.startsWith('BOSS_GYM_')),
          false,
          `Modern Rogue Elite ${s - 7} should be a pure Elite Four member, got Gym-tagged ${elite!.id}`
        );
        assert.equal(gymIds.has(elite!.id), false, `Elite ${elite!.id} must not duplicate a Gym 1-8 trainer`);
        assert.equal(eliteTypes.has(elite!.typeAssignment), false, `Elite 1-4 must deduplicate types (${elite!.typeAssignment})`);
        eliteTypes.add(elite!.typeAssignment);
      }
    }
    assert.ok(rivalSet.size >= 8, `Expected >= 8 distinct Rivals across 25 runs, got ${rivalSet.size}`);

    // Orthodox Sinnoh Gen 4: 100% regional Rival (Barry), exact E4 (Aaron -> Bertha -> Flint -> Lucian), Champion Cynthia
    for (let i = 0; i < 10; i++) {
      const sinnohPlan = createRunTrainerPlan({
        seed: `SINNOH-ORTHODOX-${i}`,
        pokedexVariant: 'POKEDEX_VARIANT_SINNOH_PL',
        starterSpeciesId: 'piplup',
      });
      assert.equal(sinnohPlan.rivalTrainerId, 'sinnoh_barry', 'Gen 4 Sinnoh Rival must be 100% regional (Barry)');
      assert.deepEqual(
        sinnohPlan.bossTrainerIds.slice(8, 13),
        ['sinnoh_aaron', 'sinnoh_bertha', 'sinnoh_flint', 'sinnoh_lucian', 'sinnoh_cynthia'],
        'Gen 4 Sinnoh E4 + Champion must be 100% canonical Sinnoh lineup with Bertha in slot 2'
      );
    }

    // Orthodox Galar Gen 8: 100% regional Rival & Champion Leon, and Galar Champion Cup fallback works cleanly
    for (let i = 0; i < 6; i++) {
      const galarPlan = createRunTrainerPlan({
        seed: `GALAR-ORTHODOX-${i}`,
        pokedexVariant: 'POKEDEX_VARIANT_GALAR_FULLDLC',
        starterSpeciesId: 'scorbunny',
      });
      assert.ok(galarPlan.rivalTrainerId.startsWith('galar_'), `Gen 8 Rival must be Galar, got ${galarPlan.rivalTrainerId}`);
      assert.equal(galarPlan.bossTrainerIds[12], 'galar_leon', 'Gen 8 Champion must be Leon');
      const galarEliteIds = new Set(galarPlan.bossTrainerIds.slice(8, 12));
      assert.equal(galarEliteIds.size, 4, 'Gen 8 E4 must contain 4 distinct Galar trainers');
      for (const eid of galarEliteIds) {
        assert.ok(eid.startsWith('galar_'), `Gen 8 E4 must stay 100% Galar, got ${eid}`);
      }
    }

    // Authentic GBA Rainbow Mode (TRAINER_ORDER_RAINBOW): Gym/Elite/Champ shuffled across [0..12]
    // with global cross-stage ID & specialty-type deduplication (and Stage 13 still persistent Rival)
    let sawEliteOrChampInGymSlots = false;
    let sawGymInLateSlots = false;
    for (let i = 0; i < 30; i++) {
      const rbPlan = createRunTrainerPlan({
        seed: `RAINBOW-MODE-${i}`,
        pokedexVariant: 'POKEDEX_VARIANT_ROGUE_MODERN',
        starterSpeciesId: 'mudkip',
        rainbowMode: true,
      });
      assert.equal(rbPlan.bossTrainerIds.length, 14);
      assert.equal(rbPlan.bossTrainerIds[13], rbPlan.rivalTrainerId, 'Rainbow Mode Stage 13 must remain Rival');
      const rbIds = new Set<string>();
      const rbTypes = new Set<string>();
      for (let s = 0; s < 13; s++) {
        const b = TRAINERS.find((t) => t.id === rbPlan.bossTrainerIds[s]);
        assert.ok(b, `Rainbow boss at stage ${s} must exist`);
        assert.notEqual(b!.region, 'ROGUE', 'Rainbow Mode must exclude REGION_ROGUE');
        assert.equal(rbIds.has(b!.id), false, `Rainbow Mode must not repeat trainer ${b!.id} across 0..12`);
        const tGroup = b!.typeAssignment && b!.typeAssignment !== 'NONE' ? b!.typeAssignment : 'NONE';
        assert.equal(rbTypes.has(tGroup), false, `Rainbow Mode must not repeat type ${tGroup} across 0..12`);
        rbIds.add(b!.id);
        rbTypes.add(tGroup);
        if (s < 8 && b!.classFlags.some((f) => f.startsWith('BOSS_ELITE_') || f === 'BOSS_CHAMP')) {
          sawEliteOrChampInGymSlots = true;
        }
        if (s >= 8 && b!.classFlags.every((f) => f.startsWith('BOSS_GYM_'))) {
          sawGymInLateSlots = true;
        }
      }
    }
    assert.ok(sawEliteOrChampInGymSlots, 'Rainbow Mode must shuffle Elite Four / Champions into stages 0..7');
    assert.ok(sawGymInLateSlots, 'Rainbow Mode must shuffle Gym Leaders into stages 8..12');

    // Orthodox Sinnoh + Rainbow Mode: shuffles all 13 distinct Sinnoh bosses (8 Gyms + 4 E4 + Cynthia)
    const sinnohRb = createRunTrainerPlan({
      seed: 'SINNOH-RAINBOW-1',
      pokedexVariant: 'POKEDEX_VARIANT_SINNOH_PL',
      starterSpeciesId: 'turtwig',
      rainbowMode: true,
    });
    const sinnohRbFirst13 = new Set(sinnohRb.bossTrainerIds.slice(0, 13));
    assert.equal(sinnohRbFirst13.size, 13, 'Sinnoh Rainbow Mode must contain 13 distinct Sinnoh bosses');
    for (const id of sinnohRbFirst13) {
      assert.ok(id.startsWith('sinnoh_'), `Sinnoh Rainbow Mode must stay 100% Sinnoh, got ${id}`);
    }

    // ALL 115 typed Bosses across all generations must have Signature Aces matching their specialty type,
    // and Gym Leader teams must be 100% pure monotype!
    const allTypedBosses = TRAINERS.filter(
      (t) => t.trainerFlags.includes('CLASS_BOSS') && t.typeAssignment && t.typeAssignment !== 'NONE'
    );
    for (const b of allTypedBosses) {
      const enc = generateTrainerEncounter({
        seed: 'PURE-TYPE-CHECK',
        pokedexVariant: 'POKEDEX_VARIANT_ROGUE_MODERN',
        bossTrainerId: b.id,
        stage: 7,
        levelCap: 85,
        diffBonus: 0,
        difficulty: 'AVERAGE',
        roomType: 'BOSS',
        doubles: false,
      });
      const expected = b.typeAssignment.toLowerCase();
      for (const mon of enc.enemyTeam) {
        assert.ok(
          mon.types.map((t) => t.toLowerCase()).includes(expected),
          `Boss ${b.id} (${b.typeAssignment}) mon ${mon.speciesId} [${mon.types.join('/')}] must match specialty type`
        );
      }
    }
  });

  test('Enemy Gimmicks AI: Z-Move power evaluation + Chinese Z-Move names, Ace-reserved Dynamax, Mega & Tera', () => {
    assert.equal(getMoveZh('infernooverdrive'), '超强极限爆焰弹');
    assert.equal(getMoveZh('hydrovortex'), '超级水流大漩涡');

    // Smart Z-Move: Blastoise holding Waterium Z with Water Gun (40 -> 100 Z-Power * 1.5 STAB = 150) vs Blizzard (110) MUST fire Hydro Vortex!
    const pSnorlax = createRogueMon({ speciesId: 'snorlax', level: 50, customMoves: ['splash'] });
    const eBlastoise = createRogueMon({
      speciesId: 'blastoise',
      level: 50,
      item: 'Waterium Z',
      customMoves: ['watergun', 'blizzard'],
    });
    const zSession = new RogueBattleSession([pSnorlax], [eBlastoise], {
      kind: 'BOSS',
      enemyName: 'Z测试馆主',
      levelCap: 50,
      difficulty: 'BRUTAL',
      battleSeed: 'SMART-ZMOVE',
      enabledGimmicks: ['zmove'],
      enemyGimmicksEnabled: true,
      isKeyBattle: true,
    });
    zSession.submitAction({ type: 'move', moveSlot: 1 });
    const zSnap = zSession.getSnapshot();
    assert.ok(
      zSnap.logs.some((l) => l.text.includes('Z 力量') || l.text.includes('超级水流大漩涡')),
      'Enemy AI must evaluate Z-Move real power and fire 超级水流大漩涡 instead of plain Blizzard'
    );

    // Ace-reserved Dynamax: 3-mon Boss does NOT waste Dynamax on fodder lead #1 even at 60% HP
    const eFodder = createRogueMon({ speciesId: 'pikachu', level: 50, customMoves: ['thunderbolt'] });
    eFodder.currentHp = Math.floor(eFodder.maxHp * 0.6);
    const eMid = createRogueMon({ speciesId: 'raichu', level: 50, customMoves: ['thunderbolt'] });
    const eAce = createRogueMon({ speciesId: 'charizard', level: 50, customMoves: ['flamethrower'] });
    const dmaxSession = new RogueBattleSession(
      [createRogueMon({ speciesId: 'snorlax', level: 50, customMoves: ['splash'] })],
      [eFodder, eMid, eAce],
      {
        kind: 'BOSS',
        enemyName: '极巨王牌馆主',
        levelCap: 50,
        difficulty: 'BRUTAL',
        battleSeed: 'ACE-DMAX',
        enabledGimmicks: ['dynamax'],
        enemyGimmicksEnabled: true,
        isKeyBattle: true,
      }
    );
    dmaxSession.submitAction({ type: 'move', moveSlot: 1 });
    assert.equal(
      dmaxSession.getSnapshot().enemyActives[0]?.isDynamaxed,
      false,
      '3-mon Boss must NOT waste Dynamax on non-Ace lead #1'
    );
  });

  test('6-Dimensional Smart AI: Phys/Spec stats, Priority OHKO snipe, Status immunity/full-HP filters & Doubles friendly-fire avoidance', () => {
    // 1. Physical vs Special stat awareness: Alakazam (SpA 135 vs Atk 50) picks Psychic (90 Spec) over Giga Impact (150 Phys)
    const pTarget = createRogueMon({ speciesId: 'snorlax', level: 50, customMoves: ['splash'] });
    const eAlakazam = createRogueMon({
      speciesId: 'alakazam',
      level: 50,
      nature: 'Modest',
      customMoves: ['gigaimpact', 'psychic'],
    });
    const statSession = new RogueBattleSession([pTarget], [eAlakazam], {
      kind: 'BOSS',
      enemyName: '超能天王',
      levelCap: 50,
      difficulty: 'BRUTAL',
      battleSeed: 'AI-STAT',
    });
    statSession.submitAction({ type: 'move', moveSlot: 1 });
    assert.ok(
      statSession.getSnapshot().logs.some((l) => l.text.includes('精神强念')),
      'Special attacker Alakazam must pick STAB Psychic over higher base-power physical Giga Impact'
    );

    // 2. Priority OHKO Snipe: Scizor picks Bullet Punch (priority +1) to finish low-HP faster Alakazam before it moves
    const pLowAla = createRogueMon({ speciesId: 'alakazam', level: 50, customMoves: ['flamethrower'] });
    pLowAla.currentHp = 20;
    const eScizor = createRogueMon({
      speciesId: 'scizor',
      level: 50,
      nature: 'Adamant',
      customMoves: ['ironhead', 'bulletpunch'],
    });
    const prioSession = new RogueBattleSession([pLowAla], [eScizor], {
      kind: 'BOSS',
      enemyName: '钢系天王',
      levelCap: 50,
      difficulty: 'BRUTAL',
      battleSeed: 'AI-PRIO',
    });
    prioSession.submitAction({ type: 'move', moveSlot: 1 });
    const prioSnap = prioSession.getSnapshot();
    assert.ok(
      prioSnap.logs.some((l) => l.text.includes('子弹拳')),
      'Scizor must pick priority Bullet Punch to snipe low-HP faster Alakazam'
    );
    assert.equal(prioSnap.outcome, 'LOSE', 'Scizor priority snipe must KO Alakazam before Flamethrower executes');

    // 3. Semantic Status Filter: full-HP mon does NOT Recover, and Electric target is NOT hit with Thunder Wave
    const pPikachu = createRogueMon({ speciesId: 'pikachu', level: 50, customMoves: ['splash'] });
    const eBlissey = createRogueMon({
      speciesId: 'blissey',
      level: 50,
      customMoves: ['recover', 'thunderwave', 'hypervoice'],
    });
    const statusSession = new RogueBattleSession([pPikachu], [eBlissey], {
      kind: 'BOSS',
      enemyName: '医护天王',
      levelCap: 50,
      difficulty: 'BRUTAL',
      battleSeed: 'AI-STATUS',
    });
    statusSession.submitAction({ type: 'move', moveSlot: 1 });
    const statusLogs = statusSession.getSnapshot().logs.map((l) => l.text);
    assert.ok(
      statusLogs.some((t) => t.includes('巨声')),
      'Full-HP Blissey vs Electric Pikachu must use Hyper Voice instead of full-HP Recover or immune Thunder Wave'
    );

    // 4. Doubles Friendly-Fire Avoidance: Garchomp with Earthquake + Dragon Claw next to Electric ally Jolteon avoids Earthquake!
    const pD1 = createRogueMon({ speciesId: 'snorlax', level: 50, customMoves: ['splash'] });
    const pD2 = createRogueMon({ speciesId: 'blissey', level: 50, customMoves: ['splash'] });
    const eChomp = createRogueMon({
      speciesId: 'garchomp',
      level: 50,
      customMoves: ['earthquake', 'dragonclaw'],
    });
    const eJolt = createRogueMon({
      speciesId: 'jolteon',
      level: 50,
      customMoves: ['thunderbolt'],
    });
    const dblSession = new RogueBattleSession([pD1, pD2], [eChomp, eJolt], {
      kind: 'BOSS',
      enemyName: '双打天王',
      levelCap: 50,
      difficulty: 'BRUTAL',
      doubles: true,
      battleSeed: 'AI-DOUBLES-FF',
    });
    dblSession.submitAction({ type: 'move', moveSlot: 1 });
    dblSession.submitAction({ type: 'move', moveSlot: 1 });
    const dblLogs = dblSession.getSnapshot().logs.map((l) => l.text);
    assert.equal(
      dblLogs.some((t) => t.includes('地震')),
      false,
      'Doubles AI Garchomp must avoid Earthquake that would OHKO its own Electric ally Jolteon'
    );
    assert.ok(
      dblLogs.some((t) => t.includes('龙爪')),
      'Doubles AI Garchomp should pick single-target Dragon Claw instead of friendly-fire Earthquake'
    );
  });
});

describe('Phase 16 Achievements Trigger Audit, Option A Character Cards & 4-Slot Cosmetics Suite', () => {
  const makeBaseRun = (overrides: Partial<RunState> = {}): RunState => ({
    id: 'run_p16',
    profileId: 'prof_p16',
    seed: 'P16-SEED',
    status: 'ACTIVE',
    stage: 13,
    badges: 14,
    levelCap: 100,
    difficulty: 'AVERAGE',
    battleFormat: 'SINGLES',
    pokedexVariant: 'POKEDEX_VARIANT_ROGUE_MODERN',
    campaignId: 'standard',
    activeCharms: [],
    activeCurses: [],
    enabledGimmicks: [],
    enemyGimmicksEnabled: false,
    healingFlaskEnabled: false,
    initialStarterSpeciesId: 'torchic',
    money: 4000,
    party: [
      createRogueMon({ speciesId: 'blaziken', level: 100 }),
      createRogueMon({ speciesId: 'swampert', level: 100 }),
    ],
    bag: createInitialRunBag(),
    nodes: [],
    currentNodeId: null,
    completedNodeIds: [],
    stats: {
      battlesWon: 35,
      monsCaught: 3,
      shinyCaught: 0,
      legendsCaught: 0,
      faintedCount: 1,
      partnerFainted: false,
      roomsCleared: 45,
      totalMoneySpent: 20000,
      reststopMoneySpent: 2000,
    },
    startedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides,
  });

  test('Zero false-positive unlocks on normal Average Singles clear + all previously broken triggers fixed', () => {
    const store = new ProfileStore(':memory:');
    const profile = store.createGuest('核验员');
    profile.money = 999999; // Rich Hub wallet must NOT trigger in-run big_saver!

    const normalClear = makeBaseRun();
    const hofNotices = evaluateQuestUnlocks(ACHIEVEMENTS_CATALOG, new Set(), 'ENTER_HALL_OF_FAME', normalClear, {
      profile,
      isLegendarySpecies: isLegendaryOrMythicalSpecies,
      getSpeciesBst: (id) => createRogueMon({ speciesId: id, level: 50 }).level ? 530 : 530,
      getSpeciesLineageIds,
    });
    const hofIds = new Set(hofNotices.map((n) => n.questId));
    assert.ok(hofIds.has('champion'));
    assert.ok(hofIds.has('diff_easy_clear'));
    assert.ok(hofIds.has('diff_average_clear'));
    assert.ok(hofIds.has('no_legend_clear'));
    // Must NOT falsely unlock higher difficulties, special challenges, or broken tactics!
    for (const forbidden of [
      'campaign_any_clear',
      'diff_brutal_clear',
      'doubles_champion',
      'campaign_classic',
      'campaign_one_hp',
      'true_tactics',
      'limited_capture',
      'solo_partner_clear',
      'underdog_bst',
      'orre_style',
      'fire_master',
      'water_master',
    ]) {
      assert.equal(hofIds.has(forbidden), false, `Normal clear must NEVER falsely unlock ${forbidden}`);
    }

    // 1. big_saver MUST ignore Hub money (999999) and strictly check in-run money >= 30000 at RESTSTOP
    assert.equal(
      evaluateQuestUnlocks(ACHIEVEMENTS_CATALOG, new Set(), 'EXIT_ENCOUNTER', makeBaseRun({ money: 5000 }), {
        roomType: 'RESTSTOP',
        profile,
      }).some((n) => n.questId === 'big_saver'),
      false,
      'big_saver must NOT trigger from Hub profile.money'
    );
    assert.equal(
      evaluateQuestUnlocks(ACHIEVEMENTS_CATALOG, new Set(), 'EXIT_ENCOUNTER', makeBaseRun({ money: 30000 }), {
        roomType: 'RESTSTOP',
        profile,
      }).some((n) => n.questId === 'big_saver'),
      true,
      'big_saver must trigger when run.money >= 30000 at RESTSTOP'
    );

    // 2. shopping_spree MUST check single-reststop reststopMoneySpent >= 15000 (NOT run cumulative totalMoneySpent!)
    assert.equal(
      evaluateQuestUnlocks(ACHIEVEMENTS_CATALOG, new Set(), 'SHOP_BUY', makeBaseRun(), {
        roomType: 'RESTSTOP',
        profile,
      }).some((n) => n.questId === 'shopping_spree'),
      false,
      'shopping_spree must NOT trigger when reststopMoneySpent < 15000 even if totalMoneySpent >= 20000'
    );
    const bigRestRun = makeBaseRun({
      stats: { ...makeBaseRun().stats, reststopMoneySpent: 15000 },
    });
    assert.equal(
      evaluateQuestUnlocks(ACHIEVEMENTS_CATALOG, new Set(), 'SHOP_BUY', bigRestRun, {
        roomType: 'RESTSTOP',
        profile,
      }).some((n) => n.questId === 'shopping_spree'),
      true
    );

    // 3. care_tactics / smart_tactics MUST fail when partnerFainted is true
    const faintedPartnerRun = makeBaseRun({
      badges: 8,
      stats: { ...makeBaseRun().stats, partnerFainted: true },
    });
    assert.equal(
      evaluateQuestUnlocks(ACHIEVEMENTS_CATALOG, new Set(), 'EARN_BADGE', faintedPartnerRun, {
        profile,
        getSpeciesLineageIds,
      }).some((n) => n.questId === 'care_tactics' || n.questId === 'smart_tactics'),
      false,
      'care_tactics/smart_tactics must reject runs where initial partner fainted'
    );

    // 4. limited_capture strictly requires monsCaught === 5 on Hall of Fame
    assert.equal(
      evaluateQuestUnlocks(
        ACHIEVEMENTS_CATALOG,
        new Set(),
        'ENTER_HALL_OF_FAME',
        makeBaseRun({ stats: { ...makeBaseRun().stats, monsCaught: 5 } }),
        { profile }
      ).some((n) => n.questId === 'limited_capture'),
      true
    );

    // 5. orre_style strictly requires DOUBLES + Espeon & Umbreon
    const orreTeam = [
      createRogueMon({ speciesId: 'espeon', level: 100 }),
      createRogueMon({ speciesId: 'umbreon', level: 100 }),
    ];
    assert.equal(
      evaluateQuestUnlocks(
        ACHIEVEMENTS_CATALOG,
        new Set(),
        'ENTER_HALL_OF_FAME',
        makeBaseRun({ battleFormat: 'SINGLES', party: orreTeam }),
        { profile }
      ).some((n) => n.questId === 'orre_style'),
      false,
      'orre_style must reject SINGLES'
    );
    assert.equal(
      evaluateQuestUnlocks(
        ACHIEVEMENTS_CATALOG,
        new Set(),
        'ENTER_HALL_OF_FAME',
        makeBaseRun({ battleFormat: 'DOUBLES', party: orreTeam }),
        { profile }
      ).some((n) => n.questId === 'orre_style'),
      true
    );

    // 6. Monotype TRAINER_BATTLE_START guard: bringing Swampert mid-run permanently fails fire_master even if dropped later!
    const taintedFireRun = makeBaseRun({
      party: [
        createRogueMon({ speciesId: 'blaziken', level: 60 }),
        createRogueMon({ speciesId: 'swampert', level: 60 }),
      ],
    });
    evaluateQuestUnlocks(ACHIEVEMENTS_CATALOG, new Set(), 'TRAINER_BATTLE_START', taintedFireRun, { profile });
    taintedFireRun.party = [createRogueMon({ speciesId: 'blaziken', level: 100 })];
    const taintedRes = evaluateQuestUnlocks(ACHIEVEMENTS_CATALOG, new Set(), 'ENTER_HALL_OF_FAME', taintedFireRun, {
      profile,
    });
    assert.equal(
      taintedRes.some((n) => n.questId === 'fire_master'),
      false,
      'fire_master must stay failed if an off-type mon entered an earlier trainer battle'
    );

    // Clean pure-Fire run unlocks BOTH fire_master AND meta achievement monotype_any in one pass!
    const pureFireRun = makeBaseRun({
      party: [
        createRogueMon({ speciesId: 'blaziken', level: 100 }),
        createRogueMon({ speciesId: 'charizard', level: 100 }),
      ],
    });
    evaluateQuestUnlocks(ACHIEVEMENTS_CATALOG, new Set(), 'TRAINER_BATTLE_START', pureFireRun, { profile });
    const pureFireRes = evaluateQuestUnlocks(ACHIEVEMENTS_CATALOG, new Set(), 'ENTER_HALL_OF_FAME', pureFireRun, {
      profile,
    });
    assert.ok(pureFireRes.some((n) => n.questId === 'fire_master'));
    assert.ok(pureFireRes.some((n) => n.questId === 'monotype_any'));

    // 7. Full-Shiny Hall of Fame clear (full_shiny_clear)
    const mkShinyTeam = (count: number, allShiny: boolean) =>
      Array.from({ length: count }, (_, idx) => ({
        ...createRogueMon({ speciesId: 'pikachu', level: 100 }),
        shiny: allShiny || idx < count - 1,
      }));
    assert.equal(
      evaluateQuestUnlocks(
        ACHIEVEMENTS_CATALOG,
        new Set(),
        'ENTER_HALL_OF_FAME',
        makeBaseRun({ party: mkShinyTeam(6, false) }),
        { profile }
      ).some((n) => n.questId === 'full_shiny_clear'),
      false,
      'full_shiny_clear must reject team with a non-shiny member'
    );
    assert.equal(
      evaluateQuestUnlocks(
        ACHIEVEMENTS_CATALOG,
        new Set(),
        'ENTER_HALL_OF_FAME',
        makeBaseRun({ party: mkShinyTeam(5, true) }),
        { profile }
      ).some((n) => n.questId === 'full_shiny_clear'),
      false,
      'full_shiny_clear must require full 6-mon party in standard mode'
    );
    assert.equal(
      evaluateQuestUnlocks(
        ACHIEVEMENTS_CATALOG,
        new Set(),
        'ENTER_HALL_OF_FAME',
        makeBaseRun({ party: mkShinyTeam(6, true) }),
        { profile }
      ).some((n) => n.questId === 'full_shiny_clear'),
      true,
      'full_shiny_clear must unlock when clearing with 6 shiny mons'
    );
    assert.equal(
      evaluateQuestUnlocks(
        ACHIEVEMENTS_CATALOG,
        new Set(),
        'ENTER_HALL_OF_FAME',
        makeBaseRun({
          campaignId: 'low_bst',
          activeCurses: ['curse_party_limit', 'curse_party_limit'],
          party: mkShinyTeam(4, true),
        }),
        { profile }
      ).some((n) => n.questId === 'full_shiny_clear'),
      true,
      'full_shiny_clear must also unlock in 4-mon Monster Hunter mode with 4 shiny mons'
    );

    store.close();
  });

  test('Victory Lap, Safari, Town achievements, live progress bars & 4-slot cosmetics sync server-wide', () => {
    const store = new ProfileStore(':memory:');
    const profile = store.createGuest('殿堂先锋');
    const run = makeBaseRun({ difficulty: 'BRUTAL' });

    // Victory Lap 5-win Brutal + Self-Mirror unlock
    const vlNotices = evaluateQuestUnlocks(ACHIEVEMENTS_CATALOG, new Set(), 'VICTORY_LAP_WIN', run, {
      profile,
      victoryLapStreak: 5,
      victoryLapDifficulty: 'BRUTAL',
      victoryLapIsSelfMirror: true,
    });
    const vlIds = new Set(vlNotices.map((n) => n.questId));
    assert.ok(vlIds.has('vl_first_win'));
    assert.ok(vlIds.has('vl_streak_5'));
    assert.ok(vlIds.has('vl_self_mirror'));
    assert.ok(vlIds.has('vl_brutal_5'));
    assert.equal(vlIds.has('vl_streak_10'), false);

    // Real-time progress calculation
    profile.safariSpeciesIds = Array.from({ length: 9 }, (_, i) => `sp_${i}`);
    const prog15 = getAchievementProgress('safari_15', profile);
    assert.equal(prog15.current, 9);
    assert.equal(prog15.target, 15);
    assert.ok(Math.abs(prog15.ratio - 0.6) < 0.001);

    // Granting diff_brutal_clear unlocks Title + Exclusive Frame + Honor Badge + Cynthia Card!
    profile.completedQuests.push('diff_brutal_clear');
    profile.claimedQuests.push('diff_brutal_clear');
    const granted = grantAchievementRewardsToProfile(profile, 'diff_brutal_clear');
    assert.equal(granted.titleId, 'title_brutal_overlord');
    assert.equal(granted.frameId, 'brutal_obsidian');
    assert.equal(granted.badgeId, 'badge_brutal');
    assert.equal(granted.cardId, 'cynthia');
    assert.ok(profile.unlockedTitleIds?.includes('title_brutal_overlord'));
    assert.ok(profile.unlockedFrameIds?.includes('brutal_obsidian'));
    assert.ok(profile.unlockedBadgeIds?.includes('badge_brutal'));
    assert.ok(profile.unlockedCardIds.includes('cynthia'));
    assert.ok(TITLES_CATALOG.length >= 30);
    assert.ok(CARD_FRAMES_CATALOG.length >= 9);
    assert.ok(HONOR_BADGES_CATALOG.length >= 12);

    // Cosmetics sync across Hall of Fame, Victory Lap Rankings, and Leaderboard
    const hof = store.recordHallOfFameChampion({
      profileId: profile.id,
      nickname: profile.nickname,
      equippedCardId: 'brendan',
      equippedTitleId: null,
      equippedFrameId: 'classic_mint',
      equippedBadgeIds: [],
      difficulty: 'BRUTAL',
      battleFormat: 'SINGLES',
      campaignId: 'standard',
      score: 12000,
      bestStreak: 5,
      party: [createRogueMon({ speciesId: 'garchomp', level: 100 })],
      partySpeciesIds: ['garchomp'],
      isActivePool: true,
      clearedAt: new Date().toISOString(),
    } as any);
    store.recordVictoryLapResult({
      profileId: profile.id,
      championId: hof.id,
      nickname: profile.nickname,
      equippedCardId: 'brendan',
      equippedTitleId: null,
      equippedFrameId: 'classic_mint',
      equippedBadgeIds: [],
      difficulty: 'BRUTAL',
      battleFormat: 'SINGLES',
      campaignId: 'standard',
      bestStreak: 5,
      score: 12000,
      partySpeciesIds: ['garchomp'],
      achievedAt: new Date().toISOString(),
    });
    profile.nickname = '改名冠军';
    profile.equippedCardId = 'cynthia';
    profile.equippedTitleId = 'title_brutal_overlord';
    profile.equippedFrameId = 'brutal_obsidian';
    profile.equippedBadgeIds = ['badge_brutal'];
    store.saveProfile(profile);
    store.syncProfileIdentityToHallOfFame(profile);

    // Clear-time appearance snapshot stays frozen on historical Hall of Fame & Victory Lap records; only nickname syncs
    const hofSynced = store.getHallOfFameChampionById(hof.id)!;
    assert.equal(hofSynced.nickname, '改名冠军');
    assert.equal(hofSynced.equippedCardId, 'brendan');
    assert.equal(hofSynced.equippedTitleId, null);
    assert.equal(hofSynced.equippedFrameId, 'classic_mint');
    assert.deepEqual(hofSynced.equippedBadgeIds, []);

    const vlSynced = store.getVictoryLapLeaderboard('BRUTAL')[0]!;
    assert.equal(vlSynced.nickname, '改名冠军');
    assert.equal(vlSynced.equippedCardId, 'brendan');
    assert.equal(vlSynced.equippedTitleId, null);
    assert.equal(vlSynced.equippedFrameId, 'classic_mint');
    assert.deepEqual(vlSynced.equippedBadgeIds, []);
    store.close();
  });

  test('Option A Character Cards: Zero Building Supplies cost, 1x idempotent refund & real passive mechanics', () => {
    // 1. Zero supplies cost across all 17 cards
    assert.equal(CHARACTER_CARDS.length, 17);
    for (const c of CHARACTER_CARDS) {
      assert.equal(c.unlockCostSupplies, 0, `Card ${c.id} must cost 0 Building Supplies`);
    }

    // 2. Legacy supplies refund: wally(10) + steven(15) + cynthia(30) = 55 refunded ONCE!
    assert.equal(computeLegacyCardSuppliesRefund(['brendan', 'may', 'wally', 'steven', 'cynthia']), 55);
    const store = new ProfileStore(':memory:');
    const p = store.createGuest('老玩家');
    // Simulate legacy pre-migration DB row directly (cardSuppliesRefunded missing, old cards unlocked)
    const legacyRow = {
      ...p,
      buildingSupplies: 10,
      unlockedCardIds: ['brendan', 'may', 'wally', 'steven', 'cynthia'],
      cardSuppliesRefunded: undefined,
    };
    store._state.profiles[p.id] = legacyRow as unknown as typeof p;

    const firstLoad = store.get(p.id)!;
    assert.equal(firstLoad.buildingSupplies, 65, 'First load must refund 55 legacy card supplies (10 + 55 = 65)');
    assert.equal(firstLoad.cardSuppliesRefunded, true);
    const secondLoad = store.get(p.id)!;
    assert.equal(secondLoad.buildingSupplies, 65, 'Second load must be idempotent (never double-refund)');

    // Achievement unlock helper for Champion cards
    assert.equal(canUnlockCardByAchievement(getCharacterCardById('steven'), secondLoad), false);
    secondLoad.completedQuests.push('champion');
    assert.equal(canUnlockCardByAchievement(getCharacterCardById('steven'), secondLoad), true);

    // 3. Lillie (-25% heal/medicine) & Leon (-30% first TM/gimmick) in buildReststopShopItems
    const baseShop = buildReststopShopItems('SHOP', 'CARD-SHOP', 1, 3, true, false, {});
    const lillieShop = buildReststopShopItems('SHOP', 'CARD-SHOP', 1, 3, true, false, {
      healDiscountMult: getCharacterCardById('lillie').reststopHealDiscountMult,
    });
    const basePot = baseShop.find((i) => i.itemKey === 'potion')!;
    const lilliePot = lillieShop.find((i) => i.itemKey === 'potion')!;
    assert.equal(lilliePot.price, Math.round(basePot.price * 0.75), 'Lillie must discount medicine by 25%');

    const leonShop = buildReststopShopItems('SHOP', 'CARD-SHOP', 1, 3, true, false, {
      firstTmOrGimmickDiscountMult: getCharacterCardById('leon').firstTmOrGimmickDiscountMult,
    });
    const baseTm = baseShop.find((i) => i.category === 'tm')!;
    const leonTm = leonShop.find((i) => i.id === baseTm.id)!;
    assert.equal(leonTm.price, Math.round(baseTm.price * 0.7), 'Leon must discount first TM by 30%');

    // 4. Wally (+15% EXP & +1 softCap step) & Nemona (+20% Trainer/Boss bounty) in RogueBattleSession
    const makeDuel = (cardExpMult: number, trainerBountyMult: number) => {
      const hero = createRogueMon({ speciesId: 'lucario', level: 50, customMoves: ['closecombat'] });
      const foe = createRogueMon({ speciesId: 'blissey', level: 50, customMoves: ['splash'] });
      const sess = new RogueBattleSession([hero], [foe], {
        kind: 'TRAINER',
        enemyName: '测试训练家',
        levelCap: 50,
        softLevelCap: 50,
        overLevel: true,
        stage: 4,
        cardExpMult,
        trainerBountyMult,
        battleSeed: 'CARD-BATTLE',
      });
      sess.submitAction({ type: 'move', moveSlot: 1 });
      return sess.getSnapshot();
    };
    const stdSnap = makeDuel(1.0, 1.0);
    const cardSnap = makeDuel(
      1.15,
      getCharacterCardById('nemona').trainerBountyMult!
    );
    assert.ok(cardSnap.expGainedTotal > stdSnap.expGainedTotal, 'cardExpMult 1.15x must increase battle EXP');
    assert.equal(
      getCharacterCardById('wally').startHeldItems?.eviolite,
      1,
      'Wally Plan B passive must start with 1 Eviolite'
    );
    assert.equal(
      advanceLevelOffsetAfterBattle(10, DEFAULT_LEVEL_OFFSET_STEP + (getCharacterCardById('wally').softCapStepBonus ?? 0)),
      5,
      'Wally softCapStepBonus must advance soft level cap by 5 instead of 4'
    );
    assert.equal(
      cardSnap.moneyReward,
      Math.round(stdSnap.moneyReward * 1.2),
      'Nemona +20% bounty must boost trainer prize money'
    );

    // 5. Cynthia (+5% hub gold per unique primary type; +3% score per distinct zero-overlap type, 7 types -> +21%)
    const diverseParty = [
      createRogueMon({ speciesId: 'garchomp', level: 100 }),  // Dragon/Ground (2)
      createRogueMon({ speciesId: 'lucario', level: 100 }),   // Fighting/Steel (2)
      createRogueMon({ speciesId: 'milotic', level: 100 }),   // Water (1)
      createRogueMon({ speciesId: 'roserade', level: 100 }),  // Grass/Poison (2) -> total 7 distinct types
    ];
    const brendanRun = makeBaseRun({ equippedCardId: 'brendan', party: diverseParty, status: 'VICTORY' });
    const cynthiaRun = makeBaseRun({ equippedCardId: 'cynthia', party: diverseParty, status: 'VICTORY' });
    const bScore = calculateRunScore(brendanRun);
    const cScore = calculateRunScore(cynthiaRun);
    assert.equal(cScore, Math.round(bScore * 1.21), 'Cynthia with 7 zero-overlap types must give +21% score');
    const bGold = calculatePostRunHubRewards(brendanRun, true, bScore).hubMoneyAwarded;
    const cGold = calculatePostRunHubRewards(cynthiaRun, true, cScore).hubMoneyAwarded;
    assert.equal(cGold, Math.round(bGold * 1.2), 'Cynthia with 4 distinct primary types must give +20% Hub Gold');

    store.close();
  });

  test('Phase 17 Generation Mode: 10 pure modes, HoF gate, regional Evil Team, 11 Gen achievements & 7 new Cards', () => {
    // 1. Pure 10-Generation Catalog (modern + gen1..gen9) & legacy 37-variant normalization
    assert.equal(GENERATIONS_CATALOG.length, 10);
    assert.equal(ORTHODOX_GENERATION_IDS.length, 9);
    assert.equal(resolveGenerationByVariantKey('POKEDEX_VARIANT_KANTO_RBY').id, 'gen1');
    assert.equal(resolveGenerationByVariantKey('POKEDEX_VARIANT_GALAR_SWSH').id, 'gen8');
    assert.equal(resolveGenerationByVariantKey('POKEDEX_VARIANT_ROGUE_MODERN').id, 'modern');

    // 2. First Hall of Fame clear unlocks all 9 Orthodox Generations
    assert.equal(isGenerationsUnlocked({ hallOfFameCount: 0 }), false);
    assert.equal(isGenerationsUnlocked({ hallOfFameCount: 1 }), true);

    // 3. Regional Evil Team coupling (1-click 4-way Generation sync)
    assert.equal(pickEvilTeamForSeed('GEN-SEED', 'KANTO').id, 'TEAM_ROCKET');
    assert.equal(pickEvilTeamForSeed('GEN-SEED', 'JOHTO').id, 'TEAM_ROCKET');
    assert.ok(['TEAM_AQUA', 'TEAM_MAGMA'].includes(pickEvilTeamForSeed('GEN-SEED', 'HOENN').id));
    assert.equal(pickEvilTeamForSeed('GEN-SEED', 'SINNOH').id, 'TEAM_GALACTIC');
    assert.ok(['TEAM_PLASMA', 'TEAM_NEOPLASMA'].includes(pickEvilTeamForSeed('GEN-SEED', 'UNOVA').id));
    assert.equal(pickEvilTeamForSeed('GEN-SEED', 'KALOS').id, 'TEAM_FLARE');

    // 4. Generation Tour Achievements: gen1_clear -> Blue, 3 gens -> Explorer, 9 gens -> Master + Lance + Rainbow Frame!
    const store = new ProfileStore(':memory:');
    const p = store.createGuest('九世巡礼者');
    const gen1Run = makeBaseRun({ pokedexVariant: 'POKEDEX_VARIANT_KANTO_LETSGO' });
    const g1Unlocks = evaluateQuestUnlocks(ACHIEVEMENTS_CATALOG, new Set(), 'ENTER_HALL_OF_FAME', gen1Run, {
      profile: p,
    });
    assert.ok(g1Unlocks.some((u) => u.questId === 'gen1_clear'));
    assert.equal(g1Unlocks.some((u) => u.questId === 'gen2_clear'), false);

    p.completedQuests.push('gen1_clear');
    p.claimedQuests.push('gen1_clear');
    const g1Reward = grantAchievementRewardsToProfile(p, 'gen1_clear');
    assert.equal(g1Reward.titleId, 'title_gen1');
    assert.equal(g1Reward.cardId, 'blue');
    assert.ok(p.unlockedCardIds.includes('blue'));

    // Clearing 3 generations unlocks gen_explorer_3; clearing all 9 unlocks gen_master_all + Lance + Rainbow Frame!
    p.clearedGenerations = ['gen1', 'gen2', 'gen3'];
    const exp3 = evaluateQuestUnlocks(ACHIEVEMENTS_CATALOG, new Set(p.completedQuests), 'MISC_UPDATE', gen1Run, {
      profile: p,
    });
    assert.ok(exp3.some((u) => u.questId === 'gen_explorer_3'));
    assert.equal(exp3.some((u) => u.questId === 'gen_master_all'), false);

    p.clearedGenerations = ['gen1', 'gen2', 'gen3', 'gen4', 'gen5', 'gen6', 'gen7', 'gen8', 'gen9'];
    const exp9 = evaluateQuestUnlocks(ACHIEVEMENTS_CATALOG, new Set(p.completedQuests), 'MISC_UPDATE', gen1Run, {
      profile: p,
    });
    assert.ok(exp9.some((u) => u.questId === 'gen_master_all'));
    const masterReward = grantAchievementRewardsToProfile(p, 'gen_master_all');
    assert.equal(masterReward.titleId, 'title_gen_master_all');
    assert.equal(masterReward.frameId, 'rainbow_nine_gens');
    assert.equal(masterReward.badgeId, 'badge_gen_master');
    assert.equal(masterReward.cardId, 'lance');
    assert.ok(p.unlockedCardIds.includes('lance'));

    // Dual unlock path: gen3_clear unlocks Wally, gen5_clear unlocks N, gen7_clear unlocks Lillie!
    const pDual = store.createGuest('世代解锁测试');
    pDual.completedQuests.push('gen3_clear', 'gen5_clear', 'gen7_clear');
    assert.equal(canUnlockCardByAchievement(getCharacterCardById('wally'), pDual), true);
    assert.equal(canUnlockCardByAchievement(getCharacterCardById('n'), pDual), true);
    assert.equal(canUnlockCardByAchievement(getCharacterCardById('lillie'), pDual), true);

    // 5. All 17 Character Cards resolve to valid local sprite slugs & new card passives work!
    for (const c of CHARACTER_CARDS) {
      const slug = resolveLocalTrainerSpriteKey(c.trainerSprite);
      assert.ok(slug && slug !== 'cooltrainer_m', `Card ${c.id} must resolve to dedicated sprite, got ${slug}`);
    }

    // Diantha (+1 held slot & 15% off rare/gimmick) & Marnie (-15% balls)
    const baseBattleShop = buildReststopShopItems('BATTLE', 'GEN-SHOP', 1, 5, true, true, {
      enabledGimmicks: ['mega'],
      partySpeciesIds: ['charizard'],
    });
    const dianthaShop = buildReststopShopItems('BATTLE', 'GEN-SHOP', 1, 5, true, true, {
      enabledGimmicks: ['mega'],
      partySpeciesIds: ['charizard'],
      extraHeldSlots: getCharacterCardById('diantha').reststopExtraHeldSlots,
      rareDiscountMult: getCharacterCardById('diantha').reststopRareDiscountMult,
    });
    const baseHeldCount = baseBattleShop.filter((i) => i.category === 'held_item' && !i.isRare).length;
    const dianthaHeldCount = dianthaShop.filter((i) => i.category === 'held_item' && !i.isRare).length;
    assert.equal(dianthaHeldCount, baseHeldCount + 1, 'Diantha must add +1 held item slot');
    const baseMega = baseBattleShop.find((i) => i.isRare)!;
    const dianthaMega = dianthaShop.find((i) => i.id === baseMega.id)!;
    assert.equal(dianthaMega.price, Math.round(baseMega.price * 0.85), 'Diantha must discount rare items by 15%');

    const baseBallShop = buildReststopShopItems('SHOP', 'GEN-BALLS', 1, 3, true, false, {});
    const marnieShop = buildReststopShopItems('SHOP', 'GEN-BALLS', 1, 3, true, false, {
      ballDiscountMult: getCharacterCardById('marnie').reststopBallDiscountMult,
    });
    const baseBall = baseBallShop.find((i) => i.itemKey === 'great-ball')!;
    const marnieBall = marnieShop.find((i) => i.itemKey === 'great-ball')!;
    assert.equal(marnieBall.price, Math.round(baseBall.price * 0.85), 'Marnie must discount Poké Balls by 15%');

    // Lance (+20% post-run Building Supplies)
    const stdSup = calculatePostRunHubRewards(makeBaseRun({ equippedCardId: 'brendan' }), true, 15000)
      .buildingSuppliesAwarded;
    const lanceSup = calculatePostRunHubRewards(makeBaseRun({ equippedCardId: 'lance' }), true, 15000)
      .buildingSuppliesAwarded;
    assert.equal(lanceSup, Math.round(stdSup * 1.2), 'Lance must grant +20% post-run Building Supplies');

    store.close();
  });

  test('Security Hardening: Save HMAC signature verification, import whitelist/caps & battle moneyDelta clamp', () => {
    const store = new ProfileStore(':memory:');
    const p = store.createGuest('安全校验员');
    p.money = 12345;
    p.buildingSupplies = 40;
    const secret = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

    const sig = signSaveExportPayload({ schemaVersion: SAVE_SCHEMA_VERSION, profile: p, activeRun: null }, secret);
    assert.equal(
      verifySaveExportSignature({ schemaVersion: SAVE_SCHEMA_VERSION, profile: p, activeRun: null }, sig, secret),
      true,
      'Untampered save export must verify cleanly'
    );
    const tampered = { ...p, money: 999999999 };
    assert.equal(
      verifySaveExportSignature({ schemaVersion: SAVE_SCHEMA_VERSION, profile: tampered, activeRun: null }, sig, secret),
      false,
      'Tampering money by any amount must fail HMAC verification'
    );

    // Unsigned legacy import strictly whitelists fields & clamps extreme economy values
    const dirty: any = {
      id: 'guest_deadbeef1234',
      nickname: '正常\u0000名字',
      money: 999999999,
      buildingSupplies: 99999,
      hallOfFameCount: 999,
      completedQuests: ['champion', 'fake_hacked_quest'],
      unlockedCardIds: ['brendan', 'hacked_card'],
      unlockedFrameIds: ['classic_mint', 'fake_frame'],
      clearedGenerations: ['gen1', 'fake_gen99'],
      __evilPayload: 'should_be_dropped',
    };
    const cleaned = sanitizeImportedProfile(dirty, { signed: false, safeProfileId: 'guest_deadbeef1234' });
    assert.equal((cleaned as any).__evilPayload, undefined, 'Unknown keys must be stripped');
    assert.equal(cleaned.nickname, '正常名字');
    assert.equal(cleaned.money, 500_000, 'Unsigned import money must clamp at 500,000');
    assert.equal(cleaned.buildingSupplies, 500, 'Unsigned import supplies must clamp at 500');
    assert.equal(cleaned.hallOfFameCount, 50, 'Unsigned import HoF must clamp at 50');
    assert.deepEqual(cleaned.completedQuests, ['champion']);
    assert.deepEqual(cleaned.unlockedFrameIds, ['classic_mint', 'pokeball_ring']);
    assert.deepEqual(cleaned.clearedGenerations, ['gen1']);
    assert.ok(cleaned.unlockedCardIds.includes('brendan') && !cleaned.unlockedCardIds.includes('hacked_card'));

    // Battle moneyDelta clamp blocks 999,999 tampering on both ROUTE and NODE while permitting legitimate bounties
    assert.equal(clampBattleMoneyDelta({ stage: 0, money: 1000 }, 999999, 'ROUTE'), 2375);
    assert.equal(clampBattleMoneyDelta({ stage: 13, money: 5000 }, 999999, 'NODE'), 10950);
    assert.equal(clampBattleMoneyDelta({ stage: 5, money: 2000 }, 1500, 'ROUTE'), 1500);
    assert.equal(clampBattleMoneyDelta({ stage: 5, money: 2000 }, -99999, 'NODE'), -2000);

    store.close();
  });

  test('Doubles UX: undo restores slot 0, target metadata & ally-targeting (-1/-2) execute cleanly', () => {
    // Seed the fixture too. The session seed only fixes the battle simulation.
    const rng = createEncounterRng('DOUBLES-UX-MONS');
    const p1 = createRogueMon({
      rng,
      speciesId: 'charizard',
      level: 50,
      customMoves: ['helpinghand', 'ember', 'earthquake'],
    });
    const p2 = createRogueMon({
      rng,
      speciesId: 'snorlax',
      level: 50,
      customMoves: ['tackle', 'protect'],
    });
    // Keep the selected target alive through both attacks. A KO can end the battle
    // or award catch-up levels that obscure the allied Ember damage below.
    const e1 = createRogueMon({
      rng,
      speciesId: 'pikachu',
      level: 60,
      nature: 'Bold',
      ability: 'Lightning Rod',
      item: 'Eviolite',
      fixedIv: 31,
      customMoves: ['splash'],
    });
    const e2 = createRogueMon({ rng, speciesId: 'eevee', level: 40, customMoves: ['splash'] });

    const session = new RogueBattleSession([p1, p2], [e1, e2], {
      kind: 'TRAINER',
      enemyName: '双打测试',
      levelCap: 60,
      doubles: true,
      battleSeed: 'DOUBLES-UX',
    });

    const s0 = session.getSnapshot();
    assert.equal(s0.doubles, true);
    assert.equal(s0.activeControlSlot, 0);
    assert.equal(s0.availableMoves[0].target, 'adjacentAlly', 'Helping Hand must report adjacentAlly target');
    assert.equal(s0.availableMoves[1].target, 'normal', 'Ember must report normal target');
    assert.equal(s0.availableMoves[2].target, 'allAdjacent', 'Earthquake must report allAdjacent target');
    assert.ok(
      typeof s0.availableMoves[1].effectivenessByTarget?.[-2] === 'number',
      'Normal attack in doubles must expose effectivenessByTarget against ally slot -2'
    );

    // 1. Slot 0 picks move 1 -> advances to slot 1 with pendingDoublesChoices[0], then undo reverts to slot 0
    const afterSlot0 = session.submitAction({ type: 'move', moveSlot: 1, targetSlot: -2 });
    assert.equal(afterSlot0.turn, s0.turn);
    assert.equal(afterSlot0.activeControlSlot, 1);
    assert.equal(afterSlot0.pendingDoublesChoices?.length, 1);
    assert.equal(afterSlot0.pendingDoublesChoices?.[0].slot, 0);

    const afterUndo = session.submitAction({ type: 'undo' });
    assert.equal(afterUndo.turn, s0.turn);
    assert.equal(afterUndo.activeControlSlot, 0, 'undo must return control to slot 0');
    assert.equal(afterUndo.pendingDoublesChoices, undefined, 'undo must clear queued choices');

    // 2. Ally-targeting (adjacentAlly Helping Hand -> slot -2) + foe attack -> advances turn cleanly
    session.submitAction({ type: 'move', moveSlot: 1, targetSlot: -2 });
    const afterTurn1 = session.submitAction({ type: 'move', moveSlot: 1, targetSlot: 1 });
    assert.equal(afterTurn1.turn, s0.turn + 1, 'Turn 1 must resolve after both slots submit');
    assert.ok(
      afterTurn1.logs.some((l) => l.text.includes('帮助')),
      'Helping Hand log must appear after ally-targeted turn'
    );

    // 3. Normal offensive move targeting teammate (-2) damages ally Snorlax
    assert.ok(afterTurn1.enemyActives[0]?.hp > 0, 'The selected target must be alive on Turn 2');
    const snorlaxHpBefore = afterTurn1.playerActives[1].hp;
    session.submitAction({ type: 'move', moveSlot: 2, targetSlot: -2 }); // Charizard Ember -> ally Snorlax
    const afterTurn2 = session.submitAction({ type: 'move', moveSlot: 1, targetSlot: 1 }); // Snorlax Tackle -> Pikachu
    assert.ok(afterTurn2.enemyActives[0]?.hp > 0, 'A KO must not trigger catch-up healing in this fixture');
    assert.equal(afterTurn2.turn, afterTurn1.turn + 1);
    assert.ok(
      afterTurn2.playerActives[1].hp < snorlaxHpBefore,
      'Ember targeting ally slot -2 must actually damage teammate Snorlax'
    );
  });

  test('Phase 18 Full Gen 1-9, Legends Z-A Megas, Regional Ecology, Evolutions, Form Changers & Ultra Burst', () => {
    // 1. @pkmn/sim 0.11.3 supports Crown Tundra, Hisui, Paldea, and 40 Z-A Megas
    for (const id of ['calyrex', 'regieleki', 'kleavor', 'ursaluna', 'enamorus', 'koraidon', 'ogerpon', 'terapagos', 'pecharunt', 'slowkinggalar']) {
      assert.equal(isSimBattleSpecies(id), true, `Gen 8/9 species ${id} must be battle-compatible`);
    }
    assert.ok(MEGA_STONES_CATALOG.length >= 87, `MEGA_STONES_CATALOG must include 47 classic + 2 Primal + 40 Z-A Megas, got ${MEGA_STONES_CATALOG.length}`);
    assert.ok(MEGA_STONES_CATALOG.some((m) => m.id === 'dragoninite'), 'Z-A Dragoninite must be cataloged');
    assert.ok(MEGA_STONES_CATALOG.some((m) => m.id === 'greninjite'), 'Z-A Greninjite must be cataloged');

    // 2. Z-A Mega Dragonite + Native Stellar Tera Terapagos + Ultra Burst Necrozma-Dusk-Mane live combat!
    const zaDragonite = createRogueMon({ speciesId: 'dragonite', level: 60, item: 'Dragoninite', customMoves: ['outrage'] });
    const foeKoraidon = createRogueMon({ speciesId: 'koraidon', level: 60, item: 'Loaded Dice', customMoves: ['splash'] });
    const zaBattle = new RogueBattleSession([zaDragonite], [foeKoraidon], {
      kind: 'TRAINER',
      enemyName: 'Z-A测试',
      levelCap: 60,
      enabledGimmicks: ['mega'],
      battleSeed: 'ZA-MEGA-TEST',
    });
    assert.equal(zaBattle.getSnapshot().gimmickState?.canMega, true, 'Z-A Mega Dragonite must enable canMega');
    const zaAfter = zaBattle.submitAction({ type: 'move', moveSlot: 1, gimmick: 'mega' });
    assert.equal(zaAfter.playerActives[0]?.speciesId, 'dragonitemega', 'Dragonite must Mega Evolve into dragonitemega');

    const duskNecrozma = createRogueMon({ speciesId: 'necrozmaduskmane', level: 60, item: 'Ultranecrozium Z', customMoves: ['photongeyser'] });
    const ultraBattle = new RogueBattleSession([duskNecrozma], [createRogueMon({ speciesId: 'snorlax', level: 60, customMoves: ['splash'] })], {
      kind: 'TRAINER',
      enemyName: '究极爆发测试',
      levelCap: 60,
      enabledGimmicks: ['mega'],
      battleSeed: 'ULTRA-BURST-TEST',
    });
    assert.equal(ultraBattle.getSnapshot().gimmickState?.canMega, true, 'Necrozma-Dusk-Mane must surface Ultra Burst on Mega button');
    assert.equal(ultraBattle.getSnapshot().gimmickState?.isUltraBurst, true, 'isUltraBurst flag must be true');
    const ultraAfter = ultraBattle.submitAction({ type: 'move', moveSlot: 1, gimmick: 'mega' });
    assert.equal(ultraAfter.playerActives[0]?.speciesId, 'necrozmaultra', 'Necrozma-Dusk-Mane must Ultra Burst into necrozmaultra');

    // 3. Regional form expansion, 7 missing legends restored, high-BST orphans fixed, no Cosmog in majorLegends
    const paldeaPools = getVariantSpeciesPools('POKEDEX_VARIANT_PALDEA_FULLDLC');
    assert.ok(paldeaPools.allRegular.some((s) => s.id === 'sprigatito'), 'Paldea must contain Gen 9 starters');
    assert.ok(paldeaPools.allRegular.some((s) => s.id === 'wooperpaldea'), 'Paldea must expand Paldean forms');
    assert.ok(paldeaPools.allRegular.some((s) => s.id === 'greattusk'), 'Regular Area Zero Paradoxes must spawn in Paldea regular/endgame pools');
    assert.ok(paldeaPools.majorLegends.some((s) => s.id === 'koraidon'), 'Paldea must have native Box Legendaries');
    assert.ok(paldeaPools.midStage.some((s) => s.id === 'scyther') && paldeaPools.midStage.some((s) => s.id === 'duraludon'), 'High-BST base evolvables must not fall through stage pools');
    const alolaPools = getVariantSpeciesPools('POKEDEX_VARIANT_ALOLA_USUM');
    assert.ok(alolaPools.allRegular.some((s) => s.id === 'vulpixalola'), 'Alola must expand Alolan forms');
    assert.equal(alolaPools.majorLegends.some((s) => s.id === 'cosmog'), false, 'Cosmog must not pollute Box Legendary majorLegends');
    const sinnohPools = getVariantSpeciesPools('POKEDEX_VARIANT_SINNOH_PL');
    assert.ok(sinnohPools.minorLegends.some((s) => s.id === 'heatran') && sinnohPools.majorLegends.some((s) => s.id === 'arceus'), 'Sinnoh must include Heatran & Arceus');
    const kalosPools = getVariantSpeciesPools('POKEDEX_VARIANT_KALOS');
    assert.ok(kalosPools.minorLegends.some((s) => s.id === 'hoopa') && kalosPools.minorLegends.some((s) => s.id === 'volcanion'), 'Kalos must include Hoopa & Volcanion');

    // 4. Held-item form sync (Giratina-Origin, Ogerpon Masks, native Gen 9 Zacian-Crowned), Form Changers & Keldeo-Resolute
    const giratina = createRogueMon({ speciesId: 'giratina', level: 70 });
    giratina.item = 'Griseous Core';
    assert.equal(syncHeldItemFormOnMon(giratina), true);
    assert.equal(giratina.speciesId, 'giratinaorigin', 'Equipping Griseous Core must transform Giratina to Giratina-Origin');
    giratina.item = '';
    assert.equal(syncHeldItemFormOnMon(giratina), true);
    assert.equal(giratina.speciesId, 'giratina', 'Unequipping Griseous Core must revert Giratina');

    const ogerpon = createRogueMon({ speciesId: 'ogerpon', level: 70 });
    ogerpon.item = 'Wellspring Mask';
    assert.equal(syncHeldItemFormOnMon(ogerpon), true);
    assert.equal(ogerpon.speciesId, 'ogerponwellspring', 'Equipping Wellspring Mask must transform Ogerpon');
    assert.equal(ogerpon.teraType, 'Water', 'Ogerpon-Wellspring must lock Water Tera Type');

    const zacianBattle = new RogueBattleSession(
      [createRogueMon({ speciesId: 'zacian', level: 70, item: 'Rusted Sword', customMoves: ['ironhead'] })],
      [createRogueMon({ speciesId: 'snorlax', level: 70, customMoves: ['splash'] })],
      { kind: 'TRAINER', enemyName: '苍响变身测试', levelCap: 70, battleSeed: 'ZACIAN-CROWNED' }
    );
    const zSnap = zacianBattle.getSnapshot();
    assert.equal(zSnap.playerActives[0]?.speciesId, 'zaciancrowned', 'Zacian @ Rusted Sword must enter battle as Zacian-Crowned');
    assert.equal(zSnap.availableMoves[0]?.id, 'behemothblade', 'Iron Head must auto-convert to Behemoth Blade on Zacian-Crowned');

    const zygarde = createRogueMon({ speciesId: 'zygarde', level: 70 });
    assert.equal(changeRogueMonForm(zygarde, 'zygarde:pc'), true);
    assert.equal(zygarde.ability, 'Power Construct', 'Zygarde Cube :pc must enable Power Construct');

    const calyrex = createRogueMon({ speciesId: 'calyrex', level: 70 });
    assert.equal(changeRogueMonForm(calyrex, 'calyrexshadow'), true);
    assert.equal(calyrex.speciesId, 'calyrexshadow');
    assert.ok(calyrex.moves.some((m) => m.id === 'astralbarrage'), 'Calyrex-Shadow form change must grant Astral Barrage');

    const keldeo = createRogueMon({ speciesId: 'keldeo', level: 50, customMoves: ['secretsword', 'surf'] });
    assert.equal(syncKeldeoResoluteForm(keldeo), true);
    assert.equal(keldeo.speciesId, 'keldeoresolute', 'Keldeo knowing Secret Sword must sync to Resolute Forme');

    // 5. Gen 8 Hisui & Gen 9 evolutions, multi-stage jump guard & Unique Signal exotic ability preservation
    assert.ok(getItemEvolutionIds('scyther', 'black-augurite').includes('kleavor'), 'Scyther + Black Augurite -> Kleavor');
    assert.ok(getItemEvolutionIds('bisharp', 'leaders-crest').includes('kingambit'), 'Bisharp + Leaders Crest -> Kingambit');
    assert.ok(getItemEvolutionIds('applin', 'syrupy-apple').includes('dipplin'), 'Applin + Syrupy Apple -> Dipplin');
    assert.ok(getItemEvolutionIds('duraludon', 'metal-alloy').includes('archaludon'), 'Duraludon + Metal Alloy -> Archaludon');
    assert.ok(getMonPendingEvoIds(createRogueMon({ speciesId: 'primeape', level: 36 })).includes('annihilape'), 'Primeape Lv.36 -> Annihilape');
    assert.ok(getMonPendingEvoIds(createRogueMon({ speciesId: 'finizen', level: 38 })).includes('palafin'), 'Finizen Lv.38 -> Palafin');
    assert.equal(isReachableLevelEvolution('caterpie', 'butterfree', 12, undefined, 2), true, '2-hop Caterpie->Metapod->Butterfree at Lv.12 must pass server evo guard');

    const uniqueDratini = createRogueMon({ speciesId: 'dratini', level: 30 });
    uniqueDratini.ability = 'Adaptability'; // Exotic Unique Signal ability
    assert.equal(evolveRogueMon(uniqueDratini, 'dragonair'), true);
    assert.equal(uniqueDratini.ability, 'Adaptability', 'Exotic Unique Signal ability MUST persist across evolution');

    // 6. Compact authentic Chinese labels distinguish regional/mega/special forms cleanly (Option 1A)
    assert.equal(getSpeciesZh('vulpixalola'), '阿罗拉六尾');
    assert.equal(getSpeciesZh('wooperpaldea'), '帕底亚乌波');
    assert.equal(getSpeciesZh('raichualola'), '阿罗拉雷丘');
    assert.equal(getSpeciesZh('raichualolan'), '阿罗拉雷丘');
    assert.equal(getSpeciesZh('darmanitangalarianstandardmode'), '伽勒尔达摩狒狒');
    assert.equal(getSpeciesZh('taurospaldeaaqua'), '水澜肯泰罗');
    assert.equal(getSpeciesZh('necrozmaduskmane'), '黄昏之鬃');
    assert.equal(getSpeciesZh('calyrexice'), '白马蕾冠王');
    assert.equal(getSpeciesZh('zaciancrowned'), '剑之王苍响');
    assert.equal(getSpeciesZh('dragonitemega'), '超级快龙');
    assert.equal(getBattleSpeciesZh('scizormega', undefined, { hideMegaPrefix: true }), '巨钳螳螂');
    assert.equal(getBattleSpeciesZh('charizardmegax', undefined, { hideMegaPrefix: true }), '喷火龙X');
  });

  test('Move VFX metadata: lastTurnMoves captures player & enemy move types, signature IDs & slots', () => {
    const p1 = createRogueMon({ speciesId: 'rayquaza', level: 50, customMoves: ['dragonascent', 'dracometeor'] });
    const e1 = createRogueMon({ speciesId: 'kyogre', level: 50, customMoves: ['originpulse'] });
    const session = new RogueBattleSession([p1], [e1], {
      kind: 'TRAINER',
      enemyName: '气象对决',
      levelCap: 60,
      battleSeed: 'MOVE-VFX-META',
    });

    const snap = session.submitAction({ type: 'move', moveSlot: 1 });
    assert.ok(Array.isArray(snap.lastTurnMoves) && snap.lastTurnMoves.length >= 2, 'Both player and enemy moves must be captured in lastTurnMoves');
    const pMove = snap.lastTurnMoves?.find((m) => m.attackerSide === 'player');
    const eMove = snap.lastTurnMoves?.find((m) => m.attackerSide === 'enemy');
    assert.equal(pMove?.moveId, 'dragonascent');
    assert.equal(pMove?.type, 'Flying');
    assert.equal(pMove?.attackerSlot, 0);
    assert.equal(eMove?.moveId, 'originpulse');
    assert.equal(eMove?.type, 'Water');
    assert.equal(eMove?.target, 'allAdjacentFoes');
  });

  test('In-Run Move Teaching Fixes: Gen 9 tutor fallback, alt-form relearn, Mega-Z guard & move-evo refresh', () => {
    // 1. Gen 9 species without legacy E/T flags receive 9M/8M supplemental tutor pools
    for (const spId of ['koraidon', 'fluttermane', 'gholdengo', 'ogerpon', 'terapagos']) {
      const mon = createRogueMon({ speciesId: spId, level: 50 });
      const tutor = getSpeciesTutorMoves(mon);
      assert.ok(tutor.length >= 8, `Gen 9 ${spId} must have >= 8 tutor moves, got ${tutor.length}`);
    }

    // 2. Alt forms with empty direct learnsets inherit baseSpecies level-up & relearnable moves
    for (const formId of ['rotomwash', 'zygarde10', 'necrozmaduskmane']) {
      const ls = getEffectiveLevelUpLearnset(formId);
      assert.ok(ls.length > 0, `${formId} must inherit non-empty effective level-up learnset`);
      const mon = createRogueMon({ speciesId: formId, level: 60 });
      const relearn = getMonRelearnableMoves(mon);
      assert.ok(relearn.length > 0, `${formId} at Lv.60 must have relearnable moves, got ${relearn.length}`);
    }

    // 3. Legends Z-A Mega-Z forms must be excluded from wild/battle-ready base species
    for (const megaZ of ['absolmegaz', 'garchompmegaz', 'lucariomegaz']) {
      assert.equal(isSimBattleSpecies(megaZ), false, `${megaZ} must NOT pass isSimBattleSpecies`);
    }

    // 4. Learning/replacing Fairy move immediately refreshes Eevee -> Sylveon pending evolution
    const eevee = createRogueMon({ speciesId: 'eevee', level: 25, customMoves: ['tackle', 'quickattack', 'bite', 'swift'] });
    refreshPendingEvolutions(eevee);
    assert.equal(eevee.pendingEvoSpeciesIds?.includes('sylveon') ?? false, false, 'Eevee without Fairy move must not unlock Sylveon');
    assert.equal(learnOrReplaceMove(eevee, 'dazzlinggleam', 0), true);
    refreshPendingEvolutions(eevee);
    assert.ok(eevee.pendingEvoSpeciesIds?.includes('sylveon'), 'Eevee learning Fairy move must immediately unlock Sylveon');

    // 5. Keldeo forgetting Secret Sword reverts Resolute Forme
    const keldeo = createRogueMon({ speciesId: 'keldeo', level: 50, customMoves: ['secretsword', 'surf'] });
    syncKeldeoResoluteForm(keldeo);
    assert.equal(keldeo.speciesId, 'keldeoresolute');
    keldeo.moves.splice(0, 1);
    syncKeldeoResoluteForm(keldeo);
    assert.equal(keldeo.speciesId, 'keldeo', 'Keldeo forgetting Secret Sword must revert to Ordinary Forme');
  });

  test('Showdown Competitive Sets Pool, Enemy Held-Item Deduplication & Authentic Rival Schedule', () => {
    // 1. Competitive sets coverage & sanity
    const speciesCount = Object.keys(COMPETITIVE_SETS).length;
    assert.ok(speciesCount >= 1200, `Expected >= 1200 species in COMPETITIVE_SETS, got ${speciesCount}`);
    const doublesSpecies = Object.values(COMPETITIVE_SETS).filter((arr) => arr.some((s) => s.f === 'd')).length;
    assert.ok(doublesSpecies >= 500, `Expected >= 500 species with Doubles sets, got ${doublesSpecies}`);
    const uniqueItems = new Set<string>();
    for (const arr of Object.values(COMPETITIVE_SETS)) {
      for (const s of arr) {
        if (s.i) uniqueItems.add(s.i);
        assert.ok(s.m.length >= 2 && s.m.length <= 4, 'Every competitive set must have 2-4 validated moves');
      }
    }
    assert.ok(uniqueItems.size >= 90, `Expected >= 90 unique Showdown held items, got ${uniqueItems.size}`);
    assert.ok(getSpeciesCompetitiveSets('garchomp', 's').length >= 1);
    assert.ok(getSpeciesCompetitiveSets('incineroar', 'd').some((s) => s.f === 'd'));

    // 2. Authentic 3-tier UseCompetitiveMoveset curve (EASY / AVERAGE / BRUTAL)
    assert.equal(shouldUseCompetitiveSet({ difficulty: 'AVERAGE', stage: 0, isKeyTrainer: true, monIndex: 2, totalMonCount: 3 }), false);
    assert.equal(shouldUseCompetitiveSet({ difficulty: 'AVERAGE', stage: 1, isKeyTrainer: true, monIndex: 2, totalMonCount: 3 }), true);
    assert.equal(shouldUseCompetitiveSet({ difficulty: 'AVERAGE', stage: 1, isKeyTrainer: true, monIndex: 0, totalMonCount: 3 }), false);
    assert.equal(shouldUseCompetitiveSet({ difficulty: 'AVERAGE', stage: 4, isKeyTrainer: true, monIndex: 0, totalMonCount: 5 }), true);
    assert.equal(shouldUseCompetitiveSet({ difficulty: 'BRUTAL', stage: 0, isKeyTrainer: false, monIndex: 0, totalMonCount: 2 }), true);
    assert.equal(shouldUseCompetitiveSet({ difficulty: 'AVERAGE', stage: 2, isKeyTrainer: false, monIndex: 0, totalMonCount: 3, isToughRoute: true }), true);
    assert.equal(shouldUseCompetitiveSet({ difficulty: 'AVERAGE', stage: 2, isKeyTrainer: false, monIndex: 1, totalMonCount: 3, isToughRoute: true }), false);

    // 3. Per-team item dedup & anti-self-sabotage across Boss (BRUTAL/AVERAGE), Rival (BRUTAL) & TOUGH Route teams
    const CHOICE = new Set(['Choice Band', 'Choice Specs', 'Choice Scarf']);
    for (let i = 0; i < 20; i++) {
      const boss = generateTrainerEncounter({
        seed: `COMP-BOSS-${i}`,
        pokedexVariant: 'POKEDEX_VARIANT_ROGUE_MODERN',
        stage: 6 + (i % 6),
        levelCap: 75,
        diffBonus: 0,
        difficulty: i % 2 === 0 ? 'BRUTAL' : 'AVERAGE',
        roomType: 'BOSS',
        doubles: i % 3 === 0,
      });
      let leftoversCount = 0;
      let choiceCount = 0;
      let sashCount = 0;
      for (const mon of boss.enemyTeam) {
        const hasAcrobatics = mon.moves.some((m) => m.id === 'acrobatics');
        assert.ok(
          Boolean(mon.item) || hasAcrobatics,
          `High-stage AVERAGE/BRUTAL boss mon ${mon.speciesId} must hold an item (unless intentional itemless Acrobatics)`
        );
        if (mon.item === 'Leftovers') leftoversCount++;
        if (CHOICE.has(mon.item)) choiceCount++;
        if (mon.item === 'Focus Sash') sashCount++;
        const statusCount = mon.moves.filter((m) => m.category === 'Status').length;
        if (mon.item === 'Assault Vest') {
          assert.equal(statusCount, 0, `Assault Vest mon ${mon.speciesId} must have 0 Status moves`);
        }
        if (CHOICE.has(mon.item)) {
          assert.ok(statusCount < 2, `Choice item mon ${mon.speciesId} must have < 2 Status moves`);
        }
      }
      assert.ok(leftoversCount <= 1, `Team must have <= 1 Leftovers, got ${leftoversCount}`);
      assert.ok(choiceCount <= 1, `Team must have <= 1 Choice item, got ${choiceCount}`);
      assert.ok(sashCount <= 1, `Team must have <= 1 Focus Sash, got ${sashCount}`);
    }

    // BRUTAL Rival at stage 1 gets items on Lead & Ace; TOUGH route trainer at stage 2 gets items on Lead & Ace
    const brutalRival = generateTrainerEncounter({
      seed: 'BRUTAL-RIVAL-S1',
      pokedexVariant: 'POKEDEX_VARIANT_ROGUE_MODERN',
      stage: 1,
      levelCap: 25,
      diffBonus: 0,
      difficulty: 'BRUTAL',
      roomType: 'RIVAL',
      doubles: false,
    });
    assert.ok(Boolean(brutalRival.enemyTeam[0]?.item), 'BRUTAL Rival stage 1 lead must hold an item');
    assert.ok(Boolean(brutalRival.enemyTeam[brutalRival.enemyTeam.length - 1]?.item), 'BRUTAL Rival stage 1 ace must hold an item');

    const toughRoute = generateTrainerEncounter({
      seed: 'TOUGH-ROUTE-S2',
      pokedexVariant: 'POKEDEX_VARIANT_ROGUE_MODERN',
      stage: 2,
      levelCap: 35,
      subType: 'TOUGH',
      diffBonus: 0,
      difficulty: 'AVERAGE',
      roomType: 'ROUTE_TRAINER',
      doubles: false,
    });
    assert.ok(Boolean(toughRoute.enemyTeam[0]?.item), 'TOUGH route trainer lead must hold an item');
    assert.ok(Boolean(toughRoute.enemyTeam[toughRoute.enemyTeam.length - 1]?.item), 'TOUGH route trainer ace must hold an item');

    // 4. Authentic GBA Rival Schedule strictly yields 3 or 4 encounters in stages 0..8
    let threeCount = 0;
    let fourCount = 0;
    for (let i = 0; i < 80; i++) {
      const plan = createRunTrainerPlan({
        seed: `RIVAL-SCHED-${i}`,
        pokedexVariant: 'POKEDEX_VARIANT_ROGUE_MODERN',
        starterSpeciesId: 'torchic',
      });
      assert.ok(
        plan.rivalEncounterStages.length === 3 || plan.rivalEncounterStages.length === 4,
        `Rival schedule must have 3 or 4 stages, got ${JSON.stringify(plan.rivalEncounterStages)}`
      );
      if (plan.rivalEncounterStages.length === 3) threeCount++;
      else fourCount++;
    }
    assert.ok(threeCount > 35 && fourCount > 5, `Expected ~75%/25% split of 3 vs 4 rival stages, got ${threeCount}/${fourCount}`);
  });

  test('Full Chinese Localization (0 missing items/moves/Z-moves/abilities/descs) & Plan A Free Level Sync', () => {
    const hasZh = (s: string) => /[\u4e00-\u9fff]/.test(s);

    // 1. Every item in competitive_sets.json & all catalogs translates to Chinese in both getItemZh & getHeldItemZh
    const compItems = new Set<string>();
    for (const arr of Object.values(COMPETITIVE_SETS)) {
      for (const s of arr) if (s.i) compItems.add(s.i);
    }
    for (const itemName of compItems) {
      assert.ok(hasZh(getItemZh(itemName)), `getItemZh missing Chinese for competitive item: ${itemName}`);
      assert.ok(hasZh(getHeldItemZh(itemName)), `getHeldItemZh missing Chinese for competitive item: ${itemName}`);
    }
    for (const cat of [
      ...HELD_ITEMS_CATALOG.map((x) => x.showdownName),
      ...MEGA_STONES_CATALOG.map((x) => x.showdownName),
      ...Z_CRYSTALS_CATALOG.map((x) => x.showdownName),
      ...RARE_FORM_HELD_ITEMS_CATALOG.map((x) => x.showdownName),
      ...EVO_ITEMS_CATALOG.map((x) => x.showdownName),
      ...FORM_CHANGE_ITEMS_CATALOG.map((x) => x.id),
    ]) {
      assert.ok(hasZh(getHeldItemZh(cat)), `getHeldItemZh missing Chinese for catalog item: ${cat}`);
    }
    // Species Z-crystals & Plates/Masks/Memories/Seeds in getItemZh
    for (const keyItem of ['Ultranecrozium Z', 'Mimikium Z', 'Wellspring Mask', 'Griseous Core', 'Flame Plate', 'Fairy Memory', 'Electric Seed', 'Custap Berry']) {
      assert.ok(hasZh(getItemZh(keyItem)), `getItemZh missing Chinese for ${keyItem}`);
    }

    // 2. Moves, Z-moves, move descriptions, abilities & ability descriptions
    for (const mvId of ['nihillight', '10000000voltthunderbolt', 'letssnuggleforever', 'voltswitch', 'drainpunch', 'thunderclap', 'mightycleave']) {
      assert.ok(hasZh(getMoveZh(mvId)), `getMoveZh missing Chinese for ${mvId}`);
    }
    for (const mvId of ['voltswitch', 'drainpunch', 'dragontail', 'dragonascent', 'sacredsword', 'thunderclap', 'mightycleave', 'hardpress', 'psystrike', 'nihillight']) {
      assert.ok(hasZh(getMoveDescZh(mvId)), `getMoveDescZh missing Chinese for ${mvId}`);
    }
    for (const abId of ['asoneglastrier', 'asonespectrier', 'auraguard', 'specialorder', 'regenerator', 'ironbarbs', 'poisontouch', 'prismarmor', 'shadowshield']) {
      assert.ok(hasZh(getAbilityZh(abId)), `getAbilityZh missing Chinese for ${abId}`);
      assert.ok(hasZh(getAbilityDescZh(abId)), `getAbilityDescZh missing Chinese for ${abId}`);
    }

    // 3. Plan A Level Sync target calculation (strictly capped at softLevelCap so Rare Candy over-soft-cap NEVER spreads to teammates!)
    const aliveHigh = createRogueMon({ speciesId: 'pikachu', level: 32 });
    const aliveLow = createRogueMon({ speciesId: 'caterpie', level: 5 });
    const faintedOver = createRogueMon({ speciesId: 'snorlax', level: 40 });
    faintedOver.currentHp = 0;
    assert.equal(
      getProgressSyncTargetLevel({ levelCap: 35, softLevelCap: 29, party: [aliveHigh, aliveLow, faintedOver] }),
      29,
      'Progress sync must strictly cap at softLevelCap even when one teammate exceeds softLevelCap'
    );
    assert.equal(
      getProgressSyncTargetLevel({ levelCap: 35, softLevelCap: 33, party: [aliveHigh, aliveLow] }),
      32,
      'Progress sync must anchor to min(softLevelCap, highestAliveLevel) so fresh runs never grant 0-battle free levels'
    );

    // 4. Syncing Lv.5 Caterpie to Lv.25 never auto-evolves, preserves HP delta without free full-heal, and supports manual chained evo
    aliveLow.currentHp = Math.max(1, aliveLow.maxHp - 5);
    const missingHpBefore = aliveLow.maxHp - aliveLow.currentHp;
    const needed = Math.max(1, expForLevel(25) - aliveLow.exp);
    applyExpGain(aliveLow, needed, 25, { softLevelCap: 25 });
    refreshPendingEvolutions(aliveLow);
    assert.equal(aliveLow.level, 25);
    assert.equal(aliveLow.speciesId, 'caterpie', 'Level sync must NEVER auto-evolve');
    assert.equal(aliveLow.maxHp - aliveLow.currentHp, missingHpBefore, 'Level sync must not grant free full-heal');
    assert.ok(aliveLow.pendingEvoSpeciesIds?.includes('metapod'), 'Synced Lv.25 Caterpie must unlock Metapod manual evo');
    assert.equal(evolveRogueMon(aliveLow, 'metapod'), true);
    assert.ok(getMonPendingEvoIds(aliveLow).includes('butterfree'), 'Metapod at Lv.25 must immediately allow chained manual evo to Butterfree');
    assert.equal(evolveRogueMon(aliveLow, 'butterfree'), true);
    assert.equal(aliveLow.speciesId, 'butterfree');
  });

  test('Leaderboard & Hall of Fame persist run seed and filter personal board by profileId & difficulty', () => {
    const store = new ProfileStore(':memory:');
    try {
      const p1 = store.createGuest('SeedOwner');
      const p2 = store.createGuest('OtherRunner');

      store.addLeaderboardEntry({
        profileId: p1.id,
        nickname: p1.nickname,
        equippedCardId: p1.equippedCardId,
        campaignId: 'standard',
        difficulty: 'BRUTAL',
        battleFormat: 'DOUBLES',
        seed: 'MAP-SEED-ALPHA',
        victory: true,
        badges: 12,
        battlesWon: 38,
        monsCaught: 9,
        score: 41200,
        partySpeciesIds: ['garchomp', 'metagross'],
        finishedAt: '2026-12-18T01:00:00.000Z',
      });
      store.addLeaderboardEntry({
        profileId: p2.id,
        nickname: p2.nickname,
        equippedCardId: p2.equippedCardId,
        campaignId: 'standard',
        difficulty: 'BRUTAL',
        battleFormat: 'SINGLES',
        seed: 'MAP-SEED-BETA',
        victory: true,
        badges: 12,
        battlesWon: 36,
        monsCaught: 7,
        score: 52000,
        partySpeciesIds: ['rayquaza'],
        finishedAt: '2026-12-18T02:00:00.000Z',
      });

      const mineBrutal = store.getProfileLeaderboard(p1.id, 'BRUTAL');
      assert.equal(mineBrutal.length, 1);
      assert.equal(mineBrutal[0].seed, 'MAP-SEED-ALPHA');
      assert.equal(mineBrutal[0].battleFormat, 'DOUBLES');

      const champ = store.recordHallOfFameChampion({
        profileId: p1.id,
        nickname: p1.nickname,
        equippedCardId: p1.equippedCardId,
        difficulty: 'BRUTAL',
        battleFormat: 'DOUBLES',
        campaignId: 'standard',
        seed: 'MAP-SEED-ALPHA',
        score: 41200,
        bestStreak: 0,
        party: [createRogueMon({ speciesId: 'garchomp', level: 100 })],
        partySpeciesIds: ['garchomp'],
        clearedAt: '2026-12-18T01:00:00.000Z',
      });
      const hofSummaries = store.getActiveHallOfFameSummaries('BRUTAL');
      assert.equal(hofSummaries.find((s) => s.id === champ.id)?.seed, 'MAP-SEED-ALPHA');

      store.recordVictoryLapResult({
        profileId: p1.id,
        championId: champ.id,
        nickname: p1.nickname,
        equippedCardId: p1.equippedCardId,
        difficulty: 'BRUTAL',
        battleFormat: 'DOUBLES',
        campaignId: 'standard',
        seed: 'MAP-SEED-ALPHA',
        bestStreak: 7,
        score: 41200,
        partySpeciesIds: ['garchomp'],
        achievedAt: '2026-12-18T01:30:00.000Z',
      });
      const vlRows = store.getVictoryLapLeaderboard('BRUTAL');
      assert.equal(vlRows[0]?.seed, 'MAP-SEED-ALPHA');
    } finally {
      store.close();
    }
  });

  test('Phase 20 Scoring Overhaul: anti-farming caps, death penalty, additive pool & 5 Champion Prestige Contracts', () => {
    const mkRun = (overrides: Partial<RunState> = {}): RunState => ({
      id: 'score-run',
      profileId: 'p-score',
      seed: 'SCORE-TEST',
      status: 'VICTORY',
      stage: 13,
      badges: 12,
      levelCap: 100,
      difficulty: 'AVERAGE',
      battleFormat: 'SINGLES',
      campaignId: 'standard',
      activeCharms: [],
      activeCurses: [],
      enabledGimmicks: [],
      enemyGimmicksEnabled: false,
      equippedCardId: 'brendan',
      configLab: { expAll: true, overLevel: false, evGain: true, releaseOnFaint: true, bagWipe: false },
      party: [
        createRogueMon({ speciesId: 'garchomp', level: 100 }),
        createRogueMon({ speciesId: 'lucario', level: 100 }),
        createRogueMon({ speciesId: 'milotic', level: 100 }),
        createRogueMon({ speciesId: 'roserade', level: 100 }),
      ],
      bag: createInitialRunBag(),
      nodes: [],
      currentNodeId: null,
      completedNodeIds: [],
      stats: {
        battlesWon: 36,
        monsCaught: 10,
        faintedCount: 0,
        shinyCaught: 0,
        legendsCaught: 0,
        totalMoneyEarned: 20000,
        maxPartySizeReached: 4,
        usedLegendInRun: false,
        maxMonBstUsed: 600,
      },
      startedAt: '2026-12-18T00:00:00.000Z',
      updatedAt: '2026-12-18T00:00:00.000Z',
      ...overrides,
    });

    // 1. Anti-farming caps: grinding 999 wild battles & 99 catches at stage 0 cannot inflate score
    const normalEarly = mkRun({
      status: 'DEFEAT',
      stage: 0,
      badges: 0,
      stats: { battlesWon: 4, monsCaught: 2, faintedCount: 1, shinyCaught: 0, legendsCaught: 0, totalMoneyEarned: 0 },
    });
    const farmedEarly = mkRun({
      status: 'DEFEAT',
      stage: 0,
      badges: 0,
      stats: { battlesWon: 999, monsCaught: 99, faintedCount: 1, shinyCaught: 50, legendsCaught: 20, totalMoneyEarned: 999999 },
    });
    const earlyFarmBreakdown = calculateRunScoreBreakdown(farmedEarly);
    assert.ok(calculateRunScore(farmedEarly) > calculateRunScore(normalEarly));
    // Exact mathematical cap at badges=0, fainted=1: 6*120 + 12*100 + 3*300 + 3*300 - 800 = 2920
    assert.equal(earlyFarmBreakdown.baseTotal, 2920, `Stage-0 max farming baseTotal must cap at exactly 2920, got ${earlyFarmBreakdown.baseTotal}`);

    // 2. Explicit death penalty (-800/faint, capped at -8000) & 0-death +3000 victory bonus
    const zeroDeath = calculateRunScoreBreakdown(mkRun());
    const threeDeaths = calculateRunScoreBreakdown(
      mkRun({ stats: { battlesWon: 36, monsCaught: 10, faintedCount: 3, shinyCaught: 0, legendsCaught: 0, totalMoneyEarned: 0 } })
    );
    const twentyDeaths = calculateRunScoreBreakdown(
      mkRun({ stats: { battlesWon: 36, monsCaught: 10, faintedCount: 20, shinyCaught: 0, legendsCaught: 0, totalMoneyEarned: 0 } })
    );
    assert.equal(zeroDeath.baseTotal - threeDeaths.baseTotal, 3000 + 3 * 800, '3 deaths must lose +3000 deathless bonus and incur -2400 penalty');
    assert.equal(zeroDeath.baseTotal - twentyDeaths.baseTotal, 3000 + 8000, 'Death penalty must cap at -8000');

    // 2b. Custom fixed seed flat -3000 deduction & final Victory party Legendary flat -1000/mon deduction
    const customSeedRun = calculateRunScoreBreakdown(mkRun({ usedCustomSeed: true }));
    assert.equal(zeroDeath.baseTotal - customSeedRun.baseTotal, 3000, 'Custom fixed seed must deduct flat -3000 base points');
    const releasedMidRunLegend = calculateRunScoreBreakdown(
      mkRun({
        stats: {
          battlesWon: 36,
          monsCaught: 10,
          faintedCount: 0,
          shinyCaught: 0,
          legendsCaught: 0,
          usedLegendInRun: true,
          usedLegendUids: ['l1', 'l2'],
          finalPartyLegendCount: 0,
          totalMoneyEarned: 0,
        },
      })
    );
    assert.equal(
      releasedMidRunLegend.baseTotal,
      zeroDeath.baseTotal,
      'Mid-run Legendary released before final Victory must incur 0 score deduction'
    );
    const defeatWithLegend = calculateRunScoreBreakdown(
      mkRun({
        status: 'DEFEAT',
        stats: {
          battlesWon: 36,
          monsCaught: 10,
          faintedCount: 0,
          shinyCaught: 0,
          legendsCaught: 0,
          usedLegendInRun: true,
          usedLegendUids: ['l1'],
          finalPartyLegendCount: 2,
          totalMoneyEarned: 0,
        },
      })
    );
    assert.ok(
      !defeatWithLegend.baseItems.some((it) => it.labelZh === '通关传说扣分'),
      'DEFEAT run must not apply final Victory party Legendary deduction'
    );
    const oneLegendRun = calculateRunScoreBreakdown(
      mkRun({
        stats: {
          battlesWon: 36,
          monsCaught: 10,
          faintedCount: 0,
          shinyCaught: 0,
          legendsCaught: 0,
          usedLegendInRun: true,
          finalPartyLegendCount: 1,
          totalMoneyEarned: 0,
        },
      })
    );
    const threeLegendRun = calculateRunScoreBreakdown(
      mkRun({
        stats: {
          battlesWon: 36,
          monsCaught: 10,
          faintedCount: 0,
          shinyCaught: 0,
          legendsCaught: 0,
          usedLegendInRun: true,
          finalPartyLegendCount: 3,
          totalMoneyEarned: 0,
        },
      })
    );
    assert.equal(zeroDeath.baseTotal - oneLegendRun.baseTotal, 1000, '1 Legendary in final Victory party must deduct flat -1000 base points');
    assert.equal(zeroDeath.baseTotal - threeLegendRun.baseTotal, 3000, '3 Legendaries in final Victory party must deduct flat -3000 base points');
    assert.equal(oneLegendRun.additivePoolMult, zeroDeath.additivePoolMult, 'Legendary deduction must be flat points, not a percentage penalty');

    // 3. Additive multiplier pool: Difficulty × max(0.50, 1 + campaign + rules + contract)
    //    Singles & Doubles are split into separate leaderboards (no artificial +15% Doubles bonus)
    const brutalStack = calculateRunScoreBreakdown(
      mkRun({
        difficulty: 'BRUTAL',
        battleFormat: 'DOUBLES',
        campaignId: 'low_bst', // +60%, has 3 forcedCurses
        enemyGimmicksEnabled: true, // +25%
        enabledGimmicks: ['mega', 'tera'], // enemy gimmicks ON -> no player-only penalty!
        activeCurses: ['curse_party_limit', 'curse_party_limit', 'curse_wild_tough', 'curse_extra_1', 'curse_extra_2'], // 3 forced (not double-counted) + 2 extra = +16%
        configLab: { expAll: true, overLevel: false, evGain: false, releaseOnFaint: true, bagWipe: true }, // bagWipe +15%, evOff +5%
      })
    );
    // 1.00 + 0.60 + 0.25 + 0.15 + 0.16 + 0.05 = 2.21; × 1.65 (BRUTAL)
    assert.ok(Math.abs(brutalStack.additivePoolMult - 2.21) < 1e-6, `Expected additivePoolMult 2.21, got ${brutalStack.additivePoolMult}`);
    assert.ok(Math.abs(brutalStack.difficultyMult - 1.65) < 1e-6);

    // Assist penalties clamp at 0.50 floor
    const assistHeavy = calculateRunScoreBreakdown(
      mkRun({
        difficulty: 'EASY',
        enabledGimmicks: ['mega', 'zmove', 'dynamax', 'tera'], // player-only -15% cap
        enemyGimmicksEnabled: false,
        configLab: { expAll: true, overLevel: true, evGain: true, releaseOnFaint: false, bagWipe: false }, // -25% -15%
      })
    );
    // 1.00 - 0.25 - 0.15 - 0.15 = 0.45 -> floored to 0.50
    assert.equal(assistHeavy.additivePoolMult, 0.5);
    assert.equal(assistHeavy.difficultyMult, 0.75);

    // 4. Cynthia (rainbow_pure): FULL-RUN zero overlap across BOTH primary+secondary types, +3% per distinct type (max +36% for 12)
    const cynthiaPure7 = evaluateCardLeaderboardContract(mkRun({ equippedCardId: 'cynthia' }));
    assert.equal(cynthiaPure7.intact, true);
    assert.ok(Math.abs(cynthiaPure7.bonusPct - 0.21) < 1e-6, `7 types -> +21%, got ${cynthiaPure7.bonusPct}`);
    const cynthiaPure12 = evaluateCardLeaderboardContract(
      mkRun({
        equippedCardId: 'cynthia',
        party: [
          createRogueMon({ speciesId: 'garchomp', level: 100 }),   // Dragon/Ground
          createRogueMon({ speciesId: 'lucario', level: 100 }),    // Fighting/Steel
          createRogueMon({ speciesId: 'roserade', level: 100 }),   // Grass/Poison
          createRogueMon({ speciesId: 'spiritomb', level: 100 }),  // Ghost/Dark
          createRogueMon({ speciesId: 'togekiss', level: 100 }),   // Fairy/Flying
          createRogueMon({ speciesId: 'lanturn', level: 100 }),    // Water/Electric -> 12 distinct types!
        ],
      })
    );
    assert.equal(cynthiaPure12.intact, true);
    assert.ok(Math.abs(cynthiaPure12.bonusPct - 0.36) < 1e-6, `12 zero-overlap types -> +36%, got ${cynthiaPure12.bonusPct}`);
    // Mid-run latched break stays broken even if final party is clean!
    const cynthiaLatchedBreak = evaluateCardLeaderboardContract(
      mkRun({
        equippedCardId: 'cynthia',
        stats: {
          battlesWon: 36,
          monsCaught: 6,
          faintedCount: 0,
          shinyCaught: 0,
          legendsCaught: 0,
          totalMoneyEarned: 0,
          rainbowContractBroken: true,
          rainbowBrokenTypes: ['Ground'],
        },
      })
    );
    assert.equal(cynthiaLatchedBreak.intact, false, 'Cynthia mid-run overlap latch must remain broken even if later released');
    assert.ok(cynthiaLatchedBreak.statusZh.includes('地面'));

    // 5. Lance (dragon_flight): +5% per living Dragon/Flying mon (4 mons -> +20%, 6 mons -> +30%)
    assert.ok(getSpeciesForwardLineageTypes('charmander').includes('Flying'), 'Charmander forward lineage includes Flying (Charizard)');
    assert.ok(getSpeciesForwardLineageTypes('magikarp').includes('Flying'), 'Magikarp forward lineage includes Flying (Gyarados)');
    assert.ok(!getSpeciesForwardLineageTypes('dustox').includes('Flying'), 'Dustox must NOT inherit sibling Beautifly Flying type');

    const lanceClassicMix = evaluateCardLeaderboardContract(
      mkRun({
        equippedCardId: 'lance',
        party: [
          createRogueMon({ speciesId: 'dragonite', level: 100 }),  // Dragon/Flying
          createRogueMon({ speciesId: 'gyarados', level: 100 }),   // Water/Flying
          createRogueMon({ speciesId: 'charizard', level: 100 }),  // Fire/Flying
          createRogueMon({ speciesId: 'aerodactyl', level: 100 }), // Rock/Flying
          createRogueMon({ speciesId: 'salamence', level: 100 }),  // Dragon/Flying
          createRogueMon({ speciesId: 'kingdra', level: 100 }),    // Water/Dragon
        ],
        stats: {
          battlesWon: 36,
          monsCaught: 6,
          faintedCount: 0,
          shinyCaught: 0,
          legendsCaught: 0,
          totalMoneyEarned: 0,
          dragonFlightContractBroken: false,
        },
      })
    );
    assert.equal(lanceClassicMix.intact, true);
    assert.equal(lanceClassicMix.bonusPct, 0.3);

    const lanceBroken = evaluateCardLeaderboardContract(
      mkRun({
        equippedCardId: 'lance',
        stats: {
          battlesWon: 36,
          monsCaught: 4,
          faintedCount: 0,
          shinyCaught: 0,
          legendsCaught: 0,
          totalMoneyEarned: 0,
          dragonFlightContractBroken: true,
        },
      })
    );
    assert.equal(lanceBroken.intact, false);

    // 6. Steven (mineral_guard): Steel/Rock only (Ground excluded!), +5% per item-holding living mon (3 equipped -> +15%, 6 equipped -> +30%)
    assert.ok(getSpeciesForwardLineageTypes('piplup').includes('Steel'), 'Piplup forward lineage includes Steel (Empoleon)');
    const stevenMineral = evaluateCardLeaderboardContract(
      mkRun({
        equippedCardId: 'steven',
        party: [
          createRogueMon({ speciesId: 'metagross', level: 100, item: 'leftovers' }),
          createRogueMon({ speciesId: 'aggron', level: 100, item: 'rockyhelmet' }),
          createRogueMon({ speciesId: 'skarmory', level: 100, item: 'sitrusberry' }),
          createRogueMon({ speciesId: 'armaldo', level: 100 }), // no item -> not counted
        ],
        stats: {
          battlesWon: 36,
          monsCaught: 4,
          faintedCount: 0,
          shinyCaught: 0,
          legendsCaught: 0,
          totalMoneyEarned: 0,
          mineralContractBroken: false,
        },
      })
    );
    assert.equal(stevenMineral.intact, true);
    assert.equal(stevenMineral.bonusPct, 0.15);
    // Pure Ground (Claydol: Ground/Psychic) must NOT qualify for Steven's Steel/Rock contract
    const stevenGroundReject = evaluateCardLeaderboardContract(
      mkRun({
        equippedCardId: 'steven',
        party: [
          createRogueMon({ speciesId: 'metagross', level: 100, item: 'leftovers' }),
          createRogueMon({ speciesId: 'claydol', level: 100, item: 'sitrusberry' }),
        ],
      })
    );
    assert.equal(stevenGroundReject.intact, false, 'Steven mineral_guard must exclude Ground-only species like Claydol');

    // 7. Red (kanto_origin): non-Gen1 mode + Gen 1 Kanto non-legendary (#001-#151) all run -> +35%; ₽400 boss bounty passive
    const redCard = getCharacterCardById('red');
    assert.equal(redCard.bossWinBonusMoney, 400);
    assert.equal(redCard.startBattleBoosters, undefined, 'Red must no longer grant overpowered X-Attack/X-SpAtk boosters');
    assert.equal(canReachKantoOriginSpecies('pichu'), true, 'Pichu can evolve into Kanto Pikachu');
    assert.equal(canReachKantoOriginSpecies('munchlax'), true, 'Munchlax can evolve into Kanto Snorlax');
    assert.equal(isKantoOriginSpecies('ninetalesalola'), false, 'Alolan regional form is not Kanto origin');
    assert.equal(isKantoOriginSpecies('zapdos'), false, 'Gen 1 legendaries are excluded from Red contract');
    assert.equal(canReachKantoOriginSpecies('scizor'), false, 'Gen 2 evolution Scizor breaks Kanto origin');

    const redKantoParty = [
      createRogueMon({ speciesId: 'pikachu', level: 100 }),
      createRogueMon({ speciesId: 'charizard', level: 100 }),
      createRogueMon({ speciesId: 'snorlax', level: 100 }),
      createRogueMon({ speciesId: 'lapras', level: 100 }),
    ];
    const redModernOk = evaluateCardLeaderboardContract(
      mkRun({
        equippedCardId: 'red',
        pokedexVariant: 'POKEDEX_VARIANT_ROGUE_MODERN',
        party: redKantoParty,
        stats: { battlesWon: 36, monsCaught: 4, faintedCount: 0, shinyCaught: 0, legendsCaught: 0, totalMoneyEarned: 0, usedLegendInRun: false, kantoOriginContractBroken: false },
      })
    );
    assert.equal(redModernOk.intact, true);
    assert.equal(redModernOk.bonusPct, 0.35);

    const redGen1ModeRejected = evaluateCardLeaderboardContract(
      mkRun({
        equippedCardId: 'red',
        pokedexVariant: 'POKEDEX_VARIANT_KANTO_LETSGO',
        party: redKantoParty,
        stats: { battlesWon: 36, monsCaught: 4, faintedCount: 0, shinyCaught: 0, legendsCaught: 0, totalMoneyEarned: 0, usedLegendInRun: false, kantoOriginContractBroken: false },
      })
    );
    assert.equal(redGen1ModeRejected.intact, false, 'Red kanto_origin must NOT activate in Gen 1-only mode');
    assert.equal(redGen1ModeRejected.bonusPct, 0);

    const redNonKantoBroken = evaluateCardLeaderboardContract(
      mkRun({
        equippedCardId: 'red',
        pokedexVariant: 'POKEDEX_VARIANT_ROGUE_MODERN',
        party: redKantoParty,
        stats: { battlesWon: 36, monsCaught: 5, faintedCount: 0, shinyCaught: 0, legendsCaught: 0, totalMoneyEarned: 0, usedLegendInRun: false, kantoOriginContractBroken: true },
      })
    );
    assert.equal(redNonKantoBroken.intact, false);

    // 8. Leon (small_squad): maxPartySizeReached <= 3 -> +40% (>=4 breaks)
    const leon3 = evaluateCardLeaderboardContract(
      mkRun({
        equippedCardId: 'leon',
        party: [
          createRogueMon({ speciesId: 'charizard', level: 100 }),
          createRogueMon({ speciesId: 'dragapult', level: 100 }),
          createRogueMon({ speciesId: 'aegislash', level: 100 }),
        ],
        stats: { battlesWon: 36, monsCaught: 3, faintedCount: 0, shinyCaught: 0, legendsCaught: 0, totalMoneyEarned: 0, maxPartySizeReached: 3 },
      })
    );
    assert.equal(leon3.intact, true);
    assert.equal(leon3.bonusPct, 0.4);
    const leon4Broken = evaluateCardLeaderboardContract(
      mkRun({
        equippedCardId: 'leon',
        party: [createRogueMon({ speciesId: 'charizard', level: 100 })],
        stats: { battlesWon: 36, monsCaught: 4, faintedCount: 0, shinyCaught: 0, legendsCaught: 0, totalMoneyEarned: 0, maxPartySizeReached: 4 },
      })
    );
    assert.equal(leon4Broken.intact, false, 'Leon single-rule contract must break at maxPartySizeReached=4');

    // 9. Wally (low_bst): maxMonBstUsed <= 450 & party <= 450 -> +45% (>450 breaks)
    const wallyParty = [
      createRogueMon({ speciesId: 'quagsire', level: 100 }),
      createRogueMon({ speciesId: 'pachirisu', level: 100 }),
    ];
    const wally450 = evaluateCardLeaderboardContract(
      mkRun({
        equippedCardId: 'wally',
        party: wallyParty,
        stats: { battlesWon: 36, monsCaught: 6, faintedCount: 0, shinyCaught: 0, legendsCaught: 0, totalMoneyEarned: 0, maxMonBstUsed: 445 },
      })
    );
    assert.equal(wally450.intact, true);
    assert.equal(wally450.bonusPct, 0.45);
    const wally460Broken = evaluateCardLeaderboardContract(
      mkRun({
        equippedCardId: 'wally',
        party: wallyParty,
        stats: { battlesWon: 36, monsCaught: 6, faintedCount: 0, shinyCaught: 0, legendsCaught: 0, totalMoneyEarned: 0, maxMonBstUsed: 460 },
      })
    );
    assert.equal(wally460Broken.intact, false, 'Wally single-rule low_bst must reject BST 460 (>450)');

    // 10. Contract bonus only applies on VICTORY, not DEFEAT
    const redDefeat = calculateRunScoreBreakdown(
      mkRun({ equippedCardId: 'red', pokedexVariant: 'POKEDEX_VARIANT_ROGUE_MODERN', party: redKantoParty, status: 'DEFEAT' })
    );
    assert.equal(
      redDefeat.additiveModifiers.some((m) => m.labelZh.includes('初代传奇')),
      false,
      'Prestige Contract must not award bonus on DEFEAT'
    );
  });

  test('Cloud One-Time Transfer Code (Plan B): format, peek, atomic one-time consume, superseding, expiry & hubBag sanitization', () => {
    const rawCode = generateTransferCode();
    assert.match(rawCode, /^ER-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}$/);
    const stripped = rawCode.replace(/^ER-/, '').replace(/-/g, '').toLowerCase();
    assert.equal(normalizeTransferCode(stripped), rawCode, 'Must accept lowercase 8-char code without ER- prefix');
    assert.equal(normalizeTransferCode(` er ${stripped.slice(0, 4)} ${stripped.slice(4)} `), rawCode);
    assert.equal(normalizeTransferCode('ER-0000-1111'), null, 'Must reject ambiguous 0/O/1/I characters');

    const store = new ProfileStore(':memory:');
    try {
      const p = store.createGuest('引继测试员');
      p.money = 88888;
      p.hallOfFameCount = 3;
      store.saveProfile(p);

      // Issue code 1 -> issue code 2 must invalidate code 1
      const c1 = store.createTransferCode(p.id);
      const c2 = store.createTransferCode(p.id);
      assert.equal(store.peekTransferCode(c1.code), null, 'Regenerating transfer code must invalidate previous code');

      // Peek does NOT consume code 2
      const peek1 = store.peekTransferCode(c2.code.toLowerCase().replace(/-/g, ''));
      assert.equal(peek1?.profileId, p.id);
      const peek2 = store.peekTransferCode(c2.code);
      assert.equal(peek2?.profileId, p.id);

      // Consume works once and returns the exact original profileId
      const redeemed = store.consumeTransferCode(c2.code);
      assert.equal(redeemed?.profileId, p.id);
      assert.equal(store.peekTransferCode(c2.code), null, 'Consumed transfer code must not peek again');
      assert.equal(store.consumeTransferCode(c2.code), null, 'Consumed transfer code must not redeem twice');

      // Expired code must fail immediately
      const expired = store.createTransferCode(p.id, -1000);
      assert.equal(store.peekTransferCode(expired.code), null);
      assert.equal(store.consumeTransferCode(expired.code), null);

      // Unsigned legacy import must clamp & whitelist hubBag quantities (F3 + F13 Option A)
      const cleanLegacy = sanitizeImportedProfile(
        {
          id: p.id,
          nickname: '旧存档测试',
          townDistricts: ['marts'],
          hubUpgrades: ['town_marts_tms', 'town_marts_tms_plus'],
          hubBag: {
            balls: { 'ultra-ball': 9999, 'master-ball': 9999 } as unknown as NonNullable<PlayerProfile['hubBag']>['balls'],
            heals: { 'full-restore': 500, 'rare-candy': 99 } as unknown as NonNullable<PlayerProfile['hubBag']>['heals'],
            heldItems: { leftovers: 999, 'bad$key': 5 },
            tms: ['earthquake', 'earthquake', 'icebeam'],
            evoItems: { 'fire-stone': 999, 'evo-stone': 999 },
            coinCases: { small: 99, large: 99 },
          },
        },
        { signed: false, safeProfileId: p.id }
      );
      assert.equal((cleanLegacy.hubBag?.balls as Record<string, number>)?.['ultra-ball'], 20);
      assert.equal((cleanLegacy.hubBag?.balls as Record<string, number>)?.['master-ball'], undefined);
      assert.equal((cleanLegacy.hubBag?.heals as Record<string, number>)?.['rare-candy'], undefined);
      assert.equal((cleanLegacy.hubBag?.heldItems as Record<string, number>)?.leftovers, 20);
      assert.equal((cleanLegacy.hubBag?.heldItems as Record<string, number>)?.['bad$key'], undefined);
      assert.equal((cleanLegacy.hubBag?.evoItems as Record<string, number>)?.['fire-stone'], 20);
      assert.equal((cleanLegacy.hubBag?.evoItems as Record<string, number>)?.['evo-stone'], undefined);
      assert.deepEqual(cleanLegacy.hubBag?.tms, ['earthquake', 'icebeam']);
      assert.equal(cleanLegacy.hubBag?.coinCases.small, 3);
      assert.equal(cleanLegacy.hubBag?.coinCases.large, 1);
    } finally {
      store.close();
    }
  });

  test('Dynamic Unique Lab (Option A1): rolling rarities/slots, lock persistence, Levitate Gengar evolution & HoF legality preservation', () => {
    // 1. Progressive slots & rarities scale across the 3 Prof Lab upgrades
    assert.equal(getUniqueLabSlotCount([]), 0);
    assert.equal(getUniqueLabSlotCount(['town_lab_unique_mon']), 3);
    assert.equal(getUniqueLabSlotCount(['town_lab_unique_mon', 'town_lab_unique_epic']), 4);
    assert.equal(getUniqueLabSlotCount(['town_lab_unique_mon', 'town_lab_unique_epic', 'town_lab_unique_exotic']), 5);
    assert.equal(getUniqueLabMaxLocked([]), 0);
    assert.equal(getUniqueLabMaxLocked(['town_lab_unique_mon']), 1);
    assert.equal(getUniqueLabMaxLocked(['town_lab_unique_mon', 'town_lab_unique_epic', 'town_lab_unique_exotic']), 1);
    assert.deepEqual(getUniqueLabUnlockedRarities(['town_lab_unique_mon']), ['COMMON', 'RARE']);
    assert.deepEqual(getUniqueLabUnlockedRarities(['town_lab_unique_mon', 'town_lab_unique_epic']), ['COMMON', 'RARE', 'EPIC']);
    assert.deepEqual(
      getUniqueLabUnlockedRarities(['town_lab_unique_mon', 'town_lab_unique_epic', 'town_lab_unique_exotic']),
      ['COMMON', 'RARE', 'EPIC', 'EXOTIC']
    );

    // 2. Dynamic roll fills slots, preserves locked offers across forceRefresh and run countdown ticks
    const rng = createEncounterRng('UNIQUE-LAB-TEST-SEED');
    const initial = rollUniqueLabOffers({
      slotCount: 5,
      unlockedRarities: ['COMMON', 'RARE', 'EPIC', 'EXOTIC'],
      exoticCatalog: UNIQUE_LAB_SIGNALS_CATALOG,
      rng,
    });
    assert.equal(initial.length, 5);
    initial[0].locked = true;
    const lockedId = initial[0].id;
    const refreshed = rollUniqueLabOffers({
      existingOffers: initial,
      slotCount: 5,
      unlockedRarities: ['COMMON', 'RARE', 'EPIC', 'EXOTIC'],
      exoticCatalog: UNIQUE_LAB_SIGNALS_CATALOG,
      rng,
      forceRefreshUnlocked: true,
    });
    assert.equal(refreshed.length, 5);
    assert.equal(refreshed.some((o) => o.id === lockedId && o.locked), true, 'Locked offer must survive manual refresh');

    const ticked = tickUniqueLabOffersAfterRun({
      existingOffers: [{ ...refreshed[0], locked: true, runsRemaining: 1 }, { ...refreshed[1], locked: false, runsRemaining: 1 }],
      slotCount: 2,
      unlockedRarities: ['COMMON', 'RARE'],
      exoticCatalog: UNIQUE_LAB_SIGNALS_CATALOG,
      rng,
    });
    assert.equal(ticked.some((o) => o.id === refreshed[0].id), true, 'Locked offer must never expire');
    assert.equal(ticked.some((o) => o.id === refreshed[1].id), false, 'Expired unlocked offer must rotate out');

    // 3. Bug 2 regression: Exotic Levitate Gastly -> Haunter -> Gengar MUST preserve Levitate!
    const gastlyDef = UNIQUE_LAB_SIGNALS_CATALOG.find((s) => s.id === 'unique_levitate_gastly')!;
    const uniqueGastly = buildUniqueMonFromOffer(
      {
        id: 'uq_gastly_test',
        speciesId: gastlyDef.speciesId,
        dexNum: 92,
        name: 'Gastly',
        rarity: 'EXOTIC',
        titleZh: gastlyDef.nameZh,
        exoticAbility: gastlyDef.ability,
        exoticMoveIds: [gastlyDef.signatureMoveId, ...(gastlyDef.extraMoveIds ?? [])],
        nature: gastlyDef.nature,
        runsRemaining: 3,
        lockCost: 6500,
        locked: true,
      },
      { level: 30, rng }
    );
    assert.equal(uniqueGastly.ability, 'Levitate');
    assert.equal(uniqueGastly.uniqueMeta?.exoticAbility, 'Levitate');
    assert.equal(uniqueGastly.moves.some((m) => m.id === 'nastyplot'), true);
    assert.equal(uniqueGastly.moves.some((m) => m.id === 'icebeam'), true);

    assert.equal(evolveRogueMon(uniqueGastly, 'haunter'), true);
    assert.equal(uniqueGastly.ability, 'Levitate');
    assert.equal(evolveRogueMon(uniqueGastly, 'gengar', true, 'link-cable'), true);
    assert.equal(uniqueGastly.speciesId, 'gengar');
    assert.equal(uniqueGastly.ability, 'Levitate', 'Unique Levitate Gastly MUST keep Levitate upon evolving into Gengar!');

    // 4. Bug 1 regression: Hall of Fame audit preserves valid Unique abilities & moves while blocking hacks
    const hofClean = normalizePartyToLevel100([uniqueGastly]);
    assert.equal(hofClean.length, 1);
    assert.equal(hofClean[0].ability, 'Levitate', 'HoF Lv.100 audit must preserve valid Unique Levitate on Gengar');
    assert.equal(hofClean[0].moves.some((m) => m.id === 'icebeam'), true, 'HoF audit must preserve valid Unique exotic Ice Beam on Gengar');
    assert.equal(hofClean[0].uniqueMeta?.rarity, 'EXOTIC');

    // Tampered uniqueMeta with Wonder Guard / Roar of Time must STILL be rejected!
    const hackedMeta = sanitizeUniqueMeta({
      uniqueId: 'hack',
      rarity: 'EXOTIC',
      exoticAbility: 'Wonder Guard',
      exoticMoveIds: ['roaroftime'],
    });
    assert.equal(hackedMeta, undefined, 'Forged Wonder Guard / Roar of Time uniqueMeta must be rejected');

    // 5. Wild encounter with locked DynamicUniqueOffer spawns stamped uniqueMeta mon
    const wildUnique = generateWildEncounter({
      seed: 'UNIQUE-ENCOUNTER-SEED',
      pokedexVariant: 'POKEDEX_VARIANT_ROGUE_MODERN',
      stage: 2,
      levelCap: 35,
      diffBonus: 0,
      roomType: 'WILD_DEN',
      doubles: false,
      shinyCharm: false,
      uniqueOffers: [refreshed[0]],
      uniqueRollChance: 1,
    });
    assert.equal(wildUnique.triggeredUniqueSignalId, refreshed[0].id);
    assert.equal(wildUnique.enemyTeam[0]?.uniqueMeta?.uniqueId, refreshed[0].id);
    assert.equal(wildUnique.enemyTeam[0]?.uniqueMeta?.rarity, refreshed[0].rarity);
  });

  test('Exotic 24-species 4-move expansion, 4x31 IVs, direct lab shiny rolls & 4-move HoF audit', () => {
    // 1. Catalog has 24 curated EXOTIC species, every one with 4 valid moves & whitelisted ability/moves
    assert.equal(UNIQUE_LAB_SIGNALS_CATALOG.length, 24);
    for (const sig of UNIQUE_LAB_SIGNALS_CATALOG) {
      const moves = [sig.signatureMoveId, ...(sig.extraMoveIds ?? [])];
      assert.equal(moves.length, 4, `Exotic ${sig.id} must have 4 curated cross-species moves`);
      const sanitized = sanitizeUniqueMeta({
        uniqueId: `${sig.id}_test`,
        rarity: 'EXOTIC',
        exoticTemplateId: sig.id,
        titleZh: sig.nameZh,
        exoticAbility: sig.ability,
        exoticMoveIds: moves,
      });
      assert.ok(sanitized, `sanitizeUniqueMeta must accept Exotic ${sig.id}`);
      assert.equal(sanitized.exoticAbility, sig.ability, `Ability ${sig.ability} must be whitelisted`);
      assert.equal(sanitized.exoticMoveIds.length, 4, `All 4 moves of ${sig.id} must survive sanitizeUniqueMeta`);
      assert.equal(sanitized.exoticTemplateId, sig.id);
    }

    // 2. Exotic build guarantees 4x31 IVs, 4 moves, and guaranteed shiny when offer.isShiny=true
    const farfetchd = UNIQUE_LAB_SIGNALS_CATALOG.find((s) => s.id === 'unique_sharp_farfetchd')!;
    assert.ok(farfetchd);
    const shinyExoticMon = buildUniqueMonFromOffer(
      {
        id: 'unique_sharp_farfetchd_s1',
        speciesId: farfetchd.speciesId,
        dexNum: 83,
        name: "Farfetch'd",
        rarity: 'EXOTIC',
        exoticTemplateId: farfetchd.id,
        titleZh: farfetchd.nameZh,
        exoticAbility: farfetchd.ability,
        exoticMoveIds: [farfetchd.signatureMoveId, ...(farfetchd.extraMoveIds ?? [])],
        nature: farfetchd.nature,
        isShiny: true,
        runsRemaining: 4,
        lockCost: 6500,
        locked: true,
      },
      { level: 40, shiny: false, rng: createEncounterRng('EXOTIC-4V-SHINY') }
    );
    assert.equal(shinyExoticMon.shiny, true, 'Offer rolled shiny in lab MUST spawn shiny even if wild shiny roll is false');
    const perfectIvs = Object.values(shinyExoticMon.ivs).filter((v) => v === 31).length;
    assert.ok(perfectIvs >= 4, `EXOTIC must guarantee >= 4x31 IVs, got ${perfectIvs}`);
    assert.equal(shinyExoticMon.moves.length, 4);

    // 3. HoF Lv.100 legality audit preserves ALL 4 cross-species moves + Sharpness on Farfetch'd
    const hofFarfetchd = normalizePartyToLevel100([shinyExoticMon])[0]!;
    assert.equal(hofFarfetchd.ability, 'Sharpness');
    assert.deepEqual(
      hofFarfetchd.moves.map((m) => m.id),
      ['sacredsword', 'ceaselessedge', 'solarblade', 'bitterblade']
    );

    // 3b. In-run free Move Relearner ALWAYS allows relearning overwritten Unique exotic moves at the top!
    const overwrittenExotic = {
      ...shinyExoticMon,
      moves: shinyExoticMon.moves.filter((m) => m.id !== 'bitterblade'),
    };
    const relearnList = getMonRelearnableMoves(overwrittenExotic);
    assert.equal(
      relearnList[0]?.id,
      'bitterblade',
      'Overwritten Unique exotic move (Bitter Blade) must be freely relearnable at top of in-run relearn list'
    );

    // 4. Direct lab shiny rolls occur at balanced ~3%-8% rate (no longer 45%-55% inflation)
    let seenExotic = 0;
    let seenShinyExotic = 0;
    for (let i = 0; i < 80; i++) {
      const rolled = rollUniqueLabOffers({
        slotCount: 5,
        unlockedRarities: ['COMMON', 'RARE', 'EPIC', 'EXOTIC'],
        exoticCatalog: UNIQUE_LAB_SIGNALS_CATALOG,
        hasShinyResearch: true,
        collectedExoticIds: UNIQUE_LAB_SIGNALS_CATALOG.map((s) => s.id),
        collectedShinyExoticIds: [],
        rng: createEncounterRng(`EXOTIC-SHINY-LAB-${i}`),
      });
      for (const o of rolled) {
        if (o.rarity === 'EXOTIC') {
          seenExotic++;
          if (o.isShiny) seenShinyExotic++;
        }
      }
    }
    assert.ok(seenExotic > 0, 'Must roll EXOTIC offers');
    assert.ok(seenShinyExotic > 0, 'Must still roll direct shiny EXOTIC offers in lab');
    assert.ok(
      seenShinyExotic / seenExotic < 0.25,
      `EXOTIC shiny rate (${seenShinyExotic}/${seenExotic}) must reflect balanced ~8% instead of old 55%`
    );

    // 5. Balanced in-run catch tier multipliers (4x/3x/2x/1.5x/1x) & Legendary floor 12
    assert.equal(computeRogueModifiedCatchParams({ startBallRate: 1, baseCatchRate: 3, stage: 0 }).effectiveBallRate, 4);
    assert.equal(computeRogueModifiedCatchParams({ startBallRate: 1, baseCatchRate: 3, stage: 0 }).effectiveCatchRate, 12);
    assert.equal(computeRogueModifiedCatchParams({ startBallRate: 1, baseCatchRate: 45, stage: 5 }).effectiveBallRate, 1.5);
    assert.equal(computeRogueModifiedCatchParams({ startBallRate: 1, baseCatchRate: 20, stage: 8 }).effectiveCatchRate, 25);
  });

  test('Module A Embark & Rules Gate: curse_wild_tough/curse_release_fainted catalog metadata, Dark Deal exclusion & releaseOnFaint shop filter', () => {
    const wildTough = getCharmCurseMeta('curse_wild_tough');
    assert.ok(wildTough, 'curse_wild_tough must exist in CURSES_CATALOG');
    assert.equal(wildTough.nameZh, '强敌诅咒');
    assert.equal(wildTough.poolDisabled, true, 'curse_wild_tough must be poolDisabled (campaign-only)');

    const releaseFainted = getCharmCurseMeta('curse_release_fainted');
    assert.ok(releaseFainted, 'curse_release_fainted must exist in CURSES_CATALOG');
    assert.equal(releaseFainted.nameZh, '放生诅咒');
    assert.equal(releaseFainted.poolDisabled, true, 'curse_release_fainted must be poolDisabled (campaign-only)');

    for (let i = 0; i < 30; i++) {
      const offer = rollDarkDealOffering(`module-a-dark-deal-${i}`, [], []);
      assert.notEqual(
        offer.hiddenCurse.id,
        'curse_wild_tough',
        'rollDarkDealOffering must never roll campaign-only curse_wild_tough'
      );
      assert.notEqual(
        offer.hiddenCurse.id,
        'curse_release_fainted',
        'rollDarkDealOffering must never roll campaign-only curse_release_fainted'
      );
    }

    const shopWithRelease = buildReststopShopItems('SHOP', 'module-a-shop-seed', 1.0, 5, false, false, {
      releaseOnFaint: true,
    });
    assert.equal(
      shopWithRelease.some((item) => item.itemKey === 'revive' || item.itemKey === 'max-revive'),
      false,
      'Reststop SHOP with releaseOnFaint=true must hide Revive and Max Revive'
    );

    const shopWithoutRelease = buildReststopShopItems('SHOP', 'module-a-shop-seed', 1.0, 5, false, false, {
      releaseOnFaint: false,
    });
    assert.equal(
      shopWithoutRelease.some((item) => item.itemKey === 'revive' || item.itemKey === 'max-revive'),
      true,
      'Reststop SHOP with releaseOnFaint=false at stage 5 should stock Revive/Max Revive'
    );
  });

  test('Acrobatics & sibling conditional moves: TM/TR catalog, Tutor filter, live dynamic display power & AI scoring', () => {
    // 1. TM & TR catalogs include Acrobatics + sibling high-frequency competitive moves
    for (const tmId of ['acrobatics', 'flipturn', 'terablast', 'rapidspin']) {
      assert.ok(TM_CATALOG.some((t) => t.moveId === tmId), `TM_CATALOG must include ${tmId}`);
    }
    for (const trId of ['tripleaxel', 'scaleshot', 'grassknot', 'lowkick', 'storedpower', 'weatherball', 'foulplay', 'dualwingbeat']) {
      assert.ok(TR_CANDIDATE_CATALOG.some((t) => t.moveId === trId), `TR_CANDIDATE_CATALOG must include ${trId}`);
    }

    // 2. Gen 9 Tutor supplement preserves low-nominal-BP competitive moves (Acrobatics, Scale Shot, Low Kick, Dual Wingbeat, Snarl)
    const roaringMoon = createRogueMon({ speciesId: 'roaringmoon', level: 50 });
    roaringMoon.moves = [];
    const moonTutorIds = new Set(getSpeciesTutorMoves(roaringMoon).map((m) => m.id));
    assert.ok(moonTutorIds.has('acrobatics'), 'Roaring Moon tutor list must preserve Acrobatics (55 -> 110)');
    assert.ok(moonTutorIds.has('snarl'), 'Roaring Moon tutor list must preserve Snarl (55)');

    const koraidon = createRogueMon({ speciesId: 'koraidon', level: 50 });
    koraidon.moves = [];
    const korTutorIds = new Set(getSpeciesTutorMoves(koraidon).map((m) => m.id));
    assert.ok(korTutorIds.has('acrobatics'), 'Koraidon tutor list must preserve Acrobatics');
    assert.ok(korTutorIds.has('scaleshot'), 'Koraidon tutor list must preserve Scale Shot (multi-hit)');
    assert.ok(korTutorIds.has('lowkick'), 'Koraidon tutor list must preserve Low Kick (weight-based 0 BP)');
    assert.ok(korTutorIds.has('dualwingbeat'), 'Koraidon tutor list must preserve Dual Wingbeat (2-hit)');

    // 3. Live dynamic display basePower & type in RogueBattleSession
    const makePair = (item: string, moves: string[], status: '' | 'brn' = '') => {
      const hero = createRogueMon({ speciesId: 'hawlucha', level: 50, customMoves: moves, item, nature: 'Adamant' });
      hero.ivs = { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 };
      hero.status = status;
      const foe = createRogueMon({ speciesId: 'snorlax', level: 50, customMoves: ['splash'], nature: 'Bold' });
      foe.ivs = { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 };
      return new RogueBattleSession([hero], [foe], { kind: 'TRAINER', enemyName: 'Tester', levelCap: 50, stage: 4, battleSeed: 'ACRO-UI' });
    };

    const itemlessSess = makePair('', ['acrobatics', 'facade']);
    const itemlessSnap = itemlessSess.getSnapshot();
    assert.equal(itemlessSnap.availableMoves[0].basePower, 110, 'Itemless Acrobatics button must display 110 power');
    assert.equal(itemlessSnap.availableMoves[1].basePower, 70, 'Healthy Facade button must display 70 power');

    const heldSess = makePair('Leftovers', ['acrobatics', 'facade'], 'brn');
    const heldSnap = heldSess.getSnapshot();
    assert.equal(heldSnap.availableMoves[0].basePower, 55, 'Acrobatics with Leftovers must display 55 power');
    assert.equal(heldSnap.availableMoves[1].basePower, 140, 'Burned Facade button must display 140 power');

    // Verify real damage doubles when itemless vs Leftovers
    const foeMax1 = itemlessSnap.enemyActive!.maxHp;
    itemlessSess.submitAction({ type: 'move', moveSlot: 1 });
    const itemlessDmg = foeMax1 - itemlessSess.getSnapshot().enemyActive!.hp;
    const foeMax2 = heldSnap.enemyActive!.maxHp;
    heldSess.submitAction({ type: 'move', moveSlot: 1 });
    const heldDmg = foeMax2 - heldSess.getSnapshot().enemyActive!.hp;
    assert.ok(itemlessDmg > heldDmg * 1.8, `Itemless Acrobatics (${itemlessDmg}) must deal ~2x held (${heldDmg})`);

    // Weather Ball dynamically changes type & power to Fire / 100 under Sun
    const charizard = createRogueMon({ speciesId: 'charizard', level: 50, customMoves: ['sunnyday', 'weatherball'] });
    const target = createRogueMon({ speciesId: 'snorlax', level: 50, customMoves: ['splash'] });
    const wbSess = new RogueBattleSession([charizard], [target], { kind: 'TRAINER', enemyName: 'W', levelCap: 50, stage: 4, battleSeed: 'WB-1' });
    assert.equal(wbSess.getSnapshot().availableMoves[1].type, 'Normal');
    assert.equal(wbSess.getSnapshot().availableMoves[1].basePower, 50);
    wbSess.submitAction({ type: 'move', moveSlot: 1 }); // Sunny Day
    assert.equal(wbSess.getSnapshot().availableMoves[1].type, 'Fire', 'Weather Ball must switch to Fire in Sun');
    assert.equal(wbSess.getSnapshot().availableMoves[1].basePower, 100, 'Weather Ball must display 100 power in Sun');

    // 4. AI chooses Acrobatics (110) over Aerial Ace (60) when itemless
    const playerWall = createRogueMon({ speciesId: 'snorlax', level: 50, customMoves: ['splash'] });
    const aiHawlucha = createRogueMon({ speciesId: 'hawlucha', level: 50, customMoves: ['aerialace', 'acrobatics'], item: '' });
    const aiSess = new RogueBattleSession([playerWall], [aiHawlucha], {
      kind: 'BOSS',
      enemyName: 'AI',
      levelCap: 50,
      stage: 6,
      difficulty: 'BRUTAL',
      battleSeed: 'AI-ACRO',
    });
    aiSess.submitAction({ type: 'move', moveSlot: 1 });
    const aiLogs = aiSess.getSnapshot().logs.map((l) => l.text).join('\n');
    assert.ok(aiLogs.includes('杂技'), `Itemless AI Hawlucha must pick Acrobatics (110) over Aerial Ace (60), logs:\n${aiLogs}`);
  });

  test('High-Difficulty Switching AI: Turn-1 immunity escape, Stealth Rock hazard awareness, Doubles switch & pivot preference', () => {
    // 1. Turn-1 zero-damage / immunity escape (Earthquake-only Garchomp vs Flying Skarmory -> switches immediately to Zapdos)
    const skarm = createRogueMon({ speciesId: 'skarmory', level: 50, customMoves: ['roost'] });
    const aiChomp = createRogueMon({ speciesId: 'garchomp', level: 50, customMoves: ['earthquake'] });
    const aiZap = createRogueMon({ speciesId: 'zapdos', level: 50, customMoves: ['thunderbolt'] });
    const immSess = new RogueBattleSession([skarm], [aiChomp, aiZap], {
      kind: 'BOSS',
      enemyName: 'Champion',
      levelCap: 50,
      stage: 8,
      difficulty: 'BRUTAL',
      battleSeed: 'AI-SW-IMM',
    });
    immSess.submitAction({ type: 'move', moveSlot: 1 });
    assert.equal(
      immSess.getSnapshot().enemyActive?.speciesId,
      'zapdos',
      'BRUTAL AI walled into 0x Ground immunity must escape immediately on Turn 1 to Zapdos'
    );

    // 2. Hazard-aware switch-in: under Stealth Rock, 45% HP Charizard (4x weak -> lethal 50% SR) must NOT be switched in over healthy Magnezone
    const pSetter = createRogueMon({ speciesId: 'garchomp', level: 50, customMoves: ['stealthrock', 'splash'] });
    const aiDummy = createRogueMon({ speciesId: 'blissey', level: 50, customMoves: ['earthquake'] }); // only Ground -> walled vs Skarm or killed
    const aiWeakZard = createRogueMon({ speciesId: 'charizard', level: 50, customMoves: ['dragonpulse'] });
    aiWeakZard.currentHp = Math.floor(aiWeakZard.maxHp * 0.45);
    const aiHealthySteel = createRogueMon({ speciesId: 'abomasnow', level: 50, customMoves: ['icebeam'] });
    const srSess = new RogueBattleSession([pSetter], [aiDummy, aiWeakZard, aiHealthySteel], {
      kind: 'BOSS',
      enemyName: 'SRBoss',
      levelCap: 50,
      stage: 8,
      difficulty: 'BRUTAL',
      battleSeed: 'AI-SW-SR',
    });
    srSess.submitAction({ type: 'move', moveSlot: 1 }); // Turn 1: Player sets Stealth Rock
    // Now switch Player to Flying Skarmory? Simpler: let's verify Turn 2 when Player uses Splash and AI considers switching out 4x-weak vs Ice!
    const pIce = createRogueMon({ speciesId: 'weavile', level: 50, customMoves: ['stealthrock', 'splash'] });
    const aiGrass = createRogueMon({ speciesId: 'parasect', level: 50, customMoves: ['splash'] }); // 4x weak to Ice? Fire/Flying! Let's use Garchomp (4x weak to Ice)
    const aiLead4x = createRogueMon({ speciesId: 'garchomp', level: 50, customMoves: ['tackle'] });
    const aiDyingZard = createRogueMon({ speciesId: 'charizard', level: 50, customMoves: ['flamethrower'] });
    aiDyingZard.currentHp = Math.floor(aiDyingZard.maxHp * 0.4); // 40% HP < 50% Stealth Rock -> lethal!
    const aiSafeScizor = createRogueMon({ speciesId: 'scizor', level: 50, customMoves: ['bulletpunch'] });
    const srSess2 = new RogueBattleSession([pIce], [aiLead4x, aiDyingZard, aiSafeScizor], {
      kind: 'BOSS',
      enemyName: 'SRBoss2',
      levelCap: 50,
      stage: 8,
      difficulty: 'BRUTAL',
      battleSeed: 'AI-SW-SR2',
    });
    // Force turn 1 Stealth Rock first by putting Scizor as safe counter while Zard would die to SR
    srSess2.submitAction({ type: 'move', moveSlot: 1 }); // Player sets Stealth Rock; AI may switch on Turn 1 to Scizor or Zard before SR
    // Verify even after SR is up, if we start a fresh battle where SR is already set on Turn 1 (via Rock-immune lead), Turn 2 switch picks Scizor not dying Zard!
    const pSetter2 = createRogueMon({ speciesId: 'skarmory', level: 50, customMoves: ['stealthrock', 'roost'] });
    const aiLeadNoSwitch = createRogueMon({ speciesId: 'magneton', level: 50, customMoves: ['earthquake'] });
    const srSess3 = new RogueBattleSession([pSetter2], [aiLeadNoSwitch, aiDyingZard, aiSafeScizor], {
      kind: 'BOSS',
      enemyName: 'SRBoss3',
      levelCap: 50,
      stage: 8,
      difficulty: 'BRUTAL',
      battleSeed: 'AI-SW-SR3',
    });
    // Turn 1: pSetter2 sets SR (or AI escapes on Turn 1); let's check both Zard is not sent to die when SR is present
    srSess3.submitAction({ type: 'move', moveSlot: 1 });
    assert.notEqual(srSess3.getSnapshot().enemyActive?.hp, 0, 'AI must never switch a mon into lethal Stealth Rock');

    // 3. Doubles 2v2 voluntary switch when one slot is completely walled (0x damage)
    const pFly1 = createRogueMon({ speciesId: 'skarmory', level: 50, customMoves: ['roost'] });
    const pFly2 = createRogueMon({ speciesId: 'corviknight', level: 50, customMoves: ['roost'] });
    const aiDbl1 = createRogueMon({ speciesId: 'garchomp', level: 50, customMoves: ['earthquake'] }); // 0x vs both!
    const aiDbl2 = createRogueMon({ speciesId: 'charizard', level: 50, customMoves: ['flamethrower'] });
    const aiDblBench = createRogueMon({ speciesId: 'zapdos', level: 50, customMoves: ['thunderbolt'] });
    const dblSess = new RogueBattleSession([pFly1, pFly2], [aiDbl1, aiDbl2, aiDblBench], {
      kind: 'BOSS',
      enemyName: 'DblBoss',
      levelCap: 50,
      stage: 8,
      difficulty: 'BRUTAL',
      doubles: true,
      battleSeed: 'AI-SW-DBL',
    });
    dblSess.submitAction({ type: 'move', moveSlot: 1 });
    dblSess.submitAction({ type: 'move', moveSlot: 1 });
    const dblActiveIds = dblSess.getSnapshot().enemyActives.map((m) => m.speciesId);
    assert.ok(
      dblActiveIds.includes('zapdos'),
      `Doubles BRUTAL AI must voluntarily switch walled Garchomp out for Zapdos, got [${dblActiveIds.join(', ')}]`
    );

    // 4. Faster disadvantaged AI prefers offensive pivot (U-turn) over equal-power non-pivot (X-Scissor) when bench is healthy
    const pFire = createRogueMon({ speciesId: 'volcarona', level: 50, customMoves: ['splash'] });
    const aiPivot = createRogueMon({ speciesId: 'scizor', level: 50, customMoves: ['uturn', 'xscissor'] }); // 4x weak to Fire, U-turn 70 vs X-Scissor 80
    const aiWaterBench = createRogueMon({ speciesId: 'swampert', level: 50, customMoves: ['waterfall'] });
    const pivSess = new RogueBattleSession([pFire], [aiPivot, aiWaterBench], {
      kind: 'BOSS',
      enemyName: 'PivotBoss',
      levelCap: 50,
      stage: 8,
      difficulty: 'BRUTAL',
      battleSeed: 'AI-PIVOT',
    });
    pivSess.submitAction({ type: 'move', moveSlot: 1 });
    const pivSnap = pivSess.getSnapshot();
    const pivLogs = pivSnap.logs.map((l) => l.text).join('\n');
    assert.ok(
      pivSnap.enemyActive?.speciesId === 'swampert' || pivLogs.includes('急速折返'),
      `Disadvantaged BRUTAL Boss Scizor must either pivot via U-turn or hard-switch to Swampert, active=${pivSnap.enemyActive?.speciesId}`
    );

    // 5. Baby 3-stage friendship evolutions unlock at Lv.16 while final-stage friendship evolutions stay at Lv.30
    for (const [preId, targetId] of [
      ['pichu', 'pikachu'],
      ['cleffa', 'clefairy'],
      ['igglybuff', 'jigglypuff'],
      ['togepi', 'togetic'],
      ['budew', 'roselia'],
    ]) {
      assert.equal(getEligibleEvolutionIds(preId, 15).includes(targetId), false, `${preId} must not evolve at Lv.15`);
      assert.equal(getEligibleEvolutionIds(preId, 16).includes(targetId), true, `${preId} must evolve into ${targetId} at Lv.16`);
    }
    for (const [preId, targetId] of [
      ['riolu', 'lucario'],
      ['munchlax', 'snorlax'],
      ['golbat', 'crobat'],
    ]) {
      assert.equal(getEligibleEvolutionIds(preId, 29).includes(targetId), false, `${preId} must stay gated until Lv.30`);
      assert.equal(getEligibleEvolutionIds(preId, 30).includes(targetId), true, `${preId} must evolve into ${targetId} at Lv.30`);
    }
  });

  test('Module B Audit Remediation: guaranteed Reststops, non-crossing DAG, Gauntlet Stage-0 Legend, stable TM shelf, monotonic route trainer levels & encounter guards', () => {
    // 1. B10 & B20: Zero 0-Reststop maps & zero X-crossing edges across 200 seeds x 14 stages (including previously broken audit-seed-33 stage 11)
    const testSeeds = ['audit-seed-33', ...Array.from({ length: 199 }, (_, i) => `mod-b-dag-${i}`)];
    for (const seed of testSeeds) {
      const sched = createRunSchedule(seed);
      for (let stage = 0; stage < 14; stage++) {
        const nodes = generateStagePath(seed, stage, 5, 'standard', sched);
        const restCount = nodes.filter((n) => n.roomType === 'RESTSTOP').length;
        assert.ok(restCount >= 1, `Standard map (${seed}, stage ${stage}) must have >= 1 RESTSTOP, got ${restCount}`);

        const byId = new Map(nodes.map((n) => [n.id, n]));
        const edgesByDepth = new Map<number, Array<{ fromY: number; toY: number }>>();
        for (const n of nodes) {
          for (const nextId of n.nextIds) {
            const target = byId.get(nextId);
            assert.ok(target, `Edge target ${nextId} must exist`);
            const list = edgesByDepth.get(n.depth) ?? [];
            list.push({ fromY: n.gridY ?? n.lane, toY: target.gridY ?? target.lane });
            edgesByDepth.set(n.depth, list);
          }
        }
        for (const [depth, edges] of edgesByDepth.entries()) {
          for (let i = 0; i < edges.length; i++) {
            for (let j = i + 1; j < edges.length; j++) {
              const a = edges[i];
              const b = edges[j];
              const crosses = (a.fromY < b.fromY && a.toY > b.toY) || (a.fromY > b.fromY && a.toY < b.toY);
              assert.equal(
                crosses,
                false,
                `DAG (${seed}, stage ${stage}, depth ${depth}) must have zero X-crossing edges`
              );
            }
          }
        }
      }
    }

    // 2. B12: Gauntlet Stage 0 always spawns LEGENDARY and zero TEAM_HIDEOUT
    for (let i = 0; i < 20; i++) {
      const seed = `mod-b-gauntlet-${i}`;
      const sched = createRunSchedule(seed);
      const nodes = generateStagePath(seed, 0, 6, 'gauntlet', sched);
      assert.equal(
        nodes.some((n) => n.roomType === 'LEGENDARY'),
        true,
        `Gauntlet stage 0 (${seed}) must spawn a LEGENDARY room`
      );
      assert.equal(
        nodes.some((n) => n.roomType === 'TEAM_HIDEOUT'),
        false,
        `Gauntlet stage 0 (${seed}) must not spawn TEAM_HIDEOUT`
      );
    }

    // 3. B2: getSelectableNodeIds enforces activeNodeId lock until completed
    const sampleNodes = generateStagePath('mod-b-lock', 0, 5, 'standard');
    const depth0 = sampleNodes.filter((n) => n.depth === 0);
    assert.ok(depth0.length >= 2, 'Depth 0 should have >= 2 sibling entrances');
    const lockedRun = {
      status: 'ACTIVE' as const,
      nodes: sampleNodes,
      activeNodeId: depth0[0].id,
      currentNodeId: null,
      completedNodeIds: [] as string[],
    } as Parameters<typeof getSelectableNodeIds>[0];
    assert.deepEqual(
      getSelectableNodeIds(lockedRun),
      [depth0[0].id],
      'activeNodeId must lock selectable nodes to the entered node (no sibling branch hopping)'
    );

    // 4. B4, B5, B13: Stable TM shelf across purchases, FULL enhancers complete, discount badges & Mega rotation
    for (let i = 0; i < 50; i++) {
      const seed = `mod-b-shop-${i}`;
      const before = buildReststopShopItems('SHOP', seed, 1.0, 3, true, false, {
        ownedTmIds: [],
        firstTmOrGimmickDiscountMult: 0.7,
      });
      const tmsBefore = before.filter((x) => x.category === 'tm');
      assert.equal(tmsBefore.length, 3);
      assert.ok(tmsBefore[0].basePrice && tmsBefore[0].basePrice > tmsBefore[0].price, 'Leon 7折 must populate basePrice');
      assert.ok(tmsBefore[0].discountBadgeZh?.includes('丹帝'), 'Leon 7折 must populate discountBadgeZh');

      const after = buildReststopShopItems('SHOP', seed, 1.0, 3, true, false, {
        ownedTmIds: [tmsBefore[0].itemKey],
      });
      const tmsAfter = after.filter((x) => x.category === 'tm');
      assert.deepEqual(
        tmsAfter.map((x) => x.id),
        tmsBefore.map((x) => x.id),
        `Buying 1st TM on seed ${seed} must NEVER scramble remaining TM IDs`
      );
      assert.equal(tmsAfter[0].soldOut, true, 'Purchased TM must be marked soldOut=true');
      assert.equal(Boolean(tmsAfter[1].soldOut), false);
    }

    const fullShop = buildReststopShopItems('FULL', 'mod-b-full', 1.0, 12, true, true, {
      enabledGimmicks: ['mega'],
      partySpeciesIds: ['charizard'],
      ownedHeldItemKeys: ['charizarditex', 'charizarditey'],
    });
    assert.equal(fullShop.some((i) => i.itemKey === 'dire-hit'), true, 'FULL reststop must include dire-hit');
    assert.equal(fullShop.some((i) => i.itemKey === 'ability-capsule'), true, 'FULL reststop must include ability-capsule');
    assert.equal(fullShop.some((i) => i.itemKey === 'ability-patch'), true, 'FULL reststop must include ability-patch');
    const megaItems = fullShop.filter((i) => i.meta?.gimmickKind === 'mega_stone');
    assert.equal(
      megaItems.every((i) => i.itemKey !== 'charizarditex' && i.itemKey !== 'charizarditey'),
      true,
      'Owned Mega Stones must be deprioritized so other Mega Stones rotate into the shop'
    );

    // 5. B12: Route trainer level curve strictly monotonic CALM <= AVERAGE <= TOUGH across all stages & Gauntlet Stage 0
    for (let stage = 0; stage < 14; stage++) {
      const cap = stage < 8 ? 15 + stage * 10 : stage < 12 ? 85 + (stage - 7) * 3 : 100;
      const prevCap = stage === 0 ? 10 : stage - 1 < 8 ? 15 + (stage - 1) * 10 : stage - 1 < 12 ? 85 + (stage - 8) * 3 : 100;
      for (const soft of [Math.min(cap, prevCap + 4), cap]) {
        const calm = calculateAuthenticRouteTrainerLevel({ stage, levelCap: cap, softLevelCap: soft, subType: 'CALM' });
        const avg = calculateAuthenticRouteTrainerLevel({ stage, levelCap: cap, softLevelCap: soft, subType: 'AVERAGE' });
        const tough = calculateAuthenticRouteTrainerLevel({ stage, levelCap: cap, softLevelCap: soft, subType: 'TOUGH' });
        assert.ok(
          calm <= avg && avg <= tough,
          `Stage ${stage} (cap=${cap}, soft=${soft}) levels must be monotonic: CALM=${calm}, AVG=${avg}, TOUGH=${tough}`
        );
      }
    }
    const gCalm = calculateAuthenticRouteTrainerLevel({ stage: 0, levelCap: 55, softLevelCap: 52, subType: 'CALM' });
    const gAvg = calculateAuthenticRouteTrainerLevel({ stage: 0, levelCap: 55, softLevelCap: 52, subType: 'AVERAGE' });
    const gTough = calculateAuthenticRouteTrainerLevel({ stage: 0, levelCap: 55, softLevelCap: 52, subType: 'TOUGH' });
    assert.ok(gCalm >= 45 && gCalm <= gAvg && gAvg <= gTough && gTough <= 55, `Gauntlet Stage 0 trainer levels invalid: ${gCalm}/${gAvg}/${gTough}`);

    // 6. B14 & B16: Dual-type Honey Tree invalid-type guard, Isle of Armor legend dedup & Unique IV charm delta
    const safeHoney = generateWildEncounter({
      seed: 'mod-b-honey-invalid',
      pokedexVariant: 'POKEDEX_VARIANT_ROGUE_MODERN',
      stage: 3,
      levelCap: 45,
      diffBonus: 0,
      roomType: 'HONEY_TREE',
      routeTypeHints: ['NotAType1', 'NotAType2'],
      doubles: false,
      shinyCharm: false,
    });
    assert.ok(safeHoney.enemyTeam[0]?.speciesId, 'Invalid Honey Tree types must safely fall back without crashing');

    const ioaPools = getVariantSpeciesPools('POKEDEX_VARIANT_GALAR_ISLEOFARMOR');
    const uniqueMinorIds = new Set(ioaPools.minorLegends.map((s) => s.id));
    assert.equal(uniqueMinorIds.size, ioaPools.minorLegends.length, 'Isle of Armor minorLegends must have 0 duplicates');

    const cursedUnique = generateWildEncounter({
      seed: 'mod-b-unique-iv-curse',
      pokedexVariant: 'POKEDEX_VARIANT_ROGUE_MODERN',
      stage: 3,
      levelCap: 45,
      diffBonus: 0,
      roomType: 'ROUTE',
      doubles: false,
      shinyCharm: false,
      wildIvCharmDelta: -20,
      uniqueOffers: [
        {
          id: 'uq_curse_test',
          speciesId: 'pikachu',
          dexNum: 25,
          name: 'Pikachu',
          rarity: 'RARE',
          titleZh: '测试皮卡丘',
          exoticAbility: 'Lightning Rod',
          exoticMoveIds: ['surf'],
          nature: 'Timid',
          runsRemaining: 2,
          lockCost: 1000,
          locked: true,
        },
      ],
      uniqueRollChance: 1,
    });
    const ivs = cursedUnique.enemyTeam[0].ivs;
    assert.ok(
      Object.values(ivs).every((v) => v <= 11),
      `Unique encounter with -20 IV curse must apply wildIvCharmDelta (got ${JSON.stringify(ivs)})`
    );
  });

  test('3-Tier Difficulty Consolidation: HARD removed, Leon unlocked via any Special Challenge clear & legacy SQLite/profile migration', () => {
    // 1. Normalization maps legacy HARD -> AVERAGE cleanly
    assert.equal(normalizeVictoryLapDifficulty('EASY'), 'EASY');
    assert.equal(normalizeVictoryLapDifficulty('AVERAGE'), 'AVERAGE');
    assert.equal(normalizeVictoryLapDifficulty('BRUTAL'), 'BRUTAL');
    assert.equal(normalizeVictoryLapDifficulty('HARD'), 'AVERAGE');

    // 2. Leon card is tied to campaign_any_clear (any non-standard Special Challenge clear)
    const leonCard = getCharacterCardById('leon');
    assert.equal(leonCard.unlockAchievementId, 'campaign_any_clear');
    const ach = ACHIEVEMENTS_CATALOG.find((a) => a.id === 'campaign_any_clear');
    assert.ok(ach, 'campaign_any_clear must exist in ACHIEVEMENTS_CATALOG');
    assert.equal(ach?.rewardCardId, 'leon');
    assert.equal(ach?.rewardTitleId, 'title_challenge_conqueror');

    const baseClearRun: RunState = {
      id: 'run_any_camp',
      profileId: 'p_camp',
      seed: 'CAMP-ANY',
      status: 'VICTORY',
      stage: 14,
      badges: 14,
      levelCap: 100,
      difficulty: 'AVERAGE',
      battleFormat: 'SINGLES',
      campaignId: 'standard',
      pokedexVariant: 'POKEDEX_VARIANT_ROGUE_MODERN',
      activeCharms: [],
      activeCurses: [],
      money: 5000,
      party: [createRogueMon({ speciesId: 'charizard', level: 100 })],
      bag: createInitialRunBag(),
      nodes: [],
      currentNodeId: null,
      completedNodeIds: [],
      stats: { battlesWon: 40, monsCaught: 6, trainersDefeated: 20, roomsCleared: 45 },
      startedAt: '2026-12-18T00:00:00.000Z',
      updatedAt: '2026-12-18T00:00:00.000Z',
    };
    const stdNotices = evaluateQuestUnlocks(ACHIEVEMENTS_CATALOG, new Set(), 'ENTER_HALL_OF_FAME', baseClearRun, {});
    assert.equal(
      stdNotices.some((n) => n.questId === 'campaign_any_clear'),
      false,
      'Standard campaign clear must NOT trigger campaign_any_clear / Leon'
    );
    const specialNotices = evaluateQuestUnlocks(
      ACHIEVEMENTS_CATALOG,
      new Set(),
      'ENTER_HALL_OF_FAME',
      { ...baseClearRun, campaignId: 'classic' },
      {}
    );
    assert.equal(
      specialNotices.some((n) => n.questId === 'campaign_any_clear'),
      true,
      'Any Special Challenge clear (e.g. classic) MUST trigger campaign_any_clear / Leon'
    );

    // 3. Legacy SQLite HARD rows (SlimCloudStore) & Profile/Run fields (LocalProfileStore) migrate idempotently into AVERAGE
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rogue-hard-mig-'));
    const dbFile = path.join(tmpDir, 'test.sqlite');
    const localFile = path.join(tmpDir, 'local.json');
    try {
      const local1 = new ProfileStore(localFile);
      const pBoth = local1.createGuest('双档老玩家');
      const pHardOnly = local1.createGuest('仅困难玩家');
      local1.close();

      const cloud1 = new SlimCloudStore(dbFile);
      cloud1.recordVictoryLapResult({
        profileId: pBoth.id,
        championId: 'c_avg_1',
        nickname: pBoth.nickname,
        equippedCardId: 'brendan',
        difficulty: 'AVERAGE',
        battleFormat: 'SINGLES',
        campaignId: 'standard',
        bestStreak: 4,
        score: 30000,
        partySpeciesIds: ['garchomp'],
        achievedAt: '2026-12-01T00:00:00.000Z',
      });
      cloud1.close();

      // Inject legacy HARD rows directly into SQLite tables
      const rawDb = new DatabaseSync(dbFile);
      rawDb
        .prepare(
          `INSERT INTO leaderboard (id, profile_id, difficulty, campaign_id, score, payload, finished_at)
           VALUES ('lb_hard_1', ?, 'HARD', 'standard', 44000, ?, '2026-12-02T00:00:00.000Z')`
        )
        .run(pHardOnly.id, JSON.stringify({ id: 'lb_hard_1', profileId: pHardOnly.id, difficulty: 'HARD', score: 44000 }));
      rawDb
        .prepare(
          `INSERT INTO hall_of_fame_champions (id, profile_id, difficulty, battle_format, score, best_streak, is_active_pool, cleared_at, payload)
           VALUES ('hof_hard_1', ?, 'HARD', 'SINGLES', 44000, 9, 1, '2026-12-02T00:00:00.000Z', ?)`
        )
        .run(
          pHardOnly.id,
          JSON.stringify({
            id: 'hof_hard_1',
            profileId: pHardOnly.id,
            nickname: pHardOnly.nickname,
            equippedCardId: 'brendan',
            difficulty: 'HARD',
            battleFormat: 'SINGLES',
            campaignId: 'standard',
            score: 44000,
            bestStreak: 9,
            party: [createRogueMon({ speciesId: 'charizard', level: 100 })],
            partySpeciesIds: ['charizard'],
            clearedAt: '2026-12-02T00:00:00.000Z',
          })
        );
      // pBoth has AVERAGE streak=4 AND legacy HARD streak=9 -> migration must keep higher streak=9 under AVERAGE!
      rawDb
        .prepare(
          `INSERT INTO victory_lap_rankings (id, profile_id, difficulty, best_streak, score, achieved_at, payload)
           VALUES ('vl_hard_both', ?, 'HARD', 9, 48000, '2026-12-03T00:00:00.000Z', ?)`
        )
        .run(
          pBoth.id,
          JSON.stringify({
            id: 'vl_hard_both',
            profileId: pBoth.id,
            championId: 'c_hard_both',
            nickname: pBoth.nickname,
            equippedCardId: 'brendan',
            difficulty: 'HARD',
            battleFormat: 'SINGLES',
            campaignId: 'standard',
            bestStreak: 9,
            score: 48000,
            partySpeciesIds: ['garchomp'],
            achievedAt: '2026-12-03T00:00:00.000Z',
          })
        );
      // pHardOnly has ONLY legacy HARD streak=6 -> moves cleanly to AVERAGE
      rawDb
        .prepare(
          `INSERT INTO victory_lap_rankings (id, profile_id, difficulty, best_streak, score, achieved_at, payload)
           VALUES ('vl_hard_only', ?, 'HARD', 6, 35000, '2026-12-03T00:00:00.000Z', ?)`
        )
        .run(
          pHardOnly.id,
          JSON.stringify({
            id: 'vl_hard_only',
            profileId: pHardOnly.id,
            championId: 'hof_hard_1',
            nickname: pHardOnly.nickname,
            equippedCardId: 'brendan',
            difficulty: 'HARD',
            battleFormat: 'SINGLES',
            campaignId: 'standard',
            bestStreak: 6,
            score: 35000,
            partySpeciesIds: ['charizard'],
            achievedAt: '2026-12-03T00:00:00.000Z',
          })
        );
      rawDb.close();

      // Inject legacy HARD profile & run directly into persisted local snapshot
      const rawSnap = JSON.parse(fs.readFileSync(localFile, 'utf8'));
      rawSnap.profiles[pBoth.id] = {
        ...pBoth,
        clearedDifficulties: ['HARD', 'BRUTAL'],
        victoryLapBestStreakByDifficulty: { AVERAGE: 4, HARD: 9 },
        victoryLapMilestoneClaimed: { AVERAGE: [5], HARD: [5, 10] },
        unlockedTitleIds: ['title_hard_conqueror'],
        equippedTitleId: 'title_hard_conqueror',
        unlockedCardIds: ['brendan', 'may', 'leon'],
      };
      rawSnap.runs[pHardOnly.id] = { ...baseClearRun, profileId: pHardOnly.id, difficulty: 'HARD' };
      fs.writeFileSync(localFile, JSON.stringify(rawSnap), 'utf8');

      // Re-open SlimCloudStore + LocalProfileStore -> triggers automatic idempotent HARD -> AVERAGE migration
      const cloud2 = new SlimCloudStore(dbFile);
      const local2 = new ProfileStore(localFile);
      try {
        const vlAvg = cloud2.getVictoryLapLeaderboard('AVERAGE', 20);
        const bothRow = vlAvg.find((r) => r.profileId === pBoth.id);
        const hardOnlyRow = vlAvg.find((r) => r.profileId === pHardOnly.id);
        assert.equal(bothRow?.bestStreak, 9, 'Conflict resolution must preserve higher HARD streak (9 > 4)');
        assert.equal(bothRow?.difficulty, 'AVERAGE');
        assert.equal(hardOnlyRow?.bestStreak, 6, 'HARD-only VL ranking must migrate to AVERAGE');
        assert.equal(hardOnlyRow?.difficulty, 'AVERAGE');

        const hofAvg = cloud2.getActiveHallOfFameSummaries('AVERAGE', 20);
        assert.ok(hofAvg.some((c) => c.id === 'hof_hard_1'), 'Legacy HARD HoF champion must migrate to AVERAGE');

        const lbAvg = cloud2.getProfileLeaderboard(pHardOnly.id, 'AVERAGE');
        assert.equal(lbAvg.length, 1);
        assert.equal(lbAvg[0].difficulty, 'AVERAGE');

        const loadedProfile = local2.get(pBoth.id)!;
        assert.deepEqual(loadedProfile.clearedDifficulties, ['AVERAGE', 'BRUTAL']);
        assert.equal(loadedProfile.victoryLapBestStreakByDifficulty?.AVERAGE, 9);
        assert.deepEqual(loadedProfile.victoryLapMilestoneClaimed?.AVERAGE, [5, 10]);
        assert.equal(loadedProfile.equippedTitleId, 'title_challenge_conqueror');
        assert.ok(loadedProfile.unlockedCardIds.includes('leon'), 'Existing unlocked Leon card must be preserved');

        const loadedRun = local2.getActiveRun(pHardOnly.id)!;
        assert.equal(loadedRun.difficulty, 'AVERAGE', 'Legacy active HARD run must normalize to AVERAGE on load');
      } finally {
        cloud2.close();
        local2.close();
      }
    } finally {
      try {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      } catch {
        // Windows SQLite WAL handle may release asynchronously
      }
    }
  });

  test('Complete 25 Natures whitelist & all 21 official Nature Mints (catalog, weighted Daycare shelves)', () => {
    assert.equal(VALID_NATURE_NAMES.length, 25);
    assert.equal(new Set(VALID_NATURE_NAMES).size, 25);
    for (const n of VALID_NATURE_NAMES) {
      assert.equal(isValidNatureName(n), true, `Nature ${n} must be accepted`);
    }
    assert.equal(isValidNatureName('InvalidNature'), false);
    assert.equal(isValidNatureName(''), false);
    assert.equal(isValidNatureName(undefined), false);

    assert.equal(NATURE_MINTS_CATALOG.length, 21, 'Must include all 21 official mints (20 stat-mod + Serious)');
    assert.equal(new Set(NATURE_MINTS_CATALOG.map((m) => m.nature)).size, 21, 'No duplicate mints');
    const popularSet = new Set(NATURE_MINTS_CATALOG.filter((m) => m.popular).map((m) => m.nature));
    assert.equal(popularSet.size, 8, 'Exactly 8 top competitive mints marked popular');
    for (const required of ['Brave', 'Quiet', 'Relaxed', 'Sassy', 'Hasty', 'Naive', 'Naughty', 'Rash', 'Lonely', 'Mild', 'Lax', 'Gentle', 'Serious']) {
      assert.ok(
        NATURE_MINTS_CATALOG.some((m) => m.nature === required),
        `NATURE_MINTS_CATALOG must include ${required} Mint`
      );
    }

    // Verify DAYCARE reststop shelves always stock 2 popular + 2 specialty mints and cover all 21 mints across seeds
    const seenMints = new Set<string>();
    for (let i = 0; i < 60; i++) {
      const items = buildReststopShopItems('DAYCARE', `MINT-SEED-${i}`, 1, 4, true, false);
      const mints = items.filter((it) => it.meta?.daycareAction === 'mint');
      assert.equal(mints.length, 4, 'DAYCARE must stock 4 mints');
      let popCount = 0;
      for (const m of mints) {
        const nat = String(m.meta?.natureName ?? '');
        assert.ok(isValidNatureName(nat));
        seenMints.add(nat);
        if (popularSet.has(nat as (typeof VALID_NATURE_NAMES)[number])) popCount++;
      }
      assert.equal(popCount, 2, 'DAYCARE 4-mint shelf must balance 2 popular + 2 specialty mints');
    }
    assert.equal(seenMints.size, 21, `All 21 official mints must be obtainable in DAYCARE shops, got ${seenMints.size}`);
  });
});

describe('Module C Audit Remediation Suite (9 Special Event Rooms & 4 Shrine Variants)', () => {
  test('C7 & C15: Cry slug normalization, Gameshow base-only silhouette/cry pool, zero baseSpecies/Zh duplicates & no pikachualola', () => {
    // Distinct cry forms use hyphenated slug; cosmetic/regional/mega forms fall back safely to base species
    assert.equal(resolvePokemonCrySlug('shayminsky'), 'shaymin-sky');
    assert.equal(resolvePokemonCrySlug('kyuremblack'), 'kyurem-black');
    assert.equal(resolvePokemonCrySlug('charizardmegax'), 'charizard');
    assert.equal(resolvePokemonCrySlug('raichualola'), 'raichu');
    assert.equal(resolvePokemonCrySlug('vulpixalola'), 'vulpix');
    assert.equal(resolvePokemonCrySlug('pikachu'), 'pikachu');
    assert.ok(getPokemonCryUrl('shayminsky').endsWith('/shaymin-sky.mp3'));
    assert.ok(getPokemonCryUrl('raichualola').endsWith('/raichu.mp3'));

    // Antique / Artisan form names must be distinct in Chinese (C15)
    assert.notEqual(getSpeciesZh('sinisteaantique', 'Sinistea-Antique'), getSpeciesZh('sinistea', 'Sinistea'));
    assert.notEqual(getSpeciesZh('poltchageistartisan', 'Poltchageist-Artisan'), getSpeciesZh('poltchageist', 'Poltchageist'));

    // Pikachu must NOT leak into Alola regional pool (C15)
    const alolaPool = getVariantSpeciesPools('POKEDEX_VARIANT_ALOLA');
    assert.equal(
      alolaPool.allRegular.some((s) => s.id === 'pikachualola'),
      false,
      'Non-existent pikachualola must never appear in Alola pool'
    );

    // 100 Gameshow seeds: zero alt-form cries/silhouettes, zero duplicate baseSpecies/Zh labels, distinct stat metrics
    for (let i = 0; i < 100; i++) {
      const suite = generateGameshowQuizSuite(`MODC-GS-${i}`, 'POKEDEX_VARIANT_ROGUE_MODERN', 3);
      assert.equal(suite.length, 3);
      for (const r of suite) {
        const zhSet = new Set(r.options.map((o) => o.label));
        assert.equal(zhSet.size, r.options.length, `Seed ${i} round ${r.roundIndex} has duplicate Chinese option labels`);
        if (r.mode === 'cry' || r.mode === 'silhouette') {
          assert.ok(r.promptSpeciesId, 'Media round must have promptSpeciesId');
          assert.equal(
            resolvePokemonCrySlug(r.promptSpeciesId),
            r.promptSpeciesId.toLowerCase().replace(/[^a-z0-9]/g, ''),
            `Media prompt ${r.promptSpeciesId} should be a clean base form`
          );
        }
      }
      // Legacy helper must still return exactly 1 correct option
      const legacy = generateGameshowQuiz(`MODC-GS-LEG-${i}`, 'POKEDEX_VARIANT_ROGUE_MODERN');
      assert.equal(legacy.options.filter((o) => o.isQuizCorrect).length, 1);
    }
  });

  test('C11 & C14: Unbiased rollRandomInRunCurse with pairedEffect exclusion, Dark Deal non-stackable fallback & Lab dedup', () => {
    const seenCurses = new Set<string>();
    for (let i = 0; i < 80; i++) {
      const c = rollRandomInRunCurse(`MODC-CURSE-${i}`, [], ['crit', 'shop_price']);
      assert.notEqual(c.pairedEffect, 'crit', 'Must exclude pairedEffect crit');
      assert.notEqual(c.pairedEffect, 'shop_price', 'Must exclude pairedEffect shop_price');
      seenCurses.add(c.id);
    }
    assert.ok(seenCurses.size >= 4, `Expected unbiased variety of curses, got ${seenCurses.size}`);

    // Non-stackable active curses must NOT be re-offered by rollDarkDealOffering
    const offer = rollDarkDealOffering('MODC-DEAL-1', ['charm_wild_iv'], ['curse_species_clause', 'curse_no_battle_heal']);
    assert.notEqual(offer.hiddenCurse.id, 'curse_species_clause');
    assert.notEqual(offer.hiddenCurse.id, 'curse_no_battle_heal');

    // Lab pair must respect excludeSpeciesIds and pick 2 distinct baseSpecies
    for (let i = 0; i < 40; i++) {
      const [a, b] = pickLabAdoptionPair(`MODC-LAB-${i}`, 'POKEDEX_VARIANT_ROGUE_MODERN', ['pikachu', 'eevee', 'charmander']);
      assert.notEqual(a.baseSpecies, b.baseSpecies, 'Lab offers must have distinct baseSpecies');
      assert.equal(['pikachu', 'eevee', 'charmander'].includes(a.id), false);
      assert.equal(['pikachu', 'eevee', 'charmander'].includes(b.id), false);
    }
  });

  test('C12 & C18: Rental party Doubles parity & RBY genLimit evolution cap on Rival/Boss', () => {
    const singlesRental = generateRentalParty('MODC-RENTAL-1', 'POKEDEX_VARIANT_ROGUE_MODERN', 55, 3, 4, false);
    const doublesRental = generateRentalParty('MODC-RENTAL-1', 'POKEDEX_VARIANT_ROGUE_MODERN', 55, 3, 4, true);
    assert.equal(singlesRental.length, 3);
    assert.equal(doublesRental.length, 3);

    // Classic Gen 1 (KANTO_RBY / genLimit=1) Rival & Boss must NEVER evolve into Gen 2+ evolutions like Crobat/Scizor/Blissey
    const rbyTrainer = generateTrainerEncounter({
      seed: 'MODC-RBY-RIVAL',
      pokedexVariant: 'POKEDEX_VARIANT_KANTO_RBY',
      rivalBaseSpeciesIds: ['golbat', 'scyther', 'chansey'],
      stage: 10,
      levelCap: 85,
      diffBonus: 0,
      difficulty: 'AVERAGE',
      roomType: 'RIVAL',
      doubles: false,
    });
    for (const m of rbyTrainer.enemyTeam) {
      assert.equal(
        ['crobat', 'scizor', 'kleavor', 'blissey'].includes(m.speciesId),
        false,
        `Gen 1 Kanto rival must not evolve past genLimit=1, got ${m.speciesId}`
      );
    }
  });

  test('C13 & C20: Hideout Leader sprites, zero self-sabotaging hail, difficulty-gated env, intact 2-mon Grunt & blasting_off Boss gate', () => {
    assert.equal(resolveLocalTrainerSpriteKey('team_flare_lysandre'), 'lysandre');
    assert.equal(resolveLocalTrainerSpriteKey('team_neoplasma_colress'), 'colress');
    assert.equal(resolveLocalTrainerSpriteKey('team_plasma_ghetsis'), 'ghetsis');

    // Galactic / Neo-Plasma / Plasma leaders must NEVER spawn self-sabotaging hail
    for (const teamId of ['TEAM_GALACTIC', 'TEAM_NEOPLASMA', 'TEAM_PLASMA'] as const) {
      const leaderEasy = generateTrainerEncounter({
        seed: `MODC-HIDEOUT-${teamId}-EASY`,
        pokedexVariant: 'POKEDEX_VARIANT_ROGUE_MODERN',
        evilTeamId: teamId,
        stage: 6,
        levelCap: 65,
        diffBonus: -2,
        difficulty: 'EASY',
        roomType: 'TEAM_HIDEOUT',
        hideoutRole: 'LEADER',
        doubles: false,
      });
      assert.notEqual(leaderEasy.initialWeather, 'hail', `${teamId} must not spawn hail`);
      assert.equal(leaderEasy.initialWeather, undefined, 'EASY difficulty must not force Hideout Leader weather');
      assert.equal(leaderEasy.initialTerrain, undefined, 'EASY difficulty must not force Hideout Leader terrain');

      const leaderBrutal = generateTrainerEncounter({
        seed: `MODC-HIDEOUT-${teamId}-BRUTAL`,
        pokedexVariant: 'POKEDEX_VARIANT_ROGUE_MODERN',
        evilTeamId: teamId,
        stage: 7,
        levelCap: 75,
        diffBonus: 2,
        difficulty: 'BRUTAL',
        roomType: 'TEAM_HIDEOUT',
        hideoutRole: 'LEADER',
        doubles: false,
      });
      assert.notEqual(leaderBrutal.initialWeather, 'hail', `${teamId} must never spawn hail even on BRUTAL`);
      if (teamId === 'TEAM_GALACTIC') assert.equal(leaderBrutal.initialTerrain, 'psychicterrain');
      if (teamId === 'TEAM_NEOPLASMA') assert.equal(leaderBrutal.initialTerrain, 'electricterrain');
    }

    // Grunt teamSizeOverride: 2 must yield 2 mons with intact Ace (level <= 100)
    const grunt = generateTrainerEncounter({
      seed: 'MODC-GRUNT-2',
      pokedexVariant: 'POKEDEX_VARIANT_ROGUE_MODERN',
      evilTeamId: 'TEAM_AQUA',
      stage: 12,
      levelCap: 100,
      diffBonus: 2,
      difficulty: 'BRUTAL',
      roomType: 'TEAM_HIDEOUT',
      hideoutRole: 'GRUNT',
      teamSizeOverride: 2,
      doubles: false,
    });
    assert.equal(grunt.enemyTeam.length, 2);
    for (const gm of grunt.enemyTeam) {
      assert.ok(gm.level <= 100, `Grunt mon level ${gm.level} must not exceed 100`);
    }

    // blasting_off achievement must require defeatedEvilTeamBoss === true (not Admin!)
    const adminRun: RunState = {
      id: 'run_hideout_admin',
      profileId: 'p_h',
      seed: 'H-ADMIN',
      status: 'ACTIVE',
      stage: 2,
      badges: 2,
      levelCap: 35,
      difficulty: 'AVERAGE',
      battleFormat: 'SINGLES',
      campaignId: 'standard',
      pokedexVariant: 'POKEDEX_VARIANT_ROGUE_MODERN',
      activeCharms: [],
      activeCurses: [],
      money: 1000,
      party: [createRogueMon({ speciesId: 'charizard', level: 35 })],
      bag: createInitialRunBag(),
      nodes: [],
      currentNodeId: null,
      completedNodeIds: [],
      stats: { battlesWon: 5, monsCaught: 1, trainersDefeated: 3, roomsCleared: 4, defeatedEvilTeamBoss: false },
      startedAt: '2026-12-18T00:00:00.000Z',
      updatedAt: '2026-12-18T00:00:00.000Z',
    };
    const adminUnlocks = evaluateQuestUnlocks(ACHIEVEMENTS_CATALOG, new Set(), 'MAP_SPECIFIC_EVENT', adminRun, {
      roomType: 'TEAM_HIDEOUT',
    });
    assert.equal(
      adminUnlocks.some((u) => u.questId === 'blasting_off'),
      false,
      'Defeating early Hideout Admin must NOT unlock blasting_off'
    );
    const bossUnlocks = evaluateQuestUnlocks(
      ACHIEVEMENTS_CATALOG,
      new Set(),
      'MAP_SPECIFIC_EVENT',
      { ...adminRun, stats: { ...adminRun.stats, defeatedEvilTeamBoss: true } },
      { roomType: 'TEAM_HIDEOUT' }
    );
    assert.equal(
      bossUnlocks.some((u) => u.questId === 'blasting_off'),
      true,
      'Defeating Evil Team Leader must unlock blasting_off'
    );
  });

  test('C3 & C10: Catching Contest candidate-0 theme guarantee & Honey Tree paid dual-type Unique AND-filter + minIv >= 18 + held item', () => {
    // Catching Contest candidate-0 MUST match themeType
    for (const theme of ['Water', 'Fire', 'Dragon', 'Steel', 'Fairy']) {
      const w = generateWildEncounter({
        seed: `MODC-CONTEST-${theme}`,
        pokedexVariant: 'POKEDEX_VARIANT_ROGUE_MODERN',
        stage: 4,
        levelCap: 50,
        diffBonus: 0,
        roomType: 'CATCHING_CONTEST',
        routeTypeHint: theme,
        doubles: false,
      });
      const mon = w.enemyTeam[0];
      assert.ok(mon, `Contest must return a candidate for ${theme}`);
      assert.ok(
        mon.types.includes(theme),
        `Contest candidate-0 (${mon.speciesId}: ${mon.types.join('/')}) must match themeType ${theme}`
      );
    }

    // Paid Honey Tree bait with a Unique offer whose types only partially match must NOT hijack dual-type AND intersection
    const paidWithMismatchUnique = generateWildEncounter({
      seed: 'MODC-HONEY-DUAL-UNIQUE',
      pokedexVariant: 'POKEDEX_VARIANT_ROGUE_MODERN',
      stage: 5,
      levelCap: 55,
      diffBonus: 0,
      roomType: 'HONEY_TREE',
      routeTypeHint: 'Dragon',
      routeTypeHints: ['Ground', 'Dragon'],
      honeyPaidBait: true,
      doubles: false,
      uniqueOffers: [
        {
          id: 'uniq_fire_only',
          speciesId: 'charizard',
          dexNum: 6,
          name: 'Charizard',
          rarity: 'EXOTIC',
          slot: 1,
          source: 'LAB_ROTATION',
          captured: false,
        },
      ],
      uniqueRollChance: 1,
    });
    const attracted = paidWithMismatchUnique.enemyTeam[0];
    assert.ok(attracted);
    assert.notEqual(
      attracted.speciesId,
      'charizard',
      'Fire/Flying Unique must NOT hijack a Ground+Dragon paid Honey Tree bait'
    );
    assert.ok(
      attracted.types.includes('Ground') && attracted.types.includes('Dragon'),
      `Paid dual-type bait must match Ground+Dragon intersection, got ${attracted.speciesId} (${attracted.types.join('/')})`
    );
    assert.ok(attracted.item, 'Paid Honey Tree encounter must guarantee a held item');
    const ivVals = Object.values(attracted.ivs);
    assert.ok(ivVals.every((v) => v >= 18), `Paid Honey Tree minIv must be >= 18, got ${ivVals.join(',')}`);
    assert.ok(ivVals.filter((v) => v === 31).length >= 3, 'Paid Honey Tree must guarantee at least 3×31 IVs');
  });

  test('Rare Candy: any living mon < Lv.100 can level +1 past hard/soft cap while Level Sync stays capped at softCap/levelCap', () => {
    const cresselia = createRogueMon({ speciesId: 'cresselia', level: 75 });
    const zapdos = createRogueMon({ speciesId: 'zapdos', level: 75 });
    const lagging = createRogueMon({ speciesId: 'gible', level: 60 });
    const runStub = {
      levelCap: 75,
      softLevelCap: 75,
      party: [cresselia, zapdos, lagging],
      configLab: { overLevel: false },
    };

    // 1. Even with overLevel=false and at hard levelCap=75, Cresselia can eat Rare Candy -> Lv.76 (strictly +1)
    const a1 = getRareCandyAllowance(runStub, cresselia.uid);
    assert.equal(a1.allowed, true);
    assert.equal(a1.wouldExceedHardCap, true);
    assert.equal(a1.maxLevel, 100);
    const res1 = applyRareCandyLevelUp(cresselia, a1.maxLevel);
    assert.equal(res1.leveledUp, true);
    assert.equal(cresselia.level, 76, 'Rare Candy must allow Lv.75 -> Lv.76 past hard levelCap=75');

    // 2. All other living mons (Zapdos at Lv.75) can ALSO eat Rare Candy -> Lv.76
    const b1 = getRareCandyAllowance(runStub, zapdos.uid);
    assert.equal(b1.allowed, true);
    applyRareCandyLevelUp(zapdos, b1.maxLevel);
    assert.equal(zapdos.level, 76, 'All living party mons must be allowed to eat Rare Candy past hardCap');

    // 3. Level Sync target MUST remain strictly at Lv.75 (never sync lagging teammates to Lv.76!)
    assert.equal(
      getProgressSyncTargetLevel(runStub),
      75,
      'Level Sync must stay strictly at levelCap=75 even when teammates ate Rare Candy to Lv.76'
    );

    // 4. Mid-stage (softLevelCap=18, hardCap=25): 1 Rare Candy gives strictly +1 (18 -> 19, NOT jump to 25), and sync stays at 18
    const midMon = createRogueMon({ speciesId: 'charmeleon', level: 18 });
    const midRun = { levelCap: 25, softLevelCap: 18, party: [midMon], configLab: { overLevel: false } };
    const mAllow = getRareCandyAllowance(midRun, midMon.uid);
    assert.equal(mAllow.allowed, true);
    applyRareCandyLevelUp(midMon, mAllow.maxLevel);
    assert.equal(midMon.level, 19, 'Mid-stage Rare Candy must grant strictly +1 level (18 -> 19), never jump to hardCap');
    assert.equal(getProgressSyncTargetLevel(midRun), 18, 'Mid-stage Level Sync must stay capped at softLevelCap=18');

    // 5. Lv.100 and fainted mons are properly blocked
    const maxed = createRogueMon({ speciesId: 'mewtwo', level: 100 });
    assert.equal(getRareCandyAllowance({ levelCap: 100, softLevelCap: 100, party: [maxed] }, maxed.uid).reason, 'at_max_level');
    const fainted = createRogueMon({ speciesId: 'pikachu', level: 50 });
    fainted.currentHp = 0;
    assert.equal(getRareCandyAllowance({ levelCap: 75, softLevelCap: 75, party: [fainted] }, fainted.uid).reason, 'fainted');
  });

  test('Plan B EASY Casual Mode: playable locally, excluded from ranked boards, Hall of Fame & Victory Lap matcher', () => {
    assert.equal(isRankedDifficulty('EASY'), false);
    assert.equal(isRankedDifficulty('AVERAGE'), true);
    assert.equal(isRankedDifficulty('BRUTAL'), true);
    assert.equal(normalizeRankedDifficulty('EASY'), 'AVERAGE');
    assert.equal(normalizeRankedDifficulty('AVERAGE'), 'AVERAGE');
    assert.equal(normalizeRankedDifficulty('BRUTAL'), 'BRUTAL');

    const store = new ProfileStore(':memory:');
    try {
      const pEasy = store.createGuest('休闲玩家');
      const pAvg = store.createGuest('普通玩家');
      store.addLeaderboardEntry({
        profileId: pEasy.id,
        nickname: pEasy.nickname,
        equippedCardId: 'brendan',
        campaignId: 'standard',
        difficulty: 'EASY',
        battleFormat: 'SINGLES',
        victory: true,
        badges: 14,
        battlesWon: 30,
        monsCaught: 5,
        score: 99999,
        partySpeciesIds: ['pikachu'],
        finishedAt: '2026-12-18T00:00:00.000Z',
      });
      store.addLeaderboardEntry({
        profileId: pAvg.id,
        nickname: pAvg.nickname,
        equippedCardId: 'brendan',
        campaignId: 'standard',
        difficulty: 'AVERAGE',
        battleFormat: 'SINGLES',
        victory: true,
        badges: 14,
        battlesWon: 35,
        monsCaught: 6,
        score: 32000,
        partySpeciesIds: ['garchomp'],
        finishedAt: '2026-12-18T00:01:00.000Z',
      });
      const globalAll = store.getLeaderboard();
      assert.equal(globalAll.length, 1, 'Global leaderboard must exclude EASY rows');
      assert.equal(globalAll[0].profileId, pAvg.id);

      // Even if a legacy EASY HoF row exists, AVERAGE/BRUTAL Victory Lap matcher must NEVER pull it
      store.recordHallOfFameChampion({
        profileId: pEasy.id,
        nickname: pEasy.nickname,
        equippedCardId: 'brendan',
        difficulty: 'EASY',
        battleFormat: 'SINGLES',
        campaignId: 'standard',
        score: 12000,
        bestStreak: 0,
        party: [createRogueMon({ speciesId: 'pikachu', level: 100 })],
        partySpeciesIds: ['pikachu'],
        clearedAt: '2026-12-18T00:00:00.000Z',
      });
      const cAvg = store.recordHallOfFameChampion({
        profileId: pAvg.id,
        nickname: pAvg.nickname,
        equippedCardId: 'brendan',
        difficulty: 'AVERAGE',
        battleFormat: 'SINGLES',
        campaignId: 'standard',
        score: 32000,
        bestStreak: 0,
        party: [createRogueMon({ speciesId: 'garchomp', level: 100 })],
        partySpeciesIds: ['garchomp'],
        clearedAt: '2026-12-18T00:01:00.000Z',
      });
      const picked = pickNextVictoryLapOpponent(store, {
        seed: 'VL-NO-EASY',
        difficulty: 'AVERAGE',
        battleFormat: 'SINGLES',
        profileId: pAvg.id,
        currentRunChampionId: cAvg.id,
        matchNumber: 1,
        defeatedChampionIds: [],
        selfMirrorUsed: false,
      });
      assert.ok(picked.opponent);
      assert.notEqual(picked.opponent.sourceDifficulty, 'EASY', 'Ranked Victory Lap must NEVER match EASY snapshots');
    } finally {
      store.close();
    }
  });

  test('Module D (D1, D2): Revival Blessing reviving flow & in-battle Revive/Max Revive restore HP and clear fnt cleanly in Singles & Doubles', () => {
    // D1: Revival Blessing triggers forceSwitch + reviving=true and revives fainted bench teammate
    const pawmot = createRogueMon({
      speciesId: 'pawmot',
      level: 60,
      customMoves: ['revivalblessing', 'thunderbolt', 'closecombat', 'protect'],
    });
    const benchFainted = createRogueMon({
      speciesId: 'snorlax',
      level: 60,
      customMoves: ['bodyslam'],
    });
    benchFainted.currentHp = 0;
    const foe = createRogueMon({
      speciesId: 'magikarp',
      level: 30,
      customMoves: ['splash'],
    });
    const revBlessSession = new RogueBattleSession([pawmot, benchFainted], [foe], {
      kind: 'TRAINER',
      enemyName: '复生测试员',
      levelCap: 60,
      battleSeed: 'MOD-D1-REVIVAL',
    });
    const afterBless = revBlessSession.submitAction({ type: 'move', moveSlot: 1 });
    assert.equal(afterBless.forceSwitch, true, 'Revival Blessing must trigger forceSwitch');
    assert.equal(afterBless.reviving, true, 'Revival Blessing must expose reviving=true on BattleSnapshot');
    const afterPick = revBlessSession.submitAction({ type: 'switch', partySlot: 2 });
    assert.equal(Boolean(afterPick.reviving), false, 'Picking fainted target must complete Revival Blessing');
    const revivedSnorlax = afterPick.playerParty.find((p) => p.speciesId === 'snorlax');
    assert.ok(revivedSnorlax && !revivedSnorlax.fainted && revivedSnorlax.hp > 0, 'Snorlax must be revived with HP > 0');

    // D2: In-battle Revive restores HP > 0 with empty status (not fnt), and Doubles Max Revive does not deadlock
    const lead1 = createRogueMon({ speciesId: 'blissey', level: 60, customMoves: ['tackle'] });
    const lead2 = createRogueMon({ speciesId: 'snorlax', level: 60, customMoves: ['tackle'] });
    const fallen = createRogueMon({ speciesId: 'pikachu', level: 60, customMoves: ['thunderbolt'] });
    fallen.currentHp = 0;
    const foe1 = createRogueMon({ speciesId: 'magikarp', level: 20, customMoves: ['splash'] });
    const foe2 = createRogueMon({ speciesId: 'magikarp', level: 20, customMoves: ['splash'] });

    const singlesRev = new RogueBattleSession([lead1, fallen], [foe1], {
      kind: 'TRAINER',
      enemyName: '活力碎片单打',
      levelCap: 60,
      battleSeed: 'MOD-D2-SINGLES',
    });
    const sRevSnap = singlesRev.submitAction({ type: 'heal', itemId: 'revive' });
    const sRevMon = sRevSnap.playerParty.find((p) => p.speciesId === 'pikachu');
    assert.ok(sRevMon && !sRevMon.fainted && sRevMon.hp > 0, 'Singles Revive must revive fainted bench mon');
    assert.equal(sRevMon?.status, '', 'Revived mon status must be cleared (not fnt)');
    const exportedSingles = singlesRev.exportSyncedPartyWithItemRestore(createInitialRunBag()).party;
    const expPika = exportedSingles.find((m) => m.speciesId === 'pikachu');
    assert.ok(expPika && expPika.currentHp > 0 && expPika.status === '', 'Exported revived mon must keep HP > 0 & empty status');

    const doublesRev = new RogueBattleSession([structuredClone(lead1), lead2, structuredClone(fallen)], [foe1, foe2], {
      kind: 'TRAINER',
      enemyName: '活力块双打',
      levelCap: 60,
      doubles: true,
      battleSeed: 'MOD-D2-DOUBLES',
    });
    const dRevSnap = doublesRev.submitAction({ type: 'heal', itemId: 'max-revive' });
    const dRevMon = dRevSnap.playerParty.find((p) => p.speciesId === 'pikachu');
    assert.ok(dRevMon && !dRevMon.fainted && dRevMon.hp === dRevMon.maxHp, 'Doubles Max Revive must restore full HP');
    assert.equal(dRevSnap.outcome, 'ONGOING');
    // Must not deadlock in {wait: true}: next turn moves must be accepted normally
    const dNext1 = doublesRev.submitAction({ type: 'move', moveSlot: 1, targetSlot: 1 });
    const dNext2 = doublesRev.submitAction({ type: 'move', moveSlot: 1, targetSlot: 1 });
    assert.ok(dNext2.turn > dNext1.turn || dNext2.outcome !== 'ONGOING', 'Doubles battle must advance normally after Max Revive');
  });

  test('Module D (D3, D15): Charms Unaware / Adaptability / Pressure / Flinch & direct-Move-only Endure', () => {
    // 1. charm_adaptability increases player STAB damage noticeably vs baseline
    const makePair = () => {
      const attacker = createRogueMon({ speciesId: 'lucario', level: 50, customMoves: ['aurasphere'] });
      attacker.nature = 'Modest';
      attacker.ability = 'Inner Focus';
      const defender = createRogueMon({ speciesId: 'snorlax', level: 50, customMoves: ['splash'] });
      defender.nature = 'Calm';
      defender.ability = 'Immunity';
      return { attacker, defender };
    };
    const basePair = makePair();
    const baseSess = new RogueBattleSession([basePair.attacker], [basePair.defender], {
      kind: 'TRAINER',
      enemyName: '适应力基准',
      levelCap: 50,
      battleSeed: 'MOD-D3-ADAPT-SEED',
    });
    const baseHpAfter = baseSess.submitAction({ type: 'move', moveSlot: 1 }).enemyActive?.hp ?? 999;

    const adaptPair = makePair();
    const adaptSess = new RogueBattleSession([adaptPair.attacker], [adaptPair.defender], {
      kind: 'TRAINER',
      enemyName: '适应力护符',
      levelCap: 50,
      activeCharms: ['charm_adaptability'],
      battleSeed: 'MOD-D3-ADAPT-SEED',
    });
    const adaptHpAfter = adaptSess.submitAction({ type: 'move', moveSlot: 1 }).enemyActive?.hp ?? 999;
    assert.ok(adaptHpAfter < baseHpAfter, `charm_adaptability must deal more STAB damage (${adaptHpAfter} < ${baseHpAfter})`);

    // 2. charm_unaware ignores opponent's Defense boosts
    const runUnawareCheck = (withCharm: boolean) => {
      const p = createRogueMon({ speciesId: 'machamp', level: 50, customMoves: ['splash', 'brickbreak'] });
      p.ability = 'Guts';
      const e = createRogueMon({ speciesId: 'registeel', level: 50, customMoves: ['irondefense'] });
      e.ability = 'Clear Body';
      const s = new RogueBattleSession([p], [e], {
        kind: 'TRAINER',
        enemyName: '纯朴测试',
        levelCap: 50,
        activeCharms: withCharm ? ['charm_unaware'] : [],
        battleSeed: 'MOD-D3-UNAWARE',
      });
      s.submitAction({ type: 'move', moveSlot: 1 }); // foe uses Iron Defense (+2 Def)
      s.submitAction({ type: 'move', moveSlot: 1 }); // foe uses Iron Defense (+4 Def)
      const afterHit = s.submitAction({ type: 'move', moveSlot: 2 }); // Brick Break
      return (afterHit.enemyActive?.maxHp ?? 0) - (afterHit.enemyActive?.hp ?? 0);
    };
    const dmgNoUnaware = runUnawareCheck(false);
    const dmgWithUnaware = runUnawareCheck(true);
    assert.ok(
      dmgWithUnaware > dmgNoUnaware * 2,
      `charm_unaware must ignore +4 Def boosts (with=${dmgWithUnaware}, without=${dmgNoUnaware})`
    );

    // 3. charm_pressure deducts 2 PP from enemy move targeting player
    const tank = createRogueMon({ speciesId: 'blissey', level: 60, customMoves: ['splash'] });
    const striker = createRogueMon({ speciesId: 'rattata', level: 20, customMoves: ['tackle'] });
    const pressSess = new RogueBattleSession([tank], [striker], {
      kind: 'TRAINER',
      enemyName: '压迫感测试',
      levelCap: 60,
      activeCharms: ['charm_pressure'],
      battleSeed: 'MOD-D3-PRESSURE',
    });
    pressSess.submitAction({ type: 'move', moveSlot: 1 });
    const enemySim = (pressSess as unknown as { battle: { p2: { active: Array<{ moveSlots: Array<{ pp: number; maxpp: number }> }> } } }).battle.p2.active[0];
    assert.equal(
      enemySim.moveSlots[0].maxpp - enemySim.moveSlots[0].pp,
      2,
      'charm_pressure must deduct 2 PP from the enemy attacker targeting the player'
    );

    // 4. charm_endure does NOT trigger on indirect Burn residual damage (D15)
    const burntMon = createRogueMon({ speciesId: 'caterpie', level: 20, customMoves: ['splash'] });
    burntMon.currentHp = 1;
    burntMon.status = 'brn';
    const passiveFoe = createRogueMon({ speciesId: 'magikarp', level: 20, customMoves: ['splash'] });
    const burnSess = new RogueBattleSession([burntMon], [passiveFoe], {
      kind: 'TRAINER',
      enemyName: '挺住灼伤测试',
      levelCap: 30,
      activeCharms: ['charm_endure'],
      battleSeed: 'MOD-D15-ENDURE-BURN',
    });
    const burnAfter = burnSess.submitAction({ type: 'move', moveSlot: 1 });
    assert.equal(burnAfter.outcome, 'LOSE', 'charm_endure must NOT save a mon from residual Burn damage');
  });

  test('Module D (D4, D5, D6): Doubles undo cleanly cancels Dynamax, Slot 1 masks dual-gimmicks, failed ball clears queued choice', () => {
    // D5: Doubles undo cancels Dynamax without burning playerDynamaxUsed, and Slot 1 masks Mega/Tera/Dynamax
    const charizard = createRogueMon({
      speciesId: 'charizard',
      level: 60,
      item: 'Charizardite X',
      customMoves: ['flamethrower', 'airslash', 'dragonpulse', 'roost'],
    });
    const garchomp = createRogueMon({
      speciesId: 'garchomp',
      level: 60,
      teraType: 'Ground',
      customMoves: ['earthquake', 'dragonclaw', 'rockslide', 'protect'],
    });
    const f1 = createRogueMon({ speciesId: 'blissey', level: 60, customMoves: ['splash'] });
    const f2 = createRogueMon({ speciesId: 'snorlax', level: 60, customMoves: ['splash'] });
    const dSess = new RogueBattleSession([garchomp, charizard], [f1, f2], {
      kind: 'TRAINER',
      enemyName: '双打机制测试',
      levelCap: 60,
      doubles: true,
      enabledGimmicks: ['mega', 'dynamax'],
      battleSeed: 'MOD-D5-DOUBLES-UNDO',
    });
    const snap0 = dSess.getSnapshot();
    assert.equal(snap0.gimmickState?.canDynamax, true, 'Slot 0 must be able to Dynamax initially');
    assert.ok((snap0.gimmickState?.maxMovesMeta?.[0]?.basePower ?? 0) >= 130, 'D20: Earthquake -> Max Quake meta must expose real BP >= 130');
    assert.equal(snap0.gimmickState?.maxMovesMeta?.[0]?.target, 'adjacentFoe', 'D20: Max Quake target must be single-target adjacentFoe');

    // Queue Slot 0 with Dynamax -> Slot 1 must mask canDynamax!
    const snap1 = dSess.submitAction({ type: 'move', moveSlot: 1, targetSlot: 1, gimmick: 'dynamax' });
    assert.equal(snap1.activeControlSlot, 1);
    assert.equal(snap1.gimmickState?.canDynamax, false, 'D5: Slot 1 must mask Dynamax when Slot 0 queued Dynamax');

    // Undo Slot 0 -> canDynamax must STILL be true (deferred until finalizeTurnChoices!)
    const snapUndo = dSess.submitAction({ type: 'undo' });
    assert.equal(snapUndo.activeControlSlot, 0);
    assert.equal(snapUndo.gimmickState?.canDynamax, true, 'D5: Undo must restore canDynamax without burning once-per-battle charge');

    // Now finish Turn 1 WITHOUT Dynamax -> Garchomp must NOT be Dynamaxed
    dSess.submitAction({ type: 'move', moveSlot: 2, targetSlot: 1 });
    const afterT1 = dSess.submitAction({ type: 'move', moveSlot: 1, targetSlot: 1 });
    assert.equal(afterT1.playerActives[0]?.isDynamaxed, false, 'Cancelled Dynamax must NOT activate on turn execution');

    // D6: Doubles failed Pokéball clears pendingDoublesChoices cleanly
    const wSolo = createRogueMon({ speciesId: 'mewtwo', level: 90, customMoves: ['splash'] });
    const wWeak = createRogueMon({ speciesId: 'caterpie', level: 5, customMoves: ['splash'] });
    const wildDoubles = new RogueBattleSession(
      [createRogueMon({ speciesId: 'garchomp', level: 60, customMoves: ['dragonclaw'] }), createRogueMon({ speciesId: 'snorlax', level: 60, customMoves: ['splash'] })],
      [wSolo, wWeak],
      {
        kind: 'WILD',
        enemyName: '野生残存双打',
        levelCap: 90,
        doubles: true,
        battleSeed: 'MOD-D6-WILD-CLEAR',
      }
    );
    // Turn 1: KO the Lv.5 Caterpie (slot 2) so only 1 living wild enemy (Mewtwo) remains -> canCatch=true
    wildDoubles.submitAction({ type: 'move', moveSlot: 1, targetSlot: 2 });
    const afterKoWild = wildDoubles.submitAction({ type: 'move', moveSlot: 1 });
    assert.equal(afterKoWild.canCatch, true, 'After KOing 1 wild foe, Doubles wild battle must allow catching');
    const q1 = wildDoubles.submitAction({ type: 'move', moveSlot: 1, targetSlot: 1 });
    assert.equal(q1.pendingDoublesChoices?.length, 1);
    const afterBall = wildDoubles.submitAction({ type: 'ball', ballId: 'poke-ball' });
    assert.equal(Boolean(afterBall.lastBallRejected), false);
    if (afterBall.outcome === 'ONGOING') {
      assert.equal(
        afterBall.pendingDoublesChoices?.length ?? 0,
        0,
        'D6: Failed Pokéball in Doubles must clear pendingDoublesChoices'
      );
      assert.equal(afterBall.activeControlSlot, 0);
    }
  });

  test('Module D (D8, D9, D10, D11, D18, D19, D20): AI accuracy (Fake Out T2, Levitate Ground, Earth Eater, Helping Hand, Choice lock, EASY Orbs)', () => {
    // D10 & D18: Ground vs Levitate Ground-type (Flygon) = 0; Thousand Arrows vs Earth Eater (Orthworm) = 0
    const flygonSess = new RogueBattleSession(
      [createRogueMon({ speciesId: 'garchomp', level: 50, customMoves: ['earthquake'] })],
      [createRogueMon({ speciesId: 'flygon', level: 50, customMoves: ['splash'] })],
      { kind: 'TRAINER', enemyName: '漂浮地面测试', levelCap: 50, battleSeed: 'MOD-D10-FLYGON' }
    );
    const flyBattle = (flygonSess as unknown as { battle: Parameters<typeof chooseEnemyAction>[0] }).battle;
    assert.equal(
      computeEffectiveTypeMultiplier('earthquake', 'Ground', flyBattle.p1.active[0], flyBattle.p2.active[0], false, flyBattle),
      0,
      'D10: Levitate Flygon (Ground/Dragon) must be immune (0x) to Earthquake'
    );
    const orthMon = createRogueMon({ speciesId: 'orthworm', level: 50, customMoves: ['splash'] });
    orthMon.ability = 'Earth Eater';
    const orthSess = new RogueBattleSession(
      [createRogueMon({ speciesId: 'zygarde', level: 50, customMoves: ['thousandarrows'] })],
      [orthMon],
      { kind: 'TRAINER', enemyName: '食土千箭测试', levelCap: 50, battleSeed: 'MOD-D18-ORTHWORM' }
    );
    const orthBattle = (orthSess as unknown as { battle: Parameters<typeof chooseEnemyAction>[0] }).battle;
    assert.equal(
      computeEffectiveTypeMultiplier('thousandarrows', 'Ground', orthBattle.p1.active[0], orthBattle.p2.active[0], false, orthBattle),
      0,
      'D18: Earth Eater Orthworm must remain immune (0x) even to Thousand Arrows'
    );
    assert.ok(getMaxMoveBasePower({ id: 'earthquake', type: 'Ground', category: 'Physical', basePower: 100 }) >= 130, 'D20: Max Quake BP from Earthquake must be >= 130');

    // D8: AI does NOT click Fake Out on Turn 2+ (activeMoveActions > 0)
    const pSnorlax = createRogueMon({ speciesId: 'snorlax', level: 50, customMoves: ['splash'] });
    const eAmbipom = createRogueMon({ speciesId: 'ambipom', level: 50, customMoves: ['fakeout', 'doubleedge'] });
    const fakeOutSess = new RogueBattleSession([pSnorlax], [eAmbipom], {
      kind: 'TRAINER',
      enemyName: '击掌奇袭AI',
      levelCap: 50,
      difficulty: 'BRUTAL',
      battleSeed: 'MOD-D8-FAKEOUT',
    });
    fakeOutSess.submitAction({ type: 'move', moveSlot: 1 }); // Turn 1
    const t2Snap = fakeOutSess.submitAction({ type: 'move', moveSlot: 1 }); // Turn 2
    const enemyMoveT2 = t2Snap.lastTurnMoves?.find((m) => m.attackerSide === 'enemy');
    assert.notEqual(enemyMoveT2?.moveId, 'fakeout', 'D8: BRUTAL AI must never pick Fake Out on Turn 2');

    // D9: Doubles AI with Helping Hand & fainted ally does NOT pick Helping Hand (and emits -2 when ally alive)
    const pA = createRogueMon({ speciesId: 'blissey', level: 50, customMoves: ['splash'] });
    const pB = createRogueMon({ speciesId: 'snorlax', level: 50, customMoves: ['splash'] });
    const eSupport = createRogueMon({ speciesId: 'togekiss', level: 50, customMoves: ['helpinghand', 'dazzlinggleam'] });
    const eAlly = createRogueMon({ speciesId: 'magikarp', level: 50, customMoves: ['splash'] });
    const hhSess = new RogueBattleSession([pA, pB], [eSupport, eAlly], {
      kind: 'TRAINER',
      enemyName: '帮助双打AI',
      levelCap: 50,
      doubles: true,
      difficulty: 'BRUTAL',
      battleSeed: 'MOD-D9-HH',
    });
    const hhBattle = (hhSess as unknown as { battle: Parameters<typeof chooseEnemyAction>[0] }).battle;
    // Mark enemy ally fainted in live battle state
    hhBattle.p2.active[1].fainted = true;
    hhBattle.p2.active[1].hp = 0;
    const hhChoice = chooseEnemyAction(hhBattle, 'TRAINER', { difficulty: 'BRUTAL', isKeyTrainer: true });
    assert.ok(!hhChoice.startsWith('move 1'), `D9: AI must not pick Helping Hand when ally is fainted, got "${hhChoice}"`);

    // D11: Choice-locked Status mon triggers Smart Switch on BRUTAL AI
    const pTank = createRogueMon({ speciesId: 'snorlax', level: 60, customMoves: ['splash'] });
    const eChoiceLocked = createRogueMon({
      speciesId: 'skarmory',
      level: 60,
      item: 'Choice Scarf',
      customMoves: ['stealthrock', 'bravebird'],
    });
    const eBenchSweeper = createRogueMon({
      speciesId: 'machamp',
      level: 60,
      customMoves: ['closecombat'],
    });
    const clSess = new RogueBattleSession([pTank], [eChoiceLocked, eBenchSweeper], {
      kind: 'TRAINER',
      enemyName: '专爱锁状态AI',
      levelCap: 60,
      difficulty: 'BRUTAL',
      battleSeed: 'MOD-D11-CHOICE-LOCK',
    });
    const clBattle = (clSess as unknown as { battle: Parameters<typeof chooseEnemyAction>[0] }).battle;
    // Simulate Skarmory locked into Stealth Rock via choicelock volatile
    clBattle.p2.active[0].volatiles['choicelock'] = { id: 'choicelock', move: 'stealthrock' } as never;
    const clReq = clBattle.p2.activeRequest as { active?: Array<{ moves: Array<{ id: string; disabled?: boolean }> }> };
    if (clReq?.active?.[0]?.moves?.[1]) {
      clReq.active[0].moves[1].disabled = true;
    }
    const clChoice = chooseEnemyAction(clBattle, 'TRAINER', { difficulty: 'BRUTAL', isKeyTrainer: true });
    assert.ok(clChoice.startsWith('switch '), `D11: Choice-locked Status mon must smart-switch out, got "${clChoice}"`);

    // D19: EASY trainers never hold self-sabotaging Flame Orb / Toxic Orb without safe abilities
    const flameSafe = new Set(['guts', 'flareboost', 'magicguard', 'quickfeet', 'marvelscale', 'waterveil', 'waterbubble', 'thermalexchange']);
    const toxicSafe = new Set(['poisonheal', 'toxicboost', 'guts', 'magicguard', 'quickfeet', 'marvelscale', 'immunity']);
    for (let i = 0; i < 30; i++) {
      const enc = generateTrainerEncounter({
        seed: `EASY-ORB-CHECK-${i}`,
        pokedexVariant: 'POKEDEX_VARIANT_ROGUE_MODERN',
        stage: 7,
        levelCap: 65,
        diffBonus: 0,
        difficulty: 'EASY',
        roomType: 'BOSS',
        doubles: false,
      });
      for (const mon of enc.enemyTeam) {
        const abId = mon.ability.toLowerCase().replace(/[^a-z0-9]/g, '');
        if (mon.item === 'Flame Orb') {
          assert.ok(flameSafe.has(abId), `D19: EASY ${mon.speciesId} (${mon.ability}) must not self-sabotage with Flame Orb`);
        }
        if (mon.item === 'Toxic Orb') {
          assert.ok(toxicSafe.has(abId), `D19: EASY ${mon.speciesId} (${mon.ability}) must not self-sabotage with Toxic Orb`);
        }
      }
    }
  });

  test('Module D (D12, D13, D14, D15, D16, D20, D22): PP Ups, Item Shuffle/Berry, Gen9 CanTera, Form MaxHP, Species Clause Illusion, Wild Trapping & |split| Dedup', () => {
    // D12: 3x PP Up (24 maxPp on Surf) is preserved after battle
    const surfMon = createRogueMon({ speciesId: 'blastoise', level: 50, customMoves: ['surf'] });
    surfMon.moves[0].maxPp = 24;
    surfMon.moves[0].pp = 24;
    const foeKarp = createRogueMon({ speciesId: 'magikarp', level: 10, customMoves: ['splash'] });
    const ppSess = new RogueBattleSession([surfMon], [foeKarp], {
      kind: 'TRAINER',
      enemyName: 'PP提升保留',
      levelCap: 50,
      battleSeed: 'MOD-D12-PPUP',
    });
    ppSess.submitAction({ type: 'move', moveSlot: 1 });
    const expPpMon = ppSess.exportSyncedPartyWithItemRestore(createInitialRunBag()).party[0];
    assert.equal(expPpMon.moves[0].maxPp, 24, 'D12: 3x PP Up maxPp=24 must be preserved after battle');
    assert.equal(expPpMon.moves[0].pp, 23, 'D12: Used 1 PP must leave 23/24');

    // D13: curse_item_shuffle never duplicates Leftovers & never falsely depletes uneaten Sitrus Berry
    const monA = createRogueMon({ speciesId: 'blastoise', level: 50, item: 'Leftovers', customMoves: ['surf'] });
    const monB = createRogueMon({ speciesId: 'snorlax', level: 50, item: 'Sitrus Berry', customMoves: ['tackle'] });
    const shufSess = new RogueBattleSession([monA, monB], [createRogueMon({ speciesId: 'magikarp', level: 10, customMoves: ['splash'] })], {
      kind: 'TRAINER',
      enemyName: '洗牌不复制',
      levelCap: 50,
      activeCurses: ['curse_item_shuffle'],
      battleSeed: 'MOD-D13-SHUFFLE',
    });
    shufSess.submitAction({ type: 'move', moveSlot: 1 });
    const expShuf = shufSess.exportSyncedPartyWithItemRestore(createInitialRunBag());
    const itemsAfter = expShuf.party.map((m) => m.item).sort();
    assert.deepEqual(itemsAfter, ['Leftovers', 'Sitrus Berry'], 'D13: curse_item_shuffle must restore original items without duplicating Leftovers or depleting uneaten Sitrus Berry');

    // D14: Gen 9 Mega Stone holder cannot Terastallize (canTera=false)
    const megaZard = createRogueMon({
      speciesId: 'charizard',
      level: 60,
      item: 'Charizardite X',
      teraType: 'Fire',
      customMoves: ['flamethrower'],
    });
    const teraGateSess = new RogueBattleSession([megaZard], [createRogueMon({ speciesId: 'snorlax', level: 60, customMoves: ['splash'] })], {
      kind: 'TRAINER',
      enemyName: '太晶门控',
      levelCap: 60,
      enabledGimmicks: ['tera'],
      battleSeed: 'MOD-D14-TERA-GATE',
    });
    assert.equal(
      teraGateSess.getSnapshot().gimmickState?.canTera,
      false,
      'D14: Mega Stone holder must have canTera=false when Showdown rejects Terastallization'
    );

    // D15: Species Clause uses real wild species (Illusion Zorua catchable, real duplicate blocked + lastBallRejected=true)
    const pPika = createRogueMon({ speciesId: 'pikachu', level: 40, customMoves: ['tackle'] });
    const dupWild = createRogueMon({ speciesId: 'pikachu', level: 20, customMoves: ['splash'] });
    const scBlockedSess = new RogueBattleSession([pPika], [dupWild], {
      kind: 'WILD',
      enemyName: '野生皮卡丘',
      levelCap: 40,
      activeCurses: ['curse_species_clause'],
      battleSeed: 'MOD-D15-SC-BLOCK',
    });
    assert.equal(scBlockedSess.getSnapshot().speciesClauseBlocked, true, 'D15: Genuine duplicate under curse_species_clause must set speciesClauseBlocked=true');
    const rejSnap = scBlockedSess.submitAction({ type: 'ball', ballId: 'master-ball' });
    assert.equal(rejSnap.lastBallRejected, true, 'D15: Throwing ball at Species-Clause-blocked target must set lastBallRejected=true');
    assert.equal(rejSnap.outcome, 'ONGOING');

    // D16 Option A: Shadow Tag traps non-Ghost player, while Ghost-type and Smoke Ball escape cleanly
    const wobb = createRogueMon({ speciesId: 'wobbuffet', level: 40, customMoves: ['splash'] });
    wobb.ability = 'Shadow Tag';
    const trappedLead = createRogueMon({ speciesId: 'pikachu', level: 40, customMoves: ['tackle'] });
    const trapSess = new RogueBattleSession([trappedLead], [wobb], {
      kind: 'WILD',
      enemyName: '野生果然翁',
      levelCap: 40,
      battleSeed: 'MOD-D16-TRAPPED',
    });
    assert.equal(trapSess.getSnapshot().canRun, false, 'D16 Option A: Wild Shadow Tag must trap non-Ghost lead (canRun=false)');
    const trapRunRes = trapSess.submitAction({ type: 'run' });
    assert.equal(trapRunRes.outcome, 'ONGOING', 'D16 Option A: Trapped lead cannot flee');

    const ghostLead = createRogueMon({ speciesId: 'gengar', level: 40, customMoves: ['tackle'] });
    const ghostSess = new RogueBattleSession([ghostLead], [structuredClone(wobb)], {
      kind: 'WILD',
      enemyName: '野生果然翁',
      levelCap: 40,
      battleSeed: 'MOD-D16-GHOST',
    });
    assert.equal(ghostSess.getSnapshot().canRun, true, 'D16 Option A: Ghost-type must bypass Shadow Tag');
    assert.equal(ghostSess.submitAction({ type: 'run' }).outcome, 'FLED');

    const smokeLead = createRogueMon({ speciesId: 'pikachu', level: 40, customMoves: ['tackle'] });
    smokeLead.item = 'Smoke Ball';
    const smokeSess = new RogueBattleSession([smokeLead], [structuredClone(wobb)], {
      kind: 'WILD',
      enemyName: '野生果然翁',
      levelCap: 40,
      battleSeed: 'MOD-D16-SMOKE',
    });
    assert.equal(smokeSess.getSnapshot().canRun, true, 'D16 Option A: Smoke Ball must bypass Shadow Tag');
    assert.equal(smokeSess.submitAction({ type: 'run' }).outcome, 'FLED');

    const shedLead = createRogueMon({ speciesId: 'pikachu', level: 40, item: 'Shed Shell', customMoves: ['tackle'] });
    const shedSess = new RogueBattleSession([shedLead], [structuredClone(wobb)], {
      kind: 'WILD',
      enemyName: '野生果然翁',
      levelCap: 40,
      battleSeed: 'MOD-D16-SHED',
    });
    assert.equal(shedSess.getSnapshot().canRun, true, 'D16 Option A: Shed Shell must bypass Shadow Tag');
    assert.equal(shedSess.submitAction({ type: 'run' }).outcome, 'FLED');

    // D20: Active mon at 0 PP (Struggle) still reports hasMissingPp=true
    const emptyPpMon = createRogueMon({ speciesId: 'pikachu', level: 30, customMoves: ['tackle'] });
    emptyPpMon.moves[0].pp = 0;
    const struggleSess = new RogueBattleSession([emptyPpMon], [createRogueMon({ speciesId: 'magikarp', level: 10, customMoves: ['splash'] })], {
      kind: 'TRAINER',
      enemyName: '挣扎PP测试',
      levelCap: 30,
      battleSeed: 'MOD-D20-STRUGGLE',
    });
    const strSnap = struggleSess.getSnapshot();
    assert.equal(strSnap.availableMoves[0]?.id, 'struggle');
    assert.equal(strSnap.playerActive?.hasMissingPp, true, 'D20: Struggle state must expose hasMissingPp=true so PP items stay enabled');

    // D22: |split| Leftovers heal emits exactly 1 log entry per turn (no duplicate)
    const leftMon = createRogueMon({ speciesId: 'snorlax', level: 50, item: 'Leftovers', customMoves: ['splash'] });
    leftMon.currentHp = Math.floor(leftMon.maxHp / 2);
    const splitSess = new RogueBattleSession([leftMon], [createRogueMon({ speciesId: 'magikarp', level: 10, customMoves: ['splash'] })], {
      kind: 'TRAINER',
      enemyName: '吃剩的东西去重',
      levelCap: 50,
      battleSeed: 'MOD-D22-SPLIT',
    });
    const splitAfter = splitSess.submitAction({ type: 'move', moveSlot: 1 });
    const healLogs = splitAfter.logs.filter((l) => l.text.includes('回复了体力'));
    assert.equal(healLogs.length, 1, `D22: |split| must emit exactly 1 Leftovers heal log, got ${healLogs.length}`);
  });

  test('Plan 2 NPC-Battle-Only Restriction & Trial Naming: wild off-type catch preserves monotype/trials & zero 契约 in cards', () => {
    for (const card of CHARACTER_CARDS) {
      assert.equal(card.passiveDescZh.includes('契约'), false, `Card ${card.id} passiveDescZh must not use 契约`);
      assert.equal(
        (card.leaderboardContractLabelZh ?? '').includes('契约'),
        false,
        `Card ${card.id} leaderboardContractLabelZh must not use 契约`
      );
      assert.equal(
        (card.leaderboardContractDescZh ?? '').includes('契约'),
        false,
        `Card ${card.id} leaderboardContractDescZh must not use 契约`
      );
    }

    const wildCatchFireRun: RunState = {
      id: 'run_wild_fire',
      profileId: 'p_fire',
      seed: 'WILD-FIRE',
      status: 'ACTIVE',
      stage: 3,
      badges: 3,
      levelCap: 45,
      difficulty: 'AVERAGE',
      battleFormat: 'SINGLES',
      campaignId: 'standard',
      pokedexVariant: 'POKEDEX_VARIANT_ROGUE_MODERN',
      activeCharms: [],
      activeCurses: [],
      money: 2000,
      party: [
        createRogueMon({ speciesId: 'charizard', level: 40 }),
        createRogueMon({ speciesId: 'swampert', level: 40 }),
      ],
      bag: createInitialRunBag(),
      nodes: [],
      currentNodeId: null,
      completedNodeIds: [],
      failedQuestIds: [],
      stats: { battlesWon: 10, monsCaught: 2, trainersDefeated: 4, roomsCleared: 10 },
      startedAt: '2026-12-18T00:00:00.000Z',
      updatedAt: '2026-12-18T00:00:00.000Z',
    };
    evaluateQuestUnlocks(ACHIEVEMENTS_CATALOG, new Set(), 'ANY_BATTLE_END', wildCatchFireRun, {});
    assert.equal(
      wildCatchFireRun.failedQuestIds?.includes('fire_master'),
      false,
      'Catching an off-type wild mon (ANY_BATTLE_END) must NOT fail fire_master'
    );
    wildCatchFireRun.party = [wildCatchFireRun.party[0]];
    const cleanHof = evaluateQuestUnlocks(ACHIEVEMENTS_CATALOG, new Set(), 'ENTER_HALL_OF_FAME', wildCatchFireRun, {});
    assert.ok(cleanHof.some((n) => n.questId === 'fire_master'), 'Releasing off-type wild mon before NPC battle must keep fire_master intact');

    const cynRun: RunState = {
      ...wildCatchFireRun,
      equippedCardId: 'cynthia',
      party: [
        createRogueMon({ speciesId: 'charizard', level: 40 }),
        createRogueMon({ speciesId: 'blaziken', level: 40 }),
      ],
      stats: { ...wildCatchFireRun.stats, rainbowContractBroken: false },
    };
    const cynTemp = evaluateCardLeaderboardContract(cynRun);
    assert.equal(cynTemp.intact, false);
    assert.equal(cynTemp.statusZh.includes('契约'), false);
    assert.ok(cynTemp.statusZh.includes('放生可保留'), `Expected recoverable warning, got: ${cynTemp.statusZh}`);
    cynRun.party = [cynRun.party[0]];
    assert.equal(evaluateCardLeaderboardContract(cynRun).intact, true, 'Releasing overlapping wild mon must restore Cynthia trial');

    const leonRun: RunState = {
      ...wildCatchFireRun,
      equippedCardId: 'leon',
      party: [
        createRogueMon({ speciesId: 'charizard', level: 40 }),
        createRogueMon({ speciesId: 'pikachu', level: 40 }),
        createRogueMon({ speciesId: 'garchomp', level: 40 }),
        createRogueMon({ speciesId: 'lucario', level: 40 }),
      ],
      stats: { ...wildCatchFireRun.stats, maxPartySizeReached: 3 },
    };
    const leonTemp = evaluateCardLeaderboardContract(leonRun);
    assert.equal(leonTemp.intact, false);
    assert.ok(leonTemp.statusZh.includes('放生'), `Expected recoverable warning for Leon, got: ${leonTemp.statusZh}`);
    leonRun.party = leonRun.party.slice(0, 3);
    assert.equal(evaluateCardLeaderboardContract(leonRun).intact, true, 'Releasing 4th wild mon before NPC battle must restore Leon trial');
  });

  test('Battle Log Audit: status texts, volatile/cant/cure/residual damage, no duplicate level-up/cap/evo spam & no weather upkeep spam', () => {
    // 1. Status infliction, cant, burn/poison/confusion/sandstorm damage, curestatus, volatile start/end, Trick Room zh, fail, hitcount, heal, full stat names
    const logTestP1 = createRogueMon({
      speciesId: 'blissey',
      level: 50,
      customMoves: ['willowisp', 'confuseray', 'trickroom', 'softboiled'],
    });
    const logTestP2 = createRogueMon({
      speciesId: 'snorlax',
      level: 50,
      item: 'Lum Berry',
      customMoves: ['sandstorm', 'spore', 'protect', 'tackle'],
    });
    const statusSess = new RogueBattleSession([logTestP1], [logTestP2], {
      kind: 'TRAINER',
      enemyName: '日志测试员',
      levelCap: 60,
      softLevelCap: 60,
      battleSeed: 'BATTLE-LOG-AUDIT-1',
    });

    // Inject synthetic Showdown lines covering every audited protocol command directly into parseShowdownLogLines
    const syntheticLines = [
      '|turn|1',
      '|move|p1a: Blissey|Will-O-Wisp|p2a: Snorlax',
      '|-status|p2a: Snorlax|brn',
      '|-enditem|p2a: Snorlax|Lum Berry|[eat]',
      '|-curestatus|p2a: Snorlax|brn|[from] item: Lum Berry',
      '|move|p2a: Snorlax|Spore|p1a: Blissey',
      '|-status|p1a: Blissey|slp',
      '|turn|2',
      '|cant|p1a: Blissey|slp',
      '|move|p2a: Snorlax|Sandstorm|p2a: Snorlax',
      '|-weather|Sandstorm',
      '|-damage|p1a: Blissey|290/320|[from] Sandstorm',
      '|turn|3',
      '|-curestatus|p1a: Blissey|slp|[msg]',
      '|move|p1a: Blissey|Trick Room|p1a: Blissey',
      '|-fieldstart|move: Trick Room|[of] p1a: Blissey',
      '|-start|p2a: Snorlax|confusion',
      '|-damage|p2a: Snorlax|190/230|[from] confusion',
      '|-end|p2a: Snorlax|confusion',
      '|-damage|p2a: Snorlax|170/230 brn|[from] brn',
      '|-weather|Sandstorm|[upkeep]',
      '|-weather|Sandstorm|[upkeep]',
      '|-weather|none',
      '|-fieldend|move: Trick Room',
      '|-unboost|p1a: Blissey|spe|2',
      '|-fail|p2a: Snorlax',
      '|-hitcount|p2a: Snorlax|3',
      '|-heal|p1a: Blissey|320/320',
      '|cant|p2a: Snorlax|par',
      '|cant|p2a: Snorlax|frz',
      '|cant|p2a: Snorlax|flinch',
      '|drag|p2a: Snorlax|Snorlax, L50, M|170/230',
    ];
    (statusSess as unknown as { parseShowdownLogLines: (lines: string[], isInit: boolean) => void }).parseShowdownLogLines(
      syntheticLines,
      false
    );
    const texts = statusSess.getSnapshot().logs.map((l) => l.text);

    assert.ok(texts.some((t) => t.includes('陷入了灼伤状态')), 'Must log burn status');
    assert.ok(texts.some((t) => t.includes('吃下了「木子果」')), 'Must log berry eaten');
    assert.ok(texts.some((t) => t.includes('灼伤状态解除了')), 'Must log status cure');
    assert.ok(texts.some((t) => t.includes('正在呼呼大睡')), 'Must log cant sleep');
    assert.ok(texts.some((t) => t.includes('醒过来了')), 'Must log wake up');
    assert.ok(texts.some((t) => t.includes('因麻痹而无法动弹')), 'Must log cant paralyzed');
    assert.ok(texts.some((t) => t.includes('被冻住了')), 'Must log cant frozen');
    assert.ok(texts.some((t) => t.includes('畏缩了')), 'Must log cant flinch');
    assert.ok(texts.some((t) => t.includes('陷入了混乱')), 'Must log confusion start');
    assert.ok(texts.some((t) => t.includes('不小心攻击了自己')), 'Must log confusion self-hit damage');
    assert.ok(texts.some((t) => t.includes('混乱解除了')), 'Must log confusion end');
    assert.ok(texts.some((t) => t.includes('受到了灼伤的伤害')), 'Must log burn residual damage');
    assert.ok(texts.some((t) => t.includes('受到了沙暴的袭击')), 'Must log sandstorm damage');
    assert.equal(
      texts.filter((t) => t.includes('天气变成了 沙暴')).length,
      1,
      'Sandstorm [upkeep] must NEVER repeat 天气变成了 沙暴'
    );
    assert.ok(texts.some((t) => t.includes('沙暴停了')), 'Must log weather end');
    assert.ok(texts.some((t) => t.includes('场地展开：戏法空间')), 'Trick Room must render in Chinese, not English');
    assert.ok(texts.some((t) => t.includes('戏法空间 结束了')), 'Must log fieldend');
    assert.ok(texts.some((t) => t.includes('速度降低了 2 级')), 'Stat boost/unboost must use full Chinese stat name 速度');
    assert.ok(texts.some((t) => t.includes('但是招式失败了')), 'Must log -fail');
    assert.ok(texts.some((t) => t.includes('连续命中了 3 次')), 'Must log -hitcount');
    assert.ok(texts.some((t) => t.includes('回复了体力')), 'Must log direct -heal');
    assert.ok(texts.some((t) => t.includes('被强行拖上场了')), 'Must log drag forced switch');

    // 2. Multi-KO EXP / Level-Up / Soft-Cap / Evo must apply stats & flags silently without cluttering battle logs
    const expP1 = createRogueMon({ speciesId: 'charmander', level: 15, customMoves: ['flamethrower'] });
    const expP2 = createRogueMon({ speciesId: 'bulbasaur', level: 15, customMoves: ['razorleaf'] });
    const expSess = new RogueBattleSession(
      [expP1, expP2],
      [
        createRogueMon({ speciesId: 'caterpie', level: 5, customMoves: ['splash'] }),
        createRogueMon({ speciesId: 'weedle', level: 5, customMoves: ['splash'] }),
        createRogueMon({ speciesId: 'pidgey', level: 5, customMoves: ['splash'] }),
      ],
      {
        kind: 'TRAINER',
        enemyName: '升级静默测试员',
        levelCap: 18,
        softLevelCap: 16,
        expAll: true,
        battleSeed: 'BATTLE-LOG-EXP-DEDUPE',
      }
    );
    let expSnap = expSess.getSnapshot();
    for (let k = 0; k < 4 && expSnap.outcome === 'ONGOING'; k++) {
      expSnap = expSess.submitAction({ type: 'move', moveSlot: 1 });
    }
    const expLogs = expSnap.logs.map((l) => l.text);
    const syncedExpParty = expSess.exportSyncedParty();
    assert.equal(syncedExpParty[0]?.level, 16, 'Charmander must still level up from 15 to 16 mid-battle');
    assert.equal(syncedExpParty[1]?.level, 16, 'Bulbasaur must still level up from 15 to 16 via expAll');
    assert.equal(expSnap.playerActive?.level, 16, 'Active battle HUD snapshot level must update live to Lv.16');
    assert.ok(expSnap.expGainedTotal > 0, 'Battle settlement expGainedTotal must remain populated');
    assert.ok(
      syncedExpParty[0]?.pendingEvoSpeciesIds?.includes('charmeleon'),
      'Charmander pending evolution flag must still unlock at Lv.16'
    );
    assert.equal(
      expSnap.logs.filter((l) => l.kind === 'exp').length,
      0,
      'Level-up and EXP gain must NOT emit battle log entries'
    );
    assert.equal(
      expLogs.filter((t) =>
        t.includes('点经验') ||
        t.includes('升至 Lv.') ||
        t.includes('看起来可以进化了') ||
        t.includes('已达当前软上限') ||
        t.includes('已达到当前阶段等级上限') ||
        t.includes('学会了新招式') ||
        t.includes('想要学习')
      ).length,
      0,
      'Battle logs must contain zero EXP, level-up, cap, move-learn, or evolution notices'
    );
  });

  test('Field Weather & Terrain vs Ability Override: permanent domain env before SwitchIn, lead/mid-battle override & Turn-0 consumers', () => {
    // 1. Sunny Day Boss Field + Lead Kyogre (Drizzle) -> Drizzle MUST override to RainDance (5 turns), NOT be overwritten back to SunnyDay!
    const kyogre = createRogueMon({ speciesId: 'kyogre', level: 50, ability: 'Drizzle', customMoves: ['splash'] });
    const charizard = createRogueMon({ speciesId: 'charizard', level: 50, ability: 'Blaze', customMoves: ['splash'] });
    const rainOverrideSess = new RogueBattleSession([kyogre], [charizard], {
      kind: 'BOSS',
      enemyName: '火系馆主',
      levelCap: 50,
      initialWeather: 'sunnyday',
      battleSeed: 'FIELD-WEATHER-1',
    });
    const rainSnap = rainOverrideSess.getSnapshot();
    assert.equal(rainSnap.weather, 'raindance', 'Lead Kyogre Drizzle must override initial Sunny Day field weather');
    assert.equal(rainSnap.weatherTurns, 5, 'Ability-overwritten weather must use standard 5-turn timer');
    assert.ok(
      rainSnap.logs.some((l) => l.text.includes('道馆领域展开：大晴天生效')),
      'Must announce initial field domain weather first'
    );
    assert.ok(
      rainSnap.logs.some((l) => l.text.includes('降雨') && l.text.includes('下雨')),
      'Must log Kyogre Drizzle overriding weather to Rain'
    );

    // 2. Electric Terrain Boss Field MUST actually activate (permanent) & trigger Quark Drive + Electric Seed on Turn 0!
    const valiant = createRogueMon({
      speciesId: 'ironvaliant',
      level: 50,
      ability: 'Quark Drive',
      item: 'Electric Seed',
      customMoves: ['splash'],
    });
    const pikachu = createRogueMon({ speciesId: 'pikachu', level: 50, ability: 'Static', customMoves: ['splash'] });
    const terrainSess = new RogueBattleSession([valiant], [pikachu], {
      kind: 'BOSS',
      enemyName: '电系馆主',
      levelCap: 50,
      initialTerrain: 'electricterrain',
      battleSeed: 'FIELD-TERRAIN-1',
    });
    const terrainSnap = terrainSess.getSnapshot();
    assert.equal(terrainSnap.terrain, 'electricterrain', 'Boss initialTerrain must actually activate in @pkmn/sim');
    assert.equal(terrainSnap.terrainTurns, undefined, 'Initial domain terrain must be permanent (no 5-turn expiry)');
    assert.equal(terrainSnap.playerActive?.boosts.def, 1, 'Electric Seed must activate on Turn 0 in Electric Terrain');
    assert.ok(
      terrainSnap.logs.some((l) => l.text.includes('夸克充能')),
      'Quark Drive must trigger on Turn 0 in Electric Terrain'
    );

    // 3. Electric Terrain Boss Field + Lead Tapu Bulu (Grassy Surge) -> Grassy Surge overrides to 5-turn Grassy Terrain!
    const bulu = createRogueMon({ speciesId: 'tapubulu', level: 50, ability: 'Grassy Surge', customMoves: ['splash'] });
    const surgeOverrideSess = new RogueBattleSession([bulu], [pikachu], {
      kind: 'BOSS',
      enemyName: '电系馆主',
      levelCap: 50,
      initialTerrain: 'electricterrain',
      battleSeed: 'FIELD-TERRAIN-2',
    });
    const surgeSnap = surgeOverrideSess.getSnapshot();
    assert.equal(surgeSnap.terrain, 'grassyterrain', 'Lead Grassy Surge must override initial Electric Terrain');
    assert.equal(surgeSnap.terrainTurns, 5, 'Surge-overwritten terrain must use standard 5-turn timer');

    // 4. Same-weather Lead (Sunny Day field + Lead Groudon Drought) stays permanent (never downgraded to 5 turns)
    const groudon = createRogueMon({ speciesId: 'groudon', level: 50, ability: 'Drought', customMoves: ['splash'] });
    const sameWeatherSess = new RogueBattleSession([groudon], [charizard], {
      kind: 'BOSS',
      enemyName: '火系馆主',
      levelCap: 50,
      initialWeather: 'sunnyday',
      battleSeed: 'FIELD-WEATHER-2',
    });
    assert.equal(sameWeatherSess.getSnapshot().weather, 'sunnyday');
    assert.equal(sameWeatherSess.getSnapshot().weatherTurns, undefined, 'Same-weather Drought must preserve permanent field weather');

    // 5. Permanent Sunny Day field + Mid-battle switch-in Tyranitar (Sand Stream) overrides to 5-turn Sandstorm
    const leadKarp = createRogueMon({ speciesId: 'magikarp', level: 50, customMoves: ['splash'] });
    const ttar = createRogueMon({ speciesId: 'tyranitar', level: 50, ability: 'Sand Stream', customMoves: ['splash'] });
    const midSwitchSess = new RogueBattleSession([leadKarp, ttar], [charizard], {
      kind: 'BOSS',
      enemyName: '火系馆主',
      levelCap: 50,
      initialWeather: 'sunnyday',
      battleSeed: 'FIELD-WEATHER-3',
    });
    assert.equal(midSwitchSess.getSnapshot().weather, 'sunnyday');
    assert.equal(midSwitchSess.getSnapshot().weatherTurns, undefined);
    const afterSwitch = midSwitchSess.submitAction({ type: 'switch', partySlot: 2 });
    assert.equal(afterSwitch.weather, 'sandstorm', 'Mid-battle Sand Stream switch-in must override permanent field weather');
    assert.equal(afterSwitch.weatherTurns, 4, 'Sandstorm set on Turn 1 must tick down from 5 to 4 after Turn 1 residual');
  });
});

describe('Module E Audit Remediation Suite (In-Run Prep & Hub Cultivation)', () => {
  test('E3: sanitizeImportedProfile sanitizes forged safariMons/wildPool/breederEgg/hubBag.tms/coinCases', () => {
    const rawForged = {
      id: 'guest_0123456789ab',
      nickname: 'ForgeTest',
      money: 500000,
      safariSpeciesIds: ['pikachu'],
      safariMons: [
        {
          uid: 'forged_pika',
          speciesId: 'pikachu',
          dexNum: 25,
          name: 'Pikachu',
          nature: 'InvalidNature',
          ability: 'Wonder Guard',
          ivs: { hp: 999, atk: -5, def: 31, spa: 31, spd: 31, spe: 31 },
          customMoveIds: ['thunderbolt', 'judgement', 'spacialrend'],
          pokeball: 'fake-ball',
          shiny: true,
        },
        {
          uid: 'forged_species',
          speciesId: 'notarealspecies999',
          ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 },
        },
      ],
      safariWildPool: [
        {
          uid: 'wild_forged',
          speciesId: 'eevee',
          ability: 'Huge Power',
          ivs: { hp: 255, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 },
          customMoveIds: ['tackle', 'vcreate'],
        },
      ],
      pendingBreederEgg: {
        speciesId: 'mewtwo',
        nameZh: '超梦',
        gymsRemaining: 0,
        isRare: true,
      },
      hubBag: {
        tms: ['earthquake', 'judgement', 'fake_tm'],
        coinCases: { small: 99, large: 99 },
      },
    };

    const unsigned = sanitizeImportedProfile(rawForged, { signed: false });
    assert.equal(unsigned.safariMons?.length, 1, 'Invalid species must be dropped');
    const pika = unsigned.safariMons![0];
    assert.equal(pika.nature, 'Hardy', 'Invalid nature must fall back to Hardy');
    assert.notEqual(pika.ability, 'Wonder Guard', 'Illegal ability must be replaced with legal species ability');
    assert.equal(pika.ivs.hp, 31, 'Forged IV > 31 must clamp to 31');
    assert.equal(pika.ivs.atk, 0, 'Forged IV < 0 must clamp to 0');
    assert.deepEqual(pika.customMoveIds, ['thunderbolt'], 'Illegal custom moves must be stripped');
    assert.equal(pika.pokeball, 'poke-ball', 'Unknown pokeball must fall back to poke-ball');

    const wildEevee = unsigned.safariWildPool?.[0];
    assert.ok(wildEevee);
    assert.notEqual(wildEevee!.ability, 'Huge Power', 'Wild pool illegal ability must be stripped');
    assert.equal(wildEevee!.ivs.hp, 31, 'Wild pool IV must clamp to 31');
    assert.deepEqual(wildEevee!.customMoveIds, ['tackle'], 'Wild pool illegal moves must be stripped');

    assert.equal(unsigned.pendingBreederEgg, null, 'Legendary pendingBreederEgg must be rejected');
    assert.deepEqual(
      unsigned.hubBag?.tms,
      [],
      'Unsigned import without Marts TM unlock must strip hubBag.tms'
    );
    assert.equal(unsigned.hubBag?.coinCases?.large, 1, 'Unsigned import must cap large coinCases at 1');

    const unsignedLv1 = sanitizeImportedProfile(
      {
        ...rawForged,
        townDistricts: ['marts'],
        hubUpgrades: ['town_marts_tms'],
        hubBag: {
          tms: ['protect', 'earthquake', 'judgement', 'fake_tm'],
          coinCases: { small: 1, large: 0 },
        },
      },
      { signed: false }
    );
    assert.deepEqual(
      unsignedLv1.hubBag?.tms,
      ['protect'],
      'Unsigned import with Lv1 TM counter must allow Tier 1/2 TMs only and strip Tier 3 / invalid TMs'
    );

    const signed = sanitizeImportedProfile(rawForged, { signed: true });
    assert.deepEqual(signed.hubBag?.tms, ['earthquake'], 'Signed import must whitelist valid TMs against TM_CATALOG');
    assert.equal(signed.hubBag?.coinCases?.large, MAX_LARGE_COIN_CASES, 'Signed import must cap large coinCases at MAX_LARGE_COIN_CASES');
    assert.equal(signed.hubBag?.coinCases?.small, MAX_SMALL_COIN_CASES, 'Signed import must cap small coinCases at MAX_SMALL_COIN_CASES');
  });

  test('E4: Arceus Plates, Silvally Memories & Genesect Drives sync forms in factory, battle sim & Rare Shop', () => {
    assert.equal(resolveHeldItemFormSpecies('arceus', 'Flame Plate'), 'arceusfire');
    assert.equal(resolveHeldItemFormSpecies('arceusfire', 'Splash Plate'), 'arceuswater');
    assert.equal(resolveHeldItemFormSpecies('arceusfire', ''), 'arceus');
    assert.equal(resolveHeldItemFormSpecies('silvally', 'Fire Memory'), 'silvallyfire');
    assert.equal(resolveHeldItemFormSpecies('silvallyfire', ''), 'silvally');
    assert.equal(resolveHeldItemFormSpecies('genesect', 'Burn Drive'), 'genesectburn');
    assert.equal(resolveHeldItemFormSpecies('genesectburn', ''), 'genesect');

    const arceus = createRogueMon({ speciesId: 'arceus', level: 50, item: 'Flame Plate', customMoves: ['judgment'] });
    assert.equal(syncHeldItemFormOnMon(arceus), true);
    assert.equal(arceus.speciesId, 'arceusfire');
    assert.deepEqual(arceus.types, ['Fire']);

    const silvally = createRogueMon({ speciesId: 'silvally', level: 50, item: 'Fire Memory', customMoves: ['multiattack'] });
    assert.equal(syncHeldItemFormOnMon(silvally), true);
    assert.equal(silvally.speciesId, 'silvallyfire');
    assert.deepEqual(silvally.types, ['Fire']);

    // Verify battle engine actually instantiates Arceus-Fire and Silvally-Fire as Fire type!
    const arceusBattle = new RogueBattleSession(
      [arceus],
      [createRogueMon({ speciesId: 'snorlax', level: 50, customMoves: ['splash'] })],
      { kind: 'WILD', enemyName: '野生的 卡比兽', levelCap: 50, battleSeed: 'E4-ARCEUS' }
    );
    assert.deepEqual(arceusBattle.getSnapshot().playerActives[0]?.types, ['Fire']);

    const silvallyBattle = new RogueBattleSession(
      [silvally],
      [createRogueMon({ speciesId: 'snorlax', level: 50, customMoves: ['splash'] })],
      { kind: 'WILD', enemyName: '野生的 卡比兽', levelCap: 50, battleSeed: 'E4-SILVALLY' }
    );
    assert.deepEqual(silvallyBattle.getSnapshot().playerActives[0]?.types, ['Fire']);

    // Reststop Rare Shop must still offer other Arceus Plates when party holds arceusfire
    const shopItems = buildReststopShopItems('BATTLE', 'E4-RARE-SHOP', 1.0, 5, true, true, {
      partySpeciesIds: ['arceusfire'],
      enabledGimmicks: [],
    });
    assert.ok(
      shopItems.some((it) => it.itemKey.endsWith('plate')),
      'Rare Shop must continue offering Arceus Plates when party contains arceusfire'
    );
  });

  test('E7 & E20: Exotic ability preserved on form change, Ability Patch survives Reveal Glass, Shedinja strips uniqueMeta & Raichu clears G-Max', () => {
    // 1. Unique Rotom with exotic ability preserves exotic ability across form change
    const uniqueRotom = createRogueMon({ speciesId: 'rotom', level: 30, customMoves: ['thunderbolt'] });
    uniqueRotom.ability = 'Drizzle';
    uniqueRotom.uniqueMeta = {
      uniqueId: 'test_rotom_exotic',
      rarity: 'EXOTIC',
      titleZh: '暴雨洛托姆',
      exoticAbility: 'Drizzle',
      exoticMoveIds: ['hydropump'],
    };
    assert.equal(changeRogueMonForm(uniqueRotom, 'rotomwash'), true);
    assert.equal(uniqueRotom.speciesId, 'rotomwash');
    assert.equal(uniqueRotom.ability, 'Drizzle', 'Form change must preserve uniqueMeta.exoticAbility');

    // 2. Tornadus patched to HA (Defiant) keeps Defiant after Therian -> Incarnate toggle
    const tornadus = createRogueMon({ speciesId: 'tornadus', level: 50, customMoves: ['hurricane'] });
    tornadus.ability = 'Defiant'; // HA without mutating legacy abilitySlot='0'
    assert.equal(changeRogueMonForm(tornadus, 'tornadustherian'), true);
    assert.equal(tornadus.ability, 'Regenerator');
    assert.equal(tornadus.abilitySlot, 'H', 'changeRogueMonForm must re-derive slot H from live ability');
    assert.equal(changeRogueMonForm(tornadus, 'tornadus'), true);
    assert.equal(tornadus.ability, 'Defiant', 'Reverting to Incarnate must restore HA Defiant');

    // 3. Unique Nincada -> Shedinja clone strips uniqueMeta
    const uniqueNincada = createRogueMon({ speciesId: 'nincada', level: 20 });
    uniqueNincada.uniqueMeta = {
      uniqueId: 'test_nincada_exotic',
      rarity: 'RARE',
      titleZh: '奇遇土居忍士',
      exoticAbility: 'Speed Boost',
      exoticMoveIds: ['swordsdance'],
    };
    const shedinja = createShedinjaClone(uniqueNincada);
    assert.ok(shedinja);
    assert.equal(shedinja!.uniqueMeta, undefined, 'Cloned Shedinja must NOT duplicate uniqueMeta');

    // 4. G-Max Pikachu evolving into Raichu clears gigantamax flag
    const gmaxPika = createRogueMon({ speciesId: 'pikachu', level: 25 });
    gmaxPika.gigantamax = true;
    assert.equal(evolveRogueMon(gmaxPika, 'raichu', true, 'thunder-stone'), true);
    assert.equal(gmaxPika.speciesId, 'raichu');
    assert.equal(gmaxPika.gigantamax, undefined, 'Raichu cannot Gigantamax so gigantamax flag must clear');
  });

  test('E11 Option A & E13: Hub Mart berries/Master Ball unlocks, GMAX_CAPABLE_SPECIES forms & Terapagos cleanup', () => {
    const baseProfile: any = {
      id: 'guest_test_e11',
      hallOfFameCount: 0,
      hubUpgrades: ['town_marts_held'],
      unlockedShopItems: [],
      masteredSpeciesIds: [],
      hubBag: createEmptyHubBag(),
    };
    const heldCatalog = buildHubMartCatalog(baseProfile);
    assert.ok(heldCatalog.some((e) => e.itemKey === 'sitrusberry'), 'town_marts_held must unlock core berries (Sitrus)');
    assert.ok(heldCatalog.some((e) => e.itemKey === 'lumberry'), 'town_marts_held must unlock Lum Berry');
    assert.ok(!heldCatalog.some((e) => e.itemKey === 'occaberry'), 'Type-resist berries require hub_marts_stock or HoF');

    const stockCatalog = buildHubMartCatalog({
      ...baseProfile,
      hubUpgrades: ['town_marts_held', 'hub_marts_stock', 'town_marts_pokeballs_plus'],
      hallOfFameCount: 1,
    });
    assert.ok(stockCatalog.some((e) => e.itemKey === 'occaberry'), 'hub_marts_stock must unlock Type-Resist berries');
    assert.ok(stockCatalog.some((e) => e.itemKey === 'master-ball'), 'balls Lv2 + HoF must unlock Master Ball');

    assert.ok(GMAX_CAPABLE_SPECIES.has('toxtricitylowkey'), 'Low-Key Toxtricity must be G-Max capable');
    assert.ok(GMAX_CAPABLE_SPECIES.has('urshifurapidstrike'), 'Rapid-Strike Urshifu must be G-Max capable');

    const terapagosUnlocks = getMasteryUnlockItemsForSpecies('terapagos');
    assert.ok(terapagosUnlocks.includes('terashard_stellar'), 'Terapagos HoF mastery unlocks terashard_stellar in Hub Mart rare_mastery (GBA default_masteries.json)');
    const arceusFireUnlocks = getMasteryUnlockItemsForSpecies('arceusfire');
    assert.ok(arceusFireUnlocks.includes('flameplate'), 'arceusfire mastery must match Arceus Plate unlocks');
  });

  test('E22: getItemSpriteUrl resolves unhyphenated held items, berries, plates, memories & apostrophes', () => {
    assert.ok(getItemSpriteUrl('flameorb').endsWith('/flame-orb.png'));
    assert.ok(getItemSpriteUrl('occaberry').endsWith('/occa-berry.png'));
    assert.ok(getItemSpriteUrl("King's Rock").endsWith('/kings-rock.png'));
    assert.ok(getItemSpriteUrl('flameplate').endsWith('/flame-plate.png'));
    assert.ok(getItemSpriteUrl('firememory').endsWith('/fire-memory.png'));
    assert.ok(getItemSpriteUrl('rustedsword').endsWith('/rusted-sword.png'));
    assert.ok(getItemSpriteUrl('black-augurite').endsWith('/black-augurite.png'));
  });

  test('Honey Tree & Gen-locked variant final forms: Gen 1 Rhydon/Onix/Scyther/Electabuzz/Magmar & Ground+Rock multi-family pool', () => {
    const gen1Pools = getVariantSpeciesPools('POKEDEX_VARIANT_KANTO_LETSGO');
    const endgameIds = new Set(gen1Pools.endgameStage.map((s) => s.id));
    const finalIds = new Set(gen1Pools.allFinalRegular.map((s) => s.id));

    // Gen 1 species whose evolutions only exist in later generations MUST be treated as final forms in Gen 1!
    for (const spId of ['rhydon', 'scyther', 'electabuzz', 'magmar']) {
      assert.ok(endgameIds.has(spId), `Gen 1 final form ${spId} must be included in endgameStage`);
      assert.ok(finalIds.has(spId), `Gen 1 final form ${spId} must be included in allFinalRegular`);
    }
    assert.ok(finalIds.has('onix'), 'Gen 1 Onix must be recognized as a variant-final form in Gen 1');

    // Gen 1 Ground+Rock Honey Tree preview MUST NEVER bottleneck to 1 species at any stage 0..13!
    for (let st = 0; st <= 13; st++) {
      const m = countHoneyTreeMatchingSpecies('POKEDEX_VARIANT_KANTO_LETSGO', st, ['Ground', 'Rock']);
      assert.ok(
        m.exactDualCount >= 3,
        `Gen 1 Ground+Rock Honey Tree at stage ${st} must offer >= 3 species, got ${m.exactDualCount}`
      );
    }

    // Paid dual-type Honey Tree at Stage 10 (endgame) must roll across all 3 Gen 1 Ground+Rock families (Golem, Rhydon, Onix)
    const seenEndgameGroundRock = new Set<string>();
    for (let i = 0; i < 40; i++) {
      const enc = generateWildEncounter({
        seed: `HONEY-GEN1-GR-${i}`,
        pokedexVariant: 'POKEDEX_VARIANT_KANTO_LETSGO',
        stage: 10,
        levelCap: 75,
        diffBonus: 0,
        roomType: 'HONEY_TREE',
        routeTypeHints: ['Ground', 'Rock'],
        honeyPaidBait: true,
        doubles: false,
        shinyCharm: false,
      });
      const mon = enc.enemyTeam[0]!;
      assert.ok(mon.item, 'Paid Honey Tree encounter must guarantee a held item');
      const perfectCount = Object.values(mon.ivs).filter((v) => v === 31).length;
      assert.ok(perfectCount >= 3, `Paid Honey Tree encounter must guarantee >= 3x31 IVs, got ${perfectCount}`);
      seenEndgameGroundRock.add(mon.speciesId);
    }
    assert.ok(seenEndgameGroundRock.has('golem'), 'Endgame Gen 1 Ground+Rock Honey Tree must roll Golem');
    assert.ok(seenEndgameGroundRock.has('rhydon'), 'Endgame Gen 1 Ground+Rock Honey Tree must roll Rhydon');
    assert.ok(seenEndgameGroundRock.has('onix'), 'Endgame Gen 1 Ground+Rock Honey Tree must roll Onix');
  });

  // ── Module F (Town Hub & Dual-Currency Economy, F1-F28 + Options 1.A/2.A/3.A) ──
  test('F3: sanitizeImportedProfile topologically prunes districts/upgrades, enforces hubBag whitelists, and locks cardSuppliesRefunded', () => {
    const validExoticId = UNIQUE_LAB_SIGNALS_CATALOG[0].id;
    const forged = {
      id: 'forged-mod-f',
      hallOfFameCount: 0,
      townDistricts: ['town_square', 'challenge_frontier', 'market'],
      hubUpgrades: [
        'frontier_gimmick_mega', // district challenge_frontier invalid (no HoF)
        'town_marts_held', // orphan: missing marts district & prereq town_marts_enhancers
        'town_market_bakery', // orphan: market requires marts district!
        'town_lab_unique_exotic', // orphan: missing prereq chain unique_mon -> unique_epic
      ],
      cardSuppliesRefunded: false,
      daycareGrowthCharges: 5,
      pendingBerryHarvest: 999,
      pendingBerryRounds: 99,
      pendingBreederEgg: {
        speciesId: 'garchomp',
        nameZh: '烈咬陆鲨',
        gymsRemaining: 0,
        isRare: true,
      },
      activeUniqueSignalIds: [validExoticId],
      preRunSupplySlotExpanded: true,
      collectedExoticIds: [validExoticId, 'fake_exotic_id'],
      hubBag: {
        balls: { 'poke-ball': 50, 'master-ball': 10, 'hack-ball': 99 },
        heals: { potion: 50, 'rare-candy': 25 },
        heldItems: { leftovers: 50, charizarditex: 5, 'fake-item': 5 },
        evoItems: { 'fire-stone': 50, 'fake-evo': 10 },
        tms: ['earthquake', 'fissure'],
        coinCases: { small: 10, large: 10 },
      },
    };

    const clean = sanitizeImportedProfile(forged, { signed: false, safeProfileId: 'forged-mod-f' });
    assert.ok(!clean.townDistricts?.includes('challenge_frontier'), 'challenge_frontier requires HoF >= 1');
    assert.ok(!clean.townDistricts?.includes('market'), 'market requires marts district');
    assert.deepEqual(clean.hubUpgrades, [], 'Orphan upgrades without valid districts/prereqs must be pruned');
    assert.equal(clean.cardSuppliesRefunded, true, 'Unsigned import must force cardSuppliesRefunded=true');
    assert.equal(clean.daycareGrowthCharges, 0, 'daycareGrowthCharges must zero without town_daycare_exp');
    assert.equal(clean.pendingBerryHarvest, 0, 'pendingBerryHarvest must zero without berry_field');
    assert.equal(clean.pendingBreederEgg, null, 'pendingBreederEgg must null without hub_daycare_breeder');
    assert.deepEqual(clean.activeUniqueSignalIds, [], 'Legacy activeUniqueSignalIds must clear');
    assert.equal(clean.preRunSupplySlotExpanded, false, 'Retired preRunSupplySlotExpanded must clear');
    assert.deepEqual(clean.collectedExoticIds, [validExoticId], 'Unknown exotic ids must be stripped');
    assert.equal((clean.hubBag?.balls as Record<string, number>)['master-ball'], undefined, 'Unsigned import without HoF blocks master-ball');
    assert.equal((clean.hubBag?.heals as Record<string, number>)['rare-candy'], undefined, 'rare-candy must be stripped from hubBag.heals');
    assert.equal(clean.hubBag?.heldItems?.charizarditex, undefined, 'Unowned Mega Stone must be stripped from hubBag.heldItems');
    assert.equal(clean.hubBag?.heldItems?.leftovers, 20, 'Standard held item kept and clamped');
    assert.equal(clean.hubBag?.coinCases.small, 3, 'Unsigned small coin cases clamped at 3');
    assert.equal(clean.hubBag?.coinCases.large, 1, 'Unsigned large coin cases clamped at 1');

    // With berry_field -> daycare & hub_daycare_breeder legitimately unlocked, evolved egg devolves to 1st-stage base species
    const withBreeder = sanitizeImportedProfile(
      {
        id: 'breeder-ok',
        townDistricts: ['town_square', 'prof_lab', 'safari_zone', 'marts', 'berry_field', 'daycare'],
        hubUpgrades: ['hub_daycare_breeder'],
        pendingBreederEgg: { speciesId: 'garchomp', nameZh: '烈咬陆鲨', gymsRemaining: 1, isRare: true },
      },
      { signed: true, safeProfileId: 'breeder-ok' }
    );
    assert.equal(withBreeder.pendingBreederEgg?.speciesId, 'gible', 'Evolved breeder egg must devolve to 1st-stage base');
  });

  test('F2, F7, F13 (Option 2.A): ProfileStore normalizeProfile repairs NaN money, refunds retired supply slot & excess Coin Cases', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rogue-mod-f-store-'));
    const store = new ProfileStore(path.join(tmpDir, 'state.sqlite'));
    try {
      const p = store.createGuest('经济迁移测试');
      const corrupted = {
        ...p,
        money: Number.NaN,
        preRunSupplySlotExpanded: true,
        activeUniqueSignalIds: ['exotic_gengar'],
        hubBag: {
          ...createEmptyHubBag(),
          coinCases: { small: 8, large: 4 }, // excess: 3 small (3*1300=3900) + 2 large (2*12500=25000) = 28900
        },
      };
      // Write corrupted profile directly into persisted local JSON snapshot
      store.close();
      const snapFile = path.join(tmpDir, 'state.sqlite');
      const rawSnap = JSON.parse(fs.readFileSync(snapFile, 'utf8'));
      rawSnap.profiles[p.id] = corrupted;
      fs.writeFileSync(snapFile, JSON.stringify(rawSnap), 'utf8');

      // Reopen store to hydrate & normalize legacy profile
      const reloaded = new ProfileStore(snapFile);
      try {
        const migrated = reloaded.get(p.id)!;
        assert.equal(migrated.preRunSupplySlotExpanded, false, 'Retired preRunSupplySlotExpanded must reset');
        assert.deepEqual(migrated.activeUniqueSignalIds, [], 'Legacy activeUniqueSignalIds must clear');
        assert.equal(migrated.hubBag?.coinCases.small, MAX_SMALL_COIN_CASES, 'Small Coin Cases clamped to 5');
        assert.equal(migrated.hubBag?.coinCases.large, MAX_LARGE_COIN_CASES, 'Large Coin Cases clamped to 2');
        const expectedRefund =
          15000 +
          (8 - MAX_SMALL_COIN_CASES) * SMALL_COIN_CASE_PRICE +
          (4 - MAX_LARGE_COIN_CASES) * LARGE_COIN_CASE_PRICE;
        assert.equal(migrated.money, expectedRefund, 'NaN money repaired to 0 + full refunds for supply slot & excess Coin Cases');
      } finally {
        reloaded.close();
      }
    } finally {
      try {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      } catch {
        // Windows SQLite WAL handle may release asynchronously
      }
    }
  });

  test('F9 & F18 (Option 3.A): createRunBagFromHubSnapshot clamps at 99 & skips rare-candy; Hub Mart gates rare_mastery & prices Ability Capsule/Patch at 2x', () => {
    const snapBag = createRunBagFromHubSnapshot({
      balls: { 'poke-ball': 150, 'ultra-ball': 120 },
      heals: { 'full-restore': 200, 'rare-candy': 50 } as unknown as NonNullable<PlayerProfile['hubBag']>['heals'],
      heldItems: { leftovers: 120 },
      evoItems: { 'fire-stone': 110 },
      tms: ['earthquake'],
      coinCases: { small: 5, large: 2 },
    });
    assert.equal(snapBag.balls['poke-ball'], 99, 'Snapshot poke-ball clamped at 99');
    assert.equal(snapBag.balls['ultra-ball'], 99, 'Snapshot ultra-ball clamped at 99');
    assert.equal(snapBag.heals['full-restore'], 99, 'Snapshot heals clamped at 99');
    assert.equal((snapBag.heals as Record<string, number>)['rare-candy'] ?? 0, 0, 'Snapshot defensively skips rare-candy');
    assert.equal(snapBag.heldItems.leftovers, 99, 'Snapshot heldItems clamped at 99');
    assert.equal(snapBag.evoItems['fire-stone'], 99, 'Snapshot evoItems clamped at 99');

    const baseProfile = {
      townDistricts: ['town_square', 'prof_lab', 'safari_zone', 'marts'],
      hubUpgrades: ['town_marts_enhancers'],
      unlockedShopItems: ['charizarditex', 'ability-capsule', 'ability-patch'],
      hubBag: createEmptyHubBag(),
    } as unknown as PlayerProfile;

    const withoutHeldUpgrade = buildHubMartCatalog(baseProfile);
    assert.equal(
      withoutHeldUpgrade.filter((e) => e.section === 'rare_mastery').length,
      0,
      'rare_mastery must stay hidden until town_marts_held is unlocked'
    );

    const withHeldUpgrade = buildHubMartCatalog({
      ...baseProfile,
      hubUpgrades: ['town_marts_enhancers', 'town_marts_held', 'hub_marts_stock'],
    });
    const capsuleEntry = withHeldUpgrade.find((e) => e.itemKey === 'ability-capsule');
    const patchEntry = withHeldUpgrade.find((e) => e.itemKey === 'ability-patch');
    assert.ok(capsuleEntry, 'ability-capsule appears in rare_mastery once unlocked & town_marts_held built');
    assert.ok(patchEntry, 'ability-patch appears in rare_mastery once unlocked & town_marts_held built');
    assert.ok(
      capsuleEntry!.price > TOWN_ABILITY_CAPSULE_PRICE,
      `Hub Mart permanent Ability Capsule (${capsuleEntry!.price}) must cost more than single-use Town Treats (${TOWN_ABILITY_CAPSULE_PRICE})`
    );
    assert.ok(
      patchEntry!.price > TOWN_ABILITY_PATCH_PRICE,
      `Hub Mart permanent Ability Patch (${patchEntry!.price}) must cost more than single-use Town Treats (${TOWN_ABILITY_PATCH_PRICE})`
    );
  });

  test('F10: rollUniqueLabOffers keeps locked offers first within slotCount & EXOTIC wild encounters preserve minIv >= 20', () => {
    const lockedA = rollUniqueLabOffers({
      slotCount: 3,
      unlockedRarities: ['COMMON', 'RARE', 'EPIC', 'EXOTIC'],
      existingOffers: [],
      seed: 'mod-f-lock-seed-1',
    });
    const pinned = lockedA.slice(0, 2).map((o) => ({ ...o, locked: true, paid: true, runsRemaining: 0 }));
    const rerolled = rollUniqueLabOffers({
      slotCount: 3,
      unlockedRarities: ['COMMON', 'RARE', 'EPIC', 'EXOTIC'],
      existingOffers: [
        { ...lockedA[2], locked: false, runsRemaining: 2 },
        ...pinned,
      ],
      seed: 'mod-f-lock-seed-2',
    });
    assert.equal(rerolled.length, 3, 'rollUniqueLabOffers must never exceed slotCount');
    assert.ok(rerolled.some((o) => o.id === pinned[0].id && o.locked), 'Locked offer 1 preserved');
    assert.ok(rerolled.some((o) => o.id === pinned[1].id && o.locked), 'Locked offer 2 preserved');

    // EXOTIC forced encounter on Route 1 must keep every IV >= 20 (never downgraded to 16)
    const exoticOffer = {
      id: 'exotic_test_1',
      speciesId: 'gengar',
      dexNum: 94,
      name: 'Gengar',
      titleZh: '浮游·耿鬼',
      rarity: 'EXOTIC' as const,
      exoticTemplateId: 'exotic_gengar',
      exoticAbility: 'Levitate',
      exoticMoveIds: ['shadowball', 'sludgebomb', 'focusblast', 'nastyplot'],
      nature: 'Timid',
      isShiny: false,
      lockCost: 15000,
      locked: true,
      paid: true,
      runsRemaining: 2,
    };
    const wildExotic = generateWildEncounter({
      seed: 'exotic-iv-floor-check',
      stage: 1,
      roomType: 'ROUTE',
      levelCap: 18,
      diffBonus: 0,
      doubles: false,
      pokedexVariant: 'POKEDEX_VARIANT_ROGUE_MODERN',
      uniqueOffers: [exoticOffer],
      uniqueRollChance: 1,
    });
    assert.equal(wildExotic.triggeredUniqueSignalId, exoticOffer.id, 'Exotic offer must trigger on Route');
    for (const [stat, val] of Object.entries(wildExotic.enemyTeam[0].ivs)) {
      assert.ok(val >= 20, `EXOTIC wild encounter ${stat} IV (${val}) must be >= 20`);
    }
  });

  test('Plan 1 Hybrid AI: prevents Future Sight / Synchronoise / Teleport / Belch / Harden / Guts-WillOWisp spam & finishes low-HP foes', () => {
    const getBattle = (sess: RogueBattleSession) =>
      (sess as unknown as { battle: Parameters<typeof chooseEnemyAction>[0] }).battle;

    // 1. Future Sight queued on Turn 1 -> MUST NOT repeat Future Sight on Turn 2; Synchronoise vs non-Psychic -> NEVER picked!
    const s1 = new RogueBattleSession(
      [createRogueMon({ speciesId: 'garchomp', level: 50, customMoves: ['protect', 'earthquake', 'dragonclaw', 'swordsdance'] })],
      [createRogueMon({ speciesId: 'alakazam', level: 50, customMoves: ['futuresight', 'synchronoise', 'teleport', 'confusion'] })],
      { kind: 'TRAINER', enemyName: '预知同步测试', levelCap: 50, difficulty: 'BRUTAL', battleSeed: 'AI-PLAN1-T1' }
    );
    const b1 = getBattle(s1);
    const c1 = chooseEnemyAction(b1, 'TRAINER', { difficulty: 'BRUTAL', rng: () => 0.1 });
    assert.notEqual(c1, 'move 2', 'Synchronoise MUST NEVER be picked when no type is shared with target');
    assert.notEqual(c1, 'move 3', 'Teleport MUST NEVER be picked when no bench exists');

    // Force Turn 1 Future Sight cast, then verify Turn 2 NEVER repeats Future Sight!
    b1.makeChoices('move 1', 'move 1');
    const c2 = chooseEnemyAction(b1, 'TRAINER', { difficulty: 'BRUTAL', rng: () => 0.1 });
    assert.equal(c2, 'move 4', `Once Future Sight is pending, AI must pick Confusion (move 4), got ${c2}`);

    // 2. Teleport with healthy bench on neutral full-HP matchup -> attacks instead of spamming Teleport
    const s2 = new RogueBattleSession(
      [createRogueMon({ speciesId: 'snorlax', level: 50, customMoves: ['splash', 'tackle'] })],
      [
        createRogueMon({ speciesId: 'slowbro', level: 50, customMoves: ['teleport', 'surf', 'splash', 'harden'] }),
        createRogueMon({ speciesId: 'blissey', level: 50, customMoves: ['softboiled', 'seismictoss'] }),
      ],
      { kind: 'TRAINER', enemyName: '瞬移测试', levelCap: 50, difficulty: 'BRUTAL', battleSeed: 'AI-PLAN1-T2' }
    );
    const c2Neutral = chooseEnemyAction(getBattle(s2), 'TRAINER', { difficulty: 'BRUTAL', rng: () => 0.1 });
    assert.equal(c2Neutral, 'move 2', `Healthy neutral Slowbro must Surf (move 2) instead of spamming Teleport or Harden, got ${c2Neutral}`);

    // 3. Conditional-fail Belch (no berry eaten) & Snore (awake) blocked automatically by 1-ply sim probe + CheckBadMove!
    const s3 = new RogueBattleSession(
      [createRogueMon({ speciesId: 'clefable', level: 50, customMoves: ['splash'] })],
      [createRogueMon({ speciesId: 'snorlax', level: 50, customMoves: ['belch', 'snore', 'splash', 'tackle'] })],
      { kind: 'TRAINER', enemyName: '打嗝测试', levelCap: 50, difficulty: 'BRUTAL', battleSeed: 'AI-PLAN1-T3' }
    );
    const c3 = chooseEnemyAction(getBattle(s3), 'TRAINER', { difficulty: 'BRUTAL', rng: () => 0.1 });
    assert.equal(c3, 'move 4', `AI must skip Belch (no berry), Snore (awake), Splash and pick Tackle (move 4), got ${c3}`);

    // 4. Anti-backfire Guts (no Will-O-Wisp) + Low-HP target finish (no Toxic/Reflect trolling on 25% HP foe!)
    const gutsHeracross = createRogueMon({ speciesId: 'heracross', level: 50, customMoves: ['splash'] });
    gutsHeracross.ability = 'Guts';
    gutsHeracross.currentHp = Math.max(1, Math.floor(gutsHeracross.maxHp * 0.25));
    const s4 = new RogueBattleSession(
      [gutsHeracross],
      [createRogueMon({ speciesId: 'dusknoir', level: 50, customMoves: ['willowisp', 'toxic', 'reflect', 'shadowpunch'] })],
      { kind: 'TRAINER', enemyName: '毅力残血测试', levelCap: 50, difficulty: 'BRUTAL', battleSeed: 'AI-PLAN1-T4' }
    );
    const c4 = chooseEnemyAction(getBattle(s4), 'TRAINER', { difficulty: 'BRUTAL', rng: () => 0.1 });
    assert.equal(c4, 'move 4', `Against low-HP Guts Heracross, AI must finish with Shadow Punch (move 4), not burn/toxic/screen, got ${c4}`);

    // 5. Irrelevant setup (Special attacker with Swords Dance, already-faster mon with Agility, weak Harden)
    const s5 = new RogueBattleSession(
      [createRogueMon({ speciesId: 'snorlax', level: 50, customMoves: ['splash'] })],
      [createRogueMon({ speciesId: 'alakazam', level: 50, customMoves: ['swordsdance', 'agility', 'harden', 'confusion'] })],
      { kind: 'TRAINER', enemyName: '强化匹配测试', levelCap: 50, difficulty: 'BRUTAL', battleSeed: 'AI-PLAN1-T5' }
    );
    const c5 = chooseEnemyAction(getBattle(s5), 'TRAINER', { difficulty: 'BRUTAL', rng: () => 0.1 });
    assert.equal(c5, 'move 4', `Faster special Alakazam must ignore Swords Dance / Agility / Harden and use Confusion (move 4), got ${c5}`);

    // 6. Live Failure Memory (Layer 0): any move marked failed in failedMoveIdsBySlot is skipped immediately!
    const s6 = new RogueBattleSession(
      [createRogueMon({ speciesId: 'blissey', level: 50, customMoves: ['splash'] })],
      [createRogueMon({ speciesId: 'garchomp', level: 50, customMoves: ['earthquake', 'dragonclaw'] })],
      { kind: 'TRAINER', enemyName: '失败记忆测试', levelCap: 50, difficulty: 'BRUTAL', battleSeed: 'AI-PLAN1-T6' }
    );
    const c6 = chooseEnemyAction(getBattle(s6), 'TRAINER', {
      difficulty: 'BRUTAL',
      failedMoveIdsBySlot: [new Set(['earthquake'])],
      rng: () => 0.1,
    });
    assert.equal(c6, 'move 2', `Live failure memory must suppress previously failed Earthquake and pick Dragon Claw (move 2), got ${c6}`);
  });

  test('Priority & Ability Interactions: dynamic UI priority, Prankster foeSide vs Dark/Queenly Majesty, Mycelium Might vs Magic Bounce, Neutralizing Gas & accurate block logs', () => {
    const getBattle = (sess: RogueBattleSession) =>
      (sess as unknown as { battle: Parameters<typeof chooseEnemyAction>[0] }).battle;

    // 1. Dynamic availableMoves[].priority reflects Prankster (+1), Gale Wings (+1 full HP / 0 chipped), Triage (+3), Grassy Glide (+1), Mycelium Might (-0.1), Trick Room (-7)
    const prankMon = createRogueMon({ speciesId: 'sableye', level: 50, customMoves: ['willowisp', 'tackle'] });
    prankMon.ability = 'Prankster';
    const prankSess = new RogueBattleSession(
      [prankMon],
      [createRogueMon({ speciesId: 'snorlax', level: 50, customMoves: ['splash'] })],
      { kind: 'TRAINER', enemyName: '恶作剧测试', levelCap: 50, battleSeed: 'PRIO-UI-1' }
    );
    assert.equal(prankSess.getSnapshot().availableMoves[0].priority, 1, 'Prankster Status move must expose dynamic priority +1');
    assert.equal(prankSess.getSnapshot().availableMoves[1].priority, 0, 'Prankster Physical move stays priority 0');

    const gwFull = createRogueMon({ speciesId: 'talonflame', level: 50, customMoves: ['bravebird'] });
    gwFull.ability = 'Gale Wings';
    const gwFullSess = new RogueBattleSession(
      [gwFull],
      [createRogueMon({ speciesId: 'snorlax', level: 50, customMoves: ['splash'] })],
      { kind: 'TRAINER', enemyName: '疾风满血', levelCap: 50, battleSeed: 'PRIO-UI-2' }
    );
    assert.equal(gwFullSess.getSnapshot().availableMoves[0].priority, 1, 'Gale Wings at full HP must expose priority +1');
    const gwChipped = structuredClone(gwFull);
    gwChipped.currentHp = gwChipped.maxHp - 5;
    const gwLowSess = new RogueBattleSession(
      [gwChipped],
      [createRogueMon({ speciesId: 'snorlax', level: 50, customMoves: ['splash'] })],
      { kind: 'TRAINER', enemyName: '疾风残血', levelCap: 50, battleSeed: 'PRIO-UI-3' }
    );
    assert.equal(gwLowSess.getSnapshot().availableMoves[0].priority, 0, 'Gale Wings below full HP must expose priority 0');

    const triageMon = createRogueMon({ speciesId: 'comfey', level: 50, customMoves: ['drainingkiss', 'trickroom'] });
    triageMon.ability = 'Triage';
    const triageSess = new RogueBattleSession(
      [triageMon],
      [createRogueMon({ speciesId: 'snorlax', level: 50, customMoves: ['splash'] })],
      { kind: 'TRAINER', enemyName: '先行治疗', levelCap: 50, battleSeed: 'PRIO-UI-4' }
    );
    assert.equal(triageSess.getSnapshot().availableMoves[0].priority, 3, 'Triage heal move must expose priority +3');
    assert.equal(triageSess.getSnapshot().availableMoves[1].priority, -7, 'Trick Room must expose negative priority -7');

    const mycoMon = createRogueMon({ speciesId: 'toedscruel', level: 50, customMoves: ['spore', 'earthpower'] });
    mycoMon.ability = 'Mycelium Might';
    const mycoSess = new RogueBattleSession(
      [mycoMon],
      [createRogueMon({ speciesId: 'snorlax', level: 50, customMoves: ['splash'] })],
      { kind: 'TRAINER', enemyName: '菌丝之力', levelCap: 50, battleSeed: 'PRIO-UI-5' }
    );
    assert.equal(mycoSess.getSnapshot().availableMoves[0].priority, -0.1, 'Mycelium Might Status move must expose delayed priority -0.1');
    assert.equal(mycoSess.getSnapshot().availableMoves[1].priority, 0, 'Mycelium Might Special move stays priority 0');

    // Neutralizing Gas suppresses Prankster dynamic priority!
    const gasFoe = createRogueMon({ speciesId: 'weezinggalar', level: 50, customMoves: ['splash'] });
    gasFoe.ability = 'Neutralizing Gas';
    const gasSess = new RogueBattleSession(
      [prankMon],
      [gasFoe],
      { kind: 'TRAINER', enemyName: '化学气体', levelCap: 50, battleSeed: 'PRIO-UI-6' }
    );
    assert.equal(gasSess.getSnapshot().availableMoves[0].priority, 0, 'Neutralizing Gas must suppress Prankster dynamic priority');

    // 2. AI allows Prankster foeSide Spikes vs Dark-type Umbreon (even with disableSimProbe!), while blocking Thunder Wave!
    const eKlefki = createRogueMon({ speciesId: 'klefki', level: 50, customMoves: ['thunderwave', 'spikes', 'splash'] });
    eKlefki.ability = 'Prankster';
    const darkVsPrank = new RogueBattleSession(
      [
        createRogueMon({ speciesId: 'umbreon', level: 50, customMoves: ['splash'] }),
        createRogueMon({ speciesId: 'blissey', level: 50, customMoves: ['splash'] }),
      ],
      [eKlefki],
      { kind: 'TRAINER', enemyName: '恶系撒菱', levelCap: 50, difficulty: 'BRUTAL', battleSeed: 'PRIO-AI-1' }
    );
    const prankPick = chooseEnemyAction(getBattle(darkVsPrank), 'TRAINER', {
      difficulty: 'BRUTAL',
      disableSimProbe: true,
      rng: () => 0.1,
    });
    assert.equal(prankPick, 'move 2', `Prankster AI vs Dark-type must pick foeSide Spikes (move 2), not blocked Thunder Wave, got ${prankPick}`);

    // 3. AI recognizes Mycelium Might Spore piercing Magic Bounce Hatterene (even with disableSimProbe!)
    const pHatt = createRogueMon({ speciesId: 'hatterene', level: 50, customMoves: ['splash'] });
    pHatt.ability = 'Magic Bounce';
    const eToed = createRogueMon({ speciesId: 'toedscruel', level: 50, customMoves: ['spore', 'tackle'] });
    eToed.ability = 'Mycelium Might';
    const mycoAiSess = new RogueBattleSession(
      [pHatt],
      [eToed],
      { kind: 'TRAINER', enemyName: '菌丝破魔镜', levelCap: 50, difficulty: 'BRUTAL', battleSeed: 'PRIO-AI-2' }
    );
    const mycoPick = chooseEnemyAction(getBattle(mycoAiSess), 'TRAINER', {
      difficulty: 'BRUTAL',
      disableSimProbe: true,
      rng: () => 0.1,
    });
    assert.equal(mycoPick, 'move 1', `Mycelium Might AI must know Spore pierces Magic Bounce and pick move 1, got ${mycoPick}`);

    // 4. Queenly Majesty log has correct blocker/attacker subject & Psychic Terrain emits Chinese block log!
    const pKlefki = createRogueMon({ speciesId: 'klefki', level: 50, customMoves: ['thunderwave'] });
    pKlefki.ability = 'Prankster';
    const eTsar = createRogueMon({ speciesId: 'tsareena', level: 50, customMoves: ['tackle'] });
    eTsar.ability = 'Queenly Majesty';
    const qmSess = new RogueBattleSession([pKlefki], [eTsar], {
      kind: 'TRAINER',
      enemyName: '女王威严日志',
      levelCap: 50,
      battleSeed: 'PRIO-LOG-1',
    });
    const qmSnap = qmSess.submitAction({ type: 'move', moveSlot: 1 });
    assert.ok(
      qmSnap.logs.some((l) => l.text.includes('凭借特性【女王的威严】挡下了') && l.text.includes('钥圈儿')),
      `Queenly Majesty log must identify blocker & attacker accurately, got: ${qmSnap.logs.map((l) => l.text).join(' | ')}`
    );

    const eInd = createRogueMon({ speciesId: 'indeedee', level: 50, customMoves: ['tackle'] });
    eInd.ability = 'Psychic Surge';
    const ptSess = new RogueBattleSession(
      [createRogueMon({ speciesId: 'pikachu', level: 50, customMoves: ['quickattack'] })],
      [eInd],
      { kind: 'TRAINER', enemyName: '精神场地日志', levelCap: 50, battleSeed: 'PRIO-LOG-2' }
    );
    const ptSnap = ptSess.submitAction({ type: 'move', moveSlot: 1 });
    assert.ok(
      ptSnap.logs.some((l) => l.text.includes('精神场地') && l.text.includes('挡下了先制招式')),
      `Psychic Terrain priority block must emit Chinese log, got: ${ptSnap.logs.map((l) => l.text).join(' | ')}`
    );
  });

  test('Leaderboard & Hall of Fame snapshot integrity: freezes embark/clear appearance across card/cosmetic changes and preserves partyShinyFlags', () => {
    const store = new ProfileStore(':memory:');
    try {
      const profile = store.createGuest('竹兰试炼手');
      profile.equippedCardId = 'cynthia';
      profile.equippedTitleId = 'title_brutal_overlord';
      profile.equippedFrameId = 'brutal_obsidian';
      profile.equippedBadgeIds = ['badge_brutal'];
      store.saveProfile(profile);

      const shinyGarchomp = createRogueMon({ speciesId: 'garchomp', level: 100 });
      shinyGarchomp.shiny = true;
      const runSnapshot = {
        id: 'run_snap_1',
        profileId: profile.id,
        seed: 'SNAP-SEED-1',
        status: 'VICTORY',
        stage: 13,
        badges: 14,
        levelCap: 100,
        difficulty: 'BRUTAL',
        battleFormat: 'SINGLES',
        campaignId: 'standard',
        activeCharms: [],
        activeCurses: [],
        equippedCardId: 'cynthia',
        equippedTitleId: 'title_brutal_overlord',
        equippedFrameId: 'brutal_obsidian',
        equippedBadgeIds: ['badge_brutal'],
        money: 0,
        party: [shinyGarchomp],
        bag: createInitialRunBag(),
        nodes: [],
        currentNodeId: null,
        completedNodeIds: [],
        stats: {
          battlesWon: 25,
          monsCaught: 6,
          shinyCaught: 1,
          legendsCaught: 0,
          faintedCount: 0,
          partnerFainted: false,
          roomsCleared: 14,
          reststopMoneySpent: 0,
        },
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      } as RunState;

      // Player swaps card & cosmetics on profile BEFORE settlement / mid-run
      profile.equippedCardId = 'red';
      profile.equippedTitleId = null;
      profile.equippedFrameId = 'classic_mint';
      profile.equippedBadgeIds = [];
      store.saveProfile(profile);

      const hofInput = buildHallOfFameChampionInput(runSnapshot, profile, 18000, new Date().toISOString());
      assert.equal(hofInput.equippedCardId, 'cynthia', 'HoF snapshot must use run.equippedCardId, not mutated profile.equippedCardId');
      assert.equal(hofInput.equippedTitleId, 'title_brutal_overlord');
      assert.equal(hofInput.equippedFrameId, 'brutal_obsidian');
      assert.deepEqual(hofInput.equippedBadgeIds, ['badge_brutal']);

      const hof = store.recordHallOfFameChampion(hofInput);
      store.addLeaderboardEntry({
        profileId: profile.id,
        nickname: profile.nickname,
        equippedCardId: hofInput.equippedCardId,
        equippedTitleId: hofInput.equippedTitleId,
        equippedFrameId: hofInput.equippedFrameId,
        equippedBadgeIds: hofInput.equippedBadgeIds,
        campaignId: 'standard',
        difficulty: 'BRUTAL',
        battleFormat: 'SINGLES',
        seed: runSnapshot.seed,
        victory: true,
        badges: 14,
        battlesWon: 25,
        monsCaught: 6,
        score: 18000,
        partySpeciesIds: ['garchomp'],
        partyShinyFlags: [true],
        finishedAt: hofInput.clearedAt,
      });

      // Later player renames AND changes card/cosmetics again
      profile.nickname = '竹兰本尊';
      profile.equippedCardId = 'may';
      profile.equippedFrameId = 'classic_mint';
      store.saveProfile(profile);
      store.syncProfileIdentityToHallOfFame(profile);

      const lbEntry = store.getLeaderboard(undefined, 'BRUTAL')[0]!;
      assert.equal(lbEntry.nickname, '竹兰本尊', 'Nickname rename updates displayed player name');
      assert.equal(lbEntry.equippedCardId, 'cynthia', 'Leaderboard card snapshot must remain frozen');
      assert.equal(lbEntry.equippedTitleId, 'title_brutal_overlord', 'Leaderboard title snapshot must remain frozen');
      assert.equal(lbEntry.equippedFrameId, 'brutal_obsidian', 'Leaderboard frame snapshot must remain frozen');
      assert.deepEqual(lbEntry.equippedBadgeIds, ['badge_brutal'], 'Leaderboard badges snapshot must remain frozen');
      assert.deepEqual(lbEntry.partyShinyFlags, [true], 'Leaderboard must persist partyShinyFlags');

      const hofRow = store.getHallOfFameChampionById(hof.id)!;
      assert.equal(hofRow.nickname, '竹兰本尊');
      assert.equal(hofRow.equippedCardId, 'cynthia', 'HoF card snapshot must remain frozen');
    } finally {
      store.close();
    }
  });

  test('4-Bucket Free PC Box model: 810 regular / 210 unique / 120 exotic / 210 legend & safe duplicate cleanup protections', () => {
    assert.equal(getPcBoxBucketCapacity('regular'), 810);
    assert.equal(getPcBoxBucketCapacity('unique'), 210);
    assert.equal(getPcBoxBucketCapacity('exotic'), 120);
    assert.equal(getPcBoxBucketCapacity('legend'), 210);

    const mkPcMon = (
      uid: string,
      speciesId: string,
      ivVal: number,
      extra: Partial<NonNullable<import('../packages/shared/src/index.js').PlayerProfile['safariMons']>[number]> = {}
    ) => ({
      uid,
      speciesId,
      dexNum: 280,
      name: speciesId,
      nature: 'Timid',
      ability: 'Trace',
      ivs: { hp: ivVal, atk: ivVal, def: ivVal, spa: ivVal, spd: ivVal, spe: ivVal },
      shiny: false,
      pokeball: 'poke-ball' as const,
      isLegendary: false,
      caughtAt: new Date().toISOString(),
      ...extra,
    });

    const mons = [
      mkPcMon('ralts_starter', 'ralts', 12), // Protected: active starter
      mkPcMon('ralts_best', 'ralts', 30), // Protected: highest IV non-shiny ralts
      mkPcMon('ralts_item', 'ralts', 15, { item: 'Leftovers' }), // Protected: holds item
      mkPcMon('ralts_moves', 'ralts', 14, { customMoveIds: ['moonblast'] }), // Protected: cultivated moves
      mkPcMon('ralts_shiny', 'ralts', 10, { shiny: true }), // Protected: shiny
      mkPcMon('ralts_dup_low', 'ralts', 18), // Removable duplicate regular (+150)
      mkPcMon('ralts_dup_lowest', 'ralts', 8), // Removable duplicate regular (+150)
      mkPcMon('ralts_unique_1', 'ralts', 10, {
        isUniqueVariant: true,
        uniqueMeta: { rarity: 'RARE', exoticAbility: 'Huge Power', exoticMoveIds: ['extremespeed'] },
      }), // Protected: dynamic unique
      mkPcMon('ralts_unique_2', 'ralts', 11, {
        isUniqueVariant: true,
        uniqueMeta: { rarity: 'RARE', exoticAbility: 'Adaptability', exoticMoveIds: ['dragondance'] },
      }), // Protected: dynamic unique
      mkPcMon('gengar_exotic_1', 'gengar', 25, {
        isUniqueVariant: true,
        uniqueMeta: { rarity: 'EXOTIC', exoticTemplateId: 'exotic_gengar', exoticAbility: 'Levitate', exoticMoveIds: ['shadowball'] },
      }), // Protected: exotic (multi-copy)
      mkPcMon('gengar_exotic_2', 'gengar', 22, {
        isUniqueVariant: true,
        uniqueMeta: { rarity: 'EXOTIC', exoticTemplateId: 'exotic_gengar', exoticAbility: 'Levitate', exoticMoveIds: ['shadowball'] },
      }), // Protected: second copy of same exotic template
      mkPcMon('mewtwo_hi', 'mewtwo', 28, { isLegendary: true }), // Protected: highest IV mewtwo (legend bucket)
      mkPcMon('mewtwo_dup', 'mewtwo', 20, { isLegendary: true }), // Removable duplicate legendary (+300)
    ];

    assert.equal(classifyPcBoxBucket(mons[0]), 'regular');
    assert.equal(classifyPcBoxBucket(mons[7]), 'unique');
    assert.equal(classifyPcBoxBucket(mons[9]), 'exotic');
    assert.equal(classifyPcBoxBucket(mons[11]), 'legend');

    const counts = getPcBoxBucketCounts(mons);
    assert.deepEqual(counts, { regular: 7, unique: 2, exotic: 2, legend: 2 });

    const plan = planPcDuplicateCleanup({
      safariMons: mons,
      preferredStarterUid: 'ralts_starter',
      preferredStarterSpeciesId: 'ralts',
    });
    assert.equal(plan.removeCount, 3, 'Must remove only the 3 unprotected lower-IV regular/legendary duplicates');
    assert.deepEqual(new Set(plan.removeUids), new Set(['ralts_dup_low', 'ralts_dup_lowest', 'mewtwo_dup']));
    assert.equal(plan.refundMoney, 150 + 150 + 300, 'Stipend must award 150 per regular + 300 per legendary duplicate');
  });

  test('Wally Plan B: live party BST warning (Azelf 580), Mega/battle-form effective BST checks & Eviolite passive', () => {
    // 1. Effective combat BST must catch Mega Stones & battle-only forms > 450 while keeping bare low-BST legal
    assert.equal(getEffectiveSpeciesBst('quagsire'), 430);
    assert.equal(getEffectiveSpeciesBst('pachirisu'), 405);
    assert.equal(getEffectiveSpeciesBst('azelf'), 580);
    assert.equal(getEffectiveSpeciesBst('mawile'), 380);
    assert.equal(getEffectiveSpeciesBst('mawile', 'Mawilite'), 480);
    assert.equal(getEffectiveSpeciesBst('medicham', 'Medichamite'), 510);
    assert.equal(getEffectiveSpeciesBst('sableye', 'Sablenite'), 480);
    assert.equal(getEffectiveSpeciesBst('beedrill', 'Beedrillite'), 495);
    assert.equal(getEffectiveSpeciesBst('audino', 'Audinite'), 545);
    assert.equal(getEffectiveSpeciesBst('wishiwashi', '', 'Schooling'), 620);
    assert.equal(getEffectiveSpeciesBst('wishiwashi', '', 'Adaptability'), 175);
    assert.equal(getEffectiveSpeciesBst('terapagos'), 700);
    assert.equal(getEffectiveSpeciesBst('chansey', 'Eviolite'), 450);

    // 2. Live party check: catching Azelf (580) before an NPC battle must warn immediately instead of falsely showing intact
    const quag = createRogueMon({ speciesId: 'quagsire', level: 37 });
    const pachi = createRogueMon({ speciesId: 'pachirisu', level: 37 });
    const azelf = createRogueMon({ speciesId: 'azelf', level: 37, shiny: true });
    const wallyRun: any = {
      id: 'wally-live-test',
      profileId: 'p1',
      status: 'ACTIVE',
      difficulty: 'BRUTAL',
      campaignId: 'standard',
      battleFormat: 'SINGLES',
      equippedCardId: 'wally',
      pokedexVariant: 'gen4',
      stage: 3,
      badges: 2,
      levelCap: 37,
      softLevelCap: 37,
      levelOffset: 0,
      money: 5000,
      party: [quag, pachi, azelf],
      bag: { balls: {}, heals: {} },
      nodes: [],
      currentNodeId: null,
      completedNodeIds: [],
      stats: { battlesWon: 6, monsCaught: 3, shinyCaught: 1, legendsCaught: 1, faintedCount: 0, maxMonBstUsed: 430 },
      startedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const warnStatus = evaluateCardLeaderboardContract(wallyRun);
    assert.equal(warnStatus.intact, false, 'Party carrying Azelf (580) must immediately warn before NPC battle');
    assert.ok(warnStatus.statusZh.includes('580'), `Warning must show Azelf BST 580, got: ${warnStatus.statusZh}`);

    // Releasing Azelf before NPC battle restores trial intact with max 430
    wallyRun.party = [quag, pachi];
    const restored = evaluateCardLeaderboardContract(wallyRun);
    assert.equal(restored.intact, true);
    assert.equal(restored.bonusPct, 0.45);
    assert.ok(restored.statusZh.includes('430'));

    // 3. Equipping Mawilite on Mawile must trigger live warning via getEffectiveBst resolver
    const megaMawile = createRogueMon({ speciesId: 'mawile', level: 37, item: 'Mawilite' });
    wallyRun.party = [quag, megaMawile];
    const megaWarn = evaluateCardLeaderboardContract(wallyRun, {
      getEffectiveBst: (m) => getEffectiveSpeciesBst(m.speciesId, m.item, m.ability),
    });
    assert.equal(megaWarn.intact, false, 'Mawile holding Mawilite (480) must trigger Wally BST warning');
    assert.ok(megaWarn.statusZh.includes('480'));
  });

  test('Settlement reward breakdown matches calculatePostRunHubRewards for 24 rooms / 25 wins / 4 badges & multipliers', () => {
    const sampleRun: any = {
      id: 'settle-sample',
      profileId: 'p1',
      status: 'DEFEAT',
      difficulty: 'EASY',
      campaignId: 'standard',
      battleFormat: 'SINGLES',
      equippedCardId: 'brendan',
      pokedexVariant: 'modern',
      stage: 5,
      badges: 4,
      levelCap: 55,
      softLevelCap: 55,
      levelOffset: 0,
      money: 1000,
      party: [createRogueMon({ speciesId: 'pikachu', level: 50 })],
      bag: { balls: {}, heals: {} },
      nodes: [],
      currentNodeId: null,
      completedNodeIds: ['n1', 'n2', 'n3', 'n4'],
      stats: { roomsCleared: 24, battlesWon: 25, monsCaught: 4, shinyCaught: 0, legendsCaught: 0, faintedCount: 2 },
      startedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const settled = calculatePostRunHubRewards(sampleRun, false, 12345);
    assert.equal(settled.roomsCleared, 24);
    assert.equal(settled.battlesWon, 25);
    assert.equal(settled.difficultyRate, 200);
    assert.equal(settled.hubMoneyAwarded, 6200, '25 * 200 + 4 * 300 must equal 6200');
    assert.equal(settled.buildingSuppliesAwarded, 4);

    const breakdown = explainPostRunHubRewards(settled, sampleRun.equippedCardId, sampleRun.party);
    assert.equal(breakdown.effectiveSteps, 25);
    assert.equal(breakdown.usedBattlesWon, true);
    assert.equal(breakdown.baseMoney, 6200);
    assert.equal(breakdown.finalMoney, 6200);
    assert.ok(breakdown.moneyFormulaZh.includes('25 胜 × ₽200 + 4 徽章 × ₽300 = ₽6,200'), breakdown.moneyFormulaZh);
    assert.equal(breakdown.moneySteps.length, 0);
    assert.equal(breakdown.baseSupplies, 4);

    // AVERAGE (+250/step) + Enemy Gimmicks (+30%) + Cynthia multi-type bonus + rounding must match exact awarded values
    const bonusRun: any = {
      ...sampleRun,
      difficulty: 'AVERAGE',
      equippedCardId: 'cynthia',
      enemyGimmicksEnabled: true,
      enabledGimmicks: ['mega'],
      party: [
        createRogueMon({ speciesId: 'garchomp', level: 50 }),
        createRogueMon({ speciesId: 'milotic', level: 50 }),
        createRogueMon({ speciesId: 'lucario', level: 50 }),
      ],
    };
    const bonusSettled = calculatePostRunHubRewards(bonusRun, false, 15000);
    const bonusBreakdown = explainPostRunHubRewards(bonusSettled, bonusRun.equippedCardId, bonusRun.party);
    assert.equal(bonusSettled.difficultyRate, 250);
    assert.equal(bonusBreakdown.baseMoney, 25 * 250 + 4 * 300);
    assert.equal(bonusBreakdown.moneySteps.length, 2);
    assert.equal(bonusBreakdown.moneySteps[bonusBreakdown.moneySteps.length - 1].result, bonusSettled.hubMoneyAwarded);
    assert.equal(bonusBreakdown.suppliesSteps.length, 1);
    assert.equal(bonusBreakdown.suppliesSteps[0].result, bonusSettled.buildingSuppliesAwarded);
  });
});

describe('Trainer RANK comprehensive mastery calculation', () => {
  test('returns RANK 1 rookie for null or fresh guest profile', () => {
    const emptyRank = calculateTrainerRank(null);
    assert.equal(emptyRank.rank, 1);
    assert.equal(emptyRank.isMaxRank, false);
    assert.equal(emptyRank.totalExp, 0);
    assert.equal(emptyRank.tier.id, 'rookie');
    assert.equal(emptyRank.pillars.length, 5);
  });

  test('aggregates all 5 pillars transparently and enforces Hall of Fame anti-farming cap', () => {
    const baseProfile: any = {
      id: 'p-rank-1',
      nickname: '小智',
      completedQuests: ['first_adventure', 'champion', 'invalid_legacy_id'],
      safariSpeciesIds: ['pikachu', 'bulbasaur', 'charmander', 'squirtle'],
      shinySafariSpeciesIds: ['pikachu'],
      masteredSpeciesIds: ['pikachu'],
      collectedExoticIds: ['exotic_1'],
      collectedShinyExoticIds: [],
      townDistricts: ['lab', 'hub_mart', 'safari_gate', 'berry_field', 'bakery'],
      hubUpgrades: ['town_move_tutor', 'town_daycare_exp'],
      hallOfFameCount: 20,
      clearedGenerations: ['gen1', 'gen3'],
      clearedCampaignIds: ['standard', 'monotype_fire'],
      clearedDifficulties: ['AVERAGE', 'BRUTAL'],
      clearedFormats: ['SINGLES', 'DOUBLES'],
      unlockedCardIds: ['brendan', 'may', 'red', 'cynthia'],
      victoryLapBestStreakByDifficulty: { AVERAGE: 8, BRUTAL: 5 },
      totalBattlesWon: 250,
    };

    const info20 = calculateTrainerRank(baseProfile);
    const pillarSum = info20.pillars.reduce((s, p) => s + p.exp, 0);
    assert.equal(info20.totalExp, pillarSum);
    assert.ok(info20.rank > 10 && info20.rank < TRAINER_RANK_MAX, `expected mid-high rank, got ${info20.rank}`);
    assert.ok(info20.progressPct >= 0 && info20.progressPct < 100);

    // Anti-farming cap: HoF 100 must yield identical conquest EXP to HoF 20
    const info100 = calculateTrainerRank({ ...baseProfile, hallOfFameCount: 100 });
    const conquest20 = info20.pillars.find((p) => p.id === 'conquest');
    const conquest100 = info100.pillars.find((p) => p.id === 'conquest');
    assert.equal(conquest100?.exp, conquest20?.exp);
    assert.equal(info100.totalExp, info20.totalExp);
    assert.equal(info100.rank, info20.rank);
    assert.ok(conquest100?.summaryZh.includes('(计20)'));
  });

  test('caps completionist profile cleanly at RANK 99 legend tier', () => {
    assert.equal(TRAINER_RANK_MAX, 99);
    const maxedProfile: any = {
      id: 'p-rank-max',
      nickname: '传奇训练家',
      completedQuests: ACHIEVEMENTS_CATALOG.map((a) => a.id),
      safariSpeciesIds: Array.from({ length: 900 }, (_, i) => `sp_${i}`),
      shinySafariSpeciesIds: Array.from({ length: 120 }, (_, i) => `sp_${i}`),
      masteredSpeciesIds: Array.from({ length: 200 }, (_, i) => `sp_${i}`),
      collectedExoticIds: Array.from({ length: 24 }, (_, i) => `ex_${i}`),
      collectedShinyExoticIds: Array.from({ length: 12 }, (_, i) => `ex_${i}`),
      townDistricts: TOWN_DISTRICTS_CATALOG.map((d) => d.id),
      hubUpgrades: HUB_UPGRADES_CATALOG.map((u) => u.id),
      hallOfFameCount: 25,
      clearedGenerations: ORTHODOX_GENERATION_IDS,
      clearedCampaignIds: ['standard', 'c1', 'c2', 'c3', 'c4', 'c5'],
      clearedDifficulties: ['EASY', 'AVERAGE', 'BRUTAL'],
      clearedFormats: ['SINGLES', 'DOUBLES'],
      unlockedCardIds: CHARACTER_CARDS.map((c) => c.id),
      victoryLapBestStreakByDifficulty: { AVERAGE: 30, BRUTAL: 30 },
      totalBattlesWon: 2000,
    };

    const maxed = calculateTrainerRank(maxedProfile);
    assert.equal(maxed.rank, 99);
    assert.equal(maxed.isMaxRank, true);
    assert.equal(maxed.progressPct, 100);
    assert.equal(maxed.tier.id, 'legend');
  });
});

describe('Gameshow Single-Theme Redesign (silhouette / cry / stat / ability)', () => {
  test('generates 3 escalating deduplicated rounds with anonymous opt_N IDs and zero answer leaks', () => {
    const themes = ['silhouette', 'cry', 'stat', 'ability'] as const;
    for (const theme of themes) {
      const suite = generateGameshowQuizSuite(`GS-THEME-${theme}-1`, 'POKEDEX_VARIANT_ROGUE_MODERN', 3, theme);
      assert.equal(suite.length, 3);
      assert.equal(suite[0].options.length, 3, `${theme} round 0 should have 3 options`);
      assert.equal(suite[1].options.length, 4, `${theme} round 1 should have 4 options`);
      assert.equal(suite[2].options.length, 4, `${theme} round 2 should have 4 options`);

      const seenSpecies = new Set<string>();
      for (const r of suite) {
        assert.ok(/^opt_\d+$/.test(r.correctOptionId), `correctOptionId must be anonymous opt_N, got ${r.correctOptionId}`);
        for (const opt of r.options) {
          assert.ok(/^opt_\d+$/.test(opt.id), `option id must be anonymous opt_N, got ${opt.id}`);
          assert.ok(!opt.id.includes(opt.speciesId), `option id must not leak speciesId ${opt.speciesId}`);
          assert.equal(seenSpecies.has(opt.speciesId), false, `${theme} duplicate species ${opt.speciesId}`);
          seenSpecies.add(opt.speciesId);
        }
        assert.equal(r.details.filter((d) => d.isCorrect).length, 1);
        if (theme === 'silhouette' || theme === 'cry') {
          assert.equal(r.desc, '', `${theme} round must have empty filler-free desc`);
          assert.ok(r.promptSpeciesId, `${theme} round must have promptSpeciesId`);
        }
        if (theme === 'ability') {
          assert.ok(r.promptAbilityNameZh && r.desc.startsWith('特性 · '), `ability round must have concise prompt`);
          const matchingCount = r.details.filter((d) =>
            d.statText.split(' / ').includes(r.promptAbilityNameZh!)
          ).length;
          assert.equal(matchingCount, 1, `ability round must have exactly 1 owner of ${r.promptAbilityNameZh}`);
        }
      }

      if (theme === 'stat') {
        const distinctModes = new Set(suite.map((r) => r.mode));
        assert.equal(distinctModes.size, 3, 'stat theme must pick 3 distinct stat dimensions');
      }
    }
  });

  test('rolls varied tiered Gameshow prize bundles deterministically and applies grants cleanly (including healing items in flask mode)', () => {
    const sampleRun: any = {
      stage: 3,
      money: 1000,
      healingFlaskEnabled: true,
      bag: { balls: {}, heals: {}, heldItems: {}, evoItems: {}, tms: {}, trs: {} },
    };

    const t1Pools = new Set<string>();
    const t2Pools = new Set<string>();
    const t3Pools = new Set<string>();
    for (let i = 0; i < 40; i++) {
      const b1 = rollGameshowPrizeTier(sampleRun, `GS-PRIZE-${i}`, 1);
      const b2 = rollGameshowPrizeTier(sampleRun, `GS-PRIZE-${i}`, 2);
      const b3 = rollGameshowPrizeTier(sampleRun, `GS-PRIZE-${i}`, 3);
      assert.ok(b1.money < b2.money && b2.money < b3.money);
      assert.ok(b1.grants.length > 0 && b2.grants.length > 0 && b3.grants.length > 0);
      assert.ok(b1.summaryZh.startsWith(`₽${b1.money}`));
      t1Pools.add(b1.poolKey);
      t2Pools.add(b2.poolKey);
      t3Pools.add(b3.poolKey);
    }
    assert.ok(t1Pools.size >= 4, `Expected all 4 tier-1 prize pools across 40 seeds, got ${t1Pools.size}`);
    assert.ok(t1Pools.has('t1_heals'), 'Tier-1 healing bundle must remain available in flask mode');
    assert.ok(t2Pools.size >= 5, `Expected all 5 tier-2 prize pools across 40 seeds, got ${t2Pools.size}`);
    assert.ok(t3Pools.size >= 4, `Expected all 4 tier-3 prize pools across 40 seeds, got ${t3Pools.size}`);

    // Applying a rolled tier-3 bundle mutates run.money and bag accurately
    const targetBundle = rollGameshowPrizeTier(sampleRun, 'GS-PRIZE-APPLY-1', 3);
    const moneyBefore = sampleRun.money;
    applyGameshowPrizeToRun(sampleRun, targetBundle);
    assert.equal(sampleRun.money, moneyBefore + targetBundle.money);
    for (const g of targetBundle.grants) {
      if (g.kind === 'ball') assert.ok((sampleRun.bag.balls[g.id] ?? 0) >= g.count);
      if (g.kind === 'heal') assert.ok((sampleRun.bag.heals[g.id] ?? 0) >= g.count);
      if (g.kind === 'held') assert.ok((sampleRun.bag.heldItems[g.id] ?? 0) >= g.count);
      if (g.kind === 'evo') assert.ok((sampleRun.bag.evoItems[g.id] ?? 0) >= g.count);
      if (g.kind === 'tm') assert.ok((sampleRun.bag.tms[g.moveId] ?? 0) >= 1);
      if (g.kind === 'tr') assert.ok((sampleRun.bag.trs[g.moveId] ?? 0) >= g.count);
    }
  });
});

describe('Pokémon Champions Mega & Ability Full Sync Regression', () => {
  const adapterRequire = createRequire(new URL('../packages/battle-adapter/package.json', import.meta.url));
  const { Dex } = adapterRequire('@pkmn/dex') as typeof import('@pkmn/dex');
  const { Dex: SimDex } = adapterRequire('@pkmn/sim') as typeof import('@pkmn/sim');

  test('MEGA_STONES_CATALOG covers all 92 non-CAP Mega Stones and supports multi-stone & alt-form lookups', () => {
    const dexMegaStones = [...Dex.items.all()].filter(
      (it) => it.megaStone && !it.isNonstandard?.includes('CAP') && it.name !== 'Crucibellite'
    );
    const catalogIds = new Set(MEGA_STONES_CATALOG.map((m) => m.id));
    const missing = dexMegaStones.filter((it) => !catalogIds.has(it.id)).map((it) => it.id);
    assert.deepEqual(missing, [], `Missing non-CAP Mega Stones in catalog: ${missing.join(', ')}`);

    // 5 newly added Champions Mega Stones have Chinese labels & mastery unlocks
    for (const id of ['absolitez', 'garchompitez', 'lucarionitez', 'meowsticite', 'tatsugirinite']) {
      const zh = getHeldItemZh(id);
      assert.ok(zh.includes('进化石'), `${id} should translate to Chinese Mega Stone name, got ${zh}`);
    }

    // Multi-stone species return all valid Mega Stones
    assert.deepEqual(getMegaStonesForSpecies('lucario').map((s) => s.id).sort(), ['lucarionite', 'lucarionitez']);
    assert.deepEqual(getMegaStonesForSpecies('absol').map((s) => s.id).sort(), ['absolite', 'absolitez']);
    assert.deepEqual(getMegaStonesForSpecies('garchomp').map((s) => s.id).sort(), ['garchompite', 'garchompitez']);
    assert.deepEqual(getMegaStonesForSpecies('raichu').map((s) => s.id).sort(), ['raichunitex', 'raichunitey']);
    assert.equal(getMegaStoneForSpecies('lucario', () => 0.99)?.id, 'lucarionitez');

    // Alt-base forms map to their shared Mega Stone; ordinary Floette does NOT get Floettite
    assert.equal(getMegaStoneForSpecies('meowsticf')?.id, 'meowsticite');
    assert.equal(getMegaStoneForSpecies('tatsugiridroopy')?.id, 'tatsugirinite');
    assert.equal(getMegaStoneForSpecies('tatsugiristretchy')?.id, 'tatsugirinite');
    assert.equal(getMegaStoneForSpecies('magearnaoriginal')?.id, 'magearnite');
    assert.equal(getMegaStoneForSpecies('floetteeternal')?.id, 'floettite');
    assert.equal(getMegaStoneForSpecies('floette'), undefined);

    // Hall of Fame mastery unlocks cover all alt-base forms & Z stones
    assert.ok(getMasteryUnlockItemsForSpecies('lucario').includes('lucarionitez'));
    assert.ok(getMasteryUnlockItemsForSpecies('meowsticf').includes('meowsticite'));
    assert.ok(getMasteryUnlockItemsForSpecies('tatsugiristretchy').includes('tatsugirinite'));
    assert.ok(getMasteryUnlockItemsForSpecies('magearnaoriginal').includes('magearnite'));
    assert.ok(getMasteryUnlockItemsForSpecies('floetteeternal').includes('floettite'));
  });

  test('Chinese localization, cries, and sprites resolve accurately for new Champions Megas & abilities', () => {
    // 6 previously missing Champions Mega names + Eternal Floette / Original Magearna / Tatsugiri Mega
    const expectedNames: Record<string, string> = {
      absolmegaz: '超级阿勃梭鲁Z',
      garchompmegaz: '超级烈咬陆鲨Z',
      lucariomegaz: '超级路卡利欧Z',
      meowsticmmega: '超级超能妙喵♂',
      meowsticfmega: '超级超能妙喵♀',
      magearnaoriginal: '玛机雅娜·500年前',
      magearnaoriginalmega: '超级玛机雅娜·500年前',
      tatsugiricurlymega: '超级米立龙·上弓',
      tatsugiridroopymega: '超级米立龙·下垂',
      tatsugiristretchymega: '超级米立龙·平挺',
      floetteeternal: '永恒花叶蒂',
    };
    for (const [id, zh] of Object.entries(expectedNames)) {
      assert.equal(getSpeciesZh(id), zh, `getSpeciesZh(${id}) mismatch`);
    }
    assert.equal(getBattleSpeciesZh('lucariomegaz', undefined, { hideMegaPrefix: true }), '路卡利欧Z');

    // Cry slugs fall back cleanly to playable base cries
    assert.equal(resolvePokemonCrySlug('lucariomegaz'), 'lucario');
    assert.equal(resolvePokemonCrySlug('meowsticfmega'), 'meowstic');
    assert.equal(resolvePokemonCrySlug('tatsugiridroopymega'), 'tatsugiri');
    assert.equal(resolvePokemonCrySlug('magearnaoriginalmega'), 'magearna');

    // Updated Chinese ability descriptions match live @pkmn/sim mechanics
    assert.ok(getAbilityDescZh('auraguard').includes('接触类招式') && getAbilityDescZh('auraguard').includes('减半'));
    assert.ok(getAbilityDescZh('specialorder').includes('特攻'));
    assert.ok(getAbilityDescZh('piercingdrill').includes('接触类招式') && getAbilityDescZh('piercingdrill').includes('1/4'));

    // Sprite slug normalization for Z-Megas and multi-base Megas
    assert.equal(normalizeShowdownSpriteId('absolmegaz'), 'absol-megaz');
    assert.equal(normalizeShowdownSpriteId('garchompmegaz'), 'garchomp-megaz');
    assert.equal(normalizeShowdownSpriteId('lucariomegaz'), 'lucario-megaz');
    assert.equal(normalizeShowdownSpriteId('meowsticmmega'), 'meowstic-mmega');
    assert.equal(normalizeShowdownSpriteId('meowsticfmega'), 'meowstic-fmega');
    assert.equal(normalizeShowdownSpriteId('tatsugiricurlymega'), 'tatsugiri-curlymega');
    assert.equal(normalizeShowdownSpriteId('tatsugiridroopymega'), 'tatsugiri-droopymega');
    assert.equal(normalizeShowdownSpriteId('tatsugiristretchymega'), 'tatsugiri-stretchymega');
    assert.equal(normalizeShowdownSpriteId('magearnaoriginalmega'), 'magearna-originalmega');
    assert.equal(normalizeShowdownSpriteId('floetteeternal'), 'floette-eternal');

    // Animated Showdown fallback appears before non-Mega PokéAPI base sprite fallback
    const raichuXUrls = getPokemonSpriteUrls({ speciesId: 'raichumegax', dexNum: 26 });
    const aniIdx = raichuXUrls.findIndex((u) => u.includes('/sprites/ani/raichu-megax.gif'));
    const pokeApiIdx = raichuXUrls.findIndex((u) => u.includes('/sprites/pokemon/26.png'));
    assert.ok(aniIdx >= 0 && pokeApiIdx > aniIdx, `Expected ani fallback before PokéAPI base sprite: ${raichuXUrls.join(', ')}`);

    // Multi-word Mega Stone item slugs resolve to hyphenated PokeAPI URLs
    assert.ok(getItemSpriteUrl('absolitez').endsWith('/absolite-z.png'));
    assert.ok(getItemSpriteUrl('garchompitez').endsWith('/garchompite-z.png'));
    assert.ok(getItemSpriteUrl('lucarionitez').endsWith('/lucarionite-z.png'));
    assert.ok(getItemSpriteUrl('raichunitex').endsWith('/raichunite-x.png'));
    assert.ok(getItemSpriteUrl('charizarditex').endsWith('/charizardite-x.png'));
  });

  test('isMegaSpecies and live RogueBattleSession correctly flag all 9 Champions Megas whose sim.isMega is undefined', () => {
    const nineMissingSimFlag = [
      'absolmegaz',
      'garchompmegaz',
      'lucariomegaz',
      'meowsticmmega',
      'meowsticfmega',
      'magearnaoriginalmega',
      'tatsugiricurlymega',
      'tatsugiridroopymega',
      'tatsugiristretchymega',
    ];
    for (const id of nineMissingSimFlag) {
      assert.equal(isMegaSpecies(Dex.species.get(id)), true, `Dex ${id} must be Mega`);
      assert.equal(isMegaSpecies(SimDex.species.get(id)), true, `Sim ${id} must be Mega`);
      assert.equal(isSimBattleSpecies(id), false, `Mega form ${id} must never enter wild/base species pool`);
    }
    assert.equal(isMegaSpecies(Dex.species.get('yanmega')), false);
    assert.equal(isMegaSpecies(Dex.species.get('groudonprimal')), false);

    // Live Mega Evolution tests verify HUD `isMega === true`, gimmick exclusion, and no duplicate forme-change log
    const liveCases: Array<[string, string, string]> = [
      ['lucario', 'Lucarionite Z', 'lucariomegaz'],
      ['meowsticf', 'Meowsticite', 'meowsticfmega'],
      ['tatsugiridroopy', 'Tatsugirinite', 'tatsugiridroopymega'],
      ['magearnaoriginal', 'Magearnite', 'magearnaoriginalmega'],
    ];
    for (const [baseId, stone, expectedMegaId] of liveCases) {
      const p1 = [createRogueMon({ uid: 'p1', speciesId: baseId, level: 80, item: stone, customMoves: ['Tackle', 'Protect'], fixedIv: 31 })];
      const p2 = [createRogueMon({ uid: 'p2', speciesId: 'blissey', level: 80, customMoves: ['Splash'], fixedIv: 31 })];
      const sess = new RogueBattleSession(p1, p2, {
        kind: 'TRAINER',
        enemyName: 'Tester',
        levelCap: 80,
        difficulty: 'AVERAGE',
        enabledGimmicks: ['mega', 'dynamax', 'tera'],
        battleSeed: `champ-mega-${baseId}`,
      });
      const snap0 = sess.getSnapshot();
      assert.equal(snap0.gimmickState?.canMega, true, `${baseId} + ${stone} must allow Mega`);
      const snap1 = sess.submitAction({ type: 'move', moveSlot: 1, gimmick: 'mega' });
      assert.equal(snap1.playerActive?.speciesId, expectedMegaId);
      assert.equal(snap1.playerActive?.isMega, true, `${expectedMegaId} must set snapshot.isMega=true`);
      assert.equal(snap1.gimmickState?.canDynamax, false);
      assert.equal(snap1.gimmickState?.canTera, false);
      const dupFormLog = snap1.logs.find((l) => l.text.includes('切换为了'));
      assert.equal(dupFormLog, undefined, `${expectedMegaId} must not emit duplicate detailschange log: ${dupFormLog?.text}`);
    }
  });

  test('getEffectiveSpeciesBst handles alt-base Mega forms and Zygarde 2-stage Power Construct gating', () => {
    assert.equal(getEffectiveSpeciesBst('meowstic', 'Meowsticite'), 566);
    assert.equal(getEffectiveSpeciesBst('meowsticf', 'Meowsticite'), 566);
    assert.equal(getEffectiveSpeciesBst('tatsugiri', 'Tatsugirinite'), 575);
    assert.equal(getEffectiveSpeciesBst('tatsugiridroopy', 'Tatsugirinite'), 575);
    assert.equal(getEffectiveSpeciesBst('tatsugiristretchy', 'Tatsugirinite'), 575);
    assert.equal(getEffectiveSpeciesBst('magearna', 'Magearnite'), 700);
    assert.equal(getEffectiveSpeciesBst('magearnaoriginal', 'Magearnite'), 700);
    assert.equal(getEffectiveSpeciesBst('floette', 'Floettite'), 371);
    assert.equal(getEffectiveSpeciesBst('floetteeternal', 'Floettite'), 651);
    assert.equal(getEffectiveSpeciesBst('zygarde', 'Zygardite', 'Aura Break'), 600);
    assert.equal(getEffectiveSpeciesBst('zygarde', '', 'Power Construct'), 708);
    assert.equal(getEffectiveSpeciesBst('zygarde', 'Zygardite', 'Power Construct'), 778);
    assert.equal(getEffectiveSpeciesBst('zygarde10', 'Zygardite', 'Aura Break'), 486);
    assert.equal(getEffectiveSpeciesBst('zygarde10', 'Zygardite', 'Power Construct'), 778);
  });

  test('AI damage, immunity, hazard, and status evaluators model all 8 new Pokémon Champions abilities', () => {
    const makeSess = (
      p1Opts: { speciesId: string; ability?: string; item?: string; moves: string[] },
      p2Opts: { speciesId: string; ability?: string; item?: string; moves: string[] }
    ) => {
      const m1 = createRogueMon({ uid: 'p1', speciesId: p1Opts.speciesId, level: 80, ability: p1Opts.ability, item: p1Opts.item, customMoves: p1Opts.moves, fixedIv: 31 });
      const m2 = createRogueMon({ uid: 'p2', speciesId: p2Opts.speciesId, level: 80, ability: p2Opts.ability, item: p2Opts.item, customMoves: p2Opts.moves, fixedIv: 31 });
      const sess = new RogueBattleSession([m1], [m2], {
        kind: 'TRAINER',
        enemyName: 'AI Tester',
        levelCap: 80,
        difficulty: 'BRUTAL',
        enabledGimmicks: ['mega'],
        battleSeed: `ai-champ-${p1Opts.speciesId}-${p2Opts.speciesId}`,
      });
      const battle = (sess as unknown as { battle: any }).battle;
      return { sess, battle, p1: battle.p1.active[0], p2: battle.p2.active[0] };
    };

    // 1. Eelevate: Ground immunity & Spikes immunity (bypassed by Mold Breaker / Thousand Arrows)
    {
      const { battle, p1, p2 } = makeSess(
        { speciesId: 'eelektross', item: 'Eelektrossite', moves: ['Thunderbolt'] },
        { speciesId: 'garchomp', moves: ['Earthquake', 'Thousand Arrows'] }
      );
      p1.ability = 'eelevate';
      assert.equal(computeEffectiveTypeMultiplier('earthquake', 'Ground', p2, p1, false, battle), 0);
      assert.equal(computeEffectiveTypeMultiplier('thousandarrows', 'Ground', p2, p1, false, battle), 2);
      p2.ability = 'moldbreaker';
      assert.equal(computeEffectiveTypeMultiplier('earthquake', 'Ground', p2, p1, false, battle), 2);
      battle.p1.sideConditions.spikes = { layers: 3 };
      assert.equal(estimateSwitchHazardCost(p1, battle).hpLossFrac, 0);
    }

    // 2. Dragonize: Normal moves convert to Dragon 1.2x and hit Ghost types
    {
      const { battle, p1, p2 } = makeSess(
        { speciesId: 'feraligatr', moves: ['Body Slam', 'Weather Ball'] },
        { speciesId: 'gengar', moves: ['Shadow Ball'] }
      );
      p1.ability = 'dragonize';
      const resolved = resolveEffectiveMoveType('bodyslam', 'Normal', p1, battle);
      assert.equal(resolved.moveType, 'Dragon');
      assert.equal(resolved.ateBoost, true);
      assert.equal(computeEffectiveTypeMultiplier('bodyslam', 'Normal', p1, p2, false, battle), 1);
      // Weather Ball is exempt from -ate conversion
      assert.equal(resolveEffectiveMoveType('weatherball', 'Normal', p1, battle).ateBoost, false);
    }

    // 3. Fire Mane: 1.5x Fire offensive stat in damage estimation
    {
      const { battle, p1, p2 } = makeSess(
        { speciesId: 'pyroar', moves: ['Flamethrower'] },
        { speciesId: 'snorlax', moves: ['Body Slam'] }
      );
      p1.ability = 'unnerve';
      const baseDmg = estimateExpectedDamage(Dex.moves.get('flamethrower'), p1, p2, undefined, battle).damage;
      p1.ability = 'firemane';
      const fireManeDmg = estimateExpectedDamage(Dex.moves.get('flamethrower'), p1, p2, undefined, battle).damage;
      assert.ok(Math.abs(fireManeDmg / baseDmg - 1.5) < 0.05, `Expected ~1.5x Fire Mane boost, got ${fireManeDmg / baseDmg}`);
    }

    // 4. Aura Guard: 0.5x contact move damage, bypassed by Mold Breaker
    {
      const { battle, p1, p2 } = makeSess(
        { speciesId: 'lucario', moves: ['Aura Sphere'] },
        { speciesId: 'garchomp', moves: ['Dragon Claw', 'Earth Power'] }
      );
      p1.ability = 'steadfast';
      const baseContact = estimateExpectedDamage(Dex.moves.get('dragonclaw'), p2, p1, undefined, battle).damage;
      p1.ability = 'auraguard';
      const guardedContact = estimateExpectedDamage(Dex.moves.get('dragonclaw'), p2, p1, undefined, battle).damage;
      assert.ok(Math.abs(guardedContact / baseContact - 0.5) < 0.05, `Expected ~0.5x Aura Guard reduction, got ${guardedContact / baseContact}`);
      p2.ability = 'moldbreaker';
      const brokenContact = estimateExpectedDamage(Dex.moves.get('dragonclaw'), p2, p1, undefined, battle).damage;
      assert.ok(Math.abs(brokenContact / baseContact - 1.0) < 0.05, 'Mold Breaker should bypass Aura Guard');
    }

    // 5. Mega Sol: virtual Sun on Weather Ball, Fire/Water damage, and Synthesis under Rain
    {
      const { battle, p1, p2 } = makeSess(
        { speciesId: 'meganium', moves: ['Weather Ball', 'Flamethrower', 'Synthesis'] },
        { speciesId: 'snorlax', moves: ['Splash'] }
      );
      const statusCtx = { isDoubles: false, trapped: false, justSwitchedIn: false };
      battle.field.weather = 'raindance';
      p1.ability = 'overgrow';
      const rainFireDmg = estimateExpectedDamage(Dex.moves.get('flamethrower'), p1, p2, undefined, battle).damage;
      p1.hp = Math.floor(p1.maxhp * 0.4);
      const rainSynthScore = scoreStatusMove(battle, Dex.moves.get('synthesis'), p1, p2, statusCtx);

      p1.ability = 'megasol';
      assert.equal(resolveEffectiveMoveType('weatherball', 'Normal', p1, battle).moveType, 'Fire');
      const megaSolFireDmg = estimateExpectedDamage(Dex.moves.get('flamethrower'), p1, p2, undefined, battle).damage;
      const megaSolSynthScore = scoreStatusMove(battle, Dex.moves.get('synthesis'), p1, p2, statusCtx);
      assert.ok(megaSolFireDmg > rainFireDmg * 2.5, `Mega Sol Fire should beat Rain penalty (${megaSolFireDmg} vs ${rainFireDmg})`);
      assert.ok(megaSolSynthScore > rainSynthScore * 1.5, `Mega Sol Synthesis should beat Rain penalty (${megaSolSynthScore} vs ${rainSynthScore})`);
    }

    // 6. Piercing Drill: AI discounts Protect against Piercing Drill opponents
    {
      const { battle, p1, p2 } = makeSess(
        { speciesId: 'excadrill', moves: ['Iron Head'] },
        { speciesId: 'blissey', moves: ['Protect', 'Soft-Boiled'] }
      );
      const statusCtx = { isDoubles: false, trapped: false, justSwitchedIn: false };
      p1.ability = 'sandrush';
      const normalProtect = scoreStatusMove(battle, Dex.moves.get('protect'), p2, p1, statusCtx);
      p1.ability = 'piercingdrill';
      const piercedProtect = scoreStatusMove(battle, Dex.moves.get('protect'), p2, p1, statusCtx);
      assert.ok(piercedProtect < normalProtect, `Protect should be discounted vs Piercing Drill (${piercedProtect} vs ${normalProtect})`);
    }

    // 7. Special Order: switch-in bench matchup rewards +1 SpA special attackers
    {
      const { battle, p1, p2 } = makeSess(
        { speciesId: 'tatsugiri', moves: ['Surf', 'Dragon Pulse'] },
        { speciesId: 'snorlax', moves: ['Body Slam'] }
      );
      p1.ability = 'commander';
      const baseSwitch = scoreBenchMatchupMulti(p1, [p2], battle, true);
      p1.ability = 'specialorder';
      const specialOrderSwitch = scoreBenchMatchupMulti(p1, [p2], battle, true);
      assert.ok(specialOrderSwitch > baseSwitch, `Special Order should boost switch-in score (${specialOrderSwitch} vs ${baseSwitch})`);
    }

    // 8. Spicy Spray: live Mega Scovillain burns attacking opponent on damaging hit
    {
      const m1 = createRogueMon({ uid: 'p1', speciesId: 'scovillain', level: 80, item: 'Scovillainite', customMoves: ['Flamethrower', 'Protect'], fixedIv: 31 });
      const m2 = createRogueMon({ uid: 'p2', speciesId: 'snorlax', level: 80, customMoves: ['Tackle'], fixedIv: 31 });
      const sess = new RogueBattleSession([m1], [m2], {
        kind: 'TRAINER',
        enemyName: 'Spicy Tester',
        levelCap: 80,
        difficulty: 'AVERAGE',
        enabledGimmicks: ['mega'],
        battleSeed: 'ai-champ-spicyspray-live',
      });
      const snap1 = sess.submitAction({ type: 'move', moveSlot: 1, gimmick: 'mega' });
      assert.equal(snap1.playerActive?.speciesId, 'scovillainmega');
      assert.equal(snap1.playerActive?.isMega, true);
      assert.equal(snap1.enemyActive?.status, 'brn');
    }
  });
});

describe('Four Gimmick Systems End-to-End Closed-Loop Regression', () => {
  test('Primal Reversion is gated by Mega pedestal, triggers automatically without spending Mega charge, and preserves held orbs', () => {
    // 1. Disabled Mega pedestal -> Groudon + Red Orb MUST NOT Primal Revert, and Red Orb is preserved post-battle
    {
      const groudon = createRogueMon({
        uid: 'primal_g_off',
        speciesId: 'groudon',
        level: 80,
        item: 'Red Orb',
        customMoves: ['Earthquake', 'Protect'],
        fixedIv: 31,
      });
      const enemy = createRogueMon({
        uid: 'primal_e_off',
        speciesId: 'kyogre',
        level: 80,
        item: 'Blue Orb',
        customMoves: ['Splash'],
        fixedIv: 31,
      });
      const sess = new RogueBattleSession([groudon], [enemy], {
        kind: 'TRAINER',
        enemyName: 'Primal Gate Off',
        levelCap: 80,
        difficulty: 'AVERAGE',
        enabledGimmicks: [],
        enemyGimmicksEnabled: false,
        battleSeed: 'primal-gate-off',
      });
      const snap = sess.getSnapshot();
      assert.equal(snap.playerActive?.speciesId, 'groudon', 'Groudon must stay base form when mega pedestal is off');
      assert.equal(snap.enemyActive?.speciesId, 'kyogre', 'Enemy Kyogre must stay base form when enemy gimmicks are off');
      assert.notEqual(snap.weather, 'desolateland');
      assert.notEqual(snap.weather, 'primordialsea');
      const synced = sess.exportSyncedPartyWithItemRestore().party;
      assert.equal(synced[0]?.item, 'Red Orb', 'Held Red Orb must remain intact after battle when stripped from battle set');
    }

    // 2. Enabled Mega pedestal + depleted Mega charge -> Primal Reversion STILL triggers automatically
    {
      const groudon = createRogueMon({
        uid: 'primal_g_depleted',
        speciesId: 'groudon',
        level: 80,
        item: 'Red Orb',
        customMoves: ['Earthquake'],
        fixedIv: 31,
      });
      const enemy = createRogueMon({
        uid: 'primal_e_depleted',
        speciesId: 'snorlax',
        level: 80,
        customMoves: ['Splash'],
        fixedIv: 31,
      });
      const sess = new RogueBattleSession([groudon], [enemy], {
        kind: 'TRAINER',
        enemyName: 'Primal Depleted Charge',
        levelCap: 80,
        difficulty: 'AVERAGE',
        enabledGimmicks: ['mega'],
        gimmickCharges: { mega: false, zmove: false, dynamax: false, tera: false },
        battleSeed: 'primal-depleted-charge',
      });
      const snap = sess.getSnapshot();
      assert.equal(snap.playerActive?.speciesId, 'groudonprimal', 'Primal Reversion must trigger even when Mega charge is false');
      assert.equal(snap.weather, 'desolateland');
    }

    // 3. Enabled Mega pedestal + full Mega charge -> Primal Reversion does NOT consume Mega charge
    {
      const groudon = createRogueMon({
        uid: 'primal_g_keep',
        speciesId: 'groudon',
        level: 80,
        item: 'Red Orb',
        customMoves: ['Earthquake'],
        fixedIv: 31,
      });
      const charizard = createRogueMon({
        uid: 'primal_zard_keep',
        speciesId: 'charizard',
        level: 80,
        item: 'Charizardite X',
        customMoves: ['Flamethrower'],
        fixedIv: 31,
      });
      const enemy = createRogueMon({
        uid: 'primal_e_keep',
        speciesId: 'kyogre',
        level: 80,
        item: 'Blue Orb',
        customMoves: ['Splash'],
        fixedIv: 31,
      });
      const sess = new RogueBattleSession([groudon, charizard], [enemy], {
        kind: 'TRAINER',
        isKeyBattle: true,
        enemyName: 'Primal Keep Charge',
        levelCap: 80,
        difficulty: 'AVERAGE',
        enabledGimmicks: ['mega'],
        enemyGimmicksEnabled: true,
        gimmickCharges: { mega: true, zmove: false, dynamax: false, tera: false },
        battleSeed: 'primal-keep-charge',
      });
      const snap = sess.getSnapshot();
      assert.equal(snap.playerActive?.speciesId, 'groudonprimal');
      assert.equal(snap.enemyActive?.speciesId, 'kyogreprimal', 'Enemy Kyogre must Primal Revert when enemyGimmicksEnabled + mega');
      assert.equal(snap.gimmickState?.charges?.mega, true, 'Primal Reversion must NOT consume gimmickCharges.mega');
    }
  });

  test('Ultra Necrozma in Z-only run can Ultra Burst on Turn 1 and still unleash 1 signature Z-Move on Turn 2', () => {
    const necrozma = createRogueMon({
      uid: 'ultra_necro_zonly',
      speciesId: 'necrozmaduskmane',
      level: 80,
      item: 'Ultranecrozium Z',
      customMoves: ['Photon Geyser', 'Protect'],
      fixedIv: 31,
    });
    const tank = createRogueMon({
      uid: 'ultra_tank',
      speciesId: 'blissey',
      level: 100,
      customMoves: ['Soft-Boiled', 'Splash'],
      fixedIv: 31,
    });
    const sess = new RogueBattleSession([necrozma], [tank], {
      kind: 'TRAINER',
      enemyName: 'Ultra Burst Tester',
      levelCap: 80,
      difficulty: 'AVERAGE',
      enabledGimmicks: ['zmove'],
      gimmickCharges: { mega: false, zmove: true, dynamax: false, tera: false },
      battleSeed: 'ultra-burst-zonly-combo',
    });

    const snap0 = sess.getSnapshot();
    assert.equal(snap0.gimmickState?.canMega, true, 'Ultra Burst must be offered when Z-Move charge is available');
    assert.equal(snap0.gimmickState?.isUltraBurst, true, 'isUltraBurst must be true for Ultranecrozium Z');
    assert.equal(snap0.gimmickState?.canZMove, false, 'Signature Z-Move requires Ultra Burst first');
    assert.equal(snap0.gimmickState?.charges?.zmove, true);

    // Turn 1: Trigger Ultra Burst (using Protect so Blissey stays alive for Turn 2)
    const snap1 = sess.submitAction({ type: 'move', moveSlot: 2, gimmick: 'mega' });
    assert.equal(snap1.playerActive?.speciesId, 'necrozmaultra', 'Must transform into Ultra Necrozma');
    assert.equal(snap1.gimmickState?.charges?.zmove, false, 'Ultra Burst in Z-only run consumes zmove charge');
    assert.equal(snap1.gimmickState?.canZMove, true, 'Ultra Necrozma must retain 1 signature Z-Move after Z-funded Ultra Burst');
    assert.ok(snap1.gimmickState?.zMoveNames?.[0], 'Photon Geyser slot must expose signature Z-Move');

    // Turn 2: Fire signature Z-Move (Light That Burns the Sky)
    const snap2 = sess.submitAction({ type: 'move', moveSlot: 1, gimmick: 'zmove' });
    assert.ok(
      snap2.logs.some((l) => l.text.includes('焚天灭世炽光爆') || l.text.includes('Light That Burns the Sky')),
      'Battle log should record Light That Burns the Sky'
    );
    assert.equal(snap2.gimmickState?.canZMove, false, 'Signature Z-Move bonus must be consumed after firing once');
    assert.equal(snap2.gimmickState?.charges?.zmove, false);
  });

  test('GBA Achievement -> Hub Mart rare_mastery unlock loop (Type Z-Crystals, Tera Shards, Stellar Shard, Max Mushrooms)', () => {
    const profile: any = {
      id: 'guest_gimmick_loop',
      nickname: 'GimmickTester',
      money: 100000,
      buildingSupplies: 50,
      hallOfFameCount: 1,
      hubUpgrades: ['town_marts_held', 'hub_marts_stock'],
      completedQuests: [],
      claimedQuests: [],
      unlockedShopItems: [],
      masteredSpeciesIds: [],
      unlockedTitleIds: [],
      unlockedFrameIds: ['classic_mint'],
      unlockedBadgeIds: [],
      unlockedCardIds: ['brendan', 'may'],
      hubBag: createEmptyHubBag(),
    };

    // 1. Before unlocking achievements: none of Type Z, Tera Shards, Stellar Shard, or Max Mushrooms are for sale
    const lockedMart = buildHubMartCatalog(profile);
    assert.ok(!lockedMart.some((e) => e.itemKey === 'firiumz'), 'Firium Z must require fire_master unlock');
    assert.ok(!lockedMart.some((e) => e.itemKey === 'terashard_fire'), 'Fire Tera Shard must require fire_master unlock');
    assert.ok(!lockedMart.some((e) => e.itemKey === 'terashard_stellar'), 'Stellar Tera Shard must require Terapagos HoF mastery');
    assert.ok(!lockedMart.some((e) => e.itemKey === 'max_mushrooms'), 'Max Mushrooms must require gimmick_dynamax_clear');

    // 2. gimmick_dynamax_clear achievement evaluates properly
    const dynamaxQuest = ACHIEVEMENTS_CATALOG.find((q) => q.id === 'gimmick_dynamax_clear');
    assert.ok(dynamaxQuest, 'gimmick_dynamax_clear must exist in ACHIEVEMENTS_CATALOG');
    const dummyRun: RunState = {
      id: 'run_dmax',
      profileId: profile.id,
      seed: 'DMAX',
      status: 'ACTIVE',
      stage: 13,
      badges: 14,
      levelCap: 100,
      difficulty: 'AVERAGE',
      battleFormat: 'SINGLES',
      pokedexVariant: 'POKEDEX_VARIANT_ROGUE_MODERN',
      campaignId: 'standard',
      activeCharms: [],
      activeCurses: [],
      enabledGimmicks: ['mega'],
      enemyGimmicksEnabled: false,
      healingFlaskEnabled: false,
      money: 2000,
      party: [createRogueMon({ speciesId: 'charizard', level: 100 })],
      bag: createInitialRunBag(),
      nodes: [],
      currentNodeId: null,
      completedNodeIds: [],
      stats: { battlesWon: 30, monsCaught: 5, shinyCaught: 0, legendsCaught: 0, faintedCount: 0 },
      startedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    assert.equal(evaluateQuestUnlocks([dynamaxQuest], new Set(), 'ENTER_HALL_OF_FAME', dummyRun).length, 0);
    assert.equal(
      evaluateQuestUnlocks([dynamaxQuest], new Set(), 'ENTER_HALL_OF_FAME', {
        ...dummyRun,
        enabledGimmicks: ['dynamax'],
      }).length,
      1
    );

    // 3. Granting fire_master + gimmick_dynamax_clear rewards populates unlockedShopItems
    const fireReward = grantAchievementRewardsToProfile(profile, 'fire_master');
    assert.deepEqual(fireReward.shopItemIds, ['firiumz', 'terashard_fire']);
    const dmaxReward = grantAchievementRewardsToProfile(profile, 'gimmick_dynamax_clear');
    assert.deepEqual(dmaxReward.shopItemIds, ['max_mushrooms']);

    // 4. Terapagos Hall of Fame mastery completes mastery_terapagos; claiming it unlocks terashard_stellar
    const terapagosMastery = getMasteryUnlockItemsForSpecies('terapagos');
    assert.ok(terapagosMastery.includes('terashard_stellar'), 'Terapagos HoF must unlock terashard_stellar');
    profile.masteredSpeciesIds = ['terapagos'];
    profile.completedQuests = ['fire_master', 'gimmick_dynamax_clear'];
    profile.claimedQuests = [];
    profile.unlockedShopItems = [];
    syncClaimedAchievementCosmetics(profile);
    assert.ok(profile.completedQuests.includes('mastery_terapagos'), 'Mastered Terapagos must backfill mastery_terapagos');
    assert.ok(!profile.unlockedShopItems.includes('terashard_stellar'), 'Unclaimed mastery_terapagos must wait for claim');
    profile.claimedQuests.push('mastery_terapagos');
    const terapagosReward = grantAchievementRewardsToProfile(profile, 'mastery_terapagos');
    assert.deepEqual(terapagosReward.shopItemIds, ['terashard_stellar']);
    profile.unlockedShopItems = []; // Wipe to verify retroactive syncClaimedAchievementCosmetics for claimed mastery
    syncClaimedAchievementCosmetics(profile);
    assert.ok(profile.unlockedShopItems.includes('firiumz'));
    assert.ok(profile.unlockedShopItems.includes('terashard_fire'));
    assert.ok(profile.unlockedShopItems.includes('max_mushrooms'));
    assert.ok(profile.unlockedShopItems.includes('terashard_stellar'));

    // 5. Hub Mart rare_mastery now sells all 4 unlocked gimmick items
    const unlockedMart = buildHubMartCatalog(profile);
    assert.ok(unlockedMart.some((e) => e.id === 'hub_rare_firiumz' && e.category === 'held_item'));
    assert.ok(unlockedMart.some((e) => e.id === 'hub_rare_terashard_fire' && e.category === 'evo_item'));
    assert.ok(unlockedMart.some((e) => e.id === 'hub_rare_terashard_stellar' && e.category === 'evo_item'));
    assert.ok(unlockedMart.some((e) => e.id === 'hub_rare_max_mushrooms' && e.category === 'evo_item'));

    // 6. Hub Bag snapshot carries evoItems (Tera Shards & Max Mushrooms) into Run Bag while blocking gimmick-charge
    profile.hubBag.evoItems = { terashard_fire: 2, max_mushrooms: 1 };
    profile.hubBag.heals = { 'gimmick-charge': 3 } as any;
    const runBag = createRunBagFromHubSnapshot(profile.hubBag, false);
    assert.equal(runBag.evoItems?.terashard_fire, 2);
    assert.equal(runBag.evoItems?.max_mushrooms, 1);
    assert.equal(runBag.heals['gimmick-charge'], 0, 'gimmick-charge must never copy from Hub Bag');
  });

  test('Floettite lineage, gimmick item helpers, Tera pedestal copy, and Save Security sanitization', () => {
    // 1. Floettite only matches Eternal Flower Floette (not ordinary Flabebe/Floette)
    const floettite = MEGA_STONES_CATALOG.find((m) => m.id === 'floettite');
    assert.ok(floettite);
    assert.deepEqual(floettite.lineageIds, ['floetteeternal']);
    assert.ok(!getMasteryUnlockItemsForSpecies('floette').includes('floettite'));
    assert.ok(!getMasteryUnlockItemsForSpecies('flabebe').includes('floettite'));
    assert.ok(getMasteryUnlockItemsForSpecies('floetteeternal').includes('floettite'));

    // 2. Held-item gimmick requirement & consumable metadata helpers
    assert.equal(getGimmickRequirementForHeldItem('Charizardite X'), 'mega');
    assert.equal(getGimmickRequirementForHeldItem('Red Orb'), 'mega');
    assert.equal(getGimmickRequirementForHeldItem('Blue Orb'), 'mega');
    assert.equal(getGimmickRequirementForHeldItem('Firium Z'), 'zmove');
    assert.equal(getGimmickRequirementForHeldItem('Ultranecrozium Z'), 'zmove');
    assert.equal(getGimmickRequirementForHeldItem('Leftovers'), null);

    const fireShardMeta = getGimmickConsumableMeta('terashard_fire');
    assert.equal(fireShardMeta?.kind, 'tera_shard');
    assert.equal(fireShardMeta?.teraType, 'Fire');
    assert.equal(getGimmickConsumableMeta('terashard_stellar')?.teraType, 'Stellar');
    assert.equal(getGimmickConsumableMeta('max_mushrooms')?.kind, 'max_mushrooms');
    assert.equal(getGimmickConsumableMeta('fire-stone'), undefined);

    // 3. Frontier Tera Pedestal description matches actual charge rule (no false "每战自动充能")
    const teraPedestal = FRONTIER_PEDESTALS_CATALOG.find((p) => p.id === 'tera');
    assert.ok(teraPedestal);
    assert.ok(!teraPedestal.descZh.includes('每战自动充能'), 'Tera pedestal copy must not claim automatic per-battle recharge');

    // 4. Save security: unsigned import gates rare evoItems behind unlockedShopItems and sanitizes SafariMon teraType/gigantamax
    const unsignedLocked = sanitizeImportedProfile(
      {
        id: 'guest_sec_gimmick',
        unlockedShopItems: [],
        hubBag: {
          ...createEmptyHubBag(),
          evoItems: { terashard_fire: 5, max_mushrooms: 3, 'fire-stone': 2 },
        },
        safariMons: [
          { uid: 's1', speciesId: 'charizard', teraType: 'Water', gigantamax: true },
          { uid: 's2', speciesId: 'terapagos', teraType: 'Fire', gigantamax: true },
          { uid: 's3', speciesId: 'ogerpon', teraType: 'Dragon' },
          { uid: 's4', speciesId: 'treecko', teraType: 'NotAType', gigantamax: true },
        ],
      },
      { signed: false, safeProfileId: 'guest_sec_gimmick' }
    );
    assert.equal(unsignedLocked.hubBag?.evoItems?.terashard_fire, undefined, 'Locked Tera Shard must be stripped on unsigned import');
    assert.equal(unsignedLocked.hubBag?.evoItems?.max_mushrooms, undefined, 'Locked Max Mushrooms must be stripped on unsigned import');
    assert.equal(unsignedLocked.hubBag?.evoItems?.['fire-stone'], 2, 'Normal evolution stone must remain');

    const sChar = unsignedLocked.safariMons?.find((m) => m.speciesId === 'charizard');
    assert.equal(sChar?.teraType, 'Water');
    assert.equal(sChar?.gigantamax, true);

    const sTera = unsignedLocked.safariMons?.find((m) => m.speciesId === 'terapagos');
    assert.equal(sTera?.teraType, undefined, 'Terapagos custom teraType must be stripped');
    assert.equal(sTera?.gigantamax, undefined, 'Terapagos cannot Gigantamax');

    const sOger = unsignedLocked.safariMons?.find((m) => m.speciesId === 'ogerpon');
    assert.equal(sOger?.teraType, undefined, 'Ogerpon custom teraType must be stripped');

    const sTree = unsignedLocked.safariMons?.find((m) => m.speciesId === 'treecko');
    assert.equal(sTree?.teraType, undefined, 'Invalid teraType must be stripped');
    assert.equal(sTree?.gigantamax, undefined, 'Non-GMax species gigantamax flag must be stripped');

    const unsignedUnlocked = sanitizeImportedProfile(
      {
        id: 'guest_sec_gimmick_ok',
        unlockedShopItems: ['terashard_fire', 'max_mushrooms'],
        hubBag: {
          ...createEmptyHubBag(),
          evoItems: { terashard_fire: 4, max_mushrooms: 2 },
        },
      },
      { signed: false, safeProfileId: 'guest_sec_gimmick_ok' }
    );
    assert.equal(unsignedUnlocked.hubBag?.evoItems?.terashard_fire, 4, 'Unlocked Tera Shard must survive sanitization');
    assert.equal(unsignedUnlocked.hubBag?.evoItems?.max_mushrooms, 2, 'Unlocked Max Mushrooms must survive sanitization');
  });

  test('Achievement triggers: Monotype forward-lineage guard + strict HoF check, underdog_bst effective BST, gimmick_all_clear & safari_legend_3 progress', () => {
    const flyingMaster = ACHIEVEMENTS_CATALOG.find((q) => q.id === 'flying_master')!;
    const underdogQuest = ACHIEVEMENTS_CATALOG.find((q) => q.id === 'underdog_bst')!;
    const enemyGimmickQuest = ACHIEVEMENTS_CATALOG.find((q) => q.id === 'gimmick_all_clear')!;
    assert.equal(enemyGimmickQuest.nameZh, '强敌机制通关');

    const makeRun = (party: ReturnType<typeof createRogueMon>[], extra: Partial<RunState> = {}): RunState => ({
      id: 'run_ach_audit',
      profileId: 'p_ach_audit',
      seed: 'ACH-AUDIT',
      status: 'ACTIVE',
      stage: 13,
      badges: 14,
      levelCap: 100,
      difficulty: 'AVERAGE',
      battleFormat: 'SINGLES',
      pokedexVariant: 'POKEDEX_VARIANT_ROGUE_MODERN',
      campaignId: 'standard',
      activeCharms: [],
      activeCurses: [],
      enabledGimmicks: [],
      enemyGimmicksEnabled: false,
      healingFlaskEnabled: false,
      money: 2000,
      party,
      bag: createInitialRunBag(),
      nodes: [],
      currentNodeId: null,
      completedNodeIds: [],
      stats: { battlesWon: 20, monsCaught: 3, shinyCaught: 0, legendsCaught: 0, faintedCount: 0 },
      startedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      ...extra,
    });

    const ctx = {
      isLegendarySpecies: isLegendaryOrMythicalSpecies,
      getSpeciesBst: (id: string, item?: string, ability?: string) => getEffectiveSpeciesBst(id, item, ability),
      getSpeciesLineageIds,
      getSpeciesForwardLineageTypes,
    };

    // 1. Charmander (Fire -> Charizard Fire/Flying) passes TRAINER_BATTLE_START guard for flying_master
    const charmander = createRogueMon({ speciesId: 'charmander', level: 15 });
    const run1 = makeRun([charmander]);
    evaluateQuestUnlocks([flyingMaster], new Set(), 'TRAINER_BATTLE_START', run1, ctx);
    assert.ok(!(run1.failedQuestIds ?? []).includes('flying_master'), 'Forward-lineage pre-evo Charmander must NOT fail flying_master guard');

    // 2. Unevolved Charmander at ENTER_HALL_OF_FAME must NOT unlock flying_master
    const hofUnevolved = evaluateQuestUnlocks([flyingMaster], new Set(), 'ENTER_HALL_OF_FAME', run1, ctx);
    assert.equal(hofUnevolved.length, 0, 'Unevolved Charmander must NOT pass strict HoF type requirement');

    // 3. Evolved Charizard at ENTER_HALL_OF_FAME DOES unlock flying_master
    const charizard = createRogueMon({ speciesId: 'charizard', level: 100 });
    run1.party = [charizard];
    const hofEvolved = evaluateQuestUnlocks([flyingMaster], new Set(), 'ENTER_HALL_OF_FAME', run1, ctx);
    assert.deepEqual(hofEvolved.map((n) => n.questId), ['flying_master']);

    // 4. Bulbasaur (never gains Flying) MUST fail flying_master at TRAINER_BATTLE_START, permanently blocking HoF unlock
    const bulbasaur = createRogueMon({ speciesId: 'bulbasaur', level: 15 });
    const run2 = makeRun([bulbasaur]);
    evaluateQuestUnlocks([flyingMaster], new Set(), 'TRAINER_BATTLE_START', run2, ctx);
    assert.ok((run2.failedQuestIds ?? []).includes('flying_master'), 'Non-Flying lineage Bulbasaur must fail flying_master guard');
    run2.party = [charizard];
    assert.equal(
      evaluateQuestUnlocks([flyingMaster], new Set(), 'ENTER_HALL_OF_FAME', run2, ctx).length,
      0,
      'Failed flying_master guard must remain blocked even after swapping party before HoF'
    );

    // 5. underdog_bst uses effective BST (rejects Mega Beedrill 495, Schooling Wishiwashi 620, Hero Palafin 650)
    const plainBeedrill = createRogueMon({ speciesId: 'beedrill', level: 100 });
    assert.equal(
      evaluateQuestUnlocks([underdogQuest], new Set(), 'ENTER_HALL_OF_FAME', makeRun([plainBeedrill]), ctx).length,
      1,
      'Plain Beedrill (BST 395) must pass underdog_bst'
    );
    const megaBeedrill = createRogueMon({ speciesId: 'beedrill', level: 100, item: 'Beedrillite' });
    assert.equal(
      evaluateQuestUnlocks([underdogQuest], new Set(), 'ENTER_HALL_OF_FAME', makeRun([megaBeedrill]), ctx).length,
      0,
      'Beedrill + Beedrillite (effective Mega BST 495) must fail underdog_bst'
    );
    const wishiwashi = createRogueMon({ speciesId: 'wishiwashi', level: 100 });
    wishiwashi.ability = 'Schooling';
    assert.equal(
      evaluateQuestUnlocks([underdogQuest], new Set(), 'ENTER_HALL_OF_FAME', makeRun([wishiwashi]), ctx).length,
      0,
      'Schooling Wishiwashi (effective BST 620) must fail underdog_bst'
    );
    const palafin = createRogueMon({ speciesId: 'palafin', level: 100 });
    palafin.ability = 'Zero to Hero';
    assert.equal(
      evaluateQuestUnlocks([underdogQuest], new Set(), 'ENTER_HALL_OF_FAME', makeRun([palafin]), ctx).length,
      0,
      'Zero to Hero Palafin (effective BST 650) must fail underdog_bst'
    );

    // 6. gimmick_all_clear unlocks with enemyGimmicksEnabled + >=1 player gimmick
    assert.equal(
      evaluateQuestUnlocks(
        [enemyGimmickQuest],
        new Set(),
        'ENTER_HALL_OF_FAME',
        makeRun([charizard], { enabledGimmicks: [], enemyGimmicksEnabled: true }),
        ctx
      ).length,
      0
    );
    assert.equal(
      evaluateQuestUnlocks(
        [enemyGimmickQuest],
        new Set(),
        'ENTER_HALL_OF_FAME',
        makeRun([charizard], { enabledGimmicks: ['mega'], enemyGimmicksEnabled: true }),
        ctx
      ).length,
      1
    );

    // 7. safari_legend_3 progress counts legacy safariMons lacking explicit isLegendary flag when ctx.isLegendarySpecies is provided
    const legacyProfile: any = {
      completedQuests: [],
      safariMons: [
        { uid: 'l1', speciesId: 'mewtwo' },
        { uid: 'l2', speciesId: 'rayquaza' },
        { uid: 'l3', speciesId: 'pikachu' },
      ],
    };
    const prog = getAchievementProgress('safari_legend_3', legacyProfile, null, {
      isLegendarySpecies: isLegendaryOrMythicalSpecies,
    });
    assert.equal(prog.current, 2);
    assert.equal(prog.target, 3);

    // 8. underdog_bst guards TRAINER_BATTLE_START (cannot bring Rotom-Wash 520 mid-run and switch back to base Rotom 440 before HoF)
    const rotomWash = createRogueMon({ speciesId: 'rotomwash', level: 80 });
    const rotomBase = createRogueMon({ speciesId: 'rotom', level: 80 });
    const runUnderdog = makeRun([rotomWash]);
    evaluateQuestUnlocks([underdogQuest], new Set(), 'TRAINER_BATTLE_START', runUnderdog, ctx);
    assert.ok((runUnderdog.failedQuestIds ?? []).includes('underdog_bst'), 'High-BST Rotom-Wash in trainer battle must fail underdog_bst guard');
    runUnderdog.party = [rotomBase];
    assert.equal(
      evaluateQuestUnlocks([underdogQuest], new Set(), 'ENTER_HALL_OF_FAME', runUnderdog, ctx).length,
      0,
      'Swapping back to base Rotom (440) before HoF must NOT bypass failed underdog_bst guard'
    );
  });

  test('Transformed Ditto leveling up mid-battle retains Ditto base HP and copied target combat stats', () => {
    const ditto = createRogueMon({
      uid: 'ditto_lvl_mid',
      speciesId: 'ditto',
      level: 50,
      customMoves: ['Transform'],
      fixedIv: 31,
    });
    ditto.ability = 'Imposter';
    const blissey = createRogueMon({
      uid: 'foe_blissey',
      speciesId: 'blissey',
      level: 80,
      customMoves: ['Tackle'],
      fixedIv: 31,
    });
    blissey.currentHp = 1;
    const snorlax = createRogueMon({
      uid: 'foe_snorlax',
      speciesId: 'snorlax',
      level: 80,
      customMoves: ['Splash'],
      fixedIv: 31,
    });

    const sess = new RogueBattleSession([ditto], [blissey, snorlax], {
      kind: 'TRAINER',
      enemyName: 'Ditto Level Tester',
      levelCap: 100,
      difficulty: 'AVERAGE',
      battleSeed: 'ditto-mid-levelup-hp',
    });

    const snap0 = sess.getSnapshot();
    const preMaxHp = snap0.playerActive!.maxHp;
    const preLvl = snap0.playerActive!.level;
    const preCopiedSpd = (sess as any).battle.p1.active[0].storedStats.spd;
    (sess as any).battle.p2.active[0].hp = 1;
    const snap1 = sess.submitAction({ type: 'move', moveSlot: 1 });
    assert.equal(snap1.outcome, 'ONGOING');
    assert.ok(snap1.playerActive!.level > preLvl, 'Ditto should level up mid-battle after KOing Lv.80 Blissey');
    const syncedDitto = sess.exportSyncedParty()[0]!;
    assert.equal(
      snap1.playerActive!.maxHp,
      syncedDitto.maxHp,
      `Transformed Ditto live maxHp (${snap1.playerActive!.maxHp}) must equal Ditto base maxHp (${syncedDitto.maxHp})`
    );
    assert.ok(
      snap1.playerActive!.maxHp >= preMaxHp && snap1.playerActive!.maxHp <= 250,
      `Transformed Ditto maxHp must stay within Ditto base-48 range, got ${snap1.playerActive!.maxHp}`
    );
    const postCopiedSpd = (sess as any).battle.p1.active[0].storedStats.spd;
    assert.equal(postCopiedSpd, preCopiedSpd, 'Transformed Ditto must keep copied target storedStats until switching out');
  });

  test('Level cap & sync alignment: zero 0-battle free leveling, Rare Candy bypass intact, Boss/Rival Aces strictly <= levelCap', () => {
    // 1. Fresh Stage 1 run (starter Lv.10, softLevelCap=12, levelCap=15): zero 0-battle free leveling
    const freshStarter = createRogueMon({ speciesId: 'marill', level: 10 });
    assert.equal(
      getProgressSyncTargetLevel({ levelCap: 15, softLevelCap: 12, party: [freshStarter] }),
      10,
      'Fresh Stage 1 starter at Lv.10 must NOT get a free sync up to softLevelCap=12 before fighting'
    );

    // 2. After winning battles (starter Lv.12, softLevelCap=15) & catching a Lv.7 wild mon: catch-up sync anchors to Lv.12
    const activeLead = createRogueMon({ speciesId: 'marill', level: 12 });
    const wildCatch = createRogueMon({ speciesId: 'zigzagoon', level: 7 });
    assert.equal(
      getProgressSyncTargetLevel({ levelCap: 15, softLevelCap: 15, party: [activeLead, wildCatch] }),
      12,
      'Newly caught Lv.7 wild mon must catch up to active lead Lv.12'
    );

    // 3. Rare Candy still freely exceeds softCap and hardCap (+1 level), and sync never copies Rare Candy over-cap
    const candiedLead = createRogueMon({ speciesId: 'marill', level: 15 });
    const candyRun = { levelCap: 15, softLevelCap: 15, party: [candiedLead, wildCatch], configLab: { overLevel: false } };
    const candyAllow = getRareCandyAllowance(candyRun, candiedLead.uid);
    assert.equal(candyAllow.allowed, true);
    applyRareCandyLevelUp(candiedLead, candyAllow.maxLevel);
    assert.equal(candiedLead.level, 16, 'Rare Candy must still exceed hard levelCap');
    assert.equal(
      getProgressSyncTargetLevel(candyRun),
      15,
      'Progress sync must stay strictly capped at softLevelCap/levelCap even when lead ate Rare Candy to Lv.16'
    );

    // 4. Boss & Rival Aces strictly <= stage levelCap even on BRUTAL (+2) + curse_wild_tough (+2)
    for (const [stage, cap] of [
      [0, 15],
      [3, 45],
      [7, 85],
      [11, 97],
      [12, 100],
    ] as const) {
      for (const [difficulty, diffBonus] of [
        ['EASY', -2],
        ['AVERAGE', 0],
        ['BRUTAL', 2],
        ['BRUTAL', 4],
      ] as const) {
        const boss = generateTrainerEncounter({
          seed: `boss-cap-s${stage}-${difficulty}-${diffBonus}`,
          stage,
          levelCap: cap,
          softLevelCap: cap,
          diffBonus,
          difficulty,
          roomType: 'BOSS',
          doubles: false,
        });
        for (const m of boss.enemyTeam) {
          assert.ok(
            m.level <= cap,
            `Boss mon ${m.speciesId} Lv.${m.level} exceeded stage ${stage} levelCap=${cap} (${difficulty}, diffBonus=${diffBonus})`
          );
        }
        const ace = boss.enemyTeam[boss.enemyTeam.length - 1]!;
        if (difficulty !== 'EASY') {
          assert.equal(ace.level, cap, `Boss Ace at stage ${stage} (${difficulty}) should equal levelCap=${cap}`);
        }
      }
    }

    const brutalRival = generateTrainerEncounter({
      seed: 'rival-cap-check-brutal',
      stage: 4,
      levelCap: 55,
      softLevelCap: 55,
      diffBonus: 4,
      difficulty: 'BRUTAL',
      roomType: 'RIVAL',
      doubles: false,
    });
    for (const m of brutalRival.enemyTeam) {
      assert.ok(m.level <= 55, `Brutal Rival mon Lv.${m.level} must not exceed levelCap=55`);
    }
  });
});

describe('Hub Leveling, Daycare EXP Share, Hub Evolution & Free Level-Up Recall', () => {
  test('1. calculatePostRunHubLevelGain anti-farm gate, solo/dual scaling, difficulty & Victory Lap + 3-tier Daycare helpers', () => {
    assert.equal(
      calculatePostRunHubLevelGain({ badges: 0, isVictory: false, difficulty: 'AVERAGE', embarkedPcMonCount: 1 }),
      0,
      '0 badges without victory must yield 0 Hub levels'
    );
    assert.equal(
      calculatePostRunHubLevelGain({ badges: 1, isVictory: false, difficulty: 'EASY', embarkedPcMonCount: 2 }),
      1,
      '1 badge EASY dual embark rounds to min +1'
    );
    assert.equal(
      calculatePostRunHubLevelGain({ badges: 4, isVictory: false, difficulty: 'AVERAGE', embarkedPcMonCount: 1 }),
      8
    );
    assert.equal(
      calculatePostRunHubLevelGain({ badges: 4, isVictory: false, difficulty: 'AVERAGE', embarkedPcMonCount: 2 }),
      4
    );
    assert.equal(
      calculatePostRunHubLevelGain({ badges: 8, isVictory: false, difficulty: 'BRUTAL', embarkedPcMonCount: 1 }),
      20
    );
    assert.equal(
      calculatePostRunHubLevelGain({ badges: 14, victoryLapStreak: 5, isVictory: true, difficulty: 'AVERAGE', embarkedPcMonCount: 1 }),
      38
    );

    assert.equal(getDaycareExpSlotCount([]), 0);
    assert.equal(getDaycareExpShareRatio([]), 0);
    assert.equal(getDaycareExpSlotCount(['town_daycare_exp']), 1);
    assert.equal(getDaycareExpShareRatio(['town_daycare_exp']), 0.25);
    assert.equal(getDaycareExpSlotCount(['town_daycare_exp', 'town_daycare_exp_plus']), 2);
    assert.equal(getDaycareExpShareRatio(['town_daycare_exp', 'town_daycare_exp_plus']), 0.5);
    assert.equal(getDaycareExpSlotCount(['town_daycare_exp', 'town_daycare_exp_plus', 'town_daycare_exp_max']), 3);
    assert.equal(getDaycareExpShareRatio(['town_daycare_exp', 'town_daycare_exp_plus', 'town_daycare_exp_max']), 1);

    // Prevo-only helper never walks forward evos
    assert.deepEqual(getSpeciesSelfAndPrevoIds('charmander'), ['charmander']);
    assert.deepEqual(getSpeciesSelfAndPrevoIds('charizard'), ['charizard', 'charmeleon', 'charmander']);
  });

  test('2. End-to-end Hub leveling settlement, 3-tier Daycare slots, no double-dip, Hub evolution, free recall & daycare-phone sync', async (t) => {
    const store = new ProfileStore(':memory:');
    const app = await createGameServer(store, 'hub-leveling-test-secret-0123456789abcdef', true);
    t.after(async () => {
      await app.close();
      store.close();
    });

    const profile = store.createGuest('HubTrainer');
    const token = store.getOrCreateToken(profile.id);
    const headers = { 'x-profile-token': token };
    let actionSeq = 1;
    const actionHeaders = (runId?: string) => {
      const rev = store.actions.revision(profile.id);
      const nonce = (actionSeq++).toString(16).padStart(32, '0');
      return {
        ...headers,
        'x-action-id': `${rev}.${nonce}`,
        ...(runId !== undefined ? { 'x-run-id': runId } : {}),
      };
    };

    const makePcMon = (
      uid: string,
      speciesId: string,
      dexNum: number,
      name: string,
      extra: Partial<import('../packages/shared/src/types.js').SafariMonRecord> = {}
    ): import('../packages/shared/src/types.js').SafariMonRecord => ({
      uid,
      speciesId,
      dexNum,
      name,
      nature: 'Hardy',
      ability: 'Blaze',
      ivs: { hp: 20, atk: 20, def: 20, spa: 20, spd: 20, spe: 20 },
      shiny: false,
      pokeball: 'poke-ball',
      isLegendary: false,
      caughtAt: new Date().toISOString(),
      ...extra,
    });

    profile.townDistricts = ['town_square', 'safari', 'berry_field', 'daycare', 'marts', 'market'];
    profile.hubUpgrades = ['town_daycare_exp', 'town_daycare_exp_plus', 'hub_daycare_phone'];
    profile.hubBag = {
      ...createEmptyHubBag(),
      evoItems: { 'thunder-stone': 1, 'fire-stone': 1 },
    };
    profile.safariMons = [
      makePcMon('pc_char', 'charmander', 4, 'Charmander', { shiny: true, teraType: 'Dragon' }),
      makePcMon('pc_eevee', 'eevee', 133, 'Eevee', { ability: 'Run Away' }),
      makePcMon('pc_gastly', 'gastly', 92, 'Gastly', {
        ability: 'Levitate',
        hubLevel: 26,
        isUniqueVariant: true,
        uniqueMeta: {
          uniqueId: 'uniq_gastly_lev',
          rarity: 'EXOTIC',
          exoticAbility: 'Levitate',
          exoticMoveIds: ['sludgewave'],
        },
      }),
      makePcMon('pc_pika', 'pikachu', 25, 'Pikachu', { ability: 'Static', gigantamax: true }),
      makePcMon('pc_ever', 'charmander', 4, 'Charmander', { hubLevel: 22, item: 'Everstone' }),
    ];
    profile.safariSpeciesIds = ['charmander', 'eevee', 'gastly', 'pikachu'];
    profile.preferredStarterSpeciesId = 'charmander';
    profile.preferredStarterUid = 'pc_char';
    profile.cardPartnerUid = 'pc_char';
    profile.cardPartnerSpeciesId = 'charmander';
    profile.money = 0; // Explicitly 0 gold to verify free level-up move recall!
    store.saveProfile(profile);

    // A. Daycare slots validation: reject 3 slots when only Tier 2 (cap=2) is unlocked; accept 2 slots
    const overSlotRes = await app.inject({
      method: 'POST',
      url: `/api/profile/${profile.id}/town/daycare-slots`,
      headers,
      payload: { monUids: ['pc_char', 'pc_eevee', 'pc_pika'] },
    });
    assert.equal(overSlotRes.statusCode, 400);

    const okSlotRes = await app.inject({
      method: 'POST',
      url: `/api/profile/${profile.id}/town/daycare-slots`,
      headers,
      payload: { monUids: ['pc_char', 'pc_eevee'] },
    });
    assert.equal(okSlotRes.statusCode, 200);
    assert.deepEqual(store.get(profile.id)!.daycareSlotUids, ['pc_char', 'pc_eevee']);

    // B. 0-badge defeat grants ZERO Hub levels
    const start0 = await app.inject({
      method: 'POST',
      url: '/api/runs/once/start',
      headers: actionHeaders('none'),
      payload: {
        profileId: profile.id,
        starterSpeciesId: 'charmander',
        starterUid: 'pc_char',
        difficulty: 'AVERAGE',
        battleFormat: 'SINGLES',
      },
    });
    assert.equal(start0.statusCode, 200);
    const run0 = start0.json().run as RunState;
    assert.equal(run0.embarkStarterUid, 'pc_char');
    const firstNode0 = run0.nodes.find((n) => n.roomType === 'BOSS') ?? run0.nodes[run0.nodes.length - 1];
    run0.activeNodeId = firstNode0.id;
    store.saveRun(run0);
    const lose0 = await app.inject({
      method: 'POST',
      url: `/api/runs/${profile.id}/once/complete-node`,
      headers: actionHeaders(run0.id),
      payload: {
        nodeId: firstNode0.id,
        outcome: 'LOSE',
        party: run0.party.map((m) => ({ ...m, currentHp: 0 })),
        faintedInBattle: 1,
        faintedPlayerUids: [run0.party[0].uid],
      },
    });
    assert.equal(lose0.statusCode, 200, lose0.body);
    assert.equal(lose0.json().run.settlement?.hubLevelsGained, undefined);
    assert.equal(store.get(profile.id)!.safariMons!.find((m) => m.uid === 'pc_char')!.hubLevel ?? 10, 10);
    await app.inject({
      method: 'POST',
      url: `/api/runs/${profile.id}/once/abandon`,
      headers: actionHeaders(run0.id),
      payload: {},
    });

    // C. 4-badge AVERAGE defeat: pc_char gets solo embark +8 (10->18, NO daycare double-dip); pc_eevee gets 50% share +4 (10->14)
    const start4 = await app.inject({
      method: 'POST',
      url: '/api/runs/once/start',
      headers: actionHeaders('none'),
      payload: {
        profileId: profile.id,
        starterSpeciesId: 'charmander',
        starterUid: 'pc_char',
        difficulty: 'AVERAGE',
        battleFormat: 'SINGLES',
      },
    });
    assert.equal(start4.statusCode, 200);
    const activeRun4 = store.getActiveRun(profile.id)!;
    activeRun4.badges = 4;
    const firstNode4 = activeRun4.nodes.find((n) => n.roomType === 'BOSS') ?? activeRun4.nodes[activeRun4.nodes.length - 1];
    activeRun4.activeNodeId = firstNode4.id;
    store.saveRun(activeRun4);

    const lose4 = await app.inject({
      method: 'POST',
      url: `/api/runs/${profile.id}/once/complete-node`,
      headers: actionHeaders(activeRun4.id),
      payload: {
        nodeId: firstNode4.id,
        outcome: 'LOSE',
        party: activeRun4.party.map((m) => ({ ...m, currentHp: 0 })),
        faintedInBattle: 1,
        faintedPlayerUids: [activeRun4.party[0].uid],
      },
    });
    assert.equal(lose4.statusCode, 200, lose4.body);
    const gained = lose4.json().run.settlement?.hubLevelsGained as import('../packages/shared/src/run.js').HubLevelGainEntry[];
    await app.inject({
      method: 'POST',
      url: `/api/runs/${profile.id}/once/abandon`,
      headers: actionHeaders(activeRun4.id),
      payload: {},
    });
    assert.equal(gained.length, 2);
    const charGain = gained.find((g) => g.monUid === 'pc_char')!;
    const eeveeGain = gained.find((g) => g.monUid === 'pc_eevee')!;
    assert.equal(charGain.source, 'embark');
    assert.equal(charGain.fromLevel, 10);
    assert.equal(charGain.toLevel, 18);
    assert.equal(charGain.canEvolveNow, true);
    assert.equal(eeveeGain.source, 'daycare');
    assert.equal(eeveeGain.fromLevel, 10);
    assert.equal(eeveeGain.toLevel, 14);

    // D. Authentic GBA Free Level-Up Move Recall (NO Dojo built, 0 gold!) + NO forward evo leak!
    const pNow = store.get(profile.id)!;
    pNow.money = 0;
    store.saveProfile(pNow);
    const moves18Res = await app.inject({
      method: 'GET',
      url: `/api/profile/${profile.id}/town/dojo-moves/pc_char`,
      headers,
    });
    assert.equal(moves18Res.statusCode, 200);
    const moves18 = moves18Res.json().moves as Array<{ id: string; price: number; source: string; requiresDojo: boolean }>;
    // Charmander Lv.18 (cap max(20, 10, 18) = 20) must NOT see Lv.24 Flamethrower or Charizard-only Air Slash
    assert.ok(!moves18.some((m) => m.id === 'flamethrower' && m.source === 'level'));
    assert.ok(!moves18.some((m) => m.id === 'airslash' && m.source === 'level'));
    assert.ok(moves18.filter((m) => m.source === 'level').every((m) => m.price === 0 && !m.requiresDojo));
    // Egg/tutor moves MUST remain paid & requiresDojo: true
    assert.ok(moves18.filter((m) => m.source === 'egg' || m.source === 'tutor').every((m) => m.price > 0 && m.requiresDojo));

    // Raise Charmander to hubLevel 32: Flamethrower becomes FREE & learnable with 0 gold without Dojo!
    pNow.safariMons!.find((m) => m.uid === 'pc_char')!.hubLevel = 32;
    store.saveProfile(pNow);
    const moves32Res = await app.inject({
      method: 'GET',
      url: `/api/profile/${profile.id}/town/dojo-moves/pc_char`,
      headers,
    });
    const moves32 = moves32Res.json().moves as Array<{ id: string; price: number; source: string; requiresDojo: boolean }>;
    const flamethrowerEntry = moves32.find((m) => m.id === 'flamethrower');
    assert.ok(flamethrowerEntry, 'Flamethrower must unlock at hubLevel 32');
    assert.equal(flamethrowerEntry.source, 'level');
    assert.equal(flamethrowerEntry.price, 0);
    assert.equal(flamethrowerEntry.requiresDojo, false);
    const learnFreeRes = await app.inject({
      method: 'POST',
      url: `/api/profile/${profile.id}/once/town/dojo-learn`,
      headers: actionHeaders(),
      payload: { monUid: 'pc_char', moveId: 'flamethrower', slotIndex: 0 },
    });
    assert.equal(learnFreeRes.statusCode, 200);
    assert.equal(learnFreeRes.json().paid, 0);

    // E. Hub Evolution: Level (Charmander -> Charmeleon), Everstone block, Unique exoticAbility (Gastly -> Haunter), Stone + G-Max cleanup (Pikachu -> Raichu), Branch (Eevee -> Flareon)
    const everBlockRes = await app.inject({
      method: 'POST',
      url: `/api/profile/${profile.id}/partner/evolve`,
      headers,
      payload: { monUid: 'pc_ever', targetSpeciesId: 'charmeleon' },
    });
    assert.equal(everBlockRes.statusCode, 400);

    const evoCharRes = await app.inject({
      method: 'POST',
      url: `/api/profile/${profile.id}/partner/evolve`,
      headers,
      payload: { monUid: 'pc_char', targetSpeciesId: 'charmeleon' },
    });
    assert.equal(evoCharRes.statusCode, 200);
    const afterChar = store.get(profile.id)!;
    assert.equal(afterChar.safariMons!.find((m) => m.uid === 'pc_char')!.speciesId, 'charmeleon');
    assert.equal(afterChar.preferredStarterSpeciesId, 'charmeleon');
    assert.equal(afterChar.cardPartnerSpeciesId, 'charmeleon');
    assert.ok(afterChar.safariSpeciesIds.includes('charmeleon'));
    assert.ok((afterChar.shinySafariSpeciesIds ?? []).includes('charmeleon'));

    const evoGastlyRes = await app.inject({
      method: 'POST',
      url: `/api/profile/${profile.id}/partner/evolve`,
      headers,
      payload: { monUid: 'pc_gastly', targetSpeciesId: 'haunter' },
    });
    assert.equal(evoGastlyRes.statusCode, 200);
    assert.equal(store.get(profile.id)!.safariMons!.find((m) => m.uid === 'pc_gastly')!.ability, 'Levitate');

    const evoPikaRes = await app.inject({
      method: 'POST',
      url: `/api/profile/${profile.id}/partner/evolve`,
      headers,
      payload: { monUid: 'pc_pika', targetSpeciesId: 'raichu', evoItemKey: 'thunder-stone' },
    });
    assert.equal(evoPikaRes.statusCode, 200);
    const afterPika = store.get(profile.id)!;
    const raichuRec = afterPika.safariMons!.find((m) => m.uid === 'pc_pika')!;
    assert.equal(raichuRec.speciesId, 'raichu');
    assert.equal(raichuRec.gigantamax, undefined, 'G-Max Pikachu evolving to Raichu must clear gigantamax');
    assert.equal(afterPika.hubBag?.evoItems?.['thunder-stone'] ?? 0, 0, 'Thunder Stone must be consumed');

    const evoEeveeRes = await app.inject({
      method: 'POST',
      url: `/api/profile/${profile.id}/partner/evolve`,
      headers,
      payload: { monUid: 'pc_eevee', targetSpeciesId: 'flareon', evoItemKey: 'fire-stone' },
    });
    assert.equal(evoEeveeRes.statusCode, 200);
    assert.equal(store.get(profile.id)!.safariMons!.find((m) => m.uid === 'pc_eevee')!.speciesId, 'flareon');

    // F. Evolved starter embarks at Lv.10 & triggers Wally <=450 BST contract check dynamically
    const pEvolved = store.get(profile.id)!;
    pEvolved.safariMons!.find((m) => m.uid === 'pc_char')!.hubLevel = 50;
    pEvolved.equippedCardId = 'wally';
    pEvolved.unlockedCardIds = ['brendan', 'may', 'wally'];
    store.saveProfile(pEvolved);
    const evoCharizardRes = await app.inject({
      method: 'POST',
      url: `/api/profile/${profile.id}/partner/evolve`,
      headers,
      payload: { monUid: 'pc_char', targetSpeciesId: 'charizard' },
    });
    assert.equal(evoCharizardRes.statusCode, 200);

    const startEvolvedRes = await app.inject({
      method: 'POST',
      url: '/api/runs/once/start',
      headers: actionHeaders('none'),
      payload: {
        profileId: profile.id,
        starterSpeciesId: 'charizard',
        starterUid: 'pc_char',
        difficulty: 'AVERAGE',
        battleFormat: 'SINGLES',
      },
    });
    assert.equal(startEvolvedRes.statusCode, 200);
    const evolvedRun = startEvolvedRes.json().run as RunState;
    assert.equal(evolvedRun.party[0].speciesId, 'charizard');
    assert.equal(evolvedRun.party[0].level, 10, 'Evolved Hub starter still starts at startLevel Lv.10');
    const wallyStatus = evaluateCardLeaderboardContract(evolvedRun, {
      getEffectiveBst: (m) => getEffectiveSpeciesBst(m.speciesId, m.item, m.ability),
    });
    assert.equal(wallyStatus.intact, false, 'Charizard (BST 534) must break Wally <=450 contract');

    // G. Daycare Phone syncs teraType, gigantamax & refreshes pendingEvolutions
    const phoneProfile = store.get(profile.id)!;
    phoneProfile.safariMons!.push(
      makePcMon('pc_phone_char', 'charmander', 4, 'Charmander', { teraType: 'Steel' }),
      makePcMon('pc_phone_gmax', 'pikachu', 25, 'Pikachu', { ability: 'Static', gigantamax: true })
    );
    store.saveProfile(phoneProfile);

    const phoneRun = store.getActiveRun(profile.id)!;
    phoneRun.money = 5000;
    phoneRun.levelCap = 40;
    phoneRun.nodes.push({
      id: 'n_daycare_phone_test',
      stage: 3,
      depth: 1,
      lane: 0,
      roomType: 'RESTSTOP',
      subType: 'DAYCARE',
      labelZh: '培育站',
      nextIds: [],
    });
    phoneRun.activeNodeId = 'n_daycare_phone_test';
    store.saveRun(phoneRun);

    const phoneRes1 = await app.inject({
      method: 'POST',
      url: `/api/runs/${profile.id}/once/daycare-phone`,
      headers: actionHeaders(phoneRun.id),
      payload: { nodeId: 'n_daycare_phone_test', speciesId: 'charmander', monUid: 'pc_phone_char' },
    });
    assert.equal(phoneRes1.statusCode, 200);
    const summonedChar = (phoneRes1.json().run as RunState).party.find((m) => m.speciesId === 'charmander')!;
    assert.equal(summonedChar.teraType, 'Steel');
    assert.ok(
      summonedChar.pendingEvoSpeciesIds?.includes('charmeleon'),
      'High-level daycare-phone Charmander must have refreshed pendingEvoSpeciesIds'
    );

    const phoneRun2 = store.getActiveRun(profile.id)!;
    phoneRun2.daycarePhoneUsedNodes = [];
    store.saveRun(phoneRun2);
    const phoneRes2 = await app.inject({
      method: 'POST',
      url: `/api/runs/${profile.id}/once/daycare-phone`,
      headers: actionHeaders(phoneRun2.id),
      payload: { nodeId: 'n_daycare_phone_test', speciesId: 'pikachu', monUid: 'pc_phone_gmax' },
    });
    assert.equal(phoneRes2.statusCode, 200);
    const summonedPika = (phoneRes2.json().run as RunState).party.find((m) => m.speciesId === 'pikachu')!;
    assert.equal(summonedPika.gigantamax, true, 'Daycare phone must preserve individual gigantamax flag');

    // Daycare phone is strictly restricted to DAYCARE reststops (rejected on FULL)
    const fullRun = store.getActiveRun(profile.id)!;
    fullRun.daycarePhoneUsedNodes = [];
    fullRun.nodes.push({
      id: 'n_full_no_phone',
      stage: 3,
      depth: 2,
      lane: 0,
      roomType: 'RESTSTOP',
      subType: 'FULL',
      labelZh: '综合休整站',
      nextIds: [],
    });
    fullRun.activeNodeId = 'n_full_no_phone';
    store.saveRun(fullRun);
    const fullPhoneRes = await app.inject({
      method: 'POST',
      url: `/api/runs/${profile.id}/once/daycare-phone`,
      headers: actionHeaders(fullRun.id),
      payload: { nodeId: 'n_full_no_phone', speciesId: 'charmander', monUid: 'pc_phone_char' },
    });
    assert.equal(fullPhoneRes.statusCode, 400, 'Daycare phone must be rejected on FULL reststop');

    // H. Mid-run abandon with progress settles rewards + PC Hub levels (incl. legacy embark fallback & Daycare Phone summoned mons)
    const runForRetire = store.getActiveRun(profile.id)!;
    assert.deepEqual(runForRetire.summonedPcUids, ['pc_phone_char', 'pc_phone_gmax']);
    const charBeforeRetire = store.get(profile.id)!.safariMons!.find((m) => m.uid === 'pc_char')!.hubLevel ?? 10;
    const eeveeBeforeRetire = store.get(profile.id)!.safariMons!.find((m) => m.uid === 'pc_eevee')!.hubLevel ?? 10;
    const phoneCharBeforeRetire = store.get(profile.id)!.safariMons!.find((m) => m.uid === 'pc_phone_char')!.hubLevel ?? 10;
    const moneyBeforeRetire = store.get(profile.id)!.money;
    // Simulate a legacy run missing embarkStarterUid while still matching initialStarterSpeciesId -> pc_char
    delete runForRetire.embarkStarterUid;
    runForRetire.badges = 3;
    runForRetire.stage = 3;
    store.saveRun(runForRetire);

    const retireRes = await app.inject({
      method: 'POST',
      url: `/api/runs/${profile.id}/once/abandon`,
      headers: actionHeaders(runForRetire.id),
      payload: {},
    });
    assert.equal(retireRes.statusCode, 200, retireRes.body);
    const retireBody = retireRes.json();
    assert.equal(retireBody.ok, true);
    assert.equal(store.getActiveRun(profile.id), null, 'Active run must be cleared after abandon');
    assert.equal(retireBody.settledRun?.status, 'DEFEAT', 'Mid-run abandon with progress must settle as DEFEAT');
    const retireGains = retireBody.settledRun?.settlement?.hubLevelsGained as import('../packages/shared/src/run.js').HubLevelGainEntry[];
    assert.ok(Array.isArray(retireGains) && retireGains.length >= 4, 'Must award Hub levels to embarked starter, summoned PC mons & daycare slot');
    // 3 badges AVERAGE solo embark => +6 for pc_char (fallback), pc_phone_char, pc_phone_gmax; +3 (50%) for pc_eevee
    assert.equal(store.get(profile.id)!.safariMons!.find((m) => m.uid === 'pc_char')!.hubLevel, charBeforeRetire + 6);
    assert.equal(store.get(profile.id)!.safariMons!.find((m) => m.uid === 'pc_phone_char')!.hubLevel, phoneCharBeforeRetire + 6);
    assert.equal(store.get(profile.id)!.safariMons!.find((m) => m.uid === 'pc_eevee')!.hubLevel, eeveeBeforeRetire + 3);
    assert.ok(store.get(profile.id)!.money > moneyBeforeRetire, 'Mid-run abandon with progress must also award Hub money');

    // I. Mid-run abandon with 0 badges (even after winning battles) skips settlement cleanly
    const zeroStart = await app.inject({
      method: 'POST',
      url: '/api/runs/once/start',
      headers: actionHeaders('none'),
      payload: {
        profileId: profile.id,
        starterSpeciesId: 'charizard',
        starterUid: 'pc_char',
        difficulty: 'AVERAGE',
        battleFormat: 'SINGLES',
      },
    });
    assert.equal(zeroStart.statusCode, 200, zeroStart.body);
    const zeroRun = store.getActiveRun(profile.id)!;
    zeroRun.stats.battlesWon = 2;
    store.saveRun(zeroRun);
    const charBeforeZeroAbandon = store.get(profile.id)!.safariMons!.find((m) => m.uid === 'pc_char')!.hubLevel;
    const moneyBeforeZeroAbandon = store.get(profile.id)!.money;
    const zeroAbandonRes = await app.inject({
      method: 'POST',
      url: `/api/runs/${profile.id}/once/abandon`,
      headers: actionHeaders(zeroRun.id),
      payload: {},
    });
    assert.equal(zeroAbandonRes.statusCode, 200, zeroAbandonRes.body);
    assert.equal(zeroAbandonRes.json().settledRun, undefined, '0-badge abandon must not trigger settlement');
    assert.equal(store.get(profile.id)!.safariMons!.find((m) => m.uid === 'pc_char')!.hubLevel, charBeforeZeroAbandon);
    assert.equal(store.get(profile.id)!.money, moneyBeforeZeroAbandon);
  });

  test('3. saveSecurity clamps hubLevel & daycareSlotUids, and reviewPcCleanup protects daycare-slotted duplicates', () => {
    const dirty: any = {
      id: 'guest_0123456789ab',
      nickname: 'SecTest',
      townDistricts: ['town_square', 'berry_field', 'daycare'],
      hubUpgrades: ['town_daycare_exp'], // Tier 1 => max 1 daycare slot
      daycareSlotUids: ['u1', 'u2', 'nonexistent'],
      safariMons: [
        { uid: 'u1', speciesId: 'charmander', nature: 'Hardy', ability: 'Blaze', ivs: { hp: 10, atk: 10, def: 10, spa: 10, spd: 10, spe: 10 }, hubLevel: 999 },
        { uid: 'u2', speciesId: 'charmander', nature: 'Hardy', ability: 'Blaze', ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 }, hubLevel: 3 },
      ],
    };
    const cleaned = sanitizeImportedProfile(dirty, { signed: false, safeProfileId: 'guest_0123456789ab' });
    assert.equal(cleaned.safariMons!.find((m) => m.uid === 'u1')!.hubLevel, 100);
    assert.equal(cleaned.safariMons!.find((m) => m.uid === 'u2')!.hubLevel, undefined);
    assert.deepEqual(cleaned.daycareSlotUids, ['u1']);

    // Lower-IV duplicate u1 in daycareSlotUids MUST be protected from bulk duplicate cleanup!
    const review = reviewPcCleanup({
      safariMons: cleaned.safariMons,
      preferredStarterUid: 'u2',
      preferredStarterSpeciesId: 'charmander',
      daycareSlotUids: ['u1'],
    });
    assert.equal(review.plan.removeCount, 0, 'Daycare-slotted duplicate must NOT be marked for removal');
    const rowU1 = review.rows.find((r) => r.mon.uid === 'u1')!;
    assert.ok(rowU1.reasons.includes('daycare'));

    // Also verify getHubEvolutionOptions helper directly
    const optsLv10 = getHubEvolutionOptions('charmander', 10);
    assert.equal(optsLv10.length, 1);
    assert.equal(optsLv10[0].eligible, false);
    assert.equal(optsLv10[0].reqLevel, 16);
    const optsLv16 = getHubEvolutionOptions('charmander', 16);
    assert.equal(optsLv16[0].eligible, true);
  });
});

describe('Reststop Gatekeeper Rival (SHOP / BATTLE / DAYCARE / FULL · Shared Schedule)', () => {
  test('spawns deterministically across all 4 reststop types on scheduled stages, blocks exit until defeated, and shares stage budget with ROUTE', async (t) => {
    const store = new ProfileStore(':memory:');
    const app = await createGameServer(store, 'reststop-rival-test-secret-0123456789abcd', true);
    t.after(async () => {
      await app.close();
      store.close();
    });

    const profile = store.createGuest('RivalStopTester');
    const token = store.getOrCreateToken(profile.id);
    const headers = { 'x-profile-token': token };
    let seq = 1;
    const actionHeaders = (runId?: string) => {
      const rev = store.actions.revision(profile.id);
      const nonce = (seq++).toString(16).padStart(32, '0');
      return {
        ...headers,
        'x-action-id': `${rev}.${nonce}`,
        ...(runId !== undefined ? { 'x-run-id': runId } : {}),
      };
    };

    profile.safariSpeciesIds = ['charmander'];
    store.saveProfile(profile);

    const startRes = await app.inject({
      method: 'POST',
      url: '/api/runs/once/start',
      headers: actionHeaders('none'),
      payload: {
        profileId: profile.id,
        starterSpeciesId: 'charmander',
        difficulty: 'AVERAGE',
        battleFormat: 'SINGLES',
      },
    });
    assert.equal(startRes.statusCode, 200);
    const run = store.getActiveRun(profile.id)!;
    run.money = 5000;
    run.enabledGimmicks = ['mega'];
    run.rivalEncounterStages = [0, 4, 7];
    run.rivalEncounteredStages = [];

    const restNode = run.nodes.find((n) => n.depth === 0)!;
    restNode.roomType = 'RESTSTOP';
    restNode.subType = 'SHOP';
    restNode.rngSeed = undefined;

    // Pick a seed that deterministically triggers reststop rival roll (% 2 === 0)
    let attempt = 0;
    while (hashSeed(`${run.seed}-s${run.stage}-${restNode.id}-reststop-rival-roll`) % 2 !== 0 && attempt < 40) {
      run.seed = `rival-rest-seed-${attempt++}`;
    }
    assert.equal(hashSeed(`${run.seed}-s${run.stage}-${restNode.id}-reststop-rival-roll`) % 2, 0);
    store.saveRun(run);

    // 1. All 4 reststop subTypes can spawn reststopRival when scheduled; never when unscheduled
    for (const subType of ['SHOP', 'BATTLE', 'DAYCARE', 'FULL'] as const) {
      const cur = store.getActiveRun(profile.id)!;
      cur.activeNodeId = undefined;
      cur.rivalEncounterStages = [0, 4, 7];
      cur.rivalEncounteredStages = [];
      cur.nodes.find((n) => n.id === restNode.id)!.subType = subType;
      store.saveRun(cur);

      const enterScheduled = await app.inject({
        method: 'POST',
        url: `/api/runs/${profile.id}/once/enter-node`,
        headers: actionHeaders(cur.id),
        payload: { nodeId: restNode.id },
      });
      assert.equal(enterScheduled.statusCode, 200, `${subType} enter-node must succeed: ${enterScheduled.body}`);
      const body = enterScheduled.json();
      assert.ok(body.reststopRival, `${subType} must spawn reststopRival when scheduled and roll hits`);
      assert.equal(body.reststopRival.id, `rival_${restNode.id}`);
      assert.equal(body.reststopRival.isGatekeeper, true);

      // Unscheduled stage MUST NOT spawn reststopRival
      const unsched = store.getActiveRun(profile.id)!;
      unsched.rivalEncounterStages = [4, 7];
      store.saveRun(unsched);
      const enterUnsched = await app.inject({
        method: 'POST',
        url: `/api/runs/${profile.id}/once/enter-node`,
        headers: actionHeaders(unsched.id),
        payload: { nodeId: restNode.id },
      });
      assert.equal(enterUnsched.statusCode, 200, enterUnsched.body);
      assert.equal(enterUnsched.json().reststopRival, undefined, `${subType} must NOT spawn reststopRival off-schedule`);
    }

    // 2. Restore scheduled SHOP node with Rival active + pending courier order:
    // entering delivers courier with receipt, shopping works, forged sync rejected, exit blocked!
    const active = store.getActiveRun(profile.id)!;
    active.rivalEncounterStages = [0, 4, 7];
    active.rivalEncounteredStages = [];
    active.courierOrder = {
      category: 'held_item',
      itemId: 'courier_held_item_silk-scarf',
      itemKey: 'silk-scarf',
      nameZh: '丝绸围巾',
      quantity: 1,
      orderedAtNodeId: 'earlier-daycare-node',
    };
    active.nodes.find((n) => n.id === restNode.id)!.subType = 'SHOP';
    active.activeNodeId = restNode.id;
    store.saveRun(active);

    const enterShop = await app.inject({
      method: 'POST',
      url: `/api/runs/${profile.id}/once/enter-node`,
      headers: actionHeaders(active.id),
      payload: { nodeId: restNode.id },
    });
    assert.equal(enterShop.statusCode, 200, enterShop.body);
    const shopBody = enterShop.json();
    assert.deepEqual(shopBody.reststopCourierDelivered, {
      itemKey: 'silk-scarf',
      nameZh: '丝绸围巾',
      quantity: 1,
    });
    if (shopBody.reststopRandoman) {
      assert.equal(shopBody.reststopRandoman.offerMon, undefined, 'Reststop Randoman must NOT leak offerMon before trade');
    }
    assert.equal(store.getActiveRun(profile.id)!.courierOrder, null);
    assert.equal(store.getActiveRun(profile.id)!.bag.heldItems?.['silk-scarf'], 1);
    assert.ok(shopBody.reststopRival);
    const pokeBall = shopBody.shopItems.find((i: any) => i.id === 'ball_poke');
    assert.ok(pokeBall);

    // Shopping before fighting Rival must work normally
    const buyRes = await app.inject({
      method: 'POST',
      url: `/api/runs/${profile.id}/once/shop-buy`,
      headers: actionHeaders(active.id),
      payload: { nodeId: restNode.id, itemId: pokeBall.id, quantity: 1 },
    });
    assert.equal(buyRes.statusCode, 200, 'Must be able to shop before fighting reststop Rival');

    // Forged non-rival sync-route-step on RESTSTOP must be rejected
    const curBeforeBattle = store.getActiveRun(profile.id)!;
    const forgedSync = await app.inject({
      method: 'POST',
      url: `/api/runs/${profile.id}/once/sync-route-step`,
      headers: actionHeaders(curBeforeBattle.id),
      payload: {
        nodeId: restNode.id,
        outcome: 'LOOT',
        party: curBeforeBattle.party,
        bag: curBeforeBattle.bag,
        moneyDelta: 500,
      },
    });
    assert.equal(forgedSync.statusCode, 400, 'Non-rival sync-route-step must be rejected on RESTSTOP');

    // Leaving RESTSTOP before defeating Rival must be rejected with 400
    const blockedLeave = await app.inject({
      method: 'POST',
      url: `/api/runs/${profile.id}/once/complete-node`,
      headers: actionHeaders(curBeforeBattle.id),
      payload: {
        nodeId: restNode.id,
        outcome: 'EVENT_DONE',
        party: curBeforeBattle.party,
        bag: curBeforeBattle.bag,
        moneyDelta: 0,
      },
    });
    assert.equal(blockedLeave.statusCode, 400, 'Exiting RESTSTOP while Rival undefeated must be blocked');
    assert.ok(blockedLeave.json().error.includes('守门劲敌'));

    // 3. Defeat Reststop Rival via sync-route-step -> marks stage encountered, drops gimmick-charge, heals party, unlocks exit!
    const hurtParty = curBeforeBattle.party.map((m) => ({ ...m, currentHp: Math.max(1, Math.floor(m.maxHp / 2)) }));
    const winRival = await app.inject({
      method: 'POST',
      url: `/api/runs/${profile.id}/once/sync-route-step`,
      headers: actionHeaders(curBeforeBattle.id),
      payload: {
        nodeId: restNode.id,
        outcome: 'WIN',
        party: hurtParty,
        bag: curBeforeBattle.bag,
        moneyDelta: 600,
        battleKind: 'TRAINER',
        isRivalGatekeeper: true,
        clearedTrainerId: `rival_${restNode.id}`,
      },
    });
    assert.equal(winRival.statusCode, 200, winRival.body);
    const afterWin = store.getActiveRun(profile.id)!;
    assert.deepEqual(afterWin.rivalEncounteredStages, [0], 'Defeating Reststop Rival must consume stage Rival schedule');
    assert.equal(afterWin.bag.heals['gimmick-charge'], 1, 'Defeating Reststop Rival with gimmick must grant 1x gimmick-charge');
    assert.equal(afterWin.party[0].currentHp, afterWin.party[0].maxHp, 'Classic mode post-Rival heal must restore full HP');

    // Re-entering same RESTSTOP must NOT re-spawn Rival
    const reEnter = await app.inject({
      method: 'POST',
      url: `/api/runs/${profile.id}/once/enter-node`,
      headers: actionHeaders(afterWin.id),
      payload: { nodeId: restNode.id },
    });
    assert.equal(reEnter.statusCode, 200, reEnter.body);
    assert.equal(reEnter.json().reststopRival, undefined);
    assert.equal(reEnter.json().reststopCourierDelivered, undefined);

    // Exiting RESTSTOP now succeeds cleanly!
    const leaveOk = await app.inject({
      method: 'POST',
      url: `/api/runs/${profile.id}/once/complete-node`,
      headers: actionHeaders(afterWin.id),
      payload: {
        nodeId: restNode.id,
        outcome: 'EVENT_DONE',
        party: afterWin.party,
        bag: afterWin.bag,
        moneyDelta: 0,
      },
    });
    assert.equal(leaveOk.statusCode, 200, leaveOk.body);

    // 4. Subsequent depth>=1 ROUTE in the SAME stage MUST NOT spawn a duplicate gatekeeperRival!
    const afterLeave = store.getActiveRun(profile.id)!;
    const nextRoute = afterLeave.nodes.find((n) => restNode.nextIds.includes(n.id));
    assert.ok(nextRoute);
    nextRoute!.roomType = 'ROUTE';
    store.saveRun(afterLeave);

    const enterNextRoute = await app.inject({
      method: 'POST',
      url: `/api/runs/${profile.id}/once/enter-node`,
      headers: actionHeaders(afterLeave.id),
      payload: { nodeId: nextRoute!.id },
    });
    assert.equal(enterNextRoute.statusCode, 200, enterNextRoute.body);
    assert.equal(
      enterNextRoute.json().routeExplore?.gatekeeperRival,
      undefined,
      'Same-stage ROUTE must NOT spawn duplicate Rival after Reststop Rival was defeated'
    );
  });
});

describe('Enemy Gimmick AI, Trigger & Per-Mon Parity Suite', () => {
  test('1. Non-key trainers and switch-off key battles strictly block all 4 enemy gimmicks including Primal & Mega Rayquaza', () => {
    const tank = () =>
      createRogueMon({
        speciesId: 'blissey',
        level: 100,
        customMoves: ['Soft-Boiled', 'Splash'],
        fixedIv: 31,
      });

    // Regular route trainer (kind=TRAINER, isKeyBattle=false) even with enemyGimmicksEnabled=true:
    // MUST NOT Mega, Z-Move, Primal Revert, Dynamax, or Terastallize!
    {
      const enemyMega = createRogueMon({
        speciesId: 'charizard',
        level: 60,
        item: 'Charizardite X',
        customMoves: ['Flamethrower'],
        fixedIv: 31,
      });
      const sess = new RogueBattleSession([tank()], [enemyMega], {
        kind: 'TRAINER',
        isKeyBattle: false,
        enemyName: '路人训练家',
        levelCap: 60,
        difficulty: 'BRUTAL',
        enabledGimmicks: ['mega', 'zmove', 'dynamax', 'tera'],
        enemyGimmicksEnabled: true,
        battleSeed: 'NONKEY-MEGA-BLOCK',
      });
      const snap = sess.submitAction({ type: 'move', moveSlot: 1 });
      assert.equal(snap.enemyActive?.speciesId, 'charizard');
      assert.equal(snap.enemyActive?.isMega, false);
    }

    {
      const enemyZ = createRogueMon({
        speciesId: 'blastoise',
        level: 60,
        item: 'Waterium Z',
        customMoves: ['Water Gun', 'Blizzard'],
        fixedIv: 31,
      });
      const sess = new RogueBattleSession([tank()], [enemyZ], {
        kind: 'TRAINER',
        isKeyBattle: false,
        enemyName: '反派杂兵',
        levelCap: 60,
        difficulty: 'BRUTAL',
        enabledGimmicks: ['zmove'],
        enemyGimmicksEnabled: true,
        battleSeed: 'NONKEY-Z-BLOCK',
      });
      const snap = sess.submitAction({ type: 'move', moveSlot: 1 });
      assert.equal(
        snap.logs.some((l) => l.text.includes('Z 力量')),
        false,
        'Regular trainer must NOT fire Z-Move'
      );
    }

    {
      const enemyPrimal = createRogueMon({
        speciesId: 'kyogre',
        level: 80,
        item: 'Blue Orb',
        customMoves: ['Water Pulse'],
        fixedIv: 31,
      });
      const nonKeySess = new RogueBattleSession([tank()], [enemyPrimal], {
        kind: 'TRAINER',
        isKeyBattle: false,
        enemyName: '模拟战对手',
        levelCap: 80,
        difficulty: 'BRUTAL',
        enabledGimmicks: ['mega'],
        enemyGimmicksEnabled: true,
        battleSeed: 'NONKEY-PRIMAL-BLOCK',
      });
      assert.equal(
        nonKeySess.getSnapshot().enemyActive?.speciesId,
        'kyogre',
        'Regular/BattleSim trainer must NOT trigger Primal Reversion'
      );

      // Key Boss with enemyGimmicksEnabled=false MUST ALSO block Primal Reversion & Mega Rayquaza!
      const offBossSess = new RogueBattleSession([tank()], [enemyPrimal], {
        kind: 'BOSS',
        isKeyBattle: true,
        enemyName: '关闭机制馆主',
        levelCap: 80,
        difficulty: 'BRUTAL',
        enabledGimmicks: ['mega'],
        enemyGimmicksEnabled: false,
        battleSeed: 'OFF-BOSS-PRIMAL-BLOCK',
      });
      assert.equal(
        offBossSess.getSnapshot().enemyActive?.speciesId,
        'kyogre',
        'Key Boss with enemyGimmicksEnabled=false must NOT trigger Primal Reversion'
      );

      const enemyRay = createRogueMon({
        speciesId: 'rayquaza',
        level: 80,
        customMoves: ['Dragon Ascent'],
        fixedIv: 31,
      });
      const offRaySess = new RogueBattleSession([tank()], [enemyRay], {
        kind: 'BOSS',
        isKeyBattle: true,
        enemyName: '关闭机制烈空坐',
        levelCap: 80,
        difficulty: 'BRUTAL',
        enabledGimmicks: ['mega'],
        enemyGimmicksEnabled: false,
        battleSeed: 'OFF-BOSS-RAY-BLOCK',
      });
      const rayAfter = offRaySess.submitAction({ type: 'move', moveSlot: 1 });
      assert.equal(rayAfter.enemyActive?.speciesId, 'rayquaza');
      assert.equal(rayAfter.enemyActive?.isMega, false);
    }
  });

  test('2. Same enemy Pokémon cannot stack Dynamax -> Tera or Z-Move -> Dynamax/Tera (matches player 1-gimmick-per-mon rule)', () => {
    const tank = () =>
      createRogueMon({
        speciesId: 'blissey',
        level: 100,
        customMoves: ['Soft-Boiled', 'Protect'],
        fixedIv: 31,
      });

    // A) Enemy Ace Dynamaxes on Turn 1; after 3-turn Dynamax ends, same mon MUST NOT Terastallize!
    {
      const enemyAce = createRogueMon({
        speciesId: 'garchomp',
        level: 50,
        teraType: 'Fire',
        customMoves: ['Dragon Claw', 'Flamethrower'],
        fixedIv: 31,
      });
      const sess = new RogueBattleSession([tank()], [enemyAce], {
        kind: 'BOSS',
        isKeyBattle: true,
        battleRole: 'GYM_BOSS',
        enemyName: '单只互斥馆主A',
        levelCap: 50,
        stage: 7,
        difficulty: 'BRUTAL',
        enabledGimmicks: ['dynamax', 'tera'],
        enemyGimmicksEnabled: true,
        battleSeed: 'ENEMY-NO-STACK-DMAX-TERA',
      });

      let sawEnemyDmax = false;
      let sawEnemyTera = false;
      for (let t = 0; t < 6; t++) {
        const snap = sess.submitAction({ type: 'move', moveSlot: 1 });
        if (snap.enemyActive?.isDynamaxed) sawEnemyDmax = true;
        if (snap.enemyActive?.terastallizedType) sawEnemyTera = true;
        if (snap.outcome !== 'ONGOING') break;
      }
      assert.ok(sawEnemyDmax || sawEnemyTera, 'Key Boss should trigger one gimmick on its Ace');
      assert.equal(
        sawEnemyDmax && sawEnemyTera,
        false,
        'Same enemy Pokémon must NEVER stack Dynamax and Terastallization across turns'
      );
    }

    // B) Enemy Blastoise fires Z-Move on Turn 1; subsequent turns MUST NOT Dynamax or Terastallize!
    {
      const enemyZ = createRogueMon({
        speciesId: 'blastoise',
        level: 50,
        item: 'Waterium Z',
        teraType: 'Water',
        customMoves: ['Water Gun', 'Ice Beam'],
        fixedIv: 31,
      });
      const sess = new RogueBattleSession([tank()], [enemyZ], {
        kind: 'BOSS',
        isKeyBattle: true,
        battleRole: 'GYM_BOSS',
        enemyName: '单只互斥馆主B',
        levelCap: 50,
        stage: 7,
        difficulty: 'BRUTAL',
        enabledGimmicks: ['zmove', 'dynamax', 'tera'],
        enemyGimmicksEnabled: true,
        battleSeed: 'ENEMY-NO-STACK-Z-DMAX-TERA',
      });

      let sawEnemyZ = false;
      let sawEnemyDmax = false;
      let sawEnemyTera = false;
      for (let t = 0; t < 4; t++) {
        const snap = sess.submitAction({ type: 'move', moveSlot: 1 });
        if (snap.logs.some((l) => l.text.includes('Z 力量'))) sawEnemyZ = true;
        if (snap.enemyActive?.isDynamaxed) sawEnemyDmax = true;
        if (snap.enemyActive?.terastallizedType) sawEnemyTera = true;
        if (snap.outcome !== 'ONGOING') break;
      }
      assert.equal(sawEnemyZ, true, 'Blastoise with Waterium Z should trigger Z-Move');
      assert.equal(sawEnemyDmax, false, 'Same enemy mon must NOT Dynamax after using Z-Move');
      assert.equal(sawEnemyTera, false, 'Same enemy mon must NOT Terastallize after using Z-Move');
    }

    // C) Primal Reversion blocks stacking Dynamax/Tera on BOTH player and enemy sides!
    {
      const pGroudon = createRogueMon({
        speciesId: 'groudon',
        level: 80,
        item: 'Red Orb',
        teraType: 'Fire',
        customMoves: ['Protect', 'Earthquake'],
        fixedIv: 31,
      });
      const eKyogre = createRogueMon({
        speciesId: 'kyogre',
        level: 80,
        item: 'Blue Orb',
        teraType: 'Water',
        customMoves: ['Water Pulse'],
        fixedIv: 31,
      });
      const sess = new RogueBattleSession([pGroudon], [eKyogre], {
        kind: 'BOSS',
        isKeyBattle: true,
        battleRole: 'GYM_BOSS',
        enemyName: '原始互斥馆主',
        levelCap: 80,
        stage: 10,
        difficulty: 'BRUTAL',
        enabledGimmicks: ['mega', 'dynamax', 'tera'],
        enemyGimmicksEnabled: true,
        battleSeed: 'PRIMAL-NO-DMAX-STACK',
      });
      const snap0 = sess.getSnapshot();
      assert.equal(isPrimalSpecies(SimDex.species.get('groudonprimal')), true);
      assert.equal(snap0.playerActive?.speciesId, 'groudonprimal');
      assert.equal(snap0.enemyActive?.speciesId, 'kyogreprimal');
      assert.equal(snap0.gimmickState?.canDynamax, false, 'Player Primal Groudon must NOT stack Dynamax');
      assert.equal(snap0.gimmickState?.canTera, false, 'Player Primal Groudon must NOT stack Tera');

      const snap1 = sess.submitAction({ type: 'move', moveSlot: 1 });
      assert.equal(snap1.enemyActive?.isDynamaxed, false, 'Enemy Primal Kyogre must NOT stack Dynamax');
      assert.equal(snap1.enemyActive?.terastallizedType, undefined, 'Enemy Primal Kyogre must NOT stack Tera');
    }
  });

  test('3. Session-boundary sanitizer blocks illegal forced AI choices (same-mon stack, duplicate Mega/Ultra in Doubles, Zacian Dynamax)', () => {
    const p1 = createRogueMon({ speciesId: 'blissey', level: 100, customMoves: ['Soft-Boiled'], fixedIv: 31 });
    const p2 = createRogueMon({ speciesId: 'chansey', level: 100, customMoves: ['Soft-Boiled'], fixedIv: 31 });

    // A) Forced illegal post-Dynamax Tera on same mon is stripped cleanly
    {
      const eMon = createRogueMon({
        speciesId: 'snorlax',
        level: 50,
        teraType: 'Ghost',
        customMoves: ['Body Slam'],
        fixedIv: 31,
      });
      const sess = new RogueBattleSession([p1], [eMon], {
        kind: 'BOSS',
        isKeyBattle: true,
        battleRole: 'GYM_BOSS',
        enemyName: '拦截测试馆主',
        levelCap: 50,
        stage: 8,
        difficulty: 'BRUTAL',
        enabledGimmicks: ['dynamax', 'tera'],
        enemyGimmicksEnabled: true,
        battleSeed: 'SANITIZER-DMAX-TERA',
      });
      let turnCall = 0;
      sess.setEnemyDecider({
        prepareTurn() {},
        resolveDecisionSync() {
          turnCall += 1;
          const choice = turnCall === 1 ? 'move 1 dynamax' : 'move 1 terastallize';
          return { choice, ms: 0, fallback: false, timedOut: false, nodesEvaluated: 1 };
        },
        async resolveDecision() {
          return this.resolveDecisionSync({} as never, () => 'default');
        },
        dispose() {},
      });
      const s1 = sess.submitAction({ type: 'move', moveSlot: 1 });
      assert.equal(s1.enemyActive?.isDynamaxed, true, 'Turn 1 Dynamax should activate');
      // Exhaust remaining 2 Dynamax turns, then Turn 4 tries illegal terastallize on same mon
      sess.submitAction({ type: 'move', moveSlot: 1 });
      sess.submitAction({ type: 'move', moveSlot: 1 });
      const s4 = sess.submitAction({ type: 'move', moveSlot: 1 });
      assert.equal(s4.enemyActive?.isDynamaxed, false);
      assert.equal(
        s4.enemyActive?.terastallizedType,
        undefined,
        'Session sanitizer must block forced Terastallize on a mon that already Dynamaxed'
      );
    }

    // B) Doubles: forced simultaneous Mega + Ultra on same turn allows at most 1 Mega/Ultra slot
    {
      const eZard = createRogueMon({
        speciesId: 'charizard',
        level: 60,
        item: 'Charizardite X',
        customMoves: ['Flamethrower'],
        fixedIv: 31,
      });
      const eNecro = createRogueMon({
        speciesId: 'necrozmaduskmane',
        level: 60,
        item: 'Ultranecrozium Z',
        customMoves: ['Photon Geyser'],
        fixedIv: 31,
      });
      const sess = new RogueBattleSession([p1, p2], [eZard, eNecro], {
        kind: 'BOSS',
        isKeyBattle: true,
        battleRole: 'GYM_BOSS',
        enemyName: '双打拦截馆主',
        levelCap: 60,
        stage: 10,
        difficulty: 'BRUTAL',
        doubles: true,
        enabledGimmicks: ['mega'],
        enemyGimmicksEnabled: true,
        battleSeed: 'SANITIZER-DOUBLES-MEGA-ULTRA',
      });
      sess.setEnemyDecider({
        prepareTurn() {},
        resolveDecisionSync() {
          return {
            choice: 'move 1 +1 mega, move 1 +2 ultra',
            ms: 0,
            fallback: false,
            timedOut: false,
            nodesEvaluated: 1,
          };
        },
        async resolveDecision() {
          return this.resolveDecisionSync({} as never, () => 'default');
        },
        dispose() {},
      });
      sess.submitAction({ type: 'move', moveSlot: 1 });
      const after = sess.submitAction({ type: 'move', moveSlot: 1 });
      assert.equal(after.enemyActives[0]?.speciesId, 'charizardmegax', 'Slot 0 Mega should succeed');
      assert.equal(
        after.enemyActives[1]?.speciesId,
        'necrozmaduskmane',
        'Slot 1 Ultra Burst must be blocked when mega-only pool was already spent by Slot 0'
      );
    }

    // C) Forced Zacian Dynamax is rejected cleanly
    {
      const eZacian = createRogueMon({
        speciesId: 'zacian',
        level: 60,
        customMoves: ['Iron Head'],
        fixedIv: 31,
      });
      const sess = new RogueBattleSession([p1], [eZacian], {
        kind: 'BOSS',
        isKeyBattle: true,
        battleRole: 'GYM_BOSS',
        enemyName: '苍响测试馆主',
        levelCap: 60,
        stage: 10,
        difficulty: 'BRUTAL',
        enabledGimmicks: ['dynamax'],
        enemyGimmicksEnabled: true,
        battleSeed: 'SANITIZER-ZACIAN-DMAX',
      });
      sess.setEnemyDecider({
        prepareTurn() {},
        resolveDecisionSync() {
          return { choice: 'move 1 dynamax', ms: 0, fallback: false, timedOut: false, nodesEvaluated: 1 };
        },
        async resolveDecision() {
          return this.resolveDecisionSync({} as never, () => 'default');
        },
        dispose() {},
      });
      const snap = sess.submitAction({ type: 'move', moveSlot: 1 });
      assert.equal(snap.enemyActive?.isDynamaxed, false, 'Zacian must never Dynamax');
    }
  });

  test('4. equipEnemyGimmickGear assigns distinct non-overlapping gimmick roles per enemy Pokémon', () => {
    const fakeRun = {
      seed: 'GEAR-PARITY-SEED',
      stage: 8,
      enemyGimmicksEnabled: true,
      enabledGimmicks: ['mega', 'zmove', 'dynamax', 'tera'],
    } as unknown as RunState;

    // 4-mon team: Ace Metagross (Mega), Charizard (G-Max or Z), Snorlax (G-Max or Z), Garchomp (Tera)
    const team = [
      createRogueMon({ speciesId: 'garchomp', level: 70, customMoves: ['Earthquake'], fixedIv: 31 }),
      createRogueMon({ speciesId: 'snorlax', level: 70, customMoves: ['Body Slam'], fixedIv: 31 }),
      createRogueMon({ speciesId: 'charizard', level: 70, customMoves: ['Flamethrower'], fixedIv: 31 }),
      createRogueMon({ speciesId: 'metagross', level: 70, customMoves: ['Meteor Mash'], fixedIv: 31 }),
    ];
    // Strip any pre-assigned teraType so we assert clean equipEnemyGimmickGear allocation
    team.forEach((m) => {
      m.teraType = undefined;
      m.gigantamax = false;
      m.item = '';
    });

    equipEnemyGimmickGear(team, fakeRun, 'Steel');

    // Metagross (Ace) gets Mega Stone and MUST NOT also get Tera Type or Gigantamax
    assert.equal(team[3].item, 'Metagrossite');
    assert.equal(team[3].teraType, undefined, 'Mega Ace must NOT be wasted as Tera carrier');
    assert.equal(team[3].gigantamax, false);

    // Every team member receives at most ONE gimmick assignment
    for (const mon of team) {
      const roles = [
        getGimmickRequirementForHeldItem(mon.item) === 'mega' ? 'mega' : null,
        getGimmickRequirementForHeldItem(mon.item) === 'zmove' ? 'zmove' : null,
        mon.gigantamax ? 'gmax' : null,
        mon.teraType ? 'tera' : null,
      ].filter(Boolean);
      assert.ok(roles.length <= 1, `${mon.speciesId} received conflicting gimmick roles: ${roles.join(', ')}`);
    }

    // All 4 roles should be distributed across the 4 distinct teammates!
    assert.equal(team.filter((m) => getGimmickRequirementForHeldItem(m.item) === 'mega').length, 1);
    assert.equal(team.filter((m) => getGimmickRequirementForHeldItem(m.item) === 'zmove').length, 1);
    assert.equal(team.filter((m) => Boolean(m.gigantamax)).length, 1);
    assert.equal(team.filter((m) => Boolean(m.teraType)).length, 1);

    // 1-mon team: Mega Stone carrier must NOT be overwritten by Z-Crystal, G-Max, or Tera
    const solo = [createRogueMon({ speciesId: 'charizard', level: 70, customMoves: ['Flamethrower'], fixedIv: 31 })];
    solo[0].teraType = undefined;
    solo[0].gigantamax = false;
    solo[0].item = '';
    equipEnemyGimmickGear(solo, fakeRun, 'Fire');
    assert.equal(getGimmickRequirementForHeldItem(solo[0].item), 'mega');
    assert.equal(solo[0].gigantamax, false);
    assert.equal(solo[0].teraType, undefined);
  });

  test('5. Different enemy Pokémon in a key battle can still trigger distinct enabled gimmicks (coexistence parity)', () => {
    const p1 = createRogueMon({ speciesId: 'blissey', level: 100, customMoves: ['Soft-Boiled'], fixedIv: 31 });
    const p2 = createRogueMon({ speciesId: 'chansey', level: 100, customMoves: ['Soft-Boiled'], fixedIv: 31 });
    const eZard = createRogueMon({
      speciesId: 'charizard',
      level: 60,
      item: 'Charizardite X',
      customMoves: ['Flamethrower'],
      fixedIv: 31,
    });
    const eChomp = createRogueMon({
      speciesId: 'garchomp',
      level: 60,
      teraType: 'Fire',
      customMoves: ['Dragon Claw'],
      fixedIv: 31,
    });
    const sess = new RogueBattleSession([p1, p2], [eZard, eChomp], {
      kind: 'BOSS',
      isKeyBattle: true,
      battleRole: 'GYM_BOSS',
      enemyName: '不同个体共存馆主',
      levelCap: 60,
      stage: 10,
      difficulty: 'BRUTAL',
      doubles: true,
      enabledGimmicks: ['mega', 'tera'],
      enemyGimmicksEnabled: true,
      battleSeed: 'ENEMY-DISTINCT-MON-COEXIST',
    });
    sess.setEnemyDecider({
      prepareTurn() {},
      resolveDecisionSync() {
        return {
          choice: 'move 1 +1 mega, move 1 +2 terastallize',
          ms: 0,
          fallback: false,
          timedOut: false,
          nodesEvaluated: 1,
        };
      },
      async resolveDecision() {
        return this.resolveDecisionSync({} as never, () => 'default');
      },
      dispose() {},
    });
    sess.submitAction({ type: 'move', moveSlot: 1 });
    const after = sess.submitAction({ type: 'move', moveSlot: 1 });
    assert.equal(after.enemyActives[0]?.speciesId, 'charizardmegax', 'Slot 0 Charizard should Mega Evolve');
    assert.equal(after.enemyActives[1]?.terastallizedType, 'Fire', 'Slot 1 Garchomp (distinct mon) may Terastallize');
  });
});

describe('Gym Leader Identity Masking & Sign Intel Reveal', () => {
  test('masks gym leader name in SIGN and BOSS enter-node until paid SIGN intel is bought', async (t) => {
    const store = new ProfileStore(':memory:');
    const app = await createGameServer(store, 'boss-mask-test-secret-0123456789abcdef', true);
    t.after(async () => {
      await app.close();
      store.close();
    });

    const profile = store.createGuest('BossMaskTester');
    const token = store.getOrCreateToken(profile.id);
    const headers = { 'x-profile-token': token };
    let seq = 1;
    const actionHeaders = (runId?: string) => {
      const rev = store.actions.revision(profile.id);
      const nonce = (seq++).toString(16).padStart(32, '0');
      return {
        ...headers,
        'x-action-id': `${rev}.${nonce}`,
        ...(runId !== undefined ? { 'x-run-id': runId } : {}),
      };
    };

    profile.safariSpeciesIds = ['mudkip'];
    store.saveProfile(profile);

    const startRes = await app.inject({
      method: 'POST',
      url: '/api/runs/once/start',
      headers: actionHeaders('none'),
      payload: {
        profileId: profile.id,
        starterSpeciesId: 'mudkip',
        seed: 'boss-mask-seed-1',
        difficulty: 'AVERAGE',
        battleFormat: 'SINGLES',
      },
    });
    assert.equal(startRes.statusCode, 200, startRes.body);
    const run = startRes.json().run as RunState;
    const bossNode = run.nodes.find((n) => n.roomType === 'BOSS');
    assert.ok(bossNode, 'Run must have a BOSS node');

    // Make a depth-0 SIGN node and also make BOSS directly reachable for testing unscouted BOSS entry
    const d0 = run.nodes.filter((n) => n.depth === 0);
    d0[0].roomType = 'SIGN';
    d0[0].subType = 'SIGN';
    const parentOfBoss = run.nodes.find((n) => n.nextIds.includes(bossNode.id))!;
    run.money = 2000;
    run.currentNodeId = parentOfBoss.id;
    run.completedNodeIds = [parentOfBoss.id];
    store.saveRun(run);

    // 1. Entering BOSS without buying SIGN intel must mask the leader's personal name
    const enterBossUnscouted = await app.inject({
      method: 'POST',
      url: `/api/runs/${profile.id}/once/enter-node`,
      headers: actionHeaders(run.id),
      payload: { nodeId: bossNode.id },
    });
    assert.equal(enterBossUnscouted.statusCode, 200, enterBossUnscouted.body);
    assert.equal(
      enterBossUnscouted.json().encounter.enemyName,
      '第1道馆馆主',
      'Unscouted BOSS must display generic 第1道馆馆主 without personal name'
    );

    // 2. Entering SIGN before paying must also mask bossName & hide trainerSprite
    const savedRun1 = store.getActiveRun(profile.id)!;
    savedRun1.activeNodeId = null;
    savedRun1.currentNodeId = null;
    savedRun1.completedNodeIds = [];
    store.saveRun(savedRun1);

    const enterSignUnpaid = await app.inject({
      method: 'POST',
      url: `/api/runs/${profile.id}/once/enter-node`,
      headers: actionHeaders(run.id),
      payload: { nodeId: d0[0].id },
    });
    assert.equal(enterSignUnpaid.statusCode, 200, enterSignUnpaid.body);
    assert.equal(enterSignUnpaid.json().signScout.bossName, '第1道馆馆主');
    assert.equal(enterSignUnpaid.json().signScout.trainerSprite, undefined);

    // 3. Paying for lead intel at SIGN reveals the real leader name & sprite in SIGN and BOSS
    const buyIntel = await app.inject({
      method: 'POST',
      url: `/api/runs/${profile.id}/once/sign-buy-intel`,
      headers: actionHeaders(run.id),
      payload: { target: 'lead' },
    });
    assert.equal(buyIntel.statusCode, 200, buyIntel.body);
    const revealedName: string = buyIntel.json().intel.bossName;
    assert.ok(revealedName.includes(' · '), `Expected paid SIGN intel to reveal leader name, got: ${revealedName}`);
    assert.ok(buyIntel.json().trainerSprite, 'Paid SIGN intel should reveal trainerSprite');

    const savedRun2 = store.getActiveRun(profile.id)!;
    savedRun2.activeNodeId = null;
    savedRun2.currentNodeId = parentOfBoss.id;
    savedRun2.completedNodeIds = [parentOfBoss.id];
    store.saveRun(savedRun2);

    const enterBossScouted = await app.inject({
      method: 'POST',
      url: `/api/runs/${profile.id}/once/enter-node`,
      headers: actionHeaders(run.id),
      payload: { nodeId: bossNode.id },
    });
    assert.equal(enterBossScouted.statusCode, 200, enterBossScouted.body);
    assert.equal(
      enterBossScouted.json().encounter.enemyName,
      revealedName,
      'Scouted BOSS should reveal the paid SIGN leader name'
    );
  });
});

describe('GBA Move Tutor Parity & Balance Patch Table', () => {
  test('Swampert gains Wave Crash via balance patch and accesses full GBA non-TM/TR tutor pool (Waterfall, Liquidation, Wave Crash)', async (t) => {
    // 1. Balance patch learnset compatibility (propagates to Mega form via baseSpecies)
    assert.equal(canSpeciesLearnMove('swampert', 'waterfall'), true);
    assert.equal(canSpeciesLearnMove('swampert', 'wavecrash'), true);
    assert.equal(canSpeciesLearnMove('swampertmega', 'wavecrash'), true);
    assert.ok(
      TR_CANDIDATE_CATALOG.some((t) => t.moveId === 'wavecrash' && t.tier === 3),
      'TR_CANDIDATE_CATALOG must include Wave Crash (Tier 3)'
    );

    // 2. Hub Tutor exclusion (only 50 fixed TM_CATALOG excluded; no 28-move truncation)
    const swampert = createRogueMon({ speciesId: 'swampert', level: 50 });
    swampert.moves = [];
    const hubTutorIds = new Set(getSpeciesTutorMoves(swampert, PERMANENT_TM_MOVE_IDS).map((m) => m.id));
    assert.ok(hubTutorIds.has('waterfall'), 'Hub Tutor must offer Waterfall');
    assert.ok(hubTutorIds.has('liquidation'), 'Hub Tutor must offer Liquidation');
    assert.ok(hubTutorIds.has('wavecrash'), 'Hub Tutor must offer Wave Crash from balance patch');
    assert.ok(hubTutorIds.has('rockslide'), 'Hub Tutor must offer Rock Slide');
    assert.ok(!hubTutorIds.has('earthquake'), 'Fixed permanent TM Earthquake stays in TM system, not Tutor');
    assert.ok(!hubTutorIds.has('surf'), 'Fixed permanent TM Surf stays in TM system, not Tutor');
    assert.ok(hubTutorIds.size > 28, `Full GBA tutor pool must not be truncated to 28 (got ${hubTutorIds.size})`);

    // 3. In-Run Tutor exclusion (50 permanent TMs + current run's 50 TRs excluded; non-rolled TR moves fall back to Tutor)
    const runExcludeA = buildTutorExcludeSet(['waterfall', 'rockslide']);
    const runTutorA = new Set(getSpeciesTutorMoves(swampert, runExcludeA).map((m) => m.id));
    assert.ok(!runTutorA.has('waterfall'), 'Move rolled into current run TR pool is sold as TR, excluded from Tutor');
    assert.ok(runTutorA.has('wavecrash'), 'Move NOT in current run TR pool is directly teachable at Reststop Tutor');
    assert.ok(runTutorA.has('liquidation'), 'Non-TR Liquidation is directly teachable at Reststop Tutor');

    // 4. End-to-end Hub Dojo legal moves API exposes Waterfall & Wave Crash for Swampert
    const store = new ProfileStore(':memory:');
    const app = await createGameServer(store, 'balance-patch-test-secret-0123456789abcdef', true);
    t.after(async () => {
      await app.close();
      store.close();
    });
    const profile = store.createGuest('巨沼测试');
    const token = store.getOrCreateToken(profile.id);
    profile.townDistricts = ['town_square', 'market', 'school'];
    profile.hubUpgrades = ['town_square_dojo'];
    const monEntry = {
      uid: 'mon_swampert_test',
      speciesId: 'swampert',
      caughtAt: new Date().toISOString(),
      hubLevel: 50,
    };
    profile.safariMons = [monEntry];
    store.saveProfile(profile);

    const res = await app.inject({
      method: 'GET',
      url: `/api/profile/${profile.id}/town/dojo-moves/${monEntry.uid}`,
      headers: { 'x-profile-token': token },
    });
    assert.equal(res.statusCode, 200, res.body);
    const moveIds = new Set<string>((res.json().moves as Array<{ id: string }>).map((m) => m.id));
    assert.ok(moveIds.has('waterfall'), 'Dojo API must expose Waterfall for Swampert');
    assert.ok(moveIds.has('wavecrash'), 'Dojo API must expose Wave Crash for Swampert');
    assert.ok(moveIds.has('liquidation'), 'Dojo API must expose Liquidation for Swampert');
  });

  test('Pokémon Champions full balance patch: learnsets, move stats/flags/target, and live ability reworks (Toxic Boost, Stalwart, Flash Fire)', () => {
    // 1. Learnset additions across all patched species
    const expectedLearns: Array<[string, string]> = [
      ['swampert', 'wavecrash'],
      ['swampertmega', 'wavecrash'],
      ['barbaracle', 'closecombat'],
      ['barbaraclemega', 'closecombat'],
      ['emboar', 'slackoff'],
      ['beedrill', 'roost'],
      ['hydreigon', 'roost'],
      ['emolga', 'tailwind'],
      ['vaporeon', 'playrough'],
      ['jolteon', 'playrough'],
      ['flareon', 'playrough'],
      ['espeon', 'playrough'],
      ['umbreon', 'playrough'],
      ['umbreon', 'wonderroom'],
      ['leafeon', 'playrough'],
      ['glaceon', 'playrough'],
      ['annihilape', 'psychup'],
      ['rotomwash', 'psychup'],
      ['rotomheat', 'psychup'],
    ];
    for (const [sp, mv] of expectedLearns) {
      assert.equal(canSpeciesLearnMove(sp, mv), true, `${sp} must learn ${mv} via balance patch`);
    }

    // 2. Move numerical, PP, flag & target overrides
    assert.equal(makeMoveSlot('screech')?.accuracy, 100);
    assert.equal(makeMoveSlot('metalsound')?.accuracy, 100);
    assert.equal(makeMoveSlot('steelwing')?.accuracy, 100);
    assert.equal(makeMoveSlot('frostbreath')?.accuracy, 100);
    assert.equal(makeMoveSlot('rockslide')?.accuracy, 95);
    assert.equal(SimDex.moves.get('rockslide').secondary?.chance, 20);
    assert.equal(Boolean(SimDex.moves.get('doubleshock').flags?.punch), true);
    assert.equal(SimDex.moves.get('milkdrink').target, 'adjacentAllyOrSelf');
    assert.equal(makeMoveSlot('wish')?.maxPp, 8);
    assert.equal(makeMoveSlot('strengthsap')?.maxPp, 8);

    // 3. Live Battle: Toxic Boost 2.0x physical multiplier (not legacy 1.5x)
    const runZangooseHit = (poisoned: boolean) => {
      const zang = createRogueMon({
        speciesId: 'zangoose',
        level: 50,
        ability: 'Toxic Boost',
        nature: 'Adamant',
        customMoves: ['bodyslam'],
      });
      zang.ivs = { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 };
      if (poisoned) zang.status = 'psn';
      const wall = createRogueMon({
        speciesId: 'regirock',
        level: 50,
        ability: 'Clear Body',
        nature: 'Impish',
        customMoves: ['splash'],
      });
      wall.ivs = { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 };
      const sess = new RogueBattleSession([zang], [wall], {
        kind: 'TRAINER',
        enemyName: 'PatchTest',
        levelCap: 50,
        stage: 3,
        battleSeed: 'TOXIC-BOOST-2X',
      });
      const beforeHp = sess.getSnapshot().enemyActive.hp;
      sess.submitAction({ type: 'move', moveSlot: 1 });
      const afterHp = sess.getSnapshot().enemyActive.hp;
      return beforeHp - afterHp;
    };
    const normalDmg = runZangooseHit(false);
    const boostedDmg = runZangooseHit(true);
    const ratio = boostedDmg / Math.max(1, normalDmg);
    assert.ok(ratio >= 1.85 && ratio <= 2.15, `Toxic Boost must deal ~2.0x damage (got ${boostedDmg}/${normalDmg} = ${ratio.toFixed(2)}x)`);

    // 4. Live Battle: Stalwart bypasses opponent's Substitute directly
    const duraludon = createRogueMon({
      speciesId: 'duraludon',
      level: 50,
      ability: 'Stalwart',
      nature: 'Modest',
      customMoves: ['flashcannon'],
    });
    duraludon.ivs = { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 };
    const subFoe = createRogueMon({
      speciesId: 'electrode',
      level: 50,
      ability: 'Soundproof',
      nature: 'Timid',
      customMoves: ['splash'],
    });
    subFoe.ivs = { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 };
    const stalwartSess = new RogueBattleSession([duraludon], [subFoe], {
      kind: 'TRAINER',
      enemyName: 'SubTester',
      levelCap: 50,
      stage: 3,
      battleSeed: 'STALWART-SUB',
    });
    const stalwartBattle = (stalwartSess as unknown as { battle: { p2: { active: Array<{ hp: number; maxhp: number; addVolatile: (v: string) => void; volatiles: Record<string, unknown> }> } } }).battle;
    const foeSim = stalwartBattle.p2.active[0];
    foeSim.addVolatile('substitute');
    const hpBeforeSubBypass = foeSim.hp;
    stalwartSess.submitAction({ type: 'move', moveSlot: 1 });
    assert.ok(foeSim.hp < hpBeforeSubBypass, `Stalwart Flash Cannon must bypass Substitute and damage HP directly (${foeSim.hp} vs ${hpBeforeSubBypass})`);
    assert.ok(Boolean(foeSim.volatiles.substitute), 'Substitute itself should remain intact when bypassed');

    // 5. Live Battle: Flash Fire -> Fire Boost persists after Mega Evolution
    const runHoundoomFire = (preTriggerFlashFire: boolean) => {
      const hound = createRogueMon({
        speciesId: 'houndoom',
        level: 50,
        ability: 'Flash Fire',
        nature: 'Timid',
        item: 'Houndoominite',
        customMoves: ['flamethrower'],
      });
      hound.ivs = { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 };
      const target = createRogueMon({
        speciesId: 'snorlax',
        level: 50,
        ability: 'Immunity',
        nature: 'Calm',
        customMoves: ['splash'],
      });
      target.ivs = { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 };
      const sess = new RogueBattleSession([hound], [target], {
        kind: 'TRAINER',
        enemyName: 'MegaFireTest',
        levelCap: 50,
        stage: 3,
        battleSeed: 'FLASH-FIRE-MEGA',
        enabledGimmicks: ['mega'],
      });
      if (preTriggerFlashFire) {
        const b = (sess as unknown as { battle: { p1: { active: Array<{ addVolatile: (v: string) => void }> }; runEvent: (e: string) => void } }).battle;
        b.p1.active[0].addVolatile('flashfire');
        b.runEvent('BeforeTurn');
      }
      const beforeHp = sess.getSnapshot().enemyActive.hp;
      sess.submitAction({ type: 'move', moveSlot: 1, gimmick: 'mega' });
      const afterHp = sess.getSnapshot().enemyActive.hp;
      assert.equal(sess.getSnapshot().playerActive.speciesId, 'houndoommega', 'Houndoom must have Mega Evolved');
      return beforeHp - afterHp;
    };
    const baseMegaDmg = runHoundoomFire(false);
    const boostedMegaDmg = runHoundoomFire(true);
    const ffRatio = boostedMegaDmg / Math.max(1, baseMegaDmg);
    assert.ok(ffRatio >= 1.35 && ffRatio <= 1.65, `Flash Fire Fire Boost must persist after Mega Evolution (~1.5x, got ${boostedMegaDmg}/${baseMegaDmg} = ${ffRatio.toFixed(2)}x)`);

    // 6. Live Doubles Battle: Milk Drink heals ally via adjacentAllyOrSelf
    const gogoat = createRogueMon({
      speciesId: 'gogoat',
      level: 50,
      ability: 'Sap Sipper',
      customMoves: ['milkdrink'],
    });
    const injuredAlly = createRogueMon({
      speciesId: 'snorlax',
      level: 50,
      ability: 'Immunity',
      customMoves: ['splash'],
    });
    injuredAlly.currentHp = Math.floor(injuredAlly.maxHp * 0.25);
    const foe1 = createRogueMon({ speciesId: 'magikarp', level: 50, customMoves: ['splash'] });
    const foe2 = createRogueMon({ speciesId: 'magikarp', level: 50, customMoves: ['splash'] });
    const dblSess = new RogueBattleSession([gogoat, injuredAlly], [foe1, foe2], {
      kind: 'TRAINER',
      enemyName: 'MilkTest',
      levelCap: 50,
      stage: 3,
      battleSeed: 'MILK-ALLY',
      doubles: true,
    });
    const allyHpBefore = dblSess.getSnapshot().playerActives![1].hp;
    dblSess.submitAction({ type: 'move', moveSlot: 1, targetSlot: -2 });
    dblSess.submitAction({ type: 'move', moveSlot: 1 });
    const allyHpAfter = dblSess.getSnapshot().playerActives![1].hp;
    assert.ok(allyHpAfter > allyHpBefore, `Milk Drink targeting ally (-2) must heal ally (${allyHpBefore} -> ${allyHpAfter})`);
  });
});

describe('Emerald Rogue Patch Mode (Revised Mode)', () => {
  test('Full upstream dataset (825 species, 95 moves) is strictly isolated from Standard Mode', () => {
    assert.equal(Object.keys(PATCH_MODE_SPECIES).length, 825);
    assert.equal(Object.keys(PATCH_MODE_MOVES).length, 95);

    // Flygon: Standard Ground/Dragon (80/100/80/80/80/100, Levitate) vs Patch Bug/Dragon (90/110/85/130/85/100, Compound Eyes)
    assert.deepEqual(getEffectiveSpeciesTypes('flygon', false), ['Ground', 'Dragon']);
    assert.deepEqual(getEffectiveSpeciesTypes('flygon', true), ['Bug', 'Dragon']);
    assert.equal(getEffectiveSpeciesBaseStats('flygon', false).spa, 80);
    assert.equal(getEffectiveSpeciesBaseStats('flygon', true).spa, 130);
    assert.equal(getEffectiveSpeciesAbilities('flygon', false)[0], 'Levitate');
    assert.equal(getEffectiveSpeciesAbilities('flygon', true).H, 'Compound Eyes');
    assert.equal(canSpeciesLearnMove('flygon', 'quiverdance', false), false);
    assert.equal(canSpeciesLearnMove('flygon', 'quiverdance', true), true);

    // Sunflora: Grass -> Grass/Fire, Seed Sower; Swampert: gains Water Veil (H) + Toxic/Scald
    assert.deepEqual(getEffectiveSpeciesTypes('sunflora', false), ['Grass']);
    assert.deepEqual(getEffectiveSpeciesTypes('sunflora', true), ['Grass', 'Fire']);
    assert.equal(getEffectiveSpeciesAbilities('sunflora', true).H, 'Seed Sower');
    assert.equal(getEffectiveSpeciesAbilities('swampert', true).H, 'Water Veil');
    assert.equal(canSpeciesLearnMove('swampert', 'scald', true), true);

    // Revised moves strictly isolated per-call
    assert.equal(makeMoveSlot('rockclimb', false)?.type, 'Normal');
    assert.equal(makeMoveSlot('rockclimb', false)?.basePower, 90);
    assert.equal(makeMoveSlot('rockclimb', true)?.type, 'Rock');
    assert.equal(makeMoveSlot('rockclimb', true)?.basePower, 80);
    assert.equal(makeMoveSlot('cut', false)?.type, 'Normal');
    assert.equal(makeMoveSlot('cut', true)?.type, 'Grass');
    assert.equal(makeMoveSlot('cut', true)?.basePower, 60);
    assert.equal(makeMoveSlot('recover', false)?.maxPp, 5);
    assert.equal(makeMoveSlot('recover', true)?.maxPp, 10);

    // Evolution simplifications (Deino Lv.38 instead of Lv.50; Eevee -> Sylveon via Shiny Stone)
    const deino38 = createRogueMon({ speciesId: 'deino', level: 38, patchMode: true });
    assert.deepEqual(getEligibleEvolutionIds('deino', 38, deino38, false), []);
    assert.deepEqual(getEligibleEvolutionIds('deino', 38, deino38, true), ['zweilous']);
    const eeveePatchItems = getItemEvolutionsForMon('eevee', true);
    assert.ok(
      eeveePatchItems.some((e) => e.targetSpeciesId === 'sylveon' && e.itemId === 'shiny-stone'),
      'Patch Mode must allow Eevee -> Sylveon via Shiny Stone'
    );
    const diff = getSpeciesPatchDiffSummary('flygon');
    assert.ok(diff && diff.typesChanged && diff.statsChanged && diff.abilitiesChanged);
  });

  test('Live Patch Mode battle applies revised types/stats/moves/Frostbite with zero leakage to subsequent Standard battle', () => {
    const patchFlygon = createRogueMon({
      speciesId: 'flygon',
      level: 50,
      nature: 'Modest',
      customMoves: ['bugbuzz', 'rockclimb', 'cut', 'recover'],
      patchMode: true,
    });
    patchFlygon.ivs = { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 };
    const wall = createRogueMon({
      speciesId: 'blissey',
      level: 50,
      nature: 'Calm',
      ability: 'Natural Cure',
      customMoves: ['splash'],
      patchMode: true,
    });
    wall.ivs = { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 };

    const patchSess = new RogueBattleSession([patchFlygon], [wall], {
      kind: 'TRAINER',
      enemyName: 'PatchBattle',
      levelCap: 50,
      stage: 4,
      battleSeed: 'PATCH-LIVE-1',
      patchMode: true,
    });
    const pSnap = patchSess.getSnapshot();
    assert.deepEqual(pSnap.playerActive.types, ['Bug', 'Dragon']);
    assert.equal(pSnap.playerActive.isRevised, true);
    assert.equal(pSnap.availableMoves[1]?.type, 'Rock');
    assert.equal(pSnap.availableMoves[1]?.basePower, 80);
    assert.equal(pSnap.availableMoves[2]?.type, 'Grass');
    assert.equal(pSnap.availableMoves[2]?.basePower, 60);
    assert.equal(pSnap.availableMoves[3]?.maxPp, 10);

    // Check Frostbite halves SpA and inflicts 1/16 EoT chip, while Ice-types are immune
    const runSpecialAttack = (withFrostbite: boolean) => {
      const attacker = createRogueMon({
        speciesId: 'alakazam',
        level: 50,
        nature: 'Modest',
        ability: 'Synchronize',
        customMoves: ['psychic'],
        patchMode: true,
      });
      attacker.ivs = { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 };
      const defender = createRogueMon({
        speciesId: 'snorlax',
        level: 50,
        nature: 'Calm',
        ability: 'Immunity',
        customMoves: ['splash'],
        patchMode: true,
      });
      defender.ivs = { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 };
      const sess = new RogueBattleSession([attacker], [defender], {
        kind: 'TRAINER',
        enemyName: 'FrostbiteTest',
        levelCap: 50,
        stage: 3,
        battleSeed: 'PATCH-FROSTBITE-1',
        patchMode: true,
      });
      const b = (sess as unknown as {
        battle: {
          p1: { active: Array<{ hp: number; maxhp: number; fullname: string }> };
          __patchFrostbittenMons?: Set<unknown>;
        };
      }).battle;
      if (withFrostbite) {
        b.__patchFrostbittenMons?.add(b.p1.active[0]);
      }
      const defBefore = sess.getSnapshot().enemyActive.hp;
      const atkBefore = sess.getSnapshot().playerActive.hp;
      sess.submitAction({ type: 'move', moveSlot: 1 });
      const afterSnap = sess.getSnapshot();
      return {
        dmg: defBefore - afterSnap.enemyActive.hp,
        selfChip: atkBefore - afterSnap.playerActive.hp,
        hasFrostbiteBadge: Boolean(afterSnap.playerActive.volatiles?.some((v) => v.id === 'frostbite')),
      };
    };
    const normalSp = runSpecialAttack(false);
    const frostSp = runSpecialAttack(true);
    assert.ok(frostSp.hasFrostbiteBadge, 'Frostbitten active mon must expose frostbite volatile badge');
    assert.ok(frostSp.selfChip > 0, `Frostbite must deal 1/16 maxHP end-of-turn chip (got ${frostSp.selfChip})`);
    const fbRatio = frostSp.dmg / Math.max(1, normalSp.dmg);
    assert.ok(
      fbRatio >= 0.42 && fbRatio <= 0.58,
      `Frostbite must halve Special Attack damage (~0.5x, got ${frostSp.dmg}/${normalSp.dmg} = ${fbRatio.toFixed(2)}x)`
    );

    // Immediately run a Standard battle to verify ZERO global mutation leakage
    const stdFlygon = createRogueMon({
      speciesId: 'flygon',
      level: 50,
      nature: 'Modest',
      customMoves: ['bugbuzz', 'rockclimb', 'cut', 'recover'],
      patchMode: false,
    });
    const stdSess = new RogueBattleSession([stdFlygon], [createRogueMon({ speciesId: 'blissey', level: 50, customMoves: ['splash'] })], {
      kind: 'TRAINER',
      enemyName: 'StdBattle',
      levelCap: 50,
      stage: 4,
      battleSeed: 'STD-AFTER-PATCH',
      patchMode: false,
    });
    const sSnap = stdSess.getSnapshot();
    assert.deepEqual(sSnap.playerActive.types, ['Ground', 'Dragon']);
    assert.equal(Boolean(sSnap.playerActive.isRevised), false);
    assert.equal(sSnap.availableMoves[1]?.type, 'Normal');
    assert.equal(sSnap.availableMoves[2]?.type, 'Normal');
    assert.equal(sSnap.availableMoves[2]?.basePower, 50);
    assert.equal(sSnap.availableMoves[3]?.maxPp, 5);
  });

  test('End-to-end API: profile patch-mode toggle updates Hub Dojo and freezes onto started run', async (t) => {
    const store = new ProfileStore(':memory:');
    const app = await createGameServer(store, 'patch-mode-e2e-secret-0123456789abcdef', true);
    t.after(async () => {
      await app.close();
      store.close();
    });

    const profile = store.createGuest('补丁测试员');
    const profileToken = store.getOrCreateToken(profile.id);
    const prof = store.get(profile.id)!;
    const flygonMon = createRogueMon({ speciesId: 'flygon', level: 50 });
    prof.safariMons = [
      {
        uid: 'pc_flygon_patch',
        speciesId: 'flygon',
        dexNum: flygonMon.dexNum,
        name: flygonMon.name,
        nature: 'Timid',
        ability: 'Compound Eyes',
        ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 },
        shiny: false,
        pokeball: 'poke-ball',
        caughtAt: new Date().toISOString(),
        hubLevel: 65,
      },
    ];
    prof.safariSpeciesIds = ['flygon'];
    prof.hasClaimedInitialStarter = true;
    prof.preferredStarterSpeciesId = 'flygon';
    prof.preferredStarterUid = 'pc_flygon_patch';
    store.saveProfile(prof);

    // 1. Standard Mode Hub Dojo does NOT offer Quiver Dance for Flygon
    const stdDojo = await app.inject({
      method: 'GET',
      url: `/api/profile/${profile.id}/town/dojo-moves/pc_flygon_patch`,
      headers: { 'x-profile-token': profileToken },
    });
    assert.equal(stdDojo.statusCode, 200);
    assert.equal(
      (stdDojo.json().moves as Array<{ id: string }>).some((m) => m.id === 'quiverdance'),
      false
    );

    // 2. Toggle Patch Mode ON via API -> Hub Dojo immediately exposes Quiver Dance
    const toggleOn = await app.inject({
      method: 'POST',
      url: `/api/profile/${profile.id}/patch-mode`,
      headers: { 'x-profile-token': profileToken },
      payload: { patchMode: true },
    });
    assert.equal(toggleOn.statusCode, 200);
    assert.equal(toggleOn.json().profile.patchMode, true);

    const patchDojo = await app.inject({
      method: 'GET',
      url: `/api/profile/${profile.id}/town/dojo-moves/pc_flygon_patch`,
      headers: { 'x-profile-token': profileToken },
    });
    assert.equal(patchDojo.statusCode, 200);
    assert.equal(
      (patchDojo.json().moves as Array<{ id: string }>).some((m) => m.id === 'quiverdance'),
      true,
      'Patch Mode Hub Dojo must offer Quiver Dance for Flygon'
    );

    // 3. Start run -> freezes run.patchMode = true, Flygon keeps Compound Eyes & Bug/Dragon
    const startRes = await app.inject({
      method: 'POST',
      url: '/api/runs/once/start',
      headers: {
        'x-profile-token': profileToken,
        'x-action-id': `${store.actions.revision(profile.id)}.${'1'.padStart(32, '0')}`,
        'x-run-id': 'none',
      },
      payload: {
        profileId: profile.id,
        starterSpeciesId: 'flygon',
        starterUid: 'pc_flygon_patch',
        difficulty: 'AVERAGE',
        battleFormat: 'SINGLES',
        pokedexVariant: 'POKEDEX_VARIANT_ROGUE_MODERN',
      },
    });
    assert.equal(startRes.statusCode, 200, startRes.body);
    const startedRun = startRes.json().run;
    assert.equal(startedRun.patchMode, true);
    assert.deepEqual(startedRun.party[0].types, ['Bug', 'Dragon']);
    assert.equal(startedRun.party[0].ability, 'Compound Eyes');

    // 4. Toggling profile.patchMode OFF mid-run does NOT alter active run.patchMode
    const toggleOff = await app.inject({
      method: 'POST',
      url: `/api/profile/${profile.id}/patch-mode`,
      headers: { 'x-profile-token': profileToken },
      payload: { patchMode: false },
    });
    assert.equal(toggleOff.statusCode, 200);
    assert.equal(toggleOff.json().profile.patchMode, false);
    assert.equal(store.getActiveRun(profile.id)?.patchMode, true, 'In-progress run must stay locked to Patch Mode');
  });

  test('Gameshow stat & ability quizzes exclude Patch-Mode-revised species to prevent cross-mode disputes', () => {
    for (let i = 0; i < 60; i++) {
      const statSuite = generateGameshowQuizSuite(`GS-NO-CONFLICT-STAT-${i}`, 'POKEDEX_VARIANT_ROGUE_MODERN', 3, 'stat', true);
      for (const round of statSuite) {
        for (const opt of round.options) {
          assert.equal(
            Boolean(PATCH_MODE_SPECIES[opt.speciesId]?.bs),
            false,
            `Stat quiz must exclude base-stat-revised species ${opt.speciesId}`
          );
        }
      }
      const abSuite = generateGameshowQuizSuite(`GS-NO-CONFLICT-AB-${i}`, 'POKEDEX_VARIANT_ROGUE_MODERN', 3, 'ability', true);
      for (const round of abSuite) {
        for (const opt of round.options) {
          assert.equal(
            Boolean(PATCH_MODE_SPECIES[opt.speciesId]?.ab),
            false,
            `Ability quiz must exclude ability-revised species ${opt.speciesId}`
          );
        }
      }
    }
  });

  test('Hub rare_mastery equipment items (Mega Stones / Z-Crystals / Legend items) are buy-once permanent unlocks reusable across all PC partners', async (t) => {
    const store = new ProfileStore(':memory:');
    const app = await createGameServer(store, 'perm-rare-item-secret-0123456789abcdef', true);
    t.after(async () => {
      await app.close();
      store.close();
    });

    const profile = store.createGuest('永久稀有测试');
    const token = store.getOrCreateToken(profile.id);
    const prof = store.get(profile.id)!;
    prof.money = 200000;
    prof.townDistricts = ['marts'];
    prof.hubUpgrades = ['town_marts_enhancers', 'town_marts_held'];
    prof.unlockedShopItems = ['charizarditex', 'firiumz', 'rustedsword', 'terashard_fire', 'max_mushrooms'];
    const zardA = createRogueMon({ speciesId: 'charizard', level: 50 });
    const zardB = createRogueMon({ speciesId: 'charizard', level: 50 });
    prof.safariMons = [
      {
        uid: 'pc_zard_a',
        speciesId: 'charizard',
        dexNum: zardA.dexNum,
        name: zardA.name,
        nature: 'Jolly',
        ability: 'Blaze',
        ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 },
        shiny: false,
        pokeball: 'poke-ball',
        caughtAt: new Date().toISOString(),
      },
      {
        uid: 'pc_zard_b',
        speciesId: 'charizard',
        dexNum: zardB.dexNum,
        name: zardB.name,
        nature: 'Adamant',
        ability: 'Blaze',
        ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 },
        shiny: true,
        pokeball: 'poke-ball',
        caughtAt: new Date().toISOString(),
      },
    ];
    store.saveProfile(prof);

    // 1. Catalog marks Mega/Z/Legend as reusable + maxOwned=1; Tera Shards & Max Mushrooms stay multi-buy
    const cat = buildHubMartCatalog(prof);
    const megaEntry = cat.find((e) => e.id === 'hub_rare_charizarditex');
    const zEntry = cat.find((e) => e.id === 'hub_rare_firiumz');
    const swordEntry = cat.find((e) => e.id === 'hub_rare_rustedsword');
    const teraEntry = cat.find((e) => e.id === 'hub_rare_terashard_fire');
    const mushEntry = cat.find((e) => e.id === 'hub_rare_max_mushrooms');
    assert.equal(megaEntry?.reusable, true);
    assert.equal(megaEntry?.maxOwned, 1);
    assert.equal(zEntry?.reusable, true);
    assert.equal(zEntry?.maxOwned, 1);
    assert.equal(swordEntry?.reusable, true);
    assert.equal(swordEntry?.maxOwned, 1);
    assert.equal(teraEntry?.maxOwned, undefined);
    assert.equal(mushEntry?.maxOwned, undefined);

    let seq = 1;
    const actionHeaders = () => ({
      'x-profile-token': token,
      'x-action-id': `${store.actions.revision(profile.id)}.${(seq++).toString(16).padStart(32, '0')}`,
    });

    // 2. Buy Mega Stone once -> succeeds; trying to buy again -> 400 blocked
    const buy1 = await app.inject({
      method: 'POST',
      url: `/api/profile/${profile.id}/once/hub-mart/buy`,
      headers: actionHeaders(),
      payload: { entryId: 'hub_rare_charizarditex', quantity: 5 },
    });
    assert.equal(buy1.statusCode, 200, buy1.body);
    assert.equal(buy1.json().boughtQty, 1);
    assert.equal(buy1.json().profile.hubBag.heldItems.charizarditex, 1);

    const buy2 = await app.inject({
      method: 'POST',
      url: `/api/profile/${profile.id}/once/hub-mart/buy`,
      headers: actionHeaders(),
      payload: { entryId: 'hub_rare_charizarditex', quantity: 1 },
    });
    assert.equal(buy2.statusCode, 400, 'Second purchase of permanent Mega Stone must be rejected');

    // 3. Equip on Partner A -> hubBag still retains 1; Equip on Partner B -> BOTH wear it simultaneously!
    const eqA = await app.inject({
      method: 'POST',
      url: `/api/profile/${profile.id}/partner/equip-item`,
      headers: { 'x-profile-token': token },
      payload: { monUid: 'pc_zard_a', itemId: 'charizarditex' },
    });
    assert.equal(eqA.statusCode, 200, eqA.body);
    assert.equal(eqA.json().profile.hubBag.heldItems.charizarditex, 1);

    const eqB = await app.inject({
      method: 'POST',
      url: `/api/profile/${profile.id}/partner/equip-item`,
      headers: { 'x-profile-token': token },
      payload: { monUid: 'pc_zard_b', itemId: 'charizarditex' },
    });
    assert.equal(eqB.statusCode, 200, eqB.body);
    const updatedMons = eqB.json().profile.safariMons as Array<{ uid: string; item?: string }>;
    assert.equal(updatedMons.find((m) => m.uid === 'pc_zard_a')?.item, 'Charizardite X');
    assert.equal(updatedMons.find((m) => m.uid === 'pc_zard_b')?.item, 'Charizardite X');
    assert.equal(eqB.json().profile.hubBag.heldItems.charizarditex, 1);

    // 4. Unequip Partner A -> hubBag stays capped at 1 (never inflates to 2)
    const uneqA = await app.inject({
      method: 'POST',
      url: `/api/profile/${profile.id}/partner/equip-item`,
      headers: { 'x-profile-token': token },
      payload: { monUid: 'pc_zard_a', itemId: '' },
    });
    assert.equal(uneqA.statusCode, 200, uneqA.body);
    assert.equal(uneqA.json().profile.hubBag.heldItems.charizarditex, 1);

    // 5. Legacy compatibility: even if hubBag.heldItems.charizarditex was 0 while Partner B had it equipped,
    // catalog still marks ownedQty=1 and Partner A can equip it directly
    const legacyProf = store.get(profile.id)!;
    delete legacyProf.hubBag!.heldItems.charizarditex;
    store.saveProfile(legacyProf);
    const legacyCat = buildHubMartCatalog(legacyProf);
    assert.equal(legacyCat.find((e) => e.id === 'hub_rare_charizarditex')?.ownedQty, 1);
    const legacyEq = await app.inject({
      method: 'POST',
      url: `/api/profile/${profile.id}/partner/equip-item`,
      headers: { 'x-profile-token': token },
      payload: { monUid: 'pc_zard_a', itemId: 'charizarditex' },
    });
    assert.equal(legacyEq.statusCode, 200, legacyEq.body);
    assert.equal(legacyEq.json().profile.hubBag.heldItems.charizarditex, 1);

    // 6. Run bag snapshot clamps permanent rare held item qty to 1
    const snapBag = createRunBagFromHubSnapshot({
      ...createEmptyHubBag(),
      heldItems: { charizarditex: 3, leftovers: 2 },
    });
    assert.equal(snapBag.heldItems?.charizarditex, 1);
    assert.equal(snapBag.heldItems?.leftovers, 2);
  });

  test('Patch Mode parity: move preview PP, reachable level evo, post-trainer EV HP, Tera type & Unique offer', () => {
    // 1. getMoveLearnPreview respects Patch Mode maxPp overrides (e.g. Recover 5 -> 10)
    const stdRecover = getMoveLearnPreview('recover', false);
    const patchRecover = getMoveLearnPreview('recover', true);
    assert.ok(stdRecover && patchRecover);
    assert.equal(stdRecover.maxPp, 5);
    assert.equal(patchRecover.maxPp, 10);

    // 2. isReachableLevelEvolution respects Patch Mode level evos (e.g. Eevee -> Espeon at Lv.20)
    assert.equal(isReachableLevelEvolution('eevee', 'espeon', 20, undefined, 2, false), false);
    assert.equal(isReachableLevelEvolution('eevee', 'espeon', 20, undefined, 2, true), true);

    // 3. createRogueMon uses effective Patch Mode primary type for default Tera Type & preserves HP on EV gain
    const patchFlygon = createRogueMon({ speciesId: 'flygon', level: 50, nature: 'Adamant', patchMode: true });
    assert.deepEqual(patchFlygon.types, ['Bug', 'Dragon']);
    assert.equal(patchFlygon.teraType, 'Bug');

    // Find a Patch Mode species with boosted HP base stat and verify post-trainer EV gain does not regress maxHp
    const hpBoostedId = Object.keys(PATCH_MODE_SPECIES).find((id) => {
      const stdBs = getEffectiveSpeciesBaseStats(id, false);
      const patchBs = getEffectiveSpeciesBaseStats(id, true);
      return patchBs.hp > stdBs.hp + 5;
    });
    assert.ok(hpBoostedId, 'Expected at least one Patch Mode species with boosted HP base stat');
    const hpMon = createRogueMon({ speciesId: hpBoostedId!, level: 50, nature: 'Hardy', patchMode: true });
    const beforeHp = hpMon.maxHp;
    const evGained = applyPostTrainerNatureEvGain(hpMon, true);
    assert.ok(evGained > 0);
    assert.ok(hpMon.maxHp >= beforeHp, `Patch Mode maxHp must not regress on EV gain (${beforeHp} -> ${hpMon.maxHp})`);

    // 4. buildUniqueMonFromOffer propagates patchMode to created Unique individual
    const uniqueFlygon = buildUniqueMonFromOffer(
      {
        id: 'u_patch_flygon',
        speciesId: 'flygon',
        dexNum: 330,
        name: 'Flygon',
        rarity: 'EXOTIC',
        titleZh: '沙漠蜻蜓',
        exoticAbility: 'Compound Eyes',
        exoticMoveIds: ['recover'],
        nature: 'Timid',
        runsRemaining: 1,
        lockCost: 0,
        locked: true,
      },
      { level: 40, patchMode: true }
    );
    assert.deepEqual(uniqueFlygon.types, ['Bug', 'Dragon']);
    assert.equal(uniqueFlygon.moves.find((m) => m.id === 'recover')?.maxPp, 10);
  });

  test('R2-Batch2 M06: Patch Mode battle 10-PP/HP preservation, Frostbite cure/capture & Rival evolution', () => {
    // 1. Patch Mode 10-PP recovery move entering at 5/10 PP must stay 5/10 (neither truncated to 5/5 nor free-refilled to 10/10!)
    const hpBoostedId = Object.keys(PATCH_MODE_SPECIES).find((id) => {
      const stdBs = getEffectiveSpeciesBaseStats(id, false);
      const patchBs = getEffectiveSpeciesBaseStats(id, true);
      return patchBs.hp > stdBs.hp + 5;
    })!;
    const patchMon = createRogueMon({
      speciesId: hpBoostedId,
      level: 50,
      nature: 'Bold',
      customMoves: ['recover', 'icebeam', 'protect', 'tackle'],
      patchMode: true,
    });
    const origPatchMaxHp = patchMon.maxHp;
    patchMon.currentHp = Math.max(10, origPatchMaxHp - 20);
    const recSlot = patchMon.moves.find((m) => m.id === 'recover')!;
    assert.equal(recSlot.maxPp, 10);
    recSlot.pp = 5;

    const foe = createRogueMon({ speciesId: 'magikarp', level: 10, customMoves: ['splash'], patchMode: true });
    const session = new RogueBattleSession(
      [patchMon],
      [foe],
      {
        kind: 'WILD',
        enemyName: '野生鲤鱼王',
        levelCap: 55,
        stage: 2,
        difficulty: 'AVERAGE',
        patchMode: true,
        battleSeed: 'r2-b2-patch-pp-hp',
      }
    );
    const snap = session.getSnapshot();
    assert.equal(snap.playerActives[0]?.maxHp, origPatchMaxHp, 'Patch Mode maxHp must match on battle entry');
    assert.equal(snap.playerActives[0]?.hp, origPatchMaxHp - 20, 'Patch Mode partial currentHp must not be truncated or healed');
    const moveRec = snap.availableMoves.find((m) => m.id === 'recover');
    assert.equal(moveRec?.maxPp, 10, 'Patch Mode Recover maxPp must remain 10 in battle');
    assert.equal(moveRec?.pp, 5, 'Patch Mode Recover partial PP 5/10 must not be refilled to 10/10');

    // 2. Frostbite cure via Full Heal & playerParty status exposure
    const battleRef = (session as unknown as { battle: { p1: { active: unknown[] }; __patchFrostbittenMons?: Set<unknown> } }).battle;
    const p1ActiveSim = battleRef.p1.active[0];
    battleRef.__patchFrostbittenMons?.add(p1ActiveSim);
    const fbSnap = session.getSnapshot();
    assert.equal(fbSnap.playerParty[0]?.status, 'fb', 'Frostbitten player mon must expose status=fb for Full Heal eligibility');
    const curedSnap = session.submitAction({ type: 'heal', itemId: 'full-heal', partySlot: 1 });
    assert.equal(curedSnap.playerParty[0]?.status, '', 'Full Heal must clear Frostbite status');

    // 3. Frostbite capture bonus (1.5x matching Burn/Paralyze)
    const noStatusCatch = calculateCaptureAttempt({
      ballId: 'poke-ball',
      currentHp: 50,
      maxHp: 100,
      status: '',
      turn: 1,
      targetLevel: 20,
      speciesId: 'snorlax',
      stage: 0,
      rng: () => 0.99,
    });
    const fbCatch = calculateCaptureAttempt({
      ballId: 'poke-ball',
      currentHp: 50,
      maxHp: 100,
      status: 'fb',
      turn: 1,
      targetLevel: 20,
      speciesId: 'snorlax',
      stage: 0,
      rng: () => 0.99,
    });
    assert.equal(noStatusCatch.caught, false);
    assert.equal(fbCatch.effectiveCatchRate, noStatusCatch.effectiveCatchRate);

    // 4. Gauntlet Stage 0 high-level Rival evolution (Lv.50 Starter evolves cleanly)
    const gauntEvo = evolveSpeciesForStage('bulbasaur', 50, 0, 9, { patchMode: true });
    assert.equal(gauntEvo?.id, 'venusaur', 'Gauntlet Stage 0 Lv.50 Rival starter must evolve to Venusaur');
  });

  test('R2-Batch2 Decision 1.B & Decision 2: stage-advance gimmick refill, Rival carryover & Gauntlet 100% reststop Rival', async (t) => {
    const store = new ProfileStore(':memory:');
    const app = await createGameServer(store, 'r2-batch2-gimmick-rival-secret-0123456', true);
    t.after(async () => {
      await app.close();
      store.close();
    });
    const profile = store.createGuest('B2Tester');
    const token = store.getOrCreateToken(profile.id);
    const prof = store.get(profile.id)!;
    prof.hasClaimedInitialStarter = true;
    prof.safariSpeciesIds = ['bulbasaur'];
    prof.townDistricts = ['challenge_frontier'];
    prof.unlockedCampaigns = [...new Set([...(prof.unlockedCampaigns ?? []), 'gauntlet'])];
    prof.hubUpgrades = [
      ...new Set([
        ...(prof.hubUpgrades ?? []),
        'frontier_gimmick_mega',
        'frontier_gimmick_tera',
      ]),
    ];
    store.saveProfile(prof);

    let seq = 1;
    const actionHdr = (runId = 'none') => ({
      'x-profile-token': token,
      'x-action-id': `${store.actions.revision(profile.id)}.${(seq++).toString(16).padStart(32, '0')}`,
      'x-run-id': runId,
    });

    // 1. Start Standard Run with Mega + Tera, deplete both charges & miss Stage 0 Rival -> complete Stage 0 Boss
    const startRes = await app.inject({
      method: 'POST',
      url: '/api/runs/once/start',
      headers: actionHdr('none'),
      payload: {
        profileId: profile.id,
        starterSpeciesId: 'bulbasaur',
        difficulty: 'AVERAGE',
        battleFormat: 'SINGLES',
        pokedexVariant: 'POKEDEX_VARIANT_ROGUE_MODERN',
        enabledGimmicks: ['mega', 'tera'],
      },
    });
    assert.equal(startRes.statusCode, 200, startRes.body);
    const liveRun = store.getActiveRun(profile.id)!;
    liveRun.gimmickCharges = { mega: false, tera: false };
    liveRun.rivalEncounterStages = [0, 4, 8];
    liveRun.rivalEncounteredStages = [];
    const bossNode = liveRun.nodes.find((n) => n.roomType === 'BOSS')!;
    liveRun.activeNodeId = bossNode.id;
    store.saveRun(liveRun);

    const compRes = await app.inject({
      method: 'POST',
      url: `/api/runs/${profile.id}/once/complete-node`,
      headers: actionHdr(liveRun.id),
      payload: {
        nodeId: bossNode.id,
        outcome: 'WIN',
        party: liveRun.party,
        bag: liveRun.bag,
        moneyDelta: 500,
      },
    });
    assert.equal(compRes.statusCode, 200, compRes.body);
    const afterBossRun = compRes.json().run as RunState;
    assert.equal(afterBossRun.stage, 1);
    assert.equal(afterBossRun.gimmickCharges?.mega, true, 'Decision 1.B: Mega charge must refill on stage advance');
    assert.equal(afterBossRun.gimmickCharges?.tera, true, 'Decision 1.B: Tera charge must refill on stage advance');
    assert.ok(
      afterBossRun.rivalEncounterStages?.includes(1),
      'Decision 2c: Missed Stage 0 Rival must carry over to Stage 1'
    );

    // 2. Abandon & start Gauntlet Run: scheduled Rival stage at RESTSTOP must spawn 100% reliably
    const abRes = await app.inject({
      method: 'POST',
      url: `/api/runs/${profile.id}/once/abandon`,
      headers: actionHdr(afterBossRun.id),
    });
    assert.equal(abRes.statusCode, 200, abRes.body);
    const gStart = await app.inject({
      method: 'POST',
      url: '/api/runs/once/start',
      headers: actionHdr('none'),
      payload: {
        profileId: profile.id,
        starterSpeciesId: 'bulbasaur',
        difficulty: 'AVERAGE',
        battleFormat: 'SINGLES',
        pokedexVariant: 'POKEDEX_VARIANT_ROGUE_MODERN',
        campaignId: 'gauntlet',
      },
    });
    assert.equal(gStart.statusCode, 200, gStart.body);
    const gRun = store.getActiveRun(profile.id)!;
    gRun.stage = 1;
    gRun.nodes = generateStagePath(gRun.seed, 1, 5, 'gauntlet', gRun.schedule);
    gRun.rivalEncounterStages = [1, 5, 9];
    gRun.rivalEncounteredStages = [];
    store.saveRun(gRun);
    const restNode = gRun.nodes.find((n) => n.roomType === 'RESTSTOP')!;
    const enterRest = await app.inject({
      method: 'POST',
      url: `/api/runs/${profile.id}/once/enter-node`,
      headers: actionHdr(gRun.id),
      payload: { nodeId: restNode.id },
    });
    assert.equal(enterRest.statusCode, 200, enterRest.body);
    assert.ok(
      enterRest.json().reststopRival,
      'Decision 2b: Gauntlet RESTSTOP on scheduled Rival stage must guarantee Rival spawn (100%)'
    );
  });

  test('Catching Contest uses Safari throwing endpoint with zero hintTier spoilers & valid settlement', async (t) => {
    const store = new ProfileStore(':memory:');
    const app = await createGameServer(store, 'contest-safari-secret-0123456789abcdef', true);
    t.after(async () => {
      await app.close();
      store.close();
    });
    const profile = store.createGuest('ContestThrowTester');
    const token = store.getOrCreateToken(profile.id);
    const prof = store.get(profile.id)!;
    const starterMon = createRogueMon({ speciesId: 'torchic', level: 10 });
    prof.safariMons = [
      {
        uid: 'pc_torchic_contest',
        speciesId: 'torchic',
        dexNum: starterMon.dexNum,
        name: starterMon.name,
        nature: 'Jolly',
        ability: 'Blaze',
        ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 },
        shiny: false,
        pokeball: 'poke-ball',
        caughtAt: new Date().toISOString(),
      },
    ];
    store.saveProfile(prof);
    let seq = 1;
    const onceHeaders = (runId = 'none') => ({
      'x-profile-token': token,
      'x-run-id': runId,
      'x-action-id': `${store.actions.revision(profile.id)}.${(seq++).toString(16).padStart(32, '0')}`,
    });

    const started = await app.inject({
      method: 'POST',
      url: '/api/runs/once/start',
      headers: onceHeaders('none'),
      payload: {
        profileId: profile.id,
        starterSpeciesId: 'torchic',
        starterUid: 'pc_torchic_contest',
        difficulty: 'AVERAGE',
        battleFormat: 'SINGLES',
      },
    });
    assert.equal(started.statusCode, 200, started.body);
    const run = store.getActiveRun(profile.id)!;
    const contestNode = run.nodes.find((n) => n.depth === 0)!;
    contestNode.roomType = 'CATCHING_CONTEST';
    contestNode.subType = undefined;
    contestNode.visited = false;
    store.saveRun(run);

    // 1. Enter Catching Contest: zero hintTier spoiler + initialized fieldState (3 balls, 1 berry, 3 roamers)
    const enterRes = await app.inject({
      method: 'POST',
      url: `/api/runs/${profile.id}/once/enter-node`,
      headers: onceHeaders(run.id),
      payload: { nodeId: contestNode.id },
    });
    assert.equal(enterRes.statusCode, 200, enterRes.body);
    const enterBody = enterRes.json();
    assert.ok(enterBody.catchingContest);
    assert.equal(enterBody.catchingContest.candidates.length, 3);
    for (const c of enterBody.catchingContest.candidates) {
      assert.equal(c.hintTier, undefined, 'Catching Contest candidates must NOT include hintTier spoilers');
    }
    const initField = enterBody.updatedRun.catchingContestByNode[contestNode.id].fieldState;
    assert.equal(initField.ballsRemaining, 3);
    assert.equal(initField.berriesRemaining, 1);
    assert.equal(initField.roamingCandidateIds.length, 3);

    const targetCand = enterBody.catchingContest.candidates[0];

    // 2. Throw Razz Berry -> calms candidate, decrements berriesRemaining to 0, keeps 3 balls
    const berryRes = await app.inject({
      method: 'POST',
      url: `/api/runs/${profile.id}/once/catching-contest-throw`,
      headers: onceHeaders(run.id),
      payload: { nodeId: contestNode.id, candidateId: targetCand.id, item: 'razz', accuracy: 'nice' },
    });
    assert.equal(berryRes.statusCode, 200, berryRes.body);
    const berryBody = berryRes.json();
    assert.equal(berryBody.result, 'calmed');
    assert.equal(berryBody.fieldState.berriesRemaining, 0);
    assert.equal(berryBody.fieldState.ballsRemaining, 3);
    assert.ok(berryBody.fieldState.berryCalmedIds.includes(targetCand.id));

    // 3. Throw Contest Balls until settled (caught or out of balls)
    let settled = berryBody.settledResult;
    let throws = 0;
    while (!settled && throws < 3) {
      throws++;
      const latestRun = store.getActiveRun(profile.id)!;
      const roamIds = latestRun.catchingContestByNode![contestNode.id].fieldState!.roamingCandidateIds;
      const aimId = roamIds[0];
      const ballRes = await app.inject({
        method: 'POST',
        url: `/api/runs/${profile.id}/once/catching-contest-throw`,
        headers: onceHeaders(run.id),
        payload: {
          nodeId: contestNode.id,
          candidateId: aimId,
          item: 'ball',
          accuracy: 'excellent',
          curve: true,
          swipe: { speed: 1.4, angleDeg: 88, curvature: 24, durationMs: 220 },
        },
      });
      assert.equal(ballRes.statusCode, 200, ballRes.body);
      const ballBody = ballRes.json();
      assert.ok(['caught', 'broke_free', 'fled', 'miss'].includes(ballBody.result));
      settled = ballBody.settledResult;
    }
    assert.ok(settled, 'Contest must settle once caught or out of balls');
    assert.ok(['CAUGHT', 'FLED'].includes(settled.outcome));

    // 4. Complete node with settled result
    const latestRun = store.getActiveRun(profile.id)!;
    const claimRes = await app.inject({
      method: 'POST',
      url: `/api/runs/${profile.id}/once/complete-node`,
      headers: onceHeaders(run.id),
      payload: {
        nodeId: contestNode.id,
        outcome: settled.outcome,
        party: latestRun.party,
        bag: latestRun.bag,
        moneyDelta: 0,
        caughtMon: settled.caughtMon ?? null,
        contestCapturedMon: settled.caughtMon ?? null,
        wildSpeciesId: settled.speciesId,
        contestWonPrize: settled.wonPrize,
        contestRunId: latestRun.id,
        contestAction: settled.pendingBattle ? 'claim' : 'legacy',
      },
    });
    assert.equal(claimRes.statusCode, 200, claimRes.body);
    assert.ok(claimRes.json().run.completedNodeIds.includes(contestNode.id));
  });

  test('R2-Batch3 M02/M09: Patch Mode moves/evoTree/lineageTypes/BST, live /api/starters/roll projection & /api/achievements rewardTitleId search', async (t) => {
    // 1. Dex moves respect patchMode (Flygon gains Quiver Dance / Bug Buzz / Hurricane + Fly BP 100 in Patch Mode)
    const flygonStd = getDexSpeciesMoves('flygon', false);
    const flygonPatch = getDexSpeciesMoves('flygon', true);
    assert.equal(
      flygonStd.some((m) => m.id === 'quiverdance' && m.source === 'level'),
      false,
      'Standard Flygon must not have Quiver Dance in level-up learnset'
    );
    assert.equal(
      flygonPatch.some((m) => m.id === 'quiverdance' && m.source === 'level'),
      true,
      'Patch Mode Flygon must include Quiver Dance in level-up learnset'
    );
    assert.equal(
      flygonPatch.some((m) => m.id === 'bugbuzz' && m.source === 'level'),
      true,
      'Patch Mode Flygon must include Bug Buzz in level-up learnset'
    );
    assert.equal(
      flygonPatch.some((m) => m.id === 'hurricane' && (m.source === 'tm' || m.source === 'tutor')),
      true,
      'Patch Mode Flygon must include Hurricane in TM/tutor moves'
    );
    const flyStd = flygonStd.find((m) => m.id === 'fly');
    const flyPatch = flygonPatch.find((m) => m.id === 'fly');
    if (flyStd && flyPatch) {
      assert.equal(flyPatch.basePower, 100, 'Patch Mode Fly must display revised BP 100');
      assert.equal(flyPatch.accuracy, 100, 'Patch Mode Fly must display revised Acc 100');
      assert.notEqual(flyStd.basePower, flyPatch.basePower);
    }

    // 2. Dex evolution tree respects patchMode (Eevee -> Sylveon uses Shiny Stone; Trapinch -> Vibrava Lv.30)
    const eeveePatchEdges = getDexSpeciesEvolutionTree('eevee', true);
    const eeveeStdEdges = getDexSpeciesEvolutionTree('eevee', false);
    const sylveonPatch = eeveePatchEdges.find((e) => e.fromId === 'eevee' && e.toId === 'sylveon');
    const sylveonStd = eeveeStdEdges.find((e) => e.fromId === 'eevee' && e.toId === 'sylveon');
    assert.ok(sylveonPatch, 'Eevee patch tree must include Sylveon');
    assert.equal(sylveonPatch.kind, 'item');
    assert.equal(sylveonPatch.itemId, 'shiny-stone');
    assert.notEqual(sylveonStd?.itemId, 'shiny-stone');

    const trapinchPatchEdges = getDexSpeciesEvolutionTree('trapinch', true);
    const trapinchStdEdges = getDexSpeciesEvolutionTree('trapinch', false);
    assert.equal(
      trapinchPatchEdges.find((e) => e.fromId === 'trapinch' && e.toId === 'vibrava')?.reqLevel,
      30
    );
    assert.equal(
      trapinchStdEdges.find((e) => e.fromId === 'trapinch' && e.toId === 'vibrava')?.reqLevel,
      35
    );

    // 3. Forward lineage types & effective BST respect patchMode
    const trapinchTypesStd = getSpeciesForwardLineageTypes('trapinch', false);
    const trapinchTypesPatch = getSpeciesForwardLineageTypes('trapinch', true);
    assert.equal(trapinchTypesStd.includes('Bug'), false, 'Standard Trapinch lineage must not include Bug');
    assert.equal(trapinchTypesPatch.includes('Bug'), true, 'Patch Mode Trapinch lineage must include Bug');
    assert.equal(getEffectiveSpeciesBst('flygon', undefined, undefined, false), 520);
    assert.equal(getEffectiveSpeciesBst('flygon', undefined, undefined, true), 600);

    // 4. Live /api/starters/roll projects profile.patchMode onto cached pendingStarterOffer + /api/achievements matches rewardTitleId
    const store = new ProfileStore(':memory:');
    const app = await createGameServer(store, 'r2-batch3-patchmode-ach-secret-0123456', true);
    t.after(async () => {
      await app.close();
      store.close();
    });
    const profile = store.createGuest('B3Tester');
    const token = store.getOrCreateToken(profile.id);
    const prof = store.get(profile.id)!;
    prof.pendingStarterOffer = {
      pokedexVariant: 'POKEDEX_VARIANT_ROGUE_MODERN',
      triangleTypes: ['Grass', 'Fire', 'Water'],
      rolledAt: new Date().toISOString(),
      starters: [
        {
          speciesId: 'flygon',
          dexNum: 330,
          name: 'Flygon',
          types: ['Ground', 'Dragon'],
          bst: 520,
          ability: 'Levitate',
          roleType: 'Grass',
        },
        {
          speciesId: 'charmander',
          dexNum: 4,
          name: 'Charmander',
          types: ['Fire'],
          bst: 309,
          ability: 'Blaze',
          roleType: 'Fire',
        },
        {
          speciesId: 'squirtle',
          dexNum: 7,
          name: 'Squirtle',
          types: ['Water'],
          bst: 314,
          ability: 'Torrent',
          roleType: 'Water',
        },
      ],
    };
    prof.patchMode = true;
    store.saveProfile(prof);

    const rollRes = await app.inject({
      method: 'GET',
      url: `/api/starters/roll?profileId=${encodeURIComponent(profile.id)}`,
      headers: { 'x-profile-token': token },
    });
    assert.equal(rollRes.statusCode, 200, rollRes.body);
    const rolledStarter = rollRes.json().starters?.[0];
    assert.ok(rolledStarter);
    assert.deepEqual(rolledStarter.types, ['Bug', 'Dragon'], 'Cached starter must project live Patch Mode types');
    assert.equal(rolledStarter.bst, 600, 'Cached starter must project live Patch Mode BST');

    const questWithTitle = ACHIEVEMENTS_CATALOG.find((q) => q.rewardTitleId && getTitleById(q.rewardTitleId));
    assert.ok(questWithTitle && questWithTitle.rewardTitleId);
    const titleNameZh = getTitleById(questWithTitle.rewardTitleId)!.nameZh;
    const achRes = await app.inject({
      method: 'GET',
      url: `/api/achievements?q=${encodeURIComponent(titleNameZh)}`,
    });
    assert.equal(achRes.statusCode, 200, achRes.body);
    const matchedIds = (achRes.json().items as Array<{ id: string }>).map((i) => i.id);
    assert.ok(
      matchedIds.includes(questWithTitle.id),
      `/api/achievements?q=${titleNameZh} must match quest ${questWithTitle.id} by rewardTitleId`
    );
  });
});

describe('Full Species & Special-Form Localization + Sprite Slug Regression (All 1,416 @pkmn/dex Entries)', () => {
  test('All 1,416 base species and special forms have localized non-colliding Chinese names and canonical Showdown sprite slugs', () => {
    const allEntries = SimDex.species
      .all()
      .filter((s) => s.exists && s.num > 0 && s.isNonstandard !== 'CAP' && s.isNonstandard !== 'Custom');
    assert.ok(allEntries.length >= 1400, `Expected >=1400 dex entries, got ${allEntries.length}`);

    const SHARED_SPRITE_ALIASES: Record<string, string> = {
      toxtricitylowkeygmax: 'toxtricity-gmax',
      rockruffdusk: 'rockruff',
      ribombeetotem: 'ribombee',
    };
    const toCompact = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, '');

    const englishLeaks: string[] = [];
    const collidedNames: string[] = [];
    const sameAsBaseNames: string[] = [];
    const slugMismatches: string[] = [];

    for (const s of allEntries) {
      const zh = getSpeciesZh(s.id, s.name);
      const zhByName = getSpeciesZh(s.name, s.name);
      assert.equal(zh, zhByName, `getSpeciesZh mismatch between id="${s.id}" and name="${s.name}"`);

      const stripped = zh
        .replace(/超级.+?[XYZ]$/g, '')
        .replace(/多边兽[2ZⅡ]/g, '')
        .replace(/10%/g, '')
        .replace(/[♂♀·\-\d%]/g, '');
      if (/[A-Za-z]/.test(stripped)) {
        englishLeaks.push(`${s.id} -> ${zh}`);
      }

      if (s.forme) {
        const baseZh = getSpeciesZh(s.baseSpecies, s.baseSpecies);
        if (zh === baseZh) {
          sameAsBaseNames.push(`${s.id} -> ${zh}`);
        }
        if (
          (/白马|黑马/.test(zh) && s.baseSpecies !== 'Calyrex') ||
          (/焰白|暗黑/.test(zh) && s.baseSpecies !== 'Kyurem') ||
          (/黄昏/.test(zh) && !['Lycanroc', 'Necrozma', 'Rockruff'].includes(s.baseSpecies))
        ) {
          collidedNames.push(`${s.id} -> ${zh}`);
        }
      }

      const expectedSlug =
        SHARED_SPRITE_ALIASES[s.id] ??
        (s.forme ? `${toCompact(s.baseSpecies)}-${toCompact(s.forme)}` : toCompact(s.name));
      const slugFromId = normalizeShowdownSpriteId(s.id);
      const slugFromName = normalizeShowdownSpriteId(s.name);
      if (slugFromId !== expectedSlug || slugFromName !== expectedSlug) {
        slugMismatches.push(`${s.id}/${s.name}: got "${slugFromId}"/"${slugFromName}", expected "${expectedSlug}"`);
      }
    }

    assert.deepEqual(englishLeaks, [], `English leaks found: ${englishLeaks.slice(0, 10).join(', ')}`);
    assert.deepEqual(collidedNames, [], `Collided form names found: ${collidedNames.join(', ')}`);
    assert.deepEqual(sameAsBaseNames, [], `Form names identical to base: ${sameAsBaseNames.slice(0, 10).join(', ')}`);
    assert.deepEqual(slugMismatches, [], `Sprite slug mismatches: ${slugMismatches.slice(0, 10).join(', ')}`);

    // Spot-check previously collided & broken forms
    assert.equal(getSpeciesZh('arceusice'), '阿尔宙斯·冰');
    assert.equal(getSpeciesZh('silvallyice'), '银伴战兽·冰');
    assert.equal(getSpeciesZh('squawkabillywhite'), '怒鹦哥·白羽');
    assert.equal(getSpeciesZh('ogerpontealtera'), '厄诡椪·碧草太晶');
    assert.equal(getSpeciesZh('darmanitangalarzen'), '伽勒尔达摩狒狒·达摩');
    assert.equal(normalizeShowdownSpriteId('Charizard-Mega-X'), 'charizard-megax');
    assert.equal(normalizeShowdownSpriteId('Ho-Oh'), 'hooh');
    assert.equal(normalizeShowdownSpriteId('Wo-Chien'), 'wochien');
    assert.equal(normalizeShowdownSpriteId('urshifurapidstrikegmax'), 'urshifu-rapidstrikegmax');
    assert.equal(normalizeShowdownSpriteId('toxtricitylowkeygmax'), 'toxtricity-gmax');
  });

  test('Back-facing Z-A/Champions Mega sprites keep form pixel fallback before base species, and upstream-pending Megas never dead-end without dexNum', () => {
    for (const megaId of ['lucariomegaz', 'absolmegaz', 'garchompmegaz', 'golisopodmega', 'baxcaliburmega']) {
      const slug = normalizeShowdownSpriteId(megaId);
      const urls = getPokemonSpriteUrls({ speciesId: megaId, dexNum: 448, variant: 'sky-gen9-back' });
      const gen5FrontIdx = urls.findIndex((u) => u.endsWith(`/sprites/gen5/${slug}.png`));
      const baseFallbackIdx = urls.findIndex((u) => u.includes('/sprites/pokemon/'));
      assert.ok(
        gen5FrontIdx >= 0 && baseFallbackIdx > gen5FrontIdx,
        `${megaId} back chain must include form gen5 front before PokéAPI base: ${urls.join(', ')}`
      );
    }

    // Upstream-pending Z-A Megas without dexNum still resolve a guaranteed Showdown pre-Mega/base pixel URL
    const zygardeUrls = getPokemonSpriteUrls({ speciesId: 'zygardemega', variant: 'sky-gen9' });
    assert.ok(
      zygardeUrls.some((u) => u.endsWith('/sprites/gen5/zygarde-complete.png')),
      `zygardemega must include zygarde-complete fallback: ${zygardeUrls.join(', ')}`
    );
    const magearnaOrigUrls = getPokemonSpriteUrls({ speciesId: 'magearnaoriginalmega', variant: 'sky-gen9' });
    assert.ok(
      magearnaOrigUrls.some((u) => u.endsWith('/sprites/gen5/magearna-original.png')),
      `magearnaoriginalmega must include magearna-original fallback: ${magearnaOrigUrls.join(', ')}`
    );
    const darkraiUrls = getPokemonSpriteUrls({ speciesId: 'darkraimega', variant: 'sky-gen9' });
    assert.ok(
      darkraiUrls.some((u) => u.endsWith('/sprites/gen5/darkrai.png')),
      `darkraimega must include darkrai base Showdown fallback: ${darkraiUrls.join(', ')}`
    );

    // All 21 Showdown-back-missing Z-A/Champions Megas resolve primary Sky Front/Back/Shiny pixel sprites first
    const expectedSkyMegas: Array<[string, string]> = [
      ['absolmegaz', 'ABSOL_2'],
      ['barbaraclemega', 'BARBARACLE_1'],
      ['baxcaliburmega', 'BAXCALIBUR_1'],
      ['darkraimega', 'DARKRAI_1'],
      ['dragalgemega', 'DRAGALGE_1'],
      ['eelektrossmega', 'EELEKTROSS_1'],
      ['falinksmega', 'FALINKS_1'],
      ['garchompmegaz', 'GARCHOMP_2'],
      ['golisopodmega', 'GOLISOPOD_1'],
      ['lucariomegaz', 'LUCARIO_2'],
      ['magearnamega', 'MAGEARNA_2'],
      ['magearnaoriginalmega', 'MAGEARNA_3'],
      ['malamarmega', 'MALAMAR_1'],
      ['pyroarmega', 'PYROAR_1'],
      ['raichumegax', 'RAICHU_2'],
      ['raichumegay', 'RAICHU_3'],
      ['scolipedemega', 'SCOLIPEDE_1'],
      ['scraftymega', 'SCRAFTY_1'],
      ['staraptormega', 'STARAPTOR_1'],
      ['zeraoramega', 'ZERAORA_1'],
      ['zygardemega', 'ZYGARDE_4'],
    ];
    for (const [megaId, skyFile] of expectedSkyMegas) {
      const backUrls = getPokemonSpriteUrls({ speciesId: megaId, variant: 'sky-gen9-back' });
      const backShinyUrls = getPokemonSpriteUrls({ speciesId: megaId, shiny: true, variant: 'sky-gen9-back' });
      const frontUrls = getPokemonSpriteUrls({ speciesId: megaId, variant: 'sky-gen9' });
      const frontShinyUrls = getPokemonSpriteUrls({ speciesId: megaId, shiny: true, variant: 'sky-gen9' });
      assert.ok(
        backUrls[0]?.endsWith(`/Graphics/Pokemon/Back/${skyFile}.png`),
        `${megaId} back primary must be Sky Back/${skyFile}.png, got ${backUrls[0]}`
      );
      assert.ok(
        backShinyUrls[0]?.endsWith(`/Graphics/Pokemon/Back%20shiny/${skyFile}.png`),
        `${megaId} shiny back primary must be Sky Back%20shiny/${skyFile}.png, got ${backShinyUrls[0]}`
      );
      assert.ok(
        frontUrls[0]?.endsWith(`/Graphics/Pokemon/Front/${skyFile}.png`),
        `${megaId} front primary must be Sky Front/${skyFile}.png, got ${frontUrls[0]}`
      );
      assert.ok(
        frontShinyUrls[0]?.endsWith(`/Graphics/Pokemon/Front%20shiny/${skyFile}.png`),
        `${megaId} shiny front primary must be Sky Front%20shiny/${skyFile}.png, got ${frontShinyUrls[0]}`
      );
    }
  });

  test('Mastery Achievements catalog: 136 curated families, claim-to-unlock items & Gmax, Floettite isolation, and family deduplication', () => {
    assert.equal(MASTERY_ACHIEVEMENTS_CATALOG.length, 136);
    assert.equal(ALL_ACHIEVEMENTS_CATALOG.length, ACHIEVEMENTS_CATALOG.length + MASTERY_ACHIEVEMENTS_CATALOG.length);

    const seenIds = new Set<string>();
    for (const q of MASTERY_ACHIEVEMENTS_CATALOG) {
      assert.equal(q.category, 'MASTERY');
      assert.ok(!seenIds.has(q.id), `Duplicate mastery quest id: ${q.id}`);
      seenIds.add(q.id);
      assert.ok(q.masterySpeciesId, `${q.id} missing masterySpeciesId`);
      assert.ok((q.rewardShopItemIds?.length ?? 0) + (q.rewardGmaxSpeciesIds?.length ?? 0) > 0, `${q.id} missing mastery rewards`);
      assert.equal(getAchievementById(q.id)?.id, q.id);
    }

    // Floette-Eternal strictly isolated from regular Flabebe/Floette
    assert.equal(getMasteryAchievementsForSpecies('floette').length, 0);
    assert.equal(getMasteryAchievementsForSpecies('flabebe').length, 0);
    assert.deepEqual(
      getMasteryAchievementsForSpecies('floetteeternal').map((q) => q.id),
      ['mastery_floetteeternal']
    );

    // Evolutionary family deduplication: mudkip + marshtomp + swampert count as 1 family
    assert.equal(countMasteredFamilies(['mudkip', 'marshtomp', 'swampert']), 1);
    assert.equal(countMasteredFamilies(['mudkip', 'marshtomp', 'swampert', 'charmander', 'charizard']), 2);

    // Claiming Charizard mastery unlocks both Mega Stones, Gmax Charizard, and money reward
    const testProfile: any = {
      id: 'mastery_test',
      nickname: 'Test',
      money: 0,
      buildingSupplies: 0,
      completedQuests: [],
      claimedQuests: [],
      masteredSpeciesIds: ['charmander', 'charmeleon', 'charizard'],
      unlockedShopItems: [],
      unlockedGmaxSpeciesIds: [],
      unlockedTitleIds: [],
      unlockedFrameIds: ['classic_mint'],
      unlockedBadgeIds: [],
      unlockedCardIds: ['brendan', 'may'],
    };
    syncClaimedAchievementCosmetics(testProfile);
    assert.ok(testProfile.completedQuests.includes('mastery_charmander'));
    assert.equal(testProfile.unlockedShopItems.length, 0, 'Unclaimed mastery must not auto-unlock shop items');
    assert.equal(testProfile.unlockedGmaxSpeciesIds.length, 0, 'Unclaimed mastery must not auto-unlock Gmax');

    testProfile.claimedQuests.push('mastery_charmander');
    const granted = grantAchievementRewardsToProfile(testProfile, 'mastery_charmander');
    assert.equal(granted.money, MASTERY_QUEST_MONEY_REWARD);
    assert.ok(testProfile.unlockedShopItems.includes('charizarditex'));
    assert.ok(testProfile.unlockedShopItems.includes('charizarditey'));
    assert.ok(testProfile.unlockedGmaxSpeciesIds.includes('charizard'));
  });

  test('Aligned PC Box & Pokedex filters: dual-type intersection, gen, mastery 3-state, special pool, search & form normalization', () => {
    // 1. toggleTypeSelection caps at 2 and replaces oldest when 3rd selected
    let types = toggleTypeSelection([], 'Water', 2);
    assert.deepEqual(types, ['Water']);
    types = toggleTypeSelection(types, 'Ground', 2);
    assert.deepEqual(types, ['Water', 'Ground']);
    types = toggleTypeSelection(types, 'Dragon', 2);
    assert.deepEqual(types, ['Ground', 'Dragon']);
    types = toggleTypeSelection(types, 'Ground', 2);
    assert.deepEqual(types, ['Dragon']);

    // 2. Form-to-base normalization (rotomwash -> rotom)
    const masteredSet = buildNormalizedSpeciesIdSet(['rotomwash', 'swampert'], getDexSpeciesById);
    assert.ok(isSpeciesInNormalizedSet('rotom', masteredSet, getDexSpeciesById));
    assert.ok(isSpeciesInNormalizedSet('rotomwash', masteredSet, getDexSpeciesById));
    assert.ok(!isSpeciesInNormalizedSet('pikachu', masteredSet, getDexSpeciesById));

    // 3. Common matcher: dual-type, gen, mastery, special pool, and search (#num / 超能力 / ability / nature)
    const swampert = {
      speciesId: 'swampert',
      name: 'Swampert',
      zhName: '巨沼怪',
      num: 260,
      gen: 3,
      types: ['Water', 'Ground'],
      abilities: ['Torrent', 'Damp'],
      isShiny: true,
      isMastered: true,
      isLegendary: false,
      hasMasteryReward: true,
      extraSearchTokens: ['固执'],
    };
    const gardevoir = {
      speciesId: 'gardevoir',
      name: 'Gardevoir',
      zhName: '沙奈朵',
      num: 282,
      gen: 3,
      types: ['Psychic', 'Fairy'],
      abilities: ['Trace', 'Synchronize'],
      isShiny: false,
      isMastered: false,
      isLegendary: false,
      hasMasteryReward: true,
    };

    assert.ok(
      matchesCommonPokemonFilters(swampert, {
        ...DEFAULT_COMMON_POKEMON_FILTER,
        selectedGen: 3,
        selectedTypes: ['Water', 'Ground'],
        onlyShiny: true,
        masteryFilter: 'mastered',
        specialFilter: 'has_mastery_reward',
      })
    );
    assert.ok(
      !matchesCommonPokemonFilters(gardevoir, {
        ...DEFAULT_COMMON_POKEMON_FILTER,
        selectedTypes: ['Water', 'Ground'],
      })
    );
    assert.ok(
      matchesCommonPokemonFilters(gardevoir, {
        ...DEFAULT_COMMON_POKEMON_FILTER,
        query: '超能力',
        masteryFilter: 'unmastered',
      })
    );
    assert.ok(
      matchesCommonPokemonFilters(swampert, {
        ...DEFAULT_COMMON_POKEMON_FILTER,
        query: '#260',
      })
    );
    assert.ok(
      matchesCommonPokemonFilters(swampert, {
        ...DEFAULT_COMMON_POKEMON_FILTER,
        query: '固执',
      })
    );
    assert.equal(
      countAdvancedPanelFilters({
        selectedGen: 3,
        selectedTypes: ['Water', 'Ground'],
        masteryFilter: 'unmastered',
        specialFilter: 'has_mastery_reward',
      }),
      5
    );

    // 4. Unified sorting across Dex + BST + 6 base stats + PC-only (recent/iv/level/shiny) + asc/desc
    assert.equal(COMMON_SORT_OPTIONS.length, 8);
    assert.equal(PC_SORT_OPTIONS.length, 12);
    assert.equal(getDefaultSortDirection('dex'), 'asc');
    assert.equal(getDefaultSortDirection('bst'), 'desc');
    assert.equal(getDefaultSortDirection('spe'), 'desc');
    assert.equal(getDefaultSortDirection('recent'), 'desc');

    const fastLowBst = {
      dexNum: 291,
      stats: { hp: 61, atk: 90, def: 45, spa: 50, spd: 50, spe: 160, bst: 456 },
      orderIndex: 1,
      ivTotal: 150,
      level: 50,
      isShiny: true,
    };
    const slowHighBst = {
      dexNum: 376,
      stats: { hp: 80, atk: 135, def: 130, spa: 95, spd: 90, spe: 70, bst: 600 },
      orderIndex: 2,
      ivTotal: 186,
      level: 80,
      isShiny: false,
    };
    assert.ok(comparePokemonSortMetrics(fastLowBst, slowHighBst, 'spe', 'desc') < 0);
    assert.ok(comparePokemonSortMetrics(fastLowBst, slowHighBst, 'spe', 'asc') > 0);
    assert.ok(comparePokemonSortMetrics(slowHighBst, fastLowBst, 'bst', 'desc') < 0);
    assert.ok(comparePokemonSortMetrics(fastLowBst, slowHighBst, 'bst', 'asc') < 0);
    assert.ok(comparePokemonSortMetrics(fastLowBst, slowHighBst, 'dex', 'asc') < 0);
    assert.ok(comparePokemonSortMetrics(slowHighBst, fastLowBst, 'dex', 'desc') < 0);
    assert.ok(comparePokemonSortMetrics(slowHighBst, fastLowBst, 'iv', 'desc') < 0);
    assert.ok(comparePokemonSortMetrics(slowHighBst, fastLowBst, 'level', 'desc') < 0);
    assert.ok(comparePokemonSortMetrics(fastLowBst, slowHighBst, 'shiny', 'desc') < 0);
    assert.ok(comparePokemonSortMetrics(slowHighBst, fastLowBst, 'recent', 'desc') < 0);
    assert.ok(comparePokemonSortMetrics(fastLowBst, slowHighBst, 'recent', 'asc') < 0);
    assert.equal(formatSortMetricBadge('bst', slowHighBst.stats), '种族 600');
    assert.equal(formatSortMetricBadge('spe', fastLowBst.stats), '速 160');
    assert.equal(formatSortMetricBadge('dex', fastLowBst.stats), null);
  });
});

describe('Hub Permanent TM Rules & Mart-to-Dojo Flow', () => {
  test('Unowned permanent TMs require Hub Mart purchase first; owned TMs teach free without Dojo and snapshot into runs', async (t) => {
    const store = new ProfileStore(':memory:');
    const app = await createGameServer(store, 'hub-tm-test-secret-0123456789abcdef', true);
    t.after(async () => {
      await app.close();
      store.close();
    });

    const profile = store.createGuest('TmTrainer');
    const token = store.getOrCreateToken(profile.id);
    const headers = { 'x-profile-token': token };
    let actionSeq = 1;
    const actionHeaders = (runId?: string) => {
      const rev = store.actions.revision(profile.id);
      const nonce = (actionSeq++).toString(16).padStart(32, '0');
      return {
        ...headers,
        'x-action-id': `${rev}.${nonce}`,
        ...(runId !== undefined ? { 'x-run-id': runId } : {}),
      };
    };

    profile.money = 20000;
    profile.townDistricts = ['town_square', 'safari', 'marts', 'prof_lab'];
    profile.hubUpgrades = ['hub_move_relearner', 'town_marts_tms', 'town_marts_tms_plus', 'town_lab_dex_rules'];
    profile.hubBag = createEmptyHubBag();
    profile.safariSpeciesIds = ['charmander'];
    profile.preferredStarterSpeciesId = 'charmander';
    profile.preferredStarterUid = 'pc_tm_char';
    profile.safariMons = [
      {
        uid: 'pc_tm_char',
        speciesId: 'charmander',
        dexNum: 4,
        name: 'Charmander',
        nature: 'Hardy',
        ability: 'Blaze',
        ivs: { hp: 20, atk: 20, def: 20, spa: 20, spd: 20, spe: 20 },
        shiny: false,
        pokeball: 'poke-ball',
        isLegendary: false,
        caughtAt: new Date().toISOString(),
      },
    ];
    store.saveProfile(profile);

    // 1. Hub Mart catalog exposes typed TM metadata cleanly without redundant [永久TM] suffix
    const martCatalog = buildHubMartCatalog(profile);
    const protectEntry = martCatalog.find((e) => e.id === 'hub_tm_protect');
    assert.ok(protectEntry, 'hub_tm_protect must exist in Hub Mart catalog');
    assert.equal(protectEntry.moveType, 'Normal');
    assert.equal(protectEntry.movePower, 0);
    assert.ok(!protectEntry.nameZh.includes('[永久TM]'));

    // 2. Before purchasing, unowned permanent TM is NOT offered in Dojo and cannot be learned even with Dojo + TMs++ built
    const beforeMovesRes = await app.inject({
      method: 'GET',
      url: `/api/profile/${profile.id}/town/dojo-moves/pc_tm_char`,
      headers,
    });
    assert.equal(beforeMovesRes.statusCode, 200);
    const beforeMoves = beforeMovesRes.json().moves as Array<{ id: string; source: string }>;
    assert.ok(!beforeMoves.some((m) => m.id === 'protect'), 'Unowned TM protect must not appear in Dojo moves');
    assert.ok(!beforeMoves.some((m) => m.source === 'tm'), 'No unowned paid TM source should appear in Dojo moves');

    const blockedLearnRes = await app.inject({
      method: 'POST',
      url: `/api/profile/${profile.id}/once/town/dojo-learn`,
      headers: actionHeaders(),
      payload: { monUid: 'pc_tm_char', moveId: 'protect', slotIndex: 0 },
    });
    assert.equal(blockedLearnRes.statusCode, 400);
    assert.ok(
      String(blockedLearnRes.json().error ?? '').includes('永久 TM'),
      'Blocked unowned TM teach should tell player to buy Permanent TM first'
    );

    // 3. Purchase hub_tm_protect from Hub Mart
    const buyRes = await app.inject({
      method: 'POST',
      url: `/api/profile/${profile.id}/once/hub-mart/buy`,
      headers: actionHeaders(),
      payload: { entryId: 'hub_tm_protect', quantity: 1 },
    });
    assert.equal(buyRes.statusCode, 200, buyRes.body);
    assert.ok(store.get(profile.id)!.hubBag?.tms?.includes('protect'));

    // 4. Even without Dojo built and with 0 gold, owned permanent TM is free & learnable!
    const pAfterBuy = store.get(profile.id)!;
    pAfterBuy.money = 0;
    pAfterBuy.hubUpgrades = ['town_marts_tms', 'town_marts_tms_plus', 'town_lab_dex_rules'];
    store.saveProfile(pAfterBuy);

    const afterMovesRes = await app.inject({
      method: 'GET',
      url: `/api/profile/${profile.id}/town/dojo-moves/pc_tm_char`,
      headers,
    });
    assert.equal(afterMovesRes.statusCode, 200);
    const afterMoves = afterMovesRes.json().moves as Array<{
      id: string;
      source: string;
      price: number;
      requiresDojo: boolean;
    }>;
    const protectMove = afterMoves.find((m) => m.id === 'protect');
    assert.ok(protectMove, 'Owned TM protect must appear in Dojo moves');
    assert.equal(protectMove.source, 'owned_tm');
    assert.equal(protectMove.price, 0);
    assert.equal(protectMove.requiresDojo, false);

    const learnOwnedRes = await app.inject({
      method: 'POST',
      url: `/api/profile/${profile.id}/once/town/dojo-learn`,
      headers: actionHeaders(),
      payload: { monUid: 'pc_tm_char', moveId: 'protect', slotIndex: 0 },
    });
    assert.equal(learnOwnedRes.statusCode, 200, learnOwnedRes.body);
    assert.equal(learnOwnedRes.json().paid, 0);
    assert.ok(store.get(profile.id)!.safariMons![0].customMoveIds?.includes('protect'));

    // 5. Starting a normal run snapshots hubBag.tms into run.bag.tms; bagWipe clears it
    const startNormal = await app.inject({
      method: 'POST',
      url: '/api/runs/once/start',
      headers: actionHeaders('none'),
      payload: {
        profileId: profile.id,
        starterSpeciesId: 'charmander',
        starterUid: 'pc_tm_char',
        difficulty: 'AVERAGE',
        battleFormat: 'SINGLES',
      },
    });
    assert.equal(startNormal.statusCode, 200, startNormal.body);
    const normalRun = startNormal.json().run as RunState;
    assert.equal(normalRun.bag.tms?.protect, 1, 'Normal run must snapshot owned Hub TM into run.bag.tms');

    await app.inject({
      method: 'POST',
      url: `/api/runs/${profile.id}/once/abandon`,
      headers: actionHeaders(normalRun.id),
      payload: {},
    });

    const startWipe = await app.inject({
      method: 'POST',
      url: '/api/runs/once/start',
      headers: actionHeaders('none'),
      payload: {
        profileId: profile.id,
        starterSpeciesId: 'charmander',
        starterUid: 'pc_tm_char',
        difficulty: 'AVERAGE',
        battleFormat: 'SINGLES',
        configLab: { bagWipe: true },
      },
    });
    assert.equal(startWipe.statusCode, 200, startWipe.body);
    const wipeRun = startWipe.json().run as RunState;
    assert.equal(wipeRun.bag.tms?.protect ?? 0, 0, 'bagWipe run must not carry Hub TMs into run.bag.tms');

    // 6. Verify all 6 newly added Permanent TMs (62 total, 0 overlap with TR pool) & full Return 102-BP support
    assert.equal(TM_CATALOG.length, 62, 'TM_CATALOG should now contain 62 permanent TMs');
    const tmIds = new Set(TM_CATALOG.map((t) => t.moveId));
    assert.equal(tmIds.size, TM_CATALOG.length, 'TM_CATALOG must have no duplicate moveIds');
    for (const added of ['irondefense', 'solarblade', 'mistyterrain', 'return', 'electricterrain', 'psychicterrain']) {
      assert.ok(tmIds.has(added), `TM_CATALOG must contain ${added}`);
    }
    for (const tr of TR_CANDIDATE_CATALOG) {
      assert.ok(!tmIds.has(tr.moveId), `TR_CANDIDATE_CATALOG must not overlap with TM_CATALOG (${tr.moveId})`);
    }
    assert.equal(canSpeciesLearnMove('meowscarada', 'return'), true, 'Gen 9 Facade learners must be able to learn TM Return');
    assert.equal(canSpeciesLearnMove('ditto', 'return'), false, 'Ditto must not learn TM Return');
    assert.equal(makeMoveSlot('return')?.basePower, 102, 'Return move slot must display 102 basePower');

    const retAttacker = createRogueMon({ speciesId: 'snorlax', level: 50, customMoves: ['Return'] });
    const retTarget = createRogueMon({ speciesId: 'snorlax', level: 50, customMoves: ['Splash'] });
    assert.equal(toShowdownSet(retAttacker).happiness, 255, 'Showdown set must default happiness to 255 for Return');
    const retBattle = new RogueBattleSession([retAttacker], [retTarget], {
      kind: 'WILD',
      enemyName: 'Wild',
      levelCap: 60,
      battleSeed: 'tm-return-102-check',
    });
    const initSnap = retBattle.getSnapshot();
    assert.equal(initSnap.availableMoves[0]?.basePower, 102, 'Live battle UI must display Return at 102 BP');
    const turnSnap = retBattle.submitAction({ type: 'move', moveSlot: 1 });
    assert.ok(
      turnSnap.enemyActive && turnSnap.enemyActive.hp < turnSnap.enemyActive.maxHp - 40,
      `Return at 255 happiness must deal real 102-BP damage (dealt ${
        turnSnap.enemyActive ? turnSnap.enemyActive.maxHp - turnSnap.enemyActive.hp : 0
      })`
    );
  });

  test('Starter 3-ball preview ability matches claimed initial starter & embarked random starter exactly', async (t) => {
    const store = new ProfileStore(':memory:');
    const app = await createGameServer(store, 'starter-ability-sync-secret-0123456789ab', true);
    t.after(async () => {
      await app.close();
      store.close();
    });

    const profile = store.createGuest('AbilityTester');
    const token = store.getOrCreateToken(profile.id);
    const headers = { 'x-profile-token': token };
    let seq = 1;
    const actionHeaders = (runId?: string) => {
      const rev = store.actions.revision(profile.id);
      const nonce = (seq++).toString(16).padStart(32, '0');
      return {
        ...headers,
        'x-action-id': `${rev}.${nonce}`,
        ...(runId !== undefined ? { 'x-run-id': runId } : {}),
      };
    };

    // 1. Roll initial 3-ball offer and force Growlithe's secondary ability ('Flash Fire', slot '1')
    const roll1 = await app.inject({
      method: 'GET',
      url: `/api/starters/roll?pokedexVariant=ROGUE_MODERN&profileId=${profile.id}`,
      headers,
    });
    assert.equal(roll1.statusCode, 200);
    const p1 = store.get(profile.id)!;
    const canonicalVariant = p1.pendingStarterOffer!.pokedexVariant;
    p1.pendingStarterOffer = {
      pokedexVariant: canonicalVariant,
      triangleTypes: ['Fire', 'Water', 'Grass'],
      rolledAt: new Date().toISOString(),
      starters: [
        { speciesId: 'growlithe', dexNum: 58, name: 'Growlithe', zhName: '卡蒂狗', types: ['Fire'], bst: 350, ability: 'Flash Fire', shiny: false, triangleType: 'Fire' },
        { speciesId: 'poliwag', dexNum: 60, name: 'Poliwag', zhName: '蚊香蝌蚪', types: ['Water'], bst: 300, ability: 'Damp', shiny: false, triangleType: 'Water' },
        { speciesId: 'oddish', dexNum: 43, name: 'Oddish', zhName: '走路草', types: ['Grass', 'Poison'], bst: 320, ability: 'Chlorophyll', shiny: false, triangleType: 'Grass' },
      ],
    };
    store.saveProfile(p1);

    // Re-fetching /api/starters/roll must preserve slot '1' ('Flash Fire'), never clobber to slot '0' ('Intimidate')
    const cachedRoll = await app.inject({
      method: 'GET',
      url: `/api/starters/roll?pokedexVariant=ROGUE_MODERN&profileId=${profile.id}`,
      headers,
    });
    assert.equal(cachedRoll.statusCode, 200);
    assert.equal(cachedRoll.json().starters[0].ability, 'Flash Fire');

    // Claiming Growlithe must grant the exact previewed 'Flash Fire' ability in PC Box
    const claimRes = await app.inject({
      method: 'POST',
      url: `/api/profile/${profile.id}/claim-starter`,
      headers,
      payload: { speciesId: 'growlithe', shiny: false },
    });
    assert.equal(claimRes.statusCode, 200, claimRes.body);
    assert.equal(store.get(profile.id)!.safariMons![0].ability, 'Flash Fire');

    // 2. Temporary random starter embark must also grant the exact previewed secondary ability ('Damp' for Poliwag)
    const p2 = store.get(profile.id)!;
    p2.pendingStarterOffer = {
      pokedexVariant: canonicalVariant,
      triangleTypes: ['Fire', 'Water', 'Grass'],
      rolledAt: new Date().toISOString(),
      starters: [
        { speciesId: 'growlithe', dexNum: 58, name: 'Growlithe', zhName: '卡蒂狗', types: ['Fire'], bst: 350, ability: 'Flash Fire', shiny: false, triangleType: 'Fire' },
        { speciesId: 'poliwag', dexNum: 60, name: 'Poliwag', zhName: '蚊香蝌蚪', types: ['Water'], bst: 300, ability: 'Damp', shiny: false, triangleType: 'Water' },
        { speciesId: 'oddish', dexNum: 43, name: 'Oddish', zhName: '走路草', types: ['Grass', 'Poison'], bst: 320, ability: 'Chlorophyll', shiny: false, triangleType: 'Grass' },
      ],
    };
    store.saveProfile(p2);

    const startRandom = await app.inject({
      method: 'POST',
      url: '/api/runs/once/start',
      headers: actionHeaders('none'),
      payload: {
        profileId: profile.id,
        starterSpeciesId: 'poliwag',
        isTemporaryRandomStarter: true,
        difficulty: 'AVERAGE',
        battleFormat: 'SINGLES',
      },
    });
    assert.equal(startRandom.statusCode, 200, startRandom.body);
    const run = startRandom.json().run as RunState;
    assert.equal(run.party[0].speciesId, 'poliwag');
    assert.equal(run.party[0].ability, 'Damp', 'Temporary random starter must preserve previewed secondary ability');
  });
});
