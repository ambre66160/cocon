# Modélise la chambre du mini-moi dans Blender, en mètres, et la photographie avec la caméra que le site utilise aussi pour le personnage.
#   blender -b --python media/sources/chambre.py -- . [jour,soir,nuit] [échantillons] [largeur]
# Produit media/chambre.webp (jour), chambre-soir.webp, chambre-nuit.webp, couette-nuit.webp, profondeur.webp, js/chambre-plan.js et media/sources/chambre.blend.
# Repère du site : x vers la droite, y vers le haut, z vers la caméra ; le mur du fond est en z = 0.
import bpy, bmesh, sys, os, math, random, json, base64
import numpy as np
from mathutils import Vector, Matrix
A = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
RACINE = os.path.abspath(A[0] if A else '.'); PHASES = (A[1] if len(A) > 1 else 'jour,soir,nuit').split(','); ECHANT = int(A[2]) if len(A) > 2 else 64; LARG = int(A[3]) if len(A) > 3 else 1920; HAUT = LARG * 9 // 16
K = 1.16 # unités du personnage par mètre
random.seed(4); rg = np.random.default_rng(4)
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
sc = bpy.context.scene; B3 = lambda x, y, z: Vector((x, -z, y))
LX, LZ, LY = 7.1, 3.7, 2.75 # largeur, profondeur, hauteur

# ---------- Matières
def lin(h): return tuple((lambda c: c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4)(int(h[i:i + 2], 16) / 255) for i in (1, 3, 5)) + (1,)
class Mat:
    def __init__(s, nom, coul, rug=.6, **k):
        s.m = bpy.data.materials.new(nom); s.m.use_nodes = True; s.n = s.m.node_tree.nodes; s.l = s.m.node_tree.links; s.b = next(n for n in s.n if n.type == 'BSDF_PRINCIPLED'); s.b.inputs['Base Color'].default_value = lin(coul); s.b.inputs['Roughness'].default_value = rug
        for a, v in k.items(): s.b.inputs[a.replace('_', ' ')].default_value = v
    def noeud(s, t, **k):
        n = s.n.new(t)
        for a, v in k.items():
            if a in n.inputs: n.inputs[a].default_value = v
            else: setattr(n, a, v)
        return n
    def coord(s, ech=(1, 1, 1)): c = s.noeud('ShaderNodeTexCoord'); m = s.noeud('ShaderNodeMapping'); m.inputs['Scale'].default_value = ech; s.l.new(c.outputs['Object'], m.inputs['Vector']); return m.outputs['Vector']
    def bosse(s, sortie, force, dist=.002): b = s.noeud('ShaderNodeBump', Strength=force, Distance=dist); s.l.new(sortie, b.inputs['Height']); s.l.new(b.outputs['Normal'], s.b.inputs['Normal'])
def bois(nom, a, b, sens=(1.2, 14, 14), rug=.45):
    m = Mat(nom, a, rug); v = m.coord(sens); n = m.noeud('ShaderNodeTexNoise', Scale=2.2, Detail=8, Roughness=.62, Distortion=.6); m.l.new(v, n.inputs['Vector']); r = m.noeud('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = .34; r.color_ramp.elements[1].position = .68; r.color_ramp.elements[0].color = lin(b); r.color_ramp.elements[1].color = lin(a)
    m.l.new(n.outputs[0], r.inputs[0]); m.l.new(r.outputs[0], m.b.inputs['Base Color']); m.bosse(n.outputs[0], .12); return m.m
def tissu(nom, c, grain=420, **k):
    m = Mat(nom, c, .92, Sheen_Weight=.25, **k); n = m.noeud('ShaderNodeTexNoise', Scale=grain, Detail=2); m.l.new(m.coord(), n.inputs['Vector']); m.bosse(n.outputs[0], .35, .0012); return m.m
mur = Mat('mur', '#ecd2c3', .9); n = mur.noeud('ShaderNodeTexNoise', Scale=90, Detail=4); mur.l.new(mur.coord(), n.inputs['Vector']); mur.bosse(n.outputs[0], .12); mur = mur.m
blanc = Mat('blanc', '#efe6da', .55).m; plafond = Mat('plafond', '#f3ece2', .95).m
CHENE, CHENE_V, CHENE_Z = bois('chene', '#d8b488', '#b98d60'), bois('chene vertical', '#d8b488', '#b98d60', (14, 14, 1.2)), bois('chene profondeur', '#d8b488', '#b98d60', (14, 1.2, 14))
ceram = Mat('ceramique', '#f4f0ea', .12, Coat_Weight=.5).m; laiton = Mat('laiton', '#b98d52', .28, Metallic=1.0).m; noir = Mat('fonte', '#3f4a50', .45).m; miroir = Mat('miroir', '#f4f4f4', .02, Metallic=1.0).m
sauge, rose, creme, bleu = tissu('sauge', '#9db49b'), tissu('rose', '#cf9088'), tissu('creme', '#eadcc4'), tissu('bleu', '#8aa5b5')
drap, couetteM, tapisM = tissu('drap', '#f1e8da'), tissu('couette', '#c98a80', 260), tissu('tapis', '#e6d8c2', 60)
rideauM = tissu('rideau', '#f0e4cf', 500); 
mrid = bpy.data.materials['rideau']; nt = mrid.node_tree; pr = next(x for x in nt.nodes if x.type == 'BSDF_PRINCIPLED'); tr = nt.nodes.new('ShaderNodeBsdfTranslucent'); tr.inputs[0].default_value = lin('#f3e3c6'); mx = nt.nodes.new('ShaderNodeMixShader'); mx.inputs[0].default_value = .45; so = next(x for x in nt.nodes if x.type == 'OUTPUT_MATERIAL'); nt.links.new(pr.outputs[0], mx.inputs[1]); nt.links.new(tr.outputs[0], mx.inputs[2]); nt.links.new(mx.outputs[0], so.inputs[0])
yoga = Mat('tapis de sport', '#8fb3a4', .8).m; ballonM = Mat('ballon', '#7ea3b8', .33, Subsurface_Weight=.05).m; papier = Mat('papier', '#f3ead8', .85).m; feuilleM = Mat('feuille', '#5d8450', .45).m; terre = Mat('pot', '#d9c6b2', .7).m; tigeM = Mat('tige', '#6d7d48', .6).m
def vitre(nom, c, f): # verre mince : transparent, avec des reflets sur les bords
    m = bpy.data.materials.new(nom); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); t = nt.nodes.new('ShaderNodeBsdfTransparent'); t.inputs[0].default_value = lin(c); g = nt.nodes.new('ShaderNodeBsdfGlossy'); g.inputs['Roughness'].default_value = .04; l = nt.nodes.new('ShaderNodeLayerWeight'); l.inputs[0].default_value = f; x = nt.nodes.new('ShaderNodeMixShader'); o = nt.nodes.new('ShaderNodeOutputMaterial')
    nt.links.new(l.outputs['Facing'], x.inputs[0]); nt.links.new(t.outputs[0], x.inputs[1]); nt.links.new(g.outputs[0], x.inputs[2]); nt.links.new(x.outputs[0], o.inputs[0]); return m
