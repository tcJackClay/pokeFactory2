import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveLocalTrainerSpriteKey } from '../packages/assets/src/index.ts';
import { getSpeciesLineageIds } from '../packages/battle-adapter/src/dexLookup.ts';
import {
  evaluateTrainerLookProgress,
  getAlmostThereLooks,
  getUnlockedLookIds,
  getUnlockedThemeIds,
  resolveActiveThemeId,
  resolveEquippedTrainerSprite,
  syncProfileLooksAndThemes,
  TRAINER_LOOKS_CATALOG,
  UI_THEMES_CATALOG,
} from '../packages/rogue-core/src/index.ts';
import type { PlayerProfile } from '../packages/shared/src/index.ts';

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

test('11 Curated Complete Themes respect town unlocks and achievement unlocks cleanly', () => {
  assert.equal(UI_THEMES_CATALOG.length, 11);
  const profile = makeTestProfile({
    townStyle: 'flowers',
    unlockedTownStyles: ['wooden', 'flowers'],
    completedQuests: ['champion', 'diff_brutal_clear'],
  });

  const themes = new Set(getUnlockedThemeIds(profile));
  assert.ok(themes.has('wooden'));
  assert.ok(themes.has('flowers'));
  assert.ok(!themes.has('champion_hall'));
  assert.ok(themes.has('rayquaza_jade'), 'champion unlocks rayquaza_jade');
  assert.ok(themes.has('cynthia_gold'), 'diff_brutal_clear unlocks cynthia_gold');
  assert.ok(!themes.has('rainbow_prism'), 'gen_explorer_3 still locked');

  // Default falls back to townStyle when equippedThemeId not set
  assert.equal(resolveActiveThemeId(profile), 'flowers');

  // Switching equippedThemeId to an earned achievement theme resolves cleanly
  profile.equippedThemeId = 'cynthia_gold';
  assert.equal(resolveActiveThemeId(profile), 'cynthia_gold');

  // Attempting to equip a locked theme falls back safely to townStyle
  profile.equippedThemeId = 'rainbow_prism';
  assert.equal(resolveActiveThemeId(profile), 'flowers');
});
