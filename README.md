# 绿宝石肉鸽 Web（Emerald Rogue Web）

基于 `pokeemerald-rogue_ToChinese`（原版 GBA《绿宝石肉鸽 2.0》玩法与像素资产）重构的手机竖屏优先（390×844）、全种子确定性网页版宝可梦肉鸽游戏。

## 现行架构概览

- **纯本地游玩 + 轻量云端联机（Local-First + Slim-Cloud）**：
  - 单人冒险、城镇建设、原野丢球、电脑仓库与档案存储均由 `packages/game-engine` 在浏览器本地同步持久化至 `localStorage`（支持签名 JSON 导出/导入与引继备份）。
  - `apps/server` 以 `slim-cloud` 模式提供排行榜、名人堂/冠军连战池与战斗 AI 参数热更新/遥测。
- **战斗内核与玩法体系**：
  - 基于 `@pkmn/sim` + `@pkmn/dex`（`gen9customgame` / `gen9doublescustomgame`），支持单打/双打、超级进化 / Z 招式 / 极巨化 & 超极巨 / 太晶化 / 究极爆发共存与四档智能换人 AI。
  - 14 关种子确定性 3 轨道路径地图、15 类房间（路线、4 类休息站、甜蜜树、捕捉大赛、据点、模拟战、趣味答题、暗黑交易、神殿、实验室、路标、道馆/四天王/冠军与冠军连战）。
  - 双货币城镇 8 区域成长曲线、俯视角原野区丢球、电脑四仓与 10 世代图鉴、RANK 99 成就体系与角色卡/外观/头像框/12 套主题皮肤解耦装扮。

## 目录结构

- `packages/shared`：前后端共享 DTO、常量与类型定义
- `packages/assets`：原版提取数据（训练家、任务、图鉴变体、招式表、中文词典）与图源解析器
- `packages/rogue-core`：种子 RNG、路径生成、城镇升级、商店/道具/护符诅咒、成就、RANK 与外观主题目录
- `packages/battle-adapter`：Showdown 对战会话、四档 AI、遭遇生成、进化与经验结算
- `packages/game-engine`：浏览器与服务端复用的核心业务引擎、存档安全校验与持久化抽象
- `apps/server`：Fastify 轻量云端服务端（本地端口 `3001`）
- `apps/web`：Vite + React 19 + Tailwind CSS v4 移动端前端（本地端口 `15173`，支持 `/rogue/` 子路径构建）
- `scripts/`：测试套件（`run-all-tests.mjs`、`test-suite.ts`、`*.test.ts`、`mobile/*.test.mjs`）、战斗审计（`battle-audit/`）、AI 竞技场（`battle-arena/`）及资源提取/校验脚本
- `docs/`：现役规范文档
  - [UI_COMPONENT_STANDARD.md](docs/UI_COMPONENT_STANDARD.md) — 公共组件与极简游戏化 UI 开发标准
  - [MODULE_AUDIT_STANDARD.md](docs/MODULE_AUDIT_STANDARD.md) — 10 大功能板块分块验收矩阵、五维评分标准与升级账本
  - （本地运维手册位于 gitignored 目录 `docs/ai-ops.local/`）
- `.agents/`：前端极简 UI 铁律（`.agents/rules/ui-minimal.md`）与自动化 UI 一致性审查工具（`.agents/skills/ui-consistency-audit/`）

## 常用开发与验证命令

```powershell
# 安装依赖
pnpm install

# 启动本地后端与前端
pnpm dev:server
pnpm dev:web

# 全仓类型检查（Windows 建议串行）
pnpm -r --workspace-concurrency=1 typecheck

# 全量自动化测试（覆盖主套件、专项测试与手机交互测试）
pnpm run test:all

# 战斗引擎分模块专项审计
pnpm audit:battle

# 前端 UI 一致性扫描
node .agents/skills/ui-consistency-audit/scripts/audit-ui-consistency.mjs

# 生产构建
pnpm --filter @rogue/web build
```
