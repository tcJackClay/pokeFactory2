# Emerald Rogue Web 公共组件与 UI 开发标准

> **适用范围**：`apps/web/src/**` 所有页面与交互视图（路线探索、战斗、休息站、特殊事件节点、主城与图鉴等）。
> **核心目标**：以**手机竖屏（390×844）**为第一视角，通过强约束的公共组件锁死布局高度、视觉语言与交互一致性，消除页面切换跳动与重复代码。

---

## 1. 布局铁律（手机竖屏三段固定高度）

### 1.1 全局顶栏与 6 键底部导航（`MobileViewportShell`）
- **组件路径**：`apps/web/src/layouts/MobileViewportShell.tsx`
- **外框规格**：9:16 移动端壳层（`max-w-[430px]`、`.wf-shell` 画布），桌面端居中置放于深色外背景（`var(--wf-bg-outer)`）中。
- **顶部状态栏**：亮白/主题渐变顶栏，左侧为同步主题色的圆角 `RANK` 徽章（上限 99，点击进入个人训练家证与装扮）与当前区域/关卡标题及等级上限，右侧为双货币 `.wf-pill`（局外显示金币 + 建材；冒险态切换为局内资金 + 精灵球库存）、独立排行榜奖杯入口与设置按钮。
- **底部 6 键 3D 立体导航栏**：固定 6 列等宽紧凑网格，6 项一级入口（**冒险 / 城镇 / 原野 / 电脑 / 图鉴 / 成就**，默认首屏「冒险」）单行同时展示图标（`WfNavIcon`）与短标签；激活项使用主题强调色与顶部指示光条。战斗属于冒险流程内部状态，严禁拆分为独立底部导航。
- **禁止事项**：
  - 禁止在全局顶栏下方新增第二行状态条或装饰性步骤点，禁止在页面内部重复展示顶栏已有的金币与建材余额。
  - **城镇职责与三态原位展开布局**：城镇（`TownPage`）严格区分建筑 3 种独立状态——**使用（已建成） / 待建造（已解锁蓝图） / 待解锁（未达前置条件）**，采用手机竖屏单页竖向横幅卡片流（左侧原版 GBA 宝可梦像素建筑图 `public/town-buildings/*.png`）。建筑与升级价格统一仅显示建材图标与数值；点击任意横向建筑卡片后**直接在该卡片下方原位展开操作区**（严禁为建筑详情弹出遮罩弹窗）；同分支升级仅展示当前可升下一级（满级显示满级标记），不同升级方向仅用细分割线分隔，禁止套娃框选。
  - **原野、电脑与图鉴职责分离**：原野（`SafariZonePage`）为独立一级页面，承接俯视角像素草坪直抛丢球与原野池名录；电脑（`PcBoxPage`）专管玩家实际持有的宝可梦个体（个体值/性格/球种/设为搭档与培育同伴/放生）；图鉴（`PokedexSpritePage`）专管全物种只读百科与收集进度（已登录/未登录/闪光/大师状态），放生个体不影响图鉴永久登录记录。
  - 沙盒调试、主题切换、音效、倍速与新建档案等设置项统一收敛至顶栏设置弹窗中。

### 1.2 战术场景三段式固定高度（`TacticalSceneShell`）
所有包含「像素场景画布 + 情报/战报 + 下方操作面板」的视图（当前包括 `BattleArena`、`RouteExploreView`，以及后续的 `HideoutRaidView`、`CatchingContestView` 等）**必须**使用 `TacticalSceneShell` 家族组件，严禁手写外层容器高度：

