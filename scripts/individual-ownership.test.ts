import assert from 'node:assert/strict';
import test from 'node:test';
import { acceptsBattleFaints, countBattleFaints } from '../packages/game-engine/src/battleFaints.js';
import { checkAndMarkPartnerFainted, validPartnerTransition } from '../packages/game-engine/src/partnerIdentity.js';
import { insertSafariEntry } from '../packages/game-engine/src/safariPool.js';
import { createRogueMon, evolveRogueMon, getSpeciesLineageIds } from '../packages/battle-adapter/src/index.js';
import { ACHIEVEMENTS_CATALOG, evaluateQuestUnlocks, getSafariRoamingEntries } from '../packages/rogue-core/src/index.js';
import type {
  PlayerProfile, RunState, SafariOverworldAreaState, SafariWildPoolEntry, SafariZoneArea,
} from '../packages/shared/src/index.js';

const mon = (uid: string, iv = 12) => createRogueMon({
  uid, speciesId: 'treecko', level: 18, fixedIv: iv, customMoves: ['Pound'], rng: () => .5,
});
function partyRun(badges = 4) {
  return {
    initialStarterUid: 'a', initialStarterSpeciesId: 'treecko', badges, stats: { partnerFainted: false },
    party: [mon('b', 5), mon('a')],
  } as unknown as RunState;
}
const unlocks = (run: RunState) => evaluateQuestUnlocks(
  ACHIEVEMENTS_CATALOG.filter(q => ['care_tactics', 'smart_tactics'].includes(q.id)),
  new Set(), 'EARN_BADGE', run, { getSpeciesLineageIds },
).map(q => q.questId);

for (const badges of [4, 8]) {
  test('C03 ' + badges + ' badges require the actual initial partner, including after evolution', () => {
    const run = partyRun(badges);
    const expected = badges === 4 ? ['care_tactics'] : ['care_tactics', 'smart_tactics'];
    assert.deepEqual(unlocks(run), expected);
    const evolved = structuredClone(run.party);
    assert(evolveRogueMon(evolved[1], 'grovyle'));
    assert(validPartnerTransition(run, evolved));
    run.party = evolved;
    checkAndMarkPartnerFainted(run, [{ ...evolved[0], currentHp: 0 }, evolved[1]], ['b']);
    assert.deepEqual(unlocks(run), expected, 'the other fainted member is not the starter');
    const lost = { ...run, party: [evolved[0]] };
    assert.deepEqual(unlocks(lost), []);
    assert.deepEqual(unlocks({ ...lost, initialStarterUid: undefined }), expected, 'legacy membership');
    checkAndMarkPartnerFainted(run, evolved, ['a']);
    assert.deepEqual(unlocks(run), [], 'revival cannot erase a KO');
    checkAndMarkPartnerFainted(run, evolved, []);
    assert.equal(run.stats.partnerFainted, true);
  });
}

test('C03 only the bound individual can keep its identity and a known absence cannot be reversed', () => {
  const run = partyRun();
  const [b, a] = run.party;
  assert(!validPartnerTransition(run, [a, a]));
  assert(!validPartnerTransition(run, [b, { ...b, uid: a.uid }]));
  assert(!validPartnerTransition(run, [b], a));
  assert(!validPartnerTransition({ ...run, party: [b] }, [a, b]));
  assert(!validPartnerTransition({ ...run, initialStarterUid: '' }, [b]));
  assert(validPartnerTransition(run, [b, mon('new')], mon('new')));
  checkAndMarkPartnerFainted(run, [{ ...b, currentHp: 0 }, a]);
  assert(!run.stats.partnerFainted);
  checkAndMarkPartnerFainted(run, [b, { ...a, currentHp: 0 }]);
  assert(run.stats.partnerFainted);
  const old = { ...partyRun(), initialStarterUid: undefined };
  checkAndMarkPartnerFainted(old, [{ ...b, currentHp: 0 }, a]);
  assert(old.stats.partnerFainted);
});

