import type { PlayerProfile, TrainerLookDefinition, UiThemeDefinition } from '@rogue/shared';
import { CHARACTER_CARDS, getCharacterCardById } from './characterCards.js';
import { getUnlockedThemeIds, UI_THEMES_CATALOG, VALID_UI_THEME_IDS } from './uiThemes.js';

/**
 * Optional lineage expansion helper: given a speciesId in the player's collection,
 * returns all related speciesIds in the same evolutionary family (e.g. 'gengar' -> ['gastly','haunter','gengar']).
 */
export type SpeciesLineageResolver = (speciesId: string) => string[];

const CARD_LINKED_LOOKS: TrainerLookDefinition[] = CHARACTER_CARDS.map((card) => ({
  id: `card_${card.id}`,
  nameZh: card.nameZh,
  regionZh: card.regionZh,
  trainerSprite: card.trainerSprite,
  rarity:
    card.unlockType === 'free'
      ? 'common'
      : card.unlockType === 'milestone_or_gold'
        ? 'rare'
        : 'epic',
  source: 'card',
  sourceCardId: card.id,
  unlockConditionZh: `解锁角色卡「${card.nameZh}」自动获得`,
}));

const EXTRA_TRAINER_LOOKS: TrainerLookDefinition[] = [
  // ── 1. 击败即收录（馆主 / 反派首领 / 冠军，局内首次击败自动解锁） ──
  {
    id: 'look_roxanne',
    nameZh: '杜娟',
    regionZh: '丰缘',
    trainerSprite: 'leader_roxanne',
    rarity: 'common',
    source: 'defeat',
    defeatSpriteKeys: ['leader_roxanne'],
    unlockConditionZh: '在冒险中击败馆主「杜娟」掉落',
  },
  {
    id: 'look_flannery',
    nameZh: '亚莎',
    regionZh: '丰缘',
    trainerSprite: 'leader_flannery',
    rarity: 'common',
    source: 'defeat',
    defeatSpriteKeys: ['leader_flannery'],
    unlockConditionZh: '在冒险中击败馆主「亚莎」掉落',
  },
  {
    id: 'look_norman',
    nameZh: '千里',
    regionZh: '丰缘',
    trainerSprite: 'leader_norman',
    rarity: 'rare',
    source: 'defeat',
    defeatSpriteKeys: ['leader_norman'],
    unlockConditionZh: '在冒险中击败馆主「千里」掉落',
  },
  {
    id: 'look_winona',
    nameZh: '娜琪',
    regionZh: '丰缘',
    trainerSprite: 'leader_winona',
    rarity: 'rare',
    source: 'defeat',
    defeatSpriteKeys: ['leader_winona'],
    unlockConditionZh: '在冒险中击败馆主「娜琪」掉落',
  },
  {
    id: 'look_wallace',
    nameZh: '米可利',
    regionZh: '丰缘',
    trainerSprite: 'champion_wallace',
    rarity: 'epic',
    source: 'defeat',
    defeatSpriteKeys: ['champion_wallace'],
    unlockConditionZh: '在冒险中击败冠军「米可利」掉落',
  },
  {
    id: 'look_archie',
    nameZh: '水梧桐',
    regionZh: '反派',
    trainerSprite: 'aqua_leader_archie',
    rarity: 'epic',
    source: 'defeat',
    defeatSpriteKeys: ['aqua_leader_archie'],
    unlockConditionZh: '在据点击败水舰队首领「水梧桐」掉落',
  },
  {
    id: 'look_maxie',
    nameZh: '赤焰松',
    regionZh: '反派',
    trainerSprite: 'magma_leader_maxie',
    rarity: 'epic',
    source: 'defeat',
    defeatSpriteKeys: ['magma_leader_maxie'],
    unlockConditionZh: '在据点击败火岩队首领「赤焰松」掉落',
  },
  {
    id: 'look_giovanni',
    nameZh: '坂木',
    regionZh: '反派',
    trainerSprite: 'kanto_leader_giovanni',
    rarity: 'epic',
    source: 'defeat',
    defeatSpriteKeys: ['kanto_leader_giovanni'],
    unlockConditionZh: '在冒险中击败火箭队首领「坂木」掉落',
  },
  {
    id: 'look_cyrus',
    nameZh: '赤日',
    regionZh: '反派',
    trainerSprite: 'team_galactic_cyrus',
    rarity: 'epic',
    source: 'defeat',
    defeatSpriteKeys: ['team_galactic_cyrus'],
    unlockConditionZh: '在据点击败银河队首领「赤日」掉落',
  },
  {
    id: 'look_ghetsis',
    nameZh: '魁奇思',
    regionZh: '反派',
    trainerSprite: 'ghetsis',
    rarity: 'epic',
    source: 'defeat',
    defeatSpriteKeys: ['ghetsis'],
    unlockConditionZh: '在据点击败等离子队首领「魁奇思」掉落',
  },
  {
    id: 'look_lysandre',
    nameZh: '弗拉达利',
    regionZh: '反派',
    trainerSprite: 'lysandre',
    rarity: 'epic',
    source: 'defeat',
    defeatSpriteKeys: ['lysandre'],
    unlockConditionZh: '在据点击败闪焰队首领「弗拉达利」掉落',
  },
  {
    id: 'look_volkner',
    nameZh: '电次',
    regionZh: '神奥',
    trainerSprite: 'sinnoh_volkner',
    rarity: 'rare',
    source: 'defeat',
    defeatSpriteKeys: ['sinnoh_volkner'],
    unlockConditionZh: '在冒险中击败馆主「电次」掉落',
  },
  {
    id: 'look_elesa',
    nameZh: '小菊儿',
    regionZh: '合众',
    trainerSprite: 'unova_elesa',
    rarity: 'rare',
    source: 'defeat',
    defeatSpriteKeys: ['unova_elesa'],
    unlockConditionZh: '在冒险中击败馆主「小菊儿」掉落',
  },
  {
    id: 'look_raihan',
    nameZh: '奇巴纳',
    regionZh: '伽勒尔',
    trainerSprite: 'galar_raihan',
    rarity: 'rare',
    source: 'defeat',
    defeatSpriteKeys: ['galar_raihan'],
    unlockConditionZh: '在冒险中击败馆主「奇巴纳」掉落',
  },
  {
    id: 'look_larry',
    nameZh: '青木',
    regionZh: '帕底亚',
    trainerSprite: 'paldea_larry',
    rarity: 'rare',
    source: 'defeat',
    defeatSpriteKeys: ['paldea_larry'],
    unlockConditionZh: '在冒险中击败馆主「青木」掉落',
  },
  {
    id: 'look_rika',
    nameZh: '辛俐',
    regionZh: '帕底亚',
    trainerSprite: 'paldea_rika',
    rarity: 'epic',
    source: 'defeat',
    defeatSpriteKeys: ['paldea_rika'],
    unlockConditionZh: '在冒险中击败四天王「辛俐」掉落',
  },

  // ── 2. 图鉴进化链羁绊解锁（收齐对应宝可梦家族自动解锁） ──
  {
    id: 'look_brock',
    nameZh: '小刚',
    regionZh: '关都',
    trainerSprite: 'kanto_leader_brock',
    rarity: 'common',
    source: 'dex',
    dexRequiredSpeciesIds: ['geodude', 'onix'],
    dexHintZh: '小拳石家族 + 大岩蛇家族',
    unlockConditionZh: '图鉴收录「小拳石系 + 大岩蛇系」自动解锁',
  },
  {
    id: 'look_misty',
    nameZh: '小霞',
    regionZh: '关都',
    trainerSprite: 'kanto_leader_misty',
    rarity: 'common',
    source: 'dex',
    dexRequiredSpeciesIds: ['staryu', 'psyduck'],
    dexHintZh: '海星星家族 + 可达鸭家族',
    unlockConditionZh: '图鉴收录「海星星系 + 可达鸭系」自动解锁',
  },
  {
    id: 'look_surge',
    nameZh: '马志士',
    regionZh: '关都',
    trainerSprite: 'kanto_leader_lt_surge',
    rarity: 'common',
    source: 'dex',
    dexRequiredSpeciesIds: ['pikachu', 'voltorb'],
    dexHintZh: '皮卡丘家族 + 霹雳电球家族',
    unlockConditionZh: '图鉴收录「皮卡丘系 + 霹雳电球系」自动解锁',
  },
  {
    id: 'look_erika',
    nameZh: '莉佳',
    regionZh: '关都',
    trainerSprite: 'kanto_leader_erika',
    rarity: 'common',
    source: 'dex',
    dexRequiredSpeciesIds: ['oddish', 'bellsprout'],
    dexHintZh: '走路草家族 + 喇叭芽家族',
    unlockConditionZh: '图鉴收录「走路草系 + 喇叭芽系」自动解锁',
  },
  {
    id: 'look_sabrina',
    nameZh: '娜姿',
    regionZh: '关都',
    trainerSprite: 'kanto_leader_sabrina',
    rarity: 'rare',
    source: 'dex',
    dexRequiredSpeciesIds: ['abra', 'mrmime'],
    dexHintZh: '凯西家族 + 魔墙人偶家族',
    unlockConditionZh: '图鉴收录「凯西系 + 魔墙人偶系」自动解锁',
  },
  {
    id: 'look_blaine',
    nameZh: '夏伯',
    regionZh: '关都',
    trainerSprite: 'kanto_leader_blaine',
    rarity: 'rare',
    source: 'dex',
    dexRequiredSpeciesIds: ['growlithe', 'ponyta'],
    dexHintZh: '卡蒂狗家族 + 小火马家族',
    unlockConditionZh: '图鉴收录「卡蒂狗系 + 小火马系」自动解锁',
  },
  {
    id: 'look_whitney',
    nameZh: '小茜',
    regionZh: '城都',
    trainerSprite: 'johto_whitney',
    rarity: 'common',
    source: 'dex',
    dexRequiredSpeciesIds: ['miltank', 'clefairy'],
    dexHintZh: '大奶罐 + 皮皮家族',
    unlockConditionZh: '图鉴收录「大奶罐 + 皮皮系」自动解锁',
  },
  {
    id: 'look_morty',
    nameZh: '松叶',
    regionZh: '城都',
    trainerSprite: 'johto_morty',
    rarity: 'rare',
    source: 'dex',
    dexRequiredSpeciesIds: ['gastly', 'misdreavus'],
    dexHintZh: '鬼斯家族 + 梦妖家族',
    unlockConditionZh: '图鉴收录「鬼斯系 + 梦妖系」自动解锁',
  },
  {
    id: 'look_jasmine',
    nameZh: '阿蜜',
    regionZh: '城都',
    trainerSprite: 'johto_jasmine',
    rarity: 'rare',
    source: 'dex',
    dexRequiredSpeciesIds: ['magnemite', 'onix'],
    dexHintZh: '小磁怪家族 + 大岩蛇家族',
    unlockConditionZh: '图鉴收录「小磁怪系 + 大岩蛇系」自动解锁',
  },
  {
    id: 'look_clair',
    nameZh: '小椿',
    regionZh: '城都',
    trainerSprite: 'johto_clair',
    rarity: 'rare',
    source: 'dex',
    dexRequiredSpeciesIds: ['dratini', 'horsea'],
    dexHintZh: '迷你龙家族 + 墨海马家族',
    unlockConditionZh: '图鉴收录「迷你龙系 + 墨海马系」自动解锁',
  },
  {
    id: 'look_gardenia',
    nameZh: '菜种',
    regionZh: '神奥',
    trainerSprite: 'sinnoh_gardenia',
    rarity: 'common',
    source: 'dex',
    dexRequiredSpeciesIds: ['roselia', 'turtwig'],
    dexHintZh: '毒蔷薇家族 + 草苗龟家族',
    unlockConditionZh: '图鉴收录「毒蔷薇系 + 草苗龟系」自动解锁',
  },
  {
    id: 'look_skyla',
    nameZh: '风露',
    regionZh: '合众',
    trainerSprite: 'unova_skyla',
    rarity: 'rare',
    source: 'dex',
    dexRequiredSpeciesIds: ['ducklett', 'skarmory'],
    dexHintZh: '鸭宝宝家族 + 盔甲鸟',
    unlockConditionZh: '图鉴收录「鸭宝宝系 + 盔甲鸟」自动解锁',
  },
  {
    id: 'look_korrina',
    nameZh: '可尔妮',
    regionZh: '卡洛斯',
    trainerSprite: 'kalos_korrina',
    rarity: 'rare',
    source: 'dex',
    dexRequiredSpeciesIds: ['riolu', 'hawlucha'],
    dexHintZh: '利欧路家族 + 摔角鹰人',
    unlockConditionZh: '图鉴收录「利欧路系 + 摔角鹰人」自动解锁',
  },
  {
    id: 'look_nessa',
    nameZh: '露璃娜',
    regionZh: '伽勒尔',
    trainerSprite: 'galar_nessa',
    rarity: 'rare',
    source: 'dex',
    dexRequiredSpeciesIds: ['chewtle', 'goldeen'],
    dexHintZh: '咬咬龟家族 + 角金鱼家族',
    unlockConditionZh: '图鉴收录「咬咬龟系 + 角金鱼系」自动解锁',
  },

  // ── 3. 金币精选日常 / 历代主角外观（消耗局外金币） ──
  {
    id: 'look_cooltrainer_m',
    nameZh: '精英训练家·男',
    regionZh: '日常',
    trainerSprite: 'cooltrainer_m',
    rarity: 'common',
    source: 'gold',
    priceMoney: 2500,
    unlockConditionZh: '₽2,500 金币解锁',
  },
  {
    id: 'look_cooltrainer_f',
    nameZh: '精英训练家·女',
    regionZh: '日常',
    trainerSprite: 'cooltrainer_f',
    rarity: 'common',
    source: 'gold',
    priceMoney: 2500,
    unlockConditionZh: '₽2,500 金币解锁',
  },
  {
    id: 'look_scientist',
    nameZh: '研究员',
    regionZh: '日常',
    trainerSprite: 'scientist',
    rarity: 'common',
    source: 'gold',
    priceMoney: 3000,
    unlockConditionZh: '₽3,000 金币解锁',
  },
  {
    id: 'look_breeder_f',
    nameZh: '宝可梦培育家',
    regionZh: '日常',
    trainerSprite: 'pokemon_breeder_f',
    rarity: 'common',
    source: 'gold',
    priceMoney: 3500,
    unlockConditionZh: '₽3,500 金币解锁',
  },
  {
    id: 'look_beauty',
    nameZh: '大姐姐',
    regionZh: '日常',
    trainerSprite: 'beauty',
    rarity: 'common',
    source: 'gold',
    priceMoney: 3500,
    unlockConditionZh: '₽3,500 金币解锁',
  },
  {
    id: 'look_hex_maniac',
    nameZh: '灵媒少女',
    regionZh: '日常',
    trainerSprite: 'hex_maniac',
    rarity: 'rare',
    source: 'gold',
    priceMoney: 4500,
    unlockConditionZh: '₽4,500 金币解锁',
  },
  {
    id: 'look_dragon_tamer',
    nameZh: '驯龙师',
    regionZh: '日常',
    trainerSprite: 'dragon_tamer',
    rarity: 'rare',
    source: 'gold',
    priceMoney: 5000,
    unlockConditionZh: '₽5,000 金币解锁',
  },
  {
    id: 'look_ethan',
    nameZh: '阿响',
    regionZh: '城都',
    trainerSprite: 'ethan',
    rarity: 'rare',
    source: 'gold',
    priceMoney: 6000,
    unlockConditionZh: '₽6,000 金币解锁',
  },
  {
    id: 'look_hilbert',
    nameZh: '斗也',
    regionZh: '合众',
    trainerSprite: 'hilbert',
    rarity: 'rare',
    source: 'gold',
    priceMoney: 6500,
    unlockConditionZh: '₽6,500 金币解锁',
  },
  {
    id: 'look_serena',
    nameZh: '莎莉娜',
    regionZh: '卡洛斯',
    trainerSprite: 'serena',
    rarity: 'epic',
    source: 'gold',
    priceMoney: 8000,
    unlockConditionZh: '₽8,000 金币解锁',
  },

  // ── 4. 秘密 / 高难成就外观（未解锁前展示 ??? 神秘线索） ──
  {
    id: 'look_rs_brendan',
    nameZh: '经典祐树',
    regionZh: '典藏',
    trainerSprite: 'ruby_sapphire_brendan',
    rarity: 'epic',
    source: 'achievement',
    sourceAchievementIds: ['gen3_clear'],
    secret: true,
    unlockConditionZh: '以「Gen 3 丰缘世代」通关进入名人堂解锁',
  },
  {
    id: 'look_rs_may',
    nameZh: '经典小遥',
    regionZh: '典藏',
    trainerSprite: 'ruby_sapphire_may',
    rarity: 'epic',
    source: 'achievement',
    sourceAchievementIds: ['true_tactics'],
    secret: true,
    unlockConditionZh: '全程零阵亡完美通关一次冒险解锁',
  },
  {
    id: 'look_prof_oak',
    nameZh: '大木博士',
    regionZh: '典藏',
    trainerSprite: 'kanto_professor_oak',
    rarity: 'legendary',
    source: 'achievement',
    sourceAchievementIds: ['safari_120'],
    secret: true,
    unlockConditionZh: '电脑与原野区收录满 120 种宝可梦解锁',
  },
  {
    id: 'look_colress',
    nameZh: '阿克罗玛',
    regionZh: '典藏',
    trainerSprite: 'colress',
    rarity: 'epic',
    source: 'achievement',
    sourceAchievementIds: ['gimmick_all_clear'],
    secret: true,
    unlockConditionZh: '开启敌方对战机制开关通关冒险解锁',
  },
  {
    id: 'look_randoman',
    nameZh: '时空旅客',
    regionZh: '典藏',
    trainerSprite: 'glitch_randoman',
    rarity: 'legendary',
    source: 'achievement',
    sourceAchievementIds: ['vl_self_mirror', 'solo_partner_clear'],
    secret: true,
    unlockConditionZh: '冠军连战击败「曾经的自己」或单宠通关解锁',
  },
  {
    id: 'look_pokabbie',
    nameZh: '翡翠典藏师',
    regionZh: '典藏',
    trainerSprite: 'pokabbie',
    rarity: 'legendary',
    source: 'achievement',
    sourceAchievementIds: ['gen_master_all', 'diff_brutal_clear'],
    secret: true,
    unlockConditionZh: '制霸全部 9 个世代 或 残酷难度通关解锁',
  },
];

