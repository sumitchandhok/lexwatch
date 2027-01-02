// Usage: node tools/rbi.mjs <page.html> <out.html>
// Refreshes the RBI PDF links in LexWatch's FEMA lists from RBI's own pages (the website as redesigned in January 2027).
// Titles, dates and links are copied from RBI, never written here.
// Writes <out.html> only if something changed and every check passed. Prints CHANGED, NOTHING NEW or STOPPED.
import fs from 'node:fs';
const [,,IN,OUT]=process.argv,B='https://www.rbi.org.in',FX=B+'/functions/foreign-exchange-management/';
const die=m=>{console.log('STOPPED, nothing written: '+m);process.exit(1)};
const M='Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
const ent={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',ndash:'–',mdash:'—',rsquo:'’',lsquo:'‘',ldquo:'“',rdquo:'”'};
const un=s=>s.replace(/&(#x?[0-9a-f]+|\w+);/gi,(m,c)=>c[0]==='#'?String.fromCodePoint(/x/i.test(c[1])?parseInt(c.slice(2),16):+c.slice(1)):ent[c]??m);
const txt=s=>un(s.replace(/<span[^>]*class="sr-only"[^>]*>[^<]*<\/span>/g,'').replace(/<[^>]+>/g,' ')).replace(/\s+/g,' ').replace(/\( /g,'(').replace(/ \)/g,')').trim();
const norm=s=>s.toLowerCase().replace(/[^a-z0-9]/g,'');
const DATE='([A-Z][a-z]+) (\\d{1,2}), (\\d{4})';
const num=d=>{const t=Date.parse(d+' UTC');if(Number.isNaN(t))die('cannot read the date '+d);return t};
const nice=t=>{const d=new Date(t);return `${d.getUTCDate()} ${M[d.getUTCMonth()]} ${d.getUTCFullYear()}`};
const idOf=u=>+(/-(\d+)$/.exec(u)||[])[1];
// RBI can take 25 seconds to prepare a page, and then has it ready for the next try. At most 6 pages are asked for at once. The whole run gives up after 105 seconds; the next run tries again.
const T0=Date.now();
// A page counts as read only if RBI served that very page: old or removed addresses land on the home page instead.
let busy=0;const queue=[];const slot=async f=>{if(busy>=6)await new Promise(r=>queue.push(r));else busy++;try{return await f()}finally{const n=queue.shift();n?n():busy--}};
const get=u=>slot(()=>load(u));
const load=async u=>{let why='';for(let i=0;i<6;i++)try{const left=T0+105e3-Date.now();if(left<1000){why="RBI's website is too slow";break}const r=await fetch(u,{signal:AbortSignal.timeout(Math.min(16000,left))}),t=await r.text();
  if(new URL(r.url).pathname!==new URL(u).pathname){why='RBI sent it to '+r.url;break}
  const b=t.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!--[\s\S]*?-->/g,''),m=b.slice(Math.max(0,b.indexOf('<main')));
  if(r.ok&&/<h1/.test(m)&&!/Data Not Found|could not be loaded/.test(m))return m;why='status '+r.status+', page came without its content'}catch(e){why=String(e.message)}die(`could not read ${u} (${why})`)};
const pdfIn=s=>(/href="(https:\/\/(?:rbidocs|media)\.rbi\.org\.in\/[^"<> ]+?\.pdf)"[^>]*>(?:\s*<[^>]+>)*\s*PDF/i.exec(s)||[])[1];
// Same file: addresses differ only in capitals or in how brackets are written.
const same=(a,b)=>decodeURIComponent(a).toLowerCase()===decodeURIComponent(b).toLowerCase(),file=u=>decodeURIComponent(u.split('/').pop()).toLowerCase();
const doc=async path=>{const m=await get(B+path),t=txt(/<h1[\s\S]*?<\/h1>/.exec(m)[0]),pdf=pdfIn(m);if(!pdf)die('no PDF found on '+B+path);
  const all=txt(m),p=all.indexOf('Published on');return{pdf:un(pdf),title:t.replace(/\s*\((Amended|Updated)[\s\S]*$/i,'').trim(),full:t,body:all.slice(p<0?0:p),all}};
const stated=(s,w)=>{const d=new RegExp(`\\(\\s*(?:${w})\\s+(?:as on|up\\s?to)\\s+${DATE}`,'i').exec(s);return d?num(`${d[2]} ${d[1]} ${d[3]}`):0};
const pool=async(l,f)=>{const o=[];let i=0;await Promise.all([0,1,2,3,4].map(async()=>{while(i<l.length){const k=i++;o[k]=await f(l[k])}}));return o};
// Rows of a list page: address, title, date, PDF.
const rows=m=>(m.match(/<li\b[^>]*class="(?:results__row|card)[ "][\s\S]*?<\/li>/g)||[]).map(r=>{const a=/<a\b[^>]*href="(\/notifications\/[^"?]+-\d+)"[^>]*>([\s\S]*?)<\/a>/.exec(r),d=/datetime="(\d{4}-\d\d-\d\d)/.exec(r),p=pdfIn(r);
  return a&&{u:a[1],id:idOf(a[1]),t:txt(a[2]),d:d?Date.parse(d[1]):0,pdf:p&&un(p)}}).filter(Boolean);
