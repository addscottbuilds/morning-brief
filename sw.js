// Install a coherent app shell for offline use. The digest checks the network
// and keeps a readable saved copy if that check fails.
importScripts("./js/edition-health.js", "./js/banks.js");
const CACHE = "morning-brief-v89619906535234";
const SHELL = [
  "./edition-v34.html",
  "./icons/sunrise-180.png",
  "./icons/sunrise-192.png",
  "./js/storage.js",
  "./js/edition-health.js",
  "./js/edition-theme.js",
  "./css/edition-base.css",
  "./css/edition.css?v=51",
  "./css/news-redesign.css?v=54",
  "./css/games-redesign.css",
  "./js/banks.js",
  "./js/config.js",
  "./js/story-tools.js?v=4",
  "./js/reading.js?v=2",
  "./js/planner.js",
  "./js/preferences.js",
  "./js/news-redesign.js?v=52",
  "./js/bbl.js?v=2",
  "./js/sport-dashboard.js?v=2",
  "./js/edition-app.js?v=53",
  "./js/wordle-edition.js",
  "./js/crossword-edition.js",
  "./js/connections.js",
  "./js/games-redesign.js",
  "./data/words.json",
  "./data/crosswords.json",
  "./data/connections.json",
  "./manifest.webmanifest",
  "./icons/sunrise-512.png"
];

const SCOPE_URL = new URL(self.registration.scope);
const EDITION_URL = new URL("edition-v34.html", SCOPE_URL);
const INDEX_PATH = new URL("index.html", SCOPE_URL).pathname;
const DIGEST_URL = new URL("data/data.json", SCOPE_URL);
const puzzlePaths = new Set(SHELL.filter(path => path.startsWith("./data/"))
  .map(path => new URL(path, self.registration.scope).pathname));
const shellPaths = new Set(SHELL.filter(path => !path.startsWith("./data/"))
  .map(path => new URL(path, self.registration.scope).pathname));

async function installShell() {
  const cache = await caches.open(CACHE);
  await cache.addAll(SHELL.map(path => new Request(path, { cache: "reload" })));
  for (const path of puzzlePaths) {
    const response = await cache.match(new URL(path,SCOPE_URL));
    if (!response?.ok || !MBBanks.valid(path, await response.json())) throw new Error("Incomplete puzzle bank");
  }
  const hasOlderShell = (await caches.keys()).some(key => /^morning-brief-v\d+$/.test(key) && key !== CACHE);
  if (!hasOlderShell) {
    // An uncontested first installation can save the digest before its first controlled reload.
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3500);
    try {
      const response = await fetch(DIGEST_URL, { cache: "no-cache", signal: controller.signal });
      if (response.ok && isDigest(await response.clone().json())) await cache.put(DIGEST_URL, response);
    } catch {
      // A failed digest check must not stop the shell from installing.
    } finally {
      clearTimeout(timeout);
    }
  }
  await self.skipWaiting();
}

self.addEventListener("install", event => {
  event.waitUntil(installShell());
});

const isDigest = data => MorningBriefEdition.inspect(data).state !== "invalid";
async function readSaved(cache) {
  try {
    const response = await cache.match(DIGEST_URL);
    if (response?.ok) return MorningBriefEdition.newer(null, await response.json());
  } catch {}
  return null;
}
async function activateCache() {
  const previous = (await caches.keys()).filter(key => /^morning-brief-v\d+$/.test(key) && key !== CACHE);
  const current = await caches.open(CACHE);
  let best = await readSaved(current);
  let migrated = true;
  for (const key of previous) {
    const old = await caches.open(key);
    best = MorningBriefEdition.newer(best, await readSaved(old));
    // A v57 device may offer to import reminders from its own cached copy once.
    // Never request the retired file from the network or evaluate it.
    if (key === "morning-brief-v57") {
      const local = await old.match(new URL("js/config.js", SCOPE_URL), {ignoreSearch:true});
      if (local) await (await caches.open("mb-local-migration")).put(new URL("legacy-reminders",SCOPE_URL), local).catch(()=>{ migrated=false; });
    }
  }
  if (best) await current.put(DIGEST_URL,Response.json(best)).catch(()=>{migrated=false;});
  if (migrated) await Promise.all(previous.map(key=>caches.delete(key)));
  await self.clients.claim();
}