export const TRAINER_LOOKS_CATALOG: readonly TrainerLookDefinition[] = [
  ...CARD_LINKED_LOOKS,
  ...EXTRA_TRAINER_LOOKS,
];

export const VALID_TRAINER_LOOK_IDS: ReadonlySet<string> = new Set(
  TRAINER_LOOKS_CATALOG.map((l) => l.id)
);

export function getTrainerLookById(id: string | null | undefined): TrainerLookDefinition | null {
  if (!id) return null;
  return TRAINER_LOOKS_CATALOG.find((l) => l.id === id) ?? null;
}

function buildOwnedLineageSet(
  profile: Pick<PlayerProfile, 'safariSpeciesIds' | 'safariMons'>,
  lineageResolver?: SpeciesLineageResolver
): Set<string> {
  const owned = new Set<string>();
  for (const sp of profile.safariSpeciesIds ?? []) {
    if (!sp) continue;
    const key = sp.toLowerCase();
    owned.add(key);
    if (lineageResolver) {
      for (const rel of lineageResolver(key)) owned.add(rel.toLowerCase());
    }
  }
  for (const mon of profile.safariMons ?? []) {
    if (!mon?.speciesId) continue;
    const key = mon.speciesId.toLowerCase();
    owned.add(key);
    if (lineageResolver) {
      for (const rel of lineageResolver(key)) owned.add(rel.toLowerCase());
    }
  }
  return owned;
}

