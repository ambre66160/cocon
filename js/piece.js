// La chambre : modélisée en mètres dans Blender (media/sources/chambre.py), photographiée le jour, le soir et la nuit, mise en relief ici. Ses objets sont des boutons.
//   anneau et halo de chaque objet = part faite aujourd'hui ; lumière = heure réelle
document.documentElement.classList.add('js');
const graine = s => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
let zoneOuverte = null;

function phaseDuJour(d = new Date()) {
  const h = d.getHours() + d.getMinutes() / 60;
  if (document.documentElement.dataset.theme === 'nuit') return 'nuit';
  return h < 6 || h >= 21 ? 'nuit' : h < 9 ? 'aube' : h < 17 ? 'jour' : 'soir';
}

// Positions en % de l'image, mesurées dans le modèle 3D (js/chambre-plan.js). x, y : la pastille ; cadre : la surface cliquable [gauche, haut, largeur, hauteur]
const BORD = 0.965; // la photo déborde un peu du cadre, pour que le relief ait de quoi glisser
const ZONES = Object.fromEntries(Object.entries({
  repos: { nom: 'Repos', icone: 'lune', teinte: 'bien', domaines: ['bien'] },
  soin: { nom: 'Hygiène', icone: 'goutte', teinte: 'soin', domaines: ['soin'] },
  bureau: { nom: 'À faire', icone: 'taches', teinte: 'taches', domaines: ['taches', 'objectifs', 'budget'] },
  lecture: { nom: 'Lecture', icone: 'lecture', teinte: 'lecture', domaines: ['lecture'] },
  sport: { nom: 'Sport', icone: 'sport', teinte: 'sport', domaines: ['sport'] },
  eau: { nom: 'Eau', icone: 'verre', teinte: 'soin', domaines: [] },
}).map(([id, z]) => {
  const { p, cadre: [g, h, w, t] } = CHAMBRE_PLAN.zones[id], e = v => ((v - 0.5) / BORD + 0.5) * 100, marge = id === 'eau' ? 1.4 : 0;
  return [id, { ...z, x: e(p[0]), y: e(p[1]), cadre: [Math.max(0, e(g) - marge), e(h) - marge * 2, w / BORD * 100 + marge * 2, t / BORD * 100 + marge * 4] }];
}));
// Décalage d'un point quand le pointeur bouge, selon sa distance à la caméra (0,35 : la distance qui reste fixe)
const profondeurDe = w => Math.min(1, Math.max(0, (CHAMBRE_PLAN.prof[1] - w) / (CHAMBRE_PLAN.prof[1] - CHAMBRE_PLAN.prof[0]))) - 0.35;
const placeCouette = (([g, h, d, b]) => { const e = v => ((v - 0.5) / BORD + 0.5) * 100, p = profondeurDe(8.2); return `left:calc(${e(g)}% - var(--cx, 0) * ${p * 3.52}%);top:calc(${e(h)}% - var(--cy, 0) * ${p * 2.28}%);width:${(d - g) / BORD * 100}%;height:${(b - h) / BORD * 100}%`; })(CHAMBRE_PLAN.couette);
const photoChambre = (phase = phaseDuJour()) => `media/chambre${{ soir: '-soir', nuit: '-nuit' }[phase] || ''}.webp`;
function etatZone(z, k) {
  const l = habitudesDu(k).filter(h => ZONES[z].domaines.includes(h.domaine)), j = infosJour(k);
  let fait = l.filter(h => estCochee(h, k)).length, sur = l.length;
  if (z === 'eau') { fait = Math.min(j.eau, etat.profil.eau); sur = etat.profil.eau; }
  if (z === 'repos') { fait += !!j.sommeil + !!j.humeur; sur += 2; }
  if (z === 'bureau') { const f = etat.taches.filter(t => t.faite === k).length; fait += f; sur += f + etat.taches.filter(t => !t.faite && t.date && t.date <= k).length; }
  if (z === 'lecture') { sur++; fait += pagesEntre(k, k) > 0; }
  if (z === 'sport') { sur++; fait += minutesEntre(k, k) > 0 || minutesEntre(decaler(k, -6), k) >= etat.profil.sport; } // semaine déjà bien remplie : le repos compte
  return { l, fait, sur, part: sur ? fait / sur : 0 };
}

