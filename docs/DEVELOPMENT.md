# 绿宝石肉鸽 Web（Emerald Rogue Web）开发与架构文档

> **当前版本**：v2.0（已完成 Phase 1 ~ Phase 8 全部里程碑）  
> **上游数据仓库**：`pcbom/pokeemerald-rogue_ToChinese`（默认提取 `pr-2` 分支 `expansion v2.2.1` 汉化数据）

本文档梳理 **Emerald Rogue Web** 的工程架构、子包职责、数据提取管线、前后端交互协议，以及与原版 GBA（`pokeemerald-rogue`）的功能实现度对照与已知问题，供后续迭代开发参考。

---

## 一、 项目定位与重构设计原则

`emerald-rogue-web` 是基于原版 GBA 改版《Pokémon Emerald Rogue》规则与汉化资产打造的**前后端分离、移动端触屏优先、节点地图式**网页原生肉鸽游戏：

1. **对战内核同构化**：采用 Pokémon Showdown 官方引擎（`@pkmn/sim` + `@pkmn/dex`）替代 GBA C 语言战斗引擎，在前端内存内直接运行 `RogueBattleSession`，实现零网络延迟的 1v1 单打与 2v2 双打结算，同时在节点完成时将队伍/背包状态同步至后端持久化。
2. **地图交互触屏化**：舍弃 GBA 2D 俯视角瓦片跑图、骑乘秘传机与果树种植，重构为类《杀戮尖塔》的可缩放 **5 层确定性种子 DAG 节点地图**，适配单手竖屏（`max-w-[430px]`）操作。
3. **局外养成轻量化**：跳过原版复杂的家园房屋地块拼接建造，将成就产出的「建材（`buildingSupplies`）」重定位为解锁 **10 张历代经典训练家角色卡**（提供开局金币/球具被动加成与全息名片展示）；历次收服物种自动录入「野生原野区」供后续开局直接选为初始搭档。
4. **静态资源零体积打包**：宝可梦动图、像素图、立绘与叫声在运行时按降级链直拉 Pokémon Showdown 与 PokéAPI CDN，并配合 PWA Service Worker（`apps/web/public/sw.js`）实现本地离线缓存。

---

## 二、 Monorepo 工程结构与模块职责

项目基于 `pnpm workspace` 管理，共包含 4 个共享库（`packages/*`）、2 个应用端（`apps/*`）与脚本目录（`scripts/*`）：

```text
emerald-rogue-web/
├── apps/
│   ├── server/                 # @rogue/server：Fastify 后端 API 服务与 SQLite 持久化 (端口 3001)
│   │   ├── data/               # 运行时存档落盘目录 (rogue.sqlite，自动迁移旧 JSON 存档)
│   │   └── src/
│   │       ├── index.ts        # 全量 REST API 路由与节点遭遇/结算编排
│   │       └── store.ts        # ProfileStore（基于 Node.js 原生 node:sqlite 持久化）
│   └── web/                    # @rogue/web：Vite + React 19 + Tailwind CSS v4 前端 (端口 5173)
│       ├── public/             # PWA 清单 manifest.webmanifest 与精灵图缓存 sw.js
│       └── src/
│           ├── components/     # BattleArena（通用战斗舞台）、PokemonSprite（多源降级精灵图）
│           ├── layouts/        # MobileViewportShell（竖屏视口外壳与底部五栏导航）
│           ├── pages/          # 冒险地图、对战沙盒、图鉴浏览、成就领奖、个人名片与排行榜五大页面
│           └── utils/          # battleAudio.ts（Web Audio 合成音效 + Showdown 宝可梦叫声）
├── packages/
│   ├── shared/                 # @rogue/shared：前后端共享 TypeScript DTO 接口与业务枚举常量
│   ├── assets/                 # @rogue/assets：提取自原版的静态 JSON、中文词典与 SpriteResolver
│   ├── rogue-core/             # @rogue/core：种子随机数、DAG 生成、商店/事件、成就判定、护符诅咒、角色卡、战役计分
│   └── battle-adapter/         # @rogue/battle-adapter：Showdown 对战包装器、三档双打 AI、捕获率、经验与进化
├── scripts/
│   ├── extract-rogue-data.mjs  # 从 ../pokeemerald-rogue_ToChinese 提取图鉴、技能表与中文词典
│   ├── smoke-battle.ts         # 命令行无头对战与全链路冒烟测试脚本（18 项断言）
│   └── test-suite.ts           # 基于 node:test 的自动化单元与集成测试套件（含 SQLite 内存库）
└── docs/
    ├── DEVELOPMENT.md          # 开发与架构文档（本文档）
    ├── ROADMAP.md              # 阶段开发路线图（Phase 5 ~ Phase 8，已全部完成）
    └── UI_AUDIT.md             # 整体 UI/UX 评估报告与体验优化清单
```

