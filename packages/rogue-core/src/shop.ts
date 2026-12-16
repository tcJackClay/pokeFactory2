import type { BattleGimmickId, NodeEventOption, RunBag, ShopItemDefinition } from '@rogue/shared';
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

  // Stage-scaled tactical held items & TMs gated by Marts upgrades
  const maxHeldPrice = stage <= 1 ? 1100 : stage <= 3 ? 1600 : 99999;
  const stageHeldCatalog = HELD_ITEMS_CATALOG.filter((it) => it.price <= maxHeldPrice);
  const heldPool = stageHeldCatalog.length >= 4 ? stageHeldCatalog : HELD_ITEMS_CATALOG;
  const heldPicks = allowHeldItems
    ? deterministicShuffle(heldPool, `${seed}-held`).map<ShopItemDefinition>((it) => ({
        id: `held_${it.id}`,
        category: 'held_item',
        itemKey: it.id,
        nameZh: it.nameZh,
        descZh: it.descZh,
        price: scalePrice(it.price),
        ...(it.usageMode ? { meta: { usageMode: it.usageMode } } : {}),
      }))
    : [];

  const maxTmPrice = !allowHighTms ? 1200 : stage <= 1 ? 1000 : stage <= 3 ? 1500 : 99999;
  const stageTmCatalog = TM_CATALOG.filter((tm) => tm.price <= maxTmPrice);
  const tmPool = stageTmCatalog.length >= 4 ? stageTmCatalog : TM_CATALOG;
  const tmPicks = allowTms
    ? deterministicShuffle(tmPool, `${seed}-tm`).map<ShopItemDefinition>((tm) => ({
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

  // Authentic GBA Evolution Stone / Link Cable catalyst (available Stage 1+ to evolve stone/trade/friendship species)
  const evoStoneItem: ShopItemDefinition | null =
    stage >= 1
      ? {
          id: 'evo_stone_universal',
          category: 'evo_item',
          itemKey: 'evo-stone',
          nameZh: '进化石',
          descZh: '无视等级与条件，立即触发宝可梦进化',
          price: scalePrice(800),
        }
      : null;

  // Authentic GBA Rare Shop (include/rogue.h:285 rareShopEnabled)
  // Includes Mega Stones / Z-Crystals / Tera Shards / Max Soup ONLY when corresponding Frontier pedestals are active!
  const rareShelf: ShopItemDefinition[] = [];
  const enabledGimmicks = gimmickCtx?.enabledGimmicks ?? [];
  const partySpeciesSet = new Set(
    (gimmickCtx?.partySpeciesIds ?? []).map((s) => s.toLowerCase().replace(/[^a-z0-9]/g, ''))
  );
  const partyMoveTypes = Array.from(new Set(gimmickCtx?.partyMoveTypes ?? []));

  if (enabledGimmicks.includes('mega')) {
    const partyMatching = MEGA_STONES_CATALOG.filter((ms) =>
      ms.lineageIds.some((lid) => partySpeciesSet.has(lid))
    );
    const others = deterministicShuffle(
      MEGA_STONES_CATALOG.filter((ms) => !partyMatching.includes(ms)),
      `${seed}-mega`
    );
    const megaPicks = [...partyMatching, ...others].slice(0, Math.max(2, partyMatching.length));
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

  if (enabledGimmicks.includes('zmove')) {
    const typeMatching = Z_CRYSTALS_CATALOG.filter((zc) =>
      partyMoveTypes.some((t) => t.toLowerCase() === zc.type.toLowerCase())
    );
    const others = deterministicShuffle(
      Z_CRYSTALS_CATALOG.filter((zc) => !typeMatching.includes(zc)),
      `${seed}-zmove`
    );
    const zPicks = [...deterministicShuffle(typeMatching, `${seed}-zm-match`), ...others].slice(0, 2);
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

  if (enabledGimmicks.includes('tera')) {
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

  if (enabledGimmicks.includes('dynamax')) {
    rareShelf.push({
      id: 'gimmick_max_soup',
      category: 'gimmick_item',
      itemKey: 'max_soup',
      nameZh: '极巨汤',
      descZh: '赋予可超极巨化宝可梦超极巨化因子（极巨招式升级）',
      price: scalePrice(1200),
      isRare: true,
      meta: { gimmickKind: 'max_soup' },
    });
  }

  if (rareShopEnabled && stage >= 3) {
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

  if (mode === 'BATTLE') {
    return [
      healCenter,
      ...rareShelf,
      ...tmPicks.slice(0, 4),
      ...heldPicks.slice(0, 3),
      ...baseMapped(coreHeals),
    ];
  }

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

  // Default: SHOP (Balls + Heals + Evo Stone + 4 Tactical Held Items)
  return [
    healCenter,
    ...rareShelf,
    ...(evoStoneItem ? [evoStoneItem] : []),
    ...heldPicks.slice(0, 4),
    ...baseMapped(coreBalls),
    ...baseMapped(coreHeals),
  ];
}

export function buildSpecialNodeEvent(roomType: string): {
  title: string;
  desc: string;
  options: NodeEventOption[];
} {
  if (roomType === 'DARK_DEAL') {
    return {
      title: '暗黑交易',
      desc: '一位神秘商人向你伸出援手，但所有馈赠都标好了代价…',
      options: [
        {
          id: 'dark_masterball',
          label: '鲜血契约：换取大师球',
          desc: '全队当前 HP 减少 35%，获得 1 颗大师球与 ₽800',
          hpPercentDelta: -35,
          moneyDelta: 800,
          grantBall: { id: 'master-ball', count: 1 },
        },
        {
          id: 'dark_lifeorb',
          label: '禁忌武装：换取生命宝珠',
          desc: '全队当前 HP 减少 25%，获得携带道具「生命宝珠」与 ₽600',
          hpPercentDelta: -25,
          moneyDelta: 600,
          grantHeldItem: 'lifeorb',
        },
        {
          id: 'dark_riches',
          label: '高利悬赏：换取巨款',
          desc: '全队当前 HP 减少 25%，获得 ₽1800',
          hpPercentDelta: -25,
          moneyDelta: 1800,
        },
        {
          id: 'dark_leave',
          label: '礼貌拒绝',
          desc: '不接受交易，安全离开',
        },
      ],
    };
  }

  if (roomType === 'LAB') {
    return {
      title: '野外研究实验室',
      desc: '博士的助手正在整理实验宝可梦与补给箱，你可以挑选一项支援。',
      options: [
        {
          id: 'lab_ralts',
          label: '领养实验搭档：拉鲁拉丝',
          desc: '获得一只拉鲁拉丝加入队伍（若满员则改为获得 2 颗高级球）',
          grantSpeciesId: 'ralts',
          grantBall: { id: 'ultra-ball', count: 2 },
        },
        {
          id: 'lab_gible',
          label: '领养实验搭档：圆陆鲨',
          desc: '获得一只圆陆鲨加入队伍（若满员则改为获得 2 颗高级球）',
          grantSpeciesId: 'gible',
          grantBall: { id: 'ultra-ball', count: 2 },
        },
        {
          id: 'lab_supply',
          label: '领取补给箱',
          desc: '获得 3 颗超级球与 2 瓶好伤药',
          grantBall: { id: 'great-ball', count: 3 },
          grantHeal: { id: 'super-potion', count: 2 },
        },
      ],
    };
  }

  if (roomType === 'SIGN') {
    return {
      title: '神秘路标',
      desc: '岔路口矗立着一块刻有历代冠军徽记的古老路标，附近藏着遗落的冒险补给。',
      options: [
        {
          id: 'sign_sash',
          label: '搜寻路标底座',
          desc: '拾取一件携带道具「气势披带」与 2 颗先机球',
          grantHeldItem: 'focussash',
          grantBall: { id: 'quick-ball', count: 2 },
        },
        {
          id: 'sign_camp',
          label: '在树荫下短暂休整',
          desc: '全队恢复 100% HP 与 PP，并获得 ₽600',
          hpPercentDelta: 100,
          moneyDelta: 600,
        },
      ],
    };
  }

  // SHRINE fallback event
  return {
    title: '古老神殿',
    desc: '静谧的神殿中涌动着治愈与祝福之力，请选择你的祈愿。',
    options: [
      {
        id: 'shrine_heal',
        label: '沐浴神殿圣泉',
        desc: '全队恢复 100% HP 与 PP',
        hpPercentDelta: 100,
      },
      {
        id: 'shrine_leftovers',
        label: '祈求守护圣物',
        desc: '获得携带道具「吃剩的东西」与 1 瓶全复药',
        grantHeldItem: 'leftovers',
        grantHeal: { id: 'full-restore', count: 1 },
      },
      {
        id: 'shrine_blessing',
        label: '祈求财富与球具',
        desc: '获得 ₽1000 与 2 颗高级球',
        moneyDelta: 1000,
        grantBall: { id: 'ultra-ball', count: 2 },
      },
    ],
  };
}
