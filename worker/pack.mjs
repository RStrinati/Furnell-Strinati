import "../dist/geometry.js";
import { build, cutCSV } from "../dist/engines.mjs";
import { check } from "./auth.mjs";
import { migrate } from "./model.mjs";
// Workshop files for a frozen F/S 02 quotation revision. Everything is
// regenerated from the revision's saved parameters, so the same revision
// always yields the same cut files and instructions.
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
export function workshop(kind, snap, released) {
  check(snap.brief.product === "FS02" && snap.design?.p, "Workshop files are set up for F/S 02 only", 404);
  const p = migrate(snap.design.p, snap.brief),
    layout = build(p),
    G = globalThis.FSGeometry,
    m = G.model(p, layout.parts),
    name = snap.ref + (released ? "" : "-RFQ");
  if (kind === "cnc")
    return file(G.nest(layout, p, released), "application/dxf", name + "-nest.dxf");
  if (kind === "parts")
    return file(cutCSV(layout, snap.ref, released), "text/csv; charset=utf-8", name + "-parts.csv");
  const hardware = (snap.design.cost?.items || []).filter((i) =>
    ["RUNNER", "FOLD", "LIGHT", "FINISH"].includes(i.code),
  );
  const labels = { RUNNER: "Drawer runner pairs", FOLD: "Desk hinge, stays and mounting", LIGHT: "LED lighting and cable management", FINISH: "Finish and consumables" };
  const rows = (cells, tag = "td") => "<tr>" + cells.map((c) => "<" + tag + ">" + esc(c) + "</" + tag + ">").join("") + "</tr>";
  const html =
    '<!doctype html><html lang="en-AU"><meta charset="utf-8"><title>' + esc(snap.ref) + " · Assembly and installation</title>" +
    "<style>body{font:14px/1.45 system-ui;margin:32px auto;max-width:900px;color:#23352e;padding:0 16px}h1{font:normal 34px Georgia;margin:0}h2{font:normal 22px Georgia;margin:28px 0 8px;break-after:avoid}" +
    "table{border-collapse:collapse;width:100%;font-size:13px}td,th{border-bottom:1px solid #ccc;padding:5px;text-align:left}.flag{background:#f2dcbf;padding:10px}.ok{background:#dfe9df;padding:10px}" +
    "ol>li{margin-bottom:14px;break-inside:avoid}small{color:#536057}.box{display:inline-block;width:14px;height:14px;border:1px solid #23352e;margin-right:8px;vertical-align:-2px}@media print{body{margin:0}}</style>" +
    "<h1>F/S 02 · Assembly and installation</h1>" +
    "<p>" + esc(snap.ref) + " · " + esc(snap.client) + " · " + esc(snap.date) + "</p>" +
    (released
      ? '<p class="ok">Released for manufacture. Parts match the accepted quotation ' + esc(snap.ref) + ".</p>"
      : '<p class="flag">Pre-release copy. Do not cut or install from this document until the job is released for manufacture.</p>') +
    "<h2>Key dimensions</h2><table>" +
    rows(["Overall width", p.left + p.centre + p.right + " mm"]) +
    rows(["Bays (left / centre / right)", p.left + " / " + p.centre + " / " + p.right + " mm"]) +
    rows(["Box height (side bays / centre)", p.height + " / " + m.centreHeight + " mm"]) +
    rows(["Underside above floor (side bays / centre)", m.sides + " / " + m.mount + " mm"]) +
    rows(["Open worktop surface above floor", m.mount + 36 + " mm"]) +
    rows(["Side / centre depth (excluding 12 mm backs)", p.wing + " / " + p.depth + " mm"]) +
    rows(["Flap depth", p.leaf + " mm"]) +
    rows(["Worktop shape", layout.parts.find((v) => v.name === "Worktop flap").shape?.note || "Rectangular, square corners"]) +
    rows(["Material", snap.brief.material + (snap.brief.finish ? " · " + snap.brief.finish : "")]) +
    "</table><h2>Hardware pick list</h2><table>" +
    hardware.map((i) => rows([labels[i.code] || i.code, i.qty])).join("") +
    "</table><p><small>Confirm the actual hinge, stay and runner products against the brief: " + esc(snap.brief.hardware) + "</small></p>" +
    "<h2>Steps</h2><ol>" +
    G.guide(m)
      .map(
        (s) =>
          "<li><b>" + esc(s.title) + "</b>" +
          (s.parts.length ? "<br><small>Parts " + esc(s.parts.join(", ")) + "</small>" : "") +
          s.detail.map((t) => "<br>" + esc(t)).join("") + "</li>",
      )
      .join("") +
    "</ol><h2>Part schedule</h2><table>" +
    rows(["Part", "Name", "Ply mm", "A × B mm (A along grain)", "Sheet"], "th") +
    layout.parts.map((v) => rows([v.id, v.name, v.t, v.a + " × " + v.d, v.sheet])).join("") +
    "</table><h2>Sign-off</h2>" +
    ["Parts collected and checked", "Assembled and quality checked", "Installed, flap load-tested, client shown how to use it"]
      .map((t) => '<p><span class="box"></span>' + esc(t) + " &nbsp; Initials ______ &nbsp; Date ________</p>")
      .join("") +
    "<p><small>Installation notes from the brief: " + esc(snap.brief.install) + "</small></p></html>";
  return file(html, "text/html; charset=utf-8");
}
function file(body, type, download) {
  const headers = { "Content-Type": type };
  if (download) headers["Content-Disposition"] = 'attachment; filename="' + download + '"';
  return new Response(body, { headers });
}
