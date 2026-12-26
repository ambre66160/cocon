// Mini-moi : un petit personnage en 3D qui vit dans la chambre et va faire ce que tu viens de noter.
//   creerFigure = le dessin (modèle sculpté dans Blender, animé par la carte graphique) ; pose = les gestes ; mini = les déplacements
const PEAUX = ['#f8d9c4', '#efc09c', '#d99f75', '#b87a50', '#8a5636', '#5b3826'];
const CHEVEUX = [['Noir', '#2b2226'], ['Brun', '#5a3826'], ['Châtain', '#8d5a34'], ['Blond', '#dcb068'], ['Roux', '#b9552c'], ['Gris', '#a9a3a6'], ['Prune', '#8a3a5c']];
const COUPES = ['Court', 'Carré', 'Long', 'Chignon', 'Bouclé', 'Voile'];
const TENUES = [['Framboise', '#b5476b', '#46323f'], ['Sauge', '#8fb09a', '#f0e2cd'], ['Ciel', '#7fa9cb', '#3b4660'], ['Miel', '#e0a94f', '#6a4a3a'], ['Crème', '#f3e5d3', '#a9677a'], ['Nuit', '#4a4767', '#c9b6c9'], ['Citron', '#f5e9b0', '#24365e']];
const PERSO_DEFAUT = '0-3-1-6-0'; // peau, coupe, cheveux, tenue, lunettes
const lirePerso = s => /^[0-5]-[0-5]-[0-6]-[0-6]-[01]$/.test(s) ? s.split('-').map(Number) : lirePerso(PERSO_DEFAUT);

