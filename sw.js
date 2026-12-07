// sw.js
// The local fallback version name — only used when offline and no prior cache exists.
// When online, the authoritative version is always fetched from version.json.
const FALLBACK_CACHE_NAME = 'rigveda-वरुण';

// Precache only the default Devanagari dataset. Alternate scripts are fetched
// on demand by app.js; the fetch handler below caches them after first use.
const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './404.html',
  './manifest.json',
  './style.css',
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

// ─── ACTIVATE ────────────────────────────────────────────────────────────────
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
async function refreshVersionCache(targetVersion) {
  const cacheNamesBeforeUpdate = await caches.keys();
  const previousVersion = cacheNamesBeforeUpdate.find((name) =>
    name.startsWith('rigveda-') && name !== targetVersion
  );

  try {
    const newCache = await caches.open(targetVersion);
    const requiredRequests = ASSETS_TO_CACHE.map((asset) =>
      new Request(new URL(asset, self.registration.scope).href)
    );
    const alreadyComplete = await Promise.all(
      requiredRequests.map((request) => newCache.match(request))
    ).then((matches) => matches.every(Boolean));

    if (!alreadyComplete) {
      await newCache.addAll(requiredRequests);
    }
    console.log('[SW] New version fully cached:', targetVersion);

    const cacheNames = await caches.keys();
    await Promise.all(
      cacheNames.map((name) => {
        if (name.startsWith('rigveda-') && name !== targetVersion) {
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
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const requestURL = new URL(event.request.url);
  if (requestURL.origin !== self.location.origin) return;
  if (requestURL.pathname.includes('/visitorcount/')) return;

  event.respondWith(
    (async () => {
      const targetVersion = await fetchRemoteVersion();
      const cache = await caches.open(targetVersion);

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
let cachedVersion = null;

async function fetchRemoteVersion() {
  if (cachedVersion) return cachedVersion;

  try {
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

  const existingCaches = await caches.keys();
  const appCaches = existingCaches.filter((name) => name.startsWith('rigveda-'));
  if (appCaches.length > 0) {
    cachedVersion = appCaches[0];
    return cachedVersion;
  }

  cachedVersion = FALLBACK_CACHE_NAME;
  return cachedVersion;
}