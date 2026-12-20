import { check } from "./auth.mjs";
import {
  price,
  fields,
  build,
  cost,
  fsParse,
  estimateFrom,
  defaults,
  importBuild,
  bays,
  fromImport,
  estimateCost,
  ADDONS,
  addonHours,
} from "../dist/engines.mjs";
import { SPECS, briefProblems } from "../dist/rules.js";
// One FS02 product specification, shared with the call sheet (rules.js).
// The brief, Quick Quote and Design all read the engine's field table.
export const FS02 = SPECS.FS02;
const r2 = (v) => Math.round(v * 100) / 100;
// Saved designs from before the sheet keys were renamed.
export function migrate(p, b) {
  if (!p) return p;
  const q = { ...p };
  if (q.sheetL == null && q.length != null) {
    q.sheetL = q.length;
    q.sheetW = q.width;
  }
  delete q.length;
  delete q.width;
  if (q.desktop == null && b) q.desktop = b.desktop;
  // Before per-bay heights: three equal boxes on one line.
  if (q.centreH == null) q.centreH = q.height;
  if (q.drop == null) q.drop = 0;
  // Before worktop shaping: a plain rectangular flap.
  for (const k of ["cornerR", "notch", "grommets", "grommetD"])
    if (q[k] == null) q[k] = fields.find((f) => f[0] === k)[2];
  // Before layouts: every design had both side bays.
  q.layout ??= "full";
  return q;
}
export const csv = (rows) =>
  rows
    .map((row) =>
      row
        .map((x) => '"' + String(x ?? "").replaceAll('"', '""') + '"')
        .join(","),
    )
    .join("\n");
