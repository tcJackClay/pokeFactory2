import test from 'node:test';
import assert from 'node:assert/strict';
import { createSpriteWarmup } from '../apps/web/src/utils/spriteWarmup.js';

class FakeImage {
  static images: FakeImage[] = [];
  constructor() { FakeImage.images.push(this); }
  src = '';
  fetchPriority = '';
  naturalWidth = 32;
  onload?: () => void;
  onerror?: () => void;
  finish!: () => void;
  decode = () => new Promise<void>((resolve) => { this.finish = resolve; });
}

const tick = () => new Promise<void>(resolve => setImmediate(resolve));

test('battle preloads deduplicate, wait for decode, retain per owner and retry failures', async (t) => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'Image');
  Object.defineProperty(globalThis, 'Image', { value: FakeImage, configurable: true });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'Image', original);
    else Reflect.deleteProperty(globalThis, 'Image');
  });
  const emitted: string[] = [];
  const bad = new Set<string>();
  const pool = createSpriteWarmup((key, url) => emitted.push(key + url), (url) => bad.add(url), url => bad.has(url));
  const a = { cacheKey: 'back', urls: ['costume.png', 'normal.png'] };
  const b = { cacheKey: 'front', urls: ['front.png'] };
  const done = pool.warm([a, b, a], true);
  const done2 = pool.warm([a], true);
  const imgs = FakeImage.images;
  assert.equal(imgs.length, 2);
  pool.prioritize(a.cacheKey);
  assert.equal(imgs[0].fetchPriority, 'high');
  assert.equal(imgs[1].fetchPriority, 'auto');
  imgs[0].onerror!();
  await tick();
  assert.ok(bad.has('costume.png'));
  assert.equal(imgs[2].src, 'normal.png');
  assert.equal(imgs[2].fetchPriority, 'high');
  imgs[2].onload!();
  await tick();
  assert.equal(pool.ready('back', 'normal.png'), false);
  imgs[2].finish();
  await tick();
  assert.ok(pool.ready('back', 'normal.png'));
  assert.equal(pool.ready('front', 'normal.png'), false);
  done();
  done();
  assert.ok(pool.ready('back', 'normal.png'));
  done2();
  assert.ok(!pool.ready('back', 'normal.png'));
  // A late completion is not retained once its battle has unmounted.
  imgs[1].onload!();
  await tick();
  imgs[1].finish();
  await tick();
  assert.ok(!pool.ready('front', 'front.png'));
  assert.deepEqual(emitted, ['backnormal.png', 'frontfront.png']);
  pool.warm([b], false);
  assert.equal(imgs.length, 4);
});
