"""Generated product images for the F/S stone collection (table, mirror, podium, candle holder).

Blender Cycles through the bpy package. These are generated images of designs, not photographs
of made pieces, and must stay labelled as generated wherever they are shown.

    python tools/render_stone_collection.py OUT_DIR [shot ...] [--quick] [--samples N]
"""
import math
import sys

import bpy  # noqa: I001  (bpy must load before bmesh)
import bmesh
from mathutils import Vector, Matrix

MM = 0.001


def srgb(h, a=1.0):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]
    return (*lin, a)


# ---------------------------------------------------------------------------------------
# Node helpers
class NT:
    def __init__(self, mat):
        mat.use_nodes = True
        self.nt = mat.node_tree
        self.N, self.L = self.nt.nodes, self.nt.links
        self.N.clear()
        self.out = self.N.new('ShaderNodeOutputMaterial')
        self.bsdf = self.N.new('ShaderNodeBsdfPrincipled')
        self.L.new(self.bsdf.outputs[0], self.out.inputs[0])

    def link(self, a, b):
        self.L.new(a, b)

    def coords(self, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1), kind='Object'):
        tc = self.N.new('ShaderNodeTexCoord')
        mp = self.N.new('ShaderNodeMapping')
        mp.inputs['Location'].default_value = loc
        mp.inputs['Rotation'].default_value = rot
        mp.inputs['Scale'].default_value = scale
        self.link(tc.outputs[kind], mp.inputs[0])
        return mp.outputs[0]

    def noise(self, vec, scale, detail=4.0, rough=0.5, dist=0.0, lac=2.0, out='Fac'):
        n = self.N.new('ShaderNodeTexNoise')
        n.inputs['Scale'].default_value = scale
        n.inputs['Detail'].default_value = detail
        n.inputs['Roughness'].default_value = rough
        n.inputs['Distortion'].default_value = dist
        n.inputs['Lacunarity'].default_value = lac
        self.link(vec, n.inputs['Vector'])
        return n.outputs[out]

    def math(self, op, a, b=None, clamp=False):
        m = self.N.new('ShaderNodeMath'); m.operation = op; m.use_clamp = clamp
        for i, v in enumerate((a, b)):
            if v is None:
                continue
            if isinstance(v, (int, float)):
                m.inputs[i].default_value = v
            else:
                self.link(v, m.inputs[i])
        return m.outputs[0]

    def vmath(self, op, a, b=None, scale=None):
        m = self.N.new('ShaderNodeVectorMath'); m.operation = op
        for i, v in enumerate((a, b)):
            if v is None:
                continue
            if isinstance(v, tuple):
                m.inputs[i].default_value = v
            else:
                self.link(v, m.inputs[i])
        if scale is not None:
            m.inputs['Scale'].default_value = scale
        return m.outputs[0]

    def mrange(self, v, fmin, fmax, tmin, tmax, smooth=True):
        m = self.N.new('ShaderNodeMapRange')
        m.interpolation_type = 'SMOOTHSTEP' if smooth else 'LINEAR'
        m.inputs['From Min'].default_value = fmin; m.inputs['From Max'].default_value = fmax
        m.inputs['To Min'].default_value = tmin; m.inputs['To Max'].default_value = tmax
        self.link(v, m.inputs['Value'])
        return m.outputs['Result']

    def mix(self, fac, a, b):
        m = self.N.new('ShaderNodeMix'); m.data_type = 'RGBA'
        for sock, v in (('Factor', fac), ('A', a), ('B', b)):
            if isinstance(v, (tuple, list)):
                m.inputs[sock].default_value = v
            elif isinstance(v, (int, float)):
                m.inputs[sock].default_value = v
            else:
                self.link(v, m.inputs[sock])
        return m.outputs['Result']

    def ridge(self, fac, width):
        """1 where the field crosses 0.5, falling to 0 at +-width: a vein along a contour."""
        d = self.math('ABSOLUTE', self.math('SUBTRACT', fac, 0.5))
        return self.mrange(d, 0.0, width, 1.0, 0.0)

    def bump(self, height, strength, dist):
        b = self.N.new('ShaderNodeBump')
        b.inputs['Strength'].default_value = strength
        b.inputs['Distance'].default_value = dist
        self.link(height, b.inputs['Height'])
        return b.outputs[0]


# ---------------------------------------------------------------------------------------
# Stones. Colours are taken from the F/S offcut photo used for the Offcut Series.
STONES = {
    # White with soft grey drift and a few strong veins, like the stone in Rico's table photo.
    'arabescato': dict(a='#F1F0EC', b='#E4E3E0', haze='#C9CBCD', vein='#6B6F75', fine='#9EA2A8',
                       vscale=1.6, vwidth=0.010, fscale=4.2, fwidth=0.0035, warp=0.9, rough=0.11, sss=0.25),
    'carrara':    dict(a='#EDEDEA', b='#DADCDE', haze='#BFC3C8', vein='#868C94', fine='#A9AEB5',
                       vscale=2.6, vwidth=0.006, fscale=6.5, fwidth=0.003, warp=0.7, rough=0.16, sss=0.25),
    'portoro':    dict(a='#080807', b='#100F0D', haze='#1C1915', vein='#D2AC66', fine='#E9D7AA',
                       vscale=5.0, vwidth=0.012, fscale=11.0, fwidth=0.004, warp=1.2, rough=0.3, sss=0.0),
    'rosso':      dict(a='#3E0E12', b='#561A1C', haze='#6B2A28', vein='#E8D8CC', fine='#B4968C',
                       vscale=4.0, vwidth=0.010, fscale=9.0, fwidth=0.0035, warp=1.3, rough=0.3, sss=0.0),
}


def marble(name, seed=0, honed=False):
    s = STONES[name]
    m = bpy.data.materials.new(f'{name}-{seed}')
    t = NT(m)
    co = t.coords(loc=(seed * 3.1, seed * 1.7, seed * 2.3), rot=(0.2 * seed, 0.15, 0.6 + 0.4 * seed), scale=(1.0, 0.42, 1.0))
    # Domain warp: push the coordinates around with a soft noise so contours wander and fold.
    wcol = t.noise(co, 1.1, detail=3.0, rough=0.5, out='Color')
    w = t.vmath('SUBTRACT', wcol, (0.5, 0.5, 0.5))
    wco = t.vmath('ADD', co, t.vmath('SCALE', w, scale=s['warp']))
    wcol2 = t.noise(wco, 3.0, detail=4.0, rough=0.55, out='Color')
    w2 = t.vmath('SUBTRACT', wcol2, (0.5, 0.5, 0.5))
    wco2 = t.vmath('ADD', wco, t.vmath('SCALE', w2, scale=0.12))

    cloud = t.noise(wco, 9.0, detail=6.0, rough=0.6)
    col = t.mix(t.mrange(cloud, 0.3, 0.7, 0, 1), srgb(s['a']), srgb(s['b']))
    # Broad, soft grey drifts.
    haze = t.ridge(t.noise(wco, s['vscale'] * 0.6, detail=5.0, rough=0.6), 0.09)
    hazemod = t.mrange(t.noise(co, 2.0, detail=2.0), 0.35, 0.7, 0.0, 0.55)
    col = t.mix(t.math('MULTIPLY', haze, hazemod), col, srgb(s['haze']))
    # Fine hairline veins, fading in and out.
    fine = t.ridge(t.noise(wco2, s['fscale'], detail=6.0, rough=0.62), s['fwidth'])
    finemod = t.mrange(t.noise(co, 3.3, detail=2.0), 0.4, 0.65, 0.0, 0.85)
    col = t.mix(t.math('MULTIPLY', fine, finemod), col, srgb(s['fine']))
    # The strong veins.
    big_f = t.noise(wco2, s['vscale'], detail=5.0, rough=0.55, dist=0.15)
    big = t.ridge(big_f, s['vwidth'])
    bigsoft = t.ridge(big_f, s['vwidth'] * 3.5)
    bigmod = t.mrange(t.noise(co, 1.4, detail=2.0), 0.38, 0.62, 0.15, 1.0)
    col = t.mix(t.math('MULTIPLY', bigsoft, t.math('MULTIPLY', bigmod, 0.35)), col, srgb(s['haze']))
    col = t.mix(t.math('MULTIPLY', big, bigmod), col, srgb(s['vein']))
    t.link(col, t.bsdf.inputs['Base Color'])

    b = t.bsdf
    rough = 0.38 if honed else s['rough']
    rn = t.noise(co, 30.0, detail=3.0)
    t.link(t.mrange(rn, 0.3, 0.7, rough * 0.75, rough * 1.35), b.inputs['Roughness'])
    b.inputs['Specular IOR Level'].default_value = 0.5
    b.inputs['IOR'].default_value = 1.55
    if s['sss']:
        b.inputs['Subsurface Weight'].default_value = s['sss']
        b.inputs['Subsurface Radius'].default_value = (1.0, 0.85, 0.7)
        b.inputs['Subsurface Scale'].default_value = 0.0025
    # Polish ripple and tiny pits, very faint.
    pits = t.noise(co, 900.0, detail=1.0)
    h = t.math('ADD', t.math('MULTIPLY', rn, 0.3), t.mrange(pits, 0.68, 0.75, 0.0, -0.4))
    t.link(t.bump(h, 0.08 if not honed else 0.15, 0.0002), b.inputs['Normal'])
    return m


