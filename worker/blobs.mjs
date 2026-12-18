import { check } from "./auth.mjs";
// Larger design files sent from Studio in parts: the SketchUp 3D model (GLB)
// and the drawings (PDF from LayOut). Kept once by SHA-256, like the DXF.
export const KINDS = {
  "model/gltf-binary": { label: "3D model (GLB)", magic: [0x67, 0x6c, 0x54, 0x46] },
  "application/pdf": { label: "drawings (PDF)", magic: [0x25, 0x50, 0x44, 0x46] },
};
export const PART = 1_350_000, // bytes per part: about 1.8 MB of base64
  MAX = 25_000_000;
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const bytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
// d: { hash, name, type, size, n, data } with data the base64 of part n.
export async function receive(db, d) {
  const kind = KINDS[d.type];
  check(kind, "Upload a GLB 3D model or a PDF");
  check(/^[0-9a-f]{64}$/.test(d.hash || ""), "Check the upload");
  check(Number.isInteger(d.size) && d.size > 0 && d.size <= MAX, "Files of up to 25 MB");
  const parts = Math.ceil(d.size / PART);
  check(Number.isInteger(d.n) && d.n >= 0 && d.n < parts, "Check the upload part");
  check(typeof d.data === "string" && /^[A-Za-z0-9+/]*={0,2}$/.test(d.data), "Check the upload part");
  const body = bytes(d.data);
  check(body.length === (d.n === parts - 1 ? d.size - PART * (parts - 1) : PART), "Upload part has the wrong size");
  if (d.n === 0) check(kind.magic.every((v, i) => body[i] === v), "This is not a " + kind.label);
  const old = db.blob(d.hash);
  if (old?.done) return { done: true, missing: [] };
  const name = String(d.name || "design").replace(/[^\w .()-]/g, "_").slice(0, 200);
  const missing = db.putPart(d.hash, { name, type: d.type, size: d.size, parts }, d.n, d.data);
  if (missing.length) return { done: false, missing };
  const all = read(db, d.hash, true);
  if (hex(await crypto.subtle.digest("SHA-256", all)) !== d.hash) {
    db.dropBlob(d.hash);
    check(false, "The upload was damaged. Try again.", 409);
  }
  db.blobDone(d.hash);
  return { done: true, missing: [] };
}
// The whole file as bytes, or null.
export function read(db, hash, partial = false) {
  const b = db.blob(hash);
  if (!b || (!b.done && !partial)) return null;
  const out = new Uint8Array(b.size);
  let at = 0;
  for (const p of db.blobParts(hash)) {
    const chunk = bytes(p);
    out.set(chunk, at);
    at += chunk.length;
  }
  return out;
}
// A design's reference to a stored file: { hash, name, size } of a finished upload of the given type.
export function ref(db, r, type) {
  if (r == null) return null;
  check(r && /^[0-9a-f]{64}$/.test(r.hash || ""), "Check the " + KINDS[type].label);
  const b = db.blob(r.hash);
  check(b?.done && b.type === type, "The " + KINDS[type].label + " is missing. Upload it again.");
  return { hash: r.hash, name: b.name, size: b.size };
}
