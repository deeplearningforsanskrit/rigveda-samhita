// sw.js
// The local fallback version name — only used when offline and no prior cache exists.
// When online, the authoritative version is always fetched from version.json.
const FALLBACK_CACHE_NAME = 'rigveda-शुक-1';

// Precache only the default Devanagari dataset. Alternate scripts are fetched
// on demand by app.js; the fetch handler below caches them after first use.
const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './404.html',
  './manifest.json',
  './style.css',
  './first-tour.css',
  './first-tour.js',
  './rigveda.json',
  './app.js',
  './search-worker.js',
  './version.json',
  './suktas.json',
  './fonts/TiroDevanagariSanskrit-devanagari.woff2',
  './fonts/TiroDevanagariSanskrit-latin-ext.woff2',
  './fonts/TiroDevanagariSanskrit-latin.woff2',
  './fonts/TiroKannada-kannada.woff2',
  './fonts/TiroKannada-latin-ext.woff2',
  './fonts/TiroKannada-latin.woff2',
  './fonts/TiroTelugu-latin-ext.woff2',
  './fonts/TiroTelugu-latin.woff2',
  './fonts/TiroTelugu-telugu.woff2',
  './fonts/fonts.css',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

// ─── INSTALL ────────────────────────────────────────────────────────────────
// Minimal install: just activate as fast as possible.
// Actual caching happens in activate after we know the correct version name.
self.addEventListener('install', (event) => {
  self.skipWaiting();
});

// ─── ACTIVATE ───────────────────────────────────────────────────────────────
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const targetVersion = await fetchRemoteVersion();
      console.log('[SW] Target cache version:', targetVersion);
      await refreshVersionCache(targetVersion);
      // Take control even if an update failed; refreshVersionCache keeps the
      // previous cache selected when the new assets could not be downloaded.
      await self.clients.claim();
    })()
  );
});

// Build the new cache completely before removing any previous version.
// If downloading any required asset fails, keep the previous cache available.
async function refreshVersionCache(targetVersion) {
  const cacheNamesBeforeUpdate = await caches.keys();
  const previousVersion = cacheNamesBeforeUpdate.find((name) =>
    name.startsWith('rigveda-') && name !== AUDIO_CACHE_NAME && name !== targetVersion
  );

  try {
    const newCache = await caches.open(targetVersion);
    const requiredRequests = ASSETS_TO_CACHE.map((asset) =>
      new Request(new URL(asset, self.registration.scope).href)
    );
    const alreadyComplete = await Promise.all(
      requiredRequests.map((request) => newCache.match(request))
    ).then((matches) => matches.every(Boolean));

    // Avoid downloading the full dataset again when this version is already complete.
    if (!alreadyComplete) {
      await newCache.addAll(requiredRequests);
    }
    console.log('[SW] New version fully cached:', targetVersion);

    // Only reclaim storage after every required asset has been cached.
    const cacheNames = await caches.keys();
    await Promise.all(
      cacheNames.map((name) => {
        if (name.startsWith('rigveda-') && name !== AUDIO_CACHE_NAME && name !== targetVersion) {
          console.log('[SW] Deleting stale cache:', name);
          return caches.delete(name);
        }
      })
    );
    cachedVersion = targetVersion;
    return true;
  } catch (err) {
    console.warn('[SW] Update cache failed; retaining previous cache:', err);
    if (previousVersion) {
      cachedVersion = previousVersion;
    }
    return false;
  }
}

// ─── FETCH ───────────────────────────────────────────────────────────────────
const AUDIO_CACHE_NAME = 'rigveda-audio-v1';
const AUDIO_BUCKET_ORIGIN = 'https://pub-140c76b322564ab590b25a26eb22ca6d.r2.dev';

