// Le calendrier : rendez-vous en couleurs, vues jour, semaine et mois, déplacement à la souris ou au doigt.
const enMinutes = h => +h.slice(0, 2) * 60 + +h.slice(3);
const enHeure = m => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const finRdv = x => enHeure(enMinutes(x.debut) + x.duree);
const rdvsDu = k => etat.rdvs.filter(x => x.date === k).sort((a, b) => a.debut.localeCompare(b.debut) || b.duree - a.duree || a.titre.localeCompare(b.titre)); // sans heure = toute la journée, en premier
const horaire = x => x.debut ? `${x.debut} – ${finRdv(x)}` : 'Toute la journée';
// Couleur choisie dans la liste, ou libre (#rrvvbb) avec un texte clair ou foncé selon sa luminosité
function teinte(c) {
  if (c[0] !== '#') return `--mid:var(--${TEINTES[c][1]}-mid)`;
  const [r, v, b] = [1, 3, 5].map(i => { const n = parseInt(c.slice(i, i + 2), 16) / 255; return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4; });
  return `--mid:${c};--txt:${0.2126 * r + 0.7152 * v + 0.0722 * b > 0.2 ? 'var(--encre-fixe)' : 'white'}`;
}
const boutonRdv = (x, cls = '', style = '', poignee = '') => `<button type="button" class="rdv ${cls}" style="${teinte(x.couleur)};${style}" data-act="voirRdv" data-id="${x.id}" aria-label="${esc(`${x.titre}, ${horaire(x)}${x.lieu ? ', ' + x.lieu : ''}`)}"><span class="rdv-h num">${x.debut}</span><b>${esc(x.titre)}</b>${x.lieu ? `<span class="rdv-lieu">${esc(x.lieu)}</span>` : ''}${poignee}</button>`;

// Une tâche datée est montrée telle quelle, sans copie : la cocher ou la déplacer ici la change partout
const tachesLe = k => etat.taches.filter(x => x.date === k).sort((a, b) => !!a.faite - !!b.faite || b.important - a.important || a.titre.localeCompare(b.titre));
const boutonTache = x => `<button type="button" class="rdv etiquette tache${x.faite ? ' faite' : ''}" data-act="voirTache" data-id="${x.id}" aria-label="${esc(`Tâche${x.faite ? ' faite' : ''} : ${x.titre}`)}"><i class="tache-case"></i><b>${esc(x.titre)}</b></button>`;
const prevuLe = k => { const r = rdvsDu(k).length, t = tachesLe(k).length; return [r && pl(r, 'rendez-vous', 'rendez-vous'), t && pl(t, 'tâche')].filter(Boolean).join(' et '); };