function dessinerPiece(k) {
  const l = habitudesDu(k), n = l.filter(h => estCochee(h, k)).length, reste = etat.taches.filter(t => !t.faite && t.date && t.date <= k).length;
  const heure = new Date().getHours(), salut = heure >= 18 || heure < 4 ? 'Bonsoir' : 'Bonjour';
  const phrase = !l.length ? 'Touche un objet de la pièce pour commencer.' : n === l.length ? 'Toutes tes habitudes sont faites. Profite.' : `${pl(n, 'habitude')} sur ${l.length}${reste ? ` et ${pl(reste, 'tâche')} à faire` : ''}.`;
  const zo = ZONES[zoneOuverte];
  return `<section class="piece${zo ? ' approche' : ''}" data-phase="${phaseDuJour()}" aria-label="Ma chambre">
    <div class="piece-vue"><div class="piece-scene" ${zo ? `style="transform-origin:${zo.x}% ${zo.y}%"` : ''}><div class="piece-media"></div><div class="mini-place"></div><span class="couette" style="${placeCouette}"></span><span class="ambiance"></span>
      ${Object.entries(ZONES).map(([id, z]) => { const { fait, sur, part } = etatZone(id, k), [g, h, w, t] = z.cadre; return `<span class="halo" data-halo="${id}" data-v="${part}" style="left:${z.x}%;top:${z.y}%;opacity:${part}"></span>
      <button type="button" class="zone d-${z.teinte}${part === 1 ? ' finie' : ''}" data-act="zone" data-id="${id}" style="left:${g}%;top:${h}%;width:${w}%;height:${t}%;--px:${(z.x - g) / w * 100}%;--py:${(z.y - h) / t * 100}%" aria-label="${z.nom}${sur ? `, ${fait} sur ${sur}` : ''}"><span class="pastille"><svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="21"/>${part ? `<circle class="tour" cx="24" cy="24" r="21" pathLength="100" stroke-dasharray="${part * 100} 200" transform="rotate(-90 24 24)"/>` : ''}</svg>${ico(z.icone)}</span><span class="zone-nom">${z.nom}</span></button>`; }).join('')}
    </div></div>
    <header class="piece-tete"><h1 tabindex="-1">${salut}${etat.profil.nom ? ' ' + esc(etat.profil.nom) : ''}</h1><p class="piece-date">${maj(dateFr(k, { weekday: 'long', day: 'numeric', month: 'long' }))}</p><p aria-live="polite">${phrase}</p></header>
    <button type="button" class="rond piece-pause" data-act="figer" aria-pressed="${etat.profil.fige}" aria-label="Figer l’animation" title="${etat.profil.fige ? 'Relancer l’animation' : 'Figer l’animation'}">${ico(etat.profil.fige ? 'lecteur' : 'pause')}</button>
  </section>`;
}

