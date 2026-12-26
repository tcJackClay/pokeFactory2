import assert from 'node:assert/strict';
import test from 'node:test';
import { getSpeciesZh } from '../packages/assets/src/client.js';
import {
  buildUniqueMonFromOffer,
  evolveRogueMon,
  generateWildEncounter,
  getDexSpeciesById,
  getHubEvolutionOptions,
  getItemEvolutionIds,
  getItemEvolutionsForMon,
  rollSeasonalUniqueOffer,
  UNIQUE_ALLOWED_ABILITIES_SET,
  UNIQUE_ALLOWED_MOVES_SET,
} from '../packages/battle-adapter/src/index.js';
import {
  createLocalGameEngine,
  LocalProfileStore,
  sanitizeImportedProfile,
} from '../packages/game-engine/src/index.js';
import {
  ACHIEVEMENTS_CATALOG,
  CARD_FRAMES_CATALOG,
  CHRISTMAS_ACHIEVEMENT_ID,
  CHRISTMAS_BADGE_ID,
  CHRISTMAS_EVENT_END_MS,
  CHRISTMAS_EVENT_ID,
  CHRISTMAS_EVENT_REFRESH_COST,
  CHRISTMAS_EVENT_RUN_STAGES,
  CHRISTMAS_EVENT_STARTER_LEVEL,
  CHRISTMAS_EVENT_START_MS,
  CHRISTMAS_FRAME_ID,
  CHRISTMAS_THEME_ID,
  CHRISTMAS_TITLE_ID,
  CHRISTMAS_UNIQUE_CATALOG,
  calculateTrainerRank,
  getExoticDexCollection,
  getExoticTraitLabel,
  getUnlockedThemeIds,
  getVisibleExoticDexCatalog,
  isChristmasEventActive,
  isChristmasUniqueId,
  resolveActiveThemeId,
  UNIQUE_LAB_SIGNALS_CATALOG,
} from '../packages/rogue-core/src/index.js';
import type { DynamicUniqueOffer, PlayerProfile } from '../packages/shared/src/index.js';

