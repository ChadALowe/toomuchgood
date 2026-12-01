import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
MODELS = os.path.join(HERE, '..', 'models')
PREVIEWS = os.path.join(HERE, '..', 'previews')
import bpy, bmesh, math, random
from mathutils import Vector, Matrix
random.seed(4)
# Reuse the helpers from the pig script so every model shares the same style.
src = open(os.path.join(HERE, 'pig.py')).read()
helpers = src[src.index("def mat("):src.index("def set_origin")]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
exec(helpers.replace('SKIN = mat', '_SKIN = mat') if False else helpers[:helpers.index("SKIN = mat")] + helpers[helpers.index("def obj("):])

M = {k: mat(k, v, r) for k, v, r in [
 ("wood","B98251",.7), ("wood_d","7A5233",.75), ("black","17181C",.5), ("grey","6D727A",.6), ("lgrey","C7CBD1",.6),
 ("white","EFEDE6",.6), ("red","C8433C",.6), ("blue","3E6FB5",.55), ("sky","9ED3F0",.4), ("green","4E9A51",.8),
 ("leaf","3F7F3F",.85), ("terra","B9623F",.9), ("soil","3B2A1E",1), ("yellow","F2C230",.55), ("orange","E8802D",.6),
 ("steel","9AA3AD",.3), ("iron","2E3136",.45), ("fish","6F9FB4",.45), ("belly","D5E2E4",.5), ("floor","8A6A4B",.8),
 ("floor2","7F6143",.8), ("wall","C9D3D0",.95), ("trim","EDE9DF",.8), ("cork","A97F55",1), ("screen","2D5C8F",.25),
 ("screen2","1F3040",.25), ("glow","BFE4FF",.3), ("chairfab","394257",.95), ("pink","E58A92",.7), ("jelly","000000",.05),
 ("bark","5B402A",.92), ("bark2","7A5736",.88), ("leaf2","6DB35A",.85),
 ("brass","E0A82E",.25), ("marrow","4F8A3A",.6), ("marrow2","86B64A",.6), ("sausage","C65B4B",.4), ("fa","F26B8A",.8), ("fb","FFD84D",.8), ("fc","58C8FF",.8)]}

def box(c, s, m, rot=None, bevel=0.0):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=s, verts=bm.verts)
    if bevel: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=1, affect='EDGES')
    if rot: bmesh.ops.rotate(bm, matrix=Matrix.Rotation(rot[1], 3, rot[0]), verts=bm.verts)
    bmesh.ops.translate(bm, vec=c, verts=bm.verts)
    me = bpy.data.meshes.new("b"); bm.to_mesh(me); bm.free(); me.materials.append(M[m] if isinstance(m,str) else m)
    o = bpy.data.objects.new("b", me); scene.collection.objects.link(o); return o
def tube(pts, m, n=8):
    return loft("t", [(p, r, r) for p, r in pts], M[m], n)
def flat(c, rad, m, n=8):  # ellipsoid
    return ball("e", c, rad, M[m], 2)
def make(name, parts):
    o = join(name, parts)
    bpy.context.view_layer.update()
    o.data.transform(o.matrix_world); o.matrix_world = Matrix()
    for p in o.data.polygons: p.use_smooth = False
    return o

# ---- room: 10 x 9 m, centred on the origin ----
parts = []
for i in range(20):
    parts.append(box((-4.75+i*.5, 0, -.05), (.495, 9, .1), "floor" if i % 2 else "floor2"))
H = 3.2
for c, s in [((0,4.55,H/2),(10.2,.1,H)), ((-1.30,-4.55,H/2),(7.6,.1,H)), ((4.70,-4.55,H/2),(.8,.1,H)), ((3.40,-4.55,2.8),(1.8,.1,.8)), ((-5.05,0,H/2),(.1,9,H)), ((5.05,0,H/2),(.1,9,H))]:
    parts.append(box(c, s, "wall"))
for c, s in [((0,4.48,.07),(10,.05,.14)), ((-1.25,-4.48,.07),(7.5,.05,.14)), ((4.65,-4.48,.07),(.7,.05,.14)), ((-4.98,0,.07),(.05,9,.14)), ((4.98,0,.07),(.05,9,.14))]:
    parts.append(box(c, s, "trim"))
# two windows with sky on the back wall (+Y)
for x in (-2.2, 2.2):
    parts += [box((x,4.48,1.85),(1.7,.04,1.25),"trim"), box((x,4.455,1.85),(1.56,.03,1.11),"sky"),
              box((x,4.43,1.85),(.06,.03,1.15),"trim"), box((x,4.43,1.85),(1.6,.03,.06),"trim"), box((x,4.40,1.19),(1.85,.14,.06),"trim")]
# doorway frame
for dx in (2.46, 4.34):
    parts.append(box((dx,-4.55,1.2),(.10,.18,2.4),"wood_d"))
parts.append(box((3.4,-4.55,2.43),(1.98,.18,.10),"wood_d"))
parts.append(box((0,0,3.25),(10.2,9.1,.1),"trim"))
# ceiling light panels (glowing, so they read as lights from below)
lamp = mat("lamp", "FFF6DC", .5)
lamp_b = lamp.node_tree.nodes["Principled BSDF"]
lamp_b.inputs["Emission Color"].default_value = lamp_b.inputs["Base Color"].default_value
lamp_b.inputs["Emission Strength"].default_value = .85
for x in (-2.3, 2.3):
    parts.append(box((x,0,3.19),(1.4,.5,.04),lamp))
