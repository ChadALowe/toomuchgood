import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
MODELS = os.path.join(HERE, '..', 'models')
PREVIEWS = os.path.join(HERE, '..', 'previews')
import bpy, bmesh, math
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

def mat(name, hexcol, rough=0.85):
    c = [int(hexcol[i:i+2], 16) / 255 for i in (0, 2, 4)]
    c = [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*c, 1)
    b.inputs["Roughness"].default_value = rough
    return m

def obj(name, verts, faces, m):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    bm = bmesh.new(); bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free()
    me.materials.append(m)
    o = bpy.data.objects.new(name, me)
    scene.collection.objects.link(o)
    return o

def loft(name, rings, m, n=10):
    """rings: (centre, radius_a, radius_b); cross-sections are perpendicular to the overall axis."""
    axis = (Vector(rings[-1][0]) - Vector(rings[0][0])).normalized()
    ref = Vector((0, 1, 0)) if abs(axis.y) < .9 else Vector((0, 0, 1))
    a = ref.cross(axis).normalized(); b = axis.cross(a).normalized()
    v, f = [], []
    for c, ra, rb in rings:
        for i in range(n):
            t = 2 * math.pi * (i + .5) / n
            v.append(Vector(c) + a * math.cos(t) * ra + b * math.sin(t) * rb)
    for r in range(len(rings) - 1):
        for i in range(n):
            f.append((r*n+i, r*n+(i+1)%n, (r+1)*n+(i+1)%n, (r+1)*n+i))
    f.append(tuple(range(n))[::-1])
    f.append(tuple(range((len(rings)-1)*n, len(rings)*n)))
    return obj(name, v, f, m)

def ball(name, c, r, m, sub=2):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
    for v in bm.verts:
        v.co = Vector((v.co.x*r[0], v.co.y*r[1], v.co.z*r[2])) + Vector(c)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); me.materials.append(m)
    o = bpy.data.objects.new(name, me); scene.collection.objects.link(o)
    return o

def join(name, parts):
    bpy.ops.object.select_all(action='DESELECT')
    for p in parts: p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    if len(parts) > 1: bpy.ops.object.join()
    parts[0].name = name; parts[0].data.name = name
    return parts[0]

def set_origin(o, p):
    p = Vector(p)
    o.data.transform(__import__('mathutils').Matrix.Translation(o.location - p))
    o.location = p


FUR = mat("fur","2B2A2E",.95); SKIN = mat("ape_skin","4A4346",.7); FACE = mat("ape_face","6A5F5E",.7)
DARK = mat("dark","141012"); WHITE = mat("white","F2EFE8"); IRIS = mat("iris","6B3A14",.4)
HOOD = mat("hoodie","EE7A1B",.95); HOOD_D = mat("hoodie_rib","C25E0E",.95); STRING = mat("string","F4EBDD",.8)
JEANS = mat("blue_jeans","33619E",.9); JEANS_D = mat("jeans_dark","264A7A",.9); BRASS = mat("brass","C4A25A",.35)
RED = mat("hat_red","CC2229",.95); STRIPE = mat("hat_white","F2F0EA",.95)

def apply_deform(o, fn):
    for v in o.data.vertices: v.co = Vector(fn(v.co.x, v.co.y, v.co.z))

# ---- hips and jeans ----
hips = join("hips", [
    loft("pelvis", [((0,0,.74),.17,.13), ((0,.01,.83),.265,.19), ((0,.01,.93),.255,.185), ((0,0,1.00),.235,.17)], JEANS, 14),
    loft("band", [((0,0,.965),.248,.182), ((0,0,1.005),.240,.176)], JEANS_D, 14),
    loft("button", [((0,-.178,.985),.018,.018), ((0,-.192,.985),.018,.018)], BRASS, 8),
    loft("fly", [((0,-.188,.955),.007,.006), ((0,-.178,.84),.007,.006)], JEANS_D, 4)])
# ---- hoodie ----
torso = join("torso", [
    loft("hoodie", [((0,0,.955),.255,.190), ((0,0,1.08),.250,.195), ((0,-.005,1.22),.325,.225), ((0,0,1.33),.370,.215),
                    ((0,.005,1.40),.300,.180), ((0,0,1.45),.130,.125)], HOOD, 14),
    loft("hem", [((0,0,.945),.262,.198), ((0,0,1.005),.256,.193)], HOOD_D, 14),
    loft("pocket", [((0,-.185,1.03),.165,.030), ((0,-.200,1.09),.160,.032), ((0,-.205,1.15),.105,.028)], HOOD_D, 8),
    loft("neckband", [((0,0,1.43),.140,.135), ((0,0,1.475),.128,.122)], HOOD_D, 14),
    ball("hood", (0,.175,1.385), (.195,.105,.135), HOOD, 2),
    ball("hood_in", (0,.168,1.44), (.140,.085,.062), HOOD_D, 2),
    *[loft("cord", [((s*.055,-.135,1.44),.009,.009), ((s*.062,-.225,1.33),.009,.009), ((s*.068,-.235,1.20),.009,.009)], STRING, 6) for s in (1,-1)],
    *[ball("tip", (s*.068,-.235,1.19), (.016,.016,.024), STRING, 1) for s in (1,-1)]])
