import type { BattleGimmickId, RunBag, ShopItemDefinition } from '@rogue/shared';
import type { ReststopShelfUnlocks } from './hubUpgrades.js';
import {
  HELD_ITEMS_CATALOG,
  MEGA_STONES_CATALOG,
  NATURE_MINTS_CATALOG,
  TERA_SHARDS_CATALOG,
  TM_CATALOG,
  Z_CRYSTALS_CATALOG,
} from './items.js';

export function createInitialRunBag(): RunBag {
  return {
    balls: {
      'poke-ball': 6,
      'great-ball': 2,
      'ultra-ball': 0,
      'master-ball': 0,
      'quick-ball': 1,
      'dusk-ball': 0,
      'timer-ball': 0,
    },
    heals: {
      potion: 3,
      'super-potion': 1,
      'hyper-potion': 0,
      'full-restore': 0,
      revive: 0,
      'max-ether': 0,
    },
    heldItems: {},
    tms: {},
    evoItems: {},
  };
}

export const RESTSTOP_SHOP_ITEMS: ShopItemDefinition[] = [
  {
    id: 'service_heal_all',
    category: 'service',
    itemKey: 'heal_all',
    nameZh: '宝可梦中心治疗',
    descZh: '免费恢复全队所有宝可梦的 HP、PP 与异常状态',
    price: 0,
  },
  {
    id: 'ball_poke',
    category: 'ball',
    itemKey: 'poke-ball',
    nameZh: '精灵球',
    descZh: '基础捕获率 1x',
    price: 200,
  },
  {
    id: 'ball_great',
    category: 'ball',
    itemKey: 'great-ball',
    nameZh: '超级球',
    descZh: '较易收服野生宝可梦 (1.5x)',
    price: 500,
  },
  {
    id: 'ball_ultra',
    category: 'ball',
    itemKey: 'ultra-ball',
    nameZh: '高级球',
    descZh: '高性能精灵球 (2x)',
    price: 900,
  },
  {
    id: 'ball_quick',
    category: 'ball',
    itemKey: 'quick-ball',
    nameZh: '先机球',
    descZh: '第 1 回合投掷捕获率 4×（之后为 1×）',
    price: 1000,
  },
  {
    id: 'ball_dusk',
    category: 'ball',
    itemKey: 'dusk-ball',
    nameZh: '黑暗球',
    descZh: '巢穴与洞窟遭遇捕获率 3×（其余 1.5×）',
    price: 950,
  },
  {
    id: 'ball_timer',
    category: 'ball',
    itemKey: 'timer-ball',
    nameZh: '计时球',
    descZh: '回合数越久捕获率越高（最高 4×）',
    price: 950,
  },
  {
    id: 'heal_potion',
    category: 'heal',
    itemKey: 'potion',
    nameZh: '伤药',
    descZh: '回复 20 点 HP',
    price: 200,
  },
  {
    id: 'heal_super',
    category: 'heal',
    itemKey: 'super-potion',
    nameZh: '好伤药',
    descZh: '回复 60 点 HP',
    price: 500,
  },
  {
    id: 'heal_hyper',
    category: 'heal',
    itemKey: 'hyper-potion',
    nameZh: '厉害伤药',
    descZh: '回复 120 点 HP',
    price: 1000,
  },
  {
    id: 'heal_full',
    category: 'heal',
    itemKey: 'full-restore',
    nameZh: '全复药',
    descZh: '回复全部 HP 并解除异常状态',
    price: 1800,
  },
  {
    id: 'heal_revive',
    category: 'heal',
    itemKey: 'revive',
    nameZh: '活力碎片',
    descZh: '令濒死的宝可梦复活并恢复一半 HP',
    price: 1500,
  },
  {
    id: 'heal_ether',
    category: 'heal',
    itemKey: 'max-ether',
    nameZh: 'PP 多项全补剂',
    descZh: '完全恢复该宝可梦全部招式的 PP',
    price: 1100,
  },
];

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
  shelfUnlocks?: Partial<ReststopShelfUnlocks>;
}

