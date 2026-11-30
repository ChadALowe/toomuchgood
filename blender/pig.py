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

SKIN = mat("skin", "F0A6A6"); SNOUT = mat("snout", "E58A92"); INNER = mat("inner_ear", "D9707E")
DARK = mat("dark", "2A1519"); WHITE = mat("white", "F5F2EC"); IRIS = mat("iris", "4A2E22", .4)
HAIR = mat("hair", "5A3320", .75); JUMPER = mat("jumper", "2F8A4C", .95); RIB = mat("jumper_rib", "246C3B", .95)
JEANS = mat("black_jeans", "202024", .9); BELT = mat("belt", "0E0E10", .6)
BOOT = mat("boot", "3A2A22", .55); SOLE = mat("sole", "151210", .9); METAL = mat("metal", "B9A779", .35)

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

# ---------- torso and hips ----------
hips = join("hips", [
    loft("pelvis", [((0,0,.80),.125,.095), ((0,0,.87),.165,.115), ((0,0,.97),.140,.100)], JEANS, 12),
    loft("belt", [((0,0,.945),.147,.107), ((0,0,.975),.144,.104)], BELT, 12),
    loft("buckle", [((0,-.100,.960),.028,.020), ((0,-.113,.960),.028,.020)], METAL, 4),
])
torso = join("torso", [
    loft("jumper", [((0,0,.965),.155,.115), ((0,0,1.06),.137,.100), ((0,-.008,1.19),.165,.122),
                    ((0,0,1.29),.178,.108), ((0,0,1.345),.150,.088), ((0,0,1.38),.065,.062)], JUMPER, 12),
    loft("hem", [((0,0,.955),.160,.119), ((0,0,.998),.153,.113)], RIB, 12),
    loft("collar", [((0,0,1.365),.074,.070), ((0,0,1.395),.064,.060)], RIB, 12),
])
neck = loft("neck", [((0,0,1.36),.050,.048), ((0,0,1.47),.050,.048)], SKIN, 8)

# ---------- legs, boots, arms ----------
segments = []
for s, side in ((1, "L"), (-1, "R")):
    thigh = loft(f"thigh_{side}", [((s*.080,0,.90),.080,.085), ((s*.090,0,.70),.068,.072), ((s*.095,0,.49),.054,.058)], JEANS, 8)
    shin = loft(f"shin_{side}", [((s*.095,0,.51),.055,.059), ((s*.098,.006,.38),.055,.060), ((s*.100,0,.17),.041,.044)], JEANS, 8)
    boot = join(f"foot_{side}", [
        loft("shaft", [((s*.100,0,.06),.060,.065), ((s*.100,0,.155),.055,.060), ((s*.100,0,.245),.064,.068)], BOOT, 8),
        loft("cufft", [((s*.100,0,.230),.069,.073), ((s*.100,0,.255),.069,.073)], SOLE, 8),
        loft("toe", [((s*.100,.058,.072),.060,.050), ((s*.100,-.070,.070),.066,.050), ((s*.100,-.155,.052),.048,.028)], BOOT, 8),
        loft("sole", [((s*.100,.064,.017),.064,.018), ((s*.100,-.070,.017),.071,.018), ((s*.100,-.162,.019),.052,.018)], SOLE, 8),
    ])
    upper = join(f"upperarm_{side}", [
        loft("ua", [((s*.160,0,1.305),.052,.056), ((s*.215,0,1.255),.050,.052), ((s*.300,0,1.09),.040,.040)], JUMPER, 8),
        ball("shoulder", (s*.155,0,1.285), (.050,.056,.048), JUMPER, 2)])
    fore = join(f"forearm_{side}", [
        loft("fa", [((s*.296,0,1.10),.042,.042), ((s*.345,-.012,.95),.038,.038), ((s*.368,-.020,.875),.036,.036)], JUMPER, 8),
        loft("cuff", [((s*.364,-.019,.892),.041,.041), ((s*.376,-.023,.853),.037,.037)], RIB, 8),
    ])
    hand_parts = [loft("palm", [((s*.374,-.022,.862),.024,.026), ((s*.390,-.027,.815),.022,.042), ((s*.398,-.030,.785),.018,.038)], SKIN, 8)]
    for k, dy in enumerate((-.024, 0, .024)):
        hand_parts.append(loft("finger", [((s*.397,-.030+dy,.792),.013,.013), ((s*.408,-.032+dy*1.1,.737),.011,.011)], SKIN, 6))
    hand_parts.append(loft("thumb", [((s*.378,-.050,.830),.015,.015), ((s*.372,-.082,.788),.011,.011)], SKIN, 6))
    hand = join(f"hand_{side}", hand_parts)
    segments += [(thigh,(s*.080,0,.89)), (shin,(s*.095,0,.50)), (boot,(s*.100,0,.17)),
                 (upper,(s*.160,0,1.31)), (fore,(s*.298,0,1.095)), (hand,(s*.374,-.022,.86))]

