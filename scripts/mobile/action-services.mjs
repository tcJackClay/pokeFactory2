// Secondary V3 entries and the answering/entering edges of V7. Each test
// uses a fresh ordinary opening and one pre-entry fixture. Never pay by API.
import assert from 'node:assert/strict';
import { tag } from './harness.mjs';
import { button, enter, map, nextFrame, start } from './run-recovery-state.mjs';
import { safariBuy, screen } from './action-economy.mjs';
import { ledger } from './action-state.mjs';

const station = ['trade', 'redraw', 'courier', 'phone', 'tutor'];
const town = ['brew', 'pc-brew', 'pc-berry', 'bank', 'lab', 'coins'];
const notice = (s, text) => s.page.getByText(text).first().waitFor();
const activeDialog = s => s.page.getByRole('dialog').last();
const afterDialog = async s => {
  const modal = activeDialog(s);
  if (await modal.isVisible()) await s.tap(button(modal, '关闭'), 'close-services');
  return safariBuy(s);
};
const spend = (change, price, rest = false) => {
  assert.equal(change.run.money, -price);
  assert.equal(change.run.spent, price);
  assert.equal(change.run.stopSpent, rest ? price : 0);
  assert.equal(change.money, 0);
};
const room = { intel: 'SIGN', heal: 'BOSS', honey: 'HONEY_TREE', quiz: 'GAMESHOW', passage: 'PASS' };

async function local(s, kind) {
  const { HUB_UPGRADES_CATALOG, TOWN_DISTRICTS_CATALOG } =
    await import('../../packages/rogue-core/src/hubUpgrades.ts');
  await start(s, (_run, p) => {
    p.money = 12000;
    p.hubBerries = 20;
    p.buildingSupplies = 20;
    p.safariMons[0].ivs.hp = 8;
    if (kind === 'bank') {
      p.townDistricts = TOWN_DISTRICTS_CATALOG.map(v => v.id);
      p.hubUpgrades = HUB_UPGRADES_CATALOG.map(v => v.id);
    } else {
      p.townDistricts = [...new Set([...(p.townDistricts ?? []), 'market', 'marts', 'prof_lab'])];
      p.hubUpgrades = [...new Set([...(p.hubUpgrades ?? []), 'town_market_bakery', 'hub_market_bank',
        ...(kind === 'lab' ? ['town_lab_unique_mon'] : [])])];
    }
    return ['town 12000 gold, 20 berries, 20 supplies, member HP IV 8',
      kind === 'bank' ? 'all districts and upgrades for surplus exchange' : 'market, bakery, bank, marts, lab district'];
  });
  const fromPC = kind.startsWith('pc-');
  if (fromPC) {
    await screen(s, '电脑', 'pc');
    await s.tap(s.page.locator('main button.wf-card-interactive').first(), 'open-cultivation');
  } else {
    await screen(s, '城镇', 'town');
    const district = s.page.locator('button[aria-expanded]').filter({ hasText: kind === 'lab' ? '博士实验室' : '城镇集市' });
    if (await district.getAttribute('aria-expanded') !== 'true') await s.tap(district, 'service-district');
    await s.tap(s.page.getByRole('tab', { name: kind === 'lab' ? /独特实验室/ : /培养\/银行/ }), 'district-use');
  }
  const make = async () => {
    if (kind === 'bank') return { action: 'profile/town/exchange-supplies',
      control: button(s.page, /◈1→₽400/), price: -400,
      expect: body => assert.equal(body.amount, 1),
      verify: (_b, _a, _r, d) => { assert.equal(d.money, 400); assert.equal(d.supplies, -1); },
      done: () => notice(s, /已兑换.*400/), next: make };
    if (kind === 'lab') {
      if (s.result.actions?.length) {
        // The same element returns from confirm to preview after a write.
        // Separate only the next deliberate preview from the prior gesture.
        await s.page.waitForTimeout(650);
        const first = s.result.actions[0];
        assert.equal(first.counts.businessPosts, 1);
        assert.deepEqual(ledger(s), first.committed);
        s.result.secondLabPreviewGap = s.at() - first.taps.at(-1).at;
      }
      await s.tap(button(s.page, /刷新\s*₽800/), 'lab-refresh-preview');
      return { action: 'profile/town/unique-lab/refresh', control: button(s.page, /确认\s*₽800/), price: 800,
        verify: (b, a, _r, d) => {
          assert.equal(d.money, -800);
          assert.equal(a.profile.refresh - b.profile.refresh, 1);
          assert(a.profile.lab);
        },
        done: () => notice(s, /已刷新未锁定槽位/), next: make };
    }
    if (kind === 'coins') {
      if (s.result.actions?.length) {
        // The preview itself reuses the submit button. Mark the separate
        // gesture before preview, not just before the following confirmation.
        await s.page.waitForTimeout(650);
        const first = s.result.actions[0];
        assert.equal(first.counts.businessPosts, 1);
        assert.deepEqual(ledger(s), first.committed);
        s.result.secondCoinPreviewGap = s.at() - first.taps.at(-1).at;
      }
      await s.tap(button(s.page, /^小硬币盒/), 'coin-preview');
      return { action: 'profile/hub-mart/buy', control: button(s.page, /再点确认购买\s*₽1,300/), price: 1300,
        expect: body => assert(body.entryId === 'hub_coin_case_small' && body.quantity === 1),
        verify: (b, a, _r, d) => {
          assert.equal(d.money, -1300);
          assert.equal(a.profile.hubBag.coinCases.small, (b.profile.hubBag?.coinCases?.small ?? 0) + 1);
        },
        done: () => notice(s, /已购入小硬币盒/), next: make };
    }
    const area = fromPC ? activeDialog(s) : s.page;
    if (kind === 'pc-berry') return { action: 'profile/town/buy-berry', control: button(area, /^\+3果\s*₽750$/),
      price: 750, expect: body => assert.equal(body.quantity, 3),
      verify: (_b, _a, _r, d) => { assert.equal(d.money, -750); assert.equal(d.berries, 3); },
      done: () => notice(s, /3 颗|3颗|树果.*3|树果.*入仓/), next: make };
    return { action: 'profile/bakery/bake', control: button(area, '+1').first(), price: 500,
      expect: (body, b) => assert(body.stat === 'hp' && body.treatId === 'cupcake' && tag(body.monUid) === b.profile.pc[0].uid),
      verify: (b, a, _r, d) => {
        assert.equal(d.money, -500);
        assert.equal(d.berries, -2);
        assert.equal(a.profile.pc[0].hpIv, b.profile.pc[0].hpIv + 1);
        assert.deepEqual(d.pc, { added: [], removed: [] });
      },
      done: () => notice(s, /\+1\s*IV|IV.*\+1/), next: make };
  };
  return make();
}

