// Offline copy, and the newest page when the app is reopened.
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
const page=()=>fetch('./',{cache:'no-cache'}).then(r=>r.ok?r.text():'').catch(()=>'');
let away=0,had='';page().then(t=>had=t);
document.addEventListener('visibilitychange',async()=>{
  if(document.hidden){away=Date.now();return}
  if(!away||Date.now()-away<2e4||!navigator.onLine)return;
  const now=await page();
  if(now&&had&&now!==had&&!document.hidden&&document.activeElement?.tagName!=='TEXTAREA')location.reload();
});
