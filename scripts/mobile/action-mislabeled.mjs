// B03 / V2, issue 25 only. Independent supplement to the 340 regular cases.
// node --import tsx scripts/mobile/action-mislabeled.mjs --build=5bb21ece-d8a3c7793edc
// Add --smoke for temporary evidence. --list is offline.
// Only the original guest's local marker action name is changed. No fabricated
// reply, direct business replay, SQL write, credential export or saved request.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { getBuildInfo, runScenario, tag, withMobileLab } from './harness.mjs';
import { assertReviewSequence, assertVisitor as boundVisitor, confirmReads, matchesApi, pendingReference,
  receiptProof, responseFor, urlFor, writesSince } from './observation.mjs';
import { verifyBuild } from './action-commit.mjs';
import { assertVisitor, perform, readPair, refresh } from './action-control.mjs';
import { fresh, safariBuy } from './action-economy.mjs';
import { watchAction } from './action-network.mjs';
import { actions, checkAction, requestProof, revisionTag } from './action-protocol.mjs';
import { assertTemporaryDatabase, ledger, receipt } from './action-state.mjs';
import { button } from './run-recovery-state.mjs';

const original = 'profile/safari/buy-item';
const mislabeled = 'profile/safari/throw';
const message = '无法确认上次结果，请核对已保存进度。';
const screens = [{ width: 360, height: 640 }, { width: 390, height: 844 }];
const review = [checkAction, 'profile', 'runs/current'];
const unknownNotice = page => page.getByRole('status').getByText(message, { exact: true });
const recheck = page => button(page, '同步存档');

function summary(state) {
  assert.equal(state.run, null);
  return { money: state.profile.money, units: state.profile.safariBag.safari };
}

async function balance(s, spec, state, money, units) {
  const expected = { money, units };
  assert.deepEqual(ledger(s), state);
  assert.deepEqual(summary(state), expected);
  const displayed = await spec.ui(state);
  assert.deepEqual(displayed, expected);
  return { at: s.at(), saved: expected, displayed };
}

// The page handle closes over the original credential in this tab. It never
// returns the credential, localStorage keys, original marker or any save data.
export async function sessionGuard(s, source = original, replacement = mislabeled) {
  assert(actions.has(source) && actions.has(replacement) && source !== replacement);
  const { page, visitor, origin, result } = s;
  assert(result.controlled && /^guest_[a-f0-9]{12}$/.test(visitor) && tag(visitor) === result.guest);
  assert.equal(page.context().pages().length, 1);
  assertTemporaryDatabase(s.lab);
  const handle = await page.evaluateHandle(({ visitor, origin, original, mislabeled }) => {
    const token = localStorage.getItem('rogue_profile_token');
    const prefix = 'rogue_pending_action:';
    const guest = prefix + encodeURIComponent(visitor) + ':';
    const current = () => location.origin === origin && location.hostname === '127.0.0.1' &&
      localStorage.getItem('rogue_profile_id') === visitor && !!token &&
      localStorage.getItem('rogue_profile_token') === token;
    return ({ operation, key, sent }) => {
      if (!current() || (sent !== undefined && sent !== token)) return false;
      const keys = Object.keys(localStorage).filter(k => k.startsWith(prefix));
      if (operation === 'empty') return keys.length === 0;
      if (!/^[0-9a-f]{32}[.][0-9a-f]{32}$/.test(key) || keys.length !== 1 || keys[0] !== guest + key) return false;
      const name = keys[0];
      const read = () => JSON.parse(localStorage.getItem(name));
      const exact = (entry, action) => !!entry && Object.keys(entry).sort().join() === 'action,actionId' &&
        entry.actionId === key && entry.action === action;
      if (operation === 'mutate') {
        const before = read();
        if (!exact(before, original)) return false;
        localStorage.setItem(name, JSON.stringify({ ...before, action: mislabeled }));
      }
      return current() && exact(read(), mislabeled);
    };
  }, { visitor, origin, original: source, mislabeled: replacement });
  return {
    async verify(stage, operation, key, req) {
      boundVisitor(page, visitor);
      const sent = req?.headers()['x-profile-token'];
      if (req) assert(sent);
      const ok = await handle.evaluate((check, args) => check(args), { operation, key, sent });
      assert(ok, 'Guest, credential, or exact pending marker changed unexpectedly');
      result.conflict.guard.push({ stage, at: s.at(), ownerStable: true, credentialStable: true,
        requestTokenMatches: req ? true : undefined, pending: operation === 'empty' ? 0 : 1 });
    },
    dispose: () => handle.dispose(),
  };
}

