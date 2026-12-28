"""Generated product images for the F/S ply pieces (bedside, coffee table, hall bench, sideboard).

The geometry comes from the F/S 02 Builder (furniture.rb) as JSON, so the images show the same
parts, sizes and joints as the SketchUp files. Blender Cycles through the bpy package, with the
sets, lights and stone materials of render_stone_collection.py. These are generated images of
designs, not photographs of made pieces, and must stay labelled as generated wherever they are shown.

    ruby <builder>/tools/dump_pieces.rb > ply-pieces.json
    python tools/render_ply_pieces.py tools/ply-pieces.json OUT_DIR [shot ...] [--quick] [--samples=N] [--res=WxH]
"""
import json
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
import bpy  # noqa: E402,I001
import bmesh  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402

import render_stone_collection as R  # noqa: E402

MM = R.MM
PIECES = {}


# ---------------------------------------------------------------------------------------
# Birch ply: pale face veneer with a soft grain along the part, and the laminations showing
# as fine lines on every cut edge (13 plies in 18 mm; the lines follow the part's thickness).
def birch_ply(name='birch-ply', seed=0):
    m = bpy.data.materials.new(name)
    t = R.NT(m)
    co = t.coords()
    sep = t.N.new('ShaderNodeSeparateXYZ')
    t.link(co, sep.inputs[0])
    p = 18.0 / 13 * MM
    z = t.math('ADD', sep.outputs['Z'], p / 2)
    f = t.math('FRACT', t.math('DIVIDE', z, p))
    tri = t.math('ABSOLUTE', t.math('MULTIPLY', t.math('SUBTRACT', f, 0.5), 2.0))
    line = t.mrange(tri, 0.42, 0.62, 0, 0.85)
    gco = t.coords(loc=(seed * 1.3, seed * 0.7, 0), scale=(1.2, 14.0, 14.0))
    grain = t.noise(gco, 2.5, detail=6.0, rough=0.6, dist=0.4)
    face = t.mix(t.mrange(grain, 0.3, 0.75, 0, 1), R.srgb('#DDC294'), R.srgb('#E6D0A8'))
    col = t.mix(line, face, R.srgb('#A9875A'))
    t.link(col, t.bsdf.inputs['Base Color'])
    t.bsdf.inputs['Roughness'].default_value = 0.5
    t.link(t.bump(t.mrange(grain, 0.4, 0.6, 0, 1), 0.03, 0.0002), t.bsdf.inputs['Normal'])
    return m


STONE_MAT = {'CARR': lambda s: R.marble('carrara', s), 'ARAB': lambda s: R.marble('arabescato', s),
             'PORT': lambda s: R.marble('portoro', s), 'LEVA': lambda s: R.marble('rosso', s), 'TRAV': lambda s: R.travertine(s)}


def place(S, key, x=0.0, y_back=0.0, z=0.0, rz=0.0, seed=1):
    """Builds a piece from the Builder's parts: footprint centred on x, its back at y_back, raised by z."""
    data = PIECES[key]
    ply = birch_ply(f'ply-{key}-{seed}', seed)
    stone = {}
    objs = []
    for v in data['parts']:
        at = v['at']
        if v['kind'] == 'stone':
            mat = stone.setdefault(v['stone'], STONE_MAT.get(v['stone'], STONE_MAT['CARR'])(seed))
            ob = S.prism(v['pts'], 0, v['h'], mat, bevel=2.0, angle=40)
        else:
            ob = S.prism(v['pts'], 0, v['h'], ply, bevel=0.7, angle=40)
        o = Vector(at['origin']) * MM
        M = Matrix((Vector(at['x']), Vector(at['y']), Vector(at['z']))).transposed().to_4x4()
        M.translation = o
        ob.matrix_world = M
        objs.append(ob)
    bpy.context.view_layer.update()
    pts = [ob.matrix_world @ Vector(c) for ob in objs for c in ob.bound_box]
    x0, x1 = min(p.x for p in pts), max(p.x for p in pts)
    y1 = max(p.y for p in pts)
    shift = Matrix.Translation(Vector((x * MM - (x0 + x1) / 2, y_back * MM - y1, z * MM)))
    rot = Matrix.Rotation(rz, 4, 'Z')
    for ob in objs:
        ob.matrix_world = rot @ shift @ ob.matrix_world
    return objs