export interface TrainerLookProgress {
  unlocked: boolean;
  current: number;
  target: number;
  ratio: number;
}

export function evaluateTrainerLookProgress(
  look: TrainerLookDefinition,
  profile: Pick<
    PlayerProfile,
    | 'unlockedCardIds'
    | 'unlockedLookIds'
    | 'defeatedTrainerSprites'
    | 'safariSpeciesIds'
    | 'safariMons'
    | 'completedQuests'
    | 'claimedQuests'
    | 'money'
  >,
  lineageResolver?: SpeciesLineageResolver,
  precomputedLineage?: Set<string>
): TrainerLookProgress {
  const explicit = new Set(profile.unlockedLookIds ?? []);
  if (explicit.has(look.id)) {
    return { unlocked: true, current: 1, target: 1, ratio: 1 };
  }

  if (look.source === 'card' && look.sourceCardId) {
    const cards = new Set(profile.unlockedCardIds ?? ['brendan', 'may']);
    const ok = cards.has(look.sourceCardId);
    return { unlocked: ok, current: ok ? 1 : 0, target: 1, ratio: ok ? 1 : 0 };
  }

  if (look.source === 'defeat' && look.defeatSpriteKeys?.length) {
    const defeated = new Set((profile.defeatedTrainerSprites ?? []).map((s) => s.toLowerCase()));
    const ok = look.defeatSpriteKeys.some((k) => defeated.has(k.toLowerCase()));
    return { unlocked: ok, current: ok ? 1 : 0, target: 1, ratio: ok ? 1 : 0 };
  }

  if (look.source === 'dex' && look.dexRequiredSpeciesIds?.length) {
    const owned = precomputedLineage ?? buildOwnedLineageSet(profile, lineageResolver);
    const target = look.dexRequiredSpeciesIds.length;
    let current = 0;
    for (const req of look.dexRequiredSpeciesIds) {
      if (owned.has(req.toLowerCase())) current++;
    }
    return {
      unlocked: current >= target,
      current,
      target,
      ratio: target > 0 ? current / target : 0,
    };
  }

  if (look.source === 'achievement' && look.sourceAchievementIds?.length) {
    const done = new Set([...(profile.completedQuests ?? []), ...(profile.claimedQuests ?? [])]);
    const ok = look.sourceAchievementIds.some((aid) => done.has(aid));
    return { unlocked: ok, current: ok ? 1 : 0, target: 1, ratio: ok ? 1 : 0 };
  }

  if (look.source === 'gold') {
    const price = Math.max(1, look.priceMoney ?? 0);
    const ratio = Math.min(0.99, Math.max(0, (profile.money ?? 0) / price));
    return { unlocked: false, current: Math.min(profile.money ?? 0, price), target: price, ratio };
  }

  return { unlocked: false, current: 0, target: 1, ratio: 0 };
}

