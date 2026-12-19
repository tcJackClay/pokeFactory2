// Only the isolated preview may be observed. Deliberate same-key replays are
// counted separately. Never replay because a transport or response failed.
import assert from 'node:assert/strict';
import * as harness from './harness.mjs';
import { delta, ledger, profileView, receipt, replyView } from './action-state.mjs';
import { actions, checkAction, requestProof, responseProof, revisionTag, stallBody } from './action-protocol.mjs';

const { tag } = harness;
export const blockedRead = { 'timeout-profile': 0, 'timeout-current': 1 };
export const timeoutModes = ['timeout-check', ...Object.keys(blockedRead)];
const localFetch = { maxRedirects: 0, maxRetries: 0 };
const noReceipt = ['auth', 'unforwarded', 'late-request'];
const dropped = ['lost', 'lost-reload', 'lost-check', 'lost-read', 'auth-check', 'offline', 'different-reads', 'restart',
  'different-check', 'lost-reject', ...timeoutModes];
export const ordinary = ['single', 'multi', 'held', 'lost'];
export const unknown = [...dropped, 'unforwarded', 'late-request', 'late-reply', 'slow-body', 'malformed',
  'wrong-id', 'missing-revision', 'missing-state', 'already-applied', 'unmarked409', 'server503'];

function pathOf(s, action, once = true) {
  assert(actions.has(action) || action === checkAction);
  const [root, ...rest] = action.split('/');
  const hasId = (root === 'runs' && rest[0] !== 'start') || root === 'profile';
  return [s.base ?? s.origin, 'api', root, ...(hasId ? [encodeURIComponent(s.visitor)] : []),
    ...(once ? ['once'] : []), ...rest].join('/');
}
function classify(s, req, action) {
  if (req.url() === pathOf(s, checkAction)) return 'check';
  if (req.url() === pathOf(s, action)) return 'once';
  if (req.url() === pathOf(s, action, false)) return 'legacy';
  return 'unexpected';
}

// GET /profile runs the existing MISC_UPDATE before replying. Require a
// known cause and exact quest addition. No claim, reward or other change.
export function afterProfileRead(state, quest) {
  if (!quest) return state;
  assert(['first_adventure', 'shiny_a_day'].includes(quest));
  assert(!state.profile.completed.includes(quest));
  assert(!state.profile.claimed.includes(quest));
  return { ...state, profile: { ...state.profile, completed: [...state.profile.completed, quest].sort() } };
}

export function expectedLedger(t) {
  return t.restoreVerified ? t.before : afterProfileRead(t.committed ?? t.before, t.readBackfill);
}

export function readProjection(s, target, profile, label) {
  const p = target.profile, starter = p.pc[0];
  let quest = s.safariReadBackfill?.(target, profile);
  // A naturally shiny starter is registered on adoption. Its first profile
  // read can mark shiny_a_day available even if an unrelated buy was lost.
  if (p.pc.length === 1 && starter.shiny && starter.uid === p.lead &&
    !p.completed.includes('shiny_a_day')) {
    assert(!quest);
    assert.equal(p.caughtShiny, 0);
    assert(profile.shinySafariSpeciesIds?.includes(starter.species));
    quest = 'shiny_a_day';
  }
  const expected = afterProfileRead(target, quest);
  assert.deepEqual(profileView(profile), expected.profile);
  if (quest) {
    const active = s.result.actions?.at(-1);
    if (active && !active.after && active.readBackfill) assert.equal(active.readBackfill, quest);
    else {
      if (active && !active.after) active.readBackfill = quest;
      (s.result.readBackfills ??= []).push({ label, at: s.at(), quest, stage: 'GET profile',
        before: p.completed, after: expected.profile.completed, claimed: p.claimed,
        money: p.money, supplies: p.supplies, starterShiny: !!starter?.shiny });
    }
  }
  return expected;
}

