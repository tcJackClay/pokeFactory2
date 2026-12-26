# 本地复验记录

[返回修改图册](../index.html)　·　[逐项提交清单](../README.md)　·　[检查结果](checks.json)

版本范围为 `6bea77b` 至 `1e8d910`，本地分支 `codex/dev-5bb21ec`。每项截图记录当时的构建，下面单独标出在最后一版重新测过的内容。没有推送、部署或访问玩家账号。

## 最后版本可以直接看的三件事

| 场景 | 画面与数据 | 实际结果 |
| --- | --- | --- |
| 同一回合先回血，再受伤 | [用药前](hp-ready.png) · [回血](hp-heal.png) · [受击](hp-hit.png) · [结束](hp-end.png) · [168 帧读数](hp-replay.json) | 石居蟹 30 → 31 → 30，先有绿色 +1，后有红色 −1。双方主条 168 帧均为 5 CSS 像素。 |
| 替补上场并挨打 | [选人](switch-ready.png) · [进场](switch-entry.png) · [命中](switch-contact.png) · [最终](switch-end.png) · [199 帧读数](switch.json) | 闪光惊角鹿图片在点队伍前已加载，换人后首帧可见。数字从 148 逐点降至 144，实际损失为 4。 |
| 战斗结束与队伍成长 | [单场战果](post-battle.png) · [确认后](post-route.png) · [实际变化](battle-growth.json) | 获得 728 经验、70 元，经验从 1,000 增至 1,728，等级从 10 升到 12，资金从 1,100 变为 1,170。 |

第一项和第三项使用同一个临时访客的野生战。1 倍速连续两次缩入壳中，再用连斩、伤药，最后用击落打完。逐帧数据从点击伤药开始采集，包含动画结束后画面保持不变的时间。这里记录的是 Chrome 当次绘制结果，不代表手机帧率。跳过动画时只显示最终数值。

换人样本为受控甜蜜树战斗。50 级卡比兽 235/235，换上 50 级惊角鹿，4 级皮卡丘使用地球上投。图片请求时间见 `beforePartyClick`，动画帧以模拟触屏点击替补为起点。图片完成和宽度逐帧记录，显式解码另见[第 2 项](../evidence/02-images/README.md)。

## 正常开局的冒险记录

Chrome 159.0.8154.113，390 × 844 模拟触屏。各组从独立访客开始。通过游戏按钮、模拟触摸和拉弓操作游玩，结合脚本辅助选招和按画面信息指定策略。使用过正常速度、二倍和游戏内跳过动画。未指定种子、替换队伍数据、注入胜利或回档。为复测另开的进度副本不写回这些对局。

