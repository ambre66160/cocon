// Une fonction par page. Chacune renvoie du HTML à partir de `etat`.
const vue = { jourJournal: null, semaine: null, mois: null, filtre: 'encours', jauge: null }; // positions de navigation

const carte = (cls, titre, corps, lien = '') => `<section class="carte ${cls}"><header class="carte-tete"><h2>${titre}</h2>${lien}</header>${corps}</section>`;
const versPage = (p, nom) => `<a class="voir" href="#${p}">${nom}</a>`;
const entete = (titre, sous, action = '') => `<header class="page-tete"><div><h1 tabindex="-1">${titre}</h1><p>${sous}</p></div>${action}</header>`;

function ligneTache(t) {
  const retard = !t.faite && t.date && t.date < aujourdhui();
  return `<li class="ligne${t.faite ? ' faite' : ''}">${coche('cocherTache', !!t.faite, t.titre, `data-id="${t.id}"`)}
    <button type="button" class="ligne-txt" data-act="editerTache" data-id="${t.id}"><span>${esc(t.titre)}</span>${t.important ? '<span class="tag">Important</span>' : ''}</button>
    ${t.date ? `<span class="quand${retard ? ' retard' : ''}">${dateProche(t.date)}</span>` : ''}</li>`;
}
const tachesDuJour = t => etat.taches.filter(x => x.faite ? x.faite === t : x.date && x.date <= t).sort((a, b) => !!a.faite - !!b.faite || b.important - a.important || a.date.localeCompare(b.date));
const ajoutTache = (date = '', id = 'nt') => `<form class="ajout" data-form="tache"><input type="hidden" name="date" value="${date}"><label class="visually-hidden" for="${id}">Nouvelle tâche</label><input id="${id}" name="titre" placeholder="Ajouter une tâche" maxlength="300" autocomplete="off" required><button class="rond plein" aria-label="Ajouter la tâche">${ico('plus')}</button></form>`;

const choixHumeur = (k) => { const v = infosJour(k).humeur; return `<div class="humeurs" role="radiogroup" aria-label="Humeur">${[1, 2, 3, 4, 5].map(n => `<button type="button" role="radio" aria-checked="${v === n}" class="humeur m-${n}" data-act="humeur" data-date="${k}" data-v="${n}" aria-label="${HUMEURS[n]}" title="${HUMEURS[n]}">${visage(n)}</button>`).join('')}</div>`; };
const humeurDuJour = k => { const v = infosJour(k).humeur; return `${choixHumeur(k)}<p>${v ? HUMEURS[v] + '.' : 'Choisis le visage qui te ressemble.'}</p>`; };

const couverture = l => { const image = images.lire(l.couverture); return `<span class="couv t-${graine(l.titre) % 5}${image ? ' photo' : ''}" aria-hidden="true">${image ? `<img src="${esc(image)}" alt="">` : `<b>${esc(l.titre)}</b><i>${esc(l.auteur)}</i>`}</span>`; };
const progresLivre = l => `${barre('livre-' + l.id, l.page / l.pages, 'Avancement de ' + l.titre)}<form class="page-form" data-form="page" data-id="${l.id}"><label for="p-${l.id}">Page</label><input id="p-${l.id}" name="page" type="number" min="0" max="${l.pages}" value="${l.page}" inputmode="numeric"><span>sur ${l.pages}</span>${bouton('pages', '+10', `data-id="${l.id}" data-v="10" aria-label="Avancer de 10 pages"`, 'petit')}</form>`;

function semaineSport() {
  const s = semaineDe(aujourdhui()), v = s.map(k => minutesEntre(k, k)), max = Math.max(60, ...v);
  return colonnes('sport-j', s.map((k, i) => ({ nom: 'LMMJVSD'[i], v: v[i], fort: k === aujourdhui() })), max);
}

// ---- Mood board
const imageInspi = (x, ratio = x.ratio) => { const u = images.lire(x.image); return u ? `<img src="${esc(u)}" alt="${esc(x.texte || 'Image sans légende')}" style="aspect-ratio:${ratio}" draggable="false">` : '<span class="inspi-attente">Image pas encore reçue sur cet appareil</span>'; };
function inspiration(x) {
  const at = `type="button" data-id="${x.id}"`;
  if (x.type === 'image') return `<li><button ${at} class="inspi" data-act="voirInspiration">${imageInspi(x, Math.max(0.6, x.ratio))}${x.texte ? `<span class="inspi-nom" aria-hidden="true">${esc(x.texte)}</span>` : ''}</button></li>`;
  if (x.type === 'couleur') return `<li><button ${at} class="inspi" data-act="editerInspiration"><span class="inspi-couleur" style="background:${x.couleur || 'var(--color-paper-2)'}"></span><span class="inspi-nom">${esc(x.texte)} <small>${x.couleur}</small></span></button></li>`;
  return `<li><button ${at} class="inspi inspi-phrase d-${Object.keys(DOMAINES)[graine(x.texte) % 7]}" data-act="editerInspiration">${esc(x.texte)}</button></li>`;
}

