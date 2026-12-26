// Petits outils d'interface : icônes, barres, dialogues, messages.
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const calme = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const fmt = (n, d = 1) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: d }).format(n);
const euros = n => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: n % 1 ? 2 : 0 }).format(n);
const pl = (n, un, plusieurs = un + 's') => `${fmt(n)}\u00a0${Math.abs(n) >= 2 ? plusieurs : un}`;
const maj = s => s.charAt(0).toUpperCase() + s.slice(1);
const dateFr = (k, o = { day: 'numeric', month: 'short' }) => lireJour(k).toLocaleDateString('fr-FR', o);
function dateProche(k) {
  const n = Math.round((lireJour(k) - lireJour(aujourdhui())) / 864e5);
  return n === 0 ? 'Aujourd’hui' : n === 1 ? 'Demain' : n === -1 ? 'Hier' : dateFr(k);
}

const TRACES = {
  maison: 'M4 11l8-7 8 7M6 10v10h12V10M10 20v-6h4v6',
  goutte: 'M12 4c3.500 4.200 5.500 6.800 5.500 10a5.500 5.500 0 0 1-11 0C6.500 10.800 8.500 8.200 12 4Z', lune: 'M19 14.500A7.500 7.500 0 1 1 9.500 5a6 6 0 0 0 9.500 9.500Z', verre: 'M6 4h12l-1.500 16h-9ZM6.800 11h10.400', pause: 'M9 6v12M15 6v12', lecteur: 'M8 5l11 7-11 7Z',
  habitudes: 'M4 6.5l2 2 3.5-4M4 16.5l2 2 3.5-4M13 7h7M13 17h7',
  calendrier: 'M5 6h14a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1ZM4 11h16M8 3v5M16 3v5',
  taches: 'M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1ZM8 12l3 3 5-6',
  objectifs: 'M5 21V4M5 5h13l-3 4 3 4H5',
  sport: 'M3 10v4M6 7v10M18 7v10M21 10v4M6 12h12',
  lecture: 'M12 6c-2-1.6-5-2-9-2v14c4 0 7 .4 9 2 2-1.6 5-2 9-2V4c-4 0-7 .4-9 2ZM12 6v14',
  journal: 'M12 20S4 15 4 9.2C4 6.500 6 5 8 5c1.700 0 3.200 1 4 2.500C12.800 6 14.300 5 16 5c2 0 4 1.500 4 4.200C20 15 12 20 12 20Z',
  budget: 'M4 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7Zm0 0 11-3v3M16 13.500h.01',
  moodboard: 'M4 4h7v9H4ZM14 4h6v5h-6ZM14 12h6v8h-6ZM4 16h7v4H4Z',
  pomodoro: 'M12 8a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13ZM12 11v3.500l2 1.500M9.500 3h5M12 3v5',
  image: 'M4 5h16v14H4ZM4 16l5-5 4 4 3-3 4 4M15.500 8.500h.01', note: 'M9 18V6l10-2v12M9 18a2.500 2.500 0 1 1-5 0 2.500 2.500 0 0 1 5 0ZM19 16a2.500 2.500 0 1 1-5 0 2.500 2.500 0 0 1 5 0Z',
  son: 'M4 10v4h3l5 4V6L7 10ZM15.500 9.500a4 4 0 0 1 0 5M18 7a8 8 0 0 1 0 10', muet: 'M4 10v4h3l5 4V6L7 10ZM16 10l4 4M20 10l-4 4', plein: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5', reduire: 'M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5',
  passer: 'M6 5l9 7-9 7ZM18 5v14', recommencer: 'M5 12a7 7 0 1 0 2.500-5.400L5 9M5 4v5h5',
  plus: 'M12 5v14M5 12h14', moins: 'M5 12h14', gauche: 'M15 5l-7 7 7 7', droite: 'M9 5l7 7-7 7', croix: 'M6 6l12 12M18 6L6 18',
  corbeille: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13M10.500 11v5M13.500 11v5',
  crayon: 'M4 20l1-4L16 5l3 3L8 19l-4 1ZM14 7l3 3', menu: 'M5 12h.01M12 12h.01M19 12h.01',
  reglages: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4', drapeau: 'M12 5v8M12 18h.01',
};
const ico = n => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${TRACES[n]}"/></svg>`;
const visage = n => `<svg class="visage" viewBox="0 0 32 32" aria-hidden="true"><path d="M11 12.500v1.500M21 12.500v1.500M10 ${21 - (n - 3) * 0.6}Q16 ${21 + (n - 3) * 3.2} 22 ${21 - (n - 3) * 0.6}"/></svg>`;

