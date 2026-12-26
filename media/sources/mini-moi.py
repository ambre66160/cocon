# Fabrique le mini-moi réaliste dans Blender et l'exporte pour le site.
#   blender -b --python media/sources/mini-moi.py -- . <dossier des ressources>
# Il faut l'extension MPFB (extensions.blender.org) et les paquets de ressources CC0 de MakeHuman, décompressés dans un même dossier
# (par défaut ~/.local/opt/mpfb/data) : makehuman_system_assets, hair01, shirts01, pants01, glasses01. Le chignon, les boucles, le voile et les objets sont calculés ici.
# Produit js/mini-modele.js (lu par js/mini.js) et media/sources/mini-moi.blend. Axes du site : x droite, y haut, z devant.
import bpy, os, sys, glob, json, base64, math, random, importlib, io
import numpy as np, openvdb
from mathutils import Vector
from mathutils.bvhtree import BVHTree
A = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
RACINE = os.path.abspath(A[0] if A else '.'); DATA = os.path.expanduser(A[1] if len(A) > 1 else '~/.local/opt/mpfb/data') + '/'
K = 1.16 # échelle du site
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
mp = 'bl_ext.user_default.mpfb'
HS = importlib.import_module(mp + '.services.humanservice').HumanService; TS = importlib.import_module(mp + '.services.targetservice').TargetService
CIBLES = os.path.join(os.path.dirname(importlib.import_module(mp).__file__), 'data/targets/')

# ---------- La personne
m = TS.get_default_macro_info_dict(); m.update(gender=0.0, age=.47, muscle=.5, weight=.45, height=.5, proportions=.9); m['race'] = dict(asian=.25, caucasian=.65, african=.10)
CORPS = HS.create_human(macro_detail_dict=m)
UN = CIBLES + 'expression/units/caucasian/'
def cible(f, w, nom=None): TS.load_target(CORPS, f + '.target.gz', weight=w, name=nom or os.path.basename(f))
for f, w in [('mouth-corner-puller', .65), ('mouth-elevation', .12), ('eyebrows-left-up', .25), ('eyebrows-right-up', .25), ('eye-left-opened-up', .15), ('eye-right-opened-up', .15)]: cible(UN + f, w)
for f, w in [('eyes/r-eye-scale-incr', .35), ('eyes/l-eye-scale-incr', .35), ('chin/chin-width-decr', .25), ('head/head-oval', .3), ('nose/nose-scale-horiz-decr', .25), ('torso/measure-shoulder-dist-decr', .6), ('torso/torso-scale-horiz-decr', .3)]: cible(CIBLES + f, w)
RIG = HS.add_builtin_rig(CORPS, 'game_engine')
def piece(d, t): return HS.add_mhclo_asset(glob.glob(DATA + d + '/*.mhclo')[0], CORPS, asset_type=t, subdiv_levels=0)
OB = dict(yeux=piece('eyes/high-poly', 'Eyes'), cils=piece('eyelashes/eyelashes01', 'Eyelashes'), sourcils=piece('eyebrows/eyebrow001', 'Eyebrows'), pull=piece('clothes/toigo_fisherman_sweater', 'Clothes'),
  pantalon=piece('clothes/toigo_wool_pants', 'Clothes'), baskets=piece('clothes/shoes01', 'Clothes'), lunettes=piece('clothes/spamrakuen_tbm_glasses_frames_01', 'Clothes'),
  coupe0=piece('hair/short02', 'Hair'), coupe1=piece('hair/toigo_blunt_bob', 'Hair'), coupe2=piece('hair/long01', 'Hair'), coupe3=piece('hair/ponytail01', 'Hair'))
OB['corps'] = CORPS
N_CORPS = 13380 # au-delà : repères de MakeHuman, invisibles

# ---------- Lecture : positions (avec les déformations), triangles, coordonnées de texture, poids
def clefs(ob):
    n = len(ob.data.vertices); co = np.empty(n * 3); ob.data.vertices.foreach_get('co', co); co = co.reshape(-1, 3); sk = ob.data.shape_keys
    if sk:
        lire = lambda k: (lambda a: (k.data.foreach_get('co', a), a.reshape(-1, 3))[1])(np.empty(n * 3)); base = lire(sk.reference_key); co = base.copy()
        for k in sk.key_blocks:
            if k != sk.reference_key: co += k.value * (lire(k) - lire(k.relative_key))
    return co
versSite = lambda P: np.stack([P[:, 0], P[:, 2], -P[:, 1]], 1) * K
OS = ['bassin', 'ventre', 'buste', 'cou', 'tete', 'claviculeD', 'claviculeG', 'brasD', 'brasG', 'avantD', 'avantG', 'mainD', 'mainG', 'cuisseD', 'cuisseG', 'tibiaD', 'tibiaG', 'piedD', 'piedG', 'objet']; NO = {n: i for i, n in enumerate(OS)}
def reduire(g): # os de MakeHuman -> os du site
    c = 'D' if g.endswith('_r') else 'G'; b = g[:-2] if g[-2:] in ('_r', '_l') else g
    return {'Root': 'bassin', 'pelvis': 'bassin', 'spine_01': 'ventre', 'spine_02': 'ventre', 'spine_03': 'buste', 'neck_01': 'cou', 'head': 'tete'}.get(b) or dict(clavicle='clavicule', upperarm='bras', lowerarm='avant', hand='main', thigh='cuisse', calf='tibia', foot='pied', ball='pied').get(b, 'main') + c
