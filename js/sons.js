// Sons du Pomodoro : tout est fabriqué par le navigateur (Web Audio), sans fichier ni connexion.
const MUSIQUES = { lofi: 'Lo-fi', piano: 'Piano calme', nappes: 'Nappes douces' };
const AMBIANCES = { pluie: 'Pluie', feu: 'Feu de cheminée', vagues: 'Vagues', vent: 'Vent', grillons: 'Grillons', brun: 'Bruit doux' };

// c : AudioContext. Rend de quoi lancer chaque son vers une sortie : { prevoir(jusqu'à), arreter() }
function atelierSonore(c) {
  const entre = (a, b) => a + Math.random() * (b - a), tire = l => l[Math.floor(Math.random() * l.length)], hz = m => 440 * 2 ** ((m - 69) / 12);
  function tampon(duree, brun) { // bruit en boucle, raccordé pour qu'on n'entende pas la reprise
    const n = Math.floor(duree * c.sampleRate), f = Math.floor(c.sampleRate / 2), b = c.createBuffer(2, n, c.sampleRate);
    for (let k = 0; k < 2; k++) {
      const s = new Float32Array(n + f), d = b.getChannelData(k); let v = 0;
      for (let i = 0; i < s.length; i++) { const r = Math.random() * 2 - 1; s[i] = brun ? (v = (v + 0.02 * r) / 1.02) * 3.5 : r; }
      for (let i = 0; i < n; i++) d[i] = i < f ? s[i] * Math.sqrt(i / f) + s[n + i] * Math.sqrt(1 - i / f) : s[i];
    }
    return b;
  }
  const blanc = tampon(7), brun = tampon(9, true), salle = c.createBuffer(2, Math.floor(c.sampleRate * 3), c.sampleRate);
  for (let k = 0; k < 2; k++) { const d = salle.getChannelData(k); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3; }

  const gain = (v, vers) => { const g = c.createGain(); g.gain.value = v; g.connect(vers); return g; };
  const filtre = (type, f, vers, q = 0.7) => { const n = c.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.connect(vers); return n; };
  const echo = (vers, v) => { const r = c.createConvolver(); r.buffer = salle; r.connect(gain(v, vers)); return r; };
  const bruit = (b, vers, durables) => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.connect(vers); s.start(0, entre(0, 5)); durables.push(s); return s; };
  const onde = (f, ampli, cible, durables) => { const o = c.createOscillator(); o.frequency.value = f; o.connect(gain(ampli, cible)); o.start(); durables.push(o); };
  function note(t, f, duree, v, vers, type = 'sine', attaque = 0.01) {
    const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + attaque); g.gain.setTargetAtTime(0, t + attaque, duree / 4);
    o.connect(g).connect(vers); o.start(t); o.stop(t + attaque + duree * 1.4); return o;
  }
  function grain(t, duree, v, vers) { const s = c.createBufferSource(), g = c.createGain(); s.buffer = blanc; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + duree); s.connect(g).connect(vers); s.start(t, entre(0, 6), duree); }
  // Répète `pas(t)` ; pas rend le délai avant la fois suivante
  const suite = pas => { let t = c.currentTime + 0.1; return fin => { t = Math.max(t, c.currentTime + 0.03); while (t < fin) t += pas(t); }; };
  const clavier = (t, m, duree, v, vers) => { note(t, hz(m), duree, v, vers); note(t, hz(m) * 2, duree * 0.5, v * 0.28, vers); note(t, hz(m) * 4.01, duree * 0.12, v * 0.1, vers); };

  const RECETTES = {
    pluie(s, d) {
      bruit(blanc, filtre('highpass', 500, filtre('lowpass', 5200, gain(0.09, s))), d); bruit(brun, filtre('lowpass', 700, gain(0.22, s)), d);
      const h = filtre('bandpass', 2600, gain(0.5, s), 2.5); return suite(t => { grain(t, entre(0.012, 0.04), entre(0.02, 0.2) ** 1.3, h); return entre(0.01, 0.11); });
    },
    feu(s, d) {
      const souffle = gain(0.5, s); bruit(brun, filtre('lowpass', 420, souffle), d); onde(0.35, 0.12, souffle.gain, d); onde(0.83, 0.08, souffle.gain, d);
      const f = [1200, 2300, 3900].map(x => filtre('bandpass', x, s, 1.6));
      return suite(t => { const gros = Math.random() < 0.07; grain(t, gros ? 0.07 : entre(0.004, 0.02), gros ? 0.75 : entre(0.08, 0.45), tire(f)); return Math.random() < 0.55 ? entre(0.01, 0.07) : entre(0.12, 0.6); });
    },
    vagues(s, d) {
      for (const [f, v, b, h] of [[0.09, 0.13, 900, 0.17], [0.063, 0.1, 1700, 0.09]]) { const g = gain(v, s), l = filtre('lowpass', b, g); bruit(blanc, l, d); onde(f, v * 0.85, g.gain, d); onde(f, b * 0.5, l.frequency, d); bruit(brun, filtre('lowpass', 300, gain(h, s)), d); }
      return () => {};
    },
    vent(s, d) { for (const [f, v, l] of [[330, 0.62, 0.07], [620, 0.27, 0.113]]) { const g = gain(v, s), b = filtre('bandpass', f, g, 2.2); bruit(blanc, b, d); onde(l, f * 0.4, b.frequency, d); onde(l * 1.7, v * 0.5, g.gain, d); } return () => {}; },
    grillons(s, d) {
      bruit(brun, filtre('lowpass', 350, gain(0.12, s)), d);
      const voix = [[4300, -0.6, 0.075], [4720, 0.55, 0.05], [3950, 0.1, 0.035]].map(([f, x, v]) => { const p = c.createStereoPanner(); p.pan.value = x; p.connect(s); return suite(t => { const n = 3 + Math.floor(Math.random() * 3); for (let i = 0; i < n; i++) note(t + i * 0.045, f, 0.03, v, p, 'sine', 0.008); return entre(0.5, 1.3); }); });
      return fin => voix.forEach(v => v(fin));
    },
    brun(s, d) { bruit(brun, filtre('lowpass', 520, gain(0.45, s)), d); return () => {}; },

    lofi(s, d) {
      const temps = 60 / 74, sec = filtre('lowpass', 1500, s), bat = filtre('lowpass', 3800, s), e = echo(s, 0.16), touches = gain(1, sec); touches.connect(e); onde(4.2, 0.12, touches.gain, d);
      bruit(blanc, filtre('bandpass', 3200, gain(0.006, s)), d);
      const SUITES = [[[53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [48, 52, 55, 59]], [[57, 60, 64, 67], [50, 53, 57, 64], [55, 59, 62, 65], [48, 52, 55, 62]], [[53, 57, 60, 67], [55, 59, 62, 64], [52, 55, 59, 62], [57, 60, 64, 67]]];
      let mesure = 0, accords = SUITES[0];
      return suite(t => {
        const a = accords[mesure % 4], b = t => t * temps;
        a.forEach((m, i) => clavier(t + i * 0.018, m, b(3.2), 0.085, touches)); if (Math.random() < 0.6) a.slice(1).forEach(m => clavier(t + b(2.6), m, b(1.2), 0.045, touches));
        note(t, hz(a[0] - 12), b(1.8), 0.2, sec, 'sine', 0.02); note(t + b(2.6), hz(a[0] - 12), b(0.9), 0.14, sec, 'sine', 0.02);
        for (const k of [0, 2.6]) { const o = note(t + b(k), 100, 0.22, 0.34, s, 'sine', 0.004); o.frequency.setValueAtTime(110, t + b(k)); o.frequency.exponentialRampToValueAtTime(42, t + b(k) + 0.11); }
        for (const k of [1, 3]) grain(t + b(k), 0.13, 0.11, bat);
        for (let i = 0; i < 8; i++) grain(t + b(Math.floor(i / 2) + (i % 2 ? 0.6 : 0)), 0.03, i % 2 ? 0.022 : 0.04, bat);
        if (mesure % 4 !== 3) for (let i = 0; i < 6; i++) if (Math.random() < 0.3) clavier(t + b(Math.floor(i / 2) + (i % 2 ? 0.6 : 0) + 1), tire([72, 74, 76, 79, 81]), b(1), 0.045, touches);
        for (let i = 0; i < 5; i++) grain(t + entre(0, b(3.9)), 0.004, entre(0.01, 0.06), s);
        if (++mesure % 8 === 0) accords = tire(SUITES);
        return b(4);
      });
    },
    piano(s) {
      const sec = filtre('lowpass', 2400, s), e = echo(s, 0.4), p = gain(1, sec); p.connect(e);
      const G = [[45, 52, 57, 60, 64], [41, 48, 53, 57, 60], [48, 55, 60, 64, 67], [43, 50, 55, 59, 62]]; let n = 0;
      return suite(t => { const a = G[n++ % 4]; clavier(t, a[0], 6, 0.15, p); clavier(t + 0.7, a[1], 5, 0.09, p); for (let i = 0; i < 5; i++) if (Math.random() < 0.72) clavier(t + 1.3 + i * 0.85 + entre(0, 0.07), tire(a.slice(2)) + tire([0, 12, 12]), 3.5, entre(0.05, 0.11), p); return 6.4; });
    },
    nappes(s, d) {
      const l = filtre('lowpass', 750, s), e = echo(s, 0.5), p = gain(1, l); p.connect(e); onde(0.05, 300, l.frequency, d);
      const G = [[48, 55, 60, 64, 71], [45, 52, 60, 64, 67], [41, 53, 57, 60, 67], [43, 50, 59, 62, 69]]; let n = 0;
      return suite(t => {
        for (const m of G[n % 4]) for (const x of [-4, 4]) { const o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.value = hz(m); o.detune.value = x; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05, t + 5); g.gain.setValueAtTime(0.05, t + 9); g.gain.linearRampToValueAtTime(0, t + 15); o.connect(g).connect(p); o.start(t); o.stop(t + 15.1); }
        if (n++ % 2) clavier(t + entre(3, 7), tire([72, 76, 79, 84]), 5, 0.035, p); return 10;
      });
    },
  };
  return {
    lancer(id, sortie) { const durables = [], s = gain(1, sortie), prevoir = RECETTES[id](s, durables); return { prevoir, arreter() { durables.forEach(x => x.stop()); s.disconnect(); } }; },
    carillon(sortie, doux) { const e = echo(sortie, 0.5), t = c.currentTime + 0.05; (doux ? [76, 72, 67] : [67, 72, 76, 79]).forEach((m, i) => { for (const [k, v] of [[1, 0.22], [2.76, 0.05], [5.4, 0.02]]) { note(t + i * 0.28, hz(m) * k, 2.4 / k, v, sortie, 'sine', 0.004); note(t + i * 0.28, hz(m) * k, 2.4 / k, v, e, 'sine', 0.004); } }); },
  };
}

