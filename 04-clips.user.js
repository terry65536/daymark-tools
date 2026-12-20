// ==UserScript==
// @name          留一段
// @namespace     urn:local:daymark:tools
// @version       1.0.0
// @description   小宇宙和哔哩哔哩。Alt+Shift+K 记下刚才 20 秒，Alt+Shift+L 回听、循环或导出笔记。
// @match         https://www.xiaoyuzhoufm.com/*
// @match         https://www.bilibili.com/*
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
  function hotkeys(map) {
    window.addEventListener('keydown', e => {
      if (!e.isTrusted || !e.altKey || !e.shiftKey || e.ctrlKey || e.metaKey || e.repeat || e.isComposing) return;
      if (e.target === host || e.target?.isContentEditable || e.target?.closest?.('textarea,input,select,[role=textbox]')) return;
      const cb = map[e.code];
      if (typeof cb === 'function') {e.preventDefault(); e.stopPropagation(); cb();}
    },true);
  }
  function download(name, body, mime) {
    const url = URL.createObjectURL(new Blob([body],{type:mime}));
    const a = el('a',{href:url,download:name});
    root.append(a);
    a.click();
    a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  }

  function episode() {
    const u = new URL(location.href);
    const bili = u.hostname==='www.bilibili.com';
    const part = Math.max(1,Math.min(99999,parseInt(u.searchParams.get('p'),10)||1));
    const id = bili ? u.pathname.match(/^\/video\/(BV\w+|av\d+)(?:\/|$)/i)?.[1]
      : u.pathname.match(/^\/episode\/([a-z0-9]+)(?:\/|$)/i)?.[1];
    if (!id) return null;
    const url = u.origin+(bili?'/video/'+id+'/?p='+part:'/episode/'+id);
    const key = 'clips:'+url;
    return {key,url,bili,part,title:document.title.replace(/\s*[-_|｜]?\s*(哔哩哔哩|小宇宙 - 听播客).*$/,'').trim()};
  }
  function player(ep) {
    if (!ep) return;
    const all=Array.from(document.querySelectorAll(ep.bili?'video':'audio'))
      .filter(m=>Number.isFinite(m.duration) && m.duration>0 && m.readyState>=1);
    const rank=m=>(m.paused?0:100000000)+(m.closest('#bilibili-player,.bpx-player-container,#bilibiliPlayer')?10000000:0)
      +m.clientWidth*m.clientHeight+(m.currentTime>0?1:0);
    return all.sort((a,b)=>rank(b)-rank(a))[0];
  }
  const time=s=>[Math.floor(s/3600),Math.floor(s/60)%60,Math.floor(s)%60].slice(s>=3600?0:1)
    .map(n=>String(n).padStart(2,'0')).join(':');
  const range=c=>time(c.a)+' – '+time(c.b);
  const read=ep=>GM_getValue(ep.key,[]);
  const save=(ep,items)=>GM_setValue(ep.key,items.sort((x,y)=>x.a-y.a));
  let loop=null, showing=null;
  function stop() {
    if (!loop) return;
    clearInterval(loop.timer);
    loop.button.textContent='循环';
    loop=null;
  }
  function listen(ep,c,button) {
    const cancel=loop && loop.button===button;
    stop();
    if (cancel) return;
    const m=player(ep);
    if (!m || episode()?.key!==ep.key) return toast('请先播放当前这集，再点回听。');
    if (m.duration<c.a || m.duration+1<c.b) return toast('片段超过当前时长，请核对节目或分 P。');
    m.currentTime=c.a;
    m.play().catch(()=>{stop();toast('浏览器没有开始播放，请手动点播放。');});
    if (!button) return;
    button.textContent='停止循环';
    const src=m.currentSrc;
    const timer=setInterval(()=>{
      if (!m.isConnected || m.currentSrc!==src || episode()?.key!==ep.key || m.currentTime<c.a-1 || m.currentTime>c.b+1.5) {stop();return;}
      if (!m.seeking && (m.currentTime>=Math.min(c.b,m.duration)-0.05 || m.ended)) {
        const ended=m.ended;
        m.currentTime=c.a;
        if (ended) m.play().catch(stop);
      }
    },85);
    loop={button,timer};
  }
  function capture(seconds=20) {
    const ep=episode(), m=player(ep);
    if (!m || m.currentTime<1) return toast('请先在单集页播放至少 1 秒。');
    const b=Math.floor(m.currentTime), a=Math.max(0,b-seconds);
    const clips=read(ep);
    if (clips.length>=200) return toast('本集已有 200 条记录，请先导出并清理。');
    if (clips.some(c=>c.a===a && c.b===b)) return toast('该片段已经保存。','查看',library);
    const c={a,b,note:'',id:Date.now()};
    save(ep,[...clips,c]);
    if (showing===ep.key) library(c.id);
    else toast('已存下 '+range(c),'写笔记',()=>library(c.id));
  }
  const md=s=>s.replace(/[\r\n]+/g,' ').replace(/[\\`*_[\]<>#|!]/g,'\\$&');
  function exportNotes(ep) {
    const items=read(ep);
    if (!items.length) return toast('先保存一段再导出。');
    const out=['# '+md(ep.title)+(ep.bili?' · P'+ep.part:''),'',ep.url,''];
    for (const c of items) {
      const link=ep.url+(ep.bili?'&t='+c.a:'')+'#clipnote='+c.a+'-'+c.b;
      out.push('- ['+range(c)+']('+link+') '+md(c.note));
    }
    download('片段笔记-'+ep.title.replace(/[\\/:*?"<>|\x00-\x1f]/g,'').slice(0,50)+'.md',out.join('\n')+'\n','text/markdown;charset=utf-8');
  }
  function library(focusId) {
    const ep=episode();
    if (!ep) return toast('请在小宇宙单集页或 B 站视频页打开。');
    const items=read(ep);
    const box=panel('听','留一段 · '+items.length+' 条',()=>{stop();showing=null;});
    showing=ep.key;
    const jumps=location.hash.match(/^#clipnote=(\d{1,6})-(\d{1,6})$/);
    box.append(el('strong',{},ep.title+(ep.bili?' · P'+ep.part:'')),
      hint('保存刚听过的内容。笔记自动保存在本机，关闭面板会停止循环。'),
      block('row',...[10,20,60].map(n=>btn('记前 '+n+' 秒',()=>capture(n),n===20?'primary':''))));
    if (jumps && +jumps[2]>+jumps[1]) {
      const c={a:+jumps[1],b:+jumps[2]};
      box.append(btn('回听链接中的 '+range(c),()=>listen(ep,c),'primary'));
    }
    if (!items.length) box.append(block('card','开始播放后按 Alt + Shift + K，可记下刚过去的 20 秒。'));
    let focus;
    for (const c of items) {
      const note=el('input',{aria:'片段笔记',placeholder:'写一句提示，自动保存',maxLength:280,value:c.note});
      note.oninput=()=>save(ep,read(ep).map(x=>x.id===c.id?{...x,note:note.value}:x));
      const repeat=btn('循环',()=>listen(ep,c,repeat));
      const remove=btn('移除',()=>{
        if (remove.textContent!=='确认移除') {remove.textContent='确认移除';return;}
        save(ep,read(ep).filter(x=>x.id!==c.id));library();
      },'danger');
      box.append(block('card',block('row',el('strong',{class:'grow'},range(c)),btn('回听',()=>listen(ep,c)),repeat,remove),note));
      if (c.id===focusId) focus=note;
    }
    if (items.length) box.append(btn('导出本集 Markdown 笔记',()=>exportNotes(ep),'primary'));
    if (focus) {focus.scrollIntoView({block:'nearest'});focus.focus();}
  }
  function linkHint() {
    if (episode() && /^#clipnote=\d{1,6}-\d{1,6}$/.test(location.hash))
      toast('先播放本集，再打开片段回听。','打开片段',library,15000);
  }
  GM_registerMenuCommand('留一段 · 记下刚才 20 秒',()=>capture());
  GM_registerMenuCommand('留一段 · 回听与笔记',()=>library());
  hotkeys({KeyK:()=>capture(),KeyL:()=>library()});
  let last=location.href, key=episode()?.key;
  linkHint();
  setInterval(()=>{
    if (last===location.href) return;
    last=location.href;
    const next=episode()?.key;
    if (key!==next) {dismiss();root?.querySelector('.toast')?.remove();tidy();key=next;}
    linkHint();
  },850);
})();
