// Synchronisation avec Supabase. L'appareil garde toujours ses données et fonctionne sans réseau ;
// on compare l'état actuel à « base » (ce que le serveur connaissait au dernier échange) pour n'envoyer que les différences.
const COLONNES = { // t texte, n nombre, b oui/non, d date facultative, l liste de nombres
  profils: { nom: 't', theme: 't', sport: 'n', livres: 'n', eau: 'n', sommeil: 'n', budget: 'n', fige: 'b', perso: 't' },
  habitudes: { nom: 't', domaine: 't', moment: 't', jours: 'l', creee: 'd' },
  coches: { jour: 'd', habitude: 't' },
  taches: { titre: 't', date: 'd', important: 'b', faite: 'd' },
  objectifs: { titre: 't', domaine: 't', date: 'd', pourquoi: 't' },
  etapes: { objectif: 't', titre: 't', faite: 'b' },
  seances: { date: 'd', type: 't', minutes: 'n', note: 't' },
  livres: { titre: 't', auteur: 't', pages: 'n', page: 'n', statut: 't', note: 'n', avis: 't', fini: 'd', couverture: 't' },
  lectures: { livre: 't', date: 'd', pages: 'n' },
  jours: { jour: 'd', humeur: 'n', sommeil: 'n', eau: 'n', note: 't', merci: 't' },
  operations: { date: 'd', nom: 't', type: 't', categorie: 't', montant: 'n' },
  categories: { nom: 't', budget: 'n' },
  inspirations: { type: 't', texte: 't', image: 't', ratio: 'n', couleur: 't' },
  focus: { date: 'd', minutes: 'n' },
  rdvs: { titre: 't', date: 'd', debut: 't', duree: 'n', couleur: 't', lieu: 't', note: 't' },
};
const versType = { t: v => String(v ?? ''), n: v => +v || 0, b: v => !!v, d: v => v || null, l: v => (v || []).map(Number) };
const enLigne = (table, x) => { const r = { id: x.id }; for (const [c, t] of Object.entries(COLONNES[table])) r[c] = versType[t](x[c]); return r; };
const pareil = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ---- L'état de l'application vu comme des lignes de tables, et l'inverse
function aplatir(e) {
  const m = new Map(), poser = (table, x) => m.set(`${table}/${x.id}`, enLigne(table, x));
  poser('profils', { id: 'profil', ...e.profil });
  for (const t of ['habitudes', 'taches', 'objectifs', 'seances', 'lectures', 'categories', 'focus', 'rdvs']) for (const x of e[t]) poser(t, x);
  for (const l of e.livres) poser('livres', { ...l, couverture: l.couverture.startsWith('img:') ? l.couverture : '' });
  for (const x of e.inspirations) poser('inspirations', { ...x, image: x.image.startsWith('img:') ? x.image : '' });
  for (const o of e.objectifs) for (const x of o.etapes) poser('etapes', { ...x, objectif: o.id });
  for (const x of e.argent) poser('operations', x);
  for (const [jour, l] of Object.entries(e.coches)) for (const h of l) poser('coches', { id: `${jour}_${h}`, jour, habitude: h });
  for (const [jour, x] of Object.entries(e.jours)) poser('jours', { ...x, id: jour, jour });
  return m;
}
function recomposer(m) {
  const b = { pret: true, demo: false, profil: {}, habitudes: [], coches: {}, taches: [], objectifs: [], seances: [], livres: [], lectures: [], jours: {}, argent: [], categories: [], inspirations: [], focus: [], rdvs: [] }, etapes = {};
  for (const [cle, x] of m) {
    const t = cle.slice(0, cle.indexOf('/'));
    if (t === 'profils') b.profil = x; else if (t === 'coches') (b.coches[x.jour] ||= []).push(x.habitude);
    else if (t === 'jours') b.jours[x.jour] = x; else if (t === 'etapes') (etapes[x.objectif] ||= []).push(x);
    else if (t === 'operations') b.argent.push(x); else b[t].push({ ...x });
  }
  for (const o of b.objectifs) o.etapes = etapes[o.id] || [];
  for (const [liste, c] of [['livres', 'couverture'], ['inspirations', 'image']]) for (const l of b[liste]) if (!l[c]) { const ici = etat[liste].find(x => x.id === l.id)?.[c]; if (ici?.startsWith('data:')) l[c] = ici; }
  return nettoyer(b);
}