parts.append(box((0,0,-.12),(10.0,9.0,.03),"wood_d"))   # backing so the sky can't show between floorboards
room = make("room", parts)

# ---- desk: top 1.9 wide x .85 deep, front (sitter side) faces -Y ----
parts = [box((0,0,.745),(1.9,.85,.055),"wood",bevel=.012)]
for x in (-.88,.88):
    for y in (-.36,.36): parts.append(box((x,y,.36),(.075,.075,.72),"wood_d"))
parts += [box((0,.37,.52),(1.72,.03,.34),"wood_d"), box((.66,.0,.52),(.40,.70,.38),"wood"),
          box((.66,-.357,.60),(.34,.02,.14),"wood_d"), box((.66,-.357,.43),(.34,.02,.14),"wood_d")]
desk = make("desk", parts)

def monitor(name, scr, icons):
    parts = [box((0,.02,.012),(.26,.19,.024),"iron",bevel=.006), box((0,.06,.13),(.05,.035,.23),"iron"),
             box((0,.035,.31),(.66,.045,.40),"black",bevel=.012), box((0,.010,.31),(.61,.006,.35),scr)]
    for (x, z, w, h, m) in icons:
        parts.append(box((x,.005,z),(w,.004,h),m))
    return make(name, parts)
monitor_a = monitor("monitor_a", "screen", [(-.02,.33,.46,.24,"white"), (-.02,.435,.46,.035,"lgrey")] +
    [(-.09+random.uniform(-.03,.03), .39-i*.034, random.uniform(.2,.28), .010, "grey") for i in range(6)])
monitor_b = monitor("monitor_b", "screen2", [(-.15+i*.075, .22+h/2, .045, h, m) for i,(h,m) in enumerate(
    [(.08,"glow"),(.14,"yellow"),(.11,"green"),(.21,"orange"),(.17,"glow")])] + [(0,.45,.40,.016,"lgrey")])

parts = [box((0,0,.012),(.46,.16,.022),"lgrey",bevel=.006)]
for r in range(4):
    for c in range(12):
        parts.append(box((-.198+c*.036,-.052+r*.034,.029),(.029,.027,.012),"white"))
keyboard = make("keyboard", parts)
mouse = make("mouse", [flat((0,0,.022),(.035,.055,.024),"iron")])

phone = make("phone", [box((0,0,0),(.082,.016,.165),"pink",bevel=.006), box((0,-.009,0),(.070,.003,.148),"glow"),
                       box((0,.010,.052),(.030,.004,.030),"black")])

# ---- office chair: seat top at z=.47, back on +Y ----
parts = [box((0,0,.43),(.62,.56,.085),"chairfab",bevel=.025), tube([((0,0,.08),.035),((0,0,.40),.035)],"iron"),
         box((0,.37,.62),(.06,.05,.40),"iron"), box((0,.30,.43),(.07,.18,.04),"iron"), box((0,.40,.98),(.54,.09,.56),"chairfab",bevel=.035)]
for k in range(5):
    a = k*math.tau/5
    end = (math.cos(a)*.33, math.sin(a)*.33, .07)
    parts += [tube([((0,0,.12),.03),(end,.022)],"iron",6), ball("w",(end[0],end[1],.04),(.04,.04,.04),M["black"],1)]
chair = make("chair", parts)

# ---- throwables (centred on their own middle) ----
mug = make("mug", [tube([((0,0,-.065),.052),((0,0,.065),.056)],"red",10), tube([((0,0,.066),.045),((0,0,.069),.045)],"soil",10),
    tube([((.05,0,.035),.012),((.095,0,.025),.012)],"red",6), tube([((.095,0,.03),.012),((.095,0,-.025),.012)],"red",6),
    tube([((.095,0,-.025),.012),((.048,0,-.035),.012)],"red",6)])
stapler = make("stapler", [box((0,0,-.025),(.19,.055,.028),"iron",bevel=.006), box((.008,0,.022),(.18,.050,.036),"blue",bevel=.012),
    box((-.07,0,-.002),(.025,.04,.03),"steel")])
chicken = make("chicken", [flat((0,.01,0),(.075,.12,.072),"yellow"), tube([((0,-.07,.02),.036),((0,-.12,.12),.027)],"yellow"),
    flat((0,-.13,.14),(.045,.05,.045),"yellow"), loft("beak",[((0,-.17,.138),.022,.014),((0,-.215,.128),.003,.003)],M["orange"],6),
    flat((0,-.12,.19),(.012,.03,.02),"red"), flat((0,-.165,.10),(.012,.012,.026),"red"),
    flat((.032,-.158,.155),(.008,.008,.008),"black"), flat((-.032,-.158,.155),(.008,.008,.008),"black"),
    tube([((.035,.02,-.05),.011),((.035,.03,-.13),.009)],"orange",6), tube([((-.035,.02,-.05),.011),((-.035,.03,-.13),.009)],"orange",6),
    loft("tail",[((0,.10,.01),.04,.03),((0,.17,.07),.004,.004)],M["yellow"],6)])