def lire(ob):
    me = ob.data; P = versSite(clefs(ob)); W = np.zeros((len(P), len(OS))); F = {}
    noms = {g.index: g.name for g in ob.vertex_groups if g.name in RIG.data.bones}
    for v in me.vertices:
        for g in v.groups:
            if g.group in noms: W[v.index, NO[reduire(noms[g.group])]] += g.weight; F.setdefault(noms[g.group], []).append((v.index, g.weight))
    s = W.sum(1, keepdims=True); W = np.where(s > 0, W / np.maximum(s, 1e-9), 0); W[s[:, 0] == 0, NO['tete']] = 1
    me.calc_loop_triangles(); L = np.empty(len(me.loop_triangles) * 3, int); me.loop_triangles.foreach_get('loops', L); vi = np.empty(len(me.loops), int); me.loops.foreach_get('vertex_index', vi)
    uv = np.empty(len(me.loops) * 2); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
    return dict(P=P, W=W, F=F, T=vi[L].reshape(-1, 3), UV=uv[L].reshape(-1, 3, 2))
def normales(P, T):
    f = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); N = np.zeros_like(P)
    for i in range(3): np.add.at(N, T[:, i], f)
    return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
def souder(P, T): # normales continues par-dessus les coutures
    _, inv = np.unique(np.round(P, 5), axis=0, return_inverse=True); inv = inv.reshape(-1); f = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); N = np.zeros((inv.max() + 1, 3))
    for i in range(3): np.add.at(N, inv[T[:, i]], f)
    N = N[inv]; return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
def lisser(P, T, n, k):
    a = np.concatenate([T[:, 0], T[:, 1], T[:, 2]]); b = np.concatenate([T[:, 1], T[:, 2], T[:, 0]]); c = np.bincount(a, minlength=len(P)) + np.bincount(b, minlength=len(P))
    for _ in range(n): s = np.stack([np.bincount(a, P[b, i], len(P)) + np.bincount(b, P[a, i], len(P)) for i in range(3)], 1); P = P + k * (s / np.maximum(c, 1)[:, None] - P)
    return P
def arbre(l):
    P, T, k = [], [], 0
    for q in l: P += q['P'].tolist(); T += (q['T'] + k).tolist(); k += len(q['P'])
    return BVHTree.FromPolygons([Vector(p) for p in P], T)
V = lambda *a: np.array(a, np.float32)

# ---------- Outils : volumes calculés pour les objets, le voile et les verres de lunettes
def smin(a, b, k): h = np.maximum(k - np.abs(a - b), 0) / k; return np.minimum(a, b) - h * h * k * .25
def smax(a, b, k): return -smin(-a, -b, k)
def pas(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def lon(*c): return np.sqrt(sum(x * x for x in c))
def cone(p, a, b, r, s):
    d = [b[i] - a[i] for i in range(3)]; q = [p[i] - a[i] for i in range(3)]
    h = np.clip(sum(q[i] * d[i] for i in range(3)) / sum(x * x for x in d), 0, 1)
    return lon(*[q[i] - d[i] * h for i in range(3)]) - (r + (s - r) * h)
def oeuf(p, c, r):
    q = [p[i] - c[i] for i in range(3)]; a = lon(*[q[i] / r[i] for i in range(3)])
    return a * (a - 1) / np.maximum(lon(*[q[i] / r[i] ** 2 for i in range(3)]), 1e-3)
def boite(p, c, b, r):
    q = [np.abs(p[i] - c[i]) - b[i] for i in range(3)]
    return lon(*[np.maximum(x, 0) for x in q]) + np.minimum(np.maximum(q[0], np.maximum(q[1], q[2])), 0) - r
def bosse(x, y, a, b): return np.exp(-(x / a) ** 2 - (y / b) ** 2)
def tourner(a, b, t): c, s = math.cos(t), math.sin(t); return c * a + s * b, -s * a + c * b
def chaine(p, pts, rs, k=.012):
    d = None
    for i in range(len(pts) - 1):
        e = cone(p, pts[i], pts[i + 1], rs[i], rs[i + 1]); d = e if d is None else smin(d, e, k)
    return d

def courbe(pts, rs, n=5): # adoucit une suite de points (Catmull-Rom)
    P = np.array([(*p, r) for p, r in zip(pts, rs)], float); Q = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]]); out = []
    for i in range(1, len(Q) - 2):
        for t in np.arange(n) / n: out.append(.5 * (2 * Q[i] + (Q[i + 1] - Q[i - 1]) * t + (2 * Q[i - 1] - 5 * Q[i] + 4 * Q[i + 1] - Q[i + 2]) * t * t + (3 * Q[i] - Q[i - 1] - 3 * Q[i + 1] + Q[i + 2]) * t ** 3))
    out.append(P[-1]); return [tuple(o[:3]) for o in out], [max(.003, o[3]) for o in out]


M = {n: lire(o) for n, o in OB.items()}
os_ = lambda n, bout='head': versSite(np.array([getattr(RIG.data.bones[n], bout + '_local')]))[0]
c = M['corps']; g = (c['T'] < N_CORPS).all(1); c['T'] = c['T'][g]; c['UV'] = c['UV'][g]; c['N'] = normales(c['P'], c['T'])

