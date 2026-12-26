# 替补上场后再显示伤害

| 画面 | 旧版 6bea77b | 新版 |
| --- | --- | --- |
| 换人前 | [队伍](before-queue.png) | [队伍](after-queue.png) |
| 入场 | 原成员仍在受击 | [惊角鹿 148/148](after-entry.png) |
| 命中 | [卡比兽 −91](before-hit.png) | [惊角鹿 −4](after-hit.png) |
| 最终 | [惊角鹿 144/148](before-final.png) | [惊角鹿 144/148](after-final.png) |

[二倍](after-double.png) · [跳过](after-skip.png) · [三种速度数值](observations.json)

390 × 844 模拟触屏，临时访客的受控甜蜜树。让 235 点卡比兽换上 148 点惊角鹿，敌方等级 4 的地球上投命中，截图使用浏览器时钟分帧。旧版比较了两个不同的成员。新版三种速度都显示惊角鹿减少 4 点，停在 144/148。轨道保持 5 CSS 像素。

scripts/battle-playback.test.ts 另用真实会话验证双打两位同时换人、强制补位、吸血和反伤。这些专项断言属于本地自动检查，独立于上面的手机视口截图。
