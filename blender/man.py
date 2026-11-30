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


SKIN = mat("man_skin","8D5A3C",.75); SKIN_D = mat("man_lip","7A4636",.7); HAIR = mat("man_hair","121011",.85)
WHITE = mat("white","F2EFE8"); IRIS = mat("iris","2E1B10",.4); DARK = mat("dark","0E0A09")
PUFF = mat("puffer","83878D",.6); PUFF_D = mat("puffer_seam","5E6268",.7); ZIP = mat("zip","2B2D31",.35)
TROUSER = mat("trousers","18181B",.9); BELT = mat("belt","0B0B0C",.5); METAL = mat("metal","A9ADB3",.3)
SOCK = mat("sock","B9B6AE",.95); SOCK_D = mat("sock_toe","77746E",.95); TEE = mat("tee","2A2C31",.95)

# ---- hips ----
hips = join("hips", [
    loft("pelvis", [((0,0,.78),.150,.095), ((0,0,.86),.205,.130), ((0,0,.96),.185,.118), ((0,0,1.00),.180,.115)], TROUSER, 12),
    loft("belt", [((0,0,.955),.192,.124), ((0,0,.99),.187,.120)], BELT, 12),
    loft("buckle", [((0,-.118,.972),.028,.019), ((0,-.132,.972),.028,.019)], METAL, 4)])

# ---- grey puffer jacket: a stack of quilted bulges with seams between ----
parts = []
bands = [(.955,1.060,.205,.140), (1.052,1.150,.212,.150), (1.142,1.245,.240,.165), (1.237,1.335,.262,.160)]
for z0, z1, a, b in bands:
    mid = (z0+z1)/2
    parts.append(loft("baffle", [((0,0,z0),a*.90,b*.88), ((0,0,z0+.022),a*.99,b*.98), ((0,0,mid),a*1.04,b*1.05),
                                 ((0,0,z1-.022),a*.99,b*.98), ((0,0,z1),a*.90,b*.88)], PUFF, 14))
    parts.append(loft("seam", [((0,0,z1-.012),a*.935,b*.915), ((0,0,z1+.004),a*.935,b*.915)], PUFF_D, 14))
parts += [loft("yoke", [((0,0,1.327),.245,.145), ((0,0,1.375),.205,.120), ((0,0,1.395),.100,.085)], PUFF, 14),
          loft("collar", [((0,.004,1.375),.108,.100), ((0,.006,1.415),.100,.095), ((0,.008,1.445),.083,.082)], PUFF, 14),
          loft("hemband", [((0,0,.940),.186,.124), ((0,0,.975),.190,.127)], PUFF_D, 14),
          loft("zip", [((0,-.128,.955),.007,.006), ((0,-.150,1.05),.007,.006), ((0,-.162,1.10),.007,.006), ((0,-.178,1.19),.007,.006),
                       ((0,-.172,1.29),.007,.006), ((0,-.126,1.37),.007,.006), ((0,-.096,1.425),.007,.006)], ZIP, 5),
          ball("pull", (0,-.180,1.275), (.010,.008,.026), METAL, 1)]
for s in (1,-1):
    parts.append(loft("pocket", [((s*.085,-.151,1.015),.007,.006), ((s*.150,-.122,1.12),.007,.006)], ZIP, 5))
torso = join("torso", parts)
neck = join("neck", [loft("neck", [((0,0,1.37),.062,.060), ((0,0,1.49),.060,.058)], SKIN, 10),
                     loft("tee", [((0,0,1.385),.074,.071), ((0,0,1.418),.070,.068)], TEE, 10)])