# ---------- head and face ----------
CZ, RX, RY, RZ = 1.575, .163, .150, .168
def face_y(x, z):
    q = 1 - (x/RX)**2 - ((z-CZ)/RZ)**2
    return -RY * math.sqrt(max(q, 0))

face = [ball("skull", (0,0,CZ), (RX,RY,RZ), SKIN, 3)]
face.append(loft("snout", [((0,-.120,CZ-.040),.072,.054), ((0,-.200,CZ-.042),.064,.048)], SNOUT, 12))
face.append(loft("snout_tip", [((0,-.198,CZ-.042),.070,.053), ((0,-.214,CZ-.042),.065,.049)], SNOUT, 12))
for s in (1, -1):
    face.append(ball("nostril", (s*.025,-.215,CZ-.042), (.012,.005,.021), DARK, 2))
    x, z = s*.064, CZ+.022
    y = face_y(x, z)
    face.append(ball("eyewhite", (x,y-.001,z), (.029,.011,.025), WHITE, 2))
    face.append(ball("iris", (x-s*.003,y-.010,z-.002), (.016,.006,.017), IRIS, 2))
    face.append(ball("glint", (x-s*.009,y-.016,z+.006), (.005,.002,.005), WHITE, 1))
    face.append(loft("lash", [((x-s*.030,y-.009,z+.019),.004,.004), ((x,y-.015,z+.026),.006,.005), ((x+s*.036,y+.002,z+.022),.003,.003)], DARK, 5))
    face.append(ball("blush", (s*.100,face_y(s*.100,CZ-.050)-.001,CZ-.050), (.025,.006,.015), SNOUT, 2))
mz = CZ - .112
face.append(loft("mouth", [((-.040,face_y(-.040,mz+.008)-.003,mz+.008),.004,.004), ((0,face_y(0,mz)-.005,mz),.006,.006),
                           ((.040,face_y(.040,mz+.008)-.003,mz+.008),.004,.004)], DARK, 6))
head = join("head", face)

# ---------- pig ears (poke out through the hair) ----------
ears = []
for s, side in ((1, "L"), (-1, "R")):
    base = [(s*.070,-.035,CZ+.145), (s*.172,-.015,CZ+.085), (s*.130,.050,CZ+.125)]
    mid = [(s*.145,-.040,CZ+.220), (s*.215,-.025,CZ+.185), (s*.180,.025,CZ+.205)]
    tip = (s*.232,-.075,CZ+.205)
    v = base + mid + [tip]
    f = [(0,1,4,3), (1,2,5,4), (2,0,3,5), (3,4,6), (4,5,6), (5,3,6), (0,2,1)]
    outer = obj("ear_outer", v, f, SKIN)
    P = [Vector(p) for p in (base[0], base[1], mid[1], tip, mid[0])]
    c = sum(P, Vector()) / 5
    off = Vector((s*.002,-.009,.002))
    inner = obj("ear_inner", [c.lerp(p, .70) + off for p in P] + [c + off*1.3],
                [(i,(i+1)%5,5) for i in range(5)], INNER)
    e = join(f"ear_{side}", [outer, inner]); ears.append(e)
    segments.append((e,(s*.12,0,CZ+.11)))

# ---------- long hair with straight-across fringe ----------
N = 28                      # columns around the head (0 = front)
FRINGE_Z = CZ + .058        # one flat height = straight fringe
HX, HY, HZ = RX+.022, RY+.024, RZ+.024
def pt(th, x, y, z): return (math.sin(th)*x, -math.cos(th)*y, z)

def shell(name, cols, rows_for):
    grid = [rows_for(t) for t in cols]
    R = len(grid[0]); v = [p for col in grid for p in col]; f = []
    for i in range(len(cols)-1):
        for j in range(R-1):
            f.append((i*R+j, (i+1)*R+j, (i+1)*R+j+1, i*R+j+1))
    o = obj(name, v, f, HAIR)
    md = o.modifiers.new("s", 'SOLIDIFY'); md.thickness = .014; md.offset = 0
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_apply(modifier="s")
    return o

