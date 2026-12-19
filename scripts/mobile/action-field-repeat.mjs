// B03 supplemental V4. Observe real touch, click and navigation on the
// last roamer. No forced coordinate/state, clock or RNG override.
// node --import tsx scripts/mobile/action-field-repeat.mjs --build=<id> --width=390 --only=empty,reserve,hop
import assert from 'node:assert/strict';
import { getBuildInfo, runScenario, withMobileLab } from './harness.mjs';
import { responseFor, receiptProof } from './observation.mjs';
import { requestProof, responseProof } from './action-protocol.mjs';
import { assertTemporaryDatabase, delta, ledger, receipt, replyView } from './action-state.mjs';
import { verifyBuild } from './action-commit.mjs';
import { safariAction } from './action-safari.mjs';
import { assertVisitor } from './action-control.mjs';
import { inspectFieldTimeline, refreshEligibility, startFieldTrace } from './action-field-watch.mjs';
import { nav, nextFrame } from './run-recovery-state.mjs';

const screen = { 360: 640, 390: 844 };

async function candidate(s, kind) {
  const start = s.at();
  const locator = s.page.locator('main .cursor-crosshair');
  // The actor follows the unmodified game loop. Wait until the actual
  // target is in range of a point near the empty-field button's position.
  // Confirm the actual button bounds separately after the throw.
  const handle = await s.page.waitForFunction(hop => {
    const field = document.querySelector('main .cursor-crosshair');
    const actor = field?.querySelector(':scope > div.will-change-transform');
    if (!actor || !Number(getComputedStyle(actor).opacity)) return false;
    const f = field.getBoundingClientRect(), b = actor.getBoundingClientRect();
    const cx = b.x + b.width / 2, cy = b.y + b.height / 2;
    const jumping = Array.from(actor.querySelectorAll('[style]')).some(el =>
      el.style.transform?.includes('-14px') && el.style.transform.includes('scaleX'));
    if (hop && !jumping) return false;
    const centerX = f.x + f.width / 2, centerY = f.y + f.height / 2 + 54;
    const x = Math.round(hop ? cx : Math.min(centerX + 33, Math.max(centerX - 33, cx)));
    const y = Math.round(hop ? cy : Math.min(centerY + 8, Math.max(centerY - 8, cy)));
    const distance = Math.hypot(x - cx, y - cy);
    if (distance > 28 || document.elementFromPoint(x, y) !== field) return false;
    return { x, y, cx: Math.round(cx), cy: Math.round(cy), distance: Math.round(distance), jumping };
  }, kind === 'hop', { polling: 'raf', timeout: 110000 });
  const point = await handle.jsonValue();
  await handle.dispose();
  assert(await locator.isVisible());
  return { ...point, waitedMs: s.at() - start };
}

// Observe passive capture-phase events. No preventDefault, event dispatch,
// application hooks or synthetic visibility changes. Expose only enum labels.
async function collect(s) {
  return s.page.evaluateHandle(() => {
    const start = performance.now(), now = () => Math.round(performance.now() - start);
    const field = document.querySelector('main .cursor-crosshair');
    const events = [], changes = [];
    const identify = el => {
      if (!el) return 'none';
      const button = el.closest('button');
      if (button?.innerText.includes('去冒险捕捉')) return 'adventure';
      if (button?.innerText.includes('刷新草坪')) return 'refresh';
      if (button) return 'other-button';
      return el === field ? 'field' : field.contains(el) ? 'field-child' : 'outside';
    };
    const buttonView = () => {
      const el = Array.from(field.querySelectorAll('button')).find(b =>
        ['adventure', 'refresh'].includes(identify(b)) && b.getBoundingClientRect().width > 0);
      if (!field.isConnected || !el) return null;
      const { x, y, width, height } = el.getBoundingClientRect();
      return { type: identify(el), disabled: el.disabled, x, y, width, height };
    };
    const observe = event => {
      const source = event.touches?.[0] ?? event;
      const x = Math.round(source.clientX), y = Math.round(source.clientY);
      events.push({ at: now(), type: event.type, trusted: event.isTrusted,
        x, y, target: identify(event.target), hit: identify(document.elementFromPoint(x, y)), button: buttonView() });
    };
    const types = ['touchstart', 'pointerdown', 'click'];
    for (const type of types) document.addEventListener(type, observe, { capture: true, passive: true });
    let run = true, previous;
    function sample() {
      const button = buttonView();
      const captured = field.isConnected && field.innerText.includes('已收录入电脑');
      const missed = field.isConnected && field.innerText.includes('偏了一点');
      const state = JSON.stringify([field.isConnected, captured, missed, button?.type, button?.disabled]);
      if (state !== previous) {
        previous = state;
        changes.push({ at: now(), connected: field.isConnected, captured, missed, button });
      }
      if (run) requestAnimationFrame(sample);
    }
    sample();
    return () => {
      run = false;
      for (const type of types) document.removeEventListener(type, observe, true);
      sample();
      return { events, changes };
    };
  });
}