async function jsonReq(app: Awaited<ReturnType<typeof createLocalGameEngine>>, path: string, init?: RequestInit) {
  const res = await app.handleFetch(path, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  const body = await res.json();
  return { status: res.status, ok: res.ok, body };
}

test('Christmas event time window activates on Dec 23 2026 - Jan 5 2027 UTC+8 and deactivates outside', () => {
  assert.equal(isChristmasEventActive(CHRISTMAS_EVENT_START_MS - 1000), false);
  assert.equal(isChristmasEventActive(CHRISTMAS_EVENT_START_MS), true);
  assert.equal(isChristmasEventActive(Date.UTC(2026, 11, 25, 12, 0, 0)), true);
  assert.equal(isChristmasEventActive(CHRISTMAS_EVENT_END_MS), true);
  assert.equal(isChristmasEventActive(CHRISTMAS_EVENT_END_MS + 1000), false);
});

test('3 Christmas Exotics have valid dex species, curated whitelisted abilities/moves, and do not pollute permanent 24-Exotic catalog', () => {
  assert.equal(CHRISTMAS_UNIQUE_CATALOG.length, 3);
  assert.equal(UNIQUE_LAB_SIGNALS_CATALOG.length, 24);
  const permIds = new Set(UNIQUE_LAB_SIGNALS_CATALOG.map((s) => s.id));

  for (const tpl of CHRISTMAS_UNIQUE_CATALOG) {
    assert.ok(isChristmasUniqueId(tpl.id));
    assert.ok(!permIds.has(tpl.id), `${tpl.id} must stay isolated from permanent 24 Exotics`);
    const dex = getDexSpeciesById(tpl.speciesId);
    assert.ok(dex && dex.num > 0, `invalid species ${tpl.speciesId}`);
    assert.ok(
      UNIQUE_ALLOWED_ABILITIES_SET.has(tpl.ability.toLowerCase()),
      `ability ${tpl.ability} must be whitelisted`
    );
    const moves = [tpl.signatureMoveId, ...(tpl.extraMoveIds ?? [])];
    assert.equal(moves.length, 4, `${tpl.id} must have 4 moves`);
    for (const mv of moves) {
      assert.ok(UNIQUE_ALLOWED_MOVES_SET.has(mv), `move ${mv} must be whitelisted`);
    }
  }

  // Permanent achievement catalog includes seasonal christmas_festival flagged with SEASONAL_EVENT
  const ach = ACHIEVEMENTS_CATALOG.find((a) => a.id === CHRISTMAS_ACHIEVEMENT_ID);
  assert.ok(ach);
  assert.ok(ach.flags.includes('SEASONAL_EVENT'));
  assert.equal(ach.rewardFrameId, CHRISTMAS_FRAME_ID);
  assert.equal(ach.rewardTitleId, CHRISTMAS_TITLE_ID);
  assert.equal(ach.rewardBadgeId, CHRISTMAS_BADGE_ID);
  assert.ok(CARD_FRAMES_CATALOG.some((f) => f.id === CHRISTMAS_FRAME_ID && f.motif === 'wreath'));
});

test('Isolated seasonal sub-seed never perturbs main encounter RNG or Lab unique offers', () => {
  const seasonalOffer = rollSeasonalUniqueOffer({
    catalog: CHRISTMAS_UNIQUE_CATALOG,
    rng: () => 0.5, // non-shiny
  });
  assert.ok(seasonalOffer.id.startsWith('xmas_'));
  assert.equal(seasonalOffer.rarity, 'EXOTIC');
  assert.equal(seasonalOffer.lockCost, 0);

  // 1. Baseline wild encounter without seasonal offer vs with seasonal offer (rollChance=0) -> 100% identical!
  const baseWild = generateWildEncounter({
    stage: 1,
    levelCap: 16,
    diffBonus: 0,
    roomType: 'ROUTE',
    doubles: false,
    shinyCharm: false,
    seed: 'FIXED-SEED-XMAS-001',
    routeTypeHint: 'Ice',
  });
  const withDormantSeasonal = generateWildEncounter({
    stage: 1,
    levelCap: 16,
    diffBonus: 0,
    roomType: 'ROUTE',
    doubles: false,
    shinyCharm: false,
    seed: 'FIXED-SEED-XMAS-001',
    routeTypeHint: 'Ice',
    seasonalUniqueOffer: seasonalOffer,
    seasonalUniqueRollChance: 0,
  });
  assert.equal(withDormantSeasonal.enemyTeam[0].speciesId, baseWild.enemyTeam[0].speciesId);
  assert.equal(withDormantSeasonal.enemyTeam[0].nature, baseWild.enemyTeam[0].nature);
  assert.deepEqual(withDormantSeasonal.enemyTeam[0].ivs, baseWild.enemyTeam[0].ivs);
  assert.equal(withDormantSeasonal.triggeredSeasonalUniqueId, undefined);

  // 2. When seasonal triggers (rollChance=1), returns 4x31 Christmas Exotic with curated kit & triggeredSeasonalUniqueId
  const triggered = generateWildEncounter({
    stage: 2,
    levelCap: 24,
    diffBonus: 0,
    roomType: 'ROUTE',
    doubles: false,
    shinyCharm: false,
    seed: 'FIXED-SEED-XMAS-002',
    routeTypeHint: 'Grass',
    seasonalUniqueOffer: seasonalOffer,
    seasonalUniqueRollChance: 1,
  });
  assert.equal(triggered.triggeredSeasonalUniqueId, seasonalOffer.id);
  assert.equal(triggered.triggeredUniqueSignalId, undefined);
  const triggeredMon = triggered.enemyTeam[0];
  assert.equal(triggeredMon.speciesId, seasonalOffer.speciesId);
  assert.equal(triggeredMon.ability, seasonalOffer.exoticAbility);
  assert.equal(triggeredMon.uniqueMeta?.rarity, 'EXOTIC');
  assert.equal(triggeredMon.uniqueMeta?.exoticTemplateId, seasonalOffer.exoticTemplateId);
  const perfectIvCount = Object.values(triggeredMon.ivs).filter((v) => v === 31).length;
  assert.ok(perfectIvCount >= 4, `expected >= 4x31 IVs, got ${perfectIvCount}`);

  // 3. When regular Lab uniqueOffer ALSO triggers on the same node, Lab wins and seasonal is NOT consumed!
  const labOffer: DynamicUniqueOffer = {
    id: 'lab_test_offer_1',
    speciesId: 'pikachu',
    dexNum: 25,
    name: 'Pikachu',
    rarity: 'EPIC',
    exoticMoveIds: ['surf'],
    nature: 'Timid',
    runsRemaining: 2,
    lockCost: 1000,
    locked: true,
    paid: true,
  };
  const bothActive = generateWildEncounter({
    stage: 2,
    levelCap: 24,
    diffBonus: 0,
    roomType: 'ROUTE',
    doubles: false,
    shinyCharm: false,
    seed: 'FIXED-SEED-XMAS-003',
    routeTypeHint: 'Electric',
    uniqueOffers: [labOffer],
    uniqueRollChance: 1,
    seasonalUniqueOffer: seasonalOffer,
    seasonalUniqueRollChance: 1,
  });
  assert.equal(bothActive.triggeredUniqueSignalId, labOffer.id);
  assert.equal(bothActive.triggeredSeasonalUniqueId, undefined);
  assert.equal(bothActive.enemyTeam[0].speciesId, 'pikachu');
});

test('Christmas event engine endpoints work with zero Lab unlock, preserve isolation, and survive save sanitization', async () => {
  const store = new LocalProfileStore();
  const app = await createLocalGameEngine(store, { localMode: true });

  // Create a brand-new guest profile with zero town districts and zero Lab upgrades
  const guestRes = await jsonReq(app, '/api/auth/guest', {
    method: 'POST',
    body: JSON.stringify({ nickname: '冬夜新手' }),
  });
  assert.equal(guestRes.status, 200);
  const profileId = (guestRes.body.profile as PlayerProfile).id;
  const authToken = (guestRes.body.authToken ?? guestRes.body.token) as string | undefined;
  const authHeaders = authToken ? { 'X-Profile-Token': authToken } : {};

  // Give starter + money for refresh test
  const p0 = store.get(profileId)!;
  p0.money = 1200;
  p0.townDistricts = [];
  p0.hubUpgrades = [];
  store.saveProfile(p0);

  // 1. GET /events/christmas works with ZERO unlocks and rolls 1 of the 3 Christmas Exotics
  const info = await jsonReq(app, `/api/profile/${profileId}/events/christmas`, { headers: authHeaders });
  assert.equal(info.status, 200);
  assert.equal(info.body.active, true);
  assert.equal(info.body.catalog.length, 3);
  assert.ok(info.body.state.offer);
  assert.ok(isChristmasUniqueId(info.body.state.offer.id));
  assert.equal(info.body.state.tracking, false);
  assert.equal((info.body.profile.uniqueLabOffers ?? []).length, 0);

  // 2. Toggle 活动追踪 (₽0) — does not cost money and does not touch uniqueLabOffers
  const trackOn = await jsonReq(app, `/api/profile/${profileId}/events/christmas/track`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({ tracking: true }),
  });
  assert.equal(trackOn.status, 200);
  assert.equal(trackOn.body.tracking, true);
  assert.equal(trackOn.body.profile.money, 1200);
  assert.equal((trackOn.body.profile.uniqueLabOffers ?? []).length, 0);

  // 3. Refresh offer costs ₽500 and rotates to a different Christmas Exotic
  const prevTemplate = trackOn.body.state.offer.exoticTemplateId;
  const refreshed = await jsonReq(app, `/api/profile/${profileId}/events/christmas/refresh`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({}),
  });
  assert.equal(refreshed.status, 200);
  assert.equal(refreshed.body.paid, CHRISTMAS_EVENT_REFRESH_COST);
  assert.equal(refreshed.body.profile.money, 1200 - CHRISTMAS_EVENT_REFRESH_COST);
  assert.notEqual(refreshed.body.state.offer.exoticTemplateId, prevTemplate);
  assert.equal(refreshed.body.state.tracking, false);

  // 4. Claim free permanent theme 冬夜暖灯
  const themeClaim = await jsonReq(app, `/api/profile/${profileId}/events/christmas/claim-theme`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({ equip: true }),
  });
  assert.equal(themeClaim.status, 200);
  assert.equal(themeClaim.body.state.themeClaimed, true);
  assert.ok(getUnlockedThemeIds(themeClaim.body.profile).includes(CHRISTMAS_THEME_ID));
  assert.equal(resolveActiveThemeId(themeClaim.body.profile), CHRISTMAS_THEME_ID);

  // 5. Milestone claim rejects before eligibility
  const earlyClaim = await jsonReq(app, `/api/profile/${profileId}/events/christmas/claim-milestone`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({}),
  });
  assert.equal(earlyClaim.status, 400);

  // 6. Simulate catching a Christmas Exotic -> milestone becomes eligible, permanent 24-Exotic stays untouched
  const pMid = store.get(profileId)!;
  pMid.christmasEvent = {
    ...pMid.christmasEvent!,
    milestoneEligible: true,
    caughtTemplateIds: ['xmas_snorlax'],
  };
  store.saveProfile(pMid);

  const milestoneClaim = await jsonReq(app, `/api/profile/${profileId}/events/christmas/claim-milestone`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({}),
  });
  assert.equal(milestoneClaim.status, 200);
  const afterProfile = milestoneClaim.body.profile as PlayerProfile;
  assert.equal(afterProfile.christmasEvent?.milestoneClaimed, true);
  assert.ok(afterProfile.unlockedFrameIds?.includes(CHRISTMAS_FRAME_ID));
  assert.ok(afterProfile.unlockedTitleIds?.includes(CHRISTMAS_TITLE_ID));
  assert.ok(afterProfile.unlockedBadgeIds?.includes(CHRISTMAS_BADGE_ID));
  assert.ok(afterProfile.completedQuests.includes(CHRISTMAS_ACHIEVEMENT_ID));
  assert.equal((afterProfile.collectedExoticIds ?? []).length, 0);

  // 7. Save sanitization preserves christmasEvent offer, theme, frame, title, badge & caught templates
  const sanitized = sanitizeImportedProfile(afterProfile, { signed: true, safeProfileId: profileId });
  assert.equal(sanitized.christmasEvent?.themeClaimed, true);
  assert.equal(sanitized.christmasEvent?.milestoneClaimed, true);
  assert.deepEqual(sanitized.christmasEvent?.caughtTemplateIds, ['xmas_snorlax']);
  assert.ok(sanitized.christmasEvent?.offer?.exoticTemplateId);
  assert.ok(sanitized.unlockedThemeIds?.includes(CHRISTMAS_THEME_ID));
  assert.ok(sanitized.unlockedFrameIds?.includes(CHRISTMAS_FRAME_ID));
});