def travertine(seed=0):
    """Filled and honed vein-cut travertine: warm beige bands along the bed, small long pores."""
    m = bpy.data.materials.new(f'travertine-{seed}')
    t = NT(m)
    co = t.coords(loc=(seed * 2.0, seed * 1.3, seed * 0.7), rot=(0, 0.04, 0.0))
    wcol = t.noise(co, 2.0, detail=3.0, out='Color')
    wco = t.vmath('ADD', co, t.vmath('MULTIPLY', t.vmath('SUBTRACT', wcol, (0.5, 0.5, 0.5)), (0.05, 0.05, 0.022)))
    # Vein-cut: long, fine streaks along the bed (horizontal), in a few tones.
    s1 = t.noise(t.vmath('MULTIPLY', wco, (1.2, 1.2, 22.0)), 1.0, detail=8.0, rough=0.62)
    s2 = t.noise(t.vmath('MULTIPLY', wco, (3.0, 3.0, 110.0)), 1.0, detail=5.0, rough=0.6)
    s3 = t.noise(t.vmath('MULTIPLY', wco, (0.8, 0.8, 7.0)), 1.0, detail=3.0, rough=0.5)
    blot = t.noise(co, 5.0, detail=6.0, rough=0.6)
    col = t.mix(t.mrange(s3, 0.35, 0.65, 0, 1), srgb('#D0B58C'), srgb('#E3D1B2'))
    col = t.mix(t.mrange(blot, 0.45, 0.75, 0, 0.35), col, srgb('#C2A57C'))
    col = t.mix(t.mrange(s1, 0.5, 0.72, 0.0, 0.7), col, srgb('#BFA27A'))
    col = t.mix(t.mrange(s1, 0.25, 0.4, 0.5, 0.0), col, srgb('#EEE3CE'))
    col = t.mix(t.mrange(s2, 0.58, 0.7, 0.0, 0.5), col, srgb('#A98C66'))
    # Pores, stretched along the bed and filled a little lighter.
    pco = t.coords(loc=(seed, seed, seed), scale=(110.0, 110.0, 520.0))
    vor = t.N.new('ShaderNodeTexVoronoi'); vor.inputs['Scale'].default_value = 1.0
    t.link(pco, vor.inputs['Vector'])
    pore = t.mrange(vor.outputs['Distance'], 0.0, 0.16, 1.0, 0.0)
    gate = t.mrange(t.noise(co, 40.0, detail=2.0), 0.47, 0.55, 0.0, 1.0)
    pf = t.math('MULTIPLY', pore, gate)
    col = t.mix(t.math('MULTIPLY', pf, 0.8), col, srgb('#A88E69'))
    t.link(col, t.bsdf.inputs['Base Color'])
    t.bsdf.inputs['Roughness'].default_value = 0.5
    t.bsdf.inputs['Subsurface Weight'].default_value = 0.1
    t.bsdf.inputs['Subsurface Scale'].default_value = 0.002
    t.link(t.bump(t.math('SUBTRACT', 1.0, pf), 0.35, 0.0004), t.bsdf.inputs['Normal'])
    return m


def oak(rot_z=0.0, along='X', seed=0, tone=('#5E3E26', '#7E5636')):
    """American oak, oiled. Grain runs along the given axis (after a rotation about Z)."""
    m = bpy.data.materials.new(f'oak-{along}-{rot_z:.2f}-{seed}')
    t = NT(m)
    sc = {'X': (2.0, 60.0, 60.0), 'Y': (60.0, 2.0, 60.0), 'Z': (60.0, 60.0, 2.0)}[along]
    # Turn the coordinates first, then stretch them, so the grain follows a rail at any angle.
    tc = t.N.new('ShaderNodeTexCoord')
    vr = t.N.new('ShaderNodeVectorRotate'); vr.rotation_type = 'Z_AXIS'; vr.inputs['Angle'].default_value = -rot_z
    t.link(tc.outputs['Object'], vr.inputs['Vector'])
    mp = t.N.new('ShaderNodeMapping')
    mp.inputs['Location'].default_value = (seed * 0.37, seed * 0.11, seed * 0.53)
    mp.inputs['Scale'].default_value = sc
    t.link(vr.outputs['Vector'], mp.inputs[0])
    co = mp.outputs[0]
    w = t.vmath('ADD', co, t.vmath('SCALE', t.vmath('SUBTRACT', t.noise(co, 0.8, detail=2.0, out='Color'), (0.5, 0.5, 0.5)), scale=1.6))
    streak = t.noise(w, 1.2, detail=8.0, rough=0.7)
    rings = t.N.new('ShaderNodeTexWave'); rings.wave_type = 'BANDS'
    rings.bands_direction = {'X': 'Y', 'Y': 'X', 'Z': 'X'}[along]
    rings.inputs['Scale'].default_value = 0.35; rings.inputs['Distortion'].default_value = 3.0
    rings.inputs['Detail'].default_value = 3.0
    t.link(w, rings.inputs['Vector'])
    col = t.mix(t.mrange(streak, 0.3, 0.75, 0, 1), srgb(tone[0]), srgb(tone[1]))
    col = t.mix(t.mrange(rings.outputs['Fac'], 0.6, 1.0, 0, 0.45), col, srgb('#3E2717'))
    t.link(col, t.bsdf.inputs['Base Color'])
    t.link(t.mrange(streak, 0.3, 0.7, 0.42, 0.6), t.bsdf.inputs['Roughness'])
    pores = t.noise(t.vmath('MULTIPLY', w, (3.0, 3.0, 3.0)), 6.0, detail=2.0)
    t.link(t.bump(t.mrange(pores, 0.6, 0.7, 0, 1), 0.12, 0.0003), t.bsdf.inputs['Normal'])
    return m


def plain(name, color, rough=0.8, **extra):
    m = bpy.data.materials.new(name)
    t = NT(m)
    t.bsdf.inputs['Base Color'].default_value = srgb(color)
    t.bsdf.inputs['Roughness'].default_value = rough
    for k, v in extra.items():
        t.bsdf.inputs[k].default_value = v
    return m