### 子包依赖拓扑

```mermaid
flowchart TD
    GBA["../pokeemerald-rogue_ToChinese (pr-2)"] -->|"pnpm extract:data"| Extract["scripts/extract-rogue-data.mjs"]
    Extract --> Assets["@rogue/assets"]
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
    Web <-->|"/api/*"| Server
```

---

## 三、 上游汉化资产提取管线

脚本 `scripts/extract-rogue-data.mjs` 通过 `git -C ../pokeemerald-rogue_ToChinese show <ref>:<path>` 无损读取同级目录下的原版汉化仓库（默认读取 `pr-2` 分支，无需切换原仓库当前工作区分支；可通过环境变量 `ROGUE_SOURCE_REF` 指定其他分支或 Commit），输出至 `packages/assets/data/`：

| 产物文件 | 数据来源（原仓库路径） | 当前提取规模 | 用途说明 |
| :--- | :--- | :---: | :--- |
| `quests.json` | `src/data/rogue/quests/*.json` | **104 条** | 成就中英文名称、描述、分类（`MAIN` / `CHALLENGE` / `MON_MASTERY`）、触发条件与奖励 |
| `trainers.json` | `src/data/rogue/trainers/*.json` | **228 名** | 各世代馆主、四天王、冠军、劲敌与反派头目的中文名、地区、Boss 阶段标记与专精属性 |
| `pokedex_variants.json` | `include/constants/rogue_pokedex.h`<br>`src/data/rogue_pokedex.h` | **37 种** | 37 种地区/世代图鉴的官方中文名、世代上限及完整物种池（如现代图鉴 365 种、关都 151 种等） |
| `learnsets.json` | `@pkmn/dex` (继承进化链合并) | **1,101 物种** | 全物种升级技能表（`[level, moveId]`），驱动真实配招与升级学招 |
| `zh_dict.json` | `src/data/pokemon/species_info/gen_1..9.h`<br>`src/data/text/move_names.h`<br>`src/data/text/abilities.h` | **1,330 物种**<br>**900 招式**<br>**319 特性** | Showdown ID 到官方中文宝可梦名、招式名/说明、特性名/说明的实时翻译字典 |

---

## 四、 核心业务流与接口说明

### 1. 冒险主循环状态机

1. **开局准备（Start Hub）**：前端选择初始搭档（6 只默认御三家/热门 + `profile.safariSpeciesIds` 历史收服池）、主题战役（`CAMPAIGNS_CATALOG`）、难度预设（`EASY` ~ `BRUTAL`）、赛制（`SINGLES` / `DOUBLES`）、护符（`CHARMS_CATALOG`）与诅咒（`CURSES_CATALOG`），调用 `POST /api/runs/start`。
2. **DAG 路径推进**：`generateStagePath(seed, stage, 5)` 为每个阶段（`stage: 0..13`，共 8 道馆 + 4 天王 + 2 冠军战）生成 5 层有向无环图：
   * `depth = 0`：固定单起点 `ROUTE (CALM)`；
   * `depth = 1..2`：每层 2~3 条分支，按权重随机生成战斗或事件节点；
   * `depth = 3`：Boss 战前固定生成 `RESTSTOP` 整备站；
   * `depth = 4`：守关 `BOSS` 节点。
3. **进入节点（`POST /api/runs/:profileId/enter-node`）**：校验节点可达性，按房间类型返回敌方阵容 `encounter`、折扣/加税后的商店列表 `shopItems` 或特殊事件选项 `eventOptions`。
4. **客户端战斗交互（`RogueBattleSession`）**：
   * 初始化时注入全队 `currentHp`、`status` 与各技能剩余 `pp`，跳过双打默认选人预览（Team Preview）。
   * 玩家可执行出招（`move`）、换人（`switch`）、投球（`ball`，仅野生单打）、使用伤药（`heal`，受禁药诅咒限制）与逃跑（`run`，仅野生）。
   * 实时拦截 Showdown 协议日志（`|move|`、`|-supereffective|`、`|-boost|`、`|-weather|`、`|-fieldstart|` 等）翻译为全中文战报，并按 `levelCap` 结算击败经验与待进化标记 `pendingEvoSpeciesId`。
