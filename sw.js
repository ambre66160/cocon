// Hors connexion : le réseau d'abord (pour recevoir les mises à jour), le cache en secours.
const CACHE = 'planner-v18';
const FICHIERS = ['./', 'index.html', 'css/app.css', 'css/base.css', 'css/tokens.css', 'css/scenes.css', 'css/piece.css', 'css/mini.css', 'css/pomodoro.css', 'css/calendrier.css', 'js/store.js', 'js/ui.js', 'js/chambre-plan.js', 'js/piece.js', 'media/chambre.webp', 'media/chambre-soir.webp', 'media/chambre-nuit.webp', 'media/couette-nuit.webp', 'media/profondeur.webp', 'media/lune.webp', 'media/verre-vide.webp', 'media/verre-plein.webp', 'media/verre-surface.webp', 'media/livre-dos.webp', 'media/livre-couverture.webp', 'media/plante.webp', 'media/bois.webp', 'js/scenes.js', 'js/mini-modele.js', 'js/mini.js', 'js/jauges.js', 'js/decors.js', 'js/sons.js', 'js/pomodoro.js', 'js/calendrier.js', 'js/views.js', 'js/main.js', 'js/images.js', 'js/synchro.js', 'js/config.js', 'js/vendor/supabase.js', 'icon.svg', 'manifest.webmanifest'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FICHIERS)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(k => /^(jardin-de-vie|cocon|planner)/.test(k) && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (u.origin !== location.origin && !u.hostname.endsWith('.gstatic.com') && u.hostname !== 'fonts.googleapis.com') return; // jamais les données du compte
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok || r.type === 'opaque') { const copie = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copie))); }
    return r;
  }).catch(async () => (await caches.match(e.request)) || Response.error()));
});
