"""Photorealistic renders of the Offcut Series pieces (Blender Cycles, run with the bpy package).

These are generated images, not photographs of made pieces. Shapes match tools/render_offcut.py.

    python tools/render_stone_cycles.py OUT_DIR [name ...] [--quick]
"""
import math
import sys

import bpy  # noqa: I001  (bpy must load before bmesh)
import bmesh
from mathutils import Vector

MM = 0.001

# Stone looks, from the offcut photo: base colours, vein colour, vein character, finish.
STONES = {
    'portoro':    dict(a='#121110', b='#221F1C', vein='#C9A465', vein2='#E8D9B4', scale=5.0, sharp=0.975, dist=0.6, rough=0.22, kind='vein'),
    'arabescato': dict(a='#ECECEA', b='#DCDDDF', vein='#4E535B', vein2='#8A8F97', scale=6.5, sharp=0.95, dist=0.8, rough=0.2, kind='vein'),
    'carrara':    dict(a='#EEEDEA', b='#D3D5D8', vein='#8C9199', vein2='#B3B7BD', scale=5.0, sharp=0.92, dist=0.5, rough=0.25, kind='vein'),
    'travertine': dict(a='#CDB38B', b='#E0CDAA', vein='#A88C66', vein2='#8E7553', scale=1.0, sharp=0.0, dist=0.0, rough=0.55, kind='travertine'),
    'rosso':      dict(a='#4A1418', b='#6E2328', vein='#E9DAD0', vein2='#B79A8E', scale=6.0, sharp=0.955, dist=0.8, rough=0.2, kind='vein'),
    'crema':      dict(a='#E1D4BC', b='#CFBFA2', vein='#B49B76', vein2='#C9B590', scale=4.5, sharp=0.975, dist=0.4, rough=0.3, kind='vein'),
}

FIELDS = {'offcut-01': '#D6C2A1', 'offcut-02': '#6F8791', 'offcut-03': '#D7BCB2',
          'offcut-04': '#7F8266', 'offcut-05': '#C6CEC4', 'offcut-06': '#3F5E63', 'offcut-hero': '#3F5E63'}


def srgb(h, a=1.0):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]
    return (*lin, a)


