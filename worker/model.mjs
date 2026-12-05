import { check } from "./auth.mjs";
import {
  price,
  fields,
  build,
  cost,
  fsParse,
  estimateFrom,
} from "../dist/engines.mjs";
const limit = (k) => fields.find((f) => f[0] === k).slice(3, 5);
// One FS02 product specification. The brief, Quick Quote and Design all
// read their limits from the engine's field table.
export const FS02 = {
  width: [1600, 2800],
  height: limit("height"),
  depth: limit("wing"),
  desktop: limit("desktop"),
  drawers: limit("drawers"),
  shelves: limit("shelves"),
  trays: limit("trays"),
};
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
  check(
    b &&
      ["FS02", "FS01"].includes(b.product) &&
      typeof b.verified === "boolean",
  );
  const spec =
    b.product === "FS02"
      ? FS02
      : {
          width: [600, 4800],
          height: [200, 2300],
          depth: [180, 750],
          desktop: [0, 1500],
          drawers: [0, 8],
          shelves: [0, 10],
          trays: [0, 8],
        };
  for (const [k, [min, max]] of Object.entries(spec)) {
    check(
      Number.isInteger(b[k]) && b[k] >= min && b[k] <= max,
      "Check " + k + ": " + min + "–" + max + (/^(drawers|shelves|trays)$/.test(k) ? "" : " mm"),
    );
  }
  for (const k of [
    "material",
    "finish",
    "storage",
    "hardware",
    "budget",
    "install",
    "notes",
  ])
    check(typeof b[k] === "string" && b[k].length <= 1200, "Check " + k);
  check(
    b.material.trim() && typeof b.led === "boolean",
    "Confirm material and lighting",
  );
  return b;
}
// Default layout for a brief. Labour, contingency and margin come from the
// Studio Rates sheet when present, so pricing is managed in one place.
export function initial(b, rates = {}) {
  const p = Object.fromEntries(fields.map(([k, label, v]) => [k, v]));
  const centre = Math.min(1180, Math.round((b.width * 6) / 11)),
    right = Math.round((b.width * 3) / 11),
    num = (v) => typeof v === "number" && Number.isFinite(v),
    pct = (v, d) => (num(v) ? Math.round(v * 10000) / 100 : d);
  // Centre box covers the flap and monitor zone; side bays share its top line
  // and hang below the worktop, kept at least 100 mm off the floor.
  const centreH = Math.max(p.centreH, p.leaf + 120),
    drop = Math.max(
      0,
      Math.min(b.height - centreH, b.desktop - 36 - 100, limit("drop")[1]),
    );
  return {
    ...p,
    centreH,
    drop,
    left: b.width - centre - right,
    centre,
    right,
    height: b.height,
    wing: b.depth,
    depth: Math.min(200, b.depth),
    shelves: b.shelves,
    trays: b.trays,
    drawers: b.drawers,
    desktop: b.desktop,
    led: b.led,
    design: num(rates.design) ? rates.design : p.design,
    shop: num(rates.shop) ? rates.shop + b.drawers : p.shop,
    install: num(rates.install) ? rates.install : p.install,
    risk: pct(rates.risk, p.risk),
    margin: pct(rates.margin, p.margin),
  };
}
export function study(b, p0, stock) {
  const p = migrate(p0, b);
  check(p && typeof p === "object", "Invalid design");
  for (const [k, label, , min, max] of fields)
    check(
      Number.isFinite(p[k]) && p[k] >= min && p[k] <= max,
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
export function estimate(b, rates, stock) {
  check(
    rates.margin >= 0 && rates.margin < 1 && rates.risk >= 0,
    "Check Studio Rates",
  );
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
    return { ...q, p };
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
