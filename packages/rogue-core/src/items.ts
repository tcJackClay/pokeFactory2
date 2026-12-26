export interface HeldItemMeta {
  id: string; // Showdown item id, e.g. 'leftovers'
  showdownName: string; // Showdown display name, e.g. 'Leftovers'
  nameZh: string;
  descZh: string;
  price: number;
  tier: 1 | 2 | 3; // 1 = Early, 2 = Mid, 3 = Late/Competitive
  role: 'offensive' | 'defensive' | 'speed' | 'berry' | 'utility' | 'species';
  usageMode?: 'consumable' | 'per_battle';
  speciesIds?: string[]; // Species-specific held items (Light Ball, Thick Club, etc.)
}

// Authentic GBA + EX Held Items Pool (usage-tiered pricing ¥1,000–¥6,800)
export const HELD_ITEMS_CATALOG: HeldItemMeta[] = [
  // ── Berries (POCKET_BERRIES — consumed in battle & auto-requipped from bag) ──
  { id: 'sitrusberry', showdownName: 'Sitrus Berry', nameZh: '文柚果', descZh: 'HP≤50% 时回复 1/4 最大 HP', price: 1000, tier: 1, role: 'berry', usageMode: 'consumable' },
  { id: 'lumberry', showdownName: 'Lum Berry', nameZh: '木子果', descZh: '解除任意异常状态或混乱', price: 1000, tier: 1, role: 'berry', usageMode: 'consumable' },
  { id: 'chestoberry', showdownName: 'Chesto Berry', nameZh: '零余果', descZh: '陷入睡眠时自动苏醒', price: 1000, tier: 1, role: 'berry', usageMode: 'consumable' },
  { id: 'leppaberry', showdownName: 'Leppa Berry', nameZh: '苹野果', descZh: '招式 PP 归零时回复 10 点 PP', price: 1000, tier: 1, role: 'berry', usageMode: 'consumable' },
  { id: 'liechiberry', showdownName: 'Liechi Berry', nameZh: '枝荔果', descZh: 'HP≤25% 时攻击提升 1 级', price: 1200, tier: 2, role: 'berry', usageMode: 'consumable' },
  { id: 'petayaberry', showdownName: 'Petaya Berry', nameZh: '龙火果', descZh: 'HP≤25% 时特攻提升 1 级', price: 1200, tier: 2, role: 'berry', usageMode: 'consumable' },
  { id: 'salacberry', showdownName: 'Salac Berry', nameZh: '沙鳞果', descZh: 'HP≤25% 时速度提升 1 级', price: 1400, tier: 2, role: 'berry', usageMode: 'consumable' },
  { id: 'starfberry', showdownName: 'Starf Berry', nameZh: '星桃果', descZh: 'HP≤25% 时随机一项能力大幅提升 2 级', price: 1600, tier: 3, role: 'berry', usageMode: 'consumable' },
  // 18 Type-Resist Berries (Type Master unlocks & Berry Merchant)
  { id: 'chilanberry', showdownName: 'Chilan Berry', nameZh: '灯浆果', descZh: '受一般系招式攻击时伤害减半', price: 1000, tier: 1, role: 'berry', usageMode: 'consumable' },
  { id: 'occaberry', showdownName: 'Occa Berry', nameZh: '巧可果', descZh: '受效果绝佳的火系招式伤害减半', price: 1100, tier: 2, role: 'berry', usageMode: 'consumable' },
  { id: 'passhoberry', showdownName: 'Passho Berry', nameZh: '千香果', descZh: '受效果绝佳的水系招式伤害减半', price: 1100, tier: 2, role: 'berry', usageMode: 'consumable' },
  { id: 'wacanberry', showdownName: 'Wacan Berry', nameZh: '独木果', descZh: '受效果绝佳的电系招式伤害减半', price: 1100, tier: 2, role: 'berry', usageMode: 'consumable' },
  { id: 'rindoberry', showdownName: 'Rindo Berry', nameZh: '罗子果', descZh: '受效果绝佳的草系招式伤害减半', price: 1100, tier: 2, role: 'berry', usageMode: 'consumable' },
  { id: 'yacheberry', showdownName: 'Yache Berry', nameZh: '番荔果', descZh: '受效果绝佳的冰系招式伤害减半', price: 1200, tier: 2, role: 'berry', usageMode: 'consumable' },
  { id: 'chopleberry', showdownName: 'Chople Berry', nameZh: '莲蒲果', descZh: '受效果绝佳的格斗系招式伤害减半', price: 1100, tier: 2, role: 'berry', usageMode: 'consumable' },
  { id: 'kebiaberry', showdownName: 'Kebia Berry', nameZh: '通通果', descZh: '受效果绝佳的毒系招式伤害减半', price: 1000, tier: 2, role: 'berry', usageMode: 'consumable' },
  { id: 'shucaberry', showdownName: 'Shuca Berry', nameZh: '腰木果', descZh: '受效果绝佳的地面系招式伤害减半', price: 1200, tier: 2, role: 'berry', usageMode: 'consumable' },
  { id: 'cobaberry', showdownName: 'Coba Berry', nameZh: '棱瓜果', descZh: '受效果绝佳的飞行系招式伤害减半', price: 1000, tier: 2, role: 'berry', usageMode: 'consumable' },
  { id: 'payapaberry', showdownName: 'Payapa Berry', nameZh: '福禄果', descZh: '受效果绝佳的超能系招式伤害减半', price: 1000, tier: 2, role: 'berry', usageMode: 'consumable' },
  { id: 'tangaberry', showdownName: 'Tanga Berry', nameZh: '扁樱果', descZh: '受效果绝佳的虫系招式伤害减半', price: 1000, tier: 2, role: 'berry', usageMode: 'consumable' },
  { id: 'chartiberry', showdownName: 'Charti Berry', nameZh: '草蚕果', descZh: '受效果绝佳的岩石系招式伤害减半', price: 1100, tier: 2, role: 'berry', usageMode: 'consumable' },
  { id: 'kasibberry', showdownName: 'Kasib Berry', nameZh: '佛柑果', descZh: '受效果绝佳的幽灵系招式伤害减半', price: 1100, tier: 2, role: 'berry', usageMode: 'consumable' },
  { id: 'habanberry', showdownName: 'Haban Berry', nameZh: '莓榴果', descZh: '受效果绝佳的龙系招式伤害减半', price: 1200, tier: 2, role: 'berry', usageMode: 'consumable' },
  { id: 'colburberry', showdownName: 'Colbur Berry', nameZh: '刺耳果', descZh: '受效果绝佳的恶系招式伤害减半', price: 1100, tier: 2, role: 'berry', usageMode: 'consumable' },
  { id: 'babiriberry', showdownName: 'Babiri Berry', nameZh: '霹霹果', descZh: '受效果绝佳的钢系招式伤害减半', price: 1100, tier: 2, role: 'berry', usageMode: 'consumable' },
  { id: 'roseliberry', showdownName: 'Roseli Berry', nameZh: '洛玫果', descZh: '受效果绝佳的妖精系招式伤害减半', price: 1200, tier: 2, role: 'berry', usageMode: 'consumable' },

  // ── All 18 Type Boosters (+20% type damage) ──
  { id: 'silkscarf', showdownName: 'Silk Scarf', nameZh: '丝绸围巾', descZh: '一般系招式威力提升 20%', price: 1100, tier: 1, role: 'offensive' },
  { id: 'charcoal', showdownName: 'Charcoal', nameZh: '木炭', descZh: '火系招式威力提升 20%', price: 1100, tier: 1, role: 'offensive' },
  { id: 'mysticwater', showdownName: 'Mystic Water', nameZh: '神秘水滴', descZh: '水系招式威力提升 20%', price: 1100, tier: 1, role: 'offensive' },
  { id: 'miracleseed', showdownName: 'Miracle Seed', nameZh: '奇迹种子', descZh: '草系招式威力提升 20%', price: 1100, tier: 1, role: 'offensive' },
  { id: 'magnet', showdownName: 'Magnet', nameZh: '磁铁', descZh: '电系招式威力提升 20%', price: 1100, tier: 1, role: 'offensive' },
  { id: 'nevermeltice', showdownName: 'Never-Melt Ice', nameZh: '不融冰', descZh: '冰系招式威力提升 20%', price: 1100, tier: 1, role: 'offensive' },
  { id: 'blackbelt', showdownName: 'Black Belt', nameZh: '黑带', descZh: '格斗系招式威力提升 20%', price: 1100, tier: 1, role: 'offensive' },
  { id: 'poisonbarb', showdownName: 'Poison Barb', nameZh: '毒针', descZh: '毒系招式威力提升 20%', price: 1100, tier: 1, role: 'offensive' },
  { id: 'softsand', showdownName: 'Soft Sand', nameZh: '柔软沙子', descZh: '地面系招式威力提升 20%', price: 1100, tier: 1, role: 'offensive' },
  { id: 'sharpbeak', showdownName: 'Sharp Beak', nameZh: '锐利鸟嘴', descZh: '飞行系招式威力提升 20%', price: 1100, tier: 1, role: 'offensive' },
  { id: 'twistedspoon', showdownName: 'Twisted Spoon', nameZh: '弯曲汤匙', descZh: '超能系招式威力提升 20%', price: 1100, tier: 1, role: 'offensive' },
  { id: 'silverpowder', showdownName: 'Silver Powder', nameZh: '银粉', descZh: '虫系招式威力提升 20%', price: 1100, tier: 1, role: 'offensive' },
  { id: 'hardstone', showdownName: 'Hard Stone', nameZh: '硬石头', descZh: '岩石系招式威力提升 20%', price: 1100, tier: 1, role: 'offensive' },
  { id: 'spelltag', showdownName: 'Spell Tag', nameZh: '咒术之符', descZh: '幽灵系招式威力提升 20%', price: 1100, tier: 1, role: 'offensive' },
  { id: 'dragonfang', showdownName: 'Dragon Fang', nameZh: '龙之牙', descZh: '龙系招式威力提升 20%', price: 1100, tier: 1, role: 'offensive' },
  { id: 'blackglasses', showdownName: 'Black Glasses', nameZh: '黑色眼镜', descZh: '恶系招式威力提升 20%', price: 1100, tier: 1, role: 'offensive' },
  { id: 'metalcoat', showdownName: 'Metal Coat', nameZh: '金属膜', descZh: '钢系招式威力提升 20%', price: 1100, tier: 1, role: 'offensive' },
  { id: 'fairyfeather', showdownName: 'Fairy Feather', nameZh: '妖精之羽', descZh: '妖精系招式威力提升 20%', price: 1100, tier: 1, role: 'offensive' },

  // ── Tier 1 Utility, Weather/Terrain, Herbs & Species Staples ──
  { id: 'shellbell', showdownName: 'Shell Bell', nameZh: '贝壳之铃', descZh: '造成伤害时回复造成伤害的 1/8 HP', price: 1100, tier: 1, role: 'defensive' },
  { id: 'widelens', showdownName: 'Wide Lens', nameZh: '广角镜', descZh: '招式命中率提升 10%', price: 1200, tier: 1, role: 'utility' },
  { id: 'quickclaw', showdownName: 'Quick Claw', nameZh: '先制之爪', descZh: '每回合 20% 概率抢先出招', price: 1200, tier: 1, role: 'speed' },
  { id: 'scopelens', showdownName: 'Scope Lens', nameZh: '焦点镜', descZh: '招式击中要害等级 +1', price: 1300, tier: 1, role: 'offensive' },
  { id: 'kingsrock', showdownName: "King's Rock", nameZh: '王者之证', descZh: '攻击命中时 10% 概率令对手畏缩', price: 1300, tier: 1, role: 'utility' },
  { id: 'muscleband', showdownName: 'Muscle Band', nameZh: '力量头带', descZh: '物理招式威力提升 10%', price: 1400, tier: 1, role: 'offensive' },
  { id: 'wiseglasses', showdownName: 'Wise Glasses', nameZh: '博识眼镜', descZh: '特殊招式威力提升 10%', price: 1400, tier: 1, role: 'offensive' },
  { id: 'metronome', showdownName: 'Metronome', nameZh: '节拍器', descZh: '连续使用同一招式威力逐次递增', price: 1400, tier: 1, role: 'offensive' },
  { id: 'blacksludge', showdownName: 'Black Sludge', nameZh: '黑色污泥', descZh: '毒系每回合回 1/16 HP；非毒系损 1/8', price: 1500, tier: 1, role: 'defensive' },
  { id: 'airballoon', showdownName: 'Air Balloon', nameZh: '气球', descZh: '免疫地面系招式，受击后破裂', price: 1500, tier: 1, role: 'utility', usageMode: 'per_battle' },
  { id: 'lightclay', showdownName: 'Light Clay', nameZh: '光之黏土', descZh: '光墙/反射壁/极光幕持续回合延长至 8 回合', price: 1500, tier: 1, role: 'defensive' },
  { id: 'whiteherb', showdownName: 'White Herb', nameZh: '白色香草', descZh: '能力降低时立即恢复所有负变化', price: 1600, tier: 1, role: 'utility', usageMode: 'per_battle' },
  { id: 'mentalherb', showdownName: 'Mental Herb', nameZh: '心灵香草', descZh: '解除挑衅/再来一次/定身法/着迷', price: 1400, tier: 1, role: 'utility', usageMode: 'per_battle' },
  { id: 'powerherb', showdownName: 'Power Herb', nameZh: '强力香草', descZh: '蓄力招式无需等待，本回合立即放出', price: 1800, tier: 1, role: 'offensive', usageMode: 'per_battle' },
  { id: 'heatrock', showdownName: 'Heat Rock', nameZh: '炽热岩石', descZh: '大晴天持续回合延长至 8 回合', price: 1300, tier: 1, role: 'utility' },
  { id: 'damprock', showdownName: 'Damp Rock', nameZh: '潮湿岩石', descZh: '求雨持续回合延长至 8 回合', price: 1300, tier: 1, role: 'utility' },
  { id: 'smoothrock', showdownName: 'Smooth Rock', nameZh: '沙沙岩石', descZh: '沙暴持续回合延长至 8 回合', price: 1300, tier: 1, role: 'utility' },
  { id: 'icyrock', showdownName: 'Icy Rock', nameZh: '冰冷岩石', descZh: '冰雹/下雪持续回合延长至 8 回合', price: 1300, tier: 1, role: 'utility' },
  { id: 'amuletcoin', showdownName: 'Amulet Coin', nameZh: '护符金币', descZh: '携带者参战时，训练家战赏金翻倍', price: 2400, tier: 1, role: 'utility' },
  // Species-specific held items
  { id: 'lightball', showdownName: 'Light Ball', nameZh: '电气球', descZh: '皮卡丘携带时攻击与特攻翻倍', price: 1600, tier: 1, role: 'species', speciesIds: ['pikachu'] },
  { id: 'thickclub', showdownName: 'Thick Club', nameZh: '粗骨头', descZh: '卡拉卡拉/嘎啦嘎啦携带时攻击翻倍', price: 1600, tier: 1, role: 'species', speciesIds: ['cubone', 'marowak', 'marowakalola'] },
  { id: 'leek', showdownName: 'Leek', nameZh: '大葱', descZh: '大葱鸭/葱游兵携带时要害等级 +2', price: 1500, tier: 1, role: 'species', speciesIds: ['farfetchd', 'farfetchdgalar', 'sirfetchd'] },
  { id: 'deepseatooth', showdownName: 'Deep Sea Tooth', nameZh: '深海之牙', descZh: '珍珠贝携带时特攻翻倍', price: 1500, tier: 1, role: 'species', speciesIds: ['clamperl'] },
  { id: 'deepseascale', showdownName: 'Deep Sea Scale', nameZh: '深海鳞片', descZh: '珍珠贝携带时特防翻倍', price: 1500, tier: 1, role: 'species', speciesIds: ['clamperl'] },

  // ── Tier 2 (Mid-Game Tactical Gear) ──
  { id: 'heavydutyboots', showdownName: 'Heavy-Duty Boots', nameZh: '厚底靴', descZh: '上场免疫隐形岩、撒菱、毒菱、黏黏网', price: 2400, tier: 2, role: 'utility' },
  { id: 'eviolite', showdownName: 'Eviolite', nameZh: '进化奇石', descZh: '还能进化的宝可梦防御与特防提升 50%', price: 2600, tier: 2, role: 'defensive' },
  { id: 'rockyhelmet', showdownName: 'Rocky Helmet', nameZh: '凸凸头盔', descZh: '受接触攻击时令对手损失 1/6 最大 HP', price: 2600, tier: 2, role: 'defensive' },
  { id: 'expertbelt', showdownName: 'Expert Belt', nameZh: '达人带', descZh: '效果绝佳的招式伤害提升 20%', price: 2600, tier: 2, role: 'offensive' },
  { id: 'weaknesspolicy', showdownName: 'Weakness Policy', nameZh: '弱点保险', descZh: '受效果绝佳攻击时，攻与特攻各 +2 级', price: 2800, tier: 2, role: 'utility', usageMode: 'per_battle' },
  { id: 'flameorb', showdownName: 'Flame Orb', nameZh: '火焰宝珠', descZh: '回合结束令自身灼伤（配合毅力/魔法防守）', price: 2400, tier: 2, role: 'offensive' },
  { id: 'toxicorb', showdownName: 'Toxic Orb', nameZh: '剧毒宝珠', descZh: '回合结束令自身剧毒（配合毒疗/毅力）', price: 2400, tier: 2, role: 'defensive' },
  { id: 'loadeddice', showdownName: 'Loaded Dice', nameZh: '老千骰子', descZh: '2–5 次连续攻击必定命中 4–5 次', price: 2600, tier: 2, role: 'offensive' },
  { id: 'safetygoggles', showdownName: 'Safety Goggles', nameZh: '防尘护目镜', descZh: '免疫沙暴/冰雹伤害及粉类招式', price: 2200, tier: 2, role: 'defensive' },
  { id: 'clearamulet', showdownName: 'Clear Amulet', nameZh: '清净坠饰', descZh: '不会被对手的招式或特性降低能力', price: 2600, tier: 2, role: 'utility' },
  { id: 'covertcloak', showdownName: 'Covert Cloak', nameZh: '密探披风', descZh: '不受对手攻击招式的追加效果影响', price: 2500, tier: 2, role: 'defensive' },
  { id: 'throatspray', showdownName: 'Throat Spray', nameZh: '爽喉喷雾', descZh: '使用声音招式后特攻提升 1 级', price: 2400, tier: 2, role: 'offensive', usageMode: 'per_battle' },
  { id: 'redcard', showdownName: 'Red Card', nameZh: '红牌', descZh: '受攻击后强制令对手退场换人', price: 2200, tier: 2, role: 'utility', usageMode: 'per_battle' },
  { id: 'ejectbutton', showdownName: 'Eject Button', nameZh: '逃脱按键', descZh: '受攻击后立即替换我方后备上场', price: 2200, tier: 2, role: 'utility', usageMode: 'per_battle' },
  { id: 'electricseed', showdownName: 'Electric Seed', nameZh: '电气种子', descZh: '电气场地上场时防御 +1 级', price: 2000, tier: 2, role: 'defensive', usageMode: 'per_battle' },
  { id: 'grassyseed', showdownName: 'Grassy Seed', nameZh: '青草种子', descZh: '青草场地上场时防御 +1 级', price: 2000, tier: 2, role: 'defensive', usageMode: 'per_battle' },
  { id: 'psychicseed', showdownName: 'Psychic Seed', nameZh: '精神种子', descZh: '精神场地上场时特防 +1 级', price: 2000, tier: 2, role: 'defensive', usageMode: 'per_battle' },
  { id: 'mistyseed', showdownName: 'Misty Seed', nameZh: '薄雾种子', descZh: '薄雾场地上场时特防 +1 级', price: 2000, tier: 2, role: 'defensive', usageMode: 'per_battle' },

  // ── Tier 3 (Competitive Endgame Gear) ──
  { id: 'focussash', showdownName: 'Focus Sash', nameZh: '气势披带', descZh: '满血受到致命一击时必定保留 1 点 HP', price: 3800, tier: 3, role: 'utility', usageMode: 'per_battle' },
  { id: 'leftovers', showdownName: 'Leftovers', nameZh: '吃剩的东西', descZh: '每回合结束回复 1/16 最大 HP', price: 4600, tier: 3, role: 'defensive' },
  { id: 'assaultvest', showdownName: 'Assault Vest', nameZh: '突击背心', descZh: '特防提升 50%，但无法使出变化招式', price: 4000, tier: 3, role: 'defensive' },
  { id: 'lifeorb', showdownName: 'Life Orb', nameZh: '生命宝珠', descZh: '攻击伤害提升 30%，命中后损 1/10 最大 HP', price: 4800, tier: 3, role: 'offensive' },
  { id: 'choiceband', showdownName: 'Choice Band', nameZh: '讲究头带', descZh: '攻击提升 50%，上场后仅能使出首个招式', price: 4400, tier: 3, role: 'offensive' },
  { id: 'choicespecs', showdownName: 'Choice Specs', nameZh: '讲究眼镜', descZh: '特攻提升 50%，上场后仅能使出首个招式', price: 4400, tier: 3, role: 'offensive' },
  { id: 'choicescarf', showdownName: 'Choice Scarf', nameZh: '讲究围巾', descZh: '速度提升 50%，上场后仅能使出首个招式', price: 4800, tier: 3, role: 'speed' },
  { id: 'boosterenergy', showdownName: 'Booster Energy', nameZh: '驱劲能量', descZh: '悖谬宝可梦上场立即激活古代活性/夸克充能', price: 4200, tier: 3, role: 'offensive', usageMode: 'per_battle' },
];

