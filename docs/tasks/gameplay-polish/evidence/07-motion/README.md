# 战斗画面按实际结果演出

[旧喷射火焰](before-fire-hit.png) · [飞行](after-fire-windup.png) · [落点](after-fire-hit.png) · [减弱动态](after-reduced-hit.png)

[二连踢合计 2 次](after-twice-hit.png) · [蓄力回合](after-charge-hit.png) · [守住](after-guard-hit.png) · [免疫](after-immune-hit.png) · [吸取伤害](after-drain-hit.png) · [实际回复](after-drain-heal.png) · [逐帧数据](frames.json)

390 × 844 Chromium 模拟触屏。受控甜蜜树，浏览器时钟在各阶段暂停，正式战斗会话执行。与下一项九种招式在同一候选构建复验，通用绘制层另跑独立测试。

每次起手记录真实站位，普通招式在常速约 195 毫秒受击，约 375 毫秒收尾。被挡、闪避、无效分别显示，没有凭空添加成功伤害。二连踢命中 2 次，总计扣 52 点。吸取扣 19 后实际回 10。守住和免疫样本均未掉血。使用减弱动态时保留静态标记，取消大幅移动和闪光。没有改命中率与伤害。
