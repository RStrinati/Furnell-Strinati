const $ = (id) => document.getElementById(id),
  form = $("brief"),
  notice = (t) => ($("notice").textContent = t);
let jobs = [],
  x,
  active,
  opening = 0;
const fields = {
  width: "Overall width · mm",
  height: "Height · mm",
  depth: "Closed depth · mm",
  desktop: "Desktop height · mm",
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
    input.defaultValue = "0";
  }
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
    if ($("editor").open) alert(e.message);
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
async function change(action, data) {
  const id = x.id;
  const response = await api(action + "/" + id, {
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
  for (const [k, v] of Object.entries(x.brief || {})) {
    const el = form.elements.namedItem(k);
    if (el) el[el.type === "checkbox" ? "checked" : "value"] = v;
  }
  $("tools").hidden = !x.brief;
  if (!x.brief) return;
  $("price").textContent =
    "AUD " + x.quick.target.toLocaleString("en-AU") + "  ·  " + x.quick.range;
  $("basis").textContent =
    "Preliminary estimate · " +
    x.quick.tax +
    " · " +
    (x.rates.approved === 1 ? "Review supplier basis" : "Sample rates only");
  $("summary").textContent = [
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
    $("revisions").append(r);
  }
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
      Object.keys(brief).some((k) => brief[k] !== x.brief[k]) &&
      !confirm(
        "Replace the working design with the revised brief? Frozen quotes will remain.",
      )
    )
      return;
    await change("brief", { brief, reset: true });
    notice("Brief saved");
  });
};
function editor(quick) {
  const frame = $("frame");
  $("save").hidden = quick;
  $("save").disabled = true;
  $("caption").textContent = x.id + " · " + $("summary").textContent;
  frame.onload = () => {
    try {
      frame.contentWindow.studioLoad(x);
      $("save").disabled = false;
    } catch (e) {
      alert("Cannot open project. " + e.message);
    }
  };
  frame.src = quick
    ? "/quote.html"
    : x.brief.product === "FS02"
      ? "/foldaway.html"
      : "/cabinet.html";
  $("editor").showModal();
}
$("quick").onclick = () => editor(true);
$("design").onclick = () => editor(false);
$("close").onclick = () => $("editor").close();
$("editor").onclose = () => {
  $("frame").onload = null;
  $("frame").src = "about:blank";
};
$("save").onclick = () =>
  run(async () => {
    await change("design", { model: $("frame").contentWindow.studioSave() });
    $("editor").close();
    notice("Design saved");
  });
$("draft").onclick = () =>
  run(async () => {
    const result = await change("draft", {});
    notice(result.warning || "Draft registered. Nothing sent.");
  });
run(load);
