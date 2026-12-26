// Données : tout vit dans le navigateur (localStorage). Aucun serveur, aucun compte.
const CLE = 'jardin-de-vie'; // ancien nom gardé exprès : le changer ferait perdre les données déjà enregistrées
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

// ---- Dates locales, format AAAA-MM-JJ (jamais toISOString, qui décale selon le fuseau)
const cleJour = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const lireJour = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const decaler = (k, n) => { const d = lireJour(k); d.setDate(d.getDate() + n); return cleJour(d); };
const aujourdhui = () => cleJour(new Date());
const jourSemaine = k => (lireJour(k).getDay() + 6) % 7; // 0 = lundi
const lundi = k => decaler(k, -jourSemaine(k));
const semaineDe = k => Array.from({ length: 7 }, (_, i) => decaler(lundi(k), i));
const estJour = k => typeof k === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k) && cleJour(lireJour(k)) === k;

const DOMAINES = {
  soin: 'Hygiène', bien: 'Bien-être', sport: 'Sport', lecture: 'Lecture',
  objectifs: 'Projets', taches: 'Maison', budget: 'Argent',
};
const MOMENTS = { matin: 'Le matin', journee: 'Dans la journée', soir: 'Le soir' };
const SPORTS = ['Course', 'Marche', 'Musculation', 'Vélo', 'Natation', 'Yoga', 'Sport collectif', 'Autre'];
const DEPENSES = ['Courses', 'Logement', 'Transport', 'Sorties', 'Santé', 'Abonnements', 'Autre'];
const STATUTS = { encours: 'En cours', alire: 'À lire', lu: 'Lu' };
const INSPIRATIONS = { image: 'Image', phrase: 'Phrase', couleur: 'Couleur' }; // ce qu'on épingle sur le mood board
const TEINTES = { rose: ['Rose', 'taches'], peche: ['Pêche', 'sport'], jaune: ['Jaune', 'objectifs'], vert: ['Vert', 'bien'], turquoise: ['Turquoise', 'budget'], bleu: ['Bleu', 'soin'], lilas: ['Lilas', 'lecture'] }; // couleurs des rendez-vous : nom, teinte de tokens.css
const HUMEURS = ['', 'Très bas', 'Bof', 'Correct', 'Bien', 'Super'];
const SUGGESTIONS = [
  ['Brossage de dents', 'soin', 'matin'], ['Douche', 'soin', 'matin'], ['Soin du visage', 'soin', 'soir'],
  ['Faire mon lit', 'taches', 'matin'], ['Bouger 30 minutes', 'sport', 'journee'], ['Étirements', 'sport', 'matin'],
  ['Lire 10 pages', 'lecture', 'soir'], ['Méditer', 'bien', 'matin'], ['Sortir prendre l’air', 'bien', 'journee'],
  ['Ranger 10 minutes', 'taches', 'soir'], ['Écrans coupés à 22 h', 'bien', 'soir'], ['Avancer sur un projet', 'objectifs', 'journee'],
];

const vide = () => ({
  v: 1, pret: false, demo: false,
  profil: { nom: '', theme: 'clair', sport: 150, livres: 12, eau: 8, sommeil: 8, budget: 0, fige: false, perso: '' },
  habitudes: [], coches: {}, taches: [], objectifs: [], seances: [], livres: [], lectures: [], jours: {}, argent: [], categories: [], inspirations: [], focus: [], rdvs: [],
});

