"""The 3D film, built and rendered in Blender (Cycles).
blender -b -P blender/film.py -- SHOT OUT_DIR [--still FRAME] [--check] [--samples 64] [--scale 100] [--wide]
Shots: pile (blocks crash down, real physics), sort (through the machine, into columns), ask (the unknown one), gold (coins, real physics).
"""
import bpy, sys, math, random, json, os
from mathutils import Vector, Matrix, Euler
from mathutils.bvhtree import BVHTree
from bpy_extras.object_utils import world_to_camera_view
A = sys.argv[sys.argv.index('--') + 1:]
SHOT, OUT = A[0], os.path.abspath(A[1])
def opt(n, d): return type(d)(A[A.index('--' + n) + 1]) if '--' + n in A else d
HERE = os.path.dirname(os.path.abspath(__file__)); TEX = os.path.join(HERE, 'textures')
FPS = 24; LEN = dict(pile=77, sort=96, ask=62, final=60, gold=96, flyby=15)[SHOT]
W, H, GAP = 1.6, 0.44, 0.004          # one wooden block
COLORS = ['#2f6fe0', '#ee6c12', '#e23b7c', '#e9b90c', '#7a4be0']
STACK = [[0, 1, 2], [3, 4, 5, 6, 7, 8, 9], [10, 11, 12, 13, 14], [15, 16, 17], [18, 19]]  # label per block, bottom to top; each column adds up to its total
UNKNOWN = 20
R = random.Random(7)

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene; sc.render.fps = FPS; sc.render.resolution_x, sc.render.resolution_y = (1920, 1080) if '--wide' in A else (1080, 1920); sc.frame_start = 1; sc.frame_end = LEN
events = []                            # sounds: [seconds, kind, strength]

# ---------- materials ----------
def srgb(h): return tuple(((int(h[i:i+2], 16) / 255 + 0.055) / 1.055) ** 2.4 if int(h[i:i+2], 16) > 10 else int(h[i:i+2], 16) / 3294.6 for i in (1, 3, 5)) + (1,)
class Mat:
    def __init__(s, name):
        s.m = bpy.data.materials.new(name); s.m.use_nodes = True; s.t = s.m.node_tree; s.b = next(n for n in s.t.nodes if n.type == 'BSDF_PRINCIPLED')
    def n(s, kind, **kw):
        n = s.t.nodes.new('ShaderNode' + kind)
        for k, v in kw.items():
            if hasattr(n, k): setattr(n, k, v)
            else: n.inputs[k.replace('_', ' ')].default_value = v
        return n
    def l(s, a, b): s.t.links.new(a, b)
    def set(s, **kw):
        for k, v in kw.items(): s.b.inputs[k.replace('_', ' ')].default_value = v
        return s
    def ramp(s, src, lo, hi, a, b):
        r = s.n('ValToRGB'); r.color_ramp.elements[0].position = lo; r.color_ramp.elements[1].position = hi; r.color_ramp.elements[0].color = a; r.color_ramp.elements[1].color = b; s.l(src, r.inputs[0]); return r.outputs[0]
    def coords(s, scale, rnd=True, obj=True):
        c = s.n('TexCoord'); m = s.n('Mapping'); m.inputs['Scale'].default_value = scale; s.l(c.outputs['Object'], m.inputs[0])
        if rnd: # every block gets its own piece of the grain
            o = s.n('ObjectInfo'); v = s.n('VectorMath', operation='SCALE'); v.inputs[0].default_value = (31, 17, 23); s.l(o.outputs['Random'], v.inputs['Scale']); s.l(v.outputs[0], m.inputs['Location'])
        return m.outputs[0]
def mix(m, fac, a, b):
    n = m.n('Mix', data_type='RGBA'); i = [x for x in n.inputs if x.type == 'RGBA']; f = n.inputs[0]
    m.l(fac, f) if hasattr(fac, 'links') else setattr(f, 'default_value', fac)
    for s, v in zip(i, (a, b)): m.l(v, s) if hasattr(v, 'links') else setattr(s, 'default_value', v)
    return next(o for o in n.outputs if o.type == 'RGBA')

