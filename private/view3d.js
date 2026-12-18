// 3D view of an F/S 02 geometry model (FSGeometry.model): every panel from
// the cut list as a box, the shaped worktop extruded with its holes, a wall
// and floor for scale, orbit controls, and drag handles (FSGeometry.handles)
// that report new design values to the page. The page decides whether a
// value is allowed and redraws.
//
// Model axes: x width, y depth from the wall, z height (mm).
// three.js axes: X right, Y up, Z out of the wall. So (x, y, z) -> (x, z, y).
import * as THREE from "./vendor/three.module.js";
import { OrbitControls } from "./vendor/OrbitControls.js";
const G = () => globalThis.FSGeometry;
const at = ([x, y, z]) => new THREE.Vector3(x, z, y);
const AXES = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0)];
let styled = false;
function style() {
  if (styled) return;
  styled = true;
  const s = document.createElement("style");
  s.textContent =
    ".view3d-host{position:relative;width:100%}.view3d-host canvas{display:block;width:100%;touch-action:none;border-radius:4px}" +
    ".view3d-tip{position:absolute;pointer-events:none;background:#20372f;color:#fff;font:600 12px/1.3 system-ui;padding:4px 8px;border-radius:4px;white-space:nowrap;transform:translate(12px,-130%)}" +
    ".view3d-hint{position:absolute;left:10px;bottom:8px;font:12px/1.3 system-ui;color:#6b7068;pointer-events:none}";
  document.head.append(s);
}
// Returns null when WebGL is unavailable, so the page can keep the 2D drawing.
export function viewer(host, { onDrag, onEnd, editable } = {}) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true });
  } catch {
    return null;
  }
  style();
  renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, 2));
  renderer.setClearColor(0xf4f1ea);
  const canvas = renderer.domElement,
    tip = Object.assign(document.createElement("div"), { className: "view3d-tip", hidden: true }),
    hint = Object.assign(document.createElement("div"), {
      className: "view3d-hint",
      textContent: "Drag to turn · scroll to zoom · drag a rust dot to resize · double-click to reset",
    });
  host.classList.add("view3d-host");
  host.replaceChildren(canvas, tip, hint);
  const scene = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera(35, 1, 10, 60000);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xa89f8f, 1.7));
  const sun = new THREE.DirectionalLight(0xffffff, 1.5);
  sun.position.set(-1500, 3000, 3500);
  scene.add(sun);
  const parts = new THREE.Group(),
    knobs = new THREE.Group();
  scene.add(parts, knobs);
  const ply = new THREE.MeshStandardMaterial({ color: 0xe2c39a, roughness: 0.8 }),
    edge = new THREE.LineBasicMaterial({ color: 0x6b5a46 }),
    wall = new THREE.MeshStandardMaterial({ color: 0xece8df, roughness: 1 }),
    floor = new THREE.MeshStandardMaterial({ color: 0xd8d1c2, roughness: 1 }),
    knob = new THREE.MeshBasicMaterial({ color: 0x884827, depthTest: false }),
    hot = new THREE.MeshBasicMaterial({ color: 0xd0702f, depthTest: false }),
    ball = new THREE.SphereGeometry(30, 20, 14);
  let model,
    closed = false,
    fitted = false,
    drag = null,
    over = null;
  const render = () => renderer.render(scene, camera);
  function empty(group) {
    for (const o of [...group.children]) {
      group.remove(o);
      o.traverse((c) => c.geometry !== ball && c.geometry?.dispose());
    }
  }
  function box(c) {
    const [w, d, h] = c.size,
      geo = new THREE.BoxGeometry(w, h, d),
      mesh = new THREE.Mesh(geo, ply);
    mesh.position.copy(at([c.origin[0] + w / 2, c.origin[1] + d / 2, c.origin[2] + h / 2]));
    mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), edge));
    return mesh;
  }
  // Shaped worktop (c is already posed open or closed).
  function shaped(c) {
    const s = c.shape,
      t = c.material.thickness,
      outline = new THREE.Shape(G().trace(s, 12).map(([u, v]) => new THREE.Vector2(u, v)));
    for (const h of s.holes) {
      const hole = new THREE.Path();
      hole.absarc(h.c[0], h.c[1], h.r, 0, Math.PI * 2, false);
      outline.holes.push(hole);
    }
    const geo = new THREE.ExtrudeGeometry(outline, { depth: t, bevelEnabled: false, curveSegments: 20 }),
      mesh = new THREE.Mesh(geo, ply),
      [x, y, z] = c.origin;
    mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 25), edge));
    if (c.size[2] !== t) mesh.position.set(x, z, y); // closed: standing up, hinge at the bottom
    else {
      mesh.rotation.x = Math.PI / 2; // open: (u, v, e) -> (u, -e, v), top face at z + t
      mesh.position.set(x, z + t, y);
    }
    return mesh;
  }
  function room(m) {
    const p = m.parameters,
      span = p.left + p.centre + p.right,
      top = Math.max(m.mount + (m.centreHeight ?? p.height), (m.sides ?? m.mount) + p.height) + 300;
    const w = new THREE.Mesh(new THREE.PlaneGeometry(span + 1600, top), wall);
    w.position.set(span / 2, top / 2, -1);
    const f = new THREE.Mesh(new THREE.PlaneGeometry(span + 1600, 2200), floor);
    f.rotation.x = -Math.PI / 2;
    f.position.set(span / 2, 0, 1100);
    parts.add(w, f);
  }
  function knobsFor() {
    empty(knobs);
    if (!onDrag || editable?.() === false) return;
    for (const h of G().handles(model, closed)) {
      const k = new THREE.Mesh(ball, over === h.key || drag?.h.key === h.key ? hot : knob);
      k.position.copy(at(h.at));
      k.renderOrder = 10;
      k.userData.h = h;
      knobs.add(k);
    }
  }
  // Frame the furniture (not the wall and floor) from front left, above.
  function fit() {
    const b = new THREE.Box3();
    for (const o of parts.children) if (o.material === ply) b.expandByObject(o);
    const centre = b.getCenter(new THREE.Vector3()),
      size = b.getSize(new THREE.Vector3()),
      half = Math.max(size.x / camera.aspect, size.y) / 2,
      distance = (half / Math.tan((camera.fov * Math.PI) / 360)) * 1.45;
    controls.target.copy(centre);
    camera.position.copy(centre).add(new THREE.Vector3(-0.4, 0.22, 1).normalize().multiplyScalar(distance));
    controls.update();
    fitted = true;
  }
  function resize() {
    const w = host.clientWidth,
      h = canvas.clientHeight || 360;
    if (!w) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    render();
  }
  // Pointer handling, registered before OrbitControls so a press on a
  // handle can switch orbiting off before it starts.
  const ray = new THREE.Raycaster(),
    ndc = new THREE.Vector2();
  const aim = (e) => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    return r;
  };
  const showTip = (e, r, text) => {
    tip.hidden = false;
    tip.textContent = text;
    tip.style.left = e.clientX - r.left + "px";
    tip.style.top = e.clientY - r.top + "px";
  };
  canvas.addEventListener("pointerdown", (e) => {
    aim(e);
    const hit = ray.intersectObjects(knobs.children)[0];
    if (!hit) return;
    const h = hit.object.userData.h,
      axis = AXES[h.axis],
      origin = at(h.at),
      view = camera.getWorldDirection(new THREE.Vector3()),
      // The drag plane holds the handle's axis and faces the camera.
      normal = new THREE.Vector3().crossVectors(axis, new THREE.Vector3().crossVectors(view, axis)).normalize();
    if (!normal.lengthSq()) return;
    drag = { h, axis, origin, plane: new THREE.Plane().setFromNormalAndCoplanarPoint(normal, origin), last: h.value };
    controls.enabled = false;
    canvas.setPointerCapture(e.pointerId);
    e.preventDefault();
  });
  canvas.addEventListener("pointermove", (e) => {
    const r = aim(e);
    if (drag) {
      const point = ray.ray.intersectPlane(drag.plane, new THREE.Vector3());
      if (!point) return;
      const v = G().dragValue(drag.h, point.sub(drag.origin).dot(drag.axis));
      if (v !== drag.last && onDrag(drag.h.key, v) !== false) drag.last = v;
      showTip(e, r, drag.h.label + " · " + drag.last + " mm");
      return;
    }
    const hit = ray.intersectObjects(knobs.children)[0]?.object.userData.h;
    canvas.style.cursor = hit ? "grab" : "";
    if ((hit?.key || null) !== over) {
      over = hit?.key || null;
      knobsFor();
      render();
    }
    if (hit) showTip(e, r, hit.label + " · " + hit.value + " mm");
    else tip.hidden = true;
  });
  const release = () => {
    if (!drag) return;
    drag = null;
    controls.enabled = true;
    tip.hidden = true;
    knobsFor();
    render();
    onEnd?.();
  };
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);
  canvas.addEventListener("pointerleave", () => {
    if (!drag) tip.hidden = true;
  });
  canvas.addEventListener("dblclick", () => {
    if (model) {
      fit();
      render();
    }
  });
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.minDistance = 600;
  controls.maxDistance = 12000;
  controls.minPolarAngle = 0.15;
  controls.maxPolarAngle = Math.PI / 2 - 0.03;
  controls.minAzimuthAngle = -1.35;
  controls.maxAzimuthAngle = 1.35;
  controls.addEventListener("change", render);
  const watch = new ResizeObserver(resize);
  watch.observe(host);
  return {
    canvas,
    update(m, isClosed) {
      model = m;
      closed = !!isClosed;
      empty(parts);
      room(m);
      for (const c of m.components) {
        const posed = G().pose(c, closed);
        parts.add(posed.shape ? shaped(posed) : box(posed));
      }
      knobsFor();
      if (!fitted) {
        resize();
        fit();
      }
      render();
    },
    dispose() {
      watch.disconnect();
      controls.dispose();
      empty(parts);
      empty(knobs);
      renderer.dispose();
    },
  };
}