const cfg=JSON.parse(fs.readFileSync(new URL('./rbi.json',import.meta.url)));
let h=fs.readFileSync(IN,'utf8');const m=/const LIB=(\{.*\});?\n/.exec(h);if(!m)die('LIB not found');
const LIB=JSON.parse(m[1]),F=LIB.fema,log=[],moved=new Map();
const shown=l=>{const d=/(\d{1,2} [A-Z][a-z]{2} \d{4})$/.exec(l);return d?num(d[1]):0};
const set=(row,pdf,label)=>{if(!same(row[2],pdf)){moved.set(row[2],pdf);log.push(`new PDF: ${row[0]}: ${pdf}`);row[2]=pdf}
  if(label&&row[1]!==label){if(shown(label)<shown(row[1]))die(`RBI now shows an older date for ${row[0]}: ${label}, was ${row[1]}`);log.push(`${row[0]}: ${row[1]} -> ${label}`);row[1]=label}};
// Lists first.
const list=async(k,p)=>rows(await get(FX+k+(p?'?page='+p:'')));
const [regs,d1,d2,d3,...np]=await Promise.all([list('regulations'),...[1,2,3].map(p=>list('master-directions',p)),...[1,2,3].map(p=>list('notifications',p))]);
if(regs.length<F.regulations.length)die(`RBI shows only ${regs.length} regulations`);
const md=[...d1,...d2,...d3];if(d3.length>=10)md.push(...await list('master-directions',4));
const dirs=md.filter(x=>!cfg.supersededDirections[x.id]);if(dirs.length<F.directions.length)die(`RBI shows only ${dirs.length} Master Directions`);
// The newest 30 notifications and circulars. Older ones stay as they are in LexWatch.
if(np.some(x=>x.length!==10||x.some(y=>!y.d)))die('notification list layout changed');
const news=np.flat(),since=news.at(-1).d;
// Acts and rules, regulations: fixed documents, each with its own RBI page.
const jobs=[pool(F.rules,async row=>{const e=cfg.rules[row[0]];if(!e)die('no RBI page known for '+row[0]);const d=await doc(e.page);if(norm(d.title)!==norm(e.title))die(`title on RBI's page changed for ${row[0]}: ${d.title}`);
  const a=/updated up\s?to\s+([A-Z][a-z]+) (\d+), (\d{4})/i.exec(d.all);set(row,d.pdf,a?'RBI, amended up to '+nice(num(`${a[2]} ${a[1]} ${a[3]}`)):'')}),
pool(F.regulations,async row=>{const e=cfg.regulations[row[0]],x=e&&regs.find(r=>r.id===e.id);if(!x)die('not on RBI\'s list of regulations: '+row[0]);const d=await doc(x.u);if(norm(d.title)!==norm(e.title))die(`title on RBI's page changed for ${row[0]}: ${d.title}`);
  const a=stated(d.full,'Amended|Updated');set(row,d.pdf,a?'RBI, amended up to '+nice(a):'')})];