// Le modèle vient de Blender (js/mini-modele.js). Ici : squelette, matières et lumière.
const OS_MINI = Object.fromEntries(['bassin', 'ventre', 'buste', 'cou', 'tete', 'claviculeD', 'claviculeG', 'brasD', 'brasG', 'avantD', 'avantG', 'mainD', 'mainG', 'cuisseD', 'cuisseG', 'tibiaD', 'tibiaG', 'piedD', 'piedG', 'objet'].map((n, i) => [n, i]));
const modeleMini = () => modeleMini.lu ??= (() => {
  const octets = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)), m = MINI_MODELE;
  // Les images sont lues une fois, à une taille que la carte graphique sait réduire proprement
  const images = Promise.all(Object.entries(m.textures).map(([n, src]) => new Promise((ok, non) => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = c.height = 2 ** Math.round(Math.log2(i.width)); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); ok([n, c]); }; i.onerror = () => non(new Error('image ' + n)); i.src = src; })));
  return { sommets: octets(m.sommets), triangles: new Uint16Array(octets(m.triangles).buffer), ombres: octets(m.ombres), clignement: octets(m.clignement), images };
})();
const vec = {
  plus: (a, b, k = 1) => a.map((x, i) => x + b[i] * k), moins: (a, b) => a.map((x, i) => x - b[i]), dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  croix: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unite: a => { const l = Math.hypot(...a) || 1; return a.map(x => x / l); },
};
// Matrices 4 × 4 rangées par colonnes : trois axes et une origine
const mat = {
  de: (x, y, z, o) => [...x, 0, ...y, 0, ...z, 0, ...o, 1],
  fois: (a, b) => Array.from({ length: 16 }, (_, i) => { const c = i >> 2, l = i & 3; return a[l] * b[c * 4] + a[l + 4] * b[c * 4 + 1] + a[l + 8] * b[c * 4 + 2] + a[l + 12] * b[c * 4 + 3]; }),
  point: (m, p) => [0, 1, 2].map(l => m[l] * p[0] + m[l + 4] * p[1] + m[l + 8] * p[2] + m[l + 12]),
  dir: (m, p) => [0, 1, 2].map(l => m[l] * p[0] + m[l + 4] * p[1] + m[l + 8] * p[2]),
  tx: a => { const c = Math.cos(a), s = Math.sin(a); return mat.de([1, 0, 0], [0, c, s], [0, -s, c], [0, 0, 0]); },
  ty: a => { const c = Math.cos(a), s = Math.sin(a); return mat.de([c, 0, -s], [0, 1, 0], [s, 0, c], [0, 0, 0]); },
  tz: a => { const c = Math.cos(a), s = Math.sin(a); return mat.de([c, s, 0], [-s, c, 0], [0, 0, 1], [0, 0, 0]); },
  arc(u, v) { // plus petite rotation qui amène u sur v
    const [x, y, z] = vec.croix(u, v), c = vec.dot(u, v), k = 1 / Math.max(1e-4, 1 + c);
    return mat.de([c + x * x * k, x * y * k + z, x * z * k - y], [x * y * k - z, c + y * y * k, y * z * k + x], [x * z * k + y, y * z * k - x, c + z * z * k], [0, 0, 0]);
  },
  axe: (u, a) => { const c = Math.cos(a), s = Math.sin(a); return mat.de(...[[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(e => vec.plus(vec.plus(e.map(x => x * c), vec.croix(u, e), s), u, vec.dot(u, e) * (1 - c))), [0, 0, 0]); }, // tourne de a autour de u
  autour: (r, de, vers) => { const m = [...r], p = mat.dir(r, de); for (let i = 0; i < 3; i++) m[12 + i] = vers[i] - p[i]; return m; }, // tourne autour de « de », puis pose ce point en « vers »
};

function creerFigure(canvas) {
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: true, preserveDrawingBuffer: true }); if (!gl) return null;
  const glsl = a => `vec3(${a.map(x => x.toFixed(5))})`, { epaule, coude, poignet } = MINI_MODELE.repos;
  const VS = `precision highp float;
  uniform vec4 torsion; // bras droit, bras gauche, avant-bras droit, avant-bras gauche
  // La torsion d'un bras se répartit de l'articulation du haut (rien) à celle du bas (tout) : la manche ne se pince pas au coude
  void tordre(int o,inout vec3 p,inout vec3 n){
    if(o<7||o>10)return;bool av=o>8;vec3 s=vec3(o==7||o==9?-1.:1.,1.,1.),h=(av?${glsl(coude)}:${glsl(epaule)})*s,b=(av?${glsl(poignet)}:${glsl(coude)})*s-h,u=normalize(b);
    float a=(o==7?torsion.x:o==8?torsion.y:o==9?torsion.z:torsion.w)*clamp(dot(p-h,b)/dot(b,b),0.,1.),c=cos(a),z=sin(a);
    p-=h;p=h+p*c+cross(u,p)*z+u*dot(u,p)*(1.-c);n=n*c+cross(u,n)*z+u*dot(u,n)*(1.-c);
  }
  attribute vec3 p,n,d;attribute float ao;attribute vec4 os,poids;attribute vec2 uv;uniform mat4 M[20],monde,VP;uniform vec4 fen;uniform float yeux,mat;varying vec3 R,N,W,E;varying vec2 T;varying float A;
  void main(){R=p*${MINI_MODELE.ech.toFixed(4)};T=uv;A=ao;vec4 q=vec4(R+d*${MINI_MODELE.echD.toFixed(4)}*yeux,1.),m=vec4(n,0.);vec3 P=vec3(0.),K=vec3(0.);
    for(int i=0;i<4;i++){float k=i==0?poids.x:i==1?poids.y:i==2?poids.z:poids.w;int o=int((i==0?os.x:i==1?os.y:i==2?os.z:os.w)+.5);vec3 a=q.xyz,b=m.xyz;tordre(o,a,b);P+=k*(M[o]*vec4(a,1.)).xyz;K+=k*(M[o]*vec4(b,0.)).xyz;}
    W=(monde*vec4(P,1.)).xyz;N=(monde*vec4(K,0.)).xyz;vec4 e=VP*vec4(W,1.);E=e.xyw;gl_Position=vec4((e.xy-fen.xy*e.w)*fen.zw,e.z+(mat>8.5&&mat<9.5?.0045*e.w*smoothstep(.8,.9,R.y):0.),e.w);}`; // à la taille, le pantalon passe toujours sous le pull // fen : la part de l'image que couvre cette toile;
  const FS = `precision highp float;
  varying vec3 R,N,W,E;varying vec2 T;varying float A;uniform sampler2D tex,cachant;uniform highp float mat;uniform float coupe,passe,piece;uniform vec3 cPeau,cChev,cHaut,cBas,oeil,sens,cJour,cCiel,cLampe,lampe;uniform vec2 plage;
  void main(){
    if(piece>.5){float v=texture2D(cachant,E.xy/E.z*.5+.5).r;if(v>.004&&mix(plage.x,plage.y,v)>1./E.z+.00035)discard;} // un meuble est devant
    if(mat>19.5){vec2 u=T*2.-1.;float o=clamp(1.-dot(u,u),0.,1.);gl_FragColor=vec4(0.,0.,0.,o*o*.42);gl_FragColor.rgb=vec3(.16,.08,.05)*gl_FragColor.a;return;}
    if(mat>8.5&&mat<9.5&&R.y>1.016)discard; // le haut du pantalon, caché sous le pull (son ourlet monte à 1.006), le traversait aux hanches
    vec3 n=normalize(N),V=normalize(oeil-W),L=sens,F=normalize(vec3(.8,.35,-.45)),c;float brille=.04,serre=16.,alpha=1.,peau=0.,poil=0.;
    if(dot(n,V)<0.&&mat>3.5&&mat<5.5)n=-n;
    vec4 t=texture2D(tex,T);t.rgb/=max(t.a,.02);
    if(mat<.5){peau=1.;c=t.rgb*t.rgb/vec3(0.640,0.365,0.240);vec3 c0=pow(cPeau,vec3(2.2,2.4,2.4));vec3 k=mix(vec3(.88),vec3(.84,.72,.66),smoothstep(.3,.9,cPeau.g));c=k*c0*mix(vec3(1.),c,1.05);brille=.10;serre=22.;}
    else if(mat<1.5){if(t.a<.5)discard;c=t.rgb*t.rgb;c=mix(vec3(dot(c,vec3(.3,.59,.11))),c,.5)*vec3(1.1,1.,.92);brille=.9;serre=220.;}
    else if(mat<2.5){c=vec3(.012,.007,.006);alpha=t.a;brille=0.;}
    else if(mat<3.5){c=coupe>4.5?vec3(.035,.02,.015):cChev*cChev*.45;alpha=t.a*.9;brille=0.;}
    else if(mat<4.5){float g=t.r;c=cChev*cChev*(.35+1.3*g*g);alpha=clamp(t.a*1.25,0.,1.);poil=1.;}
    else if(mat<5.5){c=cChev*cChev*(.55+.6*T.x);poil=1.;}
    else if(mat<6.5){c=cChev*cChev;brille=.02;}
    else if(mat<7.5){c=vec3(.03,.02,.02);brille=.4;serre=60.;}
    else if(mat<8.5){c=cHaut*cHaut*(.45+1.1*t.r);brille=.0;}
    else if(mat<9.5){c=cBas*cBas*(.6+.8*t.r);brille=.0;}
    else if(mat<10.5){c=t.rgb*t.rgb;brille=.06;}
    else if(mat<12.5){c=vec3(.72,.87,.93);alpha=.3;brille=.6;serre=70.;}
    else if(mat<13.5)c=vec3(.11,.22,.32);
    else if(mat<14.5)c=vec3(.92,.86,.75);
    else if(mat<15.5)c=vec3(.75,.35,.05);
    else{c=vec3(.3,.58,.78);alpha=.75;}
    if(passe<.5&&alpha<.5||passe>.5&&(alpha<.03||alpha>=.5&&poil>.5))discard;
    float nl=dot(n,L),nv=clamp(dot(n,V),0.,1.),ao=A;
    vec3 jour=peau>.5?clamp((nl+vec3(.42,.24,.18))/vec3(1.42,1.24,1.18),0.,1.):vec3(clamp((nl+.25)/1.25,0.,1.));
    vec3 creux=mix(peau>.5?vec3(.42,.2,.16):vec3(.22,.17,.18),vec3(1.),ao);
    float bord=pow(1.-nv,3.)*clamp(dot(n,F)+.45,0.,1.);
    vec3 X=normalize(L+V);float sp=pow(clamp(dot(n,X),0.,1.),serre)*brille;
    vec3 col=c*(cJour*jour+cCiel*(.65+.35*n.y))*creux+(bord*vec3(.3,.22,.17)*(poil>.5?c*2.+.05:vec3(.6))+sp)*ao*cJour;
    vec3 l=lampe-W;float dl=dot(l,l);col+=c*cLampe*clamp((dot(n,l)/sqrt(dl)+.3)/1.3,0.,1.)/(1.+dl)*creux; // la lampe du bureau
    if(poil>.5){float h=dot(n,normalize(L+V+vec3(0.,.35,0.)));col+=(c*1.3+.02)*(pow(clamp(h,0.,1.),24.)*.7*(.4+1.2*t.r)+pow(clamp(h,0.,1.),6.)*.15)*ao*cJour;}
    if(mat>11.5&&mat<12.5)alpha=clamp(alpha+bord*2.+sp,0.,.9);
    col=sqrt(1.-exp(-max(col,0.)*1.25));if(passe<.5)alpha=1.;gl_FragColor=vec4(col*alpha,alpha);
  }`;
  const prog = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn('Mini-moi', gl.getShaderInfoLog(s)); return null; } gl.attachShader(prog, s); }
  ['p', 'n', 'ao', 'os', 'poids', 'uv', 'd'].forEach((a, i) => gl.bindAttribLocation(prog, i, a)); gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog); gl.enable(gl.DEPTH_TEST); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.clearColor(0, 0, 0, 0);
  const { sommets, triangles, ombres, clignement, images } = modeleMini(), tampon = (cible, d) => { const b = gl.createBuffer(); gl.bindBuffer(cible, b); gl.bufferData(cible, d, gl.STATIC_DRAW); return b; };
  tampon(gl.ELEMENT_ARRAY_BUFFER, triangles); const bOmbres = tampon(gl.ARRAY_BUFFER, ombres), bClign = tampon(gl.ARRAY_BUFFER, clignement), bSommets = tampon(gl.ARRAY_BUFFER, sommets);
  for (let i = 0; i < 6; i++) gl.enableVertexAttribArray(i);
  const lieux = {}, un = n => lieux[n] ??= gl.getUniformLocation(prog, n), rvb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255), P = MINI_MODELE.repos, textures = {};
  let coupe = 0, lunettes = 0, dernier = null, pret = false;
  // Une ombre douce sous les pieds : un simple disque posé au sol
  const bSol = tampon(gl.ARRAY_BUFFER, new Float32Array([-1, 0, -1, 0, 0, 1, 0, -1, 1, 0, -1, 0, 1, 0, 1, 1, 0, 1, 1, 1])); gl.bindBuffer(gl.ARRAY_BUFFER, bSommets);
  images.then(async l => {
    const relief = await (creerFigure.cachant ??= new Promise((ok, non) => { const i = new Image(); i.onload = () => ok(i); i.onerror = non; i.src = CHAMBRE_PLAN.cachant; }));
    if (gl.isContextLost()) return;
    const fin = gl.getExtension('EXT_texture_filter_anisotropic'); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    for (const [n, image] of l) {
      textures[n] = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, textures[n]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image); gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); for (const bord of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, bord, gl.CLAMP_TO_EDGE); if (fin) gl.texParameterf(gl.TEXTURE_2D, fin.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    }
    gl.activeTexture(gl.TEXTURE1); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, relief);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); gl.activeTexture(gl.TEXTURE0); gl.uniform1i(un('cachant'), 1);
    pret = true; if (dernier) figure.dessiner(...dernier);
  }).catch(e => console.warn('Mini-moi', e));
  function piece(nom, passe = 0) { // les sommets d'une pièce commencent à son propre décalage : ses triangles se comptent depuis zéro
    const [matiere, v0, , i0, n, texture, clin] = MINI_MODELE.pieces[nom], o = v0 * 22;
    gl.vertexAttribPointer(0, 3, gl.SHORT, true, 22, o); gl.vertexAttribPointer(1, 3, gl.BYTE, true, 22, o + 6); gl.vertexAttribPointer(2, 1, gl.UNSIGNED_BYTE, true, 22, o + 9);
    gl.vertexAttribPointer(3, 4, gl.UNSIGNED_BYTE, false, 22, o + 10); gl.vertexAttribPointer(4, 4, gl.UNSIGNED_BYTE, true, 22, o + 14); gl.vertexAttribPointer(5, 2, gl.UNSIGNED_SHORT, true, 22, o + 18);
    if (clin < 0) { gl.disableVertexAttribArray(6); gl.vertexAttrib3f(6, 0, 0, 0); } else { gl.enableVertexAttribArray(6); gl.bindBuffer(gl.ARRAY_BUFFER, bClign); gl.vertexAttribPointer(6, 3, gl.SHORT, true, 6, clin); }
    if (nom === 'tete') { gl.bindBuffer(gl.ARRAY_BUFFER, bOmbres); gl.vertexAttribPointer(2, 1, gl.UNSIGNED_BYTE, true, 0, coupe * MINI_MODELE.pieces.tete[2]); } // chaque coiffure a son ombre sur le visage
    gl.bindBuffer(gl.ARRAY_BUFFER, bSommets);
    gl.bindTexture(gl.TEXTURE_2D, textures[texture || 'peau']); gl.uniform1f(un('mat'), matiere); gl.uniform1f(un('passe'), passe); gl.drawElements(gl.TRIANGLES, n, gl.UNSIGNED_SHORT, i0 * 2);
  }
  const miroir = (p, s) => [p[0] * s, p[1], p[2]], long = (a, b) => Math.hypot(...vec.moins(b, a)), lisse = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
  const BRAS = [long(P.epaule, P.coude), long(P.coude, P.poignet)], JAMBE = [long(P.hanche, P.genou), long(P.genou, P.cheville)];
  // Coude ou genou : deux segments l1 et l2 entre a et b, pliés du côté de « sens » ; rend l'articulation et le bout réellement atteint
  function plier(a, b, [l1, l2], sens) {
    const ab = vec.moins(b, a), u = vec.unite(ab), d = Math.min(Math.hypot(...ab), (l1 + l2) * 0.998), s = vec.unite(vec.plus(sens, u, -vec.dot(sens, u))), k = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
    return [vec.plus(vec.plus(a, u, k), s, Math.sqrt(Math.max(0, l1 * l1 - k * k))), vec.plus(a, u, d)];
  }
  const figure = {
    perdu: () => gl.isContextLost(),
    habiller(perso) { const [p, c, h, t, l] = lirePerso(perso); gl.uniform3fv(un('cPeau'), rvb(PEAUX[p])); gl.uniform3fv(un('cChev'), rvb(CHEVEUX[h][1])); gl.uniform3fv(un('cHaut'), rvb(TENUES[t][1])); gl.uniform3fv(un('cBas'), rvb(TENUES[t][2])); gl.uniform1f(un('coupe'), c); coupe = c; lunettes = l; },
    // decor : { vue: centre et grossissement } pour le portrait, ou { piece: true, x, z, couche, fen, phase } dans la chambre
    dessiner(q, cap, objet, decor = {}) {
      dernier = [q, cap, objet, decor]; if (!pret) return;
      const I = mat.tx(0), M = Array(20).fill(I), O = OS_MINI, B = [q[0], q[1], q[2]], C = [q[0] + q[3], q[1] + P.C[1] - P.B[1], q[2] + q[4]], suit = p => vec.plus(C, vec.moins(p, P.C)), torsion = [0, 0, 0, 0], prises = [];
      const dos = mat.arc([0, 1, 0], vec.unite(vec.moins(C, B))), tour = k => mat.fois(mat.tz(q[6] * k), mat.tx(q[5] * k));
      M[O.bassin] = mat.autour(I, P.B, B); M[O.ventre] = mat.autour(dos, P.B, B); M[O.buste] = mat.autour(dos, P.C, C); M[O.cou] = mat.autour(tour(0.45), P.cou, suit(P.cou)); M[O.tete] = mat.autour(tour(1), P.H, mat.point(M[O.cou], P.H));
      [-1, 1].forEach((s, i) => { // i = 0 : sa droite
        // Bras : l'épaule monte un peu quand la main passe au-dessus
        const k0 = miroir(P.clavicule, s), e0 = miroir(P.epaule, s), c0 = miroir(P.coude, s), p0 = miroir(P.poignet, s), vise = vec.plus(C, q.slice(7 + i * 3, 10 + i * 3));
        const Kc = mat.autour(mat.tz(s * 0.42 * lisse(-0.1, 0.45, q[8 + i * 3])), k0, suit(k0)), e = mat.point(Kc, e0);
        // Le coude pointe vers l'arrière quand le bras pend, vers le bas quand il se lève ou s'avance : jamais dans l'axe du bras, sinon il sauterait d'un côté à l'autre
        const portee = vec.unite(vec.moins(vise, e)), leve = lisse(-0.8, 0.8, portee[1] + 1.2 * Math.max(0, portee[2])), [co, but] = plier(e, vise, BRAS, [s * (0.12 + 0.06 * leve), -leve, -1 + 0.65 * leve]);
        // Le bras tourne sur lui-même pour que l'avant-bras se plie dans le sens naturel du coude
        const b0 = vec.unite(vec.moins(c0, e0)), f0 = vec.unite(vec.moins(p0, c0)), b1 = vec.unite(vec.moins(co, e)), f1 = vec.unite(vec.moins(but, co)), angle = (u, v, axe) => Math.atan2(vec.dot(vec.croix(u, v), axe), vec.dot(u, v) - vec.dot(u, axe) * vec.dot(v, axe));
        const Rb = mat.arc(b0, b1), roule = angle(mat.dir(Rb, f0), f1, b1), Rp = mat.fois(mat.axe(b1, roule), Rb), Ra = mat.fois(mat.arc(vec.unite(mat.dir(Rp, f0)), f1), Rp);
        // Main : les doigts prolongent l'avant-bras, la paume regarde où le geste le demande
        const base = (y, v) => { const z = vec.unite(vec.plus(v, y, -vec.dot(v, y))); return [vec.croix(y, z), y, z]; }, y0 = miroir(P.doigts, s), y = vec.unite(vec.moins(but, co)), de = base(y0, miroir(P.paume, s)), vers = base(y, q.slice(20 + i * 3, 23 + i * 3));
        const Rm = mat.de(...[0, 1, 2].map(j => [0, 1, 2].map(l => vers[0][l] * de[0][j] + vers[1][l] * de[1][j] + vers[2][l] * de[2][j])), [0, 0, 0]);
        // L'avant-bras accompagne la main ; près du demi-tour, où le sens s'inverse, il revient doucement à zéro
        const ecart = angle(mat.dir(Ra, de[2]), vers[2], y), vrille = ecart * 0.6 * (1 - lisse(2.1, Math.PI, Math.abs(ecart)));
        torsion[i] = roule; torsion[2 + i] = vrille;
        M[O.claviculeD + i] = Kc; M[O.brasD + i] = mat.autour(Rb, e0, e); M[O.avantD + i] = mat.autour(Ra, c0, co); M[O.mainD + i] = mat.autour(Rm, p0, but);
        prises.push(vec.plus(vec.plus(but, y, 0.105), vers[2], 0.036));
        // Jambe
        const h0 = miroir(P.hanche, s), g0 = miroir(P.genou, s), a0 = miroir(P.cheville, s), h = vec.plus(B, vec.moins(h0, P.B)), [g, a] = plier(h, vec.plus(q.slice(13 + i * 3, 16 + i * 3), [0, P.cheville[1] - 0.1, 0]), JAMBE, [s * 0.08, 0.25, 0.95]);
        const Rc = mat.arc(vec.unite(vec.moins(g0, h0)), vec.unite(vec.moins(g, h))), d0 = vec.unite(vec.moins(a0, g0)), d1 = vec.unite(vec.moins(a, g)), Rt = mat.fois(mat.arc(vec.unite(mat.dir(Rc, d0)), d1), Rc);
        M[O.cuisseD + i] = mat.autour(Rc, h0, h); M[O.tibiaD + i] = mat.autour(Rt, g0, g); M[O.piedD + i] = mat.autour(mat.arc(d0, vec.unite(vec.plus(d0.map(k => k * 0.8), d1, 0.2))), a0, a);
      });
      gl.viewport(0, 0, canvas.width, canvas.height); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.disable(gl.BLEND);
      const { piece: dedans, vue = [0, 0, 1] } = decor, c2 = Math.cos(0.2), s2 = Math.sin(0.2), lum = LUMIERES[dedans ? decor.phase : 'portrait'];
      const monde = dedans ? mat.fois(mat.de([1, 0, 0], [0, 1, 0], [0, 0, 1], [decor.x, decor.y || 0, decor.z]), decor.couche ? mat.fois(mat.tz(Math.PI / 2), mat.ty(cap)) : mat.ty(cap)) : mat.ty(cap);
      gl.uniformMatrix4fv(un('monde'), false, monde); gl.uniform1f(un('piece'), +!!dedans); gl.uniform2fv(un('plage'), CHAMBRE_PLAN.cache);
      if (dedans) { gl.uniformMatrix4fv(un('VP'), false, CHAMBRE_PLAN.vp); gl.uniform4fv(un('fen'), decor.fen); gl.uniform3fv(un('oeil'), CHAMBRE_PLAN.oeil); }
      else { gl.uniformMatrix4fv(un('VP'), false, [0.8 * canvas.height / canvas.width, 0, 0, 0, 0, 0.8 * c2, -0.3 * s2, 0, 0, -0.8 * s2, -0.3 * c2, 0, 0, -0.88, 0.15, 1]); gl.uniform4fv(un('fen'), [vue[0], vue[1], vue[2], vue[2]]); gl.uniform3fv(un('oeil'), [0, 20, 98]); }
      gl.uniform3fv(un('sens'), vec.unite(lum[0])); gl.uniform3fv(un('cJour'), lum[1]); gl.uniform3fv(un('cCiel'), lum[2]); gl.uniform3fv(un('cLampe'), lum[3]); gl.uniform3fv(un('lampe'), CHAMBRE_PLAN.lampe); gl.uniform1f(un('yeux'), q[19]); gl.uniform4fv(un('torsion'), torsion);
      const main = (i, tient) => tient ? 'mainPrise' : q[8 + i * 3] > -0.05 ? 'mainPlate' : 'mainOuverte'; // une main levée s'ouvre en grand
      const os = m => { M[O.objet] = m; gl.uniformMatrix4fv(un('M'), false, M.flat()); }, fondre = f => { gl.enable(gl.BLEND); gl.depthMask(false); f(); gl.depthMask(true); gl.disable(gl.BLEND); };
      const e = 1 / MINI_MODELE.ech; os(mat.fois(mat.de([1, 0, 0], [0, 1, 0], [0, 0, 1], [q[0], 0.012, (q[15] + q[18]) / 2 + 0.05]), mat.fois(mat.ty(-cap), mat.de([0.46 * e, 0, 0], [0, e, 0], [0, 0, 0.34 * e], [0, 0, 0]))));
      if (!decor.couche) fondre(() => { // l'ombre au sol, pâlie quand on saute
        gl.bindBuffer(gl.ARRAY_BUFFER, bSol); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0); gl.vertexAttribPointer(5, 2, gl.FLOAT, false, 20, 12); for (const i of [1, 2, 3, 4, 6]) gl.disableVertexAttribArray(i);
        gl.vertexAttrib3f(1, 0, 1, 0); gl.vertexAttrib1f(2, 1); gl.vertexAttrib4f(3, 19, 19, 19, 19); gl.vertexAttrib4f(4, 1, 0, 0, 0); gl.vertexAttrib3f(6, 0, 0, 0); gl.uniform1f(un('mat'), 20); gl.uniform1f(un('passe'), 1); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        for (const i of [1, 2, 3, 4]) gl.enableVertexAttribArray(i); gl.bindBuffer(gl.ARRAY_BUFFER, bSommets);
      });
      os(I); piece('tete'); piece('yeux'); for (const n of ['pull', ...(decor.couche ? [] : ['pantalon', 'baskets']), main(0, objet) + 'D', main(1, objet > 2) + 'G']) piece(n);
      piece('coupe' + coupe); if (coupe === 3 || coupe === 4) piece(`coupe${coupe}b`); if (lunettes) piece('lunettes');
      fondre(() => { piece('sourcils', 1); piece('cils', 1); if (coupe < 4) piece('coupe' + coupe, 1); }); // les bords fins des mèches, par-dessus
      const en = (o, r) => { const m = [...r]; for (let i = 0; i < 3; i++) m[12 + i] = o[i]; return m; };
      if (objet === 1) { os(en(prises[0], mat.tx(q[5] * 3.2))); fondre(() => { gl.depthMask(true); piece('eau', 1); gl.depthMask(false); piece('verre', 1); }); }
      else if (objet === 2) { os(en(prises[0], mat.fois(mat.tz(0.12), mat.tx(Math.PI)))); piece('brosse'); piece('poils'); }
      else if (objet === 3) { os(en(vec.plus(prises[0].map((x, i) => (x + prises[1][i]) / 2), [0, 0.02, 0.02]), mat.fois(mat.tx(0.62), mat.ty(Math.PI)))); piece('livre'); piece('pages'); }
      else if (objet === 4) { os(en(vec.plus(prises[1], [-0.05, 0.02, 0.02]), mat.fois(mat.tx(0.95), mat.ty(Math.PI)))); piece('carnet'); piece('feuille'); os(en(prises[0], mat.fois(mat.tz(0.5), mat.tx(-0.35)))); piece('crayon'); piece('mine'); }
    },
  };
  return figure;
}