async function rest(s, kind) {
  const dlg = activeDialog(s);
  const next = () => afterDialog(s);
  if (kind === 'trade' || kind === 'redraw') {
    const all = kind === 'redraw';
    await s.tap(button(s.page, '神秘人'), 'open-trade');
    if (all) await s.tap(button(dlg, '免费全队重抽'), 'redraw-confirmation');
    return { action: 'runs/reststop-randoman-trade', price: all ? 0 : 1000,
      control: button(dlg, all ? '确认全换' : /交换/).first(),
      expect: (body, b) => {
        assert.equal(body.nodeId, s.nodeId);
        assert.equal(!!body.fullPartySwap, all);
        if (!all) assert.equal(tag(body.giveMonUid), b.run.party[0].uid);
      },
      verify: (b, a, _reply, d) => {
        if (all) {
          assert.equal(d.run.money, 0);
          assert.equal(d.run.spent, 0);
        } else spend(d, 1000, true);
        assert.deepEqual(a.run.traded, [s.nodeId]);
        assert.equal(a.run.party.length, b.run.party.length);
        assert.notDeepEqual(a.run.party, b.run.party);
      },
      done: () => dlg.waitFor({ state: 'hidden' }), next };
  }
  if (kind === 'phone') {
    await s.tap(s.page.getByRole('tab', { name: '培育电话' }), 'open-phone');
    // A missing local sprite falls back to its dex number. The candidate
    // remains a real button in the phone grid in either visual state.
    const control = s.page.locator('main div.grid.grid-cols-3 > button');
    await control.waitFor();
    assert.equal(await control.count(), 1);
    assert.equal(ledger(s).profile.pc.length, 1);
    assert(await control.isEnabled());
    await s.page.getByText('₽1200', { exact: true }).waitFor();
    s.result.phoneCandidate = { count: 1, sprite: await control.locator('img').count() > 0 };
    return { action: 'runs/daycare-phone', price: 1200, control,
      expect: (body, b) => assert(body.nodeId === s.nodeId && tag(body.monUid) === b.profile.pc[0].uid),
      verify: (b, a, _reply, d) => {
        spend(d, 1200, true);
        assert.equal(d.run.team.added.length, 1);
        assert.deepEqual(a.run.called, [s.nodeId]);
        assert.equal(a.run.party.at(-1).species, b.profile.pc[0].species);
      },
      done: () => notice(s, /已召唤/), next };
  }
  const courier = kind === 'courier';
  await s.tap(s.page.getByRole('tab', { name: courier ? '道具快递' : '招式教学' }), courier ? 'open-courier' : 'open-tutor');
  const control = button(s.page.locator('main'), /^₽[\d,]+$/).and(s.page.locator(':enabled')).first();
  const price = Number((await control.innerText()).replace(/\D/g, ''));
  assert(price > 0);
  let target;
  return { action: courier ? 'runs/courier-order' : 'runs/tutor-move', control, price,
    expect: (body, b) => {
      assert.equal(body.nodeId, s.nodeId);
      if (!courier) assert.equal(tag(body.monUid), b.run.party[0].uid);
      target = courier ? body.itemKey : body.moveId;
      assert(target);
    },
    verify: (b, a, _r, d) => {
      spend(d, price, true);
      if (courier) {
        // Initial courierOrder is explicitly null. The shared projection
        // records a digest of its JSON encoding, including the word null.
        assert.equal(b.run.courier, tag(JSON.stringify(null)));
        assert.equal(b.run.orderItem, undefined);
        assert.equal(b.run.orderCount, undefined);
        assert.deepEqual(b.run.ordered, []);
        assert(a.run.courier && a.run.courier !== b.run.courier);
        assert.deepEqual(a.run.ordered, [s.nodeId]);
        assert.equal(a.run.orderItem, target);
        assert.equal(a.run.orderCount, 1);
        assert.deepEqual(a.run.bag, b.run.bag);
      } else {
        assert(!b.run.party[0].pp.some(([id]) => id === target));
        assert.equal(a.run.party[0].pp.filter(([id]) => id === target).length, 1);
      }
    },
    done: () => notice(s, courier ? /已订购/ : /已学会/), next };
}

