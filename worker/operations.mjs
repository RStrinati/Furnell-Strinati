import { check, origin } from "./auth.mjs";
import {
  intake,
  validate,
  initial,
  estimate,
  study,
  csv,
  migrate,
  importStudy,
  variationCost,
  cleanSections,
} from "./model.mjs";
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
import { appointments, calendar } from "./calendar.mjs";
import { archive, pdf, record, invoicePdf, variationPdf } from "./quote.mjs";
import { readFlow, advance, pay, status, addVariation, decideVariation, phase } from "./flow.mjs";
import { workshop } from "./pack.mjs";
import { records, fit } from "./records.mjs";
import { receive, read as readBlob, ref as blobRef } from "./blobs.mjs";
const [ops, template, supplier] = [
  "1DCrLZwavblZuQba5yQoMhd0CFi9jfevChevI9xV_S8Y",
  "1HOylPRAB-LZq8NdRonNVIzYhUSqrEMsLzWHCakPzXuA",
  "1kniCqLRmBdzf3tYw2_nW7KSfho8daTuWtjcgO-wQxvc",
];
const root = "sheets/v4/spreadsheets/";
const ranges = [
  "Jobs!A1:Q1000",
  "Consultations!A1:I1000",
  "Schedule!A1:J1000",
  "Quotes!A1:P1000",
  "'Studio Projects'!A1:F1000",
  "'Form Responses 1'!A1:F",
];
const heads = [
  "Job ID|Received|Client|Email|Phone|Suburb / address|Service|Stage",
  "Job ID|Founder|Melbourne date|Local start|Action|Calendar event",
  "Job ID|Activity|Assigned to|Start|End|Status",
  "Quote reference|Revision|Job ID|Client|Issued at|Status|Before GST|GST|Total AUD|Estimated job cost|Labour hours|Estimate copy|Client PDF|Frozen snapshot",
  "Job ID|Version|Brief|Design|Updated",
  "Timestamp|Name|Email|Address|Phone number|Comments",
];
function canonical(v) {
  if (Array.isArray(v)) return v.map(canonical);
  return v && typeof v === "object"
    ? Object.fromEntries(
        Object.keys(v)
          .sort()
          .map((k) => [k, canonical(v[k])]),
      )
    : v;
}
const equal = (a, b) =>
  JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));