def wood(label, paint=None):
    m = Mat(f'wood{label}{paint}')
    co = m.coords((0.55, 7, 7)); warp = m.n('TexNoise', Scale=2.2, Detail=3.0); m.l(co, warp.inputs['Vector'])
    grain = m.n('TexNoise', Scale=5.0, Detail=9.0, Roughness=0.62, Distortion=0.9); m.l(co, grain.inputs['Vector'])
    fine = m.n('TexNoise', Scale=34.0, Detail=4.0, Roughness=0.7); m.l(co, fine.inputs['Vector'])
    raw = m.ramp(grain.outputs[0], 0.34, 0.68, (0.36, 0.185, 0.075, 1), (0.70, 0.47, 0.25, 1))
    if paint:
        c = srgb(paint); dark = tuple(x * 0.62 for x in c[:3]) + (1,)
        base = mix(m, m.ramp(grain.outputs[0], 0.30, 0.56, (0, 0, 0, 1), (1, 1, 1, 1)), dark, c); ink = (0.93, 0.90, 0.83, 1)
        m.set(Coat_Weight=0.35, Coat_Roughness=0.22)
    else: base, ink = raw, (0.035, 0.022, 0.014, 1)
    img = m.n('TexImage'); img.image = bpy.data.images.load(f'{TEX}/label-{label}.png', check_existing=True); img.image.colorspace_settings.name = 'Non-Color'
    uv = m.n('UVMap', uv_map='label'); m.l(uv.outputs[0], img.inputs[0]); img.extension = 'CLIP'
    # worn print: ink is a little thinner where the grain rises
    wear = m.ramp(fine.outputs[0], 0.28, 0.5, (0.55, 0.55, 0.55, 1), (1, 1, 1, 1)); mul = m.n('Math', operation='MULTIPLY'); m.l(img.outputs[0], mul.inputs[0]); m.l(wear, mul.inputs[1])
    m.l(mix(m, mul.outputs[0], base, ink), m.b.inputs['Base Color'])
    m.l(m.ramp(fine.outputs[0], 0.3, 0.7, (0.36,) * 3 + (1,), (0.62,) * 3 + (1,)), m.b.inputs['Roughness'])
    h = m.n('Math', operation='ADD'); m.l(grain.outputs[0], h.inputs[0]); m.l(fine.outputs[0], h.inputs[1])
    b = m.n('Bump', Strength=0.22, Distance=0.02); m.l(h.outputs[0], b.inputs['Height']); m.l(b.outputs[0], m.b.inputs['Normal'])
    return m.m
def metal(name, color, rough, brushed=None, bump=0.05):
    m = Mat(name).set(Base_Color=color, Metallic=1.0)
    co = m.coords(brushed or (3, 3, 3)); n = m.n('TexNoise', Scale=6.0, Detail=8.0, Roughness=0.65); m.l(co, n.inputs['Vector'])
    m.l(m.ramp(n.outputs[0], 0.3, 0.72, (rough * 0.6,) * 3 + (1,), (rough * 1.7,) * 3 + (1,)), m.b.inputs['Roughness'])
    b = m.n('Bump', Strength=bump, Distance=0.02); m.l(n.outputs[0], b.inputs['Height']); m.l(b.outputs[0], m.b.inputs['Normal']); return m.m
def stone():
    m = Mat('stone'); co = m.coords((0.16,) * 3, rnd=False)
    n = m.n('TexNoise', Scale=2.4, Detail=12.0, Roughness=0.6, Distortion=1.6); m.l(co, n.inputs['Vector'])
    vein = m.ramp(n.outputs[0], 0.492, 0.505, (0, 0, 0, 1), (1, 1, 1, 1)); r = m.t.nodes[-1].color_ramp; r.elements.new(0.52).color = (0, 0, 0, 1)
    fine = m.n('TexNoise', Scale=60.0, Detail=5.0); m.l(co, fine.inputs['Vector'])
    ground = m.ramp(n.outputs[0], 0.3, 0.75, (0.006, 0.008, 0.010, 1), (0.024, 0.029, 0.033, 1))
    m.l(mix(m, vein, ground, (0.13, 0.14, 0.14, 1)), m.b.inputs['Base Color'])
    m.l(m.ramp(n.outputs[0], 0.25, 0.8, (0.17,) * 3 + (1,), (0.27,) * 3 + (1,)), m.b.inputs['Roughness']); return m.m
def glow(color, power):
    m = Mat('glow').set(Base_Color=(0, 0, 0, 1), Emission_Color=color, Emission_Strength=power); return m.m

