# 绿宝石肉鸽 Web（Emerald Rogue Web）后续开发计划（Roadmap）

基于前期已完成的 **Phase 1（对战沙盒与精灵图管线）**、**Phase 2（DAG 冒险主循环）**、**Phase 3（护符诅咒与人物角色卡）** 与 **Phase 4（主题战役、排行榜与云存档）**，结合与原版 `pokeemerald-rogue_ToChinese (pr-2 v2.2.1)` 的源码对比审计，制定 **Phase 5 ~ Phase 8** 后续迭代路线图。

---

## 阶段演进总览

```mermaid
flowchart LR
    P5["Phase 5: 核心闭环修复与队伍交互 (P0)"] --> P6["Phase 6: 全图鉴动态遭遇与真实配招引擎 (P1)"]
    P6 --> P7["Phase 7: 细分商店、携带物与特色房间扩充 (P2)"]
    P7 --> P8["Phase 8: 高阶成就引擎、实验室设置与工程化 (P3)"]
```

| 阶段 | 优先级 | 核心目标 | 状态 / 预期还原度 |
| :--- | :---: | :--- | :---: |
| **Phase 5** | **P0（立即）** | 修复收服不入队、休息站进化回退、孤狼诅咒失效与出发台截断等闭环 Bug；支持满编换宠与多分支进化 | ✅ **已完成** |
| **Phase 6** | **P1（核心）** | 淘汰硬编码 12 只刷怪池，打通 37 图鉴变体、全物种动态遭遇、真实升级技能表与 228 馆主专精组队 | ✅ **已完成（还原度 ~78%）** |
| **Phase 7** | **P2（深化）** | 落地携带道具系统、招式机商店、休息站 4 子类与问答/模拟战/捕虫赛等 5 类未激活房间 | ✅ **已完成（还原度 ~88%）** |
| **Phase 8** | **P3（完善）** | 补齐复杂成就触发状态机、博士规则实验室开关（Config Lab）、SQLite 持久化与自动化测试 | ✅ **已完成（v2.0 完整体）** |

---

## Phase 5：核心闭环缺陷修复与队伍交互完善（✅ 已完成）

> **目标**：消除代码审计发现的所有状态同步漏洞，完善队伍满编管理、多分支进化与出发台原野区选宠体验。

### 5.1 收服入队与队伍容量上限闭环
* **涉及文件**：`packages/rogue-core/src/charms.ts`、`apps/web/src/components/BattleArena.tsx`、`apps/web/src/pages/AdventureMapPage.tsx`、`apps/server/src/index.ts`
* **开发内容**：
  1. 在野生单打成功收服（`outcome === 'CAUGHT'`）结算时，统一调用 `getMaxPartySize(run.activeCurses)` 判断当前队伍上限（普通 6 只，开启 `curse_party_limit` 孤狼诅咒时锁定 4 只）。
  2. 未满编时自动将 `caughtMon` 加入 `run.party`；已满编时在战后结算面板弹出**「替换一名现有队友 / 仅送往野生原野区」**交互卡片。
  3. 同步修正 `AdventureMapPage.tsx` 中野外实验室（`LAB`）领养宝可梦及双打起手人数校验，严格遵守 `getMaxPartySize`。

### 5.2 休息站进化服务端持久化与多分支进化支持
* **涉及文件**：`packages/battle-adapter/src/experience.ts`、`packages/shared/src/battle.ts`、`apps/server/src/index.ts`、`apps/web/src/pages/AdventureMapPage.tsx`
* **开发内容**：
  1. 新增后端接口 `POST /api/runs/:profileId/evolve`（入参 `{ monUid: string, targetSpeciesId?: string }`），在服务端直接执行进化并写入 `ProfileStore`，彻底解决进化后购买商店道具导致进化状态被旧快照覆盖回退的 Bug。
  2. 扩展 `RogueMonInstance` 与 `applyExpGain`：将单一 `pendingEvoSpeciesId` 升级为支持多分支进化的 `pendingEvoSpeciesIds: string[]`（兼容伊布 8 分支、奇鲁莉安→沙奈朵/艾路雷朵、飞天螳螂等）。
  3. 完善特殊进化折算规则：对原版依赖进化石、亲密度或通信连接绳（`evoType: 'trade' | 'useItem' | 'levelFriendship'`）的宝可梦，设定合理的等级阈值（如二段 Lv.24 / 三段 Lv.36）开放战后/休息站进化。

### 5.3 出发台野生原野区（Safari）选宠器升级
* **涉及文件**：`apps/web/src/pages/AdventureMapPage.tsx`、`apps/server/src/index.ts`
* **开发内容**：
  1. 移除 `starterPool.slice(0, 9)` 硬截断，改为带中文搜索、属性筛选与可折叠抽屉的原野区选宠面板。
  2. 兑现 `quests.json` 中成就奖励包含的特殊宝可梦（如闪光食梦梦等 `rewards[].species`），领取成就时自动解锁至玩家原野区并支持闪光初始形态标记。

