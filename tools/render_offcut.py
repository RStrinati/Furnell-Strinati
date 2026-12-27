"""Tiny software renderer for Offcut Series concept images.

Orthographic view, z-buffer, solid (3D) procedural stone textures, Lambert light
and a soft ground shadow. Units are millimetres. Output: PNG/WebP per piece.
Usage: python3 render.py OUTDIR
"""
import sys, math
import numpy as np
from PIL import Image, ImageFilter

rng = np.random.default_rng(7)
PERM = rng.permutation(256)
PERM = np.concatenate([PERM, PERM])
GRAD = rng.random(256)


def _hash(ix, iy, iz):
    return GRAD[PERM[(PERM[(PERM[ix & 255] + iy) & 255] + iz) & 255]]


def vnoise(p):
    """Value noise in [0,1] for points p (N,3)."""
    f = np.floor(p).astype(np.int64)
    t = p - f
    s = t * t * (3 - 2 * t)
    x, y, z = f[:, 0], f[:, 1], f[:, 2]
    acc = 0
    for dx in (0, 1):
        wx = s[:, 0] if dx else 1 - s[:, 0]
        for dy in (0, 1):
            wy = s[:, 1] if dy else 1 - s[:, 1]
            for dz in (0, 1):
                wz = s[:, 2] if dz else 1 - s[:, 2]
                acc = acc + wx * wy * wz * _hash(x + dx, y + dy, z + dz)
    return acc


def fbm(p, octaves=5):
    a, tot, norm = 1.0, 0.0, 0.0
    for i in range(octaves):
        tot = tot + a * vnoise(p * (2 ** i) + i * 17.3)
        norm += a
        a *= 0.5
    return tot / norm


def ridged(p, octaves=4):
    return 1 - np.abs(2 * fbm(p, octaves) - 1)


def hexrgb(h):
    h = h.lstrip('#')
    return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], float) / 255


def mix(a, b, t):
    return a * (1 - t[:, None]) + b * t[:, None]


# ---- Stones, coloured from the offcut photo -------------------------------------
def stone(name, p):
    q = p / 1000.0
    if name == 'portoro':  # black with gold veins
        base = mix(hexrgb('#141311'), hexrgb('#262320'), fbm(q * 9))
        v = ridged(q * 5 + fbm(q * 4)[:, None] * 1.6) ** 18
        v2 = ridged(q * 11 + 3.1) ** 30 * 0.6
        col = mix(base, hexrgb('#c8a26a'), np.clip(v + v2, 0, 1))
        return col, 0.35
    if name == 'arabescato':  # white with a sharp grey network
        base = mix(hexrgb('#e9e9e8'), hexrgb('#d9dadc'), fbm(q * 6))
        v = ridged(q * 4 + fbm(q * 2.5)[:, None] * 0.9, 3) ** 40
        v2 = ridged(q * 14 + 7.7) ** 40 * 0.7
        col = mix(base, hexrgb('#5f636b'), np.clip(v + v2, 0, 1))
        return col, 0.3
    if name == 'carrara':  # soft white with misty grey veins
        base = mix(hexrgb('#efeeeb'), hexrgb('#dedfe1'), fbm(q * 5))
        t = q[:, 0] * 3 + q[:, 2] * 5 + fbm(q * 3) * 4
        v = (np.abs(np.sin(t * math.pi)) ** 0.25)
        v = (1 - v) * 0.55 + ridged(q * 8) ** 25 * 0.35
        col = mix(base, hexrgb('#9fa3aa'), np.clip(v, 0, 1))
        return col, 0.25
    if name == 'travertine':  # banded beige with small pores
        t = q[:, 2] * 160 + fbm(q * 6) * 4
        band = 0.5 + 0.5 * np.sin(t)
        col = mix(hexrgb('#c7ac84'), hexrgb('#dcc6a2'), band * 0.7 + fbm(q * 20) * 0.3)
        pores = (fbm(q * 90 + 5) > 0.72).astype(float) * 0.25
        col = mix(col, hexrgb('#8f7656'), pores)
        return col, 0.15
    if name == 'rosso':  # deep red with pale veins
        base = mix(hexrgb('#4e1518'), hexrgb('#6a2226'), fbm(q * 7))
        v = ridged(q * 6 + fbm(q * 3)[:, None] * 1.4) ** 16
        v2 = ridged(q * 15 + 2.2) ** 35 * 0.6
        col = mix(base, hexrgb('#e7d7cc'), np.clip(v + v2, 0, 1))
        return col, 0.35
    if name == 'crema':  # cream with soft clouds and fine veins
        base = mix(hexrgb('#ddcfb6'), hexrgb('#cdbd9f'), fbm(q * 5))
        spots = np.clip((fbm(q * 18 + 9) - 0.55) * 3, 0, 1) * 0.35
        col = mix(base, hexrgb('#b8a07c'), spots)
        v = ridged(q * 7 + 1.3) ** 30 * 0.5
        col = mix(col, hexrgb('#a98f6a'), v)
        return col, 0.2
    if name == 'oak':  # timber inlay
        t = q[:, 0] * 260 + fbm(q * np.array([2, 30, 30])) * 6
        g = 0.5 + 0.5 * np.sin(t)
        col = mix(hexrgb('#b98d58'), hexrgb('#d3ab76'), g ** 2)
        return col, 0.1
    if name == 'hole':
        return np.tile(hexrgb('#2a2622'), (len(p), 1)), 0.0
    if name == 'wax':
        return np.tile(hexrgb('#f3efe6'), (len(p), 1)), 0.05
    raise ValueError(name)