def plaster(color, name='plaster', scale=1.0):
    m = bpy.data.materials.new(name)
    t = NT(m)
    co = t.coords(kind='Generated' if False else 'Object')
    n = t.noise(co, 3.0 * scale, detail=8.0, rough=0.65)
    c = srgb(color)
    dark = tuple(x * 0.9 for x in c[:3]) + (1,)
    light = tuple(min(1, x * 1.06) for x in c[:3]) + (1,)
    t.link(t.mix(t.mrange(n, 0.3, 0.7, 0, 1), dark, light), t.bsdf.inputs['Base Color'])
    t.bsdf.inputs['Roughness'].default_value = 0.92
    fine = t.noise(co, 180.0, detail=4.0)
    t.link(t.bump(t.math('ADD', fine, t.math('MULTIPLY', n, 0.5)), 0.12, 0.0006), t.bsdf.inputs['Normal'])
    return m


def boards(tone=('#C9AE8A', '#D8C2A2')):
    """Wide oak floorboards, lime washed."""
    m = bpy.data.materials.new('floor')
    t = NT(m)
    co = t.coords()
    br = t.N.new('ShaderNodeTexBrick')
    br.inputs['Scale'].default_value = 1.0
    br.inputs['Mortar Size'].default_value = 0.0015
    br.inputs['Brick Width'].default_value = 2.1
    br.inputs['Row Height'].default_value = 0.19
    br.offset = 0.37; br.offset_frequency = 1; br.squash = 1.0
    br.inputs['Color1'].default_value = srgb(tone[0]); br.inputs['Color2'].default_value = srgb(tone[1])
    br.inputs['Mortar'].default_value = srgb('#6E5B45')
    t.link(co, br.inputs['Vector'])
    gco = t.coords(scale=(1.5, 45.0, 45.0))
    streak = t.noise(gco, 1.5, detail=8.0, rough=0.7, dist=0.6)
    col = t.mix(t.mrange(streak, 0.3, 0.7, 0, 0.35), br.outputs['Color'], srgb('#A98B66'))
    t.link(col, t.bsdf.inputs['Base Color'])
    t.bsdf.inputs['Roughness'].default_value = 0.55
    t.link(t.bump(t.math('SUBTRACT', 1.0, br.outputs['Fac']), 0.5, 0.001), t.bsdf.inputs['Normal'])
    return m


def fabric(color, scale=900.0, name='fabric'):
    m = bpy.data.materials.new(name)
    t = NT(m)
    co = t.coords()
    w = t.N.new('ShaderNodeTexWave'); w.inputs['Scale'].default_value = scale; w.wave_profile = 'SIN'
    t.link(co, w.inputs['Vector'])
    w2 = t.N.new('ShaderNodeTexWave'); w2.inputs['Scale'].default_value = scale; w2.bands_direction = 'Y'
    t.link(co, w2.inputs['Vector'])
    n = t.noise(co, 40.0, detail=6.0)
    c = srgb(color)
    t.link(t.mix(t.mrange(n, 0.3, 0.7, 0, 1), tuple(x * 0.88 for x in c[:3]) + (1,), c), t.bsdf.inputs['Base Color'])
    t.bsdf.inputs['Roughness'].default_value = 1.0
    t.bsdf.inputs['Sheen Weight'].default_value = 0.6
    t.link(t.bump(t.math('ADD', w.outputs['Fac'], w2.outputs['Fac']), 0.3, 0.0008), t.bsdf.inputs['Normal'])
    return m


def ceramic(color, rough=0.45, name='ceramic'):
    m = bpy.data.materials.new(name)
    t = NT(m)
    co = t.coords()
    n = t.noise(co, 25.0, detail=6.0)
    c = srgb(color)
    t.link(t.mix(t.mrange(n, 0.3, 0.75, 0, 1), tuple(x * 0.9 for x in c[:3]) + (1,), c), t.bsdf.inputs['Base Color'])
    t.bsdf.inputs['Roughness'].default_value = rough
    speck = t.noise(co, 400.0, detail=1.0)
    t.link(t.bump(t.mrange(speck, 0.7, 0.75, 0, 1), 0.1, 0.0003), t.bsdf.inputs['Normal'])
    return m


def mirror_glass():
    m = bpy.data.materials.new('mirror')
    t = NT(m)
    t.bsdf.inputs['Base Color'].default_value = srgb('#E8EBE8')
    t.bsdf.inputs['Metallic'].default_value = 1.0
    t.bsdf.inputs['Roughness'].default_value = 0.015
    return m


def wax(name='wax'):
    m = bpy.data.materials.new(name)
    t = NT(m)
    t.bsdf.inputs['Base Color'].default_value = srgb('#F2EBDD')
    t.bsdf.inputs['Roughness'].default_value = 0.4
    t.bsdf.inputs['Subsurface Weight'].default_value = 0.6
    t.bsdf.inputs['Subsurface Radius'].default_value = (1.0, 0.7, 0.45)
    t.bsdf.inputs['Subsurface Scale'].default_value = 0.008
    return m


def flame_mat():
    m = bpy.data.materials.new('flame')
    m.use_nodes = True
    N, L = m.node_tree.nodes, m.node_tree.links
    N.clear()
    o = N.new('ShaderNodeOutputMaterial')
    e = N.new('ShaderNodeEmission'); e.inputs['Color'].default_value = srgb('#FFB25A'); e.inputs['Strength'].default_value = 60
    L.new(e.outputs[0], o.inputs[0])
    return m


# ---------------------------------------------------------------------------------------
# Geometry. Builders take millimetres; meshes are built in world position, origin at 0.
class Scene:
    def __init__(self):
        self.objs = []

    def _obj(self, bm, mat, bevel=0.0, name='part', seg=3, angle=35, smooth=True):
        me = bpy.data.meshes.new(name)
        bm.to_mesh(me); bm.free()
        ob = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(ob)
        if mat is not None:
            ob.data.materials.append(mat)
        if bevel:
            mod = ob.modifiers.new('bevel', 'BEVEL')
            mod.width = bevel * MM; mod.segments = seg; mod.limit_method = 'ANGLE'
            mod.angle_limit = math.radians(angle); mod.harden_normals = False
        if smooth:
            for p in ob.data.polygons:
                p.use_smooth = True
            mod = ob.modifiers.new('wn', 'WEIGHTED_NORMAL'); mod.keep_sharp = True
        self.objs.append(ob)
        return ob

    def box(self, x0, y0, z0, x1, y1, z1, mat, bevel=1.2, rz=0.0, about=(0, 0), taper=None, **kw):
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1.0)
        for v in bm.verts:
            fx, fy, fz = v.co.x + .5, v.co.y + .5, v.co.z + .5
            x = x0 + (x1 - x0) * fx; y = y0 + (y1 - y0) * fy; z = z0 + (z1 - z0) * fz
            if taper and fz < 0.5:   # shrink the bottom face towards its centre
                cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
                x = cx + (x - cx) * taper; y = cy + (y - cy) * taper
            v.co = Vector((x * MM, y * MM, z * MM))
        if rz:
            bmesh.ops.rotate(bm, verts=bm.verts, cent=Vector((about[0] * MM, about[1] * MM, 0)),
                             matrix=Matrix.Rotation(rz, 3, 'Z'))
        return self._obj(bm, mat, bevel, **kw)

    def lathe(self, prof, mat, cx=0, cy=0, z=0, n=128, bevel=0.0, **kw):
        """Profile [(r, z)] from axis outwards and back, spun about a vertical axis."""
        bm = bmesh.new()
        verts = [bm.verts.new((r * MM, 0, zz * MM)) for r, zz in prof]
        edges = [bm.edges.new((verts[i], verts[i + 1])) for i in range(len(verts) - 1)]
        bmesh.ops.spin(bm, geom=verts + edges, cent=(0, 0, 0), axis=(0, 0, 1), angle=math.tau, steps=n, use_duplicate=False)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
        bmesh.ops.translate(bm, verts=bm.verts, vec=Vector((cx * MM, cy * MM, z * MM)))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        return self._obj(bm, mat, bevel, **kw)

    def prism(self, poly, z0, z1, mat, bevel=0.0, axis='Z', **kw):
        """Polygon [(u, v)] extruded. axis Z: poly in x-y; axis X: poly in y-z along x; Y: poly in x-z along y."""
        bm = bmesh.new()
        def p3(u, v, w):
            if axis == 'Z':
                return (u * MM, v * MM, w * MM)
            if axis == 'X':
                return (w * MM, u * MM, v * MM)
            return (u * MM, w * MM, v * MM)
        vs = [bm.verts.new(p3(u, v, z0)) for u, v in poly]
        f = bm.faces.new(vs)
        r = bmesh.ops.extrude_face_region(bm, geom=[f])
        nv = [e for e in r['geom'] if isinstance(e, bmesh.types.BMVert)]
        d = Vector(p3(0, 0, z1)) - Vector(p3(0, 0, z0))
        bmesh.ops.translate(bm, verts=nv, vec=d)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        return self._obj(bm, mat, bevel, **kw)