# ---- Materials --------------------------------------------------------------------
def stone_material(name, seed):
    s = STONES[name]
    m = bpy.data.materials.new(f'{name}-{seed}')
    m.use_nodes = True
    nt = m.node_tree
    N, L = nt.nodes, nt.links
    N.clear()
    out = N.new('ShaderNodeOutputMaterial')
    bsdf = N.new('ShaderNodeBsdfPrincipled')
    L.new(bsdf.outputs[0], out.inputs[0])
    tc = N.new('ShaderNodeTexCoord')
    mp = N.new('ShaderNodeMapping')
    mp.inputs['Location'].default_value = (seed * 1.37, seed * 0.71, seed * 2.03)
    if s['kind'] == 'travertine':
        mp.inputs['Rotation'].default_value = (0.0, 0.06 * seed, seed)
    else:
        mp.inputs['Rotation'].default_value = (0.4 + seed * 0.3, 0.9, 0.2 + seed)
        mp.inputs['Scale'].default_value = (0.3, 1.0, 1.0)  # long flowing veins, not loops
    L.new(tc.outputs['Object'], mp.inputs[0])
    co = mp.outputs[0]

    cloud = N.new('ShaderNodeTexNoise')
    cloud.inputs['Scale'].default_value = 14.0
    cloud.inputs['Detail'].default_value = 8.0
    cloud.inputs['Roughness'].default_value = 0.6
    L.new(co, cloud.inputs['Vector'])
    base = N.new('ShaderNodeMix'); base.data_type = 'RGBA'
    base.inputs['A'].default_value = srgb(s['a']); base.inputs['B'].default_value = srgb(s['b'])
    L.new(cloud.outputs['Fac'], base.inputs['Factor'])
    col = base.outputs['Result']
    rough_fac = None

    if s['kind'] == 'vein':
        # Veins follow the contour where a warped noise field crosses its middle value,
        # so they wander and branch like real marble. A second, finer field adds hairline veins.
        def veins(scale, width, distortion, detail=9.0, rough=0.62):
            nz = N.new('ShaderNodeTexNoise')
            nz.inputs['Scale'].default_value = scale
            nz.inputs['Detail'].default_value = detail
            nz.inputs['Roughness'].default_value = rough
            nz.inputs['Distortion'].default_value = distortion
            L.new(co, nz.inputs['Vector'])
            rp = N.new('ShaderNodeValToRGB')
            e = rp.color_ramp.elements
            e[0].position = 0.5 - width; e[0].color = (0, 0, 0, 1)
            e[1].position = 0.5 + width; e[1].color = (0, 0, 0, 1)
            mid = e.new(0.5); mid.color = (1, 1, 1, 1)
            L.new(nz.outputs['Fac'], rp.inputs[0])
            return rp.outputs['Color']
        big = veins(s['scale'], 0.0025 + (1 - s['sharp']) * 0.05, s['dist'], detail=3.0, rough=0.5)
        fine = veins(s['scale'] * 2.4, 0.0012, s['dist'] * 0.5, detail=7.0, rough=0.55)
        fm = N.new('ShaderNodeMath'); fm.operation = 'MULTIPLY'; fm.inputs[1].default_value = 0.5
        L.new(fine, fm.inputs[0])
        m1 = N.new('ShaderNodeMix'); m1.data_type = 'RGBA'
        m1.inputs['B'].default_value = srgb(s['vein2'])
        L.new(fm.outputs[0], m1.inputs['Factor']); L.new(col, m1.inputs['A'])
        m2 = N.new('ShaderNodeMix'); m2.data_type = 'RGBA'
        m2.inputs['B'].default_value = srgb(s['vein'])
        L.new(big, m2.inputs['Factor']); L.new(m1.outputs['Result'], m2.inputs['A'])
        col = m2.outputs['Result']
    else:
        # Travertine: soft bands along the bed, with small open pores.
        band = N.new('ShaderNodeTexWave')
        band.bands_direction = 'Z'
        band.inputs['Scale'].default_value = 7.0
        band.inputs['Distortion'].default_value = 9.0
        band.inputs['Detail'].default_value = 9.0
        band.inputs['Detail Roughness'].default_value = 0.7
        L.new(co, band.inputs['Vector'])
        bm = N.new('ShaderNodeMix'); bm.data_type = 'RGBA'
        bm.inputs['B'].default_value = srgb(s['vein'])
        f = N.new('ShaderNodeMath'); f.operation = 'MULTIPLY'; f.inputs[1].default_value = 0.35
        L.new(band.outputs['Fac'], f.inputs[0])
        L.new(f.outputs[0], bm.inputs['Factor']); L.new(col, bm.inputs['A'])
        pores = N.new('ShaderNodeTexVoronoi')
        pores.inputs['Scale'].default_value = 420.0
        pores.inputs['Randomness'].default_value = 1.0
        L.new(co, pores.inputs['Vector'])
        pr = N.new('ShaderNodeValToRGB')
        pr.color_ramp.elements[0].position = 0.0
        pr.color_ramp.elements[0].color = (1, 1, 1, 1)
        pr.color_ramp.elements[1].position = 0.12
        pr.color_ramp.elements[1].color = (0, 0, 0, 1)
        L.new(pores.outputs['Distance'], pr.inputs[0])
        pn = N.new('ShaderNodeTexNoise'); pn.inputs['Scale'].default_value = 60.0
        L.new(co, pn.inputs['Vector'])
        gate = N.new('ShaderNodeMath'); gate.operation = 'GREATER_THAN'; gate.inputs[1].default_value = 0.55
        L.new(pn.outputs['Fac'], gate.inputs[0])
        pf = N.new('ShaderNodeMath'); pf.operation = 'MULTIPLY'
        L.new(pr.outputs['Color'], pf.inputs[0]); L.new(gate.outputs[0], pf.inputs[1])
        pm = N.new('ShaderNodeMix'); pm.data_type = 'RGBA'
        pm.inputs['B'].default_value = srgb(s['vein2'])
        L.new(pf.outputs[0], pm.inputs['Factor']); L.new(bm.outputs['Result'], pm.inputs['A'])
        col = pm.outputs['Result']
        bump = N.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.6; bump.inputs['Distance'].default_value = 0.0006
        inv = N.new('ShaderNodeMath'); inv.operation = 'SUBTRACT'; inv.inputs[0].default_value = 1.0
        L.new(pf.outputs[0], inv.inputs[1]); L.new(inv.outputs[0], bump.inputs['Height'])
        L.new(bump.outputs[0], bsdf.inputs['Normal'])
        rough_fac = pf

    L.new(col, bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = s['rough']
    bsdf.inputs['Specular IOR Level'].default_value = 0.5
    if s['kind'] == 'vein':
        # A faint polish variation so highlights break up like real stone.
        rn = N.new('ShaderNodeTexNoise'); rn.inputs['Scale'].default_value = 40.0
        L.new(co, rn.inputs['Vector'])
        rr = N.new('ShaderNodeMapRange')
        rr.inputs['To Min'].default_value = s['rough'] * 0.7
        rr.inputs['To Max'].default_value = s['rough'] * 1.5
        L.new(rn.outputs['Fac'], rr.inputs['Value'])
        L.new(rr.outputs['Result'], bsdf.inputs['Roughness'])
        bump = N.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.04; bump.inputs['Distance'].default_value = 0.0002
        L.new(rn.outputs['Fac'], bump.inputs['Height'])
        L.new(bump.outputs[0], bsdf.inputs['Normal'])
    return m


def simple_material(name, color, rough, **extra):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = srgb(color)
    b.inputs['Roughness'].default_value = rough
    for k, v in extra.items():
        b.inputs[k].default_value = v
    return m


def oak_material():
    m = bpy.data.materials.new('oak')
    m.use_nodes = True
    nt = m.node_tree; N, L = nt.nodes, nt.links
    b = N['Principled BSDF']
    tc = N.new('ShaderNodeTexCoord')
    mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1, 18, 18)
    L.new(tc.outputs['Object'], mp.inputs[0])
    w = N.new('ShaderNodeTexWave'); w.bands_direction = 'Y'; w.inputs['Scale'].default_value = 3.0
    w.inputs['Distortion'].default_value = 6.0; w.inputs['Detail'].default_value = 5.0
    L.new(mp.outputs[0], w.inputs['Vector'])
    r = N.new('ShaderNodeValToRGB')
    r.color_ramp.elements[0].color = srgb('#9C7040'); r.color_ramp.elements[1].color = srgb('#C29660')
    L.new(w.outputs['Fac'], r.inputs[0]); L.new(r.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.5
    return m


# ---- Geometry (millimetres in, metres out) --------------------------------------------
class Piece:
    def __init__(self, coll):
        self.coll = coll

    def _obj(self, bm, mat, bevel=1.4, name='part'):
        me = bpy.data.meshes.new(name)
        bm.to_mesh(me); bm.free()
        ob = bpy.data.objects.new(name, me)
        self.coll.objects.link(ob)
        ob.data.materials.append(mat)
        if bevel:
            mod = ob.modifiers.new('bevel', 'BEVEL')
            mod.width = bevel * MM; mod.segments = 3; mod.limit_method = 'ANGLE'
            mod.angle_limit = math.radians(40)
        for p in ob.data.polygons:
            p.use_smooth = True
        mod = ob.modifiers.new('wn', 'WEIGHTED_NORMAL'); mod.keep_sharp = True
        return ob

    def box(self, x0, y0, z0, x1, y1, z1, mat, bevel=1.4):
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1.0)
        for v in bm.verts:
            v.co = Vector(((x0 + (x1 - x0) * (v.co.x + .5)) * MM, (y0 + (y1 - y0) * (v.co.y + .5)) * MM,
                           (z0 + (z1 - z0) * (v.co.z + .5)) * MM))
        return self._obj(bm, mat, bevel)

    def cyl(self, cx, cy, r, z0, z1, mat, n=96, bevel=1.4):
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r * MM, radius2=r * MM, depth=(z1 - z0) * MM)
        bmesh.ops.translate(bm, verts=bm.verts, vec=Vector((cx * MM, cy * MM, (z0 + z1) / 2 * MM)))
        return self._obj(bm, mat, bevel)

    def side_prism(self, prof, y0, y1, mat, bevel=1.4):
        """A profile in the x-z plane, extruded along y."""
        bm = bmesh.new()
        vs = [bm.verts.new((x * MM, y0 * MM, z * MM)) for x, z in prof]
        f = bm.faces.new(vs)
        r = bmesh.ops.extrude_face_region(bm, geom=[f])
        bmesh.ops.translate(bm, verts=[e for e in r['geom'] if isinstance(e, bmesh.types.BMVert)], vec=Vector((0, (y1 - y0) * MM, 0)))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        return self._obj(bm, mat, bevel)

    def tray(self, x0, y0, w, d, h, rim, mat, floor=8):
        """A solid block with a pocket cut by a boolean, so the inside corners read as one carved stone."""
        ob = self.box(x0, y0, 0, x0 + w, y0 + d, h, mat, bevel=0)
        cut = self.box(x0 + rim, y0 + rim, floor, x0 + w - rim, y0 + d - rim, h + 20, mat, bevel=0)
        cut.hide_render = True; cut.display_type = 'WIRE'
        mod = ob.modifiers.new('pocket', 'BOOLEAN'); mod.object = cut; mod.operation = 'DIFFERENCE'
        ob.modifiers.move(ob.modifiers.find('pocket'), 0)
        bev = ob.modifiers.new('bevel', 'BEVEL'); bev.width = 1.4 * MM; bev.segments = 3
        bev.limit_method = 'ANGLE'; bev.angle_limit = math.radians(40)
        ob.modifiers.move(ob.modifiers.find('bevel'), 1)
        return ob