# ---------- objects ----------
def add(name, mesh, mat=None):
    o = bpy.data.objects.new(name, mesh); sc.collection.objects.link(o)
    if mat: mesh.materials.append(mat) if not mesh.materials else None
    return o
def box(name, size, loc, mat, bevel=0.03, segs=4):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc); o = bpy.context.object; o.name = name; o.scale = size; bpy.ops.object.transform_apply(location=False, scale=True)
    if bevel: finish(o, bevel, segs)
    o.data.materials.append(mat); return o
def finish(o, bevel, segs=4):
    b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = segs; b.limit_method = 'ANGLE'; b.angle_limit = math.radians(25)
    bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='b'); o.data.shade_smooth()
    w = o.modifiers.new('w', 'WEIGHTED_NORMAL'); w.keep_sharp = True
_block = {}
def block(label, paint, loc=(0, 0, 0), rot=(0, 0, 0)):
    k = (label, paint)
    if k not in _block:
        o = box('block', (W, H, H), (0, 0, 0), wood(label, paint), 0.035, 4); me = o.data
        uv = me.uv_layers.new(name='label')
        for p in me.polygons:
            n = p.normal
            for li in p.loop_indices:
                c = me.vertices[me.loops[li].vertex_index].co; u = c.x / W + 0.5
                # text on all four long sides; the ends stay plain
                if abs(n.x) > 0.7: q = (-5, -5)
                elif abs(n.y) >= abs(n.z): q = (u if n.y < 0 else 1 - u, c.z / H + 0.5)
                else: q = (u, (c.y if n.z > 0 else -c.y) / H + 0.5)
                uv.data[li].uv = q
        _block[k] = me; bpy.data.objects.remove(o)
    o = add('block', _block[k]); w = o.modifiers.new('w', 'WEIGHTED_NORMAL'); w.keep_sharp = True; o.location = loc; o.rotation_euler = rot; return o
def area(loc, target, size, power, color=(1, 1, 1), size_y=None, glare=True):
    l = bpy.data.lights.new('a', 'AREA'); l.energy = power; l.color = color; l.size = size
    if size_y: l.shape = 'RECTANGLE'; l.size_y = size_y
    o = bpy.data.objects.new('a', l); sc.collection.objects.link(o); o.location = loc; o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); o.visible_glossy = glare; return o
