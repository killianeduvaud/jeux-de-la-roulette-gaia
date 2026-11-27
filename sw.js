/* ==========================================================================
   MODE HORS LIGNE (version GitHub de la caisse Gaïa)
   --------------------------------------------------------------------------
   Ce petit programme garde une copie de la caisse dans la mémoire de l'iPad.
   - Avec internet : il prend toujours la dernière version, et met la copie à jour.
   - Sans internet : il ouvre la copie gardée. La caisse marche en mode avion.
   Il n'est utilisé que sur la version publiée sur GitHub (pas sur le Mac).
   ========================================================================== */
const CACHE = "gaia-caisse-v1";   // changer ce nom force une copie neuve
const FICHIERS = [
  "./", "index.html", "manifest.webmanifest",
  "css/style.css", "js/lots.js", "js/caisse.js", "js/roulette.js",
  "assets/xlsx.full.min.js",
  "assets/fonts/Ackbar.ttf", "assets/fonts/Dustismo.ttf", "assets/fonts/Caveat-Bold.ttf",
  "assets/img/logo-gaia.svg", "assets/img/logo-gaia-orange.svg", "assets/img/deesse-orange.svg",
  "assets/img/deesse-blanche.svg", "assets/img/texture-peche.jpg",
  "assets/img/icone-app.png", "assets/img/icone-app-512.png"
];

// Installation : on copie tous les fichiers de la caisse
self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FICHIERS)).then(() => self.skipWaiting()));
});

// Activation : on efface les anciennes copies
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(noms => Promise.all(noms.filter(n => n !== CACHE).map(n => caches.delete(n))))
    .then(() => self.clients.claim()));
});

// Chaque fichier demandé : internet d'abord, la copie si internet ne répond pas
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    fetch(req)
      .then(rep => {
        if (rep.ok) { const copie = rep.clone(); caches.open(CACHE).then(c => c.put(req, copie)); }
        return rep;
      })
      .catch(() => caches.match(req, { ignoreSearch: true })
        .then(r => r || (req.mode === "navigate" ? caches.match("index.html") : undefined)))
  );
});
