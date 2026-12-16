import crypto from 'node:crypto';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import { getPokedexVariantByKey, getSpeciesZh, getTypeZh, POKEDEX_VARIANTS, QUESTS, TRAINERS } from '@rogue/assets';
import {
  applyExpGain,
  calcMaxHp,
  createEncounterRng,
  createRogueMon,
  createRunLegendaryPlan,
  createRunTrainerPlan,
  evolveRogueMon,
  expForLevel,
  expandRouteEcologyTypes,
  generateGameshowQuiz,
  generateRentalParty,
  generateStarterTriangle,
  generateTrainerEncounter,
  generateWildEncounter,
  getDexSpeciesById,
  isLegendaryOrMythicalSpecies,
  learnOrReplaceMove,
  makeMoveSlot,
  pickEvilTeamForSeed,
  pickLabAdoptionPair,
} from '@rogue/battle-adapter';
import {
  advanceLevelOffsetAfterBattle,
  BAKERY_TREATS_CATALOG,
  BERRY_MAX_PENDING_ROUNDS,
  buildReststopShopItems,
  buildSpecialNodeEvent,
  calculatePostRunHubRewards,
  calculateRunScore,
  CAMPAIGNS_CATALOG,
  CHARACTER_CARDS,
  CHARMS_CATALOG,
  computeNextStageLevelOffset,
  computeQuestRewards,
  createInitialRunBag,
  createRunSchedule,
  CURSES_CATALOG,
  evaluateQuestUnlocks,
  generateStagePath,
  getBerryYieldPerRound,
  getCampaignById,
  getCharacterCardById,
  getHeldItemMeta,
  getHubShopDiscount,
  getHubStartMoneyBonus,
  getHubUpgradeById,
  getInitialLevelOffset,
  getLevelCapForStage,
  getMaxFlaskCharges,
  getMaxPartySize,
  getMaxStartCharms,
  getMegaStoneForSpecies,
  getReststopShelfUnlocks,
  getSelectableNodeIds,
  getShopPriceMultiplier,
  getSoftLevelCap,
  getTownDistrictStatus,
  getTownDistrictById,
  getUnlockedGimmicks,
  getZCrystalForType,
  GMAX_CAPABLE_SPECIES,
  hashSeed,
  hasHubUpgrade,
  HELD_ITEMS_CATALOG,
  HUB_UPGRADES_CATALOG,
  isCampaignsUnlocked,
  isDoublesUnlocked,
  isHardDifficultyUnlocked,
  isHealingFlaskUnlocked,
  isLabDexRulesUnlocked,
  isTownDistrictUnlocked,
  POKEBLOCK_RECIPES_CATALOG,
  RESTSTOP_DAYCARE_PHONE_PRICE,
  RESTSTOP_MOVE_RELEARNER_PRICE,
  SAFARI_BALL_BUY_PRICE,
  SAFARI_MAX_BALLS,
  TOWN_DISTRICTS_CATALOG,
  TOWN_STYLES_CATALOG,
  updateWildChainState,
} from '@rogue/core';
import {
  MAX_BOSS_STAGES,
  STARTER_MON_LEVEL,
  type AchievementUnlockNotice,
  type ApiHealthResponse,
  type BakeryTreatId,
  type BattleGimmickId,
  type BattleReportRequest,
  type DifficultyPreset,
  type CampaignId,
  type CatchingContestData,
  type CompleteNodeRequest,
  type DarkDealOffer,
  type DaycarePhoneRequest,
  type EnterNodeResponse,
  type EquipItemRequest,
  type EvolveMonRequest,
  type FallenMonRecord,
  type GameshowRoundData,
  type HideoutRaidData,
  type HoneyTreeData,
  type HubUpgradeId,
  type LearnMoveRequest,
  type PlayerProfile,
  type PokeblockKind,
  type RelearnMoveRequest,
  type ReorderPartyRequest,
  type RogueMonInstance,
  type RouteBerryTree,
  type RouteExploreData,
  type RouteGroundItem,
  type RouteRandomanOffer,
  type RouteStepSyncRequest,
  type RouteTrainerSpot,
  type RouteWildSpot,
  type RunBag,
  type RunState,
  type SafariActiveEncounter,
  type SafariMonRecord,
  type SafariRoamMon,
  type SafariZoneArea,
  type ShopBuyRequest,
  type ShrineContractData,
  type SignScoutReport,
  type StartRunRequest,
  type StatBlock,
  type TownDistrictId,
  type TownStyleId,
  type UseBagHealRequest,
  type UseTmRequest,
} from '@rogue/shared';
import { ProfileStore } from './store.js';

const PORT = Number(process.env.PORT || 3001);
const HOST = process.env.HOST || '0.0.0.0';

const app = Fastify({ logger: true });
const store = new ProfileStore();

function sumIvs(ivs: RogueMonInstance['ivs']): number {
  return ivs.hp + ivs.atk + ivs.def + ivs.spa + ivs.spd + ivs.spe;
}

function recordSafariIndividual(profile: PlayerProfile, mon: RogueMonInstance): void {
  if (!profile.safariSpeciesIds.includes(mon.speciesId)) {
    profile.safariSpeciesIds.unshift(mon.speciesId);
  }
  if (mon.shiny) {
    const shinyList = profile.shinySafariSpeciesIds ?? [];
    if (!shinyList.includes(mon.speciesId)) shinyList.push(mon.speciesId);
    profile.shinySafariSpeciesIds = shinyList;
  }
  const list: SafariMonRecord[] = Array.isArray(profile.safariMons) ? [...profile.safariMons] : [];
  const nextRec: SafariMonRecord = {
    uid: mon.uid || `saf_${crypto.randomBytes(4).toString('hex')}`,
    speciesId: mon.speciesId,
    dexNum: mon.dexNum,
    name: mon.name,
    nature: mon.nature,
    ability: mon.ability,
    ivs: { ...mon.ivs },
    shiny: Boolean(mon.shiny),
    pokeball: mon.pokeball || 'poke-ball',
    isLegendary: isLegendaryOrMythicalSpecies(mon.speciesId),
    caughtAt: new Date().toISOString(),
  };
  const existingIdx = list.findIndex((r) => r.speciesId === mon.speciesId);
  if (existingIdx < 0) {
    list.unshift(nextRec);
  } else {
    const prev = list[existingIdx];
    const shouldReplace =
      (nextRec.shiny && !prev.shiny) ||
      (nextRec.shiny === prev.shiny && sumIvs(nextRec.ivs) >= sumIvs(prev.ivs));
    if (shouldReplace) list[existingIdx] = nextRec;
  }
  profile.safariMons = list;
}

await app.register(cors, {
  origin: true,
});

app.get('/api/health', async (): Promise<ApiHealthResponse> => {
  return {
    status: 'ok',
    version: '2.0.0',
    timestamp: new Date().toISOString(),
    stats: {
      quests: QUESTS.length,
      trainers: TRAINERS.length,
      pokedexVariants: POKEDEX_VARIANTS.length,
    },
  };
});

// ==================== Phase 4: Campaigns, Leaderboard & Save Backup ====================

app.get('/api/campaigns', async () => {
  return { items: CAMPAIGNS_CATALOG };
});

app.get<{ Querystring: { campaignId?: CampaignId } }>('/api/leaderboard', async (req) => {
  const items = store.getLeaderboard(req.query.campaignId);
  return { total: items.length, items };
});

app.get<{ Params: { id: string } }>('/api/profile/:id/export', async (req, reply) => {
  const profile = store.get(req.params.id);
  if (!profile) return reply.code(404).send({ error: 'Profile not found' });
  const activeRun = store.getActiveRun(req.params.id);
  return {
    exportedAt: new Date().toISOString(),
    schemaVersion: 1,
    profile,
    activeRun,
  };
});

app.post<{ Body: { profile?: PlayerProfile; activeRun?: RunState | null } }>('/api/profile/import', async (req, reply) => {
  const incoming = req.body?.profile;
  if (!incoming || !incoming.id || !incoming.nickname) {
    return reply.code(400).send({ error: '无效的存档文件格式' });
  }
  const existing = store.get(incoming.id);
  const headerToken = typeof req.headers['x-profile-token'] === 'string' ? req.headers['x-profile-token'] : undefined;
  // Security: never allow overwriting another user's existing profile without matching profile token
  const safeProfileId =
    existing && !store.verifyToken(existing.id, headerToken)
      ? `guest_${crypto.randomBytes(6).toString('hex')}`
      : incoming.id;
  const saved = store.saveProfile({
    ...incoming,
    id: safeProfileId,
    completedQuests: Array.isArray(incoming.completedQuests) ? incoming.completedQuests : [],
    claimedQuests: Array.isArray(incoming.claimedQuests) ? incoming.claimedQuests : [],
    safariSpeciesIds: Array.isArray(incoming.safariSpeciesIds) ? incoming.safariSpeciesIds : [],
    shinySafariSpeciesIds: Array.isArray(incoming.shinySafariSpeciesIds) ? incoming.shinySafariSpeciesIds : [],
    unlockedCardIds: Array.isArray(incoming.unlockedCardIds) && incoming.unlockedCardIds.length > 0 ? incoming.unlockedCardIds : ['brendan', 'may'],
    equippedCardId: incoming.equippedCardId || 'brendan',
    bestPartySpeciesIds: Array.isArray(incoming.bestPartySpeciesIds) ? incoming.bestPartySpeciesIds : [],
  });
  const authToken = store.getOrCreateToken(saved.id);
  if (req.body.activeRun) {
    store.saveRun({ ...req.body.activeRun, profileId: saved.id });
  }
  return { ok: true, profile: saved, authToken };
});

// ==================== Phase 3: Character Cards & Charms Catalog ====================

app.get('/api/cards', async () => {
  return { items: CHARACTER_CARDS };
});

app.get('/api/charms', async () => {
  return { charms: CHARMS_CATALOG, curses: CURSES_CATALOG };
});

app.post<{ Body: { profileId: string; cardId: string } }>('/api/cards/unlock', async (req, reply) => {
  const { profileId, cardId } = req.body;
  const profile = store.get(profileId);
  if (!profile) return reply.code(404).send({ error: 'Profile not found' });

  const card = CHARACTER_CARDS.find((c) => c.id === cardId);
  if (!card) return reply.code(404).send({ error: 'Card not found' });

  if (profile.unlockedCardIds.includes(cardId)) {
    return { ok: true, profile };
  }
  if (profile.buildingSupplies < card.unlockCostSupplies) {
    return reply.code(400).send({ error: '建材不足' });
  }

  profile.buildingSupplies -= card.unlockCostSupplies;
  profile.unlockedCardIds.push(cardId);
  store.saveProfile(profile);
  return { ok: true, profile };
});

app.post<{ Body: { profileId: string; cardId: string; nickname?: string; customTitle?: string } }>(
  '/api/cards/equip',
  async (req, reply) => {
    const { profileId, cardId, nickname, customTitle } = req.body;
    const profile = store.get(profileId);
    if (!profile) return reply.code(404).send({ error: 'Profile not found' });
    if (!profile.unlockedCardIds.includes(cardId)) {
      return reply.code(400).send({ error: '请先解锁该角色卡' });
    }

    const card = getCharacterCardById(cardId);
    profile.equippedCardId = card.id;
    if (nickname?.trim()) profile.nickname = nickname.trim().slice(0, 16);
    if (customTitle?.trim()) {
      profile.customTitle = customTitle.trim().slice(0, 16);
    } else {
      profile.customTitle = card.titleZh;
    }
    store.saveProfile(profile);
    return { ok: true, profile };
  }
);

app.post<{ Body?: { nickname?: string } }>('/api/auth/guest', async (req) => {
  const profile = store.createGuest(req.body?.nickname);
  const authToken = store.getOrCreateToken(profile.id);
  return { profile, authToken };
});

app.get<{ Params: { id: string } }>('/api/profile/:id', async (req, reply) => {
  const profile = store.get(req.params.id);
  if (!profile) {
    return reply.code(404).send({ error: 'Profile not found' });
  }
  return { profile };
});

app.get('/api/hub/upgrades', async () => {
  return { items: HUB_UPGRADES_CATALOG };
});

app.get<{ Querystring: { pokedexVariant?: string; seed?: string; profileId?: string } }>(
  '/api/starters/roll',
  async (req) => {
    const profile = req.query.profileId ? store.get(req.query.profileId) : undefined;
    const shinyResearch = hasHubUpgrade(profile?.hubUpgrades, 'town_lab_shiny_research');
    return generateStarterTriangle(req.query.pokedexVariant, req.query.seed, shinyResearch);
  }
);

app.post<{ Params: { id: string }; Body: { speciesId: string; shiny?: boolean } }>(
  '/api/profile/:id/claim-starter',
  async (req, reply) => {
    const profile = store.get(req.params.id);
    if (!profile) return reply.code(404).send({ error: 'Profile not found' });
    if (profile.hasClaimedInitialStarter || (profile.safariSpeciesIds?.length ?? 0) > 0) {
      return reply
        .code(400)
        .send({ error: '已领养过初始搭档；可在出发进入冒险时选择随机搭档' });
    }
    const sp = getDexSpeciesById(req.body.speciesId);
    if (!sp) return reply.code(400).send({ error: '无效的初始宝可梦物种' });
    if (isLegendaryOrMythicalSpecies(sp.id) || sp.prevo) {
      return reply.code(400).send({ error: '初始搭档仅限未进化的常规宝可梦' });
    }

    const starterMon = createRogueMon({
      speciesId: sp.id,
      level: STARTER_MON_LEVEL,
      shiny: Boolean(req.body.shiny),
      minIv: 12,
      perfectIvCount: 1,
    });
    recordSafariIndividual(profile, starterMon);
    profile.hasClaimedInitialStarter = true;
    profile.preferredStarterSpeciesId = sp.id;
    store.saveProfile(profile);
    return { ok: true, profile, claimedSpeciesId: sp.id };
  }
);

app.post<{
  Params: { id: string };
  Body: { role: 'starter' | 'partner'; speciesId: string };
}>('/api/profile/:id/pc-select', async (req, reply) => {
  const profile = store.get(req.params.id);
  if (!profile) return reply.code(404).send({ error: 'Profile not found' });
  const { role, speciesId } = req.body ?? {};
  if (role === 'starter') {
    if (!speciesId) return reply.code(400).send({ error: '请选择搭档物种' });
    profile.preferredStarterSpeciesId = speciesId;
    if (profile.preferredDaycarePartnerId === speciesId) {
      profile.preferredDaycarePartnerId = undefined;
    }
  } else if (role === 'partner') {
    profile.preferredDaycarePartnerId = speciesId || undefined;
  } else {
    return reply.code(400).send({ error: '无效的角色类型' });
  }
  store.saveProfile(profile);
  return { ok: true, profile };
});

app.post<{ Params: { id: string }; Body: { uid: string } }>(
  '/api/profile/:id/pc-release',
  async (req, reply) => {
    const profile = store.get(req.params.id);
    if (!profile) return reply.code(404).send({ error: 'Profile not found' });
    const mons = profile.safariMons ?? [];
    if (mons.length <= 1) {
      return reply.code(400).send({ error: '电脑中至少需保留 1 只宝可梦' });
    }
    const target = mons.find((m) => m.uid === req.body?.uid);
    if (!target) return reply.code(404).send({ error: '未找到该个体' });

    // Releasing removes the individual from PC Box while permanently keeping Pokédex registration
    profile.safariMons = mons.filter((m) => m.uid !== target.uid);
    if (
      profile.preferredStarterSpeciesId === target.speciesId &&
      !profile.safariMons.some((m) => m.speciesId === target.speciesId)
    ) {
      profile.preferredStarterSpeciesId = profile.safariMons[0]?.speciesId;
    }
    if (
      profile.preferredDaycarePartnerId === target.speciesId &&
      !profile.safariMons.some((m) => m.speciesId === target.speciesId)
    ) {
      profile.preferredDaycarePartnerId = undefined;
    }
    store.saveProfile(profile);
    return { ok: true, profile };
  }
);

app.post<{ Params: { id: string }; Body: { districtId: TownDistrictId } }>(
  '/api/profile/:id/town-unlock-district',
  async (req, reply) => {
    const profile = store.get(req.params.id);
    if (!profile) return reply.code(404).send({ error: 'Profile not found' });

    const def = getTownDistrictById(req.body?.districtId);
    if (!def) return reply.code(400).send({ error: '未知的城镇区域' });

    const status = getTownDistrictStatus(profile.townDistricts, profile.hubUpgrades, def.id, {
      hallOfFameCount: profile.hallOfFameCount,
    });
    if (status === 'BUILT') {
      return reply.code(400).send({ error: '该建筑已建成' });
    }
    if (status === 'LOCKED') {
      return reply.code(400).send({ error: def.unlockConditionZh ?? '该建筑尚未解锁' });
    }
    if (profile.buildingSupplies < def.costSupplies) {
      return reply.code(400).send({ error: `建材不足（需要 ${def.costSupplies} 建材）` });
    }
    if (profile.money < def.costMoney) {
      return reply.code(400).send({ error: `资金不足（需要 ₽${def.costMoney}）` });
    }

    profile.buildingSupplies -= def.costSupplies;
    profile.money -= def.costMoney;
    profile.townDistricts = Array.from(new Set([...(profile.townDistricts ?? []), def.id]));
    evaluateHubMiscQuests(profile);
    store.saveProfile(profile);
    return { ok: true, profile, unlockedDistrict: def };
  }
);

app.post<{ Params: { id: string }; Body: { styleId: TownStyleId } }>(
  '/api/profile/:id/town-style',
  async (req, reply) => {
    const profile = store.get(req.params.id);
    if (!profile) return reply.code(404).send({ error: 'Profile not found' });
    const valid = TOWN_STYLES_CATALOG.some((s) => s.id === req.body?.styleId);
    if (!valid) return reply.code(400).send({ error: '无效的城镇风格' });
    profile.townStyle = req.body.styleId;
    store.saveProfile(profile);
    return { ok: true, profile };
  }
);

app.post<{ Params: { id: string }; Body: { upgradeId: HubUpgradeId } }>(
  '/api/profile/:id/hub-upgrade',
  async (req, reply) => {
    const profile = store.get(req.params.id);
    if (!profile) return reply.code(404).send({ error: 'Profile not found' });

    const def = getHubUpgradeById(req.body.upgradeId);
    if (!def) return reply.code(400).send({ error: '未知的城镇设施' });

    if (!isTownDistrictUnlocked(profile.townDistricts, profile.hubUpgrades, def.districtId)) {
      return reply.code(400).send({ error: `请先开辟「${def.areaZh}」区域` });
    }

    const currentUpgrades = profile.hubUpgrades ?? [];
    if (currentUpgrades.includes(def.id)) {
      return reply.code(400).send({ error: '该设施已建成' });
    }
    if (def.requiresUpgradeId && !currentUpgrades.includes(def.requiresUpgradeId)) {
      const reqDef = getHubUpgradeById(def.requiresUpgradeId);
      return reply.code(400).send({ error: `需先建造「${reqDef?.nameZh ?? def.requiresUpgradeId}」` });
    }
    if (profile.buildingSupplies < def.costSupplies) {
      return reply.code(400).send({ error: `建材不足（需要 ${def.costSupplies} 建材）` });
    }
    if (profile.money < def.costMoney) {
      return reply.code(400).send({ error: `资金不足（需要 ₽${def.costMoney}）` });
    }

    profile.buildingSupplies -= def.costSupplies;
    profile.money -= def.costMoney;
    profile.hubUpgrades = [...currentUpgrades, def.id];

    if (def.unlockSpeciesIds?.length) {
      for (const spId of def.unlockSpeciesIds) {
        const mon = createRogueMon({ speciesId: spId, level: STARTER_MON_LEVEL, minIv: 16, perfectIvCount: 2 });
        recordSafariIndividual(profile, mon);
      }
    }

    evaluateHubMiscQuests(profile);
    store.saveProfile(profile);
    return { ok: true, profile, unlockedUpgrade: def };
  }
);

