// Independent, fail-closed observer for docs/tasks/mobile-B03/protocol.md.
// Never persist raw IDs, headers, parameters or response bodies.
import assert from 'node:assert/strict';
import { tag } from './harness.mjs';

export const checkAction = 'profile/action-check';
export const requestLimit = 12000;
export const actions = new Set([
  'profile/safari/buy-item',
  'profile/safari/refresh-field',
  'profile/safari/throw',
  'profile/hub-mart/buy',
  'profile/town/buy-berry',
  'profile/bakery/bake',
  'profile/town/exchange-supplies',
  'profile/town/unique-lab/refresh',
  'profile/town/unique-lab/lock',
  'profile/town/cultivate',
  'profile/partner/change-form',
  'profile/town/dojo-learn',
  'profile/town/breeder-order',
  'profile/pc-release',
  'profile/pc-cleanup-duplicates',
  'achievements/claim',
  'achievements/claim-all',
  'runs/start',
  'runs/abandon',
  'runs/enter-node',
  'runs/sync-route-step',
  'runs/complete-node',
  'runs/catching-contest-submit',
  'runs/victory-lap',
  'runs/victory-lap/report',
  'runs/release-mon',
  'runs/shop-buy',
  'runs/reststop-randoman-trade',
  'runs/honey-tree-bait',
  'runs/gameshow-answer',
  'runs/sign-buy-intel',
  'runs/boss-prep-heal',
  'runs/courier-order',
  'runs/daycare-phone',
  'runs/tutor-move',
  'runs/route-reroll-wild',
]);

const revision = /^[0-9a-f]{32}$/;
const key = /^[0-9a-f]{32}\.[0-9a-f]{32}$/;
export function revisionTag(value) {
  assert(typeof value === 'string' && revision.test(value), 'Invalid revision');
  return tag(value);
}
export function keySummary(id) {
  assert(typeof id === 'string' && key.test(id), 'Invalid operation key');
  const [version, nonce] = id.split('.');
  return { key: tag(id), baseRevision: revisionTag(version), nonce: tag(nonce) };
}
function assertUniqueSorted(values) {
  assert(Array.isArray(values) && values.length > 0 && values.every(v => typeof v === 'string' && !!v));
  assert(new Set(values).size === values.length && values.toSorted().every((v, i) => v === values[i]),
    'Expected sorted, distinct confirmed targets');
}
function snapshot(action, expected) {
  if (action === 'profile/pc-cleanup-duplicates') {
    assert(expected && Object.keys(expected).sort().join() === 'refundMoney,removeUids');
    assert(Number.isSafeInteger(expected.refundMoney) && expected.refundMoney >= 0);
    assertUniqueSorted(expected.removeUids);
    return { targets: expected.removeUids.map(tag).sort(), refund: expected.refundMoney };
  }
  if (action === 'achievements/claim-all') {
    assert(expected && Object.keys(expected).join() === 'questIds');
    assertUniqueSorted(expected.questIds);
    return { targets: expected.questIds.map(tag).sort() };
  }
  if (expected !== undefined) {
    assert(action.startsWith('runs/'));
    assert(expected && typeof expected === 'object' && !Array.isArray(expected));
    return { position: tag(JSON.stringify(expected)) };
  }
}
export function requestProof({ action, protocol, headers, body, visitor, run, original }) {
  assert(actions.has(action));
  assert(protocol === 'check' || protocol === 'once');
  assert(headers['x-profile-token'] && !('x-action-revision' in headers));
  assert(/^application\/json(?:\s*;|$)/i.test(headers['content-type']));
  assert(body && typeof body === 'object' && !Array.isArray(body), 'Expected a JSON object');
  if (protocol === 'check') {
    assert(!('x-action-id' in headers || 'x-run-id' in headers));
    assert(Object.keys(body).sort().join() === 'action,actionId');
    assert(body.action === action && body.actionId === original, 'Lookup differs from original confirmation');
    return { ...keySummary(body.actionId), run: null };
  }
  if (action.startsWith('achievements/') || action === 'runs/start') assert(body.profileId === visitor);
  else if ('profileId' in body) assert(body.profileId === visitor);
  const current = headers['x-run-id'];
  if (action.startsWith('runs/')) {
    if (run) assert(current && tag(current) === run.id, 'Wrong adventure');
    else assert(action === 'runs/start' && current === 'none', 'Expected empty run');
  } else assert(!('x-run-id' in headers));
  const confirmed = snapshot(action, body.actionExpected);
  return { ...keySummary(headers['x-action-id']), run: tag(current), ...(confirmed ? { confirmed } : {}) };
}

