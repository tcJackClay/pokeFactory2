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
| **4. 双主题与双视口适配** | 15 | **`360×660` 真机短屏 + `390×844` 常规屏** × 浅色/深色四象限均高对比可读；无元素重叠、底栏裁切、横向溢出与切换高度跳动 |
| **5. 工程质量与回归守护** | 10 | TypeScript 零报错、控制台 0 报错、资源 0-404、关键逻辑具备自动化测试或专项审计覆盖 |

### 评级与升级动作门槛

| 等级 | 分数段 | 判定与后续动作 |
| :---: | :---: | :--- |
| **S** | 95–100 | 标杆状态，仅保持常规回归即可 |
| **A** | 88–94 | 达到发布标准，记录低优先级微调项留待顺手打磨 |
| **B** | 78–87 | 存在明显体验或一致性短板，列入**计划升级队列** |
| **C** | < 78 或任一 P0 | **阻断升级项**：必须优先整改并复评至 ≥ 88 分且 0 P0 后方可关闭 |

> **P0 阻断红线（出现即降为 C 级）**：主流程阻断/白屏/死锁、存档丢数据或重复扣费、浅/深色文字不可读、核心控件在 `360×660` 或 `390×844` 下被遮挡无法点击、图片 404/破图、新增未清理的解释性副标题或嵌套叠框。

> **第 2 轮冲 S 级（95+）升级门槛**：除维持 0 P0 外，必须达成四象限（`360×660` 短屏 + `390×844` 常规屏 × 浅/深双主题）全绿、`audit-ui-consistency` 存量告警清零（`hardcoded-light-bg` / `boxed-sprite` / `raw-emoji-ui` 全清）、以及近期新功能跨模块闭环无缺口。

---

## 二、10 大功能分块验收矩阵（`M01` ～ `M10`）

将全仓划分为 10 个边界清晰、可独立委派子 Agent 并行审查的功能板块，覆盖全部页面、组件、引擎与服务端链路：

### `M01` 全局壳层、导航、设置与主题系统
- **代码范围**：
  - `apps/web/src/layouts/MobileViewportShell.tsx`、`apps/web/src/pages/SettingsPage.tsx`、`apps/web/src/components/UpdateBanner.tsx`、`apps/web/src/components/ThemeSwatchGrid.tsx`、`apps/web/src/components/WfUi.tsx`
  - `apps/web/src/index.css`、`apps/web/src/styles/skins.css`、`apps/web/src/utils/{theme.ts,uiPrefs.ts,battleAudio.ts}`、`packages/rogue-core/src/uiThemes.ts`
- **核心验收点**：
  1. 顶栏 `RANK` 徽章、关卡/区域标题、局内上限胶囊居中、双货币/局内资金球数、独立榜单按钮与设置按钮在 **`360×660` 短屏与 `390×844` 常规屏** 下零重叠、不挤压换行。
  2. 底部 6 键导航（冒险 / 城镇 / 原野 / 电脑 / 图鉴 / 成就）角标准确、激活态同步皮肤主题色。
  3. 设置页无任何解释性副标题与硬编码浅色底：画面效果三挡（流畅 / 标准 / 华丽）、原野丢球（滑动 / 点击）、冒险开场动画、音效开关（Web Audio 不打断后台视频音频）、震动开关、倍速切换样式统一。
  4. 12 套主题皮肤在浅色与深色模式下无接缝、无刺眼白块或低对比文字；`UpdateBanner` 轮询 `version.json` 提示不打断对局。
- **关联验证**：`node .agents/skills/ui-consistency-audit/scripts/audit-ui-consistency.mjs --dir layouts`、`--dir pages`

---

### `M02` 冒险启程、路径地图与局内通用 HUD
- **代码范围**：
  - `apps/web/src/pages/AdventureMapPage.tsx`（启程/地图/结算段）、`apps/web/src/components/{InitialStarterModal.tsx,EmbarkRevealOverlay.tsx,AdventurePathMap.tsx,MapRoomIcons.tsx,mapBiomes.tsx,RunHudHeader.tsx,RunCharmsCursesTrigger.tsx}`
  - `packages/rogue-core/src/{index.ts,generations.ts,campaigns.ts,charms.ts}`