parts = [tube([((0,0,-.14),.085),((0,0,.02),.12)],"terra",10), tube([((0,0,.00),.132),((0,0,.045),.132)],"terra",10),
         tube([((0,0,.046),.11),((0,0,.052),.11)],"soil",10)]
for k in range(11):
    a = k*2.4; r = .05+.012*(k%4)
    tip = Vector((math.cos(a)*r*2.4, math.sin(a)*r*2.4, .16+.035*(k%5)))
    base = Vector((0,0,.04)); mid = base.lerp(tip,.62)+Vector((0,0,.03))
    parts.append(loft("leaf",[(base,.008,.008),(mid,.045,.012),(tip,.003,.003)],M["leaf" if k%2 else "green"],6))
plant = make("plant", parts)
tkb = keyboard.copy(); tkb.data = keyboard.data.copy(); scene.collection.objects.link(tkb); tkb.name = "throw_keyboard"
tkb.data.transform(Matrix.Translation((0,0,-.02)))
keycap = make("keycap", [box((0,0,0),(.029,.027,.016),"white")])
shard = make("shard", [loft("s",[((0,0,-.03),.028,.006),((0,0,.035),.003,.003)],M["red"],3)])

# ---- melee weapons: grip at the origin, pointing up +Z ----
pan = make("pan", [tube([((0,0,-.13),.024),((0,0,.20),.020)],"black"), box((0,0,.22),(.045,.03,.07),"iron"),
    loft("dish",[((0,-.035,.43),.185,.185),((0,.030,.43),.215,.215)],M["iron"],14),
    loft("inner",[((0,.031,.43),.185,.185),((0,.034,.43),.185,.185)],M["grey"],14)])
bat = make("bat", [tube([((0,0,-.15),.036),((0,0,-.12),.026),((0,0,.12),.024)],"black"),
    tube([((0,0,.10),.032),((0,0,.30),.062),((0,0,.72),.082),((0,0,.78),.06)],"blue",10),
    tube([((0,0,.52),.084),((0,0,.60),.087)],"yellow",10)])
fish = make("fish", [loft("tail",[((0,0,-.02),.13,.015),((0,0,-.12),.015,.012),((0,0,.12),.04,.028)],M["fish"],8),
    loft("body",[((0,0,.08),.04,.028),((0,0,.30),.12,.065),((0,0,.55),.16,.085),((0,0,.78),.12,.07),((0,0,.92),.045,.035)],M["fish"],10),
    flat((0,0,.56),(.125,.092,.27),"belly"), loft("fin",[((.13,0,.45),.01,.10),((.24,0,.36),.003,.003)],M["blue"],6),
    flat((.055,-.068,.78),(.035,.015,.035),"white"), flat((.055,-.081,.78),(.017,.008,.017),"black"),
    flat((.055,.068,.78),(.035,.015,.035),"white"), flat((.055,.081,.78),(.017,.008,.017),"black")])
hammer = make("hammer", [tube([((0,0,-.15),.030),((0,0,.50),.030)],"yellow"),
    tube([((-.26,0,.60),.13),((-.20,0,.60),.15),((.20,0,.60),.15),((.26,0,.60),.13)],"red",12),
    tube([((-.30,0,.60),.09),((-.255,0,.60),.14)],"yellow",12), tube([((.255,0,.60),.14),((.30,0,.60),.09)],"yellow",12)])

# jelly stick grip: the bendy black part is built in src/jelly.js as one skinned tube that starts at the yellow collar.
make("jelly", [tube([((0,0,-.15),.036),((0,0,-.13),.030),((0,0,.09),.028),((0,0,.10),.034)],"black",10),
    tube([((0,0,.075),.044),((0,0,.115),.044)],"yellow",10), tube([((0,0,-.15),.040),((0,0,-.12),.040)],"yellow",10)])

# ---- the gorilla's tree: it grows through the ceiling, with a branch to sit on, a foot rest and a fungus shelf for the laptop ----
# origin at the middle of the trunk's base; the seat branch reaches out along +X
parts = [tube([((0,0,0),.50),((0,0,.12),.40),((.02,0,.6),.31),((0,0,1.4),.285),((-.02,0,2.3),.27),((0,0,3.3),.26)],"bark",9)]
for z, r in ((.45,.33),(.95,.30),(1.55,.285),(2.05,.275),(2.6,.265)):
    parts.append(tube([((0,0,z),r+.012),((0,0,z+.07),r+.012)],"bark2",9))
for k in range(5):  # roots
    a = k*math.tau/5 + .3
    parts.append(tube([((math.cos(a)*.30,math.sin(a)*.30,.28),.11),((math.cos(a)*.58,math.sin(a)*.58,.05),.06),((math.cos(a)*.82,math.sin(a)*.82,.0),.03)],"bark",6))
parts += [tube([((.15,0,.80),.17),((.6,0,.84),.15),((1.1,0,.87),.13),((1.55,0,.93),.095),((1.64,0,.94),.06)],"bark",9),   # the branch he sits on
          tube([((.15,0,.56),.11),((.45,0,.57),.09),((.85,0,.60),.07)],"bark",7),                                     # foot rest
          flat((.6,0,1.25),(.42,.32,.055),"bark2")]                                                                  # fungus shelf: the desk
