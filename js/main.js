// Navigation, actions et démarrage.
const pageCourante = () => { const p = location.hash.slice(1); return Object.hasOwn(PAGES, p) ? p : 'accueil'; };
const PAGES_BAS = ['accueil', 'calendrier', 'habitudes', 'taches']; // barre du bas, sur téléphone ; les autres sont dans « Plus »
let jourAffiche = '';

function appliquerTheme() {
  const t = etat.profil.theme, nuit = t === 'nuit' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = nuit ? 'nuit' : 'clair';
  $('meta[name=theme-color]').content = getComputedStyle(document.documentElement).getPropertyValue('--color-paper');
}
function dessinerNav() {
  const p = pageCourante(), lien = k => `<a href="#${k}" ${k === p ? 'aria-current="page"' : ''}>${ico(PAGES[k].icone)}<span>${PAGES[k].nom}</span></a>`;
  $('#nav').innerHTML = lien('accueil') + Object.values(ENSEMBLES).map(e => `<p class="nav-titre">${e.nom}</p>${e.pages.map(lien).join('')}`).join('');
  const bas = PAGES_BAS;
  $('#nav-bas').innerHTML = bas.map(lien).join('') + `<button type="button" data-act="plus" ${bas.includes(p) ? '' : 'aria-current="page"'}>${ico('menu')}<span>Plus</span></button>`;
}
// Garde le focus sur le même contrôle après un nouveau rendu.
function cleFocus() {
  const a = document.activeElement; if (!a || !(zoneOuverte ? boite() : $('#page')).contains(a)) return null;
  if (a.id) return '#' + CSS.escape(a.id);
  return a.dataset.act ? ['act', 'ou', 'id', 'date', 'v'].filter(k => a.dataset[k] !== undefined).map(k => `[data-${k}="${CSS.escape(a.dataset[k])}"]`).join('') : null;
}
function rendre(agir = false) {
  const p = pageCourante(), z = $('#page'), f = cleFocus(), y = scrollY, bx = $('.piece-vue', z)?.scrollLeft;
  jourAffiche = aujourdhui();
  calendrier.relever(z);
  z.innerHTML = (etat.demo ? `<p class="bandeau"><span>Tu regardes des données d’exemple.</span>${bouton('viderDemo', 'Commencer le mien', '', 'petit')}</p>` : '') + PAGES[p].rendu();
  z.dataset.page = p; document.title = `${PAGES[p].nom} | Cocon`;
  if (zoneOuverte) { const h = boite().scrollTop; boite().innerHTML = panneau(zoneOuverte); boite().scrollTop = h; }
  dessinerNav(); animerValeurs(document); animerPiece(z); mini.poser(z); mini.suivre(agir); pomodoro.poser(z);
  const vuePiece = $('.piece-vue', z); if (vuePiece) { if (bx === undefined) mini.centrer(vuePiece); else vuePiece.scrollLeft = bx; }
  scrollTo(0, y); calendrier.poser(z);
  if (f) $(f, zoneOuverte ? boite() : z)?.focus({ preventScroll: true });
}
function changer() { // après toute modification
  taire();
  const ok = enregistrer(); rendre(true);
  if (!ok) dire('Impossible d’enregistrer : le stockage du navigateur est plein ou bloqué.');
}
function naviguer() {
  if (boite().open) fermer();
  const f = () => { rendre(); scrollTo(0, 0); };
  if (document.startViewTransition && !calme()) document.startViewTransition(f); else f();
  $('#page h1')?.focus({ preventScroll: true });
}
function retirer(liste, id, texte) {
  const i = etat[liste].findIndex(x => x.id === id); if (i < 0) return;
  const [x] = etat[liste].splice(i, 1); changer();
  dire(texte, () => { etat[liste].splice(i, 0, x); changer(); });
}
const trouver = (liste, id) => etat[liste].find(x => x.id === id);