const calendrier = (() => {
  const VUES = { jour: 'Jour', semaine: 'Semaine', mois: 'Mois' }, PAS = 15;
  let mode = 'mois', date = null; // date nulle : aujourd'hui
  let memo = null, mouvement = null, viser = null, depart = null; // de quoi animer le prochain rendu
  const ici = () => date || aujourdhui();
  const chercher = id => trouver('rdvs', id) || trouver('taches', id), estTache = x => 'faite' in x;
  const poserDate = k => { date = k === aujourdhui() ? null : k; };

  // ---- Rendu
  // Les rendez-vous qui se chevauchent se partagent la largeur
  function ranger(l) {
    const tout = []; let groupe = [], fin = 0;
    const clore = () => {
      const cols = [];
      for (const x of groupe) { let c = cols.findIndex(f => f <= x.a); if (c < 0) c = cols.length; cols[c] = x.b; x.c = c; }
      for (const x of groupe) tout.push({ ...x, n: cols.length }); groupe = [];
    };
    for (const r of l) {
      const a = enMinutes(r.debut), b = a + Math.max(r.duree, 26); // hauteur minimale lisible
      if (a >= fin) clore();
      groupe.push({ r, a, b }); fin = Math.max(fin, b);
    }
    clore(); return tout;
  }
  const bloc = ({ r, a, c, n }) => boutonRdv(r, `bloc${r.duree < 45 ? ' bref' : r.duree < 60 ? ' moyen' : ''}`, `--a:${a};--d:${r.duree};--c:${c};--n:${n}`, '<span class="rdv-poignee" aria-hidden="true"></span>');
  const enTete = k => { const l = [...rdvsDu(k), ...tachesLe(k)], t = aujourdhui(); return `<button type="button" class="cal-jour${k === t ? ' ici' : ''}" data-act="calJour" data-date="${k}" data-jour="${k}" ${k === ici() ? 'aria-current="date"' : ''} aria-label="${dateFr(k, { weekday: 'long', day: 'numeric', month: 'long' })}, ${prevuLe(k) || 'rien de prévu'}"><span>${dateFr(k, { weekday: 'short' }).replace('.', '')}</span><b class="num">${+k.slice(8)}</b><span class="cal-points">${l.slice(0, 4).map(x => `<i ${estTache(x) ? 'class="point-tache"' : `style="${teinte(x.couleur)}"`}></i>`).join('')}</span></button>`; };
  function grilleHeures(jours) {
    return `<div class="cal-defile" tabindex="0" role="region" aria-label="Heures de la journée" style="--cols:${jours.length}">
      <div class="cal-haut"><div class="cal-tetes">${semaineDe(ici()).map(enTete).join('')}</div>
        <div class="cal-longs"><span>Journée</span>${jours.map(k => `<div class="cal-long" data-jour="${k}">${rdvsDu(k).filter(x => !x.debut).map(x => boutonRdv(x, 'etiquette')).join('')}${tachesLe(k).map(boutonTache).join('')}</div>`).join('')}</div></div>
      <div class="cal-heures"><div class="cal-echelle num" aria-hidden="true">${Array.from({ length: 23 }, (_, i) => `<span style="--a:${(i + 1) * 60}">${i + 1}\u00a0h</span>`).join('')}</div>
        ${jours.map(k => `<div class="cal-col" data-jour="${k}">${k === aujourdhui() ? '<i class="cal-maintenant"></i>' : ''}${ranger(rdvsDu(k).filter(x => x.debut)).map(bloc).join('')}</div>`).join('')}</div></div>`;
  }
  function grilleMois() {
    const m = ici().slice(0, 7), debut = lundi(m + '-01'), d = lireJour(m + '-01'); d.setMonth(d.getMonth() + 1);
    const semaines = Math.ceil((Math.round((d - lireJour(debut)) / 864e5)) / 7), t = aujourdhui();
    return `<div class="cal-mois"><div class="cal-noms" aria-hidden="true">${semaineDe(t).map(k => `<span>${dateFr(k, { weekday: 'short' }).replace('.', '')}</span>`).join('')}</div>
      <div class="cal-cases">${Array.from({ length: semaines * 7 }, (_, i) => {
        const k = decaler(debut, i), r = rdvsDu(k), l = [...r, ...tachesLe(k)], n = l.length > 4 ? 3 : 4;
        if (l.length > n && r.length >= n && l.length > r.length) l.splice(n - 1, 0, ...l.splice(r.length, 1)); // toujours une tâche visible, même un jour chargé
        return `<div class="cal-case${k.startsWith(m) ? '' : ' hors'}${k === t ? ' ici' : ''}" data-jour="${k}"><button type="button" class="cal-num num" data-act="calJour" data-date="${k}" aria-label="Voir le ${dateFr(k, { weekday: 'long', day: 'numeric', month: 'long' })}">${+k.slice(8)}</button>${l.slice(0, n).map(x => estTache(x) ? boutonTache(x) : boutonRdv(x, 'etiquette')).join('')}${l.length > n ? `<button type="button" class="cal-suite" data-act="calJour" data-ou="suite" data-date="${k}" aria-label="Voir toute la journée, ${l.length - n} de plus">+${l.length - n}</button>` : ''}</div>`;
      }).join('')}</div></div>`;
  }
  function titre() {
    const k = ici(), s = semaineDe(k), an = { day: 'numeric', month: 'long', year: 'numeric' };
    if (mode === 'jour') return maj(dateFr(k, { weekday: 'long', day: 'numeric', month: 'long' }));
    if (mode === 'mois') return maj(dateFr(k, { month: 'long', year: 'numeric' }));
    return `${dateFr(s[0], s[0].slice(0, 7) === s[6].slice(0, 7) ? { day: 'numeric' } : { day: 'numeric', month: 'long' })} – ${dateFr(s[6], an)}`;
  }
  function rendu() {
    const n = prevuLe(aujourdhui()), nom = { jour: 'Jour', semaine: 'Semaine', mois: 'Mois' }[mode], f = mode === 'semaine' ? 'e' : '';
    return `${entete('Calendrier', n ? `${n} aujourd’hui.` : 'Rien de prévu aujourd’hui.', `<div class="puces">${bouton('calTache', 'Nouvelle tâche')}${bouton('nouveauRdv', 'Nouveau rendez-vous', '', 'principal')}</div>`)}
    <section class="carte cal" data-vue="${mode}"><header class="cal-tete"><h2 aria-live="polite">${titre()}</h2>
      <div class="cal-nav">${rond('calAller', 'gauche', `${nom} précédent${f}`, 'data-v="-1"')}${bouton('calAujourdhui', 'Aujourd’hui', '', 'petit')}${rond('calAller', 'droite', `${nom} suivant${f}`, 'data-v="1"')}</div>
      <div class="cal-vues" role="group" aria-label="Affichage">${Object.entries(VUES).map(([k, v]) => `<button type="button" data-act="calVue" data-v="${k}" aria-pressed="${k === mode}">${v}</button>`).join('')}</div></header>
      <div class="cal-corps">${mode === 'mois' ? grilleMois() : grilleHeures(mode === 'jour' ? [ici()] : semaineDe(ici()))}</div></section>`;
  }

  // ---- Animations : on relève les positions avant le rendu, puis chaque rendez-vous glisse vers sa nouvelle place
  function relever(z) {
    const c = $('.cal', z); if (!c) { memo = null; return; }
    memo = { mode: c.dataset.vue, top: $('.cal-defile', c)?.scrollTop, places: new Map($$('.rdv', c).map(e => [e.dataset.id, e.getBoundingClientRect()])) };
    if (depart) memo.places.set(depart.id, depart.place);
  }
  function maintenant() { const i = $('.cal-maintenant'), d = new Date(); if (i) i.style.setProperty('--a', d.getHours() * 60 + d.getMinutes()); }
  function poser(z) {
    const c = $('.cal', z); depart = null; if (!c) return;
    c.addEventListener('touchmove', bloquer, { passive: false }); // posé d'avance : ajouté pendant l'appui, le navigateur l'ignorerait
    maintenant();
    const defile = $('.cal-defile', c), corps = $('.cal-corps', c), h = defile && $('.cal-col', c).offsetHeight / 24;
    if (defile) {
      if (memo?.top !== undefined && viser === null) defile.scrollTop = memo.top;
      else if (viser !== null && memo?.top !== undefined && memo.top <= viser / 60 * h && memo.top + defile.clientHeight - 160 > viser / 60 * h) defile.scrollTop = memo.top; // déjà visible
      else {
        const jours = $$('.cal-col', c).map(x => x.dataset.jour), l = etat.rdvs.filter(x => x.debut && jours.includes(x.date)).map(x => enMinutes(x.debut));
        const m = viser ?? Math.min(jours.includes(aujourdhui()) ? new Date().getHours() * 60 : 8 * 60, ...l);
        defile.scrollTop = Math.max(0, (m / 60 - 0.75) * h);
      }
    }
    const mv = mouvement, vieux = memo?.places; mouvement = viser = null;
    if (calme()) return;
    const doux = { duration: 340, easing: 'cubic-bezier(.22,1,.36,1)' };
    if (mv?.sens) { corps.animate([{ opacity: 0, transform: `translateX(${mv.sens * 56}px)` }, { opacity: 1, transform: 'none' }], doux); return; }
    if (mv?.zoom) { // on entre dans la case du jour, ou on en ressort
      const b = corps.getBoundingClientRect(), r = mv.zoom === 'sortir' ? $(`.cal-case[data-jour="${ici()}"]`, c)?.getBoundingClientRect() : mv.place;
      if (r) corps.style.transformOrigin = `${r.left + r.width / 2 - b.left}px ${r.top + r.height / 2 - b.top}px`;
      corps.animate([{ opacity: 0, transform: `scale(${mv.zoom === 'sortir' ? 1.7 : 0.45})` }, { opacity: 1, transform: 'none' }], doux); return;
    }
    $$('.rdv', c).forEach((e, i) => {
      const a = vieux?.get(e.dataset.id), r = e.getBoundingClientRect();
      if (!a) e.animate([{ opacity: 0, transform: 'scale(.8)' }, { opacity: 1, transform: 'none' }], { duration: 300, delay: vieux ? 0 : Math.min(i * 22, 400), fill: 'backwards', easing: 'cubic-bezier(.34,1.56,.64,1)' });
      else if (Math.abs(a.left - r.left) + Math.abs(a.top - r.top) > 2) e.animate([{ transform: `translate(${a.left - r.left}px,${a.top - r.top}px)`, zIndex: 5 }, { transform: 'none', zIndex: 5 }], doux);
    });
  }
  setInterval(maintenant, 30000);

  // ---- Navigation
  function aller(sens) {
    if (mode === 'mois') { const d = lireJour(ici().slice(0, 7) + '-01'); d.setMonth(d.getMonth() + sens); const k = cleJour(d); poserDate(k.slice(0, 7) === aujourdhui().slice(0, 7) ? aujourdhui() : k); }
    else poserDate(decaler(ici(), sens * (mode === 'jour' ? 1 : 7)));
    mouvement = { sens }; rendre();
  }
  function ouvrirJour(k, el) {
    const place = el?.closest('.cal-case, .cal-jour')?.getBoundingClientRect(), avant = ici();
    mouvement = mode === 'jour' ? (k === avant ? null : { sens: k > avant ? 1 : -1 }) : { zoom: 'entrer', place };
    mode = 'jour'; poserDate(k); rendre();
  }

  // ---- Changer un rendez-vous, avec annulation
  const quand = x => `${dateFr(x.date, { weekday: 'long', day: 'numeric', month: 'long' })}${estTache(x) ? '' : x.debut ? ` à ${x.debut}` : ', toute la journée'}`;
  function modifier(id, champs, texte) {
    const x = chercher(id); if (!x) return;
    const ancien = Object.fromEntries(Object.keys(champs).map(c => [c, x[c]]));
    if (Object.keys(champs).every(c => champs[c] === x[c])) return;
    Object.assign(x, champs); changer();
    dire(texte(x), () => { const y = chercher(id); if (y) { Object.assign(y, ancien); changer(); } });
  }
  const deplacer = (id, champs) => modifier(id, champs, x => `${estTache(x) ? 'Tâche déplacée' : 'Déplacé'} au ${quand(x)}.`);

  // ---- Glisser : tout de suite à la souris, après un appui long au doigt pour laisser défiler la page
  let g = null; // le geste en cours
  document.addEventListener('pointerdown', e => {
    const el = e.target.closest?.('.cal .rdv'); if (!el || e.button || g) return;
    const x = chercher(el.dataset.id); if (!x) return;
    const r = el.getBoundingClientRect(), etirer = !!e.target.closest('.rdv-poignee');
    g = { id: x.id, el, pointeur: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, dx: e.clientX - r.left, dy: e.clientY - r.top, r, etirer, actif: false, tactile: e.pointerType !== 'mouse' };
    if (g.tactile && !etirer) g.minuteur = setTimeout(() => { if (g && !g.actif) { demarrer(); navigator.vibrate?.(12); } }, 260);
  });
  const bloquer = e => { if (g && (g.actif || g.etirer)) e.preventDefault(); };
  function demarrer() {
    const x = chercher(g.id); if (!x) return finir(false);
    g.actif = true; clearTimeout(g.minuteur); document.body.classList.add('cal-glisse');
    g.fantome = document.createElement('div'); g.fantome.className = `rdv fantome${estTache(x) ? ' tache' : ''}`; if (!estTache(x)) g.fantome.style.cssText = teinte(x.couleur);
    g.fantome.innerHTML = `<span class="rdv-h num"></span><b>${esc(x.titre)}</b>`;
    g.boucle = requestAnimationFrame(pas);
  }
  function pas() { if (!g?.actif) return; defiler(); suivre(); g.boucle = requestAnimationFrame(pas); }
  function defiler() {
    const d = $('.cal-defile');
    if (!d) { if (g.y < 30) scrollBy(0, -9); else if (g.y > innerHeight - 30) scrollBy(0, 9); }
    else { const haut = $('.cal-haut', d).getBoundingClientRect().bottom, bas = Math.min(innerHeight, d.getBoundingClientRect().bottom); if (g.y > bas - 44) d.scrollTop += 9; else if (g.y > haut && g.y < haut + 36) d.scrollTop -= 9; }
    // S'arrêter sur une flèche change de mois, de semaine ou de jour sans lâcher le rendez-vous
    const f = g.etirer ? null : document.elementFromPoint(g.x, g.y)?.closest('[data-act="calAller"]'), v = f?.dataset.v;
    if (v !== g.fleche) { g.fleche = v; g.depuis = performance.now(); }
    else if (v && performance.now() - g.depuis > 600) { g.depuis = performance.now() + 250; aller(+v); }
  }
  function suivre() {
    const x = chercher(g.id); if (!x) return finir(false);
    const f = g.fantome, sous = document.elementFromPoint(g.x, g.y); let cible = null, zone = null;
    for (const e of $$(`.cal .rdv[data-id="${CSS.escape(g.id)}"]`)) e.classList.add('parti');
    if (g.etirer) {
      zone = $(`.cal-col[data-jour="${x.date}"]`); if (!zone) return finir(false);
      const a = enMinutes(x.debut), r = zone.getBoundingClientRect(), fin = Math.round((g.y - r.top) / r.height * 1440 / PAS) * PAS;
      cible = { duree: Math.min(1440, Math.max(a + PAS, fin)) - a };
    } else {
      zone = sous?.closest('.cal [data-jour]');
      if (zone && estTache(x)) cible = { date: zone.dataset.jour }; // une tâche a un jour, pas d'heure
      else if (zone?.matches('.cal-col')) {
        const r = zone.getBoundingClientRect(), prise = g.el.matches('.bloc') ? Math.min(g.dy, x.duree / 1440 * r.height) : 12;
        cible = { date: zone.dataset.jour, debut: enHeure(Math.min(1440 - Math.min(x.duree, 1425), Math.max(0, Math.round((g.y - prise - r.top) / r.height * 1440 / PAS) * PAS))) };
        cible.duree = Math.min(x.duree, 1440 - enMinutes(cible.debut));
      } else if (zone) cible = zone.matches('.cal-long') ? { date: zone.dataset.jour, debut: '' } : { date: zone.dataset.jour };
    }
    for (const e of $$('.cal .survole')) if (e !== zone) e.classList.remove('survole');
    zone?.classList.add('survole');
    const y = { ...x, ...cible }, dansGrille = zone?.matches('.cal-col') && !estTache(x);
    f.classList.toggle('bloc', !!dansGrille); f.classList.toggle('bref', !!dansGrille && y.duree < 45);
    if (dansGrille) { // il se cale sur la grille, au quart d'heure
      if (f.parentElement !== zone) zone.append(f);
      f.style.left = f.style.top = f.style.width = ''; for (const [k, v] of [['--a', enMinutes(y.debut)], ['--d', y.duree], ['--c', 0], ['--n', 1]]) f.style.setProperty(k, v);
    } else { // sinon il suit le pointeur
      if (f.parentElement !== document.body) document.body.append(f);
      const l = Math.max(130, Math.min(g.r.width, 190)); f.style.width = l + 'px'; f.style.left = g.x - Math.min(g.dx, l - 12) + 'px'; f.style.top = g.y - 14 + 'px';
    }
    $('.rdv-h', f).textContent = dansGrille ? horaire(y) : y.debut || '';
    g.cible = cible;
  }
  function finir(garder) {
    const h = g; if (!h) return; g = null;
    clearTimeout(h.minuteur); cancelAnimationFrame(h.boucle);
    if (!h.actif) return;
    document.body.classList.remove('cal-glisse');
    const place = h.fantome.isConnected ? h.fantome.getBoundingClientRect() : null; h.fantome.remove();
    for (const e of $$('.cal .survole, .cal .parti')) e.classList.remove('survole', 'parti');
    const avaler = e => { e.stopPropagation(); e.preventDefault(); }; // ce relâchement n'est pas un clic
    addEventListener('click', avaler, { capture: true, once: true }); setTimeout(() => removeEventListener('click', avaler, true), 60);
    if (!garder || !h.cible) return;
    if (place) depart = { id: h.id, place };
    if (h.etirer) modifier(h.id, h.cible, x => `${x.titre} : ${horaire(x)}.`); else deplacer(h.id, h.cible);
    depart = null;
  }
  document.addEventListener('pointermove', e => {
    if (!g || e.pointerId !== g.pointeur) return;
    g.x = e.clientX; g.y = e.clientY;
    if (g.actif || Math.hypot(g.x - g.x0, g.y - g.y0) < 6) return;
    if (g.tactile && !g.etirer) finir(false); else demarrer(); // au doigt, bouger avant l'appui long = faire défiler
  });
  document.addEventListener('pointerup', e => { if (g && e.pointerId === g.pointeur) { if (g.actif) { g.x = e.clientX; g.y = e.clientY; suivre(); } finir(true); } });
  document.addEventListener('pointercancel', e => { if (g && e.pointerId === g.pointeur) finir(false); });
  document.addEventListener('contextmenu', e => { if (g?.tactile) e.preventDefault(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && g?.actif) finir(false); });

  // Toucher un créneau libre crée un rendez-vous à cette heure ; une case du mois ouvre sa journée
  document.addEventListener('click', e => {
    if (e.target.closest('button')) return;
    const col = e.target.closest('.cal-col'), long = e.target.closest('.cal-long'), k = e.target.closest('.cal-case');
    if (col) { const r = col.getBoundingClientRect(); fiches.rdv(null, { date: col.dataset.jour, debut: enHeure(Math.min(1410, Math.floor((e.clientY - r.top) / r.height * 48) * 30)) }); }
    else if (long) fiches.rdv(null, { date: long.dataset.jour, debut: '' });
    else if (k) ouvrirJour(k.dataset.jour, k);
  });
  // Couleur libre : le nuancier remplit et coche la dernière pastille
  document.addEventListener('input', e => {
    if (!e.target.matches('.teinte-libre [type=color]')) return;
    const l = e.target.closest('.teinte-libre'), r = $('[type=radio]', l); r.value = e.target.value; r.checked = true; l.style.cssText = teinte(e.target.value);
  });

  function voir(x) {
    ouvrir(`${tete(x.titre)}<div class="rdv-fiche"><p class="rdv-quand"><i style="${teinte(x.couleur)}"></i>${maj(dateFr(x.date, { weekday: 'long', day: 'numeric', month: 'long' }))}<span class="num">${horaire(x)}</span></p>${x.lieu ? `<p>${esc(x.lieu)}</p>` : ''}${x.note ? `<p class="rdv-note">${esc(x.note)}</p>` : ''}
      <h3>Déplacer</h3><div class="puces">${x.debut ? bouton('bougerRdv', '30 min plus tôt', `data-id="${x.id}" data-v="-30"`) + bouton('bougerRdv', '30 min plus tard', `data-id="${x.id}" data-v="30"`) : ''}${bouton('bougerRdv', 'Jour suivant', `data-id="${x.id}" data-v="j1"`)}${bouton('bougerRdv', 'Semaine suivante', `data-id="${x.id}" data-v="j7"`)}</div>
      <h3>Couleur</h3><div class="teintes">${Object.entries(TEINTES).map(([k, [n]]) => `<button type="button" class="teinte" style="${teinte(k)}" data-act="teindreRdv" data-id="${x.id}" data-v="${k}" aria-pressed="${k === x.couleur}" aria-label="${n}" title="${n}"></button>`).join('')}</div>
      <footer class="boite-pied">${bouton('supprimerRdv', 'Supprimer', `data-id="${x.id}"`, 'danger')}${bouton('editerRdv', 'Modifier', `data-id="${x.id}"`, 'principal')}</footer></div>`);
  }

  function voirTache(x) {
    ouvrir(`${tete(x.titre)}<div class="rdv-fiche"><p class="rdv-quand"><i class="point-tache"></i>${maj(dateFr(x.date, { weekday: 'long', day: 'numeric', month: 'long' }))}</p><p>${x.faite ? 'Tâche terminée.' : x.important ? 'Tâche importante, à faire.' : 'Tâche à faire.'}</p>
      <h3>Déplacer</h3><div class="puces">${bouton('bougerRdv', 'Jour suivant', `data-id="${x.id}" data-v="j1"`)}${bouton('bougerRdv', 'Semaine suivante', `data-id="${x.id}" data-v="j7"`)}</div>
      <footer class="boite-pied">${bouton('editerTache', 'Modifier', `data-id="${x.id}"`)}${bouton('finirTache', x.faite ? 'Remettre à faire' : 'C’est fait', `data-id="${x.id}"`, 'principal')}</footer></div>`);
  }

  return {
    rendu, relever, poser,
    // Jour proposé pour un nouveau rendez-vous : celui qu'on regarde
    jourPropose: () => pageCourante() === 'calendrier' ? ici() : aujourdhui(),
    montrer(x) { if (pageCourante() !== 'calendrier') return; const k = ici(); if (mode === 'mois' ? k.slice(0, 7) !== x.date.slice(0, 7) : mode === 'jour' ? k !== x.date : lundi(k) !== lundi(x.date)) poserDate(x.date); viser = x.debut ? enMinutes(x.debut) : null; },
    actions: {
      calVue(e) { const v = e.dataset.v; if (v === mode) return; mouvement = { zoom: v === 'mois' || (v === 'semaine' && mode === 'jour') ? 'sortir' : 'entrer', place: $(`.cal-case[data-jour="${ici()}"], .cal-jour[data-jour="${ici()}"]`)?.getBoundingClientRect() }; mode = v; rendre(); },
      calAller: e => aller(+e.dataset.v),
      calAujourdhui() { const k = ici(), t = aujourdhui(); if (k !== t) mouvement = { sens: t > k ? 1 : -1 }; date = null; const d = new Date(); viser = d.getHours() * 60; rendre(); },
      calJour: e => ouvrirJour(e.dataset.date, e),
      voirRdv: e => voir(trouver('rdvs', e.dataset.id)),
      voirTache: e => voirTache(trouver('taches', e.dataset.id)),
      calTache: () => fiches.tache(null, ici()),
      finirTache(e) { const { id } = e.dataset, { faite } = trouver('taches', id); fermer(); modifier(id, { faite: faite ? '' : aujourdhui() }, x => `${x.titre} : ${x.faite ? 'c’est fait' : 'à faire'}.`); },
      editerRdv: e => fiches.rdv(trouver('rdvs', e.dataset.id)),
      nouveauRdv: () => fiches.rdv(),
      supprimerRdv(e) { fermer(); retirer('rdvs', e.dataset.id, 'Rendez-vous supprimé.'); },
      teindreRdv(e) { fermer(); modifier(e.dataset.id, { couleur: e.dataset.v }, () => `Couleur changée : ${TEINTES[e.dataset.v][0].toLowerCase()}.`); },
      bougerRdv(e) {
        const x = chercher(e.dataset.id), v = e.dataset.v; fermer();
        const c = v[0] === 'j' ? { date: decaler(x.date, +v.slice(1)) } : { debut: enHeure(Math.min(1440 - x.duree, Math.max(0, enMinutes(x.debut) + +v))) };
        calendrier.montrer({ ...x, ...c }); deplacer(x.id, c);
      },
    },
  };
})();