def arc(cx, cz, r, a0, a1, n=8):
    return [(cx + r * math.cos(a0 + (a1 - a0) * i / n), cz + r * math.sin(a0 + (a1 - a0) * i / n)) for i in range(n + 1)]


# ---------------------------------------------------------------------------------------
# The four pieces. All sizes in millimetres. Origin: centre of footprint on the floor.

def table(S, ox=0, oy=0, seed=0, top='arabescato'):
    """Cross Table: round coffee table. 20 mm slab top with a 40 mm laminated edge, rounded,
    on a solid oak base of four tapered legs joined by two low crossed stretchers (half lapped)
    and a crossed frame under the top."""
    R, H, T = 450, 400, 40
    e = 9
    prof = [(0, H)] + [(R - e + x, z) for x, z in arc(0, H - e, e, math.pi / 2, 0, 10)][:-1]
    prof += [(R, H - T + e)] + [(R - e + x, z) for x, z in arc(0, H - T + e, e, 0, -math.pi / 2, 10)][1:]
    prof += [(0, H - T)]
    S.lathe(prof, marble(top, seed), cx=ox, cy=oy, n=192)
    a = math.radians(45)
    leg_r = 300
    leg = 46
    for k in range(4):
        ang = a + k * math.pi / 2
        x, y = ox + leg_r * math.cos(ang), oy + leg_r * math.sin(ang)
        S.box(x - leg / 2, y - leg / 2, 0, x + leg / 2, y + leg / 2, H - T, oak(0, 'Z', seed + k), bevel=1.5, taper=0.8,
              rz=ang - a, about=(x, y))
    # Crossed stretchers: low (40 deep) and under the top (60 deep), 30 wide, along the diagonals.
    for i, ang in enumerate((a, a + math.pi / 2)):
        for z0, z1 in ((70, 110), (H - T - 62, H - T - 2)):
            z1 -= 0.6 * i   # the second rail of each half lap sits a hair lower, so the faces don't fight
            L = leg_r - leg * 0.3
            S.box(ox - L, oy - 15, z0, ox + L, oy + 15, z1, oak(ang, 'X', seed + 7), bevel=1.2, rz=ang, about=(ox, oy))


def mirror(S, ox=0, wall_y=0, z=820, seed=0, stone='rosso'):
    """Ledge Mirror: a 700 mm round mirror resting in a slot along a solid stone ledge.
    Ledge 640 x 125 x 50, front rounded to a half round. Mirror stands 22 mm off the wall
    on a hidden ply backer. z is the ledge's top."""
    W, D, Ht = 660, 140, 70
    r = Ht / 2
    # Ledge profile in y-z (y from the wall outwards is negative), extruded along x.
    prof = [(wall_y, z - Ht), (wall_y - (D - r), z - Ht)] + \
        [(wall_y - (D - r) - r * math.cos(t), z - r + r * math.sin(t)) for t in [-math.pi / 2 + math.pi * i / 16 for i in range(17)]][1:] + \
        [(wall_y, z)]
    # Fix orientation: arc goes from bottom to top around the front.
    prof = [(wall_y, z - Ht), (wall_y - (D - r), z - Ht)]
    for i in range(1, 17):
        t = -math.pi / 2 + math.pi * i / 16
        prof.append((wall_y - (D - r) - r * math.cos(t), z - r + r * math.sin(t)))
    prof.append((wall_y, z))
    S.prism(prof, ox - W / 2, ox + W / 2, marble(stone, seed), bevel=2.0, axis='X')
    # Mirror disc: 700 diameter, 5 thick, lower edge sitting 12 mm into the ledge's slot.
    R = 350
    cy = wall_y - 22 - 2.5
    cz = z - 12 + R
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=192, radius1=R * MM, radius2=R * MM, depth=5 * MM)
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, 'X'))
    bmesh.ops.translate(bm, verts=bm.verts, vec=Vector((ox * MM, cy * MM, cz * MM)))
    ob = S._obj(bm, mirror_glass(), bevel=1.0, angle=60)
    edge = plain('glass-edge', '#9FB5A8', 0.2)
    ob.data.materials.append(edge)
    # Backer, set in so it hides behind the glass.
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=96, radius1=(R - 40) * MM, radius2=(R - 40) * MM, depth=20 * MM)
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, 'X'))
    bmesh.ops.translate(bm, verts=bm.verts, vec=Vector((ox * MM, (wall_y - 11) * MM, cz * MM)))
    S._obj(bm, plain('backer', '#222222', 0.8))
    return cz