- **核心验收点**：
  1. 新号 3 球拆盒领养流程顺畅；出发页 10 世代选择、规则抽屉（难度/双打/敌方机制解放/种子/特殊挑战/补丁模式）与出发携行补给清晰无冗余（启程页保持极简，熟果统一在城镇树果田收取）。
  2. 启程签揭晓演出流畅且受设置页「冒险开场动画」开关控制；取消/关闭随机搭档绝不误开局。
  3. 5 层 3 轨道路径地图无连线交叉，节点图标与难度星级单行清晰；地图角色定位使用当前设置的训练家像素立绘（非首发宝可梦）且边栏不裁切。
  4. 共享 `RunHudHeader` 展示阶段、补丁标识、护符/诅咒点击弹窗（含净值抵消与多层叠实时数值）、机制、水壶、整备与 14 关进度条；点击 6 格队伍条任意宝可梦直接打开对应页签整备，无重复二级快捷栏。
  5. 胜利/战败结算页明确展示徽章、胜场、收服、城镇奖励、护符诅咒回顾与名人堂署名。
- **关联验证**：`scripts/run-recovery.test.ts`、`scripts/test-suite.ts`

---

### `M03` 局内整备、等级上限与进化配招
- **代码范围**：
  - `apps/web/src/components/{PartyPrepDrawer.tsx,PrepTriggerButton.tsx,MoveOptionRow.tsx,MonPickerStrip.tsx}`、`apps/web/src/utils/partyEvolution.ts`
  - `packages/battle-adapter/src/{experience.ts,monFactory.ts}`、`packages/game-engine/src/engine.ts`（整备/进化/同步路由）
- **核心验收点**：
  1. 地图、休息站、路线、据点、甜蜜树、捕捉大赛、事件房与前厅全部共用同一 `PartyPrepDrawer` 与统一 `PrepTriggerButton`（含待处理红/黄点计数）。
  2. 技能学习与回忆采用清晰两列排布，对齐 GBA 招式教学池与 Pokémon Champions 平衡补丁 / 修正模式（Patch Mode）技能数据，查看后自动清理待学招式提示；主面板简洁，先制等细节收口至点击确认详情。
  3. 等级上限与同步规则严格对齐原版：非 Boss 场景 0 战不白嫖升级、软上限随战斗自动追赶无需重复弹窗、神奇糖果突破上限保留且不被同步复制、Boss 入口清零 `levelOffset` 并支持免费同步至阶段硬上限。
  4. 进化（含多分支、进化石、脱壳忍者衍生与不变之石诅咒拦截）在整备内闭环完成；战后红点/进化提示精准聚焦且不残留，战斗升级不再输出冗长刷屏日志；`360×660` 短屏下吸底确认卡不遮挡列表与导航。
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
  4. 全部特殊事件与前厅（暗黑交易、古老神殿、博士实验室、路标情报、趣味答题、3v3 租借战、Boss 备战前厅、巢穴/传说遭遇）交互闭环：趣味答题需先选中再点确认按钮且自动排除 Patch Mode 改动物种避免跨模式争议；未在路标付费侦察时道馆馆主全程遮罩为「第X道馆馆主」且备战厅隐藏立绘，付费侦察后解锁馆主名与立绘；全事件房与前厅在 `360×660` 短屏下无裁切，均可点击查看护符/诅咒弹窗。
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
  - `packages/battle-adapter/src/{RogueBattleSession.ts,battleHooks.ts,balancePatch.ts,ai.ts,trainerBuilder.ts,capture.ts}`、`packages/battle-adapter/src/ai/*`、`packages/assets/src/patchMode.ts`、`packages/game-engine/src/battleFaints.ts`
