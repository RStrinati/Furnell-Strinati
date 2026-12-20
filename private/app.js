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
// One stage list for Studio and the Jobs register (worker/flow.mjs STAGES).
const STAGES = ["Enquiry", "Consultation", "Quoting", "Quote sent", "Deposit & measure", "In production", "Installed", "Closed"];
// Who each stage waits on, for grouping the job list.
const WAITS = {
  Enquiry: "Needs you",
  Consultation: "Needs you",
  Quoting: "Needs you",
  "Quote sent": "Waiting on client",
  "Deposit & measure": "Needs you",
  "In production": "In the workshop",
  Installed: "Waiting on client",
  Closed: "Closed",
};
const GROUPS = ["Needs you", "Waiting on client", "In the workshop", "Other", "Closed"];
const el = (tag, text, cls) => {
    const n = document.createElement(tag);
    if (text != null) n.textContent = text;
    if (cls) n.className = cls;
    return n;
  },
  num = (v) => (typeof v === "number" ? v : +String(v ?? "").replace(/[^\d.-]/g, "")),
  aud = (v) => "AUD " + num(v).toLocaleString("en-AU", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
  day = (d) => {
    if (!d) return "";
    const t = new Date(String(d).length <= 10 ? d + "T00:00" : d);
    return isNaN(t) ? String(d) : t.toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short" });
  };
function list() {
  $("list").replaceChildren();
  const q = $("search").value.toLowerCase(),
    filtered = jobs.filter(
      (j) => (!$("stage").value || j.stage === $("stage").value) && (j.id + " " + j.client).toLowerCase().includes(q),
    );
  for (const g of GROUPS) {
    const rows = filtered.filter((j) => (WAITS[j.stage] || "Other") === g);
    if (!rows.length) continue;
    $("list").append(el("h2", g + " · " + rows.length));
    for (const j of rows) {
      const b = button(j.client || j.id, () => openProject(j.id));
      b.className = "row";
      b.append(el("span", [j.id, j.stage, j.test ? "TEST" : j.owner].filter(Boolean).join(" · ")));
      if (j.next || j.due) b.append(el("em", [j.next, j.due && "by " + day(j.due)].filter(Boolean).join(", ")));
      if (active === j.id) b.setAttribute("aria-current", "true");
      $("list").append(b);
    }
  }
  if (!filtered.length) $("list").textContent = "No matching projects";
}
async function load() {
  jobs = await api("jobs");
  $("stage").length = 1;
  const seen = new Set(jobs.map((j) => j.stage).filter(Boolean));
  for (const s of [...STAGES.filter((s) => seen.has(s)), ...[...seen].filter((s) => !STAGES.includes(s))])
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
function link(text, href) {
  const a = document.createElement("a");
  a.href = href;
  a.target = "_blank";
  a.rel = "noopener";
  a.textContent = text;
  return a;
}
async function openProject(id) {
  const seq = ++opening;
  const data = await api("project/" + id);
  if (seq !== opening) return;
  active = id;
  x = data;
  const j = jobs.find((j) => j.id === id);
  if (j) j.stage = x.stage;
  list();
  $("project").hidden = false;
  $("intro").hidden = true;
  if (x.synced === false)
    notice("Saved in Studio. The Google Sheets copy is behind and will catch up on the next open or save.");
  header();
  booking();
  briefForm();
  tools();
  revisions();
  nextCard();
  delivery();
  money();
  files();
  activity();
}
function header() {
  $("meta").textContent = [x.id, x.owner && "Owner " + x.owner, x.received && "Received " + day(x.received), x.test && "TEST · Issue disabled"]
    .filter(Boolean)
    .join("   /   ");
  $("name").textContent = x.client;
  $("contact").replaceChildren(
    ...[x.phone && link(x.phone, "tel:" + x.phone.replace(/\s/g, "")), x.email && link(x.email, "mailto:" + x.email), x.address]
      .filter(Boolean)
      .map((v) => (typeof v === "string" ? el("span", v) : v)),
  );
  const accepted = x.flow?.accepted,
    last = x.history.at(-1);
  $("value").replaceChildren(
    ...(accepted
      ? [el("b", aud(accepted.total)), el("small", "Accepted " + accepted.ref)]
      : last
        ? [el("b", aud(last.total)), el("small", last.ref + " · " + last.status)]
        : x.brief && !x.quick.pending
          ? [el("b", aud(x.quick.target)), el("small", "Quick Quote estimate")]
          : []),
  );
  const at = STAGES.indexOf(x.stage);
  $("track").replaceChildren(
    ...STAGES.map((s, i) => {
      const li = el("li", s, i < at || x.stage === "Closed" ? "done" : i === at ? "now" : "");
      if (i === at) li.setAttribute("aria-current", "step");
      return li;
    }),
  );
  $("notes").textContent = x.notes || "No notes";
}
function booking() {
  const e = x.events[0];
  $("booked").textContent = e
    ? e.founder + " · " + day(e.start) + " " + e.start.slice(11, 16) + " – " + e.end.slice(11, 16) + " Melbourne time"
    : "Not booked.";
  $("bookOpen").textContent = e ? "Move or cancel" : "Book consultation";
  $("events").replaceChildren();
  $("book").hidden = !!x.events.length;
  $("time").value = e?.start || "";
  $("who").value = e?.founder || "Rico";
  $("who").disabled = !!e;
  $("free").textContent = "";
  for (const e of x.events) {
    const row = el("p");
    row.append(
      e.founder + " · " + e.start.replace("T", " ") + " – " + e.end.slice(11) + " ",
      button("Move to this time", async () => {
        if (confirm("Move " + x.id + " to " + $("time").value + " Melbourne time?")) await change("move", when(e));
      }),
      " ",
      button("Cancel", async () => {
        if (confirm("Cancel " + x.id + " on " + e.start + "?")) await change("cancel", when(e));
      }),
    );
    $("events").append(row);
  }
}
function briefForm() {
  form.reset();
  briefEdited = false;
  for (const [k, v] of Object.entries(x.brief || {})) {
    const f = form.elements.namedItem(k);
    if (f) f[f.type === "checkbox" ? "checked" : "value"] = v;
  }
}
function tools() {
  const b = x.brief;
  for (const id of ["quick", "design", "draft"]) $(id).hidden = !b;
  $("draft").disabled = !x.design;
  $("callOpen").hidden = b && b.product !== "FS02";
  if (!b) {
    $("summary").textContent = "No call sheet yet. Open the call sheet during the consultation to take sizes and add-ons with a live price.";
    $("price").textContent = $("basis").textContent = "";
    return;
  }
  // With a saved F/S 02 design, show what that design costs at today's
  // Prices sheet; otherwise the Quick Quote for the brief.
  const cur = x.current && !x.current.problem ? x.current : null,
    shown = cur || x.quick;
  $("price").textContent = shown.pending ? shown.range : "AUD " + shown.target.toLocaleString("en-AU");
  $("basis").textContent =
    (shown.pending ? "" : shown.range + " · ") +
    (cur ? "Saved design at today's prices" : "Quick Quote") +
    " · " +
    shown.tax +
    firmness(shown.items) +
    (x.rates.approved === 1 ? "" : " · rates not yet approved in Studio Rates") +
    (cur && Math.abs(cur.target - x.quick.target) >= 0.01 ? " · Quick Quote for the brief AUD " + x.quick.target.toLocaleString("en-AU") : "") +
    (x.current?.problem ? " · Saved design can't be priced: " + x.current.problem : "");
  $("summary").textContent = [
    b.product === "FS02" && b.layout && b.layout !== "full" ? form.elements.layout.selectedOptions[0]?.textContent : "",
    b.width ? b.width + " mm wide" : "",
    b.material,
    b.desktop ? "Desktop " + b.desktop + " mm" : "",
    b.led ? "Integrated LED" : "",
    b.verified ? "Sizes checked on site" : "Sizes from the call, subject to site measure",
    x.design ? "Design saved" : "No saved design",
  ]
    .filter(Boolean)
    .join(" · ");
}
// How many of a price's lines are estimates rather than checked prices.
function firmness(items) {
  if (!items?.length) return "";
  const est = items.filter((i) => i.status === "estimate");
  return est.length ? " · " + est.length + " of " + items.length + " costs are estimates" : " · every cost is a checked price";
}
const issueReady = () => [
  ["Supplier rates approved in Studio Rates", x.rates.approved === 1],
  ["Business details set in Studio Rates", x.rates.identity === 1],
  ["Priced on real supplier rates, not samples", !x.design?.cost?.sample],
];
async function issue(q) {
  if (confirm("Approve and register " + q.ref + " as issued? No email will be sent.")) {
    await api("issue/" + x.id + "/" + q.ref, { version: x.version, confirm: q.ref });
    await openProject(x.id);
  }
}
function revisions() {
  const box = $("revisions"),
    id = x.id;
  box.replaceChildren();
  $("formal").hidden = !x.history.length;
  for (const q of [...x.history].reverse()) {
    const r = el("div", null, "rev");
    r.append(
      link(q.ref + " · " + q.status + " · " + aud(q.total), "/api/pdf/" + id + "/" + q.ref),
      q.issued ? el("small", "Issued " + day(q.issued)) : "",
    );
    const share = (x.shares || []).filter((s) => s.ref === q.ref).findLast((s) => s.url);
    if (share) r.append(linkBox(q, share));
    box.append(r);
  }
}
function linkBox(q, live) {
  const wrap = el("div", null, "linkbox"),
    input = el("input");
  input.readOnly = true;
  input.value = live.url;
  input.setAttribute("aria-label", "Client link for " + q.ref);
  input.onfocus = () => input.select();
  wrap.append(
    input,
    button("Copy", async () => {
      await navigator.clipboard.writeText(live.url);
      notice("Link copied. Send it to the client yourself.");
    }),
    button("Turn off", async () => {
      if (confirm("Turn off the client link for " + q.ref + "? The client will see that the quotation is no longer available."))
        await change("unshare/" + x.id + "/" + q.ref, { confirm: q.ref }, true);
    }),
  );
  for (const b of wrap.querySelectorAll("button")) b.className = "q s";
  return wrap;
}
// The next step: one thing to do now, who it waits on, and what is holding it.
const TITLES = {
  measure: "Measure the site and confirm the sizes",
  release: "Release the job for manufacture",
  ordered: "Order the CNC cutting",
  collected: "Collect and check the parts",
  assembled: "Assemble and quality check",
  installed: "Install and hand over",
  complete: "Take the balance and close the job",
};
const WHO = { measure: "Needs you", release: "Needs you", ordered: "Workshop", collected: "Workshop", assembled: "Workshop", installed: "Workshop", complete: "Waiting on client" };
function plan() {
  const f = x.flow,
    n = f?.next,
    e = x.events[0],
    last = x.history.at(-1),
    sent = x.history.filter((q) => q.status === "Issued" || x.test).at(-1),
    unpaid = (f?.invoices || []).filter((v) => !v.paid),
    payGate = (v) => ({
      label: v.kind + " invoice " + v.no + " paid",
      sub: aud(v.total) + " · due " + day(v.due),
      act: ["Record payment", () => pay(v)],
    });
  if (!x.brief) {
    if (!e)
      return {
        who: "Needs you",
        title: "Book the consultation",
        why: "Enquiry received" + (x.received ? " " + day(x.received) : "") + ". Book 20 minutes, or take the call now on the call sheet.",
        gates: [{ label: "Contact details on file", done: !!(x.phone || x.email), sub: x.phone || x.email || "Add a phone or email in the Jobs sheet" }],
        primary: ["Book consultation", openBooking],
        second: [["Open call sheet", () => $("callOpen").click()]],
      };
    return {
      who: "Needs you",
      title: "Run the consultation and save the call sheet",
      why: "Booked with " + e.founder + " for " + day(e.start) + " at " + e.start.slice(11, 16) + ". The call sheet prices the desk live while you talk.",
      primary: ["Open call sheet", () => $("callOpen").click()],
      second: [["Move booking", openBooking]],
    };
  }
  if (!f?.accepted) {
    const accept = n?.key === "accept" ? n : null,
      acceptGate = accept?.blocked ? [{ label: accept.blocked, done: false }] : [],
      recordAccept = accept && !accept.blocked ? ["Record acceptance of " + accept.ref, () => record(accept)] : null;
    if (!x.design)
      return {
        who: "Needs you",
        title: "Save the design",
        why: "The call sheet is saved. Save the layout so Studio can prepare the quotation.",
        primary: [x.brief.product === "FS02" ? "Open call sheet" : "Open design", () => $(x.brief.product === "FS02" ? "callOpen" : "design").click()],
        second: x.brief.product === "FS02" ? [["Open design", () => $("design").click()]] : [],
      };
    if (!last || accept?.blocked?.includes("design changed"))
      return {
        who: "Needs you",
        title: last ? "Prepare a new revision" : "Prepare the quotation",
        why: last ? accept.blocked + "." : "The design is saved. Check the price and prepare the draft. Quotes say \u201csubject to site measure\u201d until the sizes are checked on site.",
        primary: ["Review quotation", () => $("draft").click()],
      };
    if (last.status === "Draft" && !x.test) {
      const gates = issueReady().map(([label, done]) => ({ label, done }));
      return {
        who: "Needs you",
        title: "Approve and issue " + last.ref,
        why: aud(last.total) + ". Issuing records it internally. Nothing is emailed.",
        gates,
        links: [link("View " + last.ref + " PDF", "/api/pdf/" + x.id + "/" + last.ref)],
        primary: ["Approve and issue", () => issue(last), gates.every((g) => g.done)],
        second: [["Review quotation", () => $("draft").click()]],
      };
    }
    const share = (x.shares || []).filter((s) => s.ref === sent?.ref),
      live = share.findLast((s) => s.url),
      reply = share.findLast((s) => s.response)?.response;
    if (reply)
      return {
        who: "Needs you",
        title: "Record " + x.client + "\u2019s acceptance of " + sent.ref,
        why:
          "Accepted online by " + reply.name + " on " + day(reply.at) + " · " + aud(reply.total) + (reply.gst ? " incl. GST" : "") +
          (reply.options.length ? " · with " + reply.options.map((o) => o.name).join(", ") + ". Include the options and issue a new revision first." : "."),
        gates: acceptGate,
        note: "How they accepted",
        primary: recordAccept || ["Record acceptance", () => {}, false],
        second:
          reply.options.length && x.brief.product === "CUSTOM"
            ? [["Include chosen options", async () => {
                if (confirm("Make the client's chosen options standard lines in the working estimate?"))
                  await change("apply/" + x.id + "/" + sent.ref, { confirm: sent.ref }, true);
              }]]
            : [],
      };
    if (!live)
      return {
        who: "Needs you",
        title: "Send " + sent.ref + " to the client",
        why: "Make a client link, then send it yourself. The client can accept online. Nothing is emailed.",
        gates: [
          x.test
            ? { label: "Test job: the draft stands in for an issued quotation", done: true }
            : { label: sent.ref + " issued", done: true, sub: sent.issued ? day(sent.issued) : "" },
        ],
        primary: ["Make client link", () => change("share/" + x.id + "/" + sent.ref, {}, true)],
        second: recordAccept ? [["Accepted another way", () => record(accept)]] : [],
      };
    return {
      who: "Waiting on client",
      title: "Waiting on " + x.client + " to accept " + sent.ref,
      why: "Link made " + day(live.at) + ". If they accept by email or a signed copy, record it here.",
      extra: [linkBox(sent, live)],
      note: recordAccept ? "How they accepted (e.g. email 5 Dec)" : null,
      primary: recordAccept || null,
    };
  }
  if (!n) return { who: "", title: "Job closed", why: "Paid in full and closed." };
  const gates = [],
    dep = f.invoices.find((v) => v.kind === "Deposit");
  for (const reason of (n.blocked || "").split(". ").filter(Boolean)) {
    if (/deposit/i.test(reason) && dep && !dep.paid) gates.push(payGate(dep));
    else if (/every invoice/i.test(reason)) unpaid.forEach((v) => gates.push(payGate(v)));
    else if (/variation/i.test(reason))
      gates.push({ label: reason, act: ["Open variations", () => $("delivery").scrollIntoView?.({ block: "start" })] });
    else gates.push({ label: reason });
  }
  if (n.key === "release") gates.unshift({ label: "Site measured", done: true }, ...(dep?.paid ? [{ label: "Deposit paid", done: true, sub: day(dep.paid.at) }] : []));
  const why = {
    measure: dep ? "Deposit invoice " + dep.no + (dep.paid ? " is paid." : " is due " + day(dep.due) + ".") + " Note the measured sizes when you record this." : "Note the measured sizes when you record this.",
    release: "Releases the workshop pack from " + f.accepted.ref + ". Don't cut until this is recorded.",
    installed: "Recording this raises the balance invoice.",
    complete: unpaid.length ? "Record each payment, then close." : "Everything is paid.",
  }[n.key];
  return {
    who: WHO[n.key] || "Needs you",
    title: TITLES[n.key] || n.label,
    why: why || "",
    gates: gates.map((g) => ({ done: false, ...g })),
    note: n.key === "measure" ? "Measured sizes and wall notes" : "Note (supplier, order ref…)",
    primary: ["Record: " + n.label, () => record(n), !n.blocked],
  };
}
let noteBox;
function nextCard() {
  const p = plan(),
    card = $("nextCard");
  card.replaceChildren();
  if (p.who) card.append(el("span", p.who, "who"));
  card.append(el("h2", p.title), el("p", p.why));
  if (p.gates?.length) {
    const ul = el("ul", null, "gates");
    for (const g of p.gates) {
      const li = el("li"),
        t = el("div", null, "t");
      t.append(el("span", g.label), g.sub ? el("small", g.sub) : "");
      li.append(el("span", g.done ? "✓" : "!", g.done ? "dot y" : "dot"), t);
      if (!g.done && g.act) {
        const b = button(g.act[0], g.act[1]);
        b.className = "q s";
        li.append(b);
      }
      ul.append(li);
    }
    card.append(ul);
  }
  for (const n of p.extra || []) card.append(n);
  if (p.links) card.append(...p.links.map((a) => (a.className = "plain", a)));
  noteBox = null;
  const acts = el("div", null, "acts");
  if (p.note && p.primary) {
    noteBox = el("input");
    noteBox.placeholder = p.note;
    noteBox.maxLength = 300;
    noteBox.setAttribute("aria-label", p.note);
    card.append(noteBox);
  }
  if (p.primary) {
    const b = button(p.primary[0], p.primary[1]);
    b.disabled = p.primary[2] === false;
    acts.append(b);
  }
  for (const [label, fn] of p.second || []) {
    const b = button(label, fn);
    b.className = "q";
    acts.append(b);
  }
  if (acts.children.length) card.append(acts);
}
async function record(n) {
  const label = n.label + (n.ref ? " · " + n.ref : "");
  if (!confirm("Record \u201c" + label + "\u201d for " + x.id + "?")) return;
  await change("progress", { step: n.key, confirm: n.ref || true, note: noteBox?.value || "" });
}
async function pay(v) {
  if (confirm("Record " + v.no + " (" + aud(v.total) + ") as paid?"))
    await change("paid/" + x.id + "/" + v.no, { confirm: v.no }, true);
}
function openBooking() {
  $("bookDlg").showModal();
}
$("bookOpen").onclick = openBooking;
$("bookClose").onclick = () => $("bookDlg").close();
function delivery() {
  const f = x.flow;
  $("delivery").hidden = !f?.accepted;
  if (!f?.accepted) return;
  $("steps").replaceChildren(
    ...f.steps.map((s) => {
      const li = el("li", s.label + (s.done ? " · " + day(s.done.at) + " · " + s.done.by.split("@")[0] + (s.done.note ? " · " + s.done.note : "") : ""));
      li.className = s.done ? "done" : f.next?.key === s.key ? "next" : "";
      return li;
    }),
  );
  variations(f, x.id);
}
function money() {
  const f = x.flow,
    box = $("money");
  box.replaceChildren(el("h3", "Money"));
  const last = x.history.at(-1);
  if (!f?.accepted) {
    const dl = el("dl", null, "kv"),
      dep = x.rates.deposit !== "" && x.rates.deposit != null && Number.isFinite(+x.rates.deposit) ? +x.rates.deposit : 0.1;
    const rows = [
      ["Quick Quote", x.brief && !x.quick.pending ? aud(x.quick.target) : "—"],
      ["Latest quotation", last ? aud(last.total) : "—"],
      ["Deposit on acceptance", Math.round(dep * 100) + "%" + (last ? " · " + aud(num(last.total) * dep) : "")],
    ];
    for (const [k, v] of rows) dl.append(el("dt", k), el("dd", v));
    box.append(dl);
    return;
  }
  const approved = f.variations.filter((v) => v.approved),
    total = f.accepted.total + approved.reduce((s, v) => s + v.amount + v.gst, 0),
    paid = f.invoices.filter((v) => v.paid).reduce((s, v) => s + v.total, 0),
    dl = el("dl", null, "kv");
  const rows = [
    ["Accepted " + f.accepted.ref, aud(f.accepted.total)],
    ...(approved.length ? [["Approved variations", aud(total - f.accepted.total)]] : []),
    ["Job total", aud(total)],
    ["Paid", aud(paid)],
    ["Still to pay", aud(total - paid)],
  ];
  for (const [k, v] of rows) dl.append(el("dt", k), el("dd", v));
  const bar = el("div", null, "bar"),
    fill = el("i");
  fill.style.width = Math.min(100, Math.round((100 * paid) / (total || 1))) + "%";
  bar.append(fill);
  box.append(bar, dl);
  for (const v of f.invoices.filter((v) => !v.paid)) {
    const r = el("p", v.kind + " " + v.no + " · " + aud(v.total) + " · due " + day(v.due) + " ");
    const b = button("Record payment", () => pay(v));
    b.className = "q s";
    r.append(b);
    box.append(r);
  }
  if (!f.steps.find((s) => s.key === "complete")?.done) {
    const b = button("Add a variation", () => {
      $("delivery").scrollIntoView?.({ block: "start" });
      const d = $("variations").querySelector("details");
      if (d) d.open = true;
    });
    b.className = "q s";
    box.append(b);
  }
}
function files() {
  const f = x.flow,
    id = x.id;
  $("invoices").replaceChildren();
  for (const v of f?.invoices || [])
    $("invoices").append(link(v.no + " · " + v.kind + " invoice · " + (v.paid ? "paid" : "unpaid"), "/api/invoice/" + id + "/" + v.no));
  for (const v of f?.variations || [])
    $("invoices").append(link(v.no + " · variation PDF", "/api/variation/" + id + "/" + v.no));
  const ref = f?.accepted?.ref || x.history.at(-1)?.ref;
  $("pack").replaceChildren();
  const packed = ["FS02", "CUSTOM"].includes(x.brief?.product),
    cnc = x.brief?.product !== "CUSTOM" || x.design?.rows?.length > 0;
  if (packed && ref) {
    $("pack").append(
      el("small", f?.released ? "Workshop pack · released from " + ref : "Workshop pack · RFQ only from " + ref + ", don't cut until released"),
      link("Assembly & install guide", "/api/guide/" + id + "/" + ref),
      ...(cnc ? [link("CNC nest · DXF", "/api/cnc/" + id + "/" + ref), link("Part schedule · CSV", "/api/parts/" + id + "/" + ref)] : [el("small", "No CNC parts in this estimate")]),
      ...(x.design?.kind === "estimate"
        ? [
            ...(x.design.cost?.items?.some((i) => i.lengths) ? [link("Saw list", "/api/saw/" + id + "/" + ref)] : []),
            link("Supplier order", "/api/order/" + id + "/" + ref),
            ...(x.design.drawings ? [link("Drawings · PDF", "/api/file/" + id + "/" + x.design.drawings.hash)] : []),
          ]
        : []),
    );
  }
  if (!$("invoices").children.length && !$("pack").children.length) $("invoices").append(el("small", "Quotation PDFs, invoices and the workshop pack appear here."));
}
function activity() {
  const items = [];
  const add = (at, text) => at && items.push([String(at), text]);
  add(x.received, "Enquiry received");
  for (const e of x.events) add(e.start, "Consultation with " + e.founder);
  for (const q of x.history) add(q.issued, q.ref + " issued");
  for (const s of x.shares || []) {
    add(s.at, "Client link made for " + s.ref);
    if (s.response) add(s.response.at, s.ref + " accepted online by " + s.response.name);
  }
  for (const s of x.flow?.steps || []) if (s.done?.at) add(s.done.at, s.label);
  for (const v of x.flow?.invoices || []) {
    add(v.date, v.kind + " invoice " + v.no + " raised");
    if (v.paid) add(v.paid.at, v.no + " paid");
  }
  for (const v of x.flow?.variations || []) {
    add(v.at, v.no + " drafted: " + v.title);
    if (v.approved) add(v.approved.at, v.no + " approved");
  }
  items.sort((a, b) => b[0].localeCompare(a[0]));
  $("activity").replaceChildren(
    ...items.slice(0, 12).map(([at, t]) => {
      const li = el("li");
      li.append(el("b", day(at)), t);
      return li;
    }),
  );
  if (!items.length) $("activity").append(el("li", "Nothing yet."));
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
