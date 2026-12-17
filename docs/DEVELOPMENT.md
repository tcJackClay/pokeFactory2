# 绿宝石肉鸽 Web（Emerald Rogue Web）开发进度与工程架构文档

> **当前版本**：v3.0（Phase 0 ～ Phase 13 全部完成并验收）  
> **最后更新**：2026-12-17  
> **上游只读真源**：`D:\myw\pokeemerald-rogue_ToChinese`（原版 GBA《绿宝石肉鸽 2.0》源码与像素素材）  
> **目标 UI 标杆**：`D:\02\web-starpoint`（明亮实体风 9:16 移动端 `.wf-*` 视觉体系）

本文档记录 **Emerald Rogue Web** 的最新开发进度、Monorepo 工程结构、核心业务与双货币循环、现役 REST API 全表、自动化测试及线上子路径部署方案，作为项目唯一的工程与进度总览。

---

## 一、开发进度总览（Phase 0 ～ Phase 13）

| 阶段 | 核心交付内容 | 状态 | 代表提交 |
| :--- | :--- | :---: | :---: |
| **Phase 0 ~ 1** | 9:16 明亮实体风壳层、四大天王上限 `88/91/94/97`、软上限追赶经验、战后消耗品返还、5 层 3 轨道种子地图、出发后随机搭档 3 选 1、全站首轮去叠框 | ✅ 已验收 | `95f29ba` 以前 |
| **Phase 2 ~ 5** | 捕获倍率阶梯与连锁闪光、战后性格 EV、4 子类休息站、全部 9 类特殊房间、104 成就多条件引擎、名人堂全家族精通、14 关馆主去重与固定成长劲敌、胜利圈 | ✅ 已验收 | `95f29ba` / `c657292` |
| **Phase 6** | 提取 **251 张原版透明底 GBA 训练家像素立绘**（100% 映射 228 训练家 + 10 角色卡），图鉴/形态/道具全目录 0-404 清零 | ✅ 已验收 | `ff977ae` |
| **Phase 7** | 对齐 `struct RogueRunData`：4 阶段劲敌日程与异色劲敌、传说预排去重与跨路线游走传说、甜蜜树多属性方块与 3 属性路线生态、进化石/战史快照/固定反派首领、四档智能换人 AI | ✅ 已验收 | `429d467` |
| **Phase 8** | 静态节点 `rngSeed` 100% 确定性种子与遭遇/重随对齐、双主题全路由视觉精修与多阶段回归 | ✅ 已验收 | `2bb047f` / `20803f8` |
| **Phase 9** | 系统性审核整改：默认首屏改「冒险」、SQLite WAL + 原子事务 + `X-Profile-Token` 鉴权、成就失败守卫状态机、双打捕获/进化保梦特、清理冗余依赖与大字体 | ✅ 已验收 | `118fa64` |
| **Phase 10** | 完整实装 **Mega 进化 / Z 招式 / 极巨化（超极巨）/ 太晶化**、首通解锁「挑战前沿」、随身疗伤水壶开关与休息站机制道具货架 | ✅ 已验收 | `0aacebd` |
| **Phase 11** | 修复濒死换人对象身份错位与极巨胜场血量回退、宝可梦冠军风战斗图标、道具精准百分比文案与消耗品角标、短屏战斗 HUD 锚定与紧凑战报、无打扰 `version.json` 更新横幅 | ✅ 已验收 | `5ca15e0` ~ `1c24ccd` |
| **Phase 12** | GBA 逐步解锁城镇（3 级水壶封顶、双打/高难度/图鉴池/货架逐步解锁）、方案 A 敌方机制解放 +30% 赏金、树果田统一单树果 5 轮叠存一键全收（含冒险页熟果快捷条）、去王冠特训改烘焙坊、特殊挑战后置折叠 | ✅ 已验收 | `0373814` ~ `e6c297a` |
| **Phase 13** | **双货币成长曲线彻底解耦**（建材纯解锁城区/升级 vs 金币纯用于原野/道场/携行补给/个体培养）+ **独立底部一级导航「原野」俯视角像素草坪直抛丢球**（100% 精准 6V/性格/特性/异色流转） | ✅ 已验收 | `0a9800f` |
| **Phase 14** | **城镇升级系统 P0+P1+P2 全面重构**：修复 4 处成就触发 Bug 与 5 徽章结算锁死、移除方块搅拌机、消灭培育屋空壳、智能按种族值 31V 保底、银行 10% 派息与满建兑金币、原野区三线扩展（扩建/雷达/传说）、图鉴寻蛋师、异域信号仪、3 槽携行扩容与金币解锁 5 套城镇风貌 | ✅ 已验收 | 本次提交 |

### 当前分支与部署同步状态