- **核心验收点**：
  1. 单打/双打 2v2 全流程稳定（招式选目标、替换、道具、逃跑二次确认防误触及甜蜜树/大赛保护、捕获、双方同归于尽、复活与战后 HP/PP/消耗品结算）。
  2. 敌我 HUD 均在名称右侧展示属性图标，副行展示异常状态/道具；战斗画布纯净零悬浮工具栏，双打 4 精灵统一 `62×62` 对角站位；敌方剩余球数、静音按钮与单按钮循环倍速（`×1 → ×2 → 跳过`）统一收口至舞台下方战斗状态栏，`360×660` 短屏 4 招式与确认条完整可见。
  3. 超级进化（含原始回归与传说 Z-A 新 Mega）、Z 招式、极巨/超极巨、太晶化、究极爆发共存正常；修正模式（Patch Mode：825 物种 / 95 招式 / 冻伤 Frostbite）与 Pokémon Champions 平衡补丁精准生效且与标准模式零串味。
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
  3. 树果田成熟与一键全收、烘焙坊改 IV、薄荷/特性胶囊/膏药、招式道场（对齐 GBA 教学池 + 补丁模式实时同步）与免费升级回忆、寻蛋师 3 道馆孵化、异域信号仪、3 槽携行补给、培育屋 3 档局外经验共享与局外进化闭环正确。
  4. 珍品商店买断制永久解锁装备（Mega 石 / Z 纯晶 / 稀有形态道具）购买一次即永久拥有、跨 PC 搭档复用无重复扣费；价格、前置依赖、满级状态、老存档兼容及无 `boxed-sprite` 套框均达标。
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
  - `apps/web/src/pages/{PokedexSpritePage.tsx,AchievementsPage.tsx,ProfilePage.tsx,LeaderboardPage.tsx}`、`apps/web/src/components/{PokedexDetailModal.tsx,TrainerProfileCard.tsx,FramedTrainerAvatar.tsx,TrainerLookWardrobe.tsx,VictoryLapArena.tsx}`
  - `packages/rogue-core/src/{achievements.ts,characterCards.ts,trainerLooks.ts,trainerRank.ts,cosmetics.ts}`、`packages/game-engine/src/victoryLap.ts`
- **核心验收点**：
  1. 全世代 1,025 物种统一图鉴（收编异域、5 列纯图标网格、已登录/未登录/闪光清晰筛选）与详情弹窗 `PokedexDetailModal`（进化条件对齐游戏真值、超级形态中文名、补丁模式数值切换）0-404 且 `360×660` 流畅可读。
  2. 成就分类、进度条、守卫条件与一键领奖准确，解锁联动称号/头像框/外观/商店货架。
  3. RANK（1~99 级）五维掌握度计算准确且旧存档实时重算，全局 4 处 RANK 徽章同步当前主题色；经验区仅展示进度条不堆砌明细文案。
  4. 训练家证（正面像素头像框 × 搭档合并舞台、背面战绩与代表阵容）及衣橱 5 签（能力卡 / 外观 / 头像框 / 称号 / 主题）彻底解耦，挂件已并入头像框体系。
  5. 独立排行榜展示分难度记录（含 `BRUTAL` 250,000 分上限）、玩家当时冻结状态（历史 RANK/头像框/外观快照）及冠军连战 `VictoryLapArena` 闭环无异常。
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

1. **划定批次（第 2 轮重整：4 批按玩家感知与回归风险排序）**：
   - **第 1 批（真机短屏 `360×660` 与 UI 存量告警清零）**：`M01` + `M03` + `M04` + `M05`
   - **第 2 批（新增核心机制与局外经济闭环复审）**：`M06` + `M07` + `M08`
   - **第 3 批（地图、新版图鉴、装扮与榜单体验复审）**：`M02` + `M09`
   - **第 4 批（工程基线、测试稳定化与定向减重）**：`M10` + 巨石文件定向拆分
2. **双线取证**：静态代码 + 自动化脚本结果（单测/`audit-ui-consistency`/`audit:battle`）+ **`360×660` 短屏与 `390×844` 常规屏 × 浅色/深色** 实机截图核验。
3. **统一回报格式**（子 Agent 与主汇总共用）：
   - `板块编号与名称`
   - `总分 / 100（等级）` + 五维拆项分（`功能30 / 交互25 / UI20 / 适配15 / 工程10`）
   - `扣分原因`（每条必须附精确文件路径与行号或实机截图证据，禁止泛泛评价）
   - `升级建议`（按 `P0 阻断` / `P1 体验升级` / `P2 细节打磨` 排序，给出明确改法）
