// ==UserScript==
// @name          划词日历
// @namespace     urn:local:daymark:tools
// @version       1.0.0
// @description   选中通知按 Alt+Shift+J，识别多个中文日期，核对后导出带提醒的 ICS。
// @match         https://*/*
// @run-at        document-idle
// @noframes
// @grant         GM_registerMenuCommand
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

  const HOUR = 3600000, DAY = 24*HOUR, CST = 8*HOUR;
  const datePart = /(?<![\d.])(?:(?:(\d{4})\s*[年./-]\s*)?(\d{1,2})\s*(?:月|[./-])\s*(\d{1,2})(?!\d)(?:日|号)?|今天|今晚|明天|明晚|后天|(?:本|这|下)?(?:周|星期)[一二三四五六日天])/g;
  const clockPart = /^(?:[\s,，:：T、]|[（(]?(?:星期|周)[一二三四五六日天][)）]?|北京时间|于)*(凌晨|早上|上午|中午|下午|傍晚|晚上)?\s*(\d{1,2})(?:\s*(?:[:：](\d{1,2})(?:[:：]\d{2})?|(?:点|时)(半|一刻|三刻|\d{1,2}分?)?))?(?!\d)/;
  const fmt = n => new Date(n).toISOString().slice(0,16);
  function stamp(s) {
    if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(s)) return NaN;
    const ms = Date.parse(s+':00Z');
    return isFinite(ms) && fmt(ms)===s ? ms : NaN;
  }
  function clockAt(s, defaultPm) {
    const m = s.slice(0,60).match(clockPart);
    if (!m || (!m[1] && !/[点时]/.test(m[0]) && m[3]===undefined)) return null;
    const min = ({'半':30,'一刻':15,'三刻':45})[m[4]] ?? parseInt(m[3]||m[4]||'0',10);
    let h = +m[2];
    const pm = m[1] ? /下午|晚上|傍晚/.test(m[1]) : defaultPm;
    if (pm && h < 12) h += 12;
    if (m[1]==='中午' && h<6) h+=12;
    if (/凌晨|上午/.test(m[1]) && h===12) h=0;
    return {bad:h>24 || h===24 && min!==0 || min>59,amount:(60*h+min)*60000,len:m[0].length,pm};
  }
  function parseDates(raw, now=Date.now()) {
    // Represent wall-clock fields in UTC during editing, convert from UTC+8 exactly once at export.
    const today = Math.floor((now+CST)/DAY)*DAY;
    const baseYear = new Date(today).getUTCFullYear();
    const results = [], ignored = [];
    let year = baseYear, lastMonth = 0;
    const input = raw.normalize('NFKC').replace(/\r\n?/g,'\n');
    for (const line of input.split(/[\n；;。]+/)) {
      const found = [...line.matchAll(datePart)].filter(m => !/^[（(]\s*$/.test(line.slice(Math.max(0,m.index-1),m.index)) || !/^(星期|周)/.test(m[0]));
      const points = [];
      let until = 0;
      for (const m of found) {
        if (m.index<until) continue;
        let day, notes = [];
        const token = m[0];
        if (m[2]) {
          const month = +m[2], d = +m[3];
          if (!m[1] && !/[月日号]/.test(token) && !/[:点时]/.test(line.slice(m.index+token.length,m.index+token.length+19)) && /[.]/.test(token)) continue;
          const y = m[1] ? +m[1] : year+(lastMonth===12 && month===1?1:0);
          day = Date.UTC(y,month-1,d);
          if (y<1000 || month<1 || month>12 || d<1 || new Date(day).getUTCMonth()!==month-1) {ignored.push(token);continue;}
          if (!m[1]) notes.push('推定 '+y+' 年');
          year=y; lastMonth=month;
        } else if (/周|星期/.test(token)) {
          if (points.length && !line.slice(points.at(-1).end,m.index).replace(/[ (]/g,'')) continue;
          const shift = '一二三四五六日天'.indexOf(token.slice(-1));
          let n = Math.min(shift,6)-(new Date(today).getUTCDay()+6)%7;
          if (token.startsWith('下') || (n<0 && /^(周|星期)/.test(token))) n+=7;
          day=today+n*DAY;
        } else day=today+(/^明/.test(token)?DAY:token==='后天'?2*DAY:0);
        const end = m.index+token.length;
        const t = clockAt(line.slice(end),/晚/.test(token));
        if (t?.bad) {ignored.push(token+line.slice(end,end+t.len));continue;}
        if (!t) notes.push('未写时间，暂用 09:00');
        const start = day+(t?.amount??9*HOUR);
        let finish = start+HOUR;
        until=end+(t?.len||0);
        const sep=line.slice(until).match(/^\s*(?:[-~至到—–]+)\s*/);
        if (t && sep && !/^\d{1,4}\s*[年月./-]/.test(line.slice(until+sep[0].length))) {
          const b=clockAt(line.slice(until+sep[0].length),t.pm);
          if (b && !b.bad) {
            finish = day+b.amount;
            if (finish<=start) {finish+=DAY;notes.push('跨至次日');}
            until+=sep[0].length+b.len;
          } else if (b?.bad) notes.push('结束时间无法识别');
        }
        points.push({pos:m.index,end:until,start,finish,notes});
      }
      const clean=s=>s.replace(/^[\s:：、,，|—~\-至到]+|[\s:：、,，|—~\-]+$/g,'').trim();
      let prefix=clean(line.slice(0,points[0]?.pos||0));
      for (let i=0; i<points.length;i++) {
        const p=points[i], next=points[i+1];
        const between=line.slice(p.end,next?.pos??line.length);
        const words=between.split(/[，,、|]/).map(clean).filter(Boolean);
        const tag=words.length && next && (words.length>1 || /^\s*[,，、|]/.test(between) || /[:：]\s*$/.test(between)) ? words.pop() : '';
        if (next && /^\s*[-~至到—–]+\s*$/.test(between)) {
          p.notes.push('日期区间已拆为两个时间点');
          next.notes.push('区间末日，请核对标题');
        }
        if (p.start < now+CST) p.notes.push('时间已过');
        const label=[prefix,...words].filter(Boolean).join(' · ').slice(0,100) || document.title.slice(0,85) || '新日程';
        results.push({label,start:fmt(p.start),finish:fmt(p.finish),note:p.notes.join('，')});
        prefix=tag;
      }
    }
    return {results,ignored};
  }
  const icalText = s=>s.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g,'').replace(/\\/g,'\\\\').replace(/\r\n?|\n/g,'\\n').replace(/[,;]/g,c=>'\\'+c);
  const icalTime = ms => new Date(ms).toISOString().slice(0,19).replace(/[-:]/g,'')+'Z';
  function fold(line) {
    const enc = new TextEncoder();
    let out='',n=0;
    for (const ch of line) {
      const bytes=enc.encode(ch).length;
      if (n+bytes>75) {out+='\r\n '; n=1;}
      out+=ch; n+=bytes;
    }
    return out;
  }
  function makeICS(rows, alarms, url='') {
    const lines=['BEGIN:VCALENDAR','PRODID:-//Daymark//Selection Calendar 1.0//ZH','VERSION:2.0','CALSCALE:GREGORIAN'];
    for (const r of rows) {
      const id=Array.from(crypto.getRandomValues(new Uint32Array(4)),x=>x.toString(16).padStart(8,'0')).join('');
      lines.push('BEGIN:VEVENT','UID:'+id+'@daymark.local','DTSTAMP:'+icalTime(Date.now()),'DTSTART:'+icalTime(stamp(r.start)-CST),
        'DTEND:'+icalTime(stamp(r.finish)-CST),'SUMMARY:'+icalText(r.label));
      if (url) lines.push('DESCRIPTION:'+icalText(url));
      for (const n of new Set(alarms)) lines.push('BEGIN:VALARM','ACTION:DISPLAY','TRIGGER:-PT'+n+'M','DESCRIPTION:'+icalText(r.label),'END:VALARM');
      lines.push('END:VEVENT');
    }
    return [...lines,'END:VCALENDAR',''].map(fold).join('\r\n');
  }

  function calendar(seed) {
    const selected = (typeof seed==='string' ? seed : window.getSelection()?.toString()||'').trim();
    const box = panel('历','划词日历');
    const area = el('textarea',{aria:'日程原文',maxLength:8000,rows:3,placeholder:'粘贴通知，例如「明晚 8 点读书会」或「3月8日 14:00–16:00 开放日」',value:selected.slice(0,8000)});
    const list = block('stack'), note=hint('');
    const add = r => {
      const title=el('input',{aria:'日程标题',class:'grow',value:r.label,maxLength:150});
      const from=el('input',{aria:'开始时间',type:'datetime-local',value:r.start});
      const to=el('input',{aria:'结束时间',type:'datetime-local',value:r.finish});
      const card=block('card',block('row',title,btn('移除',()=>card.remove(),'quiet')),
        el('label',{},'开始',from),el('label',{},'结束',to),r.note?block('warn',r.note):null);
      let old=stamp(from.value);
      from.onchange=()=>{
        const t=stamp(from.value);
        if (!isFinite(t)) return;
        const dt=stamp(to.value)-old;
        to.value=fmt(t+(dt>0?dt:HOUR));
        old=t;
      };
      list.append(card);
    };
    function parse() {
      const {results,ignored}=parseDates(area.value);
      list.replaceChildren();
      results.slice(0,40).forEach(add);
      const warnings=[];
      if (selected.length>8000) warnings.push('超出 8000 字的选区已截断');
      if (ignored.length) warnings.push('请核对未识别项 '+ignored.slice(0,4).join('、'));
      if (results.length>40) warnings.push('仅列出前 40 条');
      note.textContent=(results.length?'识别到 '+results.length+' 个时间，请核对。':'没有识别出日期，可以修改原文或手动添加。')+warnings.join('。');
    }
    function manual() {
      const t=Math.ceil((Date.now()+CST)/HOUR)*HOUR;
      add({label:'新日程',start:fmt(t),finish:fmt(t+HOUR)});
      list.lastChild.scrollIntoView({block:'nearest'});
      list.lastChild.querySelector('input').select();
    }
    const reminders=[[1440,'提前 1 天'],[60,'提前 1 小时'],[10,'提前 10 分钟']].map(([n,label])=>{
      const check=el('input',{type:'checkbox',checked:n===10});
      return {n,check,node:el('label',{},check,label)};
    });
    const source=el('input',{type:'checkbox'});
    function save() {
      const rows=[];
      for (const item of list.children) {
        const [title,start,finish]=item.querySelectorAll('input');
        if (!title.value.trim() || !(stamp(finish.value)>stamp(start.value))) {
          item.scrollIntoView({block:'center'});
          toast('请填写标题，结束时间须晚于开始时间。');return;
        }
        rows.push({label:title.value.trim(),start:start.value,finish:finish.value});
      }
      if (!rows.length) return toast('先识别或添加至少一条日程。');
      const url=source.checked && location.protocol==='https:' ? location.origin+location.pathname : '';
      download('日程-'+rows[0].start.slice(0,10)+'.ics',makeICS(rows,reminders.filter(r=>r.check.checked).map(r=>r.n),url),'text/calendar;charset=utf-8');
      toast('已生成 '+rows.length+' 条日程，请将文件导入日历应用。');
    }
    box.append(hint('按北京时间识别。建议一行写一条，未指定时长默认 1 小时。'),area,
      block('row',btn('识别原文',parse),btn('手动添加',manual,'quiet')),note,list,
      block('row',...reminders.map(r=>r.node)),location.protocol==='https:' ? el('label',{},source,'附上来源网址（省略查询参数和锚点）') : hint('本地试用不会在日历中附上文件路径。'),
      btn('导出日历文件 .ics',save,'primary'));
    if (area.value) parse(); else area.focus();
  }
  GM_registerMenuCommand('划词日历 · 识别或粘贴时间',calendar);
  hotkeys({KeyJ:calendar});
})();