async function droppedPurchase(s, spec) {
  const { page, result } = s;
  const watch = await watchAction(s, spec, 'lost');
  const { t } = watch;
  try {
    t.unitPrice = spec.price;
    t.uiBefore = result.conflict.initial.displayed;
    t.taps.push({ action: 'confirm', at: s.at() });
    const [req] = await Promise.all([
      page.waitForEvent('requestfailed', { predicate: r => matchesApi(r, s, original, 'once') }),
      s.tap(spec.control, 'buy-once'),
      watch.started(),
    ]);
    const post = t.posts[0];
    assert.equal(post.http, 200);
    assert.equal(post.receipt.outcome, 'APPLIED');
    assert(post.dropped && post.dispatchedAt >= post.receivedAt);
    assert.equal(await req.response(), null);
    await page.getByRole('alert').filter({ hasText: '存档待同步' }).getByText(/重新开始|重打/).waitFor();
    await recheck(page).and(page.locator(':enabled')).waitFor();
    await watch.pending(true);
    assert.deepEqual(summary(t.committed), { money: 850, units: 4 });
    result.conflict.beforeCheck = { at: s.at(), saved: summary(t.committed), receipt: post.receipt };
    await s.shot('committed-reply-lost');
    return req;
  } finally { await watch.close(); }
}

export async function recover(s, guard, ref, committed, saved, source = original, replacement = mislabeled) {
  assert(actions.has(source) && actions.has(replacement) && source !== replacement);
  const { page, result } = s;
  const { conflict } = result;
  const start = result.apiRequests.length;
  const match = urlFor(s, review);
  const trace = conflict.reviewEvents = [];
  const failures = [];
  const record = (kind, req) => {
    const name = review.find(action => matchesApi(req, s, action));
    if (name) trace.push(kind + ' ' + name);
  };
  const sent = req => record('request', req);
  const received = res => record('response', res.request());
  // Pause each outbound read only long enough to observe the marker. Do
  // not advance, repair, forge or retry any request or response.
  const verifyStillPending = async route => {
    try {
      const req = route.request();
      const name = review.find(action => matchesApi(req, s, action));
      assert(name);
      await guard.verify('before-' + name, 'present', ref.key, req);
      assert.deepEqual(receipt(s, ref.key, source), saved);
      assert.deepEqual(ledger(s), committed);
      await route.fallback();
    } catch (error) {
      failures.push(error);
      await route.abort().catch(() => {});
    }
  };
  await page.route(match, verifyStillPending);
  page.on('request', sent);
  page.on('response', received);
  try {
    const [check, profile, current] = await Promise.all([
      ...review.map(action => page.waitForResponse(responseFor(s, action))),
      unknownNotice(page).waitFor(),
      readPair(s, 'conflict-double-read', () => s.tap(recheck(page), 'manual-check-once'), committed),
    ]);
    if (failures.length) throw failures[0];
    assertReviewSequence(trace, true);
    writesSince(result, start, { business: [], checks: 1 });
    const request = check.request();
    const lookup = requestProof({ action: replacement, protocol: 'check', visitor: s.visitor,
      body: request.postDataJSON(), headers: request.headers(), original: ref.key });
    // This is the only exceptional 409 in this script. A regular lookup
    // must still meet action-protocol.mjs's ordinary 200 contract.
    const proof = receiptProof(request, check, await check.json(), 'ACTION_CONFLICT', ref);
    assert.equal(proof.history, 'unknown');
    assert.equal(revisionTag(proof.current), saved.revision);
    await confirmReads(proof, profile, current);
    assert.deepEqual(receipt(s, ref.key, source), saved);
    assert.deepEqual(ledger(s), committed);
    await recheck(page).waitFor({ state: 'hidden' });
    await guard.verify('after-both-reads', 'empty');
    await assertVisitor(s);
    const pair = result.pairs.at(-1);
    assert.equal(pair.checks, 1);
    assert.equal(pair.revision, saved.revision);
    conflict.lookup = { at: s.at(), action: checkAction, http: check.status(), code: 'ACTION_CONFLICT',
      history: proof.history, key: lookup.key, revision: pair.revision, receiptUnchanged: true,
      verifiedReads: 2, exactMessage: message };
    s.save();
  } finally {
    page.off('request', sent);
    page.off('response', received);
    await page.unroute(match, verifyStillPending);
  }
}

