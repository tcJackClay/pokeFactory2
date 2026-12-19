// §6.3 ownership checks across ordinary navigation, a switch to a new
// synthetic guest and the isolated same-profile signed restore. Import
// scenarios use maskSensitive before opening any page or taking a screenshot.
import assert from 'node:assert/strict';
import { tag } from './harness.mjs';
import { responseFor } from './observation.mjs';
import { button, nav, nextFrame } from './run-recovery-state.mjs';
import { assertVisitor, readPair, refresh } from './action-control.mjs';
import { watchAction } from './action-network.mjs';
import { revisionTag } from './action-protocol.mjs';
import { ledger } from './action-state.mjs';
import { openPeer, backupConfirmation, switchConfirmation } from './action-boundaries.mjs';
import { actualPoint, fieldTap, fieldButtons, lawn, waitCurrentTab } from './action-field-point.mjs';
import { confirmFieldReady, prepareMaster, masterSpec, throwName } from './action-field-fixture.mjs';
import { startFieldTrace } from './action-field-watch.mjs';
import { screen } from './action-economy.mjs';

// Only count oscillators in this test tab. No device/audio-setting access or
// waveform capture. A normal collection uses four tones on the current build.
export async function watchNotes(s) {
  const cdp = await s.page.context().newCDPSession(s.page);
  const notes = [];
  cdp.on('WebAudio.audioNodeCreated', ({ node }) => {
    if (/^Oscillator(?:Node)?$/.test(node.nodeType)) notes.push(s.at());
  });
  await cdp.send('WebAudio.enable');
  const from = notes.length;
  return async () => {
    await cdp.send('WebAudio.disable');
    await cdp.detach();
    return notes.slice(from);
  };
}