4. **整改闭环**：单板块完成升级后，必须回跑对应单测、构建、UI 一致性审计与双视口浅深双主题复查，并回写下方账本。

---

## 四、分块验收评分与升级账本

> 账本仅记录基于实测代码、自动化审计与实机截图产出的真实评分。
> - **第 1 轮基线（10/10 A 级达标）**：`2026-12-21` · `dev`（`ade8d37`）
> - **第 2 轮基线（冲 S 级 · 含 `360×660` 短屏与新功能复审）**：`2026-12-22` 启动（主线 `8aceb8a`）

| 板块 | 名称 | 第 2 轮批次 | 当前状态 | 最近评分 | 五维拆项（30/25/20/15/10） | 第 2 轮复审 / 待升级重点 |
| :---: | :--- | :---: | :---: | :---: | :---: | :--- |
| `M01` | 全局壳层、导航、设置与主题系统 | 第 1 批 | **S 级（已达标）** | **96 (S)** | 29 / 24 / 19 / 14.5 / 9.5 | 0 P0（已清 `SettingsPage` 硬编码浅底、版本派生 `v0.2.1-dev`、补丁开关防抖/报错、`subscribeMuted` 订阅、7 成就主题 `--skin-map-a/b/c`、暗色 tab 指示条与内高光、`360×660` 触控区/挤压与后台 `visibilitychange` 音频挂起） |
| `M02` | 冒险启程、路径地图与局内通用 HUD | 第 3 批 | **S 级（已达标）** | **96 (S)** | 29.5 / 24 / 19.5 / 14 / 9 | 0 P0（已清零全仓最后 3 处 `hardcoded-light-bg`、最后 3 处 `raw-emoji-ui` 与最后 1 处 `<WfBanner>`；打通 `AdventureMapPage`/`RunHudHeader`/`InitialStarterModal`/`engine.ts` 全链路 `patchMode` 透传与规则抽屉补丁切换防抖/失败回滚；启程页保持极简（熟果归城镇树果田）并补永久装备标记、随机搭档前置契约拦截、启程签 `· 补丁` 标识与键盘快跳；消除 `360px` 地图 4px 横向微晃、升级触控热区至 `h-8` 并校准结算/启程/护符 20+ 暗黑高对比色） |
| `M03` | 局内整备、等级上限与进化配招 | 第 1 批 | **S 级（已达标）** | **95 (S)** | 29 / 24 / 19 / 14 / 9 | 0 P0（已打通全链路 `patchMode` 透传与回归单测、修 `db28e97` 自动清招竞态、`PrepTriggerButton` `wf-keep-white`、`L1599` `boxed-sprite` 清零、`360×660` 抽屉 `92dvh`+独立底栏与槽位一键循环、大赛暂挂禁用） |
| `M04` | 休息站四站体系与局内特殊事件房 | 第 1 批 | **S 级（已达标）** | **96 (S)** | 29.5 / 24.5 / 19 / 14 / 9 | 0 P0（已加 `RunHudHeader compact` 释放短屏货架空间、`view-event` 改上滚+底固、13 处暗黑高对比色、360px 长名确认/同步防折行、清理死 props/定时器、未侦察 Boss 前厅遮罩+开战揭晓真名） |
| `M05` | 路线探索与多场景野外遭遇 | 第 1 批 | **S 级（已达标）** | **96 (S)** | 29.5 / 24 / 19 / 14 / 9.5 | 0 P0（已补野生复战/Unique奇遇/大赛计分 `patchMode` 透传、修捕捉大赛舞台属性深底胶囊与去重、路线防折行切草与甜蜜树自适应精灵+日志滚底、对齐 `confirmLeave` 4s 自动复位与 `h-8` TabBar） |
| `M06` | 核心战斗引擎、五大机制与智能 AI | 第 2 批 | **S 级（已达标）** | **96 (S)** | 29.5 / 24 / 19 / 14 / 9.5 | 0 P0（已修 Patch Mode 战前/战中/战后 HP 与 10PP 回复保留及战后进化透传；补齐冻伤免疫/解除/全复药/1.5× 捕获/AI 特攻减半与估分；落地决策 1.B 跨关自动回满四机制 + 冠军连战「每场机制充能重置」徽章 + 不可用图标点击分流提示；落地决策 2 劲敌全路径防绕过 + 连战休息站 100% 补位 + 跨关顺延 + 高起步进化 + 圣灰复战种子；校准双打招式横幅/VFX 锚点、状态条触控与 `×2` 对比度；新增回归单测全绿） |
| `M07` | 城镇 8 区双货币成长与局外培养 | 第 2 批 | **S 级（已达标）** | **96 (S)** | 29.5 / 24 / 19.5 / 14 / 9 | 0 P0（已修买断制永久装备 PC 放生校验 `releaseResult.ts` 与预览文案；全仓 `boxed-sprite` 彻底清零（`TownPage`/`TownBakeryPanel`/`PartnerCultivationSheet`）；打通城镇/烘焙/道场/培育屋/形态切换 `patchMode` 透传；培养抽屉升至 `92dvh` 且形态/进化区移入滚动体，彻底消除 `360×660` 放生按钮裁切；补充永久道具「N只共用」与暗色高对比色） |
| `M08` | 原野区丢球与电脑四仓仓库 | 第 2 批 | **S 级（已达标）** | **96 (S)** | 29 / 24 / 19.5 / 14 / 9.5 | 0 P0（已修买断制永久装备放生回执单测守护、`ReleaseButton` 语义化 `wf-release-dialog` 退出 `modal-layers` 告警；补齐 `PcBox` 补丁属性搜索、`Safari` 补丁梦特雷达与退化/捕获 BST 透传；原野状态 Toast 迁至顶部不再遮挡底端 26% 滑动发射区，顶栏与快购全量 `h-9 whitespace-nowrap` 适配 `360×660`） |
| `M09` | 图鉴、成就、训练家名片装扮与榜单 | 第 3 批 | **S 级（已达标）** | **96 (S)** | 29.5 / 24 / 19 / 14 / 9.5 | 0 P0（已打通图鉴详情「招式表」「进化链」与属性谱系 `patchMode` 透传并新增头部「补丁 / 原版」一键对照切换；全国图鉴支持中英文特性搜索并统一复用 `applyPatchModeToDexSpecies`；补齐后端纯色大师/以弱胜强等 6 处成就评估 `run.patchMode` 透传与成就按奖励称号/头像框/角色卡搜索；训练家名片正面展示已佩戴稀有度称号并直达称号页、补齐操作异常兜底与响应式主题 `isDark`、修补图鉴闪光按钮高对比与全页 `h-8/h-9` 触控热区；新增回归单测全绿） |
| `M10` | 纯本地存储、引继备份、轻量云端与工程基线 | 第 4 批 | **S 级（已达标）** | **96 (S)** | 29.5 / 24.5 / 19.5 / 14 / 8.5 | 0 P0（已放宽 `saveSecurity.ts` 持有物导入上限至 `Math.max(400, allowedHeld.size)` 保障 272 种永久 Mega 石/Z 纯晶/道具 0 丢失、关闭补丁后导出保留补丁招式/特性、对齐 `VALID_RUN_STATUSES` 与 `runRecovery`、收紧 `GET /api/profile/:id/leaderboard` 档案校验与非本人 `seed` 脱敏；全仓清零 Vite 静态/动态混引告警与 `audit-ui-consistency` 全部告警（`modal-layers: 0` + 清零 `LegendaryIntroCinematic` P0 回归）；加固 `metrics.test.mjs` 异步并发稳态、`aiConfigStore` 路径隔离、Safari 16 `color-mix()`/`100dvh` 渐进回退与启动拉取 5s 超时；`AdventureMapPage.tsx` 6,123 行定向拆出 `RunSettlementView.tsx` 与 `AdventureDepartureGate.tsx` 减重至 3,903 行；补齐 17 张角色卡资源校验与第 4 批回归单测全绿） |
