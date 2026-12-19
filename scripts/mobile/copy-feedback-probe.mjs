// Entire function is installed before navigation in a disposable Chromium context.
// No page content, error message, code, id or expected value leaves this closure.
export function installProbe({names,messages}) {
  const define = (obj,key,props) => Object.defineProperty(obj,key,{...props,configurable:false});
  const pin = (obj,key,value) => define(obj,key,{value,writable:false});
  const counters = {forbidden:0,overflow:0,wrong:0,unassigned:0,outstanding:0,clicks:0};
  const deny = () => { counters.forbidden++; throw Error('unavailable'); };
  for (const type of ['copy','cut','paste']) {
    window.addEventListener(type,event=>{
      event.preventDefault(); event.stopImmediatePropagation(); counters.forbidden++;
    },true);
  }
  // Never call a saved native getter or method, including during self-test.
  pin(Document.prototype,'execCommand',deny);
  pin(document,'execCommand',deny);
  for (const obj of [Navigator.prototype,navigator]) {
    pin(obj,'share',deny);
    pin(obj,'canShare',deny);
  }
  if (typeof Clipboard!=='undefined') {
    for (const method of ['writeText','readText','write','read']) pin(Clipboard.prototype,method,deny);
  }
  if (typeof Permissions!=='undefined') pin(Permissions.prototype,'query',deny);
  const rows = [];
  const byButton = new WeakMap();
  let active, verified=false, age=0;
  const originalNow=Date.now;
  const expire=()=>{
    if (!age) {
      age=650000;
      Date.now=()=>originalNow()+age;
    }
  };
  const codes=()=>[...document.querySelectorAll('div[tabindex="0"].select-all')];
  const buttons=()=>[...document.querySelectorAll('button')];
  const caption = button => button.getAttribute('aria-label');
  const oldLabels = new Set(['已分享','分享成功','已复制到剪贴板']);
  const noteKeys = Object.keys(messages);
  const notes=()=>[...document.querySelectorAll('p[role="alert"],p[role="status"]')]
    .filter(el=>noteKeys.some(key=>messages[key]===el.textContent));
  const manualFields=()=>[...document.querySelectorAll('textarea[aria-label="手动选取文字"]')];
  const manualElement=row=>row.kind==='transfer' ? codes()[0] : manualFields()[0];
  const isShown = node => {
    if (!node?.isConnected) return false;
    const r=node.getBoundingClientRect(),css=getComputedStyle(node);
    return r.width>0 && r.height>0 && css.display!=='none' && css.visibility==='visible'
      && Number(css.opacity)>0 && node.getAttribute('aria-hidden')!=='true';
  };
  function approved(button) {
    return !!active && active.el===button && active.allow && active.fulfilled===1 && active.writes===1
      && active.matched && active.sync && !active.open;
  }
  function mutations(batch) {
    if (batch.length>4000) {counters.overflow++;return;}
    for (let i=0;i<batch.length;i++) {
      const change=batch[i];
      if (change.type==='attributes') {
        const el=change.target;
        const next=batch.slice(i+1).find(r=>r.type==='attributes' && r.target===el);
        const to=next ? next.oldValue:caption(el);
        if (oldLabels.has(to)) counters.wrong++;
        if (to==='已复制' && change.oldValue!==to) {
          if (!approved(el)) counters.wrong++;
          if (active) {
            active.copied++; active.start=performance.now();
            byButton.set(el,active);
          }
        } else if (change.oldValue==='已复制' && to!=='已复制') {
          const original=byButton.get(el);
          if (original) {
            original.cleared++; original.duration=Math.round(performance.now()-original.start);
            byButton.delete(el);
          }
        }
      } else {
        const checkNode=node=>{
          const text=node.textContent?.trim();
          if (oldLabels.has(text)) counters.wrong++;
          if (text==='已复制' && !approved(node.parentElement?.closest('button')||node.closest?.('button')))
            counters.wrong++;
        };
        if (change.type==='characterData') {
          checkNode(change.target);
          if (change.oldValue==='已复制' && !byButton.has(change.target.parentElement?.closest('button'))
            && !rows.some(r=>r.copied)) counters.wrong++;
        } else for (const node of change.addedNodes) checkNode(node);
      }
    }
  }
  const observer=new MutationObserver(mutations);
  observer.observe(document,{subtree:true,childList:true,characterData:true,characterDataOldValue:true,
    attributes:true,attributeOldValue:true,attributeFilter:['aria-label']});
  const flush=()=>mutations(observer.takeRecords());
  window.addEventListener('touchstart',event=>{
    if (!active || !event.isTrusted) return;
    if (active.el.contains(event.target)) active.touchAt=performance.now();
    if (manualElement(active)?.contains(event.target)) active.manualHit=true;
  },true);
  window.addEventListener('click',event=>{
    const button=event.target.closest?.('button');
    if (!button) return;
    if (active?.el===button) {
      counters.clicks++;
      active.event=event; active.taps++;
      active.hit &&= event.isTrusted && (!event.pointerType || event.pointerType==='touch')
        && button.isConnected && performance.now()-active.touchAt<1200;
      if (active.expireOnClick) expire();
    } else if ([...Object.values(names),'复制中…','已复制'].includes(caption(button))) counters.unassigned++;
  },true);
  const synchronous = row=>!!row.event?.isTrusted && row.event.eventPhase!==Event.NONE;
  const noMethod = Object.freeze({read:deny,write:deny,readText:deny});
  const stub = Object.freeze({...noMethod,writeText(text) {
    const row=active;
    if (!row) return deny();
    row.writes++;row.sync &&= synchronous(row);row.matched &&= text===row.expected;
    if (counters.outstanding) counters.wrong++;
    if (row.mode==='throw') throw Error('unavailable');
    if (row.mode==='no-promise') return undefined;
    row.promises++;counters.outstanding++;row.open=true;row.issued=performance.now();
    const promise=row.mode.startsWith('late-')
      ? new Promise((resolve,reject)=>{row.release=()=>row.mode==='late-resolve'?resolve():reject();})
      :row.mode==='reject'?Promise.reject():Promise.resolve(row.mode==='invalid-value'?false:undefined);
    // Registered before product handlers so any earlier success remains detectable.
    const end=ok=>{
      flush(); row.open=false;counters.outstanding--;
      if (ok) row.fulfilled++; else row.rejected++;
    };
    promise.then(()=>end(true),()=>end(false));
    return promise;
  }});
  const get=function() {
    if (!verified) return stub;
    if (!active) return deny();
    active.accesses++;active.sync &&= synchronous(active);
    if (active.mode==='getter') throw Error('unavailable');
    if (active.mode==='absent') return undefined;
    if (active.mode==='no-method') return noMethod;
    return stub;
  };
  for (const obj of [Navigator.prototype,navigator]) define(obj,'clipboard',{get});
  const installed=()=>[Navigator.prototype,navigator].every(obj=>{
    const desc=Object.getOwnPropertyDescriptor(obj,'clipboard');
    return desc?.get===get && desc.configurable===false && obj.share===deny;
  }) && document.execCommand===deny && Document.prototype.execCommand===deny;
  if (!installed() || navigator.clipboard!==stub || typeof stub.writeText!=='function') return;
  verified=true;
  function snapshot(index) {
    flush();
    const row=rows[index];
    return {installed:installed(),forbidden:counters.forbidden,wrong:counters.wrong,overflow:counters.overflow,
      taps:row.taps,hit:row.hit,sync:row.sync,matched:row.matched,accesses:row.accesses,writes:row.writes,
      promises:row.promises,fulfilled:row.fulfilled,rejected:row.rejected,open:row.open,
      elapsed:row.issued===undefined ? 0:Math.floor(performance.now()-row.issued),
      copied:row.copied,cleared:row.cleared,duration:row.duration};
  }
  function ui(index) {
    flush();
    const row=rows[index], el=row.el;
    const label=caption(el), displayed=el.querySelector('span[aria-live="polite"]');
    const base=names[row.kind], short=row.kind==='seed'||row.kind==='transfer';
    const shown=displayed?.textContent;
    const state=label===base && shown===(short?'复制':base)?'base'
      :label==='已复制' && shown===label?'copied'
      :label==='复制中…' && shown===label?'pending':'other';
    const all=notes(),first=all[0];
    const note=noteKeys.find(key=>messages[key]===first?.textContent)??null;
    const target=manualElement(row);
    const holder=el.parentElement?.parentElement;
    const scope=['seed','report'].includes(row.kind)?holder?.parentElement
      :row.kind==='transfer'?holder:row.kind==='banner'?el.parentElement?.nextElementSibling:el.closest('section');
    const aligned=!first || (isShown(first) && !!scope?.contains(first)
      && first.getAttribute('role')===(note==='pending'?'status':'alert'));
    const correctField=target && isShown(target) && (row.kind==='transfer'?target.textContent===row.expected:
      target.value===row.expected && target.readOnly && first?.parentElement?.contains(target));
    return {
      visible:isShown(el),live:isShown(displayed),caption:state,enabled:!el.disabled,
      busy:el.getAttribute('aria-busy')==='true',note,notes:all.length,aligned,
      other:buttons().filter(b=>b!==el && ['复制中…','已复制'].includes(caption(b))).length,
      match:row.kind==='transfer'?codes().length===1 && !!correctField:!target||!!correctField,
      fields:manualFields().length,manual:!target?'none':row.kind==='transfer'?'code':'textarea',
    };
  }
  pin(window,'__copyLab',Object.freeze({
    ready:()=>verified && installed(),
    arm(el,{kind,mode,expected,allow=false,expireOnClick=false}) {
      flush();
      if (!el?.isConnected||caption(el)!==names[kind]||!expected||typeof expected!=='string') return -1;
      active={el,kind,mode,expected,allow,expireOnClick,taps:0,hit:true,sync:true,matched:true,
        accesses:0,writes:0,promises:0,fulfilled:0,rejected:0,open:false,copied:0,cleared:0,duration:0};
      rows.push(active);
      return rows.length-1;
    },
    settle(index,aged=false) {
      flush();
      const row=rows[index];
      if (!row.open || !row.release) return false;
      if (aged) expire();
      row.release();
      row.release=undefined;
      return true;
    },
    expire,snapshot,ui,
    restore() {age=0;Date.now=originalNow;return Date.now===originalNow;},
    manual(index) {
      const row=rows[index],el=manualElement(row),code=row.kind==='transfer';
      const exact=code?el?.textContent===row.expected:el?.value===row.expected;
      const selection=getSelection();
      const full=exact && (code ? selection?.toString()===row.expected && el.contains(selection.anchorNode)
        && el.contains(selection.focusNode) :el.selectionStart===0 && el.selectionEnd===row.expected.length);
      return {hit:!!row.manualHit,exact,full:!!full,readonly:!!el && (code?!el.isContentEditable:el.readOnly),
        focused:document.activeElement===el};
    },
    clean() {
      flush();
      return {old:buttons().filter(b=>oldLabels.has(b.textContent.trim())).length,
        active:buttons().filter(b=>['已复制','复制中…'].includes(caption(b))).length,
        manual:manualFields().length,note:notes().length};
    },
    withdrawn() {
      const all=notes();
      return {code:codes().length,copy:buttons().filter(b=>caption(b)===names.transfer).length,
        generated:document.body.textContent.includes('已生成一次性引继码，请在新设备输入。')?1:0,
        active:buttons().filter(b=>['已复制','复制中…'].includes(caption(b))).length,
        manual:manualFields().length,issue:all.length===1 && isShown(all[0]) && all[0].getAttribute('role')==='alert'
          ? noteKeys.find(key=>messages[key]===all[0].textContent)??null:null,
        regenerate:buttons().some(b=>b.textContent.trim()==='生成引继码' && !b.disabled && isShown(b)),
        legacy:rows.some(r=>r.kind==='transfer' && document.body.textContent.includes(r.expected))};
    },
    summary() {
      flush();
      return {...counters,installed:installed(),armed:rows.length,writes:rows.reduce((n,r)=>n+r.writes,0),
        copied:rows.reduce((n,r)=>n+r.copied,0)};
    },
  }));
}