export function counts(t) {
  const business = t.posts.filter(p => p.protocol === 'once' || p.protocol === 'legacy');
  return {
    uiContacts: t.taps.length, businessPosts: business.length,
    forwarded: business.filter(p => p.forwardedAt !== undefined).length,
    intentionallyReplayed: t.replays?.length ?? 0,
    applied: business.filter(p => p.receipt?.outcome === 'APPLIED' && p.http === 200).length,
    lostBusinessReplies: business.filter(p => p.dropped && p.http !== undefined).length,
    checks: t.posts.filter(p => p.protocol === 'check').length,
    profileReads: t.reads?.filter(r => r.action === 'profile').length ?? 0,
    currentReads: t.reads?.filter(r => r.action === 'runs/current').length ?? 0,
    unclassified: t.posts.filter(p => p.protocol === 'unexpected').length,
  };
}

function changed(value) {
  revisionTag(value);
  return (value[0] === 'a' ? 'b' : 'a') + value.slice(1);
}

// Return counts and booleans only. Skip the existing guest credential and
// avoid reading anything from another browser profile or origin.
async function marker(page, id, action) {
  return page.evaluate(({ id, action }) => {
    let count = 0, minimal = true;
    for (const k of Object.keys(localStorage)) {
      if (k === 'rogue_profile_id' || k === 'rogue_profile_token') continue;
      const raw = localStorage.getItem(k);
      if (!raw || !(k.includes(id) || raw.includes(id))) continue;
      count++;
      try {
        const payload = JSON.parse(raw);
        const values = Object.values(payload);
        minimal &&= values.length === 2 && values.includes(id) && values.includes(action);
      } catch { minimal = false; }
    }
    return { count, minimal };
  }, { id, action });
}

