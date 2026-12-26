// Les objets illustrés : verre d'eau, cadran de sommeil, étagère, régularité, respiration.
// ---- Eau
function verreEau(k) {
  const v = infosJour(k).eau, but = etat.profil.eau;
  const p = Math.min(1, v / but);
  return `<p>${v >= but ? 'Objectif atteint, bravo.' : `${v} sur ${pl(but, 'verre')}`}</p>
  <div class="bocal${v ? '' : ' sec'}" role="img" aria-label="${pl(v, 'verre')} sur ${but}" data-anim="eau-${k}" data-axe="niveau" data-v="${p}" style="--v:${p}"><img class="verre-vide" src="media/verre-vide.webp" alt=""><span class="filet"></span><img class="verre-plein" src="media/verre-plein.webp" alt="">${v ? '<img class="surface" src="media/verre-surface.webp" alt="">' : ''}</div>
  <div class="verser">${rond('eau', 'moins', 'Retirer un verre', `data-date="${k}" data-v="-1" ${v ? '' : 'disabled'}`)}${bouton('eau', 'Verser un verre', `data-date="${k}" data-v="1" ${v >= 16 ? 'disabled' : ''}`, 'eau')}</div>`;
}

// ---- Sommeil : demi-cadran de 0 à 12 h
const ARC = 'M14 104A86 86 0 0 1 186 104';
const pointArc = v => { const a = Math.PI * (1 - Math.min(12, v) / 12); return `translate(${100 + 86 * Math.cos(a)} ${104 - 86 * Math.sin(a)})`; };
const texteNuit = v => v ? `${Math.floor(v)}\u00a0h${v % 1 ? '\u00a030' : ''}` : 'À noter';
function cadran(k, id = 'som') {
  const v = Math.min(12, infosJour(k).sommeil);
  return `<div class="cadran"><svg viewBox="0 0 200 116" aria-hidden="true"><path class="arc" d="${ARC}"/><path class="arc plein" d="${ARC}" pathLength="12" stroke-dasharray="${v} 24"/><g class="lune" transform="${pointArc(v)}"><image href="media/lune.webp" x="-20" y="-20" width="40" height="40"/></g></svg><output for="${id}">${texteNuit(v)}</output></div>
  <label class="visually-hidden" for="${id}">Heures de sommeil</label><input type="range" id="${id}" min="0" max="12" step="0.5" value="${v}" data-sommeil="${k}" aria-valuetext="${texteNuit(v)}">
  <p>${v ? (v >= etat.profil.sommeil ? 'Une belle nuit.' : `Ton repère : ${fmt(etat.profil.sommeil)} h.`) : 'Fais glisser la lune.'}</p>`;
}
document.addEventListener('input', e => {
  if (!e.target.dataset?.sommeil) return;
  const v = +e.target.value, z = e.target.parentElement;
  $('.plein', z).setAttribute('stroke-dasharray', `${v} 24`); $('.lune', z).setAttribute('transform', pointArc(v)); $('output', z).textContent = texteNuit(v);
  e.target.setAttribute('aria-valuetext', texteNuit(v));
});
document.addEventListener('change', e => { if (e.target.dataset?.sommeil) { majJour(e.target.dataset.sommeil, { sommeil: +e.target.value }); changer(); } });

// ---- Étagère : les livres lus et à lire en tranches, les livres en cours de face
// Un livre lu qui a sa propre couverture est posé de face : on ne la verrait pas sur la tranche
const tranche = l => { if (l.couverture) return `<div class="face seule"><button type="button" data-act="editerLivre" data-id="${l.id}" aria-label="Modifier ${esc(l.titre)}" title="${esc(l.titre)}, ${esc(l.auteur)}">${couverture(l)}</button></div>`; const g = graine(l.titre), h = 128 + g % 44, w = Math.round(30 + Math.min(20, l.pages / 45)); return `<button type="button" class="tranche t-${g % 5}" style="height:${h}px;width:${w}px;margin-top:calc(var(--h) - ${h + 14}px)" data-act="editerLivre" data-id="${l.id}" title="${esc(l.titre)}, ${esc(l.auteur)}"><span>${esc(l.titre)}</span></button>`; };
const deFace = l => `<div class="face"><button type="button" data-act="editerLivre" data-id="${l.id}" aria-label="Modifier ${esc(l.titre)}">${couverture(l)}</button><div><b>${esc(l.titre)}</b><span class="num">Page ${l.page} sur ${l.pages}</span>${bouton('pages', '+10 pages', `data-id="${l.id}" data-v="10" aria-label="Avancer de 10 pages dans ${esc(l.titre)}"`, 'petit')}</div></div>`;
const POT = '<img class="pot" src="media/plante.webp" alt="" width="283" height="400">';
const etagere = (l, fin = '') => `<div class="etagere-bois">${l.join('')}${fin}</div>`;

