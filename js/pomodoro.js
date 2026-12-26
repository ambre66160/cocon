// Pomodoro : le minuteur, son décor et ses sons. Les réglages restent sur cet appareil ;
// les sessions terminées vont dans `etat.focus`, avec le reste des données.
const PHASES = { focus: 'Concentration', pause: 'Pause', longue: 'Longue pause' };
const minutesFocus = (a, b) => somme(etat.focus.filter(x => x.date >= a && x.date <= b), x => x.minutes);
const duree = m => m < 60 ? `${fmt(m, 0)} min` : `${Math.floor(m / 60)} h${m % 60 ? ' ' + String(Math.round(m % 60)).padStart(2, '0') : ''}`;

const pomodoro = (() => {
  const CLE_POMO = 'cocon-pomodoro', TAILLE_FOND = [1920, 1280];
  let p, panneauOuvert = '', defil = 0, titre = '', affiche = '', muet = false; // muet : son coupé exprès pendant cette visite
  const borne = (x, a, b, d) => Number.isFinite(+x) && x !== null && x !== '' ? Math.min(b, Math.max(a, +x)) : d;
  function lire() {
    let b; try { b = JSON.parse(localStorage.getItem(CLE_POMO)); } catch { /* illisible : réglages de départ */ } b = b && typeof b === 'object' ? b : {};
    const photos = (Array.isArray(b.photos) ? b.photos : []).filter(x => typeof x === 'string' && /^(img:[\w-]+|data:image\/jpeg;base64,[\w+/=]+)$/.test(x)), vol = {};
    for (const k of ['musique', ...Object.keys(AMBIANCES)]) vol[k] = borne(b.vol?.[k], 0, 1, 0.6);
    p = { focus: borne(b.focus, 1, 180, 25), pause: borne(b.pause, 1, 60, 5), longue: borne(b.longue, 1, 90, 15), cycles: Math.round(borne(b.cycles, 1, 12, 4)), auto: !!b.auto, carillon: b.carillon !== false,
      phase: Object.hasOwn(PHASES, b.phase) ? b.phase : 'focus', faits: Math.round(borne(b.faits, 0, 12, 0)), fin: borne(b.fin, 0, 1e15, 0), total: borne(b.total, 1, 180, 0), reste: 0,
      decor: Object.hasOwn(decors.LISTE, b.decor) || photos.includes(b.decor) ? b.decor : 'pluie', photos, tache: typeof b.tache === 'string' ? b.tache : '',
      actifs: (Array.isArray(b.actifs) ? b.actifs : []).filter(x => Object.hasOwn(AMBIANCES, x)), musique: Object.hasOwn(MUSIQUES, b.musique) ? b.musique : '', vol };
    p.total ||= p[p.phase]; p.reste = borne(b.reste, 0, p.total * 6e4, p.total * 6e4);
  }
  const garder = () => { try { localStorage.setItem(CLE_POMO, JSON.stringify(p)); return true; } catch { return false; } };
  const ici = () => pageCourante() === 'pomodoro', enMarche = () => p.fin > 0, reste = () => enMarche() ? Math.max(0, p.fin - Date.now()) : p.reste;
  const texte = () => { const s = Math.ceil(reste() / 1000); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
  function poserPhase(phase, lancer = false) { p.phase = phase; p.total = p[phase]; p.reste = p.total * 6e4; p.fin = lancer ? Date.now() + p.reste : 0; }

  function finir(manque = false) { // manque : la fin est passée pendant que l'application était fermée
    const etait = p.phase, fin = p.fin, id = 'f' + fin.toString(36);
    if (etait === 'focus') {
      if (!etat.focus.some(x => x.id === id)) etat.focus.push({ id, date: cleJour(new Date(fin)), minutes: p.total }); // deux onglets ouverts : une seule session
      p.faits = Math.min(p.cycles, p.faits + 1); poserPhase(p.faits >= p.cycles ? 'longue' : 'pause', p.auto && !manque);
    } else { if (etait === 'longue') p.faits = 0; poserPhase('focus', p.auto && !manque); }
    garder(); const ok = etait !== 'focus' || enregistrer(); if (manque) return;
    if (p.carillon) sons.carillon(etait !== 'focus');
    if (ici()) rendre(); // ailleurs, on ne redessine rien : quelqu'un écrit peut-être
    dire(!ok ? 'Impossible d’enregistrer cette session : le stockage du navigateur est plein ou bloqué.' : etait === 'focus' ? `Session terminée. ${p.phase === 'longue' ? 'Tu as mérité une longue pause.' : 'Prends une pause.'}` : 'La pause est finie. On s’y remet ?');
  }

  // ---- Affichage du temps, sans redessiner la page
  const bulle = Object.assign(document.createElement('a'), { id: 'pomo-bulle', href: '#pomodoro', hidden: true }); document.body.append(bulle);
  // La carte de l'accueil : le minuteur sans son décor
  const etatCarte = () => `${p.phase}-${enMarche()}-${p.faits}`;
  function corpsCarte() {
    const marche = enMarche(), entame = p.reste < p.total * 6e4, son = p.musique || p.actifs.length;
    return `<p class="discret">${PHASES[p.phase]}, ${p.faits} sur ${pl(p.cycles, 'session')} avant la longue pause</p><p class="grand geant num" data-pomo-temps role="timer">${texte()}</p>${barre('pomo-carte', 1 - reste() / (p.total * 6e4), 'Avancement')}
      <div class="puces bas"><button type="button" class="btn principal" data-act="pomoLancer">${marche ? 'Mettre en pause' : entame ? 'Reprendre' : 'Commencer'}</button><span>${rond('pomoRecommencer', 'recommencer', 'Remettre à zéro', marche || entame ? '' : 'disabled')}${rond('pomoPasser', 'passer', 'Passer à la suite')}${son ? rond('pomoMuet', sons.joue() ? 'son' : 'muet', sons.joue() ? 'Couper le son' : 'Lancer le son') : ''}${rond('pomoReglages', 'reglages', 'Régler les durées')}</span></div>`;
  }
  function battreCarte(t) { // on ne touche qu'à la carte : quelqu'un écrit peut-être dans le journal, juste en dessous
    const z = $('.pomo-carte'); if (!z) return;
    if (z.dataset.etat !== etatCarte()) { const a = z.contains(document.activeElement) && document.activeElement.dataset.act; z.dataset.etat = etatCarte(); z.innerHTML = corpsCarte(); if (a) $(`[data-act="${a}"]`, z)?.focus({ preventScroll: true }); return; }
    $('[data-pomo-temps]', z).textContent = t; $('.barre i', z).style.setProperty('--v', 1 - reste() / (p.total * 6e4));
  }
  function battre() {
    if (enMarche() && Date.now() >= p.fin) finir();
    const t = texte(), cle = t + p.phase + enMarche() + ici(); if (cle === affiche) return; affiche = cle;
    document.title = enMarche() ? `${t} · ${PHASES[p.phase]}` : titre;
    const z = $('.pomo-temps'); if (z) { z.textContent = t; $('.pomo-avance i').style.setProperty('--v', 1 - reste() / (p.total * 6e4)); }
    battreCarte(t);
    bulle.hidden = !enMarche() || ici(); bulle.innerHTML = `${ico('pomodoro')}<span class="num">${t}</span><span class="visually-hidden">${PHASES[p.phase]}, revenir au Pomodoro</span>`;
  }

  // ---- Panneaux
  const curseur = (id, nom, actif) => `<input type="range" class="volume" min="0" max="1" step="0.05" value="${p.vol[id]}" data-volume="${id}" aria-label="Volume : ${nom}" ${actif ? '' : 'disabled'}>`;
  const tuileDecor = (id, nom, img, cls = '') => `<button type="button" class="decor ${cls}" data-act="pomoDecor" data-v="${esc(id.startsWith('data:') ? 'n' + p.photos.indexOf(id) : id)}" aria-pressed="${p.decor === id}"><img src="${esc(img)}" alt=""><span>${nom}</span></button>`;
  const PANNEAUX = {
    decor: () => `<div class="decors">${Object.entries(decors.LISTE).map(([id, d]) => tuileDecor(id, d.nom, decors.vignette(id), id === 'chambreNuit' ? 'nocturne' : '')).join('')}${p.photos.map((r, i) => tuileDecor(r, `Ma photo${p.photos.length > 1 ? ' ' + (i + 1) : ''}`, images.lire(r))).join('')}</div>
      <div class="puces">${bouton('pomoPhotos', 'Ajouter mes photos')}${p.photos.includes(p.decor) ? bouton('pomoRetirerPhoto', 'Retirer cette photo') : ''}</div>`,
    sons: () => { const un = p.musique || p.actifs.length; return `<h3>Musique</h3><div class="puces">${Object.entries(MUSIQUES).map(([id, n]) => `<button type="button" class="btn petit" data-act="pomoMusique" data-v="${id}" aria-pressed="${p.musique === id}">${n}</button>`).join('')}<button type="button" class="btn petit" data-act="pomoFichiers" aria-pressed="${p.musique === 'perso'}">Mes fichiers</button></div>
      ${curseur('musique', 'musique', p.musique)}${p.musique === 'perso' ? `<p class="discret">${pl(sons.morceaux(), 'morceau', 'morceaux')} en boucle, à rechoisir à la prochaine visite.</p>` : ''}
      <h3>Ambiance</h3><ul class="ambiances">${Object.entries(AMBIANCES).map(([id, n]) => { const on = p.actifs.includes(id); return `<li><button type="button" class="btn petit" data-act="pomoSon" data-v="${id}" aria-pressed="${on}">${n}</button>${curseur(id, n, on)}</li>`; }).join('')}</ul>
      ${un ? bouton('pomoMuet', sons.joue() ? 'Couper le son' : 'Lancer le son') : '<p class="discret">Mélange autant d’ambiances que tu veux.</p>'}`; },
  };
  function tache() {
    const choisie = etat.taches.find(x => x.id === p.tache), t = aujourdhui();
    if (choisie) return `<div class="pomo-tache${choisie.faite ? ' faite' : ''}">${coche('cocherTache', !!choisie.faite, choisie.titre, `data-id="${choisie.id}"`)}<span>${esc(choisie.titre)}</span>${rond('pomoTache', 'croix', 'Choisir une autre tâche')}</div>`;
    const l = etat.taches.filter(x => !x.faite).sort((a, b) => (a.date || '9').localeCompare(b.date || '9') || b.important - a.important); if (!l.length) return '';
    return `<div class="pomo-tache"><label class="visually-hidden" for="pomo-choix">Sur quoi travailles-tu ?</label><select id="pomo-choix"><option value="">Sur quoi travailles-tu ?</option>${l.slice(0, 60).map(x => `<option value="${x.id}">${esc(x.titre)}${x.date && x.date <= t ? ' (aujourd’hui)' : ''}</option>`).join('')}</select></div>`;
  }
  function rendu() {
    const t = aujourdhui(), n = etat.focus.filter(x => x.date === t).length, marche = enMarche(), plein = document.body.classList.contains('plein'), entame = p.reste < p.total * 6e4, son = p.musique || p.actifs.length;
    return `<section class="pomo" aria-label="Pomodoro"><div class="pomo-fond"></div>
      <header class="pomo-haut"><h1 tabindex="-1">Pomodoro</h1><p>${n ? `${pl(n, 'session')} aujourd’hui, ${duree(minutesFocus(t, t))}` : 'Installe-toi, choisis ton ambiance.'}</p></header>
      <div class="pomo-coeur"><div class="pomo-phases">${Object.entries(PHASES).map(([k, nom]) => `<button type="button" data-act="pomoPhase" data-v="${k}" aria-pressed="${p.phase === k}">${nom}</button>`).join('')}</div>
        <p class="pomo-temps num" role="timer">${texte()}</p><span class="pomo-avance" aria-hidden="true"><i style="--v:${1 - reste() / (p.total * 6e4)}"></i></span>
        <p class="pomo-tours"><span class="visually-hidden">${p.faits} sur ${p.cycles} sessions avant la longue pause</span>${Array.from({ length: p.cycles }, (_, i) => `<i class="${i < p.faits ? 'fait' : ''}"></i>`).join('')}</p>
        <div class="pomo-actions">${rond('pomoRecommencer', 'recommencer', 'Remettre à zéro', marche || entame ? '' : 'disabled')}<button type="button" class="btn principal pomo-go" data-act="pomoLancer">${marche ? 'Mettre en pause' : entame ? 'Reprendre' : 'Commencer'}</button>${rond('pomoPasser', 'passer', 'Passer à la suite')}</div>${tache()}</div>
      <footer class="pomo-bas"><button type="button" class="btn" data-act="pomoPanneau" data-v="decor" aria-expanded="${panneauOuvert === 'decor'}">${ico('image')}<span>Décor</span></button><button type="button" class="btn" data-act="pomoPanneau" data-v="sons" aria-expanded="${panneauOuvert === 'sons'}">${ico('note')}<span>Sons</span></button>
        ${son ? rond('pomoMuet', sons.joue() ? 'son' : 'muet', sons.joue() ? 'Couper le son' : 'Lancer le son') : ''}<span class="pomo-vide"></span>${rond('pomoReglages', 'reglages', 'Régler les durées')}${rond('pomoPlein', plein ? 'reduire' : 'plein', plein ? 'Quitter le plein écran' : 'Plein écran')}</footer>
      ${panneauOuvert ? `<aside class="pomo-panneau" aria-label="${panneauOuvert === 'decor' ? 'Décor' : 'Sons'}"><header class="carte-tete"><h2>${panneauOuvert === 'decor' ? 'Décor' : 'Sons'}</h2>${rond('pomoPanneau', 'croix', 'Fermer', 'data-v=""')}</header>${PANNEAUX[panneauOuvert]()}</aside>` : ''}</section>`;
  }
  const appliquer = () => { if (!garder()) dire('Impossible de garder ces réglages : le stockage du navigateur est plein ou bloqué.'); affiche = ''; rendre(); };
  const accorder = jouer => sons.regler(p, jouer);
  function quitterPlein() { if (!document.body.classList.contains('plein')) return; document.body.classList.remove('plein'); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); }
  function fichiers(accept, suite) { const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.multiple = true; i.onchange = () => { if (i.files.length) suite([...i.files]); }; i.click(); }

  const actions = {
    pomoLancer() { sons.preparer(); if (enMarche()) { p.reste = reste(); p.fin = 0; } else { p.fin = Date.now() + p.reste; if (!muet) accorder(true); } appliquer(); },
    pomoRecommencer() { poserPhase(p.phase); appliquer(); },
    pomoPasser() { if (p.phase === 'longue') p.faits = 0; poserPhase(p.phase === 'focus' ? 'pause' : 'focus', p.auto && enMarche()); appliquer(); },
    pomoPhase(e) { if (e.dataset.v !== p.phase) { poserPhase(e.dataset.v); appliquer(); } },
    pomoPanneau(e) { const v = e.dataset.v, avant = panneauOuvert; panneauOuvert = v === panneauOuvert ? '' : v; defil = 0; rendre(); $(panneauOuvert ? '.pomo-panneau .rond' : `.pomo-bas [data-v="${avant}"]`)?.focus(); },
    pomoDecor(e) { const v = e.dataset.v; p.decor = /^n\d+$/.test(v) ? p.photos[+v.slice(1)] : v; appliquer(); },
    pomoPhotos: () => fichiers('image/*', async l => {
      dire('Ajout des photos…'); let rates = 0; const avant = { photos: [...p.photos], decor: p.decor };
      for (const f of l) try { const r = await images.garder(await reduireImage(f, ...TAILLE_FOND)); p.photos.push(r); p.decor = r; } catch { rates++; }
      taire(); if (!garder()) { Object.assign(p, avant); garder(); rendre(); return dire('Le stockage du navigateur est plein : la photo n’a pas été gardée.'); }
      rendre(); if (rates) dire(`${pl(rates, 'fichier')} impossible${rates > 1 ? 's' : ''} à lire. Essaie une image JPG, PNG ou WebP.`);
    }),
    pomoRetirerPhoto() { const i = p.photos.indexOf(p.decor), [r] = p.photos.splice(i, 1); p.decor = 'pluie'; appliquer(); dire('Photo retirée.', () => { p.photos.splice(i, 0, r); p.decor = r; appliquer(); }); },
    pomoSon(e) { const v = e.dataset.v; p.actifs = p.actifs.includes(v) ? p.actifs.filter(x => x !== v) : [...p.actifs, v]; accorder(p.actifs.includes(v) || sons.joue()); appliquer(); },
    pomoMusique(e) { const v = e.dataset.v; p.musique = p.musique === v ? '' : v; accorder(!!p.musique || sons.joue()); appliquer(); },
    pomoFichiers() { if (p.musique === 'perso') { p.musique = ''; accorder(); return appliquer(); } sons.preparer(); fichiers('audio/*', l => { sons.choisirFichiers(l); p.musique = 'perso'; accorder(true); appliquer(); }); },
    pomoMuet() { muet = sons.joue(); accorder(!muet); rendre(); },
    pomoTache() { p.tache = ''; appliquer(); $('#pomo-choix')?.focus(); },
    pomoPlein() { if (document.body.classList.contains('plein')) quitterPlein(); else { document.body.classList.add('plein'); document.documentElement.requestFullscreen?.().catch(() => {}); } rendre(); }, // sans plein écran du navigateur (iPhone), la scène couvre quand même la page
    pomoReglages: () => formulaire({ titre: 'Durées', valeurs: { ...p, auto: p.auto ? 'oui' : '', carillon: p.carillon ? 'oui' : '' }, champs: [
      { nom: 'focus', label: 'Concentration, minutes', type: 'number', min: 1, max: 180, court: true, requis: true }, { nom: 'pause', label: 'Pause, minutes', type: 'number', min: 1, max: 60, court: true, requis: true },
      { nom: 'longue', label: 'Longue pause, minutes', type: 'number', min: 1, max: 90, court: true, requis: true }, { nom: 'cycles', label: 'Sessions avant elle', type: 'number', min: 1, max: 12, court: true, requis: true },
      { nom: 'auto', label: 'Enchaîner sessions et pauses', type: 'choix', options: [['', 'Je lance moi-même'], ['oui', 'Tout seul']] }, { nom: 'carillon', label: 'Carillon à la fin', type: 'choix', options: [['oui', 'Oui'], ['', 'Non']] }],
      envoi(o) { const change = o[p.phase] !== p[p.phase]; Object.assign(p, o, { auto: o.auto === 'oui', carillon: o.carillon === 'oui' }); p.faits = Math.min(p.faits, p.cycles); if (change && !enMarche()) poserPhase(p.phase); appliquer(); } }),
  };
  // Minuteur déjà lancé avant un rechargement : le premier geste rend le carillon possible
  for (const g of ['click', 'keydown']) document.addEventListener(g, () => { if (enMarche() && p.carillon) sons.preparer(); }, true);
  document.addEventListener('input', e => { const v = e.target.dataset?.volume; if (v) { p.vol[v] = +e.target.value; sons.regler(p); garder(); } });
  document.addEventListener('change', e => { if (e.target.id === 'pomo-choix') { p.tache = e.target.value; appliquer(); } });
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && document.body.classList.contains('plein')) { document.body.classList.remove('plein'); if (ici()) rendre(); } });
  document.addEventListener('keydown', e => { if (e.key !== 'Escape' || boite().open || !ici()) return; if (panneauOuvert) actions.pomoPanneau({ dataset: { v: '' } }); else if (document.body.classList.contains('plein')) { quitterPlein(); rendre(); } });
  addEventListener('storage', e => { if (e.key !== CLE_POMO) return; const { musique } = p; lire(); if (musique === 'perso') p.musique = musique; affiche = ''; sons.regler(p); if (ici()) rendre(); else battre(); }); // autre onglet

  return {
    rendu, actions, enMarche, carte: () => `<div class="pomo-carte" data-etat="${etatCarte()}">${corpsCarte()}</div>`, refs: () => p.photos,
    demarrer() {
      lire(); if (enMarche() && Date.now() >= p.fin) finir(true); sons.regler(p, false);
      // Un « worker » garde la seconde même quand l'onglet est en arrière-plan
      try { const w = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),250)'], { type: 'text/javascript' }))); w.onmessage = battre; w.onerror = () => { w.onerror = null; setInterval(battre, 250); }; } catch { setInterval(battre, 250); }
    },
    poser(z) { // après chaque rendu de la page
      titre = document.title; affiche = ''; const f = $('.pomo-fond', z);
      if (f) { decors.poser(f, p.decor, p.photos.includes(p.decor) ? images.lire(p.decor) : ''); const v = $('.pomo-panneau', z); if (v) { v.scrollTop = defil; v.onscroll = () => { defil = v.scrollTop; }; } } else quitterPlein();
      battre();
    },
    oublier() { sons.regler({ actifs: [], musique: '', vol: {} }, false); try { localStorage.removeItem(CLE_POMO); } catch { /* stockage indisponible */ } lire(); panneauOuvert = ''; },
  };
})();