| 环境 / 分支 | 当前版本 | 状态说明 |
| :--- | :---: | :--- |
| **GitHub `main` & `dev`**（`tcJackClay/pokeFactory2`） | `0a9800f` | 包含 Phase 0 ～ Phase 13 全部最新代码（双货币曲线 + 独立俯视角原野区） |
| **本地开发服务**（`127.0.0.1:15173` / `:3001`） | `0a9800f` | 实时运行最新版本，可供本地验收试玩 |
| **线上生产服务**（`https://pokefactory.online/rogue/`） | `e6c297a` | 运行至 Phase 12 末（待本地验收 Phase 13 后再执行生产发布） |

---

## 二、Monorepo 工程结构与模块职责

```text
emerald-rogue-web/
├── apps/
│   ├── server/                         # @rogue/server：Fastify 后端 API + SQLite (端口 3001)
│   │   ├── data/                       # 运行时数据库 rogue.sqlite（已 gitignore）
│   │   └── src/
│   │       ├── index.ts                # 全量 REST API、鉴权中间件、冒险遭遇/结算、城镇与原野区业务
│   │       └── store.ts                # ProfileStore（node:sqlite WAL、原子事务、profile_tokens、旧存档迁移）
│   └── web/                            # @rogue/web：Vite + React 19 + Tailwind CSS v4 (端口 15173)
│       ├── public/                     # trainers/(251 张)、town-buildings/(8 张)、battle-bgs/(6 张)、sky-ui/、PWA 清单
│       └── src/
│           ├── App.tsx                 # 根路由、7 键标签切换、自动游客登录与 X-Profile-Token 注入
│           ├── layouts/
│           │   └── MobileViewportShell.tsx  # 9:16 竖屏壳层、双货币/局内状态顶栏、7 键 3D 底部导航、设置弹窗
│           ├── pages/
│           │   ├── AdventureMapPage.tsx     # 冒险入口、规则抽屉、熟果快捷条、5 层路径地图、全部房间与结算
│           │   ├── TownPage.tsx             # 8 大区域三态原位展开（纯 ◈ 建材建造/升级 + 金币服务面板入口）
│           │   ├── SafariZonePage.tsx       # 独立「原野」俯视角 60fps 像素草坪直抛丢球小游戏与 6V 名录
│           │   ├── PcBoxPage.tsx            # 电脑个体仓库（6V/性格/特性/闪光、设主搭档与同行搭档、放生）
│           │   ├── PokedexSpritePage.tsx    # 全世代 1,025 物种图鉴、筛选与种族详情
│           │   ├── AchievementsPage.tsx     # 104 项中文成就与领奖同步
│           │   ├── ProfilePage.tsx          # 训练家名片、10 张角色卡、名人堂精通与全服排行榜
│           │   └── BattleSandboxPage.tsx    # 内置于设置面板的对战调试沙盒
│           ├── components/
│           │   ├── AdventurePathMap.tsx     # 5 层 3 轨道路径地图组件
│           │   ├── BattleArena.tsx          # Showdown 战斗主舞台（1v1/2v2、Mega/Z/极巨/太晶、捕获与结算）
│           │   ├── BattleIcons.tsx          # 宝可梦冠军风机制/状态/消耗品矢量图标
│           │   ├── BattleHudPlate.tsx / BattleFieldHazards.tsx / BattleStageEffects.tsx / BattleCanvasVfx.tsx
│           │   ├── RouteExploreView.tsx / HideoutRaidView.tsx / CatchingContestView.tsx / HoneyTreeView.tsx
│           │   ├── TacticalSceneShell.tsx   # 三段式固定高度战术场景外壳（0px 切换跳动）
│           │   ├── TownBakeryPanel.tsx      # 城镇集市：树果烘焙改 IV + 薄荷改性格 + 特性胶囊/膏药 + 方块搅拌
│           │   ├── TownGoldPanels.tsx       # 城镇广场「招式道场 (₽1200)」与商店区「出发携行补给 (₽)」
│           │   ├── PartyPrepDrawer.tsx / ReststopServicesModal.tsx / InitialStarterModal.tsx / UpdateBanner.tsx
│           │   └── WfUi.tsx / PartyMonCard.tsx / BagItemButton.tsx / PokemonSprite.tsx / TrainerAvatar.tsx / ItemSprite.tsx / PixelIcon.tsx / TypeBadge.tsx
│           └── utils/
│               ├── basePath.ts              # 子路径（/rogue/）静态资源与 API 前缀适配
│               ├── battleAudio.ts           # Web Audio 合成音效与叫声
│               └── theme.ts                 # light（默认）/ dark / system 主题管理
├── packages/
│   ├── shared/                         # @rogue/shared：前后端共享 DTO、运行态、双货币与原野区类型定义
│   ├── assets/                         # @rogue/assets：原版提取 JSON、中文词典与 SpriteResolver
│   ├── rogue-core/                     # @rogue/core：确定性种子 RNG、DAG 生成、城镇 8 区 31 升级曲线、商店/道具/成就/护符/角色卡
│   └── battle-adapter/                 # @rogue/battle-adapter：RogueBattleSession、四档智能换人 AI、捕获/经验/进化/228 训练家组队
├── scripts/
│   ├── extract-rogue-data.mjs          # 提取任务/训练家/图鉴变体/技能表/中文词典
│   ├── extract-gba-trainers.mjs        # 提取 251 张原版透明底 GBA 训练家立绘
│   ├── extract-gba-battle-bgs.mjs      # 提取原版像素战斗背景
│   ├── verify-assets-zero-404.mjs      # 全目录静态资源 0-404 校验脚本
│   └── test-suite.ts                   # node:test 自动化单元测试与 SQLite 回归套件（21 项用例）
└── docs/
    ├── DEVELOPMENT.md                  # 工程架构、进度总览与部署手册（本文档）
    ├── LONG_TERM_ALIGNMENT_PLAN.md     # 原版玩法与 UI 对齐总纲及 Phase 0~13 验收账本
    ├── ECONOMY_PROGRESSION_DESIGN.md   # 双货币成长曲线与俯视角原野区设计规范（v3.0）
    └── UI_COMPONENT_STANDARD.md        # 公共组件清单与原子级游戏化 UI 标准
```