def studio2(S, field, y_back=600, rad=300, key=(-1.6, -1.9, 2.2), key_energy=420, sun_dir=None, sun_energy=0.0):
    R.cyclorama(S, field, rad=rad, y_back=y_back)
    R.world('#EDEBE6', 0.25)
    R.area(key, (0, 0, 0.4), 1.6, key_energy, '#FFF4E6')
    R.area((2.4, -1.2, 1.2), (0, 0, 0.4), 2.5, 70, '#EEF2FF')
    R.area((0.4, 1.1, 2.6), (0, 0, 0.4), 1.2, 60, '#FFFFFF')
    if sun_dir:
        R.sun(sun_dir, sun_energy, 1.5)
        R.window_gobo(sun_dir)


def bed(S, x0, x1, y_back, h=560):
    """A plain made bed against the wall: base, mattress, duvet, two pillows."""
    S.box(x0, y_back - 2050, 0, x1, y_back, 300, R.fabric('#8C8477', 900.0, 'bed-base'), bevel=8)
    S.box(x0 + 10, y_back - 2040, 300, x1 - 10, y_back - 10, h - 20, R.fabric('#EFEBE3', 1100.0, 'sheet'), bevel=30, seg=4)
    S.box(x0 - 20, y_back - 2070, 420, x1 + 20, y_back - 600, h, R.fabric('#C9B8A0', 700.0, 'duvet'), bevel=40, seg=4)
    for cx in ((x0 + x1) / 2 - 330, (x0 + x1) / 2 + 330):
        S.box(cx - 300, y_back - 420, h - 30, cx + 300, y_back - 40, h + 110, R.fabric('#F4F1EA', 1100.0, 'pillow'), bevel=50, seg=4)


def lamp(S, x, y, z, color='#E9E2D6'):
    S.lathe([(0, z), (70, z), (70, z + 12), (14, z + 18), (12, z + 230), (0, z + 230)], R.plain('lamp-base', '#3B3631', 0.5), cx=x, cy=y)
    S.lathe([(0, z + 210), (110, z + 205), (125, z + 330), (0, z + 335)], R.plain('shade', color, 0.9, **{'Transmission Weight': 0.3}),
            cx=x, cy=y, n=96)


def shoes(S, x, y, z, color='#3A3532', rz=0.0):
    for dx in (-55, 55):
        S.box(x + dx - 45, y - 140, z, x + dx + 45, y + 140, z + 35, R.plain('sole', '#E9E4DA', 0.7), bevel=12, rz=rz, about=(x, y))
        S.box(x + dx - 42, y - 120, z + 35, x + dx + 42, y + 110, z + 95, R.plain('shoe', color, 0.6), bevel=20, rz=rz, about=(x, y))


FIELD = {'bedside': '#8E9C8B', 'table': '#C6B39A', 'bench': '#7F8F9C', 'sideboard': '#B98E73'}


def shot_bedside_studio(S):
    studio2(S, FIELD['bedside'], y_back=500, rad=250, key=(-1.6, -1.8, 2.0))
    place(S, 'bedside', 0, 500, 470)
    R.book(S, -80, 330, 650, 180, 240, 24, '#2F3A3A', rz=0.2)
    R.vase(S, 120, 380, 650, 170, '#E3DACB')
    R.stem(S, 120, 380, 790, 300, 0.25)
    R.camera((1.05, -1.7, 1.05), (0, 0.3, 0.55), lens=60)


def shot_bedside_room(S):
    bpy.context.scene.view_settings.exposure = -0.5
    R.room(S, wall='#E3DCD0', back=1500, window=(-1500, -200, 600, 2500))
    R.sun((-1.0, -0.4, 0.6), 3.0, 0.8)
    R.world('#D9E3EE', 0.55)
    R.area((-1.2, -1.2, 2.6), (0, 1.0, 0.5), 2.5, 150, '#FFF2E2')
    R.area((1.8, -1.0, 2.2), (0, 1.2, 0.6), 3.0, 90, '#F0F3FF')
    bed(S, -800, 800, 1500)
    place(S, 'bedside-st', -1150, 1500, 470, seed=2)
    place(S, 'bedside-st', 1150, 1500, 470, seed=3)
    lamp(S, 1150, 1360, 670)
    R.book(S, -1180, 1340, 670, 170, 230, 22, '#7A8B6A', rz=-0.2)
    R.camera((2.15, -0.15, 1.2), (0.75, 1.25, 0.55), lens=35)


