# 21　捕捉大赛判分后，可以查看赢在哪里

[原版结果](before.png) · [默认收起](after.png) · [展开评分](after-expanded.png) · [旧总分不符时](after-old-score.png)

受控比赛中，可可多拉拿到 358 分，夺冠线是 349。展开后可看到 HP 种族值 125 分、种族值合计 132 分、HP 个体值 36 分和钢系主题 65 分。没有钢系主题加分时只有 293 分。只有判完分的捕获结果能看到明细。历史总分与现有公式不符时仅保留原总分。

在 320 × 568 的深色界面可[展开](after-mobile.png)并[下滚至领奖区](after-mobile-scroll.png)。390 × 844 复核默认显示与收起。这里是单间大赛，整局的冒险结算仍然只有结果。可运行 `node --import tsx --test scripts/contest-breakdown.test.ts`。
