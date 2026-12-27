# Product pictures for the website from the F/S 02 Builder's GLB exports.
from PIL import Image, ImageFilter
# python3 tools/render_glb.py assets/models/FS02-120.glb assets/desks/fs02-120.png
# Needs numpy and Pillow. Not part of the site; the pictures are committed.
# Render a GLB to a flat-shaded 3/4 view PNG via SVG (painter's algorithm).
import json, struct, sys, math
import numpy as np

def load(path):
    b = open(path, 'rb').read()
    n = struct.unpack('<I', b[12:16])[0]
    j = json.loads(b[20:20+n])
    off = 20 + n
    bl = struct.unpack('<I', b[off:off+4])[0]
    binc = b[off+8:off+8+bl]
    T = {5120:'b',5121:'B',5122:'h',5123:'H',5125:'I',5126:'f'}
    S = {'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}
    def acc(i):
        a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]
        dt = np.dtype(T[a['componentType']]); k = S[a['type']]
        start = v.get('byteOffset',0) + a.get('byteOffset',0)
        arr = np.frombuffer(binc, dtype=dt, count=a['count']*k, offset=start)
        return arr.reshape(-1, k) if k > 1 else arr
    def mat(n):
        if 'matrix' in n: return np.array(n['matrix']).reshape(4,4).T
        M = np.eye(4)
        if 'scale' in n: M = M @ np.diag(list(n['scale'])+[1])
        if 'rotation' in n:
            x,y,z,w = n['rotation']
            R = np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]])
            R4 = np.eye(4); R4[:3,:3] = R; M = R4 @ M
        if 'translation' in n:
            T4 = np.eye(4); T4[:3,3] = n['translation']; M = T4 @ M
        return M
    tris = []
    def walk(i, P):
        n = j['nodes'][i]; M = P @ mat(n)
        if 'mesh' in n:
            for p in j['meshes'][n['mesh']]['primitives']:
                pos = acc(p['attributes']['POSITION']).astype(float)
                idx = acc(p['indices']).astype(int) if 'indices' in p else np.arange(len(pos))
                w = (np.c_[pos, np.ones(len(pos))] @ M.T)[:, :3]
                m = j['materials'][p.get('material', 0)] if 'materials' in j else {}
                col = m.get('pbrMetallicRoughness', {}).get('baseColorFactor', [0.8,0.8,0.8,1])
                for t in idx.reshape(-1, 3): tris.append((w[t], col))
        for c in n.get('children', []): walk(c, M)
    for r in j['scenes'][j.get('scene',0)]['nodes']: walk(r, np.eye(4))
    return tris

def lin2srgb(c): return 255 * (np.where(c <= 0.0031308, 12.92*c, 1.055*np.power(c, 1/2.4)-0.055))


