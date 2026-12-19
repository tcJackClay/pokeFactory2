// The opening shop, safari +1 and first_adventure correspond to the frozen
// pre-fix probes. Their prices and balances are checked again on the screen.
import assert from 'node:assert/strict';
import { adoptStarter } from './baseline.mjs';
import { button, enter, nav, nextFrame, start } from './run-recovery-state.mjs';
import { ledger } from './action-state.mjs';

export async function fresh(s) {
  await adoptStarter(s);
  s.visitor = await s.page.evaluate(() => localStorage.getItem('rogue_profile_id'));
  ledger(s);
}
export async function screen(s, name, label) {
  const tab = nav(s, name);
  if (await tab.getAttribute('aria-current') !== 'page') await s.tap(tab, label);
  await tab.and(s.page.locator('[aria-current="page"]')).waitFor();
  await nextFrame(s);
}
const digits = text => Number(text.replace(/\D/g, ''));
async function quantity(s, state, kind, locator) {
  const shop = kind === 'shop';
  const owner = shop ? state.run : state.profile;
  const price = s.page.getByTitle(shop ? '本局冒险资金' : '城镇存款', { exact: true });
  await price.waitFor();
  const money = digits(await price.innerText());
  assert.equal(money, owner.money, 'The displayed balance is stale');
  let units;
  if (locator) {
    const raw = await locator.innerText();
    const match = raw.trim().match(kind === 'berry' ? /^(?:◆\s*)?树果仓\s*(\d+)$/ : /×\s*(\d+)/);
    if (kind === 'berry') {
      assert.equal(await locator.count(), 1);
      (s.result.berryCounters ??= []).push({ at: s.at(), iconFallback: raw.trim().startsWith('◆'),
        units: match ? Number(match[1]) : null });
    }
    assert(match || kind === 'mart', 'Missing inventory counter');
    units = match ? Number(match[1]) : 0;
    const expected = shop ? owner.bag.balls['poke-ball'] : kind === 'berry' ? owner.berries :
      kind === 'mart' ? owner.hubBag?.balls?.['poke-ball'] ?? 0 : owner.safariBag.safari;
    assert.equal(units, expected, 'The displayed quantity is stale');
  }
  return { money, units };
}
function stableExcept(object, allowed) {
  return Object.fromEntries(Object.entries(object).filter(([k]) => !allowed.includes(k)));
}
function stockChange(before, after, kind, qty, price) {
  assert.equal(after.money, before.money - price);
  if (kind === 'shop') {
    assert.equal(after.stopSpent - before.stopSpent, price);
    assert.equal(after.spent - before.spent, price);
  }
  if (kind === 'safari') {
    assert.deepEqual(after.safariBag, { ...before.safariBag, safari: before.safariBag.safari + qty });
  } else if (kind === 'berry') assert.equal(after.berries - before.berries, qty);
  else {
    const bag = kind === 'shop' ? 'bag' : 'hubBag';
    const previous = before[bag];
    assert(previous && after[bag]);
    assert.deepEqual(after[bag], { ...previous, balls: {
      ...previous.balls, 'poke-ball': (previous.balls['poke-ball'] ?? 0) + qty } });
  }
  const exclude = kind === 'shop' ? ['money', 'spent', 'stopSpent', 'bag'] :
    ['money', kind === 'safari' ? 'safariBag' : kind === 'berry' ? 'berries' : 'hubBag'];
  assert.deepEqual(stableExcept(after, exclude), stableExcept(before, exclude));
}

export async function safariBuy(s) {
  await screen(s, '原野', 'safari');
  const control = button(s.page, /^\+1\s*₽150$/);
  const row = s.page.locator('button').filter({ hasText: '原野球' });
  if (!await control.isVisible()) await s.tap(row, 'select-safari-ball');
  await control.waitFor();
  return { action: 'profile/safari/buy-item', control, price: 150,
    expect: body => assert(body.item === 'safari' && body.bundle === false),
    verify: (b, a) => {
      stockChange(b.profile, a.profile, 'safari', 1, 150);
      assert.deepEqual(a.run, b.run);
    },
    ui: state => quantity(s, state, 'safari', row),
    next: () => safariBuy(s) };
}