export function getUnlockedLookIds(
  profile: Pick<
    PlayerProfile,
    | 'unlockedCardIds'
    | 'unlockedLookIds'
    | 'defeatedTrainerSprites'
    | 'safariSpeciesIds'
    | 'safariMons'
    | 'completedQuests'
    | 'claimedQuests'
    | 'money'
  >,
  lineageResolver?: SpeciesLineageResolver
): string[] {
  const lineage = buildOwnedLineageSet(profile, lineageResolver);
  const out = new Set<string>();
  for (const id of profile.unlockedLookIds ?? []) {
    if (VALID_TRAINER_LOOK_IDS.has(id)) out.add(id);
  }
  for (const look of TRAINER_LOOKS_CATALOG) {
    if (out.has(look.id)) continue;
    if (evaluateTrainerLookProgress(look, profile, lineageResolver, lineage).unlocked) {
      out.add(look.id);
    }
  }
  return Array.from(out);
}

/**
 * Single source of truth: resolves the trainer sprite key to display for a profile,
 * respecting decoupled `equippedLookId` when unlocked and falling back to `equippedCardId`.
 */
export function resolveEquippedTrainerSprite(
  profile?: Pick<
    PlayerProfile,
    | 'equippedCardId'
    | 'equippedLookId'
    | 'unlockedCardIds'
    | 'unlockedLookIds'
    | 'defeatedTrainerSprites'
    | 'safariSpeciesIds'
    | 'safariMons'
    | 'completedQuests'
    | 'claimedQuests'
    | 'money'
  > | null,
  overrideCardId?: string | null,
  lineageResolver?: SpeciesLineageResolver
): string {
  const card = getCharacterCardById(overrideCardId ?? profile?.equippedCardId ?? 'brendan');
  if (!profile?.equippedLookId) return card.trainerSprite;
  const look = getTrainerLookById(profile.equippedLookId);
  if (!look) return card.trainerSprite;
  const unlocked = new Set(getUnlockedLookIds(profile, lineageResolver));
  if (!unlocked.has(look.id)) return card.trainerSprite;
  return look.trainerSprite;
}