def fluted_section(w, d, flute=22, land=4, depth=4.0, edge=8, n_arc=8):
    """Square-ish section with half-round flutes on all four faces, corners eased."""
    def face(length):
        usable = length - 2 * edge
        n = int((usable + land) // (flute + land))
        span = n * flute + (n - 1) * land
        start = (length - span) / 2
        rr = ((flute / 2) ** 2 + depth ** 2) / (2 * depth)
        pts = [(0, 0)]
        u = start
        for i in range(n):
            pts.append((u, 0))
            for j in range(1, n_arc):
                tt = j / n_arc
                xx = u + flute * tt
                dx = xx - (u + flute / 2)
                dd = math.sqrt(max(rr * rr - dx * dx, 0)) - (rr - depth)
                pts.append((xx, dd))
            pts.append((u + flute, 0))
            u += flute + land
        pts.append((length, 0))
        return pts
    out = []
    c = 2.0  # corner chamfer
    corners = [(-w / 2, -d / 2), (w / 2, -d / 2), (w / 2, d / 2), (-w / 2, d / 2)]
    for k in range(4):
        (x0, y0), (x1, y1) = corners[k], corners[(k + 1) % 4]
        L = math.hypot(x1 - x0, y1 - y0)
        ux, uy = (x1 - x0) / L, (y1 - y0) / L
        nx, ny = uy, -ux  # outward normal is to the right of travel (counter-clockwise loop)
        for (s, dpt) in face(L):
            if s < c or s > L - c:
                continue
            out.append((x0 + ux * s - nx * dpt, y0 + uy * s - ny * dpt))
        out.append((x1 - ux * c, y1 - uy * c)) if False else None
    # Close corners with chamfer points.
    res = []
    for k in range(4):
        (x0, y0), (x1, y1) = corners[k], corners[(k + 1) % 4]
        L = math.hypot(x1 - x0, y1 - y0)
        ux, uy = (x1 - x0) / L, (y1 - y0) / L
        nx, ny = uy, -ux
        res.append((x0 + ux * c, y0 + uy * c))
        for (s, dpt) in face(L)[1:-1]:
            if c < s < L - c:
                res.append((x0 + ux * s - nx * dpt, y0 + uy * s - ny * dpt))
        res.append((x1 - ux * c, y1 - uy * c))
    return res


def podium(S, ox=0, oy=0, w=300, h=900, seed=0, rz=0.0):
    """Fluted Podium: a mitred box in 30 mm travertine with half-round flutes on all four faces,
    plain top. Tall 300 x 300 x 900, low 400 x 400 x 450."""
    sec = fluted_section(w, w)
    if rz:
        cs, sn = math.cos(rz), math.sin(rz)
        sec = [(x * cs - y * sn, x * sn + y * cs) for x, y in sec]
    sec = [(ox + x, oy + y) for x, y in sec]
    ob = S.prism(sec, 0, h, travertine(seed), bevel=1.2, angle=50)
    return ob


def candle_stack(S, ox=0, oy=0, z=0, seed=0, kind='tall', lit=False):
    """Stack Candle Holder: discs core-drilled from offcuts, stacked and bonded, stones alternating.
    Tall: four discs, 100 to 52 diameter, 80 high, with a taper socket. Low: two discs for a pillar."""
    stones = ['carrara', 'portoro']
    if kind == 'tall':
        dias = [100, 84, 68, 52]
    else:
        dias = [150, 122]
    zz = z
    for i, d in enumerate(dias):
        r = d / 2
        top = zz + 20
        if kind == 'tall' and i == len(dias) - 1:
            prof = [(11.5, top - 18), (r, top - 18 - 2)]
            prof = [(11.5, top - 18), (11.5, top), (r, top), (r, zz), (0.01, zz), (0.01, top - 18)]
            prof = [(0.01, top - 18), (11.5, top - 18), (11.5, top), (r, top), (r, zz), (0.01, zz)]
            # spin expects axis-out order; reverse for consistent normals
            prof = [(0.0, zz), (r, zz), (r, top), (11.5, top), (11.5, top - 18), (0.0, top - 18)]
        else:
            prof = [(0.0, zz), (r, zz), (r, top), (0.0, top)]
        S.lathe(prof, marble(stones[i % 2], seed * 5 + i), cx=ox, cy=oy, n=128, bevel=1.2, angle=40)
        zz = top
    wx = wax()
    if kind == 'tall':
        S.lathe([(0, zz - 18), (11, zz - 18), (11, zz + 230), (9, zz + 236), (0, zz + 238)], wx, cx=ox, cy=oy, n=64)
        wick_z = zz + 238
    else:
        S.lathe([(0, zz), (37.5, zz), (37.5, zz + 92), (35, zz + 96), (33, zz + 94), (0, zz + 94)], wx, cx=ox, cy=oy, n=96)
        wick_z = zz + 94
    S.lathe([(0, wick_z - 1), (0.8, wick_z - 1), (0.8, wick_z + 9), (0, wick_z + 10)], plain('wick', '#1E1A16', 0.9), cx=ox, cy=oy, n=12)
    if lit:
        S.lathe([(0, wick_z + 4), (3.2, wick_z + 9), (3.6, wick_z + 14), (2.4, wick_z + 22), (0, wick_z + 30)], flame_mat(), cx=ox, cy=oy, n=24)
        pl = bpy.data.lights.new('flame', 'POINT'); pl.energy = 1.2; pl.color = srgb('#FFB060')[:3]; pl.shadow_soft_size = 0.004
        o = bpy.data.objects.new('flame', pl); bpy.context.scene.collection.objects.link(o)
        o.location = Vector((ox * MM, oy * MM, (wick_z + 16) * MM))
    return zz


# ---------------------------------------------------------------------------------------
# Props

def book(S, x, y, z, w, d, t, cover, rz=0.0):
    S.box(x - w / 2, y - d / 2, z, x + w / 2, y + d / 2, z + t, plain('cover', cover, 0.6), bevel=1.2, rz=rz, about=(x, y))
    S.box(x - w / 2 + 4, y - d / 2 - 0.5, z + 1.6, x + w / 2 - 0.5, y + d / 2 - 4, z + t - 1.6, plain('pages', '#EEE8DA', 0.9),
          bevel=0.3, rz=rz, about=(x, y))
    return z + t


def vase(S, x, y, z, h=260, color='#D9D2C4'):
    r = h * 0.28
    prof = [(0, z), (r * 0.62, z), (r * 0.66, z + 3)]
    for i in range(1, 13):
        tt = i / 12
        rr = r * (0.66 + 0.42 * math.sin(math.pi * tt * 0.9))
        prof.append((rr, z + 3 + tt * h * 0.72))
    prof += [(r * 0.38, z + h * 0.86), (r * 0.34, z + h * 0.97), (r * 0.42, z + h), (r * 0.32, z + h), (r * 0.27, z + h * 0.9)]
    S.lathe(prof, ceramic(color, 0.6, 'vase'), cx=x, cy=y, n=96, bevel=0)


def bowl(S, x, y, z, d=200, color='#3B3A36'):
    r = d / 2
    prof = [(0, z), (r * 0.4, z), (r * 0.45, z + 4)] + [(r * (0.45 + 0.55 * math.sin(math.pi / 2 * i / 10)), z + 4 + 50 * (1 - math.cos(math.pi / 2 * i / 10))) for i in range(1, 11)]
    prof += [(r - 4, z + 54)] + [(r * (0.97 - 0.55 * math.sin(math.pi / 2 * i / 10)), z + 54 - 46 * (1 - math.cos(math.pi / 2 * i / 10))) for i in range(1, 11)] + [(0, z + 10)]
    S.lathe(prof, ceramic(color, 0.35, 'bowl'), cx=x, cy=y, n=96)


def stem(S, x, y, z, h, lean=0.1, leaf='#5C6B45'):
    """A dried branch: a thin bent tube with a few small leaves."""
    pts = []
    for i in range(13):
        t = i / 12
        pts.append(Vector(((x + math.sin(t * 1.6) * lean * h * 0.6) * MM, (y + t * lean * h * 0.2) * MM, (z + t * h) * MM)))
    cu = bpy.data.curves.new('stem', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 0.0016
    sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
    for p, v in zip(sp.points, pts):
        p.co = (*v, 1)
    ob = bpy.data.objects.new('stem', cu); bpy.context.scene.collection.objects.link(ob)
    ob.data.materials.append(plain('stem', '#6B5A44', 0.8))
    lm = plain('leaf', leaf, 0.6, **{'Subsurface Weight': 0.0})
    for i in range(3, 13):
        p = pts[i]
        for side in (-1, 1):
            bm = bmesh.new()
            L, W = 26, 9
            vs = [bm.verts.new(v) for v in ((0, 0, 0), (L * 0.5 * MM, W / 2 * MM, 0), (L * MM, 0, 0), (L * 0.5 * MM, -W / 2 * MM, 0))]
            bm.faces.new(vs)
            ang = side * (0.9 + 0.15 * i) + i * 0.7
            bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(-0.6, 3, 'Y'))
            bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(ang, 3, 'Z'))
            bmesh.ops.translate(bm, verts=bm.verts, vec=p)
            me = bpy.data.meshes.new('leaf'); bm.to_mesh(me); bm.free()
            lo = bpy.data.objects.new('leaf', me); bpy.context.scene.collection.objects.link(lo)
            lo.data.materials.append(lm)


def rug(S, x, y, w, d, color='#A8977C'):
    S.box(x - w / 2, y - d / 2, 0, x + w / 2, y + d / 2, 9, fabric(color, 1400.0, 'rug'), bevel=3, seg=2)


# ---------------------------------------------------------------------------------------
# Sets and lighting

