/* MOBILABs: service worker. Guarda la app en el equipo para que abra sin internet y se pueda instalar.
   Las cuentas y diseños guardados (/api) nunca se guardan aquí: siempre van a internet. */
const BUILD = '__BUILD__'; // lo reemplaza el build
const CACHE = `mobilabs-${BUILD}`;
const PRECACHE = /*__PRECACHE__*/[];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    // si algún archivo falla, la instalación igual sigue (se guardará la próxima vez que se pida)
    await Promise.all(['./', ...PRECACHE].map(async (u) => { try { await c.add(new Request(u, { cache: 'reload' })); } catch { /* sin red */ } }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('mobilabs-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

const timeout = (ms) => new Promise((_, rej) => setTimeout(() => rej(new Error('lento')), ms));

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // tiendas, correo, etc.: directo a internet
  if (url.pathname.includes('/api/')) return; // cuentas y diseños: siempre en línea
  if (req.mode === 'navigate') {
    // la página: primero internet (así se ve siempre la versión nueva); sin internet, la guardada
    e.respondWith((async () => {
      const c = await caches.open(CACHE);
      try {
        const res = await Promise.race([fetch(req), timeout(4000)]);
        if (res.ok) c.put('./', res.clone());
        return res;
      } catch {
        return (await c.match('./', { ignoreSearch: true })) || (await c.match(req, { ignoreSearch: true })) || Response.error();
      }
    })());
    return;
  }
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const hit = await c.match(req);
    const hashed = /\/assets\//.test(url.pathname); // archivos con huella en el nombre: no cambian nunca
    if (hit && hashed) return hit;
    const net = fetch(req).then((res) => { if (res.ok) c.put(req, res.clone()); return res; });
    if (hit) { net.catch(() => {}); return hit; } // se usa lo guardado y se actualiza de fondo
    try { return await net; } catch { return Response.error(); }
  })());
});