# Clignement : déplacement de chaque sommet quand l'œil se ferme ; les cils suivent la paupière
avant = clefs(CORPS); cible(UN + 'eye-left-closure', 1, 'ferme-g'); cible(UN + 'eye-right-closure', 1, 'ferme-d'); FERME = versSite(clefs(CORPS) - avant); c['D'] = FERME
yt = c['P'][:N_CORPS]; q = M['cils']; d2 = ((q['P'][:, None] - yt[None]) ** 2).sum(2); k3 = np.argsort(d2, 1)[:, :3]; w3 = 1 / (np.take_along_axis(d2, k3, 1) + 1e-7); w3 /= w3.sum(1, keepdims=True); q['D'] = (FERME[k3] * w3[..., None]).sum(1)

# Le pull d'origine a une petite ouverture carrée sur la poitrine : on la referme
def boucher(q):
    from collections import Counter
    e = Counter()
    for t in q['T'].tolist():
        for a, b in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])): e[frozenset((a, b))] += 1
    bord = {}
    for t in q['T'].tolist():
        for a, b in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])):
            if e[frozenset((a, b))] == 1: bord[b] = a
    uv = {i: tuple(u) for t, U in zip(q['T'].tolist(), q['UV'].tolist()) for i, u in zip(t, U)}
    for s in list(bord):
        l = [s]
        while bord.get(l[-1]) not in (None, s) and len(l) < 6: l.append(bord[l[-1]])
        if len(l) == 4 and bord.get(l[-1]) == s:
            T = [[l[0], l[1], l[2]], [l[0], l[2], l[3]]]; q['T'] = np.concatenate([q['T'], T]); q['UV'] = np.concatenate([q['UV'], [[uv[i] for i in t] for t in T]]); print('trou refermé'); return
boucher(M['pull'])

# ---------- Vêtements : un pull plus ample, jamais traversé par ce qu'il couvre
def ecarter(q, bvh, marge, ou=None):
    for i, p in enumerate(q['P']):
        if ou is not None and not ou[i]: continue
        h = bvh.find_nearest(Vector(p), .12)
        if h[0] is None: continue
        d = (Vector(p) - h[0]).dot(h[1])
        if d < marge: q['P'][i] = p + np.array(h[1]) * (marge - d)
corpsBvh = arbre([c]); pt = M['pantalon']; pu = M['pull']
pt['P'] = pt['P'] + normales(pt['P'], pt['T']) * .005; ecarter(pt, corpsBvh, .006)
tronc = pu['W'][:, [0, 1, 2]].sum(1); hauteur = pu['P'][:, 1]; col = pas(1.42, 1.5, hauteur)
pu['P'] = pu['P'] + normales(pu['P'], pu['T']) * (.003 + .021 * tronc * pas(1.4, 1.1, hauteur))[:, None] * (1 - .7 * col)[:, None]
lisse = lisser(pu['P'], pu['T'], 14, .5); pu['P'] = pu['P'] + (lisse - pu['P']) * (tronc * (1 - col) * pas(.93, 1.0, hauteur) * .85)[:, None]
ecarter(pu, corpsBvh, .010); ecarter(pu, arbre([pt]), .010, hauteur < 1.2)
lg = M['coupe2']; av = lg['P'].copy(); ecarter(lg, arbre([pu]), .014, (av[:, 1] < 1.44) & (np.abs(av[:, 0]) > .03)); dep = lg['P'] - av; lg['P'] = av + np.maximum(np.abs(lisser(dep, lg['T'], 6, .5)), np.abs(dep) * .9) * np.sign(dep) # les longueurs se posent sur le pull
h_ = pu['P'][hauteur < 1.1][:, 1].min() + .2; k = (pt['P'][pt['T']][:, :, 1] < h_).any(1); pt['T'] = pt['T'][k]; pt['UV'] = pt['UV'][k] # le haut du pantalon, caché sous le pull
pu['W'][:, NO['avantD']] += pu['W'][:, NO['mainD']]; pu['W'][:, NO['avantG']] += pu['W'][:, NO['mainG']]; pu['W'][:, [NO['mainD'], NO['mainG']]] = 0

# ---------- Peau : on ne garde que ce qui se voit (tête, cou, mains)
hab = arbre([pu, pt, M['baskets']]); cache = np.zeros(len(c['P']), bool)
for i in range(N_CORPS):
    if hab.ray_cast(Vector(c['P'][i] - c['N'][i] * .001), Vector(c['N'][i]), .07)[0] is not None: cache[i] = True
garde = ~cache[c['T']].all(1); W = c['W']; mains_ = W[:, [NO['mainD'], NO['mainG']]].sum(1); haut_ = W[:, [NO['cou'], NO['tete']]].sum(1)
garde &= (mains_[c['T']].max(1) > .02) | (haut_[c['T']].max(1) > .05); garde |= ((c['P'][c['T']][:, :, 1].min(1) > 1.40) & (np.abs(c['P'][c['T']][:, :, 0]).max(1) < .10)); peau = {**c, 'T': c['T'][garde], 'UV': c['UV'][garde]}
estMain = mains_[peau['T']].max(1) > .02
tete = {**peau, 'T': peau['T'][~estMain], 'UV': peau['UV'][~estMain]}
# Doigts : deux poses, calculées phalange par phalange
def rot(axe, a): x, y, z = axe / np.linalg.norm(axe); C_, S_ = math.cos(a), math.sin(a); return np.array([[C_ + x * x * (1 - C_), x * y * (1 - C_) - z * S_, x * z * (1 - C_) + y * S_], [y * x * (1 - C_) + z * S_, C_ + y * y * (1 - C_), y * z * (1 - C_) - x * S_], [z * x * (1 - C_) - y * S_, z * y * (1 - C_) + x * S_, C_ + z * z * (1 - C_)]])
REP = {}
def repere(s): # poignet, sens des doigts, normale de la paume
    p = os_('hand' + s); y = os_('middle_01' + s) - p; y /= np.linalg.norm(y); tr = os_('index_01' + s) - os_('pinky_01' + s); z = np.cross(y, tr) * (-1 if s == '_r' else 1); z /= np.linalg.norm(z); return p, y, z
