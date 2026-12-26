import assert from 'node:assert/strict';
import test from 'node:test';
import { randomBytes } from 'node:crypto';
import { createTestGameServer, FileBackedLocalStore } from './testStoreHelper.js';
import { ACTION_ROUTES } from '../packages/shared/src/actions.js';
import {
  resolveSafariThrowGrade, SAFARI_MAX_EXCELLENT_IN_WINDOW,
} from '../packages/rogue-core/src/safariThrowGuard.js';
import { resolvedThrowRating } from '../apps/web/src/utils/throwRating.js';

const swipe = { speed: 1.4, angleDeg: 92, curvature: 26, durationMs: 220 };

test('an excellent claim limited to great shows the final grade and actual curve multiplier', () => {
  const graded = resolveSafariThrowGrade({
    claimed: 'excellent', item: 'safari', swipe, curve: true, now: 60_000,
    state: { lastThrowAt: 0, recentGrades: Array(SAFARI_MAX_EXCELLENT_IN_WINDOW).fill('excellent') },
  });
  assert.equal(graded.grade, 'great');
  assert.deepEqual(resolvedThrowRating({
    accuracy: graded.grade, throwMultiplier: 1.25 * graded.curveMult, curveMult: graded.curveMult,
  }), { ratingLabel: '曲线球 Great! ×1.375', ratingTone: 'mint' });
});

test('no speculative multiplier for missing or missed throws, Master Ball is guaranteed', () => {
  assert.equal(resolvedThrowRating({}), null);
  assert.equal(resolvedThrowRating({ accuracy: 'miss' }), null);
  assert.equal(resolvedThrowRating({ accuracy: 'excellent' }), null);
  assert.equal(resolvedThrowRating({ accuracy: 'excellent' }, true)?.ratingLabel, '大师球 · 必定收服');
});

test('nice and straight throws have no curve tag, curved excellent retains all three decimals', () => {
  const graded = resolveSafariThrowGrade({
    claimed: 'excellent', item: 'ball', curve: true, now: 60_000, state: undefined,
  });
  assert.equal(resolvedThrowRating({ accuracy: graded.grade, throwMultiplier: 1, curveMult: graded.curveMult })?.ratingLabel,
    'Nice! ×1');
  assert.equal(resolvedThrowRating({ accuracy: 'great', throwMultiplier: 1.25 })?.ratingLabel, 'Great! ×1.25');
  assert.equal(resolvedThrowRating({ accuracy: 'excellent', throwMultiplier: 1.55 * 1.1, curveMult: 1.1 })?.ratingLabel,
    '曲线球 Excellent! ×1.705');
});

test('the actual in-memory throw response reports the grade without storing the multiplier', async t => {
  const store = new FileBackedLocalStore(':memory:');
  const app = await createTestGameServer(store, randomBytes(32).toString('hex'));
  t.after(async () => { await app.close(); store.close(); });
  const guest = await app.inject({ method: 'POST', url: '/api/auth/guest', payload: {} });
  const { profile: { id }, authToken } = guest.json();
  const profile = store.get(id)!;
  profile.safariBag = { safari: 1, ultra: 0, great: 0, razz: 0, master: 0 };
  profile.safariWildPool = [{
    uid: 'field', speciesId: 'treecko', dexNum: 252, name: 'Treecko', ability: 'Overgrow', nature: 'Hardy',
    ivs: { hp: 10, atk: 10, def: 10, spa: 10, spd: 10, spe: 10 }, shiny: false, isLegendary: false,
    caughtAt: '2026-10-01T00:00:00Z', priority: 1,
  }];
  profile.safariOverworld = { area: 'grass', roamingUids: ['field'] };
  store.saveProfile(profile);
  const route = ACTION_ROUTES.find(r => r.name === 'profile/safari/throw')!;
  const res = await app.inject({
    method: 'POST', url: route.once.replace(/:profileId|:id/, id),
    headers: { 'x-profile-token': authToken, 'x-action-id': store.actions.revision(id) + '.' + randomBytes(16).toString('hex') },
    payload: { item: 'safari', targetUid: 'field', accuracy: 'excellent', curve: true },
  });
  assert.equal(res.statusCode, 200);
  assert.equal(resolvedThrowRating(res.json())?.ratingLabel, 'Nice! ×1');
  assert.equal(store.get(id)!.safariBag?.safari, 0);
  assert.equal('throwMultiplier' in store.get(id)!, false);
});
