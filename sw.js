/* Bump C when shipping a new version so old caches are dropped. */
const C='billbook-v29',F=['./','index.html','style.css','js/core.js','js/docs.js','js/views.js','js/orders.js','js/reports.js','js/hub.js','js/money.js','js/track.js','js/drafts.js','js/voice.js','js/drive.js','js/labour.js','js/sync.js','js/syncdb.js','js/labsync.js','js/emp.js','js/app.js','manifest.json','icon-192.png','icon-512.png','vendor/html2canvas.min.js','vendor/jspdf.umd.min.js','vendor/qrcode.js'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(F)));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>clients.claim()))});
/* stale-while-revalidate: instant offline load, updates picked up on next open */
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET')return;
 e.respondWith(caches.open(C).then(c=>c.match(e.request).then(r=>{
  const f=fetch(e.request).then(n=>{if(n.ok)c.put(e.request,n.clone());return n}).catch(()=>r);
  return r||f;
 })));
});
