// Frozen pre-fix result files are read-only and may never authorize a pass.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, tag } from './harness.mjs';
import { check } from './run-recovery-state.mjs';

const anchors = {
  'contest-solo-direct': '1797691712092-c75a06',
  'contest-solo-refresh': '1797691725042-219a54',
  'contest-full-direct': '1797691737974-2cb7f2',
  'contest-full-refresh': '1797691748464-8b6a90',
  'ash-refresh-keep': '1797692653784-b24162',
  'ash-refresh-release': '1797692664783-d9e88d',
  'ash-replay-keep': '1797692674866-ed23d4',
  'ash-replay-release': '1797692683215-6dc0b3',
};

function historic(key) {
  assert(Object.hasOwn(anchors, key));
  const build = key.startsWith('ash-') ? '5bb21ece-bd8e48d5b244' : '5bb21ece-38b4485d0e51';
  const run = 'before-' + key + '-' + anchors[key];
  const filename = path.join(ROOT, 'docs/tasks/mobile-B02/evidence', build, run, 'result.json');
  assert.equal(fs.realpathSync(filename), filename);
  const source = fs.readFileSync(filename, 'utf8');
  const record = JSON.parse(source);
  assert(record.probeOnly && record.controlled && record.status === 'passed');
  assert.equal(record.run, run);
  assert.equal(record.build.id, build);
  return { record, reference: { build, run, digest: tag(source) } };
}

export function versusCapture(s, full, actual) {
  const prefix = full ? 'contest-full-' : 'contest-solo-';
  const direct = historic(prefix + 'direct');
  const refresh = historic(prefix + 'refresh');
  const prior = direct.record.diagnostic;
  const interrupted = refresh.record.diagnostic;
  assert.equal(prior.fixtureHash, interrupted.fixtureHash);
  assert.notDeepEqual(prior.pp, interrupted.pp);
  const keys = ['fixtureHash', 'score', 'prize', 'reward', 'hp', 'pp', 'potion', 'items', 'balls',
    'party', 'capturedInTeam', 'safari', 'catches', 'rooms'];
  const select = state => Object.fromEntries(keys.map(key => [key, state[key]]));
  check(s, 'historical-pair', { direct: direct.reference, refreshed: refresh.reference,
    priorDirect: select(prior), priorRefresh: select(interrupted), current: select(actual) });
  assert.deepEqual(select(actual), select(prior), 'Post-fix result differs from the original uninterrupted control');
}

export function versusAsh(s, release, first, final) {
  const suffix = release ? 'release' : 'keep';
  const refresh = historic('ash-refresh-' + suffix);
  const replay = historic('ash-replay-' + suffix);
  for (const row of [refresh, replay]) {
    assert.deepEqual(row.record.fixture, s.result.fixture);
    assert.equal(row.record.log.visible235, true);
    assert.equal(row.record.deltas.first.money, 320);
    assert.equal(row.record.deltas.first.fainted, 1);
    assert.equal(row.record.deltas.first.ashes, -1);
  }
  assert.equal(refresh.record.deltas.again.money, 320);
  assert.equal(replay.record.replay.repeat.money, 320);
  const oldFirst = replay.record.states.first;
  assert.equal(oldFirst.money, first.money);
  assert.equal(oldFirst.party[0].hp, first.party[0].hp);
  assert.deepEqual(oldFirst.party[0].moves, first.party[0].moves);
  check(s, 'historical-ash', { refreshed: refresh.reference, replay: replay.reference,
    historicSecondClaim: refresh.record.deltas.again, historicSecondRequest: replay.record.replay.repeat,
    visible235Before: true, visible235Now: s.result.log.visible235,
    current: { prize: first.money - 1100, afterContinue: final.money - first.money, spent: 1 - final.ashes,
      fainted: final.fainted, wins: final.won, rooms: final.rooms } });
}
