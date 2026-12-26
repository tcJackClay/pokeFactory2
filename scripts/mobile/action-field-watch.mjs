// B03 §6.3 supplemental only. Read rendered states every frame plus trusted
// event boundaries. The page receives no hooks, synthetic events, CSS, clock
// changes or storage writes. Snapshot IDs deduplicate stable frame contents.
import assert from 'node:assert/strict';

export async function startFieldTrace(s) {
  const field = s.page.locator('main .cursor-crosshair');
  await field.waitFor();
  assert.equal(await field.count(), 1);
  const handle = await field.evaluateHandle(original => {
    const states = [], clips = new Map(), frames = [], events = [], marks = [];
    const epoch = performance.now(), ms = () => Math.round((performance.now() - epoch) * 10) / 10;
    const titles = { master: '大师球', safari: '原野球', razz: '蔓莓果' };
    const rect = el => {
      const { x, y, width, height } = el.getBoundingClientRect();
      return { x, y, width, height };
    };
    const hit = (el, p) => el && p ? el.contains(document.elementFromPoint(p.x, p.y)) : false;
    const classify = (el, field) => {
      const btn = el?.closest('button'), label = btn?.textContent ?? '';
      if (!el) return 'none';
      if (field?.contains(btn)) {
        if (/^(?:备战|继续|结算|冒险|领养搭档|去冒险捕捉)$/.test(label.trim())) return 'adventure';
        if (label.includes('刷新草坪')) return 'refresh';
        if (label.includes('电脑')) return 'pc';
        if (btn.getAttribute('aria-label') === '关闭提示') return 'close';
        return 'field-button';
      }
      if (btn?.title?.includes('从原野池')) return 'top-refresh';
      if (btn) return 'other-button';
      if (el === field) return 'field';
      return field?.contains(el) ? 'field-child' : 'outside';
    };
    function button(el) {
      if (!el) return null;
      const box = rect(el);
      return { ...box, disabled: el.disabled, hit: hit(el, {
        x: box.x + box.width / 2, y: box.y + box.height / 2 }) };
    }
    function read() {
      const field = document.querySelector('main .cursor-crosshair');
      const buttons = Array.from(document.querySelectorAll('main button'));
      const inField = field ? Array.from(field.querySelectorAll('button')) : [];
      const control = kind => button(inField.find(b => classify(b, field) === kind));
      const main = document.querySelector('main');
      const marker = (main?.textContent ?? '') + (document.body.textContent.includes('存档待同步') ? '待同步' : '');
      if (!field) return { field: false, review: /待同步|同步存档/.test(marker) };
      const text = field.textContent;
      const count = Object.fromEntries(Object.entries(titles).map(([key, label]) => {
        const btn = buttons.find(b => b.textContent.includes(label) && /×\s*\d+/.test(b.textContent));
        const n = btn?.textContent.match(/×\s*(\d+)/)?.[1];
        return [key, n === undefined ? null : Number(n)];
      }));
      const shot = field.querySelector(':scope > .z-30 .mx-auto.h-9.w-9');
      const phase = !shot ? null : shot.classList.contains('animate-bounce') ? 'shaking'
        : shot.classList.contains('scale-110') ? 'caught'
        : shot.classList.contains('opacity-45') ? 'missed' : 'flying';
      const shake = phase === 'shaking' ? {
        count: Number(shot.style.animationIterationCount || -1),
        ms: shot.style.animationDuration.endsWith('ms') ? parseFloat(shot.style.animationDuration)
          : 1000 * parseFloat(shot.style.animationDuration || '-1'),
      } : null;
      const toast = field.querySelector(':scope > .z-40 span');
      let readable = false;
      if (toast) {
        const box = rect(toast);
        readable = box.width > 1 && box.height > 1 && box.x >= 0 && box.y >= 0 &&
          box.x + box.width <= innerWidth && box.y + box.height <= innerHeight &&
          getComputedStyle(toast).visibility === 'visible' && Number(getComputedStyle(toast).opacity) > 0 &&
          hit(toast, { x: box.x + box.width / 2, y: box.y + box.height / 2 });
      }
      const feedback = /再点一次/.test(text) ? 'aim'
        : /点空地不消耗/.test(text) ? 'empty'
        : /已收录入电脑/.test(text) ? 'caught'
        : /偏了一点|滚偏了/.test(text) ? 'miss'
        : /挣脱/.test(text) ? 'broke_free'
        : /受惊钻进/.test(text) ? 'fled'
        : /蔓莓果吸引/.test(text) ? 'calmed'
        : /电脑.+仓已满/.test(text) ? 'full'
        : /花费.+刷新了一批/.test(text) ? 'paid'
        : toast ? 'other' : null;
      return {
        field: true, original: field === original, phase, shake, feedback, readable, count,
        roaming: Number(text.match(/在场\s*(\d+)\//)?.[1] ?? -1),
        capacity: Number(text.match(/在场\s*\d+\/(\d+)/)?.[1] ?? -1),
        actors: field.querySelectorAll(':scope > div.will-change-transform').length,
        overlay: /暂无漫游宝可梦|暂无宝可梦|精灵已全部收服或遁走/.test(text),
        adventure: control('adventure'), refresh: control('refresh'), pc: control('pc'),
        top: button(buttons.find(e => classify(e, field) === 'top-refresh')),
        review: /待同步|同步存档/.test(marker),
      };
    }
    function snapshot() {
      const state = read(), fingerprint = JSON.stringify(state);
      let i = clips.get(fingerprint);
      if (i === undefined) {
        i = states.push(state) - 1;
        clips.set(fingerprint, i);
      }
      return i;
    }
    let raf;
    const sample = () => {
      frames.push([ms(), snapshot()]);
      raf = requestAnimationFrame(sample);
    };
    const cancelers = [];
    for (const type of ['pointerdown', 'pointermove', 'pointercancel', 'pointerup', 'touchstart', 'touchcancel', 'touchend', 'click']) {
      const listener = event => {
        const source = event.changedTouches?.[0] ?? event;
        const x = Math.round(source.clientX), y = Math.round(source.clientY);
        const field = document.querySelector('main .cursor-crosshair');
        const actors = [...(field?.querySelectorAll(':scope > div.will-change-transform') ?? [])].map(el => {
          const box = rect(el), cx = box.x + box.width / 2, cy = box.y + box.height / 2;
          const jumping = [...el.querySelectorAll('[style]')].some(node =>
            node.style.transform?.includes('-14px') && node.style.transform.includes('scaleX'));
          return { cx: Math.round(cx), cy: Math.round(cy), distance: Math.round(Math.hypot(x - cx, y - cy)), jumping };
        });
        // The next RAF index is unambiguous even if ms() rounds a frame
        // just before a click to the same timestamp as the click.
        const record = { at: ms(), frame: frames.length, type, trusted: event.isTrusted, x, y,
          target: classify(event.target, field), hit: classify(document.elementFromPoint(x, y), field),
          pointer: event.pointerType ?? null, actors, state: snapshot() };
        events.push(record);
        if (type === 'click') requestAnimationFrame(() => { record.prevented = event.defaultPrevented; });
      };
      document.addEventListener(type, listener, { capture: true, passive: true });
      cancelers.push(() => document.removeEventListener(type, listener, true));
    }
    sample();
    function mark(label) {
      const item = { at: ms(), label, state: snapshot(), frame: frames.length };
      marks.push(item);
      return { ...item, state: states[item.state] };
    }
    return {
      mark, current: read,
      stop: () => {
        cancelAnimationFrame(raf);
        cancelers.forEach(cancel => cancel());
        mark('stop');
        return { states, frames, events, marks };
      },
    };
  });
  const mark = label => handle.evaluate((trace, value) => trace.mark(value), label);
  let stopped = false;
  return {
    mark,
    async wait(label, test, limit = 8000) {
      // Keep timing inside the real page. Select a specific rendered phase,
      // not an estimated timer offset. Never mutate application state.
      const end = s.at() + limit;
      while (s.at() < end) {
        const state = await handle.evaluate(t => t.current());
        if (test(state)) return mark(label);
        await s.page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => resolve())));
      }
      throw new Error('Rendered state missing for ' + label);
    },
    async stop() {
      if (stopped) return;
      stopped = true;
      const data = await handle.evaluate(t => t.stop());
      await handle.dispose();
      (s.result.fieldTraces ??= []).push(data);
      s.save();
      return data;
    },
  };
}

