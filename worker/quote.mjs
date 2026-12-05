import { check, origin } from "./auth.mjs";
export function pdf(s, issued = false) {
  const { ref, client, brief: b, amount, gst, date } = s;
  let stream = "0.14 0.19 0.16 rg 40 730 515 3 re f\n";
  const line = (y, t, size = 12) => {
    const safe = String(t)
      .normalize("NFKD")
      .replace(/[^ -~]/g, " ")
      .replace(/[()\\]/g, "\\$&");
    stream += "BT /F " + size + " Tf 42 " + y + " Td (" + safe + ") Tj ET\n";
  };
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
      : "F/S 01    Entertainment unit",
    18,
  );
  line(
    537,
    [b.width, b.height, b.depth].join(" x ") +
      " mm   /   " +
      (b.verified ? "Measurements checked" : "Provisional dimensions"),
  );
  line(
    510,
    "Drawers " +
      b.drawers +
      "    Shelves " +
      b.shelves +
      "    Paper dividers " +
      b.trays +
      (b.led ? "    Integrated LED" : ""),
  );
  if (b.desktop) line(486, "Desktop height " + b.desktop + " mm");
  let y = 450;
  for (const [label, v] of [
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
    110,
    issued
      ? "Subject to the agreed scope and written terms."
      : "Indicative pricing. Confirm site dimensions, supply and terms before acceptance.",
    11,
  );
  line(75, "Furnell Strinati    /    St Kilda, Melbourne", 10);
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
  check(/^K-\d+-R\d+(-issued)?\.(pdf|json)$/.test(name));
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