async function shopBuy(s, data) {
  const room = await enter(s, data, 'shop');
  const item = room.shopItems.find(it => it.id === 'ball_poke');
  assert(item && !item.isRare && !item.soldOut && item.price > 0);
  const row = s.page.getByText('精灵球', { exact: true }).locator('xpath=ancestor::div[button][1]');
  const control = row.getByRole('button');
  await control.waitFor();
  assert((await row.innerText()).replace(/[,\s]/g, '').includes(String(item.price)));
  const spec = { action: 'runs/shop-buy', control, price: item.price,
    expect: body => assert(body.nodeId === s.nodeId && body.itemId === 'ball_poke' && body.quantity === 1),
    verify: (b, a) => {
      stockChange(b.run, a.run, 'shop', 1, item.price);
      assert.equal(a.profile.money, b.profile.money);
    },
    ui: state => quantity(s, state, 'shop', row),
    next: current => current ? shopBuy(s, current) : spec };
  return spec;
}

async function townBuy(s, kind) {
  const berry = kind === 'berry';
  await screen(s, '城镇', 'town');
  const district = s.page.locator('button[aria-expanded]').filter({ hasText: berry ? '城镇集市' : '商店区' });
  if (await district.getAttribute('aria-expanded') === 'false') await s.tap(district, 'open-district');
  const tab = s.page.getByText(berry ? '培养/银行 (₽)' : '局外商店/背包', { exact: true });
  if (await tab.isVisible()) await s.tap(tab, 'town-use');
  if (!berry) await s.tap(button(s.page, '球柜'), 'town-balls');
  const price = berry ? 750 : 190;
  const row = berry ? s.page.locator('span.font-pixel-num').filter({ hasText: /^(?:◆\s*)?树果仓\s*\d+$/ }) :
    s.page.getByText('精灵球', { exact: true }).locator('xpath=ancestor::div[button][1]');
  const control = berry ? button(s.page, /^\+3果\s*₽750$/) : row.getByRole('button');
  await control.waitFor();
  assert((await control.innerText()).replace(/[,\s]/g, '').includes(String(price)));
  const spec = { action: berry ? 'profile/town/buy-berry' : 'profile/hub-mart/buy', control, price,
    expect: body => assert(berry ? body.quantity === 3 : body.entryId === 'hub_ball_poke' && body.quantity === 1),
    verify: (b, a) => {
      stockChange(b.profile, a.profile, kind, berry ? 3 : 1, price);
      assert.deepEqual(b.run, a.run);
    },
    ui: state => quantity(s, state, kind, row),
    next: current => current ? townBuy(s, kind) : spec };
  return spec;
}

async function quest(s, kind) {
  await screen(s, '成就', 'achievements');
  const bulk = kind === 'all';
  const first = kind !== 'gym';
  const ids = bulk ? ['first_adventure', 'gym_1'] : [first ? 'first_adventure' : 'gym_1'];
  const money = (first ? 1000 : 0) + (bulk || !first ? 1200 : 0);
  const supplies = (first ? 2 : 0) + (bulk || !first ? 3 : 0);
  const control = bulk ? button(s.page, /一键全领\s*\(2\)/) : button(s.page, '领取').first();
  await control.waitFor();
  return { action: bulk ? 'achievements/claim-all' : 'achievements/claim', control,
    expect: body => {
      if (bulk) assert.deepEqual(body.actionExpected.questIds, ids);
      else assert.equal(body.questId, ids[0]);
    },
    verify: (b, a, reply, changes) => {
      assert.deepEqual(changes.claims, { added: ids, removed: [] });
      assert.deepEqual(a.profile.completed, b.profile.completed);
      assert.equal(changes.money, money);
      assert.equal(changes.supplies, supplies);
      assert.equal(new Set(a.profile.claimed).size, a.profile.claimed.length);
      if (first) assert.equal(a.profile.titles.filter(v => v === 'title_rookie').length, 1);
      for (const field of ['titles', 'badges', 'frames', 'cards', 'flags']) {
        const values = a.profile[field];
        assert.equal(new Set(values).size, values.length);
        assert(b.profile[field].every(x => values.includes(x)));
      }
      if (bulk) assert.deepEqual(reply.claimed, ids);
      assert.equal(reply.money, money);
      assert.equal(reply.supplies, supplies);
    },
    ui: async state => {
      const count = state.profile.completed.filter(id => !state.profile.claimed.includes(id)).length;
      const shown = await button(s.page, '领取').count();
      assert.equal(shown, count);
      return { ...await quantity(s, state, 'claim'), claimButtons: shown };
    },
    done: () => s.page.getByText(bulk ? /已一键领取 2 项/ : /领取成功/).first().waitFor(),
    next: () => !bulk && first ? quest(s, 'gym') : safariBuy(s) };
}