test('Direction A: 3-stage Winter Expedition ignores all Embark Panel configs and guarantees seasonal offer', async () => {
  const store = new LocalProfileStore();
  const app = await createLocalGameEngine(store, { localMode: true });

  const guestRes = await jsonReq(app, '/api/auth/guest', {
    method: 'POST',
    body: JSON.stringify({ nickname: '冬夜远征员' }),
  });
  assert.equal(guestRes.status, 200);
  const profileId = (guestRes.body.profile as PlayerProfile).id;
  const authToken = (guestRes.body.authToken ?? guestRes.body.token) as string | undefined;
  const authHeaders = authToken ? { 'X-Profile-Token': authToken } : {};

  // Adopt a starter & enable hardcore unlocks on profile so we prove the expedition ignores every panel setting
  const p = store.get(profileId)!;
  const now = new Date().toISOString();
  p.hasClaimedInitialStarter = true;
  p.safariSpeciesIds = ['mudkip', 'eevee'];
  p.preferredStarterSpeciesId = 'mudkip';
  p.preferredStarterUid = 'starter_mudkip';
  p.safariMons = [
    {
      uid: 'starter_mudkip',
      speciesId: 'mudkip',
      dexNum: 258,
      name: 'Mudkip',
      nature: 'Adamant',
      ability: 'Torrent',
      shiny: false,
      ivs: { hp: 31, atk: 31, def: 31, spa: 20, spd: 25, spe: 31 },
      pokeball: 'poke-ball',
      caughtAt: now,
    },
  ];
  p.townDistricts = ['town_square', 'prof_lab', 'challenge_frontier'];
  p.hubUpgrades = [
    'town_square_hard',
    'town_square_doubles',
    'town_square_campaigns',
    'town_lab_dex_rules',
    'town_lab_unique_mon',
    'frontier_mega',
  ];
  p.patchMode = true;
  store.saveProfile(p);

  const startRes = await jsonReq(app, '/api/runs/start', {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      profileId,
      starterSpeciesId: 'mudkip',
      starterUid: 'starter_mudkip',
      daycarePartnerSpeciesId: 'eevee',
      difficulty: 'BRUTAL',
      battleFormat: 'DOUBLES',
      campaignId: 'one_hp',
      patchMode: true,
      enabledGimmicks: ['mega'],
      enemyGimmicksEnabled: true,
      configLab: { expAll: true, overLevel: true, evGain: false, releaseOnFaint: true, bagWipe: true, rainbowMode: true },
      seed: 'HARDCORE-FIXED-SEED',
      seasonalEventId: CHRISTMAS_EVENT_ID,
    }),
  });
  assert.equal(startRes.status, 200);
  const run = startRes.body.run;
  assert.equal(run.seasonalEventId, CHRISTMAS_EVENT_ID);
  assert.equal(run.maxStages, CHRISTMAS_EVENT_RUN_STAGES);
  assert.equal(run.difficulty, 'EASY');
  assert.equal(run.battleFormat, 'SINGLES');
  assert.equal(run.campaignId, 'standard');
  assert.equal(run.patchMode, false);
  assert.equal(run.configLab.releaseOnFaint, false);
  assert.equal(run.configLab.bagWipe, false);
  assert.equal(run.configLab.rainbowMode, false);
  assert.equal(run.enabledGimmicks.length, 0);
  assert.equal(run.enemyGimmicksEnabled, false);
  assert.equal(run.usedCustomSeed, undefined);
  assert.ok(String(run.seed).startsWith('XMAS-'));
  assert.equal(run.party.length, 1);
  assert.equal(run.party[0].level, CHRISTMAS_EVENT_STARTER_LEVEL);
  assert.ok(run.bag.balls['poke-ball'] >= 8);
  assert.ok(run.bag.balls['great-ball'] >= 4);
  assert.equal(run.trackedUniqueOffers.length, 0);
  assert.ok(run.seasonalUniqueOffer && isChristmasUniqueId(run.seasonalUniqueOffer.id));
});

