import { check } from "./auth.mjs";
// Delivery workflow after quotation. One record per project, stored as JSON
// in column F of 'Studio Projects'. Steps run strictly in order; each gate is
// checked here so the dashboard and the server agree on what comes next.
export const STEPS = [
  ["accept", "Client accepted quotation", "Deposit & measure"],
  ["measure", "Site measured and sizes confirmed", "Deposit & measure"],
  ["release", "Released for manufacture", "In production"],
  ["ordered", "CNC cutting ordered", "In production"],
  ["collected", "Parts collected and checked", "In production"],
  ["assembled", "Assembled and quality checked", "In production"],
  ["installed", "Installed and handed over", "Installed"],
  ["complete", "Paid in full and closed", "Closed"],
];
// One stage list for Studio and the Jobs register. Each stage is one thing the
// job waits for. Older names (Studio's eleven stages) are read as their new stage.
export const STAGES = ["Enquiry", "Consultation", "Quoting", "Quote sent", "Deposit & measure", "In production", "Installed", "Closed"];
const LEGACY = {
  "Design brief": "Quoting",
  Design: "Quoting",
  "Formal quotation": "Quote sent",
  Accepted: "Deposit & measure",
  Released: "In production",
  Fabrication: "In production",
  "Ready to install": "In production",
  Complete: "Closed",
};
export const phase = (stage) => LEGACY[stage] || stage || "";
// Deposit on acceptance: Studio Rates `deposit` (a fraction), or 10%.
export const depositRate = (rates) =>
  Number.isFinite(+rates?.deposit) && rates.deposit !== "" && rates.deposit != null ? +rates.deposit : 0.1;
const r2 = (v) => Math.round(v * 100) / 100;
export function readFlow(cell) {
  if (!cell) return { steps: {}, invoices: [] };
  let f;
  try {
    f = JSON.parse(cell);
  } catch {
    check(false, "Workflow record unreadable. Check 'Studio Projects' column F.", 409);
  }
  return { steps: {}, invoices: [], ...f };
}
const same = (a, b, eq) => !!a && !!b && eq(a, b);
// What must not change after a quotation: the F/S 02 layout, or a custom
// estimate's sections, cut list, DXF and allowances.
const core = (d) =>
  d?.kind === "estimate" ? { p: d.p, sections: d.sections, rows: d.rows, dxf: d.dxf, image: d.image, model3d: d.model3d, drawings: d.drawings } : (d?.p ?? d);
