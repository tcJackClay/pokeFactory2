// B03 §6.3. Controlled opening pool only, using the existing V4 installer.
// All later mutations must originate from the rendered game and local service.
import assert from 'node:assert/strict';
import { tag } from './harness.mjs';
import { start, button } from './run-recovery-state.mjs';
import { ledger } from './action-state.mjs';
import { screen } from './action-economy.mjs';
import { installPool } from './action-safari.mjs';
import { actor, fieldButtons, freeContact, lawn } from './action-field-point.mjs';

export const throwName = 'profile/safari/throw';
export const refreshName = 'profile/safari/refresh-field';
export const target = 'swp_b03_aim';
export const second = 'swp_b03_next';

// This fixture's second regular roamer is specifically Pikachu. A normal PC
// intake keeps the caught species in the dex and stores its egg species.
// Compare the unredacted request UID in memory only, before checking the tag.
export function expectedPcSpecies(uid, source) {
  if (uid !== second) return source.species;
  assert.equal(source.uid, tag(second));
  assert.equal(source.species, 'pikachu');
  return 'pichu';
}

export async function openPool(s, { reserve = false, two = false, insufficient = false,
  completed = false, high = false, full = false, roster = false } = {}) {
  assert(!(reserve && two) && (!insufficient || reserve));
  let registered;
  await start(s, (_run, p) => {
    const notes = installPool(p, high ? 'roll-high' : full ? 'full-regular' : 'throw', reserve);
    registered = [...p.safariSpeciesIds];
    if (two) {
      const extra = { ...p.safariWildPool[0], uid: second, speciesId: 'pikachu',
        name: 'Pikachu', dexNum: 25, ability: 'Static', shiny: false,
        ivs: { hp: 15, atk: 16, def: 17, spa: 18, spd: 19, spe: 20 } };
      p.safariWildPool.push(extra);
      p.safariOverworld.roamingUids.push(second);
      p.safariOverworld.alertByUid[second] = 40;
      notes.push('another visibly distinct roamer, separate IV and UID');
    }
    if (roster) {
      for (let n = 0; n < 14; n++) {
        const uid = 'swp_b03_list_' + n;
        p.safariWildPool.push({ ...p.safariWildPool[0], uid, shiny: false });
        p.safariOverworld.fledUids.push(uid);
      }
      notes.push('14 additional same-area roster entries for a real scrollable list');
    }
    if (insufficient) {
      p.money = 299;
      notes.push('299 coins for a 300-coin refresh');
    }
    if (completed) {
      // The lookup-conflict case checks exact ledger immutability on every
      // GET. Remove the ordinary independent eligibility transition from its
      // fixture without claiming anything or editing a receipt.
      p.completedQuests = [...new Set([...(p.completedQuests ?? []), 'first_adventure'])];
      assert(!p.claimedQuests?.includes('first_adventure'));
      notes.push('first_adventure already eligible, unclaimed');
    }
    return notes;
  });
  s.result.actions ??= [];
  s.safariReadBackfill = (state, profile) => {
    const species = new Set(registered);
    for (const t of s.result.actions) {
      if (t.action !== throwName || t.posts[0]?.business?.result !== 'caught') continue;
      // Same-ID archive restore intentionally discards this capture.
      if (t.restoreVerified) continue;
      const caught = t.posts[0].business.caught;
      const saved = state.profile.pc.find(m => m.uid === caught);
      if (two && t.posts[0].delta.wild.removed.includes(tag(second))) {
        const source = t.before.profile.wild.find(m => m.uid === tag(second));
        assert(source && saved);
        assert.equal(saved.species, expectedPcSpecies(second, source));
        species.add('pikachu');
        species.add('pichu');
      } else if (saved) species.add(saved.species);
    }
    assert.deepEqual(profile.safariSpeciesIds.toSorted(), [...species].sort());
    if (registered.length === 1 && species.size > 1 && !state.profile.completed.includes('first_adventure'))
      return 'first_adventure';
  };
  await screen(s, '原野', 'enter-field');
  await actor(s).first().waitFor();
  const state = ledger(s).profile;
  assert.equal(state.safariBag.master, 2);
  assert.equal(state.safariBag.safari, 3);
  assert.equal(state.safariBag.razz, 2);
  assert.equal(state.money, insufficient ? 299 : 1000);
  assert.equal(state.wild.length, 1 + Number(two || reserve) + (roster ? 14 : 0));
  assert.deepEqual(state.overworld.roaming, (two ? [target, second] : [target]).map(tag).sort());
  assert.deepEqual(state.overworld.fled, roster ?
    Array.from({ length: 14 }, (_, i) => tag('swp_b03_list_' + i)).sort() :
    reserve ? [tag('swp_b03_fled')] : []);
  assert.equal(await actor(s).count(), 1 + Number(two));
  s.fieldOffset = s.result.apiRequests.length;
}