# crown: full circle from the top down to the fringe line
def crown_rows(th):
    top = math.acos((FRINGE_Z-CZ)/HZ)
    out = []
    for j in range(7):
        ph = .04 + (top-.04) * j/6
        out.append(pt(th, HX*math.sin(ph), HY*math.sin(ph), CZ + HZ*math.cos(ph)))
    return out
crown = shell("crown", [2*math.pi*i/N for i in range(N+1)], crown_rows)

# fringe: slightly proud of the forehead, level bottom edge
def fringe_rows(th):
    out = []
    for z, k in ((CZ+.125, 1.00), (CZ+.090, 1.035), (FRINGE_Z+.012, 1.05), (FRINGE_Z-.006, 1.03)):
        q = math.sqrt(max(1-((z-CZ)/HZ)**2, 0))
        out.append(pt(th, HX*q*k, HY*q*k, z))
    return out
fringe = shell("fringe", [math.radians(a) for a in range(-64, 65, 8)], fringe_rows)

# long sides and back: open at the face, falls to mid-back
def long_rows(th):
    back = (1 - math.cos(th)) / 2          # 0 front, 1 back
    jag = .018 if int(round(math.degrees(th)/12)) % 2 else 0
    q = math.sqrt(1-((FRINGE_Z-CZ)/HZ)**2)
    rows = [pt(th, HX*q, HY*q, FRINGE_Z+.004),
            pt(th, HX*1.01, HY*1.01, CZ),
            pt(th, HX*1.03, HY*1.02, CZ-.085)]
    for z, wx, wy, push in ((1.405, .180, .150, .030), (1.31, .175, .150, .075), (1.18-.05*back+jag, .165, .150, .080)):
        x, y, _ = pt(th, wx, wy, z)
        rows.append((x, y + push*(.4+.6*back), z))
    return rows
long = shell("long", [math.radians(a) for a in range(66, 295, 12)], long_rows)
hair_parts = [crown, fringe, long]
# face-framing locks in front of each shoulder
for s in (1, -1):
    hair_parts.append(loft("lock", [((s*.155,-.070,FRINGE_Z+.01),.026,.030), ((s*.170,-.090,CZ-.07),.024,.026),
        ((s*.154,-.138,1.40),.026,.020), ((s*.134,-.208,1.30),.022,.016), ((s*.124,-.248,1.21),.004,.004)], HAIR, 7))
hair = join("hair", hair_parts)

# ---------- chunky build ----------
def deform(o, fn):
    for v in o.data.vertices:
        v.co = Vector(fn(v.co.x, v.co.y, v.co.z))

def bump(z, mid, width):
    return math.exp(-((z-mid)/width)**2)

def fat_torso(x, y, z):
    belly = bump(z, 1.08, .13)
    ky = 1.62 + (.50*belly if y < 0 else 0)
    return (x*(1.48 + .24*belly), y*ky - (.016*belly if y < 0 else 0), z)
deform(torso, fat_torso)
# hips are rebuilt as one smooth curve: (height, half-width, front depth, back depth)
PROFILE = [(.725,.150,.100,.110), (.765,.270,.150,.180), (.815,.337,.185,.240), (.865,.352,.198,.262),
           (.910,.325,.198,.238), (.945,.278,.194,.205), (.975,.232,.188,.180)]
N_H = 16
hv, hf = [], []
for z, w_, front, back in PROFILE:
    for i in range(N_H):
        t = 2*math.pi*(i+.5)/N_H
        c, sn = math.cos(t), math.sin(t)
        hv.append((w_*c, (back if sn > 0 else front)*sn, z))
for r in range(len(PROFILE)-1):
    for i in range(N_H):
        hf.append((r*N_H+i, r*N_H+(i+1)%N_H, (r+1)*N_H+(i+1)%N_H, (r+1)*N_H+i))
hf.append(tuple(range(N_H))[::-1]); hf.append(tuple(range((len(PROFILE)-1)*N_H, len(PROFILE)*N_H)))
bpy.data.objects.remove(hips)
bum = [ball("bum", (sx*.112, .150, .845), (.180, .178, .155), JEANS, 3) for sx in (1, -1)]
body = join("hips_mesh", [obj("hips_shell", hv, hf, JEANS), *bum])
def apply_mod(o, kind, **kw):
    md = o.modifiers.new(kind, kind)
    for k, v in kw.items(): setattr(md, k, v)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_apply(modifier=md.name)
