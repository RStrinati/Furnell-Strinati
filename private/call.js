// Call sheet: take an F/S 02 enquiry on the phone. Sizes and add-ons drive a
// live 3D view and price from the same engine and price list as Studio, then
// one save stores the brief and design together, optionally drafting a quote.
import {
  worktop,
  build,
  cost,
  fsParse,
  estimateFrom,
  defaults,
  fields,
} from "./calculator.js";
import { SPECS, briefProblems, layouts, bays, widthRange } from "./rules.js";
import { viewer } from "./view3d.js";
const $ = (id) => document.getElementById(id),
  dialog = $("call"),
  form = $("callForm");
const range = (k) => fields.find((f) => f[0] === k).slice(3, 5);
const money = (v) =>
  new Intl.NumberFormat("en-AU", {
    style: "currency",
    currency: "AUD",
    maximumFractionDigits: 0,
  }).format(v);
const BASE = {
  product: "FS02",
  layout: "full",
  height: 1200,
  depth: 350,
  desktop: 750,
  led: false,
  material: "Birch plywood",
  finish: "Clear matt lacquer",
  storage: "Side storage and paper trays",
  hardware: "Folding mechanism and drawer runners",
  wall: "To confirm",
  budget: "",
  install: "",
  notes: "",
  verified: false,
};
const PRESETS = {
  "Compact · 1800": { width: 1800, drawers: 2, shelves: 2, trays: 2 },
  "Standard · 2200": { width: 2200, drawers: 3, shelves: 3, trays: 3 },
  "Wide · 2600": { width: 2600, drawers: 4, shelves: 4, trays: 3 },
};
const SIZES = [
  ["width", "Overall width", ...SPECS.FS02.width, 10],
  ["desktop", "Worktop height", ...SPECS.FS02.desktop, 5],
  ["height", "Side bay height", ...SPECS.FS02.height, 10],
  ["depth", "Side bay depth", ...SPECS.FS02.depth, 10],
];
const STORAGE = [
  ["drawers", "Drawers", ...SPECS.FS02.drawers],
  ["shelves", "Left shelves", ...SPECS.FS02.shelves],
  ["trays", "Paper dividers", ...SPECS.FS02.trays],
];
const TUNE = [
  ["left", "Left bay width"],
  ["right", "Printer bay width"],
  ["centreH", "Centre box height"],
  ["drop", "Side bays below centre"],
  ["leaf", "Flap depth"],
  ["depth", "Centre box depth"],
];
// Worktop shape: [value, label]. Blank keeps the standard (square, no cable access).
const WORKTOP = [
  ["cornerR", "Front corners", [["", "Square"], ["25", "Rounded R25"], ["50", "Rounded R50"], ["100", "Rounded R100"]]],
  ["grommets", "Cable grommets", [["", "None"], ["1", "1"], ["2", "2"], ["3", "3"]]],
  ["grommetD", "Grommet size", [["", "60 mm (standard)"], ["35", "35 mm"], ["80", "80 mm"]]],
  ["notch", "Cable notch at the back", [["", "None"], ["150", "150 mm wide"], ["300", "300 mm wide"]]],
];
const CHOICES = {
  material: ["Birch plywood", "Hoop pine plywood", "Other (see notes)"],
  finish: ["Clear matt lacquer", "Natural oil", "Raw (client to finish)", "To confirm"],
  wall: [
    "Plasterboard on timber studs",
    "Plasterboard on steel studs",
    "Brick or masonry",
    "To confirm",
  ],
};
// Which inputs belong to a side bay: hidden, and their counts set to 0, when
// the layout leaves that bay out.
const SIDE = { left: ["shelves", "tune-left"], right: ["drawers", "trays", "tune-right"] };
const ANY_SIDE = ["height", "depth", "tune-drop"];
const TEXTS = {
  storage: {
    full: BASE.storage,
    left: "Side shelving",
    right: "Drawers and paper trays beside the desk",
    desk: "None (desk only)",
  },
  hardware: {
    full: BASE.hardware,
    left: "Folding mechanism",
    right: BASE.hardware,
    desk: "Folding mechanism",
  },
};
// Make the brief fit its layout: no storage in a missing bay, width in range.
// Counts come back at the standard size when a bay returns.
function fit(before) {
  const has = bays(brief),
    had = before ? bays({ layout: before }) : has,
    std = PRESETS["Standard · 2200"];
  for (const [side, keys] of Object.entries(SIDE))
    for (const k of keys.filter((k) => !k.startsWith("tune-")))
      if (!has[side]) brief[k] = 0;
      else if (!had[side]) brief[k] = std[k];
  for (const side of ["left", "right"]) if (!has[side]) delete tune[side];
  // Storage and hardware text follow the layout unless someone has written their own.
  for (const [k, texts] of Object.entries(TEXTS))
    if (before && brief[k] === texts[before]) brief[k] = texts[brief.layout];
  const [lo, hi] = widthRange(brief);
  brief.width = Math.min(hi, Math.max(lo, brief.width || lo));
}
// Show only the inputs the layout uses; width limits follow the layout.
function shown() {
  const has = bays(brief),
    any = has.left || has.right;
  for (const el of form.elements) {
    if (!el.name) continue;
    const side = Object.keys(SIDE).find((s) => SIDE[s].includes(el.name)),
      box = el.closest("label");
    if (box) box.hidden = !!((side && !has[side]) || (ANY_SIDE.includes(el.name) && !any));
  }
  const w = form.elements.width,
    [lo, hi] = widthRange(brief);
  w.min = lo;
  w.max = hi;
  w.parentElement.querySelector(".chint").textContent = lo + "–" + hi;
}
let brief, tune, closed, saved, stock, current, view;
// A handle dragged in the 3D view: try the value through the fine-tune
// field, keep it only if the layout still builds.
function dragged(k, v) {
  const input = form.elements["tune-" + k];
  if (!input || form.inert) return false;
  const before = input.value;
  input.value = v;
  update();
  if (current) return true;
  input.value = before;
  update();
  return false;
}
const node = (tag, props = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...kids);
  return n;
};
function number(name, label, min, max, step = 1) {
  return node(
    "label",
    {},
    label,
    node("input", { type: "number", name, min, max, step, required: true }),
    node("span", { className: "chint", textContent: min + "–" + max }),
  );
}
function select(name, label) {
  const s = node("select", { name });
  for (const v of CHOICES[name]) s.append(new Option(v, v));
  return node("label", {}, label, s);
}
function layout() {
  const group = (legend, ...kids) =>
    node("fieldset", {}, node("legend", { textContent: legend }), ...kids);
  const chips = node("div", { className: "chips" });
  for (const name of Object.keys(PRESETS))
    chips.append(
      node("button", {
        type: "button",
        textContent: name,
        onclick: () => {
          brief = { ...brief, ...PRESETS[name] };
          tune = {};
          fit();
          fill();
          update();
        },
      }),
    );
  const layoutSelect = node("select", { name: "layout" });
  for (const [v, t] of layouts) layoutSelect.append(new Option(t, v));
  const tuneGrid = node("div", { className: "cgrid" });
  for (const [k, label] of TUNE) {
    const [min, max] = range(k);
    tuneGrid.append(number("tune-" + k, label, min, max, 5));
  }
  form.replaceChildren(
    group("Layout", node("label", {}, "Which bays beside the desk", layoutSelect)),
    group("Start from", chips),
    group("Sizes · mm", node("div", { className: "cgrid" }, ...SIZES.map((s) => number(...s)))),
    group(
      "Storage & add-ons",
      node("div", { className: "cgrid" }, ...STORAGE.map((s) => number(...s))),
      node("label", { className: "check" }, node("input", { type: "checkbox", name: "led" }), " Integrated LED lighting"),
    ),
    group(
      "Worktop",
      node(
        "div",
        { className: "cgrid" },
        ...WORKTOP.map(([k, label, options]) => {
          const s = node("select", { name: "tune-" + k });
          for (const [v, t] of options) s.append(new Option(t, v));
          return node("label", {}, label, s);
        }),
      ),
    ),
    group("Material & finish", node("div", { className: "cgrid" }, select("material", "Material"), select("finish", "Finish"))),
    group(
      "Site",
      node("div", { className: "cgrid" }, select("wall", "Wall"), node("label", {}, "Budget · AUD", node("input", { name: "budget", maxLength: 100 }))),
      node("label", {}, "Access, power and install notes", node("textarea", { name: "install", maxLength: 1200, rows: 2 })),
    ),
    group("Call notes", node("textarea", { name: "notes", maxLength: 1200, rows: 3 })),
    node(
      "label",
      { className: "check strong" },
      node("input", { type: "checkbox", name: "verified" }),
      " Measurements confirmed (client photos with a tape measure, or measured on site)",
    ),
    node(
      "details",
      {},
      node("summary", { textContent: "Fine-tune layout" }),
      node("p", { textContent: "Leave blank to use the standard layout for these sizes." }),
      tuneGrid,
      node("button", { type: "button", className: "quiet", textContent: "Reset to standard layout", onclick: () => { tune = {}; fill(); update(); } }),
    ),
  );
}
function fill() {
  for (const el of form.elements) {
    if (!el.name) continue;
    if (el.name.startsWith("tune-")) {
      const k = el.name.slice(5);
      if (el.tagName === "SELECT" && tune[k] != null && ![...el.options].some((o) => o.value === String(tune[k])))
        el.add(new Option(tune[k] + " mm", tune[k]));
      el.value = tune[k] ?? "";
      el.placeholder = current?.p?.[k] ?? "";
    } else if (el.type === "checkbox") el.checked = !!brief[el.name];
    else if (el.tagName === "SELECT" && ![...el.options].some((o) => o.value === brief[el.name]))
      el.add(new Option(brief[el.name], brief[el.name]));
    if (!el.name.startsWith("tune-") && el.type !== "checkbox") el.value = brief[el.name] ?? "";
  }
}
function read() {
  const width = brief.width,
    before = brief.layout;
  for (const el of form.elements) {
    if (!el.name) continue;
    if (el.name.startsWith("tune-")) {
      const k = el.name.slice(5);
      if (el.value === "") delete tune[k];
      else tune[k] = Number(el.value);
    } else if (el.type === "checkbox") brief[el.name] = el.checked;
    else if (el.type === "number") brief[el.name] = el.valueAsNumber;
    else brief[el.name] = el.value;
  }
  // Bay widths were set for the old width: go back to the standard split.
  if (brief.width !== width && (tune.left != null || tune.right != null)) {
    delete tune.left;
    delete tune.right;
    for (const k of ["left", "right"]) form.elements["tune-" + k].value = "";
  }
  // New layout: clear storage in a bay that went, bring it back when it returns.
  if (brief.layout !== before) {
    fit(before);
    fill();
  }
  shown();
}
// Layout and price for a brief, using the shared defaults plus fine-tune values.
function priced(b) {
  const p = { ...defaults(b, x.rates), ...(b.width === brief.width ? tune : {}) };
  p.centre = b.width - p.left - p.right;
  const m = build(p);
  return { p, m, q: estimateFrom(cost(p, m, stock, "stock"), x.rates.gst || 0) };
}
function update() {
  read();
  const msg = $("callMsg");
  msg.textContent = "";
  const bad = [...form.querySelectorAll("input[type=number]")].find(
    (i) => !i.name.startsWith("tune-") ? !i.checkValidity() : i.value !== "" && !i.checkValidity(),
  );
  try {
    if (bad) throw Error("Check " + bad.parentElement.firstChild.textContent + " (" + bad.min + "–" + bad.max + ").");
    const [problem] = briefProblems(brief);
    if (problem) throw Error(problem.message);
    current = priced(brief);
    const { p, m, q } = current;
    if (p.centre < 500 || p.centre > 2300) throw Error("Bay widths leave " + p.centre + " mm for the desk. Keep it 500–2300 mm.");
    const g = FSGeometry.model(p, m.parts);
    if (view) view.update(g, closed);
    else $("callDrawing").innerHTML = FSGeometry.svg(g, closed);
    const sides = p.left || p.right,
      top = Math.max(g.mount + p.centreH, sides ? g.sides + p.height : 0),
      bottom = sides ? Math.min(g.mount, g.sides) : g.mount;
    $("callDims").replaceChildren(
      ...[
        ["Width", p.left + p.centre + p.right + " mm"],
        ["Bays", sides ? [p.left, p.centre, p.right].filter(Boolean).join(" / ") : "Desk only"],
        ["Worktop", p.desktop + " mm"],
        ["Unit spans", bottom + "–" + top + " mm"],
      ].map(([k, v]) => node("div", {}, node("small", { textContent: k }), node("b", { textContent: v }))),
    );
    const flap = m.parts.find((v) => v.name === "Worktop flap");
    $("callPlan").innerHTML = FSGeometry.plan(flap.shape || worktop(p, flap.a, flap.d));
    $("callPrice").textContent = money(q.target);
    $("callRange").textContent =
      "Range " + q.range.replace("AUD ", "$").replace(" - ", " – $") + " · " + q.tax + " · " + m.parts.length + " panels, " + m.sheets.length + " sheets";
    const delta = (change) => {
      try {
        return priced({ ...brief, ...change }).q.target - q.target;
      } catch {
        return null;
      }
    };
    const addons = [];
    const led = delta({ led: !brief.led });
    if (led != null) addons.push((brief.led ? "LED included · remove " : "Add LED ") + (brief.led ? "−" : "+") + money(Math.abs(led)));
    const drawer = bays(brief).right && brief.drawers < range("drawers")[1] ? delta({ drawers: brief.drawers + 1 }) : null;
    if (drawer != null) addons.push("Extra drawer +" + money(drawer));
    const wider = brief.width + 200 <= widthRange(brief)[1] ? delta({ width: brief.width + 200 }) : null;
    if (wider != null)
      addons.push("200 mm wider " + (wider > 0 ? "+" + money(wider) : "· same sheets, same price"));
    $("callAddons").replaceChildren(...addons.map((t) => node("div", { textContent: t })));
    const flags = [
      q.sample && "Sample supplier prices",
      !brief.verified && "Measurements not yet confirmed",
    ].filter(Boolean);
    $("callFlag").hidden = !flags.length;
    $("callFlag").textContent = flags.join(" · ");
    for (const t of form.querySelectorAll("[name^=tune-]")) t.placeholder = p[t.name.slice(5)];
    $("callSave").disabled = $("callQuote").disabled = false;
  } catch (e) {
    current = null;
    msg.textContent = e.message;
    $("callSave").disabled = $("callQuote").disabled = true;
  }
  $("callState").textContent = dirty() ? "Unsaved changes" : saved ? "Saved" : "";
}
const snapshot = () => JSON.stringify({ brief, tune });
const dirty = () => snapshot() !== saved;
function open() {
  if (!x) return;
  stock = fsParse(x.csv);
  const b = x.brief?.product === "FS02" ? x.brief : null;
  brief = { ...BASE, ...PRESETS["Standard · 2200"], ...(b || {}) };
  tune = {};
  if (b && x.design?.p) {
    const std = defaults(b, x.rates);
    for (const [k] of [...TUNE, ...WORKTOP])
      if (x.design.p[k] != null && x.design.p[k] !== std[k]) tune[k] = x.design.p[k];
  }
  closed = false;
  $("callTitle").textContent = x.id + "   /   " + x.client;
  $("callPhone").textContent = x.phone || "";
  $("callPhone").href = x.phone ? "tel:" + x.phone.replace(/\s/g, "") : "";
  layout();
  fill();
  saved = "";
  const locked = !!x.flow?.steps?.find((s) => s.key === "accept")?.done;
  form.inert = locked;
  if (!dialog.open) dialog.showModal();
  view ??= viewer($("callDrawing"), { onDrag: dragged });
  read();
  if (b) saved = snapshot();
  update();
  if (locked) $("callMsg").textContent = "Accepted. The design is locked; record variations in the step notes.";
  $("callSave").hidden = $("callQuote").hidden = locked;
}
async function save(quote) {
  read();
  if (!current) return;
  const id = x.id;
  $("callSave").disabled = $("callQuote").disabled = true;
  $("callState").textContent = "Saving…";
  try {
    const r = await api("configure/" + id, { version: x.version, brief, tune });
    let ref;
    if (quote) {
      const d = await api("draft/" + id, { version: r.version });
      ref = d.ref;
      if (d.warning) $("callMsg").textContent = d.warning;
    }
    await openProject(id);
    saved = snapshot();
    if (quote) {
      dialog.close();
      notice(ref + " drafted. Check the PDF, then approve and issue it from the next step. Nothing has been sent.");
      $("nextCard").scrollIntoView({ block: "start" });
    } else update();
  } catch (e) {
    $("callMsg").textContent = e.message;
    update();
  }
}
form.addEventListener("input", update);
form.addEventListener("change", update);
for (const b of dialog.querySelectorAll(".ctoggle button"))
  b.onclick = () => {
    closed = b.dataset.closed === "1";
    for (const o of dialog.querySelectorAll(".ctoggle button"))
      o.setAttribute("aria-pressed", String(o === b));
    update();
  };
const leave = () => {
  if (!dirty() || form.inert || confirm("Leave without saving the call sheet?")) dialog.close();
};
$("callClose").onclick = leave;
dialog.oncancel = (e) => {
  e.preventDefault();
  leave();
};
$("callSave").onclick = () => save(false);
$("callQuote").onclick = () => save(true);
$("callOpen").onclick = () => run(open);