# ---- Geometry -------------------------------------------------------------------
class Scene:
    def __init__(self):
        self.tris = []  # (3x3 verts, material)

    def quad(self, a, b, c, d, m):
        self.tris.append((np.array([a, b, c]), m))
        self.tris.append((np.array([a, c, d]), m))

    def box(self, x0, y0, z0, x1, y1, z1, m):
        P = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0),
             (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
        f = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
        for i in f:
            self.quad(*[P[j] for j in i], m)

    def prism(self, poly, z0, z1, m):
        """Extrude a convex polygon (list of (x,y), counter-clockwise) from z0 to z1."""
        n = len(poly)
        c = np.mean(poly, axis=0)
        for i in range(n):
            a, b = poly[i], poly[(i + 1) % n]
            self.quad((*a, z0), (*b, z0), (*b, z1), (*a, z1), m)
            self.tris.append((np.array([(*c, z1), (*a, z1), (*b, z1)]), m))
            self.tris.append((np.array([(*c, z0), (*b, z0), (*a, z0)]), m))

    def side_prism(self, poly, y0, y1, m):
        """Extrude a polygon in the x-z plane (list of (x,z)) along y."""
        n = len(poly)
        c = np.mean(poly, axis=0)
        for i in range(n):
            a, b = poly[i], poly[(i + 1) % n]
            self.quad((a[0], y0, a[1]), (b[0], y0, b[1]), (b[0], y1, b[1]), (a[0], y1, a[1]), m)
            self.tris.append((np.array([(c[0], y1, c[1]), (b[0], y1, b[1]), (a[0], y1, a[1])]), m))
            self.tris.append((np.array([(c[0], y0, c[1]), (a[0], y0, a[1]), (b[0], y0, b[1])]), m))

    def cyl(self, cx, cy, r, z0, z1, m, n=72):
        poly = [(cx + r * math.cos(2 * math.pi * i / n), cy + r * math.sin(2 * math.pi * i / n)) for i in range(n)]
        self.prism(poly, z0, z1, m)


def render(scene, size=(1000, 1000), ss=2, margin=0.09, light=(-0.45, -0.75, 0.9), out=None,
           bg='#ECEAE4', yaw=-35, pitch=32, sweep=0.0):
    W, H = size[0] * ss, size[1] * ss
    yr, pr = math.radians(yaw), math.radians(pitch)
    Rz = np.array([[math.cos(yr), -math.sin(yr), 0], [math.sin(yr), math.cos(yr), 0], [0, 0, 1]])
    Rx = np.array([[1, 0, 0], [0, math.cos(pr), -math.sin(pr)], [0, math.sin(pr), math.cos(pr)]])
    R = Rx @ Rz  # world -> camera: x right, y depth (into screen), z up
    verts = np.array([t[0] for t in scene.tris])  # (T,3,3)
    mats = [t[1] for t in scene.tris]
    L = np.array(light, float); L /= np.linalg.norm(L)
    # ground shadow: project vertices onto z=0 along the light
    sh = verts.copy()
    k = sh[:, :, 2] / L[2]
    sh[:, :, 0] -= k * L[0]; sh[:, :, 1] -= k * L[1]; sh[:, :, 2] = 0
    cam = verts @ R.T
    camsh = sh @ R.T
    allpts = np.concatenate([cam.reshape(-1, 3), camsh.reshape(-1, 3)])
    mn, mx = allpts.min(0), allpts.max(0)
    span = max((mx[0] - mn[0]) / W, (mx[2] - mn[2]) / H) / (1 - 2 * margin)
    cx, cz = (mx[0] + mn[0]) / 2, (mx[2] + mn[2]) / 2

    def to_screen(c):
        sx = (c[..., 0] - cx) / span + W / 2
        sy = H / 2 - (c[..., 2] - cz) / span
        return sx, sy, c[..., 1]

    zbuf = np.full((H, W), np.inf)
    tid = np.full((H, W), -1, np.int64)
    wbuf = np.zeros((H, W, 3))
    shadow = np.zeros((H, W))
    def raster(sx, sy, depth, ti, mode):
        x0, x1 = int(max(0, math.floor(sx.min()))), int(min(W - 1, math.ceil(sx.max())))
        y0, y1 = int(max(0, math.floor(sy.min()))), int(min(H - 1, math.ceil(sy.max())))
        if x1 < x0 or y1 < y0:
            return
        X, Y = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        (ax, bx, cx_), (ay, by, cy_) = sx, sy
        den = (by - cy_) * (ax - cx_) + (cx_ - bx) * (ay - cy_)
        if abs(den) < 1e-9:
            return
        w0 = ((by - cy_) * (X - cx_) + (cx_ - bx) * (Y - cy_)) / den
        w1 = ((cy_ - ay) * (X - cx_) + (ax - cx_) * (Y - cy_)) / den
        w2 = 1 - w0 - w1
        inside = (w0 >= -1e-6) & (w1 >= -1e-6) & (w2 >= -1e-6)
        if not inside.any():
            return
        if mode == 'shadow':
            shadow[y0:y1 + 1, x0:x1 + 1][inside] = 1
            return
        d = w0 * depth[0] + w1 * depth[1] + w2 * depth[2]
        zb = zbuf[y0:y1 + 1, x0:x1 + 1]
        upd = inside & (d < zb)
        zb[upd] = d[upd]
        tid[y0:y1 + 1, x0:x1 + 1][upd] = ti
        wb = wbuf[y0:y1 + 1, x0:x1 + 1]
        wb[..., 0][upd] = w0[upd]; wb[..., 1][upd] = w1[upd]; wb[..., 2][upd] = w2[upd]

    for i in range(len(verts)):
        sx, sy, d = to_screen(camsh[i])
        raster(sx, sy, d, i, 'shadow')
    for i in range(len(verts)):
        sx, sy, d = to_screen(cam[i])
        raster(sx, sy, d, i, 'color')

    img = np.tile(hexrgb(bg), (H, W, 1))
    if sweep:  # studio sweep: lighter at the top, darker towards the front
        g = np.linspace(1 + sweep, 1 - sweep, H)[:, None, None]
        img = np.clip(img * g, 0, 1)
    # soft shadow on the ground
    sm = Image.fromarray((shadow * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(radius=10 * ss))
    sm = np.asarray(sm, float) / 255
    img = img * (1 - 0.28 * sm[..., None])
    hit = tid >= 0
    ids = tid[hit]
    bw = wbuf[hit]
    tv = verts[ids]  # (N,3,3)
    pos = (tv * bw[:, :, None]).sum(1)
    nrm = np.cross(tv[:, 1] - tv[:, 0], tv[:, 2] - tv[:, 0])
    nrm /= np.linalg.norm(nrm, axis=1, keepdims=True) + 1e-12
    view = R.T @ np.array([0, -1, 0])  # towards the camera
    flip = (nrm @ view) < 0
    nrm[flip] *= -1
    col = np.zeros((len(ids), 3))
    gloss = np.zeros(len(ids))
    mat_arr = np.array(mats)[ids]
    for m in set(mat_arr):
        sel = mat_arr == m
        c, g = stone(m, pos[sel])
        col[sel] = c; gloss[sel] = g
    lam = np.clip(nrm @ L, 0, 1)
    fill = np.clip(nrm @ np.array([0.6, 0.3, 0.5]) / np.linalg.norm([0.6, 0.3, 0.5]), 0, 1)
    Hh = L + view; Hh /= np.linalg.norm(Hh)
    spec = np.clip(nrm @ Hh, 0, 1) ** 40 * gloss
    shade = 0.42 + 0.55 * lam + 0.12 * fill
    out_c = np.clip(col * shade[:, None] + spec[:, None] * 0.6, 0, 1)
    img[hit] = out_c
    # edge darkening between faces with different normals (fine outline)
    pil = Image.fromarray((img * 255).astype(np.uint8)).resize(size, Image.LANCZOS)
    if out:
        pil.save(out, quality=86)
    return pil


# ---- The six pieces -----------------------------------------------------------------
def tray(s, x0, y0, w, d, h, rim, m, floor=8):
    s.box(x0, y0, 0, x0 + w, y0 + d, floor, m)
    s.box(x0, y0, floor, x0 + w, y0 + rim, h, m)
    s.box(x0, y0 + d - rim, floor, x0 + w, y0 + d, h, m)
    s.box(x0, y0 + rim, floor, x0 + rim, y0 + d - rim, h, m)
    s.box(x0 + w - rim, y0 + rim, floor, x0 + w, y0 + d - rim, h, m)


def piece01(m='portoro'):
    s = Scene()
    tray(s, 0, 0, 240, 90, 28, 12, m)                     # pen tray
    s.cyl(330, 40, 32, 0, 55, m)                           # cable weight
    s.box(110, 150, 0, 190, 200, 38, m)                   # card stand: two blocks with a slot
    s.box(110, 150, 38, 190, 168, 70, m)
    s.box(110, 176, 38, 190, 200, 70, m)
    return s


def piece02(m='arabescato'):
    s = Scene()
    # two faceted bookends: a stepped, chamfered block in the x-z plane extruded along y
    prof = [(0, 0), (120, 0), (120, 40), (60, 170), (0, 170)]
    s.side_prism(prof, 0, 110, m)
    prof2 = [(260, 0), (380, 0), (380, 170), (320, 170), (260, 40)]
    s.side_prism(prof2, 0, 110, m)
    return s


def piece03(m='carrara'):
    s = Scene()
    tray(s, 0, 0, 300, 200, 26, 14, m, floor=10)        # catch-all tray
    s.box(-40, 260, 0, 360, 470, 18, m)                   # serving board
    s.box(-40, 345, 18, 360, 385, 19.5, 'oak')            # timber inlay strip
    return s


def piece04(m='travertine'):
    s = Scene()
    s.box(0, 0, 0, 200, 200, 300, m)
    s.box(240, 40, 0, 400, 200, 180, m)
    s.cyl(150, 330, 80, 0, 110, m)
    return s


def piece05(m='rosso'):
    s = Scene()
    s.cyl(0, 0, 45, 0, 70, m)          # pillar candle holder
    s.cyl(0, 0, 22, 70, 71.5, 'hole')
    s.cyl(0, 0, 20, 71.5, 150, 'wax')   # a candle
    s.box(90, -50, 0, 150, 10, 50, m)  # taper holder block
    s.cyl(120, -20, 10, 50, 51.5, 'hole')
    s.box(-60, 110, 0, 240, 160, 14, m)  # incense plate
    s.cyl(190, 135, 3, 14, 15.5, 'hole')
    return s


def piece06(m='crema'):
    s = Scene()
    s.box(-110, -110, 0, 110, 110, 120, m)    # stepped base
    s.box(-80, -80, 120, 80, 80, 300, m)
    s.box(-55, -55, 300, 55, 55, 440, m)
    s.cyl(0, 0, 240, 440, 470, m, n=120)      # offcut top
    return s


def hero():
    s = Scene()
    for (dx, dy, fn, m) in [(0, 0, piece06, 'crema'), (290, -230, piece02, 'arabescato'), (-470, -260, piece03, 'carrara')]:
        p = fn(m)
        for v, mm in p.tris:
            s.tris.append((v + np.array([dx, dy, 0]), mm))
    return s


# Material colour fields for the design-led site (Dec 27): each piece on a backdrop.
FIELDS = {'offcut-01': '#D6C2A1', 'offcut-02': '#6F8791', 'offcut-03': '#D7BCB2',
          'offcut-04': '#7F8266', 'offcut-05': '#C6CEC4', 'offcut-06': '#3F5E63', 'offcut-hero': '#3F5E63'}

if __name__ == '__main__':
    out = sys.argv[1]
    if len(sys.argv) > 2 and sys.argv[2] == 'fields':
        for name, fn in [('offcut-01', piece01), ('offcut-02', piece02), ('offcut-03', piece03),
                         ('offcut-04', piece04), ('offcut-05', piece05), ('offcut-06', piece06)]:
            render(fn(), size=(1000, 1250), margin=0.1, bg=FIELDS[name], sweep=0.07, out=f'{out}/{name}.webp')
            print(name)
        render(hero(), size=(1000, 1250), margin=0.07, bg=FIELDS["offcut-hero"], sweep=0.07, out=f'{out}/offcut-hero.webp')
        print('hero')
        sys.exit()
    for name, fn in [('offcut-01', piece01), ('offcut-02', piece02), ('offcut-03', piece03),
                     ('offcut-04', piece04), ('offcut-05', piece05), ('offcut-06', piece06)]:
        render(fn(), out=f'{out}/{name}.webp')
        print(name)
    render(hero(), size=(1400, 1050), margin=0.1, out=f'{out}/offcut-hero.webp')
    print('hero')