def scene_setup(samples, res, quick):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = samples
    sc.cycles.use_adaptive_sampling = True
    sc.cycles.adaptive_threshold = 0.015
    sc.cycles.use_denoising = True
    sc.cycles.denoiser = 'OPENIMAGEDENOISE'
    sc.cycles.max_bounces = 10
    sc.cycles.diffuse_bounces = 4
    sc.cycles.glossy_bounces = 6
    sc.cycles.transmission_bounces = 6
    sc.cycles.caustics_reflective = False
    sc.cycles.caustics_refractive = False
    sc.cycles.blur_glossy = 1.0
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.render.resolution_percentage = 100
    sc.view_settings.view_transform = 'AgX'
    sc.view_settings.look = 'AgX - Base Contrast'
    sc.render.image_settings.file_format = 'PNG'
    return sc


def world(color='#E9ECEF', strength=0.2):
    sc = bpy.context.scene
    w = bpy.data.worlds.new('w'); sc.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes['Background']
    bg.inputs['Color'].default_value = srgb(color); bg.inputs['Strength'].default_value = strength


def area(loc, target, size, energy, color='#FFFFFF', shape='DISK', visible=False, size_y=None, glossy=True):
    ld = bpy.data.lights.new('a', 'AREA'); ld.shape = shape; ld.size = size; ld.energy = energy
    if size_y:
        ld.size_y = size_y
    ld.color = srgb(color)[:3]
    o = bpy.data.objects.new('a', ld); bpy.context.scene.collection.objects.link(o)
    o.location = Vector(loc)
    o.rotation_euler = (Vector(target) - o.location).to_track_quat('-Z', 'Y').to_euler()
    o.visible_camera = visible
    o.visible_glossy = glossy
    return o


def sun(direction, energy=3.0, angle=1.2, color='#FFF1DC'):
    ld = bpy.data.lights.new('sun', 'SUN'); ld.energy = energy; ld.angle = math.radians(angle)
    ld.color = srgb(color)[:3]
    o = bpy.data.objects.new('sun', ld); bpy.context.scene.collection.objects.link(o)
    o.rotation_euler = (-Vector(direction)).to_track_quat('-Z', 'Y').to_euler()
    return o


