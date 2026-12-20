import assert from 'node:assert/strict';
import { appliedReply, responseFor } from './observation.mjs';
import { exploreBush, observe, visibleMoves } from './baseline.mjs';
import { tag } from './harness.mjs';
import { captureTrace, confirmPool, launchedTrace } from './longrun-individual.mjs';

// All game actions are touchscreen taps. Only replies to those actions are read.
const button = (p, name) => p.getByRole('button', { name, exact: typeof name === 'string' });
const enabled = loc => loc.and(loc.page().locator(':enabled'));
const frame = p => p.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
const moves = p => p.locator('section button[aria-pressed]').filter({ hasText: /\d+\/\d+/ });
// Shared with the baseline. Keep long-run policy, items and move scoring here.
const readMoves = cards => visibleMoves(cards.page());
const living = r => r.party.filter(m => m.currentHp > 0);
const balls = r => Object.values(r.bag.balls).reduce((x, y) => x + y, 0);
const finish = p => button(p, /^(继续前进|结算冒险|仅送往原野区|替换 .+→)/);
const member = p => p.locator('button.wf-card.wf-card-interactive');
const summary = r => ({
  stage: r.stage, status: r.status, badges: r.badges, rooms: r.stats.roomsCleared,
  money: r.money, balls: balls(r), revives: reviveCount(r), hyperPotions:r.bag.heals['hyper-potion'], cap:r.levelCap, caught: r.stats.monsCaught, won: r.stats.battlesWon, fainted: r.stats.faintedCount,
  team: r.party.map(m => [m.speciesId, m.level, m.currentHp, m.maxHp]),
});
export const profile = p => ({
  money: p.money, buildingSupplies: p.buildingSupplies, maxBadges: p.maxBadgesReached,
  wins: p.totalBattlesWon, hallOfFame: p.hallOfFameCount, safariWild: p.safariWildPool.length,
  safari: p.safariMons.length, quests: p.completedQuests.length, claimed: p.claimedQuests.length,
  safariWildLegends: p.safariWildPool.filter(x=>x.isLegendary).length,
  ownedLegends: p.safariMons.filter(x=>x.isLegendary).length,
  cleared: p.clearedDifficulties,
  districts:p.townDistricts, upgrades:p.hubUpgrades, permanent:{
    revives:p.hubBag?.heals?.revive ?? 0, hyperPotions:p.hubBag?.heals?.['hyper-potion'] ?? 0,
    balls:p.hubBag?.balls?.['poke-ball'] ?? 0, shellbell:p.hubBag?.heldItems?.shellbell ?? 0,
    attack:p.hubBag?.heals?.['x-attack'] ?? 0, special:p.hubBag?.heals?.['x-sp-atk'] ?? 0,
  },
});
export function begin(s, data, launchRequest) {
  const { run: r } = data;
  const tracked = s.result.attempts?.at(-1)?.cavern?.individual;
  if (tracked) {
    launchedTrace(tracked,launchRequest,data.profile,r.party[0]);
    if (!tracked.verified) s.result.individualReviewRequired = true;
  }
  const record = {
    at: s.at(), run: tag(r.id), seed: tag(String(r.seed)), initialStarter: r.initialStarterSpeciesId, difficulty: r.difficulty, format: r.battleFormat, releaseOnFaint: r.configLab.releaseOnFaint,
    start: summary(r), before: profile(data.profile), overLevel:r.configLab.overLevel,
    flask:r.healingFlaskEnabled, bagWipe:r.configLab.bagWipe, nodes: [], battles: [], ledger: [],
  };
  assert(r.difficulty === 'EASY' && r.battleFormat === 'SINGLES' && !record.releaseOnFaint && data.profile.isGuest);
  (s.result.attempts ??= []).push(record);
  return { s, r, record, next: data.selectableNodeIds, p: data.profile, movesChecked: new Map(), stats: new Map() };
}
function update(t, data, action) {
  const { run: r = data.updatedRun, profile: p, selectableNodeIds } = data;
  if (r) {
    assert(tag(r.id) === t.record.run && tag(r.profileId) === t.s.result.guest);
    t.record.ledger.push({ at: t.s.at(), action, node: t.entry?.node, stage: t.r.stage,
      delta: r.money - t.r.money, money: r.money, balls: balls(r) });
    t.r = r;
  }
  if (p) {
    assert(tag(p.id) === t.s.result.guest);
    t.p = p;
  }
  if (selectableNodeIds) t.next = selectableNodeIds;
  if (data.settlement) t.settlement = data.settlement;
  return data;
}
async function submit(t, target, label, pattern) {
  const { page, tap } = t.s;
  const loc = typeof target === 'string' || target instanceof RegExp ? button(page, target) : target;
  const data = await observe(page, pattern, () => tap(loc, label));
  update(t, data, label);
  await frame(page);
  return data;
}
async function syncLevel(t) {
  const sync = enabled(button(t.s.page, /^同步Lv/));
  if (await sync.isVisible()) {
    await submit(t, sync, 'sync-level', 'runs/sync-level');
    const dismiss = button(t.s.page,'关闭提示').first();
    // This notice may expire on its own, including during a second identical sync.
    if (await dismiss.isVisible()) {
      const started = t.s.at();
      try {
        await dismiss.tap({timeout:400});
        t.s.result.steps.push({at:started,action:'dismiss-sync-notice',duration:t.s.at()-started});
      } catch (e) {
        if (e.name !== 'TimeoutError') throw e;
        t.record.expiredNotices = (t.record.expiredNotices ?? 0) + 1;
      }
    }
  }
}
async function evolve(t) {
  const { page, tap } = t.s;
  const evo = button(page, /^(手动)?进化(\s*\(|\s+\d)/);
  if (!await evo.isVisible()) return;
  await tap(evo, 'evolution');
  const close = button(page, '关闭').last();
  await close.waitFor();
  for (let i = 0; i < 14; i++) {
    const free = enabled(button(page, /免费进化/)).first();
    if (!await free.isVisible()) break;
    await submit(t, free, 'free-evolution', 'runs/evolve');
  }
  await tap(close, 'close-evolution');
  await close.waitFor({ state: 'hidden' });
}
const risky = /^(自爆|大爆炸|薄雾炸裂|玉石俱碎|迎头一击|抛下狠话|临别礼物|最终一击|舍身冲撞|同命|濒死挣扎|真气拳|梦吃|击掌奇袭|珍藏|钢铁滚轮|自然之怒|食梦|扑击|喷火|大愤慨|闪焰冲锋|飞膝踢|跳踢|双刃头锤|疯狂伏特|打嗝|背水一战|突袭|起草|贝壳夹击)/;
const worth = m => (m.basePower || 0) * ((m.accuracy || 100) / 100) *
  (/^(explosion|selfdestruct|mistyexplosion|finalgambit|fakeout|firstimpression|dreameater|lastresort|belch|focuspunch|suckerpunch|steelroller)$/.test(m.id) ? 0 : 1);
const strength = m => m.bst + Math.max(0, ...m.moves.map(worth)) * 1.8 + 150 * m.currentHp / m.maxHp;
const pendingKey = m => m.speciesId + ':' + (m.pendingLearnMoves ?? []).join(',');
async function learn(t) {
  const { page, tap } = t.s;
  const todo = t.r.party.map((m, i) => m.currentHp && (m.pendingLearnMoves?.length || m.level>=22) &&
    t.movesChecked.get(m.uid) !== pendingKey(m) ? i : -1).filter(i => i >= 0);
  if (!todo.length) return;
  await tap(button(page, '整备'), 'prepare');
  const close = button(page, '关闭').last();
  await close.waitFor();
  const party = button(page.getByRole('dialog').last(), /^#\d+/);
  await party.nth(t.r.party.length - 1).waitFor();
  for (const index of todo) {
    let mon = t.r.party[index];
    assert.equal(await party.count(), t.r.party.length, 'Party tabs missing');
    await tap(party.nth(index), 'check-moves');
    await frame(page);
    const dialog = page.getByRole('dialog').last();
    const key = mon.uid + ':' + mon.speciesId;
    if (!t.stats.has(key)) {
      await tap(dialog.getByText(/^培养!?$/), 'inspect-stats');
      const values = await dialog.locator('span').filter({hasText:/^(攻击|特攻|速度)[+-]?$/}).evaluateAll(xs=>xs.map(x=>Number(x.nextElementSibling?.textContent)));
      if (values.length===3 && values.every(x=>x>0)) {
        const [atk,spa,spe] = values;
        t.stats.set(key,{ Physical: 2*atk/(atk+spa), Special:2*spa/(atk+spa), speed:spe/mon.level });
      }
      await tap(dialog.getByText('配招',{exact:true}), 'moves-tab');
    }
    const stat = t.stats.get(key);
    // Free recall also contains moves which were available before a wild catch.
    await tap(button(dialog,'回忆'),'free-recall');
    const candidates = button(dialog, /[物特]\d+\s*·\s*PP/);
    for (let i = 0; i < 4; i++) {
      const options = await candidates.evaluateAll(xs=>xs.map((el,index)=>({
        index, name:el.innerText.trim().split(/\s+/)[0],
        type:el.querySelector('span[title]')?.title,
        category:/物\d+/.test(el.innerText)?'Physical':'Special',
        power:Number(el.innerText.match(/[物特](\d+)/)?.[1]) || 0,
      })));
      // Keep one strong attack per type where possible. Do not consume a TM or TR.
      const current = mon.moves.map((m,j)=>({
        index:j, type:m.type, power:worth(m) * (mon.types.includes(m.type) ? 1.3 : 1) * (stat?.[m.category] ?? 1),
      }));
      const slots = current.length < 4 ? [{index:current.length,power:0}] : current;
      const value = xs => Object.values(Object.groupBy(xs,x=>x.type)).reduce((sum,group)=>{
        const powers = group.map(x=>x.power).sort((a,b)=>b-a);
        return sum + powers[0] + powers.slice(1).reduce((a,b)=>a+.28*b,0);
      },0);
      const combos = [];
      for (const m of options.filter(x=>x.power && !risky.test(x.name))) {
        const type = names[m.type];
        const delay = /^(潜灵奇袭|飞翔|挖洞|阳光烈焰|潜水|破坏光线|终极冲击|日光束|冰冻伏特|冰冻冲击|火箭头锤)/.test(m.name);
        const power = m.power * (mon.types.includes(type) ? 1.3 : 1) * (delay ? .7 : 1) * (stat?.[m.category] ?? 1);
        for (const slot of slots) {
          const score = value([...current.filter(x=>x.index!==slot.index), { type,power }]);
          if (score > value(current) + 5) combos.push({ ...m, slot:slot.index, score });
        }
      }
      const best = combos.sort((a,b)=>b.score-a.score)[0];
      if (!best) break;
      if (mon.moves.length >= 4) {
        const slot = button(dialog, '遗忘').nth(best.slot).locator('../..').locator('div').first();
        await tap(slot, 'select-move-slot');
      }
      await tap(candidates.nth(best.index), 'preview-new-move');
      await submit(t, /^(替「|学习$|填入空槽)/, 'learn-move', ['runs/relearn-move','runs/learn-move']);
      mon = t.r.party[index];
    }
    t.movesChecked.set(mon.uid, pendingKey(mon));
  }
  await tap(close, 'close-prepare');
  await close.waitFor({ state: 'hidden' });
}

// The type badges are visible in the boss preview and on the battle HUD.
// Use the ordinary single-battle type chart to pick a lead and a replacement.
const names = {一般:'Normal',火:'Fire',水:'Water',草:'Grass',电:'Electric',冰:'Ice',格斗:'Fighting',毒:'Poison',
  地面:'Ground',飞行:'Flying',超能:'Psychic',岩石:'Rock',虫:'Bug',幽灵:'Ghost',钢:'Steel',恶:'Dark',妖精:'Fairy',龙:'Dragon'};
const chart = {
  Normal:['','Rock Steel','Ghost'], Fire:['Grass Ice Bug Steel','Fire Water Rock Dragon'],
  Water:['Fire Ground Rock','Water Grass Dragon'], Electric:['Water Flying','Electric Grass Dragon','Ground'],
  Grass:['Water Ground Rock','Fire Grass Poison Flying Bug Dragon Steel'], Ice:['Grass Ground Flying Dragon','Fire Water Ice Steel'],
  Fighting:['Normal Ice Rock Dark Steel','Poison Flying Psychic Bug Fairy','Ghost'], Poison:['Grass Fairy','Poison Ground Rock Ghost','Steel'],
  Ground:['Fire Electric Poison Rock Steel','Grass Bug','Flying'], Flying:['Grass Fighting Bug','Electric Rock Steel'],
  Psychic:['Fighting Poison','Psychic Steel','Dark'], Bug:['Grass Psychic Dark','Fire Fighting Poison Flying Ghost Steel Fairy'],
  Rock:['Fire Ice Flying Bug','Fighting Ground Steel'], Ghost:['Psychic Ghost','Dark','Normal'],
  Dragon:['Dragon','Steel','Fairy'], Dark:['Psychic Ghost','Fighting Dark Fairy'],
  Steel:['Ice Rock Fairy','Fire Water Electric Steel'], Fairy:['Fighting Dragon Dark','Fire Poison Steel'],
};
function multiplier(type, defenders) {
  const [strong='', weak='', immune=''] = chart[type] ?? [];
  return defenders.reduce((n, d) => n * (immune.split(' ').includes(d) ? 0 : strong.split(' ').includes(d) ? 2 :
    weak.split(' ').includes(d) ? .5 : 1), 1);
}
async function shownTypes(page, max=2) {
  const labels = await page.locator('main span[title].pixelated').evaluateAll(xs=>xs
    .filter(x=>!x.closest('button') && x.getBoundingClientRect().width>0).map(x=>x.title));
  return labels.map(x=>names[x]).filter(Boolean).slice(0,max);
}
function versus(t,m, opponents) {
  const stat = t.stats.get(m.uid + ':' + m.speciesId);
  const resists = opponents.length ? Math.max(...opponents.map(type=>multiplier(type,m.types))) : 1;
  const damage = Math.max(0, ...m.moves.map(x=>worth(x) * (stat?.[x.category] ?? 1) * (m.types.includes(x.type) ? 1.5 : 1) * multiplier(x.type,opponents)));
  const momentum = m.ability?.toLowerCase().replaceAll(' ','')==='soulheart' && m.moves.some(x=>x.category==='Special' && worth(x)>=60) ? 160 : 0;
  return momentum + m.bst + (stat?.speed ?? 1.8)*90 + 2.8 * Math.min(damage,240) - 140 * Math.min(3,resists) + 140 * m.currentHp/m.maxHp;
}
async function switchMon(t) {
  const { page, tap } = t.s;
  const cards = member(page);
  await enabled(cards).first().waitFor();
  const options = await cards.evaluateAll(xs=>xs.flatMap((x, i)=>x.disabled ? [] : [{
    i, dex:Number(x.innerText.match(/#(\d+)/)?.[1]),
    max:Number(x.innerText.match(/\d+\/(\d+)/)?.[1]),
    level:Number(x.innerText.match(/Lv\.(\d+)/)?.[1]),
  }]));
  const foe = await shownTypes(page);
  const rank = option=>{
    const same = t.r.party.filter(m=>m.level===option.level && m.maxHp===option.max);
    const mon = same.find(m=>m.dexNum===option.dex) ?? same[0] ?? t.r.party[option.i];
    return versus(t,mon,foe);
  };
  const n = options.sort((a,b)=>rank(b)-rank(a))[0].i;
  await tap(cards.nth(n), 'send-out');
  await frame(page);
  return { foe, index:n, choices:options.length };
}
async function battleMedicine(t, medicine) {
  const { page,tap } = t.s;
  await tap(button(page,'道具'),'open-medicine');
  const tab = button(page,/恢复药\s*\(/);
  await tab.waitFor();
  const item = enabled(button(page,medicine)).first();
  if (!await item.isVisible()) await tap(tab,'healing-pocket');
  if (!await item.isVisible()) {
    await tap(button(page,'招式'),'back-to-moves');
    return false;
  }
  await tap(item,'battle-medicine');
  await frame(page);
  return true;
}
async function throwBall(t,kind) {
  const { page, tap } = t.s;
  await tap(button(page, '道具'), 'bag');
  const master = kind==='legendary' && t.r.bag.balls['master-ball']>0;
  const ball = master ? enabled(button(page,/大师球 必中/)) :
    enabled(button(page, /球\s*(\d+(\.\d+)?×|水虫3×|水3\.5×|低级\+|已收3×|满血|传说\+)/)).first();
  const tab = button(page, /精灵球\s*\(/);
  await tab.waitFor();
  if (!await ball.isVisible()) await tap(tab, 'ball-tab');
  if (!await ball.isVisible()) {
    await tap(button(page, '招式'), 'attack-tab');
    return false;
  }
  await tap(ball, 'throw-ball');
  if (master) await tap(button(page,/再点确认投大师球/),'confirm-master-ball');
  await frame(page);
  return true;
}
// Record only visible combat text and outcome counters, never the profile or raw save.
async function battleUI(page, at, command) {
  const ui = await page.evaluate(() => {
    const panel = document.querySelector('[aria-label="战报"]');
    const bounds = panel?.getBoundingClientRect();
    const logs = [...(panel?.children ?? [])].filter(el=>{
      const box=el.getBoundingClientRect();
      return box.bottom>bounds.top && box.top<bounds.bottom && el.innerText?.trim();
    }).map(el=>el.innerText.trim().replace(/[a-f0-9-]{18,}/gi,'…').slice(0,120));
    const left = document.querySelector('[aria-label^="敌方剩余"]')?.getAttribute('aria-label');
    const match = left?.match(/(\d+)\/(\d+)/);
    const lines = document.body.innerText.split('\n');
    const hpBars = [...document.querySelectorAll('main span')].filter(x=>x.innerText?.trim()==='HP')
      .map(el=>el.nextElementSibling)
      .filter(el=>el?.lastElementChild && el.getBoundingClientRect().width>0)
      .map(el=>Math.round(100*el.lastElementChild.getBoundingClientRect().width/el.getBoundingClientRect().width));
    return {
      hpBars, remaining:left??null, enemyCount:match ? Number(match[1]) : null,
      turn:lines.find(x=>/^第\s*\d+\s*回合/.test(x)) ?? null,
      hp:lines.find(x=>/^\d+\/\d+$/.test(x)) ?? null, logs,
    };
  });
  return { at:at(), command, ...ui };
}
function outcomeRequest(req) {
  const p = req.postDataJSON();
  assert(['WIN','LOSE','CAUGHT','FLED'].includes(p?.outcome) && Array.isArray(p.party));
  return {
    outcome:p.outcome, fainted:p.faintedInBattle, hp:p.party.map(x=>x.currentHp),
    enemyHp:p.roamerRemainingHp, moneyDelta:p.moneyDelta,
  };
}
// Inspect only the redacted traces collected from normal UI actions. A mutual knockout
// may be a legitimate result. Preserve it separately for review instead of deciding a rule.
export function reviewReason({kind, after, request, immediate, stable}) {
  if (!after) return 'Missing acknowledged battle result';
  const alive = after.team.some(m=>m[2]>0);
  if (after.status!=='DEFEAT' && !alive) return 'No survivors outside defeat';
  if (!request || !immediate || !stable) return 'Missing outcome samples';
  if (stable.at - immediate.at < 800) return 'Incomplete animation observation';
  if ((request.outcome==='LOSE') !== (after.status==='DEFEAT')) return 'Defeat was not acknowledged';
  if (after.status==='DEFEAT' && alive) return 'Survivor at defeat';
  if (after.status==='DEFEAT' && stable.enemyCount===0) return 'Review mutual knockout order';
  if (request.outcome==='WIN') {
    if (!request.hp.some(hp=>hp>0)) return 'No survivors in submitted win';
    // Single wild battles and some trainers have no remaining-team indicator.
    const {enemyCount,hpBars,logs} = stable;
    const single = kind!=='boss' && enemyCount===null && hpBars[0]===0 &&
      logs.some(msg=>msg.includes('战斗胜利'));
    if (enemyCount!==0 && !single) return 'Opponent count unconfirmed at victory';
  }
  return null;
}
export async function fight(t, kind) {
  const { page, tap, shot, at } = t.s;
  const battle = { at: at(), node: t.entry.node, kind, before: summary(t.r), turns: [] };
  t.record.battles.push(battle);
  const cards = moves(page), next = finish(page), available = enabled(cards).first();
  const forced = button(page, /^换人/);
  const skip = button(page, /^跳过(首领|传说宝可梦)出场动画/);
  const end = next.or(available).or(forced).or(skip).first();
  let catchMore = ['wild','den','legendary'].includes(kind);
  for (let i = 0; i < 160; i++) {
    await end.waitFor();
    if (await next.first().isVisible()) break;
    if (await skip.isVisible()) {
      await tap(skip, 'skip-intro');
      await skip.waitFor({ state:'hidden' });
      continue;
    }
    if (!t.speed) {
      await tap(button(page, '跳过战斗动画'), 'public-speed');
      t.speed = true;
    }
    if (await forced.isVisible()) {
      const deployed = await switchMon(t);
      battle.turns.push({ at:at(), switch:true, ...deployed });
      continue;
    }
    if (catchMore) {
      if (await throwBall(t,kind)) {
        battle.turns.push({ at:at(), ball:true });
        continue;
      }
      catchMore = false;
    }
    const snap = await battleUI(page,at,battle.turns.length+1);
    const options = await readMoves(cards);
    const current = living(t.r).filter(mon=>mon.moves.length===options.length &&
      options.every((m,i)=>mon.moves[i].basePower===m.power && mon.moves[i].maxPp===m.maxPp));
    const owner = current.length === 1 ? current[0] : null;
    const ranked = options.filter(x => !x.disabled).map(m => {
      const name = m.name;
      const recent = battle.turns.slice(-5).filter(x => x.name === name).length;
      const delay = /^(潜灵奇袭|飞翔|挖洞|阳光烈焰|潜水|破坏光线|终极冲击|日光束|冰冻伏特|冰冻冲击|火箭头锤|蓄力焰袭)/.test(name) ? .7 : 1;
      const move = owner?.moves[m.index];
      const stab = move && owner.types.includes(move.type) ? 1.5 : 1;
      const accuracy = typeof move?.accuracy === 'number' ? move.accuracy / 100 : 1;
      const stat = owner && t.stats.get(owner.uid + ':' + owner.speciesId);
      const score = risky.test(name) ? -1 : m.power * (m.factor ?? 0) * delay * stab * accuracy * (stat?.[move?.category] ?? 1) * (recent >= 5 ? .65 : 1);
      return { ...m, score };
    }).sort((a,b) => b.score - a.score);
    const pick = ranked[0];
    assert(pick, 'No move available');
    if (kind==='boss' && !battle.turns.length && t.r.stage>=4 && pick.factor != null && pick.factor>=1) {
      const physical = t.r.party[0].moves[pick.index]?.category==='Physical';
      const item = physical ? 'x-attack' : 'x-sp-atk';
      if (t.r.bag.heals[item]>0 && await battleMedicine(t,physical ? /力量强化/ : /特攻强化/)) {
        battle.turns.push({at:at(),medicine:item});
        continue;
      }
    }
    const choice = cards.nth(pick.index);
    if (await choice.getAttribute('aria-pressed') !== 'true') await tap(choice, 'preview');
    const confirm = button(page,'出招');
    if (!t.record.matchup && options.some(x=>x.matchup)) {
      t.record.matchup = { at:at(), options };
      await shot('move-effectiveness');
    }
    battle.turns.push({ at:at(), name:pick.name, type:pick.type, power:pick.power, matchup:pick.matchup, display:pick.display, factor:pick.factor, pp:pick.pp, view:snap });
    await tap(confirm, 'confirm-move');
    await confirm.waitFor({ state:'hidden' });
  }
  assert(await next.first().isVisible(), 'Battle action limit reached');
  battle.immediate = await battleUI(page,at,battle.turns.length);
  if (kind==='boss') await shot('battle-' + (t.r.stage+1) + '-immediate');
  // Wait through the HP bar animation so the stable report can be compared to the first frame.
  await page.waitForTimeout(Math.max(0,850 - (at()-battle.immediate.at)));
  battle.stable = await battleUI(page,at,battle.turns.length);
  if (await button(page,/仅送往原野区/).isVisible()) {
    const weak = t.r.party.map((mon,i)=>({i,rank:strength(mon),hp:mon.currentHp}))
      .sort((a,b)=>Number(a.hp>0)-Number(b.hp>0) || a.rank - b.rank)[0];
    const replace = !weak.hp || ['den','legendary'].includes(kind) ? weak.i : -1;
    const choices = button(page,/Lv\.\d+$/);
    if (replace >= 0 && await choices.count() === t.r.party.length) {
      await tap(choices.nth(replace), 'replace-fainted');
      await button(page,/^替换 .+→/).waitFor();
    }
  }
  if (kind === 'boss' || await button(page, '结算冒险').isVisible()) await shot('battle-' + (t.r.stage+1) + '-result');
  const [response] = await Promise.all([
    page.waitForResponse(responseFor(t.s, ['runs/sync-route-step', 'runs/complete-node'])),
    tap(next.first(),'finish-battle'),
  ]);
  assert(response.ok(),'Battle acknowledgement HTTP '+response.status());
  battle.request = outcomeRequest(response.request());
  const previous = t.p;
  const data = update(t,await appliedReply(response),'finish-battle');
  if (battle.request.outcome === 'CAUGHT') {
    battle.capture = captureTrace(response.request().postDataJSON().caughtMon,previous,data.profile);
  }
  await frame(page);
  battle.after = summary(t.r);
  const reason = reviewReason(battle);
  if (reason) {
    // Preserve both observed values. A life-orb knockout at battle end can be a legal win.
    t.record.investigate = {
      classification:'需单列复核', node:battle.node, at:at(), reason,
      status:t.r.status, submittedOutcome:battle.request.outcome,
    };
    t.s.result.reviewRequired = true;
    t.s.save();
    await shot('review-battle-outcome');
    const error = new Error(reason);
    error.name = 'BattleReviewRequired';
    throw error;
  }
  return data;
}
function recruitment(r) {
  const fallen = r.party.filter(m=>m.currentHp<=0);
  const space = r.party.length<6 || fallen.length>reviveCount(r) ||
    (r.stage>=3 && fallen.some(m=>m.bst<405));
  return space && balls(r)>r.bag.balls['master-ball'];
}
function selectNode(t) {
  const recruit = recruitment(t.r);
  const weights = { BOSS: 100, RESTSTOP: 69, ROUTE: recruit ? 82 : 51, SIGN: 61, LAB: 73,
    PASS: 71, HONEY_TREE: 60, GAMESHOW: 60, DARK_DEAL: 60, SHRINE: 59, BATTLE_SIM: 58, LEGENDARY: 57,
    WILD_DEN: 56, CATCHING_CONTEST: 58, TEAM_HIDEOUT: -170, MINIBOSS: -135 };
  const rank = n => {
    if (n.roomType === 'RESTSTOP') {
      if (n.subType === 'FULL') return 124;
      if (n.subType === 'SHOP') return 99;
      if (n.subType === 'DAYCARE' && t.r.party.length > living(t.r).length) return 126;
    }
    if (n.roomType === 'WILD_DEN' && recruit) return 91;
    if (n.roomType === 'LEGENDARY' && t.r.bag.balls['master-ball']) return 110;
    if (n.roomType === 'ROUTE') {
      const strong = {Dragon:14,Steel:9,Psychic:7,Ground:6,Fighting:6,Water:5,Ghost:5,Fire:5,Flying:4,Electric:4};
      return weights.ROUTE + (recruit ? (strong[n.routeTypeHint] ?? 0) : 0) + (n.subType === 'CALM' ? 2 : 0);
    }
    return weights[n.roomType] ?? 0;
  };
  // The map shows all lanes. Avoid committing to a mandatory raid when a safer lane exists.
  const weight = n => {
    const next = t.r.nodes.filter(x=>n.nextIds?.includes(x.id) && x.depth > n.depth);
    return rank(n) + (next.length ? .9 * Math.max(...next.map(weight)) : 0);
  };
  return t.r.nodes.filter(n => t.next.includes(n.id)).sort((a,b) => weight(b) - weight(a))[0];
}
export async function route(t) {
  const { page, tap } = t.s;
  const grass = button(page, '探索草丛'), meet = button(page, '迎战'), gate = button(page, '守门战');
  const leave = button(page, /^离开/);
  await grass.or(gate).or(leave).first().waitFor();
  const target = Math.min(6, living(t.r).length + (t.r.stage>=2 ? 4 : 2));
  for (let i=0; i<28 && living(t.r).length < target && recruitment(t.r); i++) {
    if (!await enabled(grass).isVisible()) break;
    const battle = moves(page).first();
    const pickup = await exploreBush(t.s,grass,battle.or(meet).or(enabled(grass)).or(gate));
    if (pickup) update(t,pickup,'pickup');
    if (await meet.isVisible()) {
      await tap(meet, 'trainer');
      await fight(t, 'trainer');
    } else if (await battle.isVisible()) {
      await fight(t, 'wild');
    } else continue;
    if (t.r.status !== 'ACTIVE') return;
    await grass.or(gate).or(leave).first().waitFor();
    if (t.record.battles.at(-1).kind === 'wild' && !t.record.battles.at(-1).turns.some(a => a.ball)) break;
    await syncLevel(t);
  }
  if (await gate.isVisible()) {
    await revive(t);
    await syncLevel(t);
    await learn(t);
    await tap(gate, 'gate');
    await tap(button(page,'确认迎战'), 'rival');
    await fight(t, 'rival');
    if (t.r.status !== 'ACTIVE') return;
  }
  await submit(t, leave, 'exit-route', 'runs/complete-node');
}
export async function boss(t) {
  const { page, tap, shot } = t.s;
  const start = button(page, /开始 Boss 战/);
  await start.waitFor();
  await revive(t);
  await syncLevel(t);
  await evolve(t);
  await learn(t);
  await equip(t);
  const heal = enabled(button(page,/满血 ₽/));
  if (await heal.isVisible() && living(t.r).some(m => m.currentHp < .9 * m.maxHp)) {
    await submit(t, heal, 'boss-heal', 'runs/boss-prep-heal');
  }
  const foe = await shownTypes(page,1);
  t.entry.specialty = foe;
  const best = living(t.r).sort((a,b) => versus(t,b,foe) - versus(t,a,foe))[0];
  const leadIndex = t.r.party.indexOf(best);
  if (leadIndex > 0) {
    await submit(t, member(page).nth(leadIndex), 'lead', 'runs/reorder-party');
  }
  await shot('boss-' + (t.r.stage+1) + '-prep');
  await tap(start,'challenge-boss');
  await fight(t, 'boss');
}
// Shop and treatment rows link their visible item label to the row's own button.
function itemButton(scope, text) {
  return scope.getByText(text, { exact:true }).locator('xpath=ancestor::div[.//button][1]').getByRole('button');
}
async function equip(t) {
  const {page,tap} = t.s;
  if (!t.r.bag.heldItems?.shellbell || !living(t.r).some(x=>!x.item)) return;
  await tap(button(page,'整备'),'prepare-gear');
  const dlg = page.getByRole('dialog').last();
  const close = button(dlg,'关闭');
  await close.waitFor();
  await tap(dlg.getByText('携带',{exact:true}),'held-items');
  for(let i=0;i<t.r.party.length && t.r.bag.heldItems.shellbell>0;i++) {
    const m = t.r.party[i];
    if (!m.currentHp || m.item) continue;
    await tap(button(dlg,/^#\d+/).nth(i),'gear-target');
    const row = button(dlg,'装备').locator('..').filter({hasText:'贝壳之铃'});
    const equipItem = button(row,'装备');
    await submit(t,equipItem,'equip-bell','runs/equip-item');
    assert.equal(t.r.party[i].item.toLowerCase().replaceAll(' ',''),'shellbell');
  }
  await tap(close,'close-gear');
  await close.waitFor({state:'hidden'});
}
const reviveCount = r => r.bag.heals.revive + r.bag.heals['max-revive'];
async function revive(t) {
  const { page, tap } = t.s;
  if (!reviveCount(t.r) || living(t.r).length === t.r.party.length) return;
  await tap(button(page,'整备'), 'prepare-revive');
  const dlg = page.getByRole('dialog').last();
  const close = button(dlg, '关闭');
  const tabs = button(dlg,/^#\d+/);
  await close.waitFor();
  const fallen = t.r.party.filter(m=>!m.currentHp).sort((a,b)=>strength(b) - strength(a));
  for (const mon of fallen) {
    if (!reviveCount(t.r)) break;
    const n = t.r.party.findIndex(x=>x.uid===mon.uid);
    await tap(tabs.nth(n),'select-fainted');
    await tap(dlg.getByText('药品',{exact:true}), 'healing-tab');
    const medicine = t.r.bag.heals['max-revive'] ? '活力块' : '活力碎片';
    await submit(t,itemButton(dlg,medicine),'revive','runs/use-heal');
    assert(t.r.party[n].currentHp > 0);
  }
  await tap(close,'finish-treatment');
  await close.waitFor({state:'hidden'});
  await syncLevel(t);
}
export async function shop(t) {
  const {page}=t.s;
  const leave = button(page,/^(继续冒险|迎战劲敌)/);
  await leave.waitFor();
  const shopItem = async (label, action) => {
    const purchase = enabled(itemButton(page,label));
    if (!await purchase.isVisible()) return false;
    const before = t.r.money;
    // An intentional purchase of a second unit follows the repeat-tap guard.
    const previous = t.record.ledger.at(-1);
    if (previous?.action === action) await page.waitForTimeout(400);
    await submit(t,purchase,action,'runs/shop-buy');
    assert(t.r.money < before);
    return true;
  };
  const stock = t.r.stage>=3 ? 10 : 6;
  for(let i=0; i<stock && balls(t.r)<stock && t.r.money>=700; i++) {
    if (!await shopItem('精灵球','buy-ball')) break;
  }
  const target = Math.min(14, Math.max(1, t.r.party.length - living(t.r).length + (t.r.stage>=6 ? 10 : t.r.stage>2 ? 5 : 0)));
  for(let i=0; i<target && reviveCount(t.r)<target && t.r.money>=2500; i++) {
    if (!await shopItem('活力碎片','buy-revive')) break;
  }
  await revive(t);
  const rivalGate = button(page, /^迎战劲敌/);
  if (await rivalGate.isVisible()) {
    await t.s.tap(rivalGate, 'open-reststop-rival');
    const confirm = button(page, '确认迎战');
    await confirm.waitFor();
    await t.s.tap(confirm, 'start-reststop-rival');
    await fight(t, 'rival');
    if (t.r.status !== 'ACTIVE') return;
    await revive(t);
  }
  await submit(t, button(page, /^继续冒险/), 'leave-shop', 'runs/complete-node');
}
export async function room(t) {
  const type = t.entry.room;
  if (type === 'BOSS') return boss(t);
  if (type === 'MINIBOSS') return fight(t, 'miniboss');
  if (type === 'RESTSTOP') return shop(t);
  if (type === 'ROUTE') return route(t);
  if (type === 'TEAM_HIDEOUT') {
    const p = t.s.page;
    const meet = button(p,/迎战$/);
    await meet.waitFor();
    await evolve(t);
    await learn(t);
    await t.s.tap(meet,'meet-grunt');
    await fight(t,'grunt');
    if (t.r.status !== 'ACTIVE') return;
    const supplies = button(p,/军需补给箱/);
    await submit(t,supplies,'supplies','runs/sync-route-step');
    await revive(t);
    await syncLevel(t);
    await t.s.tap(button(p,/决战$/),'hideout-leader');
    await fight(t,'leader');
    return;
  }
  if ((type === 'WILD_DEN' && recruitment(t.r) && t.r.stage<5) ||
      (type === 'LEGENDARY' && t.r.bag.balls['master-ball'])) {
    const start = button(t.s.page,'发起遭遇');
    await start.waitFor();
    await syncLevel(t);
    await evolve(t);
    await t.s.tap(start,'wild-den');
    return fight(t,type==='LEGENDARY' ? 'legendary' : 'den');
  }
  if (type === 'GAMESHOW') {
    const choice = t.s.page.locator('main .wf-panel.divide-y button').first();
    await t.s.tap(choice, 'quiz-select');
    await submit(t, button(t.s.page, /^确认提交/), 'quiz-first', 'runs/gameshow-answer');
    await submit(t, /^(收奖|领奖|领 ₽150 离开)/, 'quiz-prize', 'runs/complete-node');
    return;
  }
  const target = {
    HONEY_TREE:/^离开/, CATCHING_CONTEST:'离开', RESTSTOP:/^继续冒险/, BATTLE_SIM:'放弃离开', LEGENDARY:'绕行', WILD_DEN:'绕行',
    SIGN:/继续|离开/, LAB:/补给/, SHRINE:/离开|拒绝|跳过/, DARK_DEAL:/离开|拒绝|跳过/,
  }[type];
  assert(target, 'Unknown room ' + type);
  await submit(t, target, 'exit-event', 'runs/complete-node');
}
export async function conclude(t) {
  const { page, at, save } = t.s;
  const { r, entry } = t;
  if (r.status === 'ACTIVE') {
    await button(page,'放弃').waitFor();
    assert(!r.activeNodeId && (r.completedNodeIds.includes(entry.node) || (entry.room === 'BOSS' && r.badges === entry.before.badges + 1)));
  }
  entry.after = summary(r);
  entry.done = at();
  entry.profile = profile(t.p);
  console.log(entry.node, entry.room, r.status, 'badges', r.badges, 'party', living(r).length + '/' + r.party.length, 'cash', r.money);
  save();
}
export async function playNode(t) {
  const { page, tap, at } = t.s;
  const selected = selectNode(t);
  assert(selected, 'No next node');
  t.entry = {
    at: at(), node: selected.id, room: selected.roomType, sub: selected.subType,
    options: t.r.nodes.filter(n=>t.next.includes(n.id)).map(n=>[n.id,n.roomType,n.subType,n.routeTypeHint]),
    before: summary(t.r),
  };
  t.record.nodes.push(t.entry);
  if (['ROUTE','TEAM_HIDEOUT','MINIBOSS'].includes(selected.roomType)) {
    if (selected.roomType!=='ROUTE' || living(t.r).length<3) await revive(t);
    await syncLevel(t);
    await evolve(t);
    if (t.r.stage > 0) await learn(t);
  }
  const cards = page.locator('main button[style*="left:"][style*="top:"]');
  assert.equal(await cards.count(), t.r.nodes.length, 'Map count mismatch');
  const card = cards.nth(t.r.nodes.findIndex(n => n.id === selected.id));
  if (selected.roomType === 'PASS') {
    const d = await observe(page,'runs/enter-node',()=>tap(card,'pass'));
    assert(d.passCompleted);
    update(t,{run:d.updatedRun,selectableNodeIds:d.selectableNodeIds},'pass');
  } else {
    await tap(card, 'preview-node');
    const entered = await submit(t, '进入', 'enter', 'runs/enter-node');
    assert.equal(entered.node.id, selected.id);
    if (selected.roomType === 'RESTSTOP') {
      t.entry.autoHealed = Boolean(entered.reststopAutoHealed);
      t.entry.shelf = entered.shopItems?.filter(x=>x.category === 'ball' || x.category === 'heal').map(x=>[x.itemKey,x.price]);
    }
    await room(t);
  }
  await conclude(t);
}
export async function advance(t, max = 100) {
  for(let i=0; i<max && t.r.status === 'ACTIVE'; i++) await playNode(t);
}

export async function configure(s, overLevel=false) {
  const {page,tap} = s;
  await button(page,/出发冒险/).waitFor();
  await tap(button(page,'配置'),'settings');
  await tap(page.getByText('简单',{exact:true}),'easy');
  if (overLevel) {
    const off=button(page,/^突破上限 关/);
    if (await off.isVisible()) await tap(off,'overlevel');
    await button(page,/^突破上限 开/).waitFor();
  }
  await tap(button(page,'完成配置'),'apply-rules');
}
async function recover(s, record, expectedRun) {
  const { page } = s;
  const [a,b] = await Promise.all([
    page.waitForResponse(responseFor(s, 'profile')),
    page.waitForResponse(responseFor(s, 'runs/current')),
    page.reload({waitUntil:'domcontentloaded'}),
  ]);
  assert(a.ok() && b.ok());
  const {profile: p} = await a.json();
  assert(tag(p.id) === s.result.guest);
  if (record) confirmPool(record,p);
  const {run} = await b.json();
  assert(expectedRun ? run?.profileId === p.id && run.id === expectedRun.id : run === null,
    'Long run reloaded another guest or adventure');
  return {profile:profile(p), run};
}
export async function verifyResult(t) {
  const { s, record, r } = t;
  const { page,shot,at } = s;
  const victory = r.status === 'VICTORY', destination = victory ? '返回城镇' : '再来一局';
  assert(!record.investigate,'Unresolved battle requires review');
  assert((victory || r.status === 'DEFEAT') && r.settlement, 'No settled run');
  await button(page, destination).waitFor();
  await shot(victory ? 'victory' : 'defeat');
  const { isVictory, roomsCleared, badges, battlesWon, difficultyRate, hubMoneyAwarded, buildingSuppliesAwarded, score } = r.settlement;
  const after = profile(t.p);
  Object.assign(record, {
    ended: at(), observedStatus: r.status, after, badges: r.badges,
    settlement: { isVictory, roomsCleared, badges, battlesWon, difficultyRate, hubMoneyAwarded, buildingSuppliesAwarded, score },
    history: r.partySnapshots.map(({ stage, speciesIds }) => ({ stage, speciesIds })),
  });
  record.stages = Object.entries(Object.groupBy(record.nodes, n=>n.before.stage)).map(([key,nodes])=>{
    const stage = Number(key);
    const entries = record.ledger.filter(x=>x.stage === stage);
    const changes = entries.reduce((acc,x) => {
      if (x.delta > 0) acc.income += x.delta;
      if (x.delta < 0) {
        acc.spent -= x.delta;
        acc.expenses[x.action] = (acc.expenses[x.action] ?? 0) - x.delta;
      }
      return acc;
    }, { income:0, spent:0, expenses:{} });
    const before = nodes[0].before, end = nodes.at(-1).after;
    assert.equal(before.money + changes.income - changes.spent, end.money);
    return {
      stage: stage+1, start: nodes[0].at, end:nodes.at(-1).done, rooms:nodes.map(n=>n.room),
      badges:end.badges, moneyBefore:before.money, moneyAfter:end.money, ...changes,
      captures:end.caught-before.caught, wins:end.won-before.won, faints:end.fainted-before.fainted,
      living:end.team.filter(m=>m[2]>0).length,
    };
  });
  // Compare reported faint events to the acknowledged counter, including fights entered
  // with a fainted bench. Keep only the numerical summary of the public score receipt.
  const trace = r.settlement.scoreBreakdown;
  const fainted = r.stats.faintedCount;
  record.scoreTrace = {
    fainted, penalty:trace.baseItems.find(x=>x.labelZh==='宝可梦阵亡扣分')?.points ?? 0,
    rawBase:trace.baseItems.reduce((sum,x)=>sum+x.points,0), base:trace.baseTotal,
    difficulty:trace.difficultyMult, modifiers:trace.additivePoolMult, multiplier:trace.totalMult,
    final:trace.finalScore,
  };
  s.save();
  for (const battle of record.battles) {
    assert.equal(battle.request.fainted,battle.after.fainted-battle.before.fainted,'Faint count mismatch');
  }
  assert.equal(record.scoreTrace.penalty,fainted ? -Math.min(6000,500*fainted) : 0);
  assert.equal(trace.baseTotal,Math.max(badges || battlesWon ? 500 : 100,record.scoreTrace.rawBase));
  assert.equal(trace.totalMult,Number((trace.difficultyMult*trace.additivePoolMult).toFixed(4)));
  assert.equal(trace.finalScore,Math.max(100,Math.round(trace.baseTotal*trace.totalMult)));
  assert.equal(score,trace.finalScore);
  assert.equal(isVictory, victory);
  assert.equal(badges, r.badges);
  assert.equal(record.history.length,r.badges);
  assert.equal(record.nodes.at(-1)?.after?.status,r.status);
  if (!victory) {
    assert.equal(record.battles.at(-1)?.request?.outcome,'LOSE','Missing defeat acknowledgement');
    assert.equal(living(r).length,0,'Unexpected surviving party at defeat');
  }
  assert.equal(after.money,record.before.money + hubMoneyAwarded);
  assert.equal(after.buildingSupplies,record.before.buildingSupplies + buildingSuppliesAwarded);
  if (victory) {
    assert.equal(r.badges,14);
    assert.equal(record.stages.length,14);
    assert.equal(record.nodes.filter(x=>x.room==='BOSS').length,14);
    assert.deepEqual(record.stages.map(x=>x.badges), Array.from({length:14},(_,i)=>i+1));
    assert.equal(roomsCleared,record.nodes.length);
    assert.equal(record.investigate,undefined);
    assert.equal(record.battles.filter(x=>x.kind==='boss' && x.request?.outcome==='WIN' && x.stable?.enemyCount===0).length,14);
    assert.deepEqual(record.history.map(x=>x.stage), Array.from({length:14},(_,i)=>i));
  }
  const check = await recover(s,record,r);
  assert.equal(tag(check.run.id), record.run);
  assert.equal(check.run.status,r.status);
  assert.equal(check.run.settlement?.score, score);
  assert.equal(check.run.stats.faintedCount,fainted);
  assert.deepEqual(check.run.settlement?.scoreBreakdown,trace);
  assert.deepEqual(check.profile, after);
  record.recovered = check.profile;
  await button(page,destination).waitFor();
  await shot('settlement-recovered');
  // The game itself clears its finished record when the player taps either exit.
  const exit = await submit(t,destination,victory ? 'town' : 'retry', 'runs/abandon');
  assert.deepEqual(profile(exit.profile),after);
  if (victory) {
    await button(page,/去冒险/).waitFor();
    await frame(page);
    await shot('back-in-town');
    const persisted = await recover(s);
    assert(!persisted.run);
    assert.deepEqual(persisted.profile,after);
    record.town = persisted.profile;
  } else {
    await button(page,/出发冒险/).waitFor();
    await shot('retry-prep');
  }
  // A missing button, reload failure or rejected exit must never be counted as a loss.
  record.outcome = r.status;
  record.verified = true;
  s.save();
}
