// 3D view of a SketchUp model exported as GLB (File > Export > 3D Model >
// glTF Binary). A small reader for what SketchUp writes: triangle meshes with
// positions, normals, UVs and indices; base colours and embedded textures
// (with KHR_texture_transform); the node tree with its transforms. Used in
// Studio and on the client's quotation page.
import * as THREE from "./vendor/three.module.js";
import { OrbitControls } from "./vendor/OrbitControls.js";

const TYPES = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const SIZES = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

export async function parseGLB(buffer) {
  const dv = new DataView(buffer);
  if (dv.byteLength < 20 || dv.getUint32(0, true) !== 0x46546c67 || dv.getUint32(4, true) !== 2)
    throw Error("Not a GLB file. In SketchUp choose File > Export > 3D Model > glTF Binary (*.glb).");
  let json, bin;
  for (let at = 12; at + 8 <= dv.byteLength; ) {
    const len = dv.getUint32(at, true),
      type = dv.getUint32(at + 4, true),
      body = new Uint8Array(buffer, at + 8, len);
    if (type === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(body));
    else if (type === 0x004e4942) bin = body;
    at += 8 + len;
  }
  if (!json) throw Error("The GLB has no scene.");
  for (const e of json.extensionsRequired || [])
    if (e !== "KHR_texture_transform" && e !== "KHR_materials_unlit") throw Error("This GLB needs " + e + ", which Studio cannot show. Export again without compression.");
  const view = (i) => {
    const v = json.bufferViews[i];
    if (!bin || (v.buffer ?? 0) !== 0) throw Error("The GLB refers to external files. Export as glTF Binary (*.glb).");
    return { bytes: new Uint8Array(bin.buffer, bin.byteOffset + (v.byteOffset || 0), v.byteLength), stride: v.byteStride || 0 };
  };
  const accessor = (i) => {
    const a = json.accessors[i],
      T = TYPES[a.componentType],
      size = SIZES[a.type],
      out = new T(a.count * size);
    if (a.bufferView == null) return { array: out, size, normalized: !!a.normalized };
    const { bytes, stride } = view(a.bufferView),
      step = stride || size * T.BYTES_PER_ELEMENT,
      start = a.byteOffset || 0;
    if (step === size * T.BYTES_PER_ELEMENT && (bytes.byteOffset + start) % T.BYTES_PER_ELEMENT === 0)
      out.set(new T(bytes.buffer, bytes.byteOffset + start, a.count * size));
    else {
      const src = new DataView(bytes.buffer, bytes.byteOffset);
      const get = { 5120: "getInt8", 5121: "getUint8", 5122: "getInt16", 5123: "getUint16", 5125: "getUint32", 5126: "getFloat32" }[a.componentType];
      for (let n = 0; n < a.count; n++)
        for (let k = 0; k < size; k++) out[n * size + k] = src[get](start + n * step + k * T.BYTES_PER_ELEMENT, true);
    }
    return { array: out, size, normalized: !!a.normalized };
  };
  const textures = await Promise.all(
    (json.textures || []).map(async (t) => {
      const img = json.images?.[t.source];
      if (!img || img.bufferView == null) return null;
      const bitmap = await createImageBitmap(new Blob([view(img.bufferView).bytes], { type: img.mimeType || "image/png" }), { imageOrientation: "none" });
      const tex = new THREE.Texture(bitmap),
        s = json.samplers?.[t.sampler] || {};
      tex.flipY = false;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = s.wrapS === 33071 ? THREE.ClampToEdgeWrapping : s.wrapS === 33648 ? THREE.MirroredRepeatWrapping : THREE.RepeatWrapping;
      tex.wrapT = s.wrapT === 33071 ? THREE.ClampToEdgeWrapping : s.wrapT === 33648 ? THREE.MirroredRepeatWrapping : THREE.RepeatWrapping;
      tex.needsUpdate = true;
      return tex;
    }),
  );
  const materials = (json.materials || []).map((m) => {
    const pbr = m.pbrMetallicRoughness || {},
      c = pbr.baseColorFactor || [1, 1, 1, 1],
      mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color().setRGB(c[0], c[1], c[2], THREE.LinearSRGBColorSpace),
        opacity: c[3],
        transparent: m.alphaMode === "BLEND" || c[3] < 1,
        alphaTest: m.alphaMode === "MASK" ? (m.alphaCutoff ?? 0.5) : 0,
        metalness: pbr.metallicFactor ?? 0,
        roughness: pbr.roughnessFactor ?? 0.8,
        side: m.doubleSided ? THREE.DoubleSide : THREE.FrontSide,
      });
    const info = pbr.baseColorTexture;
    if (info && textures[info.index]) {
      let tex = textures[info.index];
      const tt = info.extensions?.KHR_texture_transform;
      if (tt) {
        tex = tex.clone();
        tex.needsUpdate = true;
        if (tt.offset) tex.offset.fromArray(tt.offset);
        if (tt.scale) tex.repeat.fromArray(tt.scale);
        if (tt.rotation) tex.rotation = -tt.rotation;
      }
      mat.map = tex;
    }
    return mat;
  });
  const fallback = new THREE.MeshStandardMaterial({ color: 0xd8d2c4, roughness: 0.8, side: THREE.DoubleSide });
  const meshes = (json.meshes || []).map((m) =>
    m.primitives
      .filter((p) => (p.mode ?? 4) === 4 && p.attributes.POSITION != null)
      .map((p) => {
        const g = new THREE.BufferGeometry();
        for (const [name, key] of [["position", "POSITION"], ["normal", "NORMAL"], ["uv", "TEXCOORD_0"]])
          if (p.attributes[key] != null) {
            const a = accessor(p.attributes[key]);
            g.setAttribute(name, new THREE.BufferAttribute(a.array, a.size, a.normalized));
          }
        if (p.indices != null) {
          const a = accessor(p.indices);
          g.setIndex(new THREE.BufferAttribute(a.array instanceof Uint8Array ? Uint16Array.from(a.array) : a.array, 1));
        }
        if (!g.getAttribute("normal")) g.computeVertexNormals();
        const mesh = new THREE.Mesh(g, materials[p.material] || fallback);
        mesh.castShadow = mesh.receiveShadow = true;
        return mesh;
      }),
  );
  const build = (i) => {
    const n = json.nodes[i],
      o = new THREE.Group();
    if (n.matrix) o.applyMatrix4(new THREE.Matrix4().fromArray(n.matrix));
    else {
      if (n.translation) o.position.fromArray(n.translation);
      if (n.rotation) o.quaternion.fromArray(n.rotation);
      if (n.scale) o.scale.fromArray(n.scale);
    }
    if (n.mesh != null) for (const m of meshes[n.mesh] || []) o.add(m.parent ? m.clone() : m);
    for (const c of n.children || []) o.add(build(c));
    return o;
  };
  const root = new THREE.Group(),
    scene = json.scenes?.[json.scene ?? 0];
  for (const i of scene?.nodes || json.nodes?.map((_, i) => i) || []) root.add(build(i));
  return root;
}