for s in ('_l', '_r'): REP[s] = repere(s)
def doigts(angles, pouce):
    out = c['P'].copy(); acc = np.zeros_like(out); tot = np.zeros(len(out)); main_ = np.zeros(len(out))
    for s in ('_l', '_r'):
        p0, y, z = REP[s]; pou = os_('thumb_01' + s)
        for i, w in c['F'].get('hand' + s, []): acc[i] += w * out[i]; tot[i] += w
        for f in ('index', 'middle', 'ring', 'pinky', 'thumb'):
            R, t = np.eye(3), np.zeros(3)
            for j in (1, 2, 3):
                o = os_(f'{f}_0{j}{s}'); b = os_(f'{f}_0{j}{s}', 'tail'); d = (b - o) / np.linalg.norm(b - o)
                if f != 'thumb': r = rot(np.cross(d, z), math.radians(angles[j - 1] * (1 + .12 * ('index', 'middle', 'ring', 'pinky').index(f))))
                else: r = rot(np.cross(d, z), math.radians(pouce[j - 1])) @ (rot(y, math.radians(pouce[3] * (1 if s == '_r' else -1))) if j == 1 else np.eye(3))
                R2 = R @ r; t2 = R @ (o - r @ o) + t; R, t = R2, t2
                for i, w in c['F'].get(f'{f}_0{j}{s}', []): acc[i] += w * (R @ out[i] + t); tot[i] += w
    m_ = mains_ > 0; reste = np.clip(1 - tot, 0, 1)[:, None] * out; v = acc + reste; out[m_] = v[m_]; return out
def mainDe(angles, pouce, s): cote = peau['P'][peau['T']].mean(1)[:, 0] * s > 0; k = estMain & cote; return {**peau, 'P': doigts(angles, pouce), 'T': peau['T'][k], 'UV': peau['UV'][k]}

# ---------- Boucles : des ressorts de cheveux plantés là où pousse la coupe courte
tb = arbre([M['coupe0']]); crane = np.array([haut_[i] > .5 and tb.ray_cast(Vector(c['P'][i]), Vector(c['N'][i]), .05)[0] is not None for i in range(N_CORPS)]); ct = c['T'][crane[c['T']].all(1)]
rg = np.random.default_rng(5); aire = np.linalg.norm(np.cross(c['P'][ct[:, 1]] - c['P'][ct[:, 0]], c['P'][ct[:, 2]] - c['P'][ct[:, 0]]), axis=1); ch = rg.choice(len(ct), 430, p=aire / aire.sum())
Pb, Tb, Ub = [], [], []; avantTete = c['P'][ct].reshape(-1, 3)[:, 2].max()
for f in ch:
    u = rg.dirichlet((1, 1, 1)); p = u @ c['P'][ct[f]]; n = u @ c['N'][ct[f]]; n = n / np.linalg.norm(n); front = float(pas(avantTete - .07, avantTete - .01, p[2]))
    L_ = rg.uniform(.085, .125) * (1 - .45 * front); r = rg.uniform(.010, .015); ph = rg.uniform(0, 6.3); tours = L_ * rg.uniform(20, 27); chute = .5 * (1 - front); n = n + np.array((0, .5 * front, 0)); n /= np.linalg.norm(n)
    e1 = np.cross(n, (0, 1, .3)); e1 /= np.linalg.norm(e1); e2 = np.cross(n, e1); b = len(Pb); S_ = 15; L3 = []
    for i in range(S_):
        t = i / (S_ - 1); ax = n * (1 - .5 * t) + np.array((0, -2, 0)) * chute * t; ax /= np.linalg.norm(ax); f1 = np.cross(ax, e2); f1 /= np.linalg.norm(f1); f2 = np.cross(ax, f1); an = ph + tours * 6.283 * t; L3.append(p + n * L_ * t * (1 - .25 * t) + np.array((0, -1, 0)) * L_ * chute * t * t + (f1 * math.cos(an) + f2 * math.sin(an)) * r * min(1, t * 4 + .2))
    for i in range(S_): # une mèche ronde : trois côtés, lissés par la lumière
        t = i / (S_ - 1); d = L3[min(i + 1, S_ - 1)] - L3[max(i - 1, 0)]; d /= np.linalg.norm(d); a1 = np.cross(d, n) if i == 0 else a1 - d * (a1 @ d); a1 /= max(1e-6, np.linalg.norm(a1)); a2 = np.cross(d, a1); w = .0072 * math.sqrt(max(.02, 1 - t ** 4))
        for j in range(3): g_ = j * 2.0944; Pb.append(L3[i] + (a1 * math.cos(g_) + a2 * math.sin(g_)) * w); Ub.append((t, 0))
        if i:
            for j in range(3): A_, B_ = b + 3 * (i - 1) + j, b + 3 * (i - 1) + (j + 1) % 3; Tb += [(A_, B_, A_ + 3), (B_, B_ + 3, A_ + 3)]
