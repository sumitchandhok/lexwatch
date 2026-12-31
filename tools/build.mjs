// Usage: node tools/build.mjs <page.html>
// Checks the page, then writes index.html (and hero.jpg). Stops, changing nothing, if a check fails.
import fs from 'node:fs';import vm from 'node:vm';import path from 'node:path';import {fileURLToPath} from 'node:url';
const root=path.join(path.dirname(fileURLToPath(import.meta.url)),'..'),out=path.join(root,'index.html');
const die=m=>{console.error('STOPPED, nothing changed: '+m);process.exit(1)};
const OFF=/^https:\/\/([^/\s"'<>]+\.)?(gov\.in|nic\.in|rbi\.org\.in)(\/[^\s"'<>]*)?$/;
const AREAS=['legal','disputes','company','ibc','securities','fema','labour','gift','property'];
const read=h=>{
  const m=[...h.matchAll(/<script>([\s\S]*?)<\/script>/g)];if(m.length!==1)die('expected one script, found '+m.length);
  const js=m[0][1];try{new vm.Script(js)}catch(e){die('script error: '+e.message)}
  const a=js.indexOf("const CHECKED="),b=js.indexOf('\nconst SUB=');if(a<0||b<0)die('data section not found');
  try{return vm.runInNewContext(js.slice(a,b)+'\n;JSON.stringify({CHECKED,items:[...daily,...base]})',{},{timeout:2000})}catch(e){die('data error: '+e.message)}
};
const when=s=>{const t=Date.parse(s.replace(',','')+' GMT+0530');if(!t)die('cannot read the checked time: '+s);return t};
let h=fs.readFileSync(process.argv[2],'utf8').replace(/\r\n/g,'\n');
const d=JSON.parse(read(h)),ids=new Set();
for(const x of d.items){
  if(!x.id||ids.has(x.id))die('missing or repeated id: '+x.id);ids.add(x.id);
  if(!AREAS.includes(x.a)||!/^\d{4}-\d\d-\d\d$/.test(x.d)||!x.t||!x.s||!x.l?.length)die('incomplete entry: '+x.id);
  for(const l of x.l)if(!OFF.test(l[1]))die('link is not on an official site: '+l[1]);
}
if(when(d.CHECKED)>Date.now()+36e5)die('checked time is in the future: '+d.CHECKED);
if(fs.existsSync(out)){
  const o=JSON.parse(read(fs.readFileSync(out,'utf8')));
  if(when(d.CHECKED)<when(o.CHECKED))die('this copy is older than the website');
  if(d.items.length<o.items.length-3)die(`too many entries missing (${o.items.length} to ${d.items.length})`);
  const had=new Set(o.items.map(x=>x.id));console.log('New entries:',d.items.filter(x=>!had.has(x.id)).map(x=>x.t));
}
const swap=(re,t)=>{if((h.match(new RegExp(re.source,re.flags+'g'))||[]).length!==1)die('page layout changed near '+re.source.slice(0,40));h=h.replace(re,()=>t)};
const img=/src="data:image\/jpeg;base64,([A-Za-z0-9+/=]+)"/.exec(h);if(!img)die('banner picture not found');
swap(/src="data:image\/jpeg;base64,[A-Za-z0-9+/=]+"/,'src="hero.jpg"');
swap(/<meta name="claude:search"[^>]*>/,`<meta name="description" content="Keeping time with the law. An initiative to share legal updates.">
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" type="image/png" href="icons/favicon.png">
<link rel="apple-touch-icon" href="icons/icon-180.png">
<meta name="theme-color" content="#070505">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black">
<meta name="apple-mobile-web-app-title" content="LexWatch">
<meta property="og:title" content="LexWatch">
<meta property="og:description" content="Keeping time with the law. An initiative to share legal updates.">
<meta property="og:type" content="website">
<meta property="og:url" content="https://sumitchandhok.github.io/lexwatch/">
<meta property="og:image" content="https://sumitchandhok.github.io/lexwatch/icons/icon-512.png">`);
swap(/<\/body>/,'<script src="app.js"></script>\n</body>');
fs.writeFileSync(path.join(root,'hero.jpg'),Buffer.from(img[1],'base64'));fs.writeFileSync(out,h);
console.log(`Built: ${d.items.length} entries, checked ${d.CHECKED}`);
