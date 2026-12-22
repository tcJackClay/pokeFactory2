# Emerald Rogue Web 分模块功能验收与评分升级标准

> **适用范围**：`d:\myw\emerald-rogue-web` 全仓（7 工作区：`@rogue/shared`、`@rogue/assets`、`@rogue/core`、`@rogue/battle-adapter`、`@rogue/game-engine`、`@rogue/server`、`@rogue/web`）。
> **联动规范**：前端 UI 细则以 [UI_COMPONENT_STANDARD.md](UI_COMPONENT_STANDARD.md) 及 [.agents/rules/ui-minimal.md](../.agents/rules/ui-minimal.md) 为准。

---

## 一、五维百分制评分体系与升级门槛

每个板块独立按以下 5 个维度打分（满分 100 分），用于横向定位短板并驱动迭代升级：

| 维度 | 满分 | 评分细则 |
| :--- | :---: | :--- |
| **1. 功能闭环与规则正确性** | 30 | 主流程与边界分支全链路可跑通；核心数值/机制与原版对齐；无卡死、无数据错乱、无刷资源漏洞 |
| **2. 交互流畅度与防误触** | 25 | 决策路径最短、高频操作直达；确认/取消/撤销反馈明确；390×844 单手触控可达且无误触风险 |
| **3. UI 极简与视觉一致性** | 20 | 零解释性副标题、零跨区重复信息、容器嵌套 ≤ 1 层、图标/精灵裸展示、按钮与标识全量同步当前主题色 |
| **4. 双主题与短屏适配** | 15 | `390×844` 浅色与深色双模式均高对比可读；无元素重叠、裁切、横向溢出与切换高度跳动 |
| **5. 工程质量与回归守护** | 10 | TypeScript 零报错、控制台 0 报错、资源 0-404、关键逻辑具备自动化测试或专项审计覆盖 |

### 评级与升级动作门槛

| 等级 | 分数段 | 判定与后续动作 |
| :---: | :---: | :--- |
| **S** | 95–100 | 标杆状态，仅保持常规回归即可 |
| **A** | 88–94 | 达到发布标准，记录低优先级微调项留待顺手打磨 |
| **B** | 78–87 | 存在明显体验或一致性短板，列入**计划升级队列** |
| **C** | < 78 或任一 P0 | **阻断升级项**：必须优先整改并复评至 ≥ 88 分且 0 P0 后方可关闭 |

> **P0 阻断红线（出现即降为 C 级）**：主流程阻断/白屏/死锁、存档丢数据或重复扣费、浅/深色文字不可读、核心控件遮挡无法点击、图片 404/破图、新增未清理的解释性副标题或嵌套叠框。

---

## 二、10 大功能分块验收矩阵（`M01` ～ `M10`）

将全仓划分为 10 个边界清晰、可独立委派子 Agent 并行审查的功能板块，覆盖全部页面、组件、引擎与服务端链路：

### `M01` 全局壳层、导航、设置与主题系统
- **代码范围**：
  - `apps/web/src/layouts/MobileViewportShell.tsx`、`apps/web/src/pages/SettingsPage.tsx`、`apps/web/src/components/UpdateBanner.tsx`、`apps/web/src/components/ThemeSwatchGrid.tsx`、`apps/web/src/components/WfUi.tsx`
  - `apps/web/src/index.css`、`apps/web/src/styles/skins.css`、`apps/web/src/utils/{theme.ts,uiPrefs.ts,battleAudio.ts}`、`packages/rogue-core/src/uiThemes.ts`
- **核心验收点**：
  1. 顶栏 `RANK` 徽章、关卡/区域标题、局内上限胶囊居中、双货币/局内资金球数、独立榜单按钮与设置按钮在 `390×844` 下不挤压换行。
  2. 底部 6 键导航（冒险 / 城镇 / 原野 / 电脑 / 图鉴 / 成就）角标准确、激活态同步皮肤主题色。
  3. 设置页无任何解释性副标题：画面效果三挡（流畅 / 标准 / 华丽）、原野丢球（滑动 / 点击）、冒险开场动画、音效开关（Web Audio 不打断后台视频音频）、震动开关、倍速切换样式统一。
  4. 12 套主题皮肤在浅色与深色模式下无接缝、无刺眼白块或低对比文字；`UpdateBanner` 轮询 `version.json` 提示不打断对局。