verreM, eauM = vitre('verre', '#f2f7f8', .3), vitre('eau', '#cfe3ea', .15)
def lueur(nom, c, f): m = Mat(nom, c); m.b.inputs['Emission Color'].default_value = lin(c); m.b.inputs['Emission Strength'].default_value = f; return m.m
ampoule, guirlandeM = lueur('ampoule', '#ffd9a0', 0), lueur('guirlande', '#ffd08a', 0)
carreau = Mat('carreaux', '#b4c4b0', .16, Coat_Weight=.6); br = carreau.noeud('ShaderNodeTexBrick', offset=0.0, Scale=1.0); br.inputs['Color1'].default_value = lin('#a9bda6'); br.inputs['Color2'].default_value = lin('#c0cfba'); br.inputs['Mortar'].default_value = lin('#eee6d8')
br.inputs['Brick Width'].default_value = .1; br.inputs['Row Height'].default_value = .1; br.inputs['Mortar Size'].default_value = .003; cc = carreau.noeud('ShaderNodeTexCoord'); se = carreau.noeud('ShaderNodeSeparateXYZ'); co_ = carreau.noeud('ShaderNodeCombineXYZ'); carreau.l.new(cc.outputs['Object'], se.inputs[0]); carreau.l.new(se.outputs['X'], co_.inputs['X']); carreau.l.new(se.outputs['Z'], co_.inputs['Y']); carreau.l.new(co_.outputs[0], br.inputs['Vector']); carreau.l.new(br.outputs['Color'], carreau.b.inputs['Base Color']); carreau.bosse(br.outputs['Fac'], -.4, .003); carreau = carreau.m
parquet = Mat('parquet', '#c9a273', .42); br = parquet.noeud('ShaderNodeTexBrick', offset=.37, Scale=1.0); br.inputs['Color1'].default_value = (.25, .25, .25, 1); br.inputs['Color2'].default_value = (.9, .9, .9, 1); br.inputs['Mortar'].default_value = (0, 0, 0, 1); br.inputs['Brick Width'].default_value = 1.35; br.inputs['Row Height'].default_value = .135; br.inputs['Mortar Size'].default_value = .0014
parquet.l.new(parquet.coord(), br.inputs['Vector']); no = parquet.noeud('ShaderNodeTexNoise', Scale=2.0, Detail=9, Roughness=.6, Distortion=.4); parquet.l.new(parquet.coord((1.3, 13, 1)), no.inputs['Vector']); ma = parquet.noeud('ShaderNodeMix', data_type='FLOAT'); ma.inputs[0].default_value = .42; parquet.l.new(no.outputs[0], ma.inputs[2]); parquet.l.new(br.outputs['Color'], ma.inputs[3])
ra = parquet.noeud('ShaderNodeValToRGB'); ra.color_ramp.elements[0].position = .02; ra.color_ramp.elements[0].color = lin('#a07c58'); ra.color_ramp.elements[1].position = .85; ra.color_ramp.elements[1].color = lin('#ead2b0'); e = ra.color_ramp.elements.new(.3); e.color = lin('#cdab80'); parquet.l.new(ma.outputs[0], ra.inputs[0]); parquet.l.new(ra.outputs[0], parquet.b.inputs['Base Color']); parquet.bosse(br.outputs['Fac'], -.25); parquet = parquet.m

# ---------- Formes
def finir(o, mat, doux=True):
    if o.name not in sc.collection.objects: sc.collection.objects.link(o)
    o.data.materials.clear(); o.data.materials.append(mat)
    if doux: o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons))
    return o
def maille(nom, V, F, mat, doux=True): me = bpy.data.meshes.new(nom); me.from_pydata([B3(*v) for v in V], [], F); me.update(); o = finir(bpy.data.objects.new(nom, me), mat, doux); bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free(); return o
def biseau(o, r, n=3):
    if r: b = o.modifiers.new('b', 'BEVEL'); b.width = r; b.segments = n; b.limit_method = 'ANGLE'; w = o.modifiers.new('w', 'WEIGHTED_NORMAL')
    return o
def boite(nom, x, y, z, mat, r=.004, rot=None):
    cx, cy, cz = (x[0] + x[1]) / 2, (y[0] + y[1]) / 2, (z[0] + z[1]) / 2; h = ((x[1] - x[0]) / 2, (y[1] - y[0]) / 2, (z[1] - z[0]) / 2)
    V = [(sx * h[0], sy * h[1], sz * h[2]) for sx in (-1, 1) for sy in (-1, 1) for sz in (-1, 1)]; o = maille(nom, V, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], mat, r > 0)
    o.location = B3(cx, cy, cz)
    if rot: o.rotation_euler = (rot[0], -rot[2], rot[1]) # autour de x, y (haut), z du site
    return biseau(o, r)
def tour(nom, profil, c, mat, n=48): # profil (rayon, hauteur) tourné autour de la verticale
    V = [(c[0] + r * math.cos(6.28318 * j / n), c[1] + y, c[2] + r * math.sin(6.28318 * j / n)) for r, y in profil for j in range(n)]; F = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(len(profil) - 1) for j in range(n)]; return maille(nom, V, F, mat)