def shot_bedside_detail(S):
    studio2(S, FIELD['bedside'], y_back=500, rad=250, key=(-1.2, -1.4, 1.6), key_energy=320)
    place(S, 'bedside', 0, 500, 470)
    R.camera((0.42, -0.55, 0.78), (0.0, 0.2, 0.6), lens=85, dof=((0.0, 0.2, 0.62), 4.0))


def shot_table_studio(S):
    studio2(S, FIELD['table'], y_back=1200, rad=700, key=(-1.8, -2.0, 2.6), key_energy=520)
    place(S, 'table', 0, 300)
    R.book(S, -260, -10, 380, 240, 310, 22, '#2F3A3A', rz=0.25)
    R.book(S, -255, -15, 402, 210, 270, 16, '#C9B79A', rz=0.18)
    R.bowl(S, 230, 60, 380, 180, '#2A2926')
    R.camera((1.6, -2.3, 1.15), (0, 0, 0.22), lens=60)


def shot_table_room(S):
    bpy.context.scene.view_settings.exposure = -0.7
    R.room(S, wall='#E9E1D4', window=(250, 1350, 350, 2600))
    R.sun((-1.0, -0.55, 0.55), 4.0, 0.6)
    R.world('#D9E3EE', 0.6)
    R.area((-1.5, -1.8, 2.6), (0, 0, 0.3), 2.5, 160, '#FFF2E2')
    R.area((1.8, -1.8, 2.2), (0, 0.5, 0.6), 3.0, 90, '#F0F3FF')
    R.rug(S, 0, 0, 2000, 1500)
    place(S, 'table-st', 0, 450, seed=2)
    R.vase(S, 120, -60, 380, 240, '#2E2D2A')
    R.stem(S, 120, -60, 560, 420, 0.2)
    R.book(S, -170, 60, 380, 250, 320, 26, '#7A8B6A', rz=-0.3)
    R.camera((1.2, -1.65, 0.85), (0.05, 0.2, 0.3), lens=35)


def shot_table_detail(S):
    studio2(S, FIELD['table'], y_back=1200, rad=700, key=(-1.4, -1.6, 1.8), key_energy=380)
    place(S, 'table', 0, 300)
    R.camera((0.55, -0.85, 0.3), (0.0, 0.0, 0.17), lens=70, dof=((0.0, -0.02, 0.17), 4.0))


def shot_bench_studio(S):
    studio2(S, FIELD['bench'], y_back=450, rad=300, key=(-1.8, -1.8, 2.2), key_energy=480)
    place(S, 'bench', 0, 400)
    shoes(S, -250, 210, 138, '#3A3532', 0.1)
    shoes(S, 180, 210, 138, '#8A6B4E', -0.08)
    R.book(S, 380, 210, 450, 200, 260, 24, '#C9B79A', rz=0.3)
    R.camera((1.5, -2.2, 1.0), (0, 0.15, 0.3), lens=55)


def shot_bench_hall(S):
    bpy.context.scene.view_settings.exposure = -0.5
    R.room(S, wall='#DCD6CC', width=3400, back=900, window=None)
    R.world('#D9E3EE', 0.5)
    R.area((-1.0, -1.2, 2.6), (0, 0.6, 0.4), 2.0, 170, '#FFF2E2')
    R.area((1.4, -0.8, 2.0), (0, 0.7, 0.5), 2.5, 80, '#F0F3FF')
    R.sun((-0.8, -0.7, 0.7), 2.0, 1.0)
    place(S, 'bench-st', 0, 880, seed=2)
    shoes(S, -300, 700, 138, '#2E2A27', 0.05)
    R.vase(S, 420, 720, 450, 260, '#E7DFD1')
    R.stem(S, 420, 720, 640, 520, 0.2)
    R.camera((1.3, -1.6, 1.05), (0.0, 0.6, 0.35), lens=35)