/**
 * Surfaces locked looks that are closest to unlocking (Poké'Catch-inspired "就差一点!" strip).
 * Excludes secret `???` looks and already-unlocked looks.
 */
export function getAlmostThereLooks(
  profile: Pick<
    PlayerProfile,
    | 'unlockedCardIds'
    | 'unlockedLookIds'
    | 'defeatedTrainerSprites'
    | 'safariSpeciesIds'
    | 'safariMons'
    | 'completedQuests'
    | 'claimedQuests'
    | 'money'
  >,
  limit = 3,
  lineageResolver?: SpeciesLineageResolver
): Array<{ look: TrainerLookDefinition; progress: TrainerLookProgress }> {
  const lineage = buildOwnedLineageSet(profile, lineageResolver);
  const candidates: Array<{ look: TrainerLookDefinition; progress: TrainerLookProgress }> = [];
  for (const look of TRAINER_LOOKS_CATALOG) {
    if (look.secret || look.source === 'card') continue;
    const progress = evaluateTrainerLookProgress(look, profile, lineageResolver, lineage);
    if (progress.unlocked) continue;
    // Dex bonds with partial progress (>= 50%) or affordable gold looks (>= 80% gold)
    if (
      (look.source === 'dex' && progress.current > 0) ||
      (look.source === 'gold' && progress.ratio >= 0.8)
    ) {
      candidates.push({ look, progress });
    }
  }
  return candidates
    .sort((a, b) => {
      if (a.look.source === 'dex' && b.look.source !== 'dex') return -1;
      if (b.look.source === 'dex' && a.look.source !== 'dex') return 1;
      return b.progress.ratio - a.progress.ratio;
    })
    .slice(0, limit);
}

