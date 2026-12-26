import type {
  BattleGimmickId,
  HubBagState,
  HubUpgradeId,
  PlayerProfile,
  PokeballId,
  RunBag,
  ShopItemDefinition,
  TownDistrictId,
} from '@rogue/shared';
import {
  LARGE_COIN_CASE_PRICE,
  SMALL_COIN_CASE_PRICE,
  hasHubUpgrade,
  isTownDistrictUnlocked,
} from './hubUpgrades.js';
import {
  BERRY_HELD_ITEMS,
  EVO_ITEMS_CATALOG,
  FORM_CHANGE_ITEMS_CATALOG,
  HELD_ITEMS_CATALOG,
  isPermanentRareHeldItem,
  MEGA_STONES_CATALOG,
  NATURE_MINTS_CATALOG,
  NON_BERRY_HELD_ITEMS,
  RARE_FORM_HELD_ITEMS_CATALOG,
  TERA_SHARDS_CATALOG,
  TM_CATALOG,
  TR_CANDIDATE_CATALOG,
  Z_CRYSTALS_CATALOG,
} from './items.js';

/**
 * Basic starting bag (GBA CONFIG_TOGGLE_BAG_WIPE == TRUE / fresh profile fallback):
 * 5× Poké Ball + 1× Potion (plus baseline keys initialized to 0 for safe UI rendering).
 */
export function createInitialRunBag(bagWipe = false): RunBag {
  return {
    balls: {
      'poke-ball': bagWipe ? 5 : 6,
      'great-ball': 0,
      'ultra-ball': 0,
      'master-ball': 0,
      'net-ball': 0,
      'dive-ball': 0,
      'nest-ball': 0,
      'repeat-ball': 0,
      'luxury-ball': 0,
      'heal-ball': 0,
      'quick-ball': 0,
      'dusk-ball': 0,
      'timer-ball': 0,
      'beast-ball': 0,
    },
    heals: {
      potion: bagWipe ? 1 : 2,
      'super-potion': 0,
      'hyper-potion': 0,
      'max-potion': 0,
      'full-restore': 0,
      'full-heal': 0,
      revive: 0,
      'max-revive': 0,
      ether: 0,
      'max-ether': 0,
      'max-elixir': 0,
      'pp-up': 0,
      'rare-candy': 0,
      'ability-capsule': 0,
      'ability-patch': 0,
      'x-attack': 0,
      'x-defense': 0,
      'x-sp-atk': 0,
      'x-speed': 0,
      'dire-hit': 0,
      'gimmick-charge': 0,
    },
    heldItems: {},
    tms: {},
    trs: {},
    evoItems: {},
  };
}

/**
 * Snapshots persistent Hub Bag into a fresh RunBag on run start (Decision #2).
 * Hub Bag itself is NEVER mutated or consumed — on run end, Hub Bag remains intact!
 */
export function createRunBagFromHubSnapshot(hubBag?: HubBagState, bagWipe = false): RunBag {
  const bag = createInitialRunBag(bagWipe);
  if (bagWipe || !hubBag) return bag;

  for (const [k, v] of Object.entries(hubBag.balls ?? {})) {
    const qty = Math.max(0, Math.floor(Number(v) || 0));
    if (qty > 0) {
      bag.balls[k as PokeballId] = Math.min(99, (bag.balls[k as PokeballId] ?? 0) + qty);
    }
  }
  for (const [k, v] of Object.entries(hubBag.heals ?? {})) {
    // pp-up is a Hub cultivation consumable; rare-candy & gimmick-charge (Rival-only drop) are forbidden from Hub Bag snapshots
    if (k === 'pp-up' || k === 'rare-candy' || k === 'gimmick-charge') continue;
    const qty = Math.max(0, Math.floor(Number(v) || 0));
    if (qty > 0) {
      bag.heals[k as keyof RunBag['heals']] = Math.min(99, (bag.heals[k as keyof RunBag['heals']] ?? 0) + qty);
    }
  }
  for (const [k, v] of Object.entries(hubBag.heldItems ?? {})) {
    const qty = Math.max(0, Math.floor(Number(v) || 0));
    if (qty > 0) {
      bag.heldItems![k] = isPermanentRareHeldItem(k)
        ? 1
        : Math.min(99, (bag.heldItems![k] ?? 0) + qty);
    }
  }
  for (const mvId of hubBag.tms ?? []) {
    if (mvId) bag.tms![mvId] = 1; // Permanent reusable TM
  }
  for (const [k, v] of Object.entries(hubBag.evoItems ?? {})) {
    const qty = Math.max(0, Math.floor(Number(v) || 0));
    if (qty > 0) {
      bag.evoItems![k] = Math.min(99, (bag.evoItems![k] ?? 0) + qty);
    }
  }
  return bag;
}

