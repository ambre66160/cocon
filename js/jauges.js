// Les jauges sous la chambre : où en est chaque besoin aujourd'hui, et de quoi noter en un geste.
// Elles lisent les mêmes chiffres que les objets de la pièce (etatZone dans piece.js).
const APPELS = { eau: 'Un verre d’eau ?', sport: 'On bouge un peu ?', soin: 'Un moment pour prendre soin de toi ?', lecture: 'Quelques pages ?', bureau: 'On coche une tâche ?' };
const ordreJauges = ['repos', 'eau', 'soin', 'sport', 'lecture', 'bureau'];
// La jauge la plus basse parmi celles qui ont quelque chose à suivre
const plusBasse = k => ordreJauges.map(z => [z, etatZone(z, k)]).filter(([, e]) => e.sur && e.part < 1).sort((a, b) => a[1].part - b[1].part)[0]?.[0];
// Ce que dit mini-moi. Le repos passe avant le reste : tard le soir, après une nuit courte, ou quand tout est fait
function conseil() {
  const k = aujourdhui(), h = new Date().getHours(), j = infosJour(k), bas = plusBasse(k);
  if (heureDodo(h)) return { zone: 'repos', texte: 'Il est tard. On dort ?' };
  if (!bas) return { zone: 'repos', texte: 'Tout est fait. On se pose ?' };
  if (h >= 21) return { zone: 'repos', texte: 'On souffle un peu ?' };
  if (j.sommeil && j.sommeil <= etat.profil.sommeil - 2) return { zone: 'repos', texte: 'Nuit courte : on y va doucement.' };
  return { zone: bas, texte: bas === 'repos' ? (j.sommeil ? 'Comment tu te sens ?' : 'Tu as bien dormi ?') : APPELS[bas] };
}

const note = (z, v, nom) => `<button type="button" class="btn" data-act="noter" data-id="${z}" data-v="${esc(v)}">${esc(nom)}</button>`;
function gestes(z, k) {
  const p = etat.profil, j = infosJour(k), habitudes = etatZone(z, k).l.filter(h => !estCochee(h, k)).slice(0, 4).map(h => note(z, 'h:' + h.id, h.nom));
  const livre = etat.livres.find(l => l.statut === 'encours');
  const propres = {
    eau: () => j.eau < 16 ? [note(z, 1, 'Un verre'), note(z, 2, 'Une gourde, 2 verres')] : [],
    repos: () => [...(j.sommeil ? [] : [p.sommeil, p.sommeil - 1, p.sommeil - 2.5].filter(n => n > 0).map(n => note(z, n, `Dormi ${texteNuit(n)}`))), bouton('respirer', 'Respirer 1 min', 'data-v="1"')],
    soin: () => [], sport: () => [['Autre', 10, 'Étirements, 10 min'], ['Marche', 20, 'Marche, 20 min'], ['Musculation', 45, 'Séance, 45 min']].map(([t, n, nom]) => note(z, `${t}:${n}`, nom)),
    lecture: () => livre ? [5, 10, 20].filter(n => livre.page + n <= livre.pages).map(n => note(z, n, `${n} pages`)) : [bouton('nouveauLivre', 'Ajouter un livre')],
    bureau: () => tachesDuJour(k).filter(t => !t.faite).slice(0, 3).map(t => note(z, 't:' + t.id, t.titre)),
  }[z]();
  const l = [...propres, ...habitudes];
  if (!l.length) l.push(`<p class="discret">${etatZone(z, k).sur ? 'Tout est fait ici pour aujourd’hui.' : 'Rien à suivre ici pour l’instant.'}</p>`);
  return l.join('') + `<button type="button" class="lien jauge-plus" data-act="zone" data-id="${z}">Voir le détail</button>`;
}
function dessinerJauges(k) {
  const ici = vue.jauge || conseil().zone;
  return `<section class="jauges" aria-label="Où j’en suis aujourd’hui"><div class="jauges-liste">${ordreJauges.map(z => { const { fait, sur, part } = etatZone(z, k), o = ZONES[z];
    return `<button type="button" class="jauge d-${o.teinte}" data-act="jauge" data-ou="jauge" data-id="${z}" aria-pressed="${z === ici}">${ico(o.icone)}<span class="jauge-nom">${o.nom}</span><b class="num">${sur ? `${fait}/${sur}` : '–'}</b><span class="barre" aria-hidden="true"><i data-anim="jauge-${z}" data-v="${part}" style="--v:${part}"></i></span></button>`; }).join('')}</div>
    <div class="jauge-gestes d-${ZONES[ici].teinte}" role="group" aria-label="Noter : ${ZONES[ici].nom}">${gestes(ici, k)}</div></section>`;
}
// Note le geste, puis propose de l'annuler
function noter(z, v) {
  const k = aujourdhui(), j = infosJour(k); let texte, defaire;
  if (v.startsWith('h:')) { const id = v.slice(2), h = trouver('habitudes', id); if (!h) return; basculer(h, k); texte = `${h.nom} : c’est fait.`; defaire = () => { const x = trouver('habitudes', id); if (x && estCochee(x, k)) basculer(x, k); }; }
  else if (v.startsWith('t:')) { const id = v.slice(2), t = trouver('taches', id); if (!t) return; t.faite = k; texte = `${t.titre} : c’est fait.`; defaire = () => { const x = trouver('taches', id); if (x) x.faite = ''; }; }
  else if (z === 'eau') { const n = Math.min(+v, 16 - j.eau); majJour(k, { eau: j.eau + n }); texte = `${pl(n, 'verre')} d’eau.`; defaire = () => majJour(k, { eau: Math.max(0, infosJour(k).eau - n) }); }
  else if (z === 'repos') { majJour(k, { sommeil: +v }); texte = `Nuit de ${texteNuit(+v)} notée.`; defaire = () => majJour(k, { sommeil: j.sommeil }); }
  else if (z === 'sport') { const [type, min] = v.split(':'), s = { id: uid(), date: k, type, minutes: +min, note: type === 'Autre' ? 'Étirements' : '' }; etat.seances.push(s); texte = `${min} minutes de mouvement.`; defaire = () => { etat.seances = etat.seances.filter(x => x.id !== s.id); }; }
  else if (z === 'lecture') { const l = etat.livres.find(x => x.statut === 'encours'); if (!l) return; const { id, page } = l; avancerLivre(l, page + +v); texte = `${v} pages de plus dans ${l.titre}.`; defaire = () => { const x = trouver('livres', id); if (x) avancerLivre(x, Math.max(0, x.page - +v)); }; }
  vue.jauge = z; changer(); if (!derniereErreur) dire(texte, () => { defaire(); changer(); });
}