/**
 * Records a newly defeated canonical trainer sprite on the profile and syncs all
 * derived Trainer Looks and Curated Themes, returning any newly unlocked items.
 */
export function syncProfileLooksAndThemes(
  profile: PlayerProfile,
  options?: {
    newlyDefeatedSprite?: string | null;
    lineageResolver?: SpeciesLineageResolver;
  }
): {
  newlyUnlockedLooks: TrainerLookDefinition[];
  newlyUnlockedThemes: UiThemeDefinition[];
} {
  if (options?.newlyDefeatedSprite) {
    const key = options.newlyDefeatedSprite.trim().toLowerCase();
    if (key) {
      const defeated = new Set((profile.defeatedTrainerSprites ?? []).map((s) => s.toLowerCase()));
      defeated.add(key);
      profile.defeatedTrainerSprites = Array.from(defeated).slice(0, 240);
    }
  }

  const prevLooks = new Set(profile.unlockedLookIds ?? []);
  const nextLooks = getUnlockedLookIds(profile, options?.lineageResolver);
  const newlyUnlockedLooks: TrainerLookDefinition[] = [];
  for (const id of nextLooks) {
    if (!prevLooks.has(id)) {
      const def = getTrainerLookById(id);
      if (def) newlyUnlockedLooks.push(def);
    }
  }
  profile.unlockedLookIds = nextLooks;

  if (profile.equippedLookId && !nextLooks.includes(profile.equippedLookId)) {
    profile.equippedLookId = null;
  }

  const prevThemes = new Set(profile.unlockedThemeIds ?? []);
  const nextThemes = getUnlockedThemeIds(profile);
  const newlyUnlockedThemes: UiThemeDefinition[] = [];
  for (const id of nextThemes) {
    if (!prevThemes.has(id) && id !== 'wooden') {
      const def = UI_THEMES_CATALOG.find((t) => t.id === id);
      if (def) newlyUnlockedThemes.push(def);
    }
  }
  profile.unlockedThemeIds = nextThemes;

  if (
    !profile.equippedThemeId ||
    !VALID_UI_THEME_IDS.has(profile.equippedThemeId) ||
    !nextThemes.includes(profile.equippedThemeId)
  ) {
    profile.equippedThemeId = profile.townStyle ?? 'wooden';
  }

  return { newlyUnlockedLooks, newlyUnlockedThemes };
}