for pts in ([((.15,0,1.8),.13),((.7,0,2.2),.10),((1.3,0,2.55),.07)], [((-.15,0,2.0),.13),((-.7,0,2.45),.10),((-1.2,0,2.85),.07)],
            [((0,.15,2.2),.11),((0,.7,2.6),.08),((0,1.1,2.9),.06)], [((0,-.15,2.0),.11),((0,-.7,2.5),.08),((0,-1.1,2.8),.06)]):
    parts.append(tube(pts,"bark",7))
for k, (c, r) in enumerate((((1.3,0,2.65),.55),((-1.2,0,2.95),.55),((0,1.1,3.0),.5),((0,-1.1,2.9),.5),((0,0,3.05),.7),((.55,.5,2.75),.45),((-.5,-.5,2.8),.45),
                            ((1.6,.05,1.12),.2),((1.5,-.12,1.18),.15),((.0,.25,1.9),.2))):
    parts.append(ball("lf", c, (r,r*.9,r*.8), M[("leaf","green","leaf2")[k%3]], 1))
make("tree", parts)
# a laptop with a banana on the lid: base centred on the origin, the screen faces -Y towards whoever is typing
a = math.radians(15)
lid_c = Vector((0,.115,.02)) + Vector((0,math.sin(a),math.cos(a)))*.115
make("laptop", [box((0,0,.01),(.34,.24,.02),"lgrey",bevel=.004), box((0,-.01,.022),(.30,.14,.004),"iron"), box((0,-.085,.023),(.10,.04,.004),"grey"),
    box(lid_c,(.34,.012,.23),"lgrey",rot=('X',-a),bevel=.004),
    box(lid_c + Vector((0,-math.cos(a),math.sin(a)))*.0068,(.31,.004,.205),"screen",rot=('X',-a)),
    box(lid_c + Vector((0,math.cos(a),-math.sin(a)))*.0068,(.05,.004,.03),"yellow",rot=('X',-a))])

# ---- novelty weapons: grip at the origin, pointing up +Z unless said otherwise ----
# rubber band slingshot: forked handle, the bands are drawn by the game so they can stretch
make("slingshot", [tube([((0,0,-.13),.026),((0,0,-.10),.022),((0,0,.06),.020),((0,0,.10),.026)],"wood_d",8),
    tube([((0,0,.09),.026),((-.055,0,.15),.020),((-.075,0,.20),.017)],"wood_d",7), tube([((0,0,.09),.026),((.055,0,.15),.020),((.075,0,.20),.017)],"wood_d",7),
    box((-.075,0,.205),(.03,.03,.03),"red"), box((.075,0,.205),(.03,.03,.03),"red"),
    tube([((0,0,-.13),.03),((0,0,-.10),.03)],"yellow",8)])
# trombone: mouthpiece towards -Z, bell flaring towards +Z. Held in the middle, by the slide.
tb = [tube([((0,-.04,-.30),.026),((0,-.04,-.26),.014)],"brass",8), tube([((0,-.04,-.26),.011),((0,-.04,.02),.012)],"brass",8),
      tube([((0,-.04,.02),.012),((0,-.04,.62),.012)],"steel",6), tube([((0,.04,.02),.012),((0,.04,.62),.012)],"steel",6),
      tube([((0,-.04,.62),.013),((0,-.012,.675),.013),((0,.012,.675),.013),((0,.04,.62),.013)],"brass",6),
      tube([((0,.04,.02),.012),((0,.07,-.03),.013),((0,.10,-.01),.013),((0,.10,.15),.014)],"brass",6),
      tube([((0,.10,.15),.014),((0,.10,.4),.022),((0,.10,.55),.06),((0,.10,.64),.13)],"brass",12),
      tube([((0,-.04,.20),.014),((0,.04,.20),.014)],"brass",6)]
make("trombone", tb)
# the tickler: a feather duster
fe = [tube([((0,0,-.16),.017),((0,0,.02),.013),((0,0,.34),.010)],"wood_d",7), tube([((0,0,.30),.022),((0,0,.38),.016)],"red",8)]
for k in range(16):
    a = k*math.tau/16 + (k%2)*.2; lean = .55 + .3*(k%3)/2
    base = Vector((0,0,.38)); tip = base + Vector((math.cos(a)*math.sin(lean), math.sin(a)*math.sin(lean), math.cos(lean)))*(.33 + .06*(k%4))
    mid = base.lerp(tip,.55) + Vector((math.cos(a)*.03, math.sin(a)*.03, 0))
    fe.append(loft("feather",[(base,.008,.006),(mid,.05,.012),(tip,.004,.004)],M[("fa","fb","fc","white")[k%4]],5))
make("tickler", fe)
# massive marrow: a big stripy marrow with a stalk for a handle
mz = [tube([((0,0,-.16),.022),((0,0,-.10),.03),((0,0,-.04),.045)],"bark2",7),
      loft("body",[((0,0,-.05),.05,.05),((0,0,.12),.105,.105),((0,0,.42),.145,.145),((0,0,.70),.13,.13),((0,0,.86),.075,.075),((0,0,.92),.02,.02)],M["marrow"],10)]