// Show a GLB in host (an element with a size). Returns a function that stops it.
export async function showModel(host, url) {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw Error("The 3D model could not be loaded.");
  const model = await parseGLB(await res.arrayBuffer());
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xf3f1ec);
  scene.add(model);
  const box = new THREE.Box3().setFromObject(model),
    size = box.getSize(new THREE.Vector3()),
    centre = box.getCenter(new THREE.Vector3()),
    r = Math.max(size.x, size.y, size.z) || 1;
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb8ae9c, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(centre.x + r, box.max.y + r * 1.5, centre.z + r * 1.2);
  sun.target.position.copy(centre);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: r * 0.1, far: r * 6 });
  scene.add(sun, sun.target);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(r * 6, r * 6), new THREE.ShadowMaterial({ opacity: 0.18 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(centre.x, box.min.y - r * 0.001, centre.z);
  floor.receiveShadow = true;
  scene.add(floor);
  const camera = new THREE.PerspectiveCamera(35, 1, r / 200, r * 40);
  camera.position.set(centre.x + r * 0.9, centre.y + r * 0.5, centre.z + r * 1.6);
  host.replaceChildren(renderer.domElement);
  renderer.domElement.style.cssText = "display:block;width:100%;height:100%;touch-action:none";
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(centre);
  controls.enableDamping = true;
  let raf = 0;
  const frame = () => {
    const w = host.clientWidth || 600,
      h = host.clientHeight || 400;
    if (renderer.domElement.width !== Math.round(w * renderer.getPixelRatio())) {
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    controls.update();
    renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  };
  frame();
  return () => {
    cancelAnimationFrame(raf);
    controls.dispose();
    renderer.dispose();
  };
}