5. **节点完成结算（`POST /api/runs/:profileId/complete-node`）**：
   * 回写队伍 HP/PP/状态、背包余量与赏金；若收服新宝可梦则写入 `profile.safariSpeciesIds`。
   * 若战败（`LOSE`）：优先检测并消耗 `charm_extra_life`（复活护符，全队 50% HP 复活继续本局）；否则判定 `DEFEAT`，计算积分写入排行榜。
   * 若击败 `BOSS`：`badges + 1`；满 14 枚徽章则判定 `VICTORY`（名人堂通关次数 +1、发放 ₽5000 与 15 建材、写入排行榜），否则 `stage + 1`、提升 `levelCap`（`15 + stage * 10`）并生成下一阶段 DAG。
   * 全程触发 `evaluateQuestUnlocks` 返回新解锁成就列表 `newlyUnlocked`，前端弹出全局解锁通知。

### 2. REST API 路由速查表

| 模块 | 方法 | 路径 | 功能描述 |
| :--- | :---: | :--- | :--- |
| 基础健康与静态表 | `GET` | `/api/health` | 返回服务状态与 `quests` / `trainers` / `pokedexVariants` 数量 |
| | `GET` | `/api/pokedex/variants` | 返回 37 种图鉴变体定义 |
| | `GET` | `/api/trainers` | 返回训练家列表（可选 `?region=HOENN` 等筛选） |
| 玩家档案与备份 | `POST` | `/api/auth/guest` | 创建新游客档案并返回 `PlayerProfile` |
| | `GET` | `/api/profile/:id` | 查询指定玩家档案 |
| | `GET` | `/api/profile/:id/export` | 导出包含 `profile` 与 `activeRun` 的备份 JSON |
| | `POST` | `/api/profile/import` | 导入备份 JSON 恢复云端档案与活跃冒险局 |
| 肉鸽冒险运行态 | `GET` | `/api/runs/preview-path` | 预览指定 `seed` 与 `stage` 的节点图 |
| | `POST` | `/api/runs/start` | 创建并持久化新 `RunState` |
| | `GET` | `/api/runs/current/:profileId` | 获取玩家当前进行中的 `RunState` 与可选下一跳节点 |
| | `POST` | `/api/runs/:profileId/enter-node` | 进入可达节点，获取战斗遭遇、商店或事件载荷 |
| | `POST` | `/api/runs/:profileId/shop-buy` | 休息站购买道具或执行免费全队恢复 |
| | `POST` | `/api/runs/:profileId/evolve` | 休息站即时进化指定队友（支持多分支目标物种）并落盘 |
| | `POST` | `/api/runs/:profileId/learn-move` | 休息站确认替换学习或放弃待学习新招式并落盘 |
| | `POST` | `/api/runs/:profileId/equip-item` | 局内为指定队友装备或卸下携带道具 |
| | `POST` | `/api/runs/:profileId/use-tm` | 局内消耗招式机（TM）为队友教授招式 |
| | `POST` | `/api/runs/:profileId/use-heal` | 局内场外使用伤药/全复药/活力碎片/PP 全补剂 |
| | `POST` | `/api/runs/:profileId/reorder-party` | 调整队伍首发顺位 |
| | `POST` | `/api/runs/:profileId/complete-node` | 提交节点战斗/事件结果，推进进度并判定成就 |
| | `POST` | `/api/runs/:profileId/abandon` | 放弃或结束当前局，清理活跃运行态 |
| 角色卡、成就与排行 | `GET` | `/api/achievements` | 查询成就列表（支持 `?category=` 与 `?q=` 搜索） |
| | `POST` | `/api/achievements/claim` | 领取已解锁成就的金币与建材奖励 |
| | `GET` | `/api/cards` | 获取 10 张训练家角色卡配置 |
| | `POST` | `/api/cards/unlock` | 消耗建材解锁角色卡 |
| | `POST` | `/api/cards/equip` | 装备角色卡并保存昵称与自定义称号 |
| | `GET` | `/api/charms` | 获取护符与诅咒配置列表 |
| | `GET` | `/api/campaigns` | 获取 7 大主题战役定义 |
| | `GET` | `/api/leaderboard` | 查询全服积分排行榜（支持 `?campaignId=` 过滤） |
| 独立对战沙盒 | `POST` | `/api/battles/report` | 沙盒页战斗胜利赏金上报 |

---

## 五、 本地开发与构建指南

### 环境要求
* **Node.js**：建议使用 v20 LTS 或更高版本
* **包管理器**：`pnpm`（v9+）
* （可选）若需重新执行 `pnpm extract:data`，需确保上层同级目录存在 `../pokeemerald-rogue_ToChinese` Git 仓库且包含 `pr-2` 分支。

### 常用命令