boucles_ = dict(P=np.array(Pb), T=np.array(Tb), W=None, UV=np.array(Ub)[np.array(Tb)]); boucles_['W'] = np.zeros((len(Pb), len(OS))); boucles_['W'][:, NO['tete']] = 1
# ---------- Chignon : la queue-de-cheval est coupée à l'attache et enroulée en un chignon sculpté
qc = M['coupe3']; g_ = np.arange(len(qc['P']))
_, soude = np.unique(np.round(qc['P'], 5), axis=0, return_inverse=True); soude = soude.reshape(-1); g_ = soude.copy()
while True:
    m_ = np.minimum.reduce([g_[qc['T'][:, i]] for i in range(3)]); a_ = g_.copy()
    for i in range(3): np.minimum.at(g_, qc['T'][:, i], m_)
    mn = np.full(soude.max() + 1, 10 ** 9); np.minimum.at(mn, soude, g_); g_ = mn[soude]
    if (g_ == a_).all(): break
queue = np.zeros(len(g_), bool)
for k in np.unique(g_): z_ = qc['P'][g_ == k]; queue[g_ == k] = z_[:, 1].min() < 1.5
k = ~queue[qc['T']].any(1); qc['T'] = qc['T'][k]; qc['UV'] = qc['UV'][k]
AX = np.array((0, .5, -.866)); CH = np.array((0, 1.782, -.066)) + AX * .006
def tourne(p): # distance à l'axe et angle autour, pour enrouler les mèches
    x, y, z = p[0], p[1] - CH[1], p[2] - CH[2]; h = y * AX[1] + z * AX[2]; v = y * -AX[2] + z * AX[1]; return h, lon(x, v), np.arctan2(v, x)
def chignon(p):
    h, r, a = tourne(p); d = lon(smax(r - .034, 0 * r, .01), h) - .027; d = np.minimum(d, lon(r, h * 1.3) - .034) # un anneau plein, creusé au centre
    return smin(d, cone(p, (0, 1.765, -.05), tuple(CH), .03, .03), .008) + .0022 * np.sin(a * 3 + r * 95) + .0008 * np.sin(a * 9 + r * 260)
util, inv = np.unique(ct, return_inverse=True); fond = dict(P=c['P'][util] + c['N'][util] * .012, T=inv.reshape(-1, 3), UV=np.zeros((len(ct), 3, 2)), W=c['W'][util]); M['coupe4'] = boucles_

# ---------- Voile et objets, sculptés en volumes
bpy.context.view_layer.update()
def verre(p):
    r = lon(p[0], p[2]); R = .036 + p[1] * .07; d = smax(r - R, np.abs(p[1]) - .055, .004); return smax(d, -smax(r - R + .004, .045 - (p[1] + .1), .003), .003)
def eau(p): return smax(lon(p[0], p[2]) - (.0315 + p[1] * .07), np.abs(p[1] + .012) - .035, .003)
def brosse(p): return smin(cone(p, (-.05, 0, 0), (.06, 0, 0), .0085, .0085), cone(p, (.06, 0, 0), (.125, .0, 0), .006, .0085), .008)
def poils(p): return boite(p, (.115, 0, .013), (.014, .005, .009), .003)
def livre(p): a = np.abs(p[0]); q = (p[0], p[1], p[2] - a * .3); return np.minimum(boite(q, (.077, 0, 0), (.072, .1, .003), .004), boite(q, (-.077, 0, 0), (.072, .1, .003), .004))
def pages(p): a = np.abs(p[0]); q = (a, p[1], p[2] - a * .3 - .012 * np.sin(np.clip(a / .14, 0, 1) * 3.1)); return boite(q, (.069, 0, .013), (.066, .092, .006), .002)
def carnet(p): return boite(p, (0, 0, 0), (.082, .108, .005), .006)
def feuille(p): return boite(p, (.004, 0, .011), (.074, .1, .003), .001)
def crayon(p): return cone(p, (0, .085, 0), (0, -.045, 0), .0085, .0085)
def mine(p): return cone(p, (0, -.045, 0), (0, -.066, 0), .0078, .0015)

versB = lambda P: np.stack([P[:, 0], -P[:, 2], P[:, 1]], 1)
def mailler(nom, f, bas, haut, pasv, cible, gauche_seule=False):
    n = [int(math.ceil((haut[i] - bas[i]) / pasv)) + 1 for i in range(3)]
    ax = [bas[i] + np.arange(n[i], dtype=np.float32) * pasv for i in range(3)]
    vol = np.empty(n, np.float32)
    for i in range(0, n[0], 24):
        g = np.meshgrid(ax[0][i:i + 24], ax[1], ax[2], indexing='ij', copy=True); vol[i:i + 24] = f(tuple(g))
    bord = [vol[0].min(), vol[-1].min(), vol[:, 0].min(), vol[:, -1].min(), vol[:, :, 0].min(), vol[:, :, -1].min()]
    if min(bord) < 0: print('  ! coupé au bord :', nom, [round(float(b), 3) for b in bord])
    grille = openvdb.FloatGrid(1.0); grille.copyFromArray(np.clip(vol / pasv, -4, 4)); pts, quads = grille.convertToQuads(0.0)
    P = np.array(pts) * pasv + np.array(bas)
    me = bpy.data.meshes.new(nom); me.from_pydata(versB(P).tolist(), [], quads[:, ::-1].tolist()); me.update()
    ob = bpy.data.objects.new(nom, me); bpy.context.scene.collection.objects.link(ob)
    tri = 2 * len(quads)
    if tri > cible: mo = ob.modifiers.new('alleger', 'DECIMATE'); mo.ratio = cible / tri
    dg = bpy.context.evaluated_depsgraph_get(); m2 = bpy.data.meshes.new_from_object(ob.evaluated_get(dg)); m2.calc_loop_triangles()
    co = np.empty(len(m2.vertices) * 3, np.float32); m2.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    P = np.stack([co[:, 0], co[:, 2], -co[:, 1]], 1); T = np.empty(len(m2.loop_triangles) * 3, np.int32); m2.loop_triangles.foreach_get('vertices', T); T = T.reshape(-1, 3)
    e = pasv * .5; grad = lambda P: np.stack([f(tuple((P + d).T)) - f(tuple((P - d).T)) for d in np.eye(3, dtype=np.float32) * e], 1) / (2 * e)
    for _ in range(2): g = grad(P); P = P - np.clip(f(tuple(P.T)) / np.maximum((g * g).sum(1), .2), -pasv, pasv)[:, None] * g   # recale sur la surface exacte
    N = grad(P); N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-6)
    F = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); inv = (F * N[T].sum(1)).sum(1).sum() < 0
    if inv: T = T[:, ::-1]
    bpy.data.objects.remove(ob); bpy.data.meshes.remove(me); print(f'{nom:12} {len(P):6} sommets {len(T):6} triangles')
    return dict(nom=nom, P=P, N=N, T=T)