export const BERRY_HELD_ITEMS = HELD_ITEMS_CATALOG.filter((it) => it.role === 'berry');
export const NON_BERRY_HELD_ITEMS = HELD_ITEMS_CATALOG.filter((it) => it.role !== 'berry');

export function pickStageHeldItem(stage: number, seed: string): HeldItemMeta {
  const maxTier: 1 | 2 | 3 = stage <= 2 ? 1 : stage <= 4 ? 2 : 3;
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const primaryPool = NON_BERRY_HELD_ITEMS.filter((it) => it.tier === maxTier && it.role !== 'species');
  const fullPool = NON_BERRY_HELD_ITEMS.filter((it) => it.tier <= maxTier && it.role !== 'species');
  const usePrimary = primaryPool.length > 0 && (h % 10) < 7;
  const pool = usePrimary ? primaryPool : fullPool.length > 0 ? fullPool : NON_BERRY_HELD_ITEMS;
  h = (Math.imul(h ^ (h >>> 15), 0x85ebca6b) + 0x9e3779b9) >>> 0;
  return pool[h % pool.length];
}

// ── Authentic GBA Individual Evolution Items (src/rogue_baked.c:1495-1503, ¥2,100 uniform) ──
export interface EvoItemMeta {
  id: string;
  showdownName: string;
  nameZh: string;
  descZh: string;
  price: number;
  isRegional?: boolean;
}

export const EVO_ITEMS_CATALOG: EvoItemMeta[] = [
  { id: 'fire-stone', showdownName: 'Fire Stone', nameZh: '火之石', descZh: '令特定火系/伊布等宝可梦进化', price: 2100 },
  { id: 'water-stone', showdownName: 'Water Stone', nameZh: '水之石', descZh: '令特定水系/伊布等宝可梦进化', price: 2100 },
  { id: 'thunder-stone', showdownName: 'Thunder Stone', nameZh: '雷之石', descZh: '令特定电系/伊布等宝可梦进化', price: 2100 },
  { id: 'leaf-stone', showdownName: 'Leaf Stone', nameZh: '叶之石', descZh: '令特定草系/伊布等宝可梦进化', price: 2100 },
  { id: 'moon-stone', showdownName: 'Moon Stone', nameZh: '月之石', descZh: '令特定宝可梦进化（含月亮伊布等夜间进化）', price: 2100 },
  { id: 'sun-stone', showdownName: 'Sun Stone', nameZh: '日之石', descZh: '令特定宝可梦进化（含太阳伊布等白天进化）', price: 2100 },
  { id: 'shiny-stone', showdownName: 'Shiny Stone', nameZh: '光之石', descZh: '令波克基古、毒蔷薇、波克基斯系等进化', price: 2100 },
  { id: 'dusk-stone', showdownName: 'Dusk Stone', nameZh: '暗之石', descZh: '令黑暗鸦、梦妖、灯火幽灵、双剑鞘等进化', price: 2100 },
  { id: 'dawn-stone', showdownName: 'Dawn Stone', nameZh: '觉醒之石', descZh: '令奇鲁莉安（艾路雷朵）、雪童子（雪妖女）进化', price: 2100 },
  { id: 'ice-stone', showdownName: 'Ice Stone', nameZh: '冰之石', descZh: '令冰系宝可梦与冰伊布进化', price: 2100 },
  { id: 'link-cable', showdownName: 'Linking Cord', nameZh: '连接绳', descZh: '触发通讯交换进化（鬼斯通/勇基拉/豪力/隆隆石等）', price: 2100 },
  { id: 'kings-rock', showdownName: "King's Rock", nameZh: '王者之证(进化)', descZh: '令蚊香君（蚊香蛙皇）、呆呆兽（呆呆王）进化', price: 2100 },
  { id: 'metal-coat', showdownName: 'Metal Coat', nameZh: '金属膜(进化)', descZh: '令大岩蛇（大钢蛇）、飞天螳螂（巨钳螳螂）进化', price: 2100 },
  { id: 'dragon-scale', showdownName: 'Dragon Scale', nameZh: '龙之鳞片', descZh: '令海刺龙进化为刺龙王', price: 2100 },
  { id: 'upgrade', showdownName: 'Up-Grade', nameZh: '升级数据', descZh: '令多边兽进化为多边兽Ⅱ', price: 2100 },
  { id: 'dubious-disc', showdownName: 'Dubious Disc', nameZh: '可疑补丁', descZh: '令多边兽Ⅱ进化为多边兽乙型', price: 2100 },
  { id: 'protector', showdownName: 'Protector', nameZh: '护具', descZh: '令钻角犀兽进化为超甲狂犀', price: 2100 },
  { id: 'electirizer', showdownName: 'Electirizer', nameZh: '电力增幅器', descZh: '令电击兽进化为电击魔兽', price: 2100 },
  { id: 'magmarizer', showdownName: 'Magmarizer', nameZh: '熔岩增幅器', descZh: '令鸭嘴火兽进化为鸭嘴炎兽', price: 2100 },
  { id: 'reaper-cloth', showdownName: 'Reaper Cloth', nameZh: '灵界之布', descZh: '令彷徨夜灵进化为黑夜魔灵', price: 2100 },
  { id: 'prism-scale', showdownName: 'Prism Scale', nameZh: '美丽鳞片', descZh: '令丑丑鱼进化为美纳斯', price: 2100 },
  { id: 'razor-claw', showdownName: 'Razor Claw', nameZh: '锐利之爪', descZh: '令狃拉进化为玛狃拉/大狃拉', price: 2100 },
  { id: 'razor-fang', showdownName: 'Razor Fang', nameZh: '锐利之牙', descZh: '令天蝎进化为天蝎王', price: 2100 },
  { id: 'oval-stone', showdownName: 'Oval Stone', nameZh: '浑圆之石', descZh: '令小福蛋进化为吉利蛋', price: 2100 },
  { id: 'whipped-dream', showdownName: 'Whipped Dream', nameZh: '泡沫奶油', descZh: '令绵绵泡芙进化为胖甜妮', price: 2100 },
  { id: 'sachet', showdownName: 'Sachet', nameZh: '香袋', descZh: '令粉香香进化为芳香精', price: 2100 },
  { id: 'deep-sea-tooth', showdownName: 'Deep Sea Tooth', nameZh: '深海之牙(进化)', descZh: '令珍珠贝进化为猎斑鱼', price: 2100 },
  { id: 'deep-sea-scale', showdownName: 'Deep Sea Scale', nameZh: '深海鳞片(进化)', descZh: '令珍珠贝进化为樱花鱼', price: 2100 },
  { id: 'sweet-apple', showdownName: 'Sweet Apple', nameZh: '甜甜苹果', descZh: '令啃果虫进化为丰蜜龙', price: 2100 },
  { id: 'tart-apple', showdownName: 'Tart Apple', nameZh: '酸酸苹果', descZh: '令啃果虫进化为苹裹龙', price: 2100 },
  { id: 'cracked-pot', showdownName: 'Cracked Pot', nameZh: '破裂茶壶', descZh: '令来悲茶进化为怖思壶', price: 2100 },
  { id: 'galarica-cuff', showdownName: 'Galarica Cuff', nameZh: '伽勒豆蔻手环', descZh: '令伽勒尔呆呆兽进化为伽勒尔呆壳兽', price: 2100 },
  { id: 'galarica-wreath', showdownName: 'Galarica Wreath', nameZh: '伽勒豆蔻花圈', descZh: '令伽勒尔呆呆兽进化为伽勒尔呆呆王', price: 2100 },
  // GBA Custom Regional Artefacts (src/data/rogue_items.h:229-258; Gen 7-9 full support)
  { id: 'alola-stone', showdownName: 'Alola Stone', nameZh: '阿罗拉遗物', descZh: '令皮卡丘/蛋蛋/卡拉卡拉进化为阿罗拉形态', price: 2100, isRegional: true },
  { id: 'galar-stone', showdownName: 'Galar Stone', nameZh: '伽勒尔遗物', descZh: '令瓦斯弹/魔尼尼进化为伽勒尔形态', price: 2100, isRegional: true },
  { id: 'hisui-stone', showdownName: 'Hisui Stone', nameZh: '洗翠遗物', descZh: '令火岩鼠/双刃丸/投羽枭/百合根娃娃/毛头小鹰/黏黏宝/冰宝进化为洗翠形态', price: 2100, isRegional: true },
  // Legends: Arceus & Gen 9 Paldea/DLC Evolution Items
  { id: 'black-augurite', showdownName: 'Black Augurite', nameZh: '黑奇石', descZh: '令飞天螳螂进化为劈斧螳螂', price: 2100 },
  { id: 'peat-block', showdownName: 'Peat Block', nameZh: '泥炭块', descZh: '令圈圈熊进化为月月熊', price: 2100 },
  { id: 'auspicious-armor', showdownName: 'Auspicious Armor', nameZh: '庆祝之铠', descZh: '令炭小侍进化为红莲铠骑', price: 2100 },
  { id: 'malicious-armor', showdownName: 'Malicious Armor', nameZh: '咒术之铠', descZh: '令炭小侍进化为苍炎刃鬼', price: 2100 },
  { id: 'leaders-crest', showdownName: "Leader's Crest", nameZh: '头领凭证', descZh: '令劈斩司令进化为仆刀将军', price: 2100 },
  { id: 'gimmighoul-coin', showdownName: 'Gimmighoul Coin', nameZh: '索财灵硬币', descZh: '令索财灵进化为赛富豪', price: 2100 },
  { id: 'syrupy-apple', showdownName: 'Syrupy Apple', nameZh: '蜜汁苹果', descZh: '令啃果虫进化为裹蜜虫', price: 2100 },
  { id: 'metal-alloy', showdownName: 'Metal Alloy', nameZh: '复合金属', descZh: '令铝钢龙进化为铝钢桥龙', price: 2100 },
  { id: 'unremarkable-teacup', showdownName: 'Unremarkable Teacup', nameZh: '凡作茶碗', descZh: '令斯魔茶进化为来悲粗茶', price: 2100 },
];

// Dual-purpose held items that can also directly trigger evolution from bag.heldItems or equipped mon.item
export const DUAL_EVO_TO_HELD_ITEM_ID: Record<string, string> = {
  'metal-coat': 'metalcoat',
  'kings-rock': 'kingsrock',
  'deep-sea-tooth': 'deepseatooth',
  'deep-sea-scale': 'deepseascale',
  'razor-claw': 'razorclaw',
  'razor-fang': 'razorfang',
  'dragon-scale': 'dragonscale',
};

const LEGACY_EVO_ITEM_META: Record<string, EvoItemMeta> = {
  'masterpiece-teacup': { id: 'unremarkable-teacup', showdownName: 'Masterpiece Teacup', nameZh: '杰作茶碗', descZh: '令真品斯魔茶进化为来悲粗茶', price: 2100 },
};

export function getEvoItemMeta(id: string): EvoItemMeta | undefined {
  if (id === 'evo-stone') {
    return {
      id: 'evo-stone',
      showdownName: 'Evolution Stone',
      nameZh: '通用进化石',
      descZh: '兼容旧存档：可触发任意道具/通讯进化',
      price: 2100,
    };
  }
  return EVO_ITEMS_CATALOG.find((e) => e.id === id) ?? LEGACY_EVO_ITEM_META[id];
}

// ── Authentic GBA EX 50 Permanent Reusable TMs (src/data/party_menu.h:1257-1325) ──
export interface TmCatalogEntry {
  moveId: string;
  nameZh: string;
  type: string;
  power: number;
  descZh: string;
  price: number;
  tier: 1 | 2 | 3;
}