// ---- Relief : la photo est déformée selon la carte de profondeur quand le pointeur bouge ; les rideaux et les feuilles bougent un peu tout seuls
const media = (() => {
  let boite, photo, gl, un, tPhoto, tProf, source = '', prete = false, vu = true, demande = 0, dernier = 0, temps = 0;
  const cam = { x: 0, y: 0, vx: 0, vy: 0, bx: 0, by: 0 };
  const VS = 'attribute vec2 p;varying vec2 u;void main(){u=p*.5+.5;gl_Position=vec4(p,0.,1.);}';
  const FS = `precision highp float;varying vec2 u;uniform sampler2D v,d;uniform vec2 c;uniform float t;
    float grain(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
    void main(){vec2 q=(u-.5)*${BORD}+.5,o=q;for(int i=0;i<4;i++)o=q+c*(texture2D(d,o).r-.35);
      vec3 m=texture2D(d,o).rgb;float bas=smoothstep(.86,.45,o.y);
      o.x+=m.g*bas*(sin(t*.7+o.y*5.+o.x*18.)*.0022+sin(t*1.3+o.x*40.)*.0009);o+=m.b*vec2(sin(t*.9+o.x*30.),cos(t*1.1+o.y*26.))*.0011;
      vec3 k=texture2D(v,o).rgb;
      for(int i=0;i<14;i++){float f=float(i);vec2 a=vec2(fract(grain(vec2(f,1.))+t*.004*(grain(vec2(f,3.))-.3)+sin(t*.2+f)*.01),fract(grain(vec2(f,2.))+t*.006*(.4+grain(vec2(f,4.)))));vec2 e=(u-a)*vec2(1.7778,1.);k+=vec3(1.,.86,.62)*smoothstep(.0028,.0,length(e))*.28*(.5+.5*sin(t*.8+f*2.))*smoothstep(.0,.15,a.y)*smoothstep(1.,.8,a.y);} // poussières dans la lumière
      gl_FragColor=vec4(k,1.);}`;
  const animee = () => !calme() && !etat.profil.fige;
  function texture(unite) {
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unite); gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  }
  const envoyer = (unite, t, src) => { gl.activeTexture(gl.TEXTURE0 + unite); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, src); };
  const image = src => new Promise((ok, non) => { const i = new Image(); i.onload = () => ok(i); i.onerror = non; i.src = src; });

  async function relief() {
    // Ouvert par double-clic (file://), le navigateur interdit les images dans WebGL : la photo reste simplement à plat.
    if (location.protocol === 'file:' || calme()) return;
    const canvas = document.createElement('canvas'); canvas.width = 1600; canvas.height = 900;
    gl = canvas.getContext('webgl', { alpha: false, antialias: false, preserveDrawingBuffer: true }); if (!gl) return;
    try {
      const [prof, affiche] = await Promise.all([image('media/profondeur.webp'), image(source)]), prog = gl.createProgram();
      for (const [type, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(prog, s); }
      gl.bindAttribLocation(prog, 0, 'p'); gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
      gl.useProgram(prog); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); un = Object.fromEntries(['v', 'd', 'c', 't'].map(n => [n, gl.getUniformLocation(prog, n)]));
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      tPhoto = texture(0); tProf = texture(1); envoyer(0, tPhoto, affiche); envoyer(1, tProf, prof); gl.uniform1i(un.v, 0); gl.uniform1i(un.d, 1);
      canvas.addEventListener('webglcontextlost', () => { prete = false; canvas.remove(); });
      dessiner(); boite.append(canvas); prete = true; reveiller();
    } catch { prete = false; }
  }
  function dessiner() {
    gl.uniform2f(un.c, cam.x * 0.034, -cam.y * 0.022); gl.uniform1f(un.t, temps); gl.drawArrays(gl.TRIANGLES, 0, 3);
    const s = boite.closest('.piece-scene'); if (s) { s.style.setProperty('--cx', cam.x.toFixed(3)); s.style.setProperty('--cy', cam.y.toFixed(3)); } // mini-moi et les pastilles suivent le même relief
  }
  function boucle(ts) {
    demande = 0; if (!prete || !vu || document.hidden || !boite.isConnected) return;
    const dt = Math.min(0.05, (ts - dernier) / 1000); let bouge = false; if (dt < 0.015) return reveiller();
    for (const a of ['x', 'y']) { const v = 'v' + a, b = 'b' + a; cam[v] += (70 * (cam[b] - cam[a]) - 14 * cam[v]) * dt; cam[a] += cam[v] * dt; if (Math.abs(cam[v]) > 0.0005 || Math.abs(cam[b] - cam[a]) > 0.0005) bouge = true; }
    if (!bouge && dt < 0.032 && animee()) return reveiller(); // au repos, trente images par seconde suffisent
    dernier = ts; if (animee()) temps += dt; dessiner(); if (bouge || animee()) reveiller();
  }
  const reveiller = () => { if (!demande && prete) demande = requestAnimationFrame(boucle); };
  // La photo change avec l'heure
  function eclairer() {
    const src = photoChambre(); if (src === source) return; source = src; photo.src = src;
    if (prete) image(src).then(i => { if (source === src && prete) { envoyer(0, tPhoto, i); dessiner(); } }, () => {});
  }
  return {
    // Le même élément est replacé après chaque rendu : l'image ne clignote pas
    poser(racine) {
      const zone = $('.piece-media', racine); if (!zone) return;
      if (!boite) {
        boite = document.createElement('div'); boite.className = 'piece-media'; photo = new Image(); photo.alt = ''; boite.append(photo); eclairer(); relief();
        new IntersectionObserver(e => { vu = e.at(-1).isIntersecting; reveiller(); }).observe(boite);
      }
      zone.replaceWith(boite); eclairer(); if (prete) dessiner(); reveiller();
      const piece = $('.piece', racine);
      piece.onpointermove = e => { if (e.pointerType !== 'mouse' || calme() || etat.profil.fige) return; const r = piece.getBoundingClientRect(); cam.bx = (e.clientX - r.left) / r.width * 2 - 1; cam.by = (e.clientY - r.top) / r.height * 2 - 1; reveiller(); };
      piece.onpointerleave = () => { cam.bx = cam.by = 0; reveiller(); };
    },
    jouer: reveiller,
  };
})();
document.addEventListener('visibilitychange', () => media.jouer());
setInterval(() => { const p = $('.piece'); if (p && p.dataset.phase !== phaseDuJour()) { p.dataset.phase = phaseDuJour(); media.poser($('#page')); mini.poser($('#page')); } }, 60000);