def world(name, strength, rot=0):
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; t = w.node_tree; bg = next(n for n in t.nodes if n.type == 'BACKGROUND')
    base = bpy.utils.system_resource('DATAFILES', path='studiolights/world'); e = t.nodes.new('ShaderNodeTexEnvironment'); e.image = bpy.data.images.load(os.path.join(base, name))
    c = t.nodes.new('ShaderNodeTexCoord'); m = t.nodes.new('ShaderNodeMapping'); m.inputs['Rotation'].default_value[2] = rot; t.links.new(c.outputs['Generated'], m.inputs[0]); t.links.new(m.outputs[0], e.inputs[0]); t.links.new(e.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = strength
    # seen only in reflections: the backdrop itself stays near black
    p = t.nodes.new('ShaderNodeLightPath'); d = t.nodes.new('ShaderNodeBackground'); d.inputs[0].default_value = (0.0024, 0.0030, 0.0036, 1); x = t.nodes.new('ShaderNodeMixShader'); out = next(n for n in t.nodes if n.type == 'OUTPUT_WORLD')
    t.links.new(p.outputs['Is Camera Ray'], x.inputs[0]); t.links.new(bg.outputs[0], x.inputs[1]); t.links.new(d.outputs[0], x.inputs[2]); t.links.new(x.outputs[0], out.inputs[0])
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.sensor_fit = 'VERTICAL'; cam.data.sensor_height = 36
def shoot(path, lens, fstop):
    """path: (frame, position, target, focus distance or None for the target)."""
    cam.data.lens = lens; cam.data.dof.use_dof = True; cam.data.dof.aperture_fstop = fstop; cam.rotation_mode = 'QUATERNION'
    for f in range(1, LEN + 1):
        i = max(k for k, p in enumerate(path) if p[0] <= f or k == 0); a = path[i]; b = path[min(i + 1, len(path) - 1)]
        t = 0 if a is b else (f - a[0]) / (b[0] - a[0]); t = t * t * (3 - 2 * t)
        pos, tar = Vector(a[1]).lerp(Vector(b[1]), t), Vector(a[2]).lerp(Vector(b[2]), t)
        cam.location = pos; cam.rotation_quaternion = (tar - pos).to_track_quat('-Z', 'Y'); cam.data.dof.focus_distance = (tar - pos).length if a[3] is None else a[3] + (b[3] - a[3]) * t
        cam.keyframe_insert('location', frame=f); cam.keyframe_insert('rotation_quaternion', frame=f); cam.data.dof.keyframe_insert('focus_distance', frame=f)

# ---------- physics: simulate, record, then play back as plain keyframes ----------
def body(o, kind='ACTIVE', shape='BOX', mass=1.0, friction=0.55, bounce=0.18, margin=0.0):
    bpy.context.view_layer.objects.active = o; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.ops.rigidbody.object_add(type=kind)
    b = o.rigid_body; b.collision_shape = shape; b.mass = mass; b.friction = friction; b.restitution = bounce; b.use_margin = True; b.collision_margin = margin; b.linear_damping = 0.03; b.angular_damping = 0.12
def simulate(objs, skip=0, gravity=-9.8, sub=40):
    sc.gravity = (0, 0, gravity); w = sc.rigidbody_world; w.substeps_per_frame = sub; w.solver_iterations = 60; total = LEN + skip + 2; w.point_cache.frame_start = 1; w.point_cache.frame_end = total; sc.frame_end = total
    dg = bpy.context.evaluated_depsgraph_get(); rec = []
    for f in range(1, total + 1):
        sc.frame_set(f); dg.update(); rec.append([o.evaluated_get(dg).matrix_world.copy() for o in objs])
    sc.frame_end = LEN; bpy.ops.rigidbody.world_remove()
    for i, o in enumerate(objs):
        if min(m[i].translation.z for m in rec) < 0: movers.remove(o) if objs is not movers else None; bpy.data.objects.remove(o); continue  # slipped off the table: leave it out
        o.rotation_mode = 'QUATERNION'; last = None
        for f in range(1, LEN + 2):
            loc, q, _ = rec[f - 1 + skip][i].decompose()
            if last: q.make_compatible(last)
            last = q; o.location = loc; o.rotation_quaternion = q; o.keyframe_insert('location', frame=f); o.keyframe_insert('rotation_quaternion', frame=f)
        for f in range(2, LEN):          # a sudden change of speed is a hit
            a, b, c = (rec[f - 2 + skip + k][i].translation for k in range(3)); hit = ((c - b) - (b - a)).length * FPS
            if hit > 1.6: events.append([round(f / FPS, 3), 'hit', round(min(1, hit / 9), 2)])
def linear():
    for a in bpy.data.actions:
        try: curves = [c for l in a.layers for s in l.strips for b in s.channelbags for c in b.fcurves]
        except AttributeError: curves = a.fcurves
        for c in curves:
            for k in c.keyframe_points: k.interpolation = 'LINEAR'

# ---------- shots ----------
WARM, COOL = (1.0, 0.82, 0.62), (0.70, 0.84, 1.0)
floor = box('floor', (60, 60, 1), (0, 0, -0.5), stone(), 0)
def backdrop(y=13, tint=(0.030, 0.052, 0.050, 1), power=900, color=(0.45, 1.0, 0.85), z=4):
    m = Mat('plaster').set(Roughness=0.9); co = m.coords((0.35,) * 3, rnd=False); n = m.n('TexNoise', Scale=3.0, Detail=8.0); m.l(co, n.inputs['Vector']); m.l(m.ramp(n.outputs[0], 0.3, 0.7, tuple(x * 0.6 for x in tint[:3]) + (1,), tint), m.b.inputs['Base Color'])
    box('wall', (90, 0.4, 60), (0, y, 20), m.m, 0); area((0, y - 5, 0.6), (0, y, z), 7, power, color, 0.8)
COLX = [3.5, 1.75, 0, -1.75, -3.5]     # right to left, as Persian reads
GATE = 7.6
def columns(settled, extra=False):
    out = []
    for c, st in enumerate(STACK):
        for k, lab in enumerate(st + ([UNKNOWN] if extra and c == 4 else [])):
            r = random.Random(c * 50 + k); out.append((c, k, lab, Vector((COLX[c] + r.uniform(-.03, .03), r.uniform(-.03, .03), H / 2 + k * (H + GAP) + 0.001)), r.uniform(-.018, .018)))
    if settled: return [block(l, COLORS[c], p, (0, 0, y)) for c, k, l, p, y in out]
    return out
movers = []
if SHOT == 'pile':
    n = 0
    for layer in range(9):
        for ix in range(3):
            for iy in range(2):
                lab = R.choice([l for st in STACK for l in st]); o = block(lab, None, ((ix - 1) * 1.95 + (0.45 if layer % 2 else -0.45) + R.uniform(-.14, .14), (iy - 0.5) * 1.9 + R.uniform(-.2, .2), 2.0 + layer * 1.25 + R.uniform(-.1, .1)), (R.uniform(-.5, .5), R.uniform(-.5, .5), R.uniform(-3, 3))); movers.append(o)
    movers.append(block(UNKNOWN, None, (0.2, -0.2, 14.2), (0.3, 0.2, 0.4)))
    bpy.ops.rigidbody.world_add(); [body(o) for o in movers]; body(floor, 'PASSIVE', friction=0.7)
    simulate(movers, skip=9)
    world('interior.exr', 0.35, 1.2); area((-5, -4, 9), (0, 0, 1), 3.5, 1500, WARM); area((6, 3, 6), (0, 0, 1), 2.5, 900, COOL); area((0, 6, 5), (0, 0, 1.5), 5, 420, COOL, 1.2); backdrop(12, z=3)
    shoot([(1, (1.3, -14.2, 5.6), (0, 0, 2.3), None), (LEN, (-0.6, -12.6, 4.9), (0, 0, 1.95), None)], 46, 2.2)
elif SHOT in ('sort', 'final'):
    asked = SHOT == 'final'
    if asked:
        columns(True); r = COLX[4]; o = block(UNKNOWN, COLORS[4]); movers.append(o); goal = H / 2 + len(STACK[4]) * (H + GAP) + 0.001; hit = 15
        for f in range(1, LEN + 2):
            t = (f - hit) / FPS; z = goal + 0.5 * 26 * t * t if t < 0 else goal + max(0, 0.9 * t - 13 * t * t)
            o.location = (r + 0.02, 0, z); o.rotation_euler = (0, 0, 0.01); o.keyframe_insert('location', frame=f)
        events.append([hit / FPS, 'hit', 1.0])
    else:
        lanes = {}
        for c, k, lab, p, y in columns(False): lanes.setdefault(c, []).append((k, lab, p, y))
        V, G = 6.0, 20.0
        for c, items in lanes.items():
            offset = [0, 5, 2, 12, 22][c] + (0 if c < 3 else 6); gap = [19, 7.6, 10.5, 19, 24][c]
            for k, lab, p, y in items:
                fall = GATE - p.z; t_exit = (6 + offset + k * gap) / FPS; tf = (-V + math.sqrt(V * V + 2 * G * fall)) / G; land = t_exit + tf
                raw, done = block(lab, None, rot=(0, 0, y)), block(lab, COLORS[c], rot=(0, 0, y)); movers.append((raw, done))
                for f in range(1, LEN + 2):
                    t = f / FPS
                    z = GATE + V * (t_exit - t) if t < t_exit else GATE - V * (t - t_exit) - G / 2 * (t - t_exit) ** 2 if t < land else p.z + max(0, 0.55 * (t - land) - 11 * (t - land) ** 2)
                    for o, show in ((raw, t < t_exit), (done, t >= t_exit)):
                        o.location = (p.x, p.y, z); o.hide_render = not show; o.keyframe_insert('location', frame=f); o.keyframe_insert('hide_render', frame=f)
                if land < LEN / FPS: events.append([round(land, 3), 'hit', 0.55])
        alu = metal('alu', (0.30, 0.32, 0.34, 1), 0.36, (0.5, 26, 26), 0.12); dark = metal('dark', (0.10, 0.11, 0.12, 1), 0.38)
        for y in (-0.62, 0.62): box('plate', (9.6, 0.34, 1.35), (0, y, GATE), alu, 0.09, 6)
        for x in (-4.69, 4.69): box('end', (0.22, 0.89, 1.35), (x, 0, GATE), dark, 0.03)
        for y in (-0.80,): box('slit', (8.9, 0.02, 0.07), (0, y, GATE - 0.28), glow((0.03, 0.85, 0.42, 1), 14), 0)
        for x in [i * 1.56 - 4.42 for i in range(6)]:
            for s in (0.42,): bpy.ops.mesh.primitive_cylinder_add(radius=0.075, depth=0.05, vertices=40, location=(x + 0.05 * (x < 0) , -0.80, GATE + s), rotation=(math.pi / 2, 0, 0)); o = bpy.context.object; finish(o, 0.012, 3); o.data.materials.append(dark)
        g = area((0, 0, GATE - 0.75), (0, 0, 0), 8.6, 260, (0.24, 1.0, 0.68), 0.7)
    world('interior.exr', 0.40, 1.2); area((-6, -7, 9), (0, 0, 2.5), 4, 1700, WARM); area((7, -2, 7), (0, 0, 2), 3, 1300, COOL); area((0, 7, 6), (0, 0, 3), 9, 500, COOL, 2, glare=False); backdrop()
    if asked: shoot([(1, (2.2, -23.2, 4.6), (0, 0, 2.7), 22.6), (LEN, (-2.2, -22.4, 4.2), (0, 0, 2.7), 21.8)], 50, 0.9)
    else: shoot([(1, (1.2, -24.6, 5.0), (0, 0, 5.2), 24.0), (LEN, (-0.8, -23.4, 4.7), (0, 0, 5.0), 22.8)], 50, 1.0)
elif SHOT == 'ask':
    columns(True); o = block(UNKNOWN, None, (0.0, -6.2, H / 2 + 0.001), (0, 0, 0.10)); movers.append(o)
    world('interior.exr', 0.30, 1.2); area((-3, -9, 4.5), (0, -6.2, 0.2), 1.6, 260, WARM); area((3.4, -4.6, 2.6), (0, -6.2, 0.2), 1.0, 130, COOL); area((-5, -3, 9), (0, 0, 2.5), 4, 1500, WARM); area((7, -2, 7), (0, 0, 2), 3, 800, COOL); backdrop()
    shoot([(1, (0.75, -11.3, 1.55), (0, -6.2, 0.62), 4.95), (LEN, (0.30, -10.6, 1.30), (0, -6.2, 0.58), 4.25)], 50, 0.9)
elif SHOT == 'flyby':
    # A single die-struck coin in the foreground. Render it over alpha for both shots.
    floor.hide_render = True
    sc.render.film_transparent = True
    world('interior.exr', 0.48, 0.4)
    target = (0, 0, 3)
    area((-2, -2, 4), target, 1.4, 95, WARM, 3.0)
    area((2, -1, 3), target, 0.45, 80, COOL, 3.0)
    area((0, -3, 5), target, 3, 120, WARM, 0.45)
    gold = metal('struck gold', (1, .56, .13, 1), .27, (12, 12, 12), .012)
    # Radial profile, with a fluted edge, beaded border and eight-point relief.
    verts, faces, count = [], [], 768
    for radius, height, detail in [
        (.38, -.032, 'edge'), (.38, .032, 'edge'), (.374, .037, ''),
        (.36, .037, ''), (.356, .031, ''), (.35, .029, ''), (.34, .034, 'bead'),
        (.33, .029, ''), (.325, .033, ''), (.321, .033, ''), (.317, .029, ''),
        (.30, .028, 'ray'), (.23, .028, 'ray'), (.205, .028, ''),
        (.198, .035, ''), (.19, .035, ''), (.185, .029, ''),
        (.173, .029, 'star'), (.165, .038, 'star'), (.15, .038, 'star'),
        (.143, .03, 'star'), (.126, .03, 'star'), (.116, .044, 'star'),
        (.04, .044, ''), (.032, .05, ''), (.023, .05, '')]:
        base = len(verts)
        for i in range(count):
            a = math.tau * i / count
            r, z = radius, height
            if detail == 'edge': r += .0018 * math.cos(192 * a)
            if detail == 'bead': z += .005 * math.cos(96 * a)
            if detail == 'ray': z += .0018 * math.cos(96 * a)
            if detail == 'star': r *= .83 + .17 * (1 - 4 * abs((8 * a / math.tau) % 1 - .5))
            verts.append((r * math.cos(a), r * math.sin(a), z))
            if base:
                j, k = base + i, base + (i + 1) % count
                faces.append((j-count, k-count, k, j))
    faces.extend([tuple(reversed(range(count))), tuple(range(base, base+count))])
    mesh = bpy.data.meshes.new('mint')
    mesh.from_pydata(verts, [], faces)
    coin = add('flyby', mesh, gold)
    mesh.shade_smooth()
    shoot([(1, (0, -.81, 3), target, None)], 50, 8)
    for f in range(1, LEN + 1):
        t = (f - 8) / FPS
        coin.location = (-.56*t, -.12*t, 3 - 3.65*t - 4.9*t*t)
        coin.rotation_euler = (math.pi / 2 + 5.6*t, .14 + 2.8*t, .12 + 1.8*t)
        coin.keyframe_insert('location', frame=f)
        coin.keyframe_insert('rotation_euler', frame=f)
elif SHOT == 'gold':
    gold = metal('gold', (1.0, 0.56, 0.13, 1), 0.22, (5, 5, 5), 0.012); silver = metal('silver', (0.74, 0.77, 0.80, 1), 0.20, (5, 5, 5), 0.012)
    def ingot(mat, loc, yaw):
        me = bpy.data.meshes.new('ingot'); l, w, h = 1.10, 0.50, 0.42; t = 0.80
        me.from_pydata([(sx * l * (1 if z == 0 else t + .08), sy * w * (1 if z == 0 else t - .05), z) for z in (0, h) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))], [], [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)])
        o = add('ingot', me); finish(o, 0.05, 5); o.data.materials.append(mat); o.location = loc; o.rotation_euler[2] = yaw; return o
    bars = []
    for g, (cx, cy, yaw, mat) in enumerate(((0.75, 0.0, 0.62, gold), (-1.75, 2.5, -0.50, silver))):
        M = Matrix.Translation((cx, cy, 0)) @ Matrix.Rotation(yaw, 4, 'Z')
        for lv, xs in enumerate(((-1.08, 0, 1.08), (-0.54, 0.54), (0,)) if g == 0 else ((-0.54, 0.54), (0,))):
            for x in xs: bars.append(ingot(mat, M @ Vector((0, x, 0.001 + lv * 0.424)), yaw + R.uniform(-.015, .015)))
    def coin(mat):
        bpy.ops.mesh.primitive_cylinder_add(radius=0.30, depth=0.058, vertices=96); o = bpy.context.object; import bmesh; b = bmesh.new(); b.from_mesh(o.data)
        for s in (1, -1): # raised rim, then a raised disc: reads as minted, not as a plain slug
            f = next(f for f in b.faces if len(f.verts) > 4 and f.normal.z * s > 0.9); bmesh.ops.inset_region(b, faces=[f], thickness=0.028); r = bmesh.ops.inset_region(b, faces=[f], thickness=0.006); [setattr(v.co, 'z', v.co.z - s * 0.009) for v in f.verts]; bmesh.ops.inset_region(b, faces=[f], thickness=0.09); bmesh.ops.inset_region(b, faces=[f], thickness=0.008); [setattr(v.co, 'z', v.co.z + s * 0.006) for v in f.verts]
        b.to_mesh(o.data); b.free(); finish(o, 0.004, 2); o.data.materials.append(mat); me = o.data; bpy.data.objects.remove(o); return me
    cg, cs = coin(gold), coin(silver)
    for i in range(150):
        o = add('coin', cg if R.random() < 0.74 else cs); w = o.modifiers.new('w', 'WEIGHTED_NORMAL'); w.keep_sharp = True
        a = R.uniform(0, 6.28); d = 1.75 * math.sqrt(R.random()); o.location = (0.0 + d * math.cos(a), -0.3 + d * math.sin(a) * 0.8, 3.4 + i * 0.13); o.rotation_euler = (R.uniform(-3, 3), R.uniform(-3, 3), 0); movers.append(o)
    bpy.ops.rigidbody.world_add(); [body(o, shape='CONVEX_HULL', mass=0.2, friction=0.5, bounce=0.12) for o in movers]; [body(o, 'PASSIVE', 'CONVEX_HULL') for o in bars]; body(floor, 'PASSIVE', friction=0.7, bounce=0.12)
    simulate(movers, skip=8, sub=60)
    world('interior.exr', 0.32, 0.4); area((-5, -5, 6), (0, 0, 0.6), 2.4, 480, WARM); area((5, -1, 4), (0, 0, 0.6), 1.2, 260, COOL, 4); area((-7, -4, 3.2), (-1.75, 2.5, 0.4), 4, 420, (0.93, 0.97, 1), 2); area((0, 5, 4), (0, 0, 0.8), 5, 260, WARM, 1.0, glare=False); area((-1.5, -10, 5.5), (0, 0, 0.8), 6, 420, (1, 0.93, 0.84), 2.5); backdrop(12, z=3, power=600)
    shoot([(1, (1.4, -14.2, 4.6), (-0.1, 0.3, 1.9), 13.8), (LEN, (-0.9, -11.6, 3.6), (-0.1, 0.3, 1.5), 11.3)], 50, 1.6)
