# 绿宝石肉鸽 Web（Emerald Rogue Web · v2.0）

基于 `pcbom/pokeemerald-rogue_ToChinese`（`pr-2` `expansion v2.2.1` 数据与汉化资产）重构的**前后端分离、移动端优先、节点地图式**网页版肉鸽宝可梦游戏。

## 核心特性
- **Pokémon Showdown 对战内核（`@pkmn/sim` + `@pkmn/dex`）**：
  - 支持单打（1v1）与真双打（2v2）、跨战 HP/PP/状态继承、7 种精灵球（含先机/黑暗/计时/大师球）与 6 种局内补给（含活力碎片、PP 全补剂）。
  - 原生复用 **16 种 Showdown 战术携带道具**（剩饭、生命宝珠、气势披带、讲究三件套、突击背心、进化奇石、树果等）与场地陷阱/天气/能力变化全中文战报。
  - **1,101 物种真实升级技能表**、随机合法特性（含隐藏特性）、多分支与特殊进化等级折算、满 4 招升级替换交互。
- **完整肉鸽冒险闭环（14 类节点全激活）**：
  - 出发台支持原野区搜索/属性筛选选宠（含闪光解锁形态）、**37 种地区/世代生态图鉴**、**博士规则实验室（Config Lab）** 与自定义种子。
  - 5 层确定性 DAG 节点路径图，覆盖野生路线、稀有巢穴、甜蜜树、捕捉大赛、传说遭遇、7 大反派组织据点与首领、零战损 3v3 租借模拟战（`BATTLE_SIM`）、真实图鉴问答台（`GAMESHOW`）、暗黑交易、动态实验室、神殿、路标、4 子类细分休息站（球药/携带物/招式机/培育屋 IV 与薄荷特训）及 14 阶段属性专精馆主/四天王/冠军战。
  - 随时可呼出**队伍整备抽屉**：调整首发顺位、查看 6 项个体值、穿脱携带道具、学习招式机与场外补给。
- **局外养成、高阶成就与 SQLite 云存档**：
  - 提取原仓库 `pr-2` 的 **104 条中文成就**（支持多条件流水线判定与 40 项特殊/闪光原野区物种奖励）、**228 名训练家**、**37 图鉴变体**、**1,330 宝可梦中文名**、**900 招式**与 **319 特性中文词典**。
  - **7 种护符 + 7 种诅咒**（含复活、治愈、孤狼、禁药、Nuzlocke 放生、不变之石、唯一物种）全链路生效。
  - **10 张历代训练家角色卡** + **名人堂宝可梦精通勋章墙** + **7 大主题战役与全服排行榜** + **Node.js 原生 SQLite 持久化**与 JSON 存档备份迁移。
- **在线直拉精灵图 + PWA 缓存**：运行时直拉 Pokémon Showdown Sprites 与 PokéAPI 精灵图，带自动降级链与 Service Worker 本地缓存。

## 目录结构
- `docs/`：项目开发文档（[DEVELOPMENT.md](docs/DEVELOPMENT.md)）、迭代路线图（[ROADMAP.md](docs/ROADMAP.md)）与 UI/UX 评估报告（[UI_AUDIT.md](docs/UI_AUDIT.md)）
- `scripts/extract-rogue-data.mjs`：从 `../pokeemerald-rogue_ToChinese` (`pr-2`) 提取图鉴变体、技能表与中文词典
- `scripts/smoke-battle.ts` & `scripts/test-suite.ts`：无头对战冒烟脚本与 `node:test` 自动化单元测试套件
- `packages/shared`：前后端共享 DTO 与常量
- `packages/rogue-core`：DAG 路径生成、4 子类商店/事件、携带物/招式机/薄荷目录、多条件成就引擎、护符诅咒、角色卡、战役与计分
- `packages/battle-adapter`：Showdown 对战适配层（`RogueBattleSession`、动态遭遇引擎、228 训练家专精组队、捕获、多分支进化、双打 AI）
- `packages/assets`：提取生成的静态数据、`SpriteResolver` 与全量中文词典
- `apps/server`：Fastify 后端服务 + `node:sqlite` 持久化（端口 `3001`）
- `apps/web`：Vite + React 19 + Tailwind CSS 移动端优先前端（端口 `5173`）

## 文档导航
- **[架构与开发文档（docs/DEVELOPMENT.md）](docs/DEVELOPMENT.md)**：工程结构、数据提取管线、全量 REST API 清单、与原版 GBA 实现度对照及本地开发指南。
- **[迭代路线图（docs/ROADMAP.md）](docs/ROADMAP.md)**：Phase 5 ~ Phase 8 各阶段交付目标与完成状态记录。
- **[整体 UI/UX 评估报告（docs/UI_AUDIT.md）](docs/UI_AUDIT.md)**：六大界面模块走查评分、移动端触控体验痛点与分优先级优化建议。

## 本地运行与测试

```powershell
# 1. 安装依赖
pnpm install

# 2. （可选）重新从原仓库 pr-2 提取数据、技能表与中文词典
pnpm extract:data

# 3. 启动后端（端口 3001，自动初始化 SQLite 数据库）
pnpm dev:server

# 4. 启动前端（端口 5173）
pnpm dev:web

# 5. 全量类型检查、自动化测试与生产构建
pnpm typecheck
pnpm test
pnpm build
```