const jobId = /^K-\d{4,}$/;
const isTest = (r) => /^TEST\b/i.test(r[16] || "") || r[0] === "K-0001";
function empty(rows) {
  const i = rows.findIndex((r) => !r.some(Boolean));
  const row = (i < 0 ? rows.length : i) + 1;
  check(row <= 1000, "Register is full", 409);
  return row;
}
export async function operations(api, store, e, path, d, email) {
  const batch = async (book, rs, raw = false) =>
    (
      await api(
        root +
          book +
          "/values:batchGet?" +
          (raw ? "valueRenderOption=UNFORMATTED_VALUE&" : "") +
          rs.map((r) => "ranges=" + encodeURIComponent(r)).join("&"),
      )
    ).valueRanges.map((v) => v.values || []);
  const write = (changes) =>
    api(root + ops + "/values:batchUpdate", "POST", {
      valueInputOption: "RAW",
      data: changes.map(([range, row]) => ({ range, values: [row] })),
    });
  const [, action, id, ref, extra] = path.split("/");
  check(
    !extra && (!id || jobId.test(id)) && (!ref || /^K-\d+-[RIV]\d+$/.test(ref) || (action === "file" && /^[0-9a-f]{64}$/.test(ref))),
  );
  if (id) {
    const pending = await store.get("pending:" + id);
    if (pending) {
      await write(pending);
      await store.delete("pending:" + id);
    }
  }
  const all = await batch(ops, ranges);
  // Jobs, consultations, schedule and form responses are read from the
  // sheets. 'Quotes' and 'Studio Projects' are a mirror of Studio's own
  // records: if their headings change, Studio keeps working and stops
  // mirroring until they are put back.
  const headed = all.map(
    (r, i) => r[0]?.slice(0, heads[i].split("|").length).join("|") === heads[i],
  );
  headed.forEach((ok, i) =>
    check(ok || i === 3 || i === 4, "Register headings changed. Check schema.", 409),
  );
  const mirrorable = headed[3] && headed[4];
  const [jobs, consult, schedule, quotes, projects, forms] = all;
  const valid = jobs.filter((r) => jobId.test(r[0]));
  check(
    new Set(valid.map((r) => r[0])).size === valid.length,
    "Duplicate Job ID in Jobs",
    409,
  );
  if (action === "sync") {
    check(
      e.REGISTER_FORMS === "on",
      "Hourly reconciliation still owns registration",
      409,
    );
    const rows = intake(valid, forms.slice(1));
    check(jobs.length + rows.length <= 1000, "Jobs register full", 409);
    if (rows.length)
      await write(rows.map((r, i) => ["Jobs!A" + (jobs.length + i + 1), r]));
    return { added: rows.length };
  }
  if (action === "enquire") {
    // From the website's own form (worker/enquire.mjs), already checked there.
    const row = d.row;
    check(Array.isArray(row) && row.length === 6 && row.every((v) => typeof v === "string" && v.length <= 2100));
    await api(
      root + ops + "/values/" + encodeURIComponent("'Form Responses 1'!A1:F") + ":append?valueInputOption=RAW&insertDataOption=INSERT_ROWS",
      "POST",
      { values: [row] },
    );
    let added = 0;
    if (e.REGISTER_FORMS === "on") {
      const rows = intake(valid, [row]);
      check(jobs.length + rows.length <= 1000, "Jobs register full", 409);
      if (rows.length) await write(rows.map((r, i) => ["Jobs!A" + (jobs.length + i + 1), r]));
      added = rows.length;
    }
    return { ok: true, added };
  }
  if (action === "jobs")
    return valid.map((r) => ({
      id: r[0],
      client: r[2],
      stage: phase(r[7]),
      owner: r[8],
      next: r[9] || "",
      due: r[10] || "",
      suburb: r[5] || "",
      test: isTest(r),
    }));
  const job = valid.find((r) => r[0] === id);
  check(job, "Unknown job", 404);
  const index = jobs.indexOf(job) + 1;
  const db = records(store);
  if (!db.imported(id)) {
    // First open since project records moved into Studio: copy them over.
    check(mirrorable, "Register headings changed. Check schema.", 409);
    const matches = projects.filter((r) => r[0] === id);
    check(matches.length <= 1, "Duplicate project", 409);
    db.adopt(
      id,
      matches[0],
      quotes.filter((r) => r[2] === id && r[0]?.startsWith(id + "-R")),
    );
  }
  // Bring the sheets up to date with Studio's records. Returns false if
  // Google is unavailable; the next request tries again.
  async function mirror() {
    const { project, quotes: behind } = db.behind(id);
    if (!project && !behind.length) return true;
    if (!mirrorable) return false;
    try {
      const changes = [];
      if (project) {
        const n = projects.findIndex((r) => r[0] === id) + 1 || empty(projects);
        projects[n - 1] = project.row;
        changes.push(["'Studio Projects'!A" + n, project.row.map(fit)]);
        if (project.row[5] && projects[0][5] !== "Workflow") {
          changes.push(["'Studio Projects'!F1", ["Workflow"]]);
          projects[0][5] = "Workflow";
        }
        if (project.stage && !isTest(job))
          changes.push(["Jobs!H" + index, [project.stage]]);
      }
      for (const q of behind) {
        const n = quotes.findIndex((r) => r[0] === q[0]) + 1 || empty(quotes);
        quotes[n - 1] = q;
        changes.push(["Quotes!A" + n, q.map(fit)]);
      }
      await write(changes);
    } catch {
      return false;
    }
    if (project?.stage && !isTest(job)) job[7] = project.stage;
    db.mirrored(id, behind.map((q) => q[0]));
    return true;
  }
  const synced = await mirror();
  const done = async (result) =>
    (await mirror())
      ? result
      : { ...result, warning: "Saved in Studio. The Google Sheets copy will catch up next time." };
  const row = db.project(id),
    version = Number(row?.[1] || 0),
    brief = row?.[2] ? JSON.parse(row[2]) : null,
    flow = readFlow(row?.[5]);
  let design = row?.[3] ? JSON.parse(row[3]) : null;
  if (design?.p && brief?.product === "FS02")
    design = { ...design, p: migrate(design.p, brief) };
  const history = db.quotes(id);
  // Stored 3D models and drawings, for founders.
  if (action === "file") {
    const b = db.blob(ref),
      body = b && readBlob(db, ref);
    check(body, "File unavailable", 404);
    return new Response(body, {
      headers: { "Content-Type": b.type, "Content-Disposition": (b.type === "application/pdf" ? "inline" : "attachment") + '; filename="' + b.name + '"' },
    });
  }
  check(!ref || ref.startsWith(id + "-"), "Wrong job for revision", 403);
  const previous = history.find((r) => r[0] === ref);
  const snapshot = (r) => {
    const q = history.find((x) => x[0] === r);
    return q?.[13] ? JSON.parse(q[13]) : null;
  };
  const context = () => ({
    test: isTest(job),
    brief,
    design,
    history: history.map((r) => ({ ref: r[0], status: r[5] })),
    snapshot,
    equal,
  });
  if (action === "invoice") {
    const v = flow.invoices.find((x) => x.no === ref);
    check(v, "Invoice unavailable", 404);
    return new Response(invoicePdf(v, snapshot(v.ref), isTest(job)), {
      headers: { "Content-Type": "application/pdf" },
    });
  }
  if (action === "variation") {
    const v = (flow.variations || []).find((x) => x.no === ref);
    check(v, "Variation unavailable", 404);
    return new Response(variationPdf(v, snapshot(flow.accepted.ref), isTest(job)), {
      headers: { "Content-Type": "application/pdf" },
    });
  }
  if (["cnc", "parts", "guide", "saw", "order"].includes(action)) {
    const snap = snapshot(ref);
    check(snap, "Revision unavailable", 404);
    return workshop(
      action,
      snap,
      !!flow.steps.release && flow.accepted?.ref === ref,
      db.file,
    );
  }
  if (["pdf", "estimate"].includes(action)) {
    check(previous && previous[13], "Revision unavailable", 404);
    const snap = JSON.parse(previous[13]);
    return new Response(
      action === "pdf"
        ? pdf(snap, previous[5] === "Issued")
        : JSON.stringify(snap),
      {
        headers: {
          "Content-Type":
            action === "pdf" ? "application/pdf" : "application/json",
        },
      },
    );
  }
  if (["book", "cancel", "move", "available"].includes(action)) {
    const change = async (changes) => {
      if (action === "book" && job[7] === "Enquiry")
        changes.push(["Jobs!H" + index, ["Consultation", d.founder]]);
      await write(changes);
    };
    return calendar(api, id, consult, schedule, action, d, change, store);
  }
  if (action !== "project")
    check(version === d.version, "Project changed. Reopen before saving.", 409);
  check(
    !flow.steps.accept ||
      !["brief", "design", "draft", "issue", "configure", "apply"].includes(action),
    "Accepted on " +
      flow.accepted?.ref +
      ". The brief, design and quotation are locked; add a variation for any change.",
    409,
  );
  async function saveFlow(next) {
    check(row, "Save a brief first");
    db.saveProject(
      id,
      { version: version + 1, brief: row[2], design: row[3], flow: JSON.stringify(next) },
      !isTest(job) && next.stage && next.stage !== job[7] ? next.stage : null,
    );
    return done({ version: version + 1 });
  }
  if (action === "progress") {
    check(brief && design, "Save a design first");
    return saveFlow(advance(flow, context(), d, email));
  }
  if (action === "paid") {
    check(/^K-\d+-I\d+$/.test(ref || ""), "Choose an invoice");
    return saveFlow(pay(flow, ref, d, email));
  }
  // A part of a 3D model or drawings upload. The design refers to it once complete.
  if (action === "upload") return receive(db, d);
  // Estimate templates are shared by every job; saved from an open project.
  if (action === "template" || action === "untemplate") {
    const name = String(d.name || "").trim();
    check(name && name.length <= 60, "Name the template (up to 60 characters)");
    if (action === "untemplate") db.dropTemplate(name);
    else db.putTemplate(name, cleanSections(d.sections), email);
    return { ok: true };
  }
  // Client links: one per revision. Issued revisions only, except on test
  // projects. The link is shown in Studio for a founder to send.
  if (action === "share" || action === "unshare") {
    check(/^K-\d+-R\d+$/.test(ref || "") && previous, "Choose a revision");
    if (action === "unshare") {
      db.unshare(ref);
      return { ok: true };
    }
    check(previous[5] === "Issued" || isTest(job), "Approve and issue this revision before sending it to the client", 409);
    check(!history.some((r) => Number(r[1]) > Number(previous[1]) && (r[5] === "Issued" || isTest(job))), "A newer revision exists. Share that one.", 409);
    const s = db.share(id, ref, email, isTest(job));
    return { url: origin + "/q/" + s.token };
  }
  // Include the options a client ticked online: they become ordinary lines in
  // the working estimate, ready for a new revision.
  if (action === "apply") {
    check(/^K-\d+-R\d+$/.test(ref || "") && previous, "Choose a revision");
    const response = db.shares(id).filter((s) => s.ref === ref && s.response).at(-1)?.response;
    check(response?.options?.length, "The client did not choose any options", 409);
    check(design?.kind === "estimate", "Options are set up for custom estimates", 409);
    const snap = snapshot(ref);
    check(
      equal({ p: snap.design.p, sections: snap.design.sections, rows: snap.design.rows }, { p: design.p, sections: design.sections, rows: design.rows }),
      "The estimate changed after " + ref + ". Include the options by hand in Design.",
      409,
    );
    const next = structuredClone(design);
    for (const o of response.options) {
      const l = next.sections[o.line[0]]?.lines[o.line[1]];
      check(l?.optional, "Option " + o.name + " no longer matches the estimate", 409);
      delete l.optional;
    }
    const model = importStudy(brief, next, (await getRates()).stockRows);
    return save(brief, model, "Quoting");
  }
  // Variations after acceptance: priced with the accepted quotation's
  // contingency and margin and the current price list.
  if (action === "vary") {
    check(flow.accepted, "Variations start after the quotation is accepted", 409);
    const snap = snapshot(flow.accepted.ref);
    check(Number.isFinite(snap?.design?.p?.margin), "Variations are set up for F/S 02 and custom jobs", 409);
    const { stockRows } = await getRates(),
      v = variationCost(d.lines, snap.design.p, stockRows);
    return saveFlow(addVariation(flow, { ...v, id, title: d.title, gstRate: snap.rates.gst || 0 }, email));
  }
  if (action === "approve" || action === "withdraw") {
    check(/^K-\d+-V\d+$/.test(ref || ""), "Choose a variation");
    return saveFlow(decideVariation(flow, ref, d, email, snapshot(flow.accepted?.ref), action === "approve"));
  }
  async function save(b, model, stage) {
    db.saveProject(
      id,
      {
        version: version + 1,
        brief: JSON.stringify(b),
        design: model == null ? null : JSON.stringify(model),
        flow: row?.[5],
      },
      !isTest(job) &&
        ["Enquiry", "Consultation", "Quoting"].includes(phase(job[7]))
        ? stage
        : null,
    );
    return done({ version: version + 1 });
  }
  if (action === "brief") {
    validate(d.brief);
    const priced = await getRates();
    estimate(d.brief, priced.rates, priced.stockRows);
    if (equal(brief, d.brief)) return { version };
    if (
      design &&
      [
        "product",
        "width",
        "height",
        "depth",
        "drawers",
        "shelves",
        "trays",
        "desktop",
        "led",
        "material",
      ].every((k) => brief[k] === d.brief[k])
    )
      return save(d.brief, design, "Quoting");
    check(
      !design || d.reset === true,
      "Confirm resetting the working design",
      409,
    );
    return save(d.brief, null, "Quoting");
  }
  const info = {
    id,
    version,
    brief,
    design,
    test: isTest(job),
    client: job[2],
    email: job[3],
    phone: job[4],
    address: job[5],
    notes: job[16],
    // Test jobs never change the Jobs stage, so show where the rehearsal has got to.
    stage: isTest(job)
      ? flow.stage
        ? phase(flow.stage)
        : db.shares(id).length || history.some((r) => r[5] === "Issued")
          ? "Quote sent"
          : brief && ["Enquiry", "Consultation"].includes(phase(job[7]))
            ? "Quoting"
            : phase(job[7])
      : phase(job[7]),
    owner: job[8] || "",
    nextAction: job[9] || "",
    due: job[10] || "",
    received: job[1] || "",
    history: history.map((r) => ({ ref: r[0], status: r[5], total: r[8], issued: r[4] || "" })),
    synced,
  };
  if (action === "project") {
    info.events = await appointments(api, id, consult);
    info.templates = db.templates();
  }
  // Call sheet: save the brief and the F/S 02 design in one step. The layout
  // starts from the shared defaults; only the listed fine-tune values override.
  if (action === "configure") {
    const b = validate(d.brief);
    check(b.product === "FS02", "The call sheet is set up for F/S 02");
    const { rates: r, stockRows: s } = await getRates();
    const p = initial(b, r),
      tune = d.tune && typeof d.tune === "object" ? d.tune : {};
    for (const k of ["left", "right", "centreH", "drop", "leaf", "depth", "cornerR", "notch", "grommets", "grommetD"])
      // A bay left out of the layout stays at 0 mm.
      if (tune[k] != null && !((k === "left" || k === "right") && p[k] === 0)) {
        check(Number.isFinite(tune[k]), "Check " + k);
        p[k] = tune[k];
      }
    p.centre = b.width - p.left - p.right;
    const model = study(b, p, s);
    if (equal(brief, b) && equal(design, model)) return { version };
    return save(b, model, "Quoting");
  }
  if (!brief) {
    check(action === "project", "Save a brief first");
    const { rates: r, stockRows: s } = await getRates();
    return { ...info, rates: r, csv: csv(s) };
  }
  async function getRates() {
    const [[rateTable], [stockRows]] = await Promise.all([
      batch(template, ["'Studio Rates'!A1:B100"], true),
      batch(supplier, ["Prices!A1:M500"], true),
    ]);
    check(
      rateTable[0]?.[0] === "FS_RATE" && stockRows[0]?.[0] === "Code",
      "Review pricing table headings",
      409,
    );
    const rateRows = rateTable.slice(1);
    const rates = Object.fromEntries(rateRows.filter((r) => r[0]));
    rates.gst = e.GST_REGISTERED === "true" ? 0.1 : 0;
    return { rates, stockRows };
  }
  const { rates, stockRows } = await getRates();
  const quick = estimate(brief, rates, stockRows, design);
  if (action === "project")
    return {
      ...info,
      shares: db.shares(id).map((s) => ({
        ref: s.ref,
        at: s.at,
        url: s.revoked ? null : origin + "/q/" + s.token,
        revoked: s.revoked,
        response: s.response,
      })),
      rates,
      quick,
      csv: csv(stockRows),
      initial: initial(brief, rates),
      flow: status(flow, context()),
    };
  if (action === "design") {
    let model;
    if (brief.product === "FS02") model = study(brief, d.model, stockRows);
    else if (brief.product === "CUSTOM") {
      // Imported cut list, plus an optional DXF sent once as text and kept
      // by its SHA-256, so frozen quotations point at the exact file.
      const m = d.model && typeof d.model === "object" ? d.model : {};
      let dxf = m.dxf || null;
      if (typeof m.dxfText === "string") {
        check(
          m.dxfText.length <= 1_900_000 &&
            /\bSECTION\b/.test(m.dxfText) &&
            /\bENTITIES\b/.test(m.dxfText) &&
            !m.dxfText.includes("\0"),
          "Choose an ASCII DXF file of 1.9 MB at most",
        );
        const hash = hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(m.dxfText))),
          name = String(m.dxfName || "design.dxf").replace(/[^\w .()-]/g, "_").slice(0, 200);
        db.putFile(hash, name, m.dxfText);
        dxf = { hash, name, size: m.dxfText.length };
      } else if (dxf) check(db.file(dxf.hash), "DXF missing. Upload it again.");
      // A picture of the design for the client page (a render or photo),
      // sent once as a data URL and kept by its SHA-256 like the DXF.
      let image = m.image || null;
      if (m.imageData === null) image = null;
      else if (typeof m.imageData === "string") {
        const head = /^data:(image\/(?:jpeg|png|webp));base64,/.exec(m.imageData),
          type = head?.[1];
        check(
          type && m.imageData.length <= 1_900_000 && /^[A-Za-z0-9+/]+=*$/.test(m.imageData.slice(head[0].length)),
          "Choose a JPG, PNG or WebP image of 1.4 MB at most",
        );
        const hash = hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(m.imageData))),
          name = String(m.imageName || "design").replace(/[^\w .()-]/g, "_").slice(0, 200);
        db.putFile(hash, name, m.imageData);
        image = { hash, name, type, size: m.imageData.length };
      } else if (image) check(db.file(image.hash), "Design image missing. Upload it again.");
      const model3d = blobRef(db, m.model3d, "model/gltf-binary"),
        drawings = blobRef(db, m.drawings, "application/pdf");
      model = importStudy(brief, { kind: m.kind, source: m.source, rows: m.rows, p: m.p, sections: m.sections, dxf, image, model3d, drawings }, stockRows);
    } else {
      check(
        Array.isArray(d.model?.state?.cabinets) &&
          d.model.state.cabinets.length <= 40 &&
          Array.isArray(d.model.lines),
        "Invalid cabinet design",
      );
      check(
        !/[<>]|"(__proto__|constructor|prototype)"/.test(
          JSON.stringify(d.model),
        ),
        "Invalid design characters",
      );
      model = d.model;
    }
    if (equal(design, model)) return { version };
    return save(brief, model, "Quoting");
  }
  check(design, "Save a design first");
  const rev = Math.max(0, ...history.map((r) => Number(r[1]) || 0)) + 1;
  const fs =
    brief.product === "FS02"
      ? study(brief, design.p, stockRows)
      : brief.product === "CUSTOM"
        ? importStudy(brief, design, stockRows)
        : null;
  const amount = fs ? +fs.cost.price.toFixed(2) : quick.target;
  const snap = {
    id,
    rev,
    ref: id + "-R" + rev,
    version,
    client: job[2],
    brief,
    design: fs || design,
    quick,
    rates,
    amount,
    gst: +(amount * rates.gst).toFixed(2),
    cost: fs ? +fs.cost.loaded.toFixed(2) : quick.cost,
    hours: fs ? (fs.kind === "estimate" ? fs.cost.hours : fs.p.design + fs.p.shop + fs.p.install) : "",
    sample: !fs || fs.cost.sample || rates.approved !== 1,
    date: new Date().toISOString().slice(0, 10),
  };
  if (action === "draft") {
    const last = history.find((r) => +r[1] === rev - 1);
    if (last?.[5] === "Draft" && last[13]) {
      const old = JSON.parse(last[13]);
      if (
        equal({ ...snap, rev: old.rev, ref: old.ref, date: old.date }, old)
      )
        return { ref: old.ref };
    }
    check(!history.some((r) => r[0] === snap.ref), "Review revision", 409);
    // Commit once, before attempting optional private Drive copies.
    db.putQuote(record(snap));
    const sheets = await mirror();
    try {
      const [estimateLink, pdfLink] = await Promise.all([
        archive(
          api,
          snap.ref + ".json",
          JSON.stringify(snap),
          "application/json",
        ),
        archive(api, snap.ref + ".pdf", pdf(snap), "application/pdf"),
      ]);
      db.setQuote(snap.ref, { 11: estimateLink, 12: pdfLink });
    } catch {
      return {
        ref: snap.ref,
        warning: "Draft saved in Studio. Drive mirror unavailable.",
      };
    }
    return sheets ? done({ ref: snap.ref }) : { ref: snap.ref, warning: "Draft saved in Studio. The Google Sheets copy will catch up next time." };
  }
  if (action === "issue") {
    check(
      previous &&
        previous[5] === "Draft" &&
        +previous[1] === rev - 1 &&
        d.confirm === ref &&
        !isTest(job) &&
        !snap.sample &&
        rates.identity === 1,
      "Issue blocked. Check test status, approval, supplier rates and identity.",
      403,
    );
    const old = JSON.parse(previous[13]);
    check(
      equal({ ...snap, rev: old.rev, ref, date: old.date }, old),
      "Costs or design changed. Create a new revision.",
      409,
    );
    const url = await archive(
      api,
      ref + "-issued.pdf",
      pdf(old, true),
      "application/pdf",
    );
    db.setQuote(ref, {
      4: new Date().toISOString(),
      5: "Issued",
      12: url,
      13: JSON.stringify({ ...old, approvedBy: email }),
    });
    db.stage(id, "Quote sent");
    return done({ ref });
  }
  check(false, "Unknown operation", 404);
}
