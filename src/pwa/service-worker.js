// FireTrack — navigations are network-only; no Cache Storage, no offline member records.
// Build identity: __FT_BUILD_ID__
const OFFLINE_PAGE = `<!doctype html><html lang="hr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#22252a"><title>FireTrack – nema veze</title><style>*{box-sizing:border-box}body{margin:0;min-height:100vh;min-height:100dvh;background:#181a1e;color:#f4f4f4;font:16px/1.5 system-ui,sans-serif;display:grid;place-items:center;padding:24px}main{max-width:440px;background:#25272c;border:1px solid #444;border-radius:20px;padding:26px;text-align:center}strong{font-size:35px;letter-spacing:-1.5px}strong span{color:#e45b53}h1{font-size:23px}p{color:#cbd0d7}a{display:block;background:#b72924;color:white;text-decoration:none;padding:13px;border-radius:10px;font-weight:650}</style></head><body><main><strong><span>Fire</span>Track</strong><h1>Nema internetske veze</h1><p>Za siguran pristup podacima društva potrebna je internetska veza. FireTrack ne sprema evidencije za izvanmrežni rad.</p><a href="/">Pokušaj ponovno</a></main></body></html>`;

self.addEventListener("install", () => {});
self.addEventListener("activate", event => event.waitUntil(self.clients.claim()));
self.addEventListener("message", event => {
  if (event.data?.type === "FT_ACTIVATE_UPDATE") event.waitUntil(self.skipWaiting());
});
self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET" || request.mode !== "navigate") return;
  const url = new URL(request.url);
  // Never intercept authentication handlers, APIs, attachments, or cross-origin requests.
  if (url.origin !== self.location.origin || !["/", "/index.html"].includes(url.pathname)) return;
  event.respondWith(fetch(request, {cache:"no-store"}).catch(() => new Response(OFFLINE_PAGE, {
    status:503,
    headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store"}
  })));
});

// Generic foreground and background FireTrack notifications always open the same origin.
self.addEventListener("notificationclick", event=>{
  if(event.notification.tag!=="firetrack-notice")return;
  event.stopImmediatePropagation();event.notification.close();
  event.waitUntil((async()=>{
    const windows=await self.clients.matchAll({type:"window",includeUncontrolled:true});
    const existing=windows.find(c=>new URL(c.url).origin===self.location.origin);
    if(existing)return existing.focus();
    return self.clients.openWindow(self.location.origin+"/");
  })());
});