def piece01(p, M):
    m = M('portoro', 1)
    p.tray(0, 0, 240, 90, 28, 12, m)
    p.cyl(330, 40, 32, 0, 55, M('portoro', 2))
    p.box(110, 150, 0, 190, 200, 38, M('portoro', 3))
    p.box(110, 150, 38, 190, 168, 70, M('portoro', 3))
    p.box(110, 176, 38, 190, 200, 70, M('portoro', 3))


def piece02(p, M):
    p.side_prism([(0, 0), (120, 0), (120, 40), (60, 170), (0, 170)], 0, 110, M('arabescato', 1))
    p.side_prism([(260, 0), (380, 0), (380, 170), (320, 170), (260, 40)], 0, 110, M('arabescato', 2))


def piece03(p, M):
    p.tray(0, 0, 300, 200, 26, 14, M('carrara', 1), floor=10)
    p.box(-40, 260, 0, 360, 470, 18, M('carrara', 2))
    p.box(-40, 345, 18, 360, 385, 19.5, M.oak, bevel=0.4)


def piece04(p, M):
    p.box(0, 0, 0, 200, 200, 300, M('travertine', 1))
    p.box(240, 40, 0, 400, 200, 180, M('travertine', 2))
    p.cyl(150, 330, 80, 0, 110, M('travertine', 3))


