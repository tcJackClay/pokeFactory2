import type { AchievementRarity, QuestDefinition } from '@rogue/shared';

export interface MasteryAchievementSpec {
  id: string;
  rootId: string;
  speciesId: string;
  nameZh: string;
  dexNum: number;
  rarity: AchievementRarity;
  familyIds: string[];
  rewardShopItemIds: string[];
  rewardGmaxSpeciesIds: string[];
}

export const MASTERY_QUEST_MONEY_REWARD = 1500;

export const MASTERY_ACHIEVEMENT_SPECS: MasteryAchievementSpec[] = [
  {
    "id": "mastery_bulbasaur",
    "rootId": "bulbasaur",
    "speciesId": "venusaur",
    "nameZh": "妙蛙花",
    "dexNum": 3,
    "rarity": "epic",
    "familyIds": [
      "bulbasaur",
      "venusaur",
      "ivysaur"
    ],
    "rewardShopItemIds": [
      "venusaurite"
    ],
    "rewardGmaxSpeciesIds": [
      "venusaur"
    ]
  },
  {
    "id": "mastery_charmander",
    "rootId": "charmander",
    "speciesId": "charizard",
    "nameZh": "喷火龙",
    "dexNum": 6,
    "rarity": "epic",
    "familyIds": [
      "charmander",
      "charizard",
      "charmeleon"
    ],
    "rewardShopItemIds": [
      "charizarditex",
      "charizarditey"
    ],
    "rewardGmaxSpeciesIds": [
      "charizard"
    ]
  },
  {
    "id": "mastery_squirtle",
    "rootId": "squirtle",
    "speciesId": "blastoise",
    "nameZh": "水箭龟",
    "dexNum": 9,
    "rarity": "epic",
    "familyIds": [
      "squirtle",
      "blastoise",
      "wartortle"
    ],
    "rewardShopItemIds": [
      "blastoisinite"
    ],
    "rewardGmaxSpeciesIds": [
      "blastoise"
    ]
  },
  {
    "id": "mastery_caterpie",
    "rootId": "caterpie",
    "speciesId": "butterfree",
    "nameZh": "巴大蝶",
    "dexNum": 12,
    "rarity": "rare",
    "familyIds": [
      "caterpie",
      "butterfree",
      "metapod"
    ],
    "rewardShopItemIds": [],
    "rewardGmaxSpeciesIds": [
      "butterfree"
    ]
  },
  {
    "id": "mastery_weedle",
    "rootId": "weedle",
    "speciesId": "beedrill",
    "nameZh": "大针蜂",
    "dexNum": 15,
    "rarity": "rare",
    "familyIds": [
      "weedle",
      "beedrill",
      "kakuna"
    ],
    "rewardShopItemIds": [
      "beedrillite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_pidgey",
    "rootId": "pidgey",
    "speciesId": "pidgeot",
    "nameZh": "大比鸟",
    "dexNum": 18,
    "rarity": "rare",
    "familyIds": [
      "pidgey",
      "pidgeot",
      "pidgeotto"
    ],
    "rewardShopItemIds": [
      "pidgeotite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_pichu",
    "rootId": "pichu",
    "speciesId": "pikachu",
    "nameZh": "皮卡丘",
    "dexNum": 25,
    "rarity": "epic",
    "familyIds": [
      "pichu",
      "pikachu",
      "raichu",
      "raichualola"
    ],
    "rewardShopItemIds": [
      "raichunitex",
      "raichunitey",
      "pikaniumz",
      "aloraichiumz"
    ],
    "rewardGmaxSpeciesIds": [
      "pikachu"
    ]
  },
  {
    "id": "mastery_cleffa",
    "rootId": "cleffa",
    "speciesId": "clefable",
    "nameZh": "皮可西",
    "dexNum": 36,
    "rarity": "rare",
    "familyIds": [
      "cleffa",
      "clefable",
      "clefairy"
    ],
    "rewardShopItemIds": [
      "clefablite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_meowth",
    "rootId": "meowth",
    "speciesId": "meowth",
    "nameZh": "喵喵",
    "dexNum": 52,
    "rarity": "rare",
    "familyIds": [
      "meowth",
      "persian",
      "meowthalola",
      "meowthgalar",
      "persianalola",
      "perrserker"
    ],
    "rewardShopItemIds": [],
    "rewardGmaxSpeciesIds": [
      "meowth"
    ]
  },
  {
    "id": "mastery_abra",
    "rootId": "abra",
    "speciesId": "alakazam",
    "nameZh": "胡地",
    "dexNum": 65,
    "rarity": "rare",
    "familyIds": [
      "abra",
      "alakazam",
      "kadabra"
    ],
    "rewardShopItemIds": [
      "alakazite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_machop",
    "rootId": "machop",
    "speciesId": "machamp",
    "nameZh": "怪力",
    "dexNum": 68,
    "rarity": "rare",
    "familyIds": [
      "machop",
      "machamp",
      "machoke"
    ],
    "rewardShopItemIds": [],
    "rewardGmaxSpeciesIds": [
      "machamp"
    ]
  },
  {
    "id": "mastery_bellsprout",
    "rootId": "bellsprout",
    "speciesId": "victreebel",
    "nameZh": "大食花",
    "dexNum": 71,
    "rarity": "rare",
    "familyIds": [
      "bellsprout",
      "victreebel",
      "weepinbell"
    ],
    "rewardShopItemIds": [
      "victreebelite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_slowpoke",
    "rootId": "slowpoke",
    "speciesId": "slowbro",
    "nameZh": "呆壳兽",
    "dexNum": 80,
    "rarity": "rare",
    "familyIds": [
      "slowpoke",
      "slowbro",
      "slowking",
      "slowpokegalar",
      "slowbrogalar",
      "slowkinggalar"
    ],
    "rewardShopItemIds": [
      "slowbronite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_gastly",
    "rootId": "gastly",
    "speciesId": "gengar",
    "nameZh": "耿鬼",
    "dexNum": 94,
    "rarity": "epic",
    "familyIds": [
      "gastly",
      "gengar",
      "haunter"
    ],
    "rewardShopItemIds": [
      "gengarite"
    ],
    "rewardGmaxSpeciesIds": [
      "gengar"
    ]
  },
  {
    "id": "mastery_krabby",
    "rootId": "krabby",
    "speciesId": "kingler",
    "nameZh": "巨钳蟹",
    "dexNum": 99,
    "rarity": "rare",
    "familyIds": [
      "krabby",
      "kingler"
    ],
    "rewardShopItemIds": [],
    "rewardGmaxSpeciesIds": [
      "kingler"
    ]
  },
  {
    "id": "mastery_kangaskhan",
    "rootId": "kangaskhan",
    "speciesId": "kangaskhan",
    "nameZh": "袋兽",
    "dexNum": 115,
    "rarity": "rare",
    "familyIds": [
      "kangaskhan"
    ],
    "rewardShopItemIds": [
      "kangaskhanite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_staryu",
    "rootId": "staryu",
    "speciesId": "starmie",
    "nameZh": "宝石海星",
    "dexNum": 121,
    "rarity": "rare",
    "familyIds": [
      "staryu",
      "starmie"
    ],
    "rewardShopItemIds": [
      "starminite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_pinsir",
    "rootId": "pinsir",
    "speciesId": "pinsir",
    "nameZh": "凯罗斯",
    "dexNum": 127,
    "rarity": "rare",
    "familyIds": [
      "pinsir"
    ],
    "rewardShopItemIds": [
      "pinsirite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_magikarp",
    "rootId": "magikarp",
    "speciesId": "gyarados",
    "nameZh": "暴鲤龙",
    "dexNum": 130,
    "rarity": "rare",
    "familyIds": [
      "magikarp",
      "gyarados"
    ],
    "rewardShopItemIds": [
      "gyaradosite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_lapras",
    "rootId": "lapras",
    "speciesId": "lapras",
    "nameZh": "拉普拉斯",
    "dexNum": 131,
    "rarity": "rare",
    "familyIds": [
      "lapras"
    ],
    "rewardShopItemIds": [],
    "rewardGmaxSpeciesIds": [
      "lapras"
    ]
  },
  {
    "id": "mastery_eevee",
    "rootId": "eevee",
    "speciesId": "eevee",
    "nameZh": "伊布",
    "dexNum": 133,
    "rarity": "epic",
    "familyIds": [
      "eevee",
      "vaporeon",
      "jolteon",
      "flareon",
      "espeon",
      "umbreon",
      "leafeon",
      "glaceon",
      "sylveon"
    ],
    "rewardShopItemIds": [
      "eeviumz"
    ],
    "rewardGmaxSpeciesIds": [
      "eevee"
    ]
  },
  {
    "id": "mastery_aerodactyl",
    "rootId": "aerodactyl",
    "speciesId": "aerodactyl",
    "nameZh": "化石翼龙",
    "dexNum": 142,
    "rarity": "rare",
    "familyIds": [
      "aerodactyl"
    ],
    "rewardShopItemIds": [
      "aerodactylite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_munchlax",
    "rootId": "munchlax",
    "speciesId": "snorlax",
    "nameZh": "卡比兽",
    "dexNum": 143,
    "rarity": "epic",
    "familyIds": [
      "munchlax",
      "snorlax"
    ],
    "rewardShopItemIds": [
      "snorliumz"
    ],
    "rewardGmaxSpeciesIds": [
      "snorlax"
    ]
  },
  {
    "id": "mastery_dratini",
    "rootId": "dratini",
    "speciesId": "dragonite",
    "nameZh": "快龙",
    "dexNum": 149,
    "rarity": "rare",
    "familyIds": [
      "dratini",
      "dragonite",
      "dragonair"
    ],
    "rewardShopItemIds": [
      "dragoninite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_mewtwo",
    "rootId": "mewtwo",
    "speciesId": "mewtwo",
    "nameZh": "超梦",
    "dexNum": 150,
    "rarity": "legendary",
    "familyIds": [
      "mewtwo"
    ],
    "rewardShopItemIds": [
      "mewtwonitex",
      "mewtwonitey"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_mew",
    "rootId": "mew",
    "speciesId": "mew",
    "nameZh": "梦幻",
    "dexNum": 151,
    "rarity": "legendary",
    "familyIds": [
      "mew"
    ],
    "rewardShopItemIds": [
      "mewniumz"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_chikorita",
    "rootId": "chikorita",
    "speciesId": "meganium",
    "nameZh": "大竺葵",
    "dexNum": 154,
    "rarity": "rare",
    "familyIds": [
      "chikorita",
      "meganium",
      "bayleef"
    ],
    "rewardShopItemIds": [
      "meganiumite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_totodile",
    "rootId": "totodile",
    "speciesId": "feraligatr",
    "nameZh": "大力鳄",
    "dexNum": 160,
    "rarity": "rare",
    "familyIds": [
      "totodile",
      "feraligatr",
      "croconaw"
    ],
    "rewardShopItemIds": [
      "feraligite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_mareep",
    "rootId": "mareep",
    "speciesId": "ampharos",
    "nameZh": "电龙",
    "dexNum": 181,
    "rarity": "rare",
    "familyIds": [
      "mareep",
      "ampharos",
      "flaaffy"
    ],
    "rewardShopItemIds": [
      "ampharosite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_onix",
    "rootId": "onix",
    "speciesId": "steelix",
    "nameZh": "大钢蛇",
    "dexNum": 208,
    "rarity": "rare",
    "familyIds": [
      "onix",
      "steelix"
    ],
    "rewardShopItemIds": [
      "steelixite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_scyther",
    "rootId": "scyther",
    "speciesId": "scizor",
    "nameZh": "巨钳螳螂",
    "dexNum": 212,
    "rarity": "rare",
    "familyIds": [
      "scyther",
      "scizor",
      "kleavor"
    ],
    "rewardShopItemIds": [
      "scizorite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_heracross",
    "rootId": "heracross",
    "speciesId": "heracross",
    "nameZh": "赫拉克罗斯",
    "dexNum": 214,
    "rarity": "rare",
    "familyIds": [
      "heracross"
    ],
    "rewardShopItemIds": [
      "heracronite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_skarmory",
    "rootId": "skarmory",
    "speciesId": "skarmory",
    "nameZh": "盔甲鸟",
    "dexNum": 227,
    "rarity": "rare",
    "familyIds": [
      "skarmory"
    ],
    "rewardShopItemIds": [
      "skarmorite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_houndour",
    "rootId": "houndour",
    "speciesId": "houndoom",
    "nameZh": "黑鲁加",
    "dexNum": 229,
    "rarity": "rare",
    "familyIds": [
      "houndour",
      "houndoom"
    ],
    "rewardShopItemIds": [
      "houndoominite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_larvitar",
    "rootId": "larvitar",
    "speciesId": "tyranitar",
    "nameZh": "班基拉斯",
    "dexNum": 248,
    "rarity": "rare",
    "familyIds": [
      "larvitar",
      "tyranitar",
      "pupitar"
    ],
    "rewardShopItemIds": [
      "tyranitarite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_treecko",
    "rootId": "treecko",
    "speciesId": "sceptile",
    "nameZh": "蜥蜴王",
    "dexNum": 254,
    "rarity": "rare",
    "familyIds": [
      "treecko",
      "sceptile",
      "grovyle"
    ],
    "rewardShopItemIds": [
      "sceptilite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_torchic",
    "rootId": "torchic",
    "speciesId": "blaziken",
    "nameZh": "火焰鸡",
    "dexNum": 257,
    "rarity": "rare",
    "familyIds": [
      "torchic",
      "blaziken",
      "combusken"
    ],
    "rewardShopItemIds": [
      "blazikenite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_mudkip",
    "rootId": "mudkip",
    "speciesId": "swampert",
    "nameZh": "巨沼怪",
    "dexNum": 260,
    "rarity": "rare",
    "familyIds": [
      "mudkip",
      "swampert",
      "marshtomp"
    ],
    "rewardShopItemIds": [
      "swampertite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_ralts",
    "rootId": "ralts",
    "speciesId": "gardevoir",
    "nameZh": "沙奈朵",
    "dexNum": 282,
    "rarity": "epic",
    "familyIds": [
      "ralts",
      "gardevoir",
      "kirlia",
      "gallade"
    ],
    "rewardShopItemIds": [
      "gardevoirite",
      "galladite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_sableye",
    "rootId": "sableye",
    "speciesId": "sableye",
    "nameZh": "勾魂眼",
    "dexNum": 302,
    "rarity": "rare",
    "familyIds": [
      "sableye"
    ],
    "rewardShopItemIds": [
      "sablenite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_mawile",
    "rootId": "mawile",
    "speciesId": "mawile",
    "nameZh": "大嘴娃",
    "dexNum": 303,
    "rarity": "rare",
    "familyIds": [
      "mawile"
    ],
    "rewardShopItemIds": [
      "mawilite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_aron",
    "rootId": "aron",
    "speciesId": "aggron",
    "nameZh": "波士可多拉",
    "dexNum": 306,
    "rarity": "rare",
    "familyIds": [
      "aron",
      "aggron",
      "lairon"
    ],
    "rewardShopItemIds": [
      "aggronite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_meditite",
    "rootId": "meditite",
    "speciesId": "medicham",
    "nameZh": "恰雷姆",
    "dexNum": 308,
    "rarity": "rare",
    "familyIds": [
      "meditite",
      "medicham"
    ],
    "rewardShopItemIds": [
      "medichamite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_electrike",
    "rootId": "electrike",
    "speciesId": "manectric",
    "nameZh": "雷电兽",
    "dexNum": 310,
    "rarity": "rare",
    "familyIds": [
      "electrike",
      "manectric"
    ],
    "rewardShopItemIds": [
      "manectite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_carvanha",
    "rootId": "carvanha",
    "speciesId": "sharpedo",
    "nameZh": "巨牙鲨",
    "dexNum": 319,
    "rarity": "rare",
    "familyIds": [
      "carvanha",
      "sharpedo"
    ],
    "rewardShopItemIds": [
      "sharpedonite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_numel",
    "rootId": "numel",
    "speciesId": "camerupt",
    "nameZh": "喷火驼",
    "dexNum": 323,
    "rarity": "rare",
    "familyIds": [
      "numel",
      "camerupt"
    ],
    "rewardShopItemIds": [
      "cameruptite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_swablu",
    "rootId": "swablu",
    "speciesId": "altaria",
    "nameZh": "七夕青鸟",
    "dexNum": 334,
    "rarity": "rare",
    "familyIds": [
      "swablu",
      "altaria"
    ],
    "rewardShopItemIds": [
      "altarianite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_shuppet",
    "rootId": "shuppet",
    "speciesId": "banette",
    "nameZh": "诅咒娃娃",
    "dexNum": 354,
    "rarity": "rare",
    "familyIds": [
      "shuppet",
      "banette"
    ],
    "rewardShopItemIds": [
      "banettite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_chingling",
    "rootId": "chingling",
    "speciesId": "chimecho",
    "nameZh": "风铃铃",
    "dexNum": 358,
    "rarity": "rare",
    "familyIds": [
      "chingling",
      "chimecho"
    ],
    "rewardShopItemIds": [
      "chimechite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_absol",
    "rootId": "absol",
    "speciesId": "absol",
    "nameZh": "阿勃梭鲁",
    "dexNum": 359,
    "rarity": "epic",
    "familyIds": [
      "absol"
    ],
    "rewardShopItemIds": [
      "absolite",
      "absolitez"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_snorunt",
    "rootId": "snorunt",
    "speciesId": "glalie",
    "nameZh": "冰鬼护",
    "dexNum": 362,
    "rarity": "epic",
    "familyIds": [
      "snorunt",
      "glalie",
      "froslass"
    ],
    "rewardShopItemIds": [
      "glalitite",
      "froslassite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_bagon",
    "rootId": "bagon",
    "speciesId": "salamence",
    "nameZh": "暴飞龙",
    "dexNum": 373,
    "rarity": "rare",
    "familyIds": [
      "bagon",
      "salamence",
      "shelgon"
    ],
    "rewardShopItemIds": [
      "salamencite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_beldum",
    "rootId": "beldum",
    "speciesId": "metagross",
    "nameZh": "巨金怪",
    "dexNum": 376,
    "rarity": "rare",
    "familyIds": [
      "beldum",
      "metagross",
      "metang"
    ],
    "rewardShopItemIds": [
      "metagrossite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_latias",
    "rootId": "latias",
    "speciesId": "latias",
    "nameZh": "拉帝亚斯",
    "dexNum": 380,
    "rarity": "legendary",
    "familyIds": [
      "latias"
    ],
    "rewardShopItemIds": [
      "latiasite",
      "souldew"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_latios",
    "rootId": "latios",
    "speciesId": "latios",
    "nameZh": "拉帝欧斯",
    "dexNum": 381,
    "rarity": "legendary",
    "familyIds": [
      "latios"
    ],
    "rewardShopItemIds": [
      "latiosite",
      "souldew"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_kyogre",
    "rootId": "kyogre",
    "speciesId": "kyogre",
    "nameZh": "盖欧卡",
    "dexNum": 382,
    "rarity": "legendary",
    "familyIds": [
      "kyogre"
    ],
    "rewardShopItemIds": [
      "blueorb"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_groudon",
    "rootId": "groudon",
    "speciesId": "groudon",
    "nameZh": "固拉多",
    "dexNum": 383,
    "rarity": "legendary",
    "familyIds": [
      "groudon"
    ],
    "rewardShopItemIds": [
      "redorb"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_starly",
    "rootId": "starly",
    "speciesId": "staraptor",
    "nameZh": "姆克鹰",
    "dexNum": 398,
    "rarity": "rare",
    "familyIds": [
      "starly",
      "staraptor",
      "staravia"
    ],
    "rewardShopItemIds": [
      "staraptite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_buneary",
    "rootId": "buneary",
    "speciesId": "lopunny",
    "nameZh": "长耳兔",
    "dexNum": 428,
    "rarity": "rare",
    "familyIds": [
      "buneary",
      "lopunny"
    ],
    "rewardShopItemIds": [
      "lopunnite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_gible",
    "rootId": "gible",
    "speciesId": "garchomp",
    "nameZh": "烈咬陆鲨",
    "dexNum": 445,
    "rarity": "epic",
    "familyIds": [
      "gible",
      "garchomp",
      "gabite"
    ],
    "rewardShopItemIds": [
      "garchompite",
      "garchompitez"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_riolu",
    "rootId": "riolu",
    "speciesId": "lucario",
    "nameZh": "路卡利欧",
    "dexNum": 448,
    "rarity": "epic",
    "familyIds": [
      "riolu",
      "lucario"
    ],
    "rewardShopItemIds": [
      "lucarionite",
      "lucarionitez"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_snover",
    "rootId": "snover",
    "speciesId": "abomasnow",
    "nameZh": "暴雪王",
    "dexNum": 460,
    "rarity": "rare",
    "familyIds": [
      "snover",
      "abomasnow"
    ],
    "rewardShopItemIds": [
      "abomasite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_dialga",
    "rootId": "dialga",
    "speciesId": "dialga",
    "nameZh": "帝牙卢卡",
    "dexNum": 483,
    "rarity": "legendary",
    "familyIds": [
      "dialga",
      "dialgaorigin"
    ],
    "rewardShopItemIds": [
      "adamantcrystal",
      "adamantorb"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_palkia",
    "rootId": "palkia",
    "speciesId": "palkia",
    "nameZh": "帕路奇亚",
    "dexNum": 484,
    "rarity": "legendary",
    "familyIds": [
      "palkia",
      "palkiaorigin"
    ],
    "rewardShopItemIds": [
      "lustrousglobe",
      "lustrousorb"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_heatran",
    "rootId": "heatran",
    "speciesId": "heatran",
    "nameZh": "席多蓝恩",
    "dexNum": 485,
    "rarity": "legendary",
    "familyIds": [
      "heatran"
    ],
    "rewardShopItemIds": [
      "heatranite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_giratina",
    "rootId": "giratina",
    "speciesId": "giratina",
    "nameZh": "骑拉帝纳",
    "dexNum": 487,
    "rarity": "legendary",
    "familyIds": [
      "giratina",
      "giratinaorigin"
    ],
    "rewardShopItemIds": [
      "griseouscore",
      "griseousorb"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_darkrai",
    "rootId": "darkrai",
    "speciesId": "darkrai",
    "nameZh": "达克莱伊",
    "dexNum": 491,
    "rarity": "legendary",
    "familyIds": [
      "darkrai"
    ],
    "rewardShopItemIds": [
      "darkranite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_arceus",
    "rootId": "arceus",
    "speciesId": "arceus",
    "nameZh": "阿尔宙斯",
    "dexNum": 493,
    "rarity": "legendary",
    "familyIds": [
      "arceus"
    ],
    "rewardShopItemIds": [
      "flameplate",
      "splashplate",
      "zapplate",
      "meadowplate",
      "icicleplate",
      "fistplate",
      "toxicplate",
      "earthplate",
      "skyplate",
      "mindplate",
      "insectplate",
      "stoneplate",
      "spookyplate",
      "dracoplate",
      "dreadplate",
      "ironplate",
      "pixieplate"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_tepig",
    "rootId": "tepig",
    "speciesId": "emboar",
    "nameZh": "炎武王",
    "dexNum": 500,
    "rarity": "rare",
    "familyIds": [
      "tepig",
      "emboar",
      "pignite"
    ],
    "rewardShopItemIds": [
      "emboarite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_drilbur",
    "rootId": "drilbur",
    "speciesId": "excadrill",
    "nameZh": "龙头地鼠",
    "dexNum": 530,
    "rarity": "rare",
    "familyIds": [
      "drilbur",
      "excadrill"
    ],
    "rewardShopItemIds": [
      "excadrite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_audino",
    "rootId": "audino",
    "speciesId": "audino",
    "nameZh": "差不多娃娃",
    "dexNum": 531,
    "rarity": "rare",
    "familyIds": [
      "audino"
    ],
    "rewardShopItemIds": [
      "audinite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_venipede",
    "rootId": "venipede",
    "speciesId": "scolipede",
    "nameZh": "蜈蚣王",
    "dexNum": 545,
    "rarity": "rare",
    "familyIds": [
      "venipede",
      "scolipede",
      "whirlipede"
    ],
    "rewardShopItemIds": [
      "scolipite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_scraggy",
    "rootId": "scraggy",
    "speciesId": "scrafty",
    "nameZh": "头巾混混",
    "dexNum": 560,
    "rarity": "rare",
    "familyIds": [
      "scraggy",
      "scrafty"
    ],
    "rewardShopItemIds": [
      "scraftinite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_trubbish",
    "rootId": "trubbish",
    "speciesId": "garbodor",
    "nameZh": "灰尘山",
    "dexNum": 569,
    "rarity": "rare",
    "familyIds": [
      "trubbish",
      "garbodor"
    ],
    "rewardShopItemIds": [],
    "rewardGmaxSpeciesIds": [
      "garbodor"
    ]
  },
  {
    "id": "mastery_tynamo",
    "rootId": "tynamo",
    "speciesId": "eelektross",
    "nameZh": "麻麻鳗鱼王",
    "dexNum": 604,
    "rarity": "rare",
    "familyIds": [
      "tynamo",
      "eelektross",
      "eelektrik"
    ],
    "rewardShopItemIds": [
      "eelektrossite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_litwick",
    "rootId": "litwick",
    "speciesId": "chandelure",
    "nameZh": "水晶灯火灵",
    "dexNum": 609,
    "rarity": "rare",
    "familyIds": [
      "litwick",
      "chandelure",
      "lampent"
    ],
    "rewardShopItemIds": [
      "chandelurite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_golett",
    "rootId": "golett",
    "speciesId": "golurk",
    "nameZh": "泥偶巨人",
    "dexNum": 623,
    "rarity": "rare",
    "familyIds": [
      "golett",
      "golurk"
    ],
    "rewardShopItemIds": [
      "golurkite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_genesect",
    "rootId": "genesect",
    "speciesId": "genesect",
    "nameZh": "盖诺赛克特",
    "dexNum": 649,
    "rarity": "legendary",
    "familyIds": [
      "genesect"
    ],
    "rewardShopItemIds": [
      "burndrive",
      "chilldrive",
      "dousedrive",
      "shockdrive"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_chespin",
    "rootId": "chespin",
    "speciesId": "chesnaught",
    "nameZh": "布里卡隆",
    "dexNum": 652,
    "rarity": "rare",
    "familyIds": [
      "chespin",
      "chesnaught",
      "quilladin"
    ],
    "rewardShopItemIds": [
      "chesnaughtite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_fennekin",
    "rootId": "fennekin",
    "speciesId": "delphox",
    "nameZh": "妖火红狐",
    "dexNum": 655,
    "rarity": "rare",
    "familyIds": [
      "fennekin",
      "delphox",
      "braixen"
    ],
    "rewardShopItemIds": [
      "delphoxite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_froakie",
    "rootId": "froakie",
    "speciesId": "greninja",
    "nameZh": "甲贺忍蛙",
    "dexNum": 658,
    "rarity": "rare",
    "familyIds": [
      "froakie",
      "greninja",
      "frogadier"
    ],
    "rewardShopItemIds": [
      "greninjite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_litleo",
    "rootId": "litleo",
    "speciesId": "pyroar",
    "nameZh": "火炎狮",
    "dexNum": 668,
    "rarity": "rare",
    "familyIds": [
      "litleo",
      "pyroar"
    ],
    "rewardShopItemIds": [
      "pyroarite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_floetteeternal",
    "rootId": "floetteeternal",
    "speciesId": "floetteeternal",
    "nameZh": "永恒花叶蒂",
    "dexNum": 670,
    "rarity": "rare",
    "familyIds": [
      "floetteeternal"
    ],
    "rewardShopItemIds": [
      "floettite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_espurr",
    "rootId": "espurr",
    "speciesId": "meowstic",
    "nameZh": "超能妙喵",
    "dexNum": 678,
    "rarity": "rare",
    "familyIds": [
      "espurr",
      "meowstic",
      "meowsticf"
    ],
    "rewardShopItemIds": [
      "meowsticite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_inkay",
    "rootId": "inkay",
    "speciesId": "malamar",
    "nameZh": "乌贼王",
    "dexNum": 687,
    "rarity": "rare",
    "familyIds": [
      "inkay",
      "malamar"
    ],
    "rewardShopItemIds": [
      "malamarite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_binacle",
    "rootId": "binacle",
    "speciesId": "barbaracle",
    "nameZh": "龟足巨铠",
    "dexNum": 689,
    "rarity": "rare",
    "familyIds": [
      "binacle",
      "barbaracle"
    ],
    "rewardShopItemIds": [
      "barbaracite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_skrelp",
    "rootId": "skrelp",
    "speciesId": "dragalge",
    "nameZh": "毒藻龙",
    "dexNum": 691,
    "rarity": "rare",
    "familyIds": [
      "skrelp",
      "dragalge"
    ],
    "rewardShopItemIds": [
      "dragalgite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_hawlucha",
    "rootId": "hawlucha",
    "speciesId": "hawlucha",
    "nameZh": "摔角鹰人",
    "dexNum": 701,
    "rarity": "rare",
    "familyIds": [
      "hawlucha"
    ],
    "rewardShopItemIds": [
      "hawluchanite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_zygarde",
    "rootId": "zygarde",
    "speciesId": "zygarde",
    "nameZh": "基格尔德",
    "dexNum": 718,
    "rarity": "legendary",
    "familyIds": [
      "zygarde",
      "zygarde10",
      "zygardecomplete"
    ],
    "rewardShopItemIds": [
      "zygardite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_diancie",
    "rootId": "diancie",
    "speciesId": "diancie",
    "nameZh": "蒂安希",
    "dexNum": 719,
    "rarity": "legendary",
    "familyIds": [
      "diancie"
    ],
    "rewardShopItemIds": [
      "diancite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_rowlet",
    "rootId": "rowlet",
    "speciesId": "decidueye",
    "nameZh": "狙射树枭",
    "dexNum": 724,
    "rarity": "rare",
    "familyIds": [
      "rowlet",
      "dartrix",
      "decidueye",
      "decidueyehisui"
    ],
    "rewardShopItemIds": [
      "decidiumz"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_litten",
    "rootId": "litten",
    "speciesId": "incineroar",
    "nameZh": "炽焰咆哮虎",
    "dexNum": 727,
    "rarity": "rare",
    "familyIds": [
      "litten",
      "torracat",
      "incineroar"
    ],
    "rewardShopItemIds": [
      "inciniumz"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_popplio",
    "rootId": "popplio",
    "speciesId": "primarina",
    "nameZh": "西狮海壬",
    "dexNum": 730,
    "rarity": "rare",
    "familyIds": [
      "popplio",
      "brionne",
      "primarina"
    ],
    "rewardShopItemIds": [
      "primariumz"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_crabrawler",
    "rootId": "crabrawler",
    "speciesId": "crabominable",
    "nameZh": "好胜毛蟹",
    "dexNum": 740,
    "rarity": "rare",
    "familyIds": [
      "crabrawler",
      "crabominable"
    ],
    "rewardShopItemIds": [
      "crabominite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_rockruff",
    "rootId": "rockruff",
    "speciesId": "lycanroc",
    "nameZh": "鬃岩狼人",
    "dexNum": 745,
    "rarity": "rare",
    "familyIds": [
      "rockruff",
      "lycanroc",
      "lycanrocmidnight",
      "lycanrocdusk"
    ],
    "rewardShopItemIds": [
      "lycaniumz"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_wimpod",
    "rootId": "wimpod",
    "speciesId": "golisopod",
    "nameZh": "具甲武者",
    "dexNum": 768,
    "rarity": "rare",
    "familyIds": [
      "wimpod",
      "golisopod"
    ],
    "rewardShopItemIds": [
      "golisopite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_typenull",
    "rootId": "typenull",
    "speciesId": "silvally",
    "nameZh": "银伴战兽",
    "dexNum": 773,
    "rarity": "legendary",
    "familyIds": [
      "typenull",
      "silvally"
    ],
    "rewardShopItemIds": [
      "firememory",
      "watermemory",
      "electricmemory",
      "grassmemory",
      "icememory",
      "fightingmemory",
      "poisonmemory",
      "groundmemory",
      "flyingmemory",
      "psychicmemory",
      "bugmemory",
      "rockmemory",
      "ghostmemory",
      "dragonmemory",
      "darkmemory",
      "steelmemory",
      "fairymemory"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_mimikyu",
    "rootId": "mimikyu",
    "speciesId": "mimikyu",
    "nameZh": "谜拟丘",
    "dexNum": 778,
    "rarity": "rare",
    "familyIds": [
      "mimikyu"
    ],
    "rewardShopItemIds": [
      "mimikiumz"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_drampa",
    "rootId": "drampa",
    "speciesId": "drampa",
    "nameZh": "老翁龙",
    "dexNum": 780,
    "rarity": "rare",
    "familyIds": [
      "drampa"
    ],
    "rewardShopItemIds": [
      "drampanite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_jangmoo",
    "rootId": "jangmoo",
    "speciesId": "kommoo",
    "nameZh": "杖尾鳞甲龙",
    "dexNum": 784,
    "rarity": "rare",
    "familyIds": [
      "jangmoo",
      "hakamoo",
      "kommoo"
    ],
    "rewardShopItemIds": [
      "kommoniumz"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_tapukoko",
    "rootId": "tapukoko",
    "speciesId": "tapukoko",
    "nameZh": "卡璞・鸣鸣",
    "dexNum": 785,
    "rarity": "legendary",
    "familyIds": [
      "tapukoko"
    ],
    "rewardShopItemIds": [
      "tapuniumz"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_tapulele",
    "rootId": "tapulele",
    "speciesId": "tapulele",
    "nameZh": "卡璞・蝶蝶",
    "dexNum": 786,
    "rarity": "legendary",
    "familyIds": [
      "tapulele"
    ],
    "rewardShopItemIds": [
      "tapuniumz"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_tapubulu",
    "rootId": "tapubulu",
    "speciesId": "tapubulu",
    "nameZh": "卡璞・哞哞",
    "dexNum": 787,
    "rarity": "legendary",
    "familyIds": [
      "tapubulu"
    ],
    "rewardShopItemIds": [
      "tapuniumz"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_tapufini",
    "rootId": "tapufini",
    "speciesId": "tapufini",
    "nameZh": "卡璞・鳍鳍",
    "dexNum": 788,
    "rarity": "legendary",
    "familyIds": [
      "tapufini"
    ],
    "rewardShopItemIds": [
      "tapuniumz"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_cosmog",
    "rootId": "cosmog",
    "speciesId": "solgaleo",
    "nameZh": "索尔迦雷欧",
    "dexNum": 791,
    "rarity": "legendary",
    "familyIds": [
      "cosmog",
      "solgaleo",
      "cosmoem",
      "lunala"
    ],
    "rewardShopItemIds": [
      "solganiumz",
      "lunaliumz"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_necrozma",
    "rootId": "necrozma",
    "speciesId": "necrozma",
    "nameZh": "奈克洛兹玛",
    "dexNum": 800,
    "rarity": "legendary",
    "familyIds": [
      "necrozma",
      "necrozmaduskmane",
      "necrozmadawnwings"
    ],
    "rewardShopItemIds": [
      "ultranecroziumz"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_magearna",
    "rootId": "magearna",
    "speciesId": "magearna",
    "nameZh": "玛机雅娜",
    "dexNum": 801,
    "rarity": "legendary",
    "familyIds": [
      "magearna",
      "magearnaoriginal"
    ],
    "rewardShopItemIds": [
      "magearnite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_marshadow",
    "rootId": "marshadow",
    "speciesId": "marshadow",
    "nameZh": "玛夏多",
    "dexNum": 802,
    "rarity": "legendary",
    "familyIds": [
      "marshadow"
    ],
    "rewardShopItemIds": [
      "marshadiumz"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_zeraora",
    "rootId": "zeraora",
    "speciesId": "zeraora",
    "nameZh": "捷拉奥拉",
    "dexNum": 807,
    "rarity": "legendary",
    "familyIds": [
      "zeraora"
    ],
    "rewardShopItemIds": [
      "zeraorite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_meltan",
    "rootId": "meltan",
    "speciesId": "melmetal",
    "nameZh": "美录梅塔",
    "dexNum": 809,
    "rarity": "legendary",
    "familyIds": [
      "meltan",
      "melmetal"
    ],
    "rewardShopItemIds": [],
    "rewardGmaxSpeciesIds": [
      "melmetal"
    ]
  },
  {
    "id": "mastery_grookey",
    "rootId": "grookey",
    "speciesId": "rillaboom",
    "nameZh": "轰擂金刚猩",
    "dexNum": 812,
    "rarity": "rare",
    "familyIds": [
      "grookey",
      "rillaboom",
      "thwackey"
    ],
    "rewardShopItemIds": [],
    "rewardGmaxSpeciesIds": [
      "rillaboom"
    ]
  },
  {
    "id": "mastery_scorbunny",
    "rootId": "scorbunny",
    "speciesId": "cinderace",
    "nameZh": "闪焰王牌",
    "dexNum": 815,
    "rarity": "rare",
    "familyIds": [
      "scorbunny",
      "cinderace",
      "raboot"
    ],
    "rewardShopItemIds": [],
    "rewardGmaxSpeciesIds": [
      "cinderace"
    ]
  },
  {
    "id": "mastery_sobble",
    "rootId": "sobble",
    "speciesId": "inteleon",
    "nameZh": "千面避役",
    "dexNum": 818,
    "rarity": "rare",
    "familyIds": [
      "sobble",
      "inteleon",
      "drizzile"
    ],
    "rewardShopItemIds": [],
    "rewardGmaxSpeciesIds": [
      "inteleon"
    ]
  },
  {
    "id": "mastery_rookidee",
    "rootId": "rookidee",
    "speciesId": "corviknight",
    "nameZh": "钢铠鸦",
    "dexNum": 823,
    "rarity": "rare",
    "familyIds": [
      "rookidee",
      "corviknight",
      "corvisquire"
    ],
    "rewardShopItemIds": [],
    "rewardGmaxSpeciesIds": [
      "corviknight"
    ]
  },
  {
    "id": "mastery_blipbug",
    "rootId": "blipbug",
    "speciesId": "orbeetle",
    "nameZh": "以欧路普",
    "dexNum": 826,
    "rarity": "rare",
    "familyIds": [
      "blipbug",
      "orbeetle",
      "dottler"
    ],
    "rewardShopItemIds": [],
    "rewardGmaxSpeciesIds": [
      "orbeetle"
    ]
  },
  {
    "id": "mastery_chewtle",
    "rootId": "chewtle",
    "speciesId": "drednaw",
    "nameZh": "暴噬龟",
    "dexNum": 834,
    "rarity": "rare",
    "familyIds": [
      "chewtle",
      "drednaw"
    ],
    "rewardShopItemIds": [],
    "rewardGmaxSpeciesIds": [
      "drednaw"
    ]
  },
  {
    "id": "mastery_rolycoly",
    "rootId": "rolycoly",
    "speciesId": "coalossal",
    "nameZh": "巨炭山",
    "dexNum": 839,
    "rarity": "rare",
    "familyIds": [
      "rolycoly",
      "coalossal",
      "carkol"
    ],
    "rewardShopItemIds": [],
    "rewardGmaxSpeciesIds": [
      "coalossal"
    ]
  },
  {
    "id": "mastery_applin",
    "rootId": "applin",
    "speciesId": "flapple",
    "nameZh": "苹裹龙",
    "dexNum": 841,
    "rarity": "epic",
    "familyIds": [
      "applin",
      "flapple",
      "appletun",
      "dipplin",
      "hydrapple"
    ],
    "rewardShopItemIds": [],
    "rewardGmaxSpeciesIds": [
      "flapple",
      "appletun"
    ]
  },
  {
    "id": "mastery_silicobra",
    "rootId": "silicobra",
    "speciesId": "sandaconda",
    "nameZh": "沙螺蟒",
    "dexNum": 844,
    "rarity": "rare",
    "familyIds": [
      "silicobra",
      "sandaconda"
    ],
    "rewardShopItemIds": [],
    "rewardGmaxSpeciesIds": [
      "sandaconda"
    ]
  },
  {
    "id": "mastery_toxel",
    "rootId": "toxel",
    "speciesId": "toxtricity",
    "nameZh": "颤弦蝾螈",
    "dexNum": 849,
    "rarity": "epic",
    "familyIds": [
      "toxel",
      "toxtricity",
      "toxtricitylowkey"
    ],
    "rewardShopItemIds": [],
    "rewardGmaxSpeciesIds": [
      "toxtricity",
      "toxtricitylowkey"
    ]
  },
  {
    "id": "mastery_sizzlipede",
    "rootId": "sizzlipede",
    "speciesId": "centiskorch",
    "nameZh": "焚焰蚣",
    "dexNum": 851,
    "rarity": "rare",
    "familyIds": [
      "sizzlipede",
      "centiskorch"
    ],
    "rewardShopItemIds": [],
    "rewardGmaxSpeciesIds": [
      "centiskorch"
    ]
  },
  {
    "id": "mastery_hatenna",
    "rootId": "hatenna",
    "speciesId": "hatterene",
    "nameZh": "布莉姆温",
    "dexNum": 858,
    "rarity": "rare",
    "familyIds": [
      "hatenna",
      "hatterene",
      "hattrem"
    ],
    "rewardShopItemIds": [],
    "rewardGmaxSpeciesIds": [
      "hatterene"
    ]
  },
  {
    "id": "mastery_impidimp",
    "rootId": "impidimp",
    "speciesId": "grimmsnarl",
    "nameZh": "长毛巨魔",
    "dexNum": 861,
    "rarity": "rare",
    "familyIds": [
      "impidimp",
      "grimmsnarl",
      "morgrem"
    ],
    "rewardShopItemIds": [],
    "rewardGmaxSpeciesIds": [
      "grimmsnarl"
    ]
  },
  {
    "id": "mastery_milcery",
    "rootId": "milcery",
    "speciesId": "alcremie",
    "nameZh": "霜奶仙",
    "dexNum": 869,
    "rarity": "rare",
    "familyIds": [
      "milcery",
      "alcremie"
    ],
    "rewardShopItemIds": [],
    "rewardGmaxSpeciesIds": [
      "alcremie"
    ]
  },
  {
    "id": "mastery_falinks",
    "rootId": "falinks",
    "speciesId": "falinks",
    "nameZh": "列阵兵",
    "dexNum": 870,
    "rarity": "rare",
    "familyIds": [
      "falinks"
    ],
    "rewardShopItemIds": [
      "falinksite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_cufant",
    "rootId": "cufant",
    "speciesId": "copperajah",
    "nameZh": "大王铜象",
    "dexNum": 879,
    "rarity": "rare",
    "familyIds": [
      "cufant",
      "copperajah"
    ],
    "rewardShopItemIds": [],
    "rewardGmaxSpeciesIds": [
      "copperajah"
    ]
  },
  {
    "id": "mastery_duraludon",
    "rootId": "duraludon",
    "speciesId": "duraludon",
    "nameZh": "铝钢龙",
    "dexNum": 884,
    "rarity": "rare",
    "familyIds": [
      "duraludon",
      "archaludon"
    ],
    "rewardShopItemIds": [],
    "rewardGmaxSpeciesIds": [
      "duraludon"
    ]
  },
  {
    "id": "mastery_zacian",
    "rootId": "zacian",
    "speciesId": "zacian",
    "nameZh": "苍响",
    "dexNum": 888,
    "rarity": "legendary",
    "familyIds": [
      "zacian",
      "zaciancrowned"
    ],
    "rewardShopItemIds": [
      "rustedsword"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_zamazenta",
    "rootId": "zamazenta",
    "speciesId": "zamazenta",
    "nameZh": "藏玛然特",
    "dexNum": 889,
    "rarity": "legendary",
    "familyIds": [
      "zamazenta",
      "zamazentacrowned"
    ],
    "rewardShopItemIds": [
      "rustedshield"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_kubfu",
    "rootId": "kubfu",
    "speciesId": "urshifu",
    "nameZh": "武道熊师",
    "dexNum": 892,
    "rarity": "legendary",
    "familyIds": [
      "kubfu",
      "urshifu",
      "urshifurapidstrike"
    ],
    "rewardShopItemIds": [],
    "rewardGmaxSpeciesIds": [
      "urshifu",
      "urshifurapidstrike"
    ]
  },
  {
    "id": "mastery_capsakid",
    "rootId": "capsakid",
    "speciesId": "scovillain",
    "nameZh": "狠辣椒",
    "dexNum": 952,
    "rarity": "rare",
    "familyIds": [
      "capsakid",
      "scovillain"
    ],
    "rewardShopItemIds": [
      "scovillainite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_glimmet",
    "rootId": "glimmet",
    "speciesId": "glimmora",
    "nameZh": "晶光花",
    "dexNum": 970,
    "rarity": "rare",
    "familyIds": [
      "glimmet",
      "glimmora"
    ],
    "rewardShopItemIds": [
      "glimmoranite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_tatsugiri",
    "rootId": "tatsugiri",
    "speciesId": "tatsugiri",
    "nameZh": "米立龙",
    "dexNum": 978,
    "rarity": "rare",
    "familyIds": [
      "tatsugiri",
      "tatsugiridroopy",
      "tatsugiristretchy"
    ],
    "rewardShopItemIds": [
      "tatsugirinite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_frigibax",
    "rootId": "frigibax",
    "speciesId": "baxcalibur",
    "nameZh": "戟脊龙",
    "dexNum": 998,
    "rarity": "rare",
    "familyIds": [
      "frigibax",
      "baxcalibur",
      "arctibax"
    ],
    "rewardShopItemIds": [
      "baxcalibrite"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_ogerpon",
    "rootId": "ogerpon",
    "speciesId": "ogerpon",
    "nameZh": "厄诡椪",
    "dexNum": 1017,
    "rarity": "legendary",
    "familyIds": [
      "ogerpon",
      "ogerponwellspring",
      "ogerponhearthflame",
      "ogerponcornerstone"
    ],
    "rewardShopItemIds": [
      "wellspringmask",
      "hearthflamemask",
      "cornerstonemask"
    ],
    "rewardGmaxSpeciesIds": []
  },
  {
    "id": "mastery_terapagos",
    "rootId": "terapagos",
    "speciesId": "terapagos",
    "nameZh": "太乐巴戈斯",
    "dexNum": 1024,
    "rarity": "legendary",
    "familyIds": [
      "terapagos",
      "terapagosterastal",
      "terapagosstellar"
    ],
    "rewardShopItemIds": [
      "terashard_stellar"
    ],
    "rewardGmaxSpeciesIds": []
  }
];

function normalizeSpeciesId(id: string): string {
  return id.toLowerCase().replace(/[^a-z0-9]/g, '');
}

const FAMILY_PREFIX_GROUPS = new Map<string, string>([
  ['arceus', 'mastery_arceus'],
  ['silvally', 'mastery_typenull'],
  ['genesect', 'mastery_genesect'],
]);

export const MASTERY_ACHIEVEMENTS_CATALOG: QuestDefinition[] = MASTERY_ACHIEVEMENT_SPECS.map((spec) => ({
  id: spec.id,
  name: `${spec.speciesId}_mastery`,
  nameZh: `${spec.nameZh}精通`,
  description: `Enter the Hall of Fame with a Pokemon from the ${spec.speciesId} family.`,
  descriptionZh: `带领「${spec.nameZh}」家族任意宝可梦进入名人堂。`,
  displayGroup: '名人堂精通',
  category: 'MASTERY',
  rarity: spec.rarity,
  masterySpeciesId: spec.speciesId,
  masteryDexNum: spec.dexNum,
  masteryFamilyIds: spec.familyIds,
  rewardShopItemIds: spec.rewardShopItemIds,
  rewardGmaxSpeciesIds: spec.rewardGmaxSpeciesIds,
  flags: ['MON_MASTERY', 'ACTIVE_IN_RUN'],
  triggers: [{ on: ['ENTER_HALL_OF_FAME'], condition: 'SpeciesMasteryComplete', params: [spec.rootId] }],
  rewards: [
    { type: 'money', amount: MASTERY_QUEST_MONEY_REWARD },
    ...spec.rewardShopItemIds.map((itemId) => ({ type: 'shop_item', itemId })),
    ...spec.rewardGmaxSpeciesIds.map((speciesId) => ({ type: 'gmax_unlock', speciesId })),
  ],
  sourceFile: 'masteryAchievements.ts',
}));

const MASTERY_QUEST_BY_ID = new Map<string, QuestDefinition>(
  MASTERY_ACHIEVEMENTS_CATALOG.map((q) => [q.id, q])
);

const MASTERY_QUESTS_BY_SPECIES = new Map<string, QuestDefinition[]>();
for (const q of MASTERY_ACHIEVEMENTS_CATALOG) {
  for (const rawId of q.masteryFamilyIds ?? []) {
    const key = normalizeSpeciesId(rawId);
    const list = MASTERY_QUESTS_BY_SPECIES.get(key) ?? [];
    if (!list.includes(q)) list.push(q);
    MASTERY_QUESTS_BY_SPECIES.set(key, list);
  }
}

export function getMasteryAchievementById(id: string): QuestDefinition | undefined {
  return MASTERY_QUEST_BY_ID.get(id);
}

export function isMasteryAchievementId(id: string): boolean {
  return MASTERY_QUEST_BY_ID.has(id);
}

export function getMasteryAchievementsForSpecies(speciesId: string): QuestDefinition[] {
  const key = normalizeSpeciesId(speciesId);
  if (!key) return [];
  const exact = MASTERY_QUESTS_BY_SPECIES.get(key);
  if (exact && exact.length > 0) return exact;
  for (const [prefix, questId] of FAMILY_PREFIX_GROUPS.entries()) {
    if (key.startsWith(prefix)) {
      const q = MASTERY_QUEST_BY_ID.get(questId);
      return q ? [q] : [];
    }
  }
  return [];
}

/**
 * Counts distinct mastered evolutionary families from profile.masteredSpeciesIds.
 * Prevents multi-stage lines (e.g. mudkip/marshtomp/swampert) from inflating family counts.
 */
export function countMasteredFamilies(
  masteredSpeciesIds?: string[],
  lineageResolver?: (speciesId: string) => string[]
): number {
  if (!masteredSpeciesIds || masteredSpeciesIds.length === 0) return 0;
  const familyKeys = new Set<string>();
  for (const rawId of masteredSpeciesIds) {
    const key = normalizeSpeciesId(rawId);
    if (!key) continue;
    const matchedQuests = getMasteryAchievementsForSpecies(key);
    if (matchedQuests.length > 0) {
      familyKeys.add(matchedQuests[0].id);
      continue;
    }
    if (lineageResolver) {
      const lineage = lineageResolver(rawId).map(normalizeSpeciesId).filter(Boolean).sort();
      if (lineage.length > 0) {
        familyKeys.add(`lin:${lineage[0]}`);
        continue;
      }
    }
    familyKeys.add(`sp:${key}`);
  }
  return familyKeys.size;
}
