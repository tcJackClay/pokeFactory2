import assert from 'node:assert/strict';
import test from 'node:test';
import { safariRatingPosition } from '../apps/web/src/utils/safariInteraction.js';
import { ReleaseGesture } from '../apps/web/src/utils/releaseGesture.js';
import { checkPartyRelease, checkPcRelease } from '../apps/web/src/utils/releaseResult.js';
import { getSafariRoamingEntries } from '../packages/rogue-core/src/hubUpgrades.js';
import type { RunState } from '../packages/shared/src/run.js';
import type { PlayerProfile, SafariWildPoolEntry } from '../packages/shared/src/types.js';

test('C03 V12 a valid session takes priority over the reserve, even with gaps', () => {
  const safariWildPool = Array.from({ length: 11 }, (_, i) => ({
    uid: '' + i, isLegendary: i === 5,
  })) as SafariWildPoolEntry[];
  const saved = structuredClone(safariWildPool);
  const field = { area: 'grass' as const, roamingUids: ['9', '10', 'missing', '2', '5'], fledUids: ['2'] };
  const active = { safariWildPool, safariOverworld: field };
  const names = (input: Parameters<typeof getSafariRoamingEntries>[0]) =>
    getSafariRoamingEntries(input).map(entry => entry.uid);
  assert.deepEqual(names(active), ['9', '10']);
  assert.deepEqual(names({ ...active, safariOverworld: { ...field, area: 'legends_cave' } }), ['5']);
  assert.deepEqual(names({ safariWildPool }), ['0', '1', '2', '3', '4']);
  for (const roamingUids of [[], ['2', '5', 'missing']]) {
    const fallback = { ...active, safariOverworld: { ...field, roamingUids } };
    assert.deepEqual(names(fallback), ['0', '1', '3', '4', '6']);
    assert.deepEqual(names({ ...fallback, hubUpgrades: ['hub_safari_expand'] }),
      ['0', '1', '3', '4', '6', '7', '8', '9']);
  }
  assert.deepEqual(names({ ...active, safariOverworld: { ...field, fledUids: safariWildPool.map(m => m.uid) } }), []);
  assert.deepEqual(safariWildPool, saved);
  assert.deepEqual(field.roamingUids, ['9', '10', 'missing', '2', '5']);
});

test('C03 V13 long holds and menus never confer pointer authorization, keyboard remains independent', () => {
  const origin = { left: 0, top: 0, right: 60, bottom: 40 };
  const confirm = { left: 70, top: 80, right: 170, bottom: 120 };
  const press = { pointerId: 10, isPrimary: true, button: 0, clientX: 90, clientY: 100, timeStamp: 100 };
  for (const duration of [-1, 0, 90, 599, 600, 601, 2200, NaN]) {
    const g = new ReleaseGesture(origin);
    g.down(press, confirm);
    g.up({ ...press, timeStamp: 100 + duration }, confirm);
    assert.equal(g.consume(1, confirm), duration >= 0 && duration < 600, 'duration ' + duration);
    assert(!g.consume(1, confirm));
  }
  for (const afterUp of [false, true]) {
    const g = new ReleaseGesture(origin);
    g.down(press, confirm);
    if (!afterUp) g.cancel();
    g.up({ ...press, timeStamp: 200 }, confirm);
    if (afterUp) g.cancel();
    assert(!g.consume(1, confirm));
    assert(!g.consume(0, confirm, true));
    assert(g.consume(0, confirm));
    assert(!g.consume(0, confirm));
  }
  const retry = new ReleaseGesture(origin);
  retry.down(press, confirm);
  retry.up({ ...press, timeStamp: 2300 }, confirm);
  assert(!retry.consume(1, confirm));
  retry.down({ ...press, timeStamp: 2600 }, confirm);
  retry.up({ ...press, timeStamp: 2660 }, confirm);
  assert(retry.consume(1, confirm, true));
});

for (const [item, key, slot] of [
  ['Leftovers', 'leftovers', 'heldItems'],
  ['Metal Coat', 'metalcoat', 'heldItems'],
  ['Dragon Scale', 'dragon-scale', 'evoItems'],
  ['Old-Token', 'oldtoken', 'heldItems'],
] as const) {
  test('C03 V13 party return verifies exact original key and table for ' + item, () => {
    const run = {
      initialStarterUid: 'a', party: [{ uid: 'a', item }, { uid: 'b' }],
      bag: { heldItems: { shellbell: 2 }, evoItems: { 'fire-stone': 8 } },
    } as unknown as RunState;
    run.bag[slot]![key] = 99;
    const check = checkPartyRelease(run, run.party[0]);
    const next = structuredClone(run);
    next.party.shift();
    next.bag[slot]![key]++;
    assert(check({ run: next, returnedItem: key }));
    assert(!check({ run: next, returnedItem: 'shellbell' }));
    for (const delta of [-2, -1, 1, NaN]) {
      const wrong = structuredClone(next);
      wrong.bag[slot]![key] += delta;
      assert(!check({ run: wrong, returnedItem: key }));
    }
    const other = slot === 'heldItems' ? 'evoItems' : 'heldItems';
    const moved = structuredClone(next);
    moved.bag[slot]![key]--;
    moved.bag[other]![key] = 100;
    assert(!check({ run: moved, returnedItem: key }));
    const collateral = structuredClone(next);
    collateral.bag.evoItems!['fire-stone']--;
    assert(!check({ run: collateral, returnedItem: key }));
    const swapped = structuredClone(next);
    swapped.bag[slot]![key]--;
    swapped.bag.heldItems!.shellbell++;
    assert(!check({ run: swapped, returnedItem: 'shellbell' }));
  });
}

