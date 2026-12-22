// V4 controls the opening pool only. Every result comes from a real field tap.
// No injected random values. A normal full box rejects the throw before payment.
import assert from 'node:assert/strict';
import { tag } from './harness.mjs';
import { ledger } from './action-state.mjs';
import { button, nextFrame, start } from './run-recovery-state.mjs';
import { safariBuy, screen } from './action-economy.mjs';
import { reviewRelease } from './action-release-dialog.mjs';

const full = { regular: [810, '常规仓'], legend: [210, '传说仓'], unique: [210, '独特仓'], exotic: [120, '异域仓'] };
const field = s => s.page.locator('main .cursor-crosshair');
const sprite = s => field(s).locator(':scope > div.will-change-transform').first();
const target = 'swp_b03_aim';

function install(p, kind, reserve = false) {
  const bucket = kind.replace(/^full-/, '');
  const legend = bucket === 'legend';
  const exotic = bucket === 'exotic';
  const area = legend ? 'legends_cave' : 'grass';
  const ivs = { hp: 20, atk: 20, def: 20, spa: 20, spd: 20, spe: 20 };
  const mon = { uid: target, speciesId: legend ? 'mewtwo' : 'eevee', dexNum: legend ? 150 : 133,
    name: legend ? 'Mewtwo' : 'Eevee', nature: 'Bold', ability: legend ? 'Pressure' : 'Run Away',
    ivs, shiny: kind === 'throw', isLegendary: legend, priority: 10, caughtAt: new Date().toISOString() };
  if (bucket === 'unique' || exotic) {
    mon.isUniqueVariant = true;
    mon.uniqueMeta = { uniqueId: 'b03-collection', titleZh: '伊布', rarity: exotic ? 'EXOTIC' : 'RARE',
      exoticAbility: 'Run Away', exoticMoveIds: ['tackle'] };
  }
  if (full[bucket]) {
    const [capacity] = full[bucket];
    const { priority: _priority, ...record } = mon;
    // The existing regular starter remains in its own slot.
    const retained = bucket === 'regular' ? 1 : 0;
    assert.equal(p.safariMons.length, 1);
    assert(!p.safariMons[0].isLegendary && !p.safariMons[0].uniqueMeta && !p.safariMons[0].isUniqueVariant);
    for (let i = retained; i < capacity; i++) p.safariMons.push({
      ...record, uid: 'pc_b03_' + i, pokeball: 'poke-ball' });
  }
  p.hubUpgrades = [...new Set([...(p.hubUpgrades ?? []), 'hub_safari_legends'])];
  p.safariBag.master = 2;
  p.safariBag.razz = 2;
  p.safariWildPool = [mon];
  p.safariOverworld = { area, roamingUids: [target], alertByUid: { [target]: 40 },
    fledUids: [], berryCalmedUids: [] };
  if (kind === 'roll-high') p.safariOverworld.alertByUid[target] = 85;
  if (kind === 'paid' || reserve) {
    p.safariWildPool.push({ ...mon, uid: 'swp_b03_fled' });
    p.safariOverworld.fledUids.push('swp_b03_fled');
  }
  return ['controlled pool and wandering session', 'master x2, razz x2, legends cave available',
    ...(reserve ? ['one same-area reserve in fled list'] : []),
    ...(full[bucket] ? [bucket + ' capacity ' + full[bucket][0]] : [])];
}