linear(); os.makedirs(OUT, exist_ok=True)

# ---------- overlap check: no two objects may cut into each other ----------
def overlaps(step=1):
    """Each solid is shrunk by a hair (touching is fine), then tested against every neighbour."""
    objs = [o for o in bpy.data.objects if o.type == 'MESH' and o.name not in ('floor', 'wall') and not o.name.startswith('slit')]; worst = {}; floor_hits = 0; low = 0
    geo = {o.data.name: ([v.co.copy() for v in o.data.vertices], [tuple(p.vertices) for p in o.data.polygons]) for o in objs}; eps = 0.012
    size = {o.name: max(o.dimensions) for o in objs}
    for f in range(1, LEN + 1, step):
        sc.frame_set(f); trees = []
        for o in objs:
            if o.hide_render: continue
            vs, ps = geo[o.data.name]; d = [max(abs(v[i]) for v in vs) for i in range(3)]; k = [max(0.5, 1 - eps / x) for x in d]; M = o.matrix_world; w = [M @ Vector((v.x * k[0], v.y * k[1], v.z * k[2])) for v in vs]
            lo = min(v.z for v in w); low = min(low, lo); floor_hits += lo < -0.03; trees.append((o, M.translation.copy(), BVHTree.FromPolygons(w, ps)))
        bad = [(a[0].name, b[0].name) for i, a in enumerate(trees) for b in trees[i + 1:] if (a[1] - b[1]).length < (size[a[0].name] + size[b[0].name]) * 0.9 and a[2].overlap(b[2])]
        if bad: worst[f] = bad
    print(f'CHECK {SHOT}: {len(objs)} objects, frames with overlap: {len(worst)}', {k: (len(v), v[:3]) for k, v in list(worst.items())[:6]}, f'cuts into the table: {floor_hits} (lowest point {low:.3f})')