// ── Authentic GBA Poké Ball + Medicine + Battle Enhancer Master Catalog ──
export const RESTSTOP_SHOP_ITEMS: ShopItemDefinition[] = [
  {
    id: 'service_heal_all',
    category: 'service',
    itemKey: 'heal_all',
    nameZh: '宝可梦中心治疗',
    descZh: '免费恢复全队所有宝可梦 HP、PP 与异常状态，并补满疗伤水壶',
    price: 0,
  },
  // Poké Balls (GBA rogue_baked.c:1192-1381 & rogue_controller.c:8419-8431)
  { id: 'ball_poke', category: 'ball', itemKey: 'poke-ball', nameZh: '精灵球', descZh: '基础捕获 1×', price: 200 },
  { id: 'ball_great', category: 'ball', itemKey: 'great-ball', nameZh: '超级球', descZh: '捕获率 1.5×', price: 600 },
  { id: 'ball_net', category: 'ball', itemKey: 'net-ball', nameZh: '捕网球', descZh: '水/虫属性 3×，其余 1×', price: 1000 },
  { id: 'ball_dive', category: 'ball', itemKey: 'dive-ball', nameZh: '潜水球', descZh: '水属性遭遇 3.5×，其余 1×', price: 1000 },
  { id: 'ball_nest', category: 'ball', itemKey: 'nest-ball', nameZh: '巢穴球', descZh: '低等级野生宝可梦最高 3.9×', price: 1000 },
  { id: 'ball_repeat', category: 'ball', itemKey: 'repeat-ball', nameZh: '重复球', descZh: '图鉴已收录 3×，其余 1×', price: 1000 },
  { id: 'ball_luxury', category: 'ball', itemKey: 'luxury-ball', nameZh: '豪华球', descZh: '精致精灵球 · 捕获 1×', price: 1000 },
  { id: 'ball_heal', category: 'ball', itemKey: 'heal-ball', nameZh: '治愈球', descZh: '捕获后回满 HP 与异常 · 1×', price: 1000 },
  { id: 'ball_ultra', category: 'ball', itemKey: 'ultra-ball', nameZh: '高级球', descZh: '高性能捕获 2×', price: 1200 },
  { id: 'ball_quick', category: 'ball', itemKey: 'quick-ball', nameZh: '先机球', descZh: '第 1 回合 4×，游走兽无加成', price: 2500 },
  { id: 'ball_dusk', category: 'ball', itemKey: 'dusk-ball', nameZh: '黑暗球', descZh: '巢穴/洞窟/传说 3×，其余 1×', price: 2500 },
  { id: 'ball_timer', category: 'ball', itemKey: 'timer-ball', nameZh: '计时球', descZh: '随回合递增，最高 4×', price: 2500 },
  { id: 'ball_beast', category: 'ball', itemKey: 'beast-ball', nameZh: '究极球', descZh: '传说/异兽 3.5×，普通 0.5×', price: 2500 },
  { id: 'ball_master', category: 'ball', itemKey: 'master-ball', nameZh: '大师球', descZh: '必定收服任何野生/传说宝可梦', price: 50000, isRare: true },

  // General Medicine (GBA rogue_baked.c:1166-1322 & rogue_controller.c:8401-8412)
  { id: 'heal_potion', category: 'heal', itemKey: 'potion', nameZh: '伤药', descZh: '回复 20 点 HP', price: 300 },
  { id: 'heal_full_heal', category: 'heal', itemKey: 'full-heal', nameZh: '万灵药', descZh: '解除任意异常状态', price: 600 },
  { id: 'heal_super', category: 'heal', itemKey: 'super-potion', nameZh: '好伤药', descZh: '回复 50 点 HP', price: 700 },
  { id: 'heal_hyper', category: 'heal', itemKey: 'hyper-potion', nameZh: '厉害伤药', descZh: '回复 120 点 HP', price: 1200 },
  { id: 'heal_ether', category: 'heal', itemKey: 'ether', nameZh: 'PP 单项小补剂', descZh: '回复指定招式 10 点 PP', price: 1200 },
  { id: 'heal_revive', category: 'heal', itemKey: 'revive', nameZh: '活力碎片', descZh: '令濒死宝可梦复活并恢复 50% HP', price: 2000 },
  { id: 'heal_max_ether', category: 'heal', itemKey: 'max-ether', nameZh: 'PP 单项全补剂', descZh: '完全回复指定招式的 PP', price: 2000 },
  { id: 'heal_pp_up', category: 'heal', itemKey: 'pp-up', nameZh: 'PP 提升剂', descZh: '永久提升指定招式最大 PP 20%，上限 +60%', price: 2000 },
  { id: 'heal_max_potion', category: 'heal', itemKey: 'max-potion', nameZh: '全满药', descZh: '回复全部 HP', price: 2500 },
  { id: 'heal_full', category: 'heal', itemKey: 'full-restore', nameZh: '全复药', descZh: '回复全部 HP 并解除异常状态', price: 3000 },
  { id: 'heal_max_revive', category: 'heal', itemKey: 'max-revive', nameZh: '活力块', descZh: '令濒死宝可梦复活并恢复全部 HP', price: 4000 },
  { id: 'heal_max_elixir', category: 'heal', itemKey: 'max-elixir', nameZh: 'PP 多项全补剂', descZh: '完全回复该宝可梦全部招式的 PP', price: 4500 },

  // Battle Enhancers (X-Items + In-Run Ability Capsule / Patch — GBA ROGUE_SHOP_BATTLE_ENHANCERS)
  { id: 'enh_x_attack', category: 'heal', itemKey: 'x-attack', nameZh: '力量强化', descZh: '战斗中令出场宝可梦攻击提升 2 级', price: 1500 },
  { id: 'enh_x_defense', category: 'heal', itemKey: 'x-defense', nameZh: '防御强化', descZh: '战斗中令出场宝可梦防御提升 2 级', price: 1500 },
  { id: 'enh_x_sp_atk', category: 'heal', itemKey: 'x-sp-atk', nameZh: '特攻强化', descZh: '战斗中令出场宝可梦特攻提升 2 级', price: 1500 },
  { id: 'enh_x_speed', category: 'heal', itemKey: 'x-speed', nameZh: '速度强化', descZh: '战斗中令出场宝可梦速度提升 2 级', price: 1500 },
  { id: 'enh_dire_hit', category: 'heal', itemKey: 'dire-hit', nameZh: '要害攻击', descZh: '战斗中令出场宝可梦要害等级 +2', price: 1500 },
  { id: 'enh_ability_capsule', category: 'heal', itemKey: 'ability-capsule', nameZh: '特性胶囊', descZh: '切换宝可梦的第 1 / 第 2 普通特性', price: 6000 },
  { id: 'enh_ability_patch', category: 'heal', itemKey: 'ability-patch', nameZh: '特性膏药', descZh: '切换宝可梦为隐藏特性', price: 7000 },
];