// ---- Régularité : un niveau qui monte à chaque geste, et une case par jour
function pointsVie() {
  return somme(Object.values(etat.coches), l => l.length) + etat.taches.filter(t => t.faite).length + etat.seances.length + etat.lectures.length + somme(etat.objectifs, o => o.etapes.filter(e => e.faite).length);
}
const seuil = n => 5 * n * (n + 1);
function chaleur(semaines) {
  const t = aujourdhui(), debut = decaler(lundi(t), -7 * (semaines - 1));
  return `<div class="chaleur-zone"><div class="chaleur" role="img" aria-label="Part des habitudes faites chaque jour depuis le ${dateFr(debut)}">${Array.from({ length: semaines * 7 }, (_, i) => { const k = decaler(debut, i), p = k > t ? null : partJour(k); return `<i class="n-${p === null ? 'x' : p === 0 ? 0 : Math.ceil(p * 4)}" title="${dateFr(k)}${p === null ? '' : ` : ${Math.round(p * 100)} %`}"></i>`; }).join('')}</div></div><p class="legende"><span>Moins</span>${[0, 1, 2, 3, 4].map(n => `<i class="n-${n}"></i>`).join('')}<span>Plus</span></p>`;
}
function elan() {
  const pts = pointsVie(); let niv = 0; while (pts >= seuil(niv + 1)) niv++;
  return `<p class="grand">Niveau ${chiffre('niveau', niv)}</p>${barre('niveau-b', (pts - seuil(niv)) / (seuil(niv + 1) - seuil(niv)), 'Progression vers le niveau suivant')}<p class="discret">Encore ${pl(seuil(niv + 1) - pts, 'geste')} avant le niveau ${niv + 1}.</p>${chaleur(12)}`;
}

// ---- Respiration guidée : 4 s inspirer, 6 s souffler
function respirer(minutes) {
  const d = ouvrir(`${tete('Respire')}<div class="souffle"><div class="corolle" aria-hidden="true"><img src="media/lune.webp" alt=""></div><p class="souffle-mot" aria-live="polite">Installe-toi</p><p class="num souffle-temps"></p></div>`);
  d.classList.add('nuit');
  const cor = $('.corolle', d), mot = $('.souffle-mot', d), tps = $('.souffle-temps', d), fin = Date.now() + 2000 + minutes * 60000;
  let phase = -1;
  const pas = () => {
    const reste = Math.max(0, Math.ceil((fin - Date.now()) / 1000)), t = (minutes * 60000 + 2000) - (fin - Date.now()) - 2000;
    tps.textContent = `${Math.floor(Math.min(reste, minutes * 60) / 60)}:${String(Math.min(reste, minutes * 60) % 60).padStart(2, '0')}`;
    if (!reste) { arreter(); mot.textContent = 'Voilà. Reprends en douceur.'; return; }
    if (t < 0) return;
    const p = t % 10000 < 4000 ? 0 : 1;
    if (p !== phase) {
      phase = p; mot.textContent = p ? 'Souffle' : 'Inspire';
      if (!calme()) cor.animate(p ? [{ transform: 'scale(1)' }, { transform: 'scale(.5)' }] : [{ transform: 'scale(.5)' }, { transform: 'scale(1)' }], { duration: p ? 6000 : 4000, easing: 'ease-in-out', fill: 'forwards' });
    }
  };
  const horloge = setInterval(pas, 200), arreter = () => clearInterval(horloge);
  d.addEventListener('close', () => { arreter(); d.classList.remove('nuit'); }, { once: true });
}

// ---- Tuiles d'habitudes et anneaux de la semaine
const ICONE_DOMAINE = { soin: 'goutte', bien: 'journal', sport: 'sport', lecture: 'lecture', objectifs: 'objectifs', taches: 'maison', budget: 'budget' };
const tuile = (h, k) => { const ok = estCochee(h, k), n = serie(h); return `<button type="button" class="tuile d-${h.domaine}" role="checkbox" aria-checked="${ok}" data-act="cocher" data-ou="tuile" data-id="${h.id}" data-date="${k}"><span class="tuile-haut"><span class="tuile-coche"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12.500l4 4 8-9"/></svg></span><small>${n > 1 ? `${n} jours` : ''}</small></span>${ico(ICONE_DOMAINE[h.domaine])}<span class="tuile-nom">${esc(h.nom)}</span></button>`; };
const anneaux = () => `<div class="anneaux" role="img" aria-label="Habitudes tenues chaque jour cette semaine">${semaineDe(aujourdhui()).map((k, i) => { const p = k > aujourdhui() ? 0 : partJour(k) || 0; return `<span class="${k === aujourdhui() ? 'ici' : ''}" title="${dateFr(k)} : ${Math.round(p * 100)} %"><svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="15"/><circle class="tour" cx="18" cy="18" r="15" pathLength="100" stroke-dasharray="${p * 100} 200" transform="rotate(-90 18 18)"/></svg><b>${'LMMJVSD'[i]}</b></span>`; }).join('')}</div>`;