async function exercise(s) {
  const { result, page } = s;
  result.probe = { group: 'V2', kind: 'safari', mode: 'mislabeled', issue: 25, simulatedOnly: true,
    pinned: s.lab.build.id, fault: true, initialFixture: false, sensitive: false };
  const conflict = result.conflict = { original, mislabeled, guard: [] };
  assert(actions.has(original) && actions.has(mislabeled) && original !== mislabeled);
  await fresh(s);
  const spec = await safariBuy(s);
  assert.equal(spec.action, original);
  const guard = await sessionGuard(s);
  try {
    await guard.verify('initial', 'empty');
    conflict.initial = await balance(s, spec, ledger(s), 1000, 3);
    await s.shot('before-first-purchase');
    const offset = result.apiRequests.length;
    const firstRequest = await droppedPurchase(s, spec);
    const first = result.actions[0];
    const saved = first.posts[0].receipt;
    const [lost] = writesSince(result, offset, { business: [original] });
    assert(lost.failedAt !== undefined && first.counts.lostBusinessReplies === 1);
    const key = firstRequest.headers()['x-action-id'];
    assert.equal(tag(key), first.posts[0].key);
    assert.equal(saved.population, first.prior.population + 1);
    await guard.verify('change-only-the-name', 'mutate', key, firstRequest);
    const ref = pendingReference(s, firstRequest, mislabeled);
    assert.deepEqual(receipt(s, key, original), saved);
    await recover(s, guard, ref, first.committed, saved);

    const next = await safariBuy(s);
    conflict.recovered = await balance(s, next, first.committed, 850, 4);
    await s.shot('recovered-before-second-press');
    writesSince(result, offset, { business: [original], checks: 1 });
    // A distinct deliberate input after the restored result is painted.
    await page.waitForTimeout(650);
    const [response] = await Promise.all([
      page.waitForResponse(responseFor(s, original, 'once')),
      perform(s, next, 'single', 'intentional'),
    ]);
    assert.equal(response.status(), 200);
    receiptProof(response.request(), response, await response.json(), 'APPLIED');
    await guard.verify('new-purchase', 'empty', undefined, response.request());
    const second = result.actions[1];
    const later = second.posts[0];
    assert.equal(later.baseRevision, saved.revision);
    assert.notEqual(later.revision, saved.revision);
    assert.notEqual(later.key, first.posts[0].key);
    assert.notEqual(later.nonce, first.posts[0].nonce);
    assert.equal(later.receipt.population, saved.population + 1);
    assert.deepEqual(receipt(s, key, original), { ...saved, revision: later.revision, population: saved.population + 1 });
    conflict.final = await balance(s, next, second.committed, 700, 5);
    const writes = writesSince(result, offset, { business: [original, original], checks: 1 });
    assert.equal(writes[1].failedAt, undefined);
    const sequence = result.apiRequests.slice(offset).filter(r => r.method !== 'GET' || review.includes(r.action));
    assert.deepEqual(sequence.map(row => row.action), [original, ...review, original]);
    conflict.counts = { businessPosts: writes.length, applied: first.counts.applied + second.counts.applied,
      droppedReplies: first.counts.lostBusinessReplies, checks: result.pairs.at(-1).checks,
      profileReads: sequence.filter(r => r.action === 'profile').length,
      currentReads: sequence.filter(r => r.action === 'runs/current').length };
    assert.equal(conflict.counts.applied, 2);
    await assertVisitor(s);
    s.save();
  } finally { await guard.dispose(); }
  await refresh(s, 'final-refresh');
  const pair = result.pairs.at(-1);
  assert.equal(pair.revision, result.actions[1].posts[0].revision);
  assert.deepEqual(result.errors, []);
}

async function main(args) {
  if (args.length === 1 && args[0] === '--list') {
    for (const { width } of screens) console.log('V2 safari-mislabeled ' + width);
    return;
  }
  assert(args.every(a => a === '--smoke' || /^--build=[0-9a-f]{8}-[0-9a-f]{12}$/.test(a)));
  assert.equal(new Set(args).size, args.length);
  const build = getBuildInfo();
  verifyBuild(args, build);
  await withMobileLab({ smoke: args.includes('--smoke') }, async lab => {
    assert(/^http:\/\/127\.0\.0\.1:\d+$/.test(lab.origin));
    assert.deepEqual(lab.build, build);
    for (const viewport of screens) {
      assertTemporaryDatabase(lab);
      assert.deepEqual(getBuildInfo(), build);
      try {
        await runScenario(lab, { task: 'B03', name: 'once-safari-mislabeled-' + viewport.width,
          viewport, video: false, controlled: true }, exercise);
      } catch (error) {
        // A raw Playwright stack could include the URL, request or marker.
        const source = error.stack?.match(/(?:action-[a-z-]+|observation)\.mjs:\d+:\d+/)?.[0];
        console.error('B03 issue 25', viewport.width, error.name, source || 'scenario');
        process.exitCode = 1;
      }
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch(error => {
    console.error(error.name, 'B03 issue 25 did not finish');
    process.exitCode = 1;
  });
}