// ==================== Out-of-Run Town Ecosystem: Berry Field, Bakery, Blender & Safari Zone Mini-Game ====================

const SAFARI_PSEUDO_POOL = [
  'dratini',
  'larvitar',
  'bagon',
  'beldum',
  'gible',
  'deino',
  'goomy',
  'jangmoo',
  'dreepy',
  'frigibax',
] as const;

const SAFARI_LEGENDARY_POOL = [
  'articuno',
  'zapdos',
  'moltres',
  'raikou',
  'entei',
  'suicune',
  'regirock',
  'regice',
  'registeel',
  'latias',
  'latios',
  'kyogre',
  'groudon',
  'rayquaza',
  'mewtwo',
  'lugia',
  'hooh',
] as const;

function rollSafariRoamers(profile: PlayerProfile, area: SafariZoneArea): SafariRoamMon[] {
  const hasShinyResearch = hasHubUpgrade(profile.hubUpgrades, 'town_lab_shiny_research');
  const shinyDenom = hasShinyResearch ? 14 : 28;
  const roamers: SafariRoamMon[] = [];
  const used = new Set<string>();

  const ownedPool = (profile.safariSpeciesIds ?? []).filter((id) => Boolean(getDexSpeciesById(id)));
  const grassPool =
    ownedPool.length >= 3
      ? ownedPool
      : Array.from(new Set([...ownedPool, 'treecko', 'torchic', 'mudkip', 'ralts', 'eevee', 'pikachu']));

  for (let i = 0; i < 3; i++) {
    let spId = '';
    let rarity: SafariRoamMon['rarity'] = 'common';
    if (area === 'legends_cave') {
      const wantLegend = profile.hallOfFameCount >= 1 && Math.random() < 0.4;
      const srcPool = wantLegend ? SAFARI_LEGENDARY_POOL : SAFARI_PSEUDO_POOL;
      const candidates = srcPool.filter((id) => !used.has(id) && Boolean(getDexSpeciesById(id)));
      const pickPool = candidates.length > 0 ? candidates : srcPool;
      spId = pickPool[Math.floor(Math.random() * pickPool.length)];
      rarity = wantLegend ? 'legendary' : 'pseudo';
    } else {
      const candidates = grassPool.filter((id) => !used.has(id));
      const pickPool = candidates.length > 0 ? candidates : grassPool;
      spId = pickPool[Math.floor(Math.random() * pickPool.length)];
      const dexCheck = getDexSpeciesById(spId);
      rarity = isLegendaryOrMythicalSpecies(spId)
        ? 'legendary'
        : (dexCheck?.bst ?? 350) >= 500
          ? 'rare'
          : 'common';
    }
    const dex = getDexSpeciesById(spId);
    if (!dex) continue;
    used.add(dex.id);
    const shiny = Math.floor(Math.random() * shinyDenom) === 0;
    const baseCatchRate =
      rarity === 'legendary' ? 28 : rarity === 'pseudo' ? 40 : rarity === 'rare' ? 48 : 58;
    roamers.push({
      id: `roam_${crypto.randomBytes(4).toString('hex')}`,
      speciesId: dex.id,
      dexNum: dex.num,
      name: getSpeciesZh(dex.id, dex.name),
      shiny,
      isLegendary: isLegendaryOrMythicalSpecies(dex.id),
      rarity,
      baseCatchRate,
    });
  }
  return roamers;
}

app.post<{ Params: { id: string } }>('/api/profile/:id/berry-harvest', async (req, reply) => {
  const profile = store.get(req.params.id);
  if (!profile) return reply.code(404).send({ error: 'Profile not found' });
  if (!isTownDistrictUnlocked(profile.townDistricts, profile.hubUpgrades, 'berry_field')) {
    return reply.code(400).send({ error: '请先建造「树果田」' });
  }
  const pending = Math.max(0, profile.pendingBerryHarvest ?? 0);
  if (pending <= 0) {
    return reply.code(400).send({ error: '待收篮暂无成熟树果（每打通 1 个道馆阶段自动成熟 1 轮）' });
  }
  profile.hubBerries = (profile.hubBerries ?? 0) + pending;
  profile.pendingBerryHarvest = 0;
  profile.pendingBerryRounds = 0;
  store.saveProfile(profile);
  return { ok: true, harvested: pending, profile };
});

app.post<{
  Params: { id: string };
  Body: { monUid: string; stat: keyof StatBlock; treatId: BakeryTreatId };
}>('/api/profile/:id/bakery/bake', async (req, reply) => {
  const profile = store.get(req.params.id);
  if (!profile) return reply.code(404).send({ error: 'Profile not found' });
  if (!hasHubUpgrade(profile.hubUpgrades, 'town_market_bakery')) {
    return reply.code(400).send({ error: '请先在「城镇集市」建造「树果烘焙坊」' });
  }
  const { monUid, stat, treatId } = req.body ?? {};
  const VALID_STATS: Array<keyof StatBlock> = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
  if (!VALID_STATS.includes(stat)) {
    return reply.code(400).send({ error: '无效的能力项' });
  }
  const treat = BAKERY_TREATS_CATALOG.find((t) => t.id === treatId);
  if (!treat) return reply.code(400).send({ error: '未知的烘焙点心' });

  const mons = profile.safariMons ?? [];
  const target = mons.find((m) => m.uid === monUid);
  if (!target) return reply.code(404).send({ error: '未在电脑中找到该宝可梦' });

  const currentVal = target.ivs[stat];
  if (treat.deltaIv > 0 && currentVal >= 31) {
    return reply.code(400).send({ error: '该项个体值已满 31，无需继续提升' });
  }
  if (treat.deltaIv < 0 && currentVal <= 0) {
    return reply.code(400).send({ error: '该项个体值已为 0' });
  }
  if ((profile.hubBerries ?? 0) < treat.berryCost) {
    return reply.code(400).send({ error: `树果不足（需要 ${treat.berryCost} 颗树果）` });
  }
  if (profile.money < treat.moneyCost) {
    return reply.code(400).send({ error: `资金不足（需要 ₽${treat.moneyCost}）` });
  }

  profile.hubBerries = (profile.hubBerries ?? 0) - treat.berryCost;
  profile.money -= treat.moneyCost;
  target.ivs[stat] = Math.max(0, Math.min(31, currentVal + treat.deltaIv));
  store.saveProfile(profile);
  return { ok: true, profile, updatedMon: target };
});

app.post<{ Params: { id: string }; Body: { kind: PokeblockKind } }>(
  '/api/profile/:id/market/blend',
  async (req, reply) => {
    const profile = store.get(req.params.id);
    if (!profile) return reply.code(404).send({ error: 'Profile not found' });
    if (!hasHubUpgrade(profile.hubUpgrades, 'town_market_blender')) {
      return reply.code(400).send({ error: '请先在「城镇集市」建造「方块搅拌机」' });
    }
    const recipe = POKEBLOCK_RECIPES_CATALOG.find((r) => r.id === req.body?.kind);
    if (!recipe) return reply.code(400).send({ error: '未知的宝可方块配方' });
    if ((profile.hubBerries ?? 0) < recipe.berryCost) {
      return reply.code(400).send({ error: `树果不足（需要 ${recipe.berryCost} 颗树果）` });
    }
    if (profile.money < recipe.moneyCost) {
      return reply.code(400).send({ error: `资金不足（需要 ₽${recipe.moneyCost}）` });
    }

    profile.hubBerries = (profile.hubBerries ?? 0) - recipe.berryCost;
    profile.money -= recipe.moneyCost;
    profile.pokeblocks = {
      highIv: profile.pokeblocks?.highIv ?? 0,
      shiny: profile.pokeblocks?.shiny ?? 0,
    };
    if (recipe.id === 'high_iv') {
      profile.pokeblocks.highIv += 1;
    } else {
      profile.pokeblocks.shiny += 1;
    }
    store.saveProfile(profile);
    return { ok: true, profile };
  }
);

app.post<{ Params: { id: string }; Body: { area?: SafariZoneArea } }>(
  '/api/profile/:id/safari/refresh',
  async (req, reply) => {
    const profile = store.get(req.params.id);
    if (!profile) return reply.code(404).send({ error: 'Profile not found' });
    const area: SafariZoneArea = req.body?.area === 'legends_cave' ? 'legends_cave' : 'grass';
    if (area === 'legends_cave' && !hasHubUpgrade(profile.hubUpgrades, 'hub_safari_legends')) {
      return reply.code(400).send({ error: '请先在原野区建造「传说洞窟」升级' });
    }
    const roamers = rollSafariRoamers(profile, area);
    profile.safariSession = {
      area,
      roamers,
      activeEncounter: null,
    };
    store.saveProfile(profile);
    return { ok: true, profile };
  }
);

app.post<{ Params: { id: string }; Body: { roamId: string } }>(
  '/api/profile/:id/safari/encounter',
  async (req, reply) => {
    const profile = store.get(req.params.id);
    if (!profile) return reply.code(404).send({ error: 'Profile not found' });
    const session = profile.safariSession;
    if (!session) return reply.code(400).send({ error: '请先刷新原野区草丛' });
    const roam = session.roamers.find((r) => r.id === req.body?.roamId);
    if (!roam) return reply.code(404).send({ error: '该宝可梦已离开原野草丛' });

    const baseBestIvs = hasHubUpgrade(profile.hubUpgrades, 'town_lab_starter_iv_plus')
      ? 3
      : hasHubUpgrade(profile.hubUpgrades, 'town_lab_starter_iv')
        ? 2
        : roam.rarity === 'legendary'
          ? 3
          : roam.rarity === 'pseudo'
            ? 2
            : 1;

    const enc: SafariActiveEncounter = {
      roamId: roam.id,
      speciesId: roam.speciesId,
      dexNum: roam.dexNum,
      name: roam.name,
      shiny: roam.shiny,
      isLegendary: roam.isLegendary,
      rarity: roam.rarity,
      catchRate: roam.baseCatchRate,
      alertness: 20,
      guaranteedBestIvs: baseBestIvs,
      turns: 0,
      status: 'ACTIVE',
      lastLogZh: `野生的 ${roam.name}${roam.shiny ? ' ★异色' : ''} 正在草丛中张望！`,
    };
    session.activeEncounter = enc;
    store.saveProfile(profile);
    return { ok: true, profile };
  }
);

app.post<{
  Params: { id: string };
  Body: { action: 'bait' | 'block_high_iv' | 'block_shiny' | 'mud' | 'ball' | 'flee' };
}>('/api/profile/:id/safari/action', async (req, reply) => {
  const profile = store.get(req.params.id);
  if (!profile) return reply.code(404).send({ error: 'Profile not found' });
  const session = profile.safariSession;
  const enc = session?.activeEncounter;
  if (!session || !enc || enc.status !== 'ACTIVE') {
    return reply.code(400).send({ error: '当前没有进行中的原野遭遇' });
  }

  const action = req.body?.action;
  if (action === 'flee') {
    session.activeEncounter = null;
    store.saveProfile(profile);
    return { ok: true, profile };
  }

  enc.turns += 1;

  if (action === 'bait') {
    enc.alertness = Math.max(5, enc.alertness - 18);
    enc.catchRate = Math.max(15, enc.catchRate - 3);
    enc.baitUsed = enc.baitUsed ?? 'basic';
    enc.lastLogZh = `投出树果诱饵！${enc.name} 吃得很开心，警惕度大幅下降。`;
  } else if (action === 'block_high_iv') {
    const curBlocks = profile.pokeblocks?.highIv ?? 0;
    if (curBlocks <= 0) return reply.code(400).send({ error: '没有高V宝可方块（可在城镇集市搅拌机压制）' });
    profile.pokeblocks = { highIv: curBlocks - 1, shiny: profile.pokeblocks?.shiny ?? 0 };
    enc.alertness = Math.max(5, enc.alertness - 25);
    enc.catchRate = Math.min(92, enc.catchRate + 6);
    enc.guaranteedBestIvs = Math.max(enc.guaranteedBestIvs, 3);
    enc.baitUsed = 'high_iv';
    enc.lastLogZh = `投出高V方块！${enc.name} 潜能激发（保底 ${enc.guaranteedBestIvs} 项 31V），警惕度大降。`;
  } else if (action === 'block_shiny') {
    const curBlocks = profile.pokeblocks?.shiny ?? 0;
    if (curBlocks <= 0) return reply.code(400).send({ error: '没有闪光宝可方块（可在城镇集市搅拌机压制）' });
    profile.pokeblocks = { highIv: profile.pokeblocks?.highIv ?? 0, shiny: curBlocks - 1 };
    enc.alertness = Math.max(5, enc.alertness - 22);
    enc.guaranteedBestIvs = Math.max(enc.guaranteedBestIvs, 2);
    enc.baitUsed = 'shiny';
    if (!enc.shiny && Math.random() < 0.35) {
      enc.shiny = true;
      enc.lastLogZh = `投出闪光方块！不可思议的光芒笼罩了 ${enc.name}——它变成了 ★异色个体！`;
    } else {
      enc.catchRate = Math.min(92, enc.catchRate + 8);
      enc.lastLogZh = `投出闪光方块！${enc.name} 放松警惕，个体潜力提升。`;
    }
  } else if (action === 'mud') {
    enc.catchRate = Math.min(92, enc.catchRate + 22);
    enc.alertness = Math.min(95, enc.alertness + 26);
    const fleeRoll = Math.random() * 100;
    if (fleeRoll < Math.max(5, (enc.alertness - 20) * 0.65)) {
      enc.status = 'FLED';
      enc.lastLogZh = `丢泥巴激怒了 ${enc.name}，它一溜烟逃进了草丛深处！`;
      session.roamers = session.roamers.filter((r) => r.id !== enc.roamId);
    } else {
      enc.lastLogZh = `丢泥巴命中！${enc.name} 露出破绽，捕获率大涨至 ${enc.catchRate}%！`;
    }
  } else if (action === 'ball') {
    const balls = profile.safariBalls ?? 0;
    if (balls <= 0) {
      return reply.code(400).send({ error: '原野球已用完（冒险结算自动补给，或花费 ₽300 购买）' });
    }
    profile.safariBalls = balls - 1;
    const roll = Math.random() * 100;
    if (roll < enc.catchRate) {
      const caughtMon = createRogueMon({
        speciesId: enc.speciesId,
        level: STARTER_MON_LEVEL,
        shiny: enc.shiny,
        minIv: enc.rarity === 'legendary' ? 18 : enc.rarity === 'pseudo' ? 14 : 10,
        perfectIvCount: enc.guaranteedBestIvs,
      });
      const prevRec = profile.safariMons?.find((m) => m.speciesId === caughtMon.speciesId);
      const prevSum = prevRec ? sumIvs(prevRec.ivs) : -1;
      recordSafariIndividual(profile, caughtMon);
      const storedRec = profile.safariMons?.find((m) => m.speciesId === caughtMon.speciesId);
      const newSum = sumIvs(caughtMon.ivs);
      enc.status = 'CAUGHT';
      enc.caughtRecord = {
        uid: caughtMon.uid,
        speciesId: caughtMon.speciesId,
        dexNum: caughtMon.dexNum,
        name: caughtMon.name,
        nature: caughtMon.nature,
        ability: caughtMon.ability,
        ivs: { ...caughtMon.ivs },
        shiny: caughtMon.shiny,
        pokeball: caughtMon.pokeball,
        isLegendary: isLegendaryOrMythicalSpecies(caughtMon.speciesId),
        caughtAt: new Date().toISOString(),
      };
      const upgradedMsg =
        prevSum < 0
          ? '新物种已收录入电脑！'
          : (caughtMon.shiny && !prevRec?.shiny) || newSum >= prevSum
            ? `个体更优（总 IV ${newSum}），已自动升级电脑存档！`
            : `电脑已有更高个体（总 IV ${prevSum} > ${newSum}），已保留更优个体。`;
      enc.lastLogZh = `成功收服 ${enc.name}${enc.shiny ? ' ★异色' : ''}！${upgradedMsg}`;
      session.roamers = session.roamers.filter((r) => r.id !== enc.roamId);
      if (storedRec && !profile.preferredStarterSpeciesId) {
        profile.preferredStarterSpeciesId = storedRec.speciesId;
      }
    } else {
      enc.alertness = Math.min(95, enc.alertness + 14);
      const fleeRoll = Math.random() * 100;
      if (fleeRoll < Math.max(4, (enc.alertness - 15) * 0.55)) {
        enc.status = 'FLED';
        enc.lastLogZh = `差一点！${enc.name} 挣脱原野球逃跑了！`;
        session.roamers = session.roamers.filter((r) => r.id !== enc.roamId);
      } else {
        enc.lastLogZh = `原野球摇了两下弹开了！${enc.name} 还在原地。`;
      }
    }
  } else {
    return reply.code(400).send({ error: '未知的原野动作' });
  }

  store.saveProfile(profile);
  return { ok: true, profile };
});

app.post<{ Params: { id: string }; Body: { quantity?: number } }>(
  '/api/profile/:id/safari/buy-balls',
  async (req, reply) => {
    const profile = store.get(req.params.id);
    if (!profile) return reply.code(404).send({ error: 'Profile not found' });
    const cur = profile.safariBalls ?? 0;
    if (cur >= SAFARI_MAX_BALLS) {
      return reply.code(400).send({ error: `原野球库存已达上限（${SAFARI_MAX_BALLS} 颗）` });
    }
    const qty = Math.max(1, Math.min(SAFARI_MAX_BALLS - cur, Number(req.body?.quantity || 1)));
    const cost = qty * SAFARI_BALL_BUY_PRICE;
    if (profile.money < cost) {
      return reply.code(400).send({ error: `资金不足（需 ₽${cost}）` });
    }
    profile.money -= cost;
    profile.safariBalls = cur + qty;
    store.saveProfile(profile);
    return { ok: true, profile };
  }
);

app.get<{ Querystring: { category?: string; q?: string } }>('/api/achievements', async (req) => {
  const { category, q } = req.query;
  let items = QUESTS;
  if (category && category !== 'ALL') {
    items = items.filter((item) => item.category === category);
  }
  if (q?.trim()) {
    const kw = q.trim().toLowerCase();
    items = items.filter(
      (item) =>
        item.name.toLowerCase().includes(kw) ||
        item.nameZh.toLowerCase().includes(kw) ||
        item.descriptionZh.toLowerCase().includes(kw)
    );
  }
  return { total: items.length, items };
});

