// Service worker du Cockpit : l'app s'ouvre même sans réseau (pages et fichiers gardés). Pas de notifications push dans le kit.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));

// L'app reste utilisable hors ligne : les pages et fichiers du Cockpit (index, .js, .css, police, icônes) sont gardés dès
// l'installation ; sans réseau, la dernière version gardée s'affiche. Les données (data.json…) ne passent pas ici : la page garde
// elle-même leur dernière version (Cache Storage « ck-donnees-v1 »).
// « Copie d'abord » : la copie gardée est donnée TOUT DE SUITE (avant : le réseau d'abord, jusqu'à 2,5 s d'attente à chaque ouverture).
// Derrière, verifierCoquille() redemande chaque fichier gardé (requête conditionnelle : presque rien ne transite s'il n'a pas
// changé) ; si une page, un script ou un style a changé, la copie est mise à jour d'un bloc et les pages ouvertes reçoivent
// « nouvelle-version » : la page se recharge seule si elle vient de s'ouvrir et que rien n'a été touché, sinon la pastille
// « Nouvelle version · Recharger » (index.html).
const COQUILLE = "ck-coquille-kit-v3";  // v3 : copie d'abord
const A_GARDER = ["./", "index.html", "claude.js", "fenetres.js", "serveur.js", "jetons.js", "liens.js", "recherche.js",
  "sombre.css", "polices/outfit.css", "polices/outfit-latin.woff2", "polices/outfit-latin-ext.woff2", "manifest.json",
  "favicon.svg", "icone-192.png", "icone-180.png"];
self.addEventListener("install", e => e.waitUntil((async () => {
  const c = await caches.open(COQUILLE);
  await Promise.all(A_GARDER.map(f => fetch(f, {cache: "no-cache"}).then(r => r.ok ? c.put(f === "./" || f === "index.html" ? "/" : new URL(f, self.registration.scope).pathname, r) : null).catch(() => null)));
})()));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(k => k.startsWith("ck-coquille-") && k !== COQUILLE).map(k => caches.delete(k))))));
// Vérification derrière : une seule pour toute une ouverture (une vingtaine de fichiers demandés), au plus une toutes les 10 s.
let VERIFIEE = 0;
const signature = r => r ? (r.headers.get("etag") || r.headers.get("last-modified") || "") : "";
async function verifierCoquille(){
  if(Date.now() - VERIFIEE < 10000) return;
  VERIFIEE = Date.now();
  const c = await caches.open(COQUILLE), neufs = [];
  await Promise.all((await c.keys()).map(async req => {
    try {
      const [rep, garde] = await Promise.all([fetch(req.url, {cache: "no-cache"}), c.match(req)]);
      const apres = signature(rep);
      if(rep.ok && apres && apres !== signature(garde)) neufs.push({req, rep, coquille: /(\/|\.js|\.css)$/.test(new URL(req.url).pathname)});
    } catch (err) {}
  }));
  if(!neufs.length) return;
  await Promise.all(neufs.map(n => c.put(n.req, n.rep)));
  if(!neufs.some(n => n.coquille)) return;  // seulement une icône ou la police : rien à recharger
  for(const f of await self.clients.matchAll({type: "window", includeUncontrolled: true})) f.postMessage({ck: "nouvelle-version"});
}
self.addEventListener("fetch", e => {
  const r = e.request, u = new URL(r.url);
  if(r.method !== "GET" || u.origin !== self.location.origin) return;
  const page = r.mode === "navigate" && (u.pathname === "/" || u.pathname === "/index.html");
  const fichier = /^\/(polices\/)?[\w.-]+\.(js|css|svg|png|ico|woff2)$/.test(u.pathname) || u.pathname === "/manifest.json";
  if(!page && !fichier) return;
  const cle = page ? "/" : u.pathname;
  const garde = caches.open(COQUILLE).then(c => c.match(cle, {ignoreSearch: true})).catch(() => null);
  // fichier jamais vu : le réseau (et on le garde) ; sinon la copie tout de suite, et la vérification derrière
  e.respondWith(garde.then(g => g || fetch(r).then(async rep => {
    if(rep.ok){ const c = await caches.open(COQUILLE); await c.put(cle, rep.clone()); }
    return rep;
  })));
  e.waitUntil(garde.then(g => g ? verifierCoquille() : null).catch(() => null));
});