function animerPiece(racine) {
  media.poser(racine);
  for (const h of $$('[data-halo]', racine)) {
    const cle = 'halo-' + h.dataset.halo, v = +h.dataset.v, a = avant.get(cle) ?? 0; avant.set(cle, v);
    if (a === v || calme()) continue;
    h.animate([{ opacity: a }, { opacity: Math.min(1, v + 0.5), offset: 0.4 }, { opacity: v }], { duration: 1100, easing: 'ease-out' });
    if (v > a) etincelles(h, v === 1);
  }
}
// Des poussières de lumière montent de l'objet quand on avance.
function etincelles(halo, fini) {
  for (let i = 0; i < (fini ? 16 : 6); i++) {
    const p = document.createElement('i'); p.className = 'etincelle'; p.style.left = halo.style.left; p.style.top = halo.style.top; halo.after(p);
    const a = Math.random() * Math.PI * 2, r = 20 + Math.random() * 50, x = Math.cos(a) * r, y = Math.sin(a) * r * 0.5;
    p.animate([{ transform: `translate(${x * 0.4}px,${y}px) scale(0)`, opacity: 0 }, { transform: `translate(${x}px,${y - 30}px) scale(1)`, opacity: 1, offset: 0.3 }, { transform: `translate(${x * 1.3}px,${y - 90 - Math.random() * 50}px) scale(.3)`, opacity: 0 }],
      { duration: 1300 + Math.random() * 900, delay: Math.random() * 250, easing: 'ease-out', fill: 'backwards' }).onfinish = () => p.remove();
  }
}

// ---- Le panneau d'un objet
function panneau(z) {
  const k = aujourdhui(), { l } = etatZone(z, k), dom = ZONES[z].domaines[0];
  const tuiles = l.length ? `<div class="tuiles">${l.map(h => tuile(h, k)).join('')}</div>` : '';
  const ajouter = dom ? bouton('habitudeZone', 'Ajouter une habitude', `data-v="${dom}"`) : '';
  const plus = {
    soin: () => l.length ? '' : '<p>Brossage de dents, douche, soin du visage : que veux-tu suivre ici ?</p>',
    repos: () => `${choixHumeur(k)}<section class="carte nuit"><h3>Ma nuit</h3>${cadran(k, 'som-z')}</section><div class="puces">${bouton('respirer', 'Respirer 1 min', 'data-v="1"')}${bouton('respirer', '3 min', 'data-v="3"')}</div>`,
    eau: () => `<div class="carte d-soin c-eau">${verreEau(k)}</div>`,
    bureau: () => { const t = tachesDuJour(k); return `<div class="d-taches">${t.length ? `<ul class="lignes">${t.slice(0, 6).map(ligneTache).join('')}</ul>` : '<p>Rien de prévu aujourd’hui.</p>'}</div>${ajoutTache(k, 'nt-z')}`; },
    lecture: () => { const b = etat.livres.find(x => x.statut === 'encours'); return b ? `<div class="livre-encours d-lecture">${couverture(b)}<div><h3>${esc(b.titre)}</h3><p class="discret">${esc(b.auteur)}</p>${progresLivre(b)}</div></div>` : `<p>Aucun livre ouvert en ce moment.</p>${bouton('nouveauLivre', 'Ajouter un livre')}`; },
    sport: () => `<div class="carte d-sport"><p class="grand">${chiffre('sport-min', minutesEntre(lundi(k), k))} <small>min sur ${etat.profil.sport} cette semaine</small></p>${semaineSport()}</div>${bouton('nouvelleSeance', 'Noter une séance', '', 'principal')}`,
  }[z]();
  return `${tete(ZONES[z].nom)}<div class="panneau">${tuiles}${plus}${ajouter}</div>`;
}
function ouvrirZone(z) {
  ouvrir(panneau(z)); zoneOuverte = z; boite().classList.add('zone-ouverte');
  const s = $('.piece-scene'); if (s) { s.style.transformOrigin = `${ZONES[z].x}% ${ZONES[z].y}%`; $('.piece').classList.add('approche'); }
}
function fermerZone() { zoneOuverte = null; boite().classList.remove('zone-ouverte'); $('.piece')?.classList.remove('approche'); }