| 区域 | 公共组件 | 高度与尺寸标准 | 说明 |
| :--- | :--- | :--- | :--- |
| **顶部场景区** | `TacticalStageFrame` | `mx-2.5`、`rounded-2xl`、`h-[clamp(195px,30dvh,230px)] shrink-0` | 自动包含 GBA 像素背景图、底部暗色渐隐层与 `<BattleStageEffects />` 天气/场地粒子；敌我 HUD 锚定于上下安全边距内以适配短屏手机 |
| **中间情报/战报区** | `TacticalInfoCard` + `TACTICAL_INFO_BODY_CLASS` | `mx-2.5 mt-1.5 shrink-0`，内容滚动区紧凑固定高度 | 路线情报、战斗战报/天气场地/强化状态页签统一复用，确保短屏无需整页滚动即可直达招式按钮 |
| **下方操作区** | `TacticalActionConsole` + `TacticalTabBar` | `flex-1 min-h-0 overflow-hidden`，顶栏固定 4 格页签 | **所有页签（招式/野生、道具、宝可梦）在固定高度区域内原位切换**，禁止弹出遮挡画布的浮层抽屉或改变下方区域高度 |

---

## 2. 公共组件清单与职责边界

### 2.1 布局壳层与通用 WF 视觉基元组件
| 组件 | 路径 | 职责与复用方 |
| :--- | :--- | :--- |
| `MobileViewportShell` | `apps/web/src/layouts/MobileViewportShell.tsx` | 全局 9:16 `.wf-shell` 手机竖屏框架、状态顶栏（RANK/双货币/榜单/设置）与 6 键 3D 底部导航栏 |
| `WfUi`（`WfBanner` / `WfSegment` / `WfNavIcon` / `WfModal`） | `apps/web/src/components/WfUi.tsx` | 通用横幅条、分段切换器、导航矢量图标与统一弹窗外壳 |
| `RunHudHeader` | `apps/web/src/components/RunHudHeader.tsx` | 冒险地图与 4 类休息站复用的共享顶部状态栏、14 关进度条与 6 格交互式队伍条 |
| `RunCharmsCursesTrigger` | `apps/web/src/components/RunCharmsCursesTrigger.tsx` | 全场景统一的护符与诅咒触发胶囊及原生 `<dialog>` 详情汇总弹窗 |
| `UpdateBanner` | `apps/web/src/components/UpdateBanner.tsx` | 轮询 `version.json` 的非侵入式线上热更新提示条（不中断玩家当前对局） |
| `AdventurePathMap` | `apps/web/src/components/AdventurePathMap.tsx` | 5 层 3 轨道明亮实体风冒险路径地图（玩家立绘定位、无交叉连线与紧凑底部行动条） |
| `TacticalSceneShell` | `apps/web/src/components/TacticalSceneShell.tsx` | 三段式固定高度战术场景外壳，导出 `TacticalSceneShell`、`TacticalStageFrame`、`TacticalInfoCard`、`TacticalActionConsole`、`TacticalTabBar`、`TACTICAL_INFO_BODY_CLASS`（`BattleArena`、`RouteExploreView`） |

### 2.2 业务卡片与战斗场景组件
| 组件 | 路径 | 职责与规范 |
| :--- | :--- | :--- |
| `PartyMonCard` | `apps/web/src/components/PartyMonCard.tsx` | 2 列同行宝可梦卡片（44px 精灵格 + 名称/等级 + HP 条 + 数值 + 右下状态角标）。用于 `BattleArena`（换人页签）与 `RouteExploreView`（宝可梦页签） |
| `BagItemButton` | `apps/web/src/components/BagItemButton.tsx` | `h-11` 背包道具/精灵球操作按钮（`ItemSprite` + 名称 + `x数量`），支持 `emerald` / `amber` / `neutral` 边框强调色。用于 `BattleArena` 与 `RouteExploreView` |
| `BattleHudPlate` | `apps/web/src/components/BattleHudPlate.tsx` | 战斗血条 HUD：双方宝可梦名称右侧展示属性图标，副行展示异常状态与携带物；敌方不显示精确 HP 数值或经验条 |
| `BattleFieldHazards` | `apps/web/src/components/BattleFieldHazards.tsx` | 场地钉子/隐形岩/黏黏网地面精灵渲染（`/sky-ui/hazards/*.png`） |
| `BattleStageEffects` | `apps/web/src/components/BattleStageEffects.tsx` | 天气与场地像素粒子层（晴/雨/沙暴/雪等） |
| `BattleCanvasVfx` | `apps/web/src/components/BattleCanvasVfx.tsx` | 240×140 整数像素 Canvas 2D 招式与登场特效层 |
| `battleStageThemes` | `apps/web/src/components/battleStageThemes.ts` | 场景生物群系背景与站台映射（`resolveBattleBiome`）及触觉反馈（`triggerHaptic`） |