export function buildReststopShopItems(
  subType: string | undefined,
  seed: string,
  priceMult: number,
  stage = 0,
  hasMartUpgrade = false,
  rareShopEnabled = false,
  gimmickCtx?: ReststopGimmickShopContext
): ShopItemDefinition[] {
  const scalePrice = (p: number) => (p === 0 ? 0 : Math.round(p * priceMult));
  const mode = subType || 'SHOP';

  const healCenter = RESTSTOP_SHOP_ITEMS[0];

  const shelf = gimmickCtx?.shelfUnlocks;
  const allowGeneralStock = shelf ? Boolean(shelf.generalStock) : true;
  const allowSpecialBalls = shelf ? Boolean(shelf.specialBalls) : true;
  const allowTms = shelf ? Boolean(shelf.tms) : true;
  const allowHighTms = shelf ? Boolean(shelf.highTms) : true;
  const allowHeldItems = shelf ? Boolean(shelf.heldItems) : true;
  const allowMints = shelf ? Boolean(shelf.mints) : true;

  // Authentic GBA Poké Ball unlock curve (rogue_controller.c:8419-8431) + Marts PokéBall Shop gate
  const SPECIAL_BALL_KEYS = new Set(['quick-ball', 'dusk-ball', 'timer-ball']);
  const maxBallPrice =
    stage <= 0
      ? hasMartUpgrade
        ? 500
        : 200
      : stage === 1
        ? 600
        : stage === 2
          ? 1000
          : 99999;
  const coreBalls = RESTSTOP_SHOP_ITEMS.filter(
    (i) =>
      i.category === 'ball' &&
      i.price <= maxBallPrice &&
      (allowSpecialBalls || !SPECIAL_BALL_KEYS.has(i.itemKey))
  );

  // Authentic GBA Medicine unlock curve: maxPriceRange = 300 + stage * 400 + Marts General Stock gate
  const ADVANCED_HEAL_KEYS = new Set(['full-restore', 'revive', 'max-ether']);
  const maxHealPrice = 300 + stage * 400 + (hasMartUpgrade ? 200 : 0);
  const coreHeals = RESTSTOP_SHOP_ITEMS.filter(
    (i) =>
      i.category === 'heal' &&
      (i.price <= maxHealPrice || i.id === 'heal_potion') &&
      (allowGeneralStock || !ADVANCED_HEAL_KEYS.has(i.itemKey))
  );

  // Stage-scaled tactical held items & TMs gated by Marts upgrades (strict 3-tier gating, zero full-catalog fallback!)
  const maxHeldTier: 1 | 2 | 3 = stage <= 2 ? 1 : stage <= 4 ? 2 : 3;
  const shopHeldPool = HELD_ITEMS_CATALOG.filter((it) => it.tier === 1);
  const battleHeldPool = HELD_ITEMS_CATALOG.filter((it) => it.tier <= maxHeldTier);
  const mapHeldItems = (pool: typeof HELD_ITEMS_CATALOG, salt: string) =>
    allowHeldItems
      ? deterministicShuffle(pool, `${seed}-${salt}`).map<ShopItemDefinition>((it) => ({
          id: `held_${it.id}`,
          category: 'held_item',
          itemKey: it.id,
          nameZh: it.nameZh,
          descZh: it.descZh,
          price: scalePrice(it.price),
          ...(it.usageMode ? { meta: { usageMode: it.usageMode } } : {}),
        }))
      : [];
  const shopHeldPicks = mapHeldItems(shopHeldPool, 'held-shop');
  const heldPicks = mapHeldItems(battleHeldPool, 'held');

  const maxTmTier: 1 | 2 | 3 = !allowHighTms
    ? stage <= 2
      ? 1
      : 2
    : stage <= 2
      ? 1
      : stage <= 4
        ? 2
        : 3;
  const stageTmCatalog = TM_CATALOG.filter((tm) => tm.tier <= maxTmTier);
  const tmPicks = allowTms
    ? deterministicShuffle(stageTmCatalog, `${seed}-tm`).map<ShopItemDefinition>((tm) => ({
        id: `tm_${tm.moveId}`,
        category: 'tm',
        itemKey: tm.moveId,
        nameZh: tm.nameZh,
        descZh: tm.descZh,
        price: scalePrice(tm.price),
        meta: { moveType: tm.type, movePower: tm.power },
      }))
    : [];

  const mintPicks = allowMints
    ? deterministicShuffle(NATURE_MINTS_CATALOG, `${seed}-mint`).map<ShopItemDefinition>((mt) => ({
        id: `daycare_mint_${mt.nature.toLowerCase()}`,
        category: 'daycare',
        itemKey: mt.nature,
        nameZh: mt.nameZh,
        descZh: mt.descZh,
        price: scalePrice(mt.price),
        meta: { natureName: mt.nature, daycareAction: 'mint' },
      }))
    : [];

  // Authentic GBA: IV enhancement happens out-of-run in the Bakery (no in-run Bottle Cap / 王冠特训!)
  const daycareServices: ShopItemDefinition[] = [
    {
      id: 'daycare_level_cap',
      category: 'daycare',
      itemKey: 'level_cap',
      nameZh: '魔鬼集训',
      descZh: '直升当前阶段上限',
      price: scalePrice(1000),
      meta: { daycareAction: 'level_cap' },
    },
  ];

  const baseMapped = (list: ShopItemDefinition[]) => list.map((item) => ({ ...item, price: scalePrice(item.price) }));

  // Authentic GBA Evolution Stone / Link Cable catalyst: Stage 2+, ₽2,200, triggers stone/trade/item evolutions ONLY
  const evoStoneItem: ShopItemDefinition | null =
    stage >= 2
      ? {
          id: 'evo_stone_universal',
          category: 'evo_item',
          itemKey: 'evo-stone',
          nameZh: '进化石',
          descZh: '触发道具/通讯进化（不跳过纯等级进化）',
          price: scalePrice(2200),
        }
      : null;

  // Authentic GBA Rare Shop (include/rogue.h:285 rareShopEnabled):
  // Gimmick gear ONLY appears in BATTLE / FULL reststops with stage & price pacing:
  // Tera / Z-Crystals Stage 2+ (₽2,600–3,500), Max Soup / Mega Stones Stage 3+ (₽4,500–5,500).
  const rareShelf: ShopItemDefinition[] = [];
  const enabledGimmicks = gimmickCtx?.enabledGimmicks ?? [];
  const partySpeciesSet = new Set(
    (gimmickCtx?.partySpeciesIds ?? []).map((s) => s.toLowerCase().replace(/[^a-z0-9]/g, ''))
  );
  const partyMoveTypes = Array.from(new Set(gimmickCtx?.partyMoveTypes ?? []));
  const allowGimmickShelf = rareShopEnabled && (mode === 'BATTLE' || mode === 'FULL');

  if (allowGimmickShelf && enabledGimmicks.includes('mega') && stage >= 3) {
    const partyMatching = MEGA_STONES_CATALOG.filter((ms) =>
      ms.lineageIds.some((lid) => partySpeciesSet.has(lid))
    );
    const others = deterministicShuffle(
      MEGA_STONES_CATALOG.filter((ms) => !partyMatching.includes(ms)),
      `${seed}-mega`
    );
    // Stage 3–4: 50% chance to prioritize party-matching stone; Stage 5+: 100% guarantee
    let matchHash = 2166136261 >>> 0;
    for (let i = 0; i < seed.length; i++) {
      matchHash ^= seed.charCodeAt(i);
      matchHash = Math.imul(matchHash, 16777619);
    }
    const prioritizePartyMatch = stage >= 5 || (matchHash & 1) === 0;
    const megaPool = prioritizePartyMatch ? [...partyMatching, ...others] : [...others, ...partyMatching];
    const megaPicks = megaPool.slice(0, 2);
    for (const ms of megaPicks) {
      const pacedPrice = Math.max(4500, ms.price * 3);
      rareShelf.push({
        id: `held_${ms.id}`,
        category: 'held_item',
        itemKey: ms.id,
        nameZh: ms.nameZh,
        descZh: ms.descZh,
        price: scalePrice(pacedPrice),
        isRare: true,
        meta: { gimmickKind: 'mega_stone' },
      });
    }
  }

  if (allowGimmickShelf && enabledGimmicks.includes('zmove') && stage >= 2) {
    const typeMatching = Z_CRYSTALS_CATALOG.filter((zc) =>
      partyMoveTypes.some((t) => t.toLowerCase() === zc.type.toLowerCase())
    );
    const others = deterministicShuffle(
      Z_CRYSTALS_CATALOG.filter((zc) => !typeMatching.includes(zc)),
      `${seed}-zmove`
    );
    const zPicks = [...deterministicShuffle(typeMatching, `${seed}-zm-match`), ...others].slice(0, 2);
    for (const zc of zPicks) {
      const pacedPrice = Math.max(3200, zc.price * 2 + 600);
      rareShelf.push({
        id: `held_${zc.id}`,
        category: 'held_item',
        itemKey: zc.id,
        nameZh: zc.nameZh,
        descZh: zc.descZh,
        price: scalePrice(pacedPrice),
        isRare: true,
        meta: { gimmickKind: 'z_crystal' },
      });
    }
  }

  if (allowGimmickShelf && enabledGimmicks.includes('tera') && stage >= 2) {
    const shardPicks = deterministicShuffle(TERA_SHARDS_CATALOG, `${seed}-tera`).slice(0, 2);
    for (const sh of shardPicks) {
      rareShelf.push({
        id: `gimmick_${sh.id}`,
        category: 'gimmick_item',
        itemKey: sh.id,
        nameZh: sh.nameZh,
        descZh: sh.descZh,
        price: scalePrice(2600),
        isRare: true,
        meta: { gimmickKind: 'tera_shard', teraType: sh.type },
      });
    }
  }

  if (allowGimmickShelf && enabledGimmicks.includes('dynamax') && stage >= 3) {
    rareShelf.push({
      id: 'gimmick_max_soup',
      category: 'gimmick_item',
      itemKey: 'max_soup',
      nameZh: '极巨汤',
      descZh: '赋予可超极巨化宝可梦超极巨化因子（极巨招式升级）',
      price: scalePrice(4500),
      isRare: true,
      meta: { gimmickKind: 'max_soup' },
    });
  }

  if (allowGimmickShelf && stage >= 5) {
    if (stage >= 6) {
      rareShelf.push({
        id: 'rare_master_ball',
        category: 'ball',
        itemKey: 'master-ball',
        nameZh: '大师球',
        descZh: '必定收服任何野生/传说宝可梦',
        price: scalePrice(7500),
        isRare: true,
      });
    }
    const rareHeld = heldPicks.find((h) => h.itemKey === 'leftovers' || h.itemKey === 'lifeorb' || h.itemKey === 'choicescarf');
    if (rareHeld) {
      rareShelf.push({ ...rareHeld, id: `rare_${rareHeld.itemKey}`, isRare: true });
    }
  }

  // BATTLE reststop: TMs + Stage-tiered Held Items + Gimmicks + Evo Stone (NO free heal)
  if (mode === 'BATTLE') {
    return [
      ...rareShelf,
      ...(evoStoneItem ? [evoStoneItem] : []),
      ...tmPicks.slice(0, 4),
      ...heldPicks.slice(0, 3),
      ...baseMapped(coreHeals),
    ];
  }

  // DAYCARE reststop: Free Heal + Evo Stone + Level Cap Training + Mints + Core Balls/Heals
  if (mode === 'DAYCARE') {
    return [
      healCenter,
      ...(evoStoneItem ? [evoStoneItem] : []),
      ...daycareServices,
      ...mintPicks.slice(0, 3),
      ...baseMapped(coreBalls.slice(0, 4)),
      ...baseMapped(coreHeals),
    ];
  }

  // FULL reststop: Free Heal + All Shelves
  if (mode === 'FULL') {
    return [
      healCenter,
      ...rareShelf,
      ...(evoStoneItem ? [evoStoneItem] : []),
      ...heldPicks.slice(0, 3),
      ...tmPicks.slice(0, 3),
      ...daycareServices,
      ...mintPicks.slice(0, 2),
      ...baseMapped(coreBalls),
      ...baseMapped(coreHeals),
    ];
  }

  // Default SHOP reststop: Core Balls + Core Heals + Tier-1 Held Items (NO free heal, NO T2/T3 competitive gear)
  return [
    ...shopHeldPicks.slice(0, 3),
    ...baseMapped(coreBalls),
    ...baseMapped(coreHeals),
  ];
}
