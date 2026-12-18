import { check, origin } from "./auth.mjs";
import { depositRate } from "./flow.mjs";
function writer() {
  let stream = "0.14 0.19 0.16 rg 40 730 515 3 re f\n";
  const line = (y, t, size = 12, x = 42) => {
    const safe = String(t)
      .normalize("NFKD")
      .replace(/[^ -~]/g, " ")
      .replace(/[()\\]/g, "\\$&");
    stream += "BT /F " + size + " Tf " + x + " " + y + " Td (" + safe + ") Tj ET\n";
  };
  return { line, done: () => finish(stream) };
}
const money = (v) =>
  "AUD " + (+v).toLocaleString("en-AU", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const business = (r = {}) =>
  [r.business || "Furnell Strinati", r.abn ? "ABN " + r.abn : "", "St Kilda, Melbourne"]
    .filter(Boolean)
    .join("    /    ");
export function invoicePdf(v, s, test) {
  const { line, done } = writer(),
    r = s.rates || {};
  line(768, "F/S     FURNELL STRINATI", 22);
  line(745, business(r), 10);
  line(700, test ? "TEST INVOICE   /   NOT FOR PAYMENT" : r.gst ? "TAX INVOICE" : "INVOICE", 16);
  line(667, v.no + "     |     Issued " + v.date + "     |     Due " + v.due);
  line(621, String(s.client).slice(0, 53), 16);
  line(585, "Re: quotation " + v.ref + "   /   F/S 02 Wall-mounted folding workstation");
  line(
    540,
    v.kind === "Deposit"
      ? "Deposit on acceptance of quotation " + v.ref
      : v.kind === "Variation"
        ? (v.amount < 0 ? "Credit for variation " : "Variation ") + v.variation + " to quotation " + v.ref
        : "Balance on installation of quotation " + v.ref,
    14,
  );
  line(515, "Quoted total " + money(s.amount + s.gst));
  if (v.variations?.length) line(497, "Includes approved variations " + v.variations.join(", "), 11);
  line(470, "Amount before GST", 12);
  line(470, money(v.amount), 12, 380);
  line(450, r.gst ? "GST" : "GST (not registered)", 12);
  line(450, money(v.gst), 12, 380);
  line(420, "Total due", 16);
  line(420, money(v.total), 16, 380);
  line(
    350,
    r.bank_account
      ? "Pay to " + (r.bank_name || "Furnell Strinati") + "   BSB " + r.bank_bsb + "   Account " + r.bank_account
      : "Payment details to be confirmed.",
  );
  line(330, "Reference " + v.no);
  line(75, business(r), 10);
  return done();
}
// A variation for the client to agree: what changes and the change in price.
export function variationPdf(v, s, test) {
  const { line, done } = writer(),
    r = s.rates || {},
    credit = v.amount < 0;
  line(768, "F/S     FURNELL STRINATI", 22);
  line(745, business(r), 10);
  line(
    700,
    test
      ? "TEST VARIATION   /   NOT A CONTRACT CHANGE"
      : v.withdrawn
        ? "VARIATION   /   WITHDRAWN"
        : v.approved
          ? "VARIATION   /   APPROVED " + v.approved.at.slice(0, 10)
          : "VARIATION   /   FOR APPROVAL",
    16,
  );
  line(667, v.no + "     |     " + v.at.slice(0, 10) + "     |     to quotation " + s.ref);
  line(621, String(s.client).slice(0, 53), 16);
  let y = 585;
  for (const part of String(v.title).match(/.{1,60}/gs).slice(0, 2)) {
    line(y, part, 14);
    y -= 20;
  }
  y -= 10;
  for (const i of (v.items || []).slice(0, 12)) {
    line(y, (i.code === "ALLOW" ? i.name : i.name || i.code).slice(0, 60) + (i.code === "ALLOW" ? "" : "   x " + i.qty + (i.unit && i.unit !== "job" ? " " + i.unit : "")), 11);
    y -= 16;
  }
  if ((v.items || []).length > 12) line(y, "and " + (v.items.length - 12) + " more lines", 10);
  line(300, credit ? "Credit before GST" : "Change in price before GST", 12);
  line(300, money(v.amount), 12, 380);
  line(280, r.gst ? "GST" : "GST (not registered)", 12);
  line(280, money(v.gst), 12, 380);
  line(250, credit ? "Total credit" : "Total change", 16);
  line(250, money(v.amount + v.gst), 16, 380);
  line(
    200,
    "Quotation " + s.ref + " total " + money(s.amount + s.gst) + ". Approved variations are added to the balance invoice.",
    10,
  );
  line(150, "Approved by client  ______________________________     Date  ____________", 11);
  line(75, business(r), 10);
  return done();
}
export function pdf(s, issued = false) {
  const { ref, client, brief: b, amount, gst, date } = s;
  const { line, done } = writer(),
    r = s.rates || {},
    deposit = depositRate(r),
    validity = Number.isFinite(+r.validity) && r.validity !== "" ? +r.validity : 30;
  line(768, "F/S     FURNELL STRINATI", 22);
  line(
    700,
    issued
      ? "FORMAL QUOTATION"
      : "DRAFT   /   FOR REVIEW ONLY   /   NOT AN OFFER",
    16,
  );
  line(667, ref + "     |     " + date + "     |     AUD");
  line(621, String(client).slice(0, 53), 16);
  line(
    573,
    b.product === "FS02"
      ? "F/S 02    Wall-mounted folding workstation"
      : b.product === "CUSTOM"
        ? "Custom joinery    Designed to your brief"
        : "F/S 01    Entertainment unit",
    18,
  );
  line(
    537,
    (b.product === "FS02" && b.layout === "desk"
      ? b.width + " mm wide"
      : [b.width, b.height, b.depth].join(" x ") + " mm") +
      "   /   " +
      (b.verified ? "Measurements checked" : "Subject to site measure"),
  );
  if (b.product === "CUSTOM")
    line(
      510,
      s.design?.panels
        ? s.design.panels + " CNC-cut panels    Designed to your brief and drawings"
        : "Designed to your brief and drawings",
    );
  else if (b.product === "FS02" && b.layout === "desk")
    line(510, "Desk only, no side bays" + (b.led ? "    Integrated LED" : ""));
  else
    line(
      510,
      (b.product === "FS02" && b.layout === "left"
        ? "With shelving bay    "
        : b.product === "FS02" && b.layout === "right"
          ? "With printer bay    "
          : "") +
      "Drawers " +
        b.drawers +
        "    Shelves " +
        b.shelves +
        "    Paper dividers " +
        b.trays +
        (b.led ? "    Integrated LED" : ""),
    );
  if (b.desktop && b.product !== "CUSTOM") line(486, "Desktop height " + b.desktop + " mm");
  let y = 450;
  const est = b.product === "CUSTOM" && s.design?.kind === "estimate" ? s.design.cost : null;
  if (est) {
    // Custom estimate: material, then each section with its price, then options.
    line(y, "Material - " + (b.material || "To confirm") + (b.finish ? "   /   Finish - " + b.finish : ""), 11);
    y -= 26;
    const shown = est.sections.slice(0, est.options.length ? 6 : 9);
    for (const sec of shown) {
      line(y, String(sec.name).slice(0, 52));
      line(y, money(sec.price), 12, 400);
      y -= 18;
    }
    if (est.sections.length > shown.length) {
      line(y, "and " + (est.sections.length - shown.length) + " more sections (see the estimate)", 10);
      y -= 18;
    }
    if (est.options.length) {
      y -= 8;
      line(y, "Options, not included in the total" + (gst ? " (before GST)" : ""), 11);
      y -= 17;
      for (const o of est.options.slice(0, 3)) {
        line(y, "+ " + String(o.name).slice(0, 50) + (o.qty !== 1 ? " x " + o.qty : ""), 11);
        line(y, money(o.price), 11, 400);
        y -= 16;
      }
      if (est.options.length > 3) line(y, "and " + (est.options.length - 3) + " more options", 10);
    }
  } else for (const [label, v] of [
    ["Material", b.material],
    ["Finish", b.finish],
    ["Storage", b.storage],
    ["Hardware", b.hardware],
    ["Installation", b.install],
  ]) {
    const t = label + " - " + (v || "To confirm");
    for (const part of t.match(/.{1,74}/gs).slice(0, 2)) {
      line(y, part);
      y -= 17;
    }
    y -= 5;
  }
  line(195, "Total AUD " + (amount + gst).toFixed(2), 21);
  line(165, gst ? "Includes GST of AUD " + gst.toFixed(2) : "No GST charged.");
  line(
    135,
    "Payment: " +
      Math.round(deposit * 100) +
      "% deposit on acceptance, balance on installation.   Valid " +
      validity +
      " days from " +
      date +
      ".",
    11,
  );
  line(
    110,
    issued
      ? b.verified
        ? "Subject to the agreed scope and written terms."
        : "Subject to site measure before manufacture, the agreed scope and written terms."
      : "Indicative pricing, subject to site measure. Confirm supply and terms before acceptance.",
    11,
  );
  line(75, business(r), 10);
  return done();
}
function finish(stream) {
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Count 1 /Kids [3 0 R] >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Length " + stream.length + " >>\nstream\n" + stream + "endstream",
  ];
  let out = "%PDF-1.4\n",
    offsets = "";
  objs.forEach((v, i) => {
    offsets += String(out.length).padStart(10, "0") + " 00000 n \n";
    out += i + 1 + " 0 obj\n" + v + "\nendobj\n";
  });
  return (
    out +
    "xref\n0 6\n0000000000 65535 f \n" +
    offsets +
    "trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n" +
    out.length +
    "\n%%EOF"
  );
}
export async function archive(api, name, content, type) {
  check(/^K-\d+-(R\d+(-issued)?|I\d+)\.(pdf|json)$/.test(name));
  const q =
    "trashed=false and name='" +
    name +
    "' and appProperties has { key='fs' and value='studio1' }";
  const { files } = await api(
    "drive/v3/files?q=" + encodeURIComponent(q) + "&fields=files(id)",
  );
  if (files.length) return "https://drive.google.com/open?id=" + files[0].id;
  const boundary = crypto.randomUUID(),
    body =
      "--" +
      boundary +
      "\r\nContent-Type: application/json\r\n\r\n" +
      JSON.stringify({ name, appProperties: { fs: "studio1" } }) +
      "\r\n--" +
      boundary +
      "\r\nContent-Type: " +
      type +
      "\r\n\r\n" +
      content +
      "\r\n--" +
      boundary +
      "--";
  const file = await api(
    "upload/drive/v3/files?uploadType=multipart",
    "POST",
    body,
    { "Content-Type": "multipart/related; boundary=" + boundary },
  );
  return "https://drive.google.com/open?id=" + file.id;
}
export function record(s, estimateLink, pdfLink) {
  return [
    s.ref,
    s.rev,
    s.id,
    s.client,
    "",
    "Draft",
    s.amount,
    s.gst,
    s.amount + s.gst,
    s.cost,
    s.hours,
    estimateLink || origin + "/api/estimate/" + s.id + "/" + s.ref,
    pdfLink || origin + "/api/pdf/" + s.id + "/" + s.ref,
    JSON.stringify(s),
  ];
}
