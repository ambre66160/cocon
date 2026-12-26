// Fonds du Pomodoro : des scènes dessinées dans un canvas, sans fichier à charger.
// `fond` peint ce qui ne bouge pas (une seule fois), `anime` ajoute le mouvement à chaque image. t est en secondes.
const decors = (() => {
  const TAU = Math.PI * 2;
  const hz = (i, k = 0) => { const v = Math.sin(i * 127.1 + k * 311.7 + 1) * 43758.5453; return v - Math.floor(v); }; // hasard stable
  const degrade = (x, h, couleurs, y0 = 0) => { const g = x.createLinearGradient(0, y0, 0, h); couleurs.forEach(([p, c]) => g.addColorStop(p, c)); return g; };
  const rond = (x, cx, cy, r, c) => { x.fillStyle = c; x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.fill(); };
  function lueur(x, cx, cy, r, rvb, a) { const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, `rgba(${rvb},${a})`); g.addColorStop(0.45, `rgba(${rvb},${a * 0.35})`); g.addColorStop(1, `rgba(${rvb},0)`); x.fillStyle = g; x.fillRect(cx - r, cy - r, r * 2, r * 2); }
  function colline(x, w, h, y, ampli, graine, c) {
    x.fillStyle = c; x.beginPath(); x.moveTo(0, h);
    for (let i = 0; i <= 80; i++) { const p = i / 80; x.lineTo(p * w, y - ampli * (Math.sin(p * 5 + graine) * 0.5 + Math.sin(p * 11 + graine * 2.3) * 0.25 + Math.sin(p * 23 + graine * 4.1) * 0.08)); }
    x.lineTo(w, h); x.fill();
  }
  function sapin(x, cx, y, t, c, neige) {
    x.fillStyle = c; x.fillRect(cx - t * 0.03, y - t * 0.12, t * 0.06, t * 0.14);
    for (let e = 0; e < 4; e++) {
      const haut = y - t * (1 - e * 0.12), bas = y - t * (0.66 - e * 0.19), l = t * (0.13 + e * 0.065);
      x.fillStyle = c; x.beginPath(); x.moveTo(cx, haut); x.lineTo(cx + l, bas); x.quadraticCurveTo(cx, bas + t * 0.045, cx - l, bas); x.fill();
      if (neige) { x.fillStyle = neige; x.beginPath(); x.moveTo(cx, haut); x.lineTo(cx + l * 0.55, haut + (bas - haut) * 0.55); x.quadraticCurveTo(cx + l * 0.1, haut + (bas - haut) * 0.42, cx - l * 0.5, haut + (bas - haut) * 0.5); x.fill(); }
    }
  }
  function cabane(x, cx, y, t, mur, toit, neige) {
    x.fillStyle = mur; x.fillRect(cx - t * 0.5, y - t * 0.5, t, t * 0.52);
    x.fillStyle = toit; x.fillRect(cx + t * 0.22, y - t * 1.02, t * 0.13, t * 0.4);
    x.beginPath(); x.moveTo(cx - t * 0.64, y - t * 0.46); x.lineTo(cx, y - t); x.lineTo(cx + t * 0.64, y - t * 0.46); x.fill();
    if (neige) { x.strokeStyle = neige; x.lineWidth = t * 0.07; x.lineCap = 'round'; x.beginPath(); x.moveTo(cx - t * 0.62, y - t * 0.48); x.lineTo(cx, y - t * 1.01); x.lineTo(cx + t * 0.62, y - t * 0.48); x.stroke(); }
    for (const dx of [-0.32, 0.08]) { x.fillStyle = '#ffcf7d'; x.fillRect(cx + dx * t, y - t * 0.36, t * 0.24, t * 0.2); x.fillStyle = mur; x.fillRect(cx + (dx + 0.11) * t, y - t * 0.36, t * 0.02, t * 0.2); x.fillRect(cx + dx * t, y - t * 0.27, t * 0.24, t * 0.02); }
    lueur(x, cx, y - t * 0.25, t * 1.3, '255,196,110', 0.35);
  }
  function couvrir(x, w, h, i) { const r = Math.max(w / i.naturalWidth, h / i.naturalHeight), l = i.naturalWidth * r, H = i.naturalHeight * r; x.drawImage(i, (w - l) / 2, (h - H) / 2, l, H); return { gauche: (w - l) / 2, haut: (h - H) / 2, l, h: H }; }
  function poussieres(x, w, h, t, rvb) { for (let i = 0; i < 36; i++) { const px = (hz(i) + t * 0.006 * (hz(i, 1) - 0.3) + 1) % 1, py = (hz(i, 2) - t * 0.008 * (0.4 + hz(i, 3)) + 100) % 1; x.globalAlpha = 0.15 + 0.35 * (0.5 + 0.5 * Math.sin(t * 0.7 + i)); rond(x, px * w, py * h, (0.8 + hz(i, 4) * 1.8) * h / 900, `rgb(${rvb})`); } x.globalAlpha = 1; }

  const LISTE = {
    pluie: { nom: 'Pluie sur la ville',
      fond(x, w, h) {
        x.fillStyle = degrade(x, h, [[0, '#141a33'], [0.45, '#2c2b4d'], [0.75, '#4d3450'], [1, '#3a2538']]); x.fillRect(0, 0, w, h);
        for (let i = 0; i < 26; i++) { const l = w * (0.03 + hz(i) * 0.05), H = h * (0.18 + hz(i, 1) * 0.34); x.fillStyle = `rgba(20,20,42,${0.25 + hz(i, 2) * 0.3})`; x.fillRect(hz(i, 3) * w * 1.05 - l / 2, h * 0.92 - H, l, H); }
        x.globalCompositeOperation = 'lighter';
        const tons = ['255,178,92', '255,132,104', '255,214,150', '150,170,255', '245,130,170'];
        for (let i = 0; i < 90; i++) { const r = h * (0.012 + hz(i, 5) ** 2 * 0.055), cx = hz(i, 6) * w, cy = h * (0.42 + hz(i, 7) * 0.46), a = 0.08 + hz(i, 8) * 0.22, c = tons[Math.floor(hz(i, 9) * 5)]; rond(x, cx, cy, r, `rgba(${c},${a})`); lueur(x, cx, cy, r * 2.4, c, a * 0.5); }
        x.globalCompositeOperation = 'source-over';
      },
      anime(x, w, h, t) {
        x.lineCap = 'round'; x.strokeStyle = 'rgba(205,215,255,.13)'; x.lineWidth = h / 700; x.beginPath();
        for (let i = 0; i < 90; i++) { const v = 0.9 + hz(i) * 0.8, y = ((hz(i, 1) + t * v) % 1.15 - 0.1) * h, X = hz(i, 2) * w * 1.1 - y * 0.05, l = h * (0.025 + hz(i, 3) * 0.04); x.moveTo(X, y); x.lineTo(X - l * 0.05, y + l); } x.stroke();
        const goutte = (cx, cy, r) => { rond(x, cx, cy, r, 'rgba(225,230,255,.2)'); rond(x, cx + r * 0.15, cy + r * 0.25, r * 0.72, 'rgba(18,20,42,.24)'); rond(x, cx - r * 0.3, cy - r * 0.35, r * 0.26, 'rgba(255,255,255,.75)'); };
        for (let i = 0; i < 170; i++) goutte(hz(i, 11) * w, hz(i, 12) * h * 0.9, h * (0.0014 + hz(i, 13) ** 3 * 0.0055));
        for (let i = 0; i < 16; i++) { // celles qui glissent, par à-coups
          const p = (hz(i, 14) + t * (0.018 + hz(i, 15) * 0.035)) % 1, y = (p + 0.02 * Math.sin(p * 40 + i)) * h * 0.95, X = hz(i, 16) * w + Math.sin(p * 9 + i) * h * 0.006, r = h * (0.0045 + hz(i, 17) * 0.004), g = x.createLinearGradient(0, y - h * 0.16, 0, y);
          g.addColorStop(0, 'rgba(215,222,255,0)'); g.addColorStop(1, 'rgba(215,222,255,.2)'); x.strokeStyle = g; x.lineWidth = r * 1.1; x.beginPath(); x.moveTo(X, y - h * 0.16); x.lineTo(X, y); x.stroke(); goutte(X, y, r);
        }
        // l'appui de fenêtre, une tasse qui fume et des livres
        const s = h * 0.895, u = h / 900; x.fillStyle = degrade(x, h, [[0, '#4a2f33'], [0.12, '#2f1e27'], [1, '#1d131c']], s); x.fillRect(0, s, w, h - s); x.fillStyle = 'rgba(255,190,130,.22)'; x.fillRect(0, s, w, 2 * u);
        const tx = w * 0.12, tt = 58 * u;
        x.fillStyle = '#c9786a'; x.beginPath(); x.roundRect(tx, s - tt * 0.86, tt, tt * 0.9, [4 * u, 4 * u, 18 * u, 18 * u]); x.fill(); x.strokeStyle = '#c9786a'; x.lineWidth = 7 * u; x.beginPath(); x.arc(tx + tt, s - tt * 0.48, tt * 0.22, -1.4, 1.5); x.stroke();
        x.fillStyle = '#e39a86'; x.beginPath(); x.roundRect(tx, s - tt * 0.86, tt * 0.22, tt * 0.86, 6 * u); x.fill();
        for (let i = 0; i < 9; i++) { const p = (i / 9 + t * 0.09) % 1; lueur(x, tx + tt * 0.5 + Math.sin(p * 6 + t * 0.6) * 9 * u, s - tt - p * 105 * u, (12 + p * 26) * u, '255,240,230', 0.17 * Math.sin(p * Math.PI)); }
        [['#7d8fc0', 150, 20], ['#d8b27a', 132, 17], ['#8aa58c', 142, 22]].forEach(([c, l, e], i, a) => { const y = s - a.slice(0, i + 1).reduce((n, b) => n + b[2], 0) * u; x.fillStyle = c; x.beginPath(); x.roundRect(w * 0.86 - l * u / 2 + i * 5 * u, y, l * u, e * u, 3 * u); x.fill(); x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(w * 0.86 - l * u * 0.36 + i * 5 * u, y, 5 * u, e * u); });
      } },
    feu: { nom: 'Coin du feu',
      fond(x, w, h) {
        const c = w / 2, u = h / 900, l = Math.min(w * 0.42, 330 * u), haut = h * 0.5;
        x.fillStyle = degrade(x, h, [[0, '#2a1a20'], [0.7, '#3d2323'], [1, '#24141a']]); x.fillRect(0, 0, w, h);
        x.save(); x.beginPath(); x.rect(c - l * 1.38, haut - 70 * u, l * 2.76, h); x.clip();
        for (let r = 0; r < 24; r++) for (let b = -1; b < 24; b++) { const bl = 74 * u, bh = 25 * u; x.fillStyle = `hsl(${10 + hz(r * 40 + b) * 8} ${32 + hz(r, b) * 8}% ${22 + hz(b, r + 3) * 8}%)`; x.fillRect(c - l * 1.4 + (b + (r % 2) / 2) * bl, haut - 70 * u + r * bh, bl - 3 * u, bh - 3 * u); }
        x.restore();
        x.fillStyle = '#6d4632'; x.beginPath(); x.roundRect(c - l * 1.55, haut - 102 * u, l * 3.1, 34 * u, 5 * u); x.fill(); x.fillStyle = 'rgba(255,205,150,.22)'; x.fillRect(c - l * 1.55, haut - 102 * u, l * 3.1, 3 * u);
        x.fillStyle = '#120a0d'; x.beginPath(); x.moveTo(c - l, h * 0.93); x.lineTo(c - l, haut + 80 * u); x.quadraticCurveTo(c, haut - 50 * u, c + l, haut + 80 * u); x.lineTo(c + l, h * 0.93); x.fill();
        x.fillStyle = degrade(x, h, [[0, '#5a3a30'], [1, '#2b1a1c']], h * 0.93); x.fillRect(0, h * 0.93, w, h);
        [[-1.32, 46], [-1.2, 66], [1.24, 56]].forEach(([d, H]) => { x.fillStyle = '#ead9c0'; x.fillRect(c + d * l, haut - 102 * u - H * u, 17 * u, H * u); });
      },
      anime(x, w, h, t) {
        const c = w / 2, u = h / 900, l = Math.min(w * 0.42, 330 * u), haut = h * 0.5, sol = h * 0.905, v = 0.85 + 0.09 * Math.sin(t * 7.3) + 0.06 * Math.sin(t * 13.1);
        x.globalCompositeOperation = 'lighter'; lueur(x, c, h * 0.8, h * 0.95, '255,120,45', 0.32 * v);
        [[-1.32, 46], [-1.2, 66], [1.24, 56]].forEach(([d, H], i) => { const y = haut - 102 * u - H * u - 9 * u, a = 0.85 + 0.15 * Math.sin(t * 5 + i * 2); lueur(x, c + d * l + 8 * u, y, 70 * u, '255,180,90', 0.45 * a); x.fillStyle = '#ffe2a0'; x.beginPath(); x.ellipse(c + d * l + 8.5 * u + Math.sin(t * 3 + i) * u, y, 4.5 * u, 11 * u * a, 0, 0, TAU); x.fill(); });
        for (let i = 0; i < 95; i++) { const p = (hz(i) + t * (0.45 + hz(i, 1) * 0.5)) % 1, e = (hz(i, 2) - 0.5) * 2; lueur(x, c + e * l * 0.62 * (1 - p * 0.75) + Math.sin(t * 3 + i + p * 5) * 13 * u * p, sol - 18 * u - p * (250 - Math.abs(e) * 130) * u, (64 * (1 - p) + 8) * u, p < 0.22 ? '255,205,110' : p < 0.55 ? '255,132,38' : '205,52,24', 0.34 * Math.sin(Math.PI * Math.min(1, p * 1.15 + 0.12))); }
        for (let i = 0; i < 22; i++) { const p = (hz(i, 5) + t * (0.12 + hz(i, 6) * 0.14)) % 1; x.globalAlpha = 1 - p; rond(x, c + (hz(i, 7) - 0.5) * l * 1.1 + Math.sin(p * 8 + i) * 22 * u, sol - p * 360 * u, (1 + hz(i, 8) * 1.6) * u, '#ffb45e'); } x.globalAlpha = 1;
        x.globalCompositeOperation = 'source-over'; x.lineCap = 'round';
        for (const [a, b, d, e, c2] of [[-0.6, 0, 0.45, -34, '#3b211b'], [0.6, 0, -0.42, -38, '#4a2a20'], [-0.68, 2, 0.68, 4, '#2c1916']]) { x.strokeStyle = c2; x.lineWidth = 34 * u; x.beginPath(); x.moveTo(c + a * l, sol + b * u); x.lineTo(c + d * l, sol + e * u); x.stroke(); x.strokeStyle = `rgba(255,120,50,${0.35 * v})`; x.lineWidth = 4 * u; x.beginPath(); x.moveTo(c + a * l, sol + (b - 13) * u); x.lineTo(c + d * l, sol + (e - 13) * u); x.stroke(); }
      } },
    nuit: { nom: 'Nuit étoilée',
      fond(x, w, h) {
        x.fillStyle = degrade(x, h * 0.85, [[0, '#0d1230'], [0.45, '#292c62'], [0.78, '#6c5790'], [1, '#d09aa4']]); x.fillRect(0, 0, w, h);
        for (let i = 0; i < 260; i++) { x.globalAlpha = 0.2 + hz(i, 2) * 0.55; rond(x, hz(i) * w, hz(i, 1) ** 1.4 * h * 0.66, (0.4 + hz(i, 3) ** 3 * 1.3) * h / 900, '#fff'); } x.globalAlpha = 1;
        const mx = w * 0.8, my = h * 0.2, r = h * 0.047; lueur(x, mx, my, r * 5, '255,236,200', 0.35); rond(x, mx, my, r, '#fbeed2'); rond(x, mx - r * 0.3, my - r * 0.2, r * 0.2, 'rgba(205,185,155,.4)'); rond(x, mx + r * 0.3, my + r * 0.25, r * 0.27, 'rgba(205,185,155,.35)'); rond(x, mx + r * 0.1, my - r * 0.5, r * 0.12, 'rgba(205,185,155,.35)');
        colline(x, w, h, h * 0.68, h * 0.13, 1, '#5a4f85'); colline(x, w, h, h * 0.76, h * 0.1, 4, '#3b3868'); colline(x, w, h, h * 0.86, h * 0.07, 7.5, '#23264b');
        cabane(x, w * 0.2, h * 0.87, h * 0.1, '#17172f', '#101127');
        for (let i = 0; i < 34; i++) { const px = hz(i, 20) * w; if (Math.abs(px - w * 0.2) < h * 0.12) continue; sapin(x, px, h * (0.89 + hz(i, 21) * 0.1), h * (0.09 + hz(i, 22) * 0.13), '#12142d'); }
        colline(x, w, h, h * 0.965, h * 0.02, 3, '#0e1025');
      },
      anime(x, w, h, t) {
        for (let i = 0; i < 46; i++) { x.globalAlpha = Math.max(0, Math.sin(t * (0.5 + hz(i, 30)) + i * 2)) * 0.9; rond(x, hz(i, 31) * w, hz(i, 32) * h * 0.5, (0.9 + hz(i, 33) * 1.1) * h / 900, '#fff6e0'); } x.globalAlpha = 1;
        const n = Math.floor(t / 11), p = (t % 11) / 0.9; if (p < 1) { const X = (0.15 + hz(n, 40) * 0.55) * w + p * h * 0.4, Y = (0.06 + hz(n, 41) * 0.16) * h + p * h * 0.15, g = x.createLinearGradient(X - h * 0.15, Y - h * 0.056, X, Y); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, `rgba(255,255,255,${Math.sin(p * Math.PI)})`); x.strokeStyle = g; x.lineWidth = 2 * h / 900; x.beginPath(); x.moveTo(X - h * 0.15, Y - h * 0.056); x.lineTo(X, Y); x.stroke(); }
        for (let i = 0; i < 9; i++) { const q = (i / 9 + t * 0.05) % 1; lueur(x, w * 0.2 + h * 0.029 + q * q * h * 0.06, h * 0.768 - q * h * 0.13, h * (0.008 + q * 0.028), '215,205,235', 0.22 * Math.sin(q * Math.PI)); }
      } },
    mer: { nom: 'Mer au couchant',
      fond(x, w, h) {
        const y = h * 0.6; x.fillStyle = degrade(x, y, [[0, '#4a4a86'], [0.42, '#b0708f'], [0.76, '#f0976f'], [1, '#fbd08c']]); x.fillRect(0, 0, w, y);
        for (let i = 0; i < 20; i++) { const cx = hz(i, 2) * w, cy = y * (0.2 + hz(i, 3) * 0.6), l = h * (0.12 + hz(i, 4) * 0.24); x.save(); x.translate(cx, cy); x.scale(1, 0.085); lueur(x, 0, 0, l, i % 2 ? '255,215,190' : '150,95,140', 0.55); x.restore(); }
        lueur(x, w * 0.74, y - h * 0.045, h * 0.5, '255,222,150', 0.6); x.save(); x.beginPath(); x.rect(0, 0, w, y); x.clip(); rond(x, w * 0.74, y - h * 0.045, h * 0.082, '#fff0c4'); x.restore();
        x.fillStyle = degrade(x, h, [[0, '#d98a78'], [0.15, '#9a6585'], [0.55, '#4b4a7c'], [1, '#2a2f5c']], y); x.fillRect(0, y, w, h - y);
        x.fillStyle = '#6d4b74'; x.beginPath(); x.moveTo(0, y); x.lineTo(0, y - h * 0.075); x.quadraticCurveTo(w * 0.1, y - h * 0.085, w * 0.17, y - h * 0.03); x.quadraticCurveTo(w * 0.21, y - h * 0.012, w * 0.25, y); x.fill();
      },
      anime(x, w, h, t) {
        const y = h * 0.6;
        for (let i = 0; i < 210; i++) { const p = hz(i) ** 1.5, Y = y + h * 0.006 + p * h * 0.39, soleil = i % 3 !== 0, X = soleil ? w * 0.74 + (hz(i, 1) - 0.5) * h * (0.17 + p * 0.55) : hz(i, 2) * w, l = h * (0.012 + p * 0.065) * (0.6 + hz(i, 3)); x.globalAlpha = Math.max(0, Math.sin(t * (0.7 + hz(i, 4)) + i * 1.7)) * (soleil ? 0.65 : 0.2); x.fillStyle = soleil ? '#ffdca0' : '#f3b6b0'; x.beginPath(); x.ellipse(X + Math.sin(t * 0.4 + i) * h * 0.007, Y, l, h * (0.0009 + p * 0.0026), 0, 0, TAU); x.fill(); }
        x.globalAlpha = 1; const u = h / 900, bx = w * 0.9 + Math.sin(t * 0.05) * w * 0.02, by = y + 26 * u; x.save(); x.translate(bx, by); x.rotate(Math.sin(t * 0.8) * 0.025);
        x.fillStyle = '#4a3558'; x.beginPath(); x.moveTo(-34 * u, 0); x.lineTo(36 * u, 0); x.quadraticCurveTo(22 * u, 14 * u, -22 * u, 13 * u); x.fill(); x.fillStyle = '#fbe3c8'; x.beginPath(); x.moveTo(0, -78 * u); x.quadraticCurveTo(30 * u, -34 * u, 30 * u, -7 * u); x.lineTo(0, -7 * u); x.fill(); x.fillStyle = '#eab8a2'; x.beginPath(); x.moveTo(-4 * u, -66 * u); x.lineTo(-4 * u, -7 * u); x.lineTo(-26 * u, -7 * u); x.fill(); x.restore();
      } },
    neige: { nom: 'Forêt sous la neige',
      fond(x, w, h) {
        x.fillStyle = degrade(x, h, [[0, '#33436f'], [0.45, '#7a80ab'], [0.75, '#d9b3bd'], [1, '#e9d3d6']]); x.fillRect(0, 0, w, h);
        colline(x, w, h, h * 0.62, h * 0.12, 2, '#9aa0c4');
        for (const [n, y, t, c, neige, s] of [[46, 0.7, 0.15, '#7681a8', '', 50], [30, 0.77, 0.21, '#525f8a', 'rgba(225,230,248,.4)', 60]]) { for (let i = 0; i < n; i++) sapin(x, (i + hz(i, s)) / n * w, h * (y + hz(i, s + 1) * 0.025), h * t * (0.7 + hz(i, s + 2) * 0.6), c, neige); }
        colline(x, w, h, h * 0.8, h * 0.035, 5, '#c9cfe6'); cabane(x, w * 0.79, h * 0.835, h * 0.13, '#4b3a45', '#382b3a', '#f3f4fd');
        for (let i = 0; i < 9; i++) { const px = [0.03, 0.09, 0.16, 0.235, 0.62, 0.68, 0.9, 0.95, 1][i] * w; sapin(x, px, h * (0.87 + hz(i, 71) * 0.05), h * (0.25 + hz(i, 72) * 0.17), '#2c3a60', 'rgba(238,241,253,.75)'); }
        colline(x, w, h, h * 0.91, h * 0.03, 9, '#e6e9f6'); 
      },
      anime(x, w, h, t) { for (let i = 0; i < 210; i++) { const p = hz(i, 3), y = (hz(i) + t * (0.025 + p * 0.055)) % 1.05 * h, X = (hz(i, 1) + Math.sin(t * 0.4 + i) * 0.008 + t * 0.004 + 1) % 1 * w; x.globalAlpha = 0.35 + p * 0.55; rond(x, X, y, (0.9 + p * p * 3.6) * h / 900, '#fff'); } x.globalAlpha = 1; } },
    chambre: { nom: 'Ma chambre', image: 'media/chambre.webp', fond(x, w, h, i) { couvrir(x, w, h, i); }, anime: (x, w, h, t) => poussieres(x, w, h, t, '255,250,230') },
    chambreNuit: { nom: 'Ma chambre, la nuit', image: 'media/chambre-nuit.webp', fond(x, w, h, i) { couvrir(x, w, h, i); },
      anime: (x, w, h, t) => poussieres(x, w, h, t, '255,215,150') },
  };

  // Un seul canvas, gardé d'un rendu à l'autre pour que le fond ne clignote pas
  const toile = document.createElement('canvas'), fixe = document.createElement('canvas'); toile.setAttribute('aria-hidden', 'true');
  let courant = '', image = null, src = '', taille = '', demande = 0, dernier = 0;
  const vignettes = {};
  const scene = () => LISTE[courant] || !src && LISTE.pluie || { image: src, fond: (x, w, h, i) => couvrir(x, w, h, i), anime() {} };
  function dessiner(ms = performance.now()) {
    const s = scene(), r = Math.min(devicePixelRatio || 1, 1.5), w = Math.round(toile.clientWidth * r), h = Math.round(toile.clientHeight * r); if (!w || !h) return;
    const cle = `${w}x${h}`, attente = s.image && !(image?.complete && image.naturalWidth);
    if (taille !== cle) { toile.width = fixe.width = w; toile.height = fixe.height = h; }
    const x = toile.getContext('2d');
    if (attente) { taille = ''; x.fillStyle = '#3a2f45'; x.fillRect(0, 0, w, h); return; }
    if (taille !== cle) { taille = cle; s.fond(fixe.getContext('2d'), w, h, image); }
    x.drawImage(fixe, 0, 0); s.anime(x, w, h, ms / 1000 + 40);
  }
  const boucle = ms => { demande = 0; if (!toile.isConnected) return; if (ms - dernier > 30) { dernier = ms; dessiner(ms); } if (!calme()) demande = requestAnimationFrame(boucle); };
  addEventListener('resize', () => { if (toile.isConnected) dessiner(); });
  return {
    LISTE,
    poser(zone, id, photo) { // photo : l'image de la personne, quand ce n'est pas une scène d'ici
      const nouveau = Object.hasOwn(LISTE, id) ? LISTE[id].image || '' : photo;
      if (id !== courant || nouveau !== src) { courant = id; src = nouveau; taille = ''; image = null; if (src) { image = new Image(); image.onload = () => { if (toile.isConnected) dessiner(); }; image.src = src; } }
      if (toile.parentNode !== zone) zone.append(toile);
      dessiner(); if (!demande) demande = requestAnimationFrame(boucle);
    },
    vignette(id) { // petite image de la scène, calculée une seule fois
      const s = LISTE[id]; if (s.image) return s.image;
      if (!vignettes[id]) { const c = document.createElement('canvas'); c.width = 320; c.height = 200; const x = c.getContext('2d'); s.fond(x, 320, 200); s.anime(x, 320, 200, 47); vignettes[id] = c.toDataURL('image/jpeg', 0.85); }
      return vignettes[id];
    },
  };
})();