// La lumière qui tombe sur mini-moi : direction, couleur, lumière ambiante, lampe du bureau
const LUMIERES = {
  portrait: [[-0.55, 0.62, 0.62], [1.2, 1.08, 0.96], [0.36, 0.3, 0.3], [0, 0, 0]], jour: [[-0.25, 0.62, 0.74], [1.12, 1.02, 0.93], [0.5, 0.44, 0.42], [0, 0, 0]], aube: [[-0.25, 0.62, 0.74], [1.08, 0.93, 0.8], [0.46, 0.38, 0.36], [0, 0, 0]],
  soir: [[-0.3, 0.55, 0.78], [0.95, 0.66, 0.46], [0.4, 0.3, 0.26], [1.1, 0.6, 0.26]], nuit: [[-0.2, 0.7, 0.68], [0.3, 0.29, 0.42], [0.2, 0.17, 0.25], [2.4, 1.3, 0.56]],
};

// ---- Les gestes. Une pose = 26 nombres : bassin (3), buste penché (2), tête (2), poignets (6), pieds (6), yeux fermés (1), sens des paumes (6)
const OBJETS = { boire: 1, laver: 2, lire: 3, ecrire: 4 };
function pose(geste, t) {
  const s = Math.sin, resp = s(t * 1.9) * 0.008, cligne = t % 4.3 > 4.15 ? 1 : 0;
  const q = (o = {}) => [...(o.bassin || [0.015, 1 + resp * 0.5, 0]), ...(o.buste || [-0.015, 0]), ...(o.tete || [0, 0.1 + s(t * 0.8) * 0.04]), ...(o.d || [-0.25, -0.465 + resp, 0.06]), ...(o.g || [0.25, -0.465 + resp, 0.06]), ...(o.pd || [-0.12, 0.1, 0]), ...(o.pg || [0.145, 0.1, 0.03]), o.yeux ?? cligne, ...(o.pad || [1, 0, -0.35]), ...(o.pag || [-1, 0, -0.35])]; // au repos : bras le long du corps
  const assis = { bassin: [0, 0.665 + resp * 0.5, -0.24], buste: [0, 0], pd: [-0.12, 0.1 + s(t * 1.6) * 0.02, 0.24], pg: [0.12, 0.1 - s(t * 1.6) * 0.02, 0.24], d: [-0.12, -0.33, 0.24], g: [0.12, -0.33, 0.24], pad: [0.1, -1, 0], pag: [-0.1, -1, 0] };
  switch (geste) {
    case 'marche': { const p = t * 7, x = s(p), y = Math.cos(p); return q({ bassin: [0, 0.975 + Math.abs(y) * 0.022, 0], buste: [0, 0.03], tete: [0, x * 0.03], pd: [-0.1, 0.1 + Math.max(0, y) * 0.1, x * 0.27], pg: [0.1, 0.1 + Math.max(0, -y) * 0.1, -x * 0.27], d: [-0.23, -0.48, -x * 0.2], g: [0.23, -0.48, x * 0.2] }); }
    case 'boire': { const h = Math.min(1, Math.max(0, s(t * 1.7 - 0.6) * 1.8)); return q({ tete: [-0.2 * h, 0], d: [-0.2 + h * 0.13, -0.2 + h * 0.25, 0.26 - h * 0.05], yeux: h > 0.6 ? 1 : 0, pad: [1, 0, 0.1] }); }
    case 'laver': return q({ d: [-0.15 + s(t * 17) * 0.016, 0.045, 0.2], tete: [0.05, s(t * 8.5) * 0.05], pad: [0.3, 0, -1] });
    case 'sport': { const p = (1 - Math.cos(t * 7.5)) / 2, saut = Math.abs(s(t * 7.5)) * 0.1; return q({ bassin: [0, 0.98 + saut, 0], buste: [0, 0], d: [-0.24 - s(p * 3.14) * 0.2 - p * 0.1, -0.46 + p * 0.88, 0.04], g: [0.24 + s(p * 3.14) * 0.2 + p * 0.1, -0.46 + p * 0.88, 0.04], pd: [-0.12 - p * 0.18, 0.1 + saut, 0], pg: [0.12 + p * 0.18, 0.1 + saut, 0], tete: [0, 0], pad: [0.6, 0, 1], pag: [-0.6, 0, 1] }); }
    case 'lire': return q({ d: [-0.13, -0.17 + resp, 0.27], g: [0.13, -0.17 + resp, 0.27], tete: [0.24, s(t * 0.9) * 0.05], pad: [1, 0.5, -0.2], pag: [-1, 0.5, -0.2] });
    case 'ecrire': return q({ ...assis, d: [-0.02 + s(t * 9) * 0.025, -0.1 + s(t * 5) * 0.012, 0.29], g: [0.11, -0.2, 0.25], tete: [0.24, 0.06], pad: [0.6, -1, -0.2], pag: [-0.2, 1, -0.2] });
    case 'joie': { const saut = Math.abs(s(t * 6)) * 0.13; return q({ bassin: [0, 0.98 + saut, 0], buste: [0, 0], d: [-0.36, 0.38, 0.05], g: [0.36, 0.38, 0.05], pd: [-0.14, 0.1 + saut, 0], pg: [0.14, 0.1 + saut, 0], tete: [-0.08, s(t * 6) * 0.08], yeux: 1, pad: [0, 0, 1], pag: [0, 0, 1] }); }
    case 'salut': return q({ g: [0.36 + s(t * 10) * 0.06, 0.3, 0.12], pag: [0, 0, 1] });
    case 'assis': return q({ ...assis, tete: [0.02, s(t * 0.7) * 0.06] });
    case 'calme': return q({ ...assis, bassin: [0, 0.665 + s(t * 1.2) * 0.008, -0.24], tete: [0.08, 0], yeux: 1 });
    case 'dodo': return q({ bassin: [0, 1 + resp * 0.4, 0], buste: [0, 0], tete: [0.12, 0.1], yeux: 1, d: [-0.16, -0.12, 0.3], g: [0.1, -0.2, 0.32] }); // allongé sur le côté
    default: return q();
  }
}