const contains = (rect, p) => rect && p.x >= rect.x && p.x < rect.x + rect.width &&
  p.y >= rect.y && p.y < rect.y + rect.height;

async function exercise(s, kind) {
  const { page, result } = s;
  const hop = kind === 'hop', reserve = kind === 'reserve';
  const details = result.field = { kind, controlledPool: true, controlledMovement: false, realBrowserTouches: true };
  const spec = await safariAction(s, hop ? 'roll' : 'throw', { reserve });
  const before = ledger(s);
  assert.equal(before.profile.wild.length, reserve ? 2 : 1);
  assert.equal(before.profile.overworld.roaming.length, 1);
  assert.equal(before.profile.overworld.fled.length, Number(reserve));
  const offset = result.apiRequests.length;
  await s.shot('before-waiting-for-actor');
  const trace = await collect(s);
  const frames = await startFieldTrace(s);
  let response;
  try {
    const point = details.point = await candidate(s, kind);
    const tap = async action => {
      result.steps.push({ at: s.at(), x: point.x, y: point.y, action });
      await page.touchscreen.tap(point.x, point.y);
    };
    [response] = await Promise.all([
      page.waitForResponse(responseFor(s, spec.action, 'once')), tap('confirm-throw'),
    ]);
    await nextFrame(s);
    if (!hop) await tap('repeat-coordinate');
    await frames.mark('response-and-repeat');
    await s.shot('immediate');
    await page.waitForTimeout(2100);
    await s.shot('after-animation');
  } finally {
    await frames.stop();
    Object.assign(details, await trace.evaluate(finish => finish()));
    await trace.dispose();
    s.save();
  }
  const req = response.request(), headers = req.headers();
  const params = req.postDataJSON(), data = await response.json();
  const key = headers['x-action-id'];
  const proof = requestProof({ protocol: 'once', action: spec.action, visitor: s.visitor,
    headers, body: params, run: before.run });
  const row = receipt(s, key, spec.action);
  const after = ledger(s);
  const diff = delta(before, after);
  const touches = details.events.filter(evt => evt.type === 'touchstart');
  const post = result.apiRequests.slice(offset).filter(r => r.method === 'POST');
  Object.assign(details, {
    request: proof, receipt: row, http: response.status(), posts: post.map(p => p.action),
    money: [before.profile.money, after.profile.money], members: [before.profile.pc.length, after.profile.pc.length],
    roaming: [before.profile.overworld.roaming.length, after.profile.overworld.roaming.length],
    wild: [before.profile.wild.length, after.profile.wild.length], balls: [before.profile.safariBag, after.profile.safariBag],
    from: before.profile.pc.map(m => m.uid), to: after.profile.pc.map(m => m.uid), delta: diff,
    safari: await nav(s, '原野').getAttribute('aria-current') === 'page',
    adventure: await nav(s, '冒险').getAttribute('aria-current') === 'page',
    confirmationVisible: await page.getByText(hop ? /偏了一点/ : /已收录入电脑/).first().isVisible(),
    secondTouchMs: hop ? null : touches[1]?.at - touches[0]?.at,
  });
  s.save();
  assert.equal(touches.length, hop ? 1 : 2);
  assert(touches.every(t => t.trusted && t.x === touches[0].x && t.y === touches[0].y));
  assert.equal(touches[0].target, 'field');
  assert.deepEqual(details.posts, [spec.action]);
  receiptProof(req, response, data, 'APPLIED');
  responseProof({ headers: response.headers(), data, status: response.status(), id: key, check: false, saved: row });
  spec.expect(params, before);
  const reply = replyView(s, data, after, spec.action);
  details.throwResult = reply.result;
  details.shakes = data.shakes;
  spec.verify(before, after, reply, diff);
  await assertVisitor(s);
  assert.equal(diff.money, 0);
  assert.deepEqual(result.errors, []);
  if (hop) {
    assert(details.point.jumping && reply.result === 'miss' && !params.targetUid);
    assert.equal(diff.safariBag.safari, -1);
    assert.deepEqual(before.profile.overworld, after.profile.overworld);
  } else {
    assert.equal(reply.result, 'caught');
    assert.equal(diff.safariBag.master, -1);
    assert.equal(details.members[1], details.members[0] + 1);
    assert.equal(details.wild[1], Number(reserve));
    assert(details.secondTouchMs > 0 && details.secondTouchMs < 300);
    const expected = reserve ? 'refresh' : 'adventure';
    const button = touches[1].button ?? details.changes.find(c => c.button?.type === expected)?.button;
    details.overlapsButton = !!button && button.type === expected && contains(button, touches[1]);
    s.save();
    assert(details.overlapsButton, 'No overlap with the real action, inconclusive attempt');
  }
  assert(details.safari && !details.adventure, 'Same-point repeated touch navigated away from the field');
  assert(details.confirmationVisible, 'Throw feedback missing or no longer painted');
  const item = hop ? 'safari' : 'master';
  details.timeline = inspectFieldTimeline(result.fieldTraces.at(-1), {
    eligibility: refreshEligibility(after.profile),
    result: reply.result, item, repeat: !hop, reserve, beforeCount: before.profile.safariBag[item],
    nextCount: after.profile.overworld.roaming.length, shakes: data.shakes,
  });
  s.save();
}