- **关联验证**：`node .agents/skills/ui-consistency-audit/scripts/audit-ui-consistency.mjs --dir layouts`、`--dir pages`

---

### `M02` 冒险启程、路径地图与局内通用 HUD
- **代码范围**：
  - `apps/web/src/pages/AdventureMapPage.tsx`（启程/地图/结算段）、`apps/web/src/components/{InitialStarterModal.tsx,EmbarkRevealOverlay.tsx,AdventurePathMap.tsx,MapRoomIcons.tsx,mapBiomes.tsx,RunHudHeader.tsx,RunCharmsCursesTrigger.tsx}`
  - `packages/rogue-core/src/{index.ts,generations.ts,campaigns.ts,charms.ts}`
- **核心验收点**：
  1. 新号 3 球拆盒领养流程顺畅；出发页 10 世代选择、规则抽屉（难度/双打/敌方机制解放/种子/特殊挑战）、熟果一键全收与出发携行补给清晰无冗余。
  2. 启程签揭晓演出流畅且受设置页「冒险开场动画」开关控制；取消/关闭随机搭档绝不误开局。
  3. 5 层 3 轨道路径地图无连线交叉，节点图标与难度星级单行清晰；地图角色定位使用当前设置的训练家像素立绘（非首发宝可梦）且边栏不裁切。
  4. 共享 `RunHudHeader` 展示阶段、反派、护符/诅咒点击弹窗（含净值抵消与多层叠实时数值）、机制、水壶、整备与 14 关进度条；点击 6 格队伍条任意宝可梦直接打开对应页签整备，无重复二级快捷栏。
  5. 胜利/战败结算页明确展示徽章、胜场、收服、城镇奖励、护符诅咒回顾与名人堂署名。
- **关联验证**：`scripts/run-recovery.test.ts`、`scripts/test-suite.ts`

---

### `M03` 局内整备、等级上限与进化配招
- **代码范围**：
  - `apps/web/src/components/{PartyPrepDrawer.tsx,PrepTriggerButton.tsx,MoveOptionRow.tsx,MonPickerStrip.tsx}`、`apps/web/src/utils/partyEvolution.ts`
  - `packages/battle-adapter/src/{experience.ts,monFactory.ts}`、`packages/game-engine/src/engine.ts`（整备/进化/同步路由）
- **核心验收点**：
  1. 地图、休息站、路线、据点、甜蜜树、捕捉大赛、事件房与前厅全部共用同一 `PartyPrepDrawer` 与统一 `PrepTriggerButton`（含待处理红/黄点计数）。
  2. 技能学习与回忆采用清晰两列排布，主面板简洁，先制等细节收口至点击确认详情。
  3. 等级上限与同步规则严格对齐原版：非 Boss 场景 0 战不白嫖升级、软上限随战斗自动追赶无需重复弹窗、神奇糖果突破上限保留且不被同步复制、Boss 入口清零 `levelOffset` 并支持免费同步至阶段硬上限。
  4. 进化（含多分支、进化石、脱壳忍者衍生与不变之石诅咒拦截）在整备内闭环完成；战斗升级不再输出冗长刷屏日志。
- **关联验证**：`scripts/test-suite.ts`（Level cap & sync / Evolution / Prep 用例）

---

### `M04` 休息站四站体系与局内特殊事件房
- **代码范围**：
  - `apps/web/src/components/{ReststopShopView.tsx,ReststopStallPanel.tsx}`、`apps/web/src/pages/AdventureMapPage.tsx`（事件/前厅段）
  - `packages/rogue-core/src/{shop.ts,gameshowPrizes.ts}`、`packages/game-engine/src/engine.ts`（休息站与事件路由）