| 模式和证据 | 构建 | 到哪里、实际拿到什么 |
| --- | --- | --- |
| [普通单打 18 张](../index.html#visitor) · [记录](visitor/observations.json) | `9c001b0` | 第三关全队倒下。2 枚徽章、14 胜、3 次收服、425 分。资金 +4,100，建材 +2。回城和备战时均无进行中冒险，按下出发后只有一局。 |
| [深色普通、残酷单打 17 张](../index.html#brutal) · [记录](brutal/observations.json) | 前 9 张 `9c001b0`，后 8 张 `972cbd2` | 三馆后主动结束，16 胜、5 次收服、1,479 分。领取成就并升级对战学院。同一访客更新后开残酷单打，在劲敌白露处落败，7 胜、4 次收服、701 分。 |
| [冬夜收集 27 张](../index.html#winter) · [记录](winter/observations.json) | `972cbd2` | 走完三关 12 房，19 胜、5 次收服、6,464 分。结算 +9,800 元、15 建材。另领纪念后余额 15,800 元、23 建材，两次领取分开核对。 |
| [标准冒险 72 张](../index.html#standard) · [记录](standard/observations.json) | `930e620` | 简单单打打到第十关，败给第二位四天王。9 枚徽章、53 胜、9 次收服、3,697 分。资金 +13,300，建材 +9，[回城余额 14,300](standard/town-10.png)。[电脑搭档达到 24 级](standard/pc-10.png)，[下一局的备战显示 10 级](standard/prepare-10.png)。 |

### 值得复看的几个选择

- [训练屋](standard/gym-03-trainer.png)有 8,170 元。给电肚蛙买抛物面充电和浊流后还剩 [4,570 元](standard/gym-03-mud.png)，第三馆和第四馆分别用到了这两个招式。
- [租借战预告](standard/gym-07-wager.png)余额 9,290，输掉扣 3,716。[落败后](standard/gym-07-money.png)确实剩 5,574。第八关绕开会封掉商店的路线，打完据点只剩一名队员能战斗，随后[在商店买五块活力碎片](standard/shop-08.png)，[恢复全队](standard/gym-08-all.png)。
- [捕捉前](standard/contest-09.png)看不到评分明细，巨锻匠[夺冠得到 538 分](standard/contest-09-score.png)，[展开后](standard/contest-09-breakdown.png)才知道主题加了 65 分。
- [道馆实战](standard/gym-07-miss.png)出现对钢系使用剧毒，招式无效。当时玩家仍可换人。[第 16 项](../evidence/16-immunity/README.md)只在目标不能通过换人或变属性改变结果、也无附带收益时排除确定无效的出招。本局也看到天王[换上音波龙避开地震](standard/elite-09-immune.png)。

### 长局发现并另行复验的问题

冬夜活动遇到的地图消息遮挡、小图盖字分别见[第 28 项](../evidence/28-map-notice/README.md)和[第 29 项](../evidence/29-small-image/README.md)。标准长局中的成就挡住整备和大师球跨回合沿用旧确认，分别见[第 30 项](../evidence/30-achievement/README.md)、[第 31 项](../evidence/31-battle-ball/README.md)。用同一场战前进度的独立副本重放，在 320 × 568、390 × 844、430 × 932 深色三种视口对照。

## 本地测试

| 检查 | 结果 |
| --- | --- |
| 7 个工作包的类型检查、构建 | 通过。Vite 仍提示部分压缩后的 JS 文件大于 1,200 kB。 |
| 主测试与专项 | 主测试 433/433，分岔、结算、捕捉大赛、迁移和恢复专项 27/27。这些检查与全量测试有重合。 |
| 素材 | 训练家、本地图标、建筑、战斗背景及资源清单检查通过，另以本地 HTTP 读取 3 张训练家图片，与磁盘内容一致。 |
| 当前版本 Git 跟踪文件的隔离副本 | 比对脚本、前端源码、工作包及清单共 353 个文件，排除额外测试文件。完整测试 954/954，战斗审计 104/104。 |
| 原工作树直接运行全量测试 | 1,146/1,148。两份原有未跟踪脚本加载失败，执行器在进入战斗审计前退出。 |
| [劲敌复赛、后期换人](ai-check.png) | 8 对未揭示招式对照、20 次主动换人、20 次倒下补位。[原始结果](rematch.json)在 `1e8d910` 复跑一致。 |

原工作树的 `scripts/mobile/action-field-return3.test.mjs` 缺少同目录的 `action-field-return3.mjs`，`scripts/mobile/observation.test.mjs` 缺少 `longrun-individual.mjs`。保留原有文件和测试入口，没有删除或跳过这两份测试。隔离副本只覆盖 Git 跟踪的范围。

在新版工作树根目录，使用已安装的项目依赖逐项运行下列命令。仅复验 Git 提交时，可在一个干净的本地副本里以同一提交安装锁定依赖后运行全量测试。

```powershell
pnpm -r --workspace-concurrency=1 typecheck
pnpm -r --workspace-concurrency=1 build
pnpm test
node --import tsx --test scripts/adventure-path-preview.test.ts scripts/mobile/run-settlement-view.test.mjs scripts/contest-checkpoint.test.ts scripts/slim-cloud-and-migration.test.ts scripts/recovery-feedback.test.ts
pnpm run test:all
pnpm run audit:battle
node --import tsx docs/tasks/gameplay-polish/verification/rematch.mts
node --import tsx scripts/gameplay-route-study.ts
```

## 验证边界

四组正常开局没有覆盖标准十四关通关。三关冬夜通关、受控结算、AI 对照和一千个种子的地图分析各有独立用途。第 14 至 17 项和第 25 项提供数据记录图。没有据此改动难度、经验、奖励、地图规则或存档结构。

测试隔离了外部服务，普通精灵在部分画面为编号占位。换人素材来自本地节日外观。没有验证外部图源在弱网下的实际下载耗时、实体手机、真人盲测或生产部署。