// ---- L'accueil réunit tout, en trois ensembles. Le menu suit le même classement.
const ENSEMBLES = {
  journee: { nom: 'Ma journée', pages: ['calendrier', 'taches', 'habitudes', 'pomodoro'] },
  bienetre: { nom: 'Mon bien-être', pages: ['sport', 'journal'] },
  projets: { nom: 'Mes projets', pages: ['objectifs', 'lecture', 'budget', 'moodboard'] },
};
// Tout ce qu'on peut faire : [action, domaine, icône, nom, attributs]. « aller » mène au bon endroit de la page.
const gestesPossibles = t => ({
  journee: [['nouveauRdv', 'lecture', 'calendrier', 'Prévoir un rendez-vous'], ['nouvelleTache', 'taches', 'taches', 'Ajouter une tâche'], ['nouvelleHabitude', 'soin', 'habitudes', 'Créer une habitude'], ['concentrer', 'taches', 'pomodoro', 'Me concentrer']],
  bienetre: [['noter', 'soin', 'verre', 'Boire un verre', `data-id="eau" data-v="1" ${infosJour(t).eau >= 16 ? 'disabled' : ''}`], ['aller', 'lecture', 'lune', 'Noter ma nuit', 'data-v="#s-bienetre .nuit input"'], ['aller', 'bien', 'journal', 'Dire mon humeur', 'data-v="#s-bienetre .humeur"'],
    ['respirer', 'bien', 'pause', 'Respirer 1 minute', 'data-v="1"'], ['nouvelleSeance', 'sport', 'sport', 'Noter une séance'], ['aller', 'objectifs', 'crayon', 'Écrire mon journal', 'data-v="#j-note"']],
  projets: [['nouvelObjectif', 'objectifs', 'objectifs', 'Fixer un objectif'], ...(etat.livres.some(l => l.statut === 'encours') ? [['aller', 'lecture', 'lecture', 'Avancer ma lecture', 'data-v="#s-projets .c-livres .btn"']] : []), ['nouveauLivre', 'lecture', 'lecture', 'Ajouter un livre'], ['nouvelleOperation', 'budget', 'budget', 'Noter une dépense'], ['nouvelleEntree', 'budget', 'budget', 'Noter une entrée'],
    ['nouvellesImages', 'sport', 'image', 'Épingler des images'], ['nouvellePhrase', 'taches', 'moodboard', 'Épingler une phrase'], ['nouvelleCouleur', 'bien', 'moodboard', 'Épingler une couleur']],
});
const lanceur = t => { const g = gestesPossibles(t); return `<section class="carte lanceur"><header class="carte-tete"><h2>Que veux-tu faire ?</h2></header><div class="lanceur-cols">${Object.entries(ENSEMBLES).map(([id, e]) => `<div class="lanceur-col"><h3>${e.nom}</h3><div class="lanceur-gestes">${g[id].map(([act, d, i, nom, plus = '']) => `<button type="button" class="geste d-${d}" data-act="${act}" data-ou="lanceur" ${plus}>${ico(i)}<span>${nom}</span></button>`).join('')}</div></div>`).join('')}</div></section>`; };
const ensemble = (id, cartes) => `<section class="ensemble" id="s-${id}" aria-labelledby="t-${id}"><h2 class="ensemble-titre" id="t-${id}">${ENSEMBLES[id].nom}</h2><div class="grille">${cartes.join('')}</div></section>`;
const carte3 = (...a) => carte(...a).replace(/<h2>(.*?)<\/h2>/, '<h3>$1</h3>'); // dans un ensemble, le titre descend d'un niveau