export const TM_CATALOG: TmCatalogEntry[] = [
  // Normal / Utility
  { moveId: 'protect', nameZh: '守住', type: 'Normal', power: 0, descZh: '本回合防住对手攻击（永久复用）', price: 3200, tier: 1 },
  { moveId: 'rapidspin', nameZh: '高速旋转', type: 'Normal', power: 50, descZh: '一般系物攻，清除场地陷阱并提速 +1（永久复用）', price: 3800, tier: 1 },
  { moveId: 'facade', nameZh: '硬撑', type: 'Normal', power: 70, descZh: '异常状态时威力翻倍（永久复用）', price: 3600, tier: 1 },
  { moveId: 'return', nameZh: '报恩', type: 'Normal', power: 102, descZh: '满亲密度威力 102 的一般系稳定物攻（永久复用）', price: 4800, tier: 2 },
  { moveId: 'terablast', nameZh: '太晶爆发', type: 'Normal', power: 80, descZh: '太晶化时变为太晶属性并按更高双攻计算（永久复用）', price: 4600, tier: 2 },
  { moveId: 'bodyslam', nameZh: '泰山压顶', type: 'Normal', power: 85, descZh: '一般系物攻，30% 麻痹（永久复用）', price: 4400, tier: 2 },
  // Fire
  { moveId: 'sunnyday', nameZh: '大晴天', type: 'Fire', power: 0, descZh: '5 回合烈日天气，强化火系（永久复用）', price: 3400, tier: 1 },
  { moveId: 'flamethrower', nameZh: '喷射火焰', type: 'Fire', power: 90, descZh: '火系稳定特攻，10% 灼伤（永久复用）', price: 5400, tier: 3 },
  { moveId: 'overheat', nameZh: '过热', type: 'Fire', power: 130, descZh: '超高威力火系特攻，特攻 -2（永久复用）', price: 6200, tier: 3 },
  { moveId: 'flareblitz', nameZh: '闪焰冲锋', type: 'Fire', power: 120, descZh: '高威力火系物攻，附带反伤（永久复用）', price: 6200, tier: 3 },
  // Water
  { moveId: 'raindance', nameZh: '求雨', type: 'Water', power: 0, descZh: '5 回合雨天，强化水系（永久复用）', price: 3400, tier: 1 },
  { moveId: 'aquajet', nameZh: '水流喷射', type: 'Water', power: 40, descZh: '水系先制 +1 物攻（永久复用）', price: 3600, tier: 1 },
  { moveId: 'flipturn', nameZh: '快速折返', type: 'Water', power: 60, descZh: '水系物攻命中后换人（永久复用）', price: 4800, tier: 2 },
  { moveId: 'surf', nameZh: '冲浪', type: 'Water', power: 90, descZh: '水系高威力全体特攻（永久复用）', price: 5400, tier: 3 },
  // Grass
  { moveId: 'grassyterrain', nameZh: '青草场地', type: 'Grass', power: 0, descZh: '5 回合青草场地，草系增伤回血（永久复用）', price: 3600, tier: 1 },
  { moveId: 'energyball', nameZh: '能量球', type: 'Grass', power: 90, descZh: '草系特攻，10% 降特防（永久复用）', price: 5200, tier: 2 },
  { moveId: 'solarblade', nameZh: '日光刃', type: 'Grass', power: 125, descZh: '蓄力草系高威力物攻，晴天无需蓄力（永久复用）', price: 5400, tier: 2 },
  { moveId: 'leafstorm', nameZh: '飞叶风暴', type: 'Grass', power: 130, descZh: '超高威力草系特攻，特攻 -2（永久复用）', price: 6200, tier: 3 },
  // Electric
  { moveId: 'electricterrain', nameZh: '电气场地', type: 'Electric', power: 0, descZh: '5 回合电气场地，电系增伤且免疫睡眠（永久复用）', price: 3600, tier: 1 },
  { moveId: 'thunderwave', nameZh: '电磁波', type: 'Electric', power: 0, descZh: '令对手陷入麻痹状态（永久复用）', price: 3400, tier: 1 },
  { moveId: 'voltswitch', nameZh: '伏特替换', type: 'Electric', power: 70, descZh: '电系特攻命中后换人（永久复用）', price: 4800, tier: 2 },
  { moveId: 'thunderbolt', nameZh: '十万伏特', type: 'Electric', power: 90, descZh: '电系主力特攻，10% 麻痹（永久复用）', price: 5400, tier: 3 },
  { moveId: 'thunder', nameZh: '打雷', type: 'Electric', power: 110, descZh: '高威力电系特攻，雨天必中（永久复用）', price: 5800, tier: 3 },
  // Ice
  { moveId: 'snowscape', nameZh: '下雪', type: 'Ice', power: 0, descZh: '5 回合雪天，冰系防御提升（永久复用）', price: 3200, tier: 1 },
  { moveId: 'freezedry', nameZh: '冷冻干燥', type: 'Ice', power: 70, descZh: '冰系特攻，对水系效果绝佳（永久复用）', price: 5000, tier: 2 },
  { moveId: 'icebeam', nameZh: '冰冻光束', type: 'Ice', power: 90, descZh: '冰系主力特攻，10% 冰冻（永久复用）', price: 5400, tier: 3 },
  // Fighting
  { moveId: 'brickbreak', nameZh: '劈瓦', type: 'Fighting', power: 75, descZh: '格斗系物攻，击碎光墙反射壁（永久复用）', price: 4200, tier: 2 },
  { moveId: 'bulkup', nameZh: '健美', type: 'Fighting', power: 0, descZh: '自身攻击与防御各 +1 级（永久复用）', price: 4600, tier: 2 },
  { moveId: 'aurasphere', nameZh: '波导弹', type: 'Fighting', power: 80, descZh: '格斗系必中特攻（永久复用）', price: 4800, tier: 2 },
  { moveId: 'closecombat', nameZh: '近身战', type: 'Fighting', power: 120, descZh: '格斗系顶级物攻，双防 -1（永久复用）', price: 6600, tier: 3 },
  // Poison
  { moveId: 'toxicspikes', nameZh: '毒菱', type: 'Poison', power: 0, descZh: '在对手场地撒下毒菱（永久复用）', price: 3800, tier: 1 },
  { moveId: 'crosspoison', nameZh: '十字毒刃', type: 'Poison', power: 70, descZh: '毒系高要害物攻（永久复用）', price: 4200, tier: 2 },
  { moveId: 'sludgebomb', nameZh: '污泥炸弹', type: 'Poison', power: 90, descZh: '毒系特攻，30% 中毒（永久复用）', price: 5200, tier: 3 },
  // Ground
  { moveId: 'bulldoze', nameZh: '重踏', type: 'Ground', power: 60, descZh: '地面系全体物攻，降速 1 级（永久复用）', price: 3600, tier: 1 },
  { moveId: 'earthpower', nameZh: '大地之力', type: 'Ground', power: 90, descZh: '地面系特攻，10% 降特防（永久复用）', price: 5400, tier: 3 },
  { moveId: 'earthquake', nameZh: '地震', type: 'Ground', power: 100, descZh: '地面系顶级物攻（永久复用）', price: 6400, tier: 3 },
  // Flying
  { moveId: 'aerialace', nameZh: '燕返', type: 'Flying', power: 60, descZh: '飞行系必中物攻（永久复用）', price: 3400, tier: 1 },
  { moveId: 'acrobatics', nameZh: '杂技', type: 'Flying', power: 55, descZh: '无携带道具时威力翻倍至 110 的飞行物攻（永久复用）', price: 4600, tier: 2 },
  { moveId: 'tailwind', nameZh: '顺风', type: 'Flying', power: 0, descZh: '4 回合内我方全体速度翻倍（永久复用）', price: 4800, tier: 2 },
  // Psychic
  { moveId: 'psychicterrain', nameZh: '精神场地', type: 'Psychic', power: 0, descZh: '5 回合精神场地，超能增伤且防先制（永久复用）', price: 3600, tier: 1 },
  { moveId: 'trickroom', nameZh: '戏法空间', type: 'Psychic', power: 0, descZh: '5 回合内速度慢者先手（永久复用）', price: 4400, tier: 2 },
  { moveId: 'calmmind', nameZh: '冥想', type: 'Psychic', power: 0, descZh: '自身特攻与特防各 +1 级（永久复用）', price: 5000, tier: 2 },
  { moveId: 'psychic', nameZh: '精神强念', type: 'Psychic', power: 90, descZh: '超能系特攻，10% 降特防（永久复用）', price: 5400, tier: 3 },
  // Bug
  { moveId: 'uturn', nameZh: '急速折返', type: 'Bug', power: 70, descZh: '虫系物攻命中后换人（永久复用）', price: 4800, tier: 2 },
  { moveId: 'xscissor', nameZh: '十字剪', type: 'Bug', power: 80, descZh: '虫系稳定物攻（永久复用）', price: 4400, tier: 2 },
  // Rock
  { moveId: 'sandstorm', nameZh: '沙暴', type: 'Rock', power: 0, descZh: '5 回合沙暴天气，强化岩系特防（永久复用）', price: 3400, tier: 1 },
  { moveId: 'stealthrock', nameZh: '隐形岩', type: 'Rock', power: 0, descZh: '在对手场地撒下岩石陷阱（永久复用）', price: 4600, tier: 2 },
  { moveId: 'stoneedge', nameZh: '尖石攻击', type: 'Rock', power: 100, descZh: '岩石系高要害物攻（永久复用）', price: 5600, tier: 3 },
  // Ghost
  { moveId: 'shadowsneak', nameZh: '影子偷袭', type: 'Ghost', power: 40, descZh: '幽灵系先制 +1 物攻（永久复用）', price: 3600, tier: 1 },
  { moveId: 'shadowball', nameZh: '暗影球', type: 'Ghost', power: 80, descZh: '幽灵系特攻，20% 降特防（永久复用）', price: 5000, tier: 2 },
  // Dark
  { moveId: 'nastyplot', nameZh: '诡计', type: 'Dark', power: 0, descZh: '自身特攻大幅提升 2 级（永久复用）', price: 5200, tier: 2 },
  { moveId: 'darkpulse', nameZh: '恶之波动', type: 'Dark', power: 80, descZh: '恶系特攻，20% 畏缩（永久复用）', price: 5000, tier: 2 },
  // Dragon
  { moveId: 'dragondance', nameZh: '龙之舞', type: 'Dragon', power: 0, descZh: '自身攻击与速度各 +1 级（永久复用）', price: 5600, tier: 3 },
  { moveId: 'outrage', nameZh: '逆鳞', type: 'Dragon', power: 120, descZh: '龙系高威力连续物攻（永久复用）', price: 6000, tier: 3 },
  { moveId: 'dracometeor', nameZh: '流星群', type: 'Dragon', power: 130, descZh: '龙系超高威力特攻，特攻 -2（永久复用）', price: 6200, tier: 3 },
  // Steel
  { moveId: 'ironhead', nameZh: '铁头', type: 'Steel', power: 80, descZh: '钢系物攻，30% 畏缩（永久复用）', price: 5000, tier: 2 },
  { moveId: 'irondefense', nameZh: '铁壁', type: 'Steel', power: 0, descZh: '自身防御大幅提升 2 级（永久复用）', price: 4600, tier: 2 },
  { moveId: 'flashcannon', nameZh: '加农光炮', type: 'Steel', power: 80, descZh: '钢系特攻，10% 降特防（永久复用）', price: 5000, tier: 2 },
  // Fairy
  { moveId: 'mistyterrain', nameZh: '薄雾场地', type: 'Fairy', power: 0, descZh: '5 回合薄雾场地，免疫异常且龙系减半（永久复用）', price: 3600, tier: 1 },
  { moveId: 'dazzlinggleam', nameZh: '魔法闪耀', type: 'Fairy', power: 80, descZh: '妖精系全体特攻（永久复用）', price: 5000, tier: 2 },
  { moveId: 'playrough', nameZh: '嬉闹', type: 'Fairy', power: 90, descZh: '妖精系物攻，10% 降攻（永久复用）', price: 5400, tier: 3 },
  { moveId: 'swordsdance', nameZh: '剑舞', type: 'Normal', power: 0, descZh: '自身攻击大幅提升 2 级（永久复用）', price: 5200, tier: 3 },
];

