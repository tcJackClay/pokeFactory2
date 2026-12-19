// Optional returning-guest route. Only recruit a legend already earned during this session.
import assert from 'node:assert/strict';
import { tag } from './harness.mjs';
import { observe } from './baseline.mjs';
import { profile } from './longrun-play.mjs';
import { appliedReply, responseFor } from './observation.mjs';
import { intakeTrace, selectedTrace } from './longrun-individual.mjs';

async function tapRoamer(s, actor, action) {
  // Follow the visible sprite. Its artwork ignores pointer events; the field accepts the tap.
  // A purchase notice may temporarily cover it. Never click through a notice or another control.
  const started = s.at();
  while (s.at()-started < 8_000) {
    const p = await actor.evaluate(el=>{
      const box = el.getBoundingClientRect();
      const x = Math.round(box.left+box.width/2);
      const y = Math.round(box.top+box.height/2);
      const field = el.closest('.cursor-crosshair');
      return field && document.elementFromPoint(x,y)===field && Number(getComputedStyle(el).opacity)>0
        ? { x,y } : null;
    });
    if (p) {
      await s.page.touchscreen.tap(p.x,p.y);
      s.result.steps.push({at:started,action,duration:s.at()-started});
      return;
    }
    await s.page.waitForTimeout(75);
  }
  throw new Error('No unobscured safari target');
}

export async function recruitFromCavern(s, previous, before) {
  const { page,tap,at,shot,result,save } = s;
  const b = name => page.getByRole('button',{name,exact:typeof name==='string'});
  const read = response => {
    assert(tag(response.profile.id)===result.guest && response.profile.isGuest);
    return profile(response.profile);
  };
  const unlocked = before.upgrades.includes('hub_safari_legends');
  if (!before.safariWildLegends || before.ownedLegends || before.money<8000 ||
      (!unlocked && before.buildingSupplies<18)) return before;

  const log = previous.cavern = { at:at(),before };
  let p = before;
  if (!unlocked) {
    await tap(b('城镇').last(),'safari-town');
    await tap(page.getByText('原野区',{exact:true}).first(),'safari-upgrades');
    const offer = page.getByText('传说洞窟',{exact:true}).first()
      .locator('xpath=ancestor::div[.//button][1]').getByRole('button');
    p = read(await observe(page,'profile/hub-upgrade',()=>tap(offer,'unlock-cavern')));
    assert(p.upgrades.includes('hub_safari_legends'));
    assert.equal(p.buildingSupplies,before.buildingSupplies-18);
    assert.equal(p.money,before.money);
    log.spentSupplies = before.buildingSupplies-p.buildingSupplies;
    save();
  }
  // Visiting the safari may populate an empty lawn. A passive grass refresh
  // cannot stand in for the explicit cave switch, even though the routes match.
  const passive = [];
  const refresh = responseFor(s,'profile/safari/refresh-field');
  const onRefresh = r => {
    if (!refresh(r) || r.request().postDataJSON()?.area !== 'grass') return;
    passive.push(appliedReply(r).then(d => {
      assert(r.request().postDataJSON()?.paid === false);
      assert.equal(read(d).money,p.money);
      return true;
    }).catch(() => false));
  };
  page.on('response',onRefresh);
  try {
    await tap(b('原野'),'visit-safari');
    const cave = await observe(page,'profile/safari/refresh-field',()=>tap(b(/^传说\s*\(/),'visit-cavern'),{
      acceptRequest:req => req.postDataJSON()?.area === 'legends_cave' && req.postDataJSON()?.paid === false,
    });
    assert.equal(read(cave).money,p.money);
    assert.equal(cave.profile.safariOverworld?.area,'legends_cave');
  } finally {
    page.off('response',onRefresh);
    log.passiveRefreshes = passive.length;
    assert(passive.length <= 1 && (await Promise.all(passive)).every(Boolean),'Invalid safari initialization');
  }
  await page.getByText(/^传说洞窟\s*·\s*在场/).waitFor();
  const actor = page.locator('main .cursor-crosshair > div.will-change-transform').first();
  await actor.waitFor();
  await tap(b(/大师球/),'safari-master-ball');
  const order = b(/^\+1\s*₽8000/);
  const orderReply = await observe(page,'profile/safari/buy-item',()=>tap(order,'buy-safari-master'));
  const bought = read(orderReply);
  assert.equal(bought.money,p.money-8000);
  assert.equal(bought.buildingSupplies,p.buildingSupplies);
  log.spentMoney = p.money-bought.money;
  await tapRoamer(s,actor,'aim-safari');
  await page.getByText(/^再点一次「.+」确认投掷大师球/).waitFor();
  let targetUid;
  const caught = await observe(page,'profile/safari/throw',()=>tapRoamer(s,actor,'confirm-safari'),{
    readRequest:req => {
      const body = req.postDataJSON();
      assert.equal(body.item,'master');
      targetUid = body.targetUid;
    },
  });
  const intake = read(caught);
  assert.equal(caught.result,'caught');
  assert.equal(intake.ownedLegends,1);
  assert.equal(intake.safariWildLegends,before.safariWildLegends-1);
  assert.equal(intake.money,bought.money+(caught.refundMoney ?? 0));
  assert.equal(intake.buildingSupplies,p.buildingSupplies);
  log.species = caught.caughtRecord.speciesId;
  log.individual = intakeTrace(result.attempts,targetUid,orderReply.profile,caught);
  await page.getByText(/^成功收服/).waitFor();
  await shot('cavern-catch');
  await tap(b('冒险'),'return-from-cavern');
  await tap(b('更换'),'change-starter');
  await tap(page.getByText('传说洞窟',{exact:true}),'legend-list');
  const pick = page.getByRole('button').filter({hasText:caught.caughtRecord.name});
  let selection;
  const sel = await observe(page,'profile/pc-select',()=>tap(pick,'select-earned-starter'),{
    readRequest:req => { selection = req.postDataJSON(); },
  });
  selectedTrace(log.individual,selection,sel.profile);
  const selected = read(sel);
  assert.equal(sel.profile.preferredStarterSpeciesId,log.species);
  assert.equal(sel.profile.preferredStarterUid,caught.caughtRecord.uid);
  assert.equal(selected.money,intake.money);
  assert.equal(selected.buildingSupplies,intake.buildingSupplies);
  log.after = selected;
  await b(/出发冒险/).waitFor();
  await shot('earned-starter');
  save();
  return selected;
}