test('Santa Pikachu (xmas_pikachu) cannot evolve in-run or in Hub, while normal/permanent Exotic Pikachu still can', async () => {
  const xmasPikaDef = CHRISTMAS_UNIQUE_CATALOG.find((s) => s.id === 'xmas_pikachu')!;
  const xmasPika = buildUniqueMonFromOffer(
    {
      id: 'xmas_pikachu_test01',
      speciesId: xmasPikaDef.speciesId,
      dexNum: 25,
      name: 'Pikachu',
      rarity: 'EXOTIC',
      exoticTemplateId: xmasPikaDef.id,
      titleZh: xmasPikaDef.traitZh,
      exoticAbility: xmasPikaDef.ability,
      exoticMoveIds: [xmasPikaDef.signatureMoveId, ...(xmasPikaDef.extraMoveIds ?? [])],
      nature: xmasPikaDef.nature,
      runsRemaining: 1,
      lockCost: 0,
      locked: false,
    },
    { level: 40 }
  );

  assert.deepEqual(getItemEvolutionsForMon('pikachu', false, xmasPika.uniqueMeta), []);
  assert.deepEqual(getItemEvolutionIds('pikachu', 'thunder-stone', false, xmasPika.uniqueMeta), []);
  assert.deepEqual(
    getHubEvolutionOptions('pikachu', 40, {
      mon: xmasPika,
      uniqueMeta: xmasPika.uniqueMeta,
      evoItemBag: { 'thunder-stone': 3 },
    }),
    []
  );
  assert.equal(evolveRogueMon(xmasPika, 'raichu', true, 'thunder-stone'), false);
  assert.equal(xmasPika.speciesId, 'pikachu');

  // Permanent Exotic Pikachu (Surf Pikachu) can still evolve via Thunder Stone
  const surfPikaDef = UNIQUE_LAB_SIGNALS_CATALOG.find((s) => s.id === 'unique_surf_pikachu')!;
  const surfPika = buildUniqueMonFromOffer(
    {
      id: 'unique_surf_pikachu_test01',
      speciesId: surfPikaDef.speciesId,
      dexNum: 25,
      name: 'Pikachu',
      rarity: 'EXOTIC',
      exoticTemplateId: surfPikaDef.id,
      titleZh: surfPikaDef.traitZh,
      exoticAbility: surfPikaDef.ability,
      exoticMoveIds: [surfPikaDef.signatureMoveId, ...(surfPikaDef.extraMoveIds ?? [])],
      nature: surfPikaDef.nature,
      runsRemaining: 3,
      lockCost: 6500,
      locked: false,
    },
    { level: 40 }
  );
  assert.ok(getItemEvolutionsForMon('pikachu', false, surfPika.uniqueMeta).some((e) => e.targetSpeciesId === 'raichu'));
  assert.equal(evolveRogueMon(surfPika, 'raichu', true, 'thunder-stone'), true);
  assert.equal(surfPika.speciesId, 'raichu');

  // Hub evolve endpoint also rejects xmas_pikachu cleanly
  const store = new LocalProfileStore();
  const app = await createLocalGameEngine(store, { localMode: true });
  const created = await jsonReq(app, '/api/auth/guest', { method: 'POST', body: JSON.stringify({ nickname: '皮神测试' }) });
  assert.equal(created.status, 200);
  const profileId = (created.body.profile as PlayerProfile).id;
  const authToken = (created.body.authToken ?? created.body.token) as string | undefined;
  const authHeaders: Record<string, string> = authToken ? { 'X-Profile-Token': authToken } : {};
  const p = store.get(profileId)!;
  p.hubBag = {
    ...(p.hubBag ?? { balls: {}, heals: {}, heldItems: {}, evoItems: {}, berries: {}, gimmicks: {} }),
    evoItems: { 'thunder-stone': 2 },
  };
  p.safariMons = [
    {
      uid: 'xmas_pika_pc',
      speciesId: 'pikachu',
      dexNum: 25,
      name: 'Pikachu',
      nature: 'Timid',
      ability: 'Snow Warning',
      shiny: false,
      ivs: { hp: 31, atk: 20, def: 31, spa: 31, spd: 25, spe: 31 },
      pokeball: 'poke-ball',
      isUniqueVariant: true,
      uniqueMeta: xmasPika.uniqueMeta,
      hubLevel: 40,
      caughtAt: new Date().toISOString(),
    },
  ];
  store.saveProfile(p);

  const evoRes = await jsonReq(app, `/api/profile/${profileId}/partner/evolve`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({ monUid: 'xmas_pika_pc', targetSpeciesId: 'raichu', evoItemKey: 'thunder-stone' }),
  });
  assert.equal(evoRes.status, 400);
  assert.match(String(evoRes.body.error), /无法进化/);
  assert.equal(store.get(profileId)!.safariMons![0].speciesId, 'pikachu');
});