export async function service(s, kind) {
  if (town.includes(kind)) return local(s, kind);
  const type = station.includes(kind) ? 'RESTSTOP' : room[kind];
  assert(type);
  const { hashSeed } =
    kind === 'trade' || kind === 'redraw'
      ? await import('../../packages/rogue-core/src/index.ts')
      : { hashSeed: null };
  const opening = await start(s, (r, p, node) => {
    const subType = type === 'RESTSTOP' ? (kind === 'phone' ? 'DAYCARE' : 'FULL') : undefined;
    Object.assign(node, { roomType: type, subType });
    r.money = 15000;
    r.rivalEncounterStages = [];
    r.activeCharms = [];
    r.activeCurses = [];
    if (kind === 'phone') p.hubUpgrades = [...new Set([...p.hubUpgrades, 'hub_daycare_phone'])];
    if ((kind === 'trade' || kind === 'redraw') && hashSeed) {
      let attempt = 0;
      const getNodeSeed = () =>
        node.rngSeed !== undefined ? `${r.seed}-s${r.stage}-r${node.rngSeed}` : `${r.seed}-s${r.stage}-${node.id}`;
      while (hashSeed(`${getNodeSeed()}-reststop-randoman-roll`) % 3 !== 0 && attempt < 50) {
        r.seed = `${r.seed}-${attempt++}`;
      }
    }
    if (kind === 'heal') r.party[0].currentHp = 1;
    return ['controlled first reachable ' + type, '15000 adventure gold, no rivals, charms or curses',
      ...(kind === 'phone' ? ['daycare phone unlocked in DAYCARE reststop'] : kind === 'heal' ? ['lead at 1 HP'] : [])];
  });
  const next = () => safariBuy(s);
  if (kind === 'passage') {
    const tile = s.page.locator('main button[style*="left:"][style*="top:"]').nth(opening.run.nodes.findIndex(n => n.id === s.nodeId));
    const branch = opening.selectableNodeIds.length > 1;
    const control = branch ? button(s.page, '通过') : tile;
    if (branch) {
      const offset = s.result.apiRequests.length;
      await s.tap(tile, 'preview-passage');
      await control.waitFor();
      assert(!s.result.apiRequests.slice(offset).some(r => r.action === 'runs/enter-node'));
      await s.shot('preview-passage');
    }
    return { action: 'runs/enter-node', control,
      expect: body => assert.equal(body.nodeId, s.nodeId),
      verify: (_b, a, response, d) => {
        assert.equal(a.run.current, s.nodeId);
        assert.equal(a.run.active, null);
        assert.equal(d.run.rooms, 1);
        assert.deepEqual(d.run.completed.added, [s.nodeId]);
        assert(response.selectable?.length);
      },
      done: () => map(s).waitFor(), next };
  }
  const data = await enter(s, opening, 'service');
  if (station.includes(kind)) return rest(s, kind);
  if (kind === 'quiz') {
    await s.tap(s.page.locator('main .wf-panel.divide-y button').first(), 'select-quiz-option');
    const control = button(s.page, /^确认提交/);
    await control.waitFor();
    return { action: 'runs/gameshow-answer',
      control,
      expect: body => assert(body.nodeId === s.nodeId && /^opt_\d+$/.test(body.optionId)),
      verify: (b, a, _r, d) => {
        assert(['won_round', 'lost'].includes(a.run.quiz.status));
        assert.equal(a.run.quiz.wins, Number(a.run.quiz.status === 'won_round'));
        assert.equal(a.run.quiz.round, a.run.quiz.wins);
        assert.equal(d.run.money, 0);
        assert.deepEqual(a.run.bag, b.run.bag);
      },
      done: () => notice(s, /^(答对|全胜|答错)$/), next };
  }
  if (kind === 'honey') {
    await s.tap(button(s.page, '方块'), 'bait');
    await s.tap(button(s.page, /^水(?:系)?$/), 'water');
    return { action: 'runs/honey-tree-bait', control: button(s.page, /涂抹 ₽600/), price: 600,
      expect: body => assert(body.nodeId === s.nodeId && body.targetTypes?.join() === 'Water'),
      verify: (b, a, _r, d) => {
        spend(d, 600);
        assert(!b.run.paidBait && a.run.paidBait && a.run.honey);
        assert.equal(a.run.baitRolls, b.run.baitRolls + 1);
        assert.deepEqual(a.run.bait, ['Water']);
      }, next };
  }
  if (kind === 'heal') {
    const control = button(s.page, /满血 ₽/);
    const price = Number((await control.innerText()).replace(/\D/g, ''));
    assert([375, 500].includes(price));
    return { action: 'runs/boss-prep-heal', control, price,
      verify: (b, a, _r, d) => {
        spend(d, price);
        assert.equal(b.run.party[0].hp, 1);
        assert.equal(a.run.party[0].hp, a.run.party[0].maxHp);
      }, next };
  }
  assert.equal(kind, 'intel');
  const scout = target => {
    const lead = target === 'lead', price = lead ? 300 : 500;
    return { action: 'runs/sign-buy-intel', price, distinct: true,
      control: button(s.page, lead ? /侦察守关者与首发/ : /侦察守关者与王牌/),
      expect: body => assert.equal(body.target, target),
      verify: (_b, a, _r, d) => {
        spend(d, price);
        assert.deepEqual(a.run.scout, lead ? ['lead'] : ['lead', 'ace']);
      },
      next: async current => {
        if (current) await enter(s, current, 'resume-intel');
        await nextFrame(s);
        assert.deepEqual(ledger(s).run.scout, ['lead']);
        return scout('ace');
      } };
  };
  return scout('lead');
}