// ---- Réunit ce qui vient du serveur et ce qui a changé ici, champ par champ
function fusionner(etatIci, base, tables) {
  const ici = aplatir(etatIci), neufs = []; let change = false;
  const poser = (cle, x) => { if (ici.has(cle)) ici.set(cle, x); else neufs.push([cle, x]); change = true; };
  for (const t of Object.keys(COLONNES)) for (const brute of tables[t] || []) {
    const s = enLigne(t, brute), cle = `${t}/${s.id}`, b = base[cle], l = ici.get(cle);
    base[cle] = s;
    if (!l) { if (!b || !pareil(b, s)) poser(cle, s); continue; } // supprimé ici et inchangé là-bas : il le restera
    if (pareil(l, s)) continue;
    const m = { ...s };
    for (const c of Object.keys(COLONNES[t])) if (b ? !pareil(l[c], b[c]) : t !== 'profils' && l[c]) m[c] = l[c];
    if (!pareil(m, l)) poser(cle, m);
  }
  for (const { nom_table, id } of tables.suppressions || []) {
    const cle = `${nom_table}/${id}`, b = base[cle]; if (!b) continue;
    if (ici.has(cle) && pareil(ici.get(cle), b)) { ici.delete(cle); change = true; } // modifié ici entre-temps : on le garde
    delete base[cle];
  }
  neufs.sort((a, b) => a[0] < b[0] ? -1 : 1).forEach(([c, x]) => ici.set(c, x)); // les identifiants commencent par l'heure de création
  return { ici, change };
}