// ── Authentic GBA Dynamic TR Pool (single-use, 1× move price, 50 rolled deterministically per run) ──
export const TR_CANDIDATE_CATALOG: TmCatalogEntry[] = [
  { moveId: 'rocktomb', nameZh: '岩石封锁', type: 'Rock', power: 60, descZh: '单次 TR：岩石系物攻，降速 1 级', price: 1100, tier: 1 },
  { moveId: 'waterpulse', nameZh: '水之波动', type: 'Water', power: 60, descZh: '单次 TR：水系特攻，20% 混乱', price: 1100, tier: 1 },
  { moveId: 'magicalleaf', nameZh: '魔法叶', type: 'Grass', power: 60, descZh: '单次 TR：草系必中特攻', price: 1100, tier: 1 },
  { moveId: 'mudshot', nameZh: '泥巴射击', type: 'Ground', power: 55, descZh: '单次 TR：地面系特攻，降速 1 级', price: 1100, tier: 1 },
  { moveId: 'electroweb', nameZh: '电网', type: 'Electric', power: 55, descZh: '单次 TR：电系全体特攻，降速 1 级', price: 1200, tier: 1 },
  { moveId: 'flamecharge', nameZh: '蓄能焰袭', type: 'Fire', power: 50, descZh: '单次 TR：火系物攻，自身速度 +1', price: 1200, tier: 1 },
  { moveId: 'snarl', nameZh: '大声咆哮', type: 'Dark', power: 55, descZh: '单次 TR：恶系全体特攻，降对手特攻', price: 1200, tier: 1 },
  { moveId: 'icywind', nameZh: '冰冻之风', type: 'Ice', power: 55, descZh: '单次 TR：冰系全体特攻，降速 1 级', price: 1200, tier: 1 },
  { moveId: 'lowsweep', nameZh: '下盘踢', type: 'Fighting', power: 65, descZh: '单次 TR：格斗系物攻，降速 1 级', price: 1200, tier: 1 },
  { moveId: 'venoshock', nameZh: '毒液冲击', type: 'Poison', power: 65, descZh: '单次 TR：中毒目标威力翻倍', price: 1200, tier: 1 },
  { moveId: 'willowisp', nameZh: '鬼火', type: 'Fire', power: 0, descZh: '单次 TR：令对手灼伤，物攻减半', price: 1500, tier: 1 },
  { moveId: 'toxic', nameZh: '剧毒', type: 'Poison', power: 0, descZh: '单次 TR：令对手陷入剧毒', price: 1600, tier: 1 },
  { moveId: 'taunt', nameZh: '挑衅', type: 'Dark', power: 0, descZh: '单次 TR：3 回合封锁对手变化招式', price: 1500, tier: 1 },
  { moveId: 'encore', nameZh: '再来一次', type: 'Normal', power: 0, descZh: '单次 TR：锁定对手重复上一个招式', price: 1600, tier: 1 },
  { moveId: 'lightscreen', nameZh: '光墙', type: 'Psychic', power: 0, descZh: '单次 TR：5 回合减轻我方特攻伤害', price: 1400, tier: 1 },
  { moveId: 'reflect', nameZh: '反射壁', type: 'Psychic', power: 0, descZh: '单次 TR：5 回合减轻我方物攻伤害', price: 1400, tier: 1 },
  { moveId: 'substitute', nameZh: '替身', type: 'Normal', power: 0, descZh: '单次 TR：消耗 1/4 HP 制造替身', price: 1800, tier: 1 },
  { moveId: 'roost', nameZh: '羽栖', type: 'Flying', power: 0, descZh: '单次 TR：回复一半最大 HP', price: 1800, tier: 2 },
  { moveId: 'recover', nameZh: '自我再生', type: 'Normal', power: 0, descZh: '单次 TR：回复一半最大 HP', price: 1900, tier: 2 },
  { moveId: 'defog', nameZh: '清除浓雾', type: 'Flying', power: 0, descZh: '单次 TR：清除双方场地钉子与墙', price: 1500, tier: 1 },
  { moveId: 'spikes', nameZh: '撒菱', type: 'Ground', power: 0, descZh: '单次 TR：在对手场地撒下撒菱（最多 3 层）', price: 1600, tier: 2 },
  { moveId: 'rockslide', nameZh: '岩崩', type: 'Rock', power: 75, descZh: '单次 TR：岩石系全体物攻，20% 畏缩', price: 1600, tier: 2 },
  { moveId: 'scald', nameZh: '热水', type: 'Water', power: 80, descZh: '单次 TR：水系特攻，30% 灼伤', price: 2100, tier: 2 },
  { moveId: 'liquidation', nameZh: '水流裂破', type: 'Water', power: 85, descZh: '单次 TR：水系物攻，20% 降防', price: 1800, tier: 2 },
  { moveId: 'waterfall', nameZh: '攀瀑', type: 'Water', power: 80, descZh: '单次 TR：水系物攻，20% 畏缩', price: 1700, tier: 2 },
  { moveId: 'wavecrash', nameZh: '波动冲', type: 'Water', power: 120, descZh: '单次 TR：水系超高威力物攻，附带反伤', price: 2100, tier: 3 },
  { moveId: 'hydropump', nameZh: '水炮', type: 'Water', power: 110, descZh: '单次 TR：水系高威力特攻', price: 2000, tier: 3 },
  { moveId: 'fireblast', nameZh: '大字爆炎', type: 'Fire', power: 110, descZh: '单次 TR：火系高威力特攻', price: 2000, tier: 3 },
  { moveId: 'heatwave', nameZh: '热风', type: 'Fire', power: 95, descZh: '单次 TR：火系敌方全体特攻', price: 2000, tier: 2 },
  { moveId: 'firepunch', nameZh: '火焰拳', type: 'Fire', power: 75, descZh: '单次 TR：火系物攻，10% 灼伤', price: 1600, tier: 2 },
  { moveId: 'icepunch', nameZh: '冰冻拳', type: 'Ice', power: 75, descZh: '单次 TR：冰系物攻，10% 冰冻', price: 1600, tier: 2 },
  { moveId: 'thunderpunch', nameZh: '雷电拳', type: 'Electric', power: 75, descZh: '单次 TR：电系物攻，10% 麻痹', price: 1600, tier: 2 },
  { moveId: 'gigadrain', nameZh: '终极吸取', type: 'Grass', power: 75, descZh: '单次 TR：草系特攻，回复伤害一半 HP', price: 1800, tier: 2 },
  { moveId: 'leafblade', nameZh: '叶刃', type: 'Grass', power: 90, descZh: '单次 TR：草系高要害物攻', price: 1900, tier: 2 },
  { moveId: 'powerwhip', nameZh: '强力鞭打', type: 'Grass', power: 120, descZh: '单次 TR：草系高威力物攻', price: 2100, tier: 3 },
  { moveId: 'wildcharge', nameZh: '疯狂伏特', type: 'Electric', power: 90, descZh: '单次 TR：电系物攻，附带反伤', price: 1700, tier: 2 },
  { moveId: 'blizzard', nameZh: '暴风雪', type: 'Ice', power: 110, descZh: '单次 TR：冰系全体特攻，雪天必中', price: 2100, tier: 3 },
  { moveId: 'iciclecrash', nameZh: '冰柱坠击', type: 'Ice', power: 85, descZh: '单次 TR：冰系物攻，30% 畏缩', price: 1800, tier: 2 },
  { moveId: 'drainpunch', nameZh: '吸取拳', type: 'Fighting', power: 75, descZh: '单次 TR：格斗物攻，回复伤害一半 HP', price: 1900, tier: 2 },
  { moveId: 'focusblast', nameZh: '真气弹', type: 'Fighting', power: 120, descZh: '单次 TR：格斗系高威力特攻', price: 2000, tier: 3 },
  { moveId: 'superpower', nameZh: '蛮力', type: 'Fighting', power: 120, descZh: '单次 TR：格斗物攻，攻防 -1', price: 2000, tier: 3 },
  { moveId: 'bodypress', nameZh: '扑击', type: 'Fighting', power: 80, descZh: '单次 TR：按自身防御力计算格斗伤害', price: 2000, tier: 2 },
  { moveId: 'poisonjab', nameZh: '毒击', type: 'Poison', power: 80, descZh: '单次 TR：毒系物攻，30% 中毒', price: 1700, tier: 2 },
  { moveId: 'gunkshot', nameZh: '垃圾射击', type: 'Poison', power: 120, descZh: '单次 TR：毒系超高威力物攻', price: 2100, tier: 3 },
  { moveId: 'highhorsepower', nameZh: '十万马力', type: 'Ground', power: 95, descZh: '单次 TR：地面系单体物攻（不误伤队友）', price: 2000, tier: 2 },
  { moveId: 'bravebird', nameZh: '勇鸟猛攻', type: 'Flying', power: 120, descZh: '单次 TR：飞行系高威力物攻', price: 2100, tier: 3 },
  { moveId: 'airslash', nameZh: '空气之刃', type: 'Flying', power: 75, descZh: '单次 TR：飞行系特攻，30% 畏缩', price: 1700, tier: 2 },
  { moveId: 'hurricane', nameZh: '暴风', type: 'Flying', power: 110, descZh: '单次 TR：飞行系高威力特攻，雨天必中', price: 2000, tier: 3 },
  { moveId: 'psyshock', nameZh: '精神冲击', type: 'Psychic', power: 80, descZh: '单次 TR：按对手物防计算的超能特攻', price: 1900, tier: 2 },
  { moveId: 'zenheadbutt', nameZh: '意念头锤', type: 'Psychic', power: 80, descZh: '单次 TR：超能系物攻，20% 畏缩', price: 1700, tier: 2 },
  { moveId: 'bugbuzz', nameZh: '虫鸣', type: 'Bug', power: 90, descZh: '单次 TR：虫系穿透声音特攻', price: 1800, tier: 2 },
  { moveId: 'leechlife', nameZh: '吸血', type: 'Bug', power: 80, descZh: '单次 TR：虫系物攻，回复伤害一半 HP', price: 1800, tier: 2 },
  { moveId: 'powergem', nameZh: '力量宝石', type: 'Rock', power: 80, descZh: '单次 TR：岩石系稳定特攻', price: 1700, tier: 2 },
  { moveId: 'shadowclaw', nameZh: '暗影爪', type: 'Ghost', power: 70, descZh: '单次 TR：幽灵系高要害物攻', price: 1600, tier: 2 },
  { moveId: 'poltergeist', nameZh: '灵骚', type: 'Ghost', power: 110, descZh: '单次 TR：对携带道具对手超高幽灵物攻', price: 2100, tier: 3 },
  { moveId: 'crunch', nameZh: '咬碎', type: 'Dark', power: 80, descZh: '单次 TR：恶系物攻，20% 降防', price: 1700, tier: 2 },
  { moveId: 'knockoff', nameZh: '拍落', type: 'Dark', power: 65, descZh: '单次 TR：打落对手携带道具并增伤 50%', price: 2200, tier: 2 },
  { moveId: 'suckerpunch', nameZh: '突袭', type: 'Dark', power: 70, descZh: '单次 TR：恶系先制 +1 物攻', price: 2000, tier: 2 },
  { moveId: 'dragonclaw', nameZh: '龙爪', type: 'Dragon', power: 80, descZh: '单次 TR：龙系稳定物攻', price: 1700, tier: 2 },
  { moveId: 'dragonpulse', nameZh: '龙之波动', type: 'Dragon', power: 85, descZh: '单次 TR：龙系稳定特攻', price: 1800, tier: 2 },
  { moveId: 'heavyslam', nameZh: '重磅冲撞', type: 'Steel', power: 100, descZh: '单次 TR：按体重差计算的钢系物攻', price: 1800, tier: 2 },
  { moveId: 'moonblast', nameZh: '月亮之力', type: 'Fairy', power: 95, descZh: '单次 TR：妖精系顶级特攻，30% 降特攻', price: 2200, tier: 3 },
  { moveId: 'agility', nameZh: '高速移动', type: 'Psychic', power: 0, descZh: '单次 TR：自身速度大幅提升 2 级', price: 1600, tier: 2 },
  { moveId: 'hypervoice', nameZh: '巨声', type: 'Normal', power: 90, descZh: '单次 TR：穿透替身的全体声音特攻', price: 1900, tier: 2 },
  // High-frequency competitive variable/multi-hit/priority TR staples
  { moveId: 'foulplay', nameZh: '欺诈', type: 'Dark', power: 95, descZh: '单次 TR：借用对手物攻计算的恶系物攻', price: 2000, tier: 2 },
  { moveId: 'grassknot', nameZh: '打草结', type: 'Grass', power: 0, descZh: '单次 TR：按对手体重计算威力的草系特攻', price: 1700, tier: 2 },
  { moveId: 'lowkick', nameZh: '踢倒', type: 'Fighting', power: 0, descZh: '单次 TR：按对手体重计算威力的格斗物攻', price: 1700, tier: 2 },
  { moveId: 'tripleaxel', nameZh: '三旋击', type: 'Ice', power: 20, descZh: '单次 TR：递增 3 连击冰系物攻（满中 120 威）', price: 2100, tier: 3 },
  { moveId: 'scaleshot', nameZh: '鳞射', type: 'Dragon', power: 25, descZh: '单次 TR：2~5 连击龙系物攻，提速 +1 降防 -1', price: 2000, tier: 2 },
  { moveId: 'rockblast', nameZh: '岩石爆击', type: 'Rock', power: 25, descZh: '单次 TR：2~5 连击岩石物攻，破替身披带', price: 1600, tier: 2 },
  { moveId: 'bulletseed', nameZh: '种子机关枪', type: 'Grass', power: 25, descZh: '单次 TR：2~5 连击草系物攻，破替身披带', price: 1600, tier: 2 },
  { moveId: 'iciclespear', nameZh: '冰锥', type: 'Ice', power: 25, descZh: '单次 TR：2~5 连击冰系物攻，破替身披带', price: 1600, tier: 2 },
  { moveId: 'dualwingbeat', nameZh: '双翼', type: 'Flying', power: 40, descZh: '单次 TR：2 连击飞行物攻，破替身披带', price: 1700, tier: 2 },
  { moveId: 'storedpower', nameZh: '辅助力量', type: 'Psychic', power: 20, descZh: '单次 TR：每提升 1 级能力威力 +20 的超能特攻', price: 1900, tier: 2 },
  { moveId: 'weatherball', nameZh: '气象球', type: 'Normal', power: 50, descZh: '单次 TR：天气下威力翻倍至 100 并随天气变属性', price: 1700, tier: 2 },
  { moveId: 'drainingkiss', nameZh: '吸取之吻', type: 'Fairy', power: 50, descZh: '单次 TR：妖精系特攻，回复伤害 75% HP', price: 1600, tier: 1 },
  { moveId: 'grassyglide', nameZh: '青草滑梯', type: 'Grass', power: 55, descZh: '单次 TR：青草场地先制 +1 的草系物攻', price: 1800, tier: 2 },
  { moveId: 'trailblaze', nameZh: '起草', type: 'Grass', power: 50, descZh: '单次 TR：草系物攻，自身速度 +1', price: 1400, tier: 1 },
  { moveId: 'iceshard', nameZh: '冰砾', type: 'Ice', power: 40, descZh: '单次 TR：冰系先制 +1 物攻', price: 1600, tier: 1 },
  { moveId: 'bulletpunch', nameZh: '子弹拳', type: 'Steel', power: 40, descZh: '单次 TR：钢系先制 +1 物攻', price: 1700, tier: 1 },
  { moveId: 'doubleedge', nameZh: '舍身冲撞', type: 'Normal', power: 120, descZh: '单次 TR：高威力一般系物攻，附带反伤', price: 1900, tier: 2 },
  { moveId: 'icespinner', nameZh: '冰旋', type: 'Ice', power: 80, descZh: '单次 TR：冰系稳定物攻，同时清除场地', price: 1800, tier: 2 },
  { moveId: 'psychicfangs', nameZh: '精神之牙', type: 'Psychic', power: 85, descZh: '单次 TR：超能系物攻，击碎光墙与反射壁', price: 1800, tier: 2 },
  { moveId: 'stompingtantrum', nameZh: '跺脚', type: 'Ground', power: 75, descZh: '单次 TR：地面系单体物攻，上回合未中则翻倍', price: 1700, tier: 2 },
  { moveId: 'sludgewave', nameZh: '污泥波', type: 'Poison', power: 95, descZh: '单次 TR：毒系高威力全体特攻', price: 1900, tier: 2 },
  { moveId: 'seedbomb', nameZh: '种子炸弹', type: 'Grass', power: 80, descZh: '单次 TR：草系稳定物攻', price: 1700, tier: 2 },
  { moveId: 'trick', nameZh: '戏法', type: 'Psychic', power: 0, descZh: '单次 TR：与对手互换携带道具', price: 1600, tier: 2 },
  { moveId: 'helpinghand', nameZh: '帮助', type: 'Normal', power: 0, descZh: '单次 TR：双打神技，本回合队友招式威力 1.5×', price: 1500, tier: 1 },
  { moveId: 'rest', nameZh: '睡觉', type: 'Psychic', power: 0, descZh: '单次 TR：睡 2 回合并回满 HP 与异常状态', price: 1600, tier: 1 },
];

export function rollRunTrPool(seed: string): string[] {
  let h = 2166136261 >>> 0;
  const s = `${seed}-TR-POOL-50`;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const pool = [...TR_CANDIDATE_CATALOG];
  for (let i = pool.length - 1; i > 0; i--) {
    h = (Math.imul(h ^ (h >>> 15), 0x85ebca6b) + 0x9e3779b9) >>> 0;
    const j = h % (i + 1);
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, 50).map((m) => m.moveId);
}

export const PERMANENT_TM_MOVE_IDS: ReadonlySet<string> = new Set(TM_CATALOG.map((m) => m.moveId));

/**
 * Authentic GBA Emerald Rogue exclusion rule (src/party_menu.c:2043 + src/rogue_controller.c:9292):
 * - In Hub (no active run TR pool): only the fixed permanent TMs are excluded from the Move Tutor.
 * - In Run: both fixed permanent TMs and the current run's 50 dynamic TRs are excluded from the
 *   Move Tutor (they are sold in TM/TR shops instead), while every other learnable move is teachable.
 */
export function buildTutorExcludeSet(runTrPool?: readonly string[] | null): ReadonlySet<string> {
  if (!runTrPool || runTrPool.length === 0) return PERMANENT_TM_MOVE_IDS;
  const set = new Set<string>(PERMANENT_TM_MOVE_IDS);
  for (const id of runTrPool) {
    if (typeof id === 'string' && id) set.add(id.toLowerCase().replace(/[^a-z0-9]/g, ''));
  }
  return set;
}

export function getTmOrTrMeta(moveId: string): TmCatalogEntry | undefined {
  const k = moveId.toLowerCase().replace(/[^a-z0-9]/g, '');
  return TM_CATALOG.find((m) => m.moveId === k) ?? TR_CANDIDATE_CATALOG.find((m) => m.moveId === k);
}

export const VALID_NATURE_NAMES = [
  'Hardy', 'Lonely', 'Brave', 'Adamant', 'Naughty',
  'Bold', 'Docile', 'Relaxed', 'Impish', 'Lax',
  'Timid', 'Hasty', 'Serious', 'Jolly', 'Naive',
  'Modest', 'Mild', 'Quiet', 'Bashful', 'Rash',
  'Calm', 'Gentle', 'Sassy', 'Careful', 'Quirky',
] as const;

export type NatureName = (typeof VALID_NATURE_NAMES)[number];

const VALID_NATURE_SET: ReadonlySet<string> = new Set(VALID_NATURE_NAMES);

export function isValidNatureName(nature: unknown): nature is NatureName {
  return typeof nature === 'string' && VALID_NATURE_SET.has(nature);
}

export interface NatureMintMeta {
  nature: NatureName;
  nameZh: string;
  shortLabelZh: string;
  descZh: string;
  price: number;
  popular?: boolean;
}

/**
 * All 21 official Pokémon Nature Mints (20 stat-modifying + 1 Serious Mint for neutral stats).
 * Ordered with the 8 most popular competitive natures first (`popular: true`),
 * followed by Trick Room (-Spe), Mixed/Hybrid (-Def/-SpD), and Neutral (Serious).
 */
export const NATURE_MINTS_CATALOG: NatureMintMeta[] = [
  // Top 8 popular competitive natures
  { nature: 'Adamant', nameZh: '固执薄荷', shortLabelZh: '固执(+攻-特)', descZh: '改为固执性格（攻击+ / 特攻-）', price: 1500, popular: true },
  { nature: 'Jolly', nameZh: '爽朗薄荷', shortLabelZh: '爽朗(+速-特)', descZh: '改为爽朗性格（速度+ / 特攻-）', price: 1500, popular: true },
  { nature: 'Modest', nameZh: '内敛薄荷', shortLabelZh: '内敛(+特-攻)', descZh: '改为内敛性格（特攻+ / 攻击-）', price: 1500, popular: true },
  { nature: 'Timid', nameZh: '胆小薄荷', shortLabelZh: '胆小(+速-攻)', descZh: '改为胆小性格（速度+ / 攻击-）', price: 1500, popular: true },
  { nature: 'Bold', nameZh: '大胆薄荷', shortLabelZh: '大胆(+防-攻)', descZh: '改为大胆性格（防御+ / 攻击-）', price: 1500, popular: true },
  { nature: 'Calm', nameZh: '温和薄荷', shortLabelZh: '温和(+特防-攻)', descZh: '改为温和性格（特防+ / 攻击-）', price: 1500, popular: true },
  { nature: 'Impish', nameZh: '淘气薄荷', shortLabelZh: '淘气(+防-特)', descZh: '改为淘气性格（防御+ / 特攻-）', price: 1500, popular: true },
  { nature: 'Careful', nameZh: '慎重薄荷', shortLabelZh: '慎重(+特防-特)', descZh: '改为慎重性格（特防+ / 特攻-）', price: 1500, popular: true },
  // Trick Room / slow bulky (-Spe)
  { nature: 'Brave', nameZh: '勇敢薄荷', shortLabelZh: '勇敢(+攻-速)', descZh: '改为勇敢性格（攻击+ / 速度-）', price: 1500 },
  { nature: 'Quiet', nameZh: '冷静薄荷', shortLabelZh: '冷静(+特-速)', descZh: '改为冷静性格（特攻+ / 速度-）', price: 1500 },
  { nature: 'Relaxed', nameZh: '悠闲薄荷', shortLabelZh: '悠闲(+防-速)', descZh: '改为悠闲性格（防御+ / 速度-）', price: 1500 },
  { nature: 'Sassy', nameZh: '自大薄荷', shortLabelZh: '自大(+特防-速)', descZh: '改为自大性格（特防+ / 速度-）', price: 1500 },
  // Mixed / fast hybrid (-Def / -SpD)
  { nature: 'Hasty', nameZh: '急躁薄荷', shortLabelZh: '急躁(+速-防)', descZh: '改为急躁性格（速度+ / 防御-）', price: 1500 },
  { nature: 'Naive', nameZh: '天真薄荷', shortLabelZh: '天真(+速-特防)', descZh: '改为天真性格（速度+ / 特防-）', price: 1500 },
  { nature: 'Naughty', nameZh: '顽皮薄荷', shortLabelZh: '顽皮(+攻-特防)', descZh: '改为顽皮性格（攻击+ / 特防-）', price: 1500 },
  { nature: 'Rash', nameZh: '马虎薄荷', shortLabelZh: '马虎(+特-特防)', descZh: '改为马虎性格（特攻+ / 特防-）', price: 1500 },
  { nature: 'Lonely', nameZh: '怕寂寞薄荷', shortLabelZh: '怕寂寞(+攻-防)', descZh: '改为怕寂寞性格（攻击+ / 防御-）', price: 1500 },
  { nature: 'Mild', nameZh: '慢吞吞薄荷', shortLabelZh: '慢吞吞(+特-防)', descZh: '改为慢吞吞性格（特攻+ / 防御-）', price: 1500 },
  { nature: 'Lax', nameZh: '乐天薄荷', shortLabelZh: '乐天(+防-特防)', descZh: '改为乐天性格（防御+ / 特防-）', price: 1500 },
  { nature: 'Gentle', nameZh: '温顺薄荷', shortLabelZh: '温顺(+特防-防)', descZh: '改为温顺性格（特防+ / 防御-）', price: 1500 },
  // Neutral
  { nature: 'Serious', nameZh: '认真薄荷', shortLabelZh: '认真(无修正)', descZh: '改为认真性格（全能力无增减）', price: 1500 },
];