test('All 27 Exotics have pure 2-4 char traitZh independent of species name and resolve cleanly after evolution', () => {
  const allExotics = [...UNIQUE_LAB_SIGNALS_CATALOG, ...CHRISTMAS_UNIQUE_CATALOG];
  assert.equal(allExotics.length, 27);
  for (const sig of allExotics) {
    assert.ok(sig.traitZh && sig.traitZh.length >= 2 && sig.traitZh.length <= 4, `${sig.id} traitZh="${sig.traitZh}"`);
    const spZh = getSpeciesZh(sig.speciesId, sig.speciesId);
    assert.ok(!sig.traitZh.includes(spZh), `${sig.id} traitZh "${sig.traitZh}" must not embed species name "${spZh}"`);
    assert.equal(getExoticTraitLabel(sig.id), sig.traitZh);
    assert.equal(
      getExoticTraitLabel({ exoticTemplateId: sig.id, uniqueId: `${sig.id}_abc123` }),
      sig.traitZh
    );
  }
  // Legacy save compatibility: evolved Garchomp carrying old titleZh still resolves pure trait '威吓'
  assert.equal(
    getExoticTraitLabel({
      uniqueId: 'unique_intimidate_gible_old999',
      exoticTemplateId: 'unique_intimidate_gible',
    }),
    '威吓'
  );
  assert.equal(getExoticTraitLabel({ uniqueId: 'xmas_pikachu_legacy' }), '圣诞');
});