### 子包依赖拓扑

```mermaid
flowchart TD
    GBA["pokeemerald-rogue_ToChinese (只读真源)"] -->|"extract:* 脚本"| Assets["@rogue/assets + web/public"]
    Shared["@rogue/shared"] --> Core["@rogue/core"]
    Shared --> Battle["@rogue/battle-adapter"]
    Assets --> Battle
    Assets --> Server["@rogue/server"]
    Core --> Server
    Battle --> Server
    Shared --> Web["@rogue/web"]
    Assets --> Web
    Core --> Web
    Battle --> Web
    Web <-->|"/api/* (含 X-Profile-Token)"| Server
```

---

## 三、上游汉化与像素资产提取管线

| 产物 | 来源（原仓库只读路径） | 规模 | 提取命令 |
| :--- | :--- | :---: | :--- |
| `packages/assets/data/quests.json` | `src/data/rogue/quests/*.json` | **104 条** | `pnpm extract:data` |
| `packages/assets/data/trainers.json` | `src/data/rogue/trainers/*.json` | **228 名** | `pnpm extract:data` |
| `packages/assets/data/pokedex_variants.json` | `src/data/rogue_pokedex.h` | **37 种** | `pnpm extract:data` |
| `packages/assets/data/learnsets.json` | `@pkmn/dex`（含进化链继承） | **1,101 物种** | `pnpm extract:data` |
| `packages/assets/data/zh_dict.json` | `species_info` / `move_names.h` / `abilities.h` | **1,330 物种 / 900 招式 / 319 特性** | `pnpm extract:data` |
| `apps/web/public/trainers/*.png` | `graphics/trainers/front_pics/**` | **251 张透明底 PNG** | `pnpm extract:trainers` |
| `apps/web/public/battle-bgs/*.png` | 原版战斗场景像素图 | **6 张背景** | `pnpm extract:bgs` |

---

## 四、现役 REST API 路由速查表

> 所有写操作（档案修改、冒险推进、城镇与原野消费）均受 `X-Profile-Token` 校验保护。