neck = loft("neck", [((0,0,1.40),.115,.105), ((0,0,1.50),.110,.100)], FUR, 10)

segments = []
for s, side in ((1,"L"), (-1,"R")):
    thigh = loft(f"thigh_{side}", [((s*.150,0,.90),.105,.125), ((s*.165,0,.72),.125,.135), ((s*.183,0,.47),.088,.092)], JEANS, 10)
    shin = join(f"shin_{side}", [
        loft("shin", [((s*.183,0,.52),.090,.094), ((s*.186,.01,.38),.092,.098), ((s*.188,0,.17),.082,.084)], JEANS, 10),
        loft("turnup", [((s*.188,0,.165),.090,.092), ((s*.188,0,.225),.092,.094)], JEANS_D, 10)])
    foot_parts = [loft("ankle", [((s*.188,0,.20),.062,.064), ((s*.188,0,.07),.070,.074)], FUR, 8),
        loft("sole", [((s*.188,.085,.050),.075,.045), ((s*.190,-.050,.055),.100,.052), ((s*.192,-.155,.038),.092,.034)], SKIN, 10)]
    for k, dx in enumerate((-.055,-.018,.019,.056)):
        foot_parts.append(ball("toe", (s*(.192+dx),-.178,.032), (.022,.036,.026), SKIN, 1))
    foot_parts.append(ball("bigtoe", (s*.098,-.085,.034), (.028,.052,.028), SKIN, 1))
    foot = join(f"foot_{side}", foot_parts)
    upper = join(f"upperarm_{side}", [
        loft("ua", [((s*.325,0,1.350),.112,.115), ((s*.425,0,1.23),.110,.112), ((s*.520,0,1.07),.086,.088)], HOOD, 10),
        ball("shoulder", (s*.325,0,1.325), (.125,.122,.112), HOOD, 2)])
    fore = join(f"forearm_{side}", [
        loft("fa", [((s*.513,0,1.085),.090,.092), ((s*.560,-.015,.93),.092,.092), ((s*.592,-.035,.815),.074,.074)], HOOD, 10),
        loft("cuff", [((s*.589,-.033,.835),.080,.080), ((s*.600,-.040,.785),.068,.068)], HOOD_D, 10)])
    hp = [loft("wrist", [((s*.596,-.038,.800),.050,.052), ((s*.607,-.044,.745),.052,.062)], FUR, 8),
          loft("palm", [((s*.606,-.044,.765),.045,.068), ((s*.618,-.050,.690),.046,.086), ((s*.620,-.052,.655),.034,.080)], SKIN, 8)]
    for dy in (-.058,-.019,.020,.059):
        hp.append(loft("finger", [((s*.620,-.050+dy,.665),.025,.020), ((s*.612,-.052+dy,.600),.022,.018), ((s*.585,-.052+dy,.578),.017,.016)], SKIN, 6))
    hp.append(loft("thumb", [((s*.590,-.100,.730),.028,.028), ((s*.565,-.140,.675),.019,.019)], SKIN, 6))
    hand = join(f"hand_{side}", hp)
    segments += [(thigh,(s*.165,0,.89)), (shin,(s*.183,0,.50)), (foot,(s*.188,0,.17)),
                 (upper,(s*.36,0,1.35)), (fore,(s*.52,0,1.07)), (hand,(s*.60,-.04,.76))]

# ---- head ----
CZ = 1.62
face = [ball("skull", (0,.01,CZ), (.185,.170,.185), FUR, 3),
        ball("crest", (0,.055,CZ+.085), (.105,.115,.125), FUR, 2),
        ball("mask", (0,-.110,CZ-.005), (.135,.070,.115), FACE, 3),
        loft("brow", [((-.145,-.125,CZ+.045),.020,.022), ((-.065,-.182,CZ+.068),.034,.030), ((0,-.176,CZ+.052),.028,.026),
                      ((.065,-.182,CZ+.068),.034,.030), ((.145,-.125,CZ+.045),.020,.022)], SKIN, 8),
        ball("muzzle", (0,-.170,CZ-.075), (.120,.095,.078), FACE, 3),
        ball("jaw", (0,-.135,CZ-.125), (.102,.090,.050), SKIN, 2),
        ball("nose", (0,-.248,CZ-.040), (.068,.030,.038), SKIN, 2),
        loft("mouth", [((-.078,-.232,CZ-.108),.005,.005), ((0,-.266,CZ-.098),.008,.007), ((.078,-.232,CZ-.108),.005,.005)], DARK, 6)]
