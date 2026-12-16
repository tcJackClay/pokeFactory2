# 绿宝石肉鸽 Web（Emerald Rogue Web）

基于 `pokeemerald-rogue_ToChinese`（原版 GBA《绿宝石肉鸽 2.0》玩法与像素资产）重构的**前后端分离、手机竖屏优先（390×844）、全种子确定性**网页版宝可梦肉鸽游戏。

## 当前完成状态

- **Phase 0 ～ Phase 8 全部里程碑已验收落盘**（详见 [LONG_TERM_ALIGNMENT_PLAN.md](docs/LONG_TERM_ALIGNMENT_PLAN.md)）。
- **核心玩法（结构级对齐 GBA `struct RogueRunData`）**：
  - **Pokémon Showdown 对战内核（`@pkmn/sim` + `@pkmn/dex`）**：单打（1v1）/ 真双打（2v2）、跨战 HP/PP/状态继承、战后消耗品返还、25 性格自动分配 EV、四大天王等级上限 `88/91/94/97`、软等级上限与追赶经验、捕获倍率阶梯与重复衰减、Wild Chain 连锁闪光、智能换人 AI 四档难度曲线。
  - **14 关全种子确定性冒险**：5 层 3 轨道无交叉路径地图（每节点静态 `rngSeed`，路标与 Boss 共享 `rngSeed`），完整覆盖 15 类房间（野生路线 3 属性生态、4 子类休息站 + 稀有货架、甜蜜树多方块叠加、捕捉大赛、传说预排去重、跨路线游走传说、7 大反派据点与固定首领、3v3 租借模拟战、图鉴问答、暗黑交易、博士实验室、神殿、路标、安全通道及道馆/四天王/冠军/Stage 13 终极劲敌战 + 胜利圈）。
  - **局外城镇与持久养成**：城镇 8 大区域三态原位展开（使用 / 待建造 / 待解锁）与 17 项城镇设施升级、出发后一次性随机搭档 3 选 1、电脑个体箱与全世代 1,025 物种图鉴分离、104 条中文成就、7 护符 / 7 诅咒、10 张历代角色卡、名人堂家族精通、7 大主题战役、Node.js 原生 SQLite 持久化与存档导入导出。
- **全量素材 0-404 与移动端游戏化 UI**：
  - 本地托管 **251 张无损透明底原版 GBA 训练家立绘**（100% 映射全部 228 名训练家 + 10 张角色卡，带调色板掩码守卫）、8 张城镇建筑像素图、6 张战斗背景与 18 枚属性图标。
  - 明亮实体风 9:16 移动端壳层（支持浅色默认 / 深色双主题），严格执行容器层数 ≤ 1、裸图标无内框、单行紧凑排版与路线/战斗舞台 `0px` 跳动规范（详见 [UI_COMPONENT_STANDARD.md](docs/UI_COMPONENT_STANDARD.md)）。

## 目录结构

- `packages/shared`：前后端共享 DTO、常量与类型定义
- `packages/rogue-core`：3 轨道 DAG 地图生成器（静态 `rngSeed`）、4 子类商店/稀有货架、携带物/招式机/薄荷目录、多条件成就引擎、城镇建设、护符诅咒、角色卡与计分
- `packages/battle-adapter`：Showdown 对战会话（`RogueBattleSession`）、智能换人 AI、动态遭遇与传说/游走计划、228 训练家专精组队与开场天气/场地、进化石与多分支进化
- `packages/assets`：原版提取数据（`trainers.json`、`trainer_sprites.json`、`quests.json`、`pokedex_variants.json`、`learnsets.json`、`zh_dict.json`）与图源解析器
- `apps/server`：Fastify 后端服务 + `node:sqlite` 持久化（端口 `3001`）
- `apps/web`：Vite + React 19 + Tailwind CSS 移动端前端（端口 `15173`）
- `scripts/`：原版数据/训练家/战斗背景提取脚本、全量 0-404 资源校验脚本与 `node:test` 单元测试套件
- `docs/`：仅保留 3 份有效主文档
  - [LONG_TERM_ALIGNMENT_PLAN.md](docs/LONG_TERM_ALIGNMENT_PLAN.md) — 玩法与 UI 对齐总纲及进度账本
  - [UI_COMPONENT_STANDARD.md](docs/UI_COMPONENT_STANDARD.md) — 公共组件与原子级 UI 开发标准
  - [DEVELOPMENT.md](docs/DEVELOPMENT.md) — 工程架构与接口说明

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