export function validate(b) {
  const [problem] = briefProblems(b);
  check(!problem, problem?.message);
  return b;
}
// Default layout for a brief, shared with the call sheet in the browser.
// Labour, contingency and margin come from the Studio Rates sheet.
export const initial = (b, rates = {}) => defaults(b, rates);
export function study(b, p0, stock) {
  const p = migrate(p0, b);
  check(p && typeof p === "object", "Invalid design");
  // A side bay left out of the layout must be 0 mm; every other value in range.
  const layout = b.layout ?? "full";
  check(p.layout === layout, "Update the brief first to change the layout");
  const has = bays(p);
  // Add-ons (monitor mounts, lock) are left out of a design that has none,
  // so designs and quotations saved before add-ons compare unchanged.
  for (const k of ADDONS) if (p[k] === 0) delete p[k];
  for (const [k, label, , min, max] of fields)
    check(
      (ADDONS.includes(k) && p[k] == null) ||
        (Number.isInteger(ADDONS.includes(k) ? p[k] : 0) &&
          Number.isFinite(p[k]) &&
          ((k in has && !has[k]) ? p[k] === 0 : p[k] >= min && p[k] <= max)),
      "Check " + label,
    );
  check(
    p.left + p.centre + p.right === b.width &&
      p.height === b.height &&
      p.wing === b.depth &&
      p.drawers === b.drawers &&
      p.trays === b.trays &&
      p.shelves === b.shelves &&
      p.desktop === b.desktop,
    "Update the brief first to change principal dimensions or quantities",
  );
  let m, a;
  try {
    m = build(p);
    a = cost(p, m, fsParse(csv(stock)), "stock");
  } catch (e) {
    check(false, e.message);
  }
  return {
    p: { ...p, desktop: b.desktop, led: b.led },
    panels: m.parts.length,
    sheets: m.sheets.map((s) => s.t),
    cost: a,
  };
}
// Imported design (product CUSTOM): cut list rows, allowances, chosen
// price-list items and an optional stored DXF. Always re-priced here from
// the current price list, the same way study() re-prices an F/S 02 design.
const range = (k) => fields.find((f) => f[0] === k).slice(3, 5);
const inRange = (v, [min, max]) => Number.isFinite(v) && v >= min && v <= max;
// Estimate lines (custom jobs and variations): price-list items or allowances.
export function cleanLines(lines, { negative = false } = {}) {
  check(Array.isArray(lines) && lines.length <= 60, "Up to 60 lines per section");
  const lo = negative ? -1e6 : 0;
  return lines.map((l) => {
    check(l && typeof l === "object", "Check the lines");
    const optional = l.optional === true;
    if (l.type === "allowance") {
      check(typeof l.name === "string" && l.name.trim() && l.name.length <= 80, "Name each allowance (up to 80 characters)");
      check(inRange(l.cost, [lo, 1e6]) && inRange(l.markup ?? 0, [0, 200]), "Check the cost and markup of " + l.name);
      return { type: "allowance", name: l.name.trim(), cost: l.cost, markup: l.markup ?? 0, ...(optional ? { optional } : {}) };
    }
    if (l.type === "timber") {
      check(/^[A-Z][A-Z0-9_-]{0,30}$/.test(l.code ?? ""), "Choose a timber item");
      check(Array.isArray(l.cuts) && l.cuts.length >= 1 && l.cuts.length <= 40, "Add 1 to 40 cut lengths for " + l.code);
      const cuts = l.cuts.map((c) => {
        check(
          c && inRange(c.len, [1, 12000]) && Number.isInteger(c.qty) && c.qty >= 1 && c.qty <= 500 &&
            (c.name == null || (typeof c.name === "string" && c.name.length <= 60)),
          "Check the cut lengths for " + l.code,
        );
        return { len: c.len, qty: c.qty, name: (c.name || "").trim() };
      });
      return { type: "timber", code: l.code, cuts, ...(optional ? { optional } : {}) };
    }
    check(l.type === "item" && /^[A-Z][A-Z0-9_-]{0,30}$/.test(l.code ?? ""), "Choose a price-list item");
    check(inRange(l.qty, [negative ? -10000 : 0, 10000]), "Check the quantity for " + l.code);
    return { type: "item", code: l.code, qty: l.qty, ...(optional ? { optional } : {}) };
  });
}
export function cleanSections(list) {
  check(Array.isArray(list) && list.length <= 20, "Up to 20 sections");
  const sections = list.map((s) => {
    check(s && typeof s.name === "string" && s.name.trim() && s.name.length <= 80, "Name each section (up to 80 characters)");
    return { name: s.name.trim(), lines: cleanLines(s.lines) };
  });
  check(new Set(sections.map((s) => s.name)).size === sections.length, "Give each section a different name");
  return sections;
}
// Custom job (product CUSTOM): an estimate of sections and lines, with an
// optional imported cut list and DXF. Designs saved as a plain import are
// converted to sections first, at the same price. Always re-priced here.
export function importStudy(b, d0, stock) {
  check(d0 && typeof d0 === "object" && ["import", "estimate"].includes(d0.kind), "Build the estimate first");
  const d = fromImport(d0),
    rows = d.rows ?? [],
    c = d.p;
  check(Array.isArray(rows) && rows.length <= 300, "Import a cut list of up to 300 rows");
  for (const r of rows)
    check(
      r &&
        typeof r.name === "string" &&
        r.name.length <= 120 &&
        (r.material == null || (typeof r.material === "string" && r.material.length <= 80)) &&
        [r.a, r.d, r.t].every(Number.isFinite) &&
        Number.isInteger(r.qty),
      "Check the imported parts",
    );
  check(typeof (d.source ?? "") === "string" && (d.source ?? "").length <= 200, "Check the cut list name");
  check(
    d.dxf == null ||
      (/^[0-9a-f]{64}$/.test(d.dxf.hash) &&
        typeof d.dxf.name === "string" &&
        d.dxf.name.length <= 200 &&
        Number.isInteger(d.dxf.size)),
    "Check the DXF",
  );
  check(
    d.image == null ||
      (/^[0-9a-f]{64}$/.test(d.image.hash) &&
        typeof d.image.name === "string" &&
        d.image.name.length <= 200 &&
        /^image\/(jpeg|png|webp)$/.test(d.image.type) &&
        Number.isInteger(d.image.size)),
    "Check the design image",
  );
  const file = (f, what) => {
    check(f == null || (/^[0-9a-f]{64}$/.test(f.hash) && typeof f.name === "string" && f.name.length <= 200 && Number.isInteger(f.size)), "Check the " + what);
    return f ? { hash: f.hash, name: f.name, size: f.size } : null;
  };
  const model3d = file(d.model3d, "3D model"),
    drawings = file(d.drawings, "drawings");
  check(c && typeof c === "object", "Invalid design");
  for (const k of ["sheetL", "sheetW", "kerf", "trim", "risk", "margin"])
    check(inRange(c[k], range(k)), "Check " + fields.find((f) => f[0] === k)[1]);
  const p = Object.fromEntries(["sheetL", "sheetW", "kerf", "trim", "risk", "margin"].map((k) => [k, c[k]]));
  const sections = cleanSections(d.sections);
  check(!d.dxf || rows.length, "Import the cut list that goes with the DXF");
  const clean = rows.map((r) => ({ name: r.name, qty: r.qty, a: r.a, d: r.d, t: r.t, material: r.material || "" }));
  let m = null, a;
  try {
    if (clean.length) m = importBuild({ ...p, rows: clean });
    a = estimateCost({ p, sections }, m, fsParse(csv(stock)));
  } catch (e) {
    check(false, e.message);
  }
  check(a.items.some((i) => i.section), "Add at least one line or a cut list");
  return {
    kind: "estimate",
    source: d.source ?? "",
    rows: clean,
    dxf: d.dxf ? { hash: d.dxf.hash, name: d.dxf.name, size: d.dxf.size } : null,
    // Only present when attached, so earlier quotations compare unchanged.
    ...(d.image ? { image: { hash: d.image.hash, name: d.image.name, type: d.image.type, size: d.image.size } } : {}),
    ...(model3d ? { model3d } : {}),
    ...(drawings ? { drawings } : {}),
    p,
    sections,
    panels: m ? m.parts.length : 0,
    sheets: m ? m.sheets.map((s) => s.t) : [],
    cost: a,
  };
}
// Price variation lines with the accepted quotation's contingency and margin
// and the current price list. Credits (negative lines) are allowed.
export function variationCost(lines, p, stock) {
  const clean = cleanLines(lines, { negative: true });
  check(clean.length, "Add at least one line");
  let a;
  try {
    a = estimateCost({ p: { risk: p.risk, margin: p.margin }, sections: [{ name: "Variation", lines: clean.map(({ optional, ...l }) => l) }] }, null, fsParse(csv(stock)));
  } catch (e) {
    check(false, e.message);
  }
  // No second overhead on a variation.
  const items = a.items.filter((i) => i.section),
    k = (1 + p.risk / 100) / (1 - p.margin / 100),
    amount = Math.round(items.reduce((s, i) => s + i.amount, 0) * k * 100) / 100;
  return { lines: clean, items, amount, sample: a.sample };
}
export function estimate(b, rates, stock, design) {
  check(
    rates.margin >= 0 && rates.margin < 1 && rates.risk >= 0,
    "Check Studio Rates",
  );
  if (b.product === "CUSTOM") {
    // No standard layout to price: the imported cut list is the estimate.
    if (design?.kind === "import" || design?.kind === "estimate")
      return { ...estimateFrom(importStudy(b, design, stock).cost, rates.gst || 0), p: null };
    return {
      cost: 0,
      target: 0,
      labour: 0,
      overhead: 0,
      supply: 0,
      sample: true,
      pending: true,
      range: "Build the estimate in Design to price this job",
      tax: rates.gst ? "including GST" : "no GST added",
      p: null,
    };
  }
  if (b.product === "FS02") {
    // Quick Quote prices the default layout from the same price list and
    // sheet nesting as Design, so the two can only differ by design changes.
    check(stock, "Price list unavailable");
    const p = initial(b, rates);
    let a;
    try {
      a = cost(p, build(p), fsParse(csv(stock)), "stock");
    } catch (e) {
      check(false, e.message);
    }
    const q = estimateFrom(a, rates.gst || 0);
    check(Number.isFinite(q.target) && q.target > 0, "Review missing rates");
    return { ...q, p, items: a.items };
  }
  const p = {
    product: b.product === "FS02" ? "Custom workdesk" : "Entertainment unit",
    width: b.width,
    drawers: b.drawers,
    shelves: Math.max(
      0,
      b.shelves - (b.product === "FS02" ? 3 : Math.ceil(b.width / 600)),
    ),
    pack: 0,
    shop: 0,
    site: 0,
    extra: 0,
  };
  let a;
  try {
    a = price(p, rates);
  } catch (e) {
    check(false, e.message);
  }
  check(Number.isFinite(a.target) && a.target > 0, "Review missing rates");
  return { ...a, p };
}
export function intake(jobs, forms) {
  let n = Math.max(
    0,
    ...jobs.map((r) => Number(/^K-(\d+)$/.exec(r[0])?.[1] || 0)),
  );
  const result = [],
    norm = (s) =>
      String(s || "")
        .trim()
        .toLowerCase(),
    digits = (s) => norm(s).replace(/\D/g, "").replace(/^61/, "0");
  for (const [timestamp, name, email, address, phone, comments = ""] of forms) {
    if (
      !timestamp ||
      !name ||
      !(email || phone) ||
      /\b(test|dummy|sample|testing)\b/i.test([name, email, comments].join(" "))
    )
      continue;
    const matches = [...jobs, ...result].filter(
      (r) =>
        (email && norm(r[3]) === norm(email)) ||
        (phone && digits(r[4]) === digits(phone)),
    );
    if (
      matches.some(
        (r) => r[16]?.includes(timestamp) || !r[16]?.match(/source timestamp/i),
      )
    )
      continue;
    result.push([
      "K-" + String(++n).padStart(4, "0"),
      timestamp.split(" ")[0],
      name,
      email || "",
      phone || "",
      address || "",
      /desk|office/i.test(comments)
        ? "Custom workdesk"
        : /media|entertainment/i.test(comments)
          ? "Entertainment unit"
          : "To confirm",
      "Enquiry",
      "",
      "Review brief and prepare Studio estimate",
      "",
      "",
      "",
      "",
      "",
      "",
      "Source timestamp " + timestamp + "; " + comments,
    ]);
  }
  return result;
}
export function local(date) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Australia/Melbourne",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(date)
      .map((x) => [x.type, x.value]),
  );
  return (
    parts.year +
    "-" +
    parts.month +
    "-" +
    parts.day +
    "T" +
    parts.hour +
    ":" +
    parts.minute
  );
}
export function slot(value) {
  check(/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(value));
  const times = [10, 11]
    .map((h) => new Date(Date.parse(value + "Z") - h * 3600000))
    .filter((d) => isFinite(+d) && local(d) === value);
  check(
    times.length === 1 && +times[0] > Date.now(),
    "Choose an unambiguous future Melbourne time",
  );
  return [times[0], new Date(+times[0] + 1200000)].map((d) => d.toISOString());
}