hT = np.array([p for p in c['P'][:N_CORPS][haut_[:N_CORPS] > .5]]); CT = (hT.min(0) + hT.max(0)) / 2; YT, ZF = hT[:, 1].max(), hT[:, 2].max(); teteBvh = arbre([{'P': c['P'], 'T': c['T'][(haut_[c['T']] > .3).all(1)]}])
YEUX = M['yeux']['P'][:, 1].mean(); epaules = arbre([pu])
def dist(p, bvh, loin=.12):
    s = np.shape(p[0]); q = np.stack([np.broadcast_to(np.asarray(x, np.float32), s).ravel() for x in p], 1); d = np.full(len(q), loin, np.float32)
    for i, v in enumerate(q.tolist()):
        h = bvh.find_nearest(v, loin)
        if h[0] is not None: e = h[3]; d[i] = e if (Vector(v) - h[0]).dot(h[1]) > 0 else -e
    return d.reshape(s)
def voile(p):
    x, y, z = p; oeil = YEUX; menton = oeil - .125
    d = smin(oeuf(p, (0, YT - .125, CT[2] - .008), (.108, .142, .132)), oeuf(p, (0, menton + .04, CT[2] + .02), (.088, .10, .098)), .06)
    d = smin(d, cone(p, (0, menton + .02, CT[2] - .02), (0, menton - .085, CT[2] - .03), .088, .125), .07)
    f = pas(menton + .05, menton - .05, y); r = lon(x * .9, y - oeil + .02)
    d = d + (.0045 * np.sin(r * 105 + x * 22) + .002 * np.sin(r * 230 - x * 60)) * f + .0022 * np.sin(y * 70 - z * 60 + x * 25) * (1 - f) * pas(.05, -.03, z)
    d = smax(d, menton - .095 - y + x * x * 1.6, .012)
    return smax(d, -oeuf(p, (0, oeil - .012, ZF - .005), (.073, .094, .085)), .012)
B = np.array((0, 1, 0)); C = np.array((0, 1.46, 0))
pieces = []
def poser(q, nom, mat, tex=None, rigide=None, D=None):
    P, T = q['P'], q['T']; UV = q.get('UV'); W = q.get('W')
    if UV is None: UV = np.zeros((len(T), 3, 2))
    N = q['N'] if 'N' in q and q.get('sdf') else souder(P, T)
    coin = np.concatenate([T.reshape(-1, 1), np.round(UV.reshape(-1, 2) * 65535).astype(int)], 1); u, inv = np.unique(coin, axis=0, return_inverse=True); v = u[:, 0]
    if W is None or rigide: W = np.zeros((len(P), len(OS))); W[:, NO[rigide]] = 1
    o4 = np.argsort(-W[v], 1)[:, :4]; w4 = np.take_along_axis(W[v], o4, 1); w4 /= w4.sum(1, keepdims=True); wi = np.floor(w4 * 255).astype(int); wi[:, 0] += 255 - wi.sum(1)
    r = dict(nom=nom, mat=mat, tex=tex, P=P[v], N=N[v], T=inv.reshape(-1, 3), uv=np.clip(u[:, 1:], 0, 65535), o4=o4, w4=wi, D=(D[v] if D is not None else None)); pieces.append(r); print(f'{nom:12} {len(v):6} sommets {len(T):6} triangles'); return r