export async function leaveField(s, mode) {
  const restore = mode === 'restore-same';
  const reset = mode === 'switch-guest';
  const during = mode === 'leave-animating';
  assert(restore || reset || during || mode === 'leave-pending');
  if (restore) assert(s.result.privacy.sensitive && !s.result.privacy.video);
  await prepareMaster(s);
  const peer = reset || restore ? await openPeer(s, restore) : null;
  if (restore) await backupConfirmation(peer);
  if (reset) await switchConfirmation(peer);
  await s.page.bringToFront();
  const watch = await watchAction(s, masterSpec(s), during ? 'single' : 'held');
  const { t } = watch;
  t.boundary = peer ? mode : 'switch-page';
  const data = s.result.departure = { mode };
  const trace = await startFieldTrace(s);
  const notes = await watchNotes(s);
  let identity, frames;
  try {
    const reply = s.page.waitForResponse(responseFor(s, throwName, 'once'), { timeout: 22000 }).catch(() => null);
    await fieldTap(s, await actualPoint(s), 'commit-before-leaving', t);
    await watch.started();
    assert.equal(t.posts[0].receipt.outcome, 'APPLIED');
    data.before = await trace.wait('still-on-field', v => v.phase === (during ? 'shaking' : 'flying'));
    assert(!data.before.state.pc && !data.before.state.overlay && !data.before.state.feedback);
    await s.shot('before-leaving');
    if (peer) await peer.page.bringToFront();
    if (restore) {
      const [res] = await Promise.all([
        peer.page.waitForResponse(s.origin + '/api/profile/import'),
        peer.tap(button(peer.page, '确认恢复'), 'restore-archive'),
      ]);
      const payload = await res.json();
      assert(res.ok() && payload.verifiedSignature && payload.profile.id === s.visitor);
      assert.deepEqual(ledger(s), t.before);
      const restored = watch.inspect();
      assert.equal(restored.count, 0);
      assert.notEqual(restored.revision, t.posts[0].revision);
      assert.notEqual(restored.revision, t.prior.revision);
      assert.equal(restored.revision, revisionTag(res.headers()['x-action-revision']));
      t.restoreVerified = true;
      data.restored = restored;
      await assertVisitor(peer);
    } else if (reset) {
      await peer.tap(button(peer.page, '确认新档'), 'new-local-guest');
      await button(peer.page, /领取搭档/).waitFor();
      identity = tag(await peer.page.evaluate(() => localStorage.getItem('rogue_profile_id')));
      assert(identity && identity !== s.result.guest);
      data.newGuest = identity;
      await s.page.getByText('其他页面已切换档案', { exact: true }).waitFor();
    } else {
      await s.tap(nav(s, '城镇'), 'leave-in-progress');
      await waitCurrentTab(s, '城镇');
    }
    await s.page.bringToFront();
    if (restore) {
      // A same-guest import invalidates this operation through the review
      // state on the existing tab. A new owner or a departure unmounts it.
      await trace.wait('old-throw-invalidated', f =>
        !f.field || (!f.phase && !f.pc && !f.overlay && !f.feedback));
    } else await lawn(s).waitFor({ state: 'detached' });
    const away = data.away = await trace.mark(restore ? 'same-id-replaced' : 'detached');
    assert(!away.state.field || (restore && !away.state.phase && !away.state.feedback));
    data.departedAt = s.at();
    await s.shot('away');
    if (!during) {
      assert(!t.posts[0].dispatchedAt);
      watch.release();
    }
    const res = await reply;
    assert(res && res.status() === 200 && await res.finished() === null);
    assert.equal(tag(res.request().headers()['x-action-id']), t.posts[0].key);
    assert.equal(revisionTag(res.headers()['x-action-revision']), t.posts[0].revision);
    if (!during) assert(t.posts[0].dispatchedAt >= data.departedAt);
    // Exceed the whole collection timeline, not a replacement cooldown.
    await s.page.waitForTimeout(2000);
    await nextFrame(s);
    await s.shot('past-old-terminal-time');
  } finally {
    try {
      frames = await trace.stop();
      data.noteStarts = await notes();
    } finally { await watch.close(); }
  }
  assert.deepEqual(data.noteStarts, [], 'Capture tones started after leaving the field');
  const afterDeparture = frames.frames.filter(([time]) => time >= data.away.at);
  assert(afterDeparture.length);
  for (const [, i] of afterDeparture) {
    const f = frames.states[i];
    if (restore) assert(!f.feedback && !f.phase && !f.overlay && !f.pc && !f.adventure && !f.refresh);
    else assert(!f.field);
  }
  assert(!await s.page.getByText(/已收录入电脑|再点一次「.+」确认投掷大师球/).isVisible());
  assert.equal(t.counts.applied, 1);
  assert.equal(t.counts.businessPosts, 1);
  const expected = restore ? t.before : t.committed;
  assert.deepEqual(ledger(s), expected);
  if (peer) await peer.page.close();
  if (reset) {
    const guest = () => s.page.evaluate(() => localStorage.getItem('rogue_profile_id')).then(tag);
    assert.equal(await guest(), identity);
    await s.page.reload({ waitUntil: 'domcontentloaded' });
    await button(s.page, /领取搭档/).waitFor();
    assert.equal(await guest(), identity);
    assert.equal(s.result.apiRequests.filter(row => row.action === 'auth/guest').length, 2);
    await s.shot('still-new-guest');
  } else {
    if (!restore) await waitCurrentTab(s, '城镇');
    await assertVisitor(s);
    const recheck = button(s.page, '重新读取进度');
    if (!during) {
      await recheck.and(s.page.locator(':enabled')).waitFor();
      await readPair(s, 'recheck-before-return', () => s.tap(recheck, 'manual-check-after-leaving'), expected);
      data.manualCheck = true;
      data.lookupCount = s.result.pairs.at(-1).checks;
      assert.equal(data.lookupCount, restore ? 0 : 1);
    } else assert(!await recheck.isVisible());
    await refresh(s, 'reload-after-leaving');
    await screen(s, '原野', 'return-to-field');
    await lawn(s).waitFor();
    await nextFrame(s);
    await confirmFieldReady(s, expected.profile, restore);
    const choices = fieldButtons(s);
    assert.equal(await choices.adventure.isVisible(), !restore);
    assert(!await choices.pc.isVisible());
    assert(!await lawn(s).getByText(/已收录入电脑|再点一次/).isVisible());
    await s.shot('returned-without-old-animation');
  }
  assert.deepEqual(s.result.errors, []);
}