export interface MegaStoneMeta {
  id: string; // Showdown item id, e.g. 'charizarditex'
  showdownName: string; // Showdown item name, e.g. 'Charizardite X'
  speciesId: string; // Primary base species id, e.g. 'charizard'
  speciesIds?: string[]; // Additional directly mega-evolving alt base forms (e.g. 'meowsticf', 'tatsugiridroopy')
  lineageIds: string[]; // Pre-evos + base
  nameZh: string;
  descZh: string;
  price: number;
}

// 47 Mega Stones + Primal Red Orb & Blue Orb (GBA rogue_controller.c:2421-2427)
export const MEGA_STONES_CATALOG: MegaStoneMeta[] = [
  { id: 'venusaurite', showdownName: 'Venusaurite', speciesId: 'venusaur', lineageIds: ['bulbasaur', 'ivysaur', 'venusaur'], nameZh: '妙蛙花进化石', descZh: '妙蛙花携带后可超级进化', price: 8000 },
  { id: 'charizarditex', showdownName: 'Charizardite X', speciesId: 'charizard', lineageIds: ['charmander', 'charmeleon', 'charizard'], nameZh: '喷火龙进化石X', descZh: '喷火龙携带后超级进化为X形态', price: 8000 },
  { id: 'charizarditey', showdownName: 'Charizardite Y', speciesId: 'charizard', lineageIds: ['charmander', 'charmeleon', 'charizard'], nameZh: '喷火龙进化石Y', descZh: '喷火龙携带后超级进化为Y形态', price: 8000 },
  { id: 'blastoisinite', showdownName: 'Blastoisinite', speciesId: 'blastoise', lineageIds: ['squirtle', 'wartortle', 'blastoise'], nameZh: '水箭龟进化石', descZh: '水箭龟携带后可超级进化', price: 8000 },
  { id: 'sceptilite', showdownName: 'Sceptilite', speciesId: 'sceptile', lineageIds: ['treecko', 'grovyle', 'sceptile'], nameZh: '蜥蜴王进化石', descZh: '蜥蜴王携带后可超级进化', price: 8000 },
  { id: 'blazikenite', showdownName: 'Blazikenite', speciesId: 'blaziken', lineageIds: ['torchic', 'combusken', 'blaziken'], nameZh: '火焰鸡进化石', descZh: '火焰鸡携带后可超级进化', price: 8000 },
  { id: 'swampertite', showdownName: 'Swampertite', speciesId: 'swampert', lineageIds: ['mudkip', 'marshtomp', 'swampert'], nameZh: '巨沼怪进化石', descZh: '巨沼怪携带后可超级进化', price: 8000 },
  { id: 'gardevoirite', showdownName: 'Gardevoirite', speciesId: 'gardevoir', lineageIds: ['ralts', 'kirlia', 'gardevoir'], nameZh: '沙奈朵进化石', descZh: '沙奈朵携带后可超级进化', price: 8000 },
  { id: 'galladite', showdownName: 'Galladite', speciesId: 'gallade', lineageIds: ['ralts', 'kirlia', 'gallade'], nameZh: '艾路雷朵进化石', descZh: '艾路雷朵携带后可超级进化', price: 8000 },
  { id: 'lucarionite', showdownName: 'Lucarionite', speciesId: 'lucario', lineageIds: ['riolu', 'lucario'], nameZh: '路卡利欧进化石', descZh: '路卡利欧携带后可超级进化', price: 8000 },
  { id: 'garchompite', showdownName: 'Garchompite', speciesId: 'garchomp', lineageIds: ['gible', 'gabite', 'garchomp'], nameZh: '烈咬陆鲨进化石', descZh: '烈咬陆鲨携带后可超级进化', price: 8000 },
  { id: 'metagrossite', showdownName: 'Metagrossite', speciesId: 'metagross', lineageIds: ['beldum', 'metang', 'metagross'], nameZh: '巨金怪进化石', descZh: '巨金怪携带后可超级进化', price: 8000 },
  { id: 'salamencite', showdownName: 'Salamencite', speciesId: 'salamence', lineageIds: ['bagon', 'shelgon', 'salamence'], nameZh: '暴飞龙进化石', descZh: '暴飞龙携带后可超级进化', price: 8000 },
  { id: 'gengarite', showdownName: 'Gengarite', speciesId: 'gengar', lineageIds: ['gastly', 'haunter', 'gengar'], nameZh: '耿鬼进化石', descZh: '耿鬼携带后可超级进化', price: 8000 },
  { id: 'alakazite', showdownName: 'Alakazite', speciesId: 'alakazam', lineageIds: ['abra', 'kadabra', 'alakazam'], nameZh: '胡地进化石', descZh: '胡地携带后可超级进化', price: 8000 },
  { id: 'scizorite', showdownName: 'Scizorite', speciesId: 'scizor', lineageIds: ['scyther', 'scizor'], nameZh: '巨钳螳螂进化石', descZh: '巨钳螳螂携带后可超级进化', price: 8000 },
  { id: 'tyranitarite', showdownName: 'Tyranitarite', speciesId: 'tyranitar', lineageIds: ['larvitar', 'pupitar', 'tyranitar'], nameZh: '班基拉斯进化石', descZh: '班基拉斯携带后可超级进化', price: 8000 },
  { id: 'gyaradosite', showdownName: 'Gyaradosite', speciesId: 'gyarados', lineageIds: ['magikarp', 'gyarados'], nameZh: '暴鲤龙进化石', descZh: '暴鲤龙携带后可超级进化', price: 8000 },
  { id: 'absolite', showdownName: 'Absolite', speciesId: 'absol', lineageIds: ['absol'], nameZh: '阿勃梭鲁进化石', descZh: '阿勃梭鲁携带后可超级进化', price: 8000 },
  { id: 'mawilite', showdownName: 'Mawilite', speciesId: 'mawile', lineageIds: ['mawile'], nameZh: '大嘴娃进化石', descZh: '大嘴娃携带后可超级进化', price: 8000 },
  { id: 'kangaskhanite', showdownName: 'Kangaskhanite', speciesId: 'kangaskhan', lineageIds: ['kangaskhan'], nameZh: '袋兽进化石', descZh: '袋兽携带后可超级进化', price: 8000 },
  { id: 'aggronite', showdownName: 'Aggronite', speciesId: 'aggron', lineageIds: ['aron', 'lairon', 'aggron'], nameZh: '波士可多拉进化石', descZh: '波士可多拉携带后可超级进化', price: 8000 },
  { id: 'altarianite', showdownName: 'Altarianite', speciesId: 'altaria', lineageIds: ['swablu', 'altaria'], nameZh: '七夕青鸟进化石', descZh: '七夕青鸟携带后可超级进化', price: 8000 },
  { id: 'lopunnite', showdownName: 'Lopunnite', speciesId: 'lopunny', lineageIds: ['buneary', 'lopunny'], nameZh: '长耳兔进化石', descZh: '长耳兔携带后可超级进化', price: 8000 },
  { id: 'sablenite', showdownName: 'Sablenite', speciesId: 'sableye', lineageIds: ['sableye'], nameZh: '勾魂眼进化石', descZh: '勾魂眼携带后可超级进化', price: 8000 },
  { id: 'medichamite', showdownName: 'Medichamite', speciesId: 'medicham', lineageIds: ['meditite', 'medicham'], nameZh: '恰雷姆进化石', descZh: '恰雷姆携带后可超级进化', price: 8000 },
  { id: 'manectite', showdownName: 'Manectite', speciesId: 'manectric', lineageIds: ['electrike', 'manectric'], nameZh: '雷电兽进化石', descZh: '雷电兽携带后可超级进化', price: 8000 },
  { id: 'sharpedonite', showdownName: 'Sharpedonite', speciesId: 'sharpedo', lineageIds: ['carvanha', 'sharpedo'], nameZh: '巨牙鲨进化石', descZh: '巨牙鲨携带后可超级进化', price: 8000 },
  { id: 'cameruptite', showdownName: 'Cameruptite', speciesId: 'camerupt', lineageIds: ['numel', 'camerupt'], nameZh: '喷火驼进化石', descZh: '喷火驼携带后可超级进化', price: 8000 },
  { id: 'banettite', showdownName: 'Banettite', speciesId: 'banette', lineageIds: ['shuppet', 'banette'], nameZh: '诅咒娃娃进化石', descZh: '诅咒娃娃携带后可超级进化', price: 8000 },
  { id: 'pinsirite', showdownName: 'Pinsirite', speciesId: 'pinsir', lineageIds: ['pinsir'], nameZh: '凯罗斯进化石', descZh: '凯罗斯携带后可超级进化', price: 8000 },
  { id: 'heracronite', showdownName: 'Heracronite', speciesId: 'heracross', lineageIds: ['heracross'], nameZh: '赫拉克罗斯进化石', descZh: '赫拉克罗斯携带后可超级进化', price: 8000 },
  { id: 'houndoominite', showdownName: 'Houndoominite', speciesId: 'houndoom', lineageIds: ['houndour', 'houndoom'], nameZh: '黑鲁加进化石', descZh: '黑鲁加携带后可超级进化', price: 8000 },
  { id: 'ampharosite', showdownName: 'Ampharosite', speciesId: 'ampharos', lineageIds: ['mareep', 'flaaffy', 'ampharos'], nameZh: '电龙进化石', descZh: '电龙携带后可超级进化', price: 8000 },
  { id: 'steelixite', showdownName: 'Steelixite', speciesId: 'steelix', lineageIds: ['onix', 'steelix'], nameZh: '大钢蛇进化石', descZh: '大钢蛇携带后可超级进化', price: 8000 },
  { id: 'aerodactylite', showdownName: 'Aerodactylite', speciesId: 'aerodactyl', lineageIds: ['aerodactyl'], nameZh: '化石翼龙进化石', descZh: '化石翼龙携带后可超级进化', price: 8000 },
  { id: 'beedrillite', showdownName: 'Beedrillite', speciesId: 'beedrill', lineageIds: ['weedle', 'kakuna', 'beedrill'], nameZh: '大针蜂进化石', descZh: '大针蜂携带后可超级进化', price: 8000 },
  { id: 'pidgeotite', showdownName: 'Pidgeotite', speciesId: 'pidgeot', lineageIds: ['pidgey', 'pidgeotto', 'pidgeot'], nameZh: '大比鸟进化石', descZh: '大比鸟携带后可超级进化', price: 8000 },
  { id: 'slowbronite', showdownName: 'Slowbronite', speciesId: 'slowbro', lineageIds: ['slowpoke', 'slowbro'], nameZh: '呆壳兽进化石', descZh: '呆壳兽携带后可超级进化', price: 8000 },
  { id: 'abomasite', showdownName: 'Abomasite', speciesId: 'abomasnow', lineageIds: ['snover', 'abomasnow'], nameZh: '暴雪王进化石', descZh: '暴雪王携带后可超级进化', price: 8000 },
  { id: 'glalitite', showdownName: 'Glalitite', speciesId: 'glalie', lineageIds: ['snorunt', 'glalie'], nameZh: '冰鬼护进化石', descZh: '冰鬼护携带后可超级进化', price: 8000 },
  { id: 'audinite', showdownName: 'Audinite', speciesId: 'audino', lineageIds: ['audino'], nameZh: '差不多娃娃进化石', descZh: '差不多娃娃携带后可超级进化', price: 8000 },
  { id: 'diancite', showdownName: 'Diancite', speciesId: 'diancie', lineageIds: ['diancie'], nameZh: '蒂安希进化石', descZh: '蒂安希携带后可超级进化', price: 8000 },
  { id: 'latiasite', showdownName: 'Latiasite', speciesId: 'latias', lineageIds: ['latias'], nameZh: '拉帝亚斯进化石', descZh: '拉帝亚斯携带后可超级进化', price: 8000 },
  { id: 'latiosite', showdownName: 'Latiosite', speciesId: 'latios', lineageIds: ['latios'], nameZh: '拉帝欧斯进化石', descZh: '拉帝欧斯携带后可超级进化', price: 8000 },
  { id: 'mewtwonitex', showdownName: 'Mewtwonite X', speciesId: 'mewtwo', lineageIds: ['mewtwo'], nameZh: '超梦进化石X', descZh: '超梦携带后超级进化为X形态', price: 8000 },
  { id: 'mewtwonitey', showdownName: 'Mewtwonite Y', speciesId: 'mewtwo', lineageIds: ['mewtwo'], nameZh: '超梦进化石Y', descZh: '超梦携带后超级进化为Y形态', price: 8000 },
  // Primal Reversion Orbs (GBA ITEM_RED_ORB / ITEM_BLUE_ORB)
  { id: 'redorb', showdownName: 'Red Orb', speciesId: 'groudon', lineageIds: ['groudon'], nameZh: '朱红宝珠', descZh: '固拉多携带后登场立即原始回归', price: 8000 },
  { id: 'blueorb', showdownName: 'Blue Orb', speciesId: 'kyogre', lineageIds: ['kyogre'], nameZh: '靛蓝宝珠', descZh: '盖欧卡携带后登场立即原始回归', price: 8000 },
  // 40 Pokémon Legends: Z-A Mega Stones (native @pkmn/sim 0.11.3 support)
  { id: 'raichunitex', showdownName: 'Raichunite X', speciesId: 'raichu', lineageIds: ['pichu', 'pikachu', 'raichu'], nameZh: '雷丘进化石X', descZh: 'Z-A：雷丘携带后超级进化为X形态', price: 8000 },
  { id: 'raichunitey', showdownName: 'Raichunite Y', speciesId: 'raichu', lineageIds: ['pichu', 'pikachu', 'raichu'], nameZh: '雷丘进化石Y', descZh: 'Z-A：雷丘携带后超级进化为Y形态', price: 8000 },
  { id: 'clefablite', showdownName: 'Clefablite', speciesId: 'clefable', lineageIds: ['cleffa', 'clefairy', 'clefable'], nameZh: '皮可西进化石', descZh: 'Z-A：皮可西携带后超级进化（妖精/飞行）', price: 8000 },
  { id: 'victreebelite', showdownName: 'Victreebelite', speciesId: 'victreebel', lineageIds: ['bellsprout', 'weepinbell', 'victreebel'], nameZh: '大食花进化石', descZh: 'Z-A：大食花携带后可超级进化', price: 8000 },
  { id: 'starminite', showdownName: 'Starminite', speciesId: 'starmie', lineageIds: ['staryu', 'starmie'], nameZh: '宝石海星进化石', descZh: 'Z-A：宝石海星携带后超级进化（大力士）', price: 8000 },
  { id: 'dragoninite', showdownName: 'Dragoninite', speciesId: 'dragonite', lineageIds: ['dratini', 'dragonair', 'dragonite'], nameZh: '快龙进化石', descZh: 'Z-A：快龙携带后可超级进化', price: 8000 },
  { id: 'meganiumite', showdownName: 'Meganiumite', speciesId: 'meganium', lineageIds: ['chikorita', 'bayleef', 'meganium'], nameZh: '大竺葵进化石', descZh: 'Z-A：大竺葵携带后超级进化（草/妖精）', price: 8000 },
  { id: 'feraligite', showdownName: 'Feraligite', speciesId: 'feraligatr', lineageIds: ['totodile', 'croconaw', 'feraligatr'], nameZh: '大力鳄进化石', descZh: 'Z-A：大力鳄携带后超级进化（水/龙）', price: 8000 },
  { id: 'skarmorite', showdownName: 'Skarmorite', speciesId: 'skarmory', lineageIds: ['skarmory'], nameZh: '盔甲鸟进化石', descZh: 'Z-A：盔甲鸟携带后可超级进化', price: 8000 },
  { id: 'chimechite', showdownName: 'Chimechite', speciesId: 'chimecho', lineageIds: ['chingling', 'chimecho'], nameZh: '风铃铃进化石', descZh: 'Z-A：风铃铃携带后超级进化（超/钢）', price: 8000 },
  { id: 'staraptite', showdownName: 'Staraptite', speciesId: 'staraptor', lineageIds: ['starly', 'staravia', 'staraptor'], nameZh: '姆克鹰进化石', descZh: 'Z-A：姆克鹰携带后超级进化（格/飞）', price: 8000 },
  { id: 'froslassite', showdownName: 'Froslassite', speciesId: 'froslass', lineageIds: ['snorunt', 'froslass'], nameZh: '雪妖女进化石', descZh: 'Z-A：雪妖女携带后可超级进化', price: 8000 },
  { id: 'heatranite', showdownName: 'Heatranite', speciesId: 'heatran', lineageIds: ['heatran'], nameZh: '席多蓝恩进化石', descZh: 'Z-A：席多蓝恩携带后可超级进化', price: 8000 },
  { id: 'darkranite', showdownName: 'Darkranite', speciesId: 'darkrai', lineageIds: ['darkrai'], nameZh: '达克莱伊进化石', descZh: 'Z-A：达克莱伊携带后可超级进化', price: 8000 },
  { id: 'emboarite', showdownName: 'Emboarite', speciesId: 'emboar', lineageIds: ['tepig', 'pignite', 'emboar'], nameZh: '炎武王进化石', descZh: 'Z-A：炎武王携带后可超级进化', price: 8000 },
  { id: 'excadrite', showdownName: 'Excadrite', speciesId: 'excadrill', lineageIds: ['drilbur', 'excadrill'], nameZh: '龙头地鼠进化石', descZh: 'Z-A：龙头地鼠携带后可超级进化', price: 8000 },
  { id: 'scolipite', showdownName: 'Scolipite', speciesId: 'scolipede', lineageIds: ['venipede', 'whirlipede', 'scolipede'], nameZh: '蜈蚣王进化石', descZh: 'Z-A：蜈蚣王携带后可超级进化', price: 8000 },
  { id: 'scraftinite', showdownName: 'Scraftinite', speciesId: 'scrafty', lineageIds: ['scraggy', 'scrafty'], nameZh: '头巾混混进化石', descZh: 'Z-A：头巾混混携带后可超级进化', price: 8000 },
  { id: 'eelektrossite', showdownName: 'Eelektrossite', speciesId: 'eelektross', lineageIds: ['tynamo', 'eelektrik', 'eelektross'], nameZh: '麻麻鳗鱼王进化石', descZh: 'Z-A：麻麻鳗鱼王携带后可超级进化', price: 8000 },
  { id: 'chandelurite', showdownName: 'Chandelurite', speciesId: 'chandelure', lineageIds: ['litwick', 'lampent', 'chandelure'], nameZh: '水晶灯火灵进化石', descZh: 'Z-A：水晶灯火灵携带后可超级进化', price: 8000 },
  { id: 'golurkite', showdownName: 'Golurkite', speciesId: 'golurk', lineageIds: ['golett', 'golurk'], nameZh: '泥偶巨人进化石', descZh: 'Z-A：泥偶巨人携带后可超级进化', price: 8000 },
  { id: 'chesnaughtite', showdownName: 'Chesnaughtite', speciesId: 'chesnaught', lineageIds: ['chespin', 'quilladin', 'chesnaught'], nameZh: '布里卡隆进化石', descZh: 'Z-A：布里卡隆携带后可超级进化', price: 8000 },
  { id: 'delphoxite', showdownName: 'Delphoxite', speciesId: 'delphox', lineageIds: ['fennekin', 'braixen', 'delphox'], nameZh: '妖火红狐进化石', descZh: 'Z-A：妖火红狐携带后可超级进化', price: 8000 },
  { id: 'greninjite', showdownName: 'Greninjite', speciesId: 'greninja', lineageIds: ['froakie', 'frogadier', 'greninja'], nameZh: '甲贺忍蛙进化石', descZh: 'Z-A：甲贺忍蛙携带后可超级进化', price: 8000 },
  { id: 'pyroarite', showdownName: 'Pyroarite', speciesId: 'pyroar', lineageIds: ['litleo', 'pyroar'], nameZh: '火炎狮进化石', descZh: 'Z-A：火炎狮携带后可超级进化', price: 8000 },
  { id: 'floettite', showdownName: 'Floettite', speciesId: 'floetteeternal', lineageIds: ['floetteeternal'], nameZh: '花叶蒂进化石', descZh: 'Z-A：永恒之花花叶蒂携带后可超级进化', price: 8000 },
  { id: 'malamarite', showdownName: 'Malamarite', speciesId: 'malamar', lineageIds: ['inkay', 'malamar'], nameZh: '乌贼王进化石', descZh: 'Z-A：乌贼王携带后可超级进化', price: 8000 },
  { id: 'barbaracite', showdownName: 'Barbaracite', speciesId: 'barbaracle', lineageIds: ['binacle', 'barbaracle'], nameZh: '龟足巨铠进化石', descZh: 'Z-A：龟足巨铠携带后超级进化（岩/格）', price: 8000 },
  { id: 'dragalgite', showdownName: 'Dragalgite', speciesId: 'dragalge', lineageIds: ['skrelp', 'dragalge'], nameZh: '毒藻龙进化石', descZh: 'Z-A：毒藻龙携带后可超级进化', price: 8000 },
  { id: 'hawluchanite', showdownName: 'Hawluchanite', speciesId: 'hawlucha', lineageIds: ['hawlucha'], nameZh: '摔角鹰人进化石', descZh: 'Z-A：摔角鹰人携带后可超级进化', price: 8000 },
  { id: 'zygardite', showdownName: 'Zygardite', speciesId: 'zygarde', speciesIds: ['zygarde', 'zygarde10'], lineageIds: ['zygarde', 'zygarde10'], nameZh: '基格尔德进化石', descZh: 'Z-A：群聚变形基格尔德变身完全体后可超级进化', price: 8000 },
  { id: 'crabominite', showdownName: 'Crabominite', speciesId: 'crabominable', lineageIds: ['crabrawler', 'crabominable'], nameZh: '好胜毛蟹进化石', descZh: 'Z-A：好胜毛蟹携带后可超级进化', price: 8000 },
  { id: 'golisopite', showdownName: 'Golisopite', speciesId: 'golisopod', lineageIds: ['wimpod', 'golisopod'], nameZh: '具甲武者进化石', descZh: 'Z-A：具甲武者携带后超级进化（虫/钢）', price: 8000 },
  { id: 'drampanite', showdownName: 'Drampanite', speciesId: 'drampa', lineageIds: ['drampa'], nameZh: '老翁龙进化石', descZh: 'Z-A：老翁龙携带后可超级进化', price: 8000 },
  { id: 'magearnite', showdownName: 'Magearnite', speciesId: 'magearna', speciesIds: ['magearna', 'magearnaoriginal'], lineageIds: ['magearna', 'magearnaoriginal'], nameZh: '玛机雅娜进化石', descZh: 'Z-A：玛机雅娜携带后可超级进化', price: 8000 },
  { id: 'zeraorite', showdownName: 'Zeraorite', speciesId: 'zeraora', lineageIds: ['zeraora'], nameZh: '捷拉奥拉进化石', descZh: 'Z-A：捷拉奥拉携带后可超级进化', price: 8000 },
  { id: 'falinksite', showdownName: 'Falinksite', speciesId: 'falinks', lineageIds: ['falinks'], nameZh: '列阵兵进化石', descZh: 'Z-A：列阵兵携带后可超级进化', price: 8000 },
  { id: 'scovillainite', showdownName: 'Scovillainite', speciesId: 'scovillain', lineageIds: ['capsakid', 'scovillain'], nameZh: '狠辣椒进化石', descZh: 'Z-A：狠辣椒携带后可超级进化', price: 8000 },
  { id: 'glimmoranite', showdownName: 'Glimmoranite', speciesId: 'glimmora', lineageIds: ['glimmet', 'glimmora'], nameZh: '晶光花进化石', descZh: 'Z-A：晶光花携带后可超级进化', price: 8000 },
  { id: 'baxcalibrite', showdownName: 'Baxcalibrite', speciesId: 'baxcalibur', lineageIds: ['frigibax', 'arctibax', 'baxcalibur'], nameZh: '戟脊龙进化石', descZh: 'Z-A：戟脊龙携带后可超级进化', price: 8000 },
  // 5 Pokémon Champions (Reg M-C / M-D) Mega Stones
  { id: 'absolitez', showdownName: 'Absolite Z', speciesId: 'absol', lineageIds: ['absol'], nameZh: '阿勃梭鲁进化石Z', descZh: '冠军：阿勃梭鲁携带后超级进化为Z形态（恶/幽灵）', price: 8000 },
  { id: 'garchompitez', showdownName: 'Garchompite Z', speciesId: 'garchomp', lineageIds: ['gible', 'gabite', 'garchomp'], nameZh: '烈咬陆鲨进化石Z', descZh: '冠军：烈咬陆鲨携带后超级进化为Z形态（纯龙）', price: 8000 },
  { id: 'lucarionitez', showdownName: 'Lucarionite Z', speciesId: 'lucario', lineageIds: ['riolu', 'lucario'], nameZh: '路卡利欧进化石Z', descZh: '冠军：路卡利欧携带后超级进化为Z形态（气场守护）', price: 8000 },
  { id: 'meowsticite', showdownName: 'Meowsticite', speciesId: 'meowstic', speciesIds: ['meowstic', 'meowsticf'], lineageIds: ['espurr', 'meowstic', 'meowsticf'], nameZh: '超能妙喵进化石', descZh: '冠军：超能妙喵携带后可超级进化', price: 8000 },
  { id: 'tatsugirinite', showdownName: 'Tatsugirinite', speciesId: 'tatsugiri', speciesIds: ['tatsugiri', 'tatsugiridroopy', 'tatsugiristretchy'], lineageIds: ['tatsugiri', 'tatsugiridroopy', 'tatsugiristretchy'], nameZh: '米立龙进化石', descZh: '冠军：米立龙携带后可超级进化（特别指令）', price: 8000 },
];