// The visible roamer ignores pointer events. Require the actual field, and
// never synthesize a click on the actor or bypass a blocking UI element.
async function aim(s, empty = false) {
  const end = s.at() + 8000;
  while (s.at() < end) {
    const point = await sprite(s).evaluate((el, empty) => {
      const owner = el.closest('.cursor-crosshair');
      const f = owner.getBoundingClientRect();
      const b = el.getBoundingClientRect();
      const cx = Math.round(b.left + b.width / 2), cy = Math.round(b.top + b.height / 2);
      const spots = empty ? [[0.15, 0.3], [0.85, 0.3], [0.15, 0.75], [0.85, 0.75]].map(([dx, dy]) =>
        [Math.round(f.left + f.width * dx), Math.round(f.top + f.height * dy)]) : [[cx, cy]];
      for (const [x, y] of spots) {
        if (empty && Math.hypot(cx - x, cy - y) < 110) continue;
        if (document.elementFromPoint(x, y) === owner && Number(getComputedStyle(el).opacity) > 0) return { x, y };
      }
      return null;
    }, empty);
    if (point) return point;
    await nextFrame(s);
  }
  throw new Error('No visible field target');
}
async function preflight(s, label, empty, message) {
  const state = ledger(s), offset = s.result.api.length;
  const at = s.at(), point = await aim(s, empty);
  await s.page.touchscreen.tap(point.x, point.y);
  s.result.steps.push({ action: label, at, ...point });
  await s.page.getByText(message).first().waitFor();
  await s.shot(label);
  assert.deepEqual(ledger(s), state);
  assert.equal(s.result.api.slice(offset).filter(r => r.method === 'POST').length, 0);
}

