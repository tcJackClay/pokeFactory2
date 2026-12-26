# 22　投球显示最终采用的评级

- [旧版大师球](before-master.png) 显示 Excellent 和普通倍率，[现在](after-master.png) 直接显示「大师球 · 必定收服」。
- [原野命中时](after-grass-contact.png) 先给命中反馈，[判定后](after-grass-settled.png) 为 Nice ×1。[大赛命中时](after-contest-contact.png) 到 [曲线球 Great ×1.375](after-contest-settled.png) 为同一次投掷。
- [旧版原野](before-curve.png) 与 [新版原野](after-curve.png) 是两个独立动作，目标位置、时机与评级不同，只比较文字表现。没有通过改变成功率来提升评级。
- 390 × 844 Chrome 模拟触屏。运行 `node --import tsx --test scripts/throw-rating.test.ts` 还可复查 Excellent 受限后按 Great 结算、曲线加成及缺失评级不猜倍率。投球返回的倍率仅供当次显示，不新增存档字段。
