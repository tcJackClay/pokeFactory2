import assert from 'node:assert/strict';
import test from 'node:test';
import { createRunSchedule, generateStagePath } from '../packages/rogue-core/src/index.js';
import { getPathPreview, routePreviewText } from '../apps/web/src/components/adventurePathPreview.js';

function stage(seed: string, index: number) {
  const rooms = generateStagePath(seed, index, 5, 'standard', createRunSchedule(seed));
  return new Map(rooms.map(n => [n.id, n]));
}

test('At the honey tree, compare the shortcut and hideout without entering either or losing the shared gym', () => {
  const map = stage('review-1', 2);
  const original = structuredClone(map);
  const rooms = [...map.values()];
  const choices = rooms.find(n => n.roomType === 'HONEY_TREE')!.nextIds;
  const pass = rooms.find(n => n.roomType === 'PASS')!;
  const hideout = rooms.find(n => n.roomType === 'TEAM_HIDEOUT')!;
  const shop = rooms.find(n => n.subType === 'SHOP')!;
  const legend = rooms.find(n => n.roomType === 'LEGENDARY')!;
  const gym = rooms.find(n => n.roomType === 'BOSS')!;
  for (const [pick, next, other, lost] of [[pass, shop, hideout, legend], [hideout, legend, pass, shop]]) {
    const path = getPathPreview(map, choices, pick.id);
    assert(path.hasFork);
    assert(!path.entersOnTap(pick) && !path.entersOnTap(other));
    assert.deepEqual(path.previewIds, new Set([pick.id, next.id, gym.id]));
    assert.deepEqual(path.reachableFutureIds, new Set([pass.id, hideout.id, legend.id, shop.id, gym.id]));
    assert(!path.previewIds?.has(lost.id));
  }
  assert.equal(getPathPreview(map, choices).previewIds, null);
  assert.equal(getPathPreview(map, choices, gym.id).previewIds, null);
  assert.deepEqual(map, original);
});

test('Single shortcut remains direct, ordinary room has its original second tap and locked rooms never enter', () => {
  const map = stage('review-1', 2);
  const pass = [...map.values()].find(n => n.roomType === 'PASS')!;
  const room = map.get(pass.nextIds[0])!;
  assert(getPathPreview(map, [pass.id]).entersOnTap(pass));
  assert(!getPathPreview(map, [room.id]).entersOnTap(room));
  assert(getPathPreview(map, [room.id], room.id).entersOnTap(room));
  assert(!getPathPreview(map, [room.id], pass.id).entersOnTap(pass));
  assert(!getPathPreview(map, [], pass.id).entersOnTap(pass));
});

test('Opening preview keeps every possible exit of the chosen room, including shared branches', () => {
  const map = stage('review-13', 0);
  const starts = [...map.values()].filter(n => n.depth === 0).map(n => n.id);
  const right = map.get('s0-d0-y2')!;
  const path = getPathPreview(map, starts, right.id);
  assert(!path.entersOnTap(right));
  assert.equal(right.nextIds.length, 2);
  assert(right.nextIds.every(id => path.previewIds?.has(id)));
  assert(path.previewIds?.has('s0-d3-y1'));
  assert(!path.previewIds?.has('s0-d1-y0'));
});

test('Wild points are a capped target, including stacked charms, curses and default difficulty', () => {
  const preview = (mode?: string, charms = 0, curses = 0) => routePreviewText({
    activeCharms: Array(charms).fill('charm_wild_count'),
    activeCurses: Array(curses).fill('curse_wild_count'),
  }, mode);
  assert.equal(preview('CALM'), '最多 4 处野生点 · 1 名训练家');
  assert.equal(preview('CALM', 1), '最多 6 处野生点 · 1 名训练家');
  assert.equal(preview(), '最多 5 处野生点 · 2 名训练家');
  assert.equal(preview('AVERAGE', 1), '最多 6 处野生点 · 2 名训练家');
  assert.equal(preview('TOUGH', 3), preview('TOUGH'));
  assert.equal(preview('TOUGH', 1, 3), '最多 5 处野生点 · 2 名训练家');
  assert.equal(preview('CALM', 0, 5), '最多 2 处野生点 · 1 名训练家');
});
