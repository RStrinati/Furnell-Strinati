import { check } from "./auth.mjs";
// Delivery workflow after quotation. One record per project, stored as JSON
// in column F of 'Studio Projects'. Steps run strictly in order; each gate is
// checked here so the dashboard and the server agree on what comes next.
export const STEPS = [
  ["accept", "Client accepted quotation", "Accepted"],
  ["release", "Released for manufacture", "Released"],
  ["ordered", "CNC cutting ordered", "Fabrication"],
  ["collected", "Parts collected and checked", "Fabrication"],
  ["assembled", "Assembled and quality checked", "Ready to install"],
  ["installed", "Installed and handed over", "Installed"],
  ["complete", "Paid in full and closed", "Complete"],
];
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
// c: { test, brief, design, history: [{ref,status}], snapshot(ref), equal(a,b) }
export function nextStep(f, c) {
  const i = STEPS.findIndex(([k]) => !f.steps[k]);
  if (i < 0) return null;
  const [key, label, stage] = STEPS[i],
    blocked = [];
  let ref;
  if (key === "accept") {
    const candidates = c.history.filter((q) => c.test || q.status === "Issued");
    ref = candidates.at(-1)?.ref;
    if (!ref)
      blocked.push(c.test ? "Prepare a draft quotation first" : "Approve and issue a quotation first");
    else if (!same(c.snapshot(ref)?.design?.p ?? c.snapshot(ref)?.design, c.design?.p ?? c.design, c.equal))
      blocked.push("The design changed after " + ref + ". Prepare and issue a new revision");
  }
  if (key === "release") {
    const snap = c.snapshot(f.accepted.ref);
    if (!["FS02", "CUSTOM"].includes(c.brief.product)) blocked.push("Release is set up for F/S 02 and imported designs only");
    if (!c.brief.verified) blocked.push("Verify the site dimensions in the brief");
    if (f.invoices.some((v) => v.kind === "Deposit" && !v.paid)) blocked.push("Record the deposit payment");
    if (!same(snap?.design?.p, c.design?.p, c.equal)) blocked.push("The design no longer matches the accepted quotation");
    if (!c.test && snap?.sample) blocked.push("Supplier rates are unverified");
  }
  if (key === "complete" && f.invoices.some((v) => !v.paid)) blocked.push("Record payment of every invoice");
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
      pct = Number.isFinite(+snap.rates.deposit) && snap.rates.deposit !== "" ? +snap.rates.deposit : 0.5;
    check(pct > 0 && pct <= 1, "Check the deposit rate in Studio Rates", 409);
    g.accepted = { ref: n.ref, amount: snap.amount, gst: snap.gst, total: r2(snap.amount + snap.gst) };
    const amount = r2(snap.amount * pct);
    g.invoices.push(invoice(g, snap, "Deposit", amount, r2(amount * (snap.rates.gst || 0)), date, snap.rates));
  }
  if (n.key === "installed") {
    const snap = c.snapshot(g.accepted.ref),
      amount = r2(snap.amount - g.invoices.reduce((s, v) => s + v.amount, 0)),
      gst = r2(snap.gst - g.invoices.reduce((s, v) => s + v.gst, 0));
    if (amount > 0) g.invoices.push(invoice(g, snap, "Balance", amount, gst, date, snap.rates));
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
export function status(f, c) {
  return {
    stage: f.stage || "",
    accepted: f.accepted || null,
    released: !!f.steps.release,
    steps: STEPS.map(([key, label]) => ({ key, label, done: f.steps[key] || null })),
    next: nextStep(f, c),
    invoices: f.invoices,
  };
}