export interface ZCrystalMeta {
  id: string; // Showdown item id, e.g. 'firiumz'
  showdownName: string; // e.g. 'Firium Z'
  type: string; // e.g. 'Fire'
  speciesIds?: string[]; // Present for species-specific Z-Crystals
  nameZh: string;
  descZh: string;
  price: number;
}

// 18 Type Z-Crystals + 16 Species-Specific Z-Crystals (GBA ITEM_NORMALIUM_Z..ITEM_ULTRANECROZIUM_Z)
export const Z_CRYSTALS_CATALOG: ZCrystalMeta[] = [
  { id: 'normaliumz', showdownName: 'Normalium Z', type: 'Normal', nameZh: '一般Z', descZh: '将一般属性招式升级为究极无敌大冲撞', price: 5000 },
  { id: 'firiumz', showdownName: 'Firium Z', type: 'Fire', nameZh: '火Z', descZh: '将火属性招式升级为超强极限爆焰弹', price: 5000 },
  { id: 'wateriumz', showdownName: 'Waterium Z', type: 'Water', nameZh: '水Z', descZh: '将水属性招式升级为超级水流大漩涡', price: 5000 },
  { id: 'grassiumz', showdownName: 'Grassium Z', type: 'Grass', nameZh: '草Z', descZh: '将草属性招式升级为绚烂缤纷花怒放', price: 5000 },
  { id: 'electriumz', showdownName: 'Electrium Z', type: 'Electric', nameZh: '电Z', descZh: '将电属性招式升级为终极伏特狂雷闪', price: 5000 },
  { id: 'iciumz', showdownName: 'Icium Z', type: 'Ice', nameZh: '冰Z', descZh: '将冰属性招式升级为激狂大地万里冰', price: 5000 },
  { id: 'fightiniumz', showdownName: 'Fightinium Z', type: 'Fighting', nameZh: '格斗Z', descZh: '将格斗属性招式升级为全力无双激烈拳', price: 5000 },
  { id: 'poisoniumz', showdownName: 'Poisonium Z', type: 'Poison', nameZh: '毒Z', descZh: '将毒属性招式升级为强酸剧毒灭绝雨', price: 5000 },
  { id: 'groundiumz', showdownName: 'Groundium Z', type: 'Ground', nameZh: '地面Z', descZh: '将地面属性招式升级为地隆啸天大终结', price: 5000 },
  { id: 'flyiniumz', showdownName: 'Flyinium Z', type: 'Flying', nameZh: '飞行Z', descZh: '将飞行属性招式升级为极速俯冲轰烈撞', price: 5000 },
  { id: 'psychiumz', showdownName: 'Psychium Z', type: 'Psychic', nameZh: '超能Z', descZh: '将超能属性招式升级为至高精神破坏波', price: 5000 },
  { id: 'buginiumz', showdownName: 'Buginium Z', type: 'Bug', nameZh: '虫Z', descZh: '将虫属性招式升级为绝对捕食回旋斩', price: 5000 },
  { id: 'rockiumz', showdownName: 'Rockium Z', type: 'Rock', nameZh: '岩石Z', descZh: '将岩石属性招式升级为毁天灭地巨岩坠', price: 5000 },
  { id: 'ghostiumz', showdownName: 'Ghostium Z', type: 'Ghost', nameZh: '幽灵Z', descZh: '将幽灵属性招式升级为无尽暗夜之诱惑', price: 5000 },
  { id: 'dragoniumz', showdownName: 'Dragonium Z', type: 'Dragon', nameZh: '龙Z', descZh: '将龙属性招式升级为究极巨龙震天地', price: 5000 },
  { id: 'darkiniumz', showdownName: 'Darkinium Z', type: 'Dark', nameZh: '恶Z', descZh: '将恶属性招式升级为黑洞吞噬万物灭', price: 5000 },
  { id: 'steeliumz', showdownName: 'Steelium Z', type: 'Steel', nameZh: '钢Z', descZh: '将钢属性招式升级为超绝螺旋连击', price: 5000 },
  { id: 'fairiumz', showdownName: 'Fairium Z', type: 'Fairy', nameZh: '妖精Z', descZh: '将妖精属性招式升级为可爱星星飞天撞', price: 5000 },
  // 16 Species-Specific Z-Crystals
  { id: 'pikaniumz', showdownName: 'Pikanium Z', type: 'Electric', speciesIds: ['pikachu'], nameZh: '皮卡丘Z', descZh: '皮卡丘专属：伏特攻击升级为皮卡皮卡必杀击', price: 5000 },
  { id: 'aloraichiumz', showdownName: 'Aloraichium Z', type: 'Electric', speciesIds: ['raichualola', 'pikachu'], nameZh: '阿罗雷Z', descZh: '阿罗拉雷丘专属：十万伏特升级为驾雷驭电戏冲浪', price: 5000 },
  { id: 'eeviumz', showdownName: 'Eevium Z', type: 'Normal', speciesIds: ['eevee'], nameZh: '伊布Z', descZh: '伊布专属：珍藏升级为九彩升华齐聚顶（全能力+2）', price: 5000 },
  { id: 'snorliumz', showdownName: 'Snorlium Z', type: 'Normal', speciesIds: ['snorlax', 'munchlax'], nameZh: '卡比兽Z', descZh: '卡比兽专属：终极冲击升级为认真起来大爆击', price: 5000 },
  { id: 'mewniumz', showdownName: 'Mewnium Z', type: 'Psychic', speciesIds: ['mew'], nameZh: '梦幻Z', descZh: '梦幻专属：精神强念升级为起源超新星大爆炸', price: 5000 },
  { id: 'decidiumz', showdownName: 'Decidium Z', type: 'Ghost', speciesIds: ['rowlet', 'dartrix', 'decidueye'], nameZh: '狙射树枭Z', descZh: '狙射树枭专属：缝影升级为遮天蔽日暗影箭', price: 5000 },
  { id: 'inciniumz', showdownName: 'Incinium Z', type: 'Dark', speciesIds: ['litten', 'torracat', 'incineroar'], nameZh: '炽焰咆哮虎Z', descZh: '炽焰咆哮虎专属：DD金勾臂升级为极恶飞跃粉碎击', price: 5000 },
  { id: 'primariumz', showdownName: 'Primarium Z', type: 'Water', speciesIds: ['popplio', 'brionne', 'primarina'], nameZh: '西狮海壬Z', descZh: '西狮海壬专属：泡影的咏叹调升级为海神庄严交响乐', price: 5000 },
  { id: 'lycaniumz', showdownName: 'Lycanium Z', type: 'Rock', speciesIds: ['rockruff', 'lycanroc', 'lycanrocmidnight', 'lycanrocdusk'], nameZh: '鬃岩狼人Z', descZh: '鬃岩狼人专属：尖石攻击升级为狼啸石牙飓风暴', price: 5000 },
  { id: 'mimikiumz', showdownName: 'Mimikium Z', type: 'Fairy', speciesIds: ['mimikyu'], nameZh: '谜拟丘Z', descZh: '谜拟丘专属：嬉闹升级为亲密无间大乱揍', price: 5000 },
  { id: 'kommoniumz', showdownName: 'Kommonium Z', type: 'Dragon', speciesIds: ['jangmoo', 'hakamoo', 'kommoo'], nameZh: '杖尾鳞甲龙Z', descZh: '杖尾鳞甲龙专属：鳞片噪音升级为炽魂热舞烈音爆', price: 5000 },
  { id: 'tapuniumz', showdownName: 'Tapunium Z', type: 'Fairy', speciesIds: ['tapukoko', 'tapulele', 'tapubulu', 'tapufini'], nameZh: '卡璞Z', descZh: '卡璞专属：自然之怒升级为巨人卫士·阿罗拉', price: 5000 },
  { id: 'solganiumz', showdownName: 'Solganium Z', type: 'Steel', speciesIds: ['solgaleo', 'necrozmaduskmane'], nameZh: '索尔迦雷欧Z', descZh: '索尔迦雷欧专属：流星闪冲升级为日光回旋下苍穹', price: 5000 },
  { id: 'lunaliumz', showdownName: 'Lunalium Z', type: 'Ghost', speciesIds: ['lunala', 'necrozmadawnwings'], nameZh: '露奈雅拉Z', descZh: '露奈雅拉专属：暗影之光升级为月华飞溅落七星', price: 5000 },
  { id: 'marshadiumz', showdownName: 'Marshadium Z', type: 'Ghost', speciesIds: ['marshadow'], nameZh: '玛夏多Z', descZh: '玛夏多专属：暗影偷盗升级为七星夺魂腿', price: 5000 },
  { id: 'ultranecroziumz', showdownName: 'Ultranecrozium Z', type: 'Psychic', speciesIds: ['necrozmaduskmane', 'necrozmadawnwings', 'necrozma'], nameZh: '究极奈克洛兹玛Z', descZh: '日/月奈克洛兹玛专属：爆发为究极形态并解锁焚天灭世炽光爆', price: 5000 },
];

