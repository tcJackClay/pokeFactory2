import assert from 'node:assert/strict';
import test from 'node:test';
import { insertSafariEntry } from '../packages/game-engine/src/safariPool.js';
import type { PlayerProfile, RunState, SafariWildPoolEntry } from '../packages/shared/src/index.js';
import {
  describeDeparture, nextSafariDeparture, returnsToSafari, safariDepartures,
} from '../apps/web/src/utils/safariDeparture.js';

function member(i: number, legendary = false): SafariWildPoolEntry {
  return {
    uid: String(i), speciesId: 'pikachu', dexNum: 25, name: 'Pikachu', nature: 'Timid',
    ability: 'Static', shiny: true, isLegendary: legendary, caughtAt: '', priority: 12,
    ivs: { hp: 0, atk: 31, def: 25, spa: 14, spd: 8, spe: 9 },
  };
}

function fixture(normal = 30, legends = 10): PlayerProfile {
  return {
    id: 'fixture', hubUpgrades: [], safariWildPool: [
      ...Array.from({ length: normal }, (_, i) => member(i)),
      ...Array.from({ length: legends }, (_, i) => member(100 + i, true)),
    ],
  } as unknown as PlayerProfile;
}

test('a full reserve predicts the same last tie after ageing as the engine, without mutation', () => {
  const p = fixture();
  p.safariWildPool![0].priority = 0;
  p.safariWildPool![4].priority = 1;
  const original = structuredClone(p);
  const preview = nextSafariDeparture(p, false)!;
  assert.equal(preview.uid, '4');
  assert.equal(nextSafariDeparture(p, true)?.uid, '109');
  assert.deepEqual(p, original);
  const after = structuredClone(p);
  insertSafariEntry(after, member(250));
  assert.deepEqual(safariDepartures(p, after), [preview]);
  assert.match(describeDeparture(preview, false), /异色皮卡丘（胆小）将离开。\n个体值.*0\/31\/25\/14\/8\/9/);
  assert.match(describeDeparture(preview, true), /已离开/);
});

test('two simultaneous arrivals in different areas report both actual individuals', () => {
  const p = fixture();
  const after = structuredClone(p);
  insertSafariEntry(after, member(250));
  insertSafariEntry(after, member(251, true));
  assert.deepEqual(safariDepartures(p, after).map(m => m.uid), ['29', '109']);
  assert.deepEqual(safariDepartures(p, { ...after, id: 'different' }), []);
});

test('expanded grass, non-full cave, PC transfers and unrelated updates have no false notices', () => {
  const p = fixture(30, 9);
  p.hubUpgrades = ['hub_safari_expand'];
  assert.equal(nextSafariDeparture(p, false), undefined);
  assert.equal(nextSafariDeparture(p, true), undefined);
  const after = structuredClone(p);
  insertSafariEntry(after, member(252));
  insertSafariEntry(after, member(253, true));
  assert.deepEqual(safariDepartures(p, after), []);
  assert.deepEqual(safariDepartures(after, p), []);
  assert.deepEqual(safariDepartures(after, structuredClone(after)), []);
  const full = fixture(50);
  full.hubUpgrades = p.hubUpgrades;
  assert.equal(nextSafariDeparture(full, false)?.uid, '49');
});

test('releasing a same-species teammate does not return the temporary starter', () => {
  const run = { usedRandomStarter: true, initialStarterUid: 'starter', initialStarterSpeciesId: 'pikachu' } as RunState;
  const mon = { uid: 'starter', speciesId: 'pikachu' } as RunState['party'][number];
  assert.equal(returnsToSafari(run, mon), true);
  assert.equal(returnsToSafari(run, { ...mon, uid: 'other' }), false);
  assert.equal(returnsToSafari({ ...run, randomStarterArchivedToSafari: true }, mon), false);
  assert.equal(returnsToSafari({ ...run, usedRandomStarter: false }, mon), false);
});