poser(tete, 'tete', 0, 'peau', D=c['D'])
poser(M['yeux'], 'yeux', 1, 'oeil', 'tete'); poser(M['cils'], 'cils', 2, 'cils', 'tete', D=M['cils']['D']); poser(M['sourcils'], 'sourcils', 3, 'sourcils', 'tete')
for i in range(5): poser(M[f'coupe{i}'], f'coupe{i}', 4 if i < 4 else 5, f'coupe{i}' if i < 4 else None, None if i == 2 else 'tete')
long_ = pieces[-3]; yb = pas(1.52, 1.40, long_['P'][:, 1]); long_['o4'][:] = [NO['tete'], NO['buste'], 0, 0]; long_['w4'][:] = 0; long_['w4'][:, 1] = np.round(yb * 255); long_['w4'][:, 0] = 255 - long_['w4'][:, 1]
poser(fond, 'coupe4b', 5, None, 'tete')
cg = mailler('chignon', chignon, (-.09, CH[1] - .09, CH[2] - .09), (.09, CH[1] + .09, CH[2] + .09), .0025, 3600); cg['sdf'] = 1; _, r_, a_ = tourne(cg['P'].T); u_ = np.clip(.42 + .3 * np.sin(a_ * 9 + r_ * 260) + .2 * np.sin(a_ * 23 + r_ * 420), 0, 1); cg['UV'] = np.stack([u_, 0 * u_], 1)[cg['T']]; poser(cg, 'coupe3b', 5, None, 'tete')
vo = mailler('voile', voile, (-.19, YEUX - .28, CT[2] - .2), (.19, YT + .06, ZF + .06), .0042, 5200); vo['sdf'] = 1; poser(vo, 'coupe5', 6, None, 'tete')
q = pieces[-1]; yb = pas(1.55, 1.44, q['P'][:, 1]); q['o4'][:] = [NO['tete'], NO['buste'], 0, 0]; q['w4'][:, 1] = np.round(yb * 255); q['w4'][:, 0] = 255 - q['w4'][:, 1]
poser(M['lunettes'], 'lunettes', 7, None, 'tete')
poser(pu, 'pull', 8, 'pull'); poser(pt, 'pantalon', 9, 'pantalon'); poser(M['baskets'], 'baskets', 10, 'baskets')
for s, n in ((-1, 'D'), (1, 'G')): poser(mainDe((6, 10, 6), (10, 10, 8, 14), s), 'mainOuverte' + n, 0, 'peau'); poser(mainDe((-9, -12, -8), (-4, -4, -4, 0), s), 'mainPlate' + n, 0, 'peau'); poser(mainDe((46, 58, 34), (14, 24, 22, 38), s), 'mainPrise' + n, 0, 'peau')
for nom, f, b, mat, n in (('verre', verre, .075, 12, 1500), ('eau', eau, .065, 16, 500), ('brosse', brosse, .14, 13, 500), ('poils', poils, .14, 14, 250), ('livre', livre, .16, 13, 700), ('pages', pages, .16, 14, 900), ('carnet', carnet, .13, 13, 500), ('feuille', feuille, .13, 14, 400), ('crayon', crayon, .11, 15, 260), ('mine', mine, .08, 7, 120)):
    q = mailler(nom, f, (-b,) * 3, (b,) * 3, .0028, n); q['sdf'] = 1; poser(q, nom, mat, None, 'objet')

# ---------- Ombres de contact
R = 48; u = (np.arange(R) + .5) / R; ph = np.arange(R) * 2.39996; rr = np.sqrt(u); HEMI = np.stack([rr * np.cos(ph), rr * np.sin(ph), np.sqrt(1 - u)], 1)
def ombre(m, bvh, loin):
    out = np.empty(len(m['P']))
    for i, (p, n) in enumerate(zip(m['P'], m['N'])):
        t = np.cross(n, (0, 1, 0) if abs(n[1]) < .9 else (1, 0, 0)); t /= max(1e-9, np.linalg.norm(t)); D = HEMI @ np.stack([t, np.cross(n, t), n]); o = Vector(p + n * .003); s = 0
        for d in D.tolist():
            h = bvh.ray_cast(o, d, loin)[3]
            if h is not None: s += 1 - (h / loin) * .7
        out[i] = 1 - s / R
    T = m['T']; a = np.concatenate([T[:, 0], T[:, 1], T[:, 2]]); b = np.concatenate([T[:, 1], T[:, 2], T[:, 0]])
    for _ in range(2): s = np.bincount(a, out[b], len(out)) + np.bincount(b, out[a], len(out)); k = np.bincount(a, minlength=len(out)) + np.bincount(b, minlength=len(out)); out = .5 * out + .5 * s / np.maximum(k, 1)
    return np.clip(out, 0, 1)
par = {m['nom']: m for m in pieces}; hab = [par['pull'], par['pantalon'], par['baskets']]; base = arbre(hab + [par['tete']]); teteAO = []
for n in ('pull', 'pantalon', 'baskets'): par[n]['ao'] = ombre(par[n], base, .16)
for i in range(6):
    l = [par[f'coupe{i}']] + ([par[f'coupe{i}b']] if i in (3, 4) else []); b = arbre(l + [par['tete'], par['pull']]); teteAO.append(ombre(par['tete'], b, .09))
    for m in l: m['ao'] = ombre(m, b, .05)
par['tete']['ao'] = teteAO[3]
for m in pieces:
    if 'ao' not in m: m['ao'] = ombre(m, arbre([m]), .05) if m['nom'] not in ('yeux', 'cils', 'sourcils') else np.ones(len(m['P']))

