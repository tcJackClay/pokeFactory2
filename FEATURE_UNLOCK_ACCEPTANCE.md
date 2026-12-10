# PokeFactory 全功能解锁时机审计与验收文档

> **验收日期**：2026-12-10  
> **代码分支**：`autobattle`  
> **审计方式**：逐模块核对源码实际解锁谓词 + 跨阶段自动化状态机验证（[verify_unlock_timings.mjs](file:///C:/Users/DJED/.gemini/antigravity/brain/14ab0f27-07d1-41e4-bee5-f6919cc04b91/scratch/verify_unlock_timings.mjs)）

---

## 一、全生命周期解锁节奏总览

```mermaid
flowchart LR
  S0["Stage 0 · 关都开局 (Ch.0)"] --> S1["Stage 1 · 关都中盘 (Ch.5 火箭队基地)"]
  S1 --> S2["Stage 2 · 关都联盟通关 (Ch.13)"]
  S2 --> S3["Stage 3 · 进军城都 (Ch.14 · 需150见闻)"]
  S3 --> S4["Stage 4 · 进军丰缘 (Ch.31)"]
  S4 --> S5["Stage 5 · 进军神奥 (Ch.48)"]
  S5 --> S6["Stage 6 · 进军合众 (Ch.66)"]
  S6 --> S7["Stage 7 · 进军卡洛斯 (Ch.84)"]
```

---

## 二、全功能解锁时机逐项验收表（代码实测版）

### 阶段 0：关都开局（Ch.0 ~ Ch.4）

| 功能模块 | 实际代码解锁条件 | 源码位置 | 锁定态表现 / 备注 | 验收结论 |
| :--- | :--- | :--- | :--- | :---: |
| **六大地区火箭队三人初始小队** | 开局直发 Lv.5 三人组（关都：喵喵/阿柏蛇/瓦斯弹）；进军各新地区前哨站直发对应平衡三人组 | [app.5d38d857f1.js](file:///d:/myw/pokecatch-online/bundle/app.5d38d857f1.js) | 无锁，开局即用 | ✅ 通过 |
| **4 技能自由配置 & 战术自动战斗 AI** | 开局常开（按等级自然解锁原有升级技能表） | [move-loadout.js](file:///d:/myw/pokecatch-online/bundle/move-loadout.js) / [battle-ai.js](file:///d:/myw/pokecatch-online/bundle/battle-ai.js) | 随时在详情卡配置 4 招 | ✅ 通过 |
| **性格系统（薄荷解锁制）** | 宝可梦出生默认无性格修正；获得任意薄荷即可在详情卡喂食解锁（常规来源为 Ch.5 黑市兑换） | [natures-mints.js](file:///d:/myw/pokecatch-online/bundle/natures-mints.js) | 详情卡展示「无性格 · 喂食薄荷解锁」 | ✅ 通过 |
| **统一地区天气 ↔ 战斗天气联动** | 开局常开（随当前路线自然天气与战斗天气技双向联动，持续 5 分钟全图同步） | [app.5d38d857f1.js](file:///d:/myw/pokecatch-online/bundle/app.5d38d857f1.js) | 无锁 | ✅ 通过 |
| **商店（Boutique）** | 开局常开；高阶精灵球 / 经验糖果 / 进化石按当前地区徽章数与地区进度逐级上架（`shopBadges` / `shopUnlocked`） | [app.5d38d857f1.js](file:///d:/myw/pokecatch-online/bundle/app.5d38d857f1.js) | **严禁出售努力值道具与清零树果** | ✅ 通过 |
| **培育屋（Pension）** | 击败华蓝道馆获得 **蓝色徽章 (`Cascade`，Ch.1 通关)** 或 `S.adv.unlocked >= 2` 解锁 | [app.5d38d857f1.js](file:///d:/myw/pokecatch-online/bundle/app.5d38d857f1.js) | 获得蓝色徽章前侧边栏锁定并提示 | ✅ 已加锁验收 |
| **游戏城（Casino）** | 击败枯叶道馆获得 **橙色徽章 (`Foudre`，Ch.2 通关，抵达 Ch.3 玉虹市火箭队游戏城)** 解锁老虎机（`Me = !1`，按地区徽章 `after` 校验）；**推币机（Pachinko）** 需通关关都联盟（`Game.regionDone("kanto")`）解锁 | [app.5d38d857f1.js](file:///d:/myw/pokecatch-online/bundle/app.5d38d857f1.js) | 未获对应徽章前侧边栏锁定；推币机在关都通关前提示锁定 | ✅ 已加锁验收 |
| **本地账号（用户名+密码+恢复码）** | 标题页 / 设置页常开 | [local-auth.js](file:///d:/myw/pokecatch-online/bundle/local-auth.js) | 独立顶层浮层，不排队阻塞 | ✅ 通过 |

---

### 阶段 1：关都中盘（Ch.5 火箭队基地 · 西尔佛观测镜）

| 功能模块 | 实际代码解锁条件 | 源码位置 | 锁定态表现 / 备注 | 验收结论 |
| :--- | :--- | :--- | :--- | :---: |
| **火箭队内部补给黑市 & 荣誉币** | `S.mktFound \|\| S.adv.gifts['silph-scope'] \|\| S.adv.unlocked >= 5` | [rocket-market.js](file:///d:/myw/pokecatch-online/bundle/rocket-market.js) | Ch.5 前侧边栏显示 `???` 锁定提示；Ch.5 后解锁全部 7 个页签及顶部荣誉币栏 | ✅ 通过 |
| **全服火箭队「基因工程」个体值 (IV)** | `IV_EV.isIvUnlocked()` = `ROCKET_MARKET.isUnlocked()`（与 Ch.5 黑市同步） | [iv-ev.js](file:///d:/myw/pokecatch-online/bundle/iv-ev.js) / [gene-lab.mjs](file:///d:/myw/pokecatch-online/server/gene-lab.mjs) | Ch.5 前不掉落基因样本、详情卡隐藏基因卡片；Ch.5 后开放 18 属性基因掉落、全服提交突破、荣誉币增量同步 | ✅ 通过 |
| **传说 / 幻兽 3 属性基因倾向奖励** | `IV_EV.isIvUnlocked()` 生效后，击败任意 54 只传说/幻兽（单机/共斗/活动）必掉其专属 3 属性基因 | [iv-ev.js](file:///d:/myw/pokecatch-online/bundle/iv-ev.js) / [coop-raid.mjs](file:///d:/myw/pokecatch-online/server/coop-raid.mjs) | 54 只全覆盖，每只精准 3 种不同属性 | ✅ 通过 |

---

### 阶段 2：关都联盟通关（Ch.13 石英高原冠军击败）

| 功能模块 | 实际代码解锁条件 | 源码位置 | 锁定态表现 / 备注 | 验收结论 |
| :--- | :--- | :--- | :--- | :---: |
| **活动菜单「🏟 每日满编道馆挑战 (6v6)」** | `DAILY_GYM.isUnlocked()` = 任意地区 `Game.regionCleared(reg)` 为真（按已通关地区逐区扩容） | [daily-gym.js](file:///d:/myw/pokecatch-online/bundle/daily-gym.js) | 通关任意地区前在「活动」菜单锁定；通关关都后立即开放关都每日 2 场 6v6 轮换（角标提示剩余场次） | ✅ 通过 |
| **努力值系统 (EV 127/63 制) & 高难营养剂掉落** | `IV_EV.isEvUnlocked()` = `HELD_ITEMS.isUnlocked() \|\| Game.regionCleared('kanto') \|\| STORY.regionUnlocked('johto', S.adv)` | [iv-ev.js](file:///d:/myw/pokecatch-online/bundle/iv-ev.js) | 关都通关前详情卡提示锁定且高难战不掉落营养剂；通关关都后立即随每日道馆/高难战开放收集与分配，**商店/黑市严格禁购** | ✅ 通过 |
| **活动团战（Event / Raids）& 推币机** | `a.Raids.unlocked()`（关都联盟冠军徽章 `Maître`） | [app.5d38d857f1.js](file:///d:/myw/pokecatch-online/bundle/app.5d38d857f1.js) | 关都通关前「活动 → Event」锁定 | ✅ 通过 |
| **神兽单机试炼 → GBF 联机共斗 & 总部 Lv.100 租赁** | **三级递进强门控（前后端双重校验）**：<br>1. **总入口解锁**：必须先在本机单机试炼中解锁并击败 **超梦 (`#150`)**（`raidUnlocks['150']`），侧边栏「联合共斗」才正式解锁；<br>2. **单机试炼双锁**：每只神兽均需先通过对应本机单机试炼（且试炼禁带租赁神兽）；<br>3. **顺延主动自发门槛**：**超梦 (`#150`) 共斗** 必须先 **主动自发开房并击败全部三圣鸟共斗**（急冻鸟 `#144` + 闪电鸟 `#145` + 火焰鸟 `#146`，**救援参与不计入 `hostClears`**！）；**梦幻 (`#151`) 共斗** 需先主动自发击败超梦共斗 | [coop-raid.js](file:///d:/myw/pokecatch-online/bundle/coop-raid.js) / [coop-raid.mjs](file:///d:/myw/pokecatch-online/server/coop-raid.mjs) / [rocket-market.js](file:///d:/myw/pokecatch-online/bundle/rocket-market.js) | 未击败单机超梦前侧边栏锁定；未主动自发击败三圣鸟前超梦开房/救援/黑市信标全部锁定并展示三圣鸟主动通关进度 | ✅ 已加锁验收 |

---

### 阶段 3：进军城都（Gen II · Ch.14）

| 功能模块 | 实际代码解锁条件 | 源码位置 | 锁定态表现 / 备注 | 验收结论 |
| :--- | :--- | :--- | :--- | :---: |
| **城都地区解锁门控** | `Game.regionCleared('kanto')` **且** 关都见闻图鉴 `#001~#150` 达到 **`150 / 150`**（只需见过，无需捕捉） | [app.5d38d857f1.js](file:///d:/myw/pokecatch-online/bundle/app.5d38d857f1.js) / [rocket-market.js](file:///d:/myw/pokecatch-online/bundle/rocket-market.js) | 未满 150 时地区卡片锁定并显示精确进度与黑市未见清单 | ✅ 通过 |
| **宝可梦携带道具系统（5 地区阶梯装备池）** | `HELD_ITEMS.isUnlocked()` = `regionUnlocked('johto')`（城都初始时代 → 丰缘/神奥/合众/卡洛斯逐区解锁装备池） | [held-items.js](file:///d:/myw/pokecatch-online/bundle/held-items.js) | 进军城都前详情卡不显示装备槽、黑市「战术装备」全锁；支持消耗品自动续装与租赁神兽到期返还装备 | ✅ 通过 |
| **跨区 `aside` 火箭队总部资产保留** | `Go()` 跨区暂存旧区普通金币/球/队时，自动保留总部资产（荣誉币/基因样本/努力值营养剂/清零树果/薄荷/特性胶囊与膏药）且从 `stash` 剔除防复领 | [app.5d38d857f1.js](file:///d:/myw/pokecatch-online/bundle/app.5d38d857f1.js) | **本次审计新发现并已修复！** | ✅ 已修复 |

---

### 阶段 4 ~ 7：丰缘 → 神奥 → 合众 → 卡洛斯

| 阶段 | 功能模块 | 实际代码解锁条件 | 源码位置 | 验收结论 |
| :--- | :--- | :--- | :--- | :---: |
| **Stage 4 · 丰缘 (Ch.31)** | **宝可梦常规特性 + 特性胶囊** | `ABILITIES.isUnlocked()` = `regionUnlocked('hoenn')` | [abilities.js](file:///d:/myw/pokecatch-online/bundle/abilities.js) | ✅ 通过 |
| **Stage 4 · 丰缘通关** | **对战塔 / 对战工厂（Battle Tower）** | 通关丰缘联盟后在活动面板开启 | [app.5d38d857f1.js](file:///d:/myw/pokecatch-online/bundle/app.5d38d857f1.js) | ✅ 通过 |
| **Stage 5 · 神奥 (Ch.48)** | **天气岩石（神奥装备池）** | `HELD_ITEMS.regionUnlocked('sinnoh')`（全图天气延长至 8 分钟） | [held-items.js](file:///d:/myw/pokecatch-online/bundle/held-items.js) | ✅ 通过 |
| **Stage 5 · 神奥第 2 徽章** | **地下通道（Underground）** | `Underground.unlocked()` = 持有神奥「森林徽章 (`Forêt`)」（注：升阶加战力功能已按设计移除） | [app.5d38d857f1.js](file:///d:/myw/pokecatch-online/bundle/app.5d38d857f1.js) | ✅ 通过 |
| **Stage 6 · 合众 (Ch.66)** | **隐藏特性（梦特）+ 特性膏药 + 5% 梦境波动** | `ABILITIES.isHiddenUnlocked()` = `regionUnlocked('unova')` | [abilities.js](file:///d:/myw/pokecatch-online/bundle/abilities.js) | ✅ 通过 |
| **Stage 7 · 卡洛斯 (Ch.84)** | **Mega 石特殊携带道具 + 超频能量 + 仅道馆开关** | `MEGA_GEAR.isUnlocked()` = `HELD_ITEMS.regionUnlocked('kalos')`（严格卡洛斯解锁） | [mega-gear.js](file:///d:/myw/pokecatch-online/bundle/mega-gear.js) | ✅ 已修复 |

---

## 三、本次审计发现并当场修复的 3 处真实漏洞

> [!IMPORTANT]
> 本次全量代码扫描共拦截并修复 **3 处严重 / 高危解锁时序缺陷**，均已写入回归测试锁定：

1. **修复 `MEGA_GEAR.isUnlocked()` 在关都 Ch.0 提前解锁（严重）**
   - **原缺陷**：[mega-gear.js](file:///d:/myw/pokecatch-online/bundle/mega-gear.js) 此前优先判断 `ctx.Mega?.open?.()`，但原版 `a.Mega.open()` 仅判断“卡洛斯版本是否上线（`!P.wip`）”，在关都第 1 关就返回 `true`，导致 Mega 能量条与道具槽提前解锁。
   - **修复方案**：移除对 `Mega.open()` 的无条件信任，严格改为 `!!HELD_ITEMS.regionUnlocked('kalos')`（仅进军卡洛斯后解锁）。
2. **修复 `HELD_ITEMS.regionUnlocked()` 与 `ABILITIES.regionUnlocked()` 漏传 `S.adv` 且未兼容 `S.travel` / `S.link`（严重）**
   - **原缺陷**：此前调用 `ctx.STORY.regionUnlocked(regionKey)` 时漏传第二个参数 `S.adv` 导致该分支恒为 `false`，且未读取跨区记录 `S.travel.to` / `S.link.to`。
   - **修复方案**：统一补齐 `STORY.regionUnlocked(regionKey, S.adv)` 并兼容 `S.travel.to` 与 `S.link.to/from`（[held-items.js](file:///d:/myw/pokecatch-online/bundle/held-items.js)、[abilities.js](file:///d:/myw/pokecatch-online/bundle/abilities.js)）。
3. **修复跨区 `aside` 远征时火箭队总部资产被封存进旧区 `stash`（高危）**
   - **原缺陷**：从关都进军城都（或城都→丰缘等）触发 `Go()` 时，原版 `aside` 机制会把全部 `S.items` 封存进 `S.link.stash.items`，导致玩家在关都积攒的 **火箭队荣誉币、18 属性基因样本、6 种努力值营养剂、清零树果、性格薄荷、特性胶囊/膏药** 在刚踏入新区时“消失”，直到通关新区才还回来。
   - **修复方案**：在 [app.5d38d857f1.js](file:///d:/myw/pokecatch-online/bundle/app.5d38d857f1.js) 的 `Go()` 中自动将上述火箭队总部账号资产保留至新区 `S.items`，同时从 `S.link.stash.items` 剔除，确保跨区丝滑衔接且回归合并绝不双倍复制。

---

## 四、自动化验收结论

- **新增全阶段解锁矩阵测试**：[verify_unlock_timings.mjs](file:///C:/Users/DJED/.gemini/antigravity/brain/14ab0f27-07d1-41e4-bee5-f6919cc04b91/scratch/verify_unlock_timings.mjs)（覆盖 Stage 0 → Stage 6 共 8 项严苛断言，验证每个功能不会提前泄露也不会卡死漏开）。
- **全项目回归套件**：全部 **20 个自动化测试套件 100% 通过**，零回归。