export async function watchAction(s, spec, mode) {
  assert.equal(new URL(s.origin).hostname, '127.0.0.1');
  assert.equal(new URL(s.page.url()).origin, s.origin);
  assert.equal(typeof harness.actionName, 'function', 'A03 protocol observation update required');
  let { page } = s;
  const t = { action: spec.action, mode, at: s.at(), taps: [], posts: [], reads: [], before: ledger(s) };
  (s.result.actions ??= []).push(t);
  const first = Promise.withResolvers(), release = Promise.withResolvers();
  const stalled = Promise.withResolvers(), finishStall = Promise.withResolvers();
  const inspect = () => receipt(s, key, spec.action);
  const pending = async expected => {
    const info = await marker(page, key, spec.action);
    (t.markerChecks ??= []).push({ at: s.at(), ...info });
    assert.equal(info.count, Number(expected));
    assert(info.minimal, 'Pending marker contains fields besides the action and its key');
  };
  const timeout = async (route, step) => {
    step.stalledAt = s.at();
    stalled.resolve(step);
    await finishStall.promise;
    step.cleanedAt = s.at();
    await route.abort('failed').catch(() => {});
  };
  if (mode === 'slow-body') await stallBody(s, pathOf(s, spec.action));
  const base = s.base ?? s.origin;
  assert([s.origin, s.origin + '/rogue'].includes(base));
  const pattern = base + '/api/**';
  const jobs = [], faults = [];
  const apiStart = s.result.api.length;
  let key, seenCheck = 0, damagedRead = false;
  const readPaths = [
    base + '/api/profile/' + encodeURIComponent(s.visitor),
    base + '/api/runs/current/' + encodeURIComponent(s.visitor),
  ];

  async function handle(route) {
    const req = route.request();
    let response;
    try {
      assert.equal(new URL(req.url()).origin, s.origin);
      assert(req.url().startsWith(base + '/api/'));
      const canonical = s.origin + req.url().slice(base.length);
      const fetchOptions = { ...localFetch, ...(s.base ? { url: canonical } : {}) };
      if (req.method() === 'GET') {
        const index = readPaths.indexOf(req.url());
        if (index < 0) return await route.fallback();
        const read = { at: s.at(), action: ['profile', 'runs/current'][index], afterChecks: seenCheck };
        t.reads.push(read);
        response = await route.fetch(fetchOptions);
        read.http = response.status();
        assert.equal(read.http, 200);
        read.revision = revisionTag(response.headers()['x-action-revision']);
        read.receivedAt = s.at();
        if (index === 0) {
          const expected = readProjection(s, expectedLedger(t), (await response.json()).profile, 'watched-read');
          assert.deepEqual(ledger(s), expected);
        }
        if (seenCheck === 1 && blockedRead[mode] === index && !damagedRead) {
          damagedRead = true;
          read.injected = mode;
          return await timeout(route, read);
        }
        if (seenCheck && index === 1 && !damagedRead && ['lost-read', 'different-reads'].includes(mode)) {
          damagedRead = true;
          read.injected = mode;
          if (mode === 'lost-read') return await route.abort('connectionreset');
          const value = response.headers()['x-action-revision'];
          const bad = changed(value);
          read.deliveredRevision = tag(bad);
          return await route.fulfill({ response, headers: { ...response.headers(), 'x-action-revision': bad } });
        }
        return await route.fulfill({ response });
      }
      const protocol = classify(s, req, spec.action);
      const entry = { at: s.at(), method: req.method(), action: harness.actionName(canonical), protocol };
      t.posts.push(entry);
      assert.equal(req.method(), 'POST');
      assert(['check', 'once'].includes(protocol), 'Unrecognized write or old protocol in candidate');
      const isCheck = protocol === 'check';
      assert.equal(entry.action, isCheck ? checkAction : spec.action);
      assert(req.postData(), 'Bodyless business requests must still send {}');
      const body = req.postDataJSON();
      const headers = req.headers();
      const id = isCheck ? body.actionId : headers['x-action-id'];
      Object.assign(entry, requestProof({ action: spec.action, protocol, headers, body,
        visitor: s.visitor, run: t.before.run, original: key }));
      if (isCheck) {
        await pending(true);
        entry.before = inspect();
        seenCheck += 1;
        assert(t.manualChecks >= seenCheck, 'Automatic check could cancel a pending action');
      } else {
        if (key) {
          // Do not let an observation hook hide the very duplicate it is
          // intended to catch. Forward it once and mark the scenario failed.
          entry.duplicate = true;
          entry.sameKey = id === key;
          entry.forwardedAt = s.at();
          response = await route.fetch(fetchOptions);
          entry.http = response.status();
          entry.receivedAt = s.at();
          entry.receipt = receipt(s, id);
          entry.delta = delta(t.before, ledger(s));
          entry.dispatchedAt = s.at();
          faults.push(new Error('Unexpected additional business POST'));
          return await route.fulfill({ response });
        }
        key = id;
        if (spec.expect) spec.expect(body, t.before);
        await pending(true);
        t.prior = inspect();
        assert.equal(t.prior.count, 0);
        assert.equal(entry.baseRevision, t.prior.revision, 'A stale action was sent');
        if (mode === 'unforwarded') {
          entry.dropped = true;
          first.resolve();
          return await route.abort('connectionreset');
        }
        if (mode === 'late-request') {
          first.resolve();
          await release.promise;
        }
      }

      const invalid = isCheck ? mode === 'auth-check' && seenCheck === 1 : mode === 'auth';
      entry.forwardedAt = s.at();
      // Use the original request object exactly once after the UI has timed out.
      // It is kept only in memory and only while holding this isolated route.
      response = mode === 'late-request' && !isCheck
        ? await s.context.request.fetch(req, fetchOptions)
        : await route.fetch(invalid ? { ...fetchOptions,
          headers: { ...headers, 'x-profile-token': 'invalid-local-probe' } } : fetchOptions);
      entry.http = response.status();
      entry.receivedAt = s.at();
      const data = await response.json();
      const saved = ledger(s);
      entry.receipt = inspect();
      Object.assign(entry, responseProof({ headers: response.headers(), data, status: entry.http,
        id: key, check: isCheck, saved: entry.receipt }));
      entry.delta = delta(t.before, saved);
      if (invalid) {
        assert.equal(entry.http, 401);
        assert.deepEqual(saved, isCheck ? t.committed : t.before);
        assert.deepEqual(entry.receipt, isCheck ? entry.before : t.prior);
      } else if (isCheck) {
        const expected = noReceipt.includes(mode) ? 'CANCELLED' : spec.reject ? 'REJECTED' : 'APPLIED';
        assert.equal(entry.outcome, expected);
        if (entry.before.count) assert.deepEqual(entry.receipt, entry.before);
        assert.notEqual(entry.receipt.revision, t.prior.revision);
        assert.deepEqual(saved, expectedLedger(t), 'Check changed gameplay');
      } else if (mode === 'late-request') {
        assert.equal(entry.http, 409);
        assert.equal(entry.code, 'ACTION_REPLAY');
        assert.equal(entry.outcome, 'CANCELLED');
        assert.deepEqual(entry.receipt, t.posts.at(-1).receipt);
        assert.deepEqual(saved, expectedLedger(t));
      } else {
        assert.equal(entry.http, spec.reject ?? 200);
        assert.equal(entry.receipt.count, 1);
        assert.equal(entry.receipt.outcome, spec.reject ? 'REJECTED' : 'APPLIED');
        assert.equal(entry.receipt.revision, entry.revision);
        assert.notEqual(entry.revision, t.prior.revision);
        if (spec.reject) {
          assert.deepEqual(saved, t.before, 'Business refusal changed the ledger');
          assert.match(data.error, spec.reason);
        } else {
          entry.business = replyView(s, data, saved, spec.action);
          spec.verify(t.before, saved, entry.business, entry.delta);
        }
        t.committed = saved;
      }
      if (!isCheck) {
        first.resolve();
        if (mode === 'held' || mode === 'late-reply') await release.promise;
      }
      if (isCheck && seenCheck === 1 && mode === 'timeout-check') {
        entry.injected = mode;
        return await timeout(route, entry);
      }
      entry.dispatchedAt = s.at();
      entry.dropped = isCheck ? mode === 'lost-check' && seenCheck === 1 : dropped.includes(mode);
      if (entry.dropped) return await route.abort('connectionreset');
      if (isCheck && seenCheck === 1 && mode === 'different-check') {
        const changedRevision = changed(response.headers()['x-action-revision']);
        entry.deliveredRevision = tag(changedRevision);
        entry.synthetic = mode;
        return await route.fulfill({ response, headers: { ...response.headers(), 'x-action-revision': changedRevision } });
      }
      if (!isCheck && ['wrong-id', 'missing-revision', 'missing-state'].includes(mode)) {
        entry.synthetic = mode;
        const altered = { ...response.headers() };
        if (mode === 'wrong-id') altered['x-action-id'] = key.slice(0, 33) + changed(key.slice(33));
        if (mode === 'missing-revision') delete altered['x-action-revision'];
        if (mode === 'missing-state') return await route.fulfill({ status: 200, json: { outcome: 'APPLIED' },
          headers: { 'x-action-id': key, 'x-action-revision': altered['x-action-revision'] } });
        return await route.fulfill({ response, headers: altered });
      }
      if (!isCheck && mode === 'already-applied') {
        const replay = { at: s.at(), action: entry.action, key: entry.key };
        t.replays = [replay];
        const again = await route.fetch(fetchOptions);
        try {
          replay.http = again.status();
          replay.receivedAt = s.at();
          replay.receipt = inspect();
          Object.assign(replay, responseProof({ headers: again.headers(), data: await again.json(),
            status: replay.http, id: key, check: false, saved: replay.receipt }));
          assert.equal(replay.http, 409);
          assert.equal(replay.code, 'ACTION_REPLAY');
          assert.equal(replay.outcome, 'APPLIED');
          assert.deepEqual(replay.receipt, entry.receipt);
          assert.deepEqual(ledger(s), saved);
          replay.dispatchedAt = s.at();
          entry.originalWithheld = true;
          return await route.fulfill({ response: again });
        } finally { await again.dispose().catch(() => {}); }
      }
      if (!isCheck && mode === 'malformed') {
        entry.synthetic = 'invalid-json';
        return await route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":' });
      }
      if (!isCheck && ['unmarked409', 'server503'].includes(mode)) {
        entry.synthetic = mode === 'server503' ? 503 : 409;
        return await route.fulfill({ status: entry.synthetic, json: { error: 'Local test fault' } });
      }
      if (!isCheck && ['late-request', 'late-reply'].includes(mode)) {
        // Chromium can already have abandoned the request. Never confuse
        // attempted late delivery with actual receipt by a mounted page.
        await route.fulfill({ response }).catch(() => { entry.transportClosed = true; });
      } else await route.fulfill({ response });
    } catch (error) {
      faults.push(error);
      first.resolve();
      await route.abort('failed').catch(() => {});
    } finally {
      await response?.dispose().catch(() => {});
      t.counts = counts(t);
      s.save();
    }
  }
  const handler = route => {
    const work = handle(route);
    jobs.push(work);
    return work;
  };
  await page.route(pattern, handler);
  return {
    t, pending, inspect,
    async waitStalled() {
      let timer;
      try {
        return await Promise.race([stalled.promise, new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error('Expected stalled reply was not seen')), 15000);
        })]);
      } finally { clearTimeout(timer); }
    },
    finishStall: finishStall.resolve,
    countCheck() { t.manualChecks = (t.manualChecks ?? 0) + 1; },
    release: release.resolve,
    async rebind(nextPage) {
      assert(page.isClosed());
      page = nextPage;
      await page.route(pattern, handler);
    },
    async started() {
      let timer;
      try {
        await Promise.race([first.promise, new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error('No business response')), 14000);
        })]);
        if (faults.length) throw faults[0];
      } finally { clearTimeout(timer); }
    },
    async close() {
      release.resolve();
      finishStall.resolve();
      await Promise.all(jobs);
      await page.unroute(pattern, handler);
      t.after = ledger(s);
      t.delta = delta(t.before, t.after);
      t.counts = counts(t);
      const posts = s.result.api.slice(apiStart).filter(row => row.method === 'POST');
      const allowedPeer = t.boundary === 'switch-guest' ? 'auth/guest' :
        t.boundary === 'restore-same' ? 'profile/import' : null;
      t.peer = posts.filter(row => row.action === allowedPeer);
      t.browser = posts.filter(row => row.action !== allowedPeer);
      s.save();
      if (faults.length) throw faults[0];
      assert.equal(t.peer.length, Number(!!allowedPeer));
      assert(t.peer.every(row => row.status === 200));
      assert.equal(t.counts.unclassified, 0);
      assert.equal(t.counts.businessPosts, 1);
      assert.equal(t.counts.forwarded, Number(mode !== 'unforwarded'));
      assert.equal(t.counts.applied, Number(!noReceipt.includes(mode) && !spec.reject));
      assert.equal(t.counts.checks, t.manualChecks ?? 0);
      assert.deepEqual(t.after, expectedLedger(t));
      for (const row of t.browser) {
        assert.equal(row.protocol, row.action === checkAction ? 'check' : 'once');
        assert([spec.action, checkAction].includes(row.action));
      }
      assert.equal(t.browser.filter(x => x.protocol === 'check').length,
        t.counts.checks - Number(['lost-check', 'timeout-check'].includes(mode)));
      if (!['late-request', 'late-reply'].includes(mode)) {
        assert.equal(t.browser.filter(x => x.protocol === 'once').length, Number(!t.posts[0].dropped));
      }
      if (['different-reads', 'lost-read', ...Object.keys(blockedRead)].includes(mode)) assert(damagedRead);
      assert.equal(t.counts.intentionallyReplayed, Number(mode === 'already-applied'));
      if (mode === 'already-applied') assert.equal(t.browser.filter(x => x.protocol === 'once')[0].status, 409);
      assert.deepEqual(s.result.errors, []);
    },
  };
}
