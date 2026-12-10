// Single source of truth for all 54 Legendaries & Mythicals (Gen I–VI) Co-op Raid Catalog,
// Balanced 5-Weekday Pools (3 Box + 3 Myth + 4~5 Sub per day), 5 Rotating Weekend Theme Events,
// Day/Night Resonance (+20% non-locking), and Regional Host-Clear Prereqs.
(function (global) {
  'use strict';

  // Weekday pools (Mon=1 .. Fri=5):
  // Every weekday has EXACTLY 3 Box-Art Tier S + 3 Mythical Tier S + 4~5 Sub-Legendary Tier A!
  const WEEKDAY_POOLS = {
    1: { day: 1, label: '周一', icon: '⚡', title: '雷霆与钢铁', desc: '电 / 钢 / 秩序主题池（4 二级 · 3 一级 · 3 幻兽）' },
    2: { day: 2, label: '周二', icon: '🔥', title: '烈焰与大地', desc: '火 / 地 / 岩主题池（5 二级 · 3 一级 · 3 幻兽）' },
    3: { day: 3, label: '周三', icon: '💧', title: '沧海与风暴', desc: '水 / 冰 / 风暴主题池（5 二级 · 3 一级 · 3 幻兽）' },
    4: { day: 4, label: '周四', icon: '🌿', title: '苍穹与圣剑', desc: '龙 / 飞 / 自然 / 圣剑主题池（5 二级 · 3 一级 · 3 幻兽）' },
    5: { day: 5, label: '周五', icon: '🔮', title: '精神与暗影', desc: '超能 / 暗影 / 创世主题池（5 二级 · 3 一级 · 3 幻兽）' },
  };

  // 5 Rotating Weekend Theme Events (Sat=6 & Sun=0):
  // Focused 8-boss pools (each includes 2 Kanto/Johto vanguards for newer players!)
  // Weekend Event Perks: +25% Honor Coins, +1 Bonus Affinity Gene, RP Cost -1 (min 1), Daily Host Cap 2 -> 3!
  const WEEKEND_THEMES = [
    {
      id: 'kanto-johto-towers',
      icon: '⚡',
      name: '关都城都·双塔风暴',
      desc: '三圣鸟与双塔神兽齐聚！周末全员收益 +25%、救援 RP -1、自发上限提升至 3 次！',
      bosses: [144, 145, 146, 150, 151, 249, 250, 243],
    },
    {
      id: 'hoenn-primals',
      icon: '🌋',
      name: '丰缘·超古代海陆空',
      desc: '固拉多、盖欧卡、烈空坐觉醒！配火焰鸟/急冻鸟前锋，周末收益 +25%、RP -1！',
      bosses: [382, 383, 384, 380, 381, 385, 146, 144],
    },
    {
      id: 'sinnoh-creation',
      icon: '⏳',
      name: '神奥·时空与创世异变',
      desc: '时空双龙、骑拉帝纳与阿尔宙斯降临！配闪电鸟/超梦前锋，周末收益 +25%、RP -1！',
      bosses: [483, 484, 487, 491, 488, 493, 145, 150],
    },
    {
      id: 'unova-ideals',
      icon: '☯️',
      name: '合众·理想真实与圣剑',
      desc: '黑白冰三龙与三圣剑集结！配凤王前锋，周末收益 +25%、RP -1！',
      bosses: [643, 644, 646, 638, 639, 640, 649, 250],
    },
    {
      id: 'kalos-rift',
      icon: '✨',
      name: '卡洛斯·生死与次元裂隙',
      desc: '哲尔尼亚斯、伊裴尔塔尔、基格尔德与胡帕现身！配超梦/梦幻前锋，周末收益 +25%、RP -1！',
      bosses: [716, 717, 718, 719, 720, 721, 150, 151],
    },
  ];

  const WEEKEND_PERKS = {
    honorMult: 1.25,
    extraGene: 1,
    rpDiscount: 1,
    dailyHostCap: 3,
  };

  const RESONANCE_BONUS = {
    honorMult: 1.20,
    extraGene: 1,
  };

  const WEEKLY_FREE_PASSES = 2; // Every player gets 2 free Cross-Day Passes per week!

  // Regional active Host-Clear chains (guest rescue does NOT count!)
  const HOST_PREREQS = {
    150: [144, 145, 146], // Kanto: 3 Birds Host-Clear -> Mewtwo
    151: [150],           // Kanto: Mewtwo Host-Clear -> Mew
    249: [243, 244, 245], // Johto: 3 Beasts Host-Clear -> Lugia
    250: [243, 244, 245], // Johto: 3 Beasts Host-Clear -> Ho-Oh
    251: [249, 250],      // Johto: Lugia + Ho-Oh -> Celebi
    384: [382, 383],      // Hoenn: Kyogre + Groudon -> Rayquaza
    487: [483, 484],      // Sinnoh: Dialga + Palkia -> Giratina
    493: [483, 484, 487], // Sinnoh: Creation Trio -> Arceus
    646: [643, 644],      // Unova: Reshiram + Zekrom -> Kyurem
    718: [716, 717],      // Kalos: Xerneas + Yveltal -> Zygarde
  };

  const REGION_HP_SCALE = { kanto: 1.0, johto: 1.05, hoenn: 1.10, sinnoh: 1.15, unova: 1.20, kalos: 1.25 };

  // Compact specs for all 54 Legendaries & Mythicals (Gen I–VI)
  // [id, tier, subTier('sub'|'box'|'myth'), region, day(1..5), resonance('day'|'night'),
  //  name, en, shardName, weather, types, weakTypes, geneTypes, burstName, nature, moves]
  const RAW_54 = [
    // ── MONDAY (1): ⚡ 雷霆与钢铁 (4 Sub + 3 Box + 3 Myth = 10) ──
    [145, 'A', 'sub',  'kanto',  1, 'day',   '闪电鸟',     'Zapdos',     '闪电鸟雷羽',     'storm', ['electric', 'flying'], ['ice', 'rock'], ['electric', 'flying', 'steel'], '雷鸣风暴', 'timid', ['thunderbolt', 'hurricane', 'roost', 'heat-wave']],
    [243, 'A', 'sub',  'johto',  1, 'day',   '雷公',       'Raikou',     '雷公奔雷牙',     'storm', ['electric'], ['ground'], ['electric', 'dark', 'normal'], '万雷奔腾', 'timid', ['thunderbolt', 'shadow-ball', 'aura-sphere', 'calm-mind']],
    [379, 'A', 'sub',  'hoenn',  1, 'night', '雷吉斯奇鲁', 'Registeel',  '钢柱核心',       'sand',  ['steel'], ['fire', 'fighting', 'ground'], ['steel', 'rock', 'electric'], '钢铁堡垒炮', 'careful', ['flash-cannon', 'iron-head', 'earthquake', 'iron-defense']],
    [642, 'A', 'sub',  'unova',  1, 'day',   '雷电云',     'Thundurus',  '雷电云雷核',     'storm', ['electric', 'flying'], ['ice', 'rock'], ['electric', 'flying', 'dark'], '雷云狂岚', 'timid', ['thunderbolt', 'focus-blast', 'sludge-wave', 'nasty-plot']],
    [483, 'S', 'box',  'sinnoh', 1, 'night', '帝牙卢卡',   'Dialga',     '金刚时空晶',     'sand',  ['steel', 'dragon'], ['fighting', 'ground'], ['steel', 'dragon', 'psychic'], '时光咆哮·断界', 'modest', ['flash-cannon', 'dragon-pulse', 'earth-power', 'thunderbolt']],
    [644, 'S', 'box',  'unova',  1, 'night', '捷克罗姆',   'Zekrom',     '黑龙理想核',     'storm', ['dragon', 'electric'], ['ice', 'ground', 'dragon', 'fairy'], ['dragon', 'electric', 'dark'], '交错闪电·黑雷', 'adamant', ['dragon-claw', 'wild-charge', 'crunch', 'dragon-dance']],
    [718, 'S', 'box',  'kalos',  1, 'day',   '基格尔德',   'Zygarde',    '秩序核心细胞',   'sand',  ['dragon', 'ground'], ['ice', 'dragon', 'fairy'], ['dragon', 'ground', 'rock'], '千箭齐发·秩序', 'adamant', ['earthquake', 'dragon-claw', 'stone-edge', 'dragon-dance']],
    [385, 'S', 'myth', 'hoenn',  1, 'night', '基拉祈',     'Jirachi',    '千年许愿星砂',   'motes', ['steel', 'psychic'], ['fire', 'ground', 'ghost', 'dark'], ['steel', 'psychic', 'fairy'], '破灭之愿·星陨', 'jolly', ['iron-head', 'zen-headbutt', 'fire-punch', 'calm-mind']],
    [649, 'S', 'myth', 'unova',  1, 'night', '盖诺赛克特', 'Genesect',   '等离子光盘核',   'storm', ['bug', 'steel'], ['fire'], ['bug', 'steel', 'electric'], '高科技光炮·超载', 'timid', ['bug-buzz', 'flash-cannon', 'ice-beam', 'thunderbolt']],
    [719, 'S', 'myth', 'kalos',  1, 'day',   '蒂安希',     'Diancie',    '钻星光辉晶核',   'sand',  ['rock', 'fairy'], ['steel', 'water', 'grass', 'ground'], ['rock', 'fairy', 'steel'], '钻石风暴·极光', 'modest', ['moonblast', 'power-gem', 'earth-power', 'calm-mind']],

    // ── TUESDAY (2): 🔥 烈焰与大地 (5 Sub + 3 Box + 3 Myth = 11) ──
    [146, 'A', 'sub',  'kanto',  2, 'day',   '火焰鸟',     'Moltres',    '火焰鸟炎羽',     'ash',   ['fire', 'flying'], ['rock', 'water', 'electric'], ['fire', 'flying', 'ground'], '烈焰焚空', 'modest', ['fire-blast', 'hurricane', 'roost', 'solar-beam']],
    [244, 'A', 'sub',  'johto',  2, 'day',   '炎帝',       'Entei',      '炎帝熔岩鬃',     'sun',   ['fire'], ['water', 'ground', 'rock'], ['fire', 'rock', 'ground'], '圣炎火山爆', 'adamant', ['sacred-fire', 'stone-edge', 'iron-head', 'bulldoze']],
    [377, 'A', 'sub',  'hoenn',  2, 'day',   '雷吉洛克',   'Regirock',   '岩柱核心',       'sand',  ['rock'], ['water', 'grass', 'fighting', 'ground', 'steel'], ['rock', 'ground', 'fighting'], '崩岩镇压', 'impish', ['stone-edge', 'earthquake', 'drain-punch', 'iron-defense']],
    [485, 'A', 'sub',  'sinnoh', 2, 'night', '席多蓝恩',   'Heatran',    '熔岩钢心',       'ash',   ['fire', 'steel'], ['ground', 'water', 'fighting'], ['fire', 'steel', 'ground'], '熔岩风暴·炼狱', 'modest', ['flamethrower', 'flash-cannon', 'earth-power', 'dark-pulse']],
    [645, 'A', 'sub',  'unova',  2, 'day',   '土地云',     'Landorus',   '丰饶大地核',     'sand',  ['ground', 'flying'], ['ice', 'water'], ['ground', 'flying', 'rock'], '裂地沙暴', 'jolly', ['earthquake', 'rock-slide', 'fly', 'swords-dance']],
    [250, 'S', 'box',  'johto',  2, 'day',   '凤王',       'Ho-Oh',      '凤王虹羽',       'sun',   ['fire', 'flying'], ['rock', 'water', 'electric'], ['fire', 'flying', 'fairy'], '神圣之火·净世', 'adamant', ['sacred-fire', 'brave-bird', 'earthquake', 'recover']],
    [383, 'S', 'box',  'hoenn',  2, 'day',   '固拉多',     'Groudon',    '朱红大地核',     'sun',   ['ground'], ['water', 'grass', 'ice'], ['ground', 'fire', 'rock'], '断崖之剑·赤阳', 'adamant', ['earthquake', 'fire-punch', 'stone-edge', 'swords-dance']],
    [643, 'S', 'box',  'unova',  2, 'day',   '莱希拉姆',   'Reshiram',   '白龙真实核',     'sun',   ['dragon', 'fire'], ['ground', 'rock', 'dragon'], ['dragon', 'fire', 'psychic'], '青焰焚天·真实', 'modest', ['fire-blast', 'dragon-pulse', 'earth-power', 'solar-beam']],
    [494, 'S', 'myth', 'unova',  2, 'day',   '比克提尼',   'Victini',    '胜利V星核',      'sun',   ['psychic', 'fire'], ['water', 'ground', 'rock', 'ghost', 'dark'], ['psychic', 'fire', 'fighting'], 'V热焰·必胜冲锋', 'jolly', ['flare-blitz', 'zen-headbutt', 'brick-break', 'thunderbolt']],
    [721, 'S', 'myth', 'kalos',  2, 'day',   '波尔凯尼恩', 'Volcanion',  '蒸汽熔炉核心',   'ash',   ['fire', 'water'], ['electric', 'ground', 'rock'], ['fire', 'water', 'ground'], '蒸汽爆炸·沸腾', 'modest', ['scald', 'flamethrower', 'earth-power', 'sludge-bomb']],
    [386, 'S', 'myth', 'hoenn',  2, 'night', '代欧奇希斯', 'Deoxys',     '宇宙DNA晶核',    'motes', ['psychic'], ['bug', 'ghost', 'dark'], ['psychic', 'fighting', 'dark'], '精神突进·陨星', 'timid', ['psychic', 'focus-blast', 'ice-beam', 'thunderbolt']],

    // ── WEDNESDAY (3): 💧 沧海与风暴 (5 Sub + 3 Box + 3 Myth = 11) ──
    [144, 'A', 'sub',  'kanto',  3, 'night', '急冻鸟',     'Articuno',   '急冻鸟霜羽',     'snow',  ['ice', 'flying'], ['rock', 'fire', 'electric', 'steel'], ['ice', 'flying', 'water'], '绝对零度风暴', 'modest', ['blizzard', 'hurricane', 'roost', 'ice-beam']],
    [245, 'A', 'sub',  'johto',  3, 'day',   '水君',       'Suicune',    '水君北风晶',     'rain',  ['water'], ['electric', 'grass'], ['water', 'ice', 'fairy'], '极光北风浪', 'bold', ['scald', 'ice-beam', 'calm-mind', 'rest']],
    [378, 'A', 'sub',  'hoenn',  3, 'night', '雷吉艾斯',   'Regice',     '冰柱核心',       'snow',  ['ice'], ['fire', 'fighting', 'rock', 'steel'], ['ice', 'water', 'rock'], '极寒冰封阵', 'modest', ['ice-beam', 'thunderbolt', 'focus-blast', 'blizzard']],
    [489, 'A', 'sub',  'sinnoh', 3, 'day',   '菲奥奈',     'Phione',     '沧海浮泡晶',     'rain',  ['water'], ['electric', 'grass'], ['water', 'ice', 'fairy'], '沧海回流', 'modest', ['surf', 'ice-beam', 'dazzling-gleam', 'rain-dance']],
    [641, 'A', 'sub',  'unova',  3, 'day',   '龙卷云',     'Tornadus',   '龙卷云风核',     'gale',  ['flying'], ['electric', 'ice', 'rock'], ['flying', 'dark', 'fighting'], '暴风席卷', 'timid', ['hurricane', 'focus-blast', 'heat-wave', 'dark-pulse']],
    [382, 'S', 'box',  'hoenn',  3, 'night', '盖欧卡',     'Kyogre',     '靛蓝沧海核',     'rain',  ['water'], ['electric', 'grass'], ['water', 'electric', 'ice'], '根源波动·海啸', 'modest', ['surf', 'ice-beam', 'thunder', 'calm-mind']],
    [484, 'S', 'box',  'sinnoh', 3, 'night', '帕路奇亚',   'Palkia',     '白玉空间晶',     'rain',  ['water', 'dragon'], ['dragon', 'fairy'], ['water', 'dragon', 'psychic'], '亚空裂斩·崩界', 'timid', ['surf', 'dragon-pulse', 'fire-blast', 'thunderbolt']],
    [646, 'S', 'box',  'unova',  3, 'night', '酋雷姆',     'Kyurem',     '极寒境界核',     'snow',  ['dragon', 'ice'], ['fighting', 'rock', 'dragon', 'steel', 'fairy'], ['dragon', 'ice', 'steel'], '冰封世界·极夜', 'modest', ['ice-beam', 'dragon-pulse', 'earth-power', 'flash-cannon']],
    [490, 'S', 'myth', 'sinnoh', 3, 'day',   '玛纳霏',     'Manaphy',    '海之王子心晶',   'rain',  ['water'], ['electric', 'grass'], ['water', 'fairy', 'psychic'], '萤火沧海潮', 'timid', ['surf', 'ice-beam', 'energy-ball', 'calm-mind']],
    [647, 'S', 'myth', 'unova',  3, 'day',   '凯路迪欧',   'Keldeo',     '神秘圣剑纹章',   'rain',  ['water', 'fighting'], ['electric', 'grass', 'flying', 'psychic', 'fairy'], ['water', 'fighting', 'ice'], '神秘之剑·激流', 'timid', ['surf', 'aura-sphere', 'icy-wind', 'calm-mind']],
    [648, 'S', 'myth', 'unova',  3, 'night', '美洛耶塔',   'Meloetta',   '古老旋律乐谱',   'motes', ['normal', 'psychic'], ['bug', 'dark'], ['normal', 'psychic', 'fighting'], '古老之歌·共鸣', 'timid', ['hyper-voice', 'psychic', 'focus-blast', 'shadow-ball']],

    // ── THURSDAY (4): 🌿 苍穹与圣剑 (5 Sub + 3 Box + 3 Myth = 11) ──
    [380, 'A', 'sub',  'hoenn',  4, 'day',   '拉帝亚斯',   'Latias',     '水都红心露',     'breeze',['dragon', 'psychic'], ['ice', 'bug', 'ghost', 'dragon', 'dark', 'fairy'], ['dragon', 'psychic', 'fairy'], '薄雾球·苍穹', 'timid', ['psychic', 'dragon-pulse', 'ice-beam', 'recover']],
    [381, 'A', 'sub',  'hoenn',  4, 'day',   '拉帝欧斯',   'Latios',     '水都蓝心露',     'breeze',['dragon', 'psychic'], ['ice', 'bug', 'ghost', 'dragon', 'dark', 'fairy'], ['dragon', 'psychic', 'flying'], '洁净光芒·破空', 'timid', ['psychic', 'dragon-pulse', 'thunderbolt', 'recover']],
    [638, 'A', 'sub',  'unova',  4, 'day',   '勾帕路翁',   'Cobalion',   '钢之圣剑徽',     'gale',  ['steel', 'fighting'], ['fire', 'fighting', 'ground'], ['steel', 'fighting', 'normal'], '圣剑·钢铁斩', 'jolly', ['iron-head', 'close-combat', 'stone-edge', 'swords-dance']],
    [639, 'A', 'sub',  'unova',  4, 'day',   '代拉基翁',   'Terrakion',  '岩之圣剑徽',     'sand',  ['rock', 'fighting'], ['water', 'grass', 'fighting', 'ground', 'psychic', 'steel', 'fairy'], ['rock', 'fighting', 'ground'], '圣剑·崩岩斩', 'jolly', ['stone-edge', 'close-combat', 'earthquake', 'swords-dance']],
    [640, 'A', 'sub',  'unova',  4, 'day',   '毕力吉翁',   'Virizion',   '草之圣剑徽',     'breeze',['grass', 'fighting'], ['flying', 'fire', 'ice', 'poison', 'psychic', 'fairy'], ['grass', 'fighting', 'fairy'], '圣剑·翠叶斩', 'jolly', ['leaf-blade', 'close-combat', 'stone-edge', 'swords-dance']],
    [249, 'S', 'box',  'johto',  4, 'night', '洛奇亚',     'Lugia',      '洛奇亚银羽',     'rain',  ['psychic', 'flying'], ['rock', 'ghost', 'electric', 'ice', 'dark'], ['psychic', 'flying', 'water'], '气旋攻击·海渊', 'bold', ['aeroblast', 'psychic', 'ice-beam', 'recover']],
    [384, 'S', 'box',  'hoenn',  4, 'day',   '烈空坐',     'Rayquaza',   '苍穹翡翠鳞',     'gale',  ['dragon', 'flying'], ['ice', 'rock', 'dragon', 'fairy'], ['dragon', 'flying', 'fire'], '画龙点睛·裂空', 'jolly', ['dragon-claw', 'fly', 'earthquake', 'dragon-dance']],
    [716, 'S', 'box',  'kalos',  4, 'day',   '哲尔尼亚斯', 'Xerneas',    '生命之树圣角',   'breeze',['fairy'], ['poison', 'steel'], ['fairy', 'grass', 'psychic'], '大地掌控·生命', 'modest', ['moonblast', 'focus-blast', 'thunderbolt', 'calm-mind']],
    [151, 'S', 'myth', 'kanto',  4, 'day',   '梦幻',       'Mew',        '梦幻起源样本',   'motes', ['psychic'], ['bug', 'ghost', 'dark'], ['psychic', 'fairy', 'normal'], '起源超新星', 'timid', ['psychic', 'dazzling-gleam', 'aura-sphere', 'recover']],
    [251, 'S', 'myth', 'johto',  4, 'day',   '时拉比',     'Celebi',     '森林时之晶',     'breeze',['psychic', 'grass'], ['bug', 'fire', 'ice', 'poison', 'flying', 'ghost', 'dark'], ['psychic', 'grass', 'fairy'], '时之森林波动', 'timid', ['giga-drain', 'psychic', 'earth-power', 'recover']],
    [492, 'S', 'myth', 'sinnoh', 4, 'day',   '谢米',       'Shaymin',    '葛拉西蒂亚花核', 'breeze',['grass'], ['fire', 'ice', 'poison', 'flying', 'bug'], ['grass', 'flying', 'fairy'], '种子闪光·花岚', 'timid', ['energy-ball', 'air-slash', 'earth-power', 'synthesis']],

    // ── FRIDAY (5): 🔮 精神与暗影 (5 Sub + 3 Box + 3 Myth = 11) ──
    [480, 'A', 'sub',  'sinnoh', 5, 'night', '由克希',     'Uxie',       '睿智湖晶',       'fog',   ['psychic'], ['bug', 'ghost', 'dark'], ['psychic', 'normal', 'fairy'], '睿智精神壁', 'bold', ['psychic', 'dazzling-gleam', 'thunderbolt', 'calm-mind']],
    [481, 'A', 'sub',  'sinnoh', 5, 'day',   '艾姆利多',   'Mesprit',    '心齐湖晶',       'fog',   ['psychic'], ['bug', 'ghost', 'dark'], ['psychic', 'fairy', 'ice'], '心灵共振波', 'timid', ['psychic', 'ice-beam', 'dazzling-gleam', 'calm-mind']],
    [482, 'A', 'sub',  'sinnoh', 5, 'day',   '亚克诺姆',   'Azelf',      '立志湖晶',       'fog',   ['psychic'], ['bug', 'ghost', 'dark'], ['psychic', 'fire', 'fighting'], '意志爆裂斩', 'timid', ['psychic', 'flamethrower', 'energy-ball', 'nasty-plot']],
    [488, 'A', 'sub',  'sinnoh', 5, 'night', '克雷色利亚', 'Cresselia',  '新月圣羽',       'motes', ['psychic'], ['bug', 'ghost', 'dark'], ['psychic', 'fairy', 'ice'], '新月之舞·银辉', 'bold', ['psychic', 'moonblast', 'ice-beam', 'moonlight']],
    [486, 'A', 'sub',  'sinnoh', 5, 'day',   '雷吉奇卡斯', 'Regigigas',  '大陆圣柱核',     'sand',  ['normal'], ['fighting'], ['normal', 'rock', 'fighting'], '捏碎·移山之力', 'adamant', ['body-slam', 'earthquake', 'stone-edge', 'drain-punch']],
    [150, 'S', 'box',  'kanto',  5, 'night', '超梦',       'Mewtwo',     '超梦基因碎片',   'motes', ['psychic'], ['bug', 'ghost', 'dark'], ['psychic', 'fighting', 'dark'], '精神击破·超载', 'timid', ['psystrike', 'aura-sphere', 'ice-beam', 'recover']],
    [487, 'S', 'box',  'sinnoh', 5, 'night', '骑拉帝纳',   'Giratina',   '白金反转晶',     'fog',   ['ghost', 'dragon'], ['ice', 'ghost', 'dragon', 'dark', 'fairy'], ['ghost', 'dragon', 'dark'], '暗影潜袭·反转界', 'adamant', ['shadow-claw', 'dragon-claw', 'earthquake', 'aura-sphere']],
    [717, 'S', 'box',  'kalos',  5, 'night', '伊裴尔塔尔', 'Yveltal',    '破坏之茧冥羽',   'fog',   ['dark', 'flying'], ['electric', 'ice', 'rock', 'fairy'], ['dark', 'flying', 'ghost'], '死亡之翼·湮灭', 'timid', ['dark-pulse', 'oblivion-wing', 'heat-wave', 'focus-blast']],
    [491, 'S', 'myth', 'sinnoh', 5, 'night', '达克莱伊',   'Darkrai',    '暗黑噩梦核',     'fog',   ['dark'], ['fighting', 'bug', 'fairy'], ['dark', 'ghost', 'poison'], '暗黑洞·永夜', 'timid', ['dark-pulse', 'ice-beam', 'sludge-bomb', 'nasty-plot']],
    [493, 'S', 'myth', 'sinnoh', 5, 'day',   '阿尔宙斯',   'Arceus',     '创世石板碎片',   'motes', ['normal'], ['fighting'], ['normal', 'dragon', 'fairy'], '制裁光砾·创世', 'timid', ['hyper-voice', 'psychic', 'ice-beam', 'recover']],
    [720, 'S', 'myth', 'kalos',  5, 'night', '胡帕',       'Hoopa',      '惩戒异界环',     'fog',   ['psychic', 'ghost'], ['ghost', 'dark'], ['psychic', 'ghost', 'dark'], '异次元洞·裂界', 'timid', ['psychic', 'shadow-ball', 'focus-blast', 'nasty-plot']],
  ];

  const BOSSES = {};
  const ALL_BOSS_IDS = [];
  for (const row of RAW_54) {
    const [id, tier, subTier, region, day, resonance, name, en, shardName, weather, types, weakTypes, geneTypes, burstName, defaultNature, defaultMoves] = row;
    const scale = REGION_HP_SCALE[region] || 1;
    const baseHp = tier === 'S' ? 90000 : 48000;
    BOSSES[id] = {
      id,
      tier,
      subTier, // 'sub' (二级神) | 'box' (一级神) | 'myth' (幻兽)
      region,
      day,      // 1..5 weekday pool
      resonance, // 'day' | 'night' (+20% bonus, never locks entry!)
      name,
      en,
      shardName,
      maxHp: Math.round((baseHp * scale) / 1000) * 1000,
      maxPlayers: tier === 'S' ? 8 : 6,
      durationMs: (tier === 'S' ? 20 : 15) * 60_000,
      ctMax: tier === 'S' ? 2 : 3,
      rpCost: tier === 'S' ? 3 : 2,
      shieldHits: tier === 'S' ? 16 : 12,
      weather,
      types,
      weakTypes,
      geneTypes,
      burstName,
      defaultNature,
      defaultMoves,
    };
    ALL_BOSS_IDS.push(id);
  }

  // Compute deterministic local/CST (+08:00 or system local) schedule snapshot for any timestamp
  function getSchedule(nowMs = Date.now(), tzOffsetMin = null) {
    const d = tzOffsetMin == null
      ? new Date(nowMs)
      : new Date(nowMs + (tzOffsetMin + new Date(nowMs).getTimezoneOffset()) * 60_000);
    const dow = d.getDay(); // 0=Sun, 1=Mon..5=Fri, 6=Sat
    const hour = d.getHours();
    const isWeekend = dow === 0 || dow === 6;

    // Week index (Monday-aligned) for deterministic weekend theme rotation & weekly free passes
    const dayStartMs = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
    const mondayShift = (dow + 6) % 7;
    const mondayMs = dayStartMs - mondayShift * 86400_000;
    const weekNumber = Math.floor(mondayMs / (7 * 86400_000));
    const weekKey = new Date(mondayMs).toISOString().slice(0, 10);

    const resonancePhase = (hour >= 6 && hour < 18) ? 'day' : 'night';
    const resonanceLabel = resonancePhase === 'day' ? '☀️ 白昼共鸣 (06:00~18:00)' : '🌙 暗夜共鸣 (18:00~06:00)';

    if (isWeekend) {
      const themeIdx = ((weekNumber % WEEKEND_THEMES.length) + WEEKEND_THEMES.length) % WEEKEND_THEMES.length;
      const theme = WEEKEND_THEMES[themeIdx];
      return {
        now: nowMs,
        dow,
        hour,
        weekKey,
        weekIndex: themeIdx,
        isWeekend: true,
        mode: 'weekend_theme',
        icon: theme.icon,
        title: `周末主题作战 · ${theme.name}`,
        desc: theme.desc,
        theme,
        activeBossIds: [...theme.bosses],
        perks: { ...WEEKEND_PERKS },
        resonancePhase,
        resonanceLabel,
        resonanceBonus: { ...RESONANCE_BONUS },
      };
    }

    const pool = WEEKDAY_POOLS[dow] || WEEKDAY_POOLS[1];
    const activeBossIds = ALL_BOSS_IDS.filter(id => BOSSES[id].day === dow);
    return {
      now: nowMs,
      dow,
      hour,
      weekKey,
      weekIndex: ((weekNumber % WEEKEND_THEMES.length) + WEEKEND_THEMES.length) % WEEKEND_THEMES.length,
      isWeekend: false,
      mode: 'weekday',
      icon: pool.icon,
      title: `${pool.label}生态池 · ${pool.title}`,
      desc: pool.desc,
      theme: null,
      activeBossIds,
      perks: { honorMult: 1, extraGene: 0, rpDiscount: 0, dailyHostCap: 2 },
      resonancePhase,
      resonanceLabel,
      resonanceBonus: { ...RESONANCE_BONUS },
    };
  }

  function isBossInSchedule(bossId, sched) {
    return !!(sched && Array.isArray(sched.activeBossIds) && sched.activeBossIds.includes(Number(bossId)));
  }

  function effectiveRpCost(bossId, sched) {
    const b = BOSSES[Number(bossId)];
    if (!b) return 2;
    const disc = (sched?.isWeekend && isBossInSchedule(bossId, sched)) ? (sched.perks?.rpDiscount || 0) : 0;
    return Math.max(1, b.rpCost - disc);
  }

  function effectiveDailyHostCap(bossId, sched) {
    if (sched?.isWeekend && isBossInSchedule(bossId, sched)) {
      return sched.perks?.dailyHostCap || 3;
    }
    return 2;
  }

  function bossResonanceActive(bossId, sched) {
    const b = BOSSES[Number(bossId)];
    return !!(b && sched && b.resonance === sched.resonancePhase);
  }

  global.COOP_CATALOG = {
    BOSSES,
    ALL_BOSS_IDS,
    WEEKDAY_POOLS,
    WEEKEND_THEMES,
    WEEKEND_PERKS,
    RESONANCE_BONUS,
    WEEKLY_FREE_PASSES,
    HOST_PREREQS,
    getSchedule,
    isBossInSchedule,
    effectiveRpCost,
    effectiveDailyHostCap,
    bossResonanceActive,
  };
})(typeof window !== 'undefined' ? window : globalThis);
