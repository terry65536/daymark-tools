// ==UserScript==
// @name          盯一块
// @namespace     urn:local:daymark:tools
// @version       1.0.0
// @description   按 Alt+Shift+X 选一块文字，重访时按行对比，忽略排序变化。
// @match         https://*/*
// @run-at        document-idle
// @noframes
// @grant         GM_registerMenuCommand
// @grant         GM_getValue
// @grant         GM_setValue
// @grant         GM_deleteValue
// ==/UserScript==

(() => {
  'use strict';
  if (window.top !== window.self) return;

  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [k,v] of Object.entries(props)) {
      if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
      else if (k === 'class') node.className = v;
      else if (k === 'aria') node.setAttribute('aria-label', v);
      else node[k] = v;
    }
    node.append(...children.filter(x => x != null));
    return node;
  }
  const btn = (label, onclick, cls = '') => el('button', {type:'button', class:cls, onclick}, label);
  const block = (cls,...nodes) => el('div',{class:cls},...nodes);
  const hint = s => block('hint',s);
  let host, root, pane, toastTimer, onDismiss;
  function mount() {
    if (host?.isConnected) return;
    host = el('div');
    host.style.cssText = 'all:initial!important;position:fixed!important;z-index:2147483646!important;inset:0!important;display:block!important;pointer-events:none!important';
    root = host.attachShadow({mode:'closed'});
    const style = el('style');
    style.textContent = [
      ':host{color-scheme:light}*{box-sizing:border-box}div,button,input,select,textarea{font:14px/1.55 system-ui,"Microsoft YaHei",sans-serif;color:#1d3040;letter-spacing:0;text-align:left}',
      '.panel,.toast{pointer-events:auto;position:fixed;right:16px;background:#fff;border:1px solid #d5dfdf;border-radius:16px;box-shadow:0 12px 48px #0e313328,0 3px 9px #17272e12;overflow-wrap:anywhere}',
      '.panel{bottom:16px;width:min(454px,calc(100vw - 32px));max-height:calc(100vh - 36px);overflow:auto;overscroll-behavior:contain}',
      '.bar{position:sticky;top:0;z-index:2;background:white;border-bottom:1px solid #e2e8ea;padding:12px 16px;display:flex;align-items:center;gap:10px}',
      '.bar b{flex:1;font-size:17px}.logo{background:#116c60;color:#fff;border-radius:9px;font-size:16px;text-align:center;line-height:31px;width:31px;height:31px;font-weight:700}',
      '.body,.stack{display:grid;gap:12px;grid-template-columns:minmax(0,1fr)}.body{padding:16px}.row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.grow{flex:1;min-width:0}.hint{color:#536572;font-size:13px}',
      '.card{border-radius:11px;background:#f3f7f7;padding:12px;display:grid;grid-template-columns:minmax(0,1fr);gap:8px}.warn{color:#984409;font-size:13px}.plus,.minus{padding:6px 9px;border-radius:6px;white-space:pre-wrap}.plus{background:#def6eb;color:#105c47}.minus{background:#ffece6;color:#90391c}',
      'button,input,textarea,select{max-width:100%;border-radius:8px;border:1px solid #cbd6d9;background:white;padding:7px 10px;min-width:0}input[type=checkbox]{accent-color:#116c60;width:16px;height:16px;margin:0;vertical-align:middle}textarea{width:100%;resize:vertical;min-height:68px}textarea:focus,input:focus,button:focus-visible{outline:2px solid #10927c;outline-offset:1px}',
      'button{cursor:pointer;line-height:1.45;font-weight:550;text-align:center}button:hover{background:#edf5f4;border-color:#a1b6b6}.primary{background:#116c60;color:white;border-color:#116c60}.primary:hover{background:#0a5047}.quiet{background:transparent;border-color:transparent;color:#4c616c}.danger{color:#a13826}button:disabled{opacity:.5;cursor:default}',
      '.toast{top:18px;background:#112f34;color:#fff;padding:12px 16px;max-width:min(400px,90vw);display:flex;align-items:center;gap:10px;border:0;z-index:5}.toast button{padding:5px 10px;flex:none}.preview{max-height:210px;overflow:auto;white-space:pre-wrap;line-height:1.7}label{display:flex;align-items:center;gap:6px;flex-wrap:wrap}small{font-size:12px;color:#566b77}strong{font-weight:680}',
      '.panel:has(~ .toast){max-height:calc(100vh - 106px)}@media(min-width:940px){.panel:has(~ .toast){max-height:calc(100vh - 36px)}.panel~.toast{right:490px}}'
    ].join('');
    root.append(style);
    document.documentElement.append(host);
  }
  function dismiss() {
    pane?.remove();
    pane = null;
    const fn = onDismiss;
    onDismiss = null;
    fn?.();
    window.removeEventListener('keydown', escapePanel, true);
    tidy();
  }
  function escapePanel(e) {
    if (e.key === 'Escape' && pane) { e.stopPropagation(); dismiss(); }
  }
  function tidy() {
    if (!root?.querySelector('.panel,.toast')) host?.remove();
  }
  function panel(mark, title, closeFn) {
    dismiss();
    mount();
    root.querySelector('.toast')?.remove();
    onDismiss = closeFn;
    const content = block('body');
    pane = block('panel',block('bar',block('logo',mark),el('b',{},title),btn('关闭',dismiss,'quiet')),content);
    pane.setAttribute('role','dialog');
    pane.setAttribute('aria-label',title);
    pane.addEventListener('keydown',e=>e.stopPropagation());
    root.append(pane);
    window.addEventListener('keydown', escapePanel, true);
    return content;
  }
  function toast(text, action, callback, ms = 5200) {
    mount();
    clearTimeout(toastTimer);
    root.querySelector('.toast')?.remove();
    const box = block('toast',text);
    const remove = () => {box.remove(); tidy();};
    if (action) box.append(btn(action,()=>{remove(); callback();}));
    box.setAttribute('role','status');
    root.append(box);
    toastTimer = setTimeout(remove,ms);
  }
  function hotkeys(map) {
    window.addEventListener('keydown', e => {
      if (!e.isTrusted || !e.altKey || !e.shiftKey || e.ctrlKey || e.metaKey || e.repeat || e.isComposing) return;
      if (e.target === host || e.target?.isContentEditable || e.target?.closest?.('textarea,input,select,[role=textbox]')) return;
      const cb = map[e.code];
      if (typeof cb === 'function') {e.preventDefault(); e.stopPropagation(); cb();}
    },true);
  }

  function pageId() {
    const u = new URL(location.href);
    for (const k of [...u.searchParams.keys()]) if (/^(utm_.*|spm|fbclid|gclid|from_source)$/i.test(k)) u.searchParams.delete(k);
    if (!/^#!?\//.test(u.hash)) u.hash='';
    u.searchParams.sort();
    return u.href;
  }
  async function storageKey(id) {
    const bytes = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(id));
    return 'area:'+Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('');
  }
  function locate(target) {
    const parts=[];
    for (let node=target; node && node!==document.documentElement; node=node.parentElement) {
      if (node.id && node.id.length<80 && !/\d{6,}/.test(node.id)) {
        const q='#'+CSS.escape(node.id);
        if (document.querySelectorAll(q).length===1) {parts.unshift(q);break;}
      }
      const tag=CSS.escape(node.localName);
      const peers=Array.from(node.parentElement.children).filter(n=>n.localName===node.localName);
      const label=Array.from(node.classList).find(c=>/^[A-Za-z_-][\w-]{1,42}$/.test(c) && !/active|hover|selected|focus|^css-/.test(c) &&
        peers.filter(p=>p.classList.contains(c)).length===1);
      parts.unshift(tag+(label ? '.'+CSS.escape(label) : peers.length>1 ? ':nth-of-type('+(peers.indexOf(node)+1)+')' : ''));
    }
    return parts.join(' > ');
  }
  function extract(node,filter='') {
    if (!node?.isConnected || !node.getClientRects().length || node.closest('form,[contenteditable=true],input,textarea,select') ||
      node.querySelector('textarea,input[type=password],[contenteditable=true]')) return {error:'请选可见的非编辑文字区域。'};
    const value=node.innerText||'';
    if (value.length>75000) return {error:'范围过大，请选择更小的区域。'};
    const raw=value.split(/\r?\n/).map(s=>s.replace(/\s+/g,' ').trim()).filter(Boolean);
    if (!raw.length) return {error:'选区没有可见文字。'};
    const lines=raw.filter(s=>!filter || s.includes(filter));
    if (lines.length>800 || lines.join('\n').length>30000) return {error:'范围过大，请缩小选区或填一个关键词。'};
    return {lines};
  }
  // Count repeated lines separately. Moving a row alone should not trigger a change.
  function difference(a,b) {
    const counts=new Map(),left=[];
    for (const line of b) counts.set(line,(counts.get(line)||0)+1);
    for (const line of a) {
      const n=counts.get(line)||0;
      if (!n) left.push(line); else counts.set(line,n-1);
    }
    return left;
  }
  function resolveArea(record) {
    try {
      const matches=document.querySelectorAll(record.selector);
      if (matches.length!==1 || matches[0].localName!==record.tag) return {error:'原来的区域找不到了，请重新选择。'};
      return {...extract(matches[0],record.filter),node:matches[0]};
    } catch {return {error:'页面结构已变化，请重新选择。'};}
  }
  let picking, addr=pageId(), epoch=0;
  function pick() {
    dismiss();
    picking?.();
    mount();
    const mask=block('');
    mask.style.cssText='position:fixed;border:2px solid #10a084;border-radius:6px;background:#10a08422;pointer-events:none;display:none';
    const tip=block('toast','点击要关注的文字区域，之后可以扩大范围。Esc 取消');
    tip.style.pointerEvents='none';
    root.append(mask,tip);
    function hover(e) {
      if (!(e.target instanceof HTMLElement)) return;
      const {left,top,width,height}=e.target.getBoundingClientRect();
      Object.assign(mask.style,{display:'block',top:top+'px',left:left+'px',width:width+'px',height:height+'px'});
    }
    function stop() {
      window.removeEventListener('mousemove',hover,true);
      window.removeEventListener('click',choose,true);
      window.removeEventListener('keydown',escape,true);
      tip.remove();mask.remove();picking=null;tidy();
    }
    function escape(e) {if(e.key==='Escape'){e.stopPropagation();stop();}}
    function choose(e) {
      if (!e.isTrusted) return;
      e.preventDefault();e.stopImmediatePropagation();
      const target=e.target;
      stop();
      if (!(target instanceof HTMLElement) || target===host) return toast('请重新选择普通文字区域。');
      preview(target);
    }
    picking=stop;
    window.addEventListener('mousemove',hover,true);
    window.addEventListener('click',choose,true);
    window.addEventListener('keydown',escape,true);
  }
  function preview(target) {
    const id=pageId(), chain=[];
    for (let n=target;n && n!==document.body && n!==document.documentElement;n=n.parentElement) chain.push(n);
    if (!chain.length) return toast('请选择页面中的段落、列表或表格。');
    const box=panel('盯','盯一块 · 确认范围');
    let level=0;
    const up=btn('扩大范围',()=>{level++;redraw();});
    const down=btn('缩小范围',()=>{level--;redraw();});
    const filter=el('input',{aria:'只看含关键词的行',placeholder:'可选，只看含这段文字的行',maxLength:100,oninput:()=>redraw()});
    const info=hint(''), sample=block('card preview');
    const save=btn('保存当前范围',async()=>{
      const key=await storageKey(id);
      const node=chain[level], word=filter.value.trim(), snap=extract(node,word);
      if (pageId()!==id || !snap.lines?.length) return toast('页面已改变，请重新选择。');
      const selector=locate(node);
      if (document.querySelectorAll(selector).length!==1 || document.querySelector(selector)!==node) return toast('无法唯一定位，请尝试扩大范围。');
      if (GM_getValue(key,null) && save.textContent!=='确认替换原记录') {save.textContent='确认替换原记录';return;}
      GM_setValue(key,{selector,tag:node.localName,filter:word,lines:snap.lines,time:Date.now()});
      epoch++;
      dismiss();
      toast('已保存 '+snap.lines.length+' 行。重访此页时会自动对比。','查看',()=>show());
    },'primary');
    function redraw() {
      const node=chain[level], snap=extract(node,filter.value.trim());
      up.disabled=level===chain.length-1;down.disabled=level===0;
      save.disabled=!snap.lines?.length;
      save.textContent='保存当前范围';
      info.textContent=snap.error || (node.localName+' · '+snap.lines.length+' 行，预览前 30 行');
      sample.textContent=snap.lines?.slice(0,30).join('\n')||'没有可保存的文字';
    }
    box.append(block('row',up,down,btn('重选',pick,'quiet')),filter,info,sample,
      hint('每个网址保存一处。文字会保存在本机脚本存储中，请避开敏感信息。'),save);
    redraw();
  }
  async function show() {
    picking?.();
    const id=pageId(),key=await storageKey(id);
    if (id!==pageId()) return;
    const rec=GM_getValue(key,null);
    if (!rec) {pick();return;}
    const box=panel('盯','盯一块 · 变化记录');
    const snap=resolveArea(rec);
    box.append(hint('上次保存于 '+new Date(rec.time).toLocaleString()+(rec.filter?' · 仅含「'+rec.filter+'」':'')));
    const del=btn('删除记录',()=>{
      if (del.textContent!=='确认删除') {del.textContent='确认删除';return;}
      GM_deleteValue(key);dismiss();toast('已移除此页的记录。');
    },'danger');
    if (snap.error) box.append(block('warn',snap.error));
    else {
      const add=difference(snap.lines,rec.lines), lost=difference(rec.lines,snap.lines);
      box.append(el('strong',{},add.length+lost.length ? '新增 '+add.length+' 行，移除 '+lost.length+' 行' : '内容没有变化'));
      if (lost.length && lost.length===rec.lines.length) box.append(block('warn','原有行全部消失。请检查是否还在比较同一区域。'));
      if (add.length || lost.length) {
        const rows=block('preview');
        for (const line of add) rows.append(block('plus','＋ '+line));
        for (const line of lost) rows.append(block('minus','− '+line));
        box.append(rows);
        const update=btn('将当前内容设为基准',()=>{
          const latest=GM_getValue(key,null), current=resolveArea(rec);
          if (id!==pageId() || latest?.time!==rec.time || JSON.stringify(current.lines)!==JSON.stringify(snap.lines)) {
            toast('内容刚刚改变，请重新对比。');show();return;
          }
          if (lost.length===rec.lines.length && update.textContent!=='确认替换全部内容') {update.textContent='确认替换全部内容';return;}
          GM_setValue(key,{...rec,lines:snap.lines,time:Date.now()});dismiss();toast('已更新，下次将与这份内容比较。');
        },'primary');
        box.append(update);
      } else box.append(block('card preview',rec.lines.slice(0,30).join('\n')));
      box.append(btn('定位到选区',()=>{
        snap.node.scrollIntoView({behavior:'smooth',block:'center'});
        snap.node.animate?.([{outline:'4px solid #10a084'},{outline:'4px solid transparent'}],1800);
      }));
    }
    box.append(block('row',btn('重新比较',()=>show()),btn('重选',pick),del));
  }
  async function revisit() {
    const n=++epoch,id=pageId(),key=await storageKey(id);
    if (n!==epoch || !GM_getValue(key,null)) return;
    let last='';
    for (let i=0;i<12;i++) {
      await new Promise(r=>setTimeout(r,i===0?1500:900));
      if (n!==epoch || pageId()!==id || picking || pane) return;
      const rec=GM_getValue(key,null);
      if (!rec) return;
      const snap=resolveArea(rec);
      if (!snap.error) {
        const a=difference(snap.lines,rec.lines).length,b=difference(rec.lines,snap.lines).length;
        const mark=JSON.stringify(snap.lines);
        if (mark===last && (a||b)) {
          toast('盯一块 · 新增 '+a+' 行，移除 '+b+' 行','查看变化',()=>show(),16000);return;
        }
        last=mark;
      } else if (i===11) toast('盯一块 · 无法读取原来的区域','检查',()=>show());
    }
  }
  GM_registerMenuCommand('盯一块 · 选区或查看变化',()=>show());
  hotkeys({KeyX:()=>show()});
  revisit();
  setInterval(()=>{
    if (location.href===previousURL) return;
    previousURL=location.href;
    const current=pageId();
    if (addr!==current) {addr=current;picking?.();dismiss();root?.querySelector('.toast')?.remove();tidy();revisit();}
  },1200);
  let previousURL=location.href;
})();
