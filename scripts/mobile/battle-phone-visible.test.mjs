import test from 'node:test';
import assert from 'node:assert/strict';
import { observedEffect, reach, confirmPreview, confirmExecuted } from './battle-phone-visible.mjs';

function card(name='招式', target='enemy-1') {
  const points = [[70,200],[25,200],[115,200],[70,179],[70,221]];
  return { role:'move', name, target, pressed:false, pp:15, max:15, disabled:false, shown:true,
    rect:{left:20, right:120, top:174, bottom:226}, viewport:{left:0,right:360,top:0,bottom:640}, clips:[],
    points:['center','left','right','top','bottom'].map((side,i)=>({side,x:points[i][0],y:points[i][1],hit:true})),
    icons:[{title:'水',aria:'水',shown:true,full:true}] };
}
const expected = (value,category='Special') => ({ value, category, move:'招式', target:'enemy-1' });
const icon = title => ({ title, aria:title, shown:true, full:true });
test('recognize only the five battle labels, never infer 1x from a type badge or unknown move', () => {
  for (const [name, value] of [['没有效果',0],['几乎无效',0.25],['效果不好',0.5],['效果绝佳',2],['效果极佳',4]]) {
    const c = card();
    c.icons.push(icon(name));
    assert.deepEqual(observedEffect(c,expected(value)),{source:'visible-icon',value});
    assert.throws(()=>observedEffect(c,expected(1)));
    c.target='enemy-2';
    assert.throws(()=>observedEffect(c,expected(value)));
  }
  const c=card();
  assert.deepEqual(observedEffect(c),{source:'missing-or-unknown'});
  assert.deepEqual(observedEffect(c,expected(undefined,'Status')),{source:'status-without-icon'});
  assert.deepEqual(observedEffect(c,expected(1)),{source:'known-neutral-control',value:1});
  assert.throws(()=>observedEffect(c,expected(4)));
  c.name='另一招式';
  assert.throws(()=>observedEffect(c,expected(1)));
});
test('a hidden, clipped, mismatched or duplicated effectiveness signal is insufficient', () => {
  const names=[{full:false},{shown:false},{aria:'水'},{title:'效果极佳'}];
  for(const patch of names){
    const c=card();
    c.icons.push({...icon('效果绝佳'),...patch});
    assert.throws(()=>observedEffect(c,expected(2)));
  }
  const c=card();
  c.icons.push(icon('没有效果'),icon('没有效果'));
  assert.throws(()=>observedEffect(c));
});
test('the viewport, each scrolling ancestor, navigation and all real points are checked independently', () => {
  const c=card();
  assert(reach(c).usable && !reach(c).below44);
  for (const cause of ['x','y','viewport','nav','disabled','hidden','cover']){
    const d=card();
    if(cause==='x')d.clips.push({x:true,y:false,rect:{left:21,right:300,top:190,bottom:202}});
    if(cause==='y')d.clips.push({x:false,y:true,rect:{left:60,right:70,top:175,bottom:202}});
    if(cause==='nav')d.nav={left:0,right:360,top:222,bottom:640};
    if(cause==='viewport')d.viewport.bottom=225;
    if(cause==='disabled')d.disabled=true;
    if(cause==='hidden')d.shown=false;
    if(cause==='cover')d.points.at(-1).hit=false;
    assert(!reach(d).usable,cause);
  }
  c.points[3].x+=20;
  assert.throws(()=>reach(c));
});
const stage=()=>({actor:'受控成员',writes:2,cards:['A','B','C','D'].map(n=>card(n))});
test('changing a preview is free, only the confirmed move costs a single PP',()=>{
  const before=stage(),a=stage(),b=stage(),done=stage();
  a.cards[0].pressed=b.cards[2].pressed=true;
  a.confirm=card('出招');
  b.confirm=card('出招');
  confirmPreview(before,a,0);
  confirmPreview(a,b,2);
  done.cards[2].pp--;
  done.played=['C'];
  confirmExecuted(before,done,2);
  for(const fault of ['missing-pp','early-pp','wrong-card','confirmed-too-soon','hidden-button','actor']) {
    const f=structuredClone(b);
    if(fault==='missing-pp')f.cards[2].pp=null;
    if(fault==='early-pp')f.cards[2].pp--;
    if(fault==='wrong-card')f.cards[0].pressed=true;
    if(fault==='confirmed-too-soon')f.writes++;
    if(fault==='hidden-button')f.confirm.shown=false;
    if(fault==='actor')f.actor='另一成员';
    assert.throws(()=>confirmPreview(a,f,2));
  }
  for(const fault of ['no-cost','double-cost','additional-write','actor','wrong-action','replayed']) {
    const f=structuredClone(done);
    if(fault==='no-cost')f.cards[2].pp++;
    if(fault==='double-cost')f.cards[2].pp--;
    if(fault==='additional-write')f.writes++;
    if(fault==='actor')f.actor='另一成员';
    if(fault==='wrong-action')f.played=['A'];
    if(fault==='replayed')f.played.push('C');
    assert.throws(()=>confirmExecuted(before,f,2));
  }
});