- **核心验收点**：
  1. 4 类休息站命名与职能清晰（`商店` / `训练屋` / `培育屋` / `综合休整站`），顶部复用 `RunHudHeader` 不重复队伍与整备，中间区域原地切换货架/招式/快递/电话服务。
  2. 全部摊位按钮同步皮肤主题色；快递下单后，下次进休息站自动签收并弹出 `快递已签收：xxx 已放入背包`（刷新不重复触发）。
  3. 盲换神秘人不提前剧透换入目标，成交后揭晓；守门劲敌按全局限额日程在 4 类休息站概率出现并封锁出口，击败后解封且同关路线不重复刷劲敌。
  4. 全部特殊事件与前厅（暗黑交易、古老神殿、博士实验室、路标情报、趣味答题、3v3 租借战、Boss 备战前厅、巢穴/传说遭遇）交互闭环：趣味答题需先选中再点确认按钮；未在路标付费侦察时道馆馆主全程遮罩为「第X道馆馆主」且备战厅隐藏立绘，付费侦察后解锁馆主名与立绘；全事件房与前厅均可点击查看护符/诅咒弹窗。
- **关联验证**：`scripts/test-suite.ts`（Reststop Gatekeeper Rival / Gameshow / Gym Leader Identity Masking 用例）

---

### `M05` 路线探索与多场景野外遭遇
- **代码范围**：
  - `apps/web/src/components/{RouteExploreView.tsx,HideoutRaidView.tsx,HoneyTreeView.tsx,CatchingContestView.tsx,TacticalSceneShell.tsx}`
  - `packages/battle-adapter/src/{encounters.ts,uniqueGenerator.ts}`、`packages/game-engine/src/contestCheckpoint.ts`
- **核心验收点**：
  1. 4 类战术探索视图全部采用 `TacticalSceneShell` 固定三段高度，切入战斗与页签切换 0px 跳动。
  2. 路线探索：草丛发现（上限 6 槽）、Wild Chain 连锁闪光计数、巡逻训练家遭遇/绕行、守门劲敌封路与战后恢复、跨路线游走传说残血保留。
  3. 反派据点（前哨 + 首领连战）、甜蜜树（多属性方块叠加吸引）、捕捉大赛（限球评分 + 计分与领奖分离断点恢复）状态持久化无丢进度。
  4. 舞台右上角护符/诅咒叠加胶囊与 `整备` 按钮高度圆角对齐，零遮挡标题与草丛交互。
- **关联验证**：`scripts/contest-checkpoint.test.ts`、`scripts/battle-entry.test.ts`

---

### `M06` 核心战斗引擎、五大机制与智能 AI
- **代码范围**：
  - `apps/web/src/components/{BattleArena.tsx,BattleHudPlate.tsx,BattleIcons.tsx,BattleCanvasVfx.tsx,BattleStageEffects.tsx,BattleFieldHazards.tsx,battleStageThemes.ts,BattleEntry.tsx}`
  - `packages/battle-adapter/src/{RogueBattleSession.ts,battleHooks.ts,ai.ts,trainerBuilder.ts,capture.ts}`、`packages/battle-adapter/src/ai/*`、`packages/game-engine/src/battleFaints.ts`
- **核心验收点**：
  1. 单打/双打 2v2 全流程稳定（招式选目标、替换、道具、逃跑、捕获、双方同归于尽、复活与战后 HP/PP/消耗品结算）。
  2. 敌我 HUD 均在名称右侧展示属性图标，副行展示异常状态/道具；单双打画布右上角仅保留音频/倍速/双打球数，护符/诅咒位于画布下方标题条右侧，390px 屏幕零遮挡。
  3. 超级进化（含原始回归与传说 Z-A 新 Mega）、Z 招式、极巨/超极巨、太晶化、究极爆发共存正常；敌方机制开关与单只 1 机制互斥规则与玩家完全对齐。
  4. 护符与诅咒在战斗内（畏缩/要害/蜕皮/天恩/先制/挺住/适应力/无理取闹/压迫感/纯朴/禁药/放生/同种禁令/乱装）100% 按公式生效。
  5. 四档难度 AI 换人、技能评估与双打决策无非法指令，Worker 计算不阻塞主线程。
- **关联验证**：`pnpm audit:battle`、`scripts/battle-faints.test.ts`、`scripts/battle-revive.test.ts`、`scripts/ai-*.test.ts`、`scripts/mobile/battle-phone-*.test.mjs`

---