// ---- Fiches d'ajout et de modification
const optDomaines = Object.entries(DOMAINES);
function fiche(liste, titre, champs, x, defauts, texteSuppr, avantEnvoi, verifier) {
  formulaire({ titre, champs, valeurs: x || defauts, valider: x ? 'Enregistrer' : 'Ajouter', verifier,
    supprimer: x && (() => retirer(liste, x.id, texteSuppr)),
    async envoi(o) {
      const ci = ['couverture', 'image'].find(c => c in o); // champ qui porte une image, s'il y en a un
      if (o[ci]?.startsWith('data:')) { if (ci === 'image') o.ratio = await proportions(o[ci]); o[ci] = await images.garder(o[ci]); }
      const la = x && trouver(liste, x.id); // la synchronisation a pu remplacer l'objet pendant la saisie
      avantEnvoi?.(o, la || x); const ancienne = x?.[ci] ?? '', ancienRatio = x?.ratio, y = la || { id: uid(), ...defauts, ...x };
      Object.assign(y, o); if (!la) etat[liste].push(y); changer();
      if (derniereErreur && o[ci] && o[ci] !== ancienne) { // plus de place : on garde la fiche, sans la nouvelle image
        y[ci] = ancienne; if (ci === 'image') y.ratio = ancienRatio; changer(); if (!derniereErreur) dire('Le stockage du navigateur est plein : la fiche est gardée, mais pas sa nouvelle image.');
      }
    } });
}
const TAILLE_INSPI = [900, 1200];
async function proportions(data) { const i = new Image(); i.src = data; await i.decode(); return Math.round(i.naturalWidth / i.naturalHeight * 1000) / 1000; }
async function epingler(fichiers) { // plusieurs images d'un coup : choisies, déposées ou collées
  const l = [...fichiers], ajouts = []; if (!l.length) return;
  dire(l.length > 1 ? 'Ajout des images…' : 'Ajout de l’image…');
  for (const f of l) try {
    const d = await reduireImage(f, ...TAILLE_INSPI), ratio = await proportions(d);
    ajouts.push({ id: uid(), type: 'image', texte: '', image: await images.garder(d), ratio, couleur: '' });
  } catch { /* fichier illisible, compté plus bas */ }
  if (!ajouts.length) return dire('Impossible de lire ce fichier. Essaie une image JPG, PNG ou WebP.');
  etat.inspirations.push(...ajouts); changer();
  if (derniereErreur) {
    const ids = new Set(ajouts.map(x => x.id)); etat.inspirations = etat.inspirations.filter(x => !ids.has(x.id)); changer();
    return dire('Le stockage du navigateur est plein : rien n’a été ajouté.');
  }
  const rates = l.length - ajouts.length;
  dire(`${pl(ajouts.length, 'image ajoutée', 'images ajoutées')}.${rates ? ` ${pl(rates, 'fichier')} impossible${rates > 1 ? 's' : ''} à lire.` : ''}`);
}
const fiches = {
  inspiration: (x, type = x.type) => fiche('inspirations', { image: 'Modifier l’image', phrase: x ? 'Modifier la phrase' : 'Une phrase', couleur: x ? 'Modifier la couleur' : 'Une couleur' }[type],
    { image: [{ nom: 'texte', label: 'Légende (facultatif)' }, { nom: 'image', label: 'Image', type: 'image', requis: true, taille: TAILLE_INSPI, apercu: v => { const u = images.lire(v); return u ? `<img src="${esc(u)}" alt="">` : ''; } }],
      phrase: [{ nom: 'texte', label: 'Une citation, une envie, un mot', type: 'texte', requis: true }],
      couleur: [{ nom: 'couleur', label: 'Couleur', type: 'color', requis: true }, { nom: 'texte', label: 'Nom (facultatif)' }] }[type],
    x, { type, texte: '', image: '', ratio: 1, couleur: type === 'couleur' ? '#d9a5a0' : '' }, { image: 'Image retirée.', phrase: 'Phrase retirée.', couleur: 'Couleur retirée.' }[type]),
  tache: (x, date = '') => fiche('taches', x ? 'Modifier la tâche' : 'Nouvelle tâche', [{ nom: 'titre', label: 'Quoi ?', requis: true }, { nom: 'date', label: 'Pour quand ? (la tâche ira dans ton calendrier)', type: 'date' }, { nom: 'important', label: 'Priorité', type: 'choix', options: [['', 'Normale'], ['oui', 'Importante']] }],
    x, { titre: '', date, important: false, faite: '' }, 'Tâche supprimée.', o => { o.important = o.important === 'oui'; if (o.date) calendrier.montrer(o); }),
  rdv(x, creneau) { // creneau : jour et heure touchés dans le calendrier
    const date = calendrier.jourPropose(), h = new Date().getHours() + 1, d = { titre: '', date, debut: date === aujourdhui() && h < 23 ? enHeure(h * 60) : '09:00', duree: 60, couleur: 'bleu', lieu: '', note: '', ...creneau };
    if (d.debut) d.duree = Math.min(60, 1440 - enMinutes(d.debut));
    const y = x || d, duree = o => (enMinutes(o.fin) || 1440) - enMinutes(o.debut); // finir à 00:00 = minuit
    fiche('rdvs', x ? 'Modifier le rendez-vous' : 'Nouveau rendez-vous', [{ nom: 'titre', label: 'Quoi ?', requis: true }, { nom: 'date', label: 'Jour', type: 'date', requis: true }, { nom: 'debut', label: 'Début (vide : la journée)', type: 'time', court: true }, { nom: 'fin', label: 'Fin', type: 'time', court: true, def: y.debut ? finRdv(y) : '' }, { nom: 'couleur', label: 'Couleur', type: 'teinte' }, { nom: 'lieu', label: 'Lieu (facultatif)' }, { nom: 'note', label: 'Note (facultatif)', type: 'texte' }],
      x, d, 'Rendez-vous supprimé.', o => { if (o.debut) o.duree = o.fin ? duree(o) : Math.min(60, 1440 - enMinutes(o.debut)); delete o.fin; calendrier.montrer(o); },
      o => o.fin && !o.debut ? ['debut', 'Indique aussi l’heure de début.'] : o.debut && o.fin && duree(o) < 5 ? ['fin', 'La fin doit être après le début.'] : null);
  },
  habitude: (x, domaine = 'soin') => fiche('habitudes', x ? 'Modifier l’habitude' : 'Nouvelle habitude', [{ nom: 'nom', label: 'Habitude', requis: true }, { nom: 'domaine', label: 'Domaine', type: 'choix', options: optDomaines }, { nom: 'moment', label: 'Moment', type: 'choix', options: Object.entries(MOMENTS) }, { nom: 'jours', label: 'Jours', type: 'jours', options: ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'].map((n, i) => [i, n]) }],
    x, { nom: '', domaine, moment: 'matin', jours: [0, 1, 2, 3, 4, 5, 6], creee: aujourdhui() }, 'Habitude supprimée.', o => { if (!o.jours.length) o.jours = [0, 1, 2, 3, 4, 5, 6]; }),
  objectif: x => fiche('objectifs', x ? 'Modifier l’objectif' : 'Nouvel objectif', [{ nom: 'titre', label: 'Objectif', requis: true }, { nom: 'pourquoi', label: 'Pourquoi c’est important (facultatif)', type: 'texte' }, { nom: 'date', label: 'Échéance (facultatif)', type: 'date' }, { nom: 'domaine', label: 'Domaine', type: 'choix', options: optDomaines }],
    x, { titre: '', pourquoi: '', date: '', domaine: 'objectifs', etapes: [] }, 'Objectif supprimé.'),
  seance: x => fiche('seances', x ? 'Modifier la séance' : 'Noter une séance', [{ nom: 'type', label: 'Activité', type: 'choix', options: SPORTS.map(s => [s, s]) }, { nom: 'minutes', label: 'Durée en minutes', type: 'number', min: 1, max: 1440, requis: true, court: true }, { nom: 'date', label: 'Date', type: 'date', requis: true, court: true }, { nom: 'note', label: 'Note (facultatif)' }],
    x, { type: 'Course', minutes: 30, date: aujourdhui(), note: '' }, 'Séance supprimée.'),
  livre: x => fiche('livres', x ? 'Modifier le livre' : 'Ajouter un livre', [{ nom: 'titre', label: 'Titre', requis: true }, { nom: 'auteur', label: 'Auteur ou autrice' }, { nom: 'couverture', label: 'Couverture (facultatif)', type: 'image', apercu: (image, f) => couverture({ titre: f.titre.value || 'Titre', auteur: f.auteur.value, couverture: image }) }, { nom: 'pages', label: 'Nombre de pages', type: 'number', min: 1, max: 20000, requis: true }, { nom: 'statut', label: 'Où en es-tu ?', type: 'choix', options: Object.entries(STATUTS) }, ...(x ? [{ nom: 'note', label: 'Ma note', type: 'choix', options: [[0, 'Aucune'], [1, '1'], [2, '2'], [3, '3'], [4, '4'], [5, '5']] }, { nom: 'avis', label: 'Mon avis', type: 'texte' }] : [])],
    x, { titre: '', auteur: '', pages: 250, page: 0, statut: 'encours', note: 0, avis: '', fini: '', couverture: '' }, 'Livre supprimé.', (o, l) => {
      if ('note' in o) o.note = +o.note;
      o.page = Math.min(l?.page ?? 0, o.pages); o.fini = '';
      if (o.statut === 'lu') { o.page = o.pages; o.fini = l?.fini || aujourdhui(); }
      else if (o.page === o.pages) o.page = 0; // on relit
    }),
  operation: (x, type = 'depense') => fiche('argent', x ? 'Modifier l’opération' : 'Nouvelle opération', [{ nom: 'type', label: 'Type', type: 'choix', options: [['depense', 'Dépense'], ['revenu', 'Entrée']] }, { nom: 'nom', label: 'Intitulé', requis: true }, { nom: 'montant', label: 'Montant en euros', type: 'number', min: 0.01, max: 1e7, pas: 0.01, requis: true, court: true }, { nom: 'date', label: 'Date', type: 'date', requis: true, court: true }, { nom: 'categorie', label: 'Catégorie de dépense', type: 'choix', options: nomsCategories().map(c => [c, c]) }, { nom: 'nouvelle', label: 'Ou une nouvelle catégorie (facultatif)' }],
    x, { type, nom: '', montant: undefined, date: aujourdhui(), categorie: 'Courses' }, 'Opération supprimée.', o => {
      const n = o.nouvelle.slice(0, 40).trim(); delete o.nouvelle;
      if (n && o.type === 'depense') { const deja = categorieExistante(n); if (!deja) poserCategorie(n, 0); o.categorie = deja || n; }
    }),
  categorie(nom) { // sans nom : nouvelle catégorie. Celles de départ gardent leur nom, seul leur budget change.
    const fixe = DEPENSES.includes(nom);
    formulaire({ titre: fixe ? `Budget ${nom}` : nom ? 'Modifier la catégorie' : 'Nouvelle catégorie', valeurs: { nom, budget: budgetDe(nom) || undefined }, valider: nom ? 'Enregistrer' : 'Ajouter',
      champs: [...(fixe ? [] : [{ nom: 'nom', label: 'Nom', requis: true }]), { nom: 'budget', label: 'Budget par mois en euros (vide : pas de budget)', type: 'number', min: 0, max: 1e7, pas: 0.01 }],
      verifier(o) { const deja = !fixe && categorieExistante(o.nom.slice(0, 40).trim()); return deja && deja !== nom ? ['nom', 'Cette catégorie existe déjà.'] : null; },
      envoi(o) { poserCategorie(fixe ? nom : o.nom.slice(0, 40).trim(), o.budget, nom); changer(); },
      supprimer: nom && !fixe ? () => {
        const x = etat.categories.find(c => c.nom === nom), ops = etat.argent.filter(a => a.categorie === nom).map(a => a.id);
        etat.categories = etat.categories.filter(c => c.nom !== nom); for (const a of etat.argent) if (a.categorie === nom) a.categorie = 'Autre';
        changer();
        dire(ops.length ? 'Catégorie supprimée. Ses dépenses sont dans « Autre ».' : 'Catégorie supprimée.', () => { if (x) etat.categories.push(x); for (const a of etat.argent) if (ops.includes(a.id)) a.categorie = nom; changer(); });
      } : undefined });
  },
};

function ouvrirReglages() {
  const p = etat.profil;
  formulaire({ titre: 'Réglages', valeurs: p, champs: [{ nom: 'nom', label: 'Prénom' }, { nom: 'theme', label: 'Ambiance', type: 'choix', options: [['clair', 'Claire'], ['nuit', 'Nuit douce'], ['auto', 'Comme mon appareil']] },
    { nom: 'sport', label: 'Sport, minutes par semaine', type: 'number', min: 10, max: 2000, court: true, requis: true }, { nom: 'livres', label: 'Livres par an', type: 'number', min: 1, max: 500, court: true, requis: true },
    { nom: 'eau', label: 'Verres d’eau par jour', type: 'number', min: 1, max: 16, court: true, requis: true }, { nom: 'sommeil', label: 'Heures de sommeil', type: 'number', min: 1, max: 12, pas: 0.5, court: true, requis: true }, { nom: 'budget', label: 'Budget mensuel en euros', type: 'number', min: 0, max: 1e7, court: true, requis: true }],
    envoi(o) { Object.assign(etat.profil, o); appliquerTheme(); changer(); } });
  $('form', boite()).insertAdjacentHTML('beforebegin', bouton('mini', 'Changer l’allure de mon mini-moi'));
  $('form', boite()).insertAdjacentHTML('afterend', `${synchro.section()}<section class="donnees"><h3>Mes données</h3><p class="discret">${synchro.connecte() ? 'Elles sont dans ton compte et sur cet appareil. Une sauvegarde reste utile de temps en temps.' : 'Elles restent dans ce navigateur. Pense à les sauvegarder de temps en temps, ou pour changer d’appareil.'}</p><div class="puces">${bouton('exporter', 'Télécharger une sauvegarde')}${bouton('importer', 'Restaurer une sauvegarde')}${bouton('toutEffacer', 'Tout effacer', '', 'danger')}</div></section>`);
}

function fixerBudget() {
  const cap = etat.profil.budget;
  formulaire({ titre: 'Budget mensuel', valeurs: { budget: cap || undefined }, champs: [{ nom: 'budget', label: 'Montant en euros', type: 'number', min: 1, max: 1e7, court: true, requis: true }],
    envoi(o) { etat.profil.budget = o.budget; changer(); }, supprimer: cap ? () => { etat.profil.budget = 0; changer(); } : undefined });
}

function accueil() {
  const d = ouvrir(`${tete('Bienvenue chez toi')}<p>Ta chambre est ton tableau de bord. Touche un objet pour noter ta journée : il s’illumine à mesure que tu avances, et ton mini-moi va faire le geste avec toi.</p>
    <form class="form"><div class="champ"><label for="a-nom">Ton prénom</label><input id="a-nom" name="nom" autofocus maxlength="40" autocomplete="given-name"></div>
    <fieldset class="champ"><legend>Quelles habitudes veux-tu suivre ?</legend><div class="puces">${SUGGESTIONS.map(([n, dom], i) => `<label class="puce d-${dom}"><input type="checkbox" name="h" value="${i}" ${[0, 4, 6].includes(i) ? 'checked' : ''}><span>${n}</span></label>`).join('')}</div></fieldset>
    <footer class="boite-pied">${synchro.possible() ? bouton('connecter', 'J’ai déjà un compte') : ''}<button type="button" class="btn" data-act="voirDemo">Voir un exemple rempli</button><button class="btn principal">Entrer</button></footer></form>`);
  $('form', d).onsubmit = e => {
    e.preventDefault(); const fd = new FormData(e.target);
    etat.profil.nom = String(fd.get('nom')).trim(); etat.pret = true;
    etat.habitudes = fd.getAll('h').map(i => { const [nom, domaine, moment] = SUGGESTIONS[i]; return { id: uid(), nom, domaine, moment, jours: [0, 1, 2, 3, 4, 5, 6], creee: aujourdhui() }; });
    fermer(); changer();
  };
}
function recommencer() { if (!synchro.connecte()) synchro.oublier(); etat = vide(); avant.clear(); enregistrer(); appliquerTheme(); location.hash = ''; rendre(); accueil(); }

// ---- Actions : data-act="nom" dans le HTML
const actions = {
  ...pomodoro.actions,
  ...calendrier.actions,
  zone: e => ouvrirZone(e.dataset.id),
  jauge(e) { vue.jauge = e.dataset.id; rendre(); if (e.dataset.ou === 'bulle') $('.jauge-gestes .btn')?.focus(); },
  noter: e => noter(e.dataset.id, e.dataset.v),
  mini: ouvrirMini,
  habitudeZone: e => fiches.habitude(null, e.dataset.v),
  figer() { etat.profil.fige = !etat.profil.fige; changer(); },
  fermer,
  plus: () => ouvrir(`${tete('Aller à')}<nav class="plus-nav" aria-label="Autres pages">${Object.values(ENSEMBLES).flatMap(e => e.pages).filter(k => !PAGES_BAS.includes(k)).map(k => `<a href="#${k}" class="d-${{ pomodoro: 'taches', journal: 'bien', moodboard: 'sport' }[k] || k}">${ico(PAGES[k].icone)}<span>${PAGES[k].nom}</span></a>`).join('')}</nav><div class="puces">${bouton('ajouter', 'Ajouter')}${bouton('reglages', 'Réglages')}</div>`),
  ajouter: () => ouvrir(`${tete('Ajouter')}<div class="plus-nav">${[['nouveauRdv', 'lecture', 'calendrier', 'Un rendez-vous'], ['nouvelleTache', 'taches', 'taches', 'Une tâche'], ['nouvelleHabitude', 'soin', 'habitudes', 'Une habitude'], ['nouvelleSeance', 'sport', 'sport', 'Une séance'], ['nouveauLivre', 'lecture', 'lecture', 'Un livre'], ['nouvelObjectif', 'objectifs', 'objectifs', 'Un objectif'], ['nouvelleOperation', 'budget', 'budget', 'Une dépense'], ['nouvellesImages', 'bien', 'moodboard', 'Une inspiration']].map(([a, d, i, n]) => `<button type="button" class="d-${d}" data-act="${a}">${ico(i)}<span>${n}</span></button>`).join('')}</div>`),
  nouvelleTache: () => fiches.tache(), nouvelleHabitude: () => fiches.habitude(), nouvelleSeance: () => fiches.seance(), nouveauLivre: () => fiches.livre(), nouvelObjectif: () => fiches.objectif(), nouvelleOperation: () => fiches.operation(), nouvelleEntree: () => fiches.operation(null, 'revenu'),
  aller(e) { const c = $(e.dataset.v); if (!c) return; c.scrollIntoView({ block: 'center', behavior: calme() ? 'auto' : 'smooth' }); c.focus({ preventScroll: true }); },
  concentrer() { if (!pomodoro.enMarche()) actions.pomoLancer(); actions.aller({ dataset: { v: '.pomo-carte .principal' } }); },
  nouvellePhrase: () => fiches.inspiration(null, 'phrase'), nouvelleCouleur: () => fiches.inspiration(null, 'couleur'),
  nouvellesImages() {
    const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.multiple = true;
    i.onchange = () => { if (boite().open) fermer(); location.hash = 'moodboard'; epingler(i.files); };
    i.click();
  },
  voirInspiration(e) { const x = trouver('inspirations', e.dataset.id); ouvrir(`${tete(x.texte || 'Image')}<div class="inspi-grand">${imageInspi(x)}</div><footer class="boite-pied">${bouton('editerInspiration', 'Modifier', `data-id="${x.id}"`)}</footer>`); },
  editerInspiration: e => fiches.inspiration(trouver('inspirations', e.dataset.id)),
  editerTache: e => { const t = trouver('taches', e.dataset.id); fiches.tache(t); $(`[name=important][value="${t.important ? 'oui' : ''}"]`).checked = true; },
  editerHabitude: e => fiches.habitude(trouver('habitudes', e.dataset.id)), editerSeance: e => fiches.seance(trouver('seances', e.dataset.id)), editerLivre: e => fiches.livre(trouver('livres', e.dataset.id)), editerObjectif: e => fiches.objectif(trouver('objectifs', e.dataset.id)), editerOperation: e => fiches.operation(trouver('argent', e.dataset.id)),
  cocher(e) { basculer(trouver('habitudes', e.dataset.id), e.dataset.date); changer(); },
  cocherTache(e) { const t = trouver('taches', e.dataset.id); t.faite = t.faite ? '' : aujourdhui(); changer(); },
  cocherEtape(e) { const x = trouver('objectifs', e.dataset.id).etapes.find(s => s.id === e.dataset.v); x.faite = !x.faite; changer(); },
  supprimerEtape(e) { const o = trouver('objectifs', e.dataset.id), i = o.etapes.findIndex(s => s.id === e.dataset.v), [x] = o.etapes.splice(i, 1); changer(); dire('Étape retirée.', () => { trouver('objectifs', o.id)?.etapes.splice(i, 0, x); changer(); }); },
  humeur(e) { const k = e.dataset.date, v = +e.dataset.v; majJour(k, { humeur: infosJour(k).humeur === v ? 0 : v }); changer(); },
  eau(e) { const k = e.dataset.date, v = +e.dataset.v; majJour(k, { eau: Math.min(16, Math.max(0, infosJour(k).eau + v)) }); changer(); if (v > 0) for (const b of $$('.bocal')) b.classList.add('verse'); },
  respirer: e => respirer(+e.dataset.v),
  pages(e) { const l = trouver('livres', e.dataset.id); avancerLivre(l, l.page + +e.dataset.v); changer(); if (l.statut === 'lu') dire(`${l.titre} est terminé. Il rejoint tes livres lus.`); },
  commencerLivre(e) { trouver('livres', e.dataset.id).statut = 'encours'; changer(); },
  semaine(e) { vue.semaine = decaler(vue.semaine || aujourdhui(), +e.dataset.v); if (vue.semaine >= aujourdhui()) vue.semaine = null; rendre(); },
  jour(e) { vue.jourJournal = decaler(vue.jourJournal || aujourdhui(), +e.dataset.v); if (vue.jourJournal >= aujourdhui()) vue.jourJournal = null; rendre(); },
  mois(e) { const d = lireJour((vue.mois || aujourdhui().slice(0, 7)) + '-01'); d.setMonth(d.getMonth() + +e.dataset.v); vue.mois = cleJour(d).slice(0, 7); if (vue.mois >= aujourdhui().slice(0, 7)) vue.mois = null; rendre(); },
  reglages: ouvrirReglages, fixerBudget, nouvelleCategorie: () => fiches.categorie(), editerCategorie: e => fiches.categorie(e.dataset.v), supprimerOperation: e => retirer('argent', e.dataset.id, 'Opération supprimée.'), connecter: () => synchro.formulaire(), deconnecter: () => synchro.deconnecter(), synchroniser: () => synchro.lancer(),
  voirDemo() { etat = exemples(); appliquerTheme(); fermer(); changer(); },
  viderDemo: () => recommencer(),
  exporter() {
    const u = URL.createObjectURL(new Blob([JSON.stringify({ ...etat, livres: etat.livres.map(l => ({ ...l, couverture: images.lire(l.couverture) })), inspirations: etat.inspirations.map(x => ({ ...x, image: images.lire(x.image) })) }, null, 2)], { type: 'application/json' })), a = document.createElement('a');
    a.href = u; a.download = `cocon-${aujourdhui()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000);
  },
  importer() {
    const i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json';
    i.onchange = async () => {
      let b; try { b = JSON.parse(await i.files[0].text()); } catch { b = null; }
      if (!b || !Array.isArray(b.habitudes) || !b.profil) { fermer(); return dire('Ce fichier n’est pas une sauvegarde de Cocon.'); }
      confirmer('Restaurer cette sauvegarde ?', synchro.connecte() ? 'Elle remplacera tout, ici et dans ton compte.' : 'Elle remplacera tout ce qui est enregistré dans ce navigateur.', 'Restaurer', async () => { const n = nettoyer(b); n.pret = true; await images.ranger(n); if (!synchro.connecte()) synchro.oublier(); etat = n; appliquerTheme(); changer(); });
    };
    i.click();
  },
  toutEffacer: () => confirmer('Tout effacer ?', `Habitudes, calendrier, journal, livres, mood board, budget : rien ne pourra être récupéré sans sauvegarde.${synchro.connecte() ? ' Ton compte en ligne et tes autres appareils seront vidés aussi.' : ''}`, 'Tout effacer', () => { pomodoro.oublier(); recommencer(); }),
};
const envois = {
  tache(fd) { const titre = fd.get('titre').trim(); if (titre) etat.taches.push({ id: uid(), titre, date: fd.get('date'), important: false, faite: '' }); },
  etape(fd, f) { const titre = fd.get('titre').trim(); if (titre) trouver('objectifs', f.dataset.id).etapes.push({ id: uid(), titre, faite: false }); },
  page(fd, f) { avancerLivre(trouver('livres', f.dataset.id), +fd.get('page')); },
};

document.addEventListener('click', e => {
  if (e.target === boite()) return fermer(); // clic hors du dialogue
  const b = e.target.closest('[data-act]'); if (b) return actions[b.dataset.act](b);
  if (e.target.closest('#boite a[href^="#"]')) fermer();
});
document.addEventListener('submit', e => {
  const n = e.target.dataset.form; if (!n) return;
  e.preventDefault(); envois[n](new FormData(e.target), e.target); changer();
});
document.addEventListener('change', e => { const f = e.target.closest('[data-form=page]'); if (f) f.requestSubmit(); });
document.addEventListener('input', e => { const c = e.target.dataset?.journal; if (c) { majJour(e.target.dataset.date, { [c]: e.target.value }); if (!enregistrer()) dire('Impossible d’enregistrer : le stockage du navigateur est plein ou bloqué.'); } });
// Sur le mood board, on dépose ou on colle des images n'importe où dans la page
const surPlanche = () => pageCourante() === 'moodboard' && !boite().open;
const survolPlanche = oui => $('#page').classList.toggle('survol', oui);
document.addEventListener('dragover', e => { if (surPlanche() && e.dataTransfer.types.includes('Files')) { e.preventDefault(); survolPlanche(true); } });
document.addEventListener('dragleave', e => { if (!e.relatedTarget) survolPlanche(false); });
document.addEventListener('drop', e => { survolPlanche(false); if (surPlanche() && e.dataTransfer.files.length) { e.preventDefault(); epingler(e.dataTransfer.files); } });
document.addEventListener('paste', e => { const l = [...e.clipboardData.files].filter(f => f.type.startsWith('image/')); if (surPlanche() && l.length) { e.preventDefault(); epingler(l); } });
document.addEventListener('toggle', e => { const g = e.target.dataset?.garde; if (g) vue[g] = e.target.open; }, true);
addEventListener('hashchange', naviguer);
addEventListener('storage', e => { if (e.key === CLE) { charger(); images.relire().then(() => { appliquerTheme(); rendre(); }); } }); // autre onglet
document.addEventListener('visibilitychange', () => { if (!document.hidden && jourAffiche !== aujourdhui()) rendre(); }); // minuit passé
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { appliquerTheme(); rendre(); });

charger(); pomodoro.demarrer(); appliquerTheme(); rendre();
boite().addEventListener('close', () => { if (zoneOuverte) fermerZone(); if (!etat.pret) { etat.pret = true; enregistrer(); } });
const pretImages = images.ouvrir().then(async () => {
  if (await images.ranger(etat)) enregistrer();
  const utiles = new Set([...refsImages(etat), ...pomodoro.refs()]);
  if (etat.livres.length || etat.inspirations.length || utiles.size) images.menage(utiles);
  if (utiles.size) rendre();
});
pretImages.then(() => synchro.demarrer()).then(() => { if (!etat.pret && !boite().open) accueil(); }, () => { if (!etat.pret && !boite().open) accueil(); });
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