function absentDetail(data) {
  assert(!['run', 'profile', 'updatedProfile', 'updatedRun', 'authToken', 'receipt', 'request_hash',
    'requestHash', 'signature', 'transferCode', 'settledResult', 'claimedIds', 'caughtRecord'].some(k => k in data));
}
export function responseProof({ headers, data, status, id, check, saved }) {
  assert(data && typeof data === 'object' && !Array.isArray(data));
  const error = typeof data.error === 'string' && data.error.trim().length > 0;
  if (status === 401) {
    assert(error);
    assert(!('x-action-revision' in headers || 'x-action-id' in headers));
    assert(!('outcome' in data || 'revision' in data || 'actionId' in data));
    absentDetail(data);
    return { revision: null, outcome: null };
  }
  assert(headers['x-action-id'] === id, 'Missing or mismatched operation echo');
  const current = revisionTag(headers['x-action-revision']);
  assert.equal(saved.revision, current);
  const { outcome, code } = data;
  if (check) {
    assert.equal(status, 200);
    assert(['APPLIED', 'CANCELLED', 'REJECTED', 'STALE'].includes(outcome));
    assert(!error);
    absentDetail(data);
    assert(Object.keys(data).every(k => ['outcome', 'resultCode', 'code'].includes(k)));
    for (const k of ['code', 'resultCode']) {
      if (k in data) assert(typeof data[k] === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(data[k]));
    }
  } else if (status === 200) {
    assert(outcome === 'APPLIED' && !error && data.ok !== false);
  } else {
    assert(error && status >= 400 && status < 500);
    if (status === 409 && code === 'ACTION_REPLAY') {
      assert(['APPLIED', 'CANCELLED', 'REJECTED'].includes(outcome));
      absentDetail(data);
    } else if (status === 409 && code === 'ACTION_STALE') {
      assert(outcome === 'STALE');
      absentDetail(data);
    } else if (status === 409 && code === 'ACTION_CONFLICT') {
      assert(!('outcome' in data));
      absentDetail(data);
      return { revision: current, outcome: null, code };
    } else assert(code === 'ACTION_REJECTED' && outcome === 'REJECTED');
  }
  assert.equal(saved.count, outcome === 'STALE' ? 0 : 1);
  assert.equal(saved.outcome, outcome === 'STALE' ? null : outcome);
  return { revision: current, outcome, ...(!check && error ? { code } : {}) };
}

// A deliberately slow client-facing body still has genuine HTTP headers and
// content. Wait for the product's AbortSignal, not a test-driven cancellation.
// Never copy response bytes outside Chromium. No server or timer is installed.
export async function stallBody(s, url) {
  assert.equal(new URL(url).origin, s.origin);
  await s.page.evaluate(expected => {
    const original = window.fetch;
    const marks = {};
    window.inspectBodyDelay = () => ({ ...marks });
    window.fetch = async function(input, init) {
      const address = new URL(input instanceof Request ? input.url : input, location.href);
      if (address.href !== expected) return original.call(this, input, init);
      window.fetch = original;
      const signal = init?.signal ?? input.signal;
      const start = performance.now();
      const response = await original.call(this, input, init);
      marks.headersMs = Math.round(performance.now() - start);
      if (!response.body || !signal) throw new Error('Missing signal or response stream');
      const reader = response.body.getReader();
      const stream = new ReadableStream({
        async start(controller) {
          signal.addEventListener('abort', () => {
            marks.abortMs = Math.round(performance.now() - start);
            controller.error(new DOMException('Request timed out', 'AbortError'));
            void reader.cancel().catch(() => {});
          }, { once: true });
          const { value, done } = await reader.read();
          if (!done && value.length) {
            // First byte only. A JSON document cannot finish until the rest
            // arrives, even if Chromium buffered the entire original payload.
            controller.enqueue(value.subarray(0, 1));
            marks.partialMs = Math.round(performance.now() - start);
          }
        },
      });
      return new Response(stream, { status: response.status, headers: response.headers });
    };
  }, url);
}