segments = []
for s, side in ((1,"L"), (-1,"R")):
    thigh = loft(f"thigh_{side}", [((s*.112,0,.90),.098,.104), ((s*.150,0,.70),.088,.092), ((s*.183,0,.48),.067,.070)], TROUSER, 10)
    shin = join(f"shin_{side}", [
        loft("shin", [((s*.183,0,.52),.069,.072), ((s*.186,.006,.38),.066,.072), ((s*.188,0,.18),.056,.060)], TROUSER, 10),
        loft("hemt", [((s*.188,0,.165),.061,.065), ((s*.188,0,.205),.060,.064)], TROUSER, 10)])
    foot = join(f"foot_{side}", [
        loft("ankle", [((s*.188,0,.195),.044,.047), ((s*.188,0,.085),.047,.052)], SOCK, 8),
        loft("sockfoot", [((s*.188,.062,.060),.047,.044), ((s*.188,-.050,.058),.056,.042), ((s*.188,-.140,.042),.058,.030)], SOCK, 10),
        loft("toecap", [((s*.188,-.128,.043),.060,.031), ((s*.188,-.180,.034),.040,.020)], SOCK_D, 10),
        ball("heel", (s*.188,.052,.050), (.046,.040,.038), SOCK_D, 2)])
    up = [ball("shoulder", (s*.268,0,1.292), (.092,.094,.082), PUFF, 2)]
    a, b = Vector((s*.282,0,1.31)), Vector((s*.42,0,1.095))
    for i, (t0, t1, r) in enumerate(((0,.36,.082),(.34,.70,.075),(.68,1.03,.068))):
        p = lambda t: tuple(a.lerp(b, t))
        up.append(loft("puffa", [(p(t0),r*.80,r*.80), (p(t0+.07),r,r), (p((t0+t1)/2),r*1.05,r*1.05), (p(t1-.07),r,r), (p(t1),r*.80,r*.80)], PUFF, 10))
    upper = join(f"upperarm_{side}", up)
    a, b = Vector((s*.42,0,1.095)), Vector((s*.494,-.020,.885))
    lo = []
    for t0, t1, r in ((-.04,.36,.064),(.34,.70,.060),(.68,1.0,.055)):
        p = lambda t: tuple(a.lerp(b, t))
        lo.append(loft("puffa", [(p(t0),r*.80,r*.80), (p(t0+.07),r,r), (p((t0+t1)/2),r*1.05,r*1.05), (p(t1-.07),r,r), (p(t1),r*.80,r*.80)], PUFF, 10))
    lo.append(loft("cuff", [((s*.490,-.019,.897),.047,.047), ((s*.501,-.023,.862),.040,.040)], PUFF_D, 10))
    fore = join(f"forearm_{side}", lo)
    hp = [loft("palm", [((s*.499,-.022,.872),.025,.034), ((s*.513,-.027,.820),.025,.048), ((s*.520,-.030,.790),.020,.044)], SKIN, 8)]
    for dy in (-.031,-.010,.011,.032):
        hp.append(loft("finger", [((s*.519,-.030+dy,.797),.011,.011), ((s*.529,-.033+dy*1.05,.735),.0095,.0095)], SKIN, 6))
    hp.append(loft("thumb", [((s*.498,-.056,.842),.016,.016), ((s*.490,-.088,.797),.012,.012)], SKIN, 6))
    hand = join(f"hand_{side}", hp)
    segments += [(thigh,(s*.168,0,.89)), (shin,(s*.183,0,.50)), (foot,(s*.188,0,.17)),
                 (upper,(s*.282,0,1.31)), (fore,(s*.42,0,1.095)), (hand,(s*.50,-.022,.86))]

# ---- head ----
CZ, RX, RY, RZ = 1.575, .128, .128, .150
def face_y(x, z, k=1.0):
    q = 1 - (x/(RX*k))**2 - ((z-CZ)/(RZ*k))**2
    return -RY*k*math.sqrt(max(q, 0))
face = [ball("skull", (0,0,CZ), (RX,RY,RZ), SKIN, 3),
        loft("nose", [((0,-.116,CZ+.028),.015,.012), ((0,-.142,CZ-.012),.020,.015), ((0,-.150,CZ-.028),.025,.016)], SKIN, 8),
        ball("nosetip", (0,-.140,CZ-.030), (.030,.022,.019), SKIN, 2),
        loft("lip", [((-.034,face_y(.034,CZ-.075)-.008,CZ-.073),.004,.004), ((0,face_y(0,CZ-.077)-.016,CZ-.078),.012,.008),
                     ((.034,face_y(.034,CZ-.075)-.008,CZ-.073),.004,.004)], SKIN_D, 8)]
for s in (1,-1):
    x, z = s*.047, CZ+.022
    y = face_y(x, z)
    face += [ball("eyewhite", (x,y-.001,z), (.022,.009,.014), WHITE, 2),
             ball("iris", (x,y-.009,z-.001), (.011,.004,.011), IRIS, 2),
             ball("glint", (x-s*.004,y-.013,z+.004), (.003,.002,.003), WHITE, 1),
             loft("lid", [((x-s*.024,y-.006,z+.009),.003,.003), ((x,y-.012,z+.016),.004,.004), ((x+s*.025,y-.002,z+.009),.003,.003)], HAIR, 5),
             loft("brow", [((s*.016,face_y(.016,CZ+.052)-.006,CZ+.050),.007,.006), ((s*.052,face_y(.052,CZ+.062)-.007,CZ+.061),.009,.007),
                           ((s*.088,face_y(.088,CZ+.052)-.004,CZ+.052),.005,.004)], HAIR, 6),
             ball("ear", (s*.128,.008,CZ-.008), (.020,.030,.043), SKIN, 2),
             # moustache: two halves sweeping out from under the nose
             loft("mo", [((s*.002,face_y(0,CZ-.055)-.016,CZ-.052),.012,.011), ((s*.034,face_y(.034,CZ-.060)-.014,CZ-.058),.013,.010),
                         ((s*.060,face_y(.060,CZ-.082)-.006,CZ-.080),.006,.006)], HAIR, 7)]

