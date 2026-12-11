// Service worker du Cockpit : l'app s'ouvre même sans réseau (pages et fichiers gardés). Pas de notifications push dans le kit.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));

// 28/10 : l'app reste utilisable hors ligne. Les pages et fichiers du Cockpit (index, .js, .css, police, icônes) sont pris
// sur le réseau d'abord, et gardés ; sans réseau, la dernière version gardée s'affiche. Les données (data.json…)
// ne passent pas ici : la page garde elle-même leur dernière version (Cache Storage « ck-donnees-v1 »).
// Lot 1 (P4, 28/10 soir) : (1) tout est gardé dès l'installation (avant : seulement à la 2e visite) ; (2) le réseau a 2,5 s
// pour répondre : au-delà (une barre de réseau), la version gardée s'affiche tout de suite et la nouvelle se range en douce.
const COQUILLE = "ck-coquille-kit-v2";  // v2 : fenêtres, liens, recherche
const A_GARDER = ["./", "index.html", "claude.js", "fenetres.js", "serveur.js", "jetons.js", "liens.js", "recherche.js",
  "sombre.css", "polices/outfit.css", "polices/outfit-latin.woff2", "polices/outfit-latin-ext.woff2", "manifest.json",
  "favicon.svg", "icone-192.png", "icone-180.png"];
self.addEventListener("install", e => e.waitUntil((async () => {
  const c = await caches.open(COQUILLE);
  await Promise.all(A_GARDER.map(f => fetch(f, {cache: "no-cache"}).then(r => r.ok ? c.put(f === "./" || f === "index.html" ? "/" : new URL(f, self.registration.scope).pathname, r) : null).catch(() => null)));
})()));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(k => k.startsWith("ck-coquille-") && k !== COQUILLE).map(k => caches.delete(k))))));
self.addEventListener("fetch", e => {
  const r = e.request, u = new URL(r.url);
  if(r.method !== "GET" || u.origin !== self.location.origin) return;
  const page = r.mode === "navigate" && (u.pathname === "/" || u.pathname === "/index.html");
  const fichier = /^\/(polices\/)?[\w.-]+\.(js|css|svg|png|ico|woff2)$/.test(u.pathname) || u.pathname === "/manifest.json";
  if(!page && !fichier) return;
  const cle = page ? "/" : u.pathname;
  const reseau = fetch(r).then(async rep => { if(rep.ok){ const c = await caches.open(COQUILLE); await c.put(cle, rep.clone()); } return rep; });
  e.waitUntil(reseau.catch(() => null));
  e.respondWith((async () => {
    const garde = await caches.match(cle, {ignoreSearch: true});
    if(!garde) return reseau;
    const delai = new Promise(ok => setTimeout(() => ok(null), 2500));
    try { return (await Promise.race([reseau, delai])) || garde; } catch (err) { return garde; }
  })());
});