// ---- Les lieux, en mètres sur le sol de la chambre : x depuis le mur de gauche, z depuis le mur du fond. `par` : l'étape précédente du chemin
const LIEUX = {
  centre: { x: 2.5, z: 2.2 }, devant: { x: 1.9, z: 1.9, par: 'centre' }, coin: { x: 1.1, z: 1.75, par: 'devant' }, tapisBord: { x: 4.5, z: 2.1, par: 'centre' },
  soin: { x: 0.92, z: 1.25, par: 'coin', geste: 'laver', cap: -0.45 }, repos: { x: 2.2, z: 1.06, par: 'devant', geste: 'calme', cap: 0.1 }, bureau: { x: 3.72, z: 1.27, par: 'centre', geste: 'ecrire', cap: 0.12 },
  eau: { x: 4.15, z: 1.2, par: 'tapisBord', geste: 'boire', cap: -0.25 }, lecture: { x: 4.6, z: 1.0, par: 'tapisBord', geste: 'lire', cap: -0.2 }, sport: { x: 5.6, z: 1.74, par: 'tapisBord', geste: 'sport', cap: -0.15 },
  oreiller: { x: 2.8, z: 0.64, y: 0.69, par: 'repos', geste: 'dodo', cap: 0.1 },
};
// Du sol de la chambre à l'image, par la même caméra que les meubles : centre et demi-hauteur du personnage, en part d'image
function projeter(x, y, z) { const v = CHAMBRE_PLAN.vp, k = CHAMBRE_PLAN.k, p = [x * k, y, z * k], l = i => v[i] * p[0] + v[i + 4] * p[1] + v[i + 8] * p[2] + v[i + 12], w = l(3); return { x: l(0) / w, y: l(1) / w, w }; }
function trajet(de, a) {
  const remonter = l => { const r = [l]; while (LIEUX[l].par) r.push(l = LIEUX[l].par); return r; }, x = remonter(de), y = remonter(a), commun = x.find(l => y.includes(l));
  return [...x.slice(1, x.indexOf(commun) + 1), ...y.slice(0, y.indexOf(commun)).reverse()];
}
const heureDodo = (h = new Date().getHours()) => h >= 23 || h < 6;