def piece05(p, M):
    m = M('rosso', 1)
    p.cyl(0, 0, 45, 0, 70, m)
    p.cyl(0, 0, 20, 70, 150, M.wax, bevel=2.0)
    wick = p.cyl(0, 0, 1.2, 150, 158, M.wick, n=12, bevel=0)
    p.box(90, -50, 0, 150, 10, 50, M('rosso', 2))
    p.cyl(120, -20, 10, 49.2, 50.25, M.hole, n=48, bevel=0)
    p.box(-60, 110, 0, 240, 160, 14, M('rosso', 3))
    p.cyl(190, 135, 3, 13.2, 14.25, M.hole, n=24, bevel=0)


def piece06(p, M):
    m = M('crema', 1)
    p.box(-110, -110, 0, 110, 110, 120, m)
    p.box(-80, -80, 120, 80, 80, 300, M('crema', 2))
    p.box(-55, -55, 300, 55, 55, 440, M('crema', 3))
    p.cyl(0, 0, 240, 440, 470, M('crema', 4), n=160, bevel=2.0)


PIECES = {'offcut-01': [(piece01, (0, 0))], 'offcut-02': [(piece02, (0, 0))], 'offcut-03': [(piece03, (0, 0))],
          'offcut-04': [(piece04, (0, 0))], 'offcut-05': [(piece05, (0, 0))], 'offcut-06': [(piece06, (0, 0))],
          'offcut-hero': [(piece06, (0, 0)), (piece02, (290, -230)), (piece03, (-470, -260))]}


class Mats:
    def __init__(self):
        self.cache = {}
        self.oak = oak_material()
        self.wax = simple_material('wax', '#F2ECE0', 0.45, **{'Subsurface Weight': 0.3})
        self.wick = simple_material('wick', '#2A2622', 0.9)
        self.hole = simple_material('hole', '#1E1B19', 0.9)

    def __call__(self, name, seed):
        k = (name, seed)
        if k not in self.cache:
            self.cache[k] = stone_material(name, seed)
        return self.cache[k]


