// V5. Pin exact members before the confirmation UI is shown. A cancelled
// confirmation must not change a row or generate a business request.
import assert from 'node:assert/strict';
import { tag } from './harness.mjs';
import { ledger } from './action-state.mjs';
import { button, nextFrame, start } from './run-recovery-state.mjs';
import { safariBuy, screen } from './action-economy.mjs';
import { reviewRelease } from './action-release-dialog.mjs';

const uid = n => 'pc_b03_release_' + n;
const held = 'leftovers';
const member = (id, points, options) => ({
  uid: uid(id), speciesId: 'eevee', dexNum: 133, name: 'Eevee', nature: 'Bold', ability: 'Run Away',
  pokeball: 'poke-ball', isLegendary: false, shiny: false, caughtAt: new Date().toISOString(),
  ivs: { hp: points, atk: points, def: points, spa: points, spd: points, spe: points }, ...options,
});

function setup(run, p, kind) {
  if (kind === 'party') {
    const extra = structuredClone(run.party[0]);
    Object.assign(extra, { uid: uid(1), item: held });
    run.party.push(extra);
    return ['one additional living party member carrying Leftovers, release the second'];
  }
  assert.equal(p.safariMons.length, 1);
  const leader = p.safariMons[0];
  p.preferredStarterUid = leader.uid;
  p.preferredStarterSpeciesId = leader.speciesId;
  const second = member(1, 15, { item: held });
  p.safariMons.push(second);
  if (kind === 'cleanup') {
    // The only two eligible low-IV members are 2 and 3.
    p.safariMons.push(member(2, 8), member(3, 9), member(4, 31),
      member(5, 1, { shiny: true }), member(6, 1, { customMoveIds: ['tackle'] }), member(7, 1));
    p.preferredDaycarePartnerUid = uid(7);
    p.preferredDaycarePartnerId = 'eevee';
  }
  return [kind === 'cleanup' ? 'two low-IV targets, protected leader, partner, shiny, custom, held and best' :
    'one additional PC member with Leftovers'];
}

async function cancel(s, opener, kind) {
  const before = ledger(s), mark = s.result.api.length, request = s.result.apiRequests.length;
  const modal = await reviewRelease(s, opener, kind, 'preview-release');
  await s.shot('release-exact-selection');
  await s.tap(modal.cancel, 'cancel-release');
  await modal.dialog.waitFor({ state: 'hidden' });
  await opener.waitFor();
  await nextFrame(s);
  const writes = s.result.api.slice(mark).filter(r => r.method === 'POST').length;
  assert.equal(writes, 0);
  assert.equal(s.result.apiRequests.slice(request).filter(r => r.method === 'POST').length, 0);
  assert(await opener.evaluate(el => document.activeElement === el));
  assert.deepEqual(ledger(s), before);
  s.result.cancel = { at: s.at(), writes, unchanged: true };
  await s.shot('release-cancelled');
  return reviewRelease(s, opener, kind, 'preview-again');
}

export async function release(s, kind) {
  const bulk = kind === 'cleanup', party = kind === 'party';
  await start(s, (run, p) => setup(run, p, kind));
  const dialog = s.page.getByRole('dialog').last();
  if (party) {
    await s.tap(button(s.page, '整备'), 'open-preparation');
    await s.tap(button(dialog, /^#\d+/).nth(1), 'select-second-member');
    await s.tap(dialog.getByText(/^培养!?$/), 'open-training');
  } else {
    await screen(s, '电脑', 'pc');
    if (!bulk) {
      const selected = s.page.locator('main button').filter({ hasText: /伊布/ }).filter({ hasText: /90$/ });
      await selected.first().waitFor();
      assert.equal(await selected.count(), 1);
      await s.tap(selected, 'open-pc-member');
    }
  }
  const opener = bulk ? button(s.page, '全仓清理重复') : button(dialog, '放生');
  const { control, dialog: review } = await cancel(s, opener, kind);
  const expected = (bulk ? [2, 3] : [1]).map(id => tag(uid(id))).sort();
  return { control, action: party ? 'runs/release-mon' : bulk ? 'profile/pc-cleanup-duplicates' : 'profile/pc-release',
    expect: body => {
      if (bulk) {
        assert.deepEqual(body.actionExpected.removeUids.map(tag).sort(), expected);
        assert.equal(body.actionExpected.refundMoney, 300);
      } else assert.equal(tag(party ? body.monUid : body.uid), expected[0]);
    },
    verify: (b, a, reply, change) => {
      const members = party ? change.run.team : change.pc;
      assert.deepEqual(members.removed.toSorted(), expected);
      assert.deepEqual(members.added, []);
      const old = party ? b.run.party : b.profile.pc;
      const saved = party ? a.run.party : a.profile.pc;
      assert.deepEqual(saved, old.filter(m => !expected.includes(m.uid)));
      assert.equal(a.profile.lead, b.profile.lead);
      assert.equal(a.profile.daycare, b.profile.daycare);
      assert.equal(change.money, bulk ? 300 : 0);
      assert.equal(change.run.money, 0);
      if (bulk) {
        assert.deepEqual(reply.removed, expected);
        assert.equal(reply.removedCount, 2);
        assert.equal(reply.refund, 300);
        assert.deepEqual(b.profile.hubBag, a.profile.hubBag);
      } else {
        assert.equal(reply.returned, held);
        const bag = state => (party ? state.run.bag : state.profile.hubBag).heldItems ?? {};
        assert.deepEqual(bag(a), { ...bag(b), [held]: (bag(b)[held] ?? 0) + 1 });
      }
      if (party) assert.deepEqual(b.profile.pc, a.profile.pc);
      else assert.deepEqual(b.run, a.run);
    },
    done: async () => {
      await review.waitFor({ state: 'hidden' });
      if (bulk) await s.page.getByText(/已清理 2 只.*300/).first().waitFor();
      else if (party) {
        await dialog.getByText(/已放生原第\s*2\s*位.*退回背包.*现查看第\s*1\s*位/).waitFor();
        await s.shot('returned-held-item');
        await s.tap(button(dialog, '关闭'), 'close-party');
      } else {
        await dialog.waitFor({ state: 'hidden' });
        await s.page.getByText(/已放生原常规仓第\s*2\s*位\s*伊布。图鉴保留。吃剩的东西已退回城镇背包/).first().waitFor();
      }
    },
    next: () => safariBuy(s) };
}
