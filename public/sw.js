const CACHE="efm-desk-2027-shell-4.2.2";
const files=["/desk/jaye.png","/desk","/desk.webmanifest","/desk/efm-icon-32.png","/desk/efm-icon-180.png","/desk/efm-icon-192.png","/desk/efm-icon-512.png","/desk/rsvp.js","/desk/excel.js","/desk/style.css","/desk/icons.js","/desk/time.js","/desk/calendar.js","/desk/calendar.css","/desk/radar.js","/desk/selection.js","/desk/views.js","/desk/integration.js","/desk/vault.js","/desk/app.js","/desk/release.js","/desk/preferences.js","/desk/admin-settings.js","/desk/alerts.js","/desk/alerts.css","/desk/notification-settings.js","/desk/viewer-management.js","/desk/catalog.js","/desk/wikidata.js","/desk/media.js","/desk/venue-map.js","/desk/map11-store.js","/desk/map11-render.js","/desk/map11-route.js","/desk/map11-ui.js","/desk/official-directory.js","/desk/official-venues.json","/desk/east-geometry.json","/desk/east-graph.json","/desk/map11.css","/desk/map11-render.css","/desk/venue-form.js","/desk/venue-master.json","/desk/efm-venue-map.jpg","/desk/efm-logo.png","/desk/berlin-central.svg","/desk/world-outline.svg"];
const mapManifest="/desk/map11-data/manifest.json";
const mapData=["geometry","graph","entrances","provenance"].map(name=>"/desk/map11-data/"+name+".json");
self.addEventListener("install",event=>event.waitUntil((async()=>{const cache=await caches.open(CACHE);
 const manifestResponse=await fetch(mapManifest,{cache:"reload",credentials:"same-origin",redirect:"error"});
 if(!manifestResponse.ok)throw Error("Map manifest unavailable");
 const manifest=await manifestResponse.clone().json();
 const bundled=new Map(manifest.files.map(file=>[file.path,file]));
 const pending=[...files,...mapData];
 await cache.put(mapManifest,manifestResponse);
 async function cacheNext(){while(pending.length){const path=pending.shift();const response=await fetch(path,{cache:"reload",credentials:"same-origin",redirect:"error"});
 if(!response.ok||response.redirected||response.url&&new URL(response.url).pathname!==path)throw Error("Shell unavailable");
 const type=response.headers.get("content-type")||"";
 if((path.endsWith(".jpg")&&!type.includes("image/jpeg"))||(path===mapManifest&&!type.includes("application/json"))||(path.endsWith(".svg")&&!type.includes("image/svg+xml"))||(path.endsWith(".png")&&!type.includes("image/png"))||path.endsWith(".js")&&!/javascript/.test(type)||path.endsWith(".css")&&!type.includes("text/css")||path==="/desk"&&!type.includes("text/html"))throw Error("Unexpected shell response");
 if(mapData.includes(path)){
  const file=bundled.get(path),bytes=await response.clone().arrayBuffer();
  if(!file||file.bytes!==bytes.byteLength)throw Error("Incomplete local map");
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),b=>b.toString(16).padStart(2,"0")).join("");
  if(digest!==file.sha256)throw Error("Local map integrity failure");
 }
 await cache.put(path,response);}}
 await Promise.all(Array.from({length:6},cacheNext));await self.skipWaiting();})()));
self.addEventListener("activate",e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith("efm-desk-2027-shell-")&&k!==CACHE)await caches.delete(k);await self.clients.claim();})()));
self.addEventListener("fetch",e=>{const u=new URL(e.request.url);
 if(e.request.method!=="GET"||u.origin!==location.origin||u.search)return;
 const path=(u.pathname==="/"||u.pathname==="/desk.html")?"/desk":u.pathname;
 if(!files.includes(path)&&!mapData.includes(path)&&path!==mapManifest)return;
 e.respondWith((async()=>await (await caches.open(CACHE)).match(path)||fetch(e.request))());});

self.addEventListener("message",event=>{
 if(event.data==="desk-release")event.ports[0]?.postMessage(CACHE);
});