const synchro = (() => {
  const CLE_BASE = CLE + '-synchro', MARGE = 120000; // on relit deux minutes en arrière, au cas où deux envois se croisent
  let client = null, session = null, minuteur = 0, statut = 'attente', heure = null, detail = '', enCours = false, encore = false, aRendre = false, prevenu = false, rangee = false;
  let absentes = new Set(); // tables que la base n'a pas encore (schema.sql à relancer) : elles attendent, le reste passe
  const lireMemo = () => { try { return JSON.parse(localStorage.getItem(CLE_BASE)) || {}; } catch { return {}; } };
  const ecrireMemo = m => localStorage.setItem(CLE_BASE, JSON.stringify(m));
  const verifier = ({ data, error }) => { if (error) throw error; return data; };
  const chemin = ref => `${session.user.id}/${ref.slice(4)}`;
  // Session expirée et pas de réseau : on reste « connecté », elle sera renouvelée au retour du réseau
  const compte = () => { if (session) return session; try { return client && JSON.parse(localStorage.getItem('cocon-session')); } catch { return null; } };
  const seul = f => navigator.locks ? navigator.locks.request('cocon-synchro', f) : f(); // un seul onglet à la fois
  const horsLigne = e => !navigator.onLine || /fetch|network|load failed/i.test(e?.message || '');

  function dire_statut(s, d = '') {
    statut = s; detail = d; const z = $('#compte'); if (z) z.innerHTML = interieur();
    if (s === 'erreur' && !prevenu) { prevenu = true; dire('La synchronisation a échoué. Le détail est dans les réglages.'); }
    if (s === 'ok') prevenu = false;
  }
  // Ne pas redessiner la page sous les doigts de quelqu'un qui écrit
  const ecrit = () => { const a = document.activeElement; return a?.matches('textarea, input:not([type=range], [type=checkbox], [type=radio])') && (a.closest('#page') || zoneOuverte && boite().contains(a)); };
  function afficher() { if (ecrit()) { aRendre = true; return; } aRendre = false; appliquerTheme(); rendre(); }
  document.addEventListener('focusout', () => setTimeout(() => { if (aRendre) afficher(); }, 150));

  function choisir() {
    return new Promise(ok => {
      const d = ouvrir(`${tete('Ton compte contient déjà des données')}<p>Il y en a aussi sur cet appareil. Que veux-tu garder ?</p><footer class="boite-pied"><button type="button" class="btn" data-r="reunir">Réunir les deux</button><button type="button" class="btn principal" data-r="compte">Celles du compte</button></footer>`);
      let r = null; d.addEventListener('close', () => ok(r), { once: true });
      for (const b of $$('[data-r]', d)) b.onclick = () => { r = b.dataset.r; fermer(); };
    });
  }

  async function echange() {
    if (!session || etat.demo) return;
    if (!derniereErreur && localStorage.getItem(CLE) !== JSON.stringify(etat)) charger(); // un autre onglet a pu écrire
    let memo = lireMemo(); const premier = memo.compte !== session.user.id || !memo.base;
    if (premier) memo = { compte: session.user.id, base: {}, depuis: null, tables: Object.keys(COLONNES).length };
    else if (memo.tables !== Object.keys(COLONNES).length) { memo.depuis = null; memo.tables = Object.keys(COLONNES).length; ecrireMemo(memo); } // nouvelle table : on relit tout une fois
    const rep = verifier(await client.rpc('changements', { depuis: memo.depuis }));
    if (etat.demo) return;
    absentes = new Set(Object.keys(COLONNES).filter(t => !rep.tables[t]));
    if (premier) {
      const distant = new Set(Object.keys(COLONNES).filter(t => t !== 'profils').flatMap(t => (rep.tables[t] || []).map(x => `${t}/${x.id}`)));
      const local = [...aplatir(etat).keys()].filter(c => !c.startsWith('profils/'));
      if (distant.size && local.some(c => !distant.has(c))) {
        const r = await choisir(); if (!r) { await quitter(); return; }
        if (r === 'compte') etat = vide();
      }
    } else { // une remise à zéro a pu avoir lieu pendant l'appel
      const m = lireMemo(); if (m.compte !== memo.compte) return; memo = m;
    }
    const { ici, change } = fusionner(etat, memo.base, rep.tables);
    memo.depuis = new Date(new Date(rep.heure) - MARGE).toISOString();
    if (change || premier) { etat = recomposer(ici); if (!enregistrer(false)) throw new Error('Le stockage du navigateur est plein.'); }
    ecrireMemo(memo);
    if (change || premier) afficher();
    await envoyer(memo);
    await recevoirImages();
    if (!rangee) { rangee = true; await rangerImages(); }
  }

  async function envoyer(memo) {
    const ici = aplatir(etat), par = {}, morts = {};
    for (const [cle, x] of ici) if (!memo.base[cle] || !pareil(memo.base[cle], x)) (par[cle.slice(0, cle.indexOf('/'))] ||= []).push(x);
    for (const cle of Object.keys(memo.base)) if (!ici.has(cle)) { const i = cle.indexOf('/'); (morts[cle.slice(0, i)] ||= []).push(cle.slice(i + 1)); }
    for (const t of absentes) { delete par[t]; delete morts[t]; }
    for (const [t, c] of [['livres', 'couverture'], ['inspirations', 'image']]) for (const l of par[t] || []) if (l[c] && l[c] !== memo.base[`${t}/${l.id}`]?.[c]) {
      const data = images.lire(l[c]); if (!data) continue;
      const blob = await (await fetch(data)).blob(), { error } = await client.storage.from('couvertures').upload(chemin(l[c]), blob, { contentType: blob.type });
      if (error && !/exist|duplicate/i.test(error.message)) throw error;
    }
    for (const t of Object.keys(COLONNES)) {
      for (let i = 0; i < (par[t]?.length || 0); i += 500) {
        let lot = par[t].slice(i, i + 500);
        const pousser = l => client.from(t).upsert(l.map(x => ({ ...x, user_id: session.user.id })), { onConflict: 'user_id,id' });
        let rep = await pousser(lot);
        if (t === 'profils' && rep.error && /perso/.test(rep.error.message)) { // base d'avant le mini-moi (schema.sql à relancer) : son allure attend, le reste passe
          rep = await pousser(lot.map(({ perso, ...x }) => x)); lot = lot.map(x => ({ ...x, perso: '' }));
        }
        verifier(rep);
        for (const x of lot) memo.base[`${t}/${x.id}`] = x; ecrireMemo(memo);
      }
      for (let i = 0; i < (morts[t]?.length || 0); i += 100) {
        const lot = morts[t].slice(i, i + 100);
        verifier(await client.from(t).delete().eq('user_id', session.user.id).in('id', lot));
        for (const id of lot) delete memo.base[`${t}/${id}`]; ecrireMemo(memo);
      }
    }
  }
  async function recevoirImages() {
    let n = 0;
    for (const c of refsImages(etat)) if (c.startsWith('img:') && !images.lire(c)) {
      const { data, error } = await client.storage.from('couvertures').download(chemin(c)); if (error) { if (horsLigne(error)) throw error; continue; }
      await images.garder(await new Promise((ok, non) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = non; r.readAsDataURL(data); }), c); n++;
    }
    if (n) afficher();
  }
  async function rangerImages() { // efface en ligne les images retirées depuis plus d'un jour
    const utiles = new Set(refsImages(etat).map(c => c.slice(4))), { data } = await client.storage.from('couvertures').list(session.user.id, { limit: 1000 });
    const morts = (data || []).filter(f => !utiles.has(f.name) && Date.now() - new Date(f.created_at) > 864e5).map(f => `${session.user.id}/${f.name}`);
    if (morts.length) await client.storage.from('couvertures').remove(morts);
  }

  async function lancer() {
    clearTimeout(minuteur); if (!session || etat.demo) return;
    if (enCours) { encore = true; return; }
    enCours = true; dire_statut('envoi');
    try { await seul(echange); if (session) { heure = new Date(); dire_statut('ok'); } }
    catch (e) { if (horsLigne(e)) dire_statut('horsligne'); else { console.warn('Synchronisation', e); dire_statut('erreur', e?.message || String(e)); } }
    enCours = false; if (encore) { encore = false; planifier(); }
  }
  function planifier(delai = 1500) { if (!session) return; clearTimeout(minuteur); minuteur = setTimeout(lancer, delai); }
  async function quitter() { await client.auth.signOut({ scope: 'local' }); session = null; }

  const TEXTES = { attente: () => 'En attente.', envoi: () => 'Synchronisation en cours…', ok: () => `À jour, vérifié à ${heure.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}.${[...absentes].some(t => etat[t]?.length) ? ' Une partie de tes données (calendrier, mood board ou Pomodoro) reste sur cet appareil : relance supabase/schema.sql dans Supabase pour la synchroniser.' : ''}`, horsligne: () => 'Hors connexion. Tes changements partiront au retour du réseau.', erreur: () => `La synchronisation a échoué : ${esc(detail)}` };
  const interieur = () => `<h3>Mon compte</h3>${compte()
    ? `<p>Connecté avec ${esc(compte().user?.email)}</p><p class="discret" role="status">${TEXTES[session ? statut : 'horsligne']()}</p><div class="puces">${bouton('synchroniser', 'Synchroniser maintenant')}${bouton('deconnecter', 'Se déconnecter')}</div>`
    : `<p class="discret">Connecte-toi pour retrouver tes données sur tous tes appareils, sans rien télécharger.</p><div class="puces">${bouton('connecter', 'Se connecter')}</div>`}`;

  return {
    possible: () => !!client, connecte: () => !!compte(), planifier, lancer,
    section: () => client ? `<section class="donnees" id="compte">${interieur()}</section>` : '',
    oublier: () => localStorage.removeItem(CLE_BASE),
    async demarrer() {
      if (!SUPABASE.cle || !window.supabase) return;
      client = window.supabase.createClient(SUPABASE.url, SUPABASE.cle, { auth: { storageKey: 'cocon-session', detectSessionInUrl: false } });
      client.auth.onAuthStateChange((_, s) => { const avant = session; session = s; if (s && !avant) planifier(300); });
      session = (await client.auth.getSession()).data.session;
      addEventListener('online', () => planifier(300)); addEventListener('offline', () => { if (session) dire_statut('horsligne'); });
      document.addEventListener('visibilitychange', lancer); // en revenant, on relit ; en partant, on envoie
      setInterval(() => { if (!document.hidden) lancer(); }, 90000);
      lancer();
    },
    formulaire() {
      const d = ouvrir(`${tete('Se connecter')}<form class="form"><div class="champ"><label for="c-mail">E-mail</label><input id="c-mail" name="mail" type="email" autocomplete="username" required></div><div class="champ"><label for="c-passe">Mot de passe</label><input id="c-passe" name="passe" type="password" autocomplete="current-password" required></div><p class="champ image-erreur" role="alert"></p><footer class="boite-pied"><button class="btn principal">Se connecter</button></footer></form>`);
      $('#c-mail', d).focus();
      $('form', d).onsubmit = async e => {
        e.preventDefault(); const f = e.target, b = $('.principal', f), z = $('.image-erreur', f), fd = new FormData(f);
        b.disabled = true; b.textContent = 'Connexion…'; z.textContent = '';
        const { data, error } = await client.auth.signInWithPassword({ email: fd.get('mail').trim(), password: fd.get('passe') }).catch(error => ({ error }));
        if (error) { b.disabled = false; b.textContent = 'Se connecter'; z.textContent = error.code === 'invalid_credentials' ? 'E-mail ou mot de passe incorrect.' : horsLigne(error) ? 'Pas de réseau. Réessaie une fois la connexion revenue.' : `Connexion impossible : ${error.message}`; return; }
        session = data.session; if (etat.demo) { etat = vide(); synchro.oublier(); }
        etat.pret = true; enregistrer(false); fermer(); rendre(); await lancer();
        if (session && statut === 'ok') dire('Connecté. Tes données se synchronisent toutes seules.');
      };
    },
    async deconnecter() { await lancer(); const reste = statut !== 'ok'; await quitter(); fermer(); dire(reste ? 'Déconnecté. Tes derniers changements ne sont que sur cet appareil.' : 'Déconnecté. Tes données restent sur cet appareil.'); },
  };
})();
