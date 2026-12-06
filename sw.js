// Service worker : garde toute l'appli sur le téléphone pour qu'elle marche sans réseau.
// Stratégie « réseau d'abord » avec délai court : en ligne, on a toujours la dernière version ;
// hors ligne (métro, avion), la copie enregistrée prend le relais.
// Après avoir ajouté ou renommé un fichier, l'ajouter à FICHIERS et changer VERSION.
const VERSION = "verbe-2026-12-06b";
const FICHIERS = [
  "./", "index.html", "manifest.webmanifest",
  "css/style.css",
  "js/app.js", "js/chemin.js", "js/donnees.js", "js/lecon.js", "js/stockage.js",
  "data/parcours.json", "data/rhetorique.json", "data/registre.json", "data/quotidien.json",
  "data/negociation.json", "data/mots-du-jour.json", "data/biais.json",
  "fonts/fredoka.woff2", "fonts/nunito.woff2",
  "icons/icon-180.png", "icons/icon-192.png", "icons/icon-512.png",
];
const DELAI_RESEAU_MS = 2500;

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(VERSION)
      .then((c) => c.addAll(FICHIERS.map((f) => new Request(f, { cache: "reload" }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((cles) => Promise.all(cles.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(reseauDabord(req));
});

async function reseauDabord(req) {
  const cache = await caches.open(VERSION);
  const reseau = fetch(req).then((rep) => {
    if (rep.ok) cache.put(req, rep.clone());
    return rep;
  });
  reseau.catch(() => {}); // évite une erreur non gérée si la copie a déjà été servie
  const delai = new Promise((resoudre) => setTimeout(resoudre, DELAI_RESEAU_MS));
  try {
    // Réseau lent (métro) : au bout du délai, on sert la copie si elle existe.
    const gagnant = await Promise.race([reseau, delai.then(() => cache.match(req, { ignoreSearch: true }))]);
    if (gagnant) return gagnant;
    return await reseau;
  } catch {
    const copie = await cache.match(req, { ignoreSearch: true });
    if (copie) return copie;
    if (req.mode === "navigate") return cache.match("index.html");
    throw new Error("Hors ligne et fichier non enregistré");
  }
}