### `M07` 城镇 8 区双货币成长与局外培养
- **代码范围**：
  - `apps/web/src/pages/TownPage.tsx`、`apps/web/src/components/{TownBakeryPanel.tsx,TownGoldPanels.tsx,PartnerCultivationSheet.tsx}`
  - `packages/rogue-core/src/{hubUpgrades.ts,items.ts}`、`packages/game-engine/src/engine.ts`（城镇建设与服务路由）
- **核心验收点**：
  1. 建材 `◈` 100% 仅用于建区/升级，金币 `₽` 100% 仅用于局外培养/道场/补给/寻蛋/原野，零混用。
  2. 8 大城区（广场/实验室/原野区/树果田/培育屋/商店区/集市/挑战前沿）严格区分已建/待建/待解锁三态并原地展开操作区，不弹出套娃详情遮罩。
  3. 树果田成熟与一键全收、烘焙坊改 IV、薄荷/特性胶囊/膏药、招式道场与免费升级回忆、寻蛋师 3 道馆孵化、异域信号仪、3 槽携行补给、培育屋 3 档局外经验共享与局外进化闭环正确。
  4. 价格、前置依赖、满级状态与老存档升级兼容无异常。
- **关联验证**：`scripts/test-suite.ts`（Hub Leveling / Daycare / GBA Achievement -> Hub Mart 用例）

---

### `M08` 原野区丢球与电脑四仓仓库
- **代码范围**：
  - `apps/web/src/pages/{SafariZonePage.tsx,PcBoxPage.tsx}`、`apps/web/src/components/{ReleaseButton.tsx,ReleaseMembers.tsx}`
  - `apps/web/src/utils/{safariInteraction.ts,safariSwipe.ts,releaseGesture.ts,releaseResult.ts}`、`packages/rogue-core/src/{pcBox.ts,safariThrowGuard.ts}`、`packages/game-engine/src/{safariPool.ts,partnerIdentity.ts}`
- **核心验收点**：
  1. 原野俯视角草坪流畅漫游，支持滑动抛物线投球与轻点投球两种模式；蔓莓果定身、球种购买、草丛/传说洞窟切换与付费刷新保护准确。
  2. 收服个体 100% 保留原始 6V/性格/特性/异色，同种对比选择清晰，逃跑退回池中永不丢失，无重复扣球或误触收编。
  3. 电脑四仓容量精确为 `810 / 210 / 120 / 210`（全员 30 的整数倍整页分页），筛选/搜索/翻页丝滑，3 列卡片信息密度合理。
  4. 设主搭档、设培育屋同行搭档、形态切换、单只放生与批量整理均按个体 `uid` 精确校验，不可撤销操作具清晰二次确认与补贴核算。
- **关联验证**：`scripts/safari-*.test.ts`、`scripts/field-release.test.ts`、`scripts/individual-ownership.test.ts`

---

### `M09` 图鉴、成就、训练家名片装扮与榜单
- **代码范围**：
  - `apps/web/src/pages/{PokedexSpritePage.tsx,AchievementsPage.tsx,ProfilePage.tsx,LeaderboardPage.tsx}`、`apps/web/src/components/{TrainerProfileCard.tsx,FramedTrainerAvatar.tsx,TrainerLookWardrobe.tsx,VictoryLapArena.tsx}`
  - `packages/rogue-core/src/{achievements.ts,characterCards.ts,trainerLooks.ts,trainerRank.ts,cosmetics.ts}`、`packages/game-engine/src/victoryLap.ts`
- **核心验收点**：
  1. 全世代 1,025 物种图鉴筛选、搜索、闪光/大师/形态展示 0-404 且滚动流畅。
  2. 成就分类、进度条、守卫条件与一键领奖准确，解锁联动称号/头像框/外观/商店货架。
  3. RANK（1~99 级）五维掌握度计算准确且旧存档实时重算，全局 4 处 RANK 徽章同步当前主题色；经验区仅展示进度条不堆砌明细文案。
  4. 训练家证（正面像素头像框 × 搭档合并舞台、背面战绩与代表阵容）及衣橱 5 签（能力卡 / 外观 / 头像框 / 称号 / 主题）彻底解耦，挂件已并入头像框体系。
  5. 独立排行榜展示分难度记录、玩家当时冻结状态（历史 RANK/头像框/外观快照）及冠军连战 `VictoryLapArena` 闭环无异常。