apply_mod(body, 'REMESH', mode='VOXEL', voxel_size=.012)      # fuse into one surface
apply_mod(body, 'SMOOTH', factor=.6, iterations=14)           # blend the creases
apply_mod(body, 'DECIMATE', ratio=700/(2*len(body.data.polygons)))  # back to low poly
hips = join("hips", [body,
    loft("belt", [((0,0,.952),.270,.200), ((0,0,.982),.236,.188)], BELT, 16),
    loft("buckle", [((0,-.190,.966),.032,.022), ((0,-.208,.966),.032,.022)], METAL, 4)])
deform(neck, lambda x,y,z: (x*1.65, y*1.55, z))

def thicken(o, line, k, shift):
    """Scale cross-sections about a limb's centre line (list of (z, x) points) and move it outwards."""
    side = 1 if sum(v.co.x for v in o.data.vertices) > 0 else -1
    def cx(z):
        pts = sorted(line)
        if z <= pts[0][0]: return pts[0][1]
        for (z0,x0),(z1,x1) in zip(pts, pts[1:]):
            if z <= z1: return x0 + (x1-x0)*(z-z0)/(z1-z0)
        return pts[-1][1]
    deform(o, lambda x,y,z: (side*(cx(z)+shift) + (x-side*cx(z))*k(z), y*k(z), z))

LEG = [(0,.100), (.49,.095), (.70,.090), (.90,.080)]
ARM = [(.74,.402), (.86,.373), (1.09,.300), (1.27,.215), (1.32,.160)]
LEG_OUT, ARM_OUT = .088, .122
moved = []
for o, p in segments:
    kind = o.name.split("_")[0]
    side = 1 if o.name.endswith("L") else -1
    out = 0
    if kind == "thigh":
        thicken(o, LEG, lambda z: 2.02 + .26*min(max((z-.49)/.24,0),1) - .62*min(max((z-.76)/.14,0),1), LEG_OUT); out = LEG_OUT
    elif kind == "shin":
        thicken(o, LEG, lambda z: 1.55 + .47*min(max((z-.20)/.28,0),1), LEG_OUT); out = LEG_OUT
    elif kind == "foot":
        deform(o, lambda x,y,z, s=side: (s*(.100+LEG_OUT) + (x-s*.100)*1.68, y*1.25, z)); out = LEG_OUT
    elif kind in ("upperarm", "forearm"):
        thicken(o, ARM, lambda z: 1.52 + .20*min(max((z-.95)/.30,0),1), ARM_OUT); out = ARM_OUT
    elif kind == "hand":
        thicken(o, ARM, lambda z: 1.25, ARM_OUT); out = ARM_OUT
    elif kind == "ear":
        deform(o, lambda x,y,z: (x*1.09, y, z))
    moved.append((o, (p[0] + side*out, p[1], p[2])))
segments = moved

# rounder face: wider jowls and a soft double chin
def jowls(x, y, z):
    return (x*(1.09 + .13*bump(z, CZ-.075, .065)), y, z)
chin = ball("chin", (0,-.012,CZ-.142), (.108,.084,.046), SKIN, 3)
head = join("head", [head, chin])
deform(head, jowls)

# hair widens with the head and drapes outside the bigger body
def drape(x, y, z):
    low = min(max((1.50-z)/.12, 0), 1)
    if y > 0:
        y += .050*low
    return (x*(1.12 + .10*low), y, z)
deform(hair, drape)

# ---------- flat shading, origins at joints (ready for rigging / ragdoll) ----------
joints = [(hips,(0,0,.90)), (torso,(0,0,.98)), (neck,(0,0,1.38)), (head,(0,0,1.45)), (hair,(0,0,CZ+.10))] + segments
bpy.context.view_layer.update()
for o, p in joints:
    set_origin(o, p)
for o in scene.collection.objects:
    for poly in o.data.polygons: poly.use_smooth = False

root = bpy.data.objects.new("PigWoman", None); scene.collection.objects.link(root)
for o, _ in joints:
    o.parent = root

dg = bpy.context.evaluated_depsgraph_get()
tris = sum(len(p.vertices)-2 for o,_ in joints for p in o.data.polygons)
print("TRIANGLES", tris, "PARTS", len(joints))
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(MODELS, "pig.blend"))
bpy.ops.export_scene.gltf(filepath=os.path.join(MODELS, "pig.glb"), export_format='GLB')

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

for name, ang in (("front",0), ("three_quarter",35), ("side",90), ("back_quarter",142), ("back",180)):
    shot(name, ang, (0,0,.93), 4.9, (600,1000))
shot("face", 12, (0,0,1.53), 1.7, (800,800))