app.post<{ Body: { profileId: string; questId: string } }>('/api/achievements/claim', async (req, reply) => {
  const { profileId, questId } = req.body;
  const profile = store.get(profileId);
  if (!profile) return reply.code(404).send({ error: 'Profile not found' });

  if (!profile.completedQuests.includes(questId)) {
    return reply.code(400).send({ error: 'Quest not yet completed' });
  }
  if (profile.claimedQuests.includes(questId)) {
    return reply.code(400).send({ error: 'Quest reward already claimed' });
  }

  const quest = QUESTS.find((q) => q.id === questId);
  if (!quest) return reply.code(404).send({ error: 'Quest not found' });

  const { money, supplies, rewardSpecies } = computeQuestRewards(quest);
  profile.claimedQuests.push(questId);
  profile.money += money;
  profile.buildingSupplies += supplies;

  const shinyList = profile.shinySafariSpeciesIds ?? [];
  const unlockedSpecies: string[] = [];
  for (const sp of rewardSpecies) {
    const dexSp = getDexSpeciesById(sp.speciesId);
    if (!dexSp) continue;
    if (!profile.safariSpeciesIds.includes(dexSp.id)) {
      profile.safariSpeciesIds.push(dexSp.id);
    }
    if (sp.shiny && !shinyList.includes(dexSp.id)) {
      shinyList.push(dexSp.id);
    }
    unlockedSpecies.push(dexSp.id);
  }
  profile.shinySafariSpeciesIds = shinyList;
  store.saveProfile(profile);

  return { ok: true, profile, rewardMoney: money, rewardSupplies: supplies, unlockedSpecies };
});

app.get('/api/pokedex/variants', async () => {
  return { total: POKEDEX_VARIANTS.length, items: POKEDEX_VARIANTS };
});

app.get<{ Querystring: { region?: string } }>('/api/trainers', async (req) => {
  const { region } = req.query;
  const items = region ? TRAINERS.filter((t) => t.region === region.toUpperCase()) : TRAINERS;
  return { total: items.length, items };
});

app.get<{ Querystring: { seed?: string; stage?: string } }>('/api/runs/preview-path', async (req) => {
  const seed = req.query.seed || 'EMERALD-ROGUE-2026';
  const stage = Math.max(0, Math.min(13, Number(req.query.stage || 0) || 0));
  const nodes = generateStagePath(seed, stage, 5);
  return {
    seed,
    stage,
    levelCap: getLevelCapForStage(stage),
    nodes,
  };
});

// ==================== Phase 2: Full Adventure Run APIs ====================

function buildStageLabelZh(stage: number): string {
  if (stage < 8) return `第 ${stage + 1} 道馆`;
  if (stage < 12) return `四天王 ${stage - 7}`;
  return '联盟冠军战';
}

function getSpeciesLineageIds(speciesId: string): string[] {
  const lineage: string[] = [];
  let cur = getDexSpeciesById(speciesId);
  let guard = 0;
  while (cur && guard++ < 5) {
    lineage.push(cur.id);
    if (!cur.prevo) break;
    cur = getDexSpeciesById(cur.prevo);
  }
  return lineage;
}

/**
 * Authentic Emerald Rogue per-node static seed (mirrors gRogueAdvPath.rooms[nodeId].rngSeed
 * in rogue_adventurepaths.c:211 & 1014-1015): independent of traversal order or completed count.
 */
function getStaticNodeSeed(run: RunState, node: { id: string; rngSeed?: number }): string {
  return node.rngSeed !== undefined
    ? `${run.seed}-s${run.stage}-r${node.rngSeed}`
    : `${run.seed}-s${run.stage}-${node.id}`;
}

function applyLabIvGuarantee(mon: RogueMonInstance, hubUpgrades: HubUpgradeId[] | undefined): void {
  if (
    !hasHubUpgrade(hubUpgrades, 'town_lab_starter_iv') &&
    !hasHubUpgrade(hubUpgrades, 'town_lab_starter_iv_plus')
  ) {
    return;
  }
  const targetVs = hasHubUpgrade(hubUpgrades, 'town_lab_starter_iv_plus') ? 3 : 2;
  const ivKeys: Array<keyof typeof mon.ivs> = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
  let vCount = ivKeys.filter((k) => mon.ivs[k] >= 31).length;
  for (const k of ivKeys) {
    if (vCount >= targetVs) break;
    if (mon.ivs[k] < 31) {
      mon.ivs[k] = 31;
      vCount += 1;
    }
  }
  const dex = getDexSpeciesById(mon.speciesId);
  if (dex) {
    mon.maxHp = calcMaxHp(dex.baseStats.hp, mon.ivs.hp, mon.evs.hp, mon.level);
    mon.currentHp = mon.maxHp;
  }
}