// Master Directions: the date RBI states under the title, or else the page's own "Last Updated on".
const short=s=>s.replace(/^(Master )?Directions?\s*[-–]\s*/,'').replace(/\s*,?\s*(dated [A-Z][a-z]+ \d+, \d{4})?\s*\(Supersedes[\s\S]*$/,'').trim();
const seenDir=new Set(),fresh=[];
await pool(dirs,async x=>{const d=await doc(x.u),t=short(d.title),l=new RegExp('^Published on '+DATE+' \\| Last Updated on '+DATE).exec(d.body),q=/Master Directions? No\.?\s*\d+\s*\/[\s\S]{0,250}/i.exec(d.body),s=(q&&stated(q[0],'Updated'))||(l?num(`${l[5]} ${l[4]} ${l[6]}`):0);
  const o=F.directions.find(r=>norm(r[0])===norm(t));if(o){seenDir.add(o);if(!s)log.push('CHECK BY HAND: no update date found on '+B+x.u);set(o,d.pdf,s?'RBI, updated '+nice(s):'')}else{fresh.push([t,`RBI, ${s?'updated ':''}${nice(s||x.d)}`,d.pdf]);log.push('new Master Direction: '+t)}});
await Promise.all(jobs);
for(const o of F.directions)if(!seenDir.has(o))die('no longer listed by RBI: '+o[0]);
F.directions=[...fresh,...F.directions];
// Known circulars and FEMA notifications: same file on RBI's list, or the same id, or the same title and date.
const used=new Set();
for(const r of F.circulars){const t=norm(r[0].replace(/^Circular No\. \d+: /,'')),x=news.find(n=>n.pdf&&file(n.pdf)===file(r[2]))||news.find(n=>n.d===shown(r[1])&&norm(n.t)===t);if(!x){if(shown(r[1])>since+864e5*3)die('not on RBI\'s list: '+r[0]);continue}used.add(x.id);set(r,x.pdf||(await doc(x.u)).pdf)}
for(const r of F.notifications){if(!/rbi\.org\.in/.test(r[2]))continue;const e=cfg.notifications[r[0]],x=news.find(n=>n.pdf&&file(n.pdf)===file(r[2]))||news.find(n=>e&&(n.id===e.id||norm(n.t)===norm(e.title)));if(!x)continue;
  if(e&&norm(x.t.replace(/\s*\(Amended[\s\S]*$/i,''))!==norm(e.title))die('title changed for '+r[0]);used.add(x.id);set(r,x.pdf||(await doc(x.u)).pdf)}
// Anything else from RBI's last 45 listed days: a circular or FEMA notification is added, the rest is not for these lists.
const addC=[],addN=[];
await pool(news.filter(x=>!used.has(x.id)&&x.d>news[0].d-864e5*45&&!md.some(y=>y.id===x.id)),async x=>{const d=await doc(x.u),top=d.body.slice(0,900);
  const c=new RegExp('A\\.\\s?P\\.\\s?\\(DIR Series\\)\\s*Circular\\.?\\s*No\\.?\\s*(\\d+)(?:\\/\\d{4}-\\d\\d)?\\s+'+DATE).exec(top);
  if(c){addC.push([x.d,[`Circular No. ${+c[1]}: ${d.title}`,'RBI, '+nice(num(`${c[3]} ${c[2]} ${c[4]}`)),d.pdf]]);log.push(`new circular: No. ${+c[1]}: ${d.title}`);return}
  if(!/^Foreign Exchange (Management )?\(/.test(d.title)){if(/A\.\s?P\.\s?\(DIR/i.test(top.slice(0,300)))log.push('CHECK BY HAND: '+B+x.u);return}
  // Its own number and date stand above "In exercise of the powers"; numbers further down belong to other notifications.
  const head=d.body.split(/In exercise of/i)[0].slice(0,900),g=/FEMA\.?\s*([\dR()/]+?)\s*\/\s*20\d\d-RB/i.exec(head),e=/\b(\d{1,2})(?:st|nd|rd|th)?\s+([A-Z][a-z]+),?\s+(20\d\d)/.exec(head.replace(/^Published on.*?\d{4}/,'')),e2=new RegExp(DATE).exec(head.replace(/^Published on [A-Za-z]+ \d+, \d{4}( \| Last Updated on [A-Za-z]+ \d+, \d{4})?/,''));
  const on=e?num(`${e[1]} ${e[2]} ${e[3]}`):e2?num(`${e2[2]} ${e2[1]} ${e2[3]}`):0;if(!g||!on||on>x.d+864e5||on<x.d-864e5*60){log.push('CHECK BY HAND: a new FEMA notification, '+B+x.u);return}
  addN.push([x.d,[`${d.title.replace(/^Foreign Exchange Management /,'').replace(/^\(([^()]*)\)/,'$1').replace(/, 20\d\d$/,'')}, FEMA ${g[1]}`,'RBI, '+nice(on),d.pdf]]);log.push('new FEMA notification: '+d.title)});
const top=l=>l.sort((a,b)=>b[0]-a[0]).map(x=>x[1]);F.circulars=[...top(addC),...F.circulars];F.notifications=[...top(addN),...F.notifications];
// Any update that links to an RBI notification page gets that notification's PDF instead.
for(const u of new Set(h.match(/https:\/\/(?:www\.)?rbi\.org\.in\/(?:scripts\/NotificationUser\.aspx\?Id=\d+(?:&Mode=0)?|notifications\/[a-z0-9-]+-\d+(?![\w-]))/gi)||[])){const id=+/(\d+)(?:&Mode=0)?$/.exec(u)[1],x=news.find(n=>n.id===id),path=/\/notifications\//.test(u)?new URL(u).pathname:x?.u;
  if(!path){log.push('CHECK BY HAND: an update links to an old RBI page, '+u);continue}const d=await doc(path);moved.set(u,d.pdf);log.push('update now links to the PDF: '+d.title)}
for(const k in F)for(const x of F[k])if(x.length!==3||x.some(v=>typeof v!=='string'||!v)||!/^https:\/\/[^\s"'<>]+$/.test(x[2]))die('bad row in '+k+': '+JSON.stringify(x));
if(!log.length){console.log('NOTHING NEW');process.exit(0)}
const notes=log.every(l=>l.startsWith('CHECK BY HAND'));if(notes){console.log('NOTHING NEW\n'+log.join('\n'));process.exit(0)}
const sp=/", "/.test(m[1].slice(0,3000));const js=sp?JSON.stringify(LIB,null,1).replace(/\n\s*/g,' ').replace(/([\[{]) /g,'$1').replace(/ ([\]}])/g,'$1'):JSON.stringify(LIB);
if(JSON.stringify(JSON.parse(js))!==JSON.stringify(LIB))die('could not write the list safely');
h=h.replace(m[1],()=>js);for(const [a,b] of moved)h=h.replace(new RegExp(a.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?![\\w-])','gi'),()=>b);
fs.writeFileSync(OUT,h);console.log('CHANGED\n'+log.join('\n'));
