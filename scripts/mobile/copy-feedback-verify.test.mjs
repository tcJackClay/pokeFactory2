import assert from 'node:assert/strict';
import test from 'node:test';
import { createContext,runInContext } from 'node:vm';
import { cases,groups,kinds,modes,boards,select,matrix,names,messages } from './copy-feedback-cases.mjs';
import { installProbe } from './copy-feedback-probe.mjs';
import { safeStep,verifyAttempt,verifyUi,verifyDeadline,verifyClean,verifyManual,verifySuccessTime,
  verifyWithdrawn,verifyNetwork,verifySummary,verifyBoard } from './copy-feedback-verify.mjs';

test('60 unique drafts, complete legacy matrix and per-board targets',()=>{
  assert.equal(cases.length,60);
  assert.equal(new Set(cases.map(r=>r.id)).size,60);
  assert.deepEqual(groups.flatMap(group=>select(group).map(row=>row.id)).sort(),cases.map(r=>r.id).sort());
  assert.throws(()=>select('missing'));assert.throws(()=>select('late','resolve'));
  for(const kind of kinds)for(const mode of modes)assert.equal(matrix.filter(x=>x.kind===kind&&x.mode===mode).length,1);
  for(const key of Object.keys(boards))for(const kind of ['seed','report','banner']) {
    if(kind==='banner'&&key==='mine')continue;
    assert(matrix.some(x=>x.kind===kind && x.board===key));
  }
});
const attempt={installed:true,forbidden:0,wrong:0,overflow:0,taps:1,hit:true,sync:true,matched:true,
  accesses:1,writes:1,promises:1,fulfilled:1,rejected:0,open:false,elapsed:75,copied:1,cleared:1,duration:1800};
const ui={visible:true,live:true,caption:'base',enabled:true,busy:false,note:'failed',notes:1,aligned:true,
  other:0,match:true,fields:1,manual:'textarea'};
function variants(label,checker,row,changes,step) {
  test(label+' positive and negative controls',()=>{
    checker(row);
    const {action,...saved}=safeStep(step,row);assert.equal(action,step);assert.deepEqual(saved,row);
    for(const [key,value] of Object.entries(changes))assert.throws(()=>checker({...row,[key]:value}),key);
  });
}
variants('fulfilled',row=>verifyAttempt(row,'resolve',{success:true}),attempt,
  {installed:false,forbidden:1,overflow:1,wrong:1,taps:2,hit:false,sync:false,matched:false,
    accesses:2,writes:0,promises:0,fulfilled:0,rejected:1,open:true,copied:0,cleared:2},'attempt');
variants('rejected',row=>verifyAttempt(row,'reject'),{...attempt,fulfilled:0,rejected:1,copied:0,cleared:0},
  {rejected:0,copied:1,open:true,writes:2},'attempt');
variants('missing method',row=>verifyAttempt(row,'no-method'),
  {...attempt,writes:0,promises:0,copied:0,cleared:0,fulfilled:0},{writes:1,accesses:0,copied:1},'attempt');
variants('outstanding',row=>verifyAttempt(row,'late-resolve',{state:'open'}),
  {...attempt,open:true,copied:0,cleared:0,fulfilled:0},{open:false,fulfilled:1,copied:1},'attempt');
variants('busy after deadline',verifyDeadline,
  {pending:true,uncertain:true,disabled:true,elapsed:12030,before:1,after:1,outstanding:true,manual:true,success:false},
  {pending:false,uncertain:false,disabled:false,elapsed:11999,before:0,after:2,outstanding:false,manual:false,success:true},'deadline');
variants('message',row=>verifyUi(row,'report','failed'),ui,
  {visible:false,live:false,caption:'copied',enabled:false,busy:true,note:null,notes:2,aligned:false,other:1,
    match:false,fields:0,manual:'none'},'ui-failed');
variants('pending',row=>verifyUi(row,'transfer','pending'),
  {...ui,enabled:false,busy:true,caption:'pending',note:'pending',fields:0,manual:'code'},
  {enabled:true,caption:'copied',busy:false,note:'failed',fields:1,manual:'textarea'},'ui-pending');
variants('manual',verifyManual,{hit:true,full:true,touch:false,keyboard:true,readonly:true,exact:true},
  {hit:false,full:false,keyboard:false,readonly:false,exact:false},'selection');
variants('success lifetime',verifySuccessTime,attempt,{duration:100,copied:2,cleared:0},'last-attempt');
variants('expired',row=>verifyWithdrawn(row,'expired'),
  {code:0,copy:0,generated:0,active:0,manual:0,issue:'expired',regenerate:true,legacy:false},
  {code:1,copy:1,generated:1,active:1,manual:1,issue:'failed',regenerate:false,legacy:true},'withdrawn');
