// Keeps news.json: the 5 latest business releases of the Press Information Bureau (PIB), Government of India.
// PIB lets anyone reproduce its material free of charge, accurately and with the source named:
// https://www.pib.gov.in/content/102_2_Copyright-Policy.aspx . Titles are copied exactly. Add no other source without checking its own terms.
import fs from 'node:fs';
const FROM=['Ministry of Finance','Ministry of Corporate Affairs','Ministry of Commerce & Industry','Ministry of Labour & Employment'];
const ent={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' '};
const clean=s=>s.replace(/<[^>]*>/g,' ').replace(/&(#x?[0-9a-f]+|\w+);/gi,(m,c)=>c[0]==='#'?String.fromCodePoint(/x/i.test(c[1])?parseInt(c.slice(2),16):+c.slice(1)):ent[c]??m).replace(/\s+/g,' ').trim();
const r=await fetch('https://www.pib.gov.in/allRel.aspx?reg=3&lang=1',{signal:AbortSignal.timeout(40000)});
if(!r.ok)throw Error('PIB answered '+r.status);
const h=await r.text(),got=[];
if(!/Displaying\s+\d+\s+Press Releases/.test(h))throw Error('PIB page layout changed');
const sel=n=>+(new RegExp(`<select[^>]*ddl${n}[\\s\\S]*?<option selected="selected" value="(\\d+)"`,'i').exec(h)||[])[1];
const [y,m,dd]=[sel('year'),sel('month'),sel('day')];if(!y||!m||!dd)throw Error('PIB date not found');
const d=`${y}-${String(m).padStart(2,'0')}-${String(dd).padStart(2,'0')}`;
for(const part of h.split(/<h3 class='font104'>/).slice(1)){
  const min=clean(part.slice(0,part.indexOf('</h3>')));if(!FROM.includes(min))continue;
  for(const a of part.matchAll(/<a title='[^>]*?PRID=(\d+)'[^>]*>([\s\S]*?)<\/a>/g)){const t=clean(a[2]);if(t)got.push({id:+a[1],t,m:min,d})}
}
let old=[];try{old=JSON.parse(fs.readFileSync('news.json','utf8')).items}catch{}
const all=new Map([...old,...got].map(x=>[x.id,x]));
const items=[...all.values()].sort((a,b)=>b.id-a.id).slice(0,5);
fs.writeFileSync('news.json',JSON.stringify({source:'Press Information Bureau, Government of India',items},null,1)+'\n');
console.log(items);