export const BATTLE_ENHANCER_KEYS = new Set([
  'x-attack', 'x-defense', 'x-sp-atk', 'x-speed', 'dire-hit', 'ability-capsule', 'ability-patch',
]);

function deterministicShuffle<T>(arr: readonly T[], seed: string): T[] {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    h = (Math.imul(h ^ (h >>> 15), 0x85ebca6b) + 0x9e3779b9) >>> 0;
    const j = h % (i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export interface ReststopGimmickShopContext {
  enabledGimmicks?: BattleGimmickId[];
  partySpeciesIds?: string[];
  partyMoveTypes?: string[];
  partyNeededEvoItems?: string[]; // Exact GBA evo items usable by current party
  runTrPool?: string[]; // Per-run 50-move TR pool
  ownedTmIds?: string[]; // Already-owned reusable TMs (marked soldOut in stable 3-slot shelf)
  ownedHeldItemKeys?: string[]; // Already-owned held items (deprioritized on Mega/Z shelves)
  soldOutItemIds?: string[]; // Already-purchased limited items in this reststop node
  releaseOnFaint?: boolean; // GBA hides Revive / Max Revive when releaseOnFaint is ON
  shelfUnlocks?: Partial<Record<string, boolean>>; // Deprecated; in-run shelves are purely stage-driven!
  healDiscountMult?: number; // Lillie Option A passive: 0.75 on Nurse heal & medicine
  firstTmOrGimmickDiscountMult?: number; // Leon Option A passive: 0.70 on first TM/TR/gimmick item per run
  ballDiscountMult?: number; // Marnie Option A passive: 0.85 on Poké Balls
  rareDiscountMult?: number; // Diantha Option A passive: 0.85 on Rare/Gimmick items
  extraHeldSlots?: number; // Diantha Option A passive: +1 held item slot in Reststop
}

export function isLeonDiscountEligibleItem(item: ShopItemDefinition): boolean {
  return (
    item.category === 'tm' ||
    item.category === 'tr' ||
    item.category === 'gimmick_item' ||
    Boolean(item.meta?.gimmickKind)
  );
}

/**
 * Authentic GBA In-Run Reststop Shop Generator (Decision #2: purely stage-driven, zero Hub Mart locks!)
 * Mirrors GBA Rogue_OpenMartQuery (src/rogue_controller.c:8381-8688) & 4 Reststop Subrooms:
 * - SHOP: Poké Balls + General Medicine + Reusable TMs + Dynamic TRs (NO Nurse, NO Held Items)
 * - BATTLE: Held Items + Battle Enhancers (Evo items, X-items, Ability Capsule/Patch, Form items) + Rare Shop (Mega/Primal/Z/Tera/Max Mushrooms/Legend items)
 * - DAYCARE: Nurse Heal (refills Flask) + Berry Merchant + Mints + Daycare Services (Level-cap/Phone/Courier)
 * - FULL: All combined + Nurse Heal
 */
export function buildReststopShopItems(
  subType: string | undefined,
  seed: string,
  priceMult: number,
  stage = 0,
  _hasMartUpgrade = false,
  rareShopEnabled = false,
  gimmickCtx?: ReststopGimmickShopContext
): ShopItemDefinition[] {
  const scalePrice = (p: number) => (p === 0 ? 0 : Math.max(10, Math.round(p * priceMult)));
  const mode = subType || 'SHOP';
  const healCenter = RESTSTOP_SHOP_ITEMS[0];
  const ownedTms = new Set(gimmickCtx?.ownedTmIds ?? []);
  const releaseOnFaint = Boolean(gimmickCtx?.releaseOnFaint);

  // 1. Authentic GBA Poké Ball Stage Curve (rogue_controller.c:8419-8431):
  // Stage 0: <=200 (Poké); Stage 1: <=600 (Great); Stage 2: <=1000 (Net/Dive/Nest/Repeat/Luxury/Heal);
  // Stage 3..10: <=2000 (Ultra); Stage 11+: <=65000 (Quick/Dusk/Timer/Beast/Master)
  const maxBallPrice =
    stage <= 0 ? 200 : stage === 1 ? 600 : stage === 2 ? 1000 : stage < 11 ? 2000 : 65000;
  const coreBalls = RESTSTOP_SHOP_ITEMS.filter(
    (i) => i.category === 'ball' && i.price <= maxBallPrice
  );

  // 2. Authentic GBA General Medicine Stage Curve (rogue_controller.c:8401-8412):
  // maxPriceRange = 300 + stage * 400; Revive force-included when !releaseOnFaint
  const maxHealPrice = 300 + stage * 400;
  const coreHeals = RESTSTOP_SHOP_ITEMS.filter((i) => {
    if (i.category !== 'heal' || BATTLE_ENHANCER_KEYS.has(i.itemKey)) return false;
    if (releaseOnFaint && (i.itemKey === 'revive' || i.itemKey === 'max-revive')) return false;
    if (i.itemKey === 'revive' && !releaseOnFaint) return true; // GBA force-includes Revive
    return i.price <= maxHealPrice || i.id === 'heal_potion';
  });

  // 3. Battle Enhancers (X-Items + Ability Capsule/Patch + Specific Evo Items + Form Changers)
  const battleEnhancers: ShopItemDefinition[] = RESTSTOP_SHOP_ITEMS.filter(
    (i) => BATTLE_ENHANCER_KEYS.has(i.itemKey) && (i.price <= 2000 || stage >= 3)
  ).map((i) => ({ ...i, price: scalePrice(i.price) }));

  // Party-aware + stage-shuffled individual GBA Evolution Items (¥2,100 uniform, no Stage 2 lock!)
  // Shuffle invariant catalog FIRST so party changes never scramble unrelated fallback slots
  const partyNeededEvo = Array.from(new Set(gimmickCtx?.partyNeededEvoItems ?? []));
  const shuffledAllEvos = deterministicShuffle(EVO_ITEMS_CATALOG, `${seed}-evo`);
  const prioritizedEvos = [
    ...partyNeededEvo.map((id) => EVO_ITEMS_CATALOG.find((e) => e.id === id)).filter((x): x is NonNullable<typeof x> => Boolean(x)),
    ...shuffledAllEvos.filter((e) => !partyNeededEvo.includes(e.id)),
  ].slice(0, Math.max(3, partyNeededEvo.length + 1));

  const evoItemsShelf: ShopItemDefinition[] = prioritizedEvos.map((ev) => ({
    id: `evo_${ev.id}`,
    category: 'evo_item',
    itemKey: ev.id,
    nameZh: ev.nameZh,
    descZh: ev.descZh,
    price: scalePrice(ev.price),
  }));

  // Direct Form-Change items (Rotom Catalog, Gracidea, Reveal Glass, Prison Bottle, Meteorite, Oricorio Nectar)
  const partySpeciesSet = new Set(
    (gimmickCtx?.partySpeciesIds ?? []).map((s) => s.toLowerCase().replace(/[^a-z0-9]/g, ''))
  );
  const matchingFormItems: ShopItemDefinition[] = FORM_CHANGE_ITEMS_CATALOG.filter((fi) =>
    fi.baseSpeciesIds.some((sp) => partySpeciesSet.has(sp))
  ).map((fi) => ({
    id: `form_${fi.id}`,
    category: 'form_item',
    itemKey: fi.id,
    nameZh: fi.nameZh,
    descZh: fi.descZh,
    price: scalePrice(fi.price),
    meta: { gimmickKind: 'form_change' },
  }));

  // 4. Held Items (Non-berry pool, GBA difficulty scaling: 10+5*stage% pool inclusion, tiered smoothly)
  const maxHeldTier: 1 | 2 | 3 = stage <= 2 ? 1 : stage <= 4 ? 2 : 3;
  const partySpeciesHeld = NON_BERRY_HELD_ITEMS.filter(
    (it) => it.speciesIds && it.speciesIds.some((sp) => partySpeciesSet.has(sp))
  );
  const generalHeldPool = NON_BERRY_HELD_ITEMS.filter(
    (it) => !it.speciesIds && it.tier <= maxHeldTier
  );
  const heldSlotCount = 6 + Math.max(0, Math.floor(gimmickCtx?.extraHeldSlots ?? 0));
  const heldPicks = [
    ...partySpeciesHeld,
    ...deterministicShuffle(generalHeldPool, `${seed}-held`),
  ].slice(0, heldSlotCount).map<ShopItemDefinition>((it) => ({
    id: `held_${it.id}`,
    category: 'held_item',
    itemKey: it.id,
    nameZh: it.nameZh,
    descZh: it.descZh,
    price: scalePrice(it.price),
    ...(it.usageMode ? { meta: { usageMode: it.usageMode } } : {}),
  }));

  // 5. Berry Merchant (GBA ROGUE_SHOP_BERRIES in DAYCARE & FULL Reststops)
  const berryPicks = deterministicShuffle(BERRY_HELD_ITEMS, `${seed}-berry`)
    .slice(0, 5)
    .map<ShopItemDefinition>((it) => ({
      id: `held_${it.id}`,
      category: 'held_item',
      itemKey: it.id,
      nameZh: it.nameZh,
      descZh: it.descZh,
      price: scalePrice(it.price),
      meta: { usageMode: 'consumable' },
    }));

  // 6. Reusable TMs (4× price, permanent) + Dynamic Single-Use TRs (1× price, from run's 50-TR pool)
  // Appears in SHOP & FULL Reststops (exact GBA Rogue_Encounter_Shops!)
  // Shuffle invariant stage-tier pool FIRST so buying 1 TM never scrambles the remaining 2 displayed TMs!
  const maxTmTier: 1 | 2 | 3 = stage <= 2 ? 1 : stage <= 4 ? 2 : 3;
  const invariantTmPool = TM_CATALOG.filter((tm) => tm.tier <= maxTmTier);
  const tmPicks = deterministicShuffle(invariantTmPool, `${seed}-tm`)
    .slice(0, 3)
    .map<ShopItemDefinition>((tm) => ({
      id: `tm_${tm.moveId}`,
      category: 'tm',
      itemKey: tm.moveId,
      nameZh: tm.nameZh,
      descZh: `${tm.descZh.replace(/（永久复用）$/, '')}（本局复用）`,
      price: scalePrice(tm.price),
      soldOut: ownedTms.has(tm.moveId),
      meta: { moveType: tm.type, movePower: tm.power, reusable: true },
    }));

  const runTrSet = gimmickCtx?.runTrPool && gimmickCtx.runTrPool.length > 0 ? new Set(gimmickCtx.runTrPool) : null;
  const trSource = runTrSet
    ? TR_CANDIDATE_CATALOG.filter((tr) => runTrSet.has(tr.moveId) && tr.tier <= maxTmTier)
    : TR_CANDIDATE_CATALOG.filter((tr) => tr.tier <= maxTmTier);
  const trPicks = deterministicShuffle(trSource, `${seed}-tr`)
    .slice(0, 4)
    .map<ShopItemDefinition>((tr) => ({
      id: `tr_${tr.moveId}`,
      category: 'tr',
      itemKey: tr.moveId,
      nameZh: tr.nameZh,
      descZh: tr.descZh.replace(/^单次\s*TR[：:]\s*/, ''),
      price: scalePrice(tr.price),
      meta: { moveType: tr.type, movePower: tr.power, reusable: false },
    }));

  // 7. Daycare Mints & Services (DAYCARE & FULL)
  // Pick 2 popular competitive mints + 2 from the remaining 13 specialty mints (Trick Room / Mixed / Serious),
  // so all 21 official mints rotate into shops without drowning shelves in niche rolls.
  const popularMints = deterministicShuffle(
    NATURE_MINTS_CATALOG.filter((m) => m.popular),
    `${seed}-mint-pop`
  ).slice(0, 2);
  const specialtyMints = deterministicShuffle(
    NATURE_MINTS_CATALOG.filter((m) => !m.popular),
    `${seed}-mint-spec`
  ).slice(0, 2);
  const mintPicks = deterministicShuffle([...popularMints, ...specialtyMints], `${seed}-mint`)
    .map<ShopItemDefinition>((mt) => ({
      id: `daycare_mint_${mt.nature.toLowerCase()}`,
      category: 'daycare',
      itemKey: mt.nature,
      nameZh: mt.nameZh,
      descZh: mt.descZh,
      price: scalePrice(mt.price),
      meta: { natureName: mt.nature, daycareAction: 'mint' },
    }));

  // 8. Rare Shop (POCKET_STONES — BATTLE & FULL Reststops)
  // Includes: non-gimmick Legend/Form items whenever party matches (Soul Dew, Rusted Sword/Shield, Plates, Drives, Memories, Masks, Creation Orbs)
  // + Gimmick catalysts when Frontier pedestals are active (Mega Stones + Primal Orbs, Type + Species Z-Crystals, 19 Tera Shards incl. Stellar, Max Mushrooms!)
  const rareShelf: ShopItemDefinition[] = [];
  const enabledGimmicks = gimmickCtx?.enabledGimmicks ?? [];
  const partyMoveTypes = Array.from(new Set(gimmickCtx?.partyMoveTypes ?? []));

  if (mode === 'BATTLE' || mode === 'FULL') {
    // Non-gimmick Legend/Form Held Items (always appear for matching party species without requiring Frontier!)
    // Deterministically shuffled so all 17 Arceus Plates, 17 Silvally Memories & 4 Genesect Drives rotate cleanly!
    const expandedPartyGroups = new Set<string>(partySpeciesSet);
    for (const sp of partySpeciesSet) {
      if (sp.startsWith('arceus')) expandedPartyGroups.add('arceus');
      if (sp.startsWith('silvally')) expandedPartyGroups.add('silvally');
      if (sp.startsWith('genesect')) expandedPartyGroups.add('genesect');
    }
    const matchingLegendItems = deterministicShuffle(
      RARE_FORM_HELD_ITEMS_CATALOG.filter((rf) => rf.speciesIds.some((sp) => expandedPartyGroups.has(sp))),
      `${seed}-legend-rare`
    ).slice(0, 4);
    for (const rf of matchingLegendItems) {
      rareShelf.push({
        id: `held_${rf.id}`,
        category: 'held_item',
        itemKey: rf.id,
        nameZh: rf.nameZh,
        descZh: rf.descZh,
        price: scalePrice(rf.price),
        isRare: true,
      });
    }

    const ownedHeldSet = new Set((gimmickCtx?.ownedHeldItemKeys ?? []).map((k) => k.toLowerCase()));
    const isOwnedHeld = (id: string) => ownedHeldSet.has(id.toLowerCase());

    if (rareShopEnabled && enabledGimmicks.includes('mega')) {
      const partyMatching = deterministicShuffle(
        MEGA_STONES_CATALOG.filter((ms) => ms.lineageIds.some((lid) => partySpeciesSet.has(lid))),
        `${seed}-mega-match`
      );
      const others = deterministicShuffle(
        MEGA_STONES_CATALOG.filter((ms) => !ms.lineageIds.some((lid) => partySpeciesSet.has(lid))),
        `${seed}-mega`
      );
      const megaPicks = [
        ...partyMatching.filter((ms) => !isOwnedHeld(ms.id)),
        ...others.filter((ms) => !isOwnedHeld(ms.id)),
        ...partyMatching.filter((ms) => isOwnedHeld(ms.id)),
        ...others.filter((ms) => isOwnedHeld(ms.id)),
      ].slice(0, 2);
      for (const ms of megaPicks) {
        rareShelf.push({
          id: `held_${ms.id}`,
          category: 'held_item',
          itemKey: ms.id,
          nameZh: ms.nameZh,
          descZh: ms.descZh,
          price: scalePrice(ms.price),
          isRare: true,
          meta: { gimmickKind: 'mega_stone' },
        });
      }
    }

    if (rareShopEnabled && enabledGimmicks.includes('zmove')) {
      const speciesMatchingZ = deterministicShuffle(
        Z_CRYSTALS_CATALOG.filter((zc) => zc.speciesIds && zc.speciesIds.some((sp) => partySpeciesSet.has(sp))),
        `${seed}-z-match`
      );
      const typeMatchingZ = deterministicShuffle(
        Z_CRYSTALS_CATALOG.filter(
          (zc) => !zc.speciesIds && partyMoveTypes.some((t) => t.toLowerCase() === zc.type.toLowerCase())
        ),
        `${seed}-zm`
      );
      const speciesZSet = new Set(speciesMatchingZ.map((z) => z.id));
      const typeZSet = new Set(typeMatchingZ.map((z) => z.id));
      const othersZ = deterministicShuffle(
        Z_CRYSTALS_CATALOG.filter((zc) => !speciesZSet.has(zc.id) && !typeZSet.has(zc.id)),
        `${seed}-zmove`
      );
      const zPicks = [
        ...speciesMatchingZ.filter((z) => !isOwnedHeld(z.id)),
        ...typeMatchingZ.filter((z) => !isOwnedHeld(z.id)),
        ...othersZ.filter((z) => !isOwnedHeld(z.id)),
        ...speciesMatchingZ.filter((z) => isOwnedHeld(z.id)),
        ...typeMatchingZ.filter((z) => isOwnedHeld(z.id)),
        ...othersZ.filter((z) => isOwnedHeld(z.id)),
      ].slice(0, 2);
      for (const zc of zPicks) {
        rareShelf.push({
          id: `held_${zc.id}`,
          category: 'held_item',
          itemKey: zc.id,
          nameZh: zc.nameZh,
          descZh: zc.descZh,
          price: scalePrice(zc.price),
          isRare: true,
          meta: { gimmickKind: 'z_crystal' },
        });
      }
    }

    if (rareShopEnabled && enabledGimmicks.includes('tera')) {
      const shardPicks = deterministicShuffle(TERA_SHARDS_CATALOG, `${seed}-tera`).slice(0, 2);
      for (const sh of shardPicks) {
        rareShelf.push({
          id: `gimmick_${sh.id}`,
          category: 'gimmick_item',
          itemKey: sh.id,
          nameZh: sh.nameZh,
          descZh: sh.descZh,
          price: scalePrice(sh.price),
          isRare: true,
          meta: { gimmickKind: 'tera_shard', teraType: sh.type },
        });
      }
    }

    if (rareShopEnabled && enabledGimmicks.includes('dynamax')) {
      rareShelf.push({
        id: 'gimmick_max_mushrooms',
        category: 'gimmick_item',
        itemKey: 'max_mushrooms',
        nameZh: '极巨菇',
        descZh: '赋予可超极巨化宝可梦超极巨化因子',
        price: scalePrice(8000),
        isRare: true,
        meta: { gimmickKind: 'max_mushrooms' },
      });
    }
  }

  const baseMapped = (list: ShopItemDefinition[]) => list.map((item) => ({ ...item, price: scalePrice(item.price) }));

  const soldOutSet = new Set(gimmickCtx?.soldOutItemIds ?? []);

  const applyCardDiscounts = (items: ShopItemDefinition[]): ShopItemDefinition[] => {
    const healMult = gimmickCtx?.healDiscountMult ?? 1.0;
    const leonMult = gimmickCtx?.firstTmOrGimmickDiscountMult ?? 1.0;
    const ballMult = gimmickCtx?.ballDiscountMult ?? 1.0;
    const rareMult = gimmickCtx?.rareDiscountMult ?? 1.0;
    return items.map((item) => {
      const isSoldOut = Boolean(item.soldOut || soldOutSet.has(item.id));
      if (item.price <= 0) return isSoldOut ? { ...item, soldOut: true } : item;
      let mult = 1.0;
      const badges: string[] = [];
      if (healMult !== 1.0 && item.category === 'heal' && !BATTLE_ENHANCER_KEYS.has(item.itemKey)) {
        mult *= healMult;
        badges.push('莉莉艾75折');
      }
      if (ballMult !== 1.0 && item.category === 'ball') {
        mult *= ballMult;
        badges.push('玛俐85折');
      }
      if (rareMult !== 1.0 && (item.isRare || item.category === 'gimmick_item' || Boolean(item.meta?.gimmickKind))) {
        mult *= rareMult;
        badges.push('卡露妮85折');
      }
      if (leonMult !== 1.0 && isLeonDiscountEligibleItem(item)) {
        mult *= leonMult;
        badges.push('丹帝首单7折');
      }
      if (mult === 1.0) return isSoldOut ? { ...item, soldOut: true } : item;
      const discountedPrice = Math.max(10, Math.round(item.price * mult));
      return {
        ...item,
        ...(discountedPrice < item.price ? { basePrice: item.price, discountBadgeZh: badges.join('·') } : {}),
        price: discountedPrice,
        ...(isSoldOut ? { soldOut: true } : {}),
      };
    });
  };

  // Authentic GBA Reststop Subroom Layouts:
  // 1. BATTLE (Rogue_Encounter_Tutors): Rare Shop + Held Items + Battle Enhancers + Evo/Form Items (NO Nurse, NO Balls, NO TMs)
  if (mode === 'BATTLE') {
    return applyCardDiscounts([
      ...rareShelf,
      ...matchingFormItems,
      ...evoItemsShelf,
      ...heldPicks,
      ...battleEnhancers,
    ]);
  }

  // 2. DAYCARE (Rogue_Encounter_DayCare): Nurse Heal + Berry Merchant + Mints (NO Balls/Heals/TMs/Held)
  if (mode === 'DAYCARE') {
    return applyCardDiscounts([
      healCenter,
      ...berryPicks,
      ...mintPicks,
    ]);
  }

  // 3. FULL (Rogue_Encounter_RestStop): Nurse Heal + ALL Stalls Combined
  if (mode === 'FULL') {
    return applyCardDiscounts([
      healCenter,
      ...rareShelf,
      ...matchingFormItems,
      ...baseMapped(coreBalls),
      ...baseMapped(coreHeals),
      ...tmPicks,
      ...trPicks,
      ...heldPicks,
      ...evoItemsShelf,
      ...battleEnhancers,
      ...berryPicks.slice(0, 3),
      ...mintPicks.slice(0, 3),
    ]);
  }

  // 4. Default SHOP (Rogue_Encounter_Shops): Poké Balls + General Medicine + Reusable TMs + Dynamic TRs
  return applyCardDiscounts([
    ...baseMapped(coreBalls),
    ...baseMapped(coreHeals),
    ...tmPicks,
    ...trPicks,
  ]);
}

// ── Authentic GBA Hub Mart Catalog (Decision #2: Buy permanent carry-in items into profile.hubBag!) ──
export interface HubMartEntry {
  id: string;
  section: 'general' | 'balls' | 'tms' | 'enhancers' | 'held' | 'rare_mastery' | 'bank';
  category: 'ball' | 'heal' | 'held_item' | 'tm' | 'evo_item' | 'coin_case';
  itemKey: string;
  nameZh: string;
  descZh: string;
  price: number;
  ownedQty: number;
  maxOwned?: number;
  reusable?: boolean;
  questUnlocked?: boolean;
  moveType?: string;
  movePower?: number;
}

/**
 * Checks whether a profile already owns a one-time permanent rare held item
 * (either stored in Hub Bag or equipped on any PC Box partner for backward compatibility).
 */
export function hasOwnedPermanentRareHeldItem(
  profile: Pick<PlayerProfile, 'hubBag' | 'safariMons'>,
  itemId: string
): boolean {
  const key = itemId.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!key || !isPermanentRareHeldItem(key)) return false;
  if ((profile.hubBag?.heldItems?.[key] ?? 0) > 0) return true;
  for (const mon of profile.safariMons ?? []) {
    if (!mon.item) continue;
    const norm = mon.item.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (norm === key) return true;
  }
  return false;
}

export function buildHubMartCatalog(profile: PlayerProfile): HubMartEntry[] {
  const districts = profile.townDistricts as TownDistrictId[] | undefined;
  const upgrades = profile.hubUpgrades as HubUpgradeId[] | undefined;
  const hubBag = profile.hubBag;
  const unlockedShop = new Set(profile.unlockedShopItems ?? []);
  const martsBuilt = isTownDistrictUnlocked(districts, upgrades, 'marts');
  const discount = hasHubUpgrade(upgrades, 'hub_marts_stock') ? 0.9 : martsBuilt ? 0.95 : 1.0;
  const priceOf = (p: number) => Math.max(10, Math.round(p * discount));

  const entries: HubMartEntry[] = [];

  if (martsBuilt) {
    // 1. General Medicine Mart (hub_marts_stock unlocks full stock > ¥1200 + Full Heal)
    const fullGeneral = hasHubUpgrade(upgrades, 'hub_marts_stock');
    for (const item of RESTSTOP_SHOP_ITEMS) {
      if (item.category !== 'heal' || BATTLE_ENHANCER_KEYS.has(item.itemKey)) continue;
      if (!fullGeneral && (item.price > 1200 || item.itemKey === 'full-heal')) continue;
      entries.push({
        id: `hub_${item.id}`,
        section: 'general',
        category: 'heal',
        itemKey: item.itemKey,
        nameZh: item.nameZh,
        descZh: item.descZh,
        price: priceOf(item.price),
        ownedQty: hubBag?.heals?.[item.itemKey as keyof HubBagState['heals']] ?? 0,
      });
    }

    // 2. Poké Balls Mart (town_marts_pokeballs -> Great/Ultra/Classic; _plus -> Quick/Dusk/Timer/Beast + Hall-of-Fame Master Ball)
    const ballsLv1 = hasHubUpgrade(upgrades, 'town_marts_pokeballs') || hasHubUpgrade(upgrades, 'town_marts_pokeballs_plus');
    const ballsLv2 = hasHubUpgrade(upgrades, 'town_marts_pokeballs_plus');
    const hofCleared = (profile.hallOfFameCount ?? 0) >= 1;
    for (const item of RESTSTOP_SHOP_ITEMS) {
      if (item.category !== 'ball') continue;
      if (item.itemKey === 'master-ball') {
        if (!ballsLv2 || (!unlockedShop.has('master-ball') && !hofCleared)) continue;
      } else if (item.price >= 2500) {
        if (!ballsLv2) continue;
      } else if (item.price > 200) {
        if (!ballsLv1) continue;
      }
      entries.push({
        id: `hub_${item.id}`,
        section: 'balls',
        category: 'ball',
        itemKey: item.itemKey,
        nameZh: item.nameZh,
        descZh: item.descZh,
        price: priceOf(item.price),
        ownedQty: hubBag?.balls?.[item.itemKey as PokeballId] ?? 0,
        questUnlocked: item.itemKey === 'master-ball',
      });
    }

    // 3. Permanent Reusable TM Mart (2× Hub price like GBA, one-time buy -> usable every run!)
    const tmsLv1 = hasHubUpgrade(upgrades, 'town_marts_tms') || hasHubUpgrade(upgrades, 'town_marts_tms_plus');
    const tmsLv2 = hasHubUpgrade(upgrades, 'town_marts_tms_plus');
    if (tmsLv1) {
      const ownedSet = new Set(hubBag?.tms ?? []);
      for (const tm of TM_CATALOG) {
        if (!tmsLv2 && tm.tier >= 3) continue;
        entries.push({
          id: `hub_tm_${tm.moveId}`,
          section: 'tms',
          category: 'tm',
          itemKey: tm.moveId,
          nameZh: tm.nameZh,
          descZh: tm.descZh.replace(/（永久复用）$/, ''),
          price: ownedSet.has(tm.moveId) ? 0 : priceOf(tm.price * 2),
          ownedQty: ownedSet.has(tm.moveId) ? 1 : 0,
          reusable: true,
          moveType: tm.type,
          movePower: tm.power,
        });
      }
    }

    // 4. Battle Enhancers & Evolution Stones Mart (town_marts_enhancers)
    if (hasHubUpgrade(upgrades, 'town_marts_enhancers') || hasHubUpgrade(upgrades, 'town_marts_held')) {
      for (const ev of EVO_ITEMS_CATALOG) {
        entries.push({
          id: `hub_evo_${ev.id}`,
          section: 'enhancers',
          category: 'evo_item',
          itemKey: ev.id,
          nameZh: ev.nameZh,
          descZh: ev.descZh,
          price: priceOf(ev.price),
          ownedQty: hubBag?.evoItems?.[ev.id] ?? 0,
        });
      }
      for (const item of RESTSTOP_SHOP_ITEMS) {
        if (!BATTLE_ENHANCER_KEYS.has(item.itemKey)) continue;
        // F18 Option A: Permanent Hub Bag Ability Capsule / Patch priced at 2× base (matching permanent TMs/Held Items)
        const baseHubPrice =
          item.itemKey === 'ability-capsule' || item.itemKey === 'ability-patch'
            ? item.price * 2
            : item.price;
        entries.push({
          id: `hub_${item.id}`,
          section: 'enhancers',
          category: 'heal',
          itemKey: item.itemKey,
          nameZh: item.nameZh,
          descZh: item.descZh,
          price: priceOf(baseHubPrice),
          ownedQty: hubBag?.heals?.[item.itemKey as keyof HubBagState['heals']] ?? 0,
        });
      }
    }

    // 5. Held Items & Berries Mart (town_marts_held — 2× Hub price, equippable on Hub Partners!)
    if (hasHubUpgrade(upgrades, 'town_marts_held')) {
      const CORE_HUB_BERRIES = new Set([
        'chestoberry',
        'leppaberry',
        'sitrusberry',
        'lumberry',
        'liechiberry',
        'petayaberry',
        'salacberry',
        'starfberry',
      ]);
      const resistBerriesUnlocked = fullGeneral || hofCleared;
      for (const it of HELD_ITEMS_CATALOG) {
        // Core 8 berries unlock with town_marts_held; 18 Type-Resist berries unlock with hub_marts_stock or first Hall of Fame clear
        if (it.role === 'berry' && !CORE_HUB_BERRIES.has(it.id) && !resistBerriesUnlocked && !unlockedShop.has(it.id)) {
          continue;
        }
        entries.push({
          id: `hub_held_${it.id}`,
          section: 'held',
          category: 'held_item',
          itemKey: it.id,
          nameZh: it.nameZh,
          descZh: it.descZh,
          price: priceOf(it.price * 2),
          ownedQty: hubBag?.heldItems?.[it.id] ?? 0,
          questUnlocked: unlockedShop.has(it.id),
        });
      }
    }

    // 6. Quest & Mastery Unlocked Rare Items (Mega Stones, Primal Orbs, Z-Crystals, Legend/Form Held Items!)
    // Equipment items are buy-once permanent unlocks (reusable across all PC partners); consumables (Tera Shards, Max Mushrooms) stay multi-buy.
    if (hasHubUpgrade(upgrades, 'town_marts_held') && unlockedShop.size > 0) {
      for (const ms of MEGA_STONES_CATALOG) {
        if (!unlockedShop.has(ms.id)) continue;
        entries.push({
          id: `hub_rare_${ms.id}`,
          section: 'rare_mastery',
          category: 'held_item',
          itemKey: ms.id,
          nameZh: ms.nameZh,
          descZh: ms.descZh,
          price: priceOf(ms.price * 2),
          ownedQty: hasOwnedPermanentRareHeldItem(profile, ms.id) ? 1 : 0,
          maxOwned: 1,
          reusable: true,
          questUnlocked: true,
        });
      }
      for (const zc of Z_CRYSTALS_CATALOG) {
        if (!unlockedShop.has(zc.id)) continue;
        entries.push({
          id: `hub_rare_${zc.id}`,
          section: 'rare_mastery',
          category: 'held_item',
          itemKey: zc.id,
          nameZh: zc.nameZh,
          descZh: zc.descZh,
          price: priceOf(zc.price * 2),
          ownedQty: hasOwnedPermanentRareHeldItem(profile, zc.id) ? 1 : 0,
          maxOwned: 1,
          reusable: true,
          questUnlocked: true,
        });
      }
      for (const rf of RARE_FORM_HELD_ITEMS_CATALOG) {
        if (!unlockedShop.has(rf.id)) continue;
        entries.push({
          id: `hub_rare_${rf.id}`,
          section: 'rare_mastery',
          category: 'held_item',
          itemKey: rf.id,
          nameZh: rf.nameZh,
          descZh: rf.descZh,
          price: priceOf(rf.price * 2),
          ownedQty: hasOwnedPermanentRareHeldItem(profile, rf.id) ? 1 : 0,
          maxOwned: 1,
          reusable: true,
          questUnlocked: true,
        });
      }
      for (const sh of TERA_SHARDS_CATALOG) {
        if (!unlockedShop.has(sh.id)) continue;
        entries.push({
          id: `hub_rare_${sh.id}`,
          section: 'rare_mastery',
          category: 'evo_item',
          itemKey: sh.id,
          nameZh: sh.nameZh,
          descZh: `${sh.descZh}（城镇培养或局内整备均可使用）`,
          price: priceOf(sh.price * 2),
          ownedQty: hubBag?.evoItems?.[sh.id] ?? 0,
          questUnlocked: true,
        });
      }
      if (unlockedShop.has('max_mushrooms')) {
        entries.push({
          id: 'hub_rare_max_mushrooms',
          section: 'rare_mastery',
          category: 'evo_item',
          itemKey: 'max_mushrooms',
          nameZh: '极巨菇',
          descZh: '赋予可超极巨化宝可梦超极巨化因子（城镇培养或局内整备均可使用）',
          price: priceOf(8000 * 2),
          ownedQty: hubBag?.evoItems?.['max_mushrooms'] ?? 0,
          questUnlocked: true,
        });
      }
    }
  }

  // 7. Market Bank Reusable Coin Cases (hub_market_bank — F13 Option A: small cap 5, large cap 2 -> max +₽25,000/run)
  if (hasHubUpgrade(upgrades, 'hub_market_bank')) {
    entries.push({
      id: 'hub_coin_case_small',
      section: 'bank',
      category: 'coin_case',
      itemKey: 'small',
      nameZh: '小硬币盒',
      descZh: '永久资产：每局出发自动折现 +₽1,000（局后无损保留，上限 5 个）',
      price: SMALL_COIN_CASE_PRICE,
      ownedQty: hubBag?.coinCases?.small ?? 0,
      reusable: true,
    });
    entries.push({
      id: 'hub_coin_case_large',
      section: 'bank',
      category: 'coin_case',
      itemKey: 'large',
      nameZh: '大硬币盒',
      descZh: '永久资产：每局出发自动折现 +₽10,000（局后无损保留，上限 2 个）',
      price: LARGE_COIN_CASE_PRICE,
      ownedQty: hubBag?.coinCases?.large ?? 0,
      reusable: true,
    });
  }

  return entries;
}