- **关联验证**：`scripts/trainer-customization.test.ts`、`scripts/profile-interactions.test.ts`、`scripts/test-suite.ts`（Trainer RANK / Achievement 用例）

---

### `M10` 纯本地存储、引继备份、轻量云端与工程基线
- **代码范围**：
  - `apps/web/src/local/{localStoragePersistence.ts,hybridTransport.ts,cloudSync.ts}`、`apps/web/src/utils/{actionClient.ts,profileSession.ts,profileCopy.ts,profileReset.ts,runRecovery.ts,roomValidation.ts,basePath.ts,spriteCache.ts}`
  - `apps/web/src/components/{ActionNotice.tsx,AdventureRecovery.tsx,ProfileGate.tsx,ProfileResetButton.tsx,ProfileCopy.tsx}`
  - `packages/game-engine/src/{storage.ts,saveSecurity.ts,actions.ts,router.ts,cryptoCompat.ts}`、`apps/server/src/{index.ts,slimStore.ts,aiConfigStore.ts}`、`scripts/verify-assets-zero-404.mjs`
- **核心验收点**：
  1. 纯本地同步 `localStorage` 读写、配额超限告警与多标签页防覆写可靠；旧版 JSON 导入/导出（含签名校验与无密钥本地兼容）零数据损失。
  2. 设置页新建档案防连点误触、引继码与备份复制等待真实剪贴板确认。
  3. `slim-cloud` 服务端健康检查、榜单提交/读取、名人堂/冠军连战池拉取、AI 配置热更新（ETag + 降级回退）与遥测聚合稳定。
  4. 全仓 7 包 `typecheck`、生产 `/rogue/` 子路径构建、资源 `verify-assets-zero-404.mjs` 及 `pnpm run test:all` 全绿。
- **关联验证**：`scripts/local-storage-persistence.test.ts`、`scripts/slim-cloud-and-migration.test.ts`、`scripts/action-*.test.ts`、`scripts/profile-session.test.ts`、`scripts/mobile/{copy-feedback-verify,reset-gesture,metrics}.test.mjs`、`pnpm verify:assets`

---

## 三、分块审查执行协议与输出模板

每次发起分块验收（人工或分批委派子 Agent）时，严格按以下 4 步执行：

1. **划定批次**：建议按依赖与体验优先级分 3 批推进：
   - **第 1 批（核心游玩链路）**：`M01` + `M02` + `M03` + `M06`
   - **第 2 批（局内扩展与局外循环）**：`M04` + `M05` + `M07` + `M08`
   - **第 3 批（收集装扮、榜单与底层基线）**：`M09` + `M10`
2. **双线取证**：静态代码 + 自动化脚本结果（单测/`audit-ui-consistency`/`audit:battle`）+ `390×844` 浅色/深色实机截图核验。
3. **统一回报格式**（子 Agent 与主汇总共用）：
   - `板块编号与名称`
   - `总分 / 100（等级）` + 五维拆项分（`功能30 / 交互25 / UI20 / 适配15 / 工程10`）
   - `扣分原因`（每条必须附精确文件路径与行号或实机截图证据，禁止泛泛评价）
   - `升级建议`（按 `P0 阻断` / `P1 体验升级` / `P2 细节打磨` 排序，给出明确改法）
4. **整改闭环**：单板块完成升级后，必须回跑对应单测、构建与 `390×844` 浅深双主题复查，并回写下方账本。

---

## 四、分块验收评分与升级账本

> 账本仅记录基于实测代码、自动化审计与 `390×844` 双主题截图产出的真实评分；全仓 10/10 板块（第 1–3 批）复评达标基线：`2026-12-21` · `dev`。