for k in range(5):
    a = k*math.tau/5
    mz.append(loft("stripe",[((math.cos(a)*.11,math.sin(a)*.11,.14),.012,.012),((math.cos(a)*.15,math.sin(a)*.15,.42),.012,.012),((math.cos(a)*.135,math.sin(a)*.135,.70),.010,.010)],M["marrow2"],4))
make("marrow", mz)
# the string of sausages: the game builds the links, this is the handle
make("sausage", [tube([((0,0,-.15),.036),((0,0,-.13),.030),((0,0,.09),.028),((0,0,.10),.034)],"black",10),
    tube([((0,0,.075),.044),((0,0,.115),.044)],"red",10), tube([((0,0,-.15),.040),((0,0,-.12),.040)],"red",10)])
# a pillow, lying flat
make("pillow", [flat((0,0,0),(.21,.15,.06),"white"), box((0,0,.052),(.30,.015,.012),"sky"), box((0,0,.052),(.015,.20,.012),"sky")])
# whoopee cushion: a flat pink balloon with a little nozzle
make("whoopee", [flat((0,0,0),(.13,.12,.028),"pink"), tube([((.12,0,0),.016),((.18,0,0),.011)],"pink",6)])

# ---- furnishings ----
parts = [box((.5,0,1.55),(5.2,.07,1.55),"wood_d",bevel=.02), box((.5,-.04,1.55),(5.05,.03,1.40),"cork")]
for x in (-1.5,-.5,.5,1.5,2.5):
    for dx in (-.07,.07):
        parts.append(tube([((x+dx,-.05,1.28),.014),((x+dx,-.15,1.30),.014)],"steel",6))
rack = make("rack", parts)
def make_rack(name, xs, width):
    ps = [box((0,0,1.55),(width,.07,1.55),"wood_d",bevel=.02), box((0,-.04,1.55),(width-.15,.03,1.40),"cork")]
    for x in xs:
        for dx in (-.07,.07):
            ps.append(tube([((x+dx,-.05,1.28),.014),((x+dx,-.15,1.30),.014)],"steel",6))
    return make(name, ps)
rack2 = make_rack("rack2", (-1.6,-.8,0,.8,1.6), 4.4)
parts = [box((0,0,.72),(1.7,.65,.06),"wood",bevel=.012), box((0,0,.28),(1.55,.55,.03),"wood_d")]
for x in (-.78,.78):
    for y in (-.26,.26): parts.append(box((x,y,.35),(.06,.06,.70),"wood_d"))
table = make("table", parts)
parts = [box((0,0,.62),(.62,.62,1.24),"grey",bevel=.015)]
for z in (.24,.62,1.0):
    parts += [box((0,-.315,z),(.54,.02,.32),"lgrey"), box((0,-.335,z+.07),(.2,.025,.035),"iron")]
cabinet = make("cabinet", parts)
parts = [box((0,0,.35),(.85,.8,.35),"red",bevel=.07), box((0,.33,.74),(.85,.2,.55),"red",bevel=.07)]
for x in (-.42,.42): parts.append(box((x,-.03,.58),(.17,.72,.24),"red",bevel=.05))
for x in (-.34,.34):
    for y in (-.3,.3): parts.append(box((x,y,.09),(.08,.08,.18),"wood_d"))
sofa = make("armchair", parts)
cooler = make("cooler", [box((0,0,.48),(.38,.36,.96),"white",bevel=.03), tube([((0,0,.96),.07),((0,0,1.02),.15),((0,0,1.40),.15),((0,0,1.45),.10)],"sky",12),
    box((-.06,-.19,.78),(.04,.04,.05),"blue"), box((.06,-.19,.78),(.04,.04,.05),"red")])
clock = make("clock", [loft("c",[((0,0,0),.28,.28),((0,-.05,0),.28,.28)],M["iron"],16), loft("f",[((0,-.052,0),.24,.24),((0,-.056,0),.24,.24)],M["white"],16),
    box((0,-.062,.07),(.025,.008,.16),"black"), box((.055,-.062,0),(.12,.008,.025),"black")])

banana = make("banana", [loft("ban",[((-.10,0,.025),.012,.012),((-.055,0,.002),.027,.027),((0,0,-.008),.030,.030),((.055,0,.002),.027,.027),((.10,0,.030),.008,.008)],M["yellow"],7),
    tube([((-.10,0,.025),.008),((-.122,0,.045),.006)],"wood_d",5)])


# ---------------- THE LAB: a second room behind the doorway ----------------
for k, v, r in [("lfloor","2E2A45",.6), ("lfloor2","3D3860",.6), ("lwall","4A3F75",.9), ("neon_g","5CFFB0",.3), ("neon_p","FF5CC8",.3),
                ("neon_b","58C8FF",.3), ("purple","7B4FD6",.5), ("ice","BDEBFF",.15), ("gold","F4C542",.25), ("cream","FFF3D6",.8), ("crust","C98B45",.9), ("lime","8BD43A",.5)]:
    M[k] = mat(k, v, r)
for k in ("neon_g","neon_p","neon_b"):
    b_ = M[k].node_tree.nodes["Principled BSDF"]
    b_.inputs["Emission Color"].default_value = b_.inputs["Base Color"].default_value
    b_.inputs["Emission Strength"].default_value = 1.0
