// ==UserScript==
// @name          小站签到
// @namespace     urn:local:daymark:tools
// @version       1.0.0
// @description   源论坛与古龙岛。打开签到页后核对登录状态，每天最多自动点击一次，可按站开启访问时签到。
// @match         https://srcbbs.com/*
// @match         https://pc.sysbbs.com/*
// @match         https://www.gulongdao.com/*
// @run-at        document-idle
// @noframes
// @grant         GM_registerMenuCommand
// @grant         GM_getValue
// @grant         GM_setValue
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

  const forums = new Map([['srcbbs.com','源论坛'],['pc.sysbbs.com','源论坛'],['www.gulongdao.com','古龙岛']]);
  const site = forums.get(location.hostname);
  if (!site || location.protocol !== 'https:' || location.port) return;
  const pageURL = '/k_misign-sign.html';
  const opt = 'visit:' + location.hostname;
  const today = () => new Date(Date.now()+28800000).toISOString().slice(0,10);
  const key = uid => 'result:' + site + ':' + uid;
  const read = uid => {
    const rec = GM_getValue(key(uid), {});
    return rec.day === today() ? rec : {};
  };
  const write = (uid,state) => GM_setValue(key(uid), {day:today(),state});
  function onTarget(w) {
    const u = new URL(w.location.href);
    return u.origin === location.origin && (u.pathname === pageURL ||
      (u.pathname === '/plugin.php' && u.searchParams.get('id') === 'k_misign:sign' && !u.searchParams.has('operation')));
  }
  function member(doc) {
    // Only use the numeric ID declared by the Discuz template, never credentials.
    for (const s of doc.head?.querySelectorAll('script:not([src])') || []) {
      const m = s.textContent.match(/\bdiscuz_uid\s*=\s*['"]?(\d+)/);
      if (m) return Number(m[1]);
    }
    return 0;
  }
  function inspect(doc) {
    const area = doc.querySelector('.qdleft');
    if (!area || doc.querySelectorAll('.qdleft').length !== 1) return {kind:'unknown'};
    const button = area.querySelector('a#JD_sign,button#JD_sign');
    const status = (area.querySelector('.paiming .font')?.textContent || '').replace(/\s/g,'');
    const action = (button?.getAttribute('onclick')||'')+' '+(button?.getAttribute('href')||'');
    if (/logging|login|登录/i.test(action)) return {kind:'guest'};
    if (/您的签到排名|您(?:今天|今日)?已(?:经)?签到|签到成功|今日已签/.test(status) ||
        /^(?:已签到|今日已签)$/.test(button?.textContent.trim()||'') ||
        area.querySelector('.btnvisted,.btnvisited')) return {kind:'done'};
    if (!button || !/您(?:今天|今日)还没有签到|今日未签到/.test(status)) return {kind:'unknown'};
    if (doc.querySelectorAll('#JD_sign').length !== 1 || button.matches(':disabled,[aria-disabled=true],[hidden]') ||
        doc.querySelector('.qdleft input:not([type=hidden]),.qdleft [class*=captcha],.qdleft iframe,.qdleft img[src*=seccode]')) return {kind:'unknown'};
    const href = (button.getAttribute('href')||'').trim();
    // Only the plugin's own control on an allowlisted page is eligible.
    if (href && !/^#|^javascript:\s*(?:;|void\s*\(\s*0\s*\)\s*;?)?$/i.test(href)) {
      let u;
      try { u = new URL(href,doc.baseURI); } catch {return {kind:'unknown'};}
      if (u.origin !== location.origin || u.pathname !== '/plugin.php' || u.searchParams.get('id') !== 'k_misign:sign' ||
          u.searchParams.get('operation') !== 'qiandao') return {kind:'unknown'};
    }
    if (!button.classList.contains('J_chkitot') && !/qiandao|misign|签到|ajaxget|sign/i.test(action+' '+button.textContent)) return {kind:'unknown'};
    return {kind:'ready',button};
  }
  const openPage = () => location.assign(pageURL);
  const notice = msg => toast(site+' · '+msg,onTarget(window)?null:'打开签到页',openPage,8500);
  const messages = {
    done:'页面已确认今日签到',
    pending:'今天已点过，页面尚未确认。请手动核对',
    manual:'页面需要手动检查，未自动点击',
    guest:'请在论坛登录后再打开签到页'
  };
  function framePage() {
    const f = el('iframe',{title:'读取本站签到页',hidden:true});
    f.setAttribute('sandbox','allow-scripts allow-same-origin');
    f.style.display = 'none';
    const ready = new Promise((resolve,reject) => {
      const timer = setTimeout(()=>reject(new Error('timeout')),13000);
      f.onload = () => {clearTimeout(timer);resolve(f.contentWindow);};
      f.onerror = () => {clearTimeout(timer);reject(new Error('load'));};
    });
    f.src = pageURL;
    document.documentElement.append(f);
    return {ready,remove:()=>f.remove()};
  }
  const delay = n => new Promise(resolve=>setTimeout(resolve,n));
  async function attempt(uid,direct) {
    const prev = read(uid).state;
    if (prev === 'done') return;
    if (direct && inspect(document).kind === 'done') {write(uid,'done'); return;}
    if (prev === 'pending' || (!direct && prev === 'manual')) {
      if (direct) notice(messages.pending);
      return;
    }
    let frame, clicked = false;
    try {
      let w = window;
      if (!direct) {
        if (!GM_getValue(opt,false)) return;
        write(uid,'manual');
        frame = framePage();
        w = await frame.ready;
      }
      await delay(450);
      if (!onTarget(w) || member(w.document) !== uid) throw new Error('page');
      const state = inspect(w.document);
      if (state.kind === 'done') {write(uid,'done');return;}
      if (state.kind !== 'ready' || (!direct && !GM_getValue(opt,false))) throw new Error('control');
      if (['pending','done'].includes(read(uid).state)) return;
      write(uid,'pending');
      clicked = true;
      state.button.click();
      for (let i=0; i<32; i++) {
        await delay(300);
        if (!onTarget(w) || member(w.document) !== uid) break;
        if (inspect(w.document).kind === 'done') {
          write(uid,'done');
          toast(site+' · '+messages.done);
          return;
        }
      }
      notice(messages.pending);
    } catch {
      if (!clicked && !['done','pending'].includes(read(uid).state)) write(uid,'manual');
      notice(clicked ? messages.pending : messages.manual);
    } finally {frame?.remove();}
  }
  function options() {
    const box = panel('签', site+' · 小站签到');
    const uid = member(document);
    const enabled = GM_getValue(opt,false);
    const msg = uid ? (messages[read(uid).state] || '今天还没有签到记录') : messages.guest;
    const toggle = el('input',{type:'checkbox',checked:enabled,onchange:()=>{
      GM_setValue(opt,toggle.checked);
      info.textContent = toggle.checked ? '已开启，下次打开本站时生效。' : '已关闭，仅在打开签到页时尝试。';
    }});
    const info = hint('开启后，登录并访问本站时会在本页内加载同站签到页。');
    box.append(block('card',el('strong',{},msg),hint('按北京时间和论坛账号记录，每天最多自动点击一次。')),
      el('label',{},toggle,'访问本站其他页面时也自动签到'),info,
      hint('遇到登录、验证码或页面变化请手动处理。仅在允许使用自动签到的站点启用。'),
      btn('打开签到页',openPage,'primary'));
  }
  GM_registerMenuCommand('小站签到 · 状态与设置',options);
  GM_registerMenuCommand('打开本站签到页',openPage);
  const direct = onTarget(window);
  const uid = member(document);
  if (!uid) {if (direct) notice(messages.guest);return;}
  if (!direct && !GM_getValue(opt,false)) return;
  if (!navigator.locks?.request) {notice('浏览器不支持跨标签页锁，请手动签到');return;}
  navigator.locks.request('small-forum-sign-'+uid,{ifAvailable:true},lock=>lock && attempt(uid,direct))
    .catch(()=>notice(messages.manual));
})();
