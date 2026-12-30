// Garde toute l'application dans le téléphone. La version change à chaque fabrication ; la nouvelle sert au lancement suivant.
const VERSION='dictee-aa7ffe2fcd', FICHIERS=["index.html", "manifest.webmanifest", "icone-180.png", "icone-192.png", "icone-512.png", "icone-android-512.png", "geometry.js", "model.js", "library.js", "arena-view.js", "reprises.json", "voix/ffe028.voix"];
self.addEventListener('install',e=>e.waitUntil(caches.open(VERSION).then(c=>c.addAll(['./',...FICHIERS].map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(L=>Promise.all(L.filter(k=>k.startsWith('dictee-')&&k!==VERSION).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
  e.respondWith(caches.open(VERSION).then(c=>c.match(e.request,{ignoreSearch:true}).then(r=>r||(e.request.mode==='navigate'?c.match('./'):null)||fetch(e.request))))});
