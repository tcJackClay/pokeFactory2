// Offline adversarial checks. These are synthetic event projections only.
import assert from 'node:assert/strict';
import test from 'node:test';
import { center, intersection, reduceGesture, verifyInput, verifyOutcome } from './reset-gesture-core.mjs';
import { selectReset } from './reset-gesture.mjs';
const open = { left: 210, right: 290, top: 510, bottom: 542 };
const confirm = { left: 238, right: 300, top: 514, bottom: 544 };
const point = center(open);
const initial = { open, hit:'open', focus:'open', confirm:null, at:20 };
const surface = { open:null, confirm, focus:'body', hit:'confirm', at:52 };
function trace(keys = false, gap = 60) {
  const events = [];
  for (const [i,at] of [30,30+gap].entries()) {
    const target = i ? (keys?'body':'confirm') : 'open';
    const series = keys ? ['keydown', ...(i ? []:['click']),'keyup'] :
      ['pointerdown','touchstart','pointerup','touchend','click'];
    series.forEach((type,n) => events.push({ type, ts:at+n, at:at+n, target, trusted:true, repeat:false,
      surface:i?surface:initial, pointer:keys?null:'touch', ...point }));
  }
  return { point, initial, paints:[surface], events, final:surface };
}
const validate = (t,m='touch') => verifyInput(t, reduceGesture(t,m));
test('only isolated scenarios and the two approved mobile widths', () => {
  assert.equal(selectReset([]).length, 8);
  assert.equal(selectReset(['--only=overlap']).length, 2);
  for(const arg of ['--host=external','--only=overlap,overlap','--width=375','--only=unknown'])
    assert.throws(() => selectReset([arg]));
});
test('shared point is a true intersection even when the old center is outside', () => {
  assert.deepEqual(intersection(open,confirm).point,{x:264,y:528});
  assert.deepEqual(intersection(open,{...confirm,left:280}).point,{x:285,y:528});
  assert.equal(intersection(open,{...confirm,left:290}),null);
  assert.equal(intersection(open,{...confirm,top:543}),null);
});
test('trusted double touches and two separate physical Enter presses are counted differently', () => {
  validate(trace());
  validate(trace(false,40),'overlap');
  validate(trace(false,90));
  validate(trace(true),'enter');
  assert.throws(() => validate(trace(true)));
  assert.throws(() => validate(trace(false),'enter'));
  assert.throws(() => validate(trace(false,39)));
  assert.throws(() => validate(trace(false,91)));
  const repeat=trace(true);repeat.events[3].repeat=true;
  assert.throws(() => validate(repeat,'enter'));
  const fake=trace();fake.events[5].trusted=false;
  assert.throws(() => validate(fake));
  const moved=trace();moved.events[5].y+=2;
  assert.throws(() => validate(moved));
  const early=trace();early.events[5].surface=initial;
  assert.throws(() => validate(early));
});
test('only independent confirmation may replace identity and must keep the prior active run intact', () => {
  const stay={ priorRunRetained:true, priorOwnerRetained:true, originalBeforeRead:true, otherPosts:0,
    guestPosts:0, guestReplies:0,totalGuestPosts:1,sameGuest:true,sameCredential:true,activeAtReload:true,
    originalAtReload:true,bindingStable:true,createdProfiles:0,newBindingMatchesIssued:false };
  const fresh={...stay,guestPosts:1,guestReplies:1,totalGuestPosts:2,sameGuest:false,sameCredential:false,
    activeAtReload:false,originalAtReload:false,createdProfiles:1,newBindingMatchesIssued:true};
  for(const mode of ['cancel','touch','enter','overlap']){
    verifyOutcome(mode,stay);
    assert.throws(() => verifyOutcome(mode,fresh));
  }
  verifyOutcome('confirm',fresh);
  assert.throws(() => verifyOutcome('confirm',stay));
  for(const k of Object.keys(stay)){
    const flip = x => typeof x === 'number' ? x + 1 : !x;
    assert.throws(() => verifyOutcome('touch',{...stay,[k]:flip(stay[k])}));
    assert.throws(() => verifyOutcome('confirm',{...fresh,[k]:flip(fresh[k])}));
  }
});