# ---- Scene -------------------------------------------------------------------------
def cyclorama(color, size=6.0, r=0.9):
    """A floor that curves up into a wall, so the colour field has no horizon line."""
    bm = bmesh.new()
    prof = [(-size, 0.0)]
    for i in range(25):
        a = i / 24 * math.pi / 2
        prof.append((r * math.sin(a), r - r * math.cos(a)))
    prof.append((r, size))
    # profile is (y, z): floor runs toward the back (+y), then up
    row0 = [bm.verts.new((-size, y + 1.2, z)) for y, z in prof]
    row1 = [bm.verts.new((size, y + 1.2, z)) for y, z in prof]
    for i in range(len(prof) - 1):
        bm.faces.new([row0[i], row1[i], row1[i + 1], row0[i + 1]])
    me = bpy.data.meshes.new('cyc'); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new('cyc', me)
    bpy.context.scene.collection.objects.link(ob)
    for p in ob.data.polygons:
        p.use_smooth = True
    ob.data.materials.append(simple_material('field', color, 0.85))
    return ob


def build(name, quick=False):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = 40 if quick else 160
    sc.cycles.use_denoising = True
    sc.cycles.max_bounces = 8
    sc.render.resolution_x, sc.render.resolution_y = (500, 625) if quick else (1000, 1250)
    sc.render.film_transparent = False
    sc.view_settings.view_transform = 'AgX'
    sc.view_settings.look = 'AgX - Punchy'
    sc.view_settings.exposure = 0.0

    coll = bpy.data.collections.new('piece'); sc.collection.children.link(coll)
    M = Mats()
    for fn, (dx, dy) in PIECES[name]:
        sub = bpy.data.collections.new(fn.__name__); coll.children.link(sub)
        fn(Piece(sub), M)
        for ob in sub.objects:
            ob.location.x += dx * MM; ob.location.y += dy * MM

    # Centre the group on the origin and set it on the floor.
    bpy.context.view_layer.update()
    vis = [o for o in coll.all_objects if not o.hide_render]
    pts = [o.matrix_world @ Vector(c) for o in vis for c in o.bound_box]
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    mid = (lo + hi) / 2
    for o in coll.all_objects:
        o.location.x -= mid.x; o.location.y -= mid.y
    span = max(hi.x - lo.x, hi.y - lo.y, hi.z - lo.z)

    cyclorama(FIELDS[name], r=max(0.6, span * 1.6))

    world = bpy.data.worlds.new('w'); sc.world = world
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs['Color'].default_value = srgb('#E9ECEF')
    world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.12

    def light(loc, size, energy, color='#FFFFFF'):
        ld = bpy.data.lights.new('l', 'AREA'); ld.shape = 'DISK'; ld.size = size * span; ld.energy = energy * span ** 2
        ld.color = srgb(color)[:3]
        lo_ = bpy.data.objects.new('l', ld); sc.collection.objects.link(lo_)
        lo_.location = Vector(loc) * span
        d = -lo_.location.normalized()
        lo_.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
        return lo_
    light((-1.6, -1.2, 2.4), 1.6, 220, '#FFF6EA')   # soft key, high and to the left
    light((2.2, -1.6, 0.9), 2.5, 30, '#EAF0FF')    # broad fill from the right
    light((0.6, 2.0, 2.0), 1.2, 70)                # rim to lift the far edges

    cam_d = bpy.data.cameras.new('cam'); cam_d.lens = 85
    cam = bpy.data.objects.new('cam', cam_d); sc.collection.objects.link(cam); sc.camera = cam
    az, el = math.radians(-38), math.radians(30)
    direction = Vector((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el)))
    target = Vector((0, 0, (hi.z - lo.z) * 0.42))
    cam.location = target + direction * 10
    cam.rotation_euler = (target - cam.location).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.view_layer.update()
    # Fit the pieces, then step back so they sit inside the frame with room around them.
    pts = [o.matrix_world @ Vector(c) for o in vis for c in o.bound_box]
    loc, _ = cam.camera_fit_coords(bpy.context.evaluated_depsgraph_get(), [x for p in pts for x in p])
    cam.location = Vector(loc)
    fwd = (cam.rotation_euler.to_matrix() @ Vector((0, 0, -1))).normalized()
    dist = (target - cam.location).dot(fwd)
    margin = 0.18 if name == 'offcut-hero' else 0.26
    cam.location -= fwd * dist * margin
    cam.location.z -= span * 0.04
    return sc


if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    out, names = args[0], args[1:] or list(PIECES)
    quick = '--quick' in sys.argv
    for n in names:
        sc = build(n, quick)
        sc.render.image_settings.file_format = 'PNG'
        sc.render.filepath = f'{out}/{n}.png'
        bpy.ops.render.render(write_still=True)
        print('rendered', n, flush=True)
