export interface GuideChapter {
  id: string;
  badge: string;
  title: string;
  summary: string;
  points: Array<{ label: string; desc: string }>;
}

export interface CreditEntry {
  name: string;
  role: string;
  desc: string;
}

export interface DisclaimerSection {
  title: string;
  body: string;
}

export const GAME_GUIDE_CHAPTERS: GuideChapter[] = [
  {
    id: 'quickstart',
    badge: '入门',
    title: '冒险流程',
    summary: '选择搭档、探索路线、挑战首领并带回局外收益。',
    points: [
      { label: '核心目标', desc: '从最初的路线一路挑战道馆与联盟首领，无论通关还是中途落败，都会按进度结算金币与建材。' },
      { label: '路线探索', desc: '每关都有多种路线与事件分支，可按当前队伍状态自由挑选遭遇、补给或特殊节点。' },
      { label: '开局搭档', desc: '首次进入可领养初始搭档；之后在原野区收编的宝可梦，都能在「电脑」中设为下次冒险的出战搭档。' },
    ],
  },
  {
    id: 'battle',
    badge: '对战',
    title: '对战与玩法机制',
    summary: '等级上限、多种玩法、对战机制与局内恢复。',
    points: [
      { label: '等级上限', desc: '全队共享经验并受当前关卡等级上限约束，击败守关首领后上限会自动提升。' },
      { label: '多种玩法', desc: '推进城镇建设可解锁更多赛制与挑战难度，启程前也可自由搭配多种玩法规则，体验不同节奏的冒险。' },
      { label: '特殊机制', desc: '通关名人堂后可逐步解锁超级进化、Z 招式、极巨化与太晶化，每大关自动恢复充能，击败劲敌也能获取额外补能道具。' },
      { label: '战外恢复', desc: '在城镇解锁疗伤水壶后，战斗外可用它恢复未倒下的队员。进入培育屋或综合休整站可补满水壶。' },
    ],
  },
  {
    id: 'town',
    badge: '城镇',
    title: '建设与局外养成',
    summary: '城镇建设、局外背包带入与搭档培养。',
    points: [
      { label: '双货币分工', desc: '建材用于扩建和升级城镇设施，金币用于购买道具、培养搭档及解锁各类局外服务。' },
      { label: '物资带入', desc: '局外商店购入的精灵球、药品、携带道具与招式机均可在每局冒险中带入使用，局后自动复原。' },
      { label: '搭档培养', desc: '在「电脑」中可一站式调整搭档的个体、性格、特性、携带物与招式；种植与烘焙可进一步打磨能力。' },
    ],
  },
  {
    id: 'collection',
    badge: '收集',
    title: '原野、独特与图鉴',
    summary: '原野收编、独特宝可梦追踪、图鉴与电脑整理。',
    points: [
      { label: '原野收编', desc: '冒险中捕获的宝可梦会出现在「原野」，在原野区成功收编后即可永久存入「电脑」使用。' },
      { label: '独特宝可梦', desc: '博士实验室会定期刷出拥有特殊招式或特性的宝可梦，锁定目标后即可在后续冒险中定向偶遇。' },
      { label: '图鉴与电脑', desc: '「图鉴」统一记录各类收集进度与形态资料，「电脑」支持快捷整理重复个体。' },
    ],
  },
  {
    id: 'endgame',
    badge: '进阶',
    title: '排行榜、胜利圈与存档',
    summary: '排行榜、名人堂胜利圈、角色卡与跨设备换机。',
    points: [
      { label: '排行榜与胜利圈', desc: '通关后成绩可计入排行榜并将冠军队伍录入名人堂，还可在「胜利圈」持续挑战其他玩家与自己的冠军阵容。' },
      { label: '角色卡与挑战', desc: '达成成就可以解锁附带特色效果的角色卡，建设对应设施后还能开启更多进阶挑战。' },
      { label: '换机与备份', desc: '在「我的」中支持通过引继码跨设备继承进度，也可随时导出本地备份文件。' },
    ],
  },
];

export const GAME_CREDITS: CreditEntry[] = [
  {
    name: 'Pokémon Emerald Rogue 2.0',
    role: '核心原作与玩法灵感',
    desc: '由 Pokabbie 及原版开发团队创作的经典宝可梦肉鸽改版，本作的路线探索、城镇建设、原野区、动态独特宝可梦与胜利圈玩法均深受其启发。',
  },
  {
    name: 'Pokémon Showdown & @pkmn/sim / @pkmn/dex',
    role: '开源对战引擎与资料库',
    desc: '提供第 1~9 世代完整宝可梦对战规则演算、属性/特性/招式与图鉴底层数据支持。',
  },
  {
    name: 'PokéAPI / PokeSprite / Pokémon Showdown Sprites',
    role: '开源像素美术与图标素材',
    desc: '提供宝可梦精灵动画、异色差分、进化形态与各类精灵球/道具图标素材支持。',
  },
];

export const GAME_DISCLAIMER_SECTIONS: DisclaimerSection[] = [
  {
    title: '1. 非商业同人性质声明',
    body: '本项目（绿宝石肉鸽网页版）为完全免费、非营利性质的粉丝自制网页同人作品，当前处于持续迭代的 0.2-dev 开发测试阶段。本站不包含任何充值、付费内购、商业广告或盈利行为，仅供同好学习与交流体验。',
  },
  {
    title: '2. 知识产权与版权归属',
    body: '《宝可梦（Pokémon）》系列相关的名称、角色、宝可梦形象、招式/特性设定及衍生美术之商标与著作权均归 Nintendo、Creatures Inc.、GAME FREAK inc. 及 The Pokémon Company 所有。本站与上述官方机构无任何隶属、授权或合作关系；若版权方提出异议，本站将第一时间配合处理或下架。',
  },
  {
    title: '3. 开源项目与素材声明',
    body: '本作所采用的对战模拟引擎与社区像素图素材均源自公开开源项目并遵循其原始许可协议，相关来源已在「致谢名单」中完整标注。',
  },
  {
    title: '4. 存档数据与隐私说明',
    body: '本游戏无需注册手机号或电子邮箱，仅存储匿名训练家 ID、自选昵称、局内外进度与公开的殿堂战绩。清理浏览器缓存或更换浏览器可能导致本地登录凭证失效，请定期在「我的」页面使用「生成引继码」或「导出 .json」备份您的存档；开发测试阶段若遇重大结构调整，将尽量保持存档向前兼容。',
  },
];