// The navigation tab can be active while the field chunk is still loading.
// For a restored roster also require a visible sprite or its numbered fallback.
// No image, character identifier or save content is recorded by this helper.
export async function confirmFieldReady(s, profile, restored) {
  const ready = s.result.recoveredField = { at: s.at(), expected: Number(restored) };
  assert(await lawn(s).isVisible());
  assert.equal(await actor(s).count(), ready.expected);
  if (restored) {
    assert.deepEqual(profile.overworld.roaming, [tag(target)]);
    assert.equal(profile.wild.find(m => m.uid === tag(target))?.species, 'eevee');
    const marker = await s.page.waitForFunction(() => {
      const field = document.querySelector('main .cursor-crosshair');
      const sprite = field?.querySelector(':scope > .will-change-transform > .will-change-transform > :first-child');
      if (!sprite?.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false;
      const b = sprite.getBoundingClientRect();
      if (!b.width || !b.height || !field.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)))
        return false;
      if (sprite instanceof HTMLImageElement)
        return sprite.alt === 'eevee' && sprite.complete && sprite.naturalWidth > 0 ? 'sprite' : false;
      return sprite.textContent.trim() === '#133' ? 'number' : false;
    });
    try { ready.presentation = await marker.jsonValue(); }
    finally { await marker.dispose(); }
    assert(['number', 'sprite'].includes(ready.presentation));
    ready.originalMemberVisible = true;
  }
  ready.actors = await actor(s).count();
  assert.equal(ready.actors, ready.expected);
  ready.checkedAt = s.at();
  s.save();
}

export async function prepareMaster(s, options) {
  await openPool(s, options);
  await s.tap(button(s.page, /大师球/), 'master-selected');
  await freeContact(s, 'distant-grass-no-write', { empty: true }, /点空地不消耗精灵球/);
  await freeContact(s, 'aim-first', {}, /再点一次「伊布」确认投掷大师球/);
}

export function masterSpec(s, uid = target) {
  return {
    action: throwName, control: lawn(s),
    expect: body => {
      assert.equal(body.item, 'master');
      assert.equal(body.targetUid, uid);
      assert.equal(body.accuracy, 'excellent');
    },
    verify(b, a, reply, d) {
      const base = b.profile, after = a.profile, source = tag(uid);
      assert.deepEqual(a.run, b.run);
      assert.deepEqual(after.safariBag, { ...base.safariBag, master: base.safariBag.master - 1 });
      assert.deepEqual([d.money, d.supplies, d.berries], [0, 0, 0]);
      assert.deepEqual(d.wild, { added: [], removed: [source] });
      assert.deepEqual(after.wild, base.wild.filter(x => x.uid !== source));
      assert.deepEqual(d.pc, { added: [reply.caught], removed: [] });
      assert.deepEqual(after.pc.filter(m => m.uid !== reply.caught), base.pc);
      const old = base.wild.find(m => m.uid === source), added = after.pc.find(m => m.uid === reply.caught);
      assert(old && added);
      assert.deepEqual([added.species, added.iv, added.shiny, added.ball],
        [expectedPcSpecies(uid, old), old.iv, old.shiny, 'master-ball']);
      assert.equal(d.shiny, Number(old.shiny));
      assert.equal(reply.result, 'caught');
      assert(reply.upgradedPc && reply.refund === 0);
      assert.deepEqual(after.overworld.roaming, base.overworld.roaming.filter(id => id !== source));
      assert.deepEqual(after.overworld.fled, base.overworld.fled);
      assert.deepEqual(after.overworld.calmed, base.overworld.calmed.filter(id => id !== source));
      assert.deepEqual(after.overworld.alert, base.overworld.alert.filter(([id]) => id !== source));
    },
  };
}

export function refreshSpec(s, area, paid, control = fieldButtons(s).refresh) {
  const grass = area === 'grass';
  return {
    action: refreshName, control, price: paid ? 300 : 0,
    expect: body => {
      assert.equal(body.paid, paid);
      assert.equal(body.area, area);
    },
    verify(b, a, _reply, d) {
      assert.equal(d.money, paid ? -300 : 0);
      assert.deepEqual(a.run, b.run);
      for (const name of ['wild', 'pc', 'safariBag', 'hubBag', 'supplies', 'claimed'])
        assert.deepEqual(a.profile[name], b.profile[name]);
      assert.equal(a.profile.overworld.area, area);
      assert.deepEqual(a.profile.overworld.fled, []);
      assert.deepEqual(a.profile.overworld.roaming, grass ? b.profile.wild.map(x => x.uid).sort() : []);
    },
    done: () => paid ? lawn(s).getByText(/花费 ₽300 刷新了一批/).first().waitFor()
      : grass ? actor(s).first().waitFor() : lawn(s).getByText(/传说洞窟暂无/).first().waitFor(),
  };
}
