# Emerald Rogue Web 长期玩法与目标 UI 对齐执行计划（v2.0 总纲）

> 本文档作为长期迭代（尤其是 `/goal` 自主深度推进模式）的**唯一总纲、结构级差距清单与进度账本**。
> 每完成一个子阶段，必须在对应条目勾选 `[x]`、通过全仓编译 + 全量资源 0-404 扫描 + 多阶段自动化测试 + `390×844` 移动端双主题实机审图，并执行一次干净的本地 Git 提交（不主动 `push`）。

---

## 一、不可违背的四大铁律（吸取前期遗漏教训升级版）

### 1. 仓库与只读边界
- **唯一可修改项目**：`D:\myw\emerald-rogue-web`（`packages/shared`、`packages/rogue-core`、`packages/battle-adapter`、`packages/assets`、`apps/server`、`apps/web`、`docs/`）。
- **只读玩法与素材真源（严禁修改）**：`D:\myw\pokeemerald-rogue_ToChinese`（原版 GBA《绿宝石肉鸽 2.0》C/Poryscript 源码与 `graphics/` 原版像素图）。**可只读拷贝/转码素材到 `D:\myw\emerald-rogue-web\apps\web\public\`，严禁修改原仓库任何文件。**
- **只读 UI 标杆（严禁修改）**：`D:\02\web-starpoint`（明亮实体风 9:16 移动端游戏 UI，`.wf-*` 视觉体系）。

### 2. 结构级玩法对齐铁律（杜绝“只对公式不对结构”）
- 任何玩法子系统验收前，必须先逐字段对照原版 C 结构体（尤其是 `include/rogue.h` 中的 `struct RogueRunData`、`struct RogueAdvPath`、`struct RogueHubMap`）及对应 `src/rogue_*.c` 源码行号，覆盖**跨关持久化状态、去重规则、解锁曲线与边界条件**，严禁只核对单场公式就宣称完成。

### 3. 全量资源 0-404 铁律（杜绝“靠图标兜底掩盖缺图”）
- **严禁将图片 404 / ORB 拦截归类为“已有兜底可忽略”**。
- 所有训练家立绘（228 名训练家 + 10 张角色卡）、宝可梦精灵图、道具/球种图标、城镇建筑图与属性图标，必须通过**全目录脚本遍历校验（0 缺失 / 0 失效 URL）**；凡原版仓库 `graphics/` 已有本地像素图（如 `graphics/trainers/front_pics/` 的 251 张原版训练家立绘），优先提取为透明底本地 PNG 托管至 `apps/web/public/`，彻底摆脱脆弱外链。

### 4. 原子级游戏化 UI 铁律（详见 `docs/UI_COMPONENT_STANDARD.md`）
- **容器层数 ≤ 1**：严禁面板套卡片再套小框，内部层级仅用留白、字重、色彩与细分割线区分。
- **图标严禁套框**：卡片、节点、列表行与弹窗内的宝可梦精灵图、道具图、属性图标、训练家头像及状态图标一律直接裸展示，严禁再包一层描边方框或圆角底框。
- **紧凑单行 & 比例舒展**：地图节点、网格卡片与条目主标签默认单行横排且不截断，节点比例协调不发扁。
- **零废话与零重复**：删除重复眉标+主标题、科普说明段落与系统废话；顶栏与页面不重复展示同一货币/状态；兼顾浅色（默认）与深色双主题高对比度。
- **术语铁律**：局外/入口携带伙伴统一称**「搭档 / 搭档宝可梦 / 同行搭档」**；仅战斗 1 号位与 Boss 侦察首位称**「首发」**；严禁出现「盲盒」「随机搭档包」。

---

## 二、已完成基线（Phase 0 ～ Phase 5 + 阶段增补，已验收）

- [x] **Phase 0（基础框架与核心 P0）**：`web-starpoint` 亮色立体框架与 6 键底部导航；出发后一次性随机搭档 3 选 1 精灵球；四大天王等级上限 `88/91/94/97`、软等级上限与追赶经验 + 34% 超限、战后消耗品返还、中途团灭城镇结算；5 层 3 轨道 `AdventurePathMap`（已调优至 `88×72px`、`ROW_H=108`、裸图标与单行文本）。
- [x] **Phase 1（全站首轮 UI 清洗）**：全站 6 大页面与核心弹窗去叠框、去废话、移除卡片内图标方框，补齐深色模式对比度与顶栏 `已建X/8` 精确统计。
- [x] **Phase 2（战斗与捕获生态）**：捕获倍率阶梯 `8×/4×/3×/2×/1×` + 重复衰减 + 保底 `25`；Wild Chain 连锁闪光；战后 25 性格自动分配 EV；训练家固定 IV / 队伍规模 / 性格 / 双打携带物曲线。
- [x] **Phase 3（路线与休息站）**：路线巡逻训练家与劲敌独立等级公式；休息站 4 分型阶段解锁货架；修复双重折扣与战斗 HUD 道具英文 ID；培育屋电话仅限召唤原野区已收录搭档。
- [x] **Phase 4（全部 9 类特殊房间）**：`LAB` / `SIGN` / `DARK_DEAL` / `SHRINE` / `TEAM_HIDEOUT` / `HONEY_TREE` / `CATCHING_CONTEST` / `GAMESHOW` / `BATTLE_SIM` 玩法与无叠框明亮 UI 统一；补全全世代 1,025 个基础物种中文译名。
- [x] **Phase 5（城镇、成就与终局基础）**：17 项城镇升级全量局内生效（含闪光研究 2× 与实验室领养 31V 保底）；任务触发器（`EXIT_ENCOUNTER` / `MISC_UPDATE` / `HasBuiltAllAreas` / `SpeciesMasteryComplete`）与名人堂进化链全家族大师继承；`curse_release_fainted` 强制放生与胜利圈循环。
- [x] **Phase 5+（训练家核心增补）**：开局预排 14 关 `bossTrainerIds`（8 道馆馆主与专精属性零重复）；整局固定成长进化劲敌 + Stage 13 终战；90+ 馆主/天王/冠军标志性王牌 + `gRogueTypeWeatherTable` 开场天气/场地；路线训练家职业属性绑定。

---

## 三、下一阶段完整攻坚路线图（Phase 6 ～ Phase 8，待执行）

### Phase 6：全量素材本地化与 0-404 资源清零（最高优先级）
> 目标：彻底终结外链训练家/图鉴图 404 与 ORB 拦截，实现全站实机浏览器 **0 失败网络请求**。

- [x] **6.1 全部 228 名训练家 + 10 张角色卡本地原版像素立绘提取与精确映射**
  - 对照 `D:\myw\pokeemerald-rogue_ToChinese\src\data\trainer_graphics\front_pic_tables.h` 与 `graphics\trainers\front_pics\**`（251 张原版 GBA PNG），编写可复用提取脚本：将首像素调色板背景色转为透明通道（RGBA 透明 PNG），输出至 `apps/web/public/trainers/`。
  - 在 `packages/assets` 建立全量 `TRAINER_LOCAL_SPRITE_MAP`（按 `trainer.id` / `gfxSuffix` / `trainerClass` 精确映射，覆盖全部 149 Boss、22 劲敌、32 路线训练家、25 反派成员及 10 张角色卡含 `nemona`）。
  - 更新 `resolveTrainerSpriteSlug` 与 `getTrainerSpriteUrl` 优先返回 `/trainers/<file>.png`，彻底消灭 `arlie.png`、`shine.png`、`nob.png`、`nemona.png` 等外链 404。
  - 编写全量校验脚本：断言 228 名训练家 + 10 张角色卡 **100% 命中本地存在且非空的透明 PNG**。

- [x] **6.2 宝可梦图鉴 / 形态图 / 道具图全目录 0-404 净化**
  - 核查 `PokedexSpritePage` 与 `spriteResolver.ts` 中触发 `La-Base-de-Sky` / `pokemonshowdown` `404` / `ERR_BLOCKED_BY_ORB` 的所有形态 URL（Alola / Gmax / Pikachu Cap / Totem 等），修正形态 slug 映射或切换为 100% 可用的稳定图源/本地兜底策略，确保翻阅图鉴各世代与搜索筛选时 **0 failed requests**。
  - 全量校验所有 `HELD_ITEMS_CATALOG`、`POKEBALLS`、`HEAL_ITEMS`、树果与招式机的 `ItemSprite` 路径 100% 可加载。

- [x] **6.3 城镇建筑、战斗背景、场地钉子与属性图标完整性核验**
  - 编写统一静态资源完整性测试脚本，扫描 `apps/web/public/**` 与代码中全部引用路径，确保零死链、零大小写不匹配、零缺失回退。

---

### Phase 7：`struct RogueRunData` 结构级原版玩法全量补完
> 对照 `include/rogue.h:243-290`、`src/rogue_trainers.c`、`src/rogue_controller.c`、`src/rogue_adventurepaths.c` 逐字段消除与原版的剩余差距：

- [x] **7.1 劲敌遭遇日程（`rivalEncounterDifficulties[4]`）与异色劲敌（`rivalHasShiny`）**（`rogue_trainers.c:1155-1193`）
  - 在 `createRunTrainerPlan` 中按原版生成 4 个劲敌重逢阶段日程（第 1 道馆前后、中期 1～2 次、第 8 道馆前后）与 `rivalHasShiny` 标记，取代目前按奇偶深度硬刷守门劲敌的简化逻辑；
  - 劲敌遭遇时展示连贯台词/进度感，队伍平滑扩编进化并在 Stage 13 终战完整延续。

- [x] **7.2 传说宝可梦预排去重（`legendarySpecies`）与路线游走传说（`roamer`）**（`include/rogue.h:214, 250`）
  - 开局预排单局传说遭遇物种列表，确保同一局内多次进 `LEGENDARY` 房绝不重复遇到同一只神兽；
  - 接入原版路线游走传说（Roamer）概率奇遇与跨路线追踪状态（逃跑后保留残血与异常状态，可在后续路线再次遭遇）。

- [x] **7.3 甜蜜树多属性方块位掩码（`honeyTreePokeblockTypeFlags`）与路线多属性生态（`wildTypeTable[3]`）**（`include/rogue.h:266, 332`）
  - 升级 `honeyTreeBaitType` 为 `honeyTreeBaitTypes: string[]`（支持涂抹多种属性方块叠加吸引，UI 以紧凑属性图标列展示）；
  - 路线生态支持原版 1～3 属性组合池（主属性 + 伴生生态属性），提高野生分布丰富度与原版一致性。

- [x] **7.4 局内进化道具系统（`activeEvoItemFlags`）、战史快照（`partySnapshots`）与固定反派首领（`teamBossTrainerNum`）**（`include/rogue.h:246, 259, 269`）
  - 休息站商店 / 路线掉落 / 整备面板支持**进化石与特殊进化触发**（火/水/雷/叶/月/日/暗/光/觉醒之石、亲密度/通信进化），不再让非等级进化宝可梦卡死在初阶；
  - 每击败 1 位道馆主/天王/冠军记录 `partySnapshots`（供胜利结算与名人堂展示成长历程）；
  - 开局锁定整局 `teamBossTrainerNum`，并在据点连携终战固定登场。

- [x] **7.5 对手智能换人 AI（`Rogue_ShouldTrainerSmartSwitch`）与道馆专属球种 / 稀有货架**（`rogue_trainers.c:454-511, 544-590`、`include/rogue.h:285`）
  - 升级 `packages/battle-adapter/src/ai.ts` 接入原版难度分阶换人策略（`EASY` 仅冠军换人、`AVERAGE` 中后期关键战换人、`HARD/BRUTAL` 主动联防换人）；
  - 接入原版馆主属性专属精灵球显示（`Rogue_GetTrainerPokeballId`）与高阶休息站稀有货架（进化石 / 高级携带物 / 稀有球种）。

---

### Phase 8：全路由双主题视觉精修与多阶段端到端终验
> 严禁只测第 1 关；必须覆盖全流程、全弹窗、双主题与 0-404 零瑕疵终验。

- [x] **8.1 全页面 + 全弹窗原子级 UI 逐帧复查**
  - 覆盖 6 大主标签页 + 全部弹窗/抽屉（`PartyPrepDrawer`、`ReststopServicesModal`、`InitialStarterModal`、`HubUpgradeDrawer`、`BattleArena` 招式详情与战后结算、`Boss` 备战厅、全部 9 类特殊房间）；
  - 逐帧按核查表确认：外框层数 ≤ 1、图标 100% 裸显、紧凑文本单行无截断、节点比例舒展、浅色与深色双主题均无白底白字/刺眼色块。

- [x] **8.2 战斗视听反馈对齐**
  - 验证道馆开场天气/场地（晴/雨/沙暴/冰雹/青草/电气/精神/薄雾）在 `BattleStageEffects` 像素粒子层与 `天气场地` 页签同步生效；
  - 复核路线探索 → 战斗 `TacticalStageFrame` 高度精确一致（`0px` 跳动）、4 页签切换下方高度固定不变、单打与双打战斗均流畅无卡死。

- [x] **8.3 多阶段全量自动化与实机终验**
  - 编写并运行统一回归测试套件（覆盖 Phase 2–7 全部玩法 + 全量 228 训练家 & 图鉴 & 道具资源 0-404 校验 + Stage 0 → Stage 13 → Victory Lap 完整通关）；
  - 在 `390×844` 移动端视口（端口 `15173`）完成浅色与深色双主题全路由实机验证，确认 **0 控制台报错、0 网络请求失败、0 破图、0 横向溢出**。

---

### Phase 9：系统性多智能体审核全面整改（玩法/后端安全/新手体验/UI 精修）

- [x] **9.1 P0 玩法、战斗、成就与汉化字典修复**
  - 修复 `evo_stone_universal` 进化石键名不一致（`fire-stone` → `evo-stone`）；进化保留原特性槽位（隐藏特性不再重置）；修复 AI 强化推队误换人与变化技评分逻辑；
  - 修复双打野生仅剩 1 只活体时的捕获判定、战中升级同步实时 `maxhp/hp`、双打无全队经验时双出战位共享经验、`executeEnemyFreeTurn` 扣减 PP 与濒死换人请求、`curse_release_fainted` 交由服务端统一退还携带物并记入阵亡名单；
  - 实现每局 `failedQuestIds` 失败守卫状态机、修复连续 `BREAK` 守卫漏判、进化链 `getSpeciesLineageIds` 判定、接入 9 地区风格与 18 单属性大师成就；修复 `zh_dict.json` 19 项物种误译/缺失及 `quests.json` 同名成就区分。

- [x] **9.2 后端安全加固与 SQLite 原子事务**
  - 启用 `busy_timeout = 5000` / `synchronous = NORMAL`、新增 `profile_tokens` 令牌表与 `saveRunAndProfile` 原子事务、优雅停机 `wal_checkpoint(TRUNCATE)`、新游客 `bestPartySpeciesIds` 置空；
  - 校验 `complete-node` 节点可达性与 `moneyDelta` 边界、禁止未获胜推进 Boss、修复 `gauntlet` Stage 1+ 等级上限回退与 Victory Lap 2 层地图保持、消除捕捉大赛双倍发钱与 Victory Lap 刷榜、封禁 `/api/battles/report` 刷钱、校验 `claim-starter` 仅允许初阶非神兽。

- [x] **9.3 默认 `冒险` 首屏、新手体验重构与全路由 UX 精修**
  - 默认首屏切换为 `冒险`（导航栏 1 号位），自动初始化游客档案并透明附带 `X-Profile-Token`；移除强制「随机搭档」拦截弹窗、重复领养入口与城镇重复分段条；顶栏冒险态切换局内 `₽` 与球数，未切回冒险时显示进行中绿点；设置面板新增「新建档案」；
  - 修复战斗道具校验后扣减与 4 招式统一交互、路线 `[🔒 守门战]` 二次确认、整备抽屉 IV 标签与多分支进化不截断、休息站电话搜索与索引重置、据点补给动态文案、电脑空态引导与术语统一、图鉴世代筛选自动换行、移除未使用的 `zpix.ttf`（4.68 MB）与 `zustand`。

---

## 四、新版 `/goal` 模式完整执行 Prompt（防遗漏 · 结构级 + 全资源 0-404）

直接复制以下内容即可启动新一轮 `/goal` 自主深度推进：

```text
/goal 持续执行《Emerald Rogue Web 长期玩法与目标 UI 对齐执行计划（v2.0 总纲）》（D:\myw\emerald-rogue-web\docs\LONG_TERM_ALIGNMENT_PLAN.md），从第一个未勾选的 Phase 6.1 开始按序推进至 Phase 8.3 全部完成并通过终验。

【工作边界】
1. 仅修改 D:\myw\emerald-rogue-web；严禁修改只读参考仓库 D:\myw\pokeemerald-rogue_ToChinese（GBA 玩法与像素素材真源）和 D:\02\web-starpoint（目标 UI 标杆）。可只读读取/转码原版仓库的像素素材输出到 D:\myw\emerald-rogue-web\apps\web\public\。
2. 开始前先阅读 D:\myw\emerald-rogue-web\docs\LONG_TERM_ALIGNMENT_PLAN.md 与 D:\myw\emerald-rogue-web\docs\UI_COMPONENT_STANDARD.md，严格按阶段顺序勾选推进，不得跳过任何子项。

【四大硬性验收铁律（吸取前期盲区，零妥协）】
1. 结构级玩法对齐：每个玩法子项动工前，必须先对照 D:\myw\pokeemerald-rogue_ToChinese 的 include/rogue.h（struct RogueRunData 等）与对应 src/rogue_*.c 源码行号，覆盖跨关持久化状态、去重、进化、日程与边界条件，绝不只对单场公式。
2. 全量资源 0-404 铁律：严禁以「有图标降级兜底」或「外链 CDN 偶发失败」为由放过任何 404/ORB 报错！必须优先从原版 graphics/trainers/front_pics/ 提取透明底本地 PNG，通过脚本遍历校验全部 228 名训练家、10 张角色卡、图鉴物种与道具图 100% 可加载，实机浏览器 0 failed requests。
3. 原子级游戏化 UI 铁律：容器层数 ≤ 1（禁面板套卡片再套小框）；卡片/节点/列表内所有图标与头像一律裸展示（禁图标内框）；地图节点与紧凑卡片文本默认单行不截断、比例舒展不发扁；零废话、零重复眉标/货币；局外统一称「搭档」，仅战斗 1 号位与 Boss 侦察首位称「首发」，严禁「盲盒」「随机搭档包」；浅色（默认）与深色双主题均保持高对比度。
4. 多阶段深度实机验收：绝不只测第 1 关！自动化脚本必须覆盖 Stage 0 → Stage 13 → Victory Lap 与全量资源表校验；浏览器实机必须在 390×844 视口（前端端口 15173）逐帧用 read_file 审图，覆盖浅色与深色模式、6 大主标签页、关键弹窗与真实对战。

【每完成一个子阶段的强制闭环】
1. 源码对照 → 代码实现（或素材提取脚本落盘）。
2. 全仓 5 工作区（shared / rogue-core / battle-adapter / server / web）tsc --noEmit + vite build 0 报错。
3. 运行本阶段专项自动化测试 + 全量资源 0-404 校验脚本 + 历史回归测试，全部通过。
4. 在 390×844 移动端浏览器实机操作并 read_file 审图，核验 0 控制台报错、0 失败请求、0 破图、0 叠框/图标框、0 截断与对比度问题。
5. 勾选 docs/LONG_TERM_ALIGNMENT_PLAN.md 对应项，同步维护 docs/UI_COMPONENT_STANDARD.md（文档内不写具体文案示例），在 D:\myw\emerald-rogue-web 执行一次干净的本地 git commit（不 push）。

【全自主推进规则】
全程不要暂停询问用户或等待确认：玩法与数值取舍一律以 D:\myw\pokeemerald-rogue_ToChinese 原版源码为准，视觉与交互取舍一律以 D:\02\web-starpoint 及上述四大铁律为准。持续自主推进，直到 Phase 6 ～ Phase 8 全部勾选完成、工作区干净并通过全量终验。
```