# ---------- Textures, réduites ; cheveux et tissus en gris, le site les teinte
def image(f, taille, gris=False, alpha=False, q=82):
    im = bpy.data.images.load(f, check_existing=True); w, h = im.size; a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(h, w, 4)
    k = max(1, w // taille); a = a[:h // k * k, :w // k * k]; al = a[..., 3:]; n = a.reshape(h // k, k, w // k, k, 4)
    pond = n[..., 3:] + 1e-4; rgb = (n[..., :3] * pond).sum((1, 3)) / pond.sum((1, 3)); al = n[..., 3].mean((1, 3)); H_, W_ = al.shape
    if gris:
        g_ = rgb @ np.array([.3, .59, .11]); m_ = (g_ * al).sum() / al.sum(); e = max(1e-3, np.sqrt((((g_ - m_) ** 2) * al).sum() / al.sum())); g_ = np.clip(.5 + (g_ - m_) / e * gris, 0, 1); rgb = np.repeat(g_[..., None], 3, 2)
    if alpha: # étale la couleur sous les bords transparents
        plein = al > .05
        for _ in range(12):
            s = sum(np.roll(rgb * plein[..., None], d, (0, 1)) for d in ((1, 0), (-1, 0), (0, 1), (0, -1))); nb = sum(np.roll(plein, d, (0, 1)).astype(float) for d in ((1, 0), (-1, 0), (0, 1), (0, -1))); neuf = ~plein & (nb > 0); rgb[neuf] = s[neuf] / nb[neuf][:, None]; plein |= neuf
    o = bpy.data.images.new('t', W_, H_, alpha=alpha); o.pixels.foreach_set(np.concatenate([rgb, (al if alpha else np.ones_like(al))[..., None]], 2).astype(np.float32).ravel()); f2 = os.path.join(bpy.app.tempdir, 't.webp')
    o.file_format = 'WEBP'; o.filepath_raw = f2; o.save(quality=q); b = open(f2, 'rb').read(); print('texture', os.path.basename(f), W_, H_, len(b)); return 'data:image/webp;base64,' + base64.b64encode(b).decode()
t = lambda d: DATA + d
TEX = dict(peau=image(t('skins/young_caucasian_female2/young_lightskinned_female_diffuse2.png'), 1024, q=86), oeil=image(t('eyes/materials/brown_eye.png'), 256, alpha=True, q=90), cils=image(t('eyelashes/eyelashes01/eyelashes01.png'), 256, alpha=True), sourcils=image(t('eyebrows/eyebrow001/eyebrow001.png'), 256, alpha=True),
  pull=image(t('clothes/toigo_fisherman_sweater/shirt-knit.png'), 1024, gris=.16, q=70), pantalon=image(t('clothes/toigo_wool_pants/Pants_wool.png'), 512, gris=.12, q=72), baskets=image(t('clothes/shoes01/shoes01_diffuse.png'), 512, q=80),
  coupe0=image(t('hair/short02/short02_diffuse.png'), 512, gris=.17, alpha=True), coupe1=image(t('hair/toigo_blunt_bob/StrawberryBlondHair.png'), 512, gris=.17, alpha=True), coupe2=image(t('hair/long01/long01_diffuse.png'), 512, gris=.17, alpha=True), coupe3=image(t('hair/ponytail01/ponytail01_diffuse.png'), 512, gris=.17, alpha=True))

# ---------- Export : 22 octets par sommet (position, normale, ombre, quatre os, quatre poids, texture)
ECH, ECH_D = 2.4, .06; octets, index, liste, clign, v0, i0 = [], [], {}, [], 0, 0
for m in pieces:
    n = len(m['P']); r = np.zeros(n, np.dtype([('p', '<i2', 3), ('n', 'i1', 3), ('ao', 'u1'), ('o', 'u1', 4), ('w', 'u1', 4), ('uv', '<u2', 2)]))
    r['p'] = np.round(m['P'] / ECH * 32767); r['n'] = np.round(m['N'] * 127); r['ao'] = np.round(m['ao'] * 255); r['o'] = m['o4']; r['w'] = m['w4']; r['uv'] = m['uv']
    if m['D'] is not None: m['iD'] = sum(len(x) for x in clign); clign.append(np.round(np.clip(m['D'] / ECH_D, -1, 1) * 32767).astype('<i2').tobytes())
    octets.append(r.tobytes()); index.append(m['T'].astype('<u2').tobytes()); liste[m['nom']] = [m['mat'], v0, n, i0, int(m['T'].size), m['tex'], m.get('iD', -1)]; v0 += n; i0 += m['T'].size
b64 = lambda b: base64.b64encode(b).decode(); rond = lambda v: [round(float(x), 4) for x in v]
repos = dict(B=rond(B), C=rond(C), cou=rond(os_('neck_01')), H=rond(os_('head')), epaule=rond(os_('upperarm_l')), coude=rond(os_('lowerarm_l')), poignet=rond(os_('hand_l')), clavicule=rond(os_('clavicle_l')), hanche=rond(os_('thigh_l')), genou=rond(os_('calf_l')), cheville=rond(os_('foot_l')), doigts=rond(REP['_l'][1]), paume=rond(REP['_l'][2]), bouche=rond([0, YEUX - .072, ZF - .012]))
json.dump(modele := dict(ech=ECH, echD=ECH_D, repos=repos, pieces=liste, textures=TEX, sommets=b64(b''.join(octets)), triangles=b64(b''.join(index)), clignement=b64(b''.join(clign)), ombres=b64(b''.join(np.round(a * 255).astype(np.uint8).tobytes() for a in teteAO))), f_ := io.StringIO(), separators=(',', ':'))
open(RACINE + '/js/mini-modele.js', 'w').write('// Le mini-moi, fabriqué dans Blender par media/sources/mini-moi.py : ne pas modifier à la main.\n// Corps, coiffures, vêtements et textures : MakeHuman et sa communauté, licence CC0.\nconst MINI_MODELE = ' + f_.getvalue() + ';\n')
print('sommets', v0, 'triangles', i0 // 3, repos)
for n, o in OB.items(): o.hide_render = o.hide_viewport = n.startswith('coupe') and n != 'coupe3' or n == 'lunettes'
if '--sans-blend' not in A: bpy.ops.wm.save_as_mainfile(filepath=RACINE + '/media/sources/mini-moi.blend', compress=True)
