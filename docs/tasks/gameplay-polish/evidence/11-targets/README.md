# 双打提示跟随当前招式

[旧逆鳞](before-outrage.png) · [随机 1 只](after-outrage.png) · [岩崩](after-rock.png) · [地震](after-quake.png)

[旧版极巨攻击](before-max.png) · [神速](after-speed.png) · [极巨攻击](after-max.png) · [取消变身](after-unarm.png)

360 × 640 模拟触屏，本地生成道馆对手，临时指定了我方配招。逆鳞不再把两只敌人都标成目标。岩崩写「敌方全体」，地震有队友在场时写「会打到队友」。不同目标的克制倍率不同时，不用第一只对手代替全场。

神速显示先制 +2，切到极巨攻击后该标记消失，再取消变身可看到 +2 回来。scripts/battle-move-preview.test.ts 另验极巨防壁和 Z 招式。招式规则、实际出手顺序、随机目标和命中率均保持原状。