const barre = (cle, v, nom) => { const x = Math.min(1, Math.max(0, v || 0)); return `<span class="barre" role="progressbar" aria-label="${esc(nom)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(x * 100)}"><i data-anim="${esc(cle)}" data-v="${x}" style="--v:${x}"></i></span>`; };
const chiffre = (cle, n) => `<span class="num" data-chiffre="${esc(cle)}" data-n="${n}">${fmt(n)}</span>`;
const bouton = (act, nom, extra = '', cls = '') => `<button type="button" class="btn ${cls}" data-act="${act}" ${extra}>${nom}</button>`;
const rond = (act, icone, nom, extra = '') => `<button type="button" class="rond" data-act="${act}" ${extra} aria-label="${esc(nom)}" title="${esc(nom)}">${ico(icone)}</button>`;
const coche = (act, on, nom, extra = '') => `<button type="button" class="coche" role="checkbox" aria-checked="${on}" aria-label="${esc(nom)}" data-act="${act}" ${extra}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12.500l4 4 8-9" pathLength="1"/></svg></button>`;
const rien = (texte, action = '') => `<div class="rien"><p>${texte}</p>${action}</div>`;
// Colonnes : [{nom, v, texte, fort}]
const colonnes = (cle, l, max, repere) => `<div class="cols" style="--n:${l.length}">${repere ? `<span class="repere" style="--y:${Math.min(1, repere.v / max)}"><span>${esc(repere.nom)}</span></span>` : ''}${l.map((c, i) => `
  <div class="col${c.fort ? ' fort' : ''}"><span class="col-v num">${c.v ? esc(c.texte ?? fmt(c.v)) : ''}</span><span class="col-b"><i data-anim="${cle}-${i}" data-axe="y" data-v="${max ? c.v / max : 0}" style="--v:${max ? c.v / max : 0}"></i></span><span class="col-n">${esc(c.nom)}</span></div>`).join('')}</div>`;

// Après chaque rendu, barres et chiffres partent de leur ancienne valeur.
const avant = new Map();
function animerValeurs(racine) {
  const doux = !calme(), vieux = new Map(avant); // une même valeur peut s'afficher à deux endroits
  for (const el of $$('[data-anim]', racine)) {
    const v = +el.dataset.v, a = vieux.get(el.dataset.anim) ?? 0; avant.set(el.dataset.anim, v);
    if (doux && a !== v) {
      if (el.dataset.axe === 'niveau') { el.animate([{ '--v': a }, { '--v': v }], { duration: 1100, easing: 'cubic-bezier(.45,0,.2,1)' }); continue; }
      const t = x => el.dataset.axe === 'y' ? `translateY(${(1 - x) * 100}%)` : `translateX(${(x - 1) * 100}%)`;
      el.animate([{ transform: t(a) }, { transform: t(v) }], { duration: 700, easing: 'cubic-bezier(.22,1,.36,1)' });
    }
  }
  for (const el of $$('[data-chiffre]', racine)) {
    const v = +el.dataset.n, a = vieux.get(el.dataset.chiffre) ?? 0; avant.set(el.dataset.chiffre, v);
    if (!doux || a === v) continue;
    const t0 = performance.now(), dec = v % 1 ? 1 : 0;
    const pas = t => { const p = Math.min(1, (t - t0) / 600), e = 1 - (1 - p) ** 3; el.textContent = p < 1 ? fmt(a + (v - a) * e, dec) : fmt(v); if (p < 1 && el.isConnected) requestAnimationFrame(pas); };
    requestAnimationFrame(pas);
  }
}

// ---- Message court, avec annulation possible
let minuterie;
function dire(texte, annuler) {
  const z = $('#message'); clearTimeout(minuterie);
  z.innerHTML = `<p>${esc(texte)}</p>${annuler ? '<button type="button" class="lien">Annuler</button>' : ''}`;
  if (annuler) $('button', z).onclick = () => { taire(); annuler(); };
  minuterie = setTimeout(taire, 7000);
}
function taire() { clearTimeout(minuterie); const z = $('#message'); z.innerHTML = ''; }