export interface TeraShardMeta {
  id: string;
  type: string;
  nameZh: string;
  descZh: string;
  price: number;
}

// 18 Standard Tera Shards + Stellar Tera Shard (GBA ITEM_STELLAR_TERA_SHARD)
export const TERA_SHARDS_CATALOG: TeraShardMeta[] = [
  { id: 'terashard_normal', type: 'Normal', nameZh: '一般太晶碎块', descZh: '将宝可梦的太晶属性更改为一般', price: 6000 },
  { id: 'terashard_fire', type: 'Fire', nameZh: '火太晶碎块', descZh: '将宝可梦的太晶属性更改为火', price: 6000 },
  { id: 'terashard_water', type: 'Water', nameZh: '水太晶碎块', descZh: '将宝可梦的太晶属性更改为水', price: 6000 },
  { id: 'terashard_grass', type: 'Grass', nameZh: '草太晶碎块', descZh: '将宝可梦的太晶属性更改为草', price: 6000 },
  { id: 'terashard_electric', type: 'Electric', nameZh: '电太晶碎块', descZh: '将宝可梦的太晶属性更改为电', price: 6000 },
  { id: 'terashard_ice', type: 'Ice', nameZh: '冰太晶碎块', descZh: '将宝可梦的太晶属性更改为冰', price: 6000 },
  { id: 'terashard_fighting', type: 'Fighting', nameZh: '格斗太晶碎块', descZh: '将宝可梦的太晶属性更改为格斗', price: 6000 },
  { id: 'terashard_poison', type: 'Poison', nameZh: '毒太晶碎块', descZh: '将宝可梦的太晶属性更改为毒', price: 6000 },
  { id: 'terashard_ground', type: 'Ground', nameZh: '地面太晶碎块', descZh: '将宝可梦的太晶属性更改为地面', price: 6000 },
  { id: 'terashard_flying', type: 'Flying', nameZh: '飞行太晶碎块', descZh: '将宝可梦的太晶属性更改为飞行', price: 6000 },
  { id: 'terashard_psychic', type: 'Psychic', nameZh: '超能太晶碎块', descZh: '将宝可梦的太晶属性更改为超能', price: 6000 },
  { id: 'terashard_bug', type: 'Bug', nameZh: '虫太晶碎块', descZh: '将宝可梦的太晶属性更改为虫', price: 6000 },
  { id: 'terashard_rock', type: 'Rock', nameZh: '岩石太晶碎块', descZh: '将宝可梦的太晶属性更改为岩石', price: 6000 },
  { id: 'terashard_ghost', type: 'Ghost', nameZh: '幽灵太晶碎块', descZh: '将宝可梦的太晶属性更改为幽灵', price: 6000 },
  { id: 'terashard_dragon', type: 'Dragon', nameZh: '龙太晶碎块', descZh: '将宝可梦的太晶属性更改为龙', price: 6000 },
  { id: 'terashard_dark', type: 'Dark', nameZh: '恶太晶碎块', descZh: '将宝可梦的太晶属性更改为恶', price: 6000 },
  { id: 'terashard_steel', type: 'Steel', nameZh: '钢太晶碎块', descZh: '将宝可梦的太晶属性更改为钢', price: 6000 },
  { id: 'terashard_fairy', type: 'Fairy', nameZh: '妖精太晶碎块', descZh: '将宝可梦的太晶属性更改为妖精', price: 6000 },
  { id: 'terashard_stellar', type: 'Stellar', nameZh: '星晶太晶碎块', descZh: '将太晶属性改为星晶（保留原抗性，首次使用各属性招式均增伤）', price: 6000 },
];

// ── Authentic GBA Non-Gimmick Rare Held Items (POCKET_STONES: Legendary/Form items) ──
export interface RareFormHeldItemMeta {
  id: string;
  showdownName: string;
  speciesIds: string[];
  nameZh: string;
  descZh: string;
  price: number;
}

export const RARE_FORM_HELD_ITEMS_CATALOG: RareFormHeldItemMeta[] = [
  { id: 'rustedsword', showdownName: 'Rusted Sword', speciesIds: ['zacian', 'zaciancrowned'], nameZh: '腐朽的剑', descZh: '苍响携带后进入剑之王形态', price: 8000 },
  { id: 'rustedshield', showdownName: 'Rusted Shield', speciesIds: ['zamazenta', 'zamazentacrowned'], nameZh: '腐朽的盾', descZh: '藏玛然特携带后进入盾之王形态', price: 8000 },
  { id: 'souldew', showdownName: 'Soul Dew', speciesIds: ['latias', 'latios'], nameZh: '心之水滴', descZh: '拉帝亚斯/拉帝欧斯的龙与超能招式威力 +20%', price: 5000 },
  { id: 'adamantcrystal', showdownName: 'Adamant Crystal', speciesIds: ['dialga', 'dialgaorigin'], nameZh: '大金刚宝玉', descZh: '帝牙卢卡携带后切换为起源形态并强化钢/龙', price: 8000 },
  { id: 'lustrousglobe', showdownName: 'Lustrous Globe', speciesIds: ['palkia', 'palkiaorigin'], nameZh: '大白玉宝玉', descZh: '帕路奇亚携带后切换为起源形态并强化水/龙', price: 8000 },
  { id: 'griseouscore', showdownName: 'Griseous Core', speciesIds: ['giratina', 'giratinaorigin'], nameZh: '大白金宝玉', descZh: '骑拉帝纳携带后切换为起源形态并强化鬼/龙', price: 8000 },
  { id: 'adamantorb', showdownName: 'Adamant Orb', speciesIds: ['dialga', 'dialgaorigin'], nameZh: '金刚宝珠', descZh: '帝牙卢卡的钢/龙属性招式威力 +20%', price: 5000 },
  { id: 'lustrousorb', showdownName: 'Lustrous Orb', speciesIds: ['palkia', 'palkiaorigin'], nameZh: '白玉宝珠', descZh: '帕路奇亚的水/龙属性招式威力 +20%', price: 5000 },
  { id: 'griseousorb', showdownName: 'Griseous Orb', speciesIds: ['giratina', 'giratinaorigin'], nameZh: '白金宝珠', descZh: '骑拉帝纳携带后切换起源形态并强化鬼/龙', price: 5000 },
  { id: 'wellspringmask', showdownName: 'Wellspring Mask', speciesIds: ['ogerpon', 'ogerponwellspring', 'ogerponhearthflame', 'ogerponcornerstone'], nameZh: '水井面具', descZh: '厄诡椪切换为水井形态，招式威力 +20%', price: 8000 },
  { id: 'hearthflamemask', showdownName: 'Hearthflame Mask', speciesIds: ['ogerpon', 'ogerponwellspring', 'ogerponhearthflame', 'ogerponcornerstone'], nameZh: '火灶面具', descZh: '厄诡椪切换为火灶形态，招式威力 +20%', price: 8000 },
  { id: 'cornerstonemask', showdownName: 'Cornerstone Mask', speciesIds: ['ogerpon', 'ogerponwellspring', 'ogerponhearthflame', 'ogerponcornerstone'], nameZh: '础石面具', descZh: '厄诡椪切换为础石形态，招式威力 +20%', price: 8000 },
  // Genesect Drives
  { id: 'burndrive', showdownName: 'Burn Drive', speciesIds: ['genesect'], nameZh: '火焰卡带', descZh: '盖诺赛克特的高科技光炮变为火属性', price: 5000 },
  { id: 'chilldrive', showdownName: 'Chill Drive', speciesIds: ['genesect'], nameZh: '冰冻卡带', descZh: '盖诺赛克特的高科技光炮变为冰属性', price: 5000 },
  { id: 'dousedrive', showdownName: 'Douse Drive', speciesIds: ['genesect'], nameZh: '水流卡带', descZh: '盖诺赛克特的高科技光炮变为水属性', price: 5000 },
  { id: 'shockdrive', showdownName: 'Shock Drive', speciesIds: ['genesect'], nameZh: '闪电卡带', descZh: '盖诺赛克特的高科技光炮变为电属性', price: 5000 },
  // Arceus 17 Plates
  { id: 'flameplate', showdownName: 'Flame Plate', speciesIds: ['arceus'], nameZh: '火球石板', descZh: '阿尔宙斯变为火系并提升火招式 20%', price: 5000 },
  { id: 'splashplate', showdownName: 'Splash Plate', speciesIds: ['arceus'], nameZh: '水滴石板', descZh: '阿尔宙斯变为水系并提升水招式 20%', price: 5000 },
  { id: 'zapplate', showdownName: 'Zap Plate', speciesIds: ['arceus'], nameZh: '雷电石板', descZh: '阿尔宙斯变为电系并提升电招式 20%', price: 5000 },
  { id: 'meadowplate', showdownName: 'Meadow Plate', speciesIds: ['arceus'], nameZh: '碧绿石板', descZh: '阿尔宙斯变为草系并提升草招式 20%', price: 5000 },
  { id: 'icicleplate', showdownName: 'Icicle Plate', speciesIds: ['arceus'], nameZh: '冰柱石板', descZh: '阿尔宙斯变为冰系并提升冰招式 20%', price: 5000 },
  { id: 'fistplate', showdownName: 'Fist Plate', speciesIds: ['arceus'], nameZh: '拳头石板', descZh: '阿尔宙斯变为格斗系并提升格斗招式 20%', price: 5000 },
  { id: 'toxicplate', showdownName: 'Toxic Plate', speciesIds: ['arceus'], nameZh: '剧毒石板', descZh: '阿尔宙斯变为毒系并提升毒招式 20%', price: 5000 },
  { id: 'earthplate', showdownName: 'Earth Plate', speciesIds: ['arceus'], nameZh: '大地石板', descZh: '阿尔宙斯变为地面系并提升地面招式 20%', price: 5000 },
  { id: 'skyplate', showdownName: 'Sky Plate', speciesIds: ['arceus'], nameZh: '蓝天石板', descZh: '阿尔宙斯变为飞行系并提升飞行招式 20%', price: 5000 },
  { id: 'mindplate', showdownName: 'Mind Plate', speciesIds: ['arceus'], nameZh: '神奇石板', descZh: '阿尔宙斯变为超能系并提升超能招式 20%', price: 5000 },
  { id: 'insectplate', showdownName: 'Insect Plate', speciesIds: ['arceus'], nameZh: '玉虫石板', descZh: '阿尔宙斯变为虫系并提升虫招式 20%', price: 5000 },
  { id: 'stoneplate', showdownName: 'Stone Plate', speciesIds: ['arceus'], nameZh: '岩石石板', descZh: '阿尔宙斯变为岩石系并提升岩石招式 20%', price: 5000 },
  { id: 'spookyplate', showdownName: 'Spooky Plate', speciesIds: ['arceus'], nameZh: '妖怪石板', descZh: '阿尔宙斯变为幽灵系并提升幽灵招式 20%', price: 5000 },
  { id: 'dracoplate', showdownName: 'Draco Plate', speciesIds: ['arceus'], nameZh: '龙之石板', descZh: '阿尔宙斯变为龙系并提升龙招式 20%', price: 5000 },
  { id: 'dreadplate', showdownName: 'Dread Plate', speciesIds: ['arceus'], nameZh: '恶颜石板', descZh: '阿尔宙斯变为恶系并提升恶招式 20%', price: 5000 },
  { id: 'ironplate', showdownName: 'Iron Plate', speciesIds: ['arceus'], nameZh: '钢铁石板', descZh: '阿尔宙斯变为钢系并提升钢招式 20%', price: 5000 },
  { id: 'pixieplate', showdownName: 'Pixie Plate', speciesIds: ['arceus'], nameZh: '妖精石板', descZh: '阿尔宙斯变为妖精系并提升妖精招式 20%', price: 5000 },
  // Silvally top competitive memories (all 17 supported in Showdown)
  { id: 'firememory', showdownName: 'Fire Memory', speciesIds: ['silvally'], nameZh: '火焰存储碟', descZh: '银伴战兽切换为火属性', price: 5000 },
  { id: 'watermemory', showdownName: 'Water Memory', speciesIds: ['silvally'], nameZh: '水流存储碟', descZh: '银伴战兽切换为水属性', price: 5000 },
  { id: 'electricmemory', showdownName: 'Electric Memory', speciesIds: ['silvally'], nameZh: '电子存储碟', descZh: '银伴战兽切换为电属性', price: 5000 },
  { id: 'grassmemory', showdownName: 'Grass Memory', speciesIds: ['silvally'], nameZh: '青草存储碟', descZh: '银伴战兽切换为草属性', price: 5000 },
  { id: 'icememory', showdownName: 'Ice Memory', speciesIds: ['silvally'], nameZh: '冰雪存储碟', descZh: '银伴战兽切换为冰属性', price: 5000 },
  { id: 'fightingmemory', showdownName: 'Fighting Memory', speciesIds: ['silvally'], nameZh: '战斗存储碟', descZh: '银伴战兽切换为格斗属性', price: 5000 },
  { id: 'poisonmemory', showdownName: 'Poison Memory', speciesIds: ['silvally'], nameZh: '毒存储碟', descZh: '银伴战兽切换为毒属性', price: 5000 },
  { id: 'groundmemory', showdownName: 'Ground Memory', speciesIds: ['silvally'], nameZh: '大地存储碟', descZh: '银伴战兽切换为地面属性', price: 5000 },
  { id: 'flyingmemory', showdownName: 'Flying Memory', speciesIds: ['silvally'], nameZh: '飞翔存储碟', descZh: '银伴战兽切换为飞行属性', price: 5000 },
  { id: 'psychicmemory', showdownName: 'Psychic Memory', speciesIds: ['silvally'], nameZh: '精神存储碟', descZh: '银伴战兽切换为超能属性', price: 5000 },
  { id: 'bugmemory', showdownName: 'Bug Memory', speciesIds: ['silvally'], nameZh: '虫子存储碟', descZh: '银伴战兽切换为虫属性', price: 5000 },
  { id: 'rockmemory', showdownName: 'Rock Memory', speciesIds: ['silvally'], nameZh: '岩石存储碟', descZh: '银伴战兽切换为岩石属性', price: 5000 },
  { id: 'ghostmemory', showdownName: 'Ghost Memory', speciesIds: ['silvally'], nameZh: '幽灵存储碟', descZh: '银伴战兽切换为幽灵属性', price: 5000 },
  { id: 'dragonmemory', showdownName: 'Dragon Memory', speciesIds: ['silvally'], nameZh: '龙存储碟', descZh: '银伴战兽切换为龙属性', price: 5000 },
  { id: 'darkmemory', showdownName: 'Dark Memory', speciesIds: ['silvally'], nameZh: '黑暗存储碟', descZh: '银伴战兽切换为恶属性', price: 5000 },
  { id: 'steelmemory', showdownName: 'Steel Memory', speciesIds: ['silvally'], nameZh: '钢铁存储碟', descZh: '银伴战兽切换为钢属性', price: 5000 },
  { id: 'fairymemory', showdownName: 'Fairy Memory', speciesIds: ['silvally'], nameZh: '妖精存储碟', descZh: '银伴战兽切换为妖精属性', price: 5000 },
];

