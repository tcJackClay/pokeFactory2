import assert from 'node:assert/strict';
import test from 'node:test';
import { paintScene } from '../apps/web/src/components/battleVfx/motion.ts';
import {
  advanceClock, frameAt, makeScene,
  type CanvasVfxEvent, type Scene, type Target,
} from '../apps/web/src/components/battleVfx/timeline.ts';

const event: CanvasVfxEvent = {
  id: 3, kind: 'impact', side: 'enemy', attackerSide: 'player', attackerSlot: 0, color: '#fb7185',
  impactMs: 195, durationMs: 375,
};
const anchors = new Map([
  ['player-0', { x: 85, y: 140 }], ['player-1', { x: 186, y: 160 }],
  ['enemy-0', { x: 305, y: 70 }], ['enemy-1', { x: 390, y: 85 }],
]);
const targets: Target[] = [
  { side: 'enemy', slot: 0, result: 'hit' },
  { side: 'enemy', slot: 1, result: 'miss' },
  { side: 'player', slot: 1, result: 'immune' },
];

// Observe the actual paint commands without a browser, assets, a save or a game session.
function record(scene: Scene, ms: number) {
  const calls: [string, ...number[]][] = [];
  const stack: number[] = [];
  const state = { globalAlpha: 1 };
  const ctx = new Proxy(state, {
    get(target, key) {
      if (key in target) return Reflect.get(target, key);
      return (...args: number[]) => {
        if (key === 'save') stack.push(target.globalAlpha);
        if (key === 'restore') target.globalAlpha = stack.pop()!;
        if (key === 'arc' || key === 'ellipse') assert.ok(args[2] >= 0);
        if (key === 'ellipse') assert.ok(args[3] >= 0);
        assert.ok(args.every(x => typeof x !== 'number' || Number.isFinite(x)), String(key));
        calls.push([String(key), ...args]);
      };
    },
  }) as CanvasRenderingContext2D;
  paintScene(ctx, scene, ms);
  assert.deepEqual(stack, []);
  assert.equal(state.globalAlpha, 1);
  return calls;
}

test('nominal hit time follows the cue start and only the remainder changes speed', () => {
  const scene = makeScene(event);
  assert.equal(frameAt(scene, 194).landed, false);
  assert.deepEqual(frameAt(scene, 195), { windup: 1, tail: 0, landed: true });
  assert.deepEqual(record(scene, 375), []);
  const a = advanceClock(null, { ...event, startedAt: 5 }, 20, 2);
  assert.equal(a.elapsed, 30);
  const b = advanceClock(a, event, 40, 1);
  assert.equal(b.elapsed, 70);
  assert.equal(advanceClock(b, event, 165, 1).elapsed, 195);
  const skipped = advanceClock(b, event, 51, 'skip');
  assert.equal(advanceClock(skipped, event, 60, 1).elapsed, Infinity);
  assert.equal(advanceClock(skipped, { ...event, id: 4 }, 63, 1).elapsed, 0);
});

test('the same-side support lands on the actual ally, enemy moves reverse direction', () => {
  const scene = makeScene({ ...event, kind: 'buff', targets: [{ side: 'player', slot: 1 }] }, { anchors });
  const [help] = scene.tracks;
  assert.equal(help.result, 'support');
  assert.equal(help.from, anchors.get('player-0'));
  assert.equal(help.to, anchors.get('player-1'));
  assert.deepEqual(record(scene, 200).find(x => x[0] === 'translate'), ['translate', 186, 160]);
  const reverse = makeScene({ ...event, attackerSide: 'enemy', side: 'player', attackerSlot: 1 }, { anchors });
  assert.equal(reverse.tracks[0].from, anchors.get('enemy-1'));
  assert.ok(Math.cos(reverse.tracks[0].angle) < 0);
  assert.deepEqual(record(makeScene({ ...event, targets: [] }), 195), []);
});

test('mixed spread has one wind-up and only the real hit gets an impact ring', () => {
  const scene = makeScene({ ...event, targets, doubles: true }, { anchors });
  const casts = record(scene, 25).filter(([method]) => method === 'ellipse');
  assert.equal(casts.length, 1);
  const rings = (s: Scene) => record(s, 215).filter(([method]) => method === 'ellipse');
  assert.equal(rings(scene).length, 1);
  for (const result of ['blocked', 'miss', 'immune', 'failed'] as const) {
    const noHit = makeScene({ ...event, targets: [{ ...targets[0], result }] });
    assert.equal(rings(noHit).length, 0);
  }
});