// Un fichier importé peut être abîmé : on ne garde que ce qui a la bonne forme.
function nettoyer(brut) {
  const s = vide(), b = brut && typeof brut === 'object' ? brut : {};
  const txt = (x, n = 300) => typeof x === 'string' ? x.slice(0, n) : '';
  const nb = (x, min, max, def = min) => Number.isFinite(+x) && x !== '' && x !== null ? Math.min(max, Math.max(min, +x)) : def;
  const jour = (x, def = '') => estJour(x) ? x : def;
  const choix = (x, liste, def) => Object.hasOwn(liste, x) ? x : def;
  const id = x => typeof x === 'string' && /^[\w-]{1,40}$/.test(x) ? x : uid();
  const liste = (x, f) => (Array.isArray(x) ? x : []).filter(o => o && typeof o === 'object').map(f);
  const image = x => typeof x === 'string' && x.length < 600000 && (/^img:[\w-]{1,60}$/.test(x) || /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(x)) ? x : '';
  const t = aujourdhui(), p = b.profil || {};
  s.pret = !!b.pret; s.demo = !!b.demo;
  s.profil = {
    nom: txt(p.nom, 40), theme: ['clair', 'nuit', 'auto'].includes(p.theme) ? p.theme : 'clair',
    sport: nb(p.sport, 10, 2000, 150), livres: nb(p.livres, 1, 500, 12), eau: Math.round(nb(p.eau, 1, 16, 8)), sommeil: nb(p.sommeil, 1, 14, 8), budget: nb(p.budget, 0, 1e7, 0), fige: !!p.fige, perso: /^\d(-\d){4}$/.test(p.perso) ? p.perso : '',
  };
  s.habitudes = liste(b.habitudes, h => ({ id: id(h.id), nom: txt(h.nom, 60) || 'Habitude', domaine: choix(h.domaine, DOMAINES, 'bien'), moment: choix(h.moment, MOMENTS, 'journee'),
    jours: Array.isArray(h.jours) && h.jours.length ? h.jours.map(Number).filter(n => n >= 0 && n < 7) : [0, 1, 2, 3, 4, 5, 6], creee: jour(h.creee, t) }));
  for (const [k, v] of Object.entries(b.coches || {})) if (estJour(k) && Array.isArray(v)) s.coches[k] = v.filter(x => typeof x === 'string');
  s.taches = liste(b.taches, x => ({ id: id(x.id), titre: txt(x.titre) || 'Tâche', date: jour(x.date), important: !!x.important, faite: jour(x.faite) }));
  s.objectifs = liste(b.objectifs, o => ({ id: id(o.id), titre: txt(o.titre) || 'Objectif', domaine: choix(o.domaine, DOMAINES, 'objectifs'), date: jour(o.date), pourquoi: txt(o.pourquoi, 500),
    etapes: liste(o.etapes, e => ({ id: id(e.id), titre: txt(e.titre) || 'Étape', faite: !!e.faite })) }));
  s.seances = liste(b.seances, x => ({ id: id(x.id), date: jour(x.date, t), type: SPORTS.includes(x.type) ? x.type : 'Autre', minutes: nb(x.minutes, 1, 1440, 30), note: txt(x.note) }));
  s.livres = liste(b.livres, x => { const pages = Math.round(nb(x.pages, 1, 20000, 200)); return { id: id(x.id), titre: txt(x.titre) || 'Livre', auteur: txt(x.auteur), pages, page: Math.round(nb(x.page, 0, pages, 0)), statut: choix(x.statut, STATUTS, 'alire'), note: Math.round(nb(x.note, 0, 5, 0)), avis: txt(x.avis, 1000), fini: jour(x.fini), couverture: image(x.couverture) }; });
  s.lectures = liste(b.lectures, x => ({ id: id(x.id), livre: txt(x.livre, 40), date: jour(x.date, t), pages: nb(x.pages, 0, 20000, 0) }));
  for (const [k, v] of Object.entries(b.jours || {})) if (estJour(k) && v && typeof v === 'object')
    s.jours[k] = { humeur: Math.round(nb(v.humeur, 0, 5, 0)), sommeil: nb(v.sommeil, 0, 24, 0), eau: Math.round(nb(v.eau, 0, 16, 0)), note: txt(v.note, 5000), merci: txt(v.merci, 1000) };
  s.argent = liste(b.argent, x => ({ id: id(x.id), date: jour(x.date, t), nom: txt(x.nom) || 'Opération', type: x.type === 'revenu' ? 'revenu' : 'depense', categorie: txt(x.categorie, 40).trim() || 'Autre', montant: nb(x.montant, 0, 1e7, 0) }));
  s.categories = liste(b.categories, x => ({ id: id(x.id), nom: txt(x.nom, 40).trim(), budget: nb(x.budget, 0, 1e7, 0) })).filter(x => x.nom); // catégories ajoutées, et budgets des catégories de départ
  s.inspirations = liste(b.inspirations, x => ({ id: id(x.id), type: choix(x.type, INSPIRATIONS, 'phrase'), texte: txt(x.texte, 1000), image: image(x.image), ratio: nb(x.ratio, 0.1, 10, 1), couleur: /^#[0-9a-f]{6}$/i.test(x.couleur) ? x.couleur : '' }));
  s.focus = liste(b.focus, x => ({ id: id(x.id), date: jour(x.date, t), minutes: nb(x.minutes, 1, 180, 25) })); // sessions de Pomodoro terminées
  s.rdvs = liste(b.rdvs, x => { const debut = /^([01]\d|2[0-3]):[0-5]\d$/.test(x.debut) ? x.debut : ''; // sans heure : toute la journée
    return { id: id(x.id), titre: txt(x.titre) || 'Rendez-vous', date: jour(x.date, t), debut, duree: Math.round(nb(x.duree, 5, debut ? 1440 - enMinutes(debut) : 1440, 60)), couleur: /^#[0-9a-f]{6}$/i.test(x.couleur) ? x.couleur : choix(x.couleur, TEINTES, 'bleu'), lieu: txt(x.lieu), note: txt(x.note, 1000) }; });
  return s;
}

let etat;
let derniereErreur = false;
function charger() {
  let brut = null;
  try { brut = localStorage.getItem(CLE); if (!brut) synchro.oublier(); etat = nettoyer(JSON.parse(brut)); }
  catch {
    // Données illisibles : on en garde une copie avant de repartir de zéro.
    if (brut) try { localStorage.setItem(CLE + '-secours', brut); } catch { /* stockage indisponible */ }
    etat = vide(); synchro.oublier(); // sinon la synchronisation prendrait ce vide pour des suppressions
  }
}
function enregistrer(envoyer = true) {
  try { localStorage.setItem(CLE, JSON.stringify(etat)); derniereErreur = false; if (envoyer) synchro.planifier(); return true; }
  catch { derniereErreur = true; return false; }
}

// ---- Calculs
const infosJour = k => etat.jours[k] || { humeur: 0, sommeil: 0, eau: 0, note: '', merci: '' };
const majJour = (k, champs) => { etat.jours[k] = { ...infosJour(k), ...champs }; };
const estCochee = (h, k) => (etat.coches[k] || []).includes(h.id);
const estPrevue = (h, k) => k >= h.creee && h.jours.includes(jourSemaine(k));
const habitudesDu = k => etat.habitudes.filter(h => estPrevue(h, k) || estCochee(h, k));
const partJour = k => { const l = habitudesDu(k); return l.length ? l.filter(h => estCochee(h, k)).length / l.length : null; };
function basculer(h, k) {
  const l = etat.coches[k] || [], deja = l.includes(h.id);
  etat.coches[k] = deja ? l.filter(x => x !== h.id) : [...l, h.id];
  if (!deja && k < h.creee) h.creee = k; // on remplit un jour passé
  return !deja;
}
function serie(h) {
  let k = aujourdhui(), n = 0;
  if (!estCochee(h, k)) k = decaler(k, -1);
  while (k >= h.creee) {
    if (estCochee(h, k)) n++; else if (estPrevue(h, k)) break;
    k = decaler(k, -1);
  }
  return n;
}
const somme = (l, f) => l.reduce((a, x) => a + f(x), 0);
// Catégories de dépense : celles de départ, celles ajoutées, et celles que portent encore des dépenses
const nomsCategories = () => [...new Set([...DEPENSES.slice(0, -1), ...etat.categories.map(c => c.nom), ...etat.argent.filter(x => x.type === 'depense').map(x => x.categorie), 'Autre'])].sort((a, b) => (a === 'Autre') - (b === 'Autre'));
const budgetDe = nom => etat.categories.find(c => c.nom === nom)?.budget || 0;
const categorieExistante = nom => nomsCategories().find(n => n.toLocaleLowerCase('fr') === nom.toLocaleLowerCase('fr'));
function poserCategorie(nom, budget, ancien = nom) {
  const i = DEPENSES.indexOf(nom), id = i >= 0 ? 'cat-' + i : etat.categories.find(c => c.nom === ancien)?.id || uid(); // même identifiant sur tous les appareils pour celles de départ
  etat.categories = etat.categories.filter(c => c.nom !== ancien && c.nom !== nom);
  if (i < 0 || budget) etat.categories.push({ id, nom, budget });
  if (nom !== ancien) for (const x of etat.argent) if (x.categorie === ancien) x.categorie = nom;
}
const minutesEntre = (a, b) => somme(etat.seances.filter(s => s.date >= a && s.date <= b), s => s.minutes);
const pagesEntre = (a, b) => somme(etat.lectures.filter(s => s.date >= a && s.date <= b), s => s.pages);
const avancement = o => o.etapes.length ? o.etapes.filter(e => e.faite).length / o.etapes.length : 0;
function avancerLivre(l, page) {
  page = Math.min(l.pages, Math.max(0, Math.round(page)));
  const delta = page - l.page, t = aujourdhui();
  if (!delta) return;
  const jour = etat.lectures.find(x => x.livre === l.id && x.date === t);
  if (jour) jour.pages = Math.max(0, jour.pages + delta);
  else if (delta > 0) etat.lectures.push({ id: uid(), livre: l.id, date: t, pages: delta });
  l.page = page;
  if (page === l.pages) { l.statut = 'lu'; l.fini = t; } else { l.statut = 'encours'; l.fini = ''; }
}

// ---- Exemples : pour découvrir l'application remplie. Toujours signalés comme tels.
function exemples() {
  const s = vide(), t = aujourdhui();
  let g = 7; const alea = () => (g = (g * 16807) % 2147483647) / 2147483647;
  s.pret = s.demo = true; s.profil.budget = 900;
  s.habitudes = SUGGESTIONS.filter((_, i) => ![5, 8, 11].includes(i)).map(([nom, domaine, moment], i) => ({ id: 'h' + i, nom, domaine, moment, jours: i === 4 ? [0, 2, 4, 5] : [0, 1, 2, 3, 4, 5, 6], creee: decaler(t, -118) }));
  for (let i = 118; i >= 0; i--) {
    const k = decaler(t, -i);
    s.coches[k] = s.habitudes.filter((h, j) => h.jours.includes(jourSemaine(k)) && (i ? alea() < 0.94 - j * 0.055 - i * 0.002 : j < 4)).map(h => h.id);
    if (alea() > 0.06 || !i) s.jours[k] = { humeur: i ? Math.min(5, 2 + Math.floor(alea() * 3.6)) : 4, sommeil: 6 + Math.round(alea() * 5) / 2, eau: i ? 4 + Math.floor(alea() * 5) : 5, note: '', merci: '' };
    if (i && [0, 2, 5].includes(jourSemaine(k)) && alea() < 0.82) s.seances.push({ id: 's' + i, date: k, type: SPORTS[[0, 2, 5][Math.floor(alea() * 3)]], minutes: 25 + Math.floor(alea() * 8) * 5, note: '' });
    if (alea() < 0.6) s.lectures.push({ id: 'l' + i, livre: 'b1', date: k, pages: 8 + Math.floor(alea() * 22) });
  }
  s.taches = [['Prendre rendez-vous chez le dentiste', 0, true], ['Faire les courses de la semaine', 0], ['Lancer une machine', 0], ['Répondre à Camille', -1], ['Préparer le sac de sport', 1], ['Renouveler la carte de transport', 4, true], ['Trier les photos', null]]
    .map(([titre, d, important], i) => ({ id: 't' + i, titre, date: d === null ? '' : decaler(t, d), important: !!important, faite: i === 2 ? t : '' }));
  const etapes = (l, n) => l.map((titre, i) => ({ id: 'e' + n + i, titre, faite: i < n }));
  s.objectifs = [
    { id: 'o1', titre: 'Courir 10 km', domaine: 'sport', date: decaler(t, 90), pourquoi: 'Retrouver du souffle.', etapes: etapes(['Courir 3 km', 'Courir 5 km', 'Tenir 1 heure', 'Courir 10 km'], 2) },
    { id: 'o2', titre: 'Mettre mon portfolio en ligne', domaine: 'objectifs', date: decaler(t, 30), pourquoi: '', etapes: etapes(['Choisir 3 projets', 'Écrire les textes', 'Faire la page', 'Relire', 'Publier'], 3) },
    { id: 'o3', titre: 'Partir une semaine en Bretagne', domaine: 'budget', date: decaler(t, 180), pourquoi: '', etapes: etapes(['Fixer le budget', 'Réserver le train', 'Trouver un logement'], 1) }];
  s.livres = [['b1', 'Le Comte de Monte-Cristo', 'Alexandre Dumas', 1200, 742, 'encours', 0], ['b2', 'Vingt mille lieues sous les mers', 'Jules Verne', 520, 88, 'encours', 0], ['b3', 'Bel-Ami', 'Guy de Maupassant', 420, 0, 'alire', 0], ['b4', 'Orgueil et Préjugés', 'Jane Austen', 430, 430, 'lu', 5], ['b5', 'Candide', 'Voltaire', 160, 160, 'lu', 4]]
    .map(([id, titre, auteur, pages, page, statut, note]) => ({ id, titre, auteur, pages, page, statut, note, avis: '', fini: statut === 'lu' ? decaler(t, -20) : '', couverture: '' }));
  s.categories = [['Courses', 220], ['Sorties', 60], ['Transport', 40]].map(([nom, budget]) => ({ id: 'cat-' + DEPENSES.indexOf(nom), nom, budget }));
  s.focus = [[0, 2], [1, 4], [2, 3], [4, 5], [5, 1]].flatMap(([j, n]) => Array.from({ length: n }, (_, i) => ({ id: `f${j}-${i}`, date: decaler(t, -j), minutes: 25 })));
  s.inspirations = [['couleur', 'Bleu du soir', '#5b6c9e'], ['phrase', 'Un pas à la fois, mais tous les jours.', ''], ['couleur', 'Terre cuite', '#c97b5a'], ['phrase', 'Une semaine en Bretagne, le vent et des crêpes.', ''], ['couleur', 'Sauge', '#a3b18a']]
    .map(([type, texte, couleur], i) => ({ id: 'i' + i, type, texte, image: '', ratio: 1, couleur }));
  s.rdvs = [['Dentiste', 0, '09:30', 45, 'bleu', '12 rue des Lilas'], ['Déjeuner avec Camille', 0, '12:30', 90, 'peche', 'Chez Paulette'], ['Cours de yoga', 0, '18:30', 60, 'vert', ''], ['Point projet', 1, '10:00', 60, 'lilas', 'Visio'], ['Anniversaire de Léa', 2, '', 60, 'jaune', ''], ['Coiffeur', 3, '14:00', 60, 'rose', ''], ['Cinéma', 4, '20:15', 135, 'turquoise', ''], ['Réunion de quartier', -2, '19:00', 90, 'lilas', ''], ['Marché', -4, '10:00', 60, 'peche', ''], ['Médecin', 9, '11:15', 30, 'bleu', ''], ['Week-end à Rennes', 12, '', 60, 'vert', '']]
    .map(([titre, j, debut, duree, couleur, lieu], i) => ({ id: 'r' + i, titre, date: decaler(t, j), debut, duree, couleur, lieu, note: '' }));
  const mois = t.slice(0, 8), fin = +t.slice(8);
  s.argent = [['Salaire', 'revenu', 'Autre', 1450, 1], ['Loyer', 'depense', 'Logement', 420, 2], ['Supermarché', 'depense', 'Courses', 63.4, 5], ['Cinéma', 'depense', 'Sorties', 9.5, 8], ['Abonnement transport', 'depense', 'Transport', 38, 3], ['Pharmacie', 'depense', 'Santé', 14.2, 11], ['Marché', 'depense', 'Courses', 27.8, 14]]
    .filter(x => x[4] <= fin).map(([nom, type, categorie, montant, j], i) => ({ id: 'a' + i, nom, type, categorie, montant, date: mois + String(j).padStart(2, '0') }));
  return s;
}