if '--check' in A: overlaps()
json.dump(sorted(events), open(f'{OUT}/{SHOT}-events.json', 'w'))
if SHOT == 'final': # where the category labels go, per frame
    pts = []
    for f in range(1, LEN + 1):
        sc.frame_set(f); pts.append([[round(x, 4) for x in world_to_camera_view(sc, cam, Vector((COLX[c], 0, (len(st) + (c == 4)) * (H + GAP) + 0.12)))[:2]] for c, st in enumerate(STACK)])
    json.dump(pts, open(f'{OUT}/labels.json', 'w'))

# ---------- render ----------
r = sc.render; r.engine = 'CYCLES'; r.resolution_percentage = opt('scale', 100); r.use_motion_blur = True; r.motion_blur_shutter = 0.085 if SHOT == 'flyby' else 0.45; r.use_persistent_data = True
p = bpy.context.preferences.addons['cycles'].preferences
for kind in ('METAL', 'OPTIX', 'CUDA', 'HIP', 'ONEAPI'):
    try: p.compute_device_type = kind; p.get_devices(); [setattr(d, 'use', d.type != 'CPU') for d in p.devices]; sc.cycles.device = 'GPU'; break
    except TypeError: continue
c = sc.cycles; c.samples = opt('samples', 64); c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.denoising_use_gpu = True; c.max_bounces = 6; c.caustics_reflective = False; c.caustics_refractive = False; c.sample_clamp_indirect = 6
sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.view_settings.exposure = 0.0
r.image_settings.file_format = 'JPEG'; r.image_settings.quality = 96
if SHOT == 'flyby':
    sc.view_settings.exposure = -1.35
    r.image_settings.file_format = 'PNG'
    r.image_settings.color_mode = 'RGBA'
if '--still' in A:
    sc.frame_set(opt('still', 1)); r.filepath = f'{OUT}/{SHOT}-still-{opt("still", 1)}{r.file_extension}'; bpy.ops.render.render(write_still=True)
elif '--no-render' not in A: r.filepath = f'{OUT}/{SHOT}-'; bpy.ops.render.render(animation=True)