def tube(nom, pts, r, mat, res=6):
    cu = bpy.data.curves.new(nom, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = res; cu.use_fill_caps = True; s = cu.splines.new('BEZIER' if len(pts) > 2 else 'POLY')
    if len(pts) > 2:
        s.bezier_points.add(len(pts) - 1)
        for b, p in zip(s.bezier_points, pts): b.co = B3(*p); b.handle_left_type = b.handle_right_type = 'AUTO'
    else:
        s.points.add(1)
        for b, p in zip(s.points, pts): b.co = (*B3(*p), 1)
    o = bpy.data.objects.new(nom, cu); sc.collection.objects.link(o); cu.materials.append(mat); return o
def pied(nom, a, b, r0, r1, mat): # pied fuselé
    d = Vector(b) - Vector(a); u = d.normalized(); e = u.cross(Vector((0, 0, 1))).normalized(); f = u.cross(e); n = 20; V = []
    for p, r in ((a, r0), (b, r1)): V += [tuple(Vector(p) + (e * math.cos(6.28318 * j / n) + f * math.sin(6.28318 * j / n)) * r) for j in range(n)]
    return biseau(maille(nom, V, [(j, (j + 1) % n, n + (j + 1) % n, n + j) for j in range(n)] + [tuple(range(n)), tuple(range(n, 2 * n))], mat), .003)
def sphere(nom, c, r, mat, e=(1, 1, 1), n=48): return tour(nom, [(max(1e-4, r * e[0] * math.sin(math.pi * i / (n // 2))), -r * e[1] * math.cos(math.pi * i / (n // 2))) for i in range(n // 2 + 1)], c, mat, n)
def coussin(nom, c, d, mat, rot=(0, 0, 0), gonfle=1):
    N = 34; V, F = [], []
    for s in (1, -1):
        for i in range(N + 1):
            for j in range(N + 1):
                u, v = i / N * 2 - 1, j / N * 2 - 1; b = max(0, (1 - abs(u) ** 3.2) * (1 - abs(v) ** 3.2)) ** .42; pin = 1 - .07 * (1 - b)
                V.append((u * d[0] / 2 * pin * (1 - .05 * v * v), s * d[1] / 2 * b * gonfle * (1 + .05 * math.sin(u * 7 + v * 3) + .04 * math.sin(v * 9 - u * 4)), v * d[2] / 2 * pin * (1 - .05 * u * u)))
    for s in range(2):
        for i in range(N):
            for j in range(N): k = s * (N + 1) ** 2 + i * (N + 1) + j; F.append((k, k + 1, k + N + 2, k + N + 1) if s else (k, k + N + 1, k + N + 2, k + 1))
    o = maille(nom, V, F, mat); bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.0004); bm.to_mesh(o.data); bm.free(); o.location = B3(*c); o.rotation_euler = (rot[0], -rot[2], rot[1]); return o

# ---------- Les murs, la fenêtre
FX, FY = (3.13, 4.13), (.98, 2.2) # ouverture
SOL = boite('sol', (-.05, LX + .05), (-.1, 0), (-.1, LZ), parquet, 0)
for n, x, y in (('a', (-.1, FX[0]), (0, LY)), ('b', (FX[1], LX + .1), (0, LY)), ('c', FX, (0, FY[0])), ('d', FX, (FY[1], LY))): boite('mur ' + n, x, y, (-.18, 0), mur, 0)
boite('mur gauche', (-.1, 0), (0, LY), (-.18, LZ), mur, 0); boite('mur droit', (LX, LX + .1), (0, LY), (-.18, LZ), mur, 0); boite('mur plafond', (-.1, LX + .1), (LY, LY + .1), (-.18, LZ), plafond, 0)
devant = boite('mur devant', (-.1, LX + .1), (0, LY), (LZ, LZ + .1), mur, 0); devant.visible_camera = False
for n, x, z in (('fond', (0, LX), (0, .016)), ('gauche', (0, .016), (0, LZ)), ('droite', (LX - .016, LX), (0, LZ))): boite('mur plinthe ' + n, x, (0, .1), z, blanc, .003)
boite('mur carreaux', (0, .86), (.1, 1.42), (0, .012), carreau, .002); boite('mur baguette', (0, .875), (1.42, 1.44), (0, .018), blanc, .003)
for n, x, y in (('g', (FX[0], FX[0] + .05), FY), ('d', (FX[1] - .05, FX[1]), FY), ('b', FX, (FY[0], FY[0] + .05)), ('h', FX, (FY[1] - .05, FY[1])), ('m', (3.605, 3.655), (FY[0] + .05, FY[1] - .05))): boite('fenetre ' + n, x, y, (-.12, -.06), blanc, .005)
for i in (1, 2): boite(f'fenetre petit bois {i}', FX, (FY[0] + i * (FY[1] - FY[0]) / 3 - .012, FY[0] + i * (FY[1] - FY[0]) / 3 + .012), (-.105, -.075), blanc, .003)
boite('fenetre appui', (FX[0] - .05, FX[1] + .05), (FY[0] - .035, FY[0]), (-.1, .06), blanc, .006)
for i, (x0, y0) in enumerate(((FX[0] - .06, FY[0]), (FX[1], FY[0]))): boite(f'fenetre chambranle {i}', (x0, x0 + .06), (y0, FY[1] + .06), (0, .018), blanc, .004)
boite('fenetre chambranle h', FX, (FY[1], FY[1] + .06), (0, .018), blanc, .004)
tube('tringle', [(2.82, 2.36, .1), (4.44, 2.36, .1)], .011, laiton)
for x in (2.82, 4.44): sphere('tringle bout', (x, 2.36, .1), .022, laiton, n=24)
def rideau(nom, x0, x1, plis, g): # le tissu tombe en plis de plus en plus ouverts
    V, F, n, m = [], [], 220, 60; r = np.random.default_rng(g); ph = r.uniform(0, 6, 4)
    for j in range(m + 1):
        t = j / m
        for i in range(n + 1):
            u = i / n; w = u * plis * 6.28318; a = .02 + .022 * t; x = x0 + (x1 - x0) * (u + .012 * t * math.sin(w * .5 + ph[0])) ; V.append((x + .012 * math.cos(w * 1.0 + ph[1]) * t, 2.355 - t * (2.355 - .86), .1 + a * math.sin(w + .5 * math.sin(u * 9 + ph[2]) * t) + .01 * t * math.sin(w * .37 + ph[3])))
    for j in range(m):
        for i in range(n): k = j * (n + 1) + i; F.append((k, k + 1, k + n + 2, k + n + 1))
    return maille(nom, V, F, rideauM)
rideau('rideau g', 2.85, 3.2, 6, 1); rideau('rideau d', 4.06, 4.41, 6, 2)
# Dehors
ciel = bpy.data.materials.new('ciel'); ciel.use_nodes = True; nt = ciel.node_tree; nt.nodes.clear(); oc = nt.nodes.new('ShaderNodeTexCoord'); sx = nt.nodes.new('ShaderNodeSeparateXYZ'); rp = nt.nodes.new('ShaderNodeValToRGB'); nz = nt.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 7; ad = nt.nodes.new('ShaderNodeMath'); ad.operation = 'MULTIPLY_ADD'; ad.inputs[1].default_value = .16; CIEL = nt.nodes.new('ShaderNodeEmission'); ou = nt.nodes.new('ShaderNodeOutputMaterial'); CIEL_R = rp.color_ramp
nt.links.new(oc.outputs['Generated'], sx.inputs[0]); nt.links.new(oc.outputs['Generated'], nz.inputs['Vector']); nt.links.new(nz.outputs[0], ad.inputs[0]); nt.links.new(sx.outputs['Z'], ad.inputs[2]); nt.links.new(ad.outputs[0], rp.inputs[0]); nt.links.new(rp.outputs[0], CIEL.inputs[0]); nt.links.new(CIEL.outputs[0], ou.inputs[0])
fond = boite('dehors', (.5, 6.5), (-.5, 4.2), (-2.6, -2.58), ciel, 0); fond.visible_shadow = False; fond.visible_diffuse = False

# ---------- Le coin d'eau
LA = .4
tour('lavabo pied', [(.13, 0), (.135, .02), (.105, .06), (.085, .25), (.08, .5), (.1, .68), (.13, .74)], (LA, 0, .24), ceram)
o = tour('lavabo vasque', [(.10, .70), (.2, .735), (.27, .80), (.29, .85), (.285, .865), (.265, .862), (.24, .83), (.17, .775), (.06, .755), (.022, .752)], (LA, 0, .27), ceram, 72); 
for v in o.data.vertices: v.co.x = LA + (v.co.x - LA) * .97; v.co.y = -(.255 + (-v.co.y - .27) * .8)
tour('lavabo bonde', [(.0001, .756), (.02, .757), (.022, .752)], (LA, 0, .27), laiton, 24); boite('lavabo plage', (LA - .16, LA + .16), (.835, .868), (.012, .11), ceram, .012)
tube('robinet', [(LA, .868, .07), (LA, .99, .07), (LA, 1.02, .11), (LA, 1.0, .165), (LA, .975, .17)], .0105, laiton); tour('robinet base', [(.0001, .02), (.02, .02), (.022, 0)], (LA, .867, .07), laiton, 24)
for s in (-1, 1): tube('robinet croisillon', [(LA + s * .075, .87, .07), (LA + s * .075, .915, .07)], .009, laiton); tube('robinet manette', [(LA + s * .05, .915, .07), (LA + s * .1, .915, .07)], .0065, laiton)
def disque(nom, c, r, e, mat, n=72): V = [(c[0] + r * math.cos(6.28318 * j / n), c[1] + r * math.sin(6.28318 * j / n), c[2] + z) for z in (0, e) for j in range(n)]; return maille(nom, V, [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(j, (j + 1) % n, n + (j + 1) % n, n + j) for j in range(n)], mat, False)
disque('miroir', (LA, 1.76, .012), .25, .014, miroir); tube('miroir cadre', [(LA + .255 * math.cos(6.28318 * j / 24), 1.76 + .255 * math.sin(6.28318 * j / 24), .022) for j in range(25)], .013, CHENE)
tour('savon', [(.0001, 0), (.028, 0), (.03, .01), (.03, .085), (.02, .1), (.011, .104), (.011, .125), (.0001, .126)], (LA - .13, .868, .065), sauge, 32); tour('gobelet', [(.0001, .004), (.028, 0), (.033, .09), (.03, .09), (.026, .008)], (LA + .135, .868, .065), ceram, 32)
for i, c in enumerate(('#cf9088', '#8aa5b5')): tube(f'gobelet brosse {i}', [(LA + .135 + (i * 2 - 1) * .008, .88, .065), (LA + .135 + (i * 2 - 1) * .026, 1.03, .06 + i * .012)], .0042, Mat('brosse' + c, c, .4).m)
def serviette():
    V, F, n, m = [], [], 60, 60
    for j in range(m + 1):
        t = j / m
        for i in range(n + 1): u = i / n * 2 - 1; l = .035 + .085 * min(1, t * 2.2) ** .7; V.append((.865 + .02 + u * l, 1.40 - t * .52 - .02 * abs(u) * (1 - t), .045 + .014 * math.sin(u * 9) * (1 - .3 * t) + .02 * (1 - u * u)))
    for j in range(m):
        for i in range(n): k = j * (n + 1) + i; F.append((k, k + 1, k + n + 2, k + n + 1))
    o = maille('serviette', V, F, rose); s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = .007
serviette(); sphere('serviette patere', (.885, 1.41, .04), .018, CHENE, n=24)

# ---------- Le lit : 2,05 m sur 1 m, matelas à 44 cm
LIT = (1.02, 3.07); ZL = (.05, 1.05); HM = .44
boite('lit cadre av', LIT, (.16, .28), (ZL[1] - .035, ZL[1]), CHENE, .01); boite('lit cadre ar', LIT, (.16, .28), (ZL[0], ZL[0] + .035), CHENE, .01); boite('lit fond', LIT, (.17, .21), ZL, CHENE, .003)
boite('lit tete', (LIT[0] - .04, LIT[0]), (.12, .92), ZL, CHENE_V, .016); boite('lit pied', (LIT[1], LIT[1] + .035), (.12, .50), ZL, CHENE_V, .014)
for x in (LIT[0] + .06, LIT[1] - .06):
    for z in (ZL[0] + .06, ZL[1] - .06): pied('lit patte', (x, .165, z), (x, 0, z), .026, .018, CHENE_V)
matelas = boite('lit matelas', (LIT[0] + .01, LIT[1] - .01), (.21, HM), (ZL[0] + .02, ZL[1] - .012), drap, .05); matelas.modifiers['b'].segments = 6
OREILLER = coussin('oreiller', (1.33, HM + .065, .52), (.46, .17, .72), drap, (0, 0, -.1))
coussin('coussin sauge', (1.18, HM + .27, .30), (.42, .15, .42), sauge, (math.radians(-72), .1, 0)) if False else None
def couette(nom, corps): # simulée : elle retombe sur le matelas, et sur la personne quand elle dort
    N, M_ = 78, 72; x0, x1, z0, z1 = 1.62, 3.03, .055, 1.36; V = [(x0 + (x1 - x0) * i / N, HM + (.40 if corps else .10) + .012 * math.sin(i * .5 + j * .2) * math.sin(j * .37), z0 + (z1 - z0) * j / M_) for j in range(M_ + 1) for i in range(N + 1)]; F = [(j * (N + 1) + i, j * (N + 1) + i + 1, (j + 1) * (N + 1) + i + 1, (j + 1) * (N + 1) + i) for j in range(M_) for i in range(N)]
    o = maille(nom, V, F, couetteM); obst = [boite('obst matelas', (LIT[0], LIT[1] - .02), (.12, HM), (-.2, ZL[1]), drap, .04)]
    if corps: obst += [sphere('obst', (x, HM + .10, z), 1, drap, (1, 1, 1), 24) for x, z in ()]; 
    if corps:
        for a, b, r in (((1.55, .11, .52), (2.02, .10, .5), .145), ((2.02, .10, .5), (2.35, .09, .62), .115), ((2.35, .1, .62), (2.75, .07, .5), .085)):
            for t in np.linspace(0, 1, 7): p = Vector(a).lerp(Vector(b), t); obst.append(sphere('obst', (p.x, HM + p.y, p.z), r, drap, n=24))
    for b in obst: b.modifiers.new('c', 'COLLISION'); b.collision.thickness_outer = .008; b.collision.cloth_friction = 25; b.hide_render = True
    g = o.vertex_groups.new(name='mur'); g.add([i for i in range(N + 1)], 1, 'REPLACE') if not corps else g.add([i for i in range(N // 2, N + 1)], 1, 'REPLACE')
    c = o.modifiers.new('cloth', 'CLOTH'); s = c.settings; s.quality = 7; s.mass = .5; s.tension_stiffness = s.compression_stiffness = 25; s.shear_stiffness = 5; s.bending_stiffness = .9; s.air_damping = 3; c.collision_settings.distance_min = .008; c.collision_settings.use_self_collision = True; c.collision_settings.self_distance_min = .006; c.point_cache.frame_end = 70
    if not corps: s.vertex_group_mass = 'mur'
    for f in range(1, 71): sc.frame_set(f)
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data = me
    for b in obst: bpy.data.objects.remove(b)
    q = o.modifiers.new('s', 'SOLIDIFY'); q.thickness = .034; q.offset = 1; q = o.modifiers.new('l', 'SMOOTH'); q.iterations = 3; q.factor = .5; q = o.modifiers.new('d', 'SUBSURF'); q.levels = q.render_levels = 2; tx = bpy.data.textures.new('gonfle', 'CLOUDS'); tx.noise_scale = .16; q = o.modifiers.new('g', 'DISPLACE'); q.texture = tx; q.strength = .05; q.mid_level = .5; q.texture_coords = 'LOCAL'; o.data.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); return o
COUETTE = couette('couette', False); DORT = couette('couette dormeur', True); DORT.hide_render = True
REVERS = coussin('couette revers', (1.66, HM + .045, .56), (.26, .075, 1.06), creme)
# Cadres et guirlande au-dessus du lit
for i, (x, y, w, h, c1, c2) in enumerate(((1.45, 1.62, .34, .46, '#cf9088', '#eadcc4'), (1.93, 1.70, .42, .32, '#8aa5b5', '#9db49b'), (2.37, 1.60, .28, .38, '#d9b36c', '#cf9088'))):
    boite(f'cadre {i}', (x - w / 2, x + w / 2), (y - h / 2, y + h / 2), (0, .022), CHENE_V, .004); boite(f'cadre papier {i}', (x - w / 2 + .018, x + w / 2 - .018), (y - h / 2 + .018, y + h / 2 - .018), (.0, .0235), papier, 0)
    disque(f'cadre rond {i}', (x - .02, y + h * .1, .0236), min(w, h) * .2, .0006, Mat(c1, c1, .9).m); V = [(x - w * .36 + w * .72 * t / 20, y - h * .36, .0246) for t in range(21)] + [(x - w * .36 + w * .72 * t / 20, y - h * .12 + h * .07 * math.sin(t * .4 + i * 2), .0246) for t in range(20, -1, -1)]; maille(f'cadre colline {i}', V, [tuple(range(42))], Mat(c2, c2, .9).m, False)
g_ = lambda t: (1.08 + 1.62 * t, 2.2 - .15 * math.sin(math.pi * ((t * 2) % 1)), .03); tube('guirlande fil', [g_(t / 40) for t in range(41)], .0018, noir, 2)
for t in range(1, 20): x, y, z = g_(t / 20); sphere('guirlande ampoule', (x, y - .017, z), .0125, guirlandeM, n=16)

# ---------- Le bureau et sa chaise
BU = (3.2, 4.16); HB = .74
boite('bureau plateau', BU, (HB - .028, HB), (.06, .60), CHENE, .008); boite('bureau caisson', (BU[0] + .06, BU[1] - .06), (HB - .13, HB - .028), (.1, .55), CHENE, .004); boite('bureau tiroir', (BU[0] + .2, BU[1] - .2), (HB - .12, HB - .036), (.55, .562), CHENE, .004); sphere('bureau bouton', (3.68, HB - .078, .572), .012, laiton, n=20)
for x, dx in ((BU[0] + .08, -.03), (BU[1] - .08, .03)):
    for z, dz in ((.12, -.01), (.53, .02)): pied('bureau patte', (x, HB - .03, z), (x + dx, 0, z + dz), .024, .014, CHENE_V)
LP = (3.31, HB, .25); tour('lampe socle', [(.0001, .016), (.07, .014), (.075, 0)], LP, laiton, 40); tube('lampe bras', [(3.31, HB + .01, .25), (3.29, HB + .2, .25), (3.32, HB + .36, .25), (3.40, HB + .40, .26)], .0065, laiton)
o = tour('lampe abat-jour', [(.018, .075), (.03, .07), (.085, -.03), (.083, -.031), (.027, .064)], (0, 0, 0), creme, 40); o.location = B3(3.42, HB + .375, .26); o.rotation_euler = (0, math.radians(-24), 0); AMP = (3.435, HB + .355, .265); sphere('lampe ampoule', AMP, .024, ampoule, n=20)
def livreOuvert(c, l, p):
    for s in (-1, 1):
        n = 12; V = [(c[0] + s * l * i / n, c[1] + .004 + .016 * math.sin(math.pi * min(1, i / n * 1.05)) ** .7 * (1 - .3 * i / n), c[2] + zz * p / 2) for zz in (-1, 1) for i in range(n + 1)]; o = maille('bureau cahier', V, [(i, i + 1, n + 2 + i, n + 1 + i) for i in range(n)], papier); o.modifiers.new('s', 'SOLIDIFY').thickness = .003
livreOuvert((3.70, HB, .40), .145, .21); tube('bureau crayon', [(3.88, HB + .006, .47), (3.96, HB + .006, .36)], .0038, Mat('crayon', '#d9a441', .5).m)
CAR = (3.95, HB, .20); tour('carafe', [(.0001, .002), (.042, .002), (.045, .012), (.045, .10), (.024, .15), (.022, .175), (.029, .2), (.027, .2), (.02, .175), (.022, .149), (.042, .1), (.042, .014), (.0001, .008)], CAR, verreM, 40); tour('carafe eau', [(.0001, .009), (.0415, .015), (.0415, .098), (.0001, .098)], CAR, eauM, 40)
tour('verre a boire', [(.0001, .002), (.029, .002), (.034, .1), (.032, .1), (.027, .008), (.0001, .008)], (4.06, HB, .27), verreM, 40)
tour('tasse', [(.0001, .004), (.032, 0), (.04, .012), (.041, .085), (.037, .085), (.036, .014), (.0001, .01)], (3.55, HB, .2), sauge, 40); tube('tasse anse', [(3.588, HB + .068, .2), (3.614, HB + .06, .2), (3.612, HB + .032, .2), (3.588, HB + .022, .2)], .0052, sauge)
# Chaise tirée du bureau et tournée vers la pièce ; assise à 44 cm
CH = (3.72, 1.10); rc = Matrix.Rotation(.12, 3, 'Y')
def ch(x, y, z): v = rc @ Vector((x, y, z)); return (CH[0] + v.x, v.y, CH[1] + v.z)
as_ = coussin('chaise assise', ch(0, .425, 0), (.43, .05, .42), creme, (0, .12, 0)); boite('chaise plateau', (CH[0] - .205, CH[0] + .205), (.392, .415), (CH[1] - .2, CH[1] + .2), CHENE, .01, (0, .12, 0))
for sx in (-1, 1):
    pied('chaise patte av', ch(sx * .165, .40, .16), ch(sx * .19, 0, .19), .018, .012, CHENE_V); tube('chaise montant', [ch(sx * .195, 0, -.215), ch(sx * .175, .42, -.18), ch(sx * .17, .82, -.235)], .0145, CHENE_V)
V, F = [], []; n = 24
for y in (.62, .815):
    for i in range(n + 1): u = i / n * 2 - 1; V.append(ch(u * .19, y + .012 * (1 - u * u) * (1 if y > .7 else -1), -.215 - (y - .62) * .14 - .035 * (1 - u * u)))
o = maille('chaise dossier', V, [(i, i + 1, n + 2 + i, n + 1 + i) for i in range(n)], CHENE); o.modifiers.new('s', 'SOLIDIFY').thickness = .016; biseau(o, .005)

# ---------- L'étagère, les livres, les plantes
ET = (4.36, 4.98); PE = (.02, .32); HE = 1.62
for x in (ET[0], ET[1] - .024): boite('etagere cote', (x, x + .024), (.08, HE), PE, CHENE_V, .005)
NIV = (.08, .47, .84, 1.21, HE - .024)
for y in NIV: boite('etagere planche', (ET[0] + .023, ET[1] - .023), (y, y + .024), PE, CHENE, .004)
boite('etagere dos', (ET[0] + .01, ET[1] - .01), (.09, HE - .01), (PE[0], PE[0] + .01), CHENE_V, 0)
for s in (0, 1): x0 = ET[0] + .026 + s * .285; boite('etagere porte', (x0, x0 + .283), (.106, .468), (PE[1] - .02, PE[1] - .001), CHENE_V, .004); sphere('etagere bouton', (4.67 + (s * 2 - 1) * .035, .32, PE[1] + .01), .011, laiton, n=20)
for x in (ET[0] + .04, ET[1] - .04):
    for z in (.06, .28): pied('etagere patte', (x, .085, z), (x, 0, z), .02, .014, CHENE_V)
COUL = ['#8aa5b5', '#cf9088', '#9db49b', '#eadcc4', '#6f8a99', '#b5746c', '#d9b36c', '#7d947b', '#e4bfae', '#a98f76']; LIVM = [Mat('livre ' + c, c, .6).m for c in COUL]; kl = 0
def rangee(x, xf, y, penche=True):
    global kl
    while x < xf:
        e = rg.uniform(.02, .042); h = rg.uniform(.19, .27); p = rg.uniform(.15, .19)
        if x + e > xf: break
        z = PE[1] - .035 - p; boite('livre', (x, x + e), (y, y + h), (z, z + p), LIVM[kl % 10], .0025); boite('livre pages', (x + .003, x + e - .003), (y + h - .001, y + h + .0006), (z + .002, z + p - .006), papier, 0); 
        if e > .028: boite('livre filet', (x + .001, x + e - .001), (y + h * .78, y + h * .8), (z + p - .001, z + p + .0004), laiton, 0)
        x += e + .0012; kl += int(rg.integers(1, 4))
    if penche: boite('livre penche', (x + .035, x + .062), (y + .001, y + .225), (PE[1] - .2, PE[1] - .035), LIVM[(kl + 3) % 10], .0025, (0, 0, .2))
rangee(4.40, 4.72, NIV[1] + .024); rangee(4.62, 4.945, NIV[2] + .024, False); rangee(4.40, 4.66, NIV[3] + .024)
for i in range(3): boite('livre pile', (4.76 + .008 * i, 4.94 - .006 * i), (NIV[3] + .024 + i * .03, NIV[3] + .052 + i * .03), (.09, .285), LIVM[(i * 3 + 1) % 10], .003)
def feuille(p, d, haut, t, nom, larg=.62):
    d = Vector(d).normalized(); s = d.cross(Vector(haut)).normalized(); n = s.cross(d); V = []; F = []; N = 7
    for i in range(N + 1):
        u = i / N; w = t * larg / 2 * math.sin(math.pi * min(1, u ** .75)) ** .8 if 0 < u < 1 else .0005
        for k in (-1, 0, 1): V.append(tuple(Vector(p) + d * t * u + s * k * w + n * (abs(k) * t * .07 - t * .28 * u * u)))
    for i in range(N):
        for k in range(2): a = i * 3 + k; F.append((a, a + 1, a + 4, a + 3))
    return V, F
def plante(nom, c, tiges, mat=feuilleM):
    V, F = [], []
    for pts, taille, nb in tiges:
        tube(nom + ' tige', pts, .0022, tigeM, 2); P = [Vector(p) for p in pts]
        for k in range(nb):
            t = (k + .6) / nb * (len(P) - 1); i = min(len(P) - 2, int(t)); p = P[i].lerp(P[i + 1], t - i); ax = (P[i + 1] - P[i]).normalized(); a = k * 2.4 + rg.uniform(-.4, .4); d = Vector((math.cos(a), .25, abs(math.sin(a)) * .9 + .1)) + ax * .4; v, f = feuille(p, d, (0, 1, .2), taille * rg.uniform(.75, 1.15), nom); F += [tuple(q + len(V) for q in g) for g in f]; V += v
    o = maille(nom + ' feuillage', V, F, mat); return o
PP = (4.82, HE, .17); tour('plante pot', [(.0001, 0), (.05, 0), (.066, .1), (.07, .115), (.062, .115), (.058, .1), (.0001, .098)], PP, terre, 40)
tig = []
for i in range(11): a = i * .57 - .4; dx, dz = math.cos(a) * .1, abs(math.sin(a)) * .1 + .03; L = rg.uniform(.05, .42) if dz > .05 else .06; b = (PP[0] + dx * .5, HE + .15 + rg.uniform(0, .05), PP[2] + dz * .4); e = (PP[0] + dx, HE + .10, PP[2] + dz + .02); tig.append(([(PP[0], HE + .1, PP[2]), b, e, (e[0] + .01, HE + .10 - L, max(e[2], PE[1] + .03))], .062, 5 + int(L * 22)))
plante('plante', PP, tig)
tour('diffuseur', [(.0001, 0), (.055, 0), (.06, .012), (.055, .05), (.03, .085), (.012, .1), (.009, .1), (.0001, .09)], (4.52, HE, .18), ceram, 40); boite('cadre photo', (4.62, 4.70), (HE, HE + .11), (.15, .16), CHENE_V, .002)
# Une grande plante au sol, dans l'angle
PG = (6.62, 0, .45); tour('grande plante pot', [(.0001, 0), (.12, 0), (.165, .28), (.17, .3), (.155, .3), (.15, .26), (.0001, .255)], PG, terre, 56); V, F = [], []
for i in range(19):
    a = i * 2.4; r = .1 + .27 * (i / 19) ** .7; h = 1.18 - .75 * (i / 19); b = (PG[0] + math.cos(a) * r, h, PG[2] + math.sin(a) * r * .8); b = (min(b[0], LX - .16), b[1], max(b[2], .12)); tube('grande plante tige', [(PG[0], .25, PG[2]), (PG[0] + (b[0] - PG[0]) * .3, h * .7, PG[2] + (b[2] - PG[2]) * .3), b], .0055, tigeM, 3); v, f = feuille(b, (math.cos(a), .35, math.sin(a) * .8 + .15), (0, 1, .1), .31, 'g', .72); F += [tuple(q + len(V) for q in g) for g in f]; V += v
maille('grande plante feuillage', V, F, feuilleM).modifiers.new('d', 'SUBSURF').render_levels = 1

# ---------- Le coin sport et les tapis
TS = ((5.0, 6.5), (1.42, 2.04)); boite('sol tapis de sport', TS[0], (0, .008), TS[1], yoga, .003)
pts = [(.045 - .0052 * a / 1.1, a) for a in np.linspace(0, 6.4 * 2.2, 90)]; V = []; F = []
for z in TS[1]: V += [(6.5 + r * math.cos(a - 1.57), .053 + r * 1.0 * math.sin(a - 1.57) - .0, z) for r, a in pts]
n = len(pts); maille('tapis roule', V, [(i, i + 1, n + i + 1, n + i) for i in range(n - 1)], yoga).modifiers.new('s', 'SOLIDIFY').thickness = .007
sphere('ballon', (5.62, .31, .42), .31, ballonM, n=96)
def haltere(c, a):
    d = Vector((math.cos(a), 0, math.sin(a))); p = Vector((c[0], .055, c[1])); tube('haltere barre', [tuple(p - d * .1), tuple(p + d * .1)], .013, laiton)
    for s in (-1, 1): q = p + d * s * .075; pied('haltere poids', tuple(q), tuple(q + d * s * .06), .055, .05, noir)
haltere((5.10, .95), .35); haltere((5.22, 1.12), .1)
V = [(2.75 + 1.05 * math.cos(6.28318 * i / 96) * f, y, 1.98 + .52 * math.sin(6.28318 * i / 96) * f) for f, y in ((1, .001), (1, .010), (.985, .013)) for i in range(96)]; maille('sol tapis', V, [(k * 96 + i, k * 96 + (i + 1) % 96, k * 96 + 96 + (i + 1) % 96, k * 96 + 96 + i) for k in range(2) for i in range(96)] + [tuple(range(192, 288))], tapisM)
for f in (.86, .8): tube('sol tapis filet', [(2.75 + 1.05 * math.cos(6.28318 * i / 48) * f, .012, 1.98 + .52 * math.sin(6.28318 * i / 48) * f) for i in range(49)], .004, rose, 2)

# ---------- La caméra, partagée avec le personnage
cam = bpy.data.cameras.new('camera'); CO = bpy.data.objects.new('camera', cam); sc.collection.objects.link(CO); sc.camera = CO; OEIL = Vector((3.95, 1.95, 9.0)); VISE = Vector((3.56, .98, 0)); CO.location = B3(*OEIL); CO.rotation_euler = (B3(*VISE) - B3(*OEIL)).to_track_quat('-Z', 'Y').to_euler(); cam.sensor_width = 36; cam.angle = 2 * math.atan(7.72 / 2 / 9.07); cam.clip_start = 4; cam.clip_end = 14
sc.render.resolution_x, sc.render.resolution_y = LARG, HAUT; sc.render.resolution_percentage = 100

# ---------- Les lumières
def aire(nom, p, vers, w, h, spread=180): l = bpy.data.lights.new(nom, 'AREA'); l.shape = 'RECTANGLE'; l.size = w; l.size_y = h; l.spread = math.radians(spread); o = bpy.data.objects.new(nom, l); o.location = B3(*p); o.rotation_euler = (B3(*vers) - B3(*p)).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(o); o.visible_camera = o.visible_glossy = False; return l
fen = aire('jour fenetre', (3.63, 1.6, -.25), (3.6, 1.2, 3), 1.0, 1.2); rempl = aire('plafonnier', (3.4, 2.68, 2.3), (3.4, 0, 1.4), 4.5, 1.6); face = aire('face', (2.6, 1.9, 3.6), (3.6, .8, 0), 4, 1.6)
sl = bpy.data.lights.new('soleil', 'SUN'); so = bpy.data.objects.new('soleil', sl); sc.collection.objects.link(so); sl.angle = math.radians(1.6)
pl_ = bpy.data.lights.new('lampe', 'POINT'); pl_.shadow_soft_size = .05; po = bpy.data.objects.new('lampe', pl_); po.location = B3(AMP[0] + .02, AMP[1] - .05, AMP[2] + .01); sc.collection.objects.link(po); po.visible_camera = False
def eclairer(p):
    R = dict( # soleil(couleur, force, direction), fenêtre, plafonnier, face, lampe, guirlande, ciel(force, couleurs), exposition
      jour=(('#fff3e2', 9, (.42, -.62, .78)), ('#f2f6ff', 95), ('#fff8f0', 80), ('#fff8f2', 66), 0, .8, (4, '#8fae7c', '#d5e4cb', '#e6f0f7'), .35),
      soir=(('#ffb375', 5.5, (.75, -.33, .8)), ('#ffd3a8', 55), ('#ffdcbc', 42), ('#ffdcc4', 36), 14, 6, (2.6, '#77745f', '#f3b98c', '#f6d5b4'), .3),
      nuit=(('#9db2ea', .8, (.35, -.6, .75)), ('#7f98e0', 34), ('#8696e6', 18), ('#8e9ae6', 16), 26, 12, (.6, '#18213c', '#2a3b6c', '#3a5090'), .55))[p]
    (c, f, d), (cf, ff), (cp, fp), (cv, fv), lam, gui, (fc, *cs), ex = R; sl.color = lin(c)[:3]; sl.energy = f; so.rotation_euler = B3(*d).to_track_quat('-Z', 'Y').to_euler(); fen.color, fen.energy, rempl.color, rempl.energy, face.color, face.energy = lin(cf)[:3], ff, lin(cp)[:3], fp, lin(cv)[:3], fv
    pl_.color = lin('#ffb768')[:3]; pl_.energy = lam; ampoule.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = lam * 3; guirlandeM.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = gui
    CIEL.inputs[1].default_value = fc; e = CIEL_R.elements
    while len(e) < 3: e.new(.5)
    for i, (k, x) in enumerate(zip(cs, (.40, .52, .75))): e[i].position = x; e[i].color = lin(k)
    sc.view_settings.exposure = ex
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[1].default_value = 0
sc.render.engine = 'CYCLES'; cy = sc.cycles; cy.samples = ECHANT; cy.use_denoising = True; cy.denoiser = 'OPENIMAGEDENOISE'; cy.use_adaptive_sampling = True; cy.adaptive_threshold = .015; cy.max_bounces = 10; cy.diffuse_bounces = 6; cy.transparent_max_bounces = 12; cy.caustics_reflective = cy.caustics_refractive = False; cy.sample_clamp_indirect = 6
sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'
bpy.context.view_layer.update()

# ---------- Les photos
sc.render.image_settings.file_format = 'WEBP'; sc.render.image_settings.quality = 84; sc.render.image_settings.color_mode = 'RGB'
for p in PHASES:
    eclairer(p); sc.render.filepath = RACINE + '/media/chambre' + ('' if p == 'jour' else '-' + p) + '.webp'; bpy.ops.render.render(write_still=True); print('photo', p)

# ---------- Ce que la caméra voit, point par point : profondeur, ce qui peut cacher le personnage, ce qui bouge au vent
for o in (DORT, devant): o.hide_viewport = True
bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get()
PROJ = CO.calc_matrix_camera(dg, x=1920, y=1080); VUE = CO.matrix_world.inverted(); INV = np.array((PROJ @ VUE).inverted()); OR = CO.matrix_world.translation; AV = np.array(CO.matrix_world.to_3x3() @ Vector((0, 0, -1)))
def balayer(w, h, x0=0, y0=0, x1=1, y1=1): # rend la distance et le nom de l'objet touché ; ligne 0 en haut
    X, Y = np.meshgrid(x0 + (np.arange(w) + .5) / w * (x1 - x0), y0 + (np.arange(h) + .5) / h * (y1 - y0)); P = np.stack([X * 2 - 1, 1 - Y * 2, np.ones_like(X), np.ones_like(X)], -1).reshape(-1, 4) @ INV.T; D = P[:, :3] / P[:, 3:] - np.array(OR); D /= np.linalg.norm(D, axis=1, keepdims=True); prof = np.full(w * h, 14.); qui = np.zeros(w * h, int); noms = ['']; ix = {}
    for i, d in enumerate(D.tolist()):
        ok, p, _, _, o, _ = sc.ray_cast(dg, OR, d)
        if ok:
            prof[i] = (p - OR).dot(Vector(AV))
            if o.name not in ix: ix[o.name] = len(noms); noms.append(o.name)
            qui[i] = ix[o.name]
    return prof.reshape(h, w), qui.reshape(h, w), noms
def flou(a, r):
    k = np.ones(2 * r + 1) / (2 * r + 1)
    for _ in range(2): a = np.apply_along_axis(lambda v: np.convolve(np.pad(v, r, 'edge'), k, 'valid'), 0, a); a = np.apply_along_axis(lambda v: np.convolve(np.pad(v, r, 'edge'), k, 'valid'), 1, a)
    return a
def ecrire(f, a, qualite=100):
    h, w = a.shape[:2]; n = a.shape[2]; im = bpy.data.images.new('t', w, h, alpha=n == 4); px = np.ones((h, w, 4), np.float32); px[..., :n] = a; im.pixels.foreach_set(px[::-1].ravel()); im.file_format = 'WEBP'; im.filepath_raw = f; im.save(quality=qualite); return f
W1, H1 = 1280, 720; prof, qui, noms = balayer(W1, H1); est = lambda *d: np.isin(qui, [i for i, n in enumerate(noms) if n.startswith(d) and n])
PRES, LOIN = 5.6, 9.4; v = np.clip((LOIN - prof) / (LOIN - PRES), 0, 1); ecrire(RACINE + '/media/profondeur.webp', np.stack([flou(v, 3), flou(est('rideau') * 1., 4), flou(est('plante feuil', 'grande plante feuil') * 1., 3)], -1)[::2, ::2], 90)
i0, i1 = 1 / (11 / K), 1 / (6.6 / K); cachant = np.where(est('sol', 'mur', 'dehors', 'fenetre', 'tringle', 'cadre', 'guirlande') | (qui == 0), 0, np.clip((1 / prof - i0) / (i1 - i0), 0, 1)); f = ecrire(bpy.app.tempdir + 'c.webp', cachant[..., None].repeat(3, 2)); CACHE = 'data:image/webp;base64,' + base64.b64encode(open(f, 'rb').read()).decode()
ecran = lambda x, y, z: (lambda q: (q[0] / q[3] * .5 + .5, .5 - q[1] / q[3] * .5))(PROJ @ VUE @ Vector((*B3(x, y, z), 1)))
def cadre(*d): m = est(*d); ys, xs = np.nonzero(m); return [round(float(q), 4) for q in (xs.min() / W1, ys.min() / H1, (xs.max() + 1 - xs.min()) / W1, (ys.max() + 1 - ys.min()) / H1)]
zone = lambda p, *d: dict(p=[round(q, 4) for q in ecran(*p)], cadre=cadre(*d))
ZO = dict(repos=zone((2.92, .40, 1.07), 'lit', 'oreiller', 'couette'), soin=zone((LA, 1.76, .02), 'lavabo', 'miroir', 'robinet'), bureau=zone((3.40, .62, .6), 'bureau', 'lampe', 'chaise'), eau=zone((3.99, .98, .2), 'carafe', 'verre a boire'), lecture=zone((4.67, 1.02, .3), 'etagere', 'livre'), sport=zone((6.22, .16, 1.7), 'sol tapis de sport', 'tapis roule', 'haltere', 'ballon'))

# ---------- La couette posée sur la personne endormie, seule, par-dessus le personnage
COUETTE.hide_render = REVERS.hide_render = COUETTE.hide_viewport = REVERS.hide_viewport = True; DORT.hide_render = DORT.hide_viewport = False; bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get(); eclairer('nuit')
p2, q2, n2 = balayer(480, 270); ys, xs = np.nonzero(q2 == n2.index('couette dormeur')); bx = [max(0, xs.min() / 480 - .006), max(0, ys.min() / 270 - .01), min(1, (xs.max() + 1) / 480 + .006), min(1, (ys.max() + 1) / 270 + .01)]; px_ = [round(bx[0] * LARG), round(bx[1] * HAUT), round(bx[2] * LARG), round(bx[3] * HAUT)]; bx = [px_[0] / LARG, px_[1] / HAUT, px_[2] / LARG, px_[3] / HAUT]
sc.render.image_settings.file_format = 'PNG'; sc.render.filepath = bpy.app.tempdir + 'dort.png'; bpy.ops.render.render(write_still=True); im = bpy.data.images.load(sc.render.filepath); a = np.empty(LARG * HAUT * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(HAUT, LARG, 4)[::-1][px_[1]:px_[3], px_[0]:px_[2], :3]
w_, h_ = px_[2] - px_[0], px_[3] - px_[1]; _, q3, n3 = balayer(w_ * 2, h_ * 2, *bx); al = (q3 == n3.index('couette dormeur')).reshape(h_, 2, w_, 2).mean((1, 3)); ecrire(RACINE + '/media/couette-nuit.webp', np.dstack([a, al]), 86)

C = Matrix(((1 / K, 0, 0, 0), (0, 0, -1 / K, 0), (0, 1 / K, 0, 0), (0, 0, 0, 1))); VP = PROJ @ VUE @ C
json.dump(dict(k=K, vp=[round(VP[l][c], 6) for c in range(4) for l in range(4)], oeil=[round(q * K, 4) for q in OEIL], lampe=[round(q * K, 4) for q in AMP], prof=[PRES, LOIN], cache=[round(i0, 6), round(i1, 6)], zones=ZO, couette=[round(q, 5) for q in bx], cachant=CACHE), open(bpy.app.tempdir + 'p.json', 'w'), separators=(',', ':'))
open(RACINE + '/js/chambre-plan.js', 'w').write('// La caméra, les zones et le relief de la chambre, écrits par media/sources/chambre.py : ne pas modifier à la main.\nconst CHAMBRE_PLAN = ' + open(bpy.app.tempdir + 'p.json').read() + ';\n')
print('zones', ZO)
COUETTE.hide_render = REVERS.hide_render = COUETTE.hide_viewport = REVERS.hide_viewport = False; DORT.hide_render = DORT.hide_viewport = True; eclairer('jour')
if '--sans-blend' not in A: bpy.ops.wm.save_as_mainfile(filepath=RACINE + '/media/sources/chambre.blend', compress=True)