parts = []
for i in range(10):
    for j in range(7):
        parts.append(box((-4.5+i, -5.05-j, -.05), (1.0, 1.0, .1), "lfloor" if (i+j) % 2 else "lfloor2"))
for c, sz in [((0,-11.6,1.6),(10.2,.1,3.2)), ((-5.05,-8.05,1.6),(.1,7.1,3.2)), ((5.05,-8.05,1.6),(.1,7.1,3.2)),
              ((-1.30,-4.63,1.6),(7.6,.06,3.2)), ((4.70,-4.63,1.6),(.8,.06,3.2)), ((3.40,-4.63,2.84),(1.8,.06,.72))]:
    parts.append(box(c, sz, "lwall"))
parts.append(box((0,-8.1,3.25),(10.2,7.1,.1),"lwall"))
for z, m in ((.10,"neon_p"), (2.75,"neon_g")):
    parts += [box((0,-11.53,z),(10,.03,.05),m), box((-4.98,-8.1,z),(.03,6.9,.05),m), box((4.98,-8.1,z),(.03,6.9,.05),m)]
for x in (-2.5, 2.5):
    parts.append(box((x,-8.1,3.19),(.18,4.6,.04),"neon_b"))
lab = make("lab", parts)

pedestal = make("pedestal", [box((0,0,.04),(.62,.62,.08),"iron",bevel=.02), box((0,0,.45),(.40,.40,.76),"lgrey",bevel=.02),
    box((0,0,.86),(.56,.56,.07),"iron",bevel=.015), box((0,-.205,.62),(.30,.012,.05),"neon_g")])

# gadgets: grip at the origin, barrel pointing along +Y
def gun(name, body_m, extra):
    return make(name, [box((0,-.02,-.05),(.055,.07,.15),"iron",rot=('X',.25),bevel=.012), box((0,.07,.045),(.10,.30,.11),body_m,bevel=.03)] + extra)
shrink_ray = gun("shrink_ray", "purple", [tube([((0,.20,.045),.035),((0,.33,.045),.022)],"steel",10)] +
    [loft("r",[((0,y,.045),r,r),((0,y+.018,.045),r,r)],M["neon_p"],12) for y,r in ((.24,.070),(.29,.055),(.335,.040))] +
    [flat((0,.05,.125),(.045,.06,.04),"neon_p")])
freeze_ray = gun("freeze_ray", "white", [tube([((0,.20,.045),.05),((0,.34,.045),.07)],"ice",8), tube([((0,.0,.13),.045),((0,.15,.13),.045)],"neon_b",10)] +
    [loft("ic",[((x,.34,.045+z),.020,.020),((x*1.5,.43,.045+z*1.5),.002,.002)],M["ice"],5) for x,z in ((.045,0),(-.045,0),(0,.045),(0,-.045))])
grav_gun = gun("grav_gun", "orange", [flat((0,.14,.045),(.085,.085,.085),"iron"), flat((0,.27,.045),(.04,.04,.04),"neon_g")] +
    [tube([((x*.07,.18,.045+z*.07),.016),((x*.12,.27,.045+z*.12),.014),((x*.05,.37,.045+z*.05),.008)],"steel",6) for x,z in ((0,1),(.87,-.5),(-.87,-.5))])
balloon_gun = gun("balloon_gun", "red", [tube([((0,.20,.045),.045),((0,.30,.045),.085)],"yellow",12), flat((0,.31,.045),(.06,.05,.06),"blue"),
    flat((0,.03,.15),(.05,.05,.065),"lime")])
leaf_blower = make("leaf_blower", [box((0,-.02,.07),(.05,.17,.035),"black"), box((0,-.08,.03),(.04,.03,.09),"black"), box((0,.05,.03),(.04,.03,.09),"black"),
    flat((0,0,-.07),(.11,.15,.10),"green"), flat((.10,0,-.07),(.025,.07,.07),"iron"),
    tube([((0,.10,-.08),.062),((0,.34,-.09),.042),((0,.62,-.10),.05)],"iron",10), tube([((0,.60,-.10),.055),((0,.65,-.10),.055)],"orange",10)])
# spring boxing glove, held like the other melee weapons (pointing up)
parts = [tube([((0,0,-.14),.035),((0,0,.10),.030)],"black")]
for k in range(34):
    a0, a1 = k*1.05, (k+1)*1.05
    parts.append(tube([((math.cos(a0)*.05, math.sin(a0)*.05, .10+k*.011),.012),((math.cos(a1)*.05, math.sin(a1)*.05, .10+(k+1)*.011),.012)],"steel",5))
parts += [tube([((0,0,.47),.075),((0,0,.54),.08)],"white",10), flat((0,0,.66),(.17,.14,.16),"red"), flat((.15,0,.61),(.065,.07,.09),"red")]
glove = make("glove", parts)

# special throwables, centred on their own middle
parts = [flat((0,0,-.012),(.038,.038,.022),"yellow")]
for k in range(4):
    a = k*math.pi/2 + .4
    c, sn = math.cos(a), math.sin(a)
    parts.append(loft("skin",[((0,0,0),.030,.012),((c*.09,sn*.09,-.012),.034,.007),((c*.17,sn*.17,-.02),.006,.003)],M["yellow"],6))
