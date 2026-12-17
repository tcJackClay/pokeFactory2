# 绿宝石肉鸽 Web（Emerald Rogue Web）

基于 `pokeemerald-rogue_ToChinese`（原版 GBA《绿宝石肉鸽 2.0》玩法与像素资产）重构的**前后端分离、手机竖屏优先（390×844）、全种子确定性**网页版宝可梦肉鸽游戏。

## 当前开发状态（v3.0 · Phase 0 ～ Phase 13 全量落盘）

- **全阶段里程碑（Phase 0 ～ Phase 13）均已完成并通过编译/单测/实机验收**（详见 [LONG_TERM_ALIGNMENT_PLAN.md](docs/LONG_TERM_ALIGNMENT_PLAN.md) 与 [DEVELOPMENT.md](docs/DEVELOPMENT.md)）。
- **核心战斗与机制（Showdown 内核 + 原版结构对齐）**：
  - **Pokémon Showdown 对战内核（`@pkmn/sim` + `@pkmn/dex`）**：单打（1v1）/ 逐步解锁真双打（2v2）、对象身份级濒死与换人状态同步、四大对战机制（**超级进化 / Z 招式 / 极巨化 & 超极巨 / 太晶化**，含独立「敌方机制解放 +30% 赏金」高风险开关）、宝可梦冠军风机制与状态图标、短屏适配 HUD 与紧凑战报区。
  - **原版肉鸽数值与 AI 体系**：跨战 HP/PP/状态继承、战后消耗品返还、25 性格自动分配 EV、四大天王等级上限 `88/91/94/97`、软等级上限与追赶经验、捕获倍率阶梯与重复衰减、Wild Chain 连锁闪光、智能换人 AI 四档难度曲线、道具精准百分比描述与消耗品标识。
- **14 关全种子确定性冒险**：
  - 5 层 3 轨道无交叉路径地图（每节点静态 `rngSeed`，路标与 Boss 共享 `rngSeed`），完整覆盖 15 类房间（野生路线 3 属性生态、4 子类门控货架休息站、甜蜜树多方块叠加、捕捉大赛、传说预排去重、跨路线游走传说、7 大反派据点与固定首领、3v3 租借模拟战、图鉴问答、暗黑交易、博士实验室、神殿、路标、安全通道及道馆/四天王/冠军/Stage 13 终极劲敌战 + 胜利圈）。
  - 冒险入口整合统一「冒险规则」抽屉（含后置折叠的「特殊挑战」）、熟果快捷一键全收条与出发携行补给状态提示。
- **双货币城镇成长曲线 & 独立俯视角「原野」小游戏**（详见 [ECONOMY_PROGRESSION_DESIGN.md](docs/ECONOMY_PROGRESSION_DESIGN.md)）：
  - **双货币彻底解耦**：建材 `◈`（新号 `0 ◈`）**100% 仅用于解锁 8 大城区与 31 项分支升级**（全城总需求 `394 ◈`，20~25 局长期成长弧线，含 3 级封顶随身疗伤水壶、4 座对战机制台座与货架逐步解锁）；局外金币 `₽`（新号 `₽1,000`）**100% 仅用于原野丢球、城镇招式道场、出发携行补给、树果烘焙坊改 IV、薄荷改性格与特性胶囊/膏药**。
  - **独立一级导航「原野」**：严格对齐原版 `src/rogue_safari.c`，冒险中捕获的宝可梦完整保留精确 6V/性格/特性/异色存入 `safariWildPool`（普通 30 格 + 传说 10 格），进出冒险自动刷新或花 `₽300` 手动刷新至俯视角像素草坪，直接点选漫游精灵投掷原野球/超级球/高级球/大师球/蔓莓果收服入电脑（受惊逃跑退回池中永不丢失）。
- **全量素材 0-404 与工程质量**：
  - 本地托管 **251 张透明底原版 GBA 训练家立绘**（100% 映射 228 名训练家 + 10 张角色卡）、8 张城镇建筑像素图、6 张战斗背景与 18 枚属性图标。
  - 7 键 3D 立体底部导航（`冒险 / 城镇 / 原野 / 电脑 / 图鉴 / 成就 / 我的`，默认首屏「冒险」），浅色（默认）/ 深色双主题高对比，支持 `/rogue/` 子路径生产部署与 `version.json` 无打扰热更新横幅。
  - SQLite 原生持久化（WAL 模式 + 原子事务 + `X-Profile-Token` 鉴权 + 存档 JSON 导入导出）。

## 目录结构

- `packages/shared`：前后端共享 DTO、常量与类型定义
- `packages/rogue-core`：3 轨道 DAG 地图生成器（静态 `rngSeed`）、4 子类门控商店/稀有货架、携带物/招式机/薄荷目录、多条件成就引擎、8 区域 31 升级双货币城镇曲线、护符诅咒、角色卡与计分
- `packages/battle-adapter`：Showdown 对战会话（`RogueBattleSession`，含 Mega/Z/极巨/太晶）、智能换人 AI、动态遭遇与传说/游走计划、228 训练家专精组队与开场天气/场地、进化石与多分支进化
- `packages/assets`：原版提取数据（`trainers.json`、`trainer_sprites.json`、`quests.json`、`pokedex_variants.json`、`learnsets.json`、`zh_dict.json`）与图源解析器
- `apps/server`：Fastify 后端服务 + `node:sqlite` 持久化（本地端口 `3001`）
- `apps/web`：Vite + React 19 + Tailwind CSS 移动端前端（本地端口 `15173`，支持 `VITE_BASE_PATH` 子路径构建）
- `scripts/`：原版数据/训练家/战斗背景提取脚本、全量 0-404 资源校验脚本与 `node:test` 单元测试套件（21 项断言）
- `docs/`：仅保留 4 份有效主文档
  - [DEVELOPMENT.md](docs/DEVELOPMENT.md) — 工程架构、最新开发进度总表、REST API 速查与生产部署手册
  - [LONG_TERM_ALIGNMENT_PLAN.md](docs/LONG_TERM_ALIGNMENT_PLAN.md) — 原版玩法与 UI 对齐总纲及 Phase 0~13 验收账本
  - [ECONOMY_PROGRESSION_DESIGN.md](docs/ECONOMY_PROGRESSION_DESIGN.md) — 双货币城镇成长曲线与俯视角原野区设计规范（v3.0）
  - [UI_COMPONENT_STANDARD.md](docs/UI_COMPONENT_STANDARD.md) — 公共组件清单与原子级游戏化 UI 开发标准

## 本地运行与验收命令

```powershell
# 1. 安装依赖
pnpm install

# 2. 启动后端（端口 3001，自动初始化 SQLite 数据库）
pnpm dev:server

# 3. 启动前端（端口 15173）
pnpm dev:web

# 4. 全量类型校验、单元测试、资源 0-404 扫描与生产构建
pnpm typecheck
pnpm test
pnpm verify:assets
pnpm build
```