def camera(loc, target, lens=70, shift_y=0.0, dof=None):
    sc = bpy.context.scene
    cd = bpy.data.cameras.new('cam'); cd.lens = lens; cd.shift_y = shift_y
    cd.sensor_width = 36
    if dof:
        cd.dof.use_dof = True; cd.dof.aperture_fstop = dof[1]
    cam = bpy.data.objects.new('cam', cd); sc.collection.objects.link(cam); sc.camera = cam
    cam.location = Vector(loc)
    cam.rotation_euler = (Vector(target) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    if dof:
        cd.dof.focus_distance = (Vector(dof[0]) - cam.location).length
    return cam


def cyclorama(S, color, width=16000, depth=8000, height=5000, rad=900, y_back=1200):
    """Seamless paper: floor running back into a wall with a large radius cove."""
    prof = [(-depth, 0), (y_back - rad, 0)]
    for i in range(1, 16):
        t = i / 16 * math.pi / 2
        prof.append((y_back - rad + rad * math.sin(t), rad - rad * math.cos(t)))
    prof += [(y_back, rad), (y_back, height)]
    bm = bmesh.new()
    row0 = [bm.verts.new((-width / 2 * MM, y * MM, z * MM)) for y, z in prof]
    row1 = [bm.verts.new((width / 2 * MM, y * MM, z * MM)) for y, z in prof]
    for i in range(len(prof) - 1):
        bm.faces.new([row0[i], row0[i + 1], row1[i + 1], row1[i]])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = S._obj(bm, plaster(color, 'paper', 0.6), smooth=True)
    for f in ob.data.polygons:
        f.use_smooth = True
    return ob


def studio(S, field, key=(-1.6, -1.9, 2.2), key_size=1.6, key_energy=420, sun_dir=None, sun_energy=0.0, y_back=1200):
    cyclorama(S, field, y_back=y_back)
    world('#EDEBE6', 0.25)
    area(key, (0, 0, 0.3), key_size, key_energy, '#FFF4E6')
    area((2.4, -1.2, 1.2), (0, 0, 0.3), 2.5, 70, '#EEF2FF')
    area((0.4, 1.1, 2.6), (0, 0, 0.3), 1.2, 60, '#FFFFFF')
    if sun_dir:
        sun(sun_dir, sun_energy, 1.5)
        window_gobo(sun_dir)


def window_gobo(sun_dir, centre=(0, 0, 0.6), dist=2.6, pane=(0.42, 0.62), cols=2, rows=2, bar=0.05):
    """Occluders between the sun and the set, invisible to camera, so the sun throws a window shadow."""
    d = Vector(sun_dir).normalized()
    c = Vector(centre) + d * dist
    q = (-d).to_track_quat('-Z', 'Y')
    W = cols * pane[0] + (cols + 1) * bar
    H = rows * pane[1] + (rows + 1) * bar
    big = 6.0
    parts = [(-big, -big, -W / 2, big), (W / 2, -big, big, big), (-W / 2, H / 2, W / 2, big), (-W / 2, -big, W / 2, -H / 2)]
    for i in range(1, cols):
        x = -W / 2 + i * (pane[0] + bar)
        parts.append((x, -H / 2, x + bar, H / 2))
    for j in range(1, rows):
        y = -H / 2 + j * (pane[1] + bar)
        parts.append((-W / 2, y, W / 2, y + bar))
    for x0, y0, x1, y1 in parts:
        bm = bmesh.new()
        vs = [bm.verts.new(v) for v in ((x0, y0, 0), (x1, y0, 0), (x1, y1, 0), (x0, y1, 0))]
        bm.faces.new(vs)
        me = bpy.data.meshes.new('gobo'); bm.to_mesh(me); bm.free()
        o = bpy.data.objects.new('gobo', me); bpy.context.scene.collection.objects.link(o)
        o.matrix_world = Matrix.Translation(c) @ q.to_matrix().to_4x4()
        o.visible_camera = False; o.visible_glossy = False; o.visible_diffuse = False
        o.data.materials.append(plain('gobo', '#000000', 1.0))


def room(S, wall='#E6DDD0', floor=True, width=5200, depth=5200, back=1500, height=3000, window=None, front_wall=True):
    """A room: floor, back wall at y=back, side walls, an optional wall behind the camera, no ceiling."""
    if floor:
        S.box(-width / 2, back - depth, -20, width / 2, back, 0, boards(), bevel=0, smooth=False)
    pm = plaster(wall, 'wall')
    S.box(-width / 2, back, 0, width / 2, back + 120, height, pm, bevel=0, smooth=False)
    # Skirting.
    S.box(-width / 2, back - 14, 0, width / 2, back, 90, plaster(wall, 'skirting', 3.0), bevel=1.0)
    S.box(width / 2, back - depth, 0, width / 2 + 120, back, height, pm, bevel=0, smooth=False)
    if front_wall:
        S.box(-width / 2, back - depth - 120, 0, width / 2, back - depth, height, pm, bevel=0, smooth=False)
    # Left wall with a tall window opening (x = -width/2).
    x0, x1 = -width / 2 - 120, -width / 2
    if window:
        wy0, wy1, wz0, wz1 = window
        for y0, y1, z0, z1 in ((back - depth, wy0, 0, height), (wy1, back, 0, height), (wy0, wy1, 0, wz0), (wy0, wy1, wz1, height)):
            S.box(x0, y0, z0, x1, y1, z1, pm, bevel=0, smooth=False)
        frame = plain('frame', '#F1EEE8', 0.5)
        my = (wy0 + wy1) / 2
        S.box(x0 + 40, my - 22, wz0, x0 + 80, my + 22, wz1, frame, bevel=1)
        for zz in (wz0 + (wz1 - wz0) * 0.62,):
            S.box(x0 + 40, wy0, zz - 22, x0 + 80, wy1, zz + 22, frame, bevel=1)
    else:
        S.box(x0, back - depth, 0, x1, back, height, pm, bevel=0, smooth=False)


# ---------------------------------------------------------------------------------------
# Shots. Each returns nothing; it builds the scene, camera and lights.
FIELD = {'table': '#6F8791', 'mirror': '#D7BCB2', 'podium': '#7F8266', 'candle': '#D6C2A1', 'group': '#C9A27F'}


def shot_table_studio(S):
    studio(S, FIELD['table'], key=(-1.8, -2.0, 2.6), key_energy=520)
    table(S, seed=1)
    book(S, -150, -90, 400, 240, 310, 22, '#2F3A3A', rz=0.25)
    book(S, -145, -95, 422, 210, 270, 16, '#C9B79A', rz=0.18)
    bowl(S, 160, 110, 400, 180, '#2A2926')
    camera((1.55, -2.3, 1.05), (0, 0, 0.23), lens=70)


def shot_table_low(S):
    studio(S, FIELD['table'], key=(-2.0, -1.4, 2.0), key_energy=480, sun_dir=(-1.0, -0.6, 0.7), sun_energy=2.2)
    table(S, seed=1)
    vase(S, 120, 60, 400, 210, '#E3DACB')
    stem(S, 125, 60, 560, 380, 0.25)
    stem(S, 110, 70, 560, 330, -0.2)
    camera((-0.35, -3.0, 0.5), (0, 0, 0.36), lens=85)


def shot_table_detail(S):
    studio(S, FIELD['table'], key=(-1.4, -1.6, 1.8), key_energy=380)
    table(S, seed=1)
    camera((0.62, -0.78, 0.62), (0.22, -0.30, 0.33), lens=90, dof=((0.27, -0.33, 0.35), 4.0))


def shot_table_room(S):
    bpy.context.scene.view_settings.exposure = -0.7
    room(S, wall='#E9E1D4', window=(250, 1350, 350, 2600))
    sun((-1.0, -0.55, 0.55), 4.0, 0.6)
    world('#D9E3EE', 0.6)
    area((-1.5, -1.8, 2.6), (0, 0, 0.3), 2.5, 160, '#FFF2E2')
    area((1.8, -1.8, 2.2), (0, 0.5, 0.6), 3.0, 90, '#F0F3FF')
    rug(S, 0, 0, 2000, 1500)
    table(S, seed=1)
    book(S, -170, 40, 400, 250, 320, 26, '#7A8B6A', rz=-0.3)
    vase(S, 140, -80, 400, 240, '#2E2D2A')
    stem(S, 140, -80, 580, 420, 0.2)
    podium(S, 1250, 1150, 300, 900, seed=2)
    vase(S, 1250, 1150, 900, 200, '#E7DFD1')
    camera((1.15, -1.6, 0.82), (0.05, 0.3, 0.36), lens=35)

def mirror_set(S, wallc, objects=True, win_x=(-2600, -900)):
    S.box(-4000, 0, 0, 4000, 120, 3200, plaster(wallc, 'wall'), bevel=0, smooth=False)
    S.box(-4000, -4200, -20, 4000, 0, 0, plaster(wallc, 'floor', 0.7), bevel=0, smooth=False)
    S.box(-4000, -4300, 0, 4000, -4200, 3200, plaster('#E8DDD6', 'reflector'), bevel=0, smooth=False)
    # A window on the wall behind the camera, seen only in the mirror.
    win = bpy.data.materials.new('window'); win.use_nodes = True
    nn = win.node_tree.nodes; nn.clear()
    em = nn.new('ShaderNodeEmission'); em.inputs['Color'].default_value = srgb('#F4F1EA'); em.inputs['Strength'].default_value = 2.5
    oo = nn.new('ShaderNodeOutputMaterial'); win.node_tree.links.new(em.outputs[0], oo.inputs[0])
    wx0, wx1 = win_x
    w = S.box(wx0, -4195, 500, wx1, -4190, 2700, win, bevel=0, smooth=False)
    w.visible_camera = False; w.visible_diffuse = False
    mx = (wx0 + wx1) / 2
    S.box(mx - 40, -4189, 500, mx + 40, -4180, 2700, plain('mullion', '#E0DAD0', 0.6), bevel=0, smooth=False)
    S.box(wx0, -4189, 1500, wx1, -4180, 1580, plain('mullion', '#E0DAD0', 0.6), bevel=0, smooth=False)
    world('#EDE6E2', 0.3)
    if objects:
        podium(S, -1300, -1600, 300, 900, seed=6)
        vase(S, -1300, -1600, 900, 240, '#2E2D2A')


def shot_mirror_studio(S):
    mirror_set(S, FIELD['mirror'])
    area((-1.4, -1.8, 2.4), (0, 0, 1.1), 1.6, 380, '#FFF3E4', glossy=False)
    area((1.6, -2.2, 1.4), (0, 0, 1.0), 2.2, 110, '#F3F4FF', glossy=False)
    area((0, -2.5, 2.6), (0, -4.2, 1.4), 2.0, 200, '#FFF6EC', glossy=False)
    sun((-1.0, -0.8, 0.9), 2.0, 1.5)
    window_gobo((-1.0, -0.8, 0.9), centre=(0, 0, 1.2), dist=2.2)
    mirror(S, ox=0, wall_y=0, z=820, seed=2)
    candle_stack(S, ox=-200, oy=-70, z=820, seed=1, kind='tall')
    camera((0.95, -2.35, 1.1), (0, 0, 1.08), lens=60)

def shot_mirror_front(S):
    mirror_set(S, FIELD['mirror'], win_x=(-1300, 500))
    area((-1.2, -2.0, 2.4), (0, 0, 1.1), 1.6, 380, '#FFF3E4', glossy=False)
    area((1.6, -2.2, 1.4), (0, 0, 1.0), 2.2, 110, '#F3F4FF', glossy=False)
    area((0, -2.5, 2.6), (0, -4.2, 1.4), 2.0, 200, '#FFF6EC', glossy=False)
    mirror(S, ox=0, wall_y=0, z=820, seed=2)
    candle_stack(S, ox=190, oy=-70, z=820, seed=2, kind='low')
    camera((-0.05, -2.6, 1.12), (0, 0, 1.08), lens=55)

def shot_mirror_detail(S):
    mirror_set(S, FIELD['mirror'])
    area((-1.0, -1.2, 1.8), (0.1, 0, 0.82), 1.2, 260, '#FFF3E4', glossy=False)
    area((1.2, -1.6, 1.0), (0, 0, 0.8), 1.6, 70, '#F3F4FF', glossy=False)
    area((0, -2.5, 2.6), (0, -4.2, 1.4), 2.0, 200, '#FFF6EC', glossy=False)
    mirror(S, ox=0, wall_y=0, z=820, seed=2)
    candle_stack(S, ox=150, oy=-70, z=820, seed=2, kind='low')
    camera((0.78, -0.95, 1.18), (0.1, -0.05, 0.9), lens=70, dof=((0.15, -0.12, 0.8), 8.0))

def shot_mirror_room(S):
    bpy.context.scene.view_settings.exposure = -0.7
    room(S, wall='#DCCFC2', window=(300, 1350, 300, 2600))
    sun((-1.0, -0.5, 0.5), 3.5, 0.6)
    world('#D9E3EE', 0.6)
    area((-1.2, -2.0, 2.6), (0, 1.0, 0.8), 2.5, 160, '#FFF2E2', glossy=False)
    area((1.8, -1.4, 2.2), (0, 1.2, 0.8), 3.0, 80, '#F0F3FF', glossy=False)
    mirror(S, ox=0, wall_y=1500, z=900, seed=2)
    win = bpy.data.materials.new('window'); win.use_nodes = True
    nn = win.node_tree.nodes; nn.clear()
    em = nn.new('ShaderNodeEmission'); em.inputs['Color'].default_value = srgb('#F4F1EA'); em.inputs['Strength'].default_value = 2.0
    oo = nn.new('ShaderNodeOutputMaterial'); win.node_tree.links.new(em.outputs[0], oo.inputs[0])
    w = S.box(-900, -3690, 600, 700, -3685, 2600, win, bevel=0, smooth=False)
    w.visible_camera = False; w.visible_diffuse = False
    S.box(-140, -3684, 600, -60, -3675, 2600, plain('mullion', '#E0DAD0', 0.6), bevel=0, smooth=False)
    S.box(-900, -3684, 1700, 700, -3675, 1780, plain('mullion', '#E0DAD0', 0.6), bevel=0, smooth=False)
    bench_oak = oak(0, 'X', 9)
    S.box(-600, 1120, 400, 600, 1460, 440, bench_oak, bevel=2)
    for x in (-540, 480):
        S.box(x, 1150, 0, x + 60, 1430, 400, oak(0, 'Z', 10), bevel=2)
    candle_stack(S, ox=-300, oy=1290, z=440, seed=3, kind='low', lit=True)
    book(S, 250, 1290, 440, 220, 290, 24, '#B78A73', rz=0.1)
    podium(S, 1000, 1200, 400, 450, seed=5)
    bowl(S, 1000, 1200, 450, 220, '#E9E2D6')
    camera((0.35, -1.1, 1.12), (0.05, 1.4, 0.92), lens=35)

def shot_podium_studio(S):
    studio(S, FIELD['podium'], key=(-1.8, -1.8, 2.6), key_energy=520, sun_dir=(-1.0, -0.5, 0.75), sun_energy=2.5)
    podium(S, -230, 120, 300, 900, seed=1)
    podium(S, 230, -60, 400, 450, seed=2)
    vase(S, -230, 120, 900, 230, '#E8E0D2')
    stem(S, -230, 120, 1080, 420, 0.3, '#6E7B4E')
    bowl(S, 230, -60, 450, 220, '#2E2D2A')
    camera((1.25, -2.75, 1.0), (0, 0, 0.6), lens=60)


def shot_podium_detail(S):
    studio(S, FIELD['podium'], key=(-1.5, -1.2, 1.6), key_energy=360, sun_dir=(-1.0, -0.35, 0.55), sun_energy=3.0)
    podium(S, 0, 0, 300, 900, seed=1, rz=math.radians(20))
    camera((0.55, -0.85, 1.0), (0.0, 0.0, 0.82), lens=90, dof=((0.04, -0.12, 0.85), 4.0))


def shot_podium_room(S):
    bpy.context.scene.view_settings.exposure = -0.7
    room(S, wall='#E5E0D3', window=(200, 1350, 350, 2600))
    sun((-1.0, -0.45, 0.6), 4.0, 0.6)
    world('#D9E3EE', 0.6)
    area((-1.2, -2.0, 2.6), (0, 1.0, 0.6), 2.5, 160, '#FFF2E2')
    area((1.8, -1.4, 2.2), (0, 1.2, 0.6), 3.0, 80, '#F0F3FF')
    podium(S, 250, 1150, 300, 900, seed=1)
    podium(S, -250, 1150, 400, 450, seed=2)
    vase(S, 250, 1150, 900, 260, '#2E2D2A')
    stem(S, 250, 1150, 1100, 500, 0.3, '#6E7B4E')
    candle_stack(S, ox=-300, oy=1100, z=450, seed=4, kind='tall')
    bowl(S, -170, 1200, 450, 160, '#D6CBB8')
    camera((0.3, -0.95, 1.0), (0.0, 1.15, 0.62), lens=35)

def shot_candle_studio(S):
    studio(S, FIELD['candle'], key=(-1.0, -1.2, 1.6), key_size=1.0, key_energy=220, sun_dir=(-1.0, -0.6, 0.6), sun_energy=2.0)
    candle_stack(S, ox=-70, oy=40, kind='tall', seed=1)
    candle_stack(S, ox=95, oy=-40, kind='low', seed=2)
    camera((0.55, -1.0, 0.36), (0.0, 0.0, 0.12), lens=85)


def shot_candle_lit(S):
    studio(S, '#3F4A44', key=(-1.2, -1.0, 1.4), key_size=1.0, key_energy=35, y_back=900)
    world('#2B2B30', 0.05)
    # A slab of the table top as the surface.
    S.lathe([(0, 0), (600, 0), (600, 40), (0, 40)], marble('arabescato', 1), n=192, bevel=6, angle=40)
    candle_stack(S, ox=-70, oy=40, z=40, kind='tall', seed=1, lit=True)
    candle_stack(S, ox=100, oy=-40, z=40, kind='low', seed=2, lit=True)
    camera((0.55, -1.05, 0.38), (0.0, 0.0, 0.16), lens=85)


def shot_candle_detail(S):
    studio(S, FIELD['candle'], key=(-0.9, -0.9, 1.0), key_size=0.8, key_energy=160)
    candle_stack(S, ox=0, oy=0, kind='tall', seed=1)
    camera((0.32, -0.42, 0.2), (0.0, 0.0, 0.055), lens=100, dof=((0.0, -0.03, 0.05), 5.6))


def shot_collection(S):
    studio(S, FIELD['group'], key=(-2.2, -2.4, 2.8), key_size=2.0, key_energy=720, y_back=1250)
    mirror(S, ox=-550, wall_y=1250, z=1050, seed=2)
    table(S, ox=250, oy=-150, seed=1)
    podium(S, -900, 650, 300, 900, seed=1)
    podium(S, 1000, 700, 400, 450, seed=2)
    candle_stack(S, ox=180, oy=-180, z=400, seed=1, kind='tall')
    candle_stack(S, ox=380, oy=-60, z=400, seed=2, kind='low')
    vase(S, -900, 650, 900, 220, '#E8E0D2')
    camera((1.45, -2.75, 1.02), (0.0, 0.35, 0.62), lens=38)

SHOTS = {
    'table-01-studio': shot_table_studio,
    'table-02-low': shot_table_low,
    'table-03-detail': shot_table_detail,
    'table-04-room': shot_table_room,
    'mirror-01-studio': shot_mirror_studio,
    'mirror-02-front': shot_mirror_front,
    'mirror-03-detail': shot_mirror_detail,
    'mirror-04-room': shot_mirror_room,
    'podium-01-studio': shot_podium_studio,
    'podium-02-detail': shot_podium_detail,
    'podium-03-room': shot_podium_room,
    'candle-01-studio': shot_candle_studio,
    'candle-02-lit': shot_candle_lit,
    'candle-03-detail': shot_candle_detail,
    'collection-01': shot_collection,
}


if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    out = args[0]
    names = args[1:] or list(SHOTS)
    quick = '--quick' in sys.argv
    samples = 24 if quick else 192
    for a in sys.argv:
        if a.startswith('--samples='):
            samples = int(a.split('=')[1])
    res = (400, 500) if quick else (1600, 2000)
    for a in sys.argv:
        if a.startswith("--res="):
            w_, h_ = a.split("=")[1].split("x"); res = (int(w_), int(h_))
    for n in names:
        sc = scene_setup(samples, res, quick)
        S = Scene()
        SHOTS[n](S)
        sc.render.filepath = f'{out}/{n}.png'
        bpy.ops.render.render(write_still=True)
        print('rendered', n, flush=True)