function carteBudget(t) {
  const l = etat.argent.filter(x => x.date.startsWith(t.slice(0, 7))).sort((a, b) => b.date.localeCompare(a.date)), total = type => somme(l.filter(x => x.type === type), x => x.montant), sorti = total('depense'), cap = etat.profil.budget;
  return `<p class="grand num">${euros(sorti)} <small>dépensés ce mois-ci</small></p>${cap ? `${barre('budget-cap', sorti / cap, 'Budget du mois')}<p class="discret">${sorti <= cap ? `Il reste ${euros(cap - sorti)} sur ${euros(cap)}.` : `Budget dépassé de ${euros(sorti - cap)}.`}</p>` : ''}
    ${l.length ? `<ul class="lignes">${l.slice(0, 3).map(x => `<li class="ligne"><button type="button" class="ligne-txt" data-act="editerOperation" data-id="${x.id}"><span>${esc(x.nom)}</span></button><b class="num">${x.type === 'revenu' ? '+' : '−'}\u00a0${euros(x.montant)}</b></li>`).join('')}</ul>` : ''}
    <div class="puces bas">${bouton('nouvelleOperation', 'Une dépense')}${bouton('nouvelleEntree', 'Une entrée')}${bouton('fixerBudget', cap ? 'Modifier le budget' : 'Fixer un budget')}</div>`;
}
const but = o => { const e = o.etapes.find(x => !x.faite); return `<li class="d-${o.domaine}"><button type="button" class="lien-titre" data-act="editerObjectif" data-id="${o.id}">${esc(o.titre)}</button>${barre('but-' + o.id, avancement(o), o.titre)}
  ${e ? `<div class="ligne">${coche('cocherEtape', false, e.titre, `data-id="${o.id}" data-v="${e.id}"`)}<span class="ligne-txt">${esc(e.titre)}</span></div>` : `<form class="ajout" data-form="etape" data-id="${o.id}"><label class="visually-hidden" for="e-${o.id}">Première étape de ${esc(o.titre)}</label><input id="e-${o.id}" name="titre" placeholder="Première étape" maxlength="300" autocomplete="off" required><button class="rond plein" aria-label="Ajouter l’étape">${ico('plus')}</button></form>`}</li>`; };