def shot_sideboard_studio(S):
    studio2(S, FIELD['sideboard'], y_back=500, rad=300, key=(-2.0, -2.2, 2.6), key_energy=560)
    place(S, 'sideboard', 0, 480)
    R.vase(S, -560, 260, 600, 300, '#E7DFD1')
    R.stem(S, -560, 260, 820, 520, 0.2)
    R.book(S, 450, 250, 600, 260, 320, 26, '#2F3A3A', rz=0.1)
    R.bowl(S, 470, 250, 626, 200, '#C9B79A')
    R.camera((1.9, -2.9, 1.25), (0, 0.15, 0.42), lens=50)


def shot_sideboard_room(S):
    bpy.context.scene.view_settings.exposure = -0.6
    R.room(S, wall='#E6DDD0', back=1500, window=(-1200, 200, 400, 2500))
    R.sun((-1.0, -0.5, 0.6), 3.5, 0.7)
    R.world('#D9E3EE', 0.55)
    R.area((-1.5, -1.6, 2.6), (0, 1.0, 0.4), 2.5, 160, '#FFF2E2')
    R.area((1.8, -1.4, 2.2), (0, 1.2, 0.6), 3.0, 90, '#F0F3FF')
    place(S, 'sideboard-st', 0, 1500, seed=2)
    R.vase(S, -600, 1280, 630, 320, '#2E2D2A')
    R.stem(S, -600, 1280, 860, 560, 0.25)
    R.book(S, 420, 1270, 630, 260, 320, 26, '#7A8B6A', rz=0.15)
    R.book(S, 425, 1265, 656, 230, 290, 20, '#E2D6C2', rz=0.1)
    R.rug(S, 0, 300, 2400, 1700, '#B2A28A')
    R.camera((1.5, -1.9, 1.15), (0.0, 1.1, 0.45), lens=35)


def shot_sideboard_detail(S):
    studio2(S, FIELD['sideboard'], y_back=500, rad=300, key=(-1.4, -1.6, 1.8), key_energy=380)
    place(S, 'sideboard', 0, 480)
    R.camera((0.75, -0.9, 0.75), (0.25, 0.05, 0.52), lens=85, dof=((0.24, 0.02, 0.56), 4.0))


def shot_collection(S):
    studio2(S, '#C9B49B', y_back=1400, rad=400, key=(-2.4, -2.6, 3.0), key_energy=760)
    place(S, 'sideboard-st', -300, 1400, seed=2)
    place(S, 'bedside', 1050, 1400, 470, seed=3)
    place(S, 'bench', -450, 700, seed=5)
    place(S, 'table', 550, 250, seed=4)
    R.vase(S, -900, 1180, 630, 300, '#E7DFD1')
    R.stem(S, -900, 1180, 850, 520, 0.2)
    R.bowl(S, 600, 0, 380, 180, '#2A2926')
    R.book(S, 1050, 1300, 650, 170, 230, 22, '#2F3A3A', rz=0.2)
    shoes(S, -650, 510, 138, '#3A3532', 0.1)
    R.book(S, -200, 520, 450, 200, 260, 24, '#C9B79A', rz=0.3)
    R.camera((0.9, -2.5, 1.45), (0.1, 0.6, 0.4), lens=35)


SHOTS = {
    'collection-01': shot_collection,
    'bedside-01-studio': shot_bedside_studio,
    'bedside-02-room': shot_bedside_room,
    'bedside-03-detail': shot_bedside_detail,
    'table-01-studio': shot_table_studio,
    'table-02-room': shot_table_room,
    'table-03-detail': shot_table_detail,
    'bench-01-studio': shot_bench_studio,
    'bench-02-hall': shot_bench_hall,
    'sideboard-01-studio': shot_sideboard_studio,
    'sideboard-02-room': shot_sideboard_room,
    'sideboard-03-detail': shot_sideboard_detail,
}


if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    PIECES.update(json.load(open(args[0])))
    out = args[1]
    names = args[2:] or list(SHOTS)
    quick = '--quick' in sys.argv
    samples = 24 if quick else 128
    res = (400, 500) if quick else (1600, 2000)
    for a in sys.argv:
        if a.startswith('--samples='):
            samples = int(a.split('=')[1])
        if a.startswith('--res='):
            w_, h_ = a.split('=')[1].split('x')
            res = (int(w_), int(h_))
    for n in names:
        sc = R.scene_setup(samples, res, quick)
        S = R.Scene()
        SHOTS[n](S)
        sc.render.filepath = f'{out}/{n}.png'
        bpy.ops.render.render(write_still=True)
        print('rendered', n, flush=True)