test('C03 optional list validates all visible new KOs, preserves revivals and never changes scoring', () => {
  const { party } = partyRun();
  const [b, a] = party;
  const after = [{ ...b, currentHp: 0 }, a];
  assert(acceptsBattleFaints(party, after, 1, ['b']));
  assert(acceptsBattleFaints(party, after, 1, undefined));
  assert(acceptsBattleFaints(party, after, 2, ['a', 'b']));
  assert.equal(countBattleFaints(party, after, 1), 1);
  assert.equal(countBattleFaints(party, after, 2), 2);
  for (const invalid of [null, 'b', {}, ['a'], ['other'], [null], [''], [], ['b', 'b'], ['b', 'other']]) {
    assert(!acceptsBattleFaints(party, after, Array.isArray(invalid) ? invalid.length : 1, invalid));
  }
  for (const invalid of [undefined, -1, '1', null, 0, 2, 1.5]) {
    assert(!acceptsBattleFaints(party, after, invalid, ['b']));
  }
  assert(acceptsBattleFaints(after, after, 0, []));
  assert(acceptsBattleFaints(after, after, 1, ['b']));
  const down = after.map(m => ({ ...m, currentHp: 0 }));
  assert(acceptsBattleFaints(down, down, 0, []));
  assert(!acceptsBattleFaints(down, down, 1, ['a']));
  const joined = [a, mon('caught')];
  assert(acceptsBattleFaints(party, joined, 1, ['b'], 'caught', 2));
  assert(!acceptsBattleFaints(party, joined, 1, ['caught'], 'caught', 2));
  assert(!acceptsBattleFaints(party, joined, 1, ['b'], 'caught', 6));
});

const wild = (uid: string, isLegendary: boolean, priority = 12) => ({
  uid, isLegendary, priority,
} as SafariWildPoolEntry);
function field(ids: string[]): SafariOverworldAreaState {
  return { roamingUids: ids, alertByUid: { e0: 10, e1: 35 }, fledUids: ['fled'], berryCalmedUids: ['e0', 'e1'] };
}
for (const [area, capacity, slots] of [
  ['grass', 30, 5], ['grass', 50, 8], ['legends_cave', 10, 5],
] as const) {
  for (const mode of ['active', 'inactive', 'off-field', 'fled'] as const) {
    test('C03 safari ' + area + ' ' + capacity + ' ' + mode + ' removes only the evicted UID', () => {
      const legendary = area === 'legends_cave';
      const other: SafariZoneArea = legendary ? 'grass' : 'legends_cave';
      const active = mode === 'inactive' ? other : area;
      const items = Array.from({ length: capacity }, (_, i) => wild('e' + i, legendary, i));
      const current = field(items.slice(0, slots + 1).map(m => m.uid)
        .filter(id => mode === 'active' || mode === 'inactive' || id !== 'e1').slice(0, slots));
      if (mode === 'fled') current.fledUids!.push('e1');
      const adjacent = { roamingUids: ['other'], alertByUid: { other: 25 }, fledUids: ['out'] };
      const profile = {
        hubUpgrades: capacity === 50 ? ['hub_safari_expand'] : [],
        safariWildPool: [wild('other', !legendary, 5), ...items],
        safariOverworld: {
          area: active, ...structuredClone(active === area ? current : adjacent),
          roamingByArea: { [area]: structuredClone(current), [other]: structuredClone(adjacent) },
        },
      } as PlayerProfile;
      insertSafariEntry(profile, wild('incoming', legendary));
      const expected = current.roamingUids.filter(id => id !== 'e1');
      if (mode === 'active') expected.unshift('incoming');
      const ow = profile.safariOverworld!;
      const saved = ow.roamingByArea![area]!;
      assert.deepEqual(saved.roamingUids, expected);
      assert.deepEqual(saved.alertByUid, { e0: 10 });
      assert.deepEqual(saved.berryCalmedUids, ['e0']);
      assert.deepEqual(saved.fledUids, ['fled']);
      assert.deepEqual(ow.roamingByArea![other], adjacent);
      assert.deepEqual(ow.roamingUids, active === area ? expected : ['other']);
      assert.deepEqual(ow.alertByUid, active === area ? { e0: 10 } : { other: 25 });
      assert.equal(profile.safariWildPool!.length, capacity + 1);
      assert.deepEqual(profile.safariWildPool!.slice(0, 4).map(m => [m.uid, m.priority]),
        [['incoming', 12], ['other', 5], ['e0', 0], ['e2', 1]]);
      assert(!profile.safariWildPool!.some(m => m.uid === 'e1'));
    });
  }
}

