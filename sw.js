// Always ask the network first; the saved copy is used only when offline.
const C='lexwatch-1';
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(C).then(c=>c.addAll(['./','hero.jpg','app.js','manifest.webmanifest','icons/icon-192.png'])))});
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
  const r=e.request;if(r.method!=='GET'||new URL(r.url).origin!==location.origin)return;
  e.respondWith(fetch(r.url,{cache:'no-cache'}).then(x=>{if(x.ok){const k=x.clone();e.waitUntil(caches.open(C).then(c=>c.put(r.url,k)))}return x})
    .catch(async()=>await caches.match(r.url,{ignoreSearch:true})||(r.mode==='navigate'&&await caches.match('./'))||Response.error()));
});