```bash
# 安装工作区全部依赖
pnpm install

# （可选）从原版仓库提取最新中文词典与配置 JSON
pnpm extract:data

# 启动后端开发服务器（http://localhost:3001，tsx watch 热重载）
pnpm dev:server

# 启动前端开发服务器（http://localhost:5173，自动代理 /api 至 3001）
pnpm dev:web

# 运行无头战斗引擎冒烟测试
npx tsx scripts/smoke-battle.ts

# 运行自动化单元与集成测试套件（node:test + SQLite 内存库）
npx tsx --test scripts/test-suite.ts

# 全仓 TypeScript 严格类型检查
pnpm typecheck

# 生产环境构建（依次编译各子包与前端静态产物 apps/web/dist）
pnpm build
```

---

## 六、 与原版 GBA 的功能实现度矩阵及已知缺陷

### 1. 模块实现度对照

| 功能模块 | 原版 GBA (`pokeemerald-rogue`) | Web 版现状 (`v1.0`) | 完成度 | 差距摘要 |
| :--- | :--- | :--- | :---: | :--- |
| **回合制战斗与双打** | 1~9 代机制 + Mega/Z/极巨/太晶 | `@pkmn/sim` Gen 8 单打/双打、携带道具/特性/场地陷阱全中文战报、7 种精灵球与活力碎片/PP 补剂 | **85%** | 保持 Gen 8 引擎稳定；Mega/太晶按需后续扩展 |
| **冒险路径与阶段** | 14 场 Boss 战 + 32 房间路径生成 | 14 场 Boss 战 + 5 层种子 DAG（14 类节点全激活，含模拟租借战、捕捉大赛、图鉴问答台等） | **90%** | 全图节点生态与事件闭环完备 |
| **野生遭遇与训练家阵容** | 37 图鉴过滤 + 真实升级招式/竞技配招 + 228 专精馆主 | 37 种图鉴动态刷怪、1,101 物种真实升级技能表/梦特、228 馆主专精组队 + Boss 携带物配装 | **85%** | 劲敌随机伏击待后续补充 |
| **休息站与经济系统** | 14 类细分商店（球/药/TM/携带物/强化/树果/培育屋等） | 休息站 4 子类（`SHOP`/`BATTLE`/`DAYCARE`/`FULL`）：16 种携带物、20 张招式机、IV 特训、直达上限、6 种性格薄荷 + 局内整备抽屉 | **85%** | 核心肉鸽局内 Build 构筑闭环完整 |
| **护符、诅咒与战役** | 16 护符 + 26 诅咒 + 7 战役 + 19 项实验室开关 | 7 护符 + 7 诅咒（含治愈/复活/不变之石/唯一物种等）+ 7 战役 + 博士规则实验室（学习装置/越级上限开关） | **85%** | 核心高玩词条与自定义规则闭环完备 |
| **成就与局外养成** | 家园建造 + 原野区方块 + 100+ 成就 + 569 物种精通 | 10 角色卡 + 原野区搜索/闪光解锁 + 104 成就多条件流水线判定 + 名人堂宝可梦精通勋章墙 | **88%** | 支持反派首领、纯闪/全神兽、图鉴数量、唯一属性等多条件触发 |
| **排行与云存档** | 双人联机冒险 + 远程存取箱 | SQLite 并发存储（含旧 JSON 自动迁移）+ 全服战役排行榜 + 全息名片分享 + JSON 导入导出 + PWA 缓存 | **95%** | Web 化异步社交、跨端迁移与自动化测试完备 |

### 2. Phase 5 已修复闭环项记录

1. ✅ **冒险模式收服入队与满编替换**：`BattleArena.tsx` 与服务端 `/complete-node` 已打通收服入队闭环，队伍满员时支持点击替换指定队友或仅送往野生原野区。
2. ✅ **「孤狼诅咒（`curse_party_limit`）」全局生效**：战斗舞台、地图队伍条、收服判满、双打起手与野外实验室领养均已接入 `getMaxPartySize(run.activeCurses)`（锁定 4 槽位并展示锁定标识）。
3. ✅ **休息站进化持久化与多分支/特殊进化**：新增 `POST /api/runs/:profileId/evolve`，消除进化后买药回退问题；支持伊布 8 分支等多分支进化选择及通信/道具进化等级折算。
4. ✅ **出发台原野区搜索筛选与闪光成就伙伴**：支持原野区全量伙伴按中文名/属性搜索与展开浏览，且 40 项含宝可梦奖励的成就领奖后自动解锁对应（含 ★ 闪光）初始伙伴。

> 下一阶段（Phase 6 ~ Phase 8）实施规划请查阅同目录下的 **[ROADMAP.md](./ROADMAP.md)**。
