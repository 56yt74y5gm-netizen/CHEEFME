/* CHEEFME - service worker : fonctionnement hors ligne.
   Stratégie "réseau d'abord" : avec internet on récupère toujours la dernière
   version (appli + recettes) ; sans internet on sert la copie en cache. */
const CACHE = "cheefme-202612062237";
const FICHIERS = ["./", "./index.html", "./manifest.webmanifest", "./recettes.json",
  "./icons/icon-192.png", "./icons/icon-512.png", "./icons/apple-touch-icon.png",
  "./fonts/baloo2.woff2", "./fonts/nunito.woff2", "./recettes-perso.js", "./aliments.json"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.allSettled(FICHIERS.map(f => c.add(f)))));
  self.skipWaiting();
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(cles => Promise.all(cles.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cle = req.mode === "navigate" ? "./index.html" : req.url.split("?")[0];
    try {
      const rep = await Promise.race([fetch(req), new Promise((_, rej) => setTimeout(() => rej("lent"), 5000))]);
      if (rep.ok) cache.put(cle, rep.clone());
      return rep;
    } catch (err) {
      return (await cache.match(cle)) || (await cache.match(req, { ignoreSearch: true })) || (await cache.match("./index.html")) || Response.error();
    }
  })());
});
