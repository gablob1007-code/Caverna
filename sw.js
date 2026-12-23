const CACHE='caverna-shell-v21-r1';
const FILES=['./','./index.html','./style.css','./app.js','./core.js','./sync.js','./sync.js?v=2.1-r1','./style.css?v=2.1-r1','./core.js?v=2.1-r1','./app.js?v=2.1-r1','./manifest.webmanifest','./caverna.webp','./caverna-v041-192.png','./caverna-v041-512.png','./caverna-v041-maskable.png','./icon.svg','./icon-192.png','./icon-512.png'];
self.addEventListener('install',e=>e.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  await cache.addAll(FILES.map(path=>new Request(path,{cache:'reload'})));
  await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('caverna-shell-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const req=e.request;
  if(req.method!=='GET'||new URL(req.url).origin!==self.location.origin)return;
  if(req.mode==='navigate'){e.respondWith(fetch(req).catch(()=>caches.match('./index.html')));return;}
  if(new URL(req.url).pathname.endsWith('/manifest.webmanifest')){
    e.respondWith((async()=>{
      try{const response=await fetch(req,{cache:'no-store'});if(!response.ok)throw Error('manifest');await (await caches.open(CACHE)).put(req,response.clone());return response;}
      catch(error){return (await caches.match(req))||Response.error();}
    })());
    return;
  }
  e.respondWith(caches.match(req).then(hit=>hit||fetch(req)));
});