### 2.3 原子视觉组件
| 组件 | 路径 | 职责 |
| :--- | :--- | :--- |
| `PokemonSprite` | `apps/web/src/components/PokemonSprite.tsx` | 统一宝可梦精灵渲染（支持 `sky-gen9` / `sky-gen9-back` / 闪光 / 像素锐化） |
| `TrainerAvatar` | `apps/web/src/components/TrainerAvatar.tsx` | 统一训练家/道馆主/角色卡立绘渲染，优先加载 `public/trainers/*.png` 原版透明底 GBA 本地像素图，全目录 0-404 且无调色板掩码异常 |
| `ItemSprite` | `apps/web/src/components/ItemSprite.tsx` | 统一道具与精灵球像素图标（须传入英文 ID 键名，避免传中文译名导致图源 404） |
| `PixelIcon` | `apps/web/src/components/PixelIcon.tsx` | 统一像素风功能图标（`swords`、`backpack`、`swap`、`run` 等） |
| `BattleIcons` | `apps/web/src/components/BattleIcons.tsx` | 宝可梦冠军风 Mega/Z/极巨/太晶机制徽章、异常状态与消耗品/单场道具矢量图标 |
| `TownBakeryPanel` / `TownGoldPanels` | `apps/web/src/components/TownBakeryPanel.tsx`<br>`apps/web/src/components/TownGoldPanels.tsx` | 城镇金币服务原位展开面板：集市个体培养（烘焙 IV / 薄荷 / 特性胶囊与膏药 / 方块搅拌）、广场招式道场与商店区出发携行补给 |
| `SafariZonePage` | `apps/web/src/pages/SafariZonePage.tsx` | 独立原野区俯视角 60fps 像素草坪直抛丢球舞台、底部内联球种金币商店与原野池 6V 名录弹窗 |
| `TypeBadge` / `SkyCategoryBadge` | `apps/web/src/components/TypeBadge.tsx` | 属性徽章（支持 `iconOnly`）与物理/特殊/变化分类徽章 |

### 2.4 通用业务弹窗 / 抽屉
| 组件 | 路径 | 职责 |
| :--- | :--- | :--- |
| `PartyPrepDrawer` | `apps/web/src/components/PartyPrepDrawer.tsx` | 统一局内整备面板（招式学习/回忆、携带物、回复药、详情进化与队伍同步） |
| `ReststopShopView` / `ReststopStallPanel` | `apps/web/src/components/ReststopShopView.tsx`<br>`apps/web/src/components/ReststopStallPanel.tsx` | 4 类休息站（商店/训练屋/培育屋/综合休整站）共享内联货架、招式指导、快递、电话与劲敌交互 |
| `InitialStarterModal` | `apps/web/src/components/InitialStarterModal.tsx` | 开局搭档与出发随机搭档三选一弹窗 |

---

## 3. 主题与语义 Token 规范（对标 `web-starpoint` 亮色立体体系）

所有页面、面板、卡片、按钮与胶囊**必须**优先使用 `apps/web/src/index.css` 定义的 `.wf-*` 基元类与双色语义 Token，默认启用清爽高对比**亮色模式（`light`）**并兼容深色切换（`dark` / `system`）：