parts.append(tube([((0,0,0),.012),((0,0,.045),.008)],"wood_d",5))
peel = make("peel", parts)
parts = [flat((0,0,0),(.095,.095,.095),"iron"), tube([((0,0,.085),.03),((0,0,.13),.03)],"steel",8)]
for k in range(60):
    z = 1 - 2*(k+.5)/60; r = math.sqrt(1-z*z); a = k*2.39996
    parts.append(box((math.cos(a)*r*.094, math.sin(a)*r*.094, z*.094),(.03,.03,.03),["neon_p","neon_b","neon_g","glow","yellow"][k%5]))
disco_bomb = make("disco_bomb", parts)
parts = [tube([((0,0,-.11),.085),((0,0,.07),.085)],"yellow",10), tube([((0,0,.07),.06),((0,0,.095),.06)],"wood",10),
         tube([((0,0,.093),.072),((0,0,.12),.072)],"iron",10), box((0,-.086,-.015),(.10,.004,.08),"white")]
for k in range(3):
    parts += [flat((-.03+k*.03,-.093,-.03+k*.025),(.016,.006,.012),"black")]
bee_jar = make("bee_jar", parts)
parts = [tube([((0,0,-.045),.11),((0,0,.0),.14)],"crust",14), tube([((0,0,.0),.13),((0,0,.03),.125)],"cream",14), flat((0,0,.04),(.095,.095,.055),"cream"),
         flat((0,0,.10),(.03,.03,.028),"red")]
pie = make("pie", parts)
parts = []
for k, dx in enumerate((-.045,0,.045)):
    parts.append(loft("ban",[((dx*.2,0,.075),.016,.016),((dx,-.02,.02),.030,.030),((dx*1.5,-.015,-.045),.028,.028),((dx*1.9,.025,-.09),.009,.009)],M["yellow"],7))
parts.append(tube([((0,0,.065),.02),((0,0,.11),.013)],"wood_d",6))
bananas = make("bananas", parts)

button_base = make("button_base", [box((0,0,.45),(.5,.5,.9),"yellow",bevel=.03), box((0,0,.92),(.58,.58,.05),"black",bevel=.015)] +
    [box((-.18+k*.12,-.253,.45),(.05,.008,.55),"black",rot=None) for k in range(4)])
button_cap = make("button_cap", [tube([((0,0,0),.17),((0,0,.06),.17)],"iron",16), tube([((0,0,.05),.13),((0,0,.11),.12)],"red",16), flat((0,0,.11),(.12,.12,.045),"red")])
balloons = []
for k, m in enumerate(("red","blue","yellow","lime","neon_p")):
    balloons.append(make(f"balloon_{k}", [flat((0,0,.0),(.15,.15,.19),m), loft("knot",[((0,0,-.18),.012,.012),((0,0,-.215),.03,.03)],M[m],6)]))
gold = chicken.copy(); gold.data = chicken.data.copy(); scene.collection.objects.link(gold); gold.name = "gold_chicken"
gold.data.materials.clear(); gold.data.materials.append(M["gold"])
for p_ in gold.data.polygons: p_.material_index = 0

# the man's shoes: brown leather with pale soles, toe towards -Y, centred on their middle
leather = mat("leather", "7B3F1D", .45); lining = mat("lining", "241209", .9); crepe = mat("crepe", "E3CFA6", .9); lace = mat("lace", "1B100A", .8)
for side, sx in (("shoe_l", 1), ("shoe_r", -1)):
    parts = [loft("sole", [((0,.128,-.045),.052,.015), ((0,0,-.045),.062,.015), ((sx*.006,-.135,-.043),.048,.015)], crepe, 10),
             loft("upper", [((0,.115,-.010),.049,.036), ((0,.040,-.008),.057,.038), ((0,-.040,-.015),.058,.030), ((sx*.006,-.125,-.022),.042,.019)], leather, 10),
             loft("heelup", [((0,.075,-.01),.050,.052), ((0,.075,.040),.047,.050)], leather, 10),
             loft("hole", [((0,.072,.036),.036,.039), ((0,.072,.043),.036,.039)], lining, 10),
             loft("tongue", [((0,.030,.030),.030,.008), ((0,-.025,.012),.026,.006)], leather, 6)]
    for k in range(3):
        parts.append(box((0, .012-k*.022, .032-k*.009), (.056,.006,.006), lace))
    make(side, parts)

# ---- the second batch of weapons ----
for k, v, r in [("ball","3B2A8C",.2), ("rubber","B3261E",.6), ("brolly","1F8A8A",.55), ("brolly2","F2C230",.55), ("chrome","D7DDE4",.2)]:
    M[k] = mat(k, v, r)
# bowling ball, centred
make("bowling_ball", [flat((0,0,0),(.17,.17,.17),"ball")] +
    [flat((x, -.155, z),(.026,.018,.026),"black") for x, z in ((-.035,.055),(.035,.055),(0,.0))] +
    [box((0,0,0),(.346,.022,.022),"neon_p")])
