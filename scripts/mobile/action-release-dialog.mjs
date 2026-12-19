// C03 replaced each inline confirmation with an independent native dialog.
// Preserve the original business and cancellation checks. Confirm via a
// fresh real press after the sheet has picked its top/bottom action strip.
import assert from 'node:assert/strict';
import { ledger } from './action-state.mjs';
import { button, nextFrame } from './run-recovery-state.mjs';

async function geometry(control) {
  return control.evaluate(el => {
    const { x, y, width, height } = el.getBoundingClientRect();
    const hit = el.contains(document.elementFromPoint(x + width / 2, y + height / 2));
    return { x, y, width, height, hit, enabled: !el.disabled, focus: document.activeElement === el };
  });
}

export async function reviewRelease(s, opener, kind, label) {
  const count = kind === 'cleanup' ? 2 : 1;
  const title = count === 2 ? '全仓清理重复' : '确认放生';
  const dialog = s.page.getByRole('dialog', { name: title, exact: true });
  const list = dialog.getByRole('region', { name: '放生名单和后果', exact: true });
  const cancel = button(dialog, '取消');
  const control = button(dialog, '确认放生 ' + count + ' 只');
  const prior = ledger(s), mark = s.result.apiRequests.length;
  await opener.scrollIntoViewIfNeeded();
  await nextFrame(s);
  const origin = await geometry(opener);
  assert(origin.hit && origin.enabled);
  await s.tap(opener, label);
  await list.waitFor();
  await control.and(s.page.locator(':enabled')).waitFor();
  await nextFrame(s);
  assert(await dialog.evaluate(el => el.matches('dialog[open]:modal') && el.getAttribute('aria-modal') === 'true'));
  const message = await list.innerText();
  assert.match(message, /不可撤销/);
  const preview = {};
  if (count === 2) {
    assert.match(message, /全仓将放生\s*2\s*只，预计补贴\s*\+₽300/);
    const removed = list.getByRole('list', { name: '将放生', exact: true }).getByRole('listitem');
    assert.equal(await removed.count(), 2);
    const shown = await removed.allInnerTexts();
    const rows = shown.map(text => {
      const place = Number(text.match(/常规仓\s*第\s*(\d+)\s*位/)?.[1]);
      const iv = Number(text.match(/个体值\s*(\d+)/)?.[1]);
      const value = Number(text.match(/放生.+\+₽(\d+)/)?.[1]);
      assert(/伊布/.test(text));
      return { place, iv, value };
    }).sort((a, b) => a.place - b.place);
    assert.deepEqual(rows, [{ place: 3, iv: 48, value: 150 }, { place: 4, iv: 54, value: 150 }]);
    assert.match(message, /保留\s*6\s*只/);
    Object.assign(preview, { rows, kept: 6, refund: 300 });
  } else if (kind === 'party') {
    assert.match(message, /第\s*2\s*位/);
    assert.match(message, /携带吃剩的东西/);
    assert.match(message, /退回本局背包/);
    preview.place = 2;
  } else if (kind === 'pc') {
    assert.match(message, /常规仓\s*第\s*2\s*位\s*伊布/);
    assert.match(message, /个体值\s*90/);
    assert.match(message, /携带吃剩的东西/);
    assert.match(message, /退回城镇背包/);
    preview.place = 2;
  } else {
    assert.equal(kind, 'make-room');
    assert.match(message, /个体值\s*120/);
    const match = message.match(/(常规|传说|独特|异域)仓\s*第\s*(\d+)\s*位/);
    assert(match);
    preview.bucket = match[1];
    preview.place = Number(match[2]);
  }
  const approve = await geometry(control);
  const reject = await geometry(cancel);
  const separate = approve.x + approve.width <= origin.x || approve.x >= origin.x + origin.width ||
    approve.y + approve.height <= origin.y || approve.y >= origin.y + origin.height;
  (s.result.releaseReview ??= []).push({ label, kind, count, preview, at: s.at(), origin, approve, reject, separate });
  s.save();
  assert(separate, 'Confirmation overlapped the release opener');
  assert(reject.focus && !approve.focus, 'Cancel must be the default target');
  assert([reject, approve].every(item => item.enabled && item.hit && item.width >= 44 && item.height >= 44));
  await nextFrame(s);
  assert.deepEqual(await geometry(control), approve);
  assert.deepEqual(ledger(s), prior);
  assert.equal(s.result.apiRequests.slice(mark).filter(r => r.method === 'POST').length, 0);
  return { dialog, cancel, control, preview };
}
