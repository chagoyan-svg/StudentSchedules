const CACHE='student-schedule-v0.1.0';
const SHELL=['./','./index.html','./styles.css','./core.js','./app.js','./manifest.webmanifest','./vendor/zxing.min.js','./vendor/fflate.js','./icons/icon-192.png','./icons/icon-512.png'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(SHELL))));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('student-schedule-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('message',event=>{if(event.data==='SKIP_WAITING')self.skipWaiting()});
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url);
 if(event.request.method!=='GET'||url.origin!==location.origin)return;
 if(event.request.mode==='navigate'){event.respondWith(caches.open(CACHE).then(cache=>cache.match('./index.html')).then(hit=>hit||fetch(event.request)));return}
 if(!SHELL.some(path=>new URL(path,self.location.href).href===url.href))return;
 event.respondWith(caches.match(event.request).then(hit=>hit||fetch(event.request)));
});