- **结构基元类**：`.wf-shell`（斜纹应用壳层）、`.wf-panel`（亮白主面板）、`.wf-card` / `.wf-card-interactive`（嵌套浅灰卡片）、`.wf-banner`（渐变横幅）、`.wf-segment`（分段槽）、`.wf-pill`（胶囊读数）
- **3D 立体按钮类**：`.wf-btn` 配合 `.wf-btn-gold`（暖橙主操作 CTA）、`.wf-btn-cyan`（青绿核心操作/选中态）、`.wf-btn-emerald`（翠绿正向操作）、`.wf-btn-slate`（亮白次级操作）、`.wf-btn-danger`（玫红危险操作）
- **双色语义变量**：`var(--wf-bg-panel)`、`var(--wf-bg-card)`、`var(--wf-border-panel)`、`var(--wf-border-card)`、`var(--wf-ink)`、`var(--wf-ink-muted)` 以及兼容层 `var(--ui-*)`
- **保护类 `.theme-keep-dark` / `.wf-keep-white`**：用于像素战斗舞台（`TacticalStageFrame`）及高对比实心底色按钮/徽章，防止在亮色模式下文字色被降权覆盖。
- **主题控制**：统一通过 `apps/web/src/utils/theme.ts` 管理 `light`（默认） / `dark` / `system` 三态，配合 `index.html` 首屏防闪烁脚本。

---

## 4. 游戏化 UI 极简标准（去框化 · 去废话 · 图标优先）

这是一个游戏界面，不是文档页或后台表单。所有页面、弹窗、卡片与按钮均严格遵守以下准则：

1. **严禁重复叠加的框型（含图标内框）**：同一视觉层级最多使用 **1 层**带边框的卡片/面板容器，严禁「面板套卡片再套小框」的多重嵌套；**卡片或列表行内的图标、精灵图、道具图与训练家头像直接裸展示，严禁再额外包裹描边方框或圆角底框**；内部信息分组优先依靠留白、字重对比或细分割线。
2. **严禁不必要的副标题与多余文本描述**：
   - 严禁顶部出现「眉标胶囊 + 主标题」重复表达同一位置/功能；
   - 严禁在界面中写机制科普、抽取原因、底层规则解释或冗余状态说明；仅保留玩家当下做决策必需的信息。
3. **以图标 + 简短文字直接表达功能**：优先使用宝可梦像素图、道具像素图、属性图标与 2～4 字短标签或数字传达语义，减少大段中文句子与换行截断。
4. **标题与胶囊去重**：组合型标题严禁在分隔符前后重复表达同一概念；可通过上下文直接感知的修饰词必须省略。
5. **日志精简（只留核心事实）**：动作与拾取类日志仅保留「动作 + 核心对象/数值」，严禁追加不增加信息量的系统结果后缀。
6. **单行横排优先**：地图节点、网格小卡片、窄屏顶栏与列表主标签默认压缩为单行横排展示（`whitespace-nowrap` / 符号连接），禁止无必要地拆成上下两行或依赖省略号截断。

---

## 5. 开发与审查红线

1. **禁止重复造轮子**：新增任何路线、战斗或事件场景时，必须优先复用 `TacticalSceneShell`、`PartyMonCard`、`BagItemButton`、`PokemonSprite`、`ItemSprite`、`PixelIcon`、`TypeBadge`。
2. **严守 React Hooks 顺序**：所有 `useState` / `useMemo` / `useEffect` / `useCallback` 必须声明在组件顶部，**严禁**出现在 `if (...) return` 等提前返回分支之后。
3. **路线草丛交互约定**：
   - 路线顶部场景区严禁显示我方战斗背影图或血条；中央仅放置像素草丛交互按钮（或巡逻训练家遭遇卡）。
   - 单条路线未知野生宝可梦槽位上限为 **6 个**，以 3 列大卡片展示在下方固定操作区的「野生」页签中；发现后可直接点击卡片反复挑战。
4. **提交前必检清单**：
   - 执行全仓 7 工作区 `pnpm -r --workspace-concurrency=1 typecheck`、`pnpm --filter @rogue/web build` 与 `pnpm run test:all`，确保 0 类型错误、0 构建报错、全量测试通过。
   - 执行 `scripts/verify-assets-zero-404.mjs`，确保全部训练家、角色卡、建筑、属性、场地与道具图源 0 缺失、0 失效且无异常调色板掩码。
   - 在 `390×844` 手机视口下覆盖浅色与深色双主题按**全路由逐元素核查表**验证（外框层数 ≤ 1、卡片内图标无额外底框、无解释性副标题、紧凑节点文本单行横排、路线与战斗顶部场景区 0px 跳动、页签切换下方高度固定不变、控制台 0 报错、网络 0 失败请求、横向 0 溢出）。