async function limited(s, kind) {
  const tm = kind === 'sold';
  const initial = await start(s, (r, _p, node) => {
    Object.assign(node, { roomType: 'RESTSTOP', subType: 'FULL' });
    r.money = tm ? 100000 : 200;
    r.activeCharms = [];
    r.activeCurses = [];
    return ['FULL rest stop', tm ? '100000 funds for one limited TM' : 'exactly enough for a basic ball'];
  });
  const shelf = await enter(s, initial, 'limited-stock');
  const item = shelf.shopItems.find(it => tm ? it.category === 'tm' && !it.soldOut : it.id === 'ball_poke');
  assert(item && item.price > 0);
  const row = s.page.getByText(item.nameZh, { exact: true }).locator('xpath=ancestor::div[button][1]');
  const control = row.getByRole('button');
  return { action: 'runs/shop-buy', control, price: item.price,
    expect: body => assert(body.itemId === item.id && body.quantity === 1 && body.nodeId === s.nodeId),
    verify: (b, a, _r, d) => {
      assert.equal(d.run.money, -item.price);
      assert.equal(d.run.spent, item.price);
      assert.equal(d.run.stopSpent, item.price);
      if (tm) {
        assert.equal(a.run.bag.tms[item.itemKey], 1);
        assert(!b.run.bag.tms?.[item.itemKey]);
        assert.equal(a.run.sold.filter(id => id === item.id).length, 1);
      } else {
        assert(a.run.money < item.price);
        assert.equal(a.run.bag.balls['poke-ball'] - b.run.bag.balls['poke-ball'], 1);
      }
    },
    done: async () => {
      await control.and(s.page.locator(':disabled')).waitFor();
      if (tm) assert.match(await control.innerText(), /已拥有|已售罄/);
      await s.shot('disabled-after-purchase');
    },
    next: async () => {
      const before = ledger(s);
      await control.scrollIntoViewIfNeeded();
      const point = await control.evaluate(el => {
        const r = el.getBoundingClientRect();
        const x = Math.round(r.left + r.width / 2), y = Math.round(r.top + r.height / 2);
        return el.disabled && el.contains(document.elementFromPoint(x, y)) ? { x, y } : null;
      });
      assert(point);
      const posts = [];
      const listener = req => { if (req.method() === 'POST') posts.push(s.at()); };
      s.page.on('request', listener);
      try {
        await s.page.touchscreen.tap(point.x, point.y);
        await nextFrame(s);
        await s.shot('limited-second-touch');
      } finally { s.page.off('request', listener); }
      s.result.limit = { at: s.at(), ...point, disabled: true, posts: posts.length };
      assert.equal(posts.length, 0);
      assert.deepEqual(ledger(s), before);
      return safariBuy(s);
    } };
}

export async function economy(s, kind) {
  if (['sold', 'broke'].includes(kind)) return limited(s, kind);
  if (kind === 'safari') { await fresh(s); return safariBuy(s); }
  if (kind === 'shop') {
    const opening = await start(s, (_r, _p, node) => {
      Object.assign(node, { roomType: 'RESTSTOP', subType: 'FULL' });
      return ['first reachable node set to FULL rest stop'];
    });
    return shopBuy(s, opening);
  }
  if (kind === 'berry' || kind === 'mart') {
    await start(s, (_r, p) => {
      p.money = 4000;
      p.townDistricts = [...new Set([...(p.townDistricts ?? []), 'market', 'marts'])];
      assert(!p.hubUpgrades?.includes('hub_marts_stock'));
      return ['town market and marts open, 4000 gold, no extra discount'];
    });
    return townBuy(s, kind);
  }
  assert(['claim', 'all'].includes(kind));
  await start(s, (_r, p) => {
    p.completedQuests = ['first_adventure', 'gym_1'];
    p.claimedQuests = [];
    return ['first_adventure and gym_1 completed, neither claimed'];
  });
  return quest(s, kind);
}
