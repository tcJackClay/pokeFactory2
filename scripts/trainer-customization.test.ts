import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveLocalTrainerSpriteKey } from '../packages/assets/src/index.ts';
import { getDexSpeciesById, getSpeciesLineageIds } from '../packages/battle-adapter/src/dexLookup.ts';
import {
  ACHIEVEMENTS_CATALOG,
  CARD_FRAMES_CATALOG,
  calculateTrainerRank,
  evaluateTrainerLookProgress,
  getAlmostThereLooks,
  getCardFrameById,
  getUnlockedLookIds,
  getUnlockedThemeIds,
  normalizeUiThemeId,
  resolveActiveThemeId,
  resolveEquippedTrainerSprite,
  syncClaimedAchievementCosmetics,
  syncProfileLooksAndThemes,
  TRAINER_LOOKS_CATALOG,
  UI_THEMES_CATALOG,
} from '../packages/rogue-core/src/index.ts';
import { getRunAppearanceSnapshot } from '../packages/game-engine/src/victoryLap.js';
import type { PlayerProfile, RunState } from '../packages/shared/src/index.ts';

function makeTestProfile(overrides: Partial<PlayerProfile> = {}): PlayerProfile {
  const now = new Date().toISOString();
  return {
    id: 'guest_test00000001',
    nickname: '测试员',
    isGuest: true,
    money: 4000,
    buildingSupplies: 0,
    townStyle: 'wooden',
    unlockedTownStyles: ['wooden'],
    completedQuests: [],
    claimedQuests: [],
    safariSpeciesIds: [],
    safariMons: [],
    shinySafariSpeciesIds: [],
    masteredSpeciesIds: [],
    hallOfFameCount: 0,
    unlockedCardIds: ['brendan', 'may'],
    equippedCardId: 'brendan',
    bestPartySpeciesIds: [],
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

test('Every Trainer Look sprite resolves to a real local asset key (zero fallback to cooltrainer_m except cooltrainer_m itself)', () => {
  assert.ok(TRAINER_LOOKS_CATALOG.length >= 60, `expected >= 60 looks, got ${TRAINER_LOOKS_CATALOG.length}`);
  const ids = new Set<string>();
  for (const look of TRAINER_LOOKS_CATALOG) {
    assert.ok(!ids.has(look.id), `duplicate look id ${look.id}`);
    ids.add(look.id);
    const resolved = resolveLocalTrainerSpriteKey(look.trainerSprite, '__MISSING__');
    assert.notEqual(resolved, '__MISSING__', `missing local sprite for ${look.id} (${look.trainerSprite})`);
  }
});

test('Hybrid Trainer Look unlocks work for card-linked, defeat-drop, Pokédex lineage bond, and secret achievements', () => {
  const profile = makeTestProfile({
    unlockedCardIds: ['brendan', 'may', 'cynthia'],
    equippedCardId: 'cynthia',
    safariSpeciesIds: ['gengar', 'mismagius'], // evolved forms count for gastly + misdreavus (Morty)!
    completedQuests: ['gen3_clear'],
  });

  const { newlyUnlockedLooks } = syncProfileLooksAndThemes(profile, {
    newlyDefeatedSprite: 'aqua_leader_archie',
    lineageResolver: getSpeciesLineageIds,
  });

  const unlocked = new Set(getUnlockedLookIds(profile, getSpeciesLineageIds));
  assert.ok(unlocked.has('card_cynthia'), 'card-linked look unlocks with card');
  assert.ok(unlocked.has('look_archie'), 'defeat-drop look unlocks on defeating boss sprite');
  assert.ok(unlocked.has('look_morty'), 'dex-bond look unlocks via evolved species lineage');
  assert.ok(unlocked.has('look_rs_brendan'), 'secret achievement look unlocks on gen3_clear');
  assert.ok(!unlocked.has('look_misty'), 'uncollected dex-bond look stays locked');
  assert.ok(!unlocked.has('look_serena'), 'unpurchased gold look stays locked');
  assert.ok(newlyUnlockedLooks.some((l) => l.id === 'look_archie'));
});

test('Decoupled Trainer Look overrides equippedCard sprite while falling back safely when locked or null', () => {
  const profile = makeTestProfile({
    unlockedCardIds: ['brendan', 'may', 'cynthia'],
    equippedCardId: 'cynthia',
    unlockedLookIds: ['card_brendan', 'card_may', 'card_cynthia', 'look_archie'],
    equippedLookId: 'look_archie',
  });

  assert.equal(resolveEquippedTrainerSprite(profile, 'cynthia', getSpeciesLineageIds), 'aqua_leader_archie');

  // Resetting equippedLookId returns to the tactical card's sprite
  profile.equippedLookId = null;
  assert.equal(resolveEquippedTrainerSprite(profile, 'cynthia', getSpeciesLineageIds), 'cynthia');

  // Equipping an unlocked-check-failing look falls back safely to the card sprite
  profile.equippedLookId = 'look_serena';
  assert.equal(resolveEquippedTrainerSprite(profile, 'cynthia', getSpeciesLineageIds), 'cynthia');
});

test('Almost-There helper highlights partial Pokédex bonds and excludes secret looks', () => {
  const profile = makeTestProfile({
    safariSpeciesIds: ['starmie'], // 1/2 for Misty (staryu + psyduck)
    money: 200,
  });
  const almost = getAlmostThereLooks(profile, 3, getSpeciesLineageIds);
  assert.ok(almost.some((a) => a.look.id === 'look_misty' && a.progress.current === 1 && a.progress.target === 2));
  assert.ok(almost.every((a) => !a.look.secret), 'secret looks never leak into almost-there');

  const misty = TRAINER_LOOKS_CATALOG.find((l) => l.id === 'look_misty')!;
  const p = evaluateTrainerLookProgress(misty, profile, getSpeciesLineageIds);
  assert.equal(p.unlocked, false);
  assert.equal(p.current, 1);
  assert.equal(p.target, 2);
});

test('13 Legendary, Seasonal & Character Themes respect unlocks, verified icons, 4-char titles, and legacy migration', () => {
  assert.equal(UI_THEMES_CATALOG.length, 13);
  const legendary = UI_THEMES_CATALOG.filter((t) => t.group === 'legendary');
  const character = UI_THEMES_CATALOG.filter((t) => t.group === 'character');
  assert.equal(legendary.length, 7);
  assert.equal(character.length, 6);

  const names = new Set<string>();
  for (const t of UI_THEMES_CATALOG) {
    assert.ok(!names.has(t.nameZh), `duplicate theme name ${t.nameZh}`);
    names.add(t.nameZh);
    assert.equal(t.nameZh.length, 4, `theme ${t.id} title should stay a concise 4-char name: ${t.nameZh}`);
    if (t.iconKind === 'pokemon') {
      assert.ok(getDexSpeciesById(t.iconId)?.num, `invalid legendary speciesId ${t.iconId}`);
    } else {
      assert.notEqual(
        resolveLocalTrainerSpriteKey(t.iconId, '__MISSING__'),
        '__MISSING__',
        `missing trainer sprite ${t.iconId}`
      );
    }
  }

  // Legacy theme IDs migrate seamlessly without breaking saves
  assert.equal(normalizeUiThemeId('eevee_cafe'), 'n_cube');
  assert.equal(normalizeUiThemeId('gengar_night'), 'red_silver');

  const profile = makeTestProfile({
    townStyle: 'flowers',
    unlockedTownStyles: ['wooden', 'flowers'],
    completedQuests: ['champion', 'diff_brutal_clear', 'safari_15', 'vl_streak_5'],
  });

  const themes = new Set(getUnlockedThemeIds(profile));
  assert.ok(themes.has('wooden'));
  assert.ok(themes.has('flowers'));
  assert.ok(!themes.has('champion_hall'));
  assert.ok(themes.has('rayquaza_jade'), 'champion unlocks rayquaza_jade');
  assert.ok(themes.has('cynthia_gold'), 'diff_brutal_clear unlocks cynthia_gold');
  assert.ok(themes.has('n_cube'), 'safari_15 unlocks n_cube');
  assert.ok(themes.has('marnie_punk'), 'vl_streak_5 unlocks marnie_punk');
  assert.ok(!themes.has('rainbow_prism'), 'gen_explorer_3 still locked');

  // Default falls back to townStyle when equippedThemeId not set
  assert.equal(resolveActiveThemeId(profile), 'flowers');

  // Switching equippedThemeId to an earned achievement theme resolves cleanly
  profile.equippedThemeId = 'cynthia_gold';
  assert.equal(resolveActiveThemeId(profile), 'cynthia_gold');

  // Legacy equippedThemeId migrates cleanly if target is unlocked
  profile.equippedThemeId = 'eevee_cafe' as any;
  assert.equal(resolveActiveThemeId(profile), 'n_cube');

  // Attempting to equip a locked theme falls back safely to townStyle
  profile.equippedThemeId = 'rainbow_prism';
  assert.equal(resolveActiveThemeId(profile), 'flowers');
});

test('30 Pixel/Geometric Avatar Frames have valid metadata, achievement links, and auto-sync unlock', () => {
  assert.equal(CARD_FRAMES_CATALOG.length, 30);
  const ids = new Set<string>();
  const validAchIds = new Set(ACHIEVEMENTS_CATALOG.map((a) => a.id));
  let freeCount = 0;
  let goldCount = 0;
  let achCount = 0;

  for (const frame of CARD_FRAMES_CATALOG) {
    assert.ok(!ids.has(frame.id), `duplicate frame id ${frame.id}`);
    ids.add(frame.id);
    assert.ok(frame.motif && frame.motif.length > 0, `frame ${frame.id} missing motif`);
    assert.ok(frame.accentHex.startsWith('#'), `frame ${frame.id} missing hex color`);
    assert.ok(frame.descZh.length <= 16, `frame ${frame.id} desc too verbose: ${frame.descZh}`);
    if (frame.unlockType === 'free') freeCount += 1;
    else if (frame.unlockType === 'gold') {
      goldCount += 1;
      assert.ok((frame.priceMoney ?? 0) > 0, `gold frame ${frame.id} needs positive price`);
    } else if (frame.unlockType === 'achievement') {
      achCount += 1;
      assert.ok(
        frame.sourceAchievementId && validAchIds.has(frame.sourceAchievementId),
        `achievement frame ${frame.id} references unknown achievement ${frame.sourceAchievementId}`
      );
      const linkedAch = ACHIEVEMENTS_CATALOG.find((a) => a.id === frame.sourceAchievementId);
      assert.equal(
        linkedAch?.rewardFrameId,
        frame.id,
        `achievement ${frame.sourceAchievementId} must declare rewardFrameId=${frame.id} to match CARD_FRAMES_CATALOG`
      );
    }
  }

  assert.equal(freeCount, 2);
  assert.equal(goldCount, 8);
  assert.equal(achCount, 20);
  assert.equal(getCardFrameById('pokeball_ring').motif, 'pokeball');
  assert.equal(getCardFrameById('ten_crowns_imperial').motif, 'ten_crowns');
  assert.equal(getCardFrameById('mirror_prism').motif, 'mirror');
  assert.equal(getCardFrameById('emerald_mayor').motif, 'town');
  assert.equal(getCardFrameById('element_master').motif, 'element');
  assert.equal(getCardFrameById('christmas_wreath').motif, 'wreath');

  const profile = makeTestProfile({
    completedQuests: [
      'champion',
      'shiny_a_day',
      'gen_master_all',
      'hall_of_fame_10',
      'vl_self_mirror',
      'town_districts_all',
      'monotype_5',
    ],
    claimedQuests: [],
    unlockedFrameIds: ['classic_mint'],
  });
  syncClaimedAchievementCosmetics(profile);
  const unlocked = new Set(profile.unlockedFrameIds ?? []);
  assert.ok(unlocked.has('classic_mint'));
  assert.ok(unlocked.has('pokeball_ring'));
  assert.ok(unlocked.has('league_crown'), 'champion unlocks league_crown');
  assert.ok(unlocked.has('shiny_spark'), 'shiny_a_day unlocks shiny_spark');
  assert.ok(unlocked.has('rainbow_nine_gens'), 'gen_master_all unlocks rainbow_nine_gens');
  assert.ok(unlocked.has('ten_crowns_imperial'), 'hall_of_fame_10 unlocks ten_crowns_imperial');
  assert.ok(unlocked.has('mirror_prism'), 'vl_self_mirror unlocks mirror_prism');
  assert.ok(unlocked.has('emerald_mayor'), 'town_districts_all unlocks emerald_mayor');
  assert.ok(unlocked.has('element_master'), 'monotype_5 unlocks element_master');
  assert.ok(!unlocked.has('brutal_obsidian'), 'unearned achievement frame stays locked');
});

test('getRunAppearanceSnapshot freezes historical trainerRank while keeping live nickname', () => {
  const profile = makeTestProfile({
    nickname: '冠军小智',
    hallOfFameCount: 12,
    totalBattlesWon: 240,
    equippedCardId: 'cynthia',
    equippedFrameId: 'ten_crowns_imperial',
    equippedTitleId: 'title_hof_10',
  });
  const liveRank = calculateTrainerRank(profile).rank;
  assert.ok(liveRank > 10, `expected high live rank, got ${liveRank}`);

  const frozenRun = {
    equippedCardId: 'red',
    equippedLookId: 'look_red',
    trainerSprite: 'red',
    equippedTitleId: 'title_hof_rookie',
    equippedFrameId: 'mirror_prism',
    trainerRank: 7,
  } as unknown as RunState;

  const snapFrozen = getRunAppearanceSnapshot(frozenRun, profile);
  assert.equal(snapFrozen.nickname, '冠军小智');
  assert.equal(snapFrozen.trainerRank, 7);
  assert.equal(snapFrozen.equippedCardId, 'red');
  assert.equal(snapFrozen.equippedFrameId, 'mirror_prism');
  assert.equal(snapFrozen.equippedTitleId, 'title_hof_rookie');

  const legacyRun = {
    equippedCardId: 'brendan',
  } as unknown as RunState;
  const snapLegacy = getRunAppearanceSnapshot(legacyRun, profile);
  assert.equal(snapLegacy.trainerRank, liveRank);
});

test('All Trainer Look unlock hints stay concise (no bloated descriptions)', () => {
  for (const look of TRAINER_LOOKS_CATALOG) {
    assert.ok(
      look.unlockConditionZh.length <= 18,
      `look ${look.id} unlockConditionZh too long (${look.unlockConditionZh.length}): ${look.unlockConditionZh}`
    );
  }
});