for (const [area, capacity, slots] of [
  ['grass', 30, 5], ['grass', 50, 8], ['legends_cave', 10, 5], ['legends_cave', 10, 8],
] as const) {
  for (const state of ['missing', 'empty', 'invalid']) {
    test('C03 V12 ' + area + ' ' + slots + ' holds visible reserve positions for ' + state + ' session', () => {
      for (const mode of ['visible', 'hidden', 'vacant', 'inactive', 'all-fled']) {
        const legendary = area === 'legends_cave';
        const other: SafariZoneArea = legendary ? 'grass' : 'legends_cave';
        const active = mode !== 'inactive';
        const count = mode === 'vacant' ? slots - 2 : capacity;
        const evicted = mode === 'hidden' ? slots + 1 : 1;
        const items = Array.from({ length: count }, (_, i) => wild('e' + i, legendary, i === evicted ? 0 : 12));
        const ids = items.map(m => m.uid);
        const current = field(state === 'invalid' ? ['missing', 'other'] : []);
        if (state === 'missing') delete (current as { roamingUids?: string[] }).roamingUids;
        if (mode === 'all-fled') current.fledUids = [...ids];
        const adjacent = field(['other']);
        adjacent.fledUids = ['out'];
        const p = {
          money: 517, hubUpgrades: slots === 8 ? ['hub_safari_expand'] : [],
          safariWildPool: [wild('other', !legendary), ...items],
          safariOverworld: {
            area: active ? area : other, ...structuredClone(active ? current : adjacent),
            roamingByArea: { [area]: structuredClone(current), [other]: structuredClone(adjacent) },
          },
        } as PlayerProfile;
        const shown = () => getSafariRoamingEntries(p).map(e => e.uid);
        const before = mode === 'all-fled' ? [] : ids.slice(0, slots);
        assert.deepEqual(shown(), active ? before : ['other']);
        insertSafariEntry(p, wild('incoming', legendary));
        const saved = p.safariOverworld!;
        assert.equal(p.money, 517);
        assert.deepEqual(saved.roamingByArea![other], adjacent);
        assert.deepEqual(p.safariWildPool!.map(m => m.uid), [
          'incoming', 'other', ...ids.filter((_, i) => count < capacity || i !== evicted),
        ]);
        const keep = (uid: string) => count < capacity || uid !== 'e' + evicted;
        const expected = before.filter(keep);
        if (expected.length < slots) expected.unshift('incoming');
        const cached = saved.roamingByArea![area]!;
        assert.deepEqual(cached.alertByUid, keep('e1') ? { e0: 10, e1: 35 } : { e0: 10 });
        assert.deepEqual(cached.berryCalmedUids, ['e0', 'e1'].filter(keep));
        assert.deepEqual(cached.fledUids, current.fledUids!.filter(keep));
        if (active) {
          assert.deepEqual(shown(), expected, mode);
          assert.deepEqual(saved.roamingUids, expected);
          assert.deepEqual(cached.roamingUids, expected);
          assert.deepEqual(saved.alertByUid, cached.alertByUid);
          assert.deepEqual(saved.berryCalmedUids, cached.berryCalmedUids);
          assert.deepEqual(saved.fledUids, cached.fledUids);
        } else {
          assert.deepEqual(cached.roamingUids, current.roamingUids);
          assert.deepEqual(shown(), ['other']);
          assert.deepEqual(saved.roamingUids, adjacent.roamingUids);
        }
      }
    });
  }
}