self.addEventListener("activate", e => {
  e.waitUntil(activateCache());
});

self.addEventListener("message", event => {
  if (event.data !== "morning-brief-edition-check" || !event.ports[0]) return;
  event.waitUntil(caches.open(CACHE).then(cache => cache.match(EDITION_URL)).then(edition => {
    if (edition) event.ports[0].postMessage("morning-brief-edition-ready");
  }));
});

// Morning push notification (sent by the daily GitHub Action)
self.addEventListener("push", e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { /* plain-text payload */ d = { body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification("Morning Brief", {
    body: "Your daily brief is ready.", icon:"icons/sunrise-192.png", badge:"icons/sunrise-192.png",
    tag:"morning-brief-daily", data:{edition:d?.edition}
  }));
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  e.waitUntil((async()=>{
    const windows = await clients.matchAll({type:"window",includeUncontrolled:true});
    const target = windows.find(c=>{
      const u = new URL(c.url);
      return u.origin===SCOPE_URL.origin && [SCOPE_URL.pathname,INDEX_PATH,EDITION_URL.pathname].includes(u.pathname);
    });
    if (!target) {
      const destination=new URL("./#today",SCOPE_URL);
      const edition=e.notification.data?.edition;
      if(Number.isFinite(Date.parse(edition)))destination.searchParams.set("edition",edition);
      return clients.openWindow(destination.href);
    }
    await target.focus();
    target.postMessage({type:"brief-ready",edition:e.notification.data?.edition});
  })());
});

// Serialise only the read/compare/write step. A slow fetch never holds the lock.
let writeQueue = Promise.resolve();
let winner;
async function latestDigest(request) {
  let candidate;
  try {
    const response = await fetch(request,{signal:AbortSignal.timeout(5500)});
    if (response.ok) candidate = await response.json();
  } catch {}
  const result = writeQueue.then(async()=>{
    const cache = await caches.open(CACHE).catch(()=>null);
    let disk = await readSaved(cache);
    if (!disk) {
      const old = await caches.keys().catch(()=>[]);
      for (const key of old.filter(k=>/^morning-brief-v\d+$/.test(k) && k!==CACHE)) {
        disk = MorningBriefEdition.newer(disk,await readSaved(await caches.open(key)));
      }
    }
    const best = MorningBriefEdition.newer(MorningBriefEdition.newer(winner,disk),candidate);
    if (!best) return Response.error();
    winner = best;
    if (cache && disk?.generatedAt!==best.generatedAt) await cache.put(DIGEST_URL,Response.json(best)).catch(()=>{});
    const stale = best.generatedAt!==candidate?.generatedAt || !isDigest(candidate);
    return Response.json(best,{headers:stale?{"X-Morning-Cache":"saved"}:{}});
  });
  writeQueue = result.catch(()=>{});
  return result;
}

self.addEventListener("fetch", event => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== DIGEST_URL.origin) return;

  if (request.mode === "navigate" && [SCOPE_URL.pathname, INDEX_PATH].includes(url.pathname)) {
    event.respondWith(caches.open(CACHE).then(async cache => (await cache.match(EDITION_URL)) || fetch(request)));
  } else if (url.pathname === DIGEST_URL.pathname) {
    event.respondWith(latestDigest(request));
  } else if (shellPaths.has(url.pathname)) {
    // Keep one version's HTML and assets together until the next worker installs them.
    event.respondWith(caches.open(CACHE).then(async cache =>
      (await cache.match(request, { ignoreSearch: true })) || fetch(request)
    ));
  } else if (puzzlePaths.has(url.pathname)) {
    // Puzzle banks can grow without a shell update. Refresh them in the background.
    const fresh = fetch(request,{signal:AbortSignal.timeout(6000)}).then(async response => {
      if (!response.ok || !MBBanks.valid(url.pathname,await response.clone().json())) throw new Error("Puzzle bank unavailable");
      const copy = response.clone();
      await caches.open(CACHE).then(cache => cache.put(request, copy)).catch(() => {});
      return response;
    }).catch(() => Response.error());
    event.waitUntil(fresh);
    event.respondWith(caches.open(CACHE).then(async cache => (await cache.match(request)) || fresh));
  }
});
