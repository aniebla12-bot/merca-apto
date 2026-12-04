/* Service worker: permite instalar la web como app y usarla sin conexión.
   - Ficheros propios (página, catálogo, iconos): primero la red (para tener siempre la última versión)
     y, si no hay conexión o tarda más de 4 s, la copia guardada.
   - Lector de códigos de barras de jsDelivr: se guarda la primera vez que se usa (la versión no cambia).
   - Open Food Facts y las fotos de los productos: siempre de la red (sin conexión no se ven las fotos). */
const CACHE = "apto-6846870595", CDN = "apto-cdn-v1";
const SHELL = ["./", "index.html", "ingredients.js", "off.js", "data/catalogo.js", "manifest.webmanifest",
  "icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-512.png", "icons/apple-touch-icon.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE && k !== CDN).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

async function networkFirst(req) {
  const cache = await caches.open(CACHE);
  const net = fetch(req).then(res => {
    if (res.ok) cache.put(req, res.clone());
    return res;
  });
  net.catch(() => {});
  const timeout = new Promise(r => setTimeout(r, 4000));
  try {
    const res = await Promise.race([net, timeout]);
    if (res) return res;
  } catch (e) { /* sin conexión */ }
  const cached = await cache.match(req, { ignoreSearch: true });
  if (cached) return cached;
  return net;   // si no hay copia, esperar a la red aunque tarde
}

async function cacheFirst(req) {
  const cache = await caches.open(CDN);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) cache.put(req, res.clone());
  return res;
}

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin) {
    // Las navegaciones (abrir la app, con o sin #q=…) usan la página guardada
    e.respondWith(req.mode === "navigate" ? networkFirst(new Request("./")) : networkFirst(req));
  } else if (url.hostname.endsWith("jsdelivr.net")) {
    e.respondWith(cacheFirst(req));
  }
});
