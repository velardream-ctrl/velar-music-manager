const version='velar-animator-guest-shell-v4';const shell=['/animator/','/animator/style.css','/animator/app.js','/animator/backup.js','/animator/manifest.webmanifest','/animator/icon.svg','/animator/icon-180.png','/animator/icon-192.png','/animator/icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(version).then(c=>c.addAll(shell)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('velar-animator-guest-shell-')&&k!==version).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(u.origin!==self.location.origin)return;const local=/^\/animator\/__animator_local_audio\/([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/i.exec(u.pathname);if(local&&['GET','HEAD'].includes(e.request.method)){e.respondWith(localAudioResponse(e.request,local[1]));return;}if(e.request.method!=='GET'||!shell.includes(u.pathname))return;e.respondWith(caches.open(version).then(async c=>{try{const r=await fetch(e.request);if(r.ok)await c.put(u.pathname,r.clone());return r;}catch(e){return await c.match(u.pathname)||Response.error();}}));});
// Read only the already saved local audio. This endpoint never contacts the cloud.
async function localAudioResponse(request,id) {

  try {
    const file = await new Promise((resolve,reject) => {
      const open = indexedDB.open('velar-animator-guest-v1',1);
      open.onerror = () => reject(open.error);
      open.onupgradeneeded = () => { open.transaction.abort(); };
      open.onsuccess = () => {
        const connection = open.result;
        try {
          const transaction = connection.transaction('library');
          const get = transaction.objectStore('library').get('audio:' + id);
          transaction.oncomplete = () => connection.close();
          transaction.onabort = () => { connection.close(); reject(transaction.error); };
          get.onsuccess = () => resolve(get.result);
          get.onerror = () => reject(get.error);
        } catch (error) { connection.close(); reject(error); }
      };
    });
    if (!(file instanceof Blob) || !file.size || !/^audio\//i.test(file.type)) return new Response(null,{status:404});
    const headers = {'Content-Type':file.type,'Content-Length':String(file.size),'Accept-Ranges':'bytes','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
    if (request.method === 'HEAD') return new Response(null,{headers});
    const range = request.headers.get('Range');
    if (!range) return new Response(file,{headers});
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    const start = match && (match[1] ? Number(match[1]) : Math.max(0,file.size-Number(match[2])));
    const end = match && (match[1] && match[2] ? Math.min(file.size-1,Number(match[2])) : file.size-1);
    if (!match || (!match[1] && !match[2]) || !Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start>end || end>=file.size) {
      return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+file.size}});
    }
    headers['Content-Length'] = String(end-start+1);
    headers['Content-Range'] = 'bytes '+start+'-'+end+'/'+file.size;
    return new Response(file.slice(start,end+1),{status:206,headers});
  } catch (error) { return new Response(null,{status:404}); }
}