// Use the same browser input path as Playwright touchscreen.tap, but keep
// down/up separate when one real contact must span a terminal frame.
export async function holdTouch(s, point) {
  const cdp = await s.page.context().newCDPSession(s.page);
  const send = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  const down = ({ x, y }) => [{ id: 1, x: Math.round(x), y: Math.round(y) }];
  await send('touchStart', down(point));
  let active = true;
  return {
    move: where => send('touchMove', down(where)),
    async end(cancel = false) {
      if (active) {
        active = false;
        try { await send(cancel ? 'touchCancel' : 'touchEnd', []); }
        finally { await cdp.detach(); }
      }
    },
  };
}

const inside = (b, p) => b && p && p.x >= b.x && p.y >= b.y && p.x < b.x + b.width && p.y < b.y + b.height;
// These scenarios install only grass members. The authority for the
// terminal refresh controls is the verified SQLite projection, not the DOM.
export function refreshEligibility(profile) {
  const { wild, money, upgrades, overworld } = profile;
  assert.equal(overworld.area, 'grass');
  assert(Number.isSafeInteger(money) && money >= 0);
  const capacity = upgrades.includes('hub_safari_expand') ? 8 : 5;
  const pool = wild.length, fled = overworld.fled.length;
  assert(overworld.fled.every(id => wild.some(m => m.uid === id)));
  return { pool, capacity, fled, money, enabled: pool > 0 && (pool > capacity || fled > 0) && money >= 300 };
}