test('C03 V13 the hub applies its own 99 cap and leaves every other count untouched', () => {
  for (const before of [0, 1, 98, 99]) {
    const profile = {
      money: 800, safariMons: [{ uid: 'a', item: 'Dragon Scale' }, { uid: 'b' }],
      hubBag: { heldItems: { dragonscale: before, shellbell: 2 }, evoItems: { 'dragon-scale': 2 } },
    } as unknown as PlayerProfile;
    const check = checkPcRelease(profile, ['a'], 0, profile.safariMons![0]);
    const next = structuredClone(profile);
    next.safariMons!.shift();
    const expected = Math.min(99, before + 1);
    const apply = () => check({ profile: next, returnedItem: 'Dragon Scale' });
    next.hubBag!.heldItems.dragonscale = expected;
    assert(apply());
    assert(!check({ profile: next, returnedItem: 'dragonscale' }));
    next.hubBag!.heldItems.dragonscale = expected - 1;
    assert(!apply());
    next.hubBag!.heldItems.dragonscale = expected + 1;
    assert(!apply());
    next.hubBag!.heldItems.dragonscale = expected;
    next.hubBag!.evoItems['dragon-scale']++;
    assert(!apply());
    next.hubBag!.evoItems['dragon-scale']--;
    next.hubBag!.heldItems.shellbell--;
    assert(!apply());
  }
});

test('C03 V13 no equipped item on legacy empty tables cannot create stock', () => {
  const run = { party: [{ uid: 'a' }, { uid: 'b' }], bag: {} } as unknown as RunState;
  const check = checkPartyRelease(run, run.party[0]);
  const next = { party: [{ uid: 'b' }], bag: {} };
  assert(check({ run: next, returnedItem: null }));
  assert(!check({ run: next, returnedItem: 'shellbell' }));
  assert(!check({ run: { ...next, bag: { evoItems: { gift: 1 } } }, returnedItem: null }));
});

test('B03 V4 rating chip stays in the field without moving the throw, including hops and short fields', () => {
  for (const width of [290, 330, 360]) for (const height of [286, 380, 580]) {
    for (const textWidth of [42, 80, 90, 144]) for (const x of [0, 12, 44, 50, 88, 100]) {
      for (const y of [0, 18, 24, 50, 76, 92, 100]) {
        const { left, top } = safariRatingPosition(width, height, textWidth, 19, x, y);
        const cx = width * x / 100, cy = height * y / 100;
        assert(left >= 8 && left + textWidth <= width - 8);
        assert(top >= 36 && top + 19 <= height - 8);
        if (cx >= textWidth / 2 + 8 && width - cx >= textWidth / 2 + 8) {
          assert(Math.abs(left + textWidth / 2 - cx) < 0.001);
        } else assert.equal(left, x < 50 ? 8 : width - 8 - textWidth);
        assert(top >= cy + 48 || top + 19 <= cy - 32 + 0.001);
      }
    }
  }
});

test('C03 V13 a party release compares the balance captured before sending', () => {
  const run = { money: 1100, party: [{ uid: 'a' }, { uid: 'b' }], bag: {} } as unknown as RunState;
  const check = checkPartyRelease(run, run.party[0]);
  run.money = 1833;
  const apply = (money?: number) => check({ run: { money, party: [{ uid: 'b' }], bag: {} }, returnedItem: null });
  assert(apply(1100));
  for (const amount of [1099, 1101, 1833, NaN, undefined]) assert(!apply(amount));
});

test('R2-M08 buy-once permanent rare held item stays at stock 1 on PC release receipt', () => {
  const profile = {
    money: 5000,
    safariMons: [{ uid: 'zard1', item: 'Charizardite X' }, { uid: 'pika1' }],
    hubBag: { heldItems: { charizarditex: 1, leftovers: 2 }, evoItems: {} },
  } as unknown as PlayerProfile;
  const check = checkPcRelease(profile, ['zard1'], 0, profile.safariMons![0]);
  const next = structuredClone(profile);
  next.safariMons!.shift();
  // Permanent rare held item stays at 1 (never increments to 2)
  assert(check({ profile: next, returnedItem: 'Charizardite X' }));
  const inflated = structuredClone(next);
  inflated.hubBag!.heldItems.charizarditex = 2;
  assert(!check({ profile: inflated, returnedItem: 'Charizardite X' }));
  const depleted = structuredClone(next);
  depleted.hubBag!.heldItems.charizarditex = 0;
  assert(!check({ profile: depleted, returnedItem: 'Charizardite X' }));
});