# boomerang: grip at the origin, two flat arms
make("boomerang", [loft("arm1",[((0,0,-.04),.045,.016),((0,0,.20),.052,.018),((0,0,.34),.050,.018)],M["orange"],8),
    loft("arm2",[((0,0,.33),.052,.018),((.18,0,.40),.046,.016),((.36,0,.40),.022,.012)],M["orange"],8),
    flat((.015,0,.34),(.065,.020,.065),"orange"), box((0,0,.06),(.10,.040,.035),"blue"), box((.26,0,.40),(.035,.038,.095),"blue"),
    box((0,0,.20),(.108,.040,.022),"white")])
def plunger_parts(cup_z, up):
    z = lambda d: cup_z + d*up
    return [loft("cup",[((0,0,z(-.07)),.125,.125),((0,0,z(-.045)),.12,.12),((0,0,z(.02)),.085,.085),((0,0,z(.05)),.038,.038)],M["rubber"],12),
            loft("lip",[((0,0,z(-.082)),.135,.135),((0,0,z(-.062)),.135,.135)],M["rubber"],12)]
# plunger held by its handle, cup on top (open end upwards)
make("plunger", [tube([((0,0,-.14),.022),((0,0,.34),.022)],"wood",8)] + plunger_parts(.38, -1))
# the same plunger once stuck on a face: cup at the origin, handle pointing away
make("plunger_stuck", plunger_parts(0, 1) + [tube([((0,0,.03),.022),((0,0,.50),.022)],"wood",8)])
# fire extinguisher, centred
make("extinguisher", [tube([((0,0,-.22),.095),((0,0,-.20),.11),((0,0,.12),.11),((0,0,.17),.07),((0,0,.19),.035)],"red",12),
    box((0,0,.215),(.07,.06,.055),"black"), box((0,-.035,.265),(.035,.13,.018),"black"), box((0,-.03,.235),(.03,.10,.014),"iron"),
    tube([((.03,0,.22),.016),((.14,0,.17),.016),((.16,0,.03),.016),((.13,-.05,-.05),.018)],"black",6),
    tube([((.13,-.05,-.05),.022),((.10,-.14,-.07),.036)],"iron",8), box((0,-.108,-.03),(.12,.012,.13),"white"), box((0,-.116,-.02),(.08,.006,.022),"rubber")])
# furled umbrella, held by its hooked handle, point upwards
make("umbrella", [tube([((.07,0,-.12),.018),((.065,0,-.17),.018),((.035,0,-.19),.018),((0,0,-.17),.018),((0,0,-.10),.018),((0,0,.20),.012)],"wood_d",7),
    loft("furl",[((0,0,.17),.030,.030),((0,0,.30),.072,.072),((0,0,.62),.050,.050),((0,0,.80),.012,.012)],M["brolly"],10),
    tube([((0,0,.43),.067),((0,0,.47),.065)],"brolly2",10), tube([((0,0,.78),.011),((0,0,.88),.004)],"chrome",6)])
# open canopy, centred on the shaft, dome facing +Z
parts = []
for k in range(10):
    a0, a1 = k*math.tau/10, (k+1)*math.tau/10
    rings = [(0,.17),(.30,.13),(.52,.05),(.62,-.05)]
    for (r0,z0),(r1,z1) in zip(rings, rings[1:]):
        bm = bmesh.new()
        vs = [bm.verts.new((r*math.cos(a), r*math.sin(a), z)) for r, z, a in ((max(r0,.001),z0,a0),(r1,z1,a0),(r1,z1,a1),(max(r0,.001),z0,a1))]
        bm.faces.new(vs); me = bpy.data.meshes.new("c"); bm.to_mesh(me); bm.free(); me.materials.append(M["brolly" if k%2 else "brolly2"])
        o = bpy.data.objects.new("c", me); scene.collection.objects.link(o); parts.append(o)
    parts.append(tube([((.62*math.cos(a0), .62*math.sin(a0), -.05),.007),((.65*math.cos(a0), .65*math.sin(a0), -.07),.007)],"chrome",5))
parts += [tube([((0,0,-.55),.014),((0,0,.20),.012)],"wood_d",6), tube([((0,0,.17),.012),((0,0,.25),.004)],"chrome",6)]
make("umbrella_open", parts)
# horseshoe magnet: grip at the origin, poles upwards
arc = [((math.cos(a)*.13, 0, .14 + math.sin(a)*.13), .05) for a in [math.pi + i*math.pi/8 for i in range(9)]]
make("magnet", [tube(arc,"rubber",10), tube([((-.13,0,.14),.05),((-.13,0,.31),.05)],"rubber",10), tube([((.13,0,.14),.05),((.13,0,.31),.05)],"rubber",10),
    tube([((-.13,0,.30),.052),((-.13,0,.40),.052)],"chrome",10), tube([((.13,0,.30),.052),((.13,0,.40),.052)],"chrome",10),
    tube([((0,0,-.10),.032),((0,0,.02),.032)],"black",8)])

keep = [o for o in scene.collection.objects if o.type == 'MESH']
bpy.context.view_layer.update()
print("PROPS", len(keep), sum(len(p.vertices)-2 for o in keep for p in o.data.polygons))
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(MODELS, "props.blend"))
bpy.ops.export_scene.gltf(filepath=os.path.join(MODELS, "props.glb"), export_format='GLB')