self.addEventListener('fetch', (event) => {
  // Audio lives on the public Cloudflare R2 host. Cache it separately from
  // versioned app assets so app updates never erase a user's downloaded audio.
  if (event.request.method === 'GET') {
    const audioURL = new URL(event.request.url);
    if (audioURL.origin === AUDIO_BUCKET_ORIGIN &&
        audioURL.pathname.startsWith('/jsdvv_recordings/audio/')) {
      event.respondWith((async () => {
        const audioCache = await caches.open(AUDIO_CACHE_NAME);
        const cachedAudio = await audioCache.match(event.request, { ignoreVary: true });
        if (cachedAudio) return cachedAudio;
        const networkResponse = await fetch(event.request);
        // A media element may request only a byte range (206 Partial Content).
        // Never store that fragment as if it were the complete recording;
        // full recordings are populated by the page's explicit prefetch.
        const isRangeRequest = event.request.headers.has('range');
        if (!isRangeRequest && (networkResponse.ok || networkResponse.type === 'opaque')) {
          await audioCache.put(event.request, networkResponse.clone());
        }
        return networkResponse;
      })());
      return;
    }
  }

  // Only handle same-origin GET requests. Keep the unlisted analytics dashboard
  // out of the app's offline cache so its private-use page is always fetched fresh.
  if (event.request.method !== 'GET') return;
  const requestURL = new URL(event.request.url);
  if (requestURL.origin !== self.location.origin) return;
  if (requestURL.pathname.includes('/visitorcount/')) return;

  event.respondWith(
    (async () => {
      const targetVersion = await fetchRemoteVersion();
      const cache = await caches.open(targetVersion);

      // version.json: always network-first so we always have the latest signal
      if (event.request.url.includes('version.json')) {
        try {
          const networkResponse = await fetch(event.request);
          if (networkResponse.ok) {
            await cache.put(event.request, networkResponse.clone());
          }
          return networkResponse;
        } catch {
          return (await cache.match(event.request)) || Response.error();
        }
      }

      // Data files must be revalidated against the network so a manual cache
      // clear (or a fresh load) always gets the latest published JSON.
      const isDataFile = /(?:^|\/)(?:rigveda(?:_kannada|_telugu)?\.json|suktas\.json)$/.test(requestURL.pathname);
      if (isDataFile) {
        try {
          const networkResponse = await fetch(event.request, { cache: "no-store" });
          if (networkResponse.ok) await cache.put(event.request, networkResponse.clone());
          return networkResponse;
        } catch {
          return (await cache.match(event.request)) || Response.error();
        }
      }

      // All other assets: cache-first, fall back to network
      const cached = await cache.match(event.request);
      if (cached) return cached;

      try {
        const networkResponse = await fetch(event.request);
        if (networkResponse.ok) {
          await cache.put(event.request, networkResponse.clone());
        }
        return networkResponse;
      } catch {
        return Response.error();
      }
    })()
  );
});

// ─── MESSAGE: manual update trigger from the page ────────────────────────────
// The page can post { type: 'CHECK_UPDATE' } to force an immediate re-check.
self.addEventListener('message', (event) => {
  if (event.data?.type === 'CLEAR_DATA_CACHE') {
    event.waitUntil((async () => {
      const dataFilePattern = /(?:^|\/)(?:rigveda(?:_kannada|_telugu)?\.json|suktas\.json)$/;
      for (const cacheName of await caches.keys()) {
        const cache = await caches.open(cacheName);
        for (const request of await cache.keys()) {
          if (dataFilePattern.test(new URL(request.url).pathname)) {
            await cache.delete(request);
          }
        }
      }
      event.source?.postMessage({ type: 'DATA_CACHE_CLEARED' });
    })());
    console.log('[SW] Rigveda and Suktani data caches cleared');
  } else if (event.data?.type === 'CHECK_UPDATE') {
    event.waitUntil((async () => {
      // Re-read the published version, then use the same safe cache-and-cleanup
      // sequence as activation. Do not delete old data until the new cache is ready.
      cachedVersion = null;
      const targetVersion = await fetchRemoteVersion();
      const updated = await refreshVersionCache(targetVersion);
      event.source?.postMessage({
        type: updated ? 'UPDATE_CHECK_COMPLETE' : 'UPDATE_CHECK_FAILED'
      });
    })());
    console.log('[SW] Manual update check triggered');
  }
});

// ─── VERSION CACHE (in-memory, per SW lifetime) ──────────────────────────────
// We cache the fetched version in memory so we don't hammer the network on
// every single fetch event. It resets each time the SW restarts (page reload).
let cachedVersion = null;

async function fetchRemoteVersion() {
  if (cachedVersion) return cachedVersion;

  try {
    // cache: 'no-store' ensures we bypass the HTTP cache and hit the network
    const res = await fetch('./version.json', { cache: 'no-store' });
    if (res.ok) {
      const json = await res.json();
      if (json?.cache_version) {
        cachedVersion = json.cache_version;
        return cachedVersion;
      }
    }
  } catch {
    // Offline or fetch failed — fall back gracefully
  }

  // If we can't reach the network, try to find whichever cache we already have
  const existingCaches = await caches.keys();
  const appCaches = existingCaches.filter((name) => name.startsWith('rigveda-') && name !== AUDIO_CACHE_NAME);
  if (appCaches.length > 0) {
    cachedVersion = appCaches[0]; // use an existing Rigveda cache while offline
    return cachedVersion;
  }

  cachedVersion = FALLBACK_CACHE_NAME;
  return cachedVersion;
}