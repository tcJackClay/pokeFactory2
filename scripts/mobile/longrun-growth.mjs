// Optional progression for a naturally returning guest. Use earned supplies only.
import assert from 'node:assert/strict';
import { tag } from './harness.mjs';
import { observe } from './baseline.mjs';
import { profile } from './longrun-play.mjs';

export async function progressTown(s, previous) {
  const { page, tap, shot, at, result, save } = s;
  const b = name => page.getByRole('button',{name,exact:typeof name==='string'});
  const label = name => page.getByText(name,{exact:true}).first();
  const buy = name => label(name).locator('xpath=ancestor::div[.//button][1]').getByRole('button');
  let p = previous.after;
  if (p.quests > p.claimed) {
    await tap(b('成就'),'visit-achievements');
    // The shell title appears before the lazy-loaded page content.
    const main = page.getByRole('main');
    await main.getByText('冒险成就',{exact:true}).waitFor();
    const collect = main.getByRole('button',{name:/^一键全领/});
    await shot('achievements-before-claim');
    // Legacy or hidden entries can be present in completedQuests but not claimable.
    if (await collect.isVisible()) {
      const reward = await observe(page,'achievements/claim-all',()=>tap(collect,'claim-earned'));
      assert(tag(reward.profile.id)===result.guest && reward.profile.isGuest);
      const after = profile(reward.profile);
      assert.equal(after.money,p.money+reward.totalMoney);
      assert.equal(after.buildingSupplies,p.buildingSupplies+reward.totalSupplies);
      assert.equal(after.claimed,p.claimed+reward.claimedIds.length);
      previous.earned = {at:at(),before:p,count:reward.claimedIds.length,
        money:reward.totalMoney,supplies:reward.totalSupplies,after};
      p = after;
      save();
      await collect.waitFor({state:'hidden'});
      await shot('achievements-after-claim');
    }
    await tap(b('冒险'),'leave-achievements');
    await b(/出发冒险/).waitFor();
  }
  const built = p.districts.includes('marts');
  const lab = p.upgrades.includes('town_lab_dex_rules');
  const budget = built ? 0 : 24;
  if (p.buildingSupplies<budget) return p;
  const unlock = !lab && p.buildingSupplies>=budget+8;
  const equipped = p.upgrades.includes('town_marts_held');
  const gear = !equipped && p.buildingSupplies>=budget+(unlock?8:0)+16;
  const reserve = budget + (unlock ? 8 : 0) + (gear ? 16 : 0);
  const improve = (equipped || gear) && !p.upgrades.includes('town_lab_starter_iv') &&
    p.buildingSupplies>=reserve+10;
  const stock = !built || (p.money>=9000 && p.permanent.revives<(equipped ? 35 : 25)) ||
    ((equipped||gear) && ((p.money>=1980 && p.permanent.shellbell===5) ||
      (p.money>=6750 && (p.permanent.shellbell<5 || p.permanent.attack<5 || p.permanent.special<5))));
  if (!stock && !unlock && !gear && !improve) return p;
  const log = previous.growth = {at:at(),before:p,actions:[]};
  async function transact(target, action, pattern, {supplies=0,kind,qty=5}={}) {
    if (log.actions.at(-1)?.action === action) await page.waitForTimeout(400);
    const response = await observe(page,pattern,()=>tap(target,action));
    assert(tag(response.profile.id)===result.guest && response.profile.isGuest);
    const next = profile(response.profile);
    const money = p.money-next.money;
    assert.equal(p.buildingSupplies-next.buildingSupplies,supplies);
    assert(kind ? money>0 : money===0);
    if (kind) {
      assert.equal(response.boughtQty,qty);
      assert.equal(next.permanent[kind],p.permanent[kind]+qty);
    }
    log.actions.push({action,at:at(),money,supplies,after:next});
    p = next;
    save();
  }
  await tap(b('城镇').last(),'visit-town');
  await label('博士实验室').waitFor();
  await shot('town-before-investment');
  if (unlock || improve) await tap(label('博士实验室'),'open-lab');
  if (unlock) {
    await transact(b(/^升级\s*◈8$/),'advanced-rules','profile/hub-upgrade', {supplies:8});
    assert(p.upgrades.includes('town_lab_dex_rules'));
  }
  if (improve) {
    await transact(buy('智能个体培育仪'),'improve-recruits','profile/hub-upgrade', {supplies:10});
    assert(p.upgrades.includes('town_lab_starter_iv'));
  }
  if (stock || gear) {
    await tap(label('商店区'),'open-marts');
    if (!built) {
      await transact(b('立即建造'),'build-marts','profile/town-unlock-district', {supplies:18});
      assert(p.districts.includes('marts'));
      await transact(buy('局外药品扩容'),'upgrade-stock','profile/hub-upgrade', {supplies:6});
      assert(p.upgrades.includes('hub_marts_stock'));
    }
    if (gear) {
      const upgrades = label(/^建筑升级/);
      if (!await label('局外进化强化铺').isVisible()) await tap(upgrades,'upgrade-tab');
      await transact(buy('局外进化强化铺'),'open-enhancers','profile/hub-upgrade', {supplies:6});
      await transact(buy('局外携带物行商'),'open-held-items','profile/hub-upgrade', {supplies:10});
      assert(p.upgrades.includes('town_marts_held'));
    }
    await tap(label('局外商店/背包'),'mart-counter');
    await tap(b('×5'),'quantity-five');
    async function fill(title,kind,max) {
      while (p.permanent[kind]<max) {
        const order = buy(title);
        await order.waitFor();
        if (!await order.isEnabled()) break;
        await transact(order,'permanent-'+kind,'profile/hub-mart/buy',{kind});
      }
    }
    await fill('活力碎片','revives',equipped || gear ? 15 : 25);
    if (equipped || gear) {
      await tap(b('携带'),'held-stock');
      await fill('贝壳之铃','shellbell',5);
      if (p.permanent.shellbell===5 && p.money>=1980) {
        await tap(b('×1'),'quantity-one');
        await transact(buy('贝壳之铃'),'permanent-shellbell','profile/hub-mart/buy',{kind:'shellbell',qty:1});
        await tap(b('×5'),'quantity-five');
      }
      await tap(b('进化'),'battle-stock');
      await fill('力量强化','attack',5);
      await fill('特攻强化','special',5);
      await tap(b('药品'),'healing-stock');
      await fill('活力碎片','revives',35);
    }
    await fill('厉害伤药','hyperPotions',5);
    await tap(b('球柜'),'ball-stock');
    await fill('精灵球','balls',20);
  }
  log.after = p;
  await shot('town-after-investment');
  await tap(b('冒险'),'return-adventure');
  await b(/出发冒险/).waitFor();
  return p;
}