| 板块 | 名称 | 优先级批次 | 当前状态 | 最近评分 | 五维拆项（30/25/20/15/10） | 待升级重点 |
| :---: | :--- | :---: | :---: | :---: | :---: | :--- |
| `M01` | 全局壳层、导航、设置与主题系统 | 第 1 批 | A 级（已达标） | 91 (A) | 28 / 23 / 19 / 14 / 7 | 0 P0（已清玩法副标题、深链、主题色、3 套深色底边与漂移接缝、iOS 音频）；P2 留待合并主题清单与补单测 |
| `M02` | 冒险启程、路径地图与局内通用 HUD | 第 1 批 | A 级（已达标） | 89 (A) | 28 / 23 / 18 / 14 / 6 | 0 P0（已清副标题/叠框/立绘套框/深色对比、修暗夜路径轨与 HUD 分隔）；P2 留待拆分巨石文件与补路径几何单测 |
| `M03` | 局内整备、等级上限与进化配招 | 第 1 批 | A 级（已达标） | 90 (A) | 28 / 23 / 19 / 13 / 7 | 已补吸底确认卡+先制标签、双主题对比度、390px 头栏/安全区与进化链校验；P2 留待按 4 页签拆分组件 |
| `M04` | 休息站四站体系与局内特殊事件房 | 第 2 批 | A 级（已达标） | 90 (A) | 29 / 23 / 18 / 13 / 7 | 0 P0（已清剪影套框/深色亮粉底与低对比文字/离开副文案/选槽无高亮，补盲换避重与确认、租借战锁赌注、放生模式禁复活药）；P2 留待拆分事件房巨石渲染与补节点单测 |
| `M05` | 路线探索与多场景野外遭遇 | 第 2 批 | A 级（已达标） | 89 (A) | 28 / 22 / 18 / 14 / 7 | 0 P0（已修深色报错与 `.skin-neutral`/全局深色提亮、清连锁精灵套框与大赛解释句，锁 6 槽上限、补双打副位 3V、`saveRoomStep` 与离开确认）；P2 留待合并重复野生图鉴逻辑与补场景单测 |
| `M06` | 核心战斗引擎、五大机制与智能 AI | 第 1 批 | A 级（已达标） | 91 (A) | 29 / 23 / 18 / 13 / 8 | `audit:battle` 104/104 全绿并纳入 `test:all`；已补用药选人/拒收守卫、进化链口径、原始/究极徽标与 390px 双打适配 |
| `M07` | 城镇 8 区双货币成长与局外培养 | 第 2 批 | A 级（已达标） | 90 (A) | 28 / 23 / 18 / 14 / 7 | 0 P0（已修异域图鉴滚动、4 槽高亮、舞台去白框、独特实验扁平化、删商店 `×5` 开关，补高额确认/切宠清态/安全区/寄放进化上下文）；P2 留待拆分超千行面板与补城镇单测 |
| `M08` | 原野区丢球与电脑四仓仓库 | 第 2 批 | A 级（已达标） | 91 (A) | 28 / 23 / 19 / 14 / 7 | 0 P0（已补 `razzberry` 映射、防提示条吞点击、深色夜景草坪、电脑去 `<WfBanner>` 与翻页回顶、防放生主搭档撞副手、同步倍率文案与巡检脚本）；P2 留待拆分原野巨石页与补手势单测 |
| `M09` | 图鉴、成就、训练家名片装扮与榜单 | 第 3 批 | A 级（已达标） | 91 (A) | 28 / 23 / 18 / 14 / 8 | 0 P0（已补 `@source` 扫描 `cosmetics.ts`、清全板块深色低对比与排行榜 3 层叠框、补齐 9 项成就头像框联动与领奖同步+回归单测、衣橱金币二次确认、图鉴补丁模式跳转保真、搭档搜索分页、清原始 emoji 与连战倒计时嵌套）；P2 留待合并图鉴详情动态导入与微调超长榜单分页 |
| `M10` | 纯本地存储、引继备份、轻量云端与工程基线 | 第 3 批 | A 级（已达标） | 91 (A) | 28 / 23 / 18 / 14 / 8 | 0 P0（已加固 `slim-cloud` TOFU 鉴权绑定/公开 `profileId` 伪匿名脱敏/`validParty`+机制白名单/防跨账号覆写、`trustProxy`+双维度限流、`saveSecurity` 旧档 `HARD` 迁移与移除升级退建材+畸形对象/残局校验、混合传输失败重试与真健康探活、原位原子刷盘、静态全资产校验 `--static-only` 及边界 UI 统一）；P2 留待按需清理 Vite 静态/动态混引告警 |
