// Couvertures de livres et images du mood board : gardées dans IndexedDB (beaucoup plus de place que localStorage).
// Dans les données, un livre ou une inspiration ne porte qu'une référence « img:xxx ».
const porteurs = e => [...e.livres.map(x => [x, 'couverture']), ...e.inspirations.map(x => [x, 'image'])]; // tout ce qui peut avoir une image
const refsImages = e => porteurs(e).map(([x, c]) => x[c]).filter(Boolean);
const images = (() => {
  const cache = new Map(); let base = null;
  const fin = r => new Promise((ok, non) => { r.onsuccess = () => ok(r.result); r.onerror = () => non(r.error); });
  const ecrire = f => new Promise((ok, non) => { const t = base.transaction('images', 'readwrite'); f(t.objectStore('images')); t.oncomplete = ok; t.onerror = t.onabort = () => non(t.error); });
  const api = {
    async ouvrir() {
      try { const r = indexedDB.open('cocon', 1); r.onupgradeneeded = () => r.result.createObjectStore('images'); base = await fin(r); await api.relire(); }
      catch { base = null; } // navigation privée : l'image reste alors dans les données
    },
    async relire() {
      if (!base) return;
      const s = base.transaction('images').objectStore('images'), [cles, valeurs] = await Promise.all([fin(s.getAllKeys()), fin(s.getAll())]);
      cles.forEach((c, i) => cache.set(c, valeurs[i]));
    },
    lire: c => c?.startsWith('img:') ? cache.get(c) ?? '' : c || '',
    async garder(data, ref) { // rend la référence, ou l'image elle-même si le navigateur refuse
      const r = ref || 'img:' + uid();
      try { if (!base) throw 0; await ecrire(s => s.put(data, r)); } catch { if (!ref) return data; }
      cache.set(r, data); return r;
    },
    // Remplace dans `e` les images entières par des références
    async ranger(e) {
      let change = false;
      for (const [x, c] of porteurs(e)) if (x[c].startsWith('data:')) { const d = x[c], r = await api.garder(d); if (r !== d && x[c] === d) { x[c] = r; change = true; } }
      return change;
    },
    async menage(utiles) { const morts = [...cache.keys()].filter(c => !utiles.has(c)); if (!base || !morts.length) return; try { await ecrire(s => morts.forEach(c => s.delete(c))); morts.forEach(c => cache.delete(c)); } catch { /* prochaine fois */ } },
  };
  return api;
})();
