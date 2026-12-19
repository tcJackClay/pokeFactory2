// D02 #49. A row always starts with a new temporary service, guest and context.
export const kinds = ['transfer','card','seed','banner','report'];
export const modes = ['absent','no-method','throw','reject','resolve','late-resolve','late-reject'];
export const extraModes = ['getter','no-promise','invalid-value'];
export const hasMethod = mode => !['absent','no-method','getter'].includes(mode);
export const hasPromise = mode => hasMethod(mode) && !['throw','no-promise'].includes(mode);
export const succeeds = mode => mode === 'resolve' || mode === 'late-resolve';
export const delayed = mode => mode === 'late-resolve' || mode === 'late-reject';
export const names = {transfer:'复制引继码',card:'复制卡片',seed:'复制种子',banner:'复制种子',report:'复制战报'};
export const boards = {mine:'我的',lap:'冠军连战',hall:'殿堂墙',score:'总分'};
export const messages = {
  pending:'还在等待复制结果，也可以手动选取文字。',
  failed:'复制失败。请手动选取文字，或再次点复制。',
  busy:'上次复制尚未完成。请先手动选取文字。',
  uncertain:'仍未收到复制结果。请手动选取文字。',
  manual:'请手动选取文字，或再次点复制。',
  expired:'引继码已过期，请重新生成。',
  unavailable:'无法确认引继码是否有效，请重新生成。',
};
export const viewport = width => ({width,height: width===360 ? 640 : 844});
export const matrix = kinds.flatMap((kind,k) => modes.map((mode,i) => {
  const group = delayed(mode) ? 'late' : mode==='resolve' ? 'immediate' : 'denied';
  const board = ['seed','report'].includes(kind) ? ['mine','lap','hall','score'][i % 4]
    : kind==='banner' ? ['lap','hall','score'][i % 3] : null;
  return {id:kind+'-'+mode,group,kind,mode,board,width:(i+k)%2 ? 390:360};
}));
const extras = extraModes.map((mode,i) => ({
  id:'card-'+mode,group:'invalid',kind:'card',mode,board:null,width:i===1 ? 390:360,
}));
const transitions = [
  // Each edge has an independent guest; tests exercise re-entry, not a callback in isolation.
  ['slow','timeout-same','card',null,360],
  ['slow','timeout-cross','seed','mine',390],
  ['stale','same-seed-other-row','seed','mine',360],
  ['stale','banner-to-row','banner','score',390],
  ['stale','seed-to-report','seed','hall',360],
  ['stale','board-change','report','lap',390],
  ['stale','difficulty-back','report','mine',360],
  ['stale','mode-filter','seed','mine',390],
  ['stale','section-back','card',null,360],
  ['stale','unmount-reopen','card',null,390],
  ['stale','old-clear-timer','seed','mine',360],
  ['stale','profile-switch','card',null,390],
  ['stale','hidden-reopen','report','score',360],
  ['renew','replace','transfer',null,360],
  ['renew','replace-denied','transfer',null,390],
  ['renew','replace-lost','transfer',null,360],
  ['renew','invalid-expiry','transfer',null,390],
  ['expiry','expired-before-click','transfer',null,360],
  ['expiry','expired-before-result','transfer',null,390],
  ['expiry','expired-after-success','transfer',null,360],
  ['expiry','expired-hidden','transfer',null,390],
  ['empty','empty-boards','seed','mine',360],
].map(([group,id,kind,board,width])=>({group,id,kind,board,width}));
export const cases = [...matrix,...extras,...transitions];
export const groups = ['slow','late','renew','expiry','denied','stale','invalid','immediate','empty'];
export function select(group,id) {
  if (!!group === !!id) throw Error('one-selector');
  const rows = cases.filter(row => group ? row.group === group : row.id === id);
  if (!rows.length) throw Error('unknown-selector');
  return rows;
}
export function list() {
  return {browser:false,scope:'draft-controlled',count:cases.length,legacy:matrix.length,
    groups:Object.fromEntries(groups.map(group=>[group,select(group).length])),cases};
}