const PAGES = {
  accueil: { nom: 'Aujourd’hui', icone: 'maison', rendu() {
    const t = aujourdhui(), hs = habitudesDu(t);
    const taches = tachesDuJour(t);
    const min = minutesEntre(lundi(t), decaler(lundi(t), 6));
    const buts = etat.objectifs.filter(o => avancement(o) < 1).sort((a, b) => (a.date || '9').localeCompare(b.date || '9')).slice(0, 3);
    const lus = etat.livres.filter(l => l.statut === 'lu'), an = lus.filter(l => l.fini.startsWith(t.slice(0, 4))).length, ouverts = taches.filter(x => !x.faite), suite = [...ouverts.slice(3), ...taches.filter(x => x.faite)].slice(0, 5);
    const rdvs = rdvsDu(t), heure = enHeure(new Date().getHours() * 60 + new Date().getMinutes());
    const j = infosJour(t), epingles = [...etat.inspirations].sort((a, b) => a.id < b.id ? 1 : -1).slice(0, 8);
    return `${dessinerPiece(t)}${dessinerJauges(t)}${lanceur(t)}
      ${ensemble('journee', [
        carte3('g-12 m-12', 'Mon planning', rdvs.length ? `<ul class="agenda">${rdvs.map(x => `<li>${boutonRdv(x, x.debut && enMinutes(x.debut) + x.duree <= enMinutes(heure) ? 'passe' : '')}</li>`).join('')}</ul>` : '<p class="discret">Aucun rendez-vous aujourd’hui.</p>', `<span class="tete-actions">${versPage('calendrier', 'Le calendrier')}${rond('nouveauRdv', 'plus', 'Nouveau rendez-vous')}</span>`),
        carte3('d-taches clair g-8 m-7', 'Mes 3 priorités', `${ouverts.length ? `<ul class="lignes priorites">${ouverts.slice(0, 3).map(ligneTache).join('')}</ul>` : rien(taches.length ? 'Tout est fait pour aujourd’hui.' : 'Rien de prévu aujourd’hui.')}${suite.length ? `<div class="rubrique"><h4>Et aussi</h4><ul class="lignes">${suite.map(ligneTache).join('')}</ul></div>` : ''}${ajoutTache(t)}`, versPage('taches', 'Tout voir')),
        carte3('d-taches g-4 m-5', 'Pomodoro', pomodoro.carte(), versPage('pomodoro', 'Décor et sons')),
        carte3('g-8 m-7', 'Habitudes du jour', hs.length ? `${anneaux()}<div class="tuiles">${hs.map(h => tuile(h, t)).join('')}</div>` : rien('Aucune habitude prévue.', bouton('nouvelleHabitude', 'Ajouter')), `<span class="tete-actions">${versPage('habitudes', 'La semaine')}${rond('nouvelleHabitude', 'plus', 'Nouvelle habitude')}</span>`),
        carte3('d-bien g-4 m-5', 'Mon élan', elan()),
      ])}
      ${ensemble('bienetre', [
        carte3('d-soin g-4 c-eau', 'Boire de l’eau', verreEau(t)),
        carte3('nuit g-4', 'Sommeil', cadran(t)),
        carte3('d-lecture g-4 c-humeur', 'Comment ça va ?', `${humeurDuJour(t)}<div class="pause"><h4>Une pause pour respirer</h4><div class="puces">${[1, 3, 5].map(n => bouton('respirer', `${n} min`, `data-v="${n}" aria-label="Respirer ${pl(n, 'minute')}"`)).join('')}</div></div>`),
        carte3('d-sport g-5', 'Sport', `<p class="grand">${chiffre('sport-min', min)} <small>min sur ${etat.profil.sport} cette semaine</small></p>${semaineSport()}${bouton('nouvelleSeance', 'Noter une séance')}`, versPage('sport', 'Séances')),
        carte3('g-7 m-12', 'Mon journal', `<div class="champ"><label for="j-merci">Une chose qui m’a fait du bien</label><input id="j-merci" data-journal="merci" data-date="${t}" value="${esc(j.merci)}" maxlength="1000"></div><div class="champ"><label for="j-note">Ma journée</label><textarea id="j-note" data-journal="note" data-date="${t}" rows="4" maxlength="5000">${esc(j.note)}</textarea></div>`, versPage('journal', 'Bilan et autres jours')),
      ])}
      ${ensemble('projets', [
        carte3('d-objectifs clair g-7', 'Objectifs', buts.length ? `<ul class="buts">${buts.map(but).join('')}</ul>` : rien('Quel est ton prochain cap ?', bouton('nouvelObjectif', 'Fixer un objectif')), `<span class="tete-actions">${versPage('objectifs', 'Tous')}${rond('nouvelObjectif', 'plus', 'Nouvel objectif')}</span>`),
        carte3('d-budget g-5', 'Budget', carteBudget(t), versPage('budget', 'Le détail')),
        carte3('bois g-12 m-12 c-livres', 'Ma bibliothèque', etat.livres.length ? etagere([...etat.livres.filter(l => l.statut === 'encours').slice(0, 2).map(deFace), ...lus.slice(0, 14).map(tranche)], `${POT}<p class="cadre-livres"><b class="num">${an}</b> sur ${etat.profil.livres} cette année</p>`) : rien('L’étagère attend son premier livre.', bouton('nouveauLivre', 'Ajouter un livre')), `<span class="tete-actions">${versPage('lecture', 'Tous les livres')}${rond('nouveauLivre', 'plus', 'Ajouter un livre')}</span>`),
        carte3('g-12 m-12', 'Mood board', `${epingles.length ? `<ul class="planche">${epingles.map(inspiration).join('')}</ul>` : '<p class="discret">Rien d’épinglé pour l’instant.</p>'}<div class="puces">${bouton('nouvellesImages', 'Des images')}${bouton('nouvellePhrase', 'Une phrase')}${bouton('nouvelleCouleur', 'Une couleur')}</div>`, versPage('moodboard', 'Toute la planche')),
      ])}`;
  } },

  habitudes: { nom: 'Habitudes', icone: 'habitudes', rendu() {
    const t = aujourdhui(), ref = vue.semaine || t, s = semaineDe(ref), cette = lundi(ref) === lundi(t);
    const lignes = Object.entries(MOMENTS).map(([m, nom]) => {
      const l = etat.habitudes.filter(h => h.moment === m); if (!l.length) return '';
      return `<h3 class="semaine-moment">${nom}</h3>${l.map(h => { const n = serie(h); return `<div class="semaine-ligne d-${h.domaine}"><button type="button" class="semaine-nom" data-act="editerHabitude" data-id="${h.id}"><span>${esc(h.nom)}</span><small>${n > 1 ? `${n} jours de suite` : DOMAINES[h.domaine]}</small></button>
        ${s.map(k => k > t ? '<span class="case future"></span>' : !h.jours.includes(jourSemaine(k)) && !estCochee(h, k) ? '<span class="case repos" title="Jour de repos"></span>' : coche('cocher', estCochee(h, k), `${h.nom}, ${dateFr(k, { weekday: 'long', day: 'numeric' })}`, `data-id="${h.id}" data-date="${k}"`)).join('')}</div>`; }).join('')}`;
    }).join('');
    return `${entete('Habitudes', 'Hygiène, soin de soi et petits rituels, semaine après semaine.', bouton('nouvelleHabitude', 'Nouvelle habitude', '', 'principal'))}
    ${etat.habitudes.length ? carte('', cette ? 'Cette semaine' : `Semaine du ${dateFr(s[0])}`, `<div class="semaine"><div class="semaine-ligne semaine-jours"><span></span>${s.map((k, i) => `<span class="${k === t ? 'ici' : ''}">${'LMMJVSD'[i]}<b class="num">${+k.slice(8)}</b></span>`).join('')}</div>${lignes}</div>`,
      `<span class="nav-dates">${rond('semaine', 'gauche', 'Semaine précédente', 'data-v="-7"')}${rond('semaine', 'droite', 'Semaine suivante', `data-v="7" ${cette ? 'disabled' : ''}`)}</span>`)
    + carte('d-bien', 'Quatre mois de régularité', chaleur(18))
    : carte('d-soin', 'Commence petit', rien('Deux ou trois habitudes suffisent pour démarrer. Tu les retrouveras dans ta chambre.', bouton('nouvelleHabitude', 'Nouvelle habitude')))}`;
  } },

  taches: { nom: 'À faire', icone: 'taches', rendu() {
    const t = aujourdhui(), dim = decaler(lundi(t), 6), o = etat.taches.filter(x => !x.faite).sort((a, b) => b.important - a.important || a.date.localeCompare(b.date));
    const g = [['En retard', o.filter(x => x.date && x.date < t)], ['Aujourd’hui', o.filter(x => x.date === t)], ['Cette semaine', o.filter(x => x.date > t && x.date <= dim)], ['Plus tard', o.filter(x => x.date > dim)], ['Sans date', o.filter(x => !x.date)]].filter(x => x[1].length);
    const f = etat.taches.filter(x => x.faite).sort((a, b) => b.faite.localeCompare(a.faite));
    return `${entete('À faire', o.length ? `${pl(o.length, 'tâche')} en attente.` : 'Tout est à jour.', bouton('nouvelleTache', 'Nouvelle tâche', '', 'principal'))}
    <section class="carte d-taches">${ajoutTache()}${g.length ? g.map(([n, l]) => `<div class="rubrique"><h2>${n} <span class="discret num">${l.length}</span></h2><ul class="lignes">${l.map(ligneTache).join('')}</ul></div>`).join('') : rien('La liste est vide. Note ici ce qui te trotte dans la tête.')}
    ${f.length ? `<details class="rubrique" ${vue.finies ? 'open' : ''} data-garde="finies"><summary>Terminées <span class="discret num">${f.length}</span></summary><ul class="lignes">${f.slice(0, 40).map(ligneTache).join('')}</ul></details>` : ''}</section>`;
  } },

  calendrier: { nom: 'Calendrier', icone: 'calendrier', rendu: () => calendrier.rendu() },

  pomodoro: { nom: 'Pomodoro', icone: 'pomodoro', rendu: () => pomodoro.rendu() },

  objectifs: { nom: 'Objectifs', icone: 'objectifs', rendu() {
    const l = [...etat.objectifs].sort((a, b) => (avancement(a) === 1) - (avancement(b) === 1) || (a.date || '9').localeCompare(b.date || '9'));
    return `${entete('Objectifs', 'Un cap, des étapes, un pas à la fois.', bouton('nouvelObjectif', 'Nouvel objectif', '', 'principal'))}
    ${l.length ? `<div class="colonnes-libres">${l.map(o => `<section class="carte d-${o.domaine}"><header class="carte-tete"><h2>${esc(o.titre)}</h2>${rond('editerObjectif', 'crayon', 'Modifier ' + o.titre, `data-id="${o.id}"`)}</header>
      <p class="discret">${o.date ? `Pour le ${dateFr(o.date, { day: 'numeric', month: 'long', year: 'numeric' })}` : 'Sans échéance'}</p>${o.pourquoi ? `<p>${esc(o.pourquoi)}</p>` : ''}
      <div class="progres"><b class="num">${o.etapes.filter(e => e.faite).length} / ${o.etapes.length}</b>${barre('but-' + o.id, avancement(o), o.titre)}</div>
      <ul class="lignes">${o.etapes.map(e => `<li class="ligne${e.faite ? ' faite' : ''}">${coche('cocherEtape', e.faite, e.titre, `data-id="${o.id}" data-v="${e.id}"`)}<span class="ligne-txt">${esc(e.titre)}</span>${rond('supprimerEtape', 'croix', 'Retirer ' + e.titre, `data-id="${o.id}" data-v="${e.id}"`)}</li>`).join('')}</ul>
      <form class="ajout" data-form="etape" data-id="${o.id}"><label class="visually-hidden" for="e-${o.id}">Nouvelle étape</label><input id="e-${o.id}" name="titre" placeholder="Ajouter une étape" maxlength="300" autocomplete="off" required><button class="rond plein" aria-label="Ajouter l’étape">${ico('plus')}</button></form></section>`).join('')}</div>`
    : carte('d-objectifs', 'Où veux-tu aller ?', rien('Choisis un objectif, puis découpe-le en étapes assez petites pour les cocher.', bouton('nouvelObjectif', 'Fixer un objectif')))}`;
  } },

  sport: { nom: 'Sport', icone: 'sport', rendu() {
    const t = aujourdhui(), but = etat.profil.sport, s8 = Array.from({ length: 8 }, (_, i) => decaler(lundi(t), -7 * (7 - i))), v = s8.map(k => minutesEntre(k, decaler(k, 6)));
    const l = [...etat.seances].sort((a, b) => b.date.localeCompare(a.date)), sem = l.filter(x => x.date >= lundi(t));
    return `${entete('Sport', `Ton cap : ${but} minutes par semaine.`, bouton('nouvelleSeance', 'Noter une séance', '', 'principal'))}
    <div class="grille">${carte('d-sport g-4', 'Cette semaine', `<p class="grand geant">${chiffre('sport-min', v[7])} <small>min</small></p>${barre('sport-but', v[7] / but, 'Objectif de la semaine')}<p class="discret">${v[7] >= but ? 'Objectif atteint.' : `Encore ${but - v[7]} minutes.`} ${pl(sem.length, 'séance')} cette semaine.</p>`)}
    ${carte('g-8 d-sport clair', 'Minutes par semaine', colonnes('sport-s', s8.map((k, i) => ({ nom: dateFr(k), v: v[i], fort: i === 7 })), Math.max(but * 1.15, ...v), { v: but, nom: 'Objectif' }))}</div>
    ${carte('d-sport clair', 'Dernières séances', l.length ? `<ul class="lignes">${l.slice(0, 15).map(x => `<li class="ligne"><button type="button" class="ligne-txt" data-act="editerSeance" data-id="${x.id}"><span>${x.type}</span>${x.note ? `<small class="discret">${esc(x.note)}</small>` : ''}</button><b class="num">${x.minutes} min</b><span class="quand">${dateProche(x.date)}</span></li>`).join('')}</ul>` : rien('Aucune séance pour l’instant. Une marche compte aussi.', bouton('nouvelleSeance', 'Noter la première')))}`;
  } },

  lecture: { nom: 'Lecture', icone: 'lecture', rendu() {
    const t = aujourdhui(), an = t.slice(0, 4), lus = etat.livres.filter(l => l.statut === 'lu' && l.fini.startsWith(an)).length, enc = etat.livres.filter(l => l.statut === 'encours');
    const autres = ['alire', 'lu'].map(s => [s, etat.livres.filter(l => l.statut === s)]);
    return `${entete('Lecture', `${pl(lus, 'livre lu', 'livres lus')} en ${an}, sur ${etat.profil.livres} visés.`, bouton('nouveauLivre', 'Ajouter un livre', '', 'principal'))}
    ${etat.livres.length ? `<div class="grille">${carte('d-lecture g-8', 'En cours', enc.length ? `<div class="encours">${enc.map(l => `<article class="livre-encours">${couverture(l)}<div><h3><button type="button" class="lien-titre" data-act="editerLivre" data-id="${l.id}">${esc(l.titre)}</button></h3><p class="discret">${esc(l.auteur)}</p>${progresLivre(l)}</div></article>`).join('')}</div>` : rien('Aucun livre ouvert. Pioche dans ta pile.'))}
    ${carte('d-lecture clair g-4', 'Rythme', `<p class="grand geant">${chiffre('pages-7', pagesEntre(decaler(t, -6), t))} <small>pages en 7 jours</small></p>${barre('livres-an', lus / etat.profil.livres, 'Objectif de l’année')}<p class="discret">Objectif annuel : ${lus} sur ${etat.profil.livres}</p>`)}</div>
    ${autres.map(([s, l]) => l.length ? carte('bois', s === 'lu' ? 'Lus' : 'La pile à lire', etagere(s === 'lu' ? l.map(tranche) : l.map(x => `<div class="face"><button type="button" data-act="editerLivre" data-id="${x.id}" aria-label="Modifier ${esc(x.titre)}">${couverture(x)}</button><div><b>${esc(x.titre)}</b><span>${pl(x.pages, 'page')}</span>${bouton('commencerLivre', 'Commencer', `data-id="${x.id}"`, 'petit')}</div></div>`), s === 'lu' ? POT : '')) : '').join('')}`
    : carte('d-lecture', 'Ta bibliothèque est vide', rien('Ajoute le livre posé sur ta table de nuit.', bouton('nouveauLivre', 'Ajouter un livre')))}`;
  } },

  journal: { nom: 'Journal', icone: 'journal', rendu() {
    const t = aujourdhui(), k = vue.jourJournal || t, j = infosJour(k), an = +t.slice(0, 4);
    const bilan = d => { const a = lundi(d), b = decaler(a, 6), js = semaineDe(d).filter(x => x <= t), moy = c => { const l = js.map(x => infosJour(x)[c]).filter(Boolean); return l.length ? somme(l, x => x) / l.length : null; }, p = js.map(partJour).filter(x => x !== null);
      return [['Habitudes tenues', p.length ? Math.round(somme(p, x => x) / p.length * 100) : null, '%'], ['Sport', minutesEntre(a, b), 'min'], ['Concentration', minutesFocus(a, b), 'min'], ['Pages lues', pagesEntre(a, b), ''], ['Sommeil moyen', moy('sommeil'), 'h'], ['Tâches finies', etat.taches.filter(x => x.faite >= a && x.faite <= b).length, ''], ['Humeur moyenne', moy('humeur'), '/ 5']]; };
    const ici = bilan(t), prec = bilan(decaler(t, -7)), val = ([, v, u]) => v === null ? 'Pas noté' : `${fmt(v)} ${u}`;
    return `${entete('Journal', 'Ce que tu ressens compte autant que ce que tu fais.')}
    <div class="grille">${carte('g-6 m-12 ecrire', k === t ? 'Aujourd’hui' : maj(dateFr(k, { weekday: 'long', day: 'numeric', month: 'long' })), `${choixHumeur(k)}<div class="champ"><label for="j-merci">Une chose qui m’a fait du bien</label><input id="j-merci" data-journal="merci" data-date="${k}" value="${esc(j.merci)}" maxlength="1000"></div><div class="champ"><label for="j-note">Ma journée</label><textarea id="j-note" data-journal="note" data-date="${k}" rows="5" maxlength="5000">${esc(j.note)}</textarea></div><p class="discret">Enregistré au fil de la frappe, sur cet appareil seulement.</p>`, `<span class="nav-dates">${rond('jour', 'gauche', 'Jour précédent', 'data-v="-1"')}${rond('jour', 'droite', 'Jour suivant', `data-v="1" ${k === t ? 'disabled' : ''}`)}</span>`)}
    ${carte('d-soin g-3 c-eau', 'Eau', verreEau(k))}${carte('nuit g-3', 'Sommeil', cadran(k))}</div>
    ${carte('', 'Bilan de la semaine', `<div class="tableau"><table><thead><tr><th scope="col">Mesure</th><th scope="col">Cette semaine</th><th scope="col">Semaine passée</th></tr></thead><tbody>${ici.map((x, i) => `<tr><th scope="row">${x[0]}</th><td class="num">${val(x)}</td><td class="num">${val(prec[i])}</td></tr>`).join('')}</tbody></table></div>`)}
    ${carte('', `${an} en couleurs`, `<div class="annee-zone"><div class="annee" role="group" aria-label="Humeur de chaque jour">${Array.from({ length: 12 }, (_, m) => `<span class="annee-mois">${new Date(an, m, 1).toLocaleDateString('fr-FR', { month: 'short' })}</span>${Array.from({ length: 31 }, (_, d) => { const q = `${an}-${String(m + 1).padStart(2, '0')}-${String(d + 1).padStart(2, '0')}`; if (!estJour(q)) return '<i class="hors"></i>'; const h = infosJour(q).humeur; return `<i class="m-${h}${q > t ? ' futur' : ''}" title="${dateFr(q)}${h ? ' : ' + HUMEURS[h] : ''}"></i>`; }).join('')}`).join('')}</div></div><p class="legende">${[1, 2, 3, 4, 5].map(n => `<i class="m-${n}"></i><span>${HUMEURS[n]}</span>`).join('')}</p>`)}`;
  } },

  moodboard: { nom: 'Mood board', icone: 'moodboard', rendu() {
    const l = [...etat.inspirations].sort((a, b) => a.id < b.id ? 1 : -1); // le plus récent d'abord
    return `${entete('Mood board', 'Des images, des mots et des couleurs qui te donnent envie.', `<div class="puces">${bouton('nouvellePhrase', 'Une phrase')}${bouton('nouvelleCouleur', 'Une couleur')}${bouton('nouvellesImages', 'Ajouter des images', '', 'principal')}</div>`)}
    ${l.length ? `<ul class="planche">${l.map(inspiration).join('')}</ul>` : carte('', 'Rien d’épinglé pour l’instant', rien('Choisis des photos, ou dépose-les et colle-les directement sur cette page.', bouton('nouvellesImages', 'Ajouter des images')))}`;
  } },

  budget: { nom: 'Budget', icone: 'budget', rendu() {
    const t = aujourdhui(), m = vue.mois || t.slice(0, 7), l = etat.argent.filter(x => x.date.startsWith(m)).sort((a, b) => b.date.localeCompare(a.date));
    const dep = l.filter(x => x.type === 'depense'), sorti = somme(dep, x => x.montant), entre = somme(l.filter(x => x.type === 'revenu'), x => x.montant), cap = etat.profil.budget;
    const cats = nomsCategories().map(c => [c, somme(dep.filter(x => x.categorie === c), x => x.montant), budgetDe(c)]).sort((a, b) => b[1] - a[1] || b[2] - a[2]);
    const prevu = somme(cats, x => x[2]), plusGros = cats[0][1] || 1;
    const suivi = ([c, v, b]) => !prevu ? barre('cat-' + c, v / plusGros, c) : !b ? '<small>Sans budget</small>' : `${barre('cat-' + c, v / b, `${c}, part du budget dépensée`)}<small>${v <= b ? `Il reste ${euros(b - v)} sur ${euros(b)}` : `Dépassé de ${euros(v - b)} sur ${euros(b)}`}</small>`;
    return `${entete('Budget', 'Ce qui entre, ce qui sort, sans prise de tête.', bouton('nouvelleOperation', 'Ajouter une opération', '', 'principal'))}
    <div class="grille">${carte('d-budget g-5', maj(dateFr(m + '-01', { month: 'long', year: 'numeric' })), `<p class="grand geant num">${euros(entre - sorti)} <small>de solde</small></p><dl class="duo"><div><dt>Entrées</dt><dd class="num">${euros(entre)}</dd></div><div><dt>Dépenses</dt><dd class="num">${euros(sorti)}</dd></div></dl>${cap ? `${barre('budget-cap', sorti / cap, 'Budget du mois')}<p class="discret">${sorti <= cap ? `Il reste ${euros(cap - sorti)} sur ${euros(cap)}.` : `Budget dépassé de ${euros(sorti - cap)}.`}</p>${bouton('fixerBudget', 'Modifier le budget')}` : bouton('fixerBudget', 'Fixer un budget mensuel')}`,
      `<span class="nav-dates">${rond('mois', 'gauche', 'Mois précédent', 'data-v="-1"')}${rond('mois', 'droite', 'Mois suivant', `data-v="1" ${m >= t.slice(0, 7) ? 'disabled' : ''}`)}</span>`)}
    ${carte('d-budget clair g-7', 'Par catégorie', `<ul class="cats">${cats.map(x => `<li class="${x[2] && x[1] > x[2] ? 'depasse' : ''}"><button type="button" class="lien-titre" data-act="editerCategorie" data-v="${esc(x[0])}">${esc(x[0])}</button><div>${suivi(x)}</div><b class="num">${euros(x[1])}</b></li>`).join('')}</ul>
      <p class="discret">Touche une catégorie pour ${prevu ? 'changer son budget' : 'lui donner un budget'}. ${!prevu ? '' : cap ? `Budgets par catégorie : ${euros(prevu)} au total, pour un budget mensuel de ${euros(cap)}.` : `Budgets par catégorie : ${euros(prevu)} au total.`}</p>${bouton('nouvelleCategorie', 'Ajouter une catégorie')}`)}</div>
    ${carte('d-budget clair', 'Opérations', l.length ? `<ul class="lignes">${l.map(x => `<li class="ligne"><button type="button" class="ligne-txt" data-act="editerOperation" data-id="${x.id}"><span>${esc(x.nom)}</span><small class="discret">${x.type === 'revenu' ? 'Entrée' : esc(x.categorie)}</small></button><b class="num">${x.type === 'revenu' ? '+' : '−'}\u00a0${euros(x.montant)}</b><span class="quand">${dateProche(x.date)}</span>${rond('supprimerOperation', 'corbeille', 'Supprimer ' + x.nom, `data-id="${x.id}"`)}</li>`).join('')}</ul>` : rien('Aucune opération ce mois-ci.'))}`;
  } },
};