| 模块 | 方法 | 路径 | 功能描述 |
| :--- | :---: | :--- | :--- |
| **基础与静态目录** | `GET` | `/api/health` | 服务健康检查与数据规模 |
| | `GET` | `/api/pokedex/variants` / `/api/trainers` / `/api/charms` / `/api/campaigns` / `/api/cards` / `/api/achievements` / `/api/leaderboard` | 静态配置表、成就列表与全服排行榜 |
| **档案与备份** | `POST` | `/api/auth/guest` | 创建新游客档案（`0◈ / ₽1,000`）并签发 `X-Profile-Token` |
| | `GET` | `/api/profile/:id` / `/api/profile/:id/export` | 读取档案或导出完整 JSON 备份 |
| | `POST` | `/api/profile/import` | 导入备份恢复档案与进行中冒险局 |
| | `POST` | `/api/profile/:id/claim-starter` | 领养新手首位初始搭档（直接入电脑，仅限初阶非神兽） |
| | `POST` | `/api/profile/:id/safari/set-starter` / `set-daycare` / `release` | 电脑仓库：设主搭档、设培育屋同行搭档、放生个体 |
| **城镇建设（纯建材 `◈`）** | `POST` | `/api/profile/:id/town/build-district` | 消耗纯建材 `◈` 解锁建造城区（首通后挑战前沿免费） |
| | `POST` | `/api/profile/:id/town/upgrade` | 消耗纯建材 `◈` 升级建筑分支（共 31 项升级） |
| | `POST` | `/api/profile/:id/town/style` | 切换小镇外观主题风格 |
| | `POST` | `/api/profile/:id/town/harvest-berries` | 树果田待收篮一键全收（最多叠存 5 轮） |
| **城镇服务（纯金币 `₽`）** | `POST` | `/api/profile/:id/town/bake-treat` / `buy-berry` / `blend-pokeblock` | 城镇集市：树果烘焙改 IV、应急购树果、压制方块 |
| | `POST` | `/api/profile/:id/town/cultivate` | 城镇集市：薄荷改性格 (`₽1,500`)、特性胶囊 (`₽2,000`)、梦特膏药 (`₽4,500`) |
| | `POST` | `/api/profile/:id/town/dojo-learn` | 城镇广场：招式道场定制搭档起手招 (`₽1,200`) |
| | `POST` | `/api/profile/:id/town/buy-prerun-supply` | 商店区：购买出发携行补给（最多携 2 件，开局核销） |
| **独立原野区（纯金币 `₽`）** | `POST` | `/api/profile/:id/safari/buy-item` | 购买原野球（单买/5连）/超级球/高级球/大师球/蔓莓果 |
| | `POST` | `/api/profile/:id/safari/refresh-field` | 切换草丛/传说洞窟，或花费 `₽300` 主动刷新在场漫游精灵（带全员在场防误扣保护） |
| | `POST` | `/api/profile/:id/safari/throw` | 俯视角直抛投掷：蔓莓果定身或精灵球收服（100% 精准 6V/性格/特性/异色入电脑，逃跑退回池中） |
| **冒险运行态** | `POST` | `/api/runs/start` | 开启新局（核销携行补给、应用招式道场配招、自动刷新原野草坪） |
| | `GET` | `/api/runs/current/:profileId` / `/api/runs/preview-path` | 获取当前运行态或预览种子路径 |
| | `POST` | `/api/runs/:profileId/enter-node` | 进入可达节点，按静态 `rngSeed` 生成确定性遭遇/商店/事件 |
| | `POST` | `/api/runs/:profileId/sync-route-step` | 同步路线内单次战斗/捕获结果（捕获个体写入 `safariWildPool` 保留精确 6V） |
| | `POST` | `/api/runs/:profileId/complete-node` | 结算节点、推进阶段/徽章、判定成就与战败/通关城镇回流 |
| | `POST` | `/api/runs/:profileId/abandon` / `victory-lap` | 放弃当前局（自动刷新原野草坪）或开启冠军胜利圈 |
| | `POST` | `/api/runs/:profileId/shop-buy` / `equip-item` / `use-tm` / `use-heal` / `reorder-party` / `evolve` / `learn-move` / `use-flask` / `relearn-move` / `daycare-phone` / `reststop-randoman-trade` / `honey-tree-bait` / `sign-buy-intel` / `boss-prep-heal` / `route-reroll-wild` | 局内整备、休息站付费服务、水壶补给与特殊房间交互 |
| **成就与角色卡** | `POST` | `/api/achievements/claim` / `/api/cards/unlock` / `/api/cards/equip` | 成就领奖、角色卡解锁与名片装备 |

---

## 五、本地开发、验收与生产部署指南

### 1. 本地开发与全量验收

```powershell
# 安装依赖
pnpm install

# 启动本地后端（3001）与前端（15173）
pnpm dev:server
pnpm dev:web

# 全量 5 工作区 TypeScript 类型校验
pnpm typecheck

# 自动化单元与 SQLite 回归测试（21/21 用例）
pnpm test

# 全量静态资源 0-404 校验
pnpm verify:assets

# 生产构建
pnpm build
```

### 2. 生产子路径部署架构（`https://pokefactory.online/rogue/`）

- **前端子路径构建**：构建时注入 `VITE_BASE_PATH=/rogue/`，自动生成带构建版本哈希的 `dist/version.json`，客户端由 [UpdateBanner.tsx](../apps/web/src/components/UpdateBanner.tsx) 轮询检测新版本并提示无打扰刷新（不强制踢出对局）。
- **后端单文件打包**：使用仓库内 `esbuild`（`--bundle --platform=node --format=esm --target=node22`，带 `createRequire` banner）打包为 `index.mjs`。
- **服务器目录与守护**：部署在 `/opt/emerald-rogue-web/{server/index.mjs, web/, data/rogue.sqlite}`，由 `emerald-rogue-web.service`（systemd）常驻托管；更新发布时**严禁覆盖** `/opt/emerald-rogue-web/data/` 玩家存档目录，亦不影响同机 `pokecatch-qq-bot.service`。