const sons = (() => {
  let c = null, atelier, sortie, joue = false, minuteur = 0, reglages = { actifs: [], musique: '', vol: {} };
  const encours = new Map(), lecteur = new Audio(); let fichiers = [], piste = 0;
  const force = id => (reglages.vol[id] ?? 0.6) ** 2 * 1.4;
  function preparer() { // à appeler pendant un clic : les navigateurs refusent le son sinon
    if (!c) { c = new (window.AudioContext || window.webkitAudioContext)(); const k = c.createDynamicsCompressor(); k.connect(c.destination); sortie = c.createGain(); sortie.connect(k); atelier = atelierSonore(c); }
    if (c.state !== 'running') c.resume();
  }
  function accorder() {
    const voulus = new Set(joue ? [...reglages.actifs, reglages.musique].filter(x => x && x !== 'perso') : []);
    for (const [id, s] of encours) if (!voulus.has(id)) { encours.delete(id); s.g.gain.setTargetAtTime(0, c.currentTime, 0.12); setTimeout(() => { s.son.arreter(); s.g.disconnect(); }, 800); }
    for (const id of voulus) {
      const v = force(id in MUSIQUES ? 'musique' : id);
      if (encours.has(id)) encours.get(id).g.gain.setTargetAtTime(v, c.currentTime, 0.06);
      else { const g = c.createGain(); g.gain.value = 0; g.gain.setTargetAtTime(v, c.currentTime, 0.4); g.connect(sortie); encours.set(id, { g, son: atelier.lancer(id, g) }); }
    }
    lecteur.volume = Math.min(1, (reglages.vol.musique ?? 0.6) ** 2);
    if (joue && reglages.musique === 'perso' && fichiers.length) { if (lecteur.paused) lecteur.play().catch(() => {}); } else lecteur.pause();
    clearInterval(minuteur); if (encours.size) { avancer(); minuteur = setInterval(avancer, 500); }
  }
  const avancer = () => { for (const { son } of encours.values()) son.prevoir(c.currentTime + 2.5); };
  const charger = i => { piste = i % fichiers.length; lecteur.src = fichiers[piste].url; };
  lecteur.onended = () => { charger(piste + 1); lecteur.play().catch(() => {}); };
  lecteur.onerror = () => { if (!fichiers.length) return; const [f] = fichiers.splice(piste, 1); URL.revokeObjectURL(f.url); dire(`${f.nom} ne peut pas être lu ici.`); if (fichiers.length) { charger(piste); if (joue) lecteur.play().catch(() => {}); } };
  return {
    preparer, joue: () => joue, morceaux: () => fichiers.length,
    regler(r, jouer = joue) { reglages = r; joue = jouer; if (joue) preparer(); if (c) accorder(); },
    choisirFichiers(l) { fichiers.forEach(f => URL.revokeObjectURL(f.url)); fichiers = [...l].map(f => ({ nom: f.name, url: URL.createObjectURL(f) })); charger(0); },
    carillon(doux) { if (c?.state === 'running') atelier.carillon(sortie, doux); },
  };
})();
