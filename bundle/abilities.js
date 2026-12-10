(function (global) {
  'use strict';

  let ctx = global;
  const CAPSULE_KEY = 'ability-capsule';
  const PATCH_KEY = 'ability-patch'; // Prepared for Iteration 3 (Unova Gen V Hidden Abilities)

  // Per-battle ephemeral ability state (zero save pollution!)
  // battle -> { entered: Set<uid>, flashFire: Set<uid> }
  const battleMap = new WeakMap();
  function getBState(battle) {
    if (!battle) return null;
    let st = battleMap.get(battle);
    if (!st) {
      st = { entered: new Set(), flashFire: new Set() };
      battleMap.set(battle, st);
    }
    return st;
  }

  // ── 58 Authentic Pokémon Combat Abilities across 8 Execution Engines ──────
  const DEFS = {
    // 1. Weather Summoners (linked to unified region map weather!)
    drizzle:        { name: '降雨',     icon: '🌧', desc: '登场时自动唤起雨天（同步改变全图天气 3 分钟 / 潮湿岩石 8 分钟）' },
    drought:        { name: '日照',     icon: '☀️', desc: '登场时自动唤起大晴天（同步改变全图天气 3 分钟 / 炽热岩石 8 分钟）' },
    'sand-stream':  { name: '扬沙',     icon: '🌪', desc: '登场时自动唤起沙暴（同步改变全图天气 3 分钟 / 沙沙岩石 8 分钟）' },
    'snow-warning': { name: '降雪',     icon: '❄️', desc: '登场时自动唤起降雪（同步改变全图天气 3 分钟 / 冰冷岩石 8 分钟）' },

    // 2. Type Immunity & Absorption
    levitate:        { name: '飘浮',     icon: '🪽', desc: '完全免疫地面属性招式（双打免受队友地震波及）' },
    'water-absorb':  { name: '蓄水',     icon: '💧', desc: '免疫水属性招式并回复 25% 最大 HP' },
    'storm-drain':   { name: '引水',     icon: '🌊', desc: '免疫水属性招式并提升特攻 +1 阶' },
    'volt-absorb':   { name: '蓄电',     icon: '⚡', desc: '免疫电属性招式并回复 25% 最大 HP' },
    'lightning-rod': { name: '避雷针',   icon: '🌩', desc: '免疫电属性招式并提升特攻 +1 阶' },
    'flash-fire':    { name: '引火',     icon: '🔥', desc: '免疫火属性招式，触发后自身火系威力 ×1.5' },
    'sap-sipper':    { name: '食草',     icon: '🌿', desc: '免疫草属性招式并提升攻击 +1 阶' },
    'thick-fat':     { name: '厚脂肪',   icon: '🛡', desc: '受到火与冰属性招式的伤害减半（×0.5）' },
    'dry-skin':      { name: '干燥皮肤', icon: '💧', desc: '免疫水系并回血，雨天每回合回 1/8；受火系伤害 ×1.25' },
    'wonder-guard':  { name: '神奇守护', icon: '✨', desc: '仅受到效果绝佳（≥2×）属性的直接伤害' },

    // 3. Offensive Multipliers
    'huge-power':    { name: '大力士',   icon: '💪', desc: '物理攻击力翻倍（×2.0）' },
    'pure-power':    { name: '瑜伽之力', icon: '💪', desc: '物理攻击力翻倍（×2.0）' },
    technician:      { name: '技术高手', icon: '⚙️', desc: '威力 ≤ 60 的招式威力 ×1.5' },
    'sheer-force':   { name: '强行',     icon: '💥', desc: '取消招式追加异常效果，换取威力 ×1.3' },
    adaptability:    { name: '适应力',   icon: '⚔️', desc: '本系招式属性一致加成由 ×1.5 提升至 ×2.0' },
    guts:            { name: '毅力',     icon: '🔥', desc: '处于异常状态时物攻 ×1.5 且无视灼伤降攻' },
    sniper:          { name: '狙击手',   icon: '🎯', desc: '击中要害（暴击）伤害倍率由 ×1.5 升至 ×2.25' },
    'iron-fist':     { name: '铁拳',     icon: '🥊', desc: '拳类招式威力 ×1.2' },
    reckless:        { name: '舍身',     icon: '💢', desc: '反冲类猛攻招式威力 ×1.2' },
    'compound-eyes': { name: '复眼',     icon: '👁', desc: '所有招式命中率 ×1.3' },
    hustle:          { name: '活力',     icon: '⚡', desc: '物理攻击 ×1.5，但物理招式命中率 ×0.8' },
    overgrow:        { name: '茂盛',     icon: '🌿', desc: 'HP ≤ 1/3 时草属性招式威力 ×1.5' },
    blaze:           { name: '猛火',     icon: '🔥', desc: 'HP ≤ 1/3 时火属性招式威力 ×1.5' },
    torrent:         { name: '激流',     icon: '💧', desc: 'HP ≤ 1/3 时水属性招式威力 ×1.5' },
    swarm:           { name: '虫之预感', icon: '🐛', desc: 'HP ≤ 1/3 时虫属性招式威力 ×1.5' },
    'sand-force':    { name: '沙之力',   icon: '🏜', desc: '沙暴天气下岩/地/钢属性招式威力 ×1.3' },
    'solar-power':   { name: '太阳之力', icon: '☀️', desc: '大晴天下特攻 ×1.5，每回合末自损 1/8 HP' },
    'tinted-lens':   { name: '有色眼镜', icon: '🕶', desc: '效果不好（<1×）的招式伤害翻倍（×2.0）' },
    'tough-claws':   { name: '硬爪',     icon: '🐾', desc: '物理接触招式威力 ×1.3' },
    'parental-bond': { name: '亲子爱',   icon: '👑', desc: '亲子协同追击，所有直接攻击伤害 ×1.25' },
    download:        { name: '下载',     icon: '📡', desc: '登场时自动分析敌方薄弱防御，提升自身物攻或特攻 +1 阶' },
    moxie:           { name: '自信过度', icon: '🔥', desc: '每击倒 1 名敌人，自身攻击 +1 阶' },

    // 4. Defensive & Sustain
    intimidate:      { name: '威吓',     icon: '😠', desc: '登场时震慑在场全部敌人，使其攻击 -1 阶' },
    sturdy:          { name: '结实',     icon: '🪨', desc: '满血受到致命一击时必定保留 1 HP' },
    multiscale:      { name: '多重鳞片', icon: '🐉', desc: '满血状态下受到的直接攻击伤害减半（×0.5）' },
    'marvel-scale':  { name: '神奇鳞片', icon: '✨', desc: '处于异常状态时防御 ×1.5' },
    regenerator:     { name: '再生力',   icon: '💚', desc: '战斗结束或退场时自动回复 1/3 最大 HP' },
    'poison-heal':   { name: '毒疗',     icon: '🟣', desc: '中毒状态不扣血，反而每回合末回复 1/8 最大 HP' },
    'magic-guard':   { name: '魔法防守', icon: '🔮', desc: '免疫所有非直接攻击伤害（天气/寄生/命玉反伤/异常掉血）' },
    'natural-cure':  { name: '自然回复', icon: '🍃', desc: '战斗结束时自动治愈自身所有异常状态' },
    filter:          { name: '过滤',     icon: '🛡', desc: '受到效果绝佳（≥2×）攻击时伤害 ×0.75' },
    'solid-rock':    { name: '坚硬岩石', icon: '🪨', desc: '受到效果绝佳（≥2×）攻击时伤害 ×0.75' },
    'clear-body':    { name: '恒净之躯', icon: '💎', desc: '免疫敌方造成的能力下降（如威吓/破防）' },

    // 5. Weather Speed & Sustain
    'swift-swim':    { name: '悠游自如', icon: '🌊', desc: '雨天/雷暴下速度翻倍（×2.0）' },
    chlorophyll:     { name: '叶绿素',   icon: '☀️', desc: '大晴天下速度翻倍（×2.0）' },
    'sand-rush':     { name: '拨沙',     icon: '🌪', desc: '沙暴天气下速度翻倍（×2.0）' },
    'slush-rush':    { name: '拨雪',     icon: '❄️', desc: '降雪/冰雹/暴风雪下速度翻倍（×2.0）' },
    'rain-dish':     { name: '雨盘',     icon: '🌧', desc: '雨天/雷暴下每回合末回复 1/16 最大 HP' },
    'ice-body':      { name: '冰冻之躯', icon: '❄️', desc: '降雪/冰雹/暴风雪下每回合末回复 1/16 最大 HP' },

    // 6. Control, Contact & Status Immunity
    'speed-boost':   { name: '加速',     icon: '🚀', desc: '每回合结束时速度自动 +1 阶' },
    'serene-grace':  { name: '天恩',     icon: '🌟', desc: '招式附加异常效果触发概率翻倍（×2.0）' },
    prankster:       { name: '恶作剧之心', icon: '🃏', desc: '变化招式获得先制权，优先出手' },
    contrary:        { name: '唱反调',   icon: '🔄', desc: '自身所有能力升降效果反转' },
    static:          { name: '静电',     icon: '⚡', desc: '受物理接触攻击时 30% 概率使攻击方麻痹' },
    'flame-body':    { name: '火焰之躯', icon: '🔥', desc: '受物理接触攻击时 30% 概率使攻击方灼伤' },
    'effect-spore':  { name: '孢子',     icon: '🍄', desc: '受物理接触攻击时 30% 概率使攻击方中毒/麻痹/睡眠' },
    'rough-skin':    { name: '粗糙皮肤', icon: '🦈', desc: '受物理接触攻击时反伤攻击方 1/8 最大 HP' },
    'iron-barbs':    { name: '铁刺',     icon: '🌵', desc: '受物理接触攻击时反伤攻击方 1/8 最大 HP' },
    'mold-breaker':  { name: '破格',     icon: '🔨', desc: '无视对手防御性特性（飘浮/结实/多重鳞片/厚脂肪等）' },
    protean:         { name: '变幻自如', icon: '🎭', desc: '所有攻击招式均享受本系一致加成（×1.5）' },
    'magic-bounce':  { name: '魔法镜',   icon: '🪞', desc: '免疫敌方直接施加的异常状态' },
    'keen-eye':      { name: '锐利目光', icon: '🦅', desc: '所有招式命中率 ×1.15' },
    pressure:        { name: '压迫感',   icon: '👁', desc: '强大威压使对手攻击伤害 ×0.92' },
    pickup:          { name: '捡拾',     icon: '💰', desc: '战斗胜利后额外拾取 +15% 金币' },
    immunity:        { name: '免疫',     icon: '🛡', desc: '不会陷入中毒或剧毒状态' },
    insomnia:        { name: '不眠',     icon: '👀', desc: '不会陷入睡眠状态' },
    limber:          { name: '柔软',     icon: '🌀', desc: '不会陷入麻痹状态' },
    'water-veil':    { name: '水幕',     icon: '💧', desc: '不会陷入灼伤状态' },
    'own-tempo':     { name: '我行我素', icon: '🎵', desc: '不会陷入混乱状态' },
  };

  // Merge 100% official PokeAPI canon ability catalog (all 195 Gen I–VI + Mega abilities in zh-Hans)
  if (global.ABILITIES_DATA?.CANON_DEFS) {
    for (const [k, v] of Object.entries(global.ABILITIES_DATA.CANON_DEFS)) {
      if (!DEFS[k]) {
        DEFS[k] = { name: v.name || k, icon: '🧬', desc: v.desc || '正作官方特性。' };
      } else if (v.name && !DEFS[k].name) {
        DEFS[k].name = v.name;
      }
    }
  }

  // Curated canonical Pokémon species ability map: id -> [reg1, reg2|null, hidden]
  // Families inherit automatically via EVOLUTIONS reverse-lookup!
  const SPECIES_MAP = {
    // Kanto Starters & Staples
    1: ['overgrow', null, 'chlorophyll'],
    4: ['blaze', null, 'solar-power'],
    7: ['torrent', null, 'rain-dish'],
    10: ['compound-eyes', null, 'tinted-lens'],
    12: ['compound-eyes', null, 'tinted-lens'],
    13: ['swarm', null, 'sniper'],
    15: ['swarm', null, 'sniper'],
    16: ['keen-eye', null, 'tinted-lens'],
    19: ['guts', 'hustle', 'hustle'],
    21: ['keen-eye', null, 'sniper'],
    23: ['intimidate', 'shed-skin', 'guts'],
    25: ['static', null, 'lightning-rod'],
    27: ['sand-rush', null, 'sand-rush'],
    29: ['poison-heal', 'rivalry', 'sheer-force'],
    32: ['sheer-force', 'rivalry', 'sheer-force'],
    35: ['magic-guard', 'cute-charm', 'magic-guard'],
    37: ['flash-fire', null, 'drought'],
    41: ['inner-focus', null, 'infiltrator'],
    43: ['chlorophyll', null, 'chlorophyll'],
    46: ['effect-spore', 'dry-skin', 'dry-skin'],
    48: ['compound-eyes', 'tinted-lens', 'tinted-lens'],
    50: ['sand-force', 'sand-rush', 'sand-force'],
    52: ['pickup', 'technician', 'technician'],
    54: ['swift-swim', 'cloud-nine', 'swift-swim'],
    56: ['guts', 'defiant', 'defiant'],
    58: ['intimidate', 'flash-fire', 'intimidate'],
    60: ['water-absorb', 'swift-swim', 'drizzle'],
    63: ['magic-guard', 'inner-focus', 'magic-guard'],
    66: ['guts', 'no-guard', 'guts'],
    69: ['chlorophyll', null, 'chlorophyll'],
    72: ['clear-body', 'rain-dish', 'rain-dish'],
    74: ['sturdy', 'rock-head', 'sand-force'],
    77: ['flash-fire', 'flame-body', 'flame-body'],
    79: ['own-tempo', 'regenerator', 'regenerator'],
    81: ['sturdy', 'magnet-pull', 'analytic'],
    86: ['thick-fat', 'ice-body', 'ice-body'],
    88: ['poison-heal', 'sticky-hold', 'poison-heal'],
    90: ['skill-link', 'shell-armor', 'overcoat'],
    92: ['levitate', null, 'levitate'],
    95: ['sturdy', 'rock-head', 'sheer-force'],
    96: ['insomnia', 'forewarn', 'insomnia'],
    98: ['sheer-force', 'hyper-cutter', 'sheer-force'],
    100: ['static', 'soundproof', 'static'],
    102: ['chlorophyll', null, 'chlorophyll'],
    104: ['rock-head', 'lightning-rod', 'battle-armor'],
    106: ['limber', 'reckless', 'reckless'],
    107: ['keen-eye', 'iron-fist', 'iron-fist'],
    109: ['levitate', null, 'levitate'],
    111: ['lightning-rod', 'rock-head', 'reckless'],
    113: ['natural-cure', 'serene-grace', 'natural-cure'],
    114: ['chlorophyll', 'regenerator', 'regenerator'],
    115: ['early-bird', 'scrappy', 'inner-focus'],
    116: ['swift-swim', 'sniper', 'sniper'],
    118: ['swift-swim', 'water-veil', 'lightning-rod'],
    120: ['natural-cure', 'illuminate', 'analytic'],
    122: ['filter', 'soundproof', 'technician'],
    123: ['swarm', 'technician', 'technician'],
    124: ['dry-skin', 'forewarn', 'dry-skin'],
    125: ['static', null, 'vital-spirit'],
    126: ['flame-body', null, 'vital-spirit'],
    127: ['mold-breaker', 'hyper-cutter', 'moxie'],
    128: ['intimidate', 'sheer-force', 'sheer-force'],
    129: ['swift-swim', null, 'moxie'],
    130: ['intimidate', null, 'moxie'],
    131: ['water-absorb', 'shell-armor', 'hydration'],
    133: ['adaptability', 'pickup', 'adaptability'],
    134: ['water-absorb', null, 'hydration'],
    135: ['volt-absorb', null, 'quick-feet'],
    136: ['flash-fire', null, 'guts'],
    137: ['download', 'trace', 'analytic'],
    138: ['swift-swim', 'shell-armor', 'weak-armor'],
    140: ['swift-swim', 'battle-armor', 'weak-armor'],
    142: ['rock-head', 'pressure', 'unnerve'],
    143: ['immunity', 'thick-fat', 'gluttony'],
    144: ['pressure', null, 'snow-warning'],
    145: ['pressure', null, 'static'],
    146: ['pressure', null, 'flame-body'],
    147: ['shed-skin', null, 'multiscale'],
    149: ['inner-focus', null, 'multiscale'],
    150: ['pressure', null, 'pressure'],
    151: ['synchronize', null, 'magic-guard'],

    // Johto
    152: ['overgrow', null, 'leaf-guard'],
    155: ['blaze', null, 'flash-fire'],
    158: ['torrent', null, 'sheer-force'],
    175: ['hustle', 'serene-grace', 'serene-grace'],
    179: ['static', null, 'static'],
    183: ['thick-fat', 'huge-power', 'sap-sipper'],
    186: ['water-absorb', 'damp', 'drizzle'],
    196: ['synchronize', null, 'magic-bounce'],
    197: ['synchronize', null, 'inner-focus'],
    198: ['insomnia', 'super-luck', 'prankster'],
    202: ['shadow-tag', null, 'telepathy'],
    205: ['sturdy', null, 'overcoat'],
    207: ['hyper-cutter', 'sand-veil', 'poison-heal'],
    208: ['rock-head', 'sturdy', 'sheer-force'],
    212: ['swarm', 'technician', 'technician'],
    214: ['swarm', 'guts', 'moxie'],
    215: ['keen-eye', 'pressure', 'pickpocket'],
    220: ['thick-fat', 'snow-cloak', 'thick-fat'],
    227: ['keen-eye', 'sturdy', 'sturdy'],
    228: ['flash-fire', 'early-bird', 'unnerve'],
    230: ['swift-swim', 'sniper', 'sniper'],
    232: ['sturdy', null, 'sand-veil'],
    243: ['pressure', null, 'volt-absorb'],
    244: ['pressure', null, 'flash-fire'],
    245: ['pressure', null, 'water-absorb'],
    246: ['guts', 'sand-stream', 'sand-stream'],
    248: ['sand-stream', null, 'unnerve'],
    249: ['pressure', null, 'multiscale'],
    250: ['pressure', null, 'regenerator'],
    251: ['natural-cure', null, 'natural-cure'],

    // Hoenn (Gen III — Birthplace of Abilities!)
    252: ['overgrow', null, 'unburden'],
    255: ['blaze', null, 'speed-boost'],
    258: ['torrent', null, 'damp'],
    270: ['swift-swim', 'rain-dish', 'own-tempo'],
    276: ['guts', null, 'scrappy'],
    278: ['keen-eye', 'drizzle', 'rain-dish'],
    279: ['keen-eye', 'drizzle', 'rain-dish'],
    280: ['synchronize', 'trace', 'telepathy'],
    285: ['effect-spore', 'poison-heal', 'technician'],
    290: ['compound-eyes', 'speed-boost', 'speed-boost'],
    292: ['wonder-guard', null, 'wonder-guard'],
    302: ['keen-eye', 'stall', 'prankster'],
    303: ['intimidate', 'hyper-cutter', 'sheer-force'],
    304: ['sturdy', 'rock-head', 'heavy-metal'],
    307: ['pure-power', null, 'pure-power'],
    318: ['rough-skin', null, 'speed-boost'],
    324: ['white-smoke', 'drought', 'drought'],
    328: ['levitate', 'sheer-force', 'sheer-force'],
    330: ['levitate', null, 'levitate'],
    349: ['marvel-scale', 'competitive', 'marvel-scale'],
    350: ['marvel-scale', 'competitive', 'marvel-scale'],
    359: ['pressure', 'super-luck', 'justified'],
    363: ['thick-fat', 'ice-body', 'ice-body'],
    371: ['intimidate', 'rock-head', 'moxie'],
    373: ['intimidate', null, 'moxie'],
    374: ['clear-body', null, 'clear-body'],
    380: ['levitate', null, 'levitate'],
    381: ['levitate', null, 'levitate'],
    382: ['drizzle', null, 'drizzle'],
    383: ['drought', null, 'drought'],
    384: ['air-lock', null, 'pressure'],
    385: ['serene-grace', null, 'serene-grace'],

    // Sinnoh
    387: ['overgrow', null, 'shell-armor'],
    390: ['blaze', null, 'iron-fist'],
    393: ['torrent', null, 'defiant'],
    396: ['intimidate', 'keen-eye', 'reckless'],
    403: ['intimidate', 'rivalry', 'guts'],
    406: ['natural-cure', 'poison-point', 'technician'],
    422: ['storm-drain', 'sticky-hold', 'sand-force'],
    429: ['levitate', null, 'levitate'],
    436: ['levitate', 'heatproof', 'levitate'],
    443: ['sand-veil', null, 'rough-skin'],
    445: ['sand-veil', null, 'rough-skin'],
    447: ['steadfast', 'inner-focus', 'justified'],
    448: ['steadfast', 'inner-focus', 'adaptability'],
    449: ['sand-stream', null, 'sand-force'],
    459: ['snow-warning', null, 'snow-warning'],
    462: ['sturdy', 'magnet-pull', 'analytic'],
    464: ['lightning-rod', 'solid-rock', 'reckless'],
    468: ['hustle', 'serene-grace', 'serene-grace'],
    472: ['hyper-cutter', 'sand-veil', 'poison-heal'],
    473: ['snow-cloak', 'thick-fat', 'thick-fat'],
    474: ['adaptability', 'download', 'analytic'],
    479: ['levitate', null, 'levitate'],
    485: ['flash-fire', null, 'flash-fire'],
    488: ['levitate', null, 'levitate'],

    // Unova
    495: ['overgrow', null, 'contrary'],
    498: ['blaze', null, 'reckless'],
    501: ['torrent', null, 'shell-armor'],
    529: ['sand-rush', 'sand-force', 'mold-breaker'],
    530: ['sand-rush', 'sand-force', 'mold-breaker'],
    532: ['guts', 'sheer-force', 'iron-fist'],
    546: ['prankster', 'infiltrator', 'chlorophyll'],
    551: ['intimidate', 'moxie', 'moxie'],
    554: ['hustle', 'sheer-force', 'sheer-force'],
    577: ['magic-guard', 'overcoat', 'regenerator'],
    590: ['effect-spore', null, 'regenerator'],
    597: ['iron-barbs', null, 'iron-barbs'],
    607: ['flash-fire', 'flame-body', 'infiltrator'],
    610: ['rivalry', 'mold-breaker', 'mold-breaker'],
    619: ['inner-focus', 'regenerator', 'reckless'],
    633: ['hustle', 'levitate', 'levitate'],
    635: ['levitate', null, 'levitate'],
    636: ['flame-body', null, 'swarm'],

    // Kalos
    650: ['overgrow', null, 'bulletproof'],
    653: ['blaze', null, 'magician'],
    656: ['torrent', null, 'protean'],
    661: ['flame-body', 'keen-eye', 'gale-wings'],
    679: ['no-guard', null, 'stance-change'],
    686: ['contrary', 'suction-cups', 'contrary'],
    700: ['cute-charm', null, 'pixilate'],
    704: ['sap-sipper', 'hydration', 'gooey'],

    // Iconic Mega Forms (override regular ability during Mega!)
    70031: ['thick-fat', null, 'thick-fat'],       // Mega Venusaur
    70061: ['tough-claws', null, 'tough-claws'],   // Mega Charizard X
    70062: ['drought', null, 'drought'],           // Mega Charizard Y
    70091: ['mega-launcher', null, 'torrent'],     // Mega Blastoise
    70151: ['adaptability', null, 'adaptability'], // Mega Beedrill
    70941: ['levitate', null, 'levitate'],         // Mega Gengar
    71151: ['parental-bond', null, 'parental-bond'], // Mega Kangaskhan
    71301: ['mold-breaker', null, 'mold-breaker'], // Mega Gyarados
    72121: ['technician', null, 'technician'],     // Mega Scizor
    72481: ['sand-stream', null, 'sand-stream'],   // Mega Tyranitar
    72571: ['speed-boost', null, 'speed-boost'],   // Mega Blaziken
    72601: ['swift-swim', null, 'swift-swim'],     // Mega Swampert
    73031: ['huge-power', null, 'huge-power'],     // Mega Mawile
    73061: ['filter', null, 'filter'],             // Mega Aggron
    73731: ['tough-claws', null, 'tough-claws'],   // Mega Salamence
    73761: ['tough-claws', null, 'tough-claws'],   // Mega Metagross
    74451: ['sand-force', null, 'sand-force'],     // Mega Garchomp
    74481: ['adaptability', null, 'adaptability'], // Mega Lucario
    74601: ['snow-warning', null, 'snow-warning'], // Mega Abomasnow
  };

  // Type-based fallback pool so 100% of 721+ species get authentic, functional abilities!
  const TYPE_FALLBACK = {
    fire:     ['blaze', 'flash-fire', 'flame-body'],
    water:    ['torrent', 'swift-swim', 'water-absorb'],
    grass:    ['overgrow', 'chlorophyll', 'sap-sipper'],
    electric: ['static', 'volt-absorb', 'lightning-rod'],
    ice:      ['ice-body', 'thick-fat', 'slush-rush'],
    fighting: ['guts', 'iron-fist', 'reckless'],
    poison:   ['poison-heal', 'immunity', 'regenerator'],
    ground:   ['sand-force', 'sand-rush', 'sturdy'],
    flying:   ['keen-eye', 'intimidate', 'serene-grace'],
    psychic:  ['magic-guard', 'magic-bounce', 'regenerator'],
    bug:      ['swarm', 'compound-eyes', 'tinted-lens'],
    rock:     ['sturdy', 'solid-rock', 'sand-force'],
    ghost:    ['levitate', 'prankster', 'magic-guard'],
    dragon:   ['intimidate', 'multiscale', 'mold-breaker'],
    dark:     ['moxie', 'intimidate', 'prankster'],
    steel:    ['clear-body', 'sturdy', 'filter'],
    fairy:    ['serene-grace', 'magic-guard', 'magic-bounce'],
    normal:   ['guts', 'technician', 'adaptability'],
  };

  const PUNCH_MOVES = new Set(['fire-punch', 'ice-punch', 'thunder-punch', 'drain-punch', 'mach-punch', 'bullet-punch', 'sky-uppercut', 'hammer-arm', 'mega-punch', 'dynamic-punch', 'focus-punch', 'shadow-punch', 'meteor-mash', 'power-up-punch', 'comet-punch', 'dizzy-punch']);
  const RECOIL_MOVES = new Set(['double-edge', 'brave-bird', 'flare-blitz', 'wood-hammer', 'head-smash', 'volt-tackle', 'take-down', 'submission', 'wild-charge', 'high-jump-kick', 'jump-kick']);
  const BITE_MOVES = new Set(['bite', 'crunch', 'fire-fang', 'ice-fang', 'thunder-fang', 'poison-fang', 'hyper-fang', 'psychic-fangs', 'jaw-lock']);
  const PULSE_MOVES = new Set(['aura-sphere', 'dark-pulse', 'dragon-pulse', 'water-pulse', 'heal-pulse', 'origin-pulse', 'terrain-pulse']);
  const SLICE_MOVES = new Set(['air-cutter', 'air-slash', 'aqua-cutter', 'cross-poison', 'cut', 'fury-cutter', 'leaf-blade', 'night-slash', 'psycho-cut', 'razor-leaf', 'razor-shell', 'sacred-sword', 'secret-sword', 'slash', 'solar-blade', 'x-scissor']);

  // Override SPECIES_MAP with 100% official PokeAPI canon table (all 721 base species + 155 Mega/Primal/Alternate forms)
  if (global.ABILITIES_DATA?.SPECIES_MAP) {
    Object.assign(SPECIES_MAP, global.ABILITIES_DATA.SPECIES_MAP);
  }

  // Build reverse evolution map lazily so evolved species inherit pre-evo canonical abilities
  let preEvoMap = null;
  function getPreEvo(id) {
    if (!preEvoMap && ctx.EVOLUTIONS) {
      preEvoMap = new Map();
      for (const [fromId, list] of Object.entries(ctx.EVOLUTIONS)) {
        for (const ev of (list || [])) {
          if (ev?.to && !preEvoMap.has(+ev.to)) preEvoMap.set(+ev.to, +fromId);
        }
      }
    }
    return preEvoMap?.get(+id) || null;
  }

  function sanitizeKey(k) { return k && DEFS[k] ? k : null; }

  // Resolve { reg: [a1, (a2)], hidden } for any species ID
  function speciesAbilities(speciesId) {
    const id = +speciesId;
    let entry = SPECIES_MAP[id];
    if (!entry) {
      // Walk up pre-evolution chain
      let cur = getPreEvo(id);
      let guard = 0;
      while (cur && !entry && guard++ < 4) {
        entry = SPECIES_MAP[cur];
        cur = getPreEvo(cur);
      }
    }
    if (!entry) {
      const baseId = ctx.FORMS?.baseOf ? ctx.FORMS.baseOf(id) : id;
      if (baseId !== id) entry = SPECIES_MAP[baseId];
    }
    const types = ctx.Game?.DEX?.[id]?.types || ['normal'];
    const fb = TYPE_FALLBACK[types[0]] || TYPE_FALLBACK.normal;

    if (entry) {
      const r1 = sanitizeKey(entry[0]) || fb[0];
      const r2 = sanitizeKey(entry[1]);
      const reg = r2 && r2 !== r1 ? [r1, r2] : [r1];
      // Respect official canon: if a species genuinely has no Hidden Ability (entry[2] === null), keep null!
      const hid = entry[2] ? sanitizeKey(entry[2]) : null;
      return { reg, hidden: hid };
    }
    return { reg: [fb[0], fb[1]].filter((v, i, a) => v && a.indexOf(v) === i), hidden: fb[2] || fb[0] };
  }

  function regionUnlocked(regionKey) {
    if (ctx.HELD_ITEMS?.regionUnlocked) return ctx.HELD_ITEMS.regionUnlocked(regionKey);
    if (!regionKey || regionKey === 'kanto') return true;
    const S = ctx.Game?.S;
    if (!S) return false;
    if (ctx.STORY?.regionUnlocked?.(regionKey, S.adv)) return true;
    if (Array.isArray(S.travel?.to) && S.travel.to.includes(regionKey)) return true;
    if (S.link?.to === regionKey || S.link?.from === regionKey) return true;
    const firstCh = ctx.STORY?.firstChapterOf?.(regionKey);
    return typeof firstCh === 'number' && firstCh >= 0 && (S.adv?.unlocked || 0) >= firstCh;
  }

  // Regular Abilities + Ability Capsule unlock together in Hoenn (Gen III)!
  function isUnlocked() { return regionUnlocked('hoenn'); }
  // Hidden Abilities unlock in Unova (Gen V — Iteration 3)!
  function isHiddenUnlocked() { return regionUnlocked('unova'); }

  function abilityOf(mon) {
    if (!mon || !isUnlocked()) return null;
    // Mega form overrides ability directly
    if (ctx.FORMS?.isMega?.(mon.id) && SPECIES_MAP[mon.id]) {
      return sanitizeKey(SPECIES_MAP[mon.id][0]) || null;
    }
    const spec = speciesAbilities(mon.id);
    if (mon.ability && DEFS[mon.ability]) {
      if (spec.reg.includes(mon.ability)) return mon.ability;
      if (mon.ability === spec.hidden && isHiddenUnlocked()) return mon.ability;
    }
    return spec.reg[0] || null;
  }

  function defOf(key) { return key ? (DEFS[key] || null) : null; }

  // Assign random regular ability on new capture/birth (once Hoenn unlocked)
  function rollRegular(speciesId, rng = Math.random) {
    const spec = speciesAbilities(speciesId);
    if (spec.reg.length <= 1) return spec.reg[0];
    return spec.reg[rng() < 0.5 ? 0 : 1];
  }

  // Assign ability on wild capture / receive:
  // - Hoenn+: random Regular Ability 1/2
  // - Unova & Kalos wild captures (when Unova unlocked): 5% Dream Aura Hidden Ability!
  function onReceive(mon, regionKey, isWild = true, rng = Math.random) {
    if (!mon || mon.ability || !isUnlocked()) return null;
    const spec = speciesAbilities(mon.id);
    const reg = regionKey || mon.reg || ctx.Game?.currentRegion?.() || 'kanto';
    const dreamRegion = reg === 'unova' || reg === 'kalos';
    if (isWild && isHiddenUnlocked() && dreamRegion && spec.hidden && rng() < 0.05) {
      mon.ability = spec.hidden;
      mon.dreamAura = true;
      const d = DEFS[spec.hidden];
      const nm = ctx.Game?.DEX?.[mon.id]?.name || `#${mon.id}`;
      ctx.UI?.toast?.(`✦ 梦境波动！捕获的 ${nm} 觉醒了隐藏特性【${d?.name || spec.hidden}】！`, null, 'reward');
      return mon.ability;
    }
    mon.ability = rollRegular(mon.id, rng);
    return mon.ability;
  }

  // Ability Patch (Unova Gen V): awaken Hidden Ability or toggle back to Regular Ability
  function usePatch(monUid) {
    const Game = ctx.Game;
    if (!Game) return { ok: false, error: 'no_game' };
    if (!isHiddenUnlocked()) return { ok: false, error: 'locked', msg: '推进至「合众地区 (Gen V)」后解锁隐藏特性与特性膏药！' };
    const mon = Game.getMon(monUid);
    if (!mon) return { ok: false, error: 'not_found' };
    const spec = speciesAbilities(mon.id);
    if (!spec.hidden) return { ok: false, error: 'no_hidden', msg: '该物种没有可用的隐藏特性。' };
    const cur = abilityOf(mon);
    if (Game.itemCount(PATCH_KEY) <= 0) return { ok: false, error: 'no_item', msg: '特性膏药不足！请前往「火箭队黑市 → 战术装备 (合众)」使用荣誉币兑换。' };

    const switchingToHidden = cur !== spec.hidden;
    const next = switchingToHidden ? spec.hidden : spec.reg[0];
    if (!next || next === cur) return { ok: false, error: 'same', msg: '该物种的隐藏特性与常规特性相同，无需消耗特性膏药。' };

    Game.addItem(PATCH_KEY, -1);
    mon.ability = next;
    mon.dreamAura = switchingToHidden;
    Game.save?.();
    ctx.Cloud?.touch?.();
    return { ok: true, mon, ability: next, isHidden: switchingToHidden, def: DEFS[next] };
  }

  // Ability Capsule: switch between Regular Ability 1 <-> Regular Ability 2 (bundled in Hoenn!)
  function useCapsule(monUid, targetKey) {
    const Game = ctx.Game;
    if (!Game) return { ok: false, error: 'no_game' };
    if (!isUnlocked()) return { ok: false, error: 'locked', msg: '推进至「丰缘地区」后解锁特性系统与特性胶囊！' };
    const mon = Game.getMon(monUid);
    if (!mon) return { ok: false, error: 'not_found' };
    const spec = speciesAbilities(mon.id);
    if (spec.reg.length < 2) return { ok: false, error: 'single_regular', msg: '该物种仅有 1 个常规特性，无需使用特性胶囊。' };
    const cur = abilityOf(mon);
    const next = targetKey && spec.reg.includes(targetKey) ? targetKey : spec.reg.find(k => k !== cur);
    if (!next || next === cur) return { ok: false, error: 'same' };
    if (Game.itemCount(CAPSULE_KEY) <= 0) return { ok: false, error: 'no_item', msg: '特性胶囊不足！请前往「火箭队黑市」使用荣誉币兑换。' };

    Game.addItem(CAPSULE_KEY, -1);
    mon.ability = next;
    Game.save?.();
    ctx.Cloud?.touch?.();
    return { ok: true, mon, ability: next, def: DEFS[next] };
  }

  // ── 8 Combat Ability Execution Hooks ─────────────────────────────────────

  function ignoresTargetAbility(actor) {
    const ab = abilityOf(actor);
    return ab === 'mold-breaker' || ab === 'teravolt' || ab === 'turboblaze';
  }

  // 1. Entry triggers (Intimidate, Weather Summoners, Download)
  function onEnter(battle, mon, isAlly) {
    if (!battle || !mon || !isUnlocked()) return [];
    const st = getBState(battle);
    if (st.entered.has(mon.uid)) return [];
    st.entered.add(mon.uid);

    const ab = abilityOf(mon);
    if (!ab) return [];
    const Game = ctx.Game;
    const esc = ctx.UI?.esc || (s => String(s));
    const nm = esc(Game?.DEX?.[mon.id]?.name || '');
    const logs = [];

    // Weather summoners -> set BOTH battle weather AND entire region map weather (respects Held Weather Rocks!)
    const weatherMap = {
      drizzle: 'rain', 'primordial-sea': 'rain',
      drought: 'sun', 'desolate-land': 'sun',
      'sand-stream': 'sand', 'snow-warning': 'hail',
    };
    if (weatherMap[ab]) {
      const wType = weatherMap[ab];
      const hasRock = ctx.HELD_ITEMS?.weatherDuration ? ctx.HELD_ITEMS.weatherDuration(mon, wType) : { turns: 5, mapMs: 3 * 60_000 };
      const mapMs = hasRock.turns > 5 ? hasRock.mapMs : 3 * 60_000;
      ctx.BATTLE_AI?.setBattleWeather?.(battle, wType, hasRock.turns);
      ctx.WEATHER?.setMapWeather?.(wType, mapMs);
      logs.push(`${DEFS[ab].icon} <b>${nm}</b> 的【${DEFS[ab].name}】发动，整个地区的天气发生变化！`);
    }

    // Intimidate: lower active opposing foes Atk -1 stage (unless Clear Body)
    if (ab === 'intimidate' && ctx.BATTLE_AI?.addStages) {
      const oppSlots = isAlly ? (battle.foes || []) : (battle.allies || []);
      for (const u of oppSlots) {
        const foe = isAlly ? battle.enemies?.find(e => e.uid === u) : Game?.getMon?.(u);
        if (!foe || Game.curHp(foe) <= 0) continue;
        if (abilityOf(foe) === 'clear-body' || abilityOf(foe) === 'white-smoke' || abilityOf(foe) === 'hyper-cutter') continue;
        ctx.BATTLE_AI.addStages(battle, foe, { atk: -1 });
      }
      logs.push(`😠 <b>${nm}</b> 的【威吓】发动，降低了对手的攻击！`);
    }

    // Download: +1 Atk if foe Def <= SpD, else +1 SpA
    if (ab === 'download' && ctx.BATTLE_AI?.addStages) {
      const oppSlots = isAlly ? (battle.foes || []) : (battle.allies || []);
      const firstU = oppSlots[0];
      const foe = isAlly ? battle.enemies?.find(e => e.uid === firstU) : Game?.getMon?.(firstU);
      if (foe && Game?.statsOf) {
        const stF = Game.statsOf(foe);
        const stat = stF.def <= stF.spd ? 'atk' : 'spa';
        ctx.BATTLE_AI.addStages(battle, mon, { [stat]: 1 });
        logs.push(`📡 <b>${nm}</b> 的【下载】发动，提升了${stat === 'atk' ? '攻击' : '特攻'}！`);
      }
    }

    return logs;
  }

  // 2. Type Immunity & Absorption check
  function blocksType(battle, actor, target, moveType, baseEff = 1) {
    if (!target || !moveType || !isUnlocked()) return false;
    if (ignoresTargetAbility(actor)) return false;
    const ab = abilityOf(target);
    if (!ab) return false;
    if (ab === 'levitate' && moveType === 'ground') return true;
    if ((ab === 'water-absorb' || ab === 'storm-drain' || ab === 'dry-skin' || ab === 'desolate-land') && moveType === 'water') return true;
    if ((ab === 'volt-absorb' || ab === 'lightning-rod' || ab === 'motor-drive') && moveType === 'electric') return true;
    if ((ab === 'flash-fire' || ab === 'primordial-sea') && moveType === 'fire') return true;
    if (ab === 'sap-sipper' && moveType === 'grass') return true;
    if (ab === 'wonder-guard' && baseEff <= 1) return true;
    return false;
  }

  function onBlockedHit(battle, target, moveType) {
    if (!target || !isUnlocked()) return;
    const ab = abilityOf(target);
    const Game = ctx.Game;
    if (!ab || !Game) return;
    if ((ab === 'water-absorb' && moveType === 'water') || (ab === 'volt-absorb' && moveType === 'electric') || (ab === 'dry-skin' && moveType === 'water')) {
      const max = Game.maxHp(target);
      target.hp = Math.min(max, Game.curHp(target) + Math.max(1, Math.round(max * 0.25)));
    } else if ((ab === 'storm-drain' && moveType === 'water') || (ab === 'lightning-rod' && moveType === 'electric')) {
      ctx.BATTLE_AI?.addStages?.(battle, target, { spa: 1 });
    } else if (ab === 'motor-drive' && moveType === 'electric') {
      ctx.BATTLE_AI?.addStages?.(battle, target, { spe: 1 });
    } else if (ab === 'sap-sipper' && moveType === 'grass') {
      ctx.BATTLE_AI?.addStages?.(battle, target, { atk: 1 });
    } else if (ab === 'flash-fire' && moveType === 'fire' && battle) {
      getBState(battle).flashFire.add(target.uid);
    }
  }

  // 3. Stat Multipliers (Huge Power, Guts, Hustle, Marvel Scale, Solar Power, Weather Speed!)
  function statMult(battle, mon, stat) {
    if (!mon || !isUnlocked()) return 1;
    const ab = abilityOf(mon);
    if (!ab) return 1;
    const w = ctx.BATTLE_AI?.activeWeather?.(battle) || null;
    if ((ab === 'huge-power' || ab === 'pure-power') && stat === 'atk') return 2.0;
    if (ab === 'fur-coat' && stat === 'def') return 2.0;
    if (ab === 'guts' && stat === 'atk' && mon.status) return 1.5;
    if (ab === 'toxic-boost' && stat === 'atk' && mon.status === 'poison') return 1.5;
    if (ab === 'flare-boost' && stat === 'spa' && mon.status === 'burn') return 1.5;
    if (ab === 'hustle' && stat === 'atk') return 1.5;
    if (ab === 'marvel-scale' && stat === 'def' && mon.status) return 1.5;
    if (ab === 'solar-power' && stat === 'spa' && w === 'sun') return 1.5;
    if (ab === 'defeatist' && (stat === 'atk' || stat === 'spa') && ctx.Game && ctx.Game.curHp(mon) * 2 <= ctx.Game.maxHp(mon)) return 0.5;
    if (stat === 'spe') {
      if (ab === 'quick-feet' && mon.status) return 1.5;
      if (ab === 'swift-swim' && (w === 'rain' || w === 'storm')) return 2.0;
      if (ab === 'chlorophyll' && w === 'sun') return 2.0;
      if (ab === 'sand-rush' && w === 'sand') return 2.0;
      if (ab === 'slush-rush' && (w === 'hail' || w === 'snow' || w === 'blizzard')) return 2.0;
    }
    return 1;
  }

  function ignoresBurnDrop(mon) {
    return isUnlocked() && abilityOf(mon) === 'guts';
  }

  // 4. Damage Multiplier (Offensive + Defensive abilities)
  function damageMult(battle, actor, target, move, eff) {
    if (!isUnlocked() || !move) return 1;
    const Game = ctx.Game;
    let m = 1;
    const aAb = abilityOf(actor);
    const tAb = ignoresTargetAbility(actor) ? null : abilityOf(target);
    const w = ctx.BATTLE_AI?.activeWeather?.(battle) || null;

    // Offensive
    if (aAb === 'technician' && (move.power || 0) > 0 && move.power <= 60) m *= 1.5;
    if (aAb === 'sheer-force' && ctx.STATUS?.MOVES?.[move.key]) m *= 1.3;
    if (aAb === 'adaptability' && (Game?.DEX?.[actor.id]?.types || []).includes(move.type)) m *= (2.0 / 1.5);
    if (aAb === 'protean' && !(Game?.DEX?.[actor.id]?.types || []).includes(move.type)) m *= 1.5;
    if (aAb === 'iron-fist' && PUNCH_MOVES.has(move.key)) m *= 1.2;
    if (aAb === 'strong-jaw' && BITE_MOVES.has(move.key)) m *= 1.5;
    if (aAb === 'mega-launcher' && PULSE_MOVES.has(move.key)) m *= 1.5;
    if (aAb === 'sharpness' && SLICE_MOVES.has(move.key)) m *= 1.5;
    if ((aAb === 'pixilate' || aAb === 'refrigerate' || aAb === 'aerilate') && move.type === 'normal') m *= 1.2;
    if (aAb === 'dark-aura' && move.type === 'dark') m *= 1.33;
    if (aAb === 'fairy-aura' && move.type === 'fairy') m *= 1.33;
    if (aAb === 'gale-wings' && move.type === 'flying' && Game && Game.curHp(actor) >= Game.maxHp(actor)) m *= 1.2;
    if (aAb === 'reckless' && RECOIL_MOVES.has(move.key)) m *= 1.2;
    if (aAb === 'tough-claws' && move.cat === 'phys') m *= 1.3;
    if (aAb === 'parental-bond') m *= 1.25;
    if (aAb === 'tinted-lens' && eff > 0 && eff < 1) m *= 2.0;
    if (aAb === 'sand-force' && w === 'sand' && (move.type === 'rock' || move.type === 'ground' || move.type === 'steel')) m *= 1.3;
    if (aAb === 'flash-fire' && move.type === 'fire' && battle && battleMap.get(battle)?.flashFire.has(actor.uid)) m *= 1.5;
    if (Game && Game.curHp(actor) <= Game.maxHp(actor) / 3) {
      if ((aAb === 'overgrow' && move.type === 'grass') ||
          (aAb === 'blaze' && move.type === 'fire') ||
          (aAb === 'torrent' && move.type === 'water') ||
          (aAb === 'swarm' && move.type === 'bug')) m *= 1.5;
    }

    // Defensive
    if (tAb === 'thick-fat' && (move.type === 'fire' || move.type === 'ice')) m *= 0.5;
    if (tAb === 'heatproof' && move.type === 'fire') m *= 0.5;
    if (tAb === 'dry-skin' && move.type === 'fire') m *= 1.25;
    if (tAb === 'multiscale' && Game && Game.curHp(target) >= Game.maxHp(target)) m *= 0.5;
    if ((tAb === 'filter' || tAb === 'solid-rock') && eff > 1) m *= 0.75;
    if (tAb === 'pressure') m *= 0.92;

    return m;
  }

  function accMult(actor, move) {
    if (!actor || !isUnlocked()) return 1;
    const ab = abilityOf(actor);
    if (ab === 'no-guard') return 999;
    if (ab === 'compound-eyes') return 1.3;
    if (ab === 'victory-star') return 1.1;
    if (ab === 'keen-eye') return 1.15;
    if (ab === 'hustle' && move?.cat === 'phys') return 0.8;
    return 1;
  }

  function critMult(actor, base) {
    return isUnlocked() && abilityOf(actor) === 'sniper' ? 2.25 : base;
  }

  function secondaryChanceMult(actor) {
    if (!actor || !isUnlocked()) return 1;
    const ab = abilityOf(actor);
    if (ab === 'serene-grace') return 2.0;
    if (ab === 'sheer-force') return 0;
    return 1;
  }

  function trySturdy(battle, actor, target, dmg) {
    if (!target || dmg <= 0 || !isUnlocked()) return dmg;
    if (ignoresTargetAbility(actor) || abilityOf(target) !== 'sturdy') return dmg;
    const Game = ctx.Game;
    const cur = Game.curHp(target);
    if (cur >= Game.maxHp(target) && dmg >= cur) return Math.max(0, cur - 1);
    return dmg;
  }

  function isImmuneToIndirect(mon) {
    if (!isUnlocked()) return false;
    const ab = abilityOf(mon);
    return ab === 'magic-guard' || ab === 'overcoat';
  }

  function isImmuneToStatus(mon, status) {
    if (!mon || !status || !isUnlocked()) return false;
    const ab = abilityOf(mon);
    if (ab === 'magic-bounce') return true;
    if (ab === 'immunity' && status === 'poison') return true;
    if ((ab === 'insomnia' || ab === 'vital-spirit' || ab === 'sweet-veil') && status === 'sleep') return true;
    if (ab === 'limber' && status === 'paralysis') return true;
    if (ab === 'water-veil' && status === 'burn') return true;
    if (ab === 'magma-armor' && status === 'freeze') return true;
    if (ab === 'own-tempo' && status === 'confusion') return true;
    return false;
  }

  function adjustStageBoosts(mon, boosts, fromFoe = false) {
    if (!mon || !boosts || !isUnlocked()) return boosts;
    const ab = abilityOf(mon);
    if (ab === 'contrary') {
      const flipped = {};
      for (const [k, v] of Object.entries(boosts)) flipped[k] = -v;
      return flipped;
    }
    if (ab === 'simple') {
      const doubled = {};
      for (const [k, v] of Object.entries(boosts)) doubled[k] = v * 2;
      return doubled;
    }
    if ((ab === 'clear-body' || ab === 'white-smoke') && fromFoe) {
      const clean = {};
      for (const [k, v] of Object.entries(boosts)) if (v >= 0) clean[k] = v;
      return clean;
    }
    if (ab === 'hyper-cutter' && fromFoe && boosts.atk < 0) return { ...boosts, atk: 0 };
    if (ab === 'big-pecks' && fromFoe && boosts.def < 0) return { ...boosts, def: 0 };
    return boosts;
  }

  // Contact triggers & Moxie KO boost
  function afterHit(battle, actor, target, move, dealt, dealDmg) {
    if (!battle || !actor || !target || !move || dealt <= 0 || !isUnlocked()) return [];
    const Game = ctx.Game;
    const tAb = abilityOf(target);
    const aAb = abilityOf(actor);
    const rng = Game?.random || Math.random;

    // Contact recoil (Rough Skin / Iron Barbs)
    if (move.cat === 'phys' && (tAb === 'rough-skin' || tAb === 'iron-barbs') && Game.curHp(actor) > 0 && !isImmuneToIndirect(actor)) {
      const rec = Math.max(1, Math.floor(Game.maxHp(actor) / 8));
      dealDmg ? dealDmg(actor, rec) : (actor.hp = Math.max(0, Game.curHp(actor) - rec));
    }

    // Contact status inflict (Static / Flame Body / Effect Spore)
    if (move.cat === 'phys' && Game.curHp(actor) > 0 && ctx.STATUS?.canGet && ctx.STATUS?.inflict && rng() < 0.30) {
      let stKey = null;
      if (tAb === 'static') stKey = 'paralysis';
      else if (tAb === 'flame-body') stKey = 'burn';
      else if (tAb === 'poison-point') stKey = 'poison';
      else if (tAb === 'effect-spore') stKey = ['poison', 'paralysis', 'sleep'][Math.floor(rng() * 3)];
      if (stKey && !isImmuneToStatus(actor, stKey) && ctx.STATUS.canGet(actor, stKey)) {
        ctx.STATUS.inflict(actor, stKey);
      }
    }
    if (move.cat === 'phys' && tAb === 'gooey' && Game.curHp(actor) > 0) {
      ctx.BATTLE_AI?.addStages?.(battle, actor, { spe: -1 });
    }
    if (move.cat === 'phys' && tAb === 'weak-armor' && Game.curHp(target) > 0) {
      ctx.BATTLE_AI?.addStages?.(battle, target, { def: -1, spe: 2 });
    }
    if (move.cat === 'phys' && aAb === 'poison-touch' && Game.curHp(target) > 0 && ctx.STATUS?.canGet && ctx.STATUS?.inflict && rng() < 0.30) {
      if (!isImmuneToStatus(target, 'poison') && ctx.STATUS.canGet(target, 'poison')) ctx.STATUS.inflict(target, 'poison');
    }

    // Moxie: +1 Atk when knocking out a target
    if (aAb === 'moxie' && Game.curHp(target) <= 0 && Game.curHp(actor) > 0) {
      ctx.BATTLE_AI?.addStages?.(battle, actor, { atk: 1 });
    }
    return [];
  }

  // Turn-end abilities: Speed Boost, Poison Heal, Rain Dish, Ice Body, Dry Skin, Solar Power
  function turnEnd(battle, mon, isAlly, dealDmg, onKo) {
    if (!battle || !mon || !isUnlocked()) return [];
    const Game = ctx.Game;
    if (!Game || Game.curHp(mon) <= 0) return [];
    const ab = abilityOf(mon);
    if (!ab) return [];
    const esc = ctx.UI?.esc || (s => String(s));
    const nm = esc(Game.DEX?.[mon.id]?.name || '');
    const max = Game.maxHp(mon);
    const w = ctx.BATTLE_AI?.activeWeather?.(battle) || null;
    const out = [];

    if (ab === 'speed-boost' && ctx.BATTLE_AI?.addStages) {
      const app = ctx.BATTLE_AI.addStages(battle, mon, { spe: 1 });
      if (app.length) {
        out.push({
          type: 'status', uid: mon.uid, side: isAlly ? 'ally' : 'enemy', status: 'heal', what: 'end',
          hp: Game.curHp(mon), maxHp: max,
          customLog: `🚀 <b>${nm}</b> 的【加速】发动，速度提升了！`,
        });
      }
    }

    if (ab === 'poison-heal' && mon.status === 'poison' && Game.curHp(mon) < max) {
      const heal = Math.max(1, Math.floor(max / 8));
      mon.hp = Math.min(max, Game.curHp(mon) + heal);
      out.push({
        type: 'status', uid: mon.uid, side: isAlly ? 'ally' : 'enemy', status: 'heal', what: 'heal',
        hp: mon.hp, maxHp: max,
        customLog: `🟣 <b>${nm}</b> 的【毒疗】回复了 ${heal} 点 HP！`,
      });
    }

    if ((ab === 'rain-dish' && (w === 'rain' || w === 'storm')) ||
        (ab === 'ice-body' && (w === 'snow' || w === 'hail' || w === 'blizzard'))) {
      if (Game.curHp(mon) < max) {
        const heal = Math.max(1, Math.floor(max / 16));
        mon.hp = Math.min(max, Game.curHp(mon) + heal);
        out.push({
          type: 'status', uid: mon.uid, side: isAlly ? 'ally' : 'enemy', status: 'heal', what: 'heal',
          hp: mon.hp, maxHp: max,
          customLog: `${DEFS[ab].icon} <b>${nm}</b> 的【${DEFS[ab].name}】回复了 ${heal} 点 HP！`,
        });
      }
    }

    if (ab === 'dry-skin' && (w === 'rain' || w === 'storm') && Game.curHp(mon) < max) {
      const heal = Math.max(1, Math.floor(max / 8));
      mon.hp = Math.min(max, Game.curHp(mon) + heal);
    }

    if (ab === 'solar-power' && w === 'sun' && !isImmuneToIndirect(mon)) {
      const chip = Math.max(1, Math.floor(max / 8));
      const newHp = dealDmg ? dealDmg(mon, chip) : Math.max(0, Game.curHp(mon) - chip);
      out.push({
        type: 'status', uid: mon.uid, side: isAlly ? 'ally' : 'enemy', status: 'burn', what: 'hurt',
        damage: chip, hp: newHp, maxHp: max,
        customLog: `☀️ <b>${nm}</b> 因【太阳之力】损失了 ${chip} 点 HP！`,
      });
      if (newHp <= 0 && onKo) out.push(...onKo(battle, mon, isAlly));
    }

    return out;
  }

  // Post-battle triggers (Regenerator 1/3 HP heal, Natural Cure status clear)
  function onBattleEnd(mons) {
    if (!isUnlocked() || !Array.isArray(mons)) return;
    const Game = ctx.Game;
    for (const m of mons) {
      if (!m) continue;
      const ab = abilityOf(m);
      if (ab === 'natural-cure' && m.status) ctx.STATUS?.clear?.(m);
      if (ab === 'regenerator' && Game && Game.curHp(m) > 0) {
        const max = Game.maxHp(m);
        m.hp = Math.min(max, Game.curHp(m) + Math.round(max / 3));
      }
    }
  }

  // ── DexCard Tile & Ability Capsule Switch Modal ──────────────────────────
  function tileHTML(mon) {
    if (!isUnlocked()) return '';
    const esc = ctx.UI?.esc || (s => String(s));
    const ab = abilityOf(mon);
    const def = defOf(ab);
    if (!def) return '';
    const spec = speciesAbilities(mon.id);
    const isHid = ab === spec.hidden && !spec.reg.includes(ab);
    const sub = isHid
      ? '<small class="nat-sub" style="color:#c084fc">✦ 隐藏特性</small>'
      : (spec.reg.length >= 2 ? '<small class="nat-sub neu">胶囊可切</small>' : '<small class="nat-sub neu">常规特性</small>');
    return `<button type="button" class="dc-fact ab-tile" data-ab="1" title="${esc(def.desc)}">特性<b>${def.icon} ${esc(def.name)}${sub}</b></button>`;
  }

  function openAbilityModal(monUid) {
    const Game = ctx.Game;
    const UI = ctx.UI;
    if (!Game || !UI || !isUnlocked()) return Promise.resolve(false);
    const mon = Game.getMon(monUid);
    if (!mon) return Promise.resolve(false);

    const esc = UI.esc || (s => String(s));
    const cur = abilityOf(mon);
    const curDef = defOf(cur);
    const spec = speciesAbilities(mon.id);
    const capQty = Game.itemCount ? Game.itemCount(CAPSULE_KEY) : 0;
    const patchQty = Game.itemCount ? Game.itemCount(PATCH_KEY) : 0;

    const rows = spec.reg.map(k => {
      const d = defOf(k);
      if (!d) return '';
      const isCur = k === cur;
      return `<div class="mint-card ${isCur ? 'cur' : 'has'}">
        <div class="mint-top"><span style="font-size:22px">${d.icon}</span><div class="mint-info"><b>${esc(d.name)}</b><small>${esc(d.desc)}</small></div></div>
        <div class="mint-act">${isCur
          ? '<span class="mint-tag cur">✓ 当前生效</span>'
          : `<button class="btn small gold" data-ab-cap="${k}" ${capQty > 0 ? '' : 'disabled'}>💊 特性胶囊切换</button>`}</div>
      </div>`;
    }).join('');

    const hidDef = defOf(spec.hidden);
    const hidSameAsReg = spec.reg.includes(spec.hidden);
    const hidRow = hidDef ? `<div class="mint-card ${cur === spec.hidden ? 'cur' : ''}" style="opacity:${isHiddenUnlocked() ? 1 : .65}">
      <div class="mint-top"><span style="font-size:22px">✦</span><div class="mint-info"><b>隐藏特性：${esc(hidDef.name)}</b><small>${esc(hidDef.desc)}</small></div></div>
      <div class="mint-act">${!isHiddenUnlocked()
        ? '<span class="mint-tag" style="color:#c084fc">🔒 进军合众 (Gen V) 解锁</span>'
        : hidSameAsReg
          ? '<span class="mint-tag cur">与常规特性相同</span>'
          : cur === spec.hidden
            ? `<button class="btn small outline" data-ab-patch="1" ${patchQty > 0 ? '' : 'disabled'}>🧪 膏药切回常规</button>`
            : `<button class="btn small gold" data-ab-patch="1" ${patchQty > 0 ? '' : 'disabled'}>🧪 特性膏药觉醒</button>`}</div>
    </div>` : `<div class="mint-card" style="opacity:.7">
      <div class="mint-top"><span style="font-size:20px">✦</span><div class="mint-info"><b>隐藏特性：无</b><small>该物种在宝可梦正作中无隐藏特性。</small></div></div>
    </div>`;

    const body = `<div class="dexcard v2">
      <div class="dc-head">
        <h2>🧬 宝可梦特性 & 胶囊/膏药</h2>
        <div class="dc-sum"><button class="dc-x" aria-label="关闭"><i class="dc-x-ic"></i></button></div>
      </div>
      <div class="mint-cur">
        当前特性：<b>${curDef ? `${curDef.icon} ${esc(curDef.name)}` : '无'}</b>
        <span class="nat-eff">${esc(curDef?.desc || '')}</span>
        <div style="margin-top:6px;font-size:12px;opacity:.85">持有特性胶囊：<b>×${capQty}</b>（丰缘解锁）${isHiddenUnlocked() ? ` · 持有特性膏药：<b>×${patchQty}</b>（合众解锁）` : ''}</div>
      </div>
      <div class="mint-grid">${rows}${hidRow}</div>
    </div>`;

    return UI.modal({
      className: 'dexcard-modal',
      body,
      actions: [],
      onOpen(el, close) {
        const x = el.querySelector('.dc-x');
        if (x) x.onclick = () => close(false);
        el.querySelectorAll('[data-ab-cap]').forEach(btn => {
          btn.onclick = () => {
            const res = useCapsule(monUid, btn.dataset.abCap);
            if (res.ok) {
              UI.toast?.(`💊 特性胶囊生效：特性切换为【${res.def.name}】！`, null, 'reward');
              close(true);
            } else if (res.msg) {
              UI.toast?.(res.msg, null, 'error');
            }
          };
        });
        const pBtn = el.querySelector('[data-ab-patch]');
        if (pBtn) {
          pBtn.onclick = () => {
            const res = usePatch(monUid);
            if (res.ok) {
              UI.toast?.(`🧪 特性膏药生效：${res.isHidden ? '觉醒隐藏特性' : '切换为常规特性'}【${res.def.name}】！`, null, 'reward');
              close(true);
            } else if (res.msg) {
              UI.toast?.(res.msg, null, 'error');
            }
          };
        }
      },
    });
  }

  function bind(appScope) {
    if (appScope) ctx = appScope;
    if (ctx.ITEM_NAMES) {
      ctx.ITEM_NAMES[CAPSULE_KEY] = '特性胶囊';
      ctx.ITEM_NAMES[PATCH_KEY] = '特性膏药';
    }
  }

  global.ABILITIES = {
    CAPSULE_KEY,
    PATCH_KEY,
    DEFS,
    SPECIES_MAP,
    bind,
    isUnlocked,
    isHiddenUnlocked,
    speciesAbilities,
    abilityOf,
    defOf,
    rollRegular,
    onReceive,
    useCapsule,
    usePatch,
    ignoresTargetAbility,
    onEnter,
    blocksType,
    onBlockedHit,
    statMult,
    ignoresBurnDrop,
    damageMult,
    accMult,
    critMult,
    secondaryChanceMult,
    trySturdy,
    isImmuneToIndirect,
    isImmuneToStatus,
    adjustStageBoosts,
    afterHit,
    turnEnd,
    onBattleEnd,
    tileHTML,
    openAbilityModal,
  };
})(window);