function evaluateHubMiscQuests(profile: PlayerProfile): AchievementUnlockNotice[] {
  const completedSet = new Set(profile.completedQuests);
  const dummyRun = {
    id: 'hub',
    profileId: profile.id,
    seed: 'hub',
    status: 'ACTIVE' as const,
    stage: 0,
    badges: 0,
    levelCap: 15,
    difficulty: 'AVERAGE' as const,
    battleFormat: 'SINGLES' as const,
    campaignId: 'standard' as const,
    activeCharms: [],
    activeCurses: [],
    money: profile.money,
    party: [],
    bag: createInitialRunBag(),
    nodes: [],
    currentNodeId: null,
    completedNodeIds: [],
    stats: { battlesWon: 0, monsCaught: 0, shinyCaught: 0, legendsCaught: 0, faintedCount: 0 },
    startedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  const notices = evaluateQuestUnlocks(QUESTS, completedSet, 'MISC_UPDATE', dummyRun, {
    profile,
    isLegendarySpecies: isLegendaryOrMythicalSpecies,
    getSpeciesBst: (id: string) => getDexSpeciesById(id)?.bst ?? 400,
  });
  for (const n of notices) {
    if (!completedSet.has(n.questId)) {
      completedSet.add(n.questId);
      profile.completedQuests.push(n.questId);
    }
  }
  return notices;
}

function applyReleaseOnFaint(
  run: RunState,
  party: RunState['party'],
  bag: RunBag,
  skipRelease: boolean,
  profile?: PlayerProfile
): { survivingParty: RunState['party']; releasedMons: FallenMonRecord[] } {
  const isVictoryLap = (run.victoryLapCount ?? 0) > 0;
  const forcedByCurse = Boolean(run.activeCurses?.includes('curse_release_fainted'));
  const shouldRelease = ((run.configLab?.releaseOnFaint ?? true) || forcedByCurse) && !skipRelease && !isVictoryLap;
  if (!shouldRelease) {
    return { survivingParty: party, releasedMons: [] };
  }

  const survivingParty: RunState['party'] = [];
  const releasedMons: FallenMonRecord[] = [];
  for (const mon of party) {
    if (mon.currentHp <= 0) {
      let heldItemReturned: string | undefined;
      if (mon.item) {
        const itemKey =
          getHeldItemMeta(mon.item)?.id ?? mon.item.toLowerCase().replace(/[^a-z0-9]/g, '');
        if (itemKey) {
          bag.heldItems = bag.heldItems ?? {};
          bag.heldItems[itemKey] = (bag.heldItems[itemKey] ?? 0) + 1;
          heldItemReturned = itemKey;
        }
      }
      // Authentic Emerald Rogue: a random partner chosen on embark is NOT safari-illegal,
      // so releasing it on faint registers it into the Hub Safari / PC Box.
      if (profile && run.usedRandomStarter && mon.speciesId === run.initialStarterSpeciesId) {
        recordSafariIndividual(profile, mon);
      }
      releasedMons.push({
        speciesId: mon.speciesId,
        name: mon.name,
        level: mon.level,
        stage: run.stage,
        heldItemReturned,
      });
    } else {
      survivingParty.push(mon);
    }
  }

  if (releasedMons.length > 0) {
    run.fallenMons = [...(run.fallenMons ?? []), ...releasedMons];
  }

  return { survivingParty, releasedMons };
}

/**
 * Idempotent run-end settlement for BOTH Victory and mid-run Defeat:
 * awards Hub Money & Building Supplies (mirrors Rogue_PostRunRewardMoney),
 * registers random embark partners to Hub Safari, records leaderboard & best party.
 */
function settleRunOutcome(
  run: RunState,
  profile: PlayerProfile,
  isVictory: boolean
): { score: number; hubMoneyAwarded: number; buildingSuppliesAwarded: number } {
  run.status = isVictory ? 'VICTORY' : 'DEFEAT';

  if (run.usedRandomStarter) {
    const randStarterMon = run.party.find((m) => m.speciesId === run.initialStarterSpeciesId);
    if (randStarterMon) recordSafariIndividual(profile, randStarterMon);
  }

  const score = calculateRunScore(run);

  if (!run.settlement) {
    const settlement = calculatePostRunHubRewards(run, isVictory, score);

    // Out-of-run Berry Field maturation: 1 mature round per cleared gym/stage (anti-quit-farming), stacked up to 5 rounds
    const berryYieldPerRound = getBerryYieldPerRound(profile.townDistricts, profile.hubUpgrades);
    const earnedRounds = isVictory ? Math.max(run.badges, 5) : Math.max(0, run.badges);
    if (berryYieldPerRound > 0 && earnedRounds > 0) {
      const prevRounds = Math.max(0, Math.min(BERRY_MAX_PENDING_ROUNDS, profile.pendingBerryRounds ?? 0));
      const nextRounds = Math.min(BERRY_MAX_PENDING_ROUNDS, prevRounds + earnedRounds);
      const addedRounds = nextRounds - prevRounds;
      const maxPending = BERRY_MAX_PENDING_ROUNDS * berryYieldPerRound;
      const addedBerries = Math.min(
        maxPending - (profile.pendingBerryHarvest ?? 0),
        addedRounds * berryYieldPerRound
      );
      profile.pendingBerryRounds = nextRounds;
      profile.pendingBerryHarvest = Math.min(
        maxPending,
        (profile.pendingBerryHarvest ?? 0) + Math.max(0, addedBerries)
      );
      if (addedRounds > 0) {
        settlement.berryRoundsMatured = addedRounds;
        settlement.berriesMatured = Math.max(0, addedBerries);
      }
    }

    // Safari Balls supply awarded proportionally to real run progress
    if ((settlement.safariBallsAwarded ?? 0) > 0) {
      profile.safariBalls = Math.min(
        SAFARI_MAX_BALLS,
        (profile.safariBalls ?? 5) + (settlement.safariBallsAwarded ?? 0)
      );
    }

    run.settlement = settlement;
    profile.money += settlement.hubMoneyAwarded;
    profile.buildingSupplies += settlement.buildingSuppliesAwarded;

    if (isVictory) {
      profile.hallOfFameCount += 1;
      if (run.party.length > 0) {
        const mastered = new Set(profile.masteredSpeciesIds ?? []);
        // Authentic Emerald Rogue (rogue_quest.c:PartyContainsBaseSpecies): credit full evolutionary family
        for (const m of run.party) {
          mastered.add(m.speciesId);
          let cur = getDexSpeciesById(m.speciesId);
          let guard = 0;
          while (cur?.prevo && guard++ < 4) {
            const pre = getDexSpeciesById(cur.prevo);
            if (!pre) break;
            mastered.add(pre.id);
            cur = pre;
          }
        }
        profile.masteredSpeciesIds = Array.from(mastered);
      }
    }

    if (run.party.length > 0) {
      profile.bestPartySpeciesIds = run.party.map((m) => m.speciesId).slice(0, 6);
    }

    // Only submit leaderboard once per run (prevent Victory Lap loop spamming duplicate rows)
    if ((run.victoryLapCount ?? 0) === 0) {
      store.addLeaderboardEntry({
        profileId: profile.id,
        nickname: profile.nickname,
        equippedCardId: profile.equippedCardId,
        campaignId: run.campaignId || 'standard',
        victory: isVictory,
        badges: run.badges,
        battlesWon: run.stats.battlesWon,
        monsCaught: run.stats.monsCaught,
        score,
        partySpeciesIds: run.party.map((m) => m.speciesId).slice(0, 6),
        finishedAt: settlement.settledAt,
      });
    }
  }

  return {
    score: run.settlement.score,
    hubMoneyAwarded: run.settlement.hubMoneyAwarded,
    buildingSuppliesAwarded: run.settlement.buildingSuppliesAwarded,
  };
}

app.post<{ Body: StartRunRequest }>('/api/runs/start', async (req, reply) => {
  const {
    profileId,
    starterSpeciesId,
    daycarePartnerSpeciesId,
    isTemporaryRandomStarter,
    randomStarterShiny,
    unchosenRandomStarterIds,
    difficulty,
    battleFormat,
    pokedexVariant,
    configLab,
    campaignId,
    activeCharms,
    activeCurses,
    enabledGimmicks,
    enemyGimmicksEnabled,
    seed,
  } = req.body;
  const profile = store.get(profileId);
  if (!profile) return reply.code(404).send({ error: 'Profile not found' });

  const ownedSpeciesSet = new Set(profile.safariSpeciesIds ?? []);
  if (!isTemporaryRandomStarter && ownedSpeciesSet.size === 0) {
    return reply.code(400).send({ error: '请先领养首位初始搭档后再出发冒险' });
  }

  const card = getCharacterCardById(profile.equippedCardId);
  const hardDiffUnlocked = isHardDifficultyUnlocked(profile.hubUpgrades);
  const doublesUnlocked = isDoublesUnlocked(profile.hubUpgrades);
  const campaignsUnlocked = isCampaignsUnlocked(profile.hubUpgrades);
  const labDexRulesUnlocked = isLabDexRulesUnlocked(profile.hubUpgrades);

  const sanitizedDifficulty: DifficultyPreset =
    (difficulty === 'HARD' || difficulty === 'BRUTAL') && !hardDiffUnlocked
      ? 'AVERAGE'
      : difficulty || 'AVERAGE';
  const sanitizedBattleFormat =
    battleFormat === 'DOUBLES' && !doublesUnlocked ? 'SINGLES' : battleFormat || 'SINGLES';
  const campaign = getCampaignById(campaignsUnlocked ? campaignId : 'standard');
  const variant = getPokedexVariantByKey(
    labDexRulesUnlocked ? pokedexVariant : 'POKEDEX_VARIANT_ROGUE_MODERN'
  );
  const runSeed =
    (hardDiffUnlocked ? seed?.trim() : '') ||
    `ROGUE-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const evilTeam = pickEvilTeamForSeed(runSeed);
  const townStartLevelBonus =
    (hasHubUpgrade(profile.hubUpgrades, 'town_square_school') ? 1 : 0) +
    (hasHubUpgrade(profile.hubUpgrades, 'town_daycare_exp') ? 1 : 0);
  const startLevel = (campaign.starterLevelOverride ?? STARTER_MON_LEVEL) + townStartLevelBonus;

  // Authentic GBA Challenge Frontier unlock gate + Plan A individual gimmick pedestals:
  // Each built pedestal unlocks that gimmick for the player only; enemies only use gimmicks when enemyGimmicksEnabled is toggled on.
  const frontierUnlocked = isTownDistrictUnlocked(
    profile.townDistricts,
    profile.hubUpgrades,
    'challenge_frontier'
  );
  const unlockedGimmicksSet = new Set<BattleGimmickId>(getUnlockedGimmicks(profile.hubUpgrades));
  const sanitizedGimmicks: BattleGimmickId[] = frontierUnlocked
    ? Array.from(
        new Set(
          (Array.isArray(enabledGimmicks) ? enabledGimmicks : []).filter((g): g is BattleGimmickId =>
            unlockedGimmicksSet.has(g as BattleGimmickId)
          )
        )
      )
    : [];
  const sanitizedEnemyGimmicks = sanitizedGimmicks.length > 0 && Boolean(enemyGimmicksEnabled);
  const resolvedHealingFlask = isHealingFlaskUnlocked(profile.hubUpgrades);
  const customCurses = frontierUnlocked && Array.isArray(activeCurses) ? activeCurses : [];
  const mergedCurses = Array.from(new Set([...customCurses, ...campaign.forcedCurses]));
  const maxStartCharms = getMaxStartCharms(profile.hubUpgrades);
  const clampedCharms =
    frontierUnlocked && Array.isArray(activeCharms) ? activeCharms.slice(0, maxStartCharms) : [];
  const maxParty = getMaxPartySize(mergedCurses);

  let resolvedStarterId: string;
  if (isTemporaryRandomStarter) {
    const dexCheck = getDexSpeciesById(starterSpeciesId);
    if (!dexCheck) return reply.code(400).send({ error: '无效的随机搭档物种' });
    resolvedStarterId = dexCheck.id;
  } else {
    resolvedStarterId =
      starterSpeciesId && ownedSpeciesSet.has(starterSpeciesId)
        ? starterSpeciesId
        : profile.preferredStarterSpeciesId && ownedSpeciesSet.has(profile.preferredStarterSpeciesId)
          ? profile.preferredStarterSpeciesId
          : profile.safariSpeciesIds[0];
    if (!resolvedStarterId) {
      return reply.code(400).send({ error: '请先领养首位初始搭档后再出发冒险' });
    }
  }

  const savedSafariStarter = isTemporaryRandomStarter
    ? undefined
    : profile.safariMons?.find((s) => s.speciesId === resolvedStarterId);
  const starterShiny = isTemporaryRandomStarter
    ? Boolean(randomStarterShiny)
    : Boolean(savedSafariStarter?.shiny || profile.shinySafariSpeciesIds?.includes(resolvedStarterId));
  const starter = createRogueMon({
    speciesId: resolvedStarterId,
    level: startLevel,
    shiny: starterShiny,
    rng: createEncounterRng(`${runSeed}-starter-${resolvedStarterId}`),
  });
  if (savedSafariStarter) {
    starter.ivs = { ...savedSafariStarter.ivs };
    starter.nature = savedSafariStarter.nature;
    starter.ability = savedSafariStarter.ability;
    starter.pokeball = savedSafariStarter.pokeball;
  }
  applyLabIvGuarantee(starter, profile.hubUpgrades);
  const starterDex = getDexSpeciesById(starter.speciesId);
  if (starterDex) {
    starter.maxHp = calcMaxHp(starterDex.baseStats.hp, starter.ivs.hp, starter.evs.hp, starter.level);
    starter.currentHp = starter.maxHp;
  }

  const [candA, candB] = pickLabAdoptionPair(runSeed, variant.key);
  const fallbackPartnerId = candA.id !== resolvedStarterId ? candA.id : candB.id !== resolvedStarterId ? candB.id : 'torchic';
  const hasDaycarePartnerUpgrade = hasHubUpgrade(profile.hubUpgrades, 'hub_daycare_partner');
  // Authentic Emerald Rogue: choosing a random partner on embark replaces the brought-in team
  const allowExplicitPartner =
    !isTemporaryRandomStarter && (sanitizedBattleFormat === 'DOUBLES' || hasDaycarePartnerUpgrade);
  const explicitPartnerId =
    allowExplicitPartner &&
    daycarePartnerSpeciesId &&
    daycarePartnerSpeciesId !== resolvedStarterId &&
    ownedSpeciesSet.has(daycarePartnerSpeciesId)
      ? daycarePartnerSpeciesId
      : undefined;

  const partyList = [starter];
  if (explicitPartnerId) {
    const savedPartner = profile.safariMons?.find((s) => s.speciesId === explicitPartnerId);
    const partnerMon = createRogueMon({
      speciesId: explicitPartnerId,
      level: startLevel,
      shiny: Boolean(savedPartner?.shiny || profile.shinySafariSpeciesIds?.includes(explicitPartnerId)),
      rng: createEncounterRng(`${runSeed}-partner-${explicitPartnerId}`),
    });
    if (savedPartner) {
      partnerMon.ivs = { ...savedPartner.ivs };
      partnerMon.nature = savedPartner.nature;
      partnerMon.ability = savedPartner.ability;
      partnerMon.pokeball = savedPartner.pokeball;
    }
    applyLabIvGuarantee(partnerMon, profile.hubUpgrades);
    const pDex = getDexSpeciesById(partnerMon.speciesId);
    if (pDex) {
      partnerMon.maxHp = calcMaxHp(pDex.baseStats.hp, partnerMon.ivs.hp, partnerMon.evs.hp, partnerMon.level);
      partnerMon.currentHp = partnerMon.maxHp;
    }
    partyList.push(partnerMon);
  } else if (sanitizedBattleFormat === 'DOUBLES') {
    const fallbackMon = createRogueMon({
      speciesId: fallbackPartnerId,
      level: startLevel,
      shiny: false,
      rng: createEncounterRng(`${runSeed}-partner-fallback-${fallbackPartnerId}`),
    });
    applyLabIvGuarantee(fallbackMon, profile.hubUpgrades);
    const fDex = getDexSpeciesById(fallbackMon.speciesId);
    if (fDex) {
      fallbackMon.maxHp = calcMaxHp(fDex.baseStats.hp, fallbackMon.ivs.hp, fallbackMon.evs.hp, fallbackMon.level);
      fallbackMon.currentHp = fallbackMon.maxHp;
    }
    partyList.push(fallbackMon);
  }
  const party = partyList.slice(0, maxParty);

  const bag = createInitialRunBag();
  if (card.startBonusGreatBalls) {
    bag.balls['great-ball'] = (bag.balls['great-ball'] ?? 0) + card.startBonusGreatBalls;
  }
  if (hasHubUpgrade(profile.hubUpgrades, 'hub_marts_stock')) {
    bag.balls['great-ball'] = (bag.balls['great-ball'] ?? 0) + 2;
    bag.heals['super-potion'] = (bag.heals['super-potion'] ?? 0) + 1;
  }
  if (hasHubUpgrade(profile.hubUpgrades, 'town_square_school')) {
    bag.heals['super-potion'] = (bag.heals['super-potion'] ?? 0) + 1;
  }
  if (hasHubUpgrade(profile.hubUpgrades, 'town_marts_pokeballs_plus')) {
    bag.balls['ultra-ball'] = (bag.balls['ultra-ball'] ?? 0) + 2;
    bag.balls['quick-ball'] = (bag.balls['quick-ball'] ?? 0) + 1;
  }
  if (hasHubUpgrade(profile.hubUpgrades, 'town_marts_held')) {
    const pickHeld = HELD_ITEMS_CATALOG[hashSeed(`${runSeed}-town-held`) % HELD_ITEMS_CATALOG.length];
    if (pickHeld) {
      bag.heldItems = bag.heldItems ?? {};
      bag.heldItems[pickHeld.id] = (bag.heldItems[pickHeld.id] ?? 0) + 1;
    }
  }
  if (isTownDistrictUnlocked(profile.townDistricts, profile.hubUpgrades, 'berry_field')) {
    bag.heldItems = bag.heldItems ?? {};
    bag.heldItems.sitrusberry = (bag.heldItems.sitrusberry ?? 0) + 1;
  }
  if (hasHubUpgrade(profile.hubUpgrades, 'town_berry_harvest')) {
    bag.heldItems = bag.heldItems ?? {};
    bag.heldItems.lumberry = (bag.heldItems.lumberry ?? 0) + 1;
  }
  if (hasHubUpgrade(profile.hubUpgrades, 'town_berry_harvest_plus')) {
    bag.heldItems = bag.heldItems ?? {};
    bag.heldItems.sitrusberry = (bag.heldItems.sitrusberry ?? 0) + 1;
  }
  if (campaign.maxPokeballsOverride !== undefined) {
    bag.balls['poke-ball'] = campaign.maxPokeballsOverride;
    bag.balls['great-ball'] = 0;
    bag.balls['ultra-ball'] = 0;
    bag.balls['master-ball'] = 0;
    bag.balls['quick-ball'] = 0;
    bag.balls['dusk-ball'] = 0;
    bag.balls['timer-ball'] = 0;
  }

  const bankBonus = getHubStartMoneyBonus(profile.townDistricts, profile.hubUpgrades);
  const maxFlask = getMaxFlaskCharges(profile.hubUpgrades);
  const initialHoneyBait = hasHubUpgrade(profile.hubUpgrades, 'town_market_blender')
    ? starterDex?.types?.[0]
    : undefined;
  const schedule = createRunSchedule(runSeed);
  const trainerPlan = createRunTrainerPlan({
    seed: runSeed,
    pokedexVariant: variant.key,
    starterSpeciesId: resolvedStarterId,
    evilTeamId: evilTeam.id,
  });
  const legendPlan = createRunLegendaryPlan(runSeed, variant.key);
  const roamerDex = legendPlan.roamerSpeciesId ? getDexSpeciesById(legendPlan.roamerSpeciesId) : null;
  const roamerMaxHp = roamerDex ? calcMaxHp(roamerDex.baseStats.hp, 25, 0, 35) : 120;
  const initialRoamer = legendPlan.roamerSpeciesId
    ? {
        speciesId: legendPlan.roamerSpeciesId,
        level: 35,
        currentHp: roamerMaxHp,
        maxHp: roamerMaxHp,
        status: '',
        shiny: hashSeed(`${runSeed}-roamer-shiny`) % 128 === 0,
        caughtOrDefeated: false,
      }
    : undefined;

  const now = new Date().toISOString();
  const initialLevelCap = Math.max(getLevelCapForStage(0), startLevel + 5);
  const initialLevelOffset = getInitialLevelOffset(initialLevelCap, startLevel);
  const run: RunState = {
    id: `run_${crypto.randomBytes(6).toString('hex')}`,
    profileId,
    seed: runSeed,
    status: 'ACTIVE',
    stage: 0,
    badges: 0,
    levelCap: initialLevelCap,
    levelOffset: initialLevelOffset,
    softLevelCap: getSoftLevelCap(initialLevelCap, initialLevelOffset),
    difficulty: sanitizedDifficulty,
    battleFormat: sanitizedBattleFormat,
    pokedexVariant: variant.key,
    evilTeamId: evilTeam.id,
    evilTeamNameZh: evilTeam.nameZh,
    teamBossTrainerId: trainerPlan.teamBossTrainerId,
    rivalTrainerId: trainerPlan.rivalTrainerId,
    rivalBaseSpeciesIds: trainerPlan.rivalBaseSpeciesIds,
    rivalEncounterStages: trainerPlan.rivalEncounterStages,
    rivalEncounteredStages: [],
    rivalHasShiny: trainerPlan.rivalHasShiny,
    bossTrainerIds: trainerPlan.bossTrainerIds,
    legendarySpeciesIds: legendPlan.legendarySpeciesIds,
    usedLegendarySpeciesIds: [],
    roamer: initialRoamer,
    partySnapshots: [],
    rareShopEnabled: sanitizedGimmicks.length > 0 || hasHubUpgrade(profile.hubUpgrades, 'hub_marts_stock'),
    initialStarterSpeciesId: resolvedStarterId,
    usedRandomStarter: Boolean(isTemporaryRandomStarter),
    labInitialSpeciesIds: Array.isArray(unchosenRandomStarterIds)
      ? unchosenRandomStarterIds.filter(Boolean).slice(0, 2)
      : undefined,
    configLab: {
      expAll: configLab?.expAll ?? true,
      overLevel: labDexRulesUnlocked ? Boolean(configLab?.overLevel) : false,
      evGain: labDexRulesUnlocked ? (configLab?.evGain ?? true) : true,
      releaseOnFaint: configLab?.releaseOnFaint ?? true,
    },
    schedule,
    campaignId: campaign.id,
    activeCharms: clampedCharms,
    activeCurses: mergedCurses,
    enabledGimmicks: sanitizedGimmicks,
    enemyGimmicksEnabled: sanitizedEnemyGimmicks,
    healingFlaskEnabled: resolvedHealingFlask,
    money: 1200 + (card.startBonusMoney ?? 0) + bankBonus,
    party,
    bag,
    nodes: generateStagePath(runSeed, 0, 5, campaign.id, schedule),
    currentNodeId: null,
    completedNodeIds: [],
    daycarePhoneUsedNodes: [],
    randomanUsedNodes: [],
    flaskCharges: resolvedHealingFlask ? maxFlask : 0,
    flaskMaxCharges: resolvedHealingFlask ? maxFlask : 0,
    honeyTreeBaitType: initialHoneyBait,
    honeyTreeBaitTypes: initialHoneyBait ? [initialHoneyBait] : [],
    signIntelBought: {},
    fallenMons: [],
    stats: {
      battlesWon: 0,
      monsCaught: 0,
      shinyCaught: 0,
      legendsCaught: 0,
      faintedCount: 0,
      roomsCleared: 0,
    },
    startedAt: now,
    updatedAt: now,
  };

  // Evaluate RUN_START quest guards immediately (records failedQuestIds for challenge quests)
  evaluateQuestUnlocks(QUESTS, new Set(profile.completedQuests), 'RUN_START', run, {
    profile,
    isLegendarySpecies: isLegendaryOrMythicalSpecies,
    getSpeciesBst: (id: string) => getDexSpeciesById(id)?.bst ?? 400,
    getSpeciesLineageIds,
  });

  store.saveRun(run);
  return { run, selectableNodeIds: getSelectableNodeIds(run) };
});

app.get<{ Params: { profileId: string } }>('/api/runs/current/:profileId', async (req) => {
  const run = store.getActiveRun(req.params.profileId);
  return {
    run,
    selectableNodeIds: run ? getSelectableNodeIds(run) : [],
  };
});

app.post<{ Params: { profileId: string } }>('/api/runs/:profileId/abandon', async (req) => {
  store.clearRun(req.params.profileId);
  return { ok: true };
});

app.post<{ Params: { profileId: string } }>('/api/runs/:profileId/victory-lap', async (req, reply) => {
  const run = store.getActiveRun(req.params.profileId);
  if (!run || run.status !== 'VICTORY') {
    return reply.code(400).send({ error: '仅冠军通关存档可开启胜利圈巡回' });
  }

  const nextLap = (run.victoryLapCount ?? 0) + 1;
  run.victoryLapCount = nextLap;
  run.status = 'ACTIVE';
  run.settlement = undefined;
  run.stage = 12;
  run.levelCap = 100;
  run.levelOffset = 0;
  run.softLevelCap = 100;
  run.flaskCharges = run.healingFlaskEnabled ? (run.flaskMaxCharges ?? 3) : 0;
  run.party = run.party.map((m) => ({
    ...m,
    currentHp: m.maxHp,
    status: '',
    moves: m.moves.map((mv) => ({ ...mv, pp: mv.maxPp })),
  }));
  run.nodes = generateStagePath(`${run.seed}-lap-${nextLap}`, 12, 2, 'gauntlet');
  run.currentNodeId = null;
  run.completedNodeIds = [];
  store.saveRun(run);
  return { ok: true, run, selectableNodeIds: getSelectableNodeIds(run) };
});

app.post<{ Params: { profileId: string }; Body: { nodeId: string } }>(
  '/api/runs/:profileId/enter-node',
  async (req, reply) => {
    const run = store.getActiveRun(req.params.profileId);
    if (!run || run.status !== 'ACTIVE') {
      return reply.code(404).send({ error: 'No active run found' });
    }

    const selectable = getSelectableNodeIds(run);
    if (!selectable.includes(req.body.nodeId)) {
      return reply.code(400).send({ error: 'Node is not reachable from current position' });
    }

    const node = run.nodes.find((n) => n.id === req.body.nodeId);
    if (!node) return reply.code(404).send({ error: 'Node not found' });

    // Authentic Emerald Rogue empty safe passage (ADVPATH_ROOM_NONE): instant zero-encounter advance
    if (node.roomType === 'PASS') {
      node.visited = true;
      run.currentNodeId = node.id;
      if (!run.completedNodeIds.includes(node.id)) {
        run.completedNodeIds.push(node.id);
        run.stats.roomsCleared = (run.stats.roomsCleared ?? 0) + 1;
      }
      store.saveRun(run);
      const resp: EnterNodeResponse = {
        node,
        roomType: 'PASS',
        passCompleted: true,
        updatedRun: run,
        selectableNodeIds: getSelectableNodeIds(run),
      };
      return resp;
    }

    const curseLvlBonus = run.activeCurses?.includes('curse_wild_tough') ? 2 : 0;
    const diffBonus =
      (run.difficulty === 'EASY' ? -2 : run.difficulty === 'HARD' ? 1 : run.difficulty === 'BRUTAL' ? 2 : 0) +
      curseLvlBonus;
    const isDoubles = run.battleFormat === 'DOUBLES' && run.party.filter((m) => m.currentHp > 0).length >= 2;
    const profile = store.get(req.params.profileId);
    const hasShinyResearch = hasHubUpgrade(profile?.hubUpgrades, 'town_lab_shiny_research');
    const hubDiscount = getHubShopDiscount(profile?.townDistricts, profile?.hubUpgrades);
    const priceMult = getShopPriceMultiplier(run.activeCharms, run.activeCurses) * hubDiscount;
    const nodeSeed = getStaticNodeSeed(run, node);

    if (node.roomType === 'RESTSTOP') {
      const hasMartUpgrade = hasHubUpgrade(profile?.hubUpgrades, 'hub_marts_stock');
      const subType = node.subType ?? 'SHOP';
      const maxFlask = getMaxFlaskCharges(profile?.hubUpgrades);
      const flaskRefilled = Boolean(run.healingFlaskEnabled) && (run.flaskCharges ?? maxFlask) < maxFlask;
      run.flaskCharges = run.healingFlaskEnabled ? maxFlask : 0;
      run.flaskMaxCharges = run.healingFlaskEnabled ? maxFlask : 0;

      let autoHealed = false;
      if (subType === 'DAYCARE' || subType === 'FULL') {
        const needsHeal = run.party.some(
          (m) =>
            m.currentHp < m.maxHp ||
            Boolean(m.status) ||
            m.moves.some((mv) => mv.pp < mv.maxPp)
        );
        if (needsHeal) {
          run.party = run.party.map((m) => ({
            ...m,
            currentHp: m.maxHp,
            status: '',
            moves: m.moves.map((mv) => ({ ...mv, pp: mv.maxPp })),
          }));
          autoHealed = true;
        }
      }

      // Authentic Emerald Rogue: Randoman spawns in Reststop (~33% chance), once per Reststop
      let reststopRandoman: RouteRandomanOffer | undefined;
      const alreadyTraded = Boolean(run.randomanUsedNodes?.includes(node.id));
      const randomanRoll = hashSeed(`${nodeSeed}-reststop-randoman-roll`) % 3;
      if (!alreadyTraded && (randomanRoll === 0 || subType === 'FULL')) {
        const randEnc = generateWildEncounter({
          seed: `${nodeSeed}-reststop-randoman`,
          pokedexVariant: run.pokedexVariant,
          stage: run.stage,
          levelCap: run.levelCap,
          diffBonus: 0,
          roomType: 'WILD_DEN',
          doubles: false,
          shinyCharm: Boolean(run.activeCharms?.includes('charm_wild_shiny')),
          shinyResearch: hasShinyResearch,
        });
        const offerMon = randEnc.enemyTeam[0];
        if (offerMon) {
          reststopRandoman = {
            id: `randoman_${node.id}`,
            greetingZh: '用 1 只同行宝可梦交换神秘精灵',
            offerMon,
          };
        }
      }

      store.saveRun(run);
      const resp: EnterNodeResponse = {
        node,
        roomType: node.roomType,
        reststopSubType: subType,
        reststopRandoman,
        reststopAutoHealed: autoHealed,
        reststopFlaskRefilled: flaskRefilled,
        updatedRun: run,
        shopItems: buildReststopShopItems(
          subType,
          nodeSeed,
          priceMult,
          run.stage,
          hasMartUpgrade,
          run.rareShopEnabled ?? false,
          {
            enabledGimmicks: run.enabledGimmicks,
            partySpeciesIds: run.party.map((m) => m.speciesId),
            partyMoveTypes: run.party.flatMap((m) => m.moves.map((mv) => mv.type)),
            shelfUnlocks: getReststopShelfUnlocks(profile?.hubUpgrades),
          }
        ),
      };
      return resp;
    }

    if (node.roomType === 'GAMESHOW') {
      const roundRewards = [
        { money: 400, bonusHeldItem: false },
        { money: 900, bonusHeldItem: false },
        { money: 1800, bonusHeldItem: true },
      ];
      const gameshowRounds: GameshowRoundData[] = roundRewards.map((cfg, idx) => {
        const q = generateGameshowQuiz(`${nodeSeed}-r${idx}`, run.pokedexVariant);
        return {
          roundIndex: idx,
          rewardMoney: cfg.money,
          bonusHeldItem: cfg.bonusHeldItem,
          title: q.title,
          desc: q.desc,
          options: q.options,
        };
      });
      const resp: EnterNodeResponse = {
        node,
        roomType: node.roomType,
        gameshowRounds,
        eventTitle: gameshowRounds[0].title,
        eventDesc: gameshowRounds[0].desc,
        eventOptions: gameshowRounds[0].options,
      };
      return resp;
    }

    if (node.roomType === 'LAB') {
      const offerLv = Math.max(8, run.levelCap - 3);
      // Authentic Emerald Rogue Lab: prioritizes fallen/released Pokémon, then unchosen embark random starters
      const fallenUnique = Array.from(
        new Set((run.fallenMons ?? []).map((f) => f.speciesId).filter(Boolean))
      ).slice(0, 3);
      const unchosenStarters = (run.labInitialSpeciesIds ?? []).filter(Boolean);
      const [spA, spB] = pickLabAdoptionPair(nodeSeed, run.pokedexVariant);
      const thirdWild = generateWildEncounter({
        seed: `${nodeSeed}-lab3`,
        pokedexVariant: run.pokedexVariant,
        stage: run.stage,
        levelCap: run.levelCap,
        diffBonus: 0,
        roomType: 'WILD_DEN',
        doubles: false,
        shinyCharm: Boolean(run.activeCharms?.includes('charm_wild_shiny')),
        shinyResearch: hasShinyResearch,
      });
      const thirdSpId = thirdWild.enemyTeam[0]?.speciesId;
      const fallbackPool = [...unchosenStarters, spA.id, spB.id, thirdSpId || 'eevee'];
      const offerIds = Array.from(new Set([...fallenUnique, ...fallbackPool])).slice(0, 3);
      const labOffers = offerIds.map((spId, idx) => {
        const mon = createRogueMon({
          speciesId: spId,
          level: offerLv,
          shiny:
            (Boolean(run.activeCharms?.includes('charm_wild_shiny')) || hasShinyResearch) &&
            spId === thirdSpId &&
            Boolean(thirdWild.enemyTeam[0]?.shiny),
          rng: createEncounterRng(`${nodeSeed}-lab-offer-${idx}-${spId}`),
        });
        applyLabIvGuarantee(mon, profile?.hubUpgrades);
        return mon;
      });

      const resp: EnterNodeResponse = {
        node,
        roomType: node.roomType,
        labOffers,
        labHasFallen: fallenUnique.length > 0,
        eventTitle: fallenUnique.length > 0 ? '博士实验室 · 阵亡伙伴重逢' : '博士实验室',
        eventDesc:
          fallenUnique.length > 0
            ? '博士抢救回了本局离队伙伴的同类精灵，挑选 1 只重新入队或离开。'
            : '从 3 只培育搭档中挑选 1 只加入队伍，或领取补给离开。',
        eventOptions: [
          {
            id: 'lab_supply',
            label: '领取补给箱离开',
            desc: '超级球 ×3、好伤药 ×2',
            grantBall: { id: 'great-ball', count: 3 },
            grantHeal: { id: 'super-potion', count: 2 },
          },
        ],
      };
      return resp;
    }

    if (node.roomType === 'SIGN') {
      const bossSeed = `${run.seed}-s${run.stage}-boss-scout`;
      const bossPreview = generateTrainerEncounter({
        seed: bossSeed,
        pokedexVariant: run.pokedexVariant,
        evilTeamId: run.evilTeamId,
        rivalTrainerId: run.rivalTrainerId,
        rivalBaseSpeciesIds: run.rivalBaseSpeciesIds,
        bossTrainerId: run.bossTrainerIds?.[run.stage],
        stage: run.stage,
        levelCap: run.levelCap,
        diffBonus,
        difficulty: run.difficulty,
        roomType: 'BOSS',
        doubles: isDoubles,
      });
      const lead = bossPreview.enemyTeam[0];
      const leadDex = lead ? getDexSpeciesById(lead.speciesId) : undefined;
      const ace = bossPreview.enemyTeam[bossPreview.enemyTeam.length - 1] ?? bossPreview.enemyTeam[0];
      const aceDex = getDexSpeciesById(ace.speciesId);
      const intelKey = `s${run.stage}`;
      const bought = run.signIntelBought?.[intelKey];
      const signScout: SignScoutReport = {
        stageLabel: buildStageLabelZh(run.stage),
        bossName: bossPreview.enemyName,
        trainerSprite: bossPreview.trainerSprite,
        specialtyType: bossPreview.specialtyType,
        leadMon: lead
          ? {
              speciesId: lead.speciesId,
              dexNum: lead.dexNum,
              name: lead.name,
              level: lead.level,
              types: leadDex?.types ? [...leadDex.types] : [],
            }
          : undefined,
        aceMon: {
          speciesId: ace.speciesId,
          dexNum: ace.dexNum,
          name: ace.name,
          level: ace.level,
          types: aceDex?.types ? [...aceDex.types] : [],
        },
        leadCost: 800,
        aceCost: 1200,
        revealedLead: Boolean(bought?.lead),
        revealedAce: Boolean(bought?.ace),
        teamSize: bossPreview.enemyTeam.length,
      };
      const resp: EnterNodeResponse = {
        node,
        roomType: node.roomType,
        signScout,
        eventTitle: '神秘路标',
        eventDesc: '免费查看本关专精属性，可付费获取首发与王牌情报。',
        eventOptions: [
          {
            id: 'sign_leave',
            label: '记下情报离开',
            desc: '继续推进本关路线',
          },
        ],
      };
      return resp;
    }

    if (node.roomType === 'DARK_DEAL') {
      const unownedCharms = CHARMS_CATALOG.filter((c) => !(run.activeCharms ?? []).includes(c.id));
      const unownedCurses = CURSES_CATALOG.filter((c) => !(run.activeCurses ?? []).includes(c.id));
      const darkDealOffers: DarkDealOffer[] = [];
      const darkBaseHash = hashSeed(`${nodeSeed}-dark-deal`);
      for (let i = 0; i < Math.min(3, unownedCharms.length); i++) {
        const charm = unownedCharms[(darkBaseHash + i) % unownedCharms.length];
        if (darkDealOffers.some((o) => o.charmId === charm.id)) continue;
        const curse =
          unownedCurses.length > 0
            ? unownedCurses[(darkBaseHash + i + 1) % unownedCurses.length]
            : CURSES_CATALOG[i % CURSES_CATALOG.length];
        darkDealOffers.push({
          id: `dark_offer_${charm.id}`,
          charmId: charm.id,
          charmNameZh: charm.nameZh,
          charmDescZh: charm.descZh,
          curseId: curse.id,
          curseNameZh: curse.nameZh,
          curseDescZh: curse.descZh,
          curseBonusPct: curse.rewardBonusPct,
        });
      }
      const resp: EnterNodeResponse = {
        node,
        roomType: node.roomType,
        darkDealOffers,
        eventTitle: '暗黑交易',
        eventDesc: '墓地摆放着 3 颗精灵球，至多取走 1 个护符，代价是附带 1 项诅咒。',
        eventOptions: [
          {
            id: 'dark_leave',
            label: '放弃离开',
            desc: '不接受任何契约',
          },
        ],
      };
      return resp;
    }

    if (node.roomType === 'SHRINE') {
      const extraLifeCharm = CHARMS_CATALOG.find((c) => c.id === 'charm_extra_life')!;
      const alreadyHasExtraLife = Boolean(run.activeCharms?.includes('charm_extra_life'));
      const partyLimitCurse = CURSES_CATALOG.find((c) => c.id === 'curse_party_limit')!;
      const fallbackCurse =
        CURSES_CATALOG.find((c) => !(run.activeCurses ?? []).includes(c.id)) ?? partyLimitCurse;
      const costCurse = run.activeCurses?.includes('curse_party_limit') ? fallbackCurse : partyLimitCurse;

      const shrineContract: ShrineContractData = {
        grantCharmId: extraLifeCharm.id,
        grantCharmNameZh: '圣灰 · 复活护符',
        grantCharmDescZh: '全队立即满状态恢复，团灭时消耗圣灰全队 50% HP 复活',
        costCurseId: costCurse.id,
        costCurseNameZh: costCurse.nameZh,
        costCurseDescZh: costCurse.descZh,
        alreadyOwned: alreadyHasExtraLife,
      };
      const resp: EnterNodeResponse = {
        node,
        roomType: node.roomType,
        shrineContract,
        eventTitle: '古老神殿',
        eventDesc: '以永久诅咒换取圣灰庇佑，或平静离开。',
        eventOptions: [
          {
            id: 'shrine_leave',
            label: '平静离开',
            desc: '不触发神殿契约',
          },
        ],
      };
      return resp;
    }

    if (node.roomType === 'ROUTE') {
      const sub = node.subType ?? 'AVERAGE';
      const diffLabel = sub === 'CALM' ? '轻松路线' : sub === 'TOUGH' ? '险峻路线' : '标准路线';
      const ecologyTypes = expandRouteEcologyTypes(node.routeTypeHint);
      const wildTargetCount = Math.min(6, sub === 'TOUGH' ? 6 : sub === 'AVERAGE' ? 5 : 4);
      const wildSpots: RouteWildSpot[] = [];
      const seenWild = new Set<string>();
      for (let i = 0; i < wildTargetCount + 5 && wildSpots.length < wildTargetCount; i++) {
        const wEnc = generateWildEncounter({
          seed: `${nodeSeed}-w${i}`,
          pokedexVariant: run.pokedexVariant,
          stage: run.stage,
          levelCap: run.levelCap,
          softLevelCap: run.softLevelCap ?? run.levelCap,
          diffBonus,
          roomType: 'ROUTE',
          subType: sub,
          routeTypeHint: node.routeTypeHint,
          routeTypeHints: ecologyTypes,
          doubles: false,
          shinyCharm: Boolean(run.activeCharms?.includes('charm_wild_shiny')),
          shinyResearch: hasShinyResearch,
        });
        const mon = wEnc.enemyTeam[0];
        if (mon && !seenWild.has(mon.speciesId)) {
          seenWild.add(mon.speciesId);
          wildSpots.push({
            id: `wild_${i}_${mon.uid}`,
            mon,
            isRare: i === wildTargetCount - 1,
          });
        }
      }

      // Authentic GBA Roamer encounter (include/rogue.h:214): persistent HP/status across routes from Stage 2+
      if (
        run.stage >= 2 &&
        run.roamer &&
        !run.roamer.caughtOrDefeated &&
        hashSeed(`${nodeSeed}-roamer-roll`) % 10 < 3
      ) {
        const roamerLvl = Math.max(run.roamer.level, Math.min(100, run.levelCap - 2));
        const roamerMon = createRogueMon({
          speciesId: run.roamer.speciesId,
          level: roamerLvl,
          shiny: Boolean(run.roamer.shiny),
          minIv: 22,
          perfectIvCount: 3,
          rng: createEncounterRng(`${run.seed}-roamer-mon-${run.roamer.speciesId}`),
        });
        // Preserve wounded HP ratio & persistent status if roamer previously fled
        if (run.roamer.maxHp > 0 && run.roamer.currentHp < run.roamer.maxHp) {
          const hpRatio = Math.max(0.05, Math.min(1, run.roamer.currentHp / run.roamer.maxHp));
          roamerMon.currentHp = Math.max(1, Math.round(roamerMon.maxHp * hpRatio));
        }
        if (run.roamer.status) {
          roamerMon.status = run.roamer.status;
        }
        wildSpots.unshift({
          id: `roamer_${run.roamer.speciesId}_${node.id}`,
          mon: roamerMon,
          isRare: true,
          isRoamer: true,
        });
      }

      const trainerCount = sub === 'CALM' ? 1 : 2;
      const trainerSpots: RouteTrainerSpot[] = [];
      for (let i = 0; i < trainerCount; i++) {
        const tr = generateTrainerEncounter({
          seed: `${nodeSeed}-tr${i}`,
          pokedexVariant: run.pokedexVariant,
          evilTeamId: run.evilTeamId,
          stage: run.stage,
          levelCap: run.levelCap,
          softLevelCap: run.softLevelCap ?? run.levelCap,
          subType: sub,
          diffBonus,
          difficulty: run.difficulty,
          roomType: 'ROUTE_TRAINER',
          doubles: isDoubles,
        });
        trainerSpots.push({
          id: `tr_${i}`,
          enemyName: tr.enemyName,
          trainerSprite: tr.trainerSprite,
          specialtyType: tr.specialtyType,
          enemyTeam: tr.enemyTeam,
          doubles: isDoubles,
          rewardMoney: 380 + run.stage * 110 + (sub === 'TOUGH' ? 180 : 0),
        });
      }

      const groundItems: RouteGroundItem[] = [
        {
          id: 'ground_supply_0',
          kind: 'ball',
          itemKey: run.stage >= 4 ? 'ultra-ball' : 'great-ball',
          count: 2,
          nameZh: run.stage >= 4 ? '高级球 ×2' : '超级球 ×2',
          descZh: '路边草丛中拾取的精灵球补给',
        },
      ];
      if (sub === 'TOUGH') {
        const bonusHeld = HELD_ITEMS_CATALOG[hashSeed(`${nodeSeed}-tough-held`) % HELD_ITEMS_CATALOG.length];
        if (bonusHeld) {
          groundItems.push({
            id: 'ground_held_1',
            kind: 'held_item',
            itemKey: bonusHeld.id,
            count: 1,
            nameZh: bonusHeld.nameZh,
            descZh: `拾取携带道具：${bonusHeld.descZh}`,
          });
        }
      } else {
        groundItems.push({
          id: 'ground_heal_1',
          kind: 'heal',
          itemKey: run.stage >= 4 ? 'hyper-potion' : 'super-potion',
          count: 1,
          nameZh: run.stage >= 4 ? '厉害伤药 ×1' : '好伤药 ×1',
          descZh: '树果旁发现的冒险恢复药',
        });
      }

      const berryPool: Array<{ key: string; nameZh: string; descZh: string }> = [
        { key: 'sitrusberry', nameZh: '文柚果 ×1', descZh: 'HP 降至一半或以下时自动回复 1/4 最大 HP' },
        { key: 'lumberry', nameZh: '木子果 ×1', descZh: '陷入异常状态或混乱时自动解除' },
      ];
      const pickedBerry = berryPool[(run.stage + node.depth + node.lane) % berryPool.length];
      const berryTree: RouteBerryTree = {
        id: `berry_${node.id}`,
        berryKey: pickedBerry.key,
        nameZh: pickedBerry.nameZh,
        descZh: pickedBerry.descZh,
      };

      const evadeChance =
        node.subType === 'TOUGH' ? 50 : node.subType === 'CALM' ? 85 : 68;
      for (const tr of trainerSpots) {
        tr.evadeChance = evadeChance;
      }

      // Authentic GBA Rival Encounter Schedule (rogue_trainers.c:1155-1193)
      let gatekeeperRival: RouteTrainerSpot | undefined;
      const encounteredStages = run.rivalEncounteredStages ?? [];
      const isScheduledRivalStage =
        Boolean(run.rivalEncounterStages?.includes(run.stage)) && !encounteredStages.includes(run.stage);
      const shouldSpawnGatekeeper =
        isScheduledRivalStage ||
        (!encounteredStages.includes(run.stage) && node.subType === 'TOUGH' && node.depth >= 2);
      if (shouldSpawnGatekeeper) {
        const rivalEnc = generateTrainerEncounter({
          seed: `${nodeSeed}-rival-gatekeeper`,
          pokedexVariant: run.pokedexVariant,
          evilTeamId: run.evilTeamId,
          rivalTrainerId: run.rivalTrainerId,
          rivalBaseSpeciesIds: run.rivalBaseSpeciesIds,
          rivalHasShiny: run.rivalHasShiny,
          stage: run.stage,
          levelCap: run.levelCap,
          softLevelCap: run.softLevelCap ?? run.levelCap,
          diffBonus,
          difficulty: run.difficulty,
          roomType: 'RIVAL',
          doubles: isDoubles,
        });
        const encIdx = encounteredStages.length + 1;
        const rivalQuotes = [
          '初次交手，试试搭档的成色！',
          '我也变强了，再战一场！',
          '离联盟越来越近，全力以赴！',
          '决战前的最后考验，来吧！',
        ];
        gatekeeperRival = {
          id: `rival_${node.id}`,
          enemyName: rivalEnc.enemyName,
          trainerSprite: rivalEnc.trainerSprite,
          specialtyType: rivalEnc.specialtyType,
          trainerPokeballSlug: rivalEnc.trainerPokeballSlug,
          doubles: isDoubles,
          enemyTeam: rivalEnc.enemyTeam,
          rewardMoney: 320 + run.stage * 110,
          isGatekeeper: true,
          rivalEncounterIndex: encIdx,
          rivalDialogueZh: rivalQuotes[Math.min(rivalQuotes.length - 1, encIdx - 1)],
        };
      }

      const weathers = ['晴朗微风', '骤雨阵阵', '沙尘漫天', '飘雪微寒'];
      const weatherIdx = (run.stage + node.depth + node.lane) % weathers.length;
      const typePrefix = node.routeTypeHint ? `${getTypeZh(node.routeTypeHint)}系` : '';
      const routeExplore: RouteExploreData = {
        routeTitle: typePrefix ? `${typePrefix} · ${diffLabel}` : diffLabel,
        difficultyLabel: diffLabel,
        nodeDepth: node.depth,
        weatherHint: run.stage > 0 ? weathers[weatherIdx] : '晴朗微风',
        ecologyTypes,
        wildSpots,
        trainerSpots,
        gatekeeperRival,
        groundItems,
        berryTree,
      };

      const resp: EnterNodeResponse = {
        node,
        roomType: node.roomType,
        routeExplore,
      };
      return resp;
    }

    if (node.roomType === 'TEAM_HIDEOUT') {
      const gruntEnc = generateTrainerEncounter({
        seed: `${nodeSeed}-grunt`,
        pokedexVariant: run.pokedexVariant,
        evilTeamId: run.evilTeamId,
        stage: run.stage,
        levelCap: run.levelCap,
        softLevelCap: run.softLevelCap ?? run.levelCap,
        subType: 'CALM',
        diffBonus,
        difficulty: run.difficulty,
        roomType: 'ROUTE_TRAINER',
        doubles: isDoubles,
      });
      const bossEnc = generateTrainerEncounter({
        seed: `${nodeSeed}-boss`,
        pokedexVariant: run.pokedexVariant,
        evilTeamId: run.evilTeamId,
        teamBossTrainerId: run.teamBossTrainerId,
        stage: run.stage,
        levelCap: run.levelCap,
        diffBonus,
        difficulty: run.difficulty,
        roomType: 'TEAM_HIDEOUT',
        doubles: isDoubles,
      });
      const applyEnemyGimmickGear = (team: RogueMonInstance[]) => {
        // Plan A: enemies only equip Mega Stones / Z-Crystals / G-Max when player enabled Enemy Gimmicks toggle
        if (!run.enemyGimmicksEnabled) return;
        const gm = run.enabledGimmicks ?? [];
        if (gm.length === 0 || team.length === 0) return;
        let megaGiven = false;
        if (gm.includes('mega')) {
          for (let i = team.length - 1; i >= 0; i--) {
            const stone = getMegaStoneForSpecies(team[i].speciesId);
            if (stone) {
              team[i].item = stone.showdownName;
              megaGiven = true;
              break;
            }
          }
        }
        if (gm.includes('zmove') && !megaGiven) {
          const ace = team[team.length - 1];
          const zc = getZCrystalForType(ace.moves[0]?.type || ace.types[0] || 'Normal');
          if (zc) ace.item = zc.showdownName;
        }
        if (gm.includes('dynamax')) {
          for (const m of team) {
            if (GMAX_CAPABLE_SPECIES.has(m.speciesId)) {
              m.gigantamax = true;
            }
          }
        }
      };
      applyEnemyGimmickGear(bossEnc.enemyTeam);
      const hideoutRaid: HideoutRaidData = {
        teamNameZh: run.evilTeamNameZh || '反派组织',
        grunt: {
          enemyName: `${run.evilTeamNameZh || '反派'}前哨干员`,
          trainerSprite: gruntEnc.trainerSprite,
          enemyTeam: gruntEnc.enemyTeam.slice(0, 2),
          doubles: isDoubles,
          rewardMoney: 420 + run.stage * 90,
        },
        supplyBox: {
          nameZh: '反派军需补给箱',
          descZh: '击败前哨干员后可撬开：获得高级球 ×2 与厉害伤药 ×1',
          grantBall: { id: 'ultra-ball', count: 2 },
          grantHeal: { id: 'hyper-potion', count: 1 },
        },
        boss: {
          enemyName: bossEnc.enemyName,
          trainerSprite: bossEnc.trainerSprite,
          specialtyType: bossEnc.specialtyType,
          enemyTeam: bossEnc.enemyTeam,
          doubles: isDoubles,
          rewardMoney: 750 + run.stage * 140,
        },
      };
      const resp: EnterNodeResponse = {
        node,
        roomType: node.roomType,
        hideoutRaid,
      };
      return resp;
    }

    if (node.roomType === 'CATCHING_CONTEST') {
      const contestTypes = ['Water', 'Fire', 'Grass', 'Electric', 'Dragon', 'Steel', 'Psychic', 'Fairy'];
      const themeType = contestTypes[hashSeed(`${nodeSeed}-contest-theme`) % contestTypes.length];
      const candidates: CatchingContestData['candidates'] = [];
      const seen = new Set<string>();
      for (let i = 0; i < 6 && candidates.length < 3; i++) {
        const w = generateWildEncounter({
          seed: `${nodeSeed}-cc${i}`,
          pokedexVariant: run.pokedexVariant,
          stage: run.stage,
          levelCap: run.levelCap,
          diffBonus,
          roomType: 'WILD_DEN',
          doubles: false,
          shinyCharm: Boolean(run.activeCharms?.includes('charm_wild_shiny')),
          shinyResearch: hasShinyResearch,
        });
        const mon = w.enemyTeam[0];
        if (mon && !seen.has(mon.speciesId)) {
          seen.add(mon.speciesId);
          const dex = getDexSpeciesById(mon.speciesId);
          candidates.push({
            id: `cc_${i}_${mon.uid}`,
            mon,
            bst: dex?.bst ?? 400,
            types: dex?.types ? [...dex.types] : [],
          });
        }
      }
      const targetScore = 440 + run.stage * 20;
      const catchingContest: CatchingContestData = {
        themeType,
        targetScore,
        contestBalls: 3,
        candidates,
      };
      const resp: EnterNodeResponse = {
        node,
        roomType: node.roomType,
        catchingContest,
      };
      return resp;
    }

    if (node.roomType === 'BOSS' || node.roomType === 'MINIBOSS' || node.roomType === 'BATTLE_SIM') {
      const effectiveSeed =
        node.roomType === 'BOSS' ? `${run.seed}-s${run.stage}-boss-scout` : nodeSeed;
      const trEnc = generateTrainerEncounter({
        seed: effectiveSeed,
        pokedexVariant: run.pokedexVariant,
        evilTeamId: run.evilTeamId,
        teamBossTrainerId: run.teamBossTrainerId,
        rivalTrainerId: run.rivalTrainerId,
        rivalBaseSpeciesIds: run.rivalBaseSpeciesIds,
        rivalHasShiny: run.rivalHasShiny,
        bossTrainerId: node.roomType === 'BOSS' ? run.bossTrainerIds?.[run.stage] : undefined,
        stage: run.stage,
        levelCap: run.levelCap,
        diffBonus,
        difficulty: run.difficulty,
        roomType: node.roomType === 'MINIBOSS' ? 'RIVAL' : node.roomType,
        doubles: isDoubles,
      });

      if (run.enemyGimmicksEnabled && (run.enabledGimmicks?.length ?? 0) > 0 && trEnc.enemyTeam.length > 0 && (node.roomType === 'BOSS' || node.roomType === 'MINIBOSS')) {
        const gm = run.enabledGimmicks ?? [];
        let megaGiven = false;
        if (gm.includes('mega')) {
          for (let i = trEnc.enemyTeam.length - 1; i >= 0; i--) {
            const stone = getMegaStoneForSpecies(trEnc.enemyTeam[i].speciesId);
            if (stone) {
              trEnc.enemyTeam[i].item = stone.showdownName;
              megaGiven = true;
              break;
            }
          }
        }
        if (gm.includes('zmove') && !megaGiven) {
          const ace = trEnc.enemyTeam[trEnc.enemyTeam.length - 1];
          const zc = getZCrystalForType(ace.moves[0]?.type || ace.types[0] || 'Normal');
          if (zc) ace.item = zc.showdownName;
        }
        if (gm.includes('dynamax')) {
          for (const m of trEnc.enemyTeam) {
            if (GMAX_CAPABLE_SPECIES.has(m.speciesId)) {
              m.gigantamax = true;
            }
          }
        }
      }

      const rentalParty =
        node.roomType === 'BATTLE_SIM'
          ? generateRentalParty(nodeSeed, run.pokedexVariant, run.levelCap, 3)
          : undefined;

      const resp: EnterNodeResponse = {
        node,
        roomType: node.roomType,
        encounter: {
          kind: node.roomType === 'MINIBOSS' ? 'BOSS' : trEnc.kind,
          enemyName: node.roomType === 'MINIBOSS' ? `劲敌强敌 · ${trEnc.enemyName.replace(/^劲敌 · /, '')}` : trEnc.enemyName,
          enemyTeam: trEnc.enemyTeam,
          doubles: isDoubles,
          trainerSprite: trEnc.trainerSprite,
          specialtyType: trEnc.specialtyType,
          trainerPokeballSlug: trEnc.trainerPokeballSlug,
          initialWeather: trEnc.initialWeather,
          initialTerrain: trEnc.initialTerrain,
          weatherLabelZh: trEnc.weatherLabelZh,
          rentalParty,
        },
      };
      return resp;
    }

    if (node.roomType === 'HONEY_TREE') {
      const activeBaitTypes =
        run.honeyTreeBaitTypes && run.honeyTreeBaitTypes.length > 0
          ? run.honeyTreeBaitTypes
          : run.honeyTreeBaitType
            ? [run.honeyTreeBaitType]
            : [];
      const activeBait = activeBaitTypes[activeBaitTypes.length - 1];
      const honeyEnc = generateWildEncounter({
        seed: `${nodeSeed}-honey-${activeBaitTypes.join('-') || 'any'}`,
        pokedexVariant: run.pokedexVariant,
        stage: run.stage,
        levelCap: run.levelCap,
        diffBonus,
        roomType: 'HONEY_TREE',
        routeTypeHint: activeBait,
        routeTypeHints: activeBaitTypes,
        doubles: false,
        shinyCharm: Boolean(run.activeCharms?.includes('charm_wild_shiny')),
        shinyResearch: hasShinyResearch,
      });
      const attractedMon = honeyEnc.enemyTeam[0];
      const honeyTree: HoneyTreeData = {
        attractedMon,
        activeBaitType: activeBait,
        activeBaitTypes,
      };
      const resp: EnterNodeResponse = {
        node,
        roomType: node.roomType,
        honeyTree,
      };
      return resp;
    }

    // Wild combat rooms: WILD_DEN, LEGENDARY (with pre-assigned legendary dedup: include/rogue.h:250)
    const isLegendRoom = node.roomType === 'LEGENDARY';
    let forcedLegendSpeciesId: string | undefined;
    if (isLegendRoom && run.legendarySpeciesIds && run.legendarySpeciesIds.length > 0) {
      const usedSet = new Set(run.usedLegendarySpeciesIds ?? []);
      forcedLegendSpeciesId = run.legendarySpeciesIds.find((id) => !usedSet.has(id));
      if (forcedLegendSpeciesId) {
        run.usedLegendarySpeciesIds = [...(run.usedLegendarySpeciesIds ?? []), forcedLegendSpeciesId];
        store.saveRun(run);
      }
    }
    const wildEnc = generateWildEncounter({
      seed: nodeSeed,
      pokedexVariant: run.pokedexVariant,
      stage: run.stage,
      levelCap: run.levelCap,
      diffBonus,
      roomType: node.roomType,
      subType: node.subType,
      forcedSpeciesId: forcedLegendSpeciesId,
      doubles: isLegendRoom ? false : isDoubles,
      shinyCharm: Boolean(run.activeCharms?.includes('charm_wild_shiny')),
      shinyResearch: hasShinyResearch,
    });

    const resp: EnterNodeResponse = {
      node,
      roomType: node.roomType,
      encounter: {
        kind: 'WILD',
        enemyName: wildEnc.enemyName,
        enemyTeam: wildEnc.enemyTeam,
        doubles: isLegendRoom ? false : isDoubles,
      },
    };
    return resp;
  }
);

// Authentic Emerald Rogue: Healing Flask (Challenge Frontier toggle — 3 charges per Reststop, 4 with Berry Field upgrade)
app.post<{ Params: { profileId: string } }>(
  '/api/runs/:profileId/use-flask',
  async (req, reply) => {
    const run = store.getActiveRun(req.params.profileId);
    if (!run || run.status !== 'ACTIVE') {
      return reply.code(404).send({ error: 'No active run' });
    }
    if (!run.healingFlaskEnabled) {
      return reply.code(400).send({ error: '尚未解锁疗伤水壶（请先在城镇「树果田」升级解锁）' });
    }
    const charges = run.flaskCharges ?? 3;
    if (charges <= 0) {
      return reply.code(400).send({ error: '疗伤水壶已空，前往休息站自动补充' });
    }
    const needsHeal = run.party.some(
      (m) => m.currentHp < m.maxHp || Boolean(m.status) || m.moves.some((mv) => mv.pp < mv.maxPp)
    );
    if (!needsHeal) {
      return reply.code(400).send({ error: '全队已处于满状态' });
    }
    run.flaskCharges = charges - 1;
    run.flaskMaxCharges = run.flaskMaxCharges ?? 3;
    run.party = run.party.map((m) => ({
      ...m,
      currentHp: m.maxHp,
      status: '',
      moves: m.moves.map((mv) => ({ ...mv, pp: mv.maxPp })),
    }));
    store.saveRun(run);
    return { ok: true, run };
  }
);

// Authentic Emerald Rogue: Reststop Randoman mystery trade
app.post<{ Params: { profileId: string }; Body: { nodeId: string; giveMonUid: string; offerMon: RogueMonInstance } }>(
  '/api/runs/:profileId/reststop-randoman-trade',
  async (req, reply) => {
    const run = store.getActiveRun(req.params.profileId);
    if (!run || run.status !== 'ACTIVE') {
      return reply.code(404).send({ error: 'No active run' });
    }
    const { nodeId, giveMonUid, offerMon } = req.body ?? {};
    if (!nodeId || !giveMonUid || !offerMon) {
      return reply.code(400).send({ error: '参数不完整' });
    }
    if (run.randomanUsedNodes?.includes(nodeId)) {
      return reply.code(400).send({ error: '本休息站已完成过神秘人交换' });
    }
    const idx = run.party.findIndex((m) => m.uid === giveMonUid);
    if (idx < 0) return reply.code(404).send({ error: '未找到指定宝可梦' });

    const received = createRogueMon({
      speciesId: offerMon.speciesId,
      level: Math.max(8, run.levelCap - 2),
      shiny: Boolean(offerMon.shiny),
      rng: createEncounterRng(`${run.seed}-s${run.stage}-${nodeId}-randoman-recv-${offerMon.speciesId}`),
    });
    run.party[idx] = received;
    run.randomanUsedNodes = [...(run.randomanUsedNodes ?? []), nodeId];
    store.saveRun(run);
    return { ok: true, run, received };
  }
);

// Authentic Emerald Rogue: Honey Tree Pokéblock multi-type bait (rogue.h:266 honeyTreePokeblockTypeFlags)
app.post<{ Params: { profileId: string }; Body: { nodeId: string; targetType?: string; clear?: boolean; attractNow?: boolean } }>(
  '/api/runs/:profileId/honey-tree-bait',
  async (req, reply) => {
    const run = store.getActiveRun(req.params.profileId);
    if (!run || run.status !== 'ACTIVE') {
      return reply.code(404).send({ error: 'No active run' });
    }
    const { nodeId, targetType, clear, attractNow } = req.body ?? {};
    let types = Array.isArray(run.honeyTreeBaitTypes)
      ? [...run.honeyTreeBaitTypes]
      : run.honeyTreeBaitType
        ? [run.honeyTreeBaitType]
        : [];
    if (clear) {
      types = [];
    } else {
      if (!targetType) return reply.code(400).send({ error: '请选择方块属性' });
      if (types.includes(targetType)) {
        types = types.filter((t) => t !== targetType);
        types.push(targetType);
      } else {
        types = [...types, targetType].slice(-3);
      }
    }

    run.honeyTreeBaitTypes = types;
    run.honeyTreeBaitType = types[types.length - 1];
    let attractedMon: RogueMonInstance | undefined;
    if (attractNow && types.length > 0) {
      const profile = store.get(req.params.profileId);
      run.honeyBaitRollCount = (run.honeyBaitRollCount ?? 0) + 1;
      const wEnc = generateWildEncounter({
        seed: `${run.seed}-${nodeId}-honey-bait-${types.join('-')}-n${run.honeyBaitRollCount}`,
        pokedexVariant: run.pokedexVariant,
        stage: run.stage,
        levelCap: run.levelCap,
        diffBonus: 0,
        roomType: 'HONEY_TREE',
        routeTypeHint: types[types.length - 1],
        routeTypeHints: types,
        doubles: false,
        shinyCharm: Boolean(run.activeCharms?.includes('charm_wild_shiny')),
        shinyResearch: hasHubUpgrade(profile?.hubUpgrades, 'town_lab_shiny_research'),
      });
      attractedMon = wEnc.enemyTeam[0];
    }
    store.saveRun(run);
    return { ok: true, run, attractedMon, activeBaitTypes: types };
  }
);

// Authentic Emerald Rogue: Sign progressive paid Boss intel (Lead ₽800 / Ace ₽1200)
app.post<{ Params: { profileId: string }; Body: { target: 'lead' | 'ace' } }>(
  '/api/runs/:profileId/sign-buy-intel',
  async (req, reply) => {
    const run = store.getActiveRun(req.params.profileId);
    if (!run || run.status !== 'ACTIVE') {
      return reply.code(404).send({ error: 'No active run' });
    }
    const target = req.body?.target;
    if (target !== 'lead' && target !== 'ace') {
      return reply.code(400).send({ error: '无效的情报类型' });
    }
    const intelKey = `s${run.stage}`;
    const existing = run.signIntelBought?.[intelKey] ?? {};
    if ((target === 'lead' && existing.lead) || (target === 'ace' && existing.ace)) {
      return { ok: true, run };
    }
    const cost = target === 'lead' ? 800 : 1200;
    if (run.money < cost) {
      return reply.code(400).send({ error: `资金不足（需要 ₽${cost}）` });
    }
    run.money -= cost;
    run.signIntelBought = {
      ...(run.signIntelBought ?? {}),
      [intelKey]: {
        ...existing,
        [target]: true,
      },
    };
    store.saveRun(run);
    return { ok: true, run };
  }
);

// Authentic Emerald Rogue: Boss Foyer optional paid full party heal (₽500)
app.post<{ Params: { profileId: string } }>(
  '/api/runs/:profileId/boss-prep-heal',
  async (req, reply) => {
    const run = store.getActiveRun(req.params.profileId);
    if (!run || run.status !== 'ACTIVE') {
      return reply.code(404).send({ error: 'No active run' });
    }
    const cost = 500;
    if (run.money < cost) {
      return reply.code(400).send({ error: `资金不足（需要 ₽${cost}）` });
    }
    run.money -= cost;
    run.party = run.party.map((m) => ({
      ...m,
      currentHp: m.maxHp,
      status: '',
      moves: m.moves.map((mv) => ({ ...mv, pp: mv.maxPp })),
    }));
    store.saveRun(run);
    return { ok: true, run };
  }
);

app.post<{ Params: { profileId: string }; Body: { nodeId: string; targetType: string } }>(
  '/api/runs/:profileId/route-reroll-wild',
  async (req, reply) => {
    const run = store.getActiveRun(req.params.profileId);
    if (!run || run.status !== 'ACTIVE') {
      return reply.code(404).send({ error: 'No active run' });
    }
    const cost = 150;
    if (run.money < cost) {
      return reply.code(400).send({ error: `资金不足（投放属性诱饵需 ₽${cost}）` });
    }
    const { nodeId, targetType } = req.body ?? {};
    const nextRollCount = (run.routeRerollCount ?? 0) + 1;
    const rerollSeed = `${run.seed}-${nodeId}-reroll-${targetType}-n${nextRollCount}`;
    const profile = store.get(req.params.profileId);
    const wEnc = generateWildEncounter({
      seed: rerollSeed,
      pokedexVariant: run.pokedexVariant,
      stage: run.stage,
      levelCap: run.levelCap,
      diffBonus: 0,
      roomType: 'ROUTE',
      routeTypeHint: targetType,
      doubles: false,
      shinyCharm: Boolean(run.activeCharms?.includes('charm_wild_shiny')),
      shinyResearch: hasHubUpgrade(profile?.hubUpgrades, 'town_lab_shiny_research'),
    });
    const mon = wEnc.enemyTeam[0];
    if (!mon) return reply.code(500).send({ error: '生成定向野生宝可梦失败' });

    run.routeRerollCount = nextRollCount;
    run.money -= cost;
    store.saveRun(run);
    const newSpot: RouteWildSpot = {
      id: `wild_reroll_${nextRollCount}_${mon.speciesId}`,
      mon,
      isRare: true,
    };
    return { ok: true, run, newSpot };
  }
);

app.post<{ Params: { profileId: string }; Body: RouteStepSyncRequest }>(
  '/api/runs/:profileId/sync-route-step',
  async (req, reply) => {
    const profile = store.get(req.params.profileId);
    const run = store.getActiveRun(req.params.profileId);
    if (!profile || !run || run.status !== 'ACTIVE') {
      return reply.code(404).send({ error: 'Active run or profile not found' });
    }

    const {
      outcome,
      party,
      bag,
      moneyDelta,
      caughtMon,
      battleKind,
      wildSpeciesId,
      roamerRemainingHp,
      roamerRemainingStatus,
      isRivalGatekeeper,
      faintedInBattle,
    } = req.body;
    const maxParty = getMaxPartySize(run.activeCurses);
    // Keep full array before applyReleaseOnFaint so full-party faint + catch returns fainted held items and keeps the newly caught mon!
    let nextParty = Array.isArray(party) ? [...party] : [...run.party];
    const nextBag = bag ?? run.bag;

    if (run.activeCurses?.includes('curse_species_clause')) {
      const seenSp = new Set<string>();
      nextParty = nextParty.filter((m) => {
        if (seenSp.has(m.speciesId)) return false;
        seenSp.add(m.speciesId);
        return true;
      });
    }

    if ((outcome === 'WIN' || outcome === 'CAUGHT') && run.activeCharms?.includes('charm_recovery')) {
      nextParty = nextParty.map((m) =>
        m.currentHp > 0
          ? { ...m, currentHp: Math.min(m.maxHp, m.currentHp + Math.max(1, Math.round(m.maxHp * 0.15))) }
          : m
      );
    }

    const unlockedNotices: AchievementUnlockNotice[] = [];
    const completedSet = new Set(profile.completedQuests);
    const pushUnlocks = (notices: AchievementUnlockNotice[]) => {
      for (const n of notices) {
        if (!completedSet.has(n.questId)) {
          completedSet.add(n.questId);
          profile.completedQuests.push(n.questId);
          unlockedNotices.push(n);
        }
      }
    };

    const questCtx = {
      roomType: 'ROUTE' as const,
      profile,
      isLegendarySpecies: isLegendaryOrMythicalSpecies,
      getSpeciesBst: (id: string) => getDexSpeciesById(id)?.bst ?? 400,
    };

    if (caughtMon) {
      run.stats.monsCaught += 1;
      run.speciesCatchCounts = run.speciesCatchCounts ?? {};
      run.speciesCatchCounts[caughtMon.speciesId] = (run.speciesCatchCounts[caughtMon.speciesId] ?? 0) + 1;
      if (caughtMon.shiny) {
        run.stats.shinyCaught += 1;
      }
      recordSafariIndividual(profile, caughtMon);
      pushUnlocks(evaluateQuestUnlocks(QUESTS, completedSet, caughtMon.shiny ? 'SHINY_CAUGHT' : 'MON_CAUGHT', run, questCtx));
      pushUnlocks(evaluateQuestUnlocks(QUESTS, completedSet, 'POKEDEX_UPDATE', run, questCtx));
    }

    // Authentic Emerald Rogue 2.0 Wild Chain tracking (rogue_controller.c:6639-6645)
    if (battleKind === 'WILD' || outcome === 'CAUGHT') {
      run.wildChain = updateWildChainState(
        run.wildChain,
        outcome,
        wildSpeciesId ?? caughtMon?.speciesId
      );
    }

    // Authentic GBA Roamer persistence across routes (include/rogue.h:214)
    const encounteredWildId = wildSpeciesId ?? caughtMon?.speciesId;
    if (encounteredWildId && run.roamer && encounteredWildId === run.roamer.speciesId && !run.roamer.caughtOrDefeated) {
      if (outcome === 'CAUGHT' || outcome === 'WIN') {
        run.roamer.caughtOrDefeated = true;
        run.roamer.currentHp = 0;
        if (outcome === 'CAUGHT') {
          run.stats.legendsCaught += 1;
          pushUnlocks(evaluateQuestUnlocks(QUESTS, completedSet, 'LEGEND_CAUGHT', run, questCtx));
        }
      } else if (outcome === 'FLED' || outcome === 'LOSE') {
        if (typeof roamerRemainingHp === 'number' && roamerRemainingHp > 0) {
          run.roamer.currentHp = Math.min(run.roamer.maxHp, Math.max(1, Math.round(roamerRemainingHp)));
        }
        if (typeof roamerRemainingStatus === 'string') {
          run.roamer.status = roamerRemainingStatus;
        }
      }
    }

    // Authentic GBA Rival schedule encounter completion tracking (+ Key Battle auto-heal when not carrying Healing Flask)
    if (isRivalGatekeeper && outcome === 'WIN') {
      const seenStages = new Set(run.rivalEncounteredStages ?? []);
      seenStages.add(run.stage);
      run.rivalEncounteredStages = Array.from(seenStages).sort((a, b) => a - b);
      // Key Rival gatekeeper victory auto-heals surviving party
      nextParty = nextParty.map((m) =>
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

    if (outcome === 'WIN' || outcome === 'CAUGHT') {
      run.stats.battlesWon += 1;
      // Authentic Emerald Rogue (rogue_controller.c:6551 & 6674): winning a battle (not catch-only) lowers soft-cap offset by 4
      if (outcome === 'WIN') {
        run.levelOffset = advanceLevelOffsetAfterBattle(run.levelOffset);
        run.softLevelCap = getSoftLevelCap(run.levelCap, run.levelOffset);
      }
      pushUnlocks(evaluateQuestUnlocks(QUESTS, completedSet, 'ANY_BATTLE_END', run, questCtx));
    }

    run.money = Math.max(0, run.money + (Number(moneyDelta) || 0));

    if (outcome === 'LOSE') {
      const loseFainted = Math.max(Number(faintedInBattle) || 0, nextParty.filter((m) => m.currentHp <= 0).length);
      if (loseFainted > 0) {
        run.stats.faintedCount += loseFainted;
        pushUnlocks(evaluateQuestUnlocks(QUESTS, completedSet, 'MON_FAINTED', run, questCtx));
      }
      if (run.activeCharms?.includes('charm_extra_life')) {
        run.activeCharms = run.activeCharms.filter((c) => c !== 'charm_extra_life');
        run.party = nextParty.slice(0, maxParty).map((m) => ({
          ...m,
          currentHp: Math.max(1, Math.round(m.maxHp * 0.5)),
          status: '',
        }));
        run.bag = nextBag;
        store.saveRunAndProfile(run, profile);
        return { run, profile, newlyUnlocked: unlockedNotices, releasedMons: [], extraLifeTriggered: true };
      }

      run.party = nextParty.slice(0, maxParty);
      run.bag = nextBag;
      const { score } = settleRunOutcome(run, profile, false);
      pushUnlocks(evaluateQuestUnlocks(QUESTS, completedSet, 'RUN_END', run));
      store.saveRunAndProfile(run, profile);
      return { run, profile, newlyUnlocked: unlockedNotices, releasedMons: [], finalScore: score };
    }

    const prevFallenLen = run.fallenMons?.length ?? 0;
    const { survivingParty, releasedMons } = applyReleaseOnFaint(
      run,
      nextParty,
      nextBag,
      outcome === 'LOOT',
      profile
    );
    const actualRouteFainted =
      outcome === 'LOOT' ? 0 : Math.max(Number(faintedInBattle) || 0, releasedMons.length);
    if (actualRouteFainted > 0) {
      run.stats.faintedCount += actualRouteFainted;
      pushUnlocks(evaluateQuestUnlocks(QUESTS, completedSet, 'MON_FAINTED', run, questCtx));
    }

    run.party = survivingParty.slice(0, maxParty);
    run.bag = nextBag;

    if (run.party.length === 0) {
      if (run.activeCharms?.includes('charm_extra_life')) {
        run.activeCharms = run.activeCharms.filter((c) => c !== 'charm_extra_life');
        run.fallenMons = (run.fallenMons ?? []).slice(0, prevFallenLen);
        run.party = nextParty.slice(0, maxParty).map((m) => ({
          ...m,
          currentHp: Math.max(1, Math.round(m.maxHp * 0.5)),
          status: '',
        }));
        store.saveRunAndProfile(run, profile);
        return { run, profile, newlyUnlocked: unlockedNotices, releasedMons: [], extraLifeTriggered: true };
      }
      settleRunOutcome(run, profile, false);
      pushUnlocks(evaluateQuestUnlocks(QUESTS, completedSet, 'RUN_END', run));
    }

    store.saveRunAndProfile(run, profile);
    return { run, profile, newlyUnlocked: unlockedNotices, releasedMons };
  }
);

app.post<{ Params: { profileId: string }; Body: CompleteNodeRequest }>(
  '/api/runs/:profileId/complete-node',
  async (req, reply) => {
    const profile = store.get(req.params.profileId);
    const run = store.getActiveRun(req.params.profileId);
    if (!profile || !run || run.status !== 'ACTIVE') {
      return reply.code(404).send({ error: 'Active run or profile not found' });
    }

    const { nodeId, outcome, party, bag, moneyDelta, caughtMon, faintedInBattle, grantCharmId, grantCurseId, battleSimWager } = req.body;
    const node = run.nodes.find((n) => n.id === nodeId);
    if (!node) return reply.code(404).send({ error: 'Node not found' });
    const selectableNow = getSelectableNodeIds(run);
    if (!selectableNow.includes(node.id) && run.currentNodeId !== node.id) {
      return reply.code(400).send({ error: '节点尚未解锁，无法跳过路径直接结算' });
    }
    const clampedMoneyDelta = Math.max(-50000, Math.min(15000, Number(moneyDelta) || 0));

    if (grantCharmId && !run.activeCharms.includes(grantCharmId)) {
      run.activeCharms = [...run.activeCharms, grantCharmId];
    }
    if (grantCurseId && !run.activeCurses.includes(grantCurseId)) {
      run.activeCurses = [...run.activeCurses, grantCurseId];
    }

    const maxParty = getMaxPartySize(run.activeCurses);
    const isBattleSim = node.roomType === 'BATTLE_SIM';
    const isFinalChampionWin = node.roomType === 'BOSS' && run.stage + 1 >= MAX_BOSS_STAGES && outcome === 'WIN';
    let releasedMons: FallenMonRecord[] = [];
    let preReleasePartyForExtraLife: RogueMonInstance[] = run.party;
    const prevFallenLen = run.fallenMons?.length ?? 0;

    // BATTLE_SIM uses a zero-risk rental squad, so never overwrite or wipe player's real party
    if (!isBattleSim) {
      // Keep full party before applyReleaseOnFaint so full-party faint + catch releases fainted mons & returns held items first!
      let nextParty = Array.isArray(party) ? [...party] : [...run.party];
      if (run.activeCurses?.includes('curse_species_clause')) {
        const seenSp = new Set<string>();
        nextParty = nextParty.filter((m) => {
          if (seenSp.has(m.speciesId)) return false;
          seenSp.add(m.speciesId);
          return true;
        });
      }
      if ((outcome === 'WIN' || outcome === 'CAUGHT') && run.activeCharms?.includes('charm_recovery')) {
        nextParty = nextParty.map((m) =>
          m.currentHp > 0
            ? { ...m, currentHp: Math.min(m.maxHp, m.currentHp + Math.max(1, Math.round(m.maxHp * 0.15))) }
            : m
        );
      }
      preReleasePartyForExtraLife = nextParty;
      const skipRelease = outcome === 'LOSE' || outcome === 'EVENT_DONE' || isFinalChampionWin;
      const releaseRes = applyReleaseOnFaint(run, nextParty, bag, skipRelease, profile);
      releasedMons = releaseRes.releasedMons;
      run.party = releaseRes.survivingParty.slice(0, maxParty);
      run.bag = bag;
    }
    run.money = Math.max(0, run.money + clampedMoneyDelta);
    const actualNodeFainted =
      isBattleSim || outcome === 'EVENT_DONE'
        ? 0
        : Math.max(
            Number(faintedInBattle) || 0,
            releasedMons.length,
            outcome === 'LOSE' ? preReleasePartyForExtraLife.filter((m) => m.currentHp <= 0).length : 0
          );
    if (actualNodeFainted > 0) {
      run.stats.faintedCount += actualNodeFainted;
    }

    // Bonus rewards for BATTLE_SIM (wager-aware), TEAM_HIDEOUT (authentic +50% HP recovery + held item), CATCHING_CONTEST
    if (isBattleSim && outcome === 'WIN') {
      const wager = battleSimWager ?? 'held_item';
      if (wager === 'money') {
        run.money += 1200;
      } else if (wager === 'iv_boost') {
        const targetMon = run.party[0];
        if (targetMon) {
          const keys: Array<keyof typeof targetMon.ivs> = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
          const nonMax = keys.filter((k) => targetMon.ivs[k] < 31);
          for (const k of nonMax.slice(0, 2)) targetMon.ivs[k] = 31;
          const sp = getDexSpeciesById(targetMon.speciesId);
          if (sp) {
            const newMax = calcMaxHp(sp.baseStats.hp, targetMon.ivs.hp, targetMon.evs.hp, targetMon.level);
            targetMon.currentHp = Math.min(newMax, targetMon.currentHp + Math.max(0, newMax - targetMon.maxHp));
            targetMon.maxHp = newMax;
          }
        }
        run.money += 300;
      } else {
        const rewardItem = HELD_ITEMS_CATALOG[hashSeed(`${getStaticNodeSeed(run, node)}-sim-reward`) % HELD_ITEMS_CATALOG.length];
        if (rewardItem) {
          run.bag.heldItems = run.bag.heldItems ?? {};
          run.bag.heldItems[rewardItem.id] = (run.bag.heldItems[rewardItem.id] ?? 0) + 1;
        }
        run.money += 400;
      }
    } else if (
      (node.roomType === 'MINIBOSS' && outcome === 'WIN') ||
      (node.roomType === 'TEAM_HIDEOUT' && outcome === 'WIN') ||
      (node.roomType === 'CATCHING_CONTEST' && outcome === 'CAUGHT')
    ) {
      const rewardItem = HELD_ITEMS_CATALOG[hashSeed(`${getStaticNodeSeed(run, node)}-bonus-reward`) % HELD_ITEMS_CATALOG.length];
      if (rewardItem) {
        run.bag.heldItems = run.bag.heldItems ?? {};
        run.bag.heldItems[rewardItem.id] = (run.bag.heldItems[rewardItem.id] ?? 0) + 1;
      }
      if (node.roomType === 'MINIBOSS') run.money += 650;
      else if (node.roomType === 'TEAM_HIDEOUT') run.money += 600;
      // CATCHING_CONTEST cash prize already sent via moneyDelta (avoid double reward)
      if (node.roomType === 'TEAM_HIDEOUT' && outcome === 'WIN') {
        // Authentic Emerald Rogue: post-Hideout boss partial recovery
        run.party = run.party.map((m) =>
          m.currentHp > 0
            ? { ...m, currentHp: Math.min(m.maxHp, m.currentHp + Math.ceil(m.maxHp * 0.5)) }
            : m
        );
      }
    }

    const unlockedNotices: AchievementUnlockNotice[] = [];
    const completedSet = new Set(profile.completedQuests);

    const pushUnlocks = (notices: AchievementUnlockNotice[]) => {
      for (const n of notices) {
        if (!completedSet.has(n.questId)) {
          completedSet.add(n.questId);
          profile.completedQuests.push(n.questId);
          unlockedNotices.push(n);
        }
      }
    };

    const questCtx = {
      roomType: node.roomType,
      profile,
      isLegendarySpecies: isLegendaryOrMythicalSpecies,
      getSpeciesBst: (id: string) => getDexSpeciesById(id)?.bst ?? 400,
      getSpeciesLineageIds,
    };

    if (caughtMon) {
      run.stats.monsCaught += 1;
      run.speciesCatchCounts = run.speciesCatchCounts ?? {};
      run.speciesCatchCounts[caughtMon.speciesId] = (run.speciesCatchCounts[caughtMon.speciesId] ?? 0) + 1;
      if (caughtMon.shiny) {
        run.stats.shinyCaught += 1;
      }
      const isLegend = isLegendaryOrMythicalSpecies(caughtMon.speciesId);
      if (isLegend) run.stats.legendsCaught += 1;
      recordSafariIndividual(profile, caughtMon);
      pushUnlocks(evaluateQuestUnlocks(QUESTS, completedSet, caughtMon.shiny ? 'SHINY_CAUGHT' : 'MON_CAUGHT', run, questCtx));
      pushUnlocks(evaluateQuestUnlocks(QUESTS, completedSet, 'POKEDEX_UPDATE', run, questCtx));
      if (isLegend) {
        pushUnlocks(evaluateQuestUnlocks(QUESTS, completedSet, 'LEGEND_CAUGHT', run, questCtx));
      }
      run.wildChain = undefined;
    }

    if (actualNodeFainted > 0) {
      pushUnlocks(evaluateQuestUnlocks(QUESTS, completedSet, 'MON_FAINTED', run, questCtx));
    }

    if ((outcome === 'LOSE' || (!isBattleSim && run.party.length === 0)) && !isBattleSim) {
      // Extra Life Charm: consume charm and revive entire party at 50% HP (works on both LOSE and mutual-KO 0-party!)
      if (run.activeCharms?.includes('charm_extra_life')) {
        run.activeCharms = run.activeCharms.filter((c) => c !== 'charm_extra_life');
        run.fallenMons = (run.fallenMons ?? []).slice(0, prevFallenLen);
        run.party = preReleasePartyForExtraLife.slice(0, maxParty).map((m) => ({
          ...m,
          currentHp: Math.max(1, Math.round(m.maxHp * 0.5)),
          status: '',
        }));
        store.saveRunAndProfile(run, profile);
        return {
          run,
          profile,
          selectableNodeIds: getSelectableNodeIds(run),
          newlyUnlocked: unlockedNotices,
          extraLifeTriggered: true,
        };
      }

      const { score } = settleRunOutcome(run, profile, false);
      pushUnlocks(evaluateQuestUnlocks(QUESTS, completedSet, 'RUN_END', run));
      store.saveRunAndProfile(run, profile);
      return { run, profile, selectableNodeIds: [], newlyUnlocked: unlockedNotices, finalScore: score };
    }

    if (outcome === 'WIN' || outcome === 'CAUGHT') {
      run.stats.battlesWon += 1;
      if (outcome === 'WIN' && !isBattleSim && node.roomType !== 'BOSS') {
        run.levelOffset = advanceLevelOffsetAfterBattle(run.levelOffset);
        run.softLevelCap = getSoftLevelCap(run.levelCap, run.levelOffset);
      }
      pushUnlocks(evaluateQuestUnlocks(QUESTS, completedSet, 'ANY_BATTLE_END', run, questCtx));
      if (node.roomType === 'TEAM_HIDEOUT' && run.stage >= 5 && outcome === 'WIN') {
        run.stats.defeatedEvilTeamBoss = true;
      }
    }

    // Dispatch MAP_SPECIFIC_EVENT for special rooms (Hideout, Catching Contest, Honey Tree, Battle Sim, Shrine, Dark Deal, Lab, Legendary)
    if (
      ['TEAM_HIDEOUT', 'CATCHING_CONTEST', 'HONEY_TREE', 'BATTLE_SIM', 'SHRINE', 'DARK_DEAL', 'LAB', 'LEGENDARY', 'SIGN'].includes(
        node.roomType
      )
    ) {
      pushUnlocks(evaluateQuestUnlocks(QUESTS, completedSet, 'MAP_SPECIFIC_EVENT', run, questCtx));
    }

    node.visited = true;
    run.currentNodeId = node.id;
    if (!run.completedNodeIds.includes(node.id)) {
      run.completedNodeIds.push(node.id);
      run.stats.roomsCleared = (run.stats.roomsCleared ?? 0) + 1;
    }

    // Authentic Emerald Rogue EXIT_ENCOUNTER trigger (e.g. mr_randoman, shopping_spree, big_saver)
    pushUnlocks(evaluateQuestUnlocks(QUESTS, completedSet, 'EXIT_ENCOUNTER', run, questCtx));

    // Key battles (Boss / Miniboss / Hideout) auto-heal living party after victory (Healing Flask is a pure positive portable refill)
    if (
      !isBattleSim &&
      outcome === 'WIN' &&
      (node.roomType === 'BOSS' || node.roomType === 'MINIBOSS' || node.roomType === 'TEAM_HIDEOUT')
    ) {
      run.party = run.party.map((m) =>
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

    // Advance stage ONLY when BOSS is actually defeated (outcome === 'WIN')
    if (node.roomType === 'BOSS' && outcome === 'WIN') {
      run.badges += 1;
      // Authentic GBA partySnapshots history (include/rogue.h:246)
      run.partySnapshots = [
        ...(run.partySnapshots ?? []),
        {
          stage: run.stage,
          labelZh: buildStageLabelZh(run.stage),
          speciesIds: run.party.map((m) => m.speciesId).slice(0, 6),
        },
      ];
      pushUnlocks(evaluateQuestUnlocks(QUESTS, completedSet, 'EARN_BADGE', run, questCtx));

      if (run.stage + 1 >= MAX_BOSS_STAGES) {
        settleRunOutcome(run, profile, true);
        pushUnlocks(evaluateQuestUnlocks(QUESTS, completedSet, 'ENTER_HALL_OF_FAME', run, questCtx));
        pushUnlocks(evaluateQuestUnlocks(QUESTS, completedSet, 'RUN_END', run, questCtx));
        pushUnlocks(evaluateQuestUnlocks(QUESTS, completedSet, 'MISC_UPDATE', run, questCtx));
      } else {
        const prevCap = run.levelCap;
        run.stage += 1;
        // Preserve higher cap in high-start campaigns like Gauntlet (starter Lv.50 -> cap never drops 55 -> 25!)
        const stageCap = getLevelCapForStage(run.stage);
        run.levelCap = run.campaignId === 'gauntlet' ? Math.max(stageCap, prevCap + 4) : stageCap;
        run.levelCap = Math.min(100, run.levelCap);
        run.levelOffset = computeNextStageLevelOffset(prevCap, run.levelCap);
        run.softLevelCap = getSoftLevelCap(run.levelCap, run.levelOffset);
        const pathCampaign = (run.victoryLapCount ?? 0) > 0 ? 'gauntlet' : run.campaignId;
        const pathLen = (run.victoryLapCount ?? 0) > 0 ? 2 : 5;
        run.nodes = generateStagePath(run.seed, run.stage, pathLen, pathCampaign, run.schedule);
        run.currentNodeId = null;
        run.completedNodeIds = [];
      }
    }

    pushUnlocks(evaluateQuestUnlocks(QUESTS, completedSet, 'MISC_UPDATE', run, questCtx));

    if (!isBattleSim && run.party.length === 0 && run.status === 'ACTIVE') {
      settleRunOutcome(run, profile, false);
      pushUnlocks(evaluateQuestUnlocks(QUESTS, completedSet, 'RUN_END', run));
    }

    store.saveRunAndProfile(run, profile);

    return {
      run,
      profile,
      selectableNodeIds: getSelectableNodeIds(run),
      newlyUnlocked: unlockedNotices,
      releasedMons,
    };
  }
);

app.post<{ Params: { profileId: string }; Body: ShopBuyRequest }>(
  '/api/runs/:profileId/shop-buy',
  async (req, reply) => {
    const run = store.getActiveRun(req.params.profileId);
    if (!run || run.status !== 'ACTIVE') {
      return reply.code(404).send({ error: 'No active run' });
    }

    const profile = store.get(req.params.profileId);
    const hasMartUpgrade = hasHubUpgrade(profile?.hubUpgrades, 'hub_marts_stock');
    const hubDiscount = getHubShopDiscount(profile?.townDistricts, profile?.hubUpgrades);
    const priceMult = getShopPriceMultiplier(run.activeCharms, run.activeCurses) * hubDiscount;
    const activeRestNode =
      (req.body.nodeId ? run.nodes.find((n) => n.id === req.body.nodeId) : undefined) ??
      run.nodes.find((n) => n.roomType === 'RESTSTOP' && !run.completedNodeIds.includes(n.id)) ??
      run.nodes.find((n) => n.roomType === 'RESTSTOP');
    const nodeSeed = activeRestNode
      ? getStaticNodeSeed(run, activeRestNode)
      : `${run.seed}-s${run.stage}`;
    const catalog = buildReststopShopItems(
      activeRestNode?.subType,
      nodeSeed,
      priceMult,
      run.stage,
      hasMartUpgrade,
      run.rareShopEnabled ?? false,
      {
        enabledGimmicks: run.enabledGimmicks,
        partySpeciesIds: run.party.map((m) => m.speciesId),
        partyMoveTypes: run.party.flatMap((m) => m.moves.map((mv) => mv.type)),
        shelfUnlocks: getReststopShelfUnlocks(profile?.hubUpgrades),
      }
    );
    const item = catalog.find((i) => i.id === req.body.itemId);
    if (!item) return reply.code(404).send({ error: 'Shop item not found' });

    const qty = Math.max(1, Math.min(10, Number(req.body.quantity || 1)));
    const totalCost = item.price * qty;
    if (run.money < totalCost) {
      return reply.code(400).send({ error: '金币不足' });
    }

    if (item.category === 'daycare') {
      const targetMon = run.party.find((m) => m.uid === req.body.targetMonUid) ?? run.party[0];
      if (!targetMon) return reply.code(400).send({ error: '请先选择特训宝可梦' });

      if (item.meta?.daycareAction === 'iv_boost') {
        const keys: Array<keyof typeof targetMon.ivs> = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
        const nonMax = keys.filter((k) => targetMon.ivs[k] < 31);
        for (const k of nonMax.slice(0, 2)) {
          targetMon.ivs[k] = 31;
        }
        const sp = getDexSpeciesById(targetMon.speciesId);
        if (sp) {
          const newMax = calcMaxHp(sp.baseStats.hp, targetMon.ivs.hp, targetMon.evs.hp, targetMon.level);
          const diff = Math.max(0, newMax - targetMon.maxHp);
          targetMon.maxHp = newMax;
          targetMon.currentHp = Math.min(newMax, targetMon.currentHp + diff);
        }
      } else if (item.meta?.daycareAction === 'level_cap') {
        if (targetMon.level >= run.levelCap) {
          return reply.code(400).send({ error: '该宝可梦已达到当前阶段等级上限' });
        }
        run.levelOffset = 0;
        run.softLevelCap = run.levelCap;
        const needed = Math.max(1, expForLevel(run.levelCap) - targetMon.exp);
        if (targetMon.currentHp <= 0) targetMon.currentHp = 1;
        applyExpGain(targetMon, needed, run.levelCap, { softLevelCap: run.levelCap });
      } else if (item.meta?.daycareAction === 'mint' && item.meta.natureName) {
        targetMon.nature = item.meta.natureName;
      }

      run.money -= totalCost;
    run.stats.totalMoneySpent = (run.stats.totalMoneySpent ?? 0) + totalCost;
      store.saveRun(run);
      return { run };
    }

    if (item.category === 'gimmick_item') {
      const targetMon = run.party.find((m) => m.uid === req.body.targetMonUid) ?? run.party[0];
      if (!targetMon) return reply.code(400).send({ error: '请先选择目标宝可梦' });
      if (item.meta?.gimmickKind === 'tera_shard' && item.meta.teraType) {
        targetMon.teraType = item.meta.teraType;
      } else if (item.meta?.gimmickKind === 'max_soup') {
        if (!GMAX_CAPABLE_SPECIES.has(targetMon.speciesId)) {
          return reply.code(400).send({ error: `${targetMon.name} 没有超极巨化形态，无法饮用极巨汤` });
        }
        targetMon.gigantamax = true;
      }
      run.money -= totalCost;
      run.stats.totalMoneySpent = (run.stats.totalMoneySpent ?? 0) + totalCost;
      store.saveRun(run);
      return { run };
    }

    run.money -= totalCost;
    run.stats.totalMoneySpent = (run.stats.totalMoneySpent ?? 0) + totalCost;
    if (item.category === 'service' && item.itemKey === 'heal_all') {
      run.party = run.party.map((m) => ({
        ...m,
        currentHp: m.maxHp,
        status: '',
        moves: m.moves.map((mv) => ({ ...mv, pp: mv.maxPp })),
      }));
    } else if (item.category === 'ball') {
      const k = item.itemKey as keyof typeof run.bag.balls;
      run.bag.balls[k] = (run.bag.balls[k] ?? 0) + qty;
    } else if (item.category === 'heal') {
      const k = item.itemKey as keyof typeof run.bag.heals;
      run.bag.heals[k] = (run.bag.heals[k] ?? 0) + qty;
    } else if (item.category === 'held_item') {
      run.bag.heldItems = run.bag.heldItems ?? {};
      run.bag.heldItems[item.itemKey] = (run.bag.heldItems[item.itemKey] ?? 0) + qty;
    } else if (item.category === 'tm') {
      run.bag.tms = run.bag.tms ?? {};
      run.bag.tms[item.itemKey] = (run.bag.tms[item.itemKey] ?? 0) + qty;
    } else if (item.category === 'evo_item') {
      run.bag.evoItems = run.bag.evoItems ?? {};
      run.bag.evoItems[item.itemKey] = (run.bag.evoItems[item.itemKey] ?? 0) + qty;
    }

    store.saveRun(run);
    return { run };
  }
);

// ==================== Phase 7: In-Run Party Prep APIs ====================

app.post<{ Params: { profileId: string }; Body: EquipItemRequest }>(
  '/api/runs/:profileId/equip-item',
  async (req, reply) => {
    const run = store.getActiveRun(req.params.profileId);
    if (!run || run.status !== 'ACTIVE') return reply.code(404).send({ error: 'No active run' });

    const { monUid, itemId } = req.body ?? {};
    const targetMon = run.party.find((m) => m.uid === monUid);
    if (!targetMon) return reply.code(404).send({ error: 'Party member not found' });

    run.bag.heldItems = run.bag.heldItems ?? {};

    // Return previous held item to bag
    if (targetMon.item) {
      const prevMeta = getHeldItemMeta(targetMon.item);
      if (prevMeta) {
        run.bag.heldItems[prevMeta.id] = (run.bag.heldItems[prevMeta.id] ?? 0) + 1;
      }
      targetMon.item = '';
    }

    if (itemId) {
      const nextMeta = getHeldItemMeta(itemId);
      if (!nextMeta || (run.bag.heldItems[nextMeta.id] ?? 0) <= 0) {
        return reply.code(400).send({ error: '背包中没有该携带道具' });
      }
      run.bag.heldItems[nextMeta.id] -= 1;
      if (run.bag.heldItems[nextMeta.id] <= 0) delete run.bag.heldItems[nextMeta.id];
      targetMon.item = nextMeta.showdownName;
    }

    store.saveRun(run);
    return { ok: true, run };
  }
);

app.post<{ Params: { profileId: string }; Body: UseTmRequest }>(
  '/api/runs/:profileId/use-tm',
  async (req, reply) => {
    const run = store.getActiveRun(req.params.profileId);
    if (!run || run.status !== 'ACTIVE') return reply.code(404).send({ error: 'No active run' });

    const { monUid, moveId, replaceSlotIndex } = req.body ?? {};
    const targetMon = run.party.find((m) => m.uid === monUid);
    if (!targetMon) return reply.code(404).send({ error: 'Party member not found' });

    run.bag.tms = run.bag.tms ?? {};
    if ((run.bag.tms[moveId] ?? 0) <= 0) {
      return reply.code(400).send({ error: '背包中没有该招式机' });
    }
    if (targetMon.moves.some((m) => m.id === moveId)) {
      return reply.code(400).send({ error: '该宝可梦已学会此招式' });
    }

    const ok = learnOrReplaceMove(targetMon, moveId, replaceSlotIndex ?? 0);
    if (!ok) return reply.code(400).send({ error: '无法学习该招式' });

    run.bag.tms[moveId] -= 1;
    if (run.bag.tms[moveId] <= 0) delete run.bag.tms[moveId];
    store.saveRun(run);
    return { ok: true, run };
  }
);

app.post<{ Params: { profileId: string }; Body: UseBagHealRequest }>(
  '/api/runs/:profileId/use-heal',
  async (req, reply) => {
    const run = store.getActiveRun(req.params.profileId);
    if (!run || run.status !== 'ACTIVE') return reply.code(404).send({ error: 'No active run' });

    const { monUid, itemId } = req.body ?? {};
    const targetMon = run.party.find((m) => m.uid === monUid);
    if (!targetMon) return reply.code(404).send({ error: 'Party member not found' });

    const count = run.bag.heals[itemId] ?? 0;
    if (count <= 0) return reply.code(400).send({ error: '背包中该恢复道具数量不足' });

    if (itemId === 'revive') {
      if (targetMon.currentHp > 0) return reply.code(400).send({ error: '该宝可梦未濒死' });
      targetMon.currentHp = Math.max(1, Math.floor(targetMon.maxHp / 2));
      targetMon.status = '';
    } else if (itemId === 'max-ether') {
      targetMon.moves = targetMon.moves.map((mv) => ({ ...mv, pp: mv.maxPp }));
    } else {
      if (targetMon.currentHp <= 0) return reply.code(400).send({ error: '濒死宝可梦请先使用活力碎片' });
      const amount =
        itemId === 'potion' ? 20 : itemId === 'super-potion' ? 60 : itemId === 'hyper-potion' ? 120 : targetMon.maxHp;
      targetMon.currentHp = Math.min(targetMon.maxHp, targetMon.currentHp + amount);
      if (itemId === 'full-restore') targetMon.status = '';
    }

    run.bag.heals[itemId] = count - 1;
    store.saveRun(run);
    return { ok: true, run };
  }
);

app.post<{ Params: { profileId: string }; Body: ReorderPartyRequest }>(
  '/api/runs/:profileId/reorder-party',
  async (req, reply) => {
    const run = store.getActiveRun(req.params.profileId);
    if (!run || run.status !== 'ACTIVE') return reply.code(404).send({ error: 'No active run' });

    const { fromIndex, toIndex } = req.body ?? {};
    if (
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= run.party.length ||
      toIndex >= run.party.length
    ) {
      return reply.code(400).send({ error: 'Invalid party indices' });
    }

    const temp = run.party[fromIndex];
    run.party[fromIndex] = run.party[toIndex];
    run.party[toIndex] = temp;
    store.saveRun(run);
    return { ok: true, run };
  }
);

app.post<{ Params: { profileId: string }; Body: EvolveMonRequest }>(
  '/api/runs/:profileId/evolve',
  async (req, reply) => {
    const run = store.getActiveRun(req.params.profileId);
    if (!run || run.status !== 'ACTIVE') {
      return reply.code(404).send({ error: 'No active run' });
    }
    if (run.activeCurses?.includes('curse_everstone')) {
      return reply.code(400).send({ error: '【不变之石诅咒】生效中，本局禁止进化！' });
    }
    const { monUid, targetSpeciesId, useEvoStone } = req.body ?? {};
    const targetMon = run.party.find((m) => m.uid === monUid);
    if (!targetMon) {
      return reply.code(404).send({ error: 'Party member not found' });
    }

    if (useEvoStone) {
      const stoneCount = run.bag.evoItems?.['evo-stone'] ?? 0;
      if (stoneCount <= 0) {
        return reply.code(400).send({ error: '背包中缺少进化石' });
      }
    }

    const evolved = evolveRogueMon(targetMon, targetSpeciesId, Boolean(useEvoStone));
    if (!evolved) {
      return reply.code(400).send({ error: '当前宝可梦尚未满足进化条件或目标形态无效' });
    }

    if (useEvoStone && run.bag.evoItems) {
      run.bag.evoItems['evo-stone'] = Math.max(0, (run.bag.evoItems['evo-stone'] ?? 1) - 1);
      if (run.bag.evoItems['evo-stone'] <= 0) delete run.bag.evoItems['evo-stone'];
    }

    store.saveRun(run);
    return { ok: true, run };
  }
);

app.post<{ Params: { profileId: string }; Body: LearnMoveRequest }>(
  '/api/runs/:profileId/learn-move',
  async (req, reply) => {
    const run = store.getActiveRun(req.params.profileId);
    if (!run || run.status !== 'ACTIVE') {
      return reply.code(404).send({ error: 'No active run' });
    }
    const { monUid, moveId, replaceSlotIndex } = req.body ?? {};
    const targetMon = run.party.find((m) => m.uid === monUid);
    if (!targetMon) {
      return reply.code(404).send({ error: 'Party member not found' });
    }

    const ok = learnOrReplaceMove(targetMon, moveId, replaceSlotIndex);
    if (!ok) {
      return reply.code(400).send({ error: '招式替换失败或招式无效' });
    }

    store.saveRun(run);
    return { ok: true, run };
  }
);

app.post<{ Params: { profileId: string }; Body: DaycarePhoneRequest }>(
  '/api/runs/:profileId/daycare-phone',
  async (req, reply) => {
    const profile = store.get(req.params.profileId);
    const run = store.getActiveRun(req.params.profileId);
    if (!profile || !run || run.status !== 'ACTIVE') {
      return reply.code(404).send({ error: 'No active run' });
    }
    const { nodeId, speciesId, replaceMonUid } = req.body ?? {};
    if (!speciesId || !(profile.safariSpeciesIds ?? []).includes(speciesId)) {
      return reply.code(400).send({ error: '仅可召唤原野区/电脑已收录的搭档' });
    }
    const usedNodes = run.daycarePhoneUsedNodes ?? [];
    if (usedNodes.includes(nodeId)) {
      return reply.code(400).send({ error: '本休息站已使用过培育屋电话' });
    }

    if (!hasHubUpgrade(profile.hubUpgrades, 'hub_daycare_phone')) {
      return reply.code(400).send({ error: '请先在城镇「培育屋」建造「培育屋无线电话」升级' });
    }
    const callCost = RESTSTOP_DAYCARE_PHONE_PRICE;
    if (run.money < callCost) {
      return reply.code(400).send({ error: `资金不足（培育屋无线电话需 ₽${callCost}）` });
    }

    const maxParty = getMaxPartySize(run.activeCurses);
    const savedSafari = profile.safariMons?.find((s) => s.speciesId === speciesId);
    const summoned = createRogueMon({
      speciesId,
      level: Math.max(8, run.levelCap - 2),
      shiny: Boolean(savedSafari?.shiny || profile.shinySafariSpeciesIds?.includes(speciesId)),
      rng: createEncounterRng(`${run.seed}-s${run.stage}-${nodeId}-phone-${speciesId}`),
    });
    if (savedSafari) {
      summoned.ivs = { ...savedSafari.ivs };
      summoned.nature = savedSafari.nature;
      summoned.ability = savedSafari.ability;
      summoned.pokeball = savedSafari.pokeball;
      const spDex = getDexSpeciesById(summoned.speciesId);
      if (spDex) {
        summoned.maxHp = calcMaxHp(spDex.baseStats.hp, summoned.ivs.hp, summoned.evs.hp, summoned.level);
        summoned.currentHp = summoned.maxHp;
      }
    }

    if (run.party.length < maxParty) {
      run.party.push(summoned);
    } else if (replaceMonUid) {
      const idx = run.party.findIndex((m) => m.uid === replaceMonUid);
      if (idx < 0) return reply.code(400).send({ error: '未找到要替换的队友' });
      run.party[idx] = summoned;
    } else {
      return reply.code(400).send({ error: '队伍已满，请先选择要替换的队友' });
    }

    run.money -= callCost;
    run.daycarePhoneUsedNodes = [...usedNodes, nodeId];
    store.saveRun(run);
    return { ok: true, run };
  }
);

app.post<{ Params: { profileId: string }; Body: RelearnMoveRequest }>(
  '/api/runs/:profileId/relearn-move',
  async (req, reply) => {
    const profile = store.get(req.params.profileId);
    const run = store.getActiveRun(req.params.profileId);
    if (!profile || !run || run.status !== 'ACTIVE') {
      return reply.code(404).send({ error: 'No active run' });
    }
    const { monUid, moveId, replaceSlotIndex } = req.body ?? {};
    const targetMon = run.party.find((m) => m.uid === monUid);
    if (!targetMon) return reply.code(404).send({ error: 'Party member not found' });

    if (!hasHubUpgrade(profile.hubUpgrades, 'hub_move_relearner')) {
      return reply.code(400).send({ error: '请先在城镇「城镇广场」建造「招式回忆师」升级' });
    }
    const cost = RESTSTOP_MOVE_RELEARNER_PRICE;
    if (run.money < cost) {
      return reply.code(400).send({ error: `资金不足（招式回忆需 ₽${cost}）` });
    }

    const slot = makeMoveSlot(moveId);
    if (!slot) return reply.code(400).send({ error: '招式无效' });
    if (targetMon.moves.some((m) => m.id === slot.id)) {
      return reply.code(400).send({ error: '该宝可梦已掌握此招式' });
    }

    if (targetMon.moves.length < 4) {
      targetMon.moves.push(slot);
    } else {
      const idx = Math.max(0, Math.min(3, Number(replaceSlotIndex) || 0));
      targetMon.moves[idx] = slot;
    }

    run.money -= cost;
    store.saveRun(run);
    return { ok: true, run };
  }
);

// Sandbox battle report is strictly local-only (never mutates real cloud profile or safari box)
app.post<{ Body: BattleReportRequest }>('/api/battles/report', async (req, reply) => {
  const { profileId } = req.body;
  const profile = store.get(profileId);
  if (!profile) {
    return reply.code(404).send({ error: 'Profile not found' });
  }
  return { ok: true, profile, awardedMoney: 0, sandboxOnly: true };
});

const shutdown = async () => {
  try {
    await app.close();
  } finally {
    store.close();
    process.exit(0);
  }
};
process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);

try {
  await app.listen({ port: PORT, host: HOST });
} catch (err) {
  app.log.error(err);
  store.close();
  process.exit(1);
}