### 验收标准
* 冒险模式收服第 2~6 只宝可梦后下一场战斗可直接派上场；开启孤狼诅咒时队伍严格限制最多 4 只；休息站先点击进化再点击免费治疗/买球不会回退物种。

---

## Phase 6：全图鉴动态遭遇引擎、真实技能池与馆主专精阵容（✅ 已完成）

> **目标**：彻底释放 `@pkmn/dex` 与 `packages/assets` 已提取静态数据的潜力，告别 12 只固定刷怪池与属性兜底固定配招，还原肉鸽每局截然不同的生态体验。

### 6.1 37 种图鉴变体接入与动态野生遭遇生成器
* **涉及文件**：`packages/shared/src/run.ts`、`packages/rogue-core/src/encounters.ts`（新增）、`apps/server/src/index.ts`、`apps/web/src/pages/AdventureMapPage.tsx`
* **开发内容**：
  1. 在 `StartRunRequest`、`RunState` 与出发台配置面板新增 **「图鉴范围（`pokedexVariant`）」** 选择器，支持切换丰缘、关都、城都、神奥、合众、卡洛斯、阿罗拉、伽勒尔、帕底亚及 Gen 1~9 全国图鉴。
  2. 在 `@rogue/core` 实现确定性种子驱动的 ` EncounterGenerator`：
     * 按当前 `stage`（0..13）与节点难度（`CALM` / `AVERAGE` / `TOUGH`）动态划分允许刷出的宝可梦种族值（BST）区间与进化阶段（如道馆 1~2 刷一段未进化宝可梦，道馆 3~5 刷二段/单段，道馆 6+ 刷最终进化型）。
     * 区分 `WILD_DEN`（高种族值准神/稀有怪 + 高个体值保底）与 `LEGENDARY`（前期刷三鸟/三圣兽等次级传说，后期刷封面一级神）。

### 6.2 物种真实升级技能池（Learnset）与升级学招
* **涉及文件**：`scripts/extract-rogue-data.mjs`（或引入 `@pkmn/dex` 扩展技能表）、`packages/battle-adapter/src/monFactory.ts`、`packages/battle-adapter/src/experience.ts`
* **开发内容**：
  1. 从原仓库 `src/data/pokemon/level_up_learnsets/` 提取（或通过 Showdown Learnsets 映射）全物种升级技能表至 `packages/assets/data/learnsets.json`。
  2. 重构 `pickDefaultMovesForSpecies(speciesId, level)`：按宝可梦实际等级截取最近学会的本系输出招式 + 变化/补盲招式，并从物种全部合法特性（`0` / `1` / `H` 梦特）中随机抽取特性。
  3. 升级或进化解锁新招式且技能栏已满 4 个时，记录 `pendingLearnMoves`，允许在战后或队伍整备页选择替换旧技能或放弃学习。

### 6.3 228 名训练家阶段匹配与专精属性组队
* **涉及文件**：`packages/rogue-core/src/trainerBuilder.ts`（新增）、`apps/server/src/index.ts`、`apps/web/src/components/BattleArena.tsx`
* **开发内容**：
  1. 利用 `trainers.json` 中的 `classFlags`（`BOSS_GYM_1`..`BOSS_GYM_8`、`BOSS_ELITE_1`..`BOSS_ELITE_4`、`BOSS_CHAMP`）与 `typeAssignment`（`ROCK`、`WATER`、`DRAGON` 等），按当前 `run.stage` 精准抽取对应职级的馆主/天王/冠军。
  2. 按馆主的 `typeAssignment` 与 `region` 构造属性专精队伍（例如岩石系馆主生成 80% 岩石系 + 20% 联防/天气手，最后一只王牌 Ace 拥有更高个体值与等级 `+1~2`）。
  3. 每局开局随机选定一支敌对反派组织（火箭队/水舰队/熔岩队/银河队/等离子队/闪焰队），使 `TEAM_HIDEOUT` 节点匹配对应反派小兵与首领（`CLASS_TEAM` / `CLASS_TEAM_BOSS`），并在对战舞台顶部展示训练家像素立绘。

### 验收标准
* 连续开启 5 局不同图鉴变体的冒险，野生遭遇、反派组织、8 位馆主属性阵容与宝可梦配招均符合宝可梦原作设定且不重复。

---

## Phase 7：细分商店体系、携带道具与特色房间扩充（✅ 已完成）

> **目标**：升级 Gen 9 对战规则，补齐肉鸽局内构筑最核心的「携带道具 + 招式机 + 特色事件房间」。

### 7.1 升级 Gen 9 对战规则与携带道具（Held Items）系统
* **涉及文件**：`packages/battle-adapter/src/RogueBattleSession.ts`、`packages/rogue-core/src/items.ts`（新增）、`apps/web/src/pages/AdventureMapPage.tsx`
* **开发内容**：
  1. 将 `RogueBattleSession` 默认 `formatId` 升级为 `gen9customgame` / `gen9doublescustomgame`，完整支持第 9 世代全物种、特性与招式交互，并在中文战报解析器中补充道具触发提示（`|-item|`、`|-enditem|`，如剩饭回血、气势披带锁血、生命宝珠反伤、文柚果回复）。
  2. 新增局内队伍整备抽屉（在 DAG 地图页随时可打开）：查看队伍 6 只宝可梦详情、调整首发顺位（Lead）、穿戴/交换背包中的携带道具、使用场外伤药。

