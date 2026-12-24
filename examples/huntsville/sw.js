// Network first, so a visitor online always gets the current atlas. A complete saved copy answers only when the network does not.
const prefix='huntsville-sandbox-',settled=new Set()
self.addEventListener('install',()=>self.skipWaiting())
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()))
async function savedCopy(){
 for(const key of (await caches.keys()).filter(k=>k.startsWith(prefix)).sort().reverse()){
  const cache=await caches.open(key)
  if(await cache.match('complete'))return cache
 }
}
async function whole(request){
 const r=await fetch(request)
 if(r.type==='opaqueredirect')return r
 if(!r.ok)throw Error(r.status)
 await r.clone().arrayBuffer()
 return r
}
async function answer(e){
 const page=e.request.mode==='navigate',root=page&&/\/(index\.html)?$/.test(new URL(e.request.url).pathname)
 let saved
 try{saved=await (await savedCopy())?.match(root?'./':e.request,{ignoreSearch:true})}catch{}
 if(!saved)return fetch(e.request)
 // A page that opened from the saved copy keeps using it, so old and new files do not mix.
 if(settled.has(e.clientId))return saved
 let timer
 try{return await Promise.race([whole(e.request),new Promise((_,no)=>timer=setTimeout(()=>no(Error('slow')),7000))])}
 catch{if(page)settled.add(e.resultingClientId);return saved}
 finally{clearTimeout(timer)}
}
// Other test maps sit in folders below this one and save their own copies.
const mine=url=>url.startsWith(self.registration.scope)&&!url.slice(self.registration.scope.length).split(/[?#]/)[0].includes('/')
self.addEventListener('fetch',e=>{
 if(e.request.method==='GET'&&mine(e.request.url)&&!e.request.headers.has('x-save-copy'))e.respondWith(answer(e))
})
