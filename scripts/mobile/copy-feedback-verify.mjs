import { hasMethod,hasPromise,succeeds,kinds,modes,extraModes,boards,messages } from './copy-feedback-cases.mjs';

export class CheckFailed extends Error {}

export function need(value,key) {
  if (!value) throw new CheckFailed(key);
}
export function verifyAttempt(row,mode,{state='finished',blocked=false,taps=1,success=false,slow=false}={}) {
  const access = blocked ? 0:1;
  const writes = hasMethod(mode) ? access:0;
  const promise = hasPromise(mode) ? writes:0;
  const finished = state==='finished' && promise;
  need(row.installed && !row.forbidden && !row.overflow && !row.wrong,'isolation-or-stale');
  need(row.taps===taps && row.hit && row.sync && row.matched,'input-or-target');
  need(row.accesses===access && row.writes===writes && row.promises===promise,'write-count');
  need(row.fulfilled===Number(!!finished && (succeeds(mode)||mode==='invalid-value'))
    && row.rejected===Number(!!finished && !succeeds(mode) && mode!=='invalid-value'),'promise-result');
  need(row.open===(!!promise && !finished),'outstanding');
  need(!success || (finished && succeeds(mode) && !slow),'impossible-success');
  need(row.copied===Number(success) && row.cleared<=row.copied,'result-order');
  if (slow) need(row.elapsed>=12000 && !row.copied,'deadline');
}
export function verifyUi(row,kind,state) {
  const disabled = ['pending','busy','uncertain'].includes(state);
  const note = ['pending','busy','uncertain','manual','failed'].includes(state);
  const caption = ['pending','copied'].includes(state) ? state:'base';
  need(row.visible && row.live && row.caption===caption && row.enabled===!disabled
    && row.busy===(state==='pending'),'button-state');
  need(row.note===(note ? state:null) && row.notes===Number(note) && row.aligned,'expected-message');
  need(row.other===0 && row.match && row.fields===Number(note && kind!=='transfer'),'wrong-feedback');
  need(row.manual===(kind==='transfer' ? 'code':note ? 'textarea':'none'),'manual-target');
}
export function verifyManual(row) {
  need(row.hit && row.full && (row.touch || row.keyboard) && row.readonly && row.exact,'selected');
}
export function verifyDeadline(row) {
  need(row.pending && row.uncertain && row.disabled && row.elapsed>=12000
    && row.before===1 && row.after===1 && row.outstanding && row.manual && !row.success,'slow-lock');
}
export function verifySuccessTime(row) {
  // Visible duration is checked using mutation timestamps, separately from Node's waits.
  need(row.copied===1 && row.cleared===1 && row.duration>=1650 && row.duration<=2800,'success-lifetime');
}
export function verifyWithdrawn(row,issue) {
  need(row.code===0 && row.copy===0 && row.generated===0 && row.active===0 && row.manual===0
    && row.issue===issue && row.regenerate && !row.legacy,'stale-code-or-notice');
}
export function verifyBoard(row) {
  need(row.status===200 && row.owner && row.api && row.dom && row.redacted && row.otherHidden
    && row.order && row.banner && row.noUnknown,'rank-privacy');
}
export function verifyNetwork(row,{guests,issued}) {
  need(row.guest===guests && row.issue===issued && row.unexpected===0 && row.offsite===0 &&
    row.redeem===0 && row.share===0 && row.pageErrors===0 && row.unsafe===0,'side-effects');
}
export function verifyClean(row) {
  need(row.old===0 && row.note===0 && row.manual===0 && row.active===0,'old-feedback');
}
export function verifySummary(row) {
  need(row.forbidden===0 && row.overflow===0 && row.wrong===0 && row.unassigned===0
    && row.outstanding===0 && row.installed && row.armed===row.clicks,'final-sanity');
}
const values=new Set(['base','other','none','code','textarea','copied',...Object.keys(messages)]);
const fields=new Set((
  'installed confirmed touch guarded boardsInjected owner api dom redacted otherHidden order banner noUnknown status '+
  'guest issue unexpected offsite redeem share pageErrors unsafe verified old active manual note visible live caption '+
  'enabled busy notes aligned other match fields index which forbidden wrong overflow taps hit sync matched accesses '+
  'writes promises fulfilled rejected open elapsed copied cleared duration keyboard exact full readonly focused '+
  'unassigned outstanding armed clicks changed explicit trusted controlledExpiry pending uncertain disabled before '+
  'after success secondVisible clear rotated rotatedAsExpected renew upstream malformed distinct lifetime code copy '+
  'generated regenerate legacy same clientOnly'
).split(' '));
const actions=new Set(['preflight','private-guest','final','network','ledger','clean','attempt','last-attempt',
  'selection','identity','visibility','deadline','past-first-timeout','renew-in-flight','fresh-code',
  'withdrawn','controlled-clock',...Object.keys(boards).map(x=>'board-'+x),...Array.from(values,x=>'ui-'+x),
  ...['issue','replace','replace-denied','replace-lost','invalid-expiry'].map(x=>'issuance-'+x),
  ...kinds.flatMap(kind=>[...modes,...extraModes].map(mode=>'armed-'+kind+'-'+mode))]);
export function safeStep(action,row) {
  need(actions.has(action) && !!row && Object.getPrototypeOf(row)===Object.prototype,'unsafe-step');
  const projected={action};
  for(const [key,value] of Object.entries(row)) {
    need(fields.has(key) && (value===null || typeof value==='boolean' ||
      Number.isSafeInteger(value) && value>=0 && value<=1000000 ||
      (key==='caption'||key==='note'||key==='manual'||key==='issue') && values.has(value)),'unsafe-data');
    projected[key]=value;
  }
  return projected;
}