### 7.2 休息站 4 子类（`SHOP` / `BATTLE` / `DAYCARE` / `FULL`）差异化
* **涉及文件**：`packages/rogue-core/src/shop.ts`、`apps/server/src/index.ts`
* **开发内容**：
  1. **球具与综合补给店**：扩充先机球（`quick-ball`）、黑暗球、计时球、活力碎片（`revive`）、PP 多项小补剂（`ether`）。
  2. **战术携带物商店**：每次进店随机刷新 4~5 件战术携带物（剩饭、讲究三件套、生命宝珠、气势披带、突击背心、厚底靴、驱劲能量、树果等）。
  3. **招式学习器商店（TMs）**：随机刷出 4 张通用强力招式机（地震、十万伏特、冰冻光束、暗影球、守住、剑舞、急速折返等），购买后可直接给兼容队友学习。
  4. **培育屋（`DAYCARE`）**：支持消耗少量金币为指定队友提升个体值（IV 特训）、修改性格薄荷或直接连升至当前 `levelCap`。

### 7.3 激活剩余 5 类特色地图节点
* **涉及文件**：`packages/rogue-core/src/index.ts`、`packages/rogue-core/src/shop.ts`、`apps/server/src/index.ts`、`apps/web/src/pages/AdventureMapPage.tsx`
* **开发内容**：
  1. 将 `HONEY_TREE`、`CATCHING_CONTEST`、`BATTLE_SIM`、`GAMESHOW`、`SIGN` 按合理概率权重加入 `INTERMEDIATE_ROOMS`（第 1~2 层随机池）。
  2. 为各节点定制专属玩法：
     * `CATCHING_CONTEST`（捕捉大赛）：临时提供原野球进行高稀有度宝可梦捕捉挑战，成功额外奖励建材与稀有携带物；
     * `BATTLE_SIM`（对战模拟室）：玩家暂时使用系统随机生成的满配 3v3 队伍与模拟训练家对战，零战损风险赢取高额金币与随机携带物；
     * `GAMESHOW`（趣味问答台）：随机抽取 3 道基于图鉴属性/种族值/招式威力的宝可梦趣味选择题，答对赢取大师球或稀有护符；
     * `HONEY_TREE` & `SIGN`：稀有高个体野生遭遇与随机劲敌（`CLASS_RIVAL`）伏击战（击败劲敌必掉护符或稀有道具）。

---

## Phase 8：高阶成就引擎、实验室设置与生产工程化（✅ 已完成）

> **目标**：对齐原版终盘挑战深度，夯实服务端并发存储与自动化回归测试能力。

### 8.1 高阶成就触发器状态机补完
* **涉及文件**：`packages/rogue-core/src/quests.ts`、`apps/web/src/pages/AchievementsPage.tsx`
* **开发内容**：
  1. 扩展 `RunStats` 记录本局击败的反派首领、使用的队伍属性集合与地区集合。
  2. 在 `matchesQuestTrigger` 中补齐 `CurrentlyInRoomType`、`CurrentEvilTeamIs`、单属性大师挑战（`type_master.json`，如全队纯水系通关）、地区世代挑战（`region_style.json`）及宝可梦精通勋章墙展示。

### 8.2 实验室自定义规则开关（Config Lab）与更多护符/诅咒
* **涉及文件**：`packages/rogue-core/src/charms.ts`、`packages/shared/src/run.ts`、`apps/web/src/pages/AdventureMapPage.tsx`
* **开发内容**：
  1. 出发台新增折叠式 **「博士规则实验室（Config Lab）」**，支持自定义学习装置开关（`expAll`）、是否允许越过等级上限（`overLevel`）、敌方换人提示模式（`Switch / Set`）与训练家世代过滤。
  2. 补充原版特色护符/诅咒（要害护符、畏缩护符、结实护符、不变之石诅咒、物种唯一条款诅咒等）。

### 8.3 数据库升级与自动化测试覆盖
* **涉及文件**：`apps/server/src/store.ts`、`vitest.config.ts`（新增）
* **开发内容**：
  1. 将 `ProfileStore` 底层从全量同步写 JSON 文件迁移至 **SQLite**（`node:sqlite` 或 `better-sqlite3`），保留 JSON 导入/导出兼容，提升多玩家在线时的读写安全性与排行榜分页查询性能。
  2. 引入 `Vitest` 单元测试套件，覆盖：
     * `@rogue/core`：种子 DAG 连通性不变量、商店折扣/通胀计算、成就解锁判定、战役计分公式；
     * `@rogue/battle-adapter`：单双打回合推进、HP/PP 跨战继承、禁药/放生诅咒、捕获率边界与多分支进化；
     * `@rogue/server`：从 `/runs/start` → `/enter-node` → `/complete-node` 通关 14 阶段全流程集成测试。