// ── Direct Form-Change Items (Oricorio Nectars + Key Form Changers like Rotom Catalog / Reveal Glass / Gracidea) ──
export interface FormChangeItemMeta {
  id: string;
  nameZh: string;
  descZh: string;
  price: number;
  baseSpeciesIds: string[];
  targetForms: Array<{ speciesId: string; labelZh: string }>;
}

export const FORM_CHANGE_ITEMS_CATALOG: FormChangeItemMeta[] = [
  {
    id: 'rotom-catalog',
    nameZh: '洛托姆目录',
    descZh: '自由切换洛托姆的家电形态（加热/清洗/结冰/旋转/切割）',
    price: 2100,
    baseSpeciesIds: ['rotom', 'rotomheat', 'rotomwash', 'rotomfrost', 'rotomfan', 'rotommow'],
    targetForms: [
      { speciesId: 'rotomheat', labelZh: '加热洛托姆(火)' },
      { speciesId: 'rotomwash', labelZh: '清洗洛托姆(水)' },
      { speciesId: 'rotomfrost', labelZh: '结冰洛托姆(冰)' },
      { speciesId: 'rotomfan', labelZh: '旋转洛托姆(飞)' },
      { speciesId: 'rotommow', labelZh: '切割洛托姆(草)' },
      { speciesId: 'rotom', labelZh: '原形态洛托姆(鬼)' },
    ],
  },
  {
    id: 'gracidea',
    nameZh: '葛拉西蒂亚花',
    descZh: '将谢米切换为天空形态（草/飞）',
    price: 2100,
    baseSpeciesIds: ['shaymin', 'shayminsky'],
    targetForms: [
      { speciesId: 'shayminsky', labelZh: '谢米·天空形态' },
      { speciesId: 'shaymin', labelZh: '谢米·陆上形态' },
    ],
  },
  {
    id: 'reveal-glass',
    nameZh: '现形镜',
    descZh: '在化身形态与灵兽形态间切换四云神（含眷恋云）',
    price: 2100,
    baseSpeciesIds: [
      'tornadus', 'tornadustherian',
      'thundurus', 'thundurustherian',
      'landorus', 'landorustherian',
      'enamorus', 'enamorustherian',
    ],
    targetForms: [], // computed dynamically per species pair
  },
  {
    id: 'prison-bottle',
    nameZh: '惩戒之壶',
    descZh: '将胡帕解放为胡帕（解放形态）',
    price: 2100,
    baseSpeciesIds: ['hoopa', 'hoopaunbound'],
    targetForms: [
      { speciesId: 'hoopaunbound', labelZh: '胡帕·解放形态' },
      { speciesId: 'hoopa', labelZh: '胡帕·惩戒形态' },
    ],
  },
  {
    id: 'meteorite',
    nameZh: '陨石',
    descZh: '切换代欧奇希斯的普通/攻击/防御/速度形态',
    price: 2100,
    baseSpeciesIds: ['deoxys', 'deoxysattack', 'deoxysdefense', 'deoxysspeed'],
    targetForms: [
      { speciesId: 'deoxysattack', labelZh: '攻击形态' },
      { speciesId: 'deoxysdefense', labelZh: '防御形态' },
      { speciesId: 'deoxysspeed', labelZh: '速度形态' },
      { speciesId: 'deoxys', labelZh: '普通形态' },
    ],
  },
  {
    id: 'oricorio-nectar',
    nameZh: '花舞鸟花蜜',
    descZh: '自由切换花舞鸟的热辣/啪滋/呼拉/轻盈风格',
    price: 2100,
    baseSpeciesIds: ['oricorio', 'oricoriopompom', 'oricoriopau', 'oricoriosensu'],
    targetForms: [
      { speciesId: 'oricorio', labelZh: '热辣风格(火)' },
      { speciesId: 'oricoriopompom', labelZh: '啪滋风格(电)' },
      { speciesId: 'oricoriopau', labelZh: '呼拉风格(超)' },
      { speciesId: 'oricoriosensu', labelZh: '轻盈风格(鬼)' },
    ],
  },
  {
    id: 'dna-splicers',
    nameZh: '基因之楔',
    descZh: '令酋雷姆切换暗黑酋雷姆 / 焰白酋雷姆 / 原形态并习得专属绝招',
    price: 3000,
    baseSpeciesIds: ['kyurem', 'kyuremblack', 'kyuremwhite'],
    targetForms: [
      { speciesId: 'kyuremblack', labelZh: '暗黑酋雷姆(物攻)' },
      { speciesId: 'kyuremwhite', labelZh: '焰白酋雷姆(特攻)' },
      { speciesId: 'kyurem', labelZh: '酋雷姆·原形态' },
    ],
  },
  {
    id: 'necrozma-fuser',
    nameZh: '奈克洛兹玛合体器',
    descZh: '令奈克洛兹玛合体为黄昏之鬃（日）或拂晓之翼（月），可配合究极奈克洛Z爆发',
    price: 3000,
    baseSpeciesIds: ['necrozma', 'necrozmaduskmane', 'necrozmadawnwings'],
    targetForms: [
      { speciesId: 'necrozmaduskmane', labelZh: '黄昏之鬃(钢/超)' },
      { speciesId: 'necrozmadawnwings', labelZh: '拂晓之翼(鬼/超)' },
      { speciesId: 'necrozma', labelZh: '奈克洛兹玛·原形态' },
    ],
  },
  {
    id: 'zygarde-cube',
    nameZh: '基格尔德多面体',
    descZh: '切换基格尔德 10% / 50% 形态并激活「群聚变形」（HP≤50%变完全体）',
    price: 3000,
    baseSpeciesIds: ['zygarde', 'zygarde10'],
    targetForms: [
      { speciesId: 'zygarde:pc', labelZh: '50%·群聚变形(完全体)' },
      { speciesId: 'zygarde10:pc', labelZh: '10%·群聚变形(完全体)' },
      { speciesId: 'zygarde', labelZh: '50%·气场破坏' },
      { speciesId: 'zygarde10', labelZh: '10%·气场破坏' },
    ],
  },
  {
    id: 'reins-of-unity',
    nameZh: '牵绊缰绳',
    descZh: '令蕾冠王切换骑白马 / 骑黑马 / 原形态并习得雪矛或星碎',
    price: 3000,
    baseSpeciesIds: ['calyrex', 'calyrexice', 'calyrexshadow'],
    targetForms: [
      { speciesId: 'calyrexice', labelZh: '骑白马(冰/超)' },
      { speciesId: 'calyrexshadow', labelZh: '骑黑马(鬼/超)' },
      { speciesId: 'calyrex', labelZh: '蕾冠王·原形态' },
    ],
  },
];

export const GMAX_CAPABLE_SPECIES = new Set<string>([
  'venusaur', 'charizard', 'blastoise', 'butterfree', 'pikachu', 'meowth', 'machamp',
  'gengar', 'kingler', 'lapras', 'eevee', 'snorlax', 'garbodor', 'melmetal',
  'rillaboom', 'cinderace', 'inteleon', 'corviknight', 'orbeetle', 'drednaw',
  'coalossal', 'flapple', 'appletun', 'sandaconda', 'toxtricity', 'toxtricitylowkey', 'centiskorch',
  'hatterene', 'grimmsnarl', 'alcremie', 'copperajah', 'duraludon', 'urshifu', 'urshifurapidstrike',
]);

export interface FrontierPedestalMeta {
  id: 'mega' | 'zmove' | 'dynamax' | 'tera';
  nameZh: string;
  itemNameZh: string;
  descZh: string;
  accentHex: string;
}

export const FRONTIER_PEDESTALS_CATALOG: FrontierPedestalMeta[] = [
  {
    id: 'mega',
    nameZh: '超级进化',
    itemNameZh: '超级环',
    descZh: '启用我方超级进化与原始回归，对战站上架超级石与朱红/靛蓝宝珠。',
    accentHex: '#ec4899',
  },
  {
    id: 'zmove',
    nameZh: 'Z 招式',
    itemNameZh: 'Z强力手环',
    descZh: '启用我方 Z 招式，对战站上架 18 属性与 16 种专属 Z 纯晶。',
    accentHex: '#f59e0b',
  },
  {
    id: 'dynamax',
    nameZh: '极巨化',
    itemNameZh: '极巨腕带',
    descZh: '启用我方极巨/超极巨化，对战站上架极巨菇（赋予超极巨因子）。',
    accentHex: '#ef4444',
  },
  {
    id: 'tera',
    nameZh: '太晶化',
    itemNameZh: '太晶珠',
    descZh: '启用我方太晶化，对战站上架 18 属性与星晶太晶碎块。',
    accentHex: '#06b6d4',
  },
];

/** Returns all GBA Mastery shop items unlocked when a species enters the Hall of Fame */
export function getMasteryUnlockItemsForSpecies(speciesId: string): string[] {
  const key = speciesId.toLowerCase().replace(/[^a-z0-9]/g, '');
  const unlocked = new Set<string>();
  for (const ms of MEGA_STONES_CATALOG) {
    if (ms.speciesId === key || ms.lineageIds.includes(key)) {
      unlocked.add(ms.id);
    }
  }
  for (const zc of Z_CRYSTALS_CATALOG) {
    if (zc.speciesIds?.includes(key)) {
      unlocked.add(zc.id);
    }
  }
  // Authentic GBA default_masteries.json: clearing Hall of Fame with Terapagos unlocks Stellar Tera Shard in Hub Mart
  if (key === 'terapagos' || key === 'terapagosterastal' || key === 'terapagosstellar') {
    unlocked.add('terashard_stellar');
  }
  const baseGroup = key.startsWith('arceus')
    ? 'arceus'
    : key.startsWith('silvally')
      ? 'silvally'
      : key.startsWith('genesect')
        ? 'genesect'
        : key;
  for (const rf of RARE_FORM_HELD_ITEMS_CATALOG) {
    if (rf.speciesIds.includes(key) || rf.speciesIds.includes(baseGroup)) {
      unlocked.add(rf.id);
    }
  }
  return Array.from(unlocked);
}

/**
 * Returns the battle gimmick required for a held item to function (e.g. Mega Stone / Primal Orb -> 'mega',
 * Z-Crystal -> 'zmove', Ultranecrozium Z -> 'zmove'). Returns null for non-gimmick items.
 */
export function getGimmickRequirementForHeldItem(idOrName?: string): 'mega' | 'zmove' | null {
  if (!idOrName) return null;
  const key = idOrName.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!key) return null;
  if (MEGA_STONES_CATALOG.some((m) => m.id === key)) return 'mega';
  if (Z_CRYSTALS_CATALOG.some((z) => z.id === key)) return 'zmove';
  return null;
}

const PERMANENT_RARE_HELD_ITEM_IDS = new Set<string>([
  ...MEGA_STONES_CATALOG.map((m) => m.id),
  ...Z_CRYSTALS_CATALOG.map((z) => z.id),
  ...RARE_FORM_HELD_ITEMS_CATALOG.map((r) => r.id),
]);

/**
 * Returns true for Hub Mastery equipment items that are permanently unlocked on a single purchase
 * (Mega Stones, Primal Orbs, Signature/Type Z-Crystals, and Legend/Form signature held items).
 * Consumable gimmick items (Tera Shards, Max Mushrooms) remain multi-purchase consumables.
 */
export function isPermanentRareHeldItem(idOrName?: string): boolean {
  if (!idOrName) return false;
  const key = idOrName.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!key) return false;
  return PERMANENT_RARE_HELD_ITEM_IDS.has(key);
}

export interface GimmickConsumableMeta {
  id: string;
  kind: 'tera_shard' | 'max_mushrooms';
  nameZh: string;
  descZh: string;
  teraType?: string;
}

export function getGimmickConsumableMeta(id?: string): GimmickConsumableMeta | undefined {
  if (!id) return undefined;
  const sh = TERA_SHARDS_CATALOG.find((t) => t.id === id);
  if (sh) {
    return {
      id: sh.id,
      kind: 'tera_shard',
      nameZh: sh.nameZh,
      descZh: sh.descZh,
      teraType: sh.type,
    };
  }
  if (id === 'max_mushrooms') {
    return {
      id: 'max_mushrooms',
      kind: 'max_mushrooms',
      nameZh: '极巨菇',
      descZh: '赋予可超极巨化宝可梦超极巨化因子',
    };
  }
  return undefined;
}

export function getMegaStonesForSpecies(speciesId: string): MegaStoneMeta[] {
  const key = speciesId.toLowerCase().replace(/[^a-z0-9]/g, '');
  return MEGA_STONES_CATALOG.filter(
    (m) => m.id !== 'redorb' && m.id !== 'blueorb' && (m.speciesId === key || m.speciesIds?.includes(key))
  );
}

export function getMegaStoneForSpecies(speciesId: string, rand?: () => number): MegaStoneMeta | undefined {
  const stones = getMegaStonesForSpecies(speciesId);
  if (stones.length === 0) return undefined;
  if (stones.length === 1 || !rand) return stones[0];
  const idx = Math.floor(Math.max(0, Math.min(0.999999, rand())) * stones.length);
  return stones[idx] ?? stones[0];
}

export function getZCrystalForType(type: string): ZCrystalMeta | undefined {
  return Z_CRYSTALS_CATALOG.find((z) => !z.speciesIds && z.type.toLowerCase() === type.toLowerCase());
}

export function getHeldItemMeta(idOrName?: string): HeldItemMeta | undefined {
  if (!idOrName) return undefined;
  const key = idOrName.toLowerCase().replace(/[^a-z0-9]/g, '');
  const std = HELD_ITEMS_CATALOG.find((it) => it.id === key);
  if (std) return std;
  const mega = MEGA_STONES_CATALOG.find((m) => m.id === key);
  if (mega) {
    return {
      id: mega.id,
      showdownName: mega.showdownName,
      nameZh: mega.nameZh,
      descZh: mega.descZh,
      price: mega.price,
      tier: 3,
      role: 'offensive',
    };
  }
  const zc = Z_CRYSTALS_CATALOG.find((z) => z.id === key);
  if (zc) {
    return {
      id: zc.id,
      showdownName: zc.showdownName,
      nameZh: zc.nameZh,
      descZh: zc.descZh,
      price: zc.price,
      tier: 2,
      role: 'offensive',
    };
  }
  const rare = RARE_FORM_HELD_ITEMS_CATALOG.find((r) => r.id === key);
  if (rare) {
    return {
      id: rare.id,
      showdownName: rare.showdownName,
      nameZh: rare.nameZh,
      descZh: rare.descZh,
      price: rare.price,
      tier: 3,
      role: 'species',
      speciesIds: rare.speciesIds,
    };
  }
  return undefined;
}

const EXTRA_HELD_ITEM_ZH: Readonly<Record<string, string>> = {
  aguavberry: '乐芭果',
  figyberry: '勿花果',
  iapapaberry: '芭亚果',
  magoberry: '芒芒果',
  wikiberry: '异奇果',
  custapberry: '释陀果',
  keeberry: '亚开果',
  marangaberry: '香罗果',
  enigmaberry: '谜芝果',
  micleberry: '奇秘果',
  lansatberry: '兰萨果',
  starfberry: '星桃果',
  jabocaberry: '嘉珍果',
  rowapberry: '雾莲果',
  oranberry: '橙橙果',
  blunderpolicy: '打空保险',
  brightpowder: '光粉',
  ejectpack: '避难背包',
  mirrorherb: '模仿香草',
  protectivepads: '部位护具',
  shedshell: '美丽空壳',
  terrainextender: '大地膜',
  redorb: '朱红色宝珠',
  blueorb: '靛蓝色宝珠',
  griseousorb: '白金宝珠',
  adamantorb: '金刚宝珠',
  lustrousorb: '白玉宝珠',
  luckyegg: '幸运蛋',
  machobrace: '强制锻炼器',
  zoomlens: '对焦镜',
  absorbbulb: '球根',
  cellbattery: '充电电池',
  snowball: '雪球',
  luminousmoss: '光苔',
  utilityumbrella: '万能伞',
  gripclaw: '紧缠钩爪',
  bindingband: '紧绑束带',
  floatstone: '轻石',
  pikashuniumz: '智皮卡Z',
};

export function getHeldItemZh(idOrName?: string): string {
  if (!idOrName) return '';
  const meta = getHeldItemMeta(idOrName);
  if (meta) return meta.nameZh;
  const key = idOrName.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (EXTRA_HELD_ITEM_ZH[key]) return EXTRA_HELD_ITEM_ZH[key];
  const evo = EVO_ITEMS_CATALOG.find(
    (e) => e.id.replace(/[^a-z0-9]/g, '') === key || e.showdownName.toLowerCase().replace(/[^a-z0-9]/g, '') === key
  );
  if (evo) return evo.nameZh;
  const form = FORM_CHANGE_ITEMS_CATALOG.find((f) => f.id.replace(/[^a-z0-9]/g, '') === key);
  if (form) return form.nameZh;
  return idOrName;
}