export function afterConfirmation(trace) {
  const touches = trace.events.filter(e => e.type === 'touchstart');
  const click = trace.events.find(e => e.type === 'click');
  assert(click?.trusted && click.target === 'field' && click.hit === 'field',
    'The field did not receive a trusted confirmation click');
  assert(touches.length && touches[0].target === 'field' && click.at >= touches[0].at);
  assert(!touches[1] || click.at <= touches[1].at, 'Confirmation click belonged to a later contact');
  const firstPaint = click.frame ?? trace.frames.findIndex(([time]) => time >= click.at);
  assert(Number.isInteger(firstPaint) && firstPaint >= 0 && firstPaint < trace.frames.length);
  assert(trace.frames[firstPaint][0] >= click.at);
  assert(!firstPaint || trace.frames[firstPaint - 1][0] <= click.at);
  const frames = trace.frames.map(([time, id], frame) => ({ time, frame, ...trace.states[id] }));
  return { click, firstPaint, frames, timeline: frames.slice(firstPaint) };
}

export function inspectFieldTimeline(trace, options) {
  const { result, repeat, held, cancelled, reserve, beforeCount, nextCount, item, waiting, shakes } = options;
  const at = i => trace.states[i];
  const touches = trace.events.filter(e => e.type === 'touchstart');
  const clicks = trace.events.filter(e => e.type === 'click');
  const first = touches.find(t => t.target === 'field');
  assert(first && first.hit === 'field');
  assert(trace.events.every(e => e.trusted));
  const { click, firstPaint, frames, timeline } = afterConfirmation(trace);
  const confirmed = timeline[0];
  assert.equal(confirmed.phase, 'flying', 'First painted frame after confirmation was not flight');
  assert.equal(at(click.state).count[item], beforeCount);
  assert(!at(click.state).pc && !at(click.state).adventure && !at(click.state).refresh);
  if (item === 'master') assert.equal(at(click.state).feedback, 'aim');
  assert.equal(at(first.state).count[item], beforeCount);
  assert(!at(first.state).pc && !at(first.state).adventure && !at(first.state).refresh);
  if (item === 'master') assert.equal(at(first.state).feedback, 'aim');
  assert.equal(first.actors.filter(a => a.distance <= 46).length, 1, 'Touch did not select a unique visible target');
  if (result === 'miss') assert(first.actors.some(a => a.distance <= 46 && a.jumping));
  const actual = timeline.find(f => f.frame > confirmed.frame && !f.phase && f.feedback === result);
  assert(actual && actual.readable && actual.field && actual.original);
  const active = timeline.filter(f => f.frame >= confirmed.frame && f.frame < actual.frame);
  assert(active.length);
  for (const f of active) {
    assert(f.field && f.original && f.phase, 'Field changed or showed a gap before the terminal result');
    assert(!f.overlay && !f.pc && !f.adventure && !f.refresh, 'A new control intercepted the field during a throw');
    assert(!f.feedback && !f.review, 'A stale or premature throw message was displayed');
    assert(f.top?.disabled, 'Top refresh did not remain disabled throughout the throw');
  }
  const phases = active.map(f => f.phase).filter((p, i, a) => p !== a[i - 1]);
  const expected = result === 'calmed' ? ['flying'] : result === 'miss' ? ['flying', 'missed']
    : result === 'caught' ? ['flying', 'shaking', 'caught'] : ['flying', 'shaking'];
  assert.deepEqual(phases, expected);
  const shaking = active.filter(f => f.phase === 'shaking');
  if (result === 'calmed') assert.equal(shakes, undefined);
  else if (result === 'miss') assert.equal(shakes, 0);
  else {
    assert((result === 'caught' ? [3] : [1, 2]).includes(shakes));
    assert(shaking.length >= 2);
    for (const f of shaking) {
      assert.equal(f.shake.count, shakes);
      assert(Math.abs(f.shake.ms * shakes - (result === 'caught' ? 850 : 580)) < 0.1);
    }
  }
  const settled = timeline.filter(f => f.frame >= actual.frame);
  assert(settled.length >= 2);
  const empty = nextCount === 0;
  const eligibility = options.eligibility;
  assert(eligibility && typeof eligibility.enabled === 'boolean', 'Missing independent refresh eligibility');
  assert.equal(reserve && empty, eligibility.pool > 0 && empty);
  assert(eligibility.pool >= nextCount);
  for (const f of settled) {
    assert(f.field && f.original && !f.phase && f.readable && f.feedback === result);
    assert(!f.review, 'A review notice overlapped a successful throw');
    assert.equal(f.roaming, nextCount);
    assert.equal(f.actors, nextCount, 'Rendered members differ from the confirmed roster');
    assert.equal(f.capacity, eligibility.capacity);
    assert.equal(f.top?.disabled, !eligibility.enabled, 'Top refresh eligibility is incorrect');
    if (f.refresh) assert.equal(f.refresh.disabled, !eligibility.enabled, 'Field refresh eligibility is incorrect');
    assert.equal(f.count[item], beforeCount - 1);
    assert.equal(f.overlay, empty);
    assert.equal(!!f.pc, result === 'caught');
    assert.equal(!!f.adventure, empty && !reserve);
    assert.equal(!!f.refresh, empty && reserve);
  }
  if (waiting) {
    const release = trace.marks.find(m => m.label === 'release-server-reply');
    assert(release && release.at - first.at >= 600);
    assert(active.filter(f => f.time < release.at).every(f => f.phase === 'flying'));
    assert.equal(at(release.state).count[item], beforeCount);
  }
  if (repeat || held || cancelled) {
    const extra = touches[1];
    assert(extra && extra.target === 'field' && extra.hit === 'field');
    assert.deepEqual([extra.x, extra.y], [first.x, first.y]);
    assert.equal(touches.length, 2);
    if (repeat) assert(extra.at - first.at > 0 && extra.at - first.at < 300);
    if (empty && !cancelled) assert(inside(reserve ? actual.refresh : actual.adventure, extra));
    if (held) {
      assert(at(extra.state).phase, 'Second contact did not begin during the animation');
      const release = trace.events.find(e => e.at > extra.at && e.type === 'touchend');
      assert(release && release.at > actual.time, 'Contact did not span the terminal frame');
    }
    if (cancelled) {
      assert(at(extra.state).phase && trace.events.some(e => e.at >= extra.at && /cancel/.test(e.type)));
      assert.equal(clicks.length, 1);
    }
    // A compatibility click after a long hold may arrive at the new button.
    // Its default must have been prevented. No new action or navigation is allowed.
    assert(clicks.every(e => e.target === 'field' || held && e.prevented === true), 'A click changed ownership');
  }
  if (!repeat && !held && !cancelled) assert.equal(touches.length, waiting ? 2 : 1);
  return { phases, shakes, eligibility, confirmedAt: click.at, firstPaint, frameCount: frames.length, flight: confirmed.frame,
    shake: active.find(f => f.phase === 'shaking')?.frame, finalEffect: active.at(-1).frame,
    stable: actual.frame, lastActive: active.slice(-4).map(f => f.frame),
    firstStable: settled.slice(0, 3).map(f => f.frame), secondMs: touches[1] ? touches[1].at - first.at : null };
}
