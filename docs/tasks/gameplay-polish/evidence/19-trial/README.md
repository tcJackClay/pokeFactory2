# 19　进化前提醒满充的 450 上限

选满充进入整备，在「培养」看进化。力壮鸡进化到火焰鸡时，种族值合计从 405 到 530，按钮上直接提示超过 450。仍由玩家决定是否进化，提示不会自行进化、消耗道具或改写试炼记录。

[原版](before.png) · [有试炼时](after.png) · [自愿进化后](after-evolve.png) · [没有试炼时](after-standard.png)

390 × 844 受控访客局实测两种角色。可运行 `node --import tsx --test scripts/trial-evolution.test.ts` 复查升级、道具、候选分支、已超限与不适用条件。