def sheet(name, grid, thick, m=HAIR):
    R, C = len(grid), len(grid[0])
    v = [p for row in grid for p in row]
    f = [(r*C+c, r*C+c+1, (r+1)*C+c+1, (r+1)*C+c) for r in range(R-1) for c in range(C-1)]
    o = obj(name, v, f, m)
    md = o.modifiers.new("s", 'SOLIDIFY'); md.thickness = thick; md.offset = 0
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_apply(modifier="s")
    return o
def on_head(th, ph, k):
    return (math.sin(th)*math.sin(ph)*RX*k, -math.cos(th)*math.sin(ph)*RY*k, CZ + math.cos(ph)*RZ*k)
# full beard: follows the jaw from ear to ear, leaving the mouth and cheeks clear
cols = [math.radians(a) for a in range(-90, 91, 10)]
def beard_top(th):            # height of the beard's upper edge at each angle
    t = abs(math.degrees(th))
    if t < 20: return CZ-.093
    if t < 45: return CZ-.093 + (t-20)/25*.030
    return CZ-.063 + (t-45)/45*.075
beard_rows = []
for j in range(6):
    row = []
    for th in cols:
        top = math.acos(max(-1, min(1, (beard_top(th)-CZ)/RZ)))
        bottom = math.radians(172 - 28*(abs(th)/(math.pi/2))**2)
        ph = top + (bottom-top)*j/5
        k = 1.045 + .035*math.sin(math.pi*min(j/4, 1))
        x, y, z = on_head(th, ph, k)
        row.append((x, y, z - .020*(j/5)**2*max(0, math.cos(th))))
    beard_rows.append(row)
face.append(sheet("beard", beard_rows, .016))
face.append(ball("chinbeard", (0,-.068,CZ-.142), (.060,.050,.030), HAIR, 2))
face.append(ball("soulpatch", (0,face_y(0,CZ-.100)-.006,CZ-.101), (.024,.010,.014), HAIR, 1))
# short black hair: shaped hairline, fuller on top, with a choppy textured surface
import random
random.seed(7)
N = 36
def hairline(th):                      # how far down the head the hair comes, by angle
    t = abs(math.degrees(math.atan2(math.sin(th), math.cos(th))))
    key = [(0,50), (22,47), (38,52), (52,60), (68,66), (82,74), (100,98), (130,112), (180,118)]
    for (t0,v0), (t1,v1) in zip(key, key[1:]):
        if t <= t1: return math.radians(v0 + (v1-v0)*(t-t0)/(t1-t0))
    return math.radians(118)
hair_rows = []
for j in range(10):
    row = []
    for i in range(N+1):
        th = 2*math.pi*(i % N)/N
        front = (1 + math.cos(th))/2
        edge = hairline(th)
        ph = .03 + (edge-.03)*j/9
        top = max(0, math.cos(ph))
        k = 1.045 + .06*(1 - (j/9)**3) + .10*top**2*(.55+.45*front)
        if 0 < j < 9: k += random.uniform(-.022, .022)
        if i == N: row.append(row[0]); continue
        row.append(on_head(th, ph, k))
    hair_rows.append(row)
face.append(sheet("hair_cap", hair_rows, .010))
for i in range(90):                    # short tufts over the crown, swept forward and to one side
    th, ph = random.uniform(0, 2*math.pi), random.uniform(.08, 1.0)
    if ph > hairline(th) - .2: continue
    front = (1 + math.cos(th))/2
    k = 1.10 + .10*math.cos(ph)**2*(.55+.45*front)
    base = Vector(on_head(th, ph, k-.015))
    tip = base + Vector((random.uniform(.008,.028), random.uniform(-.032,-.008), random.uniform(.006,.022)))
    face.append(loft("tuft", [(tuple(base), .014, .011), (tuple(tip), .002, .002)], HAIR, 4))
for s in (1,-1):    # sideburns joining the hair to the beard
    face.append(loft("burn", [((s*.121,-.045,CZ+.052),.006,.015), ((s*.121,-.047,CZ+.000),.006,.013)], HAIR, 6))
head = join("head", face)

joints = [(hips,(0,0,.90)), (torso,(0,0,.98)), (neck,(0,0,1.38)), (head,(0,0,1.45))] + segments
bpy.context.view_layer.update()
for o, p in joints: set_origin(o, p)
for o in scene.collection.objects:
    for poly in o.data.polygons: poly.use_smooth = False
root = bpy.data.objects.new("Man", None); scene.collection.objects.link(root)
for o, _ in joints: o.parent = root
tris = sum(len(p.vertices)-2 for o,_ in joints for p in o.data.polygons)
print("TRIANGLES", tris, "PARTS", len(joints))
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(MODELS, "man.blend"))
bpy.ops.export_scene.gltf(filepath=os.path.join(MODELS, "man.glb"), export_format='GLB')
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

for name, ang in (("m_front",0), ("m_three_quarter",35), ("m_side",90), ("m_back",180)):
    shot(name, ang, (0,0,.93), 4.9, (600,1000))
shot("m_face", 18, (0,0,1.55), 1.35, (800,800))