def render(path, out, yaw=-145, pitch=22, size=1200, ss=2, lines=True, bg=None, height=None, pad=0.1):
    tris = load(path)
    P = np.array([t[0] for t in tris]); C = np.array([t[1][:3] for t in tris])
    cy, sy = math.cos(math.radians(yaw)), math.sin(math.radians(yaw))
    cp, sp = math.cos(math.radians(pitch)), math.sin(math.radians(pitch))
    R = np.array([[1,0,0],[0,cp,-sp],[0,sp,cp]]) @ np.array([[cy,0,sy],[0,1,0],[-sy,0,cy]])
    V = P @ R.T
    N = size*ss
    xs, ys = V[:,:,0], -V[:,:,1]
    scale = N*(1-2*pad)/max(np.ptp(xs), np.ptp(ys))
    ox = N/2 - (xs.min()+xs.max())/2*scale; oy = N/2 - (ys.min()+ys.max())/2*scale
    X = xs*scale+ox; Y = ys*scale+oy; Z = V[:,:,2]
    zbuf = np.full((N,N), -np.inf); col = np.ones((N,N,3)); fid = np.full((N,N), -1)
    light = np.array([-0.35, 0.85, 0.55]); light /= np.linalg.norm(light)
    for k in range(len(P)):
        e1, e2 = V[k,1]-V[k,0], V[k,2]-V[k,0]
        n = np.cross(e1, e2); ln = np.linalg.norm(n)
        if ln < 1e-12: continue
        n /= ln
        if n[2] < 0: n = -n
        nw = n @ R
        shade = 0.62 + 0.38*max(0.0, float(nw @ light))
        rgb = lin2srgb(np.clip(C[k]*shade, 0, 1))/255
        x0,x1 = int(max(0, math.floor(X[k].min()))), int(min(N-1, math.ceil(X[k].max())))
        y0,y1 = int(max(0, math.floor(Y[k].min()))), int(min(N-1, math.ceil(Y[k].max())))
        if x1 < x0 or y1 < y0: continue
        gx, gy = np.meshgrid(np.arange(x0, x1+1)+0.5, np.arange(y0, y1+1)+0.5)
        (ax,bx,cx),(ay,by,cy_) = X[k],Y[k]
        d = (by-cy_)*(ax-cx)+(cx-bx)*(ay-cy_)
        if abs(d) < 1e-9: continue
        l1 = ((by-cy_)*(gx-cx)+(cx-bx)*(gy-cy_))/d
        l2 = ((cy_-ay)*(gx-cx)+(ax-cx)*(gy-cy_))/d
        l3 = 1-l1-l2
        inside = (l1>=-1e-6)&(l2>=-1e-6)&(l3>=-1e-6)
        if not inside.any(): continue
        z = l1*Z[k,0]+l2*Z[k,1]+l3*Z[k,2]
        sub = zbuf[y0:y1+1, x0:x1+1]
        m = inside & (z > sub + 1e-7)
        sub[m] = z[m]
        col[y0:y1+1, x0:x1+1][m] = rgb
        fid[y0:y1+1, x0:x1+1][m] = k
    img = (col*255).astype(np.uint8)
    if lines:
        # outline where depth jumps or the face normal changes sharply
        zb = np.where(np.isfinite(zbuf), zbuf, zbuf[np.isfinite(zbuf)].min()-1)
        dz = np.zeros_like(zb, dtype=bool)
        jump = 0.004
        dz[:,1:] |= np.abs(np.diff(zb, axis=1)) > jump
        dz[1:,:] |= np.abs(np.diff(zb, axis=0)) > jump
        cc = col.sum(axis=2)
        dc = np.zeros_like(dz)
        dc[:,1:] |= np.abs(np.diff(cc, axis=1)) > 0.06
        dc[1:,:] |= np.abs(np.diff(cc, axis=0)) > 0.06
        edge = Image.fromarray(((dz|dc)*255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3))
        e = np.asarray(edge) > 0
        img[e] = (img[e]*0.35 + np.array([36,37,34])*0.65).astype(np.uint8)
    pic = Image.fromarray(img)
    if bg:  # design-led site (Dec 27): the desk on a colour field, with a soft shadow on the wall
        mask = fid >= 0
        edge_px = e if lines else np.zeros_like(mask)
        h = bg.lstrip('#'); field = np.array([int(h[i:i+2], 16) for i in (0, 2, 4)], float)
        g = np.linspace(1.06, 0.94, N)[:, None, None]
        back = np.clip(np.ones((N, N, 3)) * field * g, 0, 255)
        sh = Image.fromarray((mask*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(N*0.018))
        sh = np.roll(np.asarray(sh, float)/255, (int(N*0.025), int(N*0.03)), axis=(0, 1))
        back = back * (1 - 0.30*sh[..., None])
        keep = mask | edge_px
        out_img = np.where(keep[..., None], img, back).astype(np.uint8)
        pic = Image.fromarray(out_img)
    if height:  # crop to a portrait frame, centred
        H = int(N * height / size); top = (N - H)//2 if H < N else 0
        if H > N:
            canvas = Image.new('RGB', (N, H), tuple(int(v) for v in np.asarray(pic)[0, 0]))
            canvas.paste(pic, (0, (H - N)//2)); pic = canvas
        else:
            pic = pic.crop((0, top, N, top + H))
        pic.resize((size, height), Image.LANCZOS).save(out)
        return
    pic.resize((size,size), Image.LANCZOS).save(out)

if __name__ == '__main__':
    render(sys.argv[1], sys.argv[2], yaw=float(sys.argv[3]) if len(sys.argv) > 3 else -145)
