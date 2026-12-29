// Garde une copie de l'appli et des données (chiffrées) pour les consulter hors connexion.
// Le réseau passe toujours en premier : une nouvelle version s'affiche dès l'ouverture suivante.
const COPIE = "entrainements-2";
const chercher = async (adresse) => {
  const url = adresse.split("#")[0], copie = await caches.open(COPIE);
  try {
    const r = await fetch(url, { cache: "no-cache", credentials: "omit" });
    if (r.ok) await copie.put(url, r.clone());
    return r;
  } catch (x) {
    const garde = await copie.match(url);
    if (garde) return garde;
    throw x;
  }
};
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((l) => Promise.all(l.filter((n) => n !== COPIE).map((n) => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => { if (e.request.method === "GET") e.respondWith(chercher(e.request.url)); });
self.addEventListener("message", (e) => e.waitUntil(caches.open(COPIE).then((c) => Promise.all(e.data.map(async (u) => { if (!(await c.match(u))) await chercher(u).catch(() => {}); })))));