async function refresh(s, paid) {
  const control = paid ? s.page.getByTitle(/花费 ₽300 刷新漫游宝可梦/) : button(s.page, /^传说\s*\(/);
  return { action: 'profile/safari/refresh-field', control, price: paid ? 300 : 0,
    expect: body => assert(body.paid === paid && body.area === (paid ? 'grass' : 'legends_cave')),
    verify: (b, a, _reply, changes) => {
      assert.equal(changes.money, paid ? -300 : 0);
      assert.deepEqual(b.profile.safariBag, a.profile.safariBag);
      assert.deepEqual(b.profile.wild, a.profile.wild);
      assert.equal(a.profile.overworld.area, paid ? 'grass' : 'legends_cave');
      assert.equal(a.profile.overworld.fled.length, 0);
      assert.equal(a.profile.overworld.roaming.length, paid ? 2 : 0);
    },
    done: () => s.page.getByText(paid ? /花费 ₽300 刷新了一批/ : /传说洞窟暂无/).first().waitFor(),
    next: () => safariBuy(s) };
}

async function makeSpace(s, category) {
  const [capacity, label] = category;
  await screen(s, '电脑', 'make-room');
  const tab = s.page.getByRole('tab', { name: new RegExp('^' + label.slice(0, 2)) });
  if (await tab.getAttribute('aria-selected') !== 'true') await s.tap(tab, 'choose-full-box');
  await s.page.getByText(label.slice(0, 2) + ' ' + capacity + '/' + capacity, { exact: true }).waitFor();
  await s.tap(s.page.locator('main button.wf-card-interactive').filter({ hasText: /120$/ }).first(), 'select-latest');
  const dialog = s.page.getByRole('dialog').last();
  const review = await reviewRelease(s, button(dialog, '放生'), 'make-room', 'free-slot');
  assert.equal(review.preview.bucket, label.slice(0, 2));
  assert.equal(review.preview.place, capacity);
  const removed = tag('pc_b03_' + (capacity - 1));
  return { action: 'profile/pc-release', control: review.control,
    expect: body => assert.equal(tag(body.uid), removed),
    verify: (b, a, _reply, d) => {
      assert.deepEqual(d.pc.removed, [removed]);
      assert.equal(d.money, 0);
      assert.deepEqual(a.profile.safariBag, b.profile.safariBag);
      assert.deepEqual(a.profile.wild, b.profile.wild);
    },
    done: async () => {
      await review.dialog.waitFor({ state: 'hidden' });
      await dialog.waitFor({ state: 'hidden' });
    },
    next: () => targetAction(s, 'throw') };
}

export async function safariAction(s, kind, { reserve = false } = {}) {
  if (reserve) assert.equal(kind, 'throw');
  let originalSpecies, targetSpecies;
  await start(s, (_r, p) => {
    originalSpecies = [...p.safariSpeciesIds];
    const notes = install(p, kind, reserve);
    targetSpecies = p.safariWildPool[0].speciesId;
    return notes;
  });
  // Existing achievements.ts MISC_UPDATE is evaluated only on a profile
  // read. Predict from the original guest and verified catch, never the
  // returned list of completed quests. Require the exact species set too.
  s.safariReadBackfill = (state, profile) => {
    const caught = s.result.actions.some(t => t.action === 'profile/safari/throw' &&
      t.posts[0]?.business?.result === 'caught');
    const species = new Set(originalSpecies);
    if (caught) species.add(targetSpecies);
    assert.deepEqual(profile.safariSpeciesIds.toSorted(), [...species].sort());
    if (caught && originalSpecies.length === 1 && species.size === 2 &&
      !state.profile.completed.includes('first_adventure')) return 'first_adventure';
  };
  return targetAction(s, kind, reserve);
}

async function targetAction(s, kind, reserve = false) {
  await screen(s, '原野', 'safari');
  if (['paid', 'free'].includes(kind)) return refresh(s, kind === 'paid');
  await sprite(s).waitFor();
  const category = full[kind.replace(/^full-/, '')];
  const item = kind === 'feed' ? 'razz' : kind.startsWith('roll') ? 'safari' : 'master';
  if (item === 'master') {
    await s.tap(button(s.page, /大师球/), 'select-master');
    await preflight(s, 'empty-field', true, /请点击宝可梦投球/);
    await preflight(s, 'aim-master', false, /再点一次「.+」确认投掷大师球/);
  } else if (item === 'razz') await s.tap(button(s.page, /蔓莓果/), 'select-berry');
  const reason = category ? new RegExp('电脑' + category[1] + '已满') : undefined;
  return { action: 'profile/safari/throw', control: field(s), point: () => aim(s),
    reject: category ? 400 : undefined, reason, retryAfterRelease: !!category,
    expect: body => {
      assert.equal(body.item, item);
      if (item === 'safari' && body.accuracy === 'miss') assert(!body.targetUid);
      else assert(body.targetUid === target);
      if (item === 'master') assert.equal(body.accuracy, 'excellent');
    },
    verify: (b, a, reply, changes) => {
      const before = b.profile, after = a.profile;
      assert.deepEqual(after.safariBag, { ...before.safariBag, [item]: before.safariBag[item] - 1 });
      assert.equal(changes.money, 0);
      assert.deepEqual(a.run, b.run);
      if (item === 'master') assert.equal(reply.result, 'caught');
      if (item === 'razz') assert.equal(reply.result, 'calmed');
      if (item === 'safari') assert(['miss', 'caught', 'fled', 'broke_free'].includes(reply.result));
      if (reply.result === 'caught') {
        assert.equal(reply.refund, 0);
        assert.deepEqual(changes.wild.removed, [tag(target)]);
        if (reserve) {
          assert.equal(before.wild.length, 2);
          assert.deepEqual(after.wild, [before.wild[1]]);
          assert.deepEqual(after.overworld.fled, [tag('swp_b03_fled')]);
        } else assert.equal(after.wild.length, 0);
        assert.equal(after.overworld.roaming.length, 0);
        assert.equal(changes.pc.added.length, 1);
        assert.equal(changes.pc.removed.length, 0);
        const saved = after.pc.find(m => m.uid === changes.pc.added[0]);
        assert.equal(reply.upgradedPc, true);
        assert.equal(reply.caught, saved.uid);
        assert.equal(saved.iv, before.wild[0].iv);
        assert.equal(saved.shiny, before.wild[0].shiny);
        assert.equal(changes.shiny, Number(saved.shiny));
      } else {
        assert.deepEqual(before.wild, after.wild);
        assert.deepEqual(before.pc, after.pc);
        if (reply.result === 'calmed') {
          assert.deepEqual(after.overworld.calmed, [tag(target)]);
          assert.deepEqual(after.overworld.alert, [[tag(target), 15]]);
        }
        if (reply.result === 'fled') assert.deepEqual(after.overworld.fled, [tag(target)]);
        if (reply.result === 'broke_free') assert.deepEqual(after.overworld.roaming, [tag(target)]);
      }
    },
    done: () => s.page.getByText(reason ?? (kind === 'feed' ? /蔓莓果吸引停下/ :
      kind.startsWith('roll') ? /收服|挣脱|偏了一点|受惊钻进/ : /已收录入电脑/)).first().waitFor(),
    next: () => category ? makeSpace(s, category) : safariBuy(s) };
}

// The supplemental field probes use the same starting pool as V4.
export { install as installPool };