test('Exotic Pokédex appends active seasonal exotics at the end, preserves caught ones after event ends, and excludes them from Trainer Rank EXP', () => {
  const baseProfile = {
    id: 'p_xmas_dex',
    name: 'Tester',
    money: 0,
    buildingSupplies: 0,
    collectedExoticIds: ['unique_surf_pikachu'],
    collectedShinyExoticIds: [],
    completedQuests: [],
    claimedQuests: [],
    safariSpeciesIds: [],
    shinySafariSpeciesIds: [],
    masteredSpeciesIds: [],
    safariMons: [],
    safariWildPool: [],
  } as unknown as PlayerProfile;

  // 1. Active window: 24 permanent + 3 seasonal appended at the end
  const activeCatalog = getVisibleExoticDexCatalog(baseProfile, CHRISTMAS_EVENT_START_MS + 1000);
  assert.equal(activeCatalog.length, 27);
  assert.deepEqual(
    activeCatalog.slice(24).map((e) => e.id),
    ['xmas_snorlax', 'xmas_stantler', 'xmas_pikachu']
  );
  assert.ok(activeCatalog.slice(0, 24).every((e) => !e.seasonalEventId));
  assert.ok(activeCatalog.slice(24).every((e) => e.seasonalEventId === CHRISTMAS_EVENT_ID && e.seasonalLabelZh === '冬夜限定'));

  // 2. After event ends with 0 seasonal caught: strictly 24 permanent entries (no uncollectible denominator)
  const endedUncaughtCatalog = getVisibleExoticDexCatalog(baseProfile, CHRISTMAS_EVENT_END_MS + 1000);
  assert.equal(endedUncaughtCatalog.length, 24);

  // 3. After event ends with seasonal caught (recorded + safariMons fallback): caught ones remain at end
  const caughtProfile = {
    ...baseProfile,
    christmasEvent: {
      caughtTemplateIds: ['xmas_snorlax'],
      caughtShinyTemplateIds: [],
    },
    safariMons: [
      {
        uid: 'mon_xmas_pika_shiny',
        speciesId: 'pikachu',
        dexNum: 25,
        name: 'Pikachu',
        nature: 'Timid',
        ability: 'Snow Warning',
        shiny: true,
        ivs: { hp: 31, atk: 20, def: 31, spa: 31, spd: 25, spe: 31 },
        pokeball: 'poke-ball',
        caughtAt: '2026-12-25T00:00:00Z',
        isUniqueVariant: true,
        uniqueMeta: {
          uniqueId: 'xmas_pikachu_abc',
          rarity: 'EXOTIC',
          exoticTemplateId: 'xmas_pikachu',
          exoticAbility: 'Snow Warning',
          exoticMoveIds: ['freezedry', 'auroraveil', 'thunderbolt', 'nastyplot'],
        },
      },
    ],
  } as unknown as PlayerProfile;

  const endedCaughtCatalog = getVisibleExoticDexCatalog(caughtProfile, CHRISTMAS_EVENT_END_MS + 1000);
  assert.equal(endedCaughtCatalog.length, 26);
  assert.deepEqual(
    endedCaughtCatalog.slice(24).map((e) => e.id),
    ['xmas_snorlax', 'xmas_pikachu']
  );

  const dexCol = getExoticDexCollection(caughtProfile);
  assert.equal(dexCol.loggedSet.has('unique_surf_pikachu'), true);
  assert.equal(dexCol.loggedSet.has('xmas_snorlax'), true);
  assert.equal(dexCol.loggedSet.has('xmas_pikachu'), true);
  assert.equal(dexCol.shinySet.has('xmas_pikachu'), true);
  assert.equal(dexCol.shinySet.has('xmas_snorlax'), false);

  // 4. Trainer Rank collection EXP does NOT count seasonal exotics
  const rankBase = calculateTrainerRank(baseProfile);
  const rankWithSeasonal = calculateTrainerRank(caughtProfile);
  assert.equal(rankWithSeasonal.totalExp, rankBase.totalExp);
});
