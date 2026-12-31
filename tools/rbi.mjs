// Usage: node tools/rbi.mjs <page.html> <out.html>
// Refreshes the RBI PDF links in LexWatch's FEMA lists from RBI's own pages. Titles, dates and links are copied from RBI, never written here.
// Writes <out.html> only if something changed and every check passed. Prints CHANGED, NOTHING NEW or STOPPED.
import fs from 'node:fs';
const [,,IN,OUT]=process.argv,S='https://www.rbi.org.in/scripts/';
const die=m=>{console.log('STOPPED, nothing written: '+m);process.exit(1)};
const M='Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
const ent={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',ndash:'–',mdash:'—',rsquo:'’',lsquo:'‘',ldquo:'“',rdquo:'”'};
const un=s=>s.replace(/&(#x?[0-9a-f]+|\w+);/gi,(m,c)=>c[0]==='#'?String.fromCodePoint(/x/i.test(c[1])?parseInt(c.slice(2),16):+c.slice(1)):ent[c]??m);
const txt=s=>un(s.replace(/<[^>]+>/g,' ')).replace(/\s+/g,' ').trim();
const norm=s=>s.toLowerCase().replace(/[^a-z0-9]/g,'');
const get=async u=>{for(let i=0;i<2;i++)try{const r=await fetch(u,{signal:AbortSignal.timeout(40000)});const t=await r.text();if(r.ok&&t.length>20000)return t}catch{}die('could not read '+u)};
const pdfRe=/https?:\/\/rbidocs\.rbi\.org\.in\/[^"'<> ]+?\.pdf/gi;
// The PDF that RBI attaches to a document's own title, that title, and the date up to which RBI says it is amended.
const doc=async u=>{const t=await get(u),p=/id=['"]APDF_[^>]*?href=["'](https:\/\/rbidocs\.rbi\.org\.in\/[^"'<> ]+?\.pdf)["']/i.exec(t),a=/alt=(['"])PDF - ([\s\S]*?)\1 /.exec(t);
  if(!p||!a)die('no PDF found on '+u);const title=txt(a[2]);let d=/\(\s*(?:Amended|Updated)\s*up\s?to\s+([A-Z][a-z]+) (\d+), (\d{4})/i.exec(title);
  if(/viewcontent/i.test(u)&&!d)d=/\(?\s*updated up\s?to\s+([A-Z][a-z]+) (\d+), (\d{4})/i.exec(txt(t));
  return{pdf:p[1],title:title.replace(/\s*\(\s*(Amended|Updated)[\s\S]*$/i,'').trim(),upto:d?`${+d[2]} ${d[1].slice(0,3)} ${d[3]}`:''}};
const pool=async(l,f)=>{const o=[];let i=0;await Promise.all([0,1,2,3].map(async()=>{while(i<l.length){const k=i++;o[k]=await f(l[k])}}));return o};
const cfg=JSON.parse(fs.readFileSync(new URL('./rbi.json',import.meta.url)));
let h=fs.readFileSync(IN,'utf8');const m=/const LIB=(\{.*\});?\n/.exec(h);if(!m)die('LIB not found');
const LIB=JSON.parse(m[1]),F=LIB.fema,log=[],moved=new Map();
const set=(row,pdf,label)=>{if(row[2]!==pdf){moved.set(row[2],pdf);log.push('new PDF: '+row[0]);row[2]=pdf}if(label&&row[1]!==label){log.push(`${row[0]}: ${row[1]} -> ${label}`);row[1]=label}};
// Acts and rules, regulations: fixed documents, each with its own RBI page.
for(const k of ['rules','regulations'])await pool(F[k],async row=>{const e=cfg[k][row[0]];if(!e)die('no RBI page known for '+row[0]);const d=await doc(S+e.page);
  if(norm(d.title)!==norm(e.title))die(`title on RBI's page changed for ${row[0]}: ${d.title}`);set(row,d.pdf,d.upto?'RBI, amended up to '+d.upto:'RBI')});
// Master Directions.
const md=[];for(const id of [432,433,434])for(const r of (await get(`${S}BS_ViewMasterDirections.aspx?did=${id}`)).split(/<tr/i)){
  const q=/BS_ViewMas\w+\.aspx\?id=(\d+)/i.exec(r);if(!q)continue;const D=txt('<tr'+r).match(/\b[A-Z][a-z]{2} \d\d, \d{4}\b/g);if(!D)die('no date for Master Direction '+q[1]);md.push([q[1],D.at(-1)])}
if(md.length<F.directions.length-2)die(`RBI shows only ${md.length} Master Directions`);
const short=s=>s.replace(/^Master Directions?\s*[-–]\s*/,'').replace(/\s*,?\s*(dated [A-Z][a-z]+ \d+, \d{4})?\s*\(Supersedes[\s\S]*$/,'').trim();
const nd=await pool(md,async([id,dt])=>{const d=await doc(`${S}BS_ViewMasDirections.aspx?id=${id}`),[a,b,c]=dt.replace(',','').split(' ');return[short(d.title),`RBI, updated ${+b} ${a} ${c}`,d.pdf]});
for(const n of nd){const o=F.directions.find(x=>norm(x[0])===norm(n[0]));if(!o)log.push('new Master Direction: '+n[0]);else if(o[1]!==n[1]||o[2]!==n[2])log.push(`Master Direction ${n[0]}: ${o[1]} -> ${n[1]}`)}
for(const o of F.directions)if(!nd.some(n=>norm(n[0])===norm(o[0])))log.push('no longer listed by RBI: '+o[0]);
F.directions=nd;
// A.P. (DIR Series) circulars of the current year; earlier ones stay.
const ap=[];for(const r of (await get(S+'bs_apcircularsdisplay.aspx')).match(/<tr[\s\S]*?<\/tr>/gi)||[]){const p=r.match(pdfRe);if(!p)continue;
  const g=/^Circular No\.\s*(\d+) (\d\d)\.(\d\d)\.(\d{4}) (.*?)\s*\(?\s*\d+ kb/.exec(txt(r.replace(/<img[\s\S]*?align=.absmiddle.>/g,'')));if(!g)die('circular list layout changed');
  ap.push([`Circular No. ${+g[1]}: ${g[5].replace(/\s*\( ?$/,'')}`,`RBI, ${+g[2]} ${M[g[3]-1]} ${g[4]}`,p[0]])}
if(!ap.length)die('no circulars found');
const key=x=>norm(x[0].split(':')[0]+x[1]);for(const n of ap){const o=F.circulars.find(x=>key(x)===key(n));if(o)set(o,n[2]);else log.push('new circular: '+n[0])}
F.circulars=[...ap.filter(n=>!F.circulars.some(x=>key(x)===key(n))),...F.circulars];
// FEMA notifications: refresh known ones, add newly listed ones on top.
const seen=new Set(Object.values(cfg.notifications).map(e=>e.id));
for(const row of F.notifications){if(!row[2].includes('rbidocs'))continue;const e=cfg.notifications[row[0]];if(e){const d=await doc(`${S}NotificationUser.aspx?Id=${e.id}&Mode=0`);if(norm(d.title)!==norm(e.title))die('title changed for '+row[0]);set(row,d.pdf)}}
const add=[];for(const r of ((await get(S+'bs_viewfemanewnotification.aspx')).match(/<tr[\s\S]*?<\/tr>/gi)||[])){const i=/Id=(\d+)/i.exec(r);if(!i||+i[1]<=13780||seen.has(+i[1]))continue;
  const g=/FEMA\.?\s*([\dR()/]+?)\/20\d\d-RB,? dated ([A-Z][a-z]+) (\d+), (\d{4})/.exec(txt(r));if(!g){log.push('CHECK BY HAND: a new FEMA notification on RBI\'s list, id '+i[1]);continue}
  const d=await doc(`${S}NotificationUser.aspx?Id=${i[1]}&Mode=0`),row=[`${d.title.replace(/^Foreign Exchange Management /,'').replace(/^\(([^()]*)\)/,'$1')}, FEMA ${g[1]}`,`RBI, ${+g[3]} ${g[2].slice(0,3)} ${g[4]}`,d.pdf];
  if(!F.notifications.some(x=>norm(x[0])===norm(row[0])||x[2]===row[2])){add.push(row);log.push('new FEMA notification: '+row[0])}}
F.notifications=[...add,...F.notifications];
// Any update that links to an RBI notification page gets that notification's PDF instead.
for(const u of new Set(h.match(/https:\/\/(?:www\.)?rbi\.org\.in\/scripts\/NotificationUser\.aspx\?Id=\d+(?:&Mode=0)?/gi)||[])){const d=await doc(`${S}NotificationUser.aspx?Id=${/Id=(\d+)/i.exec(u)[1]}&Mode=0`);moved.set(u,d.pdf);log.push('update now links to the PDF: '+d.title)}
for(const k in F)for(const x of F[k])if(x.length!==3||x.some(v=>typeof v!=='string'||!v)||!/^https:\/\/[^\s"'<>]+$/.test(x[2]))die('bad row in '+k+': '+JSON.stringify(x));
if(!log.length){console.log('NOTHING NEW');process.exit(0)}
const sp=/", "/.test(m[1].slice(0,3000));const js=sp?JSON.stringify(LIB,null,1).replace(/\n\s*/g,' ').replace(/([\[{]) /g,'$1').replace(/ ([\]}])/g,'$1'):JSON.stringify(LIB);
if(JSON.stringify(JSON.parse(js))!==JSON.stringify(LIB))die('could not write the list safely');
h=h.replace(m[1],()=>js);for(const [a,b] of moved)h=h.split(a).join(b);
fs.writeFileSync(OUT,h);console.log('CHANGED\n'+log.join('\n'));