// ---- Dialogue unique, réutilisé partout
const boite = () => $('#boite');
function ouvrir(html) {
  if (zoneOuverte) fermerZone();
  const d = boite(); d.innerHTML = html;
  if (!d.open) d.showModal();
  d.scrollTop = 0;
  return d;
}
const fermer = () => boite().close();
const tete = titre => `<header class="boite-tete"><h2>${esc(titre)}</h2><button type="button" class="rond" data-act="fermer" aria-label="Fermer">${ico('croix')}</button></header>`;

// ---- Champ image : réduite dans le navigateur avant d'être gardée, pour ne pas remplir le stockage
const champImage = (c, v) => `<div class="champ champ-image" data-image="${c.nom}"><span class="image-apercu"></span><div><span class="image-titre" id="i-${c.nom}">${esc(c.label)}</span><p class="discret">Choisis une photo, dépose-la ici ou colle-la.</p>
  <div class="puces"><span class="btn choisir"><span class="image-action">Choisir une image</span><input type="file" accept="image/*" aria-labelledby="i-${c.nom}"></span><button type="button" class="btn image-retirer">Retirer</button></div><p class="image-erreur" role="alert"></p></div><input type="hidden" name="${c.nom}" value="${esc(v)}"></div>`;
async function reduireImage(fichier, large = 400, haut = 600) {
  const u = URL.createObjectURL(fichier);
  try {
    const i = new Image(); i.src = u; await i.decode();
    const r = Math.min(1, large / i.naturalWidth, haut / i.naturalHeight), t = document.createElement('canvas');
    t.width = Math.max(1, Math.round(i.naturalWidth * r)); t.height = Math.max(1, Math.round(i.naturalHeight * r));
    const x = t.getContext('2d'); x.fillStyle = 'white'; x.fillRect(0, 0, t.width, t.height); x.imageSmoothingQuality = 'high'; x.drawImage(i, 0, 0, t.width, t.height);
    let q = 0.82, d; do { d = t.toDataURL('image/jpeg', q); q -= 0.12; } while (d.length >= 600000 && q > 0.2); // limite de nettoyer() et du stockage en ligne
    return d;
  } finally { URL.revokeObjectURL(u); }
}
function brancherImage(f, c) {
  const z = $(`[data-image="${c.nom}"]`, f), garde = $('[type=hidden]', z), choix = $('[type=file]', z), erreur = $('.image-erreur', z), envoi = $('.boite-pied .principal', f);
  const montrer = () => { $('.image-apercu', z).innerHTML = c.apercu(garde.value, f); $('.image-retirer', z).hidden = !garde.value || !!c.requis; $('.image-action', z).textContent = garde.value ? 'Changer d’image' : 'Choisir une image'; };
  const prendre = async fichier => {
    if (!fichier) return;
    erreur.textContent = ''; envoi.disabled = true;
    try { garde.value = await reduireImage(fichier, ...(c.taille || [])); montrer(); }
    catch { erreur.textContent = 'Cette image ne peut pas être lue. Essaie un fichier JPG, PNG ou WebP.'; }
    envoi.disabled = false; choix.value = '';
  };
  choix.onchange = () => prendre(choix.files[0]);
  $('.image-retirer', z).onclick = () => { garde.value = ''; erreur.textContent = ''; montrer(); choix.focus(); };
  z.ondragover = e => { e.preventDefault(); z.classList.add('survol'); }; z.ondragleave = () => z.classList.remove('survol');
  z.ondrop = e => { e.preventDefault(); z.classList.remove('survol'); prendre(e.dataTransfer.files[0]); };
  f.addEventListener('paste', e => { const x = [...e.clipboardData.files].find(y => y.type.startsWith('image/')); if (x) { e.preventDefault(); prendre(x); } });
  f.addEventListener('input', e => { if (!garde.value && e.target.type === 'text') montrer(); });
  montrer();
}
function champ(c, v) {
  if (c.type === 'image') return champImage(c, v);
  if (c.type === 'teinte') { // pastilles, et une dernière dont la couleur se choisit librement
    const libre = v?.[0] === '#' ? v : '#7c5cd6';
    return `<fieldset class="champ"><legend>${esc(c.label)}</legend><div class="teintes">${Object.entries(TEINTES).map(([k, [n]]) => `<label class="teinte" style="${teinte(k)}" title="${n}"><input class="teinte-champ" type="radio" name="${c.nom}" value="${k}" aria-label="${n}" ${k === v ? 'checked' : ''}></label>`).join('')}<label class="teinte teinte-libre" style="${teinte(libre)}" title="Autre couleur">${ico('plus')}<input class="teinte-champ" type="radio" name="${c.nom}" value="${libre}" aria-label="Couleur libre" ${libre === v ? 'checked' : ''}><input class="teinte-champ" type="color" value="${libre}" aria-label="Choisir une autre couleur"></label></div></fieldset>`;
  }
  const at = `name="${c.nom}" id="f-${c.nom}" ${c.requis ? 'required' : ''}`;
  if (c.type === 'choix' || c.type === 'jours') {
    const plusieurs = c.type === 'jours', sel = plusieurs ? v ?? [0, 1, 2, 3, 4, 5, 6] : [String(v ?? c.options[0][0])];
    return `<fieldset class="champ"><legend>${esc(c.label)}</legend><div class="puces">${c.options.map(([k, n]) => `<label class="puce"><input type="${plusieurs ? 'checkbox' : 'radio'}" name="${c.nom}" value="${esc(k)}" ${sel.map(String).includes(String(k)) ? 'checked' : ''}><span>${esc(n)}</span></label>`).join('')}</div></fieldset>`;
  }
  const inner = c.type === 'liste' ? `<select ${at}>${c.options.map(([k, n]) => `<option value="${esc(k)}" ${k === v ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`
    : c.type === 'texte' ? `<textarea ${at} rows="3" maxlength="1000">${esc(v)}</textarea>`
    : `<input ${at} type="${c.type || 'text'}" value="${esc(v)}" ${c.type === 'number' ? `min="${c.min ?? 0}" max="${c.max ?? ''}" step="${c.pas ?? 1}" inputmode="decimal"` : 'maxlength="300"'} autocomplete="off">`;
  return `<div class="champ ${c.court ? 'court' : ''}"><label for="f-${c.nom}">${esc(c.label)}</label>${inner}</div>`;
}
function formulaire({ titre, champs, valeurs = {}, valider = 'Enregistrer', supprimer, verifier, envoi }) {
  const d = ouvrir(`${tete(titre)}<form class="form" method="dialog">${champs.map(c => champ(c, valeurs[c.nom] ?? c.def ?? undefined)).join('')}
    <footer class="boite-pied">${supprimer ? '<button type="button" class="btn danger" data-suppr>Supprimer</button>' : ''}<button class="btn principal">${esc(valider)}</button></footer></form>`);
  const f = $('form', d);
  f.onsubmit = e => {
    e.preventDefault();
    const fd = new FormData(f), o = {};
    for (const c of champs) o[c.nom] = c.type === 'jours' ? fd.getAll(c.nom).map(Number) : c.type === 'number' ? +fd.get(c.nom) : String(fd.get(c.nom) ?? '').trim();
    const vide = champs.find(c => c.requis && c.type !== 'number' && !o[c.nom].length);
    const refus = vide ? [vide.nom, 'Ce champ est vide.'] : verifier?.(o); // [champ, message]
    if (refus) { const el = $(`[name="${refus[0]}"]`, f); el.setCustomValidity?.(refus[1]); el.reportValidity(); el.oninput = () => el.setCustomValidity(''); return; }
    fermer(); envoi(o);
  };
  for (const c of champs) if (c.type === 'image') brancherImage(f, c);
  if (supprimer) $('[data-suppr]', d).onclick = () => { fermer(); supprimer(); };
  $('input:not([type=radio], [type=checkbox], [type=file], [type=hidden]),textarea', f)?.focus();
}
function confirmer(titre, texte, valider, action) {
  const d = ouvrir(`${tete(titre)}<p>${esc(texte)}</p><footer class="boite-pied"><button type="button" class="btn" data-act="fermer">Garder</button><button type="button" class="btn danger" data-ok>${esc(valider)}</button></footer>`);
  $('[data-ok]', d).onclick = () => { fermer(); action(); };
}