const mini = (() => {
  const corps = document.createElement('div'), bulle = document.createElement('button'); let figure, toile, demande = 0, dernier = 0, vu = true, perso = null, finesse = 1, lentes = 0;
  const m = { x: 0, z: 0, cap: 0, lieu: '', chemin: [], geste: '', objet: 0, t: 0, fin: 0, q: null, suite: null, attente: null, promenade: 0 };
  let faits = null, etatVu = null, jourVu = '', parole = null, minuteur = 0;
  const immobile = () => calme() || etat.profil.fige, base = () => { const h = new Date().getHours(); return heureDodo(h) ? 'oreiller' : h >= 21 ? 'repos' : 'centre'; };

  function installer() {
    corps.className = 'mini'; bulle.type = 'button'; bulle.className = 'mini-bulle'; bulle.dataset.act = 'jauge'; bulle.dataset.ou = 'bulle';
    corps.innerHTML = '<canvas width="240" height="400" aria-hidden="true"></canvas><button type="button" class="mini-toucher" data-act="mini" aria-label="Changer l’allure de mon mini-moi"></button><span class="mini-z" aria-hidden="true"><i>z</i><i>z</i><i>z</i></span>';
    toile = $('canvas', corps); figure = creerFigure(toile);
    toile.addEventListener('webglcontextlost', e => { e.preventDefault(); figure = null; }); toile.addEventListener('webglcontextrestored', () => { figure = creerFigure(toile); perso = null; reveiller(); });
    new IntersectionObserver(e => { vu = e.at(-1).isIntersecting; reveiller(); }).observe(corps);
    poserA(base());
  }
  function poserA(l) { Object.assign(m, { x: LIEUX[l].x, z: LIEUX[l].z, lieu: l, chemin: [], cap: LIEUX[l].cap || 0 }); gesteDuLieu(); }
  const gesteDuLieu = () => changerGeste(m.lieu === 'oreiller' ? 'dodo' : m.lieu === 'repos' ? 'assis' : 'debout');
  function changerGeste(g, duree = 0) { if (m.geste !== g) m.t = 0; m.geste = g; m.fin = duree; if (g !== 'marche') m.objet = OBJETS[g] || 0; corps.classList.toggle('dort', g === 'dodo'); }
  function aller(l, puis) {
    m.suite = puis || null;
    if (l === m.lieu && !m.chemin.length) { arrive(); return; }
    if (immobile()) { poserA(l); arrive(); return; }
    if (m.lieu === 'oreiller' || l === 'oreiller') { // se lever ou se coucher : un fondu, puis la marche
      const c = l === 'oreiller' && m.lieu !== 'repos' ? null : l === 'oreiller' ? 'oreiller' : 'repos';
      if (c) { corps.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260 }).onfinish = () => { poserA(c); m.q = null; corps.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320 }); if (c === l) arrive(); else aller(l, puis); }; return; }
      aller('repos', () => aller('oreiller', puis)); return;
    }
    m.chemin = trajet(m.lieu, l); changerGeste('marche'); m.objet = 0; reveiller();
  }
  function arrive() { const f = m.suite; m.suite = null; if (f) f(); else gesteDuLieu(); reveiller(); }
  function rentrer() { m.promenade = 9 + Math.random() * 9; aller(base()); }

  function avancer(dt) {
    m.t += dt;
    if (m.chemin.length) {
      const c = LIEUX[m.chemin[0]], dx = c.x - m.x, dz = c.z - m.z, d = Math.hypot(dx, dz), v = 1.05 * dt; // un pas tranquille, en mètres par seconde
      if (d <= v) { m.x = c.x; m.z = c.z; m.lieu = m.chemin.shift(); if (!m.chemin.length) arrive(); }
      else { m.x += dx / d * v; m.z += dz / d * v; tourner(Math.atan2(dx, dz), dt * 9); }
    } else {
      tourner(m.geste === 'debout' ? (m.regard || 0) : m.geste === 'salut' || m.geste === 'joie' ? 0 : LIEUX[m.lieu].cap || 0, dt * 7);
      if (m.fin && m.t > m.fin) { m.fin = 0; const a = m.attente; m.attente = null; if (a) faire(a); else rentrer(); }
      else if (m.geste === 'debout' && m.t > (m.promenade || 10)) { // de temps en temps, quelques pas ou un signe
        m.promenade = 9 + Math.random() * 9; m.regard = (Math.random() - 0.5) * 0.9;
        if (Math.random() < 0.4) changerGeste('salut', 2); else aller(['centre', 'tapisBord', 'devant'].filter(l => l !== m.lieu)[Math.floor(Math.random() * 2)]);
      }
    }
  }
  function tourner(vers, k) { const d = Math.atan2(Math.sin(vers - m.cap), Math.cos(vers - m.cap)); m.cap += d * Math.min(1, k); }
  function dessiner(dt) {
    if (perso !== etat.profil.perso) { perso = etat.profil.perso; figure?.habiller(perso); }
    const cible = pose(m.geste, immobile() ? 1.3 : m.t), k = !m.q || immobile() ? 1 : 1 - Math.exp(-dt * 16); m.q = m.q ? m.q.map((x, i) => x + (cible[i] - x) * k) : cible;
    // Sa toile couvre 2,75 unités de haut autour de lui, à la distance où il se trouve : la chambre et lui ont la même échelle
    const dort = m.geste === 'dodo', c = dort ? projeter(LIEUX.oreiller.x - 1.45, 0.78, m.z) : projeter(m.x, 1.13, m.z), haut = projeter(m.x, 2.13, m.z).y - projeter(m.x, 1.13, m.z).y, dy = haut * 1.375, dx = dy * 0.6 * 9 / 16;
    const pc = v => v / BORD, g = pc(c.x) * 50 + 50, t = 50 - pc(c.y) * 50, prof = profondeurDe(c.w);
    corps.style.cssText = `left:calc(${g}% - var(--cx, 0) * ${prof * 3.52}%);top:calc(${t}% - var(--cy, 0) * ${prof * 2.28}%);height:${pc(dy) * 100}%`;
    const tete = projeter(m.x, m.q[1] + 0.85, m.z); const cote = tete.x > 0.1; bulle.classList.toggle('a-gauche', cote); bulle.style.left = `${dort ? 25 : pc(tete.x) * 50 + 50 + pc(dx) * (cote ? -24 : 24)}%`; bulle.style.top = `${dort ? 44 : 50 - pc(tete.y) * 50 + (tete.x > 0.3 ? 12 : 0)}%`; // plus bas à droite, pour laisser le texte libre
    const phase = phaseDuJour(); figure?.dessiner(m.q, m.cap, m.objet, { piece: true, x: m.x * CHAMBRE_PLAN.k, y: dort ? LIEUX.oreiller.y : 0, z: m.z * CHAMBRE_PLAN.k, couche: dort, fen: [c.x, c.y, 1 / dx, 1 / dy], phase });
  }
  function boucle(ts) {
    demande = 0; if (!corps.isConnected || !vu || document.hidden || immobile()) return;
    const dt = (ts - dernier) / 1000; if (dt < (m.geste === 'debout' || m.geste === 'dodo' ? 0.045 : 0.03)) return reveiller();
    // Appareil trop lent : on dessine un peu moins fin plutôt que de saccader
    lentes = dt > 0.075 && dt < 1 ? lentes + 1 : 0; if (lentes > 11 && finesse > 0.85) { lentes = 0; finesse *= 0.8; toile.height = Math.round(toile.height * 0.8); toile.width = Math.round(toile.height * 0.6); }
    dernier = ts; avancer(Math.min(0.1, dt)); dessiner(Math.min(0.1, dt)); reveiller();
    if (m.geste === 'marche') suivreDuRegard();
  }
  function reveiller() { if (!corps.isConnected) return; if (immobile()) { dessiner(1); return; } if (!demande) demande = requestAnimationFrame(boucle); }
  // Sur téléphone, la chambre défile : on garde mini-moi à l'écran quand il se déplace
  const cadrer = v => (projeter(m.x, 1, m.z).x / BORD / 2 + 0.5) * v.scrollWidth - v.clientWidth * 0.42;
  function suivreDuRegard() { const v = corps.closest('.piece-vue'); if (v && v.scrollWidth > v.clientWidth) v.scrollLeft += (cadrer(v) - v.scrollLeft) * 0.12; }

  function parler() { const c = conseil(); bulle.textContent = parole || c.texte; bulle.dataset.id = c.zone; }
  function faire(z) {
    if (z !== 'joie' && m.fin && m.lieu !== z && !m.chemin.length) { m.attente = z; m.fin = Math.min(m.fin, m.t + 0.8); return; }
    if (z === 'joie') { aller('centre', () => changerGeste('joie', 3.2)); return; }
    const e = etatZone(z, aujourdhui()); parole = `${ZONES[z].nom}, ${e.fait} sur ${e.sur}`; parler();
    clearTimeout(minuteur); minuteur = setTimeout(() => { parole = null; parler(); }, 5500);
    const fini = Object.keys(ZONES).every(x => etatZone(x, aujourdhui()).part === 1);
    if (fini) m.attente = 'joie';
    aller(z, () => { changerGeste(LIEUX[z].geste, 4.2); if (immobile()) { m.fin = 0; dessiner(1); } });
  }
  return {
    poser(racine) {
      const place = $('.mini-place', racine); if (!place) return;
      if (!toile) installer();
      place.replaceWith(corps); $('.piece-scene', racine).append(bulle); parler();
      if (m.attente && !m.fin) { const a = m.attente; m.attente = null; faire(a); }
      if (immobile() && m.chemin.length) poserA(m.chemin.at(-1));
      const r = toile.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1) * ($('.approche', racine) ? 0.75 : 1), haut = Math.round(Math.min(900, Math.max(480, r.height * dpr)) * finesse);
      if (Math.abs(toile.height - haut) > 40) { toile.height = haut; toile.width = Math.round(haut * 0.6); }
      reveiller();
    },
    centrer(vue) { vue.scrollLeft = cadrer(vue); },
    // Compare la journée au dernier affichage : ce qui a avancé, mini-moi va le faire
    suivre(agir) {
      const k = aujourdhui(), n = Object.fromEntries(Object.keys(ZONES).map(z => [z, etatZone(z, k).fait])), z = agir && faits && etatVu === etat && jourVu === k && Object.keys(n).find(x => n[x] > faits[x]);
      faits = n; etatVu = etat; jourVu = k; if (!z) return;
      if (corps.isConnected) faire(z); else m.attente = z; // depuis une autre page, il s'y mettra au retour
    },
    saluer() { if (!m.chemin.length && !m.fin && m.geste === 'debout') changerGeste('salut', 2); },
  };
})();
document.addEventListener('visibilitychange', () => { if (!document.hidden && $('.piece')) mini.poser($('#page')); });