// c: { test, brief, design, history: [{ref,status}], snapshot(ref), equal(a,b) }
// Jobs released before the measure step existed count it as done.
const did = (f, k) => f.steps[k] || (k === "measure" && f.steps.release ? { ...f.steps.release, note: "Measured before release" } : null);
export function nextStep(f, c) {
  const i = STEPS.findIndex(([k]) => !did(f, k));
  if (i < 0) return null;
  const [key, label, stage] = STEPS[i],
    blocked = [];
  let ref;
  if (key === "accept") {
    const candidates = c.history.filter((q) => c.test || q.status === "Issued");
    ref = candidates.at(-1)?.ref;
    if (!ref)
      blocked.push(c.test ? "Prepare a draft quotation first" : "Approve and issue a quotation first");
    else if (!same(core(c.snapshot(ref)?.design), core(c.design), c.equal))
      blocked.push("The design changed after " + ref + ". Prepare and issue a new revision");
  }
  if (key === "release") {
    const snap = c.snapshot(f.accepted.ref);
    if (!["FS02", "CUSTOM"].includes(c.brief.product)) blocked.push("Release is set up for F/S 02 and imported designs only");
    if (f.invoices.some((v) => v.kind === "Deposit" && !v.paid)) blocked.push("Record the deposit payment");
    if (!same(core(snap?.design), core(c.design), c.equal)) blocked.push("The design no longer matches the accepted quotation");
    if (!c.test && snap?.sample) blocked.push("Supplier rates are unverified");
  }
  if (key === "complete" && f.invoices.some((v) => !v.paid)) blocked.push("Record payment of every invoice");
  const open = (f.variations || []).filter((v) => !v.approved && !v.withdrawn);
  if (["installed", "complete"].includes(key) && open.length)
    blocked.push("Approve or withdraw variation " + open.map((v) => v.no).join(", "));
  return { key, label, stage, ref, blocked: blocked.join(". ") };
}
function invoice(f, snap, kind, amount, gst, date, rates) {
  const days = Number.isFinite(+rates.payment_days) && rates.payment_days !== "" ? +rates.payment_days : 7;
  return {
    no: snap.id + "-I" + (f.invoices.length + 1),
    kind,
    ref: snap.ref,
    amount,
    gst,
    total: r2(amount + gst),
    date,
    due: new Date(Date.parse(date) + days * 864e5).toISOString().slice(0, 10),
    paid: null,
  };
}
// Applies a step and returns the new record and the Jobs stage to set.
export function advance(f, c, d, email) {
  const n = nextStep(f, c);
  check(n && d.step === n.key, "That step is not next. Reload the project.", 409);
  check(!n.blocked, n.blocked, 409);
  check(d.confirm === (n.ref || true), "Confirm the step", 400);
  const note = String(d.note || "").slice(0, 300),
    at = new Date().toISOString(),
    date = at.slice(0, 10);
  const g = structuredClone(f);
  g.steps[n.key] = { at, by: email, note };
  if (n.key === "accept") {
    const snap = c.snapshot(n.ref),
      pct = depositRate(snap.rates);
    check(pct > 0 && pct <= 1, "Check the deposit rate in Studio Rates", 409);
    g.accepted = { ref: n.ref, amount: snap.amount, gst: snap.gst, total: r2(snap.amount + snap.gst) };
    const amount = r2(snap.amount * pct);
    g.invoices.push(invoice(g, snap, "Deposit", amount, r2(amount * (snap.rates.gst || 0)), date, snap.rates));
  }
  if (n.key === "installed") {
    // Balance: the accepted quotation plus approved variations, less invoices so far.
    const snap = c.snapshot(g.accepted.ref),
      approved = (g.variations || []).filter((v) => v.approved),
      amount = r2(snap.amount + approved.reduce((s, v) => s + v.amount, 0) - g.invoices.reduce((s, v) => s + v.amount, 0)),
      gst = r2(snap.gst + approved.reduce((s, v) => s + v.gst, 0) - g.invoices.reduce((s, v) => s + v.gst, 0));
    if (amount > 0) {
      const inv = invoice(g, snap, "Balance", amount, gst, date, snap.rates);
      if (approved.length) inv.variations = approved.map((v) => v.no);
      g.invoices.push(inv);
    }
  }
  g.stage = n.stage;
  return g;
}
export function pay(f, no, d, email) {
  const g = structuredClone(f),
    v = g.invoices.find((x) => x.no === no);
  check(v, "Unknown invoice", 404);
  check(!v.paid, "Already recorded as paid", 409);
  check(d.confirm === no, "Confirm the payment", 400);
  v.paid = { at: new Date().toISOString(), by: email, note: String(d.note || "").slice(0, 300) };
  return g;
}
// Variations: changes after acceptance, priced like the quotation. Each one is
// drafted, then approved (recording how the client agreed) or withdrawn.
// Approved variations go into the balance invoice, or get their own invoice
// once the balance has been issued.
export function addVariation(f, v, email) {
  check(f.steps.accept, "Variations start after the quotation is accepted", 409);
  check(!f.steps.complete, "This job is complete", 409);
  const g = structuredClone(f);
  g.variations ??= [];
  check(g.variations.length < 50, "Up to 50 variations per job", 409);
  const title = String(v.title || "").trim().slice(0, 120);
  check(title, "Describe the variation");
  g.variations.push({
    no: v.id + "-V" + (g.variations.length + 1),
    title,
    lines: v.lines,
    items: v.items,
    amount: v.amount,
    gst: r2(v.amount * (v.gstRate || 0)),
    sample: v.sample,
    at: new Date().toISOString(),
    by: email,
    approved: null,
  });
  return g;
}
export function decideVariation(f, no, d, email, snap, approve) {
  const g = structuredClone(f),
    v = (g.variations || []).find((x) => x.no === no);
  check(v, "Unknown variation", 404);
  check(!v.approved && !v.withdrawn, "This variation is already " + (v.approved ? "approved" : "withdrawn"), 409);
  check(d.confirm === no, "Confirm the variation", 400);
  check(!g.steps.complete, "This job is complete", 409);
  const record = { at: new Date().toISOString(), by: email, note: String(d.note || "").slice(0, 300) };
  if (!approve) {
    v.withdrawn = record;
    return g;
  }
  v.approved = record;
  // Balance already invoiced: this variation gets its own invoice (a credit if negative).
  if (g.steps.installed && v.amount) {
    const inv = invoice(g, snap, "Variation", v.amount, v.gst, record.at.slice(0, 10), snap.rates);
    inv.variation = v.no;
    g.invoices.push(inv);
  }
  return g;
}
export function status(f, c) {
  return {
    stage: phase(f.stage),
    accepted: f.accepted || null,
    released: !!f.steps.release,
    steps: STEPS.map(([key, label]) => ({ key, label, done: did(f, key) })),
    next: nextStep(f, c),
    invoices: f.invoices,
    variations: f.variations || [],
  };
}