variants('board',verifyBoard,
  {status:200,owner:true,api:true,dom:true,redacted:true,otherHidden:true,order:true,banner:true,noUnknown:true},
  {status:500,owner:false,api:false,dom:false,redacted:false,otherHidden:false,order:false,banner:false,noUnknown:false},'board-lap');
variants('writes',row=>verifyNetwork(row,{guests:1,issued:2}),
  {guest:1,issue:2,unexpected:0,offsite:0,redeem:0,share:0,pageErrors:0,unsafe:0},
  {guest:2,issue:1,unexpected:1,offsite:1,redeem:1,share:1,pageErrors:1,unsafe:1},'network');
variants('clear',verifyClean,{old:0,note:0,manual:0,active:0},{old:1,note:1,manual:1,active:1},'clean');
variants('summary',verifySummary,
  {forbidden:0,overflow:0,wrong:0,unassigned:0,outstanding:0,installed:true,armed:2,clicks:2},
  {forbidden:1,overflow:1,wrong:1,unassigned:1,outstanding:1,installed:false,armed:3,clicks:1},'final');
test('evidence rejects arbitrary labels, raw values, nested objects and unexpected fields',()=>{
  for(const obj of [{code:'hidden'},{issue:'hidden'},{match:[]},{nickname:false},{token:true},
    {copy:Infinity},{hit:{}},{issue:Symbol()},{caption:'hidden'}])assert.throws(()=>safeStep('final',obj));
  assert.throws(()=>safeStep('hidden',{}));
});

// Tiny inert objects in a fresh VM. No host DOM, navigator or application is imported.
function fake(mode='late-resolve',allow=true) {
  const vm=createContext({names,messages,mode,allow},{codeGeneration:{strings:false,wasm:false}});
  const go=code=>runInContext(code,vm,{timeout:500});
  go('var accessed=0, now=1,events={},batch=[],Event={NONE:0},performance={now:()=>now};'+
    'class Document{};class Navigator{get clipboard(){accessed++;throw Error("native")}};'+
    'class Clipboard{};class Permissions{};class MutationObserver{observe(){}takeRecords(){return batch.splice(0)}};'+
    'var navigator=new Navigator(),document=new Document(),window={addEventListener:(key,fn)=>events[key]=fn};'+
    'document.querySelectorAll=()=>[];var el={label:names.seed,contains(e){return this===e},getAttribute(){return this.label},isConnected:true,closest(){return this}};'+
    'function caption(to){batch.push({type:"attributes",target:el,oldValue:el.label});el.label=to};'+
    'var event={target:el,isTrusted:true,pointerType:"touch",eventPhase:3};');
  go('('+installProbe.toString()+')({names,messages})');
  assert(go('window.__copyLab.ready()'));
  go('var api=window.__copyLab;api.arm(el,{kind:"seed",mode,allow,expected:"fiction"});events.touchstart(event);events.click(event)');
  return go;
}
test('isolated preflight, same-click write and only post-fulfillment success',async()=>{
  const go=fake();
  go('navigator.clipboard.writeText("fiction");event.eventPhase=0');
  verifyAttempt(go('api.snapshot(0)'),'late-resolve',{state:'open'});
  go('api.settle(0)');await Promise.resolve();
  go('caption("已复制");api.snapshot(0);now+=1800;caption(names.seed);');
  const row=go('api.snapshot(0)');
  verifyAttempt(row,'late-resolve',{success:true});verifySuccessTime(row);
  assert.equal(go('accessed'),0);
});
for (const [label,setup] of [
  ['before fulfillment','navigator.clipboard.writeText("fiction");caption("已复制");caption(names.seed)'],
  ['wrong text','navigator.clipboard.writeText("other")'],
  ['wrong event','event.eventPhase=0;navigator.clipboard.writeText("fiction")'],
  ['duplicate','navigator.clipboard.writeText("fiction");navigator.clipboard.writeText("fiction")'],
  ['native fallback','try{document.execCommand("copy")}catch{};navigator.clipboard.writeText("fiction")'],
]) test('probe rejects '+label,()=>{
  const go=fake();go(setup);
  assert.throws(()=>verifyAttempt(go('api.snapshot(0)'),'late-resolve',{state:'open'}));
  assert.equal(go('accessed'),0);
});
test('a retired target cannot report a fulfilled write',async()=>{
  const go=fake('late-resolve',false);
  go('navigator.clipboard.writeText("fiction");api.settle(0)');
  await Promise.resolve();go('caption("已复制")');
  assert(go('api.summary().wrong')>0);
  assert.equal(go('accessed'),0);
});
