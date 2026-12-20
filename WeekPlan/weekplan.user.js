// ==UserScript==
// @name         周计划 · 批量排期
// @namespace    urn:local:daymark:tools
// @version      1.0.0
// @description  选中每周、隔周及补课安排，Alt+Shift+P 展开场次、检查冲突并导出日历。
// @match        https://*/*
// @run-at       document-idle
// @noframes
// @grant        GM_registerMenuCommand
// ==/UserScript==

(() => {
'use strict';
if(window.top!==window.self)return;
const HOUR = 3600000, DAY = 24*HOUR, CST = 8*HOUR;
const fmt = n => new Date(n).toISOString().slice(0,16);
function stamp(s) {
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(s)) return NaN;
  const ms = Date.parse(s+':00Z');
  return isFinite(ms) && fmt(ms)===s ? ms : NaN;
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
function makeICS(rows, alarms) {
  const lines=['BEGIN:VCALENDAR','PRODID:-//Daymark//WeekPlan 1.0//ZH','VERSION:2.0','CALSCALE:GREGORIAN'];
  for (const r of rows) {
    const id=r.uid;
    lines.push('BEGIN:VEVENT','UID:'+id+'@daymark.local','DTSTAMP:'+icalTime(Date.now()),'DTSTART:'+icalTime(stamp(r.start)-CST),
      'DTEND:'+icalTime(stamp(r.finish)-CST),'SUMMARY:'+icalText(r.label));
    if (r.place) lines.push('LOCATION:'+icalText(r.place));
    for (const n of new Set(alarms)) lines.push('BEGIN:VALARM','ACTION:DISPLAY','TRIGGER:-PT'+n+'M','DESCRIPTION:'+icalText(r.label),'END:VALARM');
    lines.push('END:VEVENT');
  }
  return [...lines,'END:VCALENDAR',''].map(fold).join('\r\n');
}
const isoDay = d => fmt(d).slice(0,10);
const cstDay = () => Math.floor((Date.now()+CST)/DAY)*DAY;
const dow = day => (new Date(day).getUTCDay()+6)%7;
const monday = day => day-dow(day)*DAY;
const weekday = day => '一二三四五六日'[dow(day)];
const norm = s=>s.normalize('NFKC').replace(/[ \t\u3000]+/g,' ').trim();
const fail = text => {throw new Error(text)};
const fullPattern = /^(?:(\d{4})[年.\/-])?(\d{1,2})[月.\/-](\d{1,2})(?:日|号)?$/;
function parts(text) {
  const m=text.match(fullPattern);
  if(!m) fail('日期「'+text+'」格式不对，请用 2027-03-08 或 3月8日');
  return {y:+m[1]||0,m:+m[2],d:+m[3]};
}
function makeDay(y,m,d) {
  const n=Date.UTC(y,m-1,d);
  if(y<1900 || y>9998 || m<1 || m>12 || d<1 || new Date(n).getUTCMonth()!==m-1) fail(y+'年'+m+'月'+d+'日 不存在或超出范围');
  return n;
}
function bounds(start,end) {
  const a=stamp(start+'T00:00'), b=stamp(end+'T00:00');
  if(!Number.isFinite(a+b)||a>b || +start.slice(0,4)<1900 || +end.slice(0,4)>9998) fail('请核对起止日期，结束日不能早于开始日');
  if(b-a>=366*DAY) fail('每次最多展开 366 天，请分段处理');
  return [a,b];
}
// A leading date range belongs to the entire selection.
function takeHeader(raw,base=cstDay()) {
  const re=/^(?:日期|学期|排期|时间)?\s*:?\s*((?:\d{4}[年.\/-])?\d{1,2}[月.\/-]\d{1,2}(?:日|号)?)\s*(?:至|到|~|—+|–|-+)\s*((?:\d{4}[年.\/-])?\d{1,2}[月.\/-]\d{1,2}(?:日|号)?|\d{1,2}日)(?!\d)\s*[,;:]?\s*/;
  const match=norm(raw).match(re);
  if(!match)return null;
  const a=parts(match[1]), b=parts(/^\d+日$/.test(match[2])?a.m+'月'+match[2]:match[2]);
  const y=a.y||new Date(base).getUTCFullYear();
  const start=isoDay(makeDay(y,a.m,a.d)),end=isoDay(makeDay(b.y||y+Number(b.m<a.m),b.m,b.d));
  bounds(start,end);
  return {start,end,rest:norm(raw).slice(match[0].length).trim(),inferred:!a.y};
}
function dateIn(text,a,b) {
  const p=parts(text), matches=[];
  for(let year=new Date(a).getUTCFullYear();year<=new Date(b).getUTCFullYear();year++) {
    if(p.y && p.y!==year) continue;
    const n=Date.UTC(year,p.m-1,p.d);
    if(n>=a && n<=b && new Date(n).getUTCMonth()===p.m-1 && p.d>0)matches.push(n);
  }
  if(matches.length!==1)fail('「'+text+'」无效、超出范围或不唯一，请核对日期和年份');
  return matches[0];
}
function omitDates(text,a,b) {
  const set=new Set();
  for(const word of norm(text).split(/[\s,、;]+/).filter(Boolean))set.add(dateIn(word,a,b));
  return set;
}
const weekRE=/(?:每(?:个)?(?:周|星期)|每隔一周|隔周|单周|双周|周|星期)\s*(?:周|星期)?[一二三四五六日天](?:\s*(?:[、,和与至到~—–-]\s*(?:周|星期)?|(?:周|星期))[一二三四五六日天])*/g;
const clean=s=>s.replace(/^[\s,;:。·、]+|[\s,;:。·、]+$/g,'').trim();
function schedule(text,a,b) {
  const tokenRE=new RegExp(weekRE.source+'|每(?:天|日)|(?:每)?(?:周末|工作日)|(?:\\d{4}[年.\\/-])?\\d{1,2}[月.\\/-]\\d{1,2}(?:日|号)?','g');
  const match=[...text.matchAll(tokenRE)];
  if(match.length!==1) fail('每行请写一个规则，例如「每周二、四」或一个具体日期');
  const m=match[0], key=m[0].replace(/\s/g,''),rest=clean(text.slice(0,m.index)+' '+text.slice(m.index+m[0].length));
  const common={rest};
  if(/^\d/.test(key)) {
    const date=dateIn(key,a,b);
    return {...common,accept:d=>d===date};
  }
  if(/每[天日]/.test(key))return {...common,accept:()=>true};
  if(key.endsWith('工作日'))return {...common,accept:d=>dow(d)<5};
  if(key.endsWith('周末'))return {...common,accept:d=>dow(d)>=5};
  const parity=/^(隔周|每隔一周|单周)/.test(key)?0:key.startsWith('双周')?1:null;
  const days=new Set(), numbered=key.replace(/^每隔一周/,'').replace(/[每隔单双个星期周]/g,'').replace(/天/g,'日');
  let prev=-1,span=false;
  for(const ch of numbered) {
    const next='一二三四五六日'.indexOf(ch);
    if(next<0) {span=/[至到~—–-]/.test(ch);continue;}
    if(span && prev>=0) {
      if(next<prev)fail('跨周的星期范围请改为逐日列出');
      for(let i=prev;i<=next;i++)days.add(i);
    }
    days.add(next);prev=next;span=false;
  }
  if(!days.size)fail('无法识别星期');
  return {...common,accept:d=>days.has(dow(d))&&(parity===null || Math.floor((d-monday(a))/(7*DAY))%2===parity)};
}
const clockRE=/(凌晨|早上|上午|中午|下午|傍晚|晚上)?\s*(\d{1,2})\s*(?::\s*(\d{1,2})|(?:点|时)(半|一刻|三刻|\d{1,2}分?)?)(?!\d)/g;
function readClock(m,pm=false) {
  let h=+m[2], mm=+m[3]||({'半':30,'一刻':15,'三刻':45})[m[4]]||parseInt(m[4]||'0',10);
  if(h>24||mm>59||h===24&&mm!==0||m[1]&&h>12)fail('时间「'+m[0].trim()+'」不正确');
  const afternoon=m[1]?/下午|晚上|傍晚/.test(m[1]):pm;
  if(afternoon && h<12)h+=12;
  if(m[1]==='中午' && h<6)h+=12;
  if(/凌晨|上午/.test(m[1])&&h===12)h=0;
  return {time:h*60+mm,pm:afternoon};
}
function rule(line,a,b) {
  let skip=new Set();
  const exc=line.match(/(?:[, (]*)(?:除(?:去)?|跳过|停课|暂停)\s*:?\s*(\d[^()]*)\)?$/)
    ||line.match(/(?:[, (]*)((?:(?:\d{4}[年.\/-])?\d{1,2}[月.\/-]\d{1,2}(?:日|号)?[\s、,]*)+)\s*(?:停课|暂停|除外|取消)\)?$/);
  if(exc) {skip=omitDates(exc[1],a,b);line=line.slice(0,exc.index);}
  const tokens=[...line.matchAll(clockRE)];
  if(tokens.length!==2)fail('需要一组明确的起止时间，如 19:00-20:30');
  const [x,y]=tokens,join=line.slice(x.index+x[0].length,y.index).trim();
  if(!/^(?:-|–|—|~|至|到)+\s*(?:次日|翌日)?$/.test(join))fail('起止时间请用短横线或「至」连接');
  const overnight=/次日|翌日/.test(join);
  const from=readClock(x), to=readClock(y,from.pm&&!overnight);
  const start=from.time, end=to.time+(overnight?1440:0);
  if(start>=1440 || end<=start || end-start>1440)fail('结束需晚于开始，跨午夜请注明「次日」，如 23:00-次日01:00');
  const outside=clean(line.slice(0,x.index)+' '+line.slice(y.index+y[0].length));
  const {rest,accept}=schedule(outside,a,b);
  if(/(?:跳过|停课|取消|除外|放假|暂停|节假日|法定|补课日|调休|隔周|本周|下周|周[一二三四五六日天]|^\s*[、,]?[一二三四五六日天](?:\s|$)|第\d+周)/.test(rest))fail('有未识别的安排，请分行填写或将例外日期放到末尾');
  const [name,place,...more]=rest.split('@').map(clean);
  if(!name||name.length>120||more.length||place?.length>120)fail('请写活动名称，地点用一个 @ 分隔，每项最多 120 字');
  return {name,place:place||'',start,end,skip,accept};
}
function generate(raw,first,last,globalSkip='') {
  const [a,b]=bounds(first,last),skip=omitDates(globalSkip,a,b),issues=[],rows=[],seen=new Set(),brief=[];
  const lines=norm(raw).split(/[\n;。]+/).map(clean).filter(Boolean);
  if(lines.length>40 || raw.length>8000)fail('每次最多 40 条规则、8000 个字符');
  if(!lines.length)fail('请填写至少一条安排');
  let duplicates=0,omitted=0;
  lines.forEach((line,i)=>{
    try{
      const r=rule(line,a,b);
      let n=0;
      for(let d=a;d<=b;d+=DAY) {
        if(!r.accept(d))continue;
        if(r.skip.has(d)||skip.has(d)) {omitted++;continue;}
        const begin=d+r.start*60000,finish=d+r.end*60000;
        const key=JSON.stringify([begin,finish,r.name,r.place]);
        if(seen.has(key)){duplicates++;continue;}
        seen.add(key);n++;
        rows.push({begin,end:finish,start:fmt(begin),finish:fmt(finish),label:r.name,place:r.place,key,day:d,line:i+1});
      }
      brief.push({name:r.name,count:n});
    }catch(e){issues.push('第 '+(i+1)+' 条 · '+e.message);}
  });
  if(issues.length)fail(issues.join('\n'));
  if(rows.length>600)fail('当前共 '+rows.length+' 场，请缩短日期范围，单次最多导出 600 场');
  if(!rows.length)fail('当前范围内没有可导出的安排，请检查星期、日期和排除项');
  rows.sort((x,y)=>x.begin-y.begin||x.end-y.end||x.line-y.line);
  return {rows,omitted,duplicates,brief};
}
function clashes(rows) {
  const flagged=new Set();
  for(let i=0;i<rows.length;i++) {
    for(let j=i+1;j<rows.length && rows[j].begin<rows[i].end;j++) {
      flagged.add(rows[i].key);flagged.add(rows[j].key);
    }
  }
  return flagged;
}
async function icsFor(rows,alarms) {
  const enc=new TextEncoder();
  const items=await Promise.all(rows.map(async r=>{
    const data=await crypto.subtle.digest('SHA-256',enc.encode(r.key));
    const uid=Array.from(new Uint8Array(data).slice(0,16),n=>n.toString(16).padStart(2,'0')).join('');
    return {...r,uid};
  }));
  return makeICS(items,alarms);
}
const css=":host{all:initial;color-scheme:light}\n*{box-sizing:border-box}\n[hidden]{display:none!important}\ndialog{padding:0;width:min(1110px,96vw);max-width:96vw;max-height:94vh;margin:auto;position:fixed;inset:0;overflow:auto;background:#f3f5ef;border:none;border-radius:18px;box-shadow:0 15px 80px #132d3861}\ndialog::backdrop{background:rgba(15,34,41,.50)}\n.app{--ink:#142f37;--green:#096959;--muted:#526a70;--line:#d8e0dc;--orange:#a04516;background:#f3f5ef;color:var(--ink);font:15px/1.55 \"Microsoft YaHei\",\"PingFang SC\",system-ui,sans-serif;margin:0 auto;padding:0 clamp(14px,3vw,34px) 18px;max-width:1150px;overflow-wrap:anywhere;text-align:left}\nh1,h2,p{margin:0}h1{font-size:35px;letter-spacing:-1.5px;line-height:1.35}h2{font-size:19px;line-height:1.6}\nheader,.tools,.brand,.hero,.heading,.rowtools,.bar,.alarm,.inline,.choice{display:flex;align-items:center;gap:10px}\nheader,.hero,.bar,.heading,.rowtools{justify-content:space-between}\nheader{border-bottom:1px solid #d1dad5;min-height:74px;padding:13px 0}\n.brand{font:700 15px system-ui,sans-serif;letter-spacing:1.6px;white-space:nowrap}.stamp{color:white;background:#136b59;border-radius:9px;width:35px;height:35px;display:grid;place-items:center}\nsvg{width:23px;height:23px}.divider{background:#bfcfc9;width:1px;height:16px}\n.status,.small,footer{color:var(--muted);font-size:13px}\n.hero{margin:23px 0 20px}.hero p{color:var(--muted);margin-top:5px}\n.grid{display:grid;grid-template-columns:minmax(0,.94fr) minmax(0,1.06fr);gap:18px}\nsection{border:1px solid var(--line);background:white;border-radius:16px;padding:21px 23px;display:flex;flex-direction:column;gap:12px;min-width:0;box-shadow:0 2px 1px #102b3105}\nbutton,input,select,textarea{font:inherit;color:inherit;border:1px solid #cedad6;background:#fff;border-radius:8px;padding:8px 10px;min-width:0;max-width:100%}\ninput:not([type=checkbox]),textarea{width:100%;display:block;margin-top:6px;font-weight:400;font-size:15px}\ntextarea{resize:vertical;line-height:1.85;min-height:115px}\nlabel,summary{font-size:14px;font-weight:600}\ninput[type=checkbox]{margin:0;flex:none;width:16px;height:16px;accent-color:var(--green)}\n.dates{display:grid;grid-template-columns:1fr 1fr;gap:12px}.dates label{min-width:0}\nbutton,summary,select,input[type=checkbox],.choice{cursor:pointer}\nbutton{font-weight:600;font-size:14px;white-space:nowrap;padding:8px 15px;transition:background .15s}\nbutton:hover{background:#edf5ef}button:disabled{cursor:default;opacity:.5}\nbutton.primary{background:var(--green);border:1px solid var(--green);color:white;padding:11px 18px}\nbutton.primary:hover:enabled{background:#075447}.full{width:100%;margin-top:auto}\nbutton.link{color:var(--green);border:none;background:transparent;padding:0}button.link:hover{text-decoration:underline}\nbutton:focus-visible,textarea:focus,input:focus,select:focus,summary:focus-visible{outline:2px solid #268f7f;outline-offset:2px}\n#anchor,.inline{margin-top:-5px}.inline{flex-wrap:wrap;gap:5px 10px}\nsummary{color:var(--green);font-weight:500}.guide{background:#f3f6f4;padding:13px;border-radius:10px;margin:7px 0;font-size:13px}.guide p+p{margin-top:10px}\n#error,.warn{color:var(--orange)}#error{white-space:pre-line;font-size:14px;background:#fff3e4;border-radius:9px;padding:9px}\n.badge{background:#def3e9;padding:4px 12px;border-radius:20px;font-size:13px;font-weight:600;color:#065a4d}\n.rowtools{padding:4px 0 0}.choice{font-weight:500;gap:7px}\n.list{border-block:1px solid var(--line);height:345px;flex:1 0 325px;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin}\n.item{display:grid;align-items:center;grid-template-columns:17px 78px minmax(0,1fr) auto;gap:11px;cursor:pointer;border-bottom:1px solid #e7ece9;padding:11px 6px}\n.item:last-child{border-bottom:0}.item:hover{background:#f5f9f6}.item.off .name,.item.off .date{text-decoration:line-through;color:#819292}\n.item.clash{background:#fff5e8}.item small{font-weight:400;font-size:12px;color:#516971;display:block}.item b,.name,.date{display:block}\n.date{font-variant-numeric:tabular-nums;color:#1f5f54}.item strong{color:#9a3f13;font-size:12px}\n.empty{display:grid;place-items:center;min-height:210px;font-size:14px;color:#526a70}\n.bar{flex-wrap:wrap}.alarm{font-weight:500;gap:7px}\n#notice{min-height:38px}.result #totals{min-height:21px}\nfooter{padding:17px 2px 0;line-height:1.9}\nkbd{color:#173d39;background:#e3e9e4;border-radius:4px;padding:2px 5px;white-space:nowrap}\n#fallback textarea{font:12px/1.4 Consolas,monospace}\n@media(max-width:930px){.grid{grid-template-columns:1fr}.app{max-width:690px}.list{flex:0 0 auto;height:335px}.hero{margin:17px 0}section{padding:17px}.status{display:none}}\n@media(max-width:520px){.brand{font-size:13px;gap:7px;letter-spacing:.6px}.stamp{height:29px;width:29px}header{min-height:60px}.hero{align-items:flex-start}.hero p{font-size:13px;max-width:21em}.hero button{margin-top:8px}h1{font-size:28px}.dates{gap:6px}.dates input[type=date]{font-size:13px;padding:7px 4px}.tools button{padding:7px 9px;font-size:13px}.item{grid-template-columns:16px 53px 1fr auto;gap:8px;font-size:13px}.bar button,.alarm,.alarm select{width:100%}.bar .alarm{white-space:nowrap}.app{padding-inline:11px}section{padding-inline:13px}.inline button{font-size:13px}.list{height:300px}}";
const formHTML="\u003cdiv class=\"app\">\n  \u003cheader>\n    \u003cdiv class=\"brand\">\u003cspan class=\"stamp\">\u003csvg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\">\u003crect x=\"3\" y=\"5\" width=\"18\" height=\"16\" rx=\"3\"/>\u003cpath d=\"M7 3v4m10-4v4M3 10h18M8 15l3 3 5-5\"/>\u003c/svg>\u003c/span> DAYMARK \u003cspan class=\"divider\">\u003c/span> 周计划\u003c/div>\n    \u003cdiv class=\"tools\">\u003cspan class=\"status\">北京时间 · 离线处理\u003c/span>\u003cbutton id=\"install\" type=\"button\">复制油猴脚本\u003c/button>\u003cbutton id=\"close\" type=\"button\">关闭\u003c/button>\u003c/div>\n  \u003c/header>\n  \u003cmain>\n    \u003cdiv class=\"hero\">\u003cdiv>\u003ch1>批量排期\u003c/h1>\u003cp>把每周课程、定期训练和临时安排放进一个日历文件。\u003c/p>\u003c/div>\u003cbutton id=\"sample\" class=\"link\" type=\"button\">载入示例\u003c/button>\u003c/div>\n    \u003cdiv class=\"grid\">\n      \u003csection class=\"editor\">\n        \u003ch2>填写安排\u003c/h2>\n        \u003cdiv class=\"dates\">\n          \u003clabel>开始日期\u003cinput type=\"date\" id=\"from\" min=\"1900-01-01\" max=\"9998-12-31\">\u003c/label>\n          \u003clabel>结束日期\u003cinput type=\"date\" id=\"to\" min=\"1900-01-01\" max=\"9998-12-31\">\u003c/label>\n        \u003c/div>\n        \u003cdiv class=\"small\" id=\"anchor\">\u003c/div>\n        \u003clabel class=\"field\">每行一项，地点前加 @\n        \u003ctextarea id=\"rules\" rows=\"5\" maxlength=\"8000\" spellcheck=\"false\" placeholder=\"每周二、四 19:00-20:30 羽毛球 @ 西馆&#10;隔周六 09:00-11:00 摄影&#10;3月21日 14:00-15:00 临时会议\">\u003c/textarea>\u003c/label>\n        \u003cdiv class=\"inline\">\u003cbutton id=\"readRange\" class=\"link\" type=\"button\">读取首行日期范围\u003c/button>\u003cspan class=\"small\" id=\"readMsg\" role=\"status\">\u003c/span>\u003c/div>\n        \u003clabel class=\"field\">全部跳过的日期（可选）\u003cinput type=\"text\" id=\"omit\" maxlength=\"600\" placeholder=\"如 3月9日、3月11日 或 2027-03-09\">\u003c/label>\n        \u003cdetails>\u003csummary>支持哪些写法？\u003c/summary>\n          \u003cdiv class=\"guide\">\n            \u003cp>首行可写「2027年3月1日至3月31日」。粘贴后点「读取首行日期范围」，或在上方选日期。首尾两日都包含。\u003c/p>\n            \u003cp>\u003cb>每周二、四 19:00-20:30 羽毛球 @ 西馆，3月9日停课\u003c/b>\u003cbr>末尾的停课日期仅用于这一行。也可写「除3月9日、3月11日」。\u003c/p>\n            \u003cp>\u003cb>单周三 下午2点半-4点 阅读\u003c/b>\u003cbr>隔周等同于单周。第一周从起始日所在周的周一计算，范围外的场次不计。\u003c/p>\n            \u003cp>\u003cb>每周一至五 08:00-08:30 晨读\u003c/b>\u003cbr>支持每天、周末、工作日。工作日按周一到周五计算，节假日和调休需手动调整。\u003c/p>\n            \u003cp>\u003cb>3月15日 23:30-次日01:00 夜班\u003c/b>\u003cbr>跨午夜需注明「次日」。排除日期按开始时间生效。临时补课请另起一行写具体日期。\u003c/p>\n          \u003c/div>\n        \u003c/details>\n        \u003cbutton id=\"generate\" type=\"button\" class=\"primary full\">生成并检查排期\u003c/button>\n        \u003cdiv id=\"error\" role=\"alert\" hidden>\u003c/div>\n      \u003c/section>\n      \u003csection class=\"result\">\n        \u003cdiv class=\"heading\">\u003ch2>核对日程\u003c/h2>\u003cspan class=\"badge\" id=\"count\">尚未生成\u003c/span>\u003c/div>\n        \u003cdiv class=\"small\" id=\"totals\" aria-live=\"polite\">可逐场取消勾选，保留想导出的日程。\u003c/div>\n        \u003cdiv class=\"rowtools\">\n          \u003clabel class=\"choice\">\u003cinput type=\"checkbox\" id=\"all\" disabled>全部选中\u003c/label>\n          \u003clabel class=\"choice\">\u003cinput type=\"checkbox\" id=\"filter\" disabled>仅看冲突\u003c/label>\n        \u003c/div>\n        \u003cdiv class=\"list\" id=\"list\" tabindex=\"0\" aria-label=\"日程明细\">\u003cdiv class=\"empty\">生成后可在这里逐场核对。\u003c/div>\u003c/div>\n        \u003cdiv class=\"bar\">\n          \u003clabel class=\"alarm\">提醒\u003cselect id=\"alarm\">\u003coption value=\"\">不提醒\u003c/option>\u003coption value=\"10\">提前 10 分钟\u003c/option>\u003coption value=\"30\">提前 30 分钟\u003c/option>\u003coption value=\"60\">提前 1 小时\u003c/option>\u003coption value=\"1440,10\">提前 1 天和 10 分钟\u003c/option>\u003c/select>\u003c/label>\n          \u003cbutton class=\"primary\" type=\"button\" id=\"export\" disabled>导出 .ics\u003c/button>\n        \u003c/div>\n        \u003cdiv id=\"notice\" role=\"status\" class=\"small\">每场单独生成一项，导入前请核对日期。仅检查本次选择的场次。\u003c/div>\n      \u003c/section>\n    \u003c/div>\n    \u003cfooter>\u003cp id=\"help\">可直接在此页使用。需要划词时，把脚本粘贴到篡改猴的新建脚本中，保存并刷新目标网页。选中文字按 \u003ckbd>Alt + Shift + P\u003c/kbd>。\u003c/p>\n    \u003cp>输入内容只保留在当前页面。文件保存后，请用日历应用导入。重复导入是否会产生副本取决于应用。\u003c/p>\u003c/footer>\n    \u003cdiv id=\"fallback\" hidden>\u003clabel>浏览器未允许直接复制，请在选中后按 Ctrl + C\u003ctextarea id=\"code\" readonly rows=\"4\">\u003c/textarea>\u003c/label>\u003c/div>\n  \u003c/main>\n\u003c/div>";
let opened=null;
function node(tag,cls,text) {
  const n=document.createElement(tag);
  if(cls)n.className=cls;
  if(text!=null)n.textContent=text;
  return n;
}
function openPlan(selection='',source='') {
  const local=!!source;
  if(opened){opened.focus();return;}
  const host=local?document.querySelector('#weekplan'):document.createElement('div');
  if(!local)document.documentElement.append(host);
  const shadow=host.attachShadow({mode:'closed'});
  const style=node('style','',css);
  const frame=node(local?'div':'dialog');
  // All markup here is static. User-supplied fields are inserted as plain text below.
  const template=new DOMParser().parseFromString(formHTML,'text/html');
  frame.append(document.importNode(template.body.firstElementChild,true));
  shadow.append(style,frame);
  const get=id=>shadow.getElementById(id);
  const from=get('from'),to=get('to'),input=get('rules'),omit=get('omit'),list=get('list');
  const all=get('all'),only=get('filter'),notice=get('notice'),alert=get('error'),save=get('export');
  const start=cstDay(),demoStart=monday(start)+7*DAY;
  let result,chosen=new Set(),pending='',isDemo=false,confirmDemo=false;
  function anchor() {
    const d=stamp(from.value+'T00:00');
    get('anchor').textContent=Number.isFinite(d)?'第 1 周从 '+isoDay(monday(d))+'（周一）算起。隔周按单周排。':'请填写开始日期。';
  }
  function status(text,warning=false) {
    notice.classList.toggle('warn',warning);
    notice.textContent=text;
  }
  function reset(message) {
    result=null;pending='';chosen.clear();
    all.checked=all.indeterminate=only.checked=false;
    all.disabled=only.disabled=save.disabled=true;
    save.textContent='导出 .ics';
    get('count').textContent='尚未生成';
    get('totals').textContent='按开始时间排序，自动合并完全相同的场次。';
    list.replaceChildren(node('div','empty',message));
    alert.hidden=true;
    status('先生成排期，核对后再导出。');
  }
  function dirty(event) {
    // A demo exception must never carry over when the user replaces the example.
    if(isDemo && event?.target!==omit)omit.value='';
    isDemo=false;confirmDemo=false;
    get('sample').textContent='载入示例';
    get('readMsg').textContent='';
    anchor();reset('内容已修改，请重新生成。');
  }
  for(const field of [from,to,input,omit])field.addEventListener('input',dirty);
  function report(e) {
    alert.textContent=e.message;alert.hidden=false;
    alert.scrollIntoView({block:'nearest'});
  }
  function useHeader(required=true) {
    const h=takeHeader(input.value);
    if(!h) {
      if(required)fail('首行可写「2027年3月1日至3月31日」，也可以直接修改上方的日期。');
      return;
    }
    dirty();
    from.value=h.start;to.value=h.end;input.value=h.rest;
    get('readMsg').textContent=h.inferred?'按今年推定，请核对年份。':'已填入上方日期。';
    anchor();
  }
  get('readRange').onclick=()=>{try{useHeader();}catch(e){report(e);}};
  function selected(){return result.rows.filter(r=>chosen.has(r.key));}
  function render() {
    const keep=selected(),conflicts=clashes(keep);
    pending='';
    save.textContent='导出 .ics';save.disabled=!keep.length;
    all.disabled=false;all.checked=keep.length===result.rows.length;
    all.indeterminate=!!keep.length&&!all.checked;
    only.disabled=!conflicts.size;
    if(!conflicts.size)only.checked=false;
    get('count').textContent='已选 '+keep.length+' / '+result.rows.length+' 场';
    const note=['冲突 '+conflicts.size+' 场','跳过 '+result.omitted+' 场','合并重复 '+result.duplicates+' 场'];
    get('totals').textContent=note.join('　·　');
    get('totals').classList.toggle('warn',!!conflicts.size);
    const fragment=document.createDocumentFragment();
    const includeYear=from.value.slice(0,4)!==to.value.slice(0,4);
    for(const r of result.rows) {
      const conflict=conflicts.has(r.key);
      if(only.checked&&!conflict)continue;
      const on=chosen.has(r.key);
      const item=node('label','item'+(on?'':' off')+(conflict?' clash':''));
      const check=node('input');check.type='checkbox';check.checked=on;
      check.dataset.key=r.key;
      check.onchange=()=>{
        const scroll=list.scrollTop;
        if(check.checked)chosen.add(r.key);else chosen.delete(r.key);
        render();
        list.scrollTop=scroll;
        const active=[...list.querySelectorAll('input')].find(e=>e.dataset.key===r.key);
        (active||all).focus({preventScroll:true});
      };
      const date=node('span','date',r.start.slice(5,10).replace('-','/'));
      date.append(node('small','',(includeYear?r.start.slice(0,4)+' ':'')+'周'+weekday(r.day)));
      const name=node('span','name',r.label);
      const t=r.start.slice(11)+' – '+(r.finish.slice(0,10)!==r.start.slice(0,10)?'次日 ':'')+r.finish.slice(11);
      name.append(node('small','',t+(r.place?' · '+r.place:'')));
      item.append(check,date,name);
      if(conflict)item.append(node('strong','','冲突'));
      fragment.append(item);
    }
    list.replaceChildren(fragment);
    const empty=result.brief.map((r,i)=>r.count?null:i+1).filter(Boolean);
    status(!keep.length?'勾选至少一场才能导出。':conflicts.size?
      '橙色场次有时间重叠。可取消其中一场，或核对后保留。':
      (empty.length?'第 '+empty.join('、')+' 条未增加场次，请检查日期、重复项与例外。':'所选场次之间没有冲突。仅检查本次排期，未读取个人日历。'),!!conflicts.size||!!empty.length);
  }
  all.onchange=()=>{
    chosen=all.checked?new Set(result.rows.map(r=>r.key)):new Set();
    only.checked=false;render();
  };
  only.onchange=()=>{render();list.scrollTop=0;};
  get('alarm').onchange=()=>{if(result)render();};
  function calculate() {
    reset('请先修正输入的安排。');
    try {
      if(takeHeader(input.value))useHeader();
      result=generate(input.value,from.value,to.value,omit.value);
      chosen=new Set(result.rows.map(r=>r.key));
      render();list.scrollTop=0;
      if(isDemo)get('readMsg').textContent='示例已载入，可直接修改。';
    }catch(e){report(e);}
  }
  get('generate').onclick=calculate;
  function demo() {
    isDemo=true;confirmDemo=false;
    get('sample').textContent='载入示例';
    from.value=isoDay(demoStart);to.value=isoDay(demoStart+27*DAY);
    input.value='每周二、四 19:00-20:30 羽毛球训练 @ 西馆\n隔周六 09:00-11:00 摄影外拍 @ 湖畔\n'+isoDay(demoStart+16*DAY)+' 14:00-15:00 读书会';
    omit.value=isoDay(demoStart+10*DAY);
    anchor();calculate();
  }
  get('sample').onclick=()=>{
    if(!isDemo && input.value.trim() && !confirmDemo){get('sample').textContent='确认替换输入';confirmDemo=true;return;}
    demo();
  };
  save.onclick=async()=>{
    if(!result||!chosen.size||save.disabled)return;
    const keep=selected();
    if(clashes(keep).size&&!pending) {
      pending='confirmed';save.textContent='仍要导出';
      status('所选时间有重叠，再点一次将保留全部选中场次。',true);return;
    }
    const before=result,token={};pending=token;
    const alarms=get('alarm').value.split(',').filter(Boolean).map(Number);
    save.disabled=true;
    try {
      const content=await icsFor(keep,alarms);
      if(!host.isConnected||before!==result||token!==pending)return;
      const link=node('a');
      link.download='周计划-'+keep[0].start.slice(0,10)+'-'+keep.length+'场.ics';
      link.href=URL.createObjectURL(new Blob([content],{type:'text/calendar;charset=utf-8'}));
      frame.append(link);link.click();link.remove();
      setTimeout(()=>URL.revokeObjectURL(link.href),15000);
      status('已生成 '+keep.length+' 场日程，请在日历应用中导入 .ics 文件。');
    }catch(e){status('导出未成功，请在支持本地下载的现代浏览器中打开。',true);}
    finally{
      if(pending===token){pending='';save.disabled=false;save.textContent='导出 .ics';}
    }
  };
  get('install').hidden=!local;
  get('close').hidden=local;
  get('help').hidden=!local;
  if(local) {
    get('install').onclick=async()=>{
      try{
        await navigator.clipboard.writeText(source);
        get('install').textContent='已复制脚本';
      }catch{
        get('fallback').hidden=false;
        get('code').value=source;
        get('code').focus();get('code').select();
        get('fallback').scrollIntoView({block:'center'});
      }
    };
    demo();
  }else{
    opened=frame;
    frame.setAttribute('aria-label','周计划 · 批量排期');
    frame.addEventListener('keydown',e=>e.stopPropagation());
    frame.addEventListener('close',()=>{opened=null;host.remove();},{once:true});
    get('close').onclick=()=>frame.close();
    from.value=isoDay(start);to.value=isoDay(start+27*DAY);
    input.value=selection;
    anchor();
    frame.showModal();
    if(selection)calculate();else input.focus();
  }
}
function activate() {
  const show=()=>openPlan(window.getSelection()?.toString().trim()||'');
  GM_registerMenuCommand('周计划 · 展开排期',show);
  window.addEventListener('keydown',e=>{
    if(!e.isTrusted||opened||e.repeat||e.isComposing||e.code!=='KeyP'||!e.altKey||!e.shiftKey||e.ctrlKey||e.metaKey)return;
    if(e.target?.isContentEditable||e.target?.closest?.('input,textarea,select,[role=textbox]'))return;
    e.preventDefault();e.stopPropagation();show();
  },true);
}
activate();
})();