test('reduced motion paints a stationary marker only, eco mode removes decorative paths', () => {
  const quiet = makeScene(event, { reducedMotion: true });
  assert.deepEqual(record(quiet, 194), []);
  assert.deepEqual(record(quiet, 196), record(quiet, 305));
  assert.ok(record(makeScene(event, { lowPower: true }), 236).length < record(makeScene(event), 236).length);
});

test('each existing effect is seekable without depending on earlier frames or random state', () => {
  const kinds: CanvasVfxEvent['kind'][] = [
    'impact', 'slash', 'bolt', 'flame', 'wave', 'frost', 'quake', 'orb', 'beam', 'buff',
    'shield', 'heal', 'debuff', 'sig_meteor', 'sig_hyper', 'sig_inferno', 'sig_rift',
    'sig_blades', 'sig_thunder', 'sig_astral', 'sig_combo', 'summon', 'capture', 'shiny', 'status',
  ];
  for (const kind of kinds) {
    const scene = makeScene({ ...event, kind });
    const middle = record(scene, 219);
    assert.ok(middle.some(([name]) => name === 'fill' || name === 'stroke'), kind);
    for (const t of [0, 16, 66, 133, 194, 195, 209, 300, 374]) record(scene, t);
    assert.deepEqual(middle, record(scene, 219));
  }
});

const named: [string, CanvasVfxEvent['kind']][] = [
  ['tackle', 'impact'], ['closecombat', 'sig_combo'], ['gigatonhammer', 'sig_combo'],
  ['hydropump', 'sig_rift'], ['spacialrend', 'sig_rift'], ['dracometeor', 'sig_meteor'],
  ['hyperbeam', 'sig_hyper'], ['thunderbolt', 'bolt'], ['thunder', 'sig_thunder'],
];

test('named trajectories differ geometrically even within the same effect and audio family', () => {
  const marks = new Set<string>();
  for (const [moveId, kind] of named) {
    const common = makeScene({ ...event, kind }, { anchors });
    const special = makeScene({ ...event, kind, moveId }, { anchors });
    const samples = [96, 164, 195, 250, 320];
    const geometry = samples.map(t => record(special, t));
    assert.notDeepEqual(geometry, samples.map(t => record(common, t)), moveId);
    assert.ok(geometry[2].some(([name]) => name === 'fill' || name === 'stroke'), moveId);
    marks.add(JSON.stringify(geometry));
  }
  assert.equal(marks.size, named.length);
});

test('a signature never suggests a hit for a miss, immunity, block or failure', () => {
  for (const [moveId, kind] of named) {
    for (const result of ['miss', 'immune', 'blocked', 'failed'] as const) {
      const rejected = { ...event, kind, targets: [{ side: 'enemy' as const, slot: 1, result }] };
      const plain = makeScene(rejected, { anchors });
      const special = makeScene({ ...rejected, moveId }, { anchors });
      for (const ms of [130, 195, 280]) {
        assert.deepEqual(record(special, ms), record(plain, ms), moveId + ' ' + result);
      }
    }
  }
});

test('both directions and energy-saving settings keep the impact on the intended target', () => {
  for (const [moveId, kind] of named) {
    for (const side of ['player', 'enemy'] as const) {
      const attackerSide = side === 'player' ? 'enemy' : 'player';
      const hit = { ...event, moveId, kind, attackerSide, side, slot: 1, doubles: true, intensity: 'signature' as const };
      const { x, y } = anchors.get(side + '-1')!;
      for (const lowPower of [true, false]) {
        const scene = makeScene(hit, { anchors, lowPower, height: 210 });
        assert.deepEqual(scene.tracks[0].to, { x, y });
        for (const ms of [0, 41, 80, 170, 195, 227, 286, 374]) record(scene, ms);
        const quiet = makeScene(hit, { anchors, lowPower, reducedMotion: true });
        assert.deepEqual(record(quiet, 186), []);
        assert.deepEqual(record(quiet, 198).find(call => call[0] === 'translate'), ['translate', x, y]);
        assert.deepEqual(record(scene, 375), []);
      }
    }
  }
});
