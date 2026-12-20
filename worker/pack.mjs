import "../dist/geometry.js";
import { build, cutCSV, importBuild, layouts, TIMBER, supplierOrder } from "../dist/engines.mjs";
import { check } from "./auth.mjs";
import { migrate } from "./model.mjs";
// Workshop files for a frozen F/S 02 quotation revision. Everything is
// regenerated from the revision's saved parameters, so the same revision
// always yields the same cut files and instructions.
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
const STYLE =
  "<style>body{font:14px/1.45 system-ui;margin:32px auto;max-width:900px;color:#23352e;padding:0 16px}h1{font:normal 34px Georgia;margin:0}h2{font:normal 22px Georgia;margin:28px 0 8px;break-after:avoid}" +
  "table{border-collapse:collapse;width:100%;font-size:13px}td,th{border-bottom:1px solid #ccc;padding:5px;text-align:left}.flag{background:#f2dcbf;padding:10px}.ok{background:#dfe9df;padding:10px}" +
  "ol>li{margin-bottom:14px;break-inside:avoid}small{color:#536057}.box{display:inline-block;width:14px;height:14px;border:1px solid #23352e;margin-right:8px;vertical-align:-2px}@media print{body{margin:0}}</style>";
const rows = (cells, tag = "td") => "<tr>" + cells.map((c) => "<" + tag + ">" + esc(c) + "</" + tag + ">").join("") + "</tr>";
// files(hash) returns a stored upload ({ name, body }) or null.
export function workshop(kind, snap, released, files) {
  if (snap.brief.product === "CUSTOM") return imported(kind, snap, released, files);
  check(snap.brief.product === "FS02" && snap.design?.p, "Workshop files are set up for F/S 02 only", 404);
  check(kind !== "saw" && kind !== "order", "Saw lists and supplier orders are made for custom estimates", 404);
  const p = migrate(snap.design.p, snap.brief),
    layout = build(p),
    G = globalThis.FSGeometry,
    m = G.model(p, layout.parts),
    name = snap.ref + (released ? "" : "-RFQ");
  if (kind === "cnc")
    return file(G.nest(layout, p, released), "application/dxf", name + "-nest.dxf");
  if (kind === "parts")
    return file(cutCSV(layout, snap.ref, released), "text/csv; charset=utf-8", name + "-parts.csv");
  const labels = {
    RUNNER: "Drawer runner pairs",
    FOLD: "Desk hinge, stays and mounting",
    LIGHT: "LED lighting and cable management",
    PIANO: "Stainless piano hinge, 1200 mm (cut to the worktop)",
    PIANO1800: "Stainless piano hinge, 1800 mm (cut to the worktop)",
    STAY: "Locking worktop stays (one left, one right)",
    CATCH: "Concealed magnetic catches",
    RAIL: "F/S hang rail: aluminium cleat pairs, 1220 mm",
    FIXKIT: "Wall fixing kits (screws or anchors for the wall)",
    CONNECT: "Cabinet connector bolts",
    LEDCH: "Recessed LED profile, 2 m",
    LEDSTRIP: "24 V LED strip, 2 m",
    DRIVER: "24 V plug-in LED driver",
    SENSOR: "Door sensor switch",
    MONMOUNT: "Slim VESA monitor mounts",
    LOCK: "Keyed worktop lock",
    FINISH: "Finish and consumables",
  };
  const hardware = (snap.design.cost?.items || []).filter((i) => i.code in labels);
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
    rows(["Layout", (layouts.find(([k]) => k === (p.layout ?? "full")) || [, "Full"])[1]]) +
    rows(["Overall width", p.left + p.centre + p.right + " mm"]) +
    (p.left || p.right
      ? rows(["Bays (left / centre / right)", p.left + " / " + p.centre + " / " + p.right + " mm"]) +
        rows(["Box height (side bays / centre)", p.height + " / " + m.centreHeight + " mm"]) +
        rows(["Underside above floor (side bays / centre)", m.sides + " / " + m.mount + " mm"]) +
        rows(["Open worktop surface above floor", m.mount + 36 + " mm"]) +
        rows(["Side / centre depth (excluding 12 mm backs)", p.wing + " / " + p.depth + " mm"])
      : rows(["Centre box height", m.centreHeight + " mm"]) +
        rows(["Underside above floor", m.mount + " mm"]) +
        rows(["Open worktop surface above floor", m.mount + 36 + " mm"]) +
        rows(["Centre depth (excluding 12 mm back)", p.depth + " mm"])) +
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
// Imported design (CUSTOM): the client's own DXF when one was uploaded,
// otherwise Studio's sheet layout of the cut list; parts CSV and a guide
// built from the cut list. The DXF is stamped RFQ only until release.
function imported(kind, snap, released, files) {
  const d = snap.design;
  check(d?.kind === "import" || d?.kind === "estimate", "This revision has no custom estimate", 404);
  const cut = d.rows?.length > 0;
  if (kind === "saw" || kind === "order") {
    check(d.kind === "estimate" && d.cost?.items, "Re-save the estimate to make a " + (kind === "saw" ? "saw list" : "supplier order"), 404);
    return file(kind === "saw" ? sawList(snap, released) : orderSheet(snap, released), "text/html; charset=utf-8");
  }
  check(cut || kind === "guide", "This job has no CNC parts: there is no cut list in its estimate", 404);
  const layout = cut ? importBuild({ ...d.p, rows: d.rows }) : { parts: [], sheets: [] },
    name = snap.ref + (released ? "" : "-RFQ");
  if (kind === "cnc") {
    if (d.dxf) {
      const f = files?.(d.dxf.hash);
      check(f, "The DXF for this revision is missing from Studio", 404);
      return file(released ? f.body : stamp(f.body), "application/dxf", name + "-" + d.dxf.name.replace(/\.dxf$/i, "") + ".dxf");
    }
    return file(globalThis.FSGeometry.nest(layout, d.p, released), "application/dxf", name + "-nest.dxf");
  }
  if (kind === "parts")
    return file(cutCSV(layout, snap.ref, released), "text/csv; charset=utf-8", name + "-parts.csv");
  const b = snap.brief,
    skip = ["CUT", "DELIVERY", "DESIGN", "SHOP", "INSTALL", "OVERHEAD", "EXTRA"],
    hardware = (d.cost?.items || []).filter((i) => !/^PLY/.test(i.code) && !skip.includes(i.code)),
    sheets = {};
  for (const s of layout.sheets) sheets[s.t] = (sheets[s.t] || 0) + 1;
  const html =
    '<!doctype html><html lang="en-AU"><meta charset="utf-8"><title>' + esc(snap.ref) + " · Assembly and installation</title>" + STYLE +
    "<h1>Custom joinery · Assembly and installation</h1>" +
    "<p>" + esc(snap.ref) + " · " + esc(snap.client) + " · " + esc(snap.date) + "</p>" +
    (released
      ? '<p class="ok">Released for manufacture. Parts match the accepted quotation ' + esc(snap.ref) + ".</p>"
      : '<p class="flag">Pre-release copy. Do not cut or install from this document until the job is released for manufacture.</p>') +
    "<h2>Key details</h2><table>" +
    rows(["Overall size (W × H × D)", b.width + " × " + b.height + " × " + b.depth + " mm"]) +
    rows(["Material", b.material + (b.finish ? " · " + b.finish : "")]) +
    (cut
      ? rows(["Design source", d.source + (d.dxf ? " · DXF " + d.dxf.name : " · no DXF, nested layout from Studio")]) +
        rows(["Panels", layout.parts.length + " on " + Object.entries(sheets).map(([t, n]) => n + " × " + t + " mm").join(", ") + " sheets"])
      : rows(["CNC panels", "None: no cut list in this estimate"])) +
    "</table>" +
    (d.kind === "estimate"
      ? "<h2>Scope by section</h2><table>" +
        rows(["Section", "Item", "Qty"], "th") +
        (d.cost?.items || [])
          .filter((i) => i.section && i.section !== "CNC panels" && !skip.includes(i.code))
          .map((i) => rows([i.section, i.name, i.qty + (i.unit && i.unit !== "job" ? " " + i.unit : "")]))
          .join("") +
        "</table>"
      : "<h2>Hardware and extras</h2><table>" +
        (hardware.length ? hardware.map((i) => rows([i.code, i.qty])).join("") : rows(["None listed in the quotation"])) +
        "</table>") +
    "<table>" +
    "</table><p><small>Confirm products against the brief: " + esc(b.hardware) + "</small></p>" +
    "<h2>Steps</h2><ol>" +
    [
      cut
        ? ["Check the parts", [layout.parts.length + " labelled panels. Tick each ID against the part schedule before leaving the CNC workshop.", "Check thickness, grain direction (A along grain) and edge damage. Set aside anything chipped."]]
        : ["Check the materials", ["Check every item in the scope above is on site or in the van before starting."]],
      ["Assemble", ["Assemble to the design drawings" + (d.source ? " from " + d.source : "") + ". Dry-fit first and check the diagonals before fixing."]],
      ["Mark and check the site", ["Check the wall and floor, find studs or confirm the masonry, and check for services before drilling.", "Installation notes: " + (b.install || "none")]],
      ["Install", ["Fix level and plumb with fixings that suit the wall. Fit hardware and adjust doors and drawers."]],
      ["Final checks and handover", ["All fixings tight; doors and drawers adjusted; labels removed; surfaces cleaned.", "Take photos, and show the client how to use and look after the piece."]],
    ]
      .map(([title, lines]) => "<li><b>" + esc(title) + "</b>" + lines.map((l) => "<br>" + esc(l)).join("") + "</li>")
      .join("") +
    "</ol><h2>Part schedule</h2><table>" +
    rows(["Part", "Name", "Material", "mm", "A × B mm (A along grain)", "Sheet"], "th") +
    layout.parts.map((v) => rows([v.id, v.name, v.material, v.t, v.a + " × " + v.d, v.sheet])).join("") +
    "</table><h2>Sign-off</h2>" +
    ["Parts collected and checked", "Assembled and quality checked", "Installed and client shown how to use it"]
      .map((t) => '<p><span class="box"></span>' + esc(t) + " &nbsp; Initials ______ &nbsp; Date ________</p>")
      .join("") +
    "</html>";
  return file(html, "text/html; charset=utf-8");
}
const head = (snap, title, released, before) =>
  '<!doctype html><html lang="en-AU"><meta charset="utf-8"><title>' + esc(snap.ref) + " · " + esc(title) + "</title>" + STYLE +
  "<h1>" + esc(title) + "</h1><p>" + esc(snap.ref) + " · " + esc(snap.client) + " · " + esc(snap.date) + "</p>" +
  (released ? '<p class="ok">Released for manufacture. Matches the accepted quotation ' + esc(snap.ref) + ".</p>" : '<p class="flag">' + esc(before) + "</p>");
const mm = (v) => v.toLocaleString("en-AU") + " mm";
// Saw list: each timber line packed into stock lengths, with the cuts to take from each length.
function sawList(snap, released) {
  const timber = snap.design.cost.items.filter((i) => i.lengths?.length);
  check(timber.length, "This estimate has no timber lines", 404);
  return (
    head(snap, "Saw list", released, "Pre-release copy. Do not cut until the job is released for manufacture.") +
    "<p><small>Cut longest first. Allows " + TIMBER.kerf + " mm per saw cut and " + TIMBER.trim + " mm per length to square the ends. Check every length for splits, twist and knots before marking out.</small></p>" +
    timber
      .map(
        (i) =>
          "<h2>" + esc(i.name) + " · " + esc(i.section) + "</h2><p>" + esc(i.code) + " · " + i.lengths.length + " × " + mm(i.stock) +
          " · " + i.lengths.reduce((a, l) => a + l.cuts.length, 0) + " pieces</p><table>" +
          rows(["", "Length", "Cuts (mm)", "Offcut"], "th") +
          i.lengths
            .map(
              (l, n) =>
                '<tr><td><span class="box"></span></td><td>' + (n + 1) + "</td><td>" +
                l.cuts.map((c) => esc(c.len) + (c.n ? " <small>" + esc(c.n) + "</small>" : "")).join(" · ") +
                "</td><td>" + esc(mm(l.off)) + "</td></tr>",
            )
            .join("") +
          "</table>",
      )
      .join("") +
    "</html>"
  );
}
// Supplier order: materials and hardware from the quotation's standard lines, by supplier.
function orderSheet(snap, released) {
  const lines = supplierOrder(snap.design.cost),
    groups = Map.groupBy(lines, (l) => l.supplier || "Supplier not set in Prices");
  check(lines.length, "This estimate has nothing to order", 404);
  return (
    head(snap, "Supplier order", released, "Pre-release copy: for supplier pricing only. Do not order until the job is released for manufacture.") +
    "<p><small>From the standard lines of " + esc(snap.ref) + " (options the client did not take are left out). Labour, delivery and allowances are not listed. Add approved variations by hand.</small></p>" +
    [...groups]
      .map(
        ([supplier, list]) =>
          "<h2>" + esc(supplier) + "</h2><table>" +
          rows(["SKU", "Code", "Product", "Qty", "Unit", "Est. cost AUD"], "th") +
          list
            .map((l) => rows([l.sku || "—", l.code, l.name, l.qty, l.stock ? "length of " + mm(l.stock) : l.unit || "", l.amount.toFixed(2)]))
            .join("") +
          rows(["", "", "", "", "Total", list.reduce((a, l) => a + l.amount, 0).toFixed(2)]) +
          "</table>",
      )
      .join("") +
    "<p><small>Costs are Studio's price-list rates before GST. Confirm stock, price and lead time with each supplier.</small></p></html>"
  );
}
// Add a visible RFQ ONLY note at the start of the DXF's ENTITIES section.
function stamp(body) {
  const nl = body.includes("\r\n") ? "\r\n" : "\n",
    m = /(^|\r?\n)\s*2\r?\nENTITIES\r?\n/.exec(body);
  if (!m) return body;
  const at = m.index + m[0].length;
  return body.slice(0, at) + ["0", "TEXT", "8", "RFQ_ONLY", "10", "0", "20", "-200", "30", "0", "40", "60", "1", "RFQ ONLY - DO NOT CUT"].join(nl) + nl + body.slice(at);
}