for s in (1,-1):
    face += [ball("nostril", (s*.027,-.275,CZ-.042), (.019,.008,.014), DARK, 2),
             ball("eyewhite", (s*.058,-.178,CZ+.018), (.028,.014,.020), WHITE, 2),
             ball("iris", (s*.056,-.191,CZ+.017), (.016,.007,.015), IRIS, 2),
             ball("pupil", (s*.056,-.197,CZ+.017), (.008,.004,.008), DARK, 1),
             ball("glint", (s*.051,-.200,CZ+.023), (.004,.002,.004), WHITE, 1),
             ball("ear", (s*.188,.012,CZ-.005), (.030,.045,.055), SKIN, 2),
             ball("ear_in", (s*.210,.004,CZ-.005), (.012,.026,.034), DARK, 1)]
head = join("head", face)

# ---- woolly hat: knitted brim, horizontal stripes, red bobble ----
rows = [(CZ+.092,.196,.186), (CZ+.140,.188,.184), (CZ+.172,.176,.176), (CZ+.204,.158,.162), (CZ+.234,.134,.140),
        (CZ+.262,.102,.108), (CZ+.284,.064,.068), (CZ+.297,.028,.030)]
hat = [loft("brim", [((0,.018,CZ+.080),.204,.195), ((0,.018,CZ+.128),.200,.192)], RED, 18)]
for i in range(1, len(rows)-1):
    (z0,a0,b0), (z1,a1,b1) = rows[i], rows[i+1]
    hat.append(loft("stripe", [((0,.018,z0),a0,b0), ((0,.018,z1),a1,b1)], STRIPE if i % 2 else RED, 18))
hat.insert(1, loft("stripe0", [((0,.018,CZ+.126),.192,.187), ((0,.018,CZ+.140),.188,.184)], STRIPE, 18))
head = join("head", [head] + hat)
tuft = ball("bobble", (0,.018,CZ+.352), (.072,.072,.068), RED, 3)
for i, v in enumerate(tuft.data.vertices):      # fluffy, uneven surface
    d = v.co - Vector((0,.018,CZ+.352)); v.co = Vector((0,.018,CZ+.352)) + d * (1.0 + (.13 if i % 3 == 0 else -.03))

joints = [(hips,(0,0,.90)), (torso,(0,0,1.07)), (neck,(0,0,1.40)), (head,(0,0,1.47)), (tuft,(0,.018,CZ+.295))] + segments
bpy.context.view_layer.update()
for o, p in joints: set_origin(o, p)
for o in scene.collection.objects:
    for poly in o.data.polygons: poly.use_smooth = False
root = bpy.data.objects.new("Gorilla", None); scene.collection.objects.link(root)
for o, _ in joints: o.parent = root
tris = sum(len(p.vertices)-2 for o,_ in joints for p in o.data.polygons)
print("TRIANGLES", tris, "PARTS", len(joints))
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(MODELS, "gorilla.blend"))
bpy.ops.export_scene.gltf(filepath=os.path.join(MODELS, "gorilla.glb"), export_format='GLB')
# ---------- preview renders ----------
if '--previews' not in sys.argv:
    sys.exit(0)
scene.render.engine = 'CYCLES'; scene.cycles.samples = 32; scene.cycles.device = 'CPU'
scene.cycles.use_denoising = True
scene.view_settings.view_transform = 'Standard'
w = bpy.data.worlds.new("w"); scene.world = w; w.use_nodes = True
bg = w.node_tree.nodes["Background"]; bg.inputs[0].default_value = (.55,.60,.68,1); bg.inputs[1].default_value = .65
floor = obj("floor", [(-30,-30,0),(30,-30,0),(30,30,0),(-30,30,0)], [(0,1,2,3)], mat("floor","C9C2B6"))
sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun",'SUN')); scene.collection.objects.link(sun)
sun.data.energy = 2.4; sun.data.angle = .3; sun.rotation_euler = (math.radians(48), 0, math.radians(-30))
cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); scene.collection.objects.link(cam); scene.camera = cam

def shot(name, ang, target, dist, res, lens=85):
    cam.data.lens = lens
    t = Vector(target); a = math.radians(ang)
    cam.location = t + Vector((math.sin(a)*dist, -math.cos(a)*dist, dist*.08))
    cam.rotation_euler = (t - cam.location).to_track_quat('-Z','Y').to_euler()
    scene.render.resolution_x, scene.render.resolution_y = res
    scene.render.filepath = os.path.join(PREVIEWS, f"{name}.png")
    bpy.ops.render.render(write_still=True)

for name, ang in (("g_front",0), ("g_three_quarter",35), ("g_side",90), ("g_back",180)):
    shot(name, ang, (0,0,1.02), 5.5, (600,1000))
shot("g_face", 14, (0,0,1.66), 1.9, (800,800))
