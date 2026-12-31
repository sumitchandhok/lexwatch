// Offline copy, and a fresh page when the app is reopened after a while.
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
let away=0;
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){away=Date.now();return}
  if(away&&Date.now()-away>15*60*1000&&navigator.onLine&&document.activeElement?.tagName!=='TEXTAREA')location.reload();
});
