const $ = (id) => document.getElementById(id),
  form = $("brief"),
  notice = (t) => ($("notice").textContent = t);
let briefEdited = false;
form.addEventListener("input", () => {
  briefEdited = true;
});
let jobs = [],
  x,
  active,
  opening = 0;
const fields = {
  width: "Overall width · mm",
  height: "Side bay height · mm",
  depth: "Side bay depth · mm",
  desktop: "Worktop height above floor · mm",
  drawers: "Drawers",
  shelves: "Shelves",
  trays: "Paper dividers",
  material: "Material",
  finish: "Finish",
  storage: "Storage",
  hardware: "Hardware",
  budget: "Budget · AUD",
  install: "Installation requirements",
};
const FS02 = {
  width: "2200",
  height: "1200",
  depth: "350",
  desktop: "750",
  drawers: "3",
  shelves: "3",
  trays: "3",
  material: "Birch plywood",
  finish: "To confirm",
  storage: "Side storage and paper trays",
  hardware: "Folding mechanism and drawer runners",
  install: "Wall mounted. Confirm wall type, studs and services.",
};
for (const [name, text] of Object.entries(fields)) {
  const l = document.createElement("label"),
    input = document.createElement("input");
  l.textContent = text;
  input.name = name;
  input.maxLength = 1200;
  if (Object.keys(fields).indexOf(name) < 7) {
    input.type = "number";
    input.min = 0;
    input.required = true;
  }
  // New briefs start from the standard F/S 02 so every job begins the same way.
  input.defaultValue = FS02[name] ?? (input.type === "number" ? "0" : "");
  l.append(input);
  $("fields").append(l);
}
const button = (label, fn) => {
  const b = document.createElement("button");
  b.textContent = label;
  b.onclick = () => run(fn);
  return b;
};
async function run(fn) {
  try {
    notice("Working…");
    await fn();
    if ($("notice").textContent === "Working…") notice("");
  } catch (e) {
    notice(e.message);
    if ($("editor").open) $("feedback").textContent = e.message;
  }
}
async function api(path, data) {
  const res = await fetch("/api/" + path, {
    cache: "no-store",
    redirect: "error",
    ...(data
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Studio": "1" },
          body: JSON.stringify(data),
        }
      : {}),
  });
  const v = await res.json();
  $("connect").hidden = res.status !== 428;
  if (!res.ok) throw Error(v.error || "Reconnect to Studio");
  return v;
}
function list() {
  $("list").replaceChildren();
  const filtered = jobs.filter(
    (j) =>
      (!$("stage").value || j.stage === $("stage").value) &&
      (j.id + " " + j.client)
        .toLowerCase()
        .includes($("search").value.toLowerCase()),
  );
  for (const j of filtered) {
    const b = button(j.client, () => openProject(j.id)),
      s = document.createElement("small");
    s.textContent = [j.id, j.stage, j.test ? "TEST" : j.owner]
      .filter(Boolean)
      .join(" · ");
    b.append(s);
    b.classList.toggle("active", active === j.id);
    $("list").append(b);
  }
  if (!filtered.length) $("list").textContent = "No matching projects";
}
async function load() {
  jobs = await api("jobs");
  $("stage").length = 1;
  for (const s of new Set(jobs.map((j) => j.stage).filter(Boolean)))
    $("stage").add(new Option(s, s));
  list();
  if (active) await openProject(active);
}
$("search").oninput = $("stage").onchange = list;
$("reload").onclick = () => run(load);
async function change(action, data, fullPath = false) {
  const id = x.id;
  const response = await api(fullPath ? action : action + "/" + id, {
    version: x.version,
    ...data,
  });
  if (active === id) await openProject(id);
  return response;
}
function when(e) {
  return {
    founder: $("who").value,
    start: $("time").value,
    event: e?.id,
    etag: e?.etag,
    confirm: true,
  };
}
async function openProject(id) {
  const seq = ++opening;
  const data = await api("project/" + id);
  if (seq !== opening) return;
  active = id;
  x = data;
  jobs.find((j) => j.id === id).stage = x.stage;
  list();
  $("project").hidden = false;
  $("intro").hidden = true;
  $("meta").textContent =
    id + "   /   " + x.stage + (x.test ? "   /   TEST · Issue disabled" : "");
  $("name").textContent = x.client;
  if (x.synced === false)
    notice(
      "Saved in Studio. The Google Sheets copy is behind and will catch up on the next open or save.",
    );
  $("contact").textContent = [x.email, x.phone, x.address]
    .filter(Boolean)
    .join("   ·   ");
  $("notes").textContent = x.notes || "No notes";
  $("events").replaceChildren();
  $("book").disabled = !!x.events.length;
  $("time").value = x.events[0]?.start || "";
  $("who").value = x.events[0]?.founder || "Rico";
  $("free").textContent = "";
  $("who").disabled = !!x.events.length;
  for (const e of x.events) {
    const row = document.createElement("div");
    row.append(
      e.founder +
        " · " +
        e.start.replace("T", " ") +
        " – " +
        e.end.slice(11) +
        " ",
      button("Reschedule", async () => {
        if (
          confirm("Move " + id + " to " + $("time").value + " Melbourne time?")
        )
          await change("move", when(e));
      }),
      " ",
      button("Cancel", async () => {
        if (confirm("Cancel " + id + " on " + e.start + "?"))
          await change("cancel", when(e));
      }),
    );
    $("events").append(row);
  }
  form.reset();
  briefEdited = false;
  for (const [k, v] of Object.entries(x.brief || {})) {
    const el = form.elements.namedItem(k);
    if (el) el[el.type === "checkbox" ? "checked" : "value"] = v;
  }
  $("tools").hidden = !x.brief;
  if (!x.brief) return;
  $("price").textContent = x.quick.pending
    ? x.quick.range
    : "AUD " + x.quick.target.toLocaleString("en-AU") + "  ·  " + x.quick.range;
  $("basis").textContent =
    "Preliminary estimate · " +
    x.quick.tax +
    " · " +
    (x.rates.approved === 1 ? "Review supplier basis" : "Sample rates only");
  $("summary").textContent = [
    x.brief.product === "FS02" && x.brief.layout && x.brief.layout !== "full"
      ? $("brief").elements.layout.selectedOptions[0]?.textContent
      : "",
    x.brief.material,
    x.brief.storage,
    x.brief.desktop ? "Desktop " + x.brief.desktop + " mm" : "",
    x.brief.led ? "Integrated LED" : "",
    x.brief.verified ? "Site verified" : "Provisional measurements",
    x.design?.panels
      ? x.design.panels +
        " panels / " +
        x.design.sheets.length +
        " sheets / AUD " +
        x.design.cost.price.toFixed(2) +
        (x.design.cost.sample ? " sample" : "")
      : x.design
        ? "Saved"
        : "No saved design",
  ]
    .filter(Boolean)
    .join(" · ");
  $("draft").disabled = !x.design;
  $("revisions").replaceChildren();
  for (const q of x.history) {
    const r = document.createElement("div"),
      a = document.createElement("a");
    a.href = "/api/pdf/" + id + "/" + q.ref;
    a.target = "_blank";
    a.rel = "noopener";
    a.textContent = q.ref + " · " + q.status + " · " + q.total + " · View PDF";
    r.append(a);
    if (
      q.status === "Draft" &&
      !x.test &&
      x.brief.verified &&
      x.rates.approved === 1 &&
      x.rates.identity === 1 &&
      !x.design?.cost?.sample
    )
      r.append(
        " ",
        button("Approve and issue", async () => {
          if (
            confirm(
              "Approve and register " +
                q.ref +
                " as issued? No email will be sent.",
            )
          ) {
            await api("issue/" + id + "/" + q.ref, {
              version: x.version,
              confirm: q.ref,
            });
            await openProject(id);
          }
        }),
      );
    shareRow(r, q, id);
    $("revisions").append(r);
  }
  delivery();
}
// Client link for a revision: Studio makes the link, a founder sends it.
function shareRow(r, q, id) {
  const mine = (x.shares || []).filter((s) => s.ref === q.ref),
    live = mine.find((s) => s.url),
    reply = mine.findLast((s) => s.response)?.response,
    i = x.history.indexOf(q),
    newer = x.history.slice(i + 1).some((h) => h.status === "Issued" || x.test),
    open = (q.status === "Issued" || x.test) && !newer && !x.flow?.accepted;
  if (live) {
    const box = document.createElement("input");
    box.readOnly = true;
    box.value = live.url;
    box.className = "share";
    box.onfocus = () => box.select();
    r.append(
      document.createElement("br"),
      "Client link ",
      box,
      " ",
      button("Copy", async () => {
        await navigator.clipboard.writeText(live.url);
        notice("Link copied. Send it to the client yourself.");
      }),
      " ",
      button("Turn off link", async () => {
        if (confirm("Turn off the client link for " + q.ref + "? The client will see that the quotation is no longer available."))
          await change("unshare/" + id + "/" + q.ref, { confirm: q.ref }, true);
      }),
    );
  } else if (open && !reply)
    r.append(
      " ",
      button("Make client link", async () => {
        await change("share/" + id + "/" + q.ref, {}, true);
      }),
    );
  if (reply) {
    const p = document.createElement("p");
    p.className = "flag";
    p.textContent =
      "Accepted online by " +
      reply.name +
      " on " +
      reply.at.slice(0, 10) +
      (reply.options.length ? " · with " + reply.options.map((o) => o.name).join(", ") : " · no options") +
      " · AUD " +
      reply.total.toLocaleString("en-AU", { minimumFractionDigits: 2 }) +
      (reply.gst ? " incl. GST" : " (no GST)") +
      ". Check it, then record the acceptance in Delivery." +
      (reply.options.length ? " Include the options first and issue a new revision." : "");
    r.append(p);
    if (reply.options.length && x.brief.product === "CUSTOM" && !x.flow?.accepted)
      r.append(
        button("Include chosen options in the estimate", async () => {
          if (confirm("Make the client's chosen options standard lines in the working estimate?"))
            await change("apply/" + id + "/" + q.ref, { confirm: q.ref }, true);
        }),
      );
  }
}
function link(text, href) {
  const a = document.createElement("a");
  a.href = href;
  a.target = "_blank";
  a.rel = "noopener";
  a.textContent = text;
  return a;
}
function delivery() {
  const f = x.flow,
    id = x.id;
  $("delivery").hidden = !f;
  if (!f) return;
  $("steps").replaceChildren(
    ...f.steps.map((s) => {
      const li = document.createElement("li");
      li.textContent =
        s.label +
        (s.done
          ? " · " +
            s.done.at.slice(0, 10) +
            " · " +
            s.done.by.split("@")[0] +
            (s.done.note ? " · " + s.done.note : "")
          : "");
      li.className = s.done ? "done" : f.next?.key === s.key ? "next" : "";
      return li;
    }),
  );
  const n = f.next,
    box = $("nextStep");
  box.replaceChildren();
  if (n) {
    const note = document.createElement("input");
    note.placeholder = "Note (supplier, order ref, variations…)";
    note.maxLength = 300;
    const label = n.label + (n.ref ? " · " + n.ref : "");
    const go = button("Record: " + label, async () => {
      if (!confirm("Record “" + label + "” for " + id + "?")) return;
      await change("progress", {
        step: n.key,
        confirm: n.ref || true,
        note: note.value,
      });
    });
    go.disabled = !!n.blocked;
    box.append(note, go);
    if (n.blocked) {
      const p = document.createElement("p");
      p.className = "flag";
      p.textContent = n.blocked + ".";
      box.append(p);
    }
  } else box.textContent = "Job complete.";
  $("invoices").replaceChildren();
  for (const v of f.invoices) {
    const r = document.createElement("div");
    r.append(
      link(
        v.no +
          " · " +
          v.kind +
          " · AUD " +
          v.total.toLocaleString("en-AU", { minimumFractionDigits: 2 }) +
          " · due " +
          v.due +
          " · " +
          (v.paid ? "Paid " + v.paid.at.slice(0, 10) : "Unpaid"),
        "/api/invoice/" + id + "/" + v.no,
      ),
    );
    if (!v.paid)
      r.append(
        " ",
        button("Record payment", async () => {
          if (confirm("Record " + v.no + " (AUD " + v.total.toFixed(2) + ") as paid?"))
            await change("paid/" + id + "/" + v.no, { confirm: v.no }, true);
        }),
      );
    $("invoices").append(r);
  }
  if (!f.invoices.length)
    $("invoices").textContent = "The deposit invoice is created when the client accepts.";
  variations(f, id);
  const ref = f.accepted?.ref || x.history.at(-1)?.ref;
  $("pack").replaceChildren();
  const packed = ["FS02", "CUSTOM"].includes(x.brief.product),
    cnc = x.brief.product !== "CUSTOM" || x.design?.rows?.length > 0;
  if (packed && ref) {
    $("pack").append(
      link("Assembly & install guide", "/api/guide/" + id + "/" + ref),
      ...(cnc
        ? [" · ", link("CNC nest · DXF", "/api/cnc/" + id + "/" + ref), " · ", link("Part schedule · CSV", "/api/parts/" + id + "/" + ref)]
        : [" · No CNC parts in this estimate"]),
      ...(x.design?.kind === "estimate"
        ? [
            ...(x.design.cost?.items?.some((i) => i.lengths) ? [" · ", link("Saw list", "/api/saw/" + id + "/" + ref)] : []),
            " · ",
            link("Supplier order", "/api/order/" + id + "/" + ref),
            ...(x.design.drawings ? [" · ", link("Drawings · PDF", "/api/file/" + id + "/" + x.design.drawings.hash)] : []),
          ]
        : []),
    );
    const s = document.createElement("small");
    s.textContent = f.released
      ? "Released for manufacture from " + ref + "."
      : "From " + ref + ". Marked RFQ only — do not cut until released.";
    $("pack").append(s);
  } else
    $("pack").textContent =
      packed
        ? "Prepare a draft quotation to generate the workshop pack."
        : "Workshop pack is set up for F/S 02 and imported designs.";
}
// Price-list codes and names from the project's Prices CSV (quoted cells).
function priceList() {
  return String(x.csv || "")
    .split("\n")
    .slice(1)
    .map((l) => /^"([^"]*)","([^"]*)","([^"]*)"/.exec(l))
    .filter((m) => m && m[1] && m[1] !== "OVERHEAD")
    .map((m) => ({ code: m[1], name: m[2], unit: m[3] }));
}
// Variations after acceptance: list, approve or withdraw, and add a new one.
function variations(f, id) {
  const box = $("variations"),
    el = (tag, text, cls) => {
      const n = document.createElement(tag);
      if (text != null) n.textContent = text;
      if (cls) n.className = cls;
      return n;
    },
    aud = (v) => "AUD " + v.toLocaleString("en-AU", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  box.replaceChildren();
  if (!f.accepted) {
    box.textContent = "Changes after the client accepts are added here as variations.";
    return;
  }
  for (const v of f.variations) {
    const r = el("div");
    r.append(
      link(
        v.no + " · " + v.title + " · " + aud(v.amount + v.gst) + " · " +
          (v.approved ? "Approved " + v.approved.at.slice(0, 10) + (v.approved.note ? " · " + v.approved.note : "") : v.withdrawn ? "Withdrawn" : "Awaiting client approval"),
        "/api/variation/" + id + "/" + v.no,
      ),
    );
    if (!v.approved && !v.withdrawn && !f.steps.find((s) => s.key === "complete")?.done) {
      const note = el("input");
      note.placeholder = "How the client agreed (e.g. signed PDF, email 5 Dec)";
      note.maxLength = 300;
      r.append(
        " ",
        note,
        button("Record approval", async () => {
          if (!note.value.trim()) throw Error("Note how the client agreed to " + v.no + ".");
          if (confirm("Record " + v.no + " (" + aud(v.amount + v.gst) + ") as approved by the client?"))
            await change("approve/" + id + "/" + v.no, { confirm: v.no, note: note.value }, true);
        }),
        button("Withdraw", async () => {
          if (confirm("Withdraw " + v.no + "?")) await change("withdraw/" + id + "/" + v.no, { confirm: v.no, note: note.value }, true);
        }),
      );
    }
    box.append(r);
  }
  if (f.steps.find((s) => s.key === "complete")?.done) return;
  // New variation: a description and lines (price-list items or allowances; negative for a credit).
  const items = priceList(),
    form = el("details"),
    title = el("input"),
    lines = el("div"),
    rows = [];
  form.append(el("summary", "Add a variation"));
  title.placeholder = "What changes, e.g. Add two shelves to the left bay";
  title.maxLength = 120;
  function addRow(type) {
    const row = el("div", null, "vline"),
      kind = type,
      pick = el("select"),
      name = el("input"),
      qty = el("input");
    qty.type = "number";
    qty.step = "any";
    if (kind === "item") {
      for (const i of items) pick.add(new Option(i.code + (i.name && i.name !== i.code ? " · " + i.name : "") + " (" + i.unit + ")", i.code));
      qty.value = 1;
      qty.setAttribute("aria-label", "Quantity (negative to remove)");
      row.append(pick, qty);
    } else {
      name.placeholder = "Allowance, e.g. Electrician";
      name.maxLength = 80;
      qty.value = 0;
      qty.setAttribute("aria-label", "Cost AUD (negative for a credit)");
      row.append(name, qty);
    }
    const entry = () =>
      kind === "item"
        ? { type: "item", code: pick.value, qty: qty.valueAsNumber }
        : { type: "allowance", name: name.value.trim(), cost: qty.valueAsNumber, markup: 0 };
    rows.push(entry);
    row.append(
      button("Remove", () => {
        rows.splice(rows.indexOf(entry), 1);
        row.remove();
      }),
    );
    lines.append(row);
  }
  form.append(
    title,
    el("small", "Lines are priced with the accepted quotation's contingency and margin. Use a negative quantity or cost for a credit."),
    lines,
    button("Add item", () => addRow("item")),
    button("Add allowance", () => addRow("allowance")),
    button("Save variation", async () => {
      if (!title.value.trim()) throw Error("Describe the variation.");
      if (!rows.length) throw Error("Add at least one line.");
      await change("vary", { title: title.value, lines: rows.map((r) => r()) });
      notice("Variation saved. Open its PDF for the client to sign. Nothing has been sent.");
    }),
  );
  box.append(form);
}
$("check").onclick = () =>
  run(async () => {
    $("free").textContent = (await api("available/" + x.id, when(x.events[0])))
      .free
      ? "Available"
      : "Busy";
  });
$("time").oninput = () => ($("free").textContent = "");
$("book").onclick = () =>
  run(async () => {
    if (confirm("Book " + x.id + " at " + $("time").value + " Melbourne time?"))
      await change("book", when());
  });
form.onsubmit = (e) => {
  e.preventDefault();
  run(async () => {
    const brief = {};
    for (const el of form.elements)
      if (el.name)
        brief[el.name] =
          el.type === "checkbox"
            ? el.checked
            : el.type === "number"
              ? +el.value
              : el.value;
    if (
      x.design &&
      [
        "product",
        "layout",
        "width",
        "height",
        "depth",
        "drawers",
        "shelves",
        "trays",
        "desktop",
        "led",
        "material",
      ].some((k) => brief[k] !== (k === "layout" ? (x.brief.layout ?? "full") : x.brief[k])) &&
      !confirm(
        "Replace the working design with the revised brief? Frozen quotes will remain.",
      )
    )
      return;
    await change("brief", { brief, reset: true });
    notice("Brief saved");
    if (e.submitter?.id === "estimateNext") editor("quote");
  });
};