// ---- Choisir son allure
function ouvrirMini() {
  const v = lirePerso(etat.profil.perso), nuancier = (nom, titre, l, i) => `<fieldset class="champ"><legend>${titre}</legend><div class="nuancier">${l.map(([n, c, b], j) => `<label class="nuance"><input type="radio" name="${nom}" value="${j}" ${v[i] === j ? 'checked' : ''} aria-label="${n}"><span title="${n}" style="background:${b ? `linear-gradient(${c} 58%, ${b} 58%)` : c}"></span></label>`).join('')}</div></fieldset>`;
  const puces = (nom, titre, l, i) => `<fieldset class="champ"><legend>${titre}</legend><div class="puces">${l.map((n, j) => `<label class="puce"><input type="radio" name="${nom}" value="${j}" ${v[i] === j ? 'checked' : ''}><span>${n}</span></label>`).join('')}</div></fieldset>`;
  const d = ouvrir(`${tete('Mon mini-moi')}<form class="form mini-form"><div class="mini-apercu"><canvas width="384" height="640" role="img" aria-label="Aperçu de mon mini-moi"></canvas></div><div class="mini-choix">
    ${nuancier('peau', 'Peau', PEAUX.map((c, i) => [`Teinte ${i + 1}`, c]), 0)}${puces('coupe', 'Coiffure', COUPES, 1)}${nuancier('cheveux', 'Couleur', CHEVEUX, 2)}${nuancier('tenue', 'Tenue', TENUES, 3)}${puces('lunettes', 'Lunettes', ['Sans', 'Avec'], 4)}</div>
    <footer class="boite-pied"><button class="btn principal">Enregistrer</button></footer></form>`);
  const f = $('form', d), fig = creerFigure($('canvas', d)), lire = () => ['peau', 'coupe', 'cheveux', 'tenue', 'lunettes'].map(n => new FormData(f).get(n)).join('-');
  if (!fig) $('.mini-apercu', d).remove();
  const t0 = performance.now(), entier = [0, 0, 1], buste = [0, 0.36, 2.5]; let dernier = 0, vise = null, vue = entier;
  const boucle = ts => { if (!f.isConnected || !d.open) return; if (ts - dernier > 32) { const t = (ts - t0) / 1000, k = 1 - Math.exp((dernier - ts) / 220), but = vise || (t < 2.4 ? entier : buste); if (dernier) vue = vue.map((x, i) => x + (but[i] - x) * k); dernier = ts; fig.dessiner(pose(t < 2.2 ? 'salut' : 'debout', t), t < 2.2 ? 0 : Math.sin((t - 2.2) * 0.7) * 0.7, 0, { vue }); } requestAnimationFrame(boucle); };
  if (fig) { fig.habiller(lire()); if (calme()) fig.dessiner(pose('debout', 1), 0, 0); else requestAnimationFrame(boucle); }
  f.oninput = e => { if (!fig) return; vise = e.target.name === 'tenue' ? entier : buste; fig.habiller(lire()); if (calme()) fig.dessiner(pose('debout', 1), 0, 0, { vue: vise }); }; // on s'approche du visage, on recule pour la tenue
  f.onsubmit = e => { e.preventDefault(); etat.profil.perso = lire(); fermer(); changer(); mini.saluer(); };
}