async function main() {
  const args = process.argv.slice(2);
  assert(args.every(arg => arg === '--smoke' || /^--(?:build|width|only)=[a-z0-9,-]+$/.test(arg)));
  assert.equal(new Set(args.map(v => v.split('=')[0])).size, args.length);
  const build = getBuildInfo();
  verifyBuild(args, build);
  const width = Number(args.find(v => v.startsWith('--width='))?.slice(8));
  assert(Object.hasOwn(screen, width));
  const kinds = args.find(v => v.startsWith('--only='))?.slice(7).split(',') ?? ['empty', 'reserve', 'hop'];
  assert(kinds.length === new Set(kinds).size && kinds.every(k => ['empty', 'reserve', 'hop'].includes(k)));
  await withMobileLab({ smoke: args.includes('--smoke') }, async lab => {
    assert(/^http:\/\/127\.0\.0\.1:\d+$/.test(lab.origin));
    assert.deepEqual(lab.build, build);
    for (const kind of kinds) {
      assertTemporaryDatabase(lab);
      assert.deepEqual(getBuildInfo(), build);
      try {
        await runScenario(lab, { task: 'B03', name: 'field-repeat-' + kind + '-' + width,
          controlled: true, video: false, viewport: { width, height: screen[width] } }, s => exercise(s, kind));
      } catch (error) {
        const source = error.stack?.match(/action-[a-z-]+\.mjs:\d+:\d+/)?.[0];
        console.error(kind, width, error.name, source || 'scenario');
        process.exitCode = 1;
      }
    }
  });
}

main().catch(error => { console.error('B03 field probe', error.name); process.exitCode = 1; });
