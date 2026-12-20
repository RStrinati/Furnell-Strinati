import {
  build,
  cost,
  fsParse,
  fields as specs,
  price,
  cutCSV,
  draft,
  estimateFrom,
  cutlist,
  importBuild,
  estimateDefaults,
  fromImport,
  estimateCost,
  linePrice,
  STARTERS,
  applyTemplate,
  DESIGN_SECTION,
  fromDesign,
  readBundle,
  layouts,
  bays,
} from "./calculator.js";
import { viewer } from "./view3d.js";
const el = (id) => document.getElementById(id),
  dialog = el("editor"),
  frame = el("frame");
const money = (v) =>
  new Intl.NumberFormat("en-AU", {
    style: "currency",
    currency: "AUD",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(v);
const node = (tag, text, cls) => {
  const n = document.createElement(tag);
  if (text != null) n.textContent = text;
  if (cls) n.className = cls;
  return n;
};
const btn = (title, fn) => {
  const b = node("button", title);
  b.type = "button";
  b.onclick = fn;
  return b;
};
const line = (label, val) => {
  const n = node("div", null, "line");
  n.append(node("span", label), node("b", val));
  return n;
};
function details(where, title, open = false) {
  const d = node("details");
  d.open = open;
  d.append(node("summary", title));
  where.append(d);
  return d;
}
// How firm each cost is, from the Status column in Prices.
const FIRM = { verified: "supplier confirmed", checked: "web price", estimate: "estimate" };
// One line per cost, marked web price, supplier confirmed or estimate.
function costLines(where, items, stockMap) {
  for (const item of items) {
    const r = stockMap?.get(item.code),
      name =
        item.code === "ALLOW"
          ? item.name + " (allowance)"
          : r?.n ||
            (item.code === "SHAPE" ? "Worktop shaping (sample $30 each: add a SHAPE row to Prices)" : item.code === "EXTRA" ? "Extra supply" : item.code),
      tag = item.status ? FIRM[item.status] : "";
    const n = line(
      (item.section ? item.section + " · " : "") + name + " · " + item.qty + " " + (item.unit || r?.u || "each"),
      money(item.amount),
    );
    if (tag) n.firstChild.append(" ", node("small", "(" + tag + ")", "firm-" + item.status));
    where.append(n);
  }
}
// A sentence naming the costs that are still estimates.
function estimateNote(items, stockMap) {
  const est = (items || []).filter((i) => i.status === "estimate");
  if (!items?.length || !est.length) return null;
  const names = [...new Set(est.map((i) => stockMap?.get(i.code)?.n || i.code))];
  return node(
    "p",
    est.length + " of " + items.length + " costs are still estimates: " + names.join(", ") + ". The rest are checked prices from the Prices sheet.",
    "flag",
  );
}
const panel = el("decision"),
  extra = el("advanced"),
  next = el("next"),
  back = el("prev");
let drafted = false,
  step,
  desk,
  params,
  stock,
  closed,
  dirty,
  busy,
  ready,
  model,
  adjust,
  scenario,
  mediaBaseline;
const message = (s) => (el("feedback").textContent = s);
function inputs(parent, keys, values, update) {
  const group = node("div", null, "inputs");
  for (const [key, label, min, max, increment = 1] of keys) {
    const field = node("label", label),
      input = node("input");
    input.type = "number";
    input.min = min;
    input.max = max;
    input.required = true;
    input.step = increment;
    input.value = values[key];
    input.id = "edit-" + key;
    input.oninput = () => {
      values[key] = input.valueAsNumber;
      update();
    };
    field.append(input);
    group.append(field);
  }
  parent.append(group);
}
function validateInputs() {
  for (const i of panel.querySelectorAll("input"))
    if (!i.checkValidity()) {
      i.closest("details")?.setAttribute("open", "");
      throw Error(
        "Check " +
          i.parentElement.textContent +
          " (" +
          i.min +
          " to " +
          i.max +
          ").",
      );
    }
}
function summary() {
  const b = x.brief;
  el("productTitle").textContent = desk
    ? "F/S 02   /   Folding workstation"
    : custom
      ? "Custom   /   Estimate"
      : "F/S 01   /   Entertainment unit";
  el("jobTitle").textContent = x.id + "   /   " + x.client;
  el("jobStatus").textContent = x.test
    ? "Test project · Issue disabled"
    : x.stage;
  el("dimension").replaceChildren();
  const sides = !desk || (b.layout ?? "full") !== "desk";
  for (const [label, value] of [
    ["Width", b.width],
    ...(sides
      ? [
          [desk ? "Side bay height" : "Height", b.height],
          [desk ? "Side depth" : "Depth", b.depth],
        ]
      : [["Worktop height", b.desktop]]),
  ]) {
    const item = node("div");
    item.append(node("small", label), node("b", value + " mm"));
    el("dimension").append(item);
  }
  const scope = el("scope");
  scope.replaceChildren(
    node("small", "From the brief"),
    node(
      "p",
      [
        b.material,
        b.finish && "Finish — " + b.finish,
        desk && b.desktop && "Desktop " + b.desktop + " mm",
        b.led && "Integrated LED",
      ]
        .filter(Boolean)
        .join(" · "),
    ),
    node(
      "p",
      [
        desk && (layouts.find(([k]) => k === (b.layout ?? "full")) || [, ""])[1],
        b.drawers + " drawers",
        b.shelves + " shelves",
        desk && b.trays + " paper dividers",
        b.storage,
      ]
        .filter(Boolean)
        .join(" · "),
    ),
  );
  const d = details(scope, "Hardware, installation & notes");
  for (const [k, v] of [
    ["Hardware", b.hardware],
    ["Installation", b.install],
    ["Notes", b.notes],
  ])
    if (v) d.append(node("small", k), node("p", v));
}
let view, custom;
// A handle dragged in the 3D view (Design step only): keep the value if the
// layout still builds, then apply it through its input like a typed value.
function dragged(k, v) {
  const input = el("edit-" + k);
  if (step !== "design" || !params || !input) return false;
  const [, , , min, max] = specs.find((s) => s[0] === k),
    t = { ...params, [k]: v };
  t.centre = x.brief.width - t.left - t.right;
  try {
    if (v < min || v > max || t.centre < 500 || t.centre > 2300) return false;
    build(t);
  } catch {
    return false;
  }
  input.value = v;
  input.dispatchEvent(new Event("input"));
  return true;
}
function draw(p, m) {
  const target = el("drawing");
  if (desk) {
    const geometry = FSGeometry.model(p, m.parts);
    const flap = geometry.components.find((c) => c.name === "Worktop flap");
    if (view && !target.contains(view.canvas)) {
      view.dispose();
      view = null;
    }
    if (!view) {
      const box = node("div");
      target.replaceChildren(box);
      view = viewer(box, { onDrag: dragged, editable: () => step === "design" });
      if (!view) box.remove();
    }
    if (view) {
      view.update(geometry, closed);
      let plan = target.querySelector(":scope > .plan");
      if (flap.shape) {
        if (!plan) target.append((plan = node("div", null, "plan")));
        plan.innerHTML = FSGeometry.plan(flap.shape);
      } else plan?.remove();
    } else
      target.innerHTML =
        FSGeometry.svg(geometry, closed) +
        (flap.shape ? '<div class="plan">' + FSGeometry.plan(flap.shape) + "</div>" : "");
    el("viewActions").replaceChildren(
      ...["Open", "Closed"].map((label, i) => {
        const control = btn(label, () => {
          closed = !!i;
          draw(p, m);
        });
        control.setAttribute("aria-pressed", String(closed === !!i));
        return control;
      }),
    );
  } else {
    const b = x.brief,
      units =
        x.design?.state?.cabinets ||
        Array.from({ length: Math.ceil(b.width / 600) }, () => ({
          width: 1,
          qty: 1,
        }));
    const widths = units.flatMap((c) =>
      Array(Math.min(50, Number(c.qty) || 1)).fill(Number(c.width)),
    );
    let start = 0,
      total = widths.reduce((a, b) => a + b, 0);
    const h = (900 * b.height) / b.width;
    target.innerHTML =
      '<svg role="img" aria-label="Indicative cabinet elevation" viewBox="-10 -10 920 ' +
      (h + 20) +
      '">' +
      widths
        .map((w, i) => {
          const size = (900 * w) / total,
            pos = start;
          start += size;
          return (
            '<rect x="' +
            pos +
            '" y="0" width="' +
            size +
            '" height="' +
            h +
            '" fill="#dfc5a4" stroke="#624d39" stroke-width="2"/>' +
            (i < b.drawers
              ? '<path d="M' +
                pos +
                " " +
                h * 0.35 +
                "h" +
                size +
                '" stroke="#624d39" stroke-width="2"/>'
              : "")
          );
        })
        .join("") +
      "</svg>";
    el("viewActions").replaceChildren(node("small", "Indicative bay layout"));
  }
}
// Sheet layout drawing for one nested sheet.
function sheetMap(s, p) {
  return (
    '<svg viewBox="0 0 ' +
    p.sheetL +
    " " +
    p.sheetW +
    '"><rect width="100%" height="100%" fill="#e1e3da"/>' +
    s.items
      .map(
        (v) =>
          '<rect x="' +
          v.x +
          '" y="' +
          v.y +
          '" width="' +
          v.a +
          '" height="' +
          v.d +
          '" fill="#e9cba7" stroke="#52483b" stroke-width="3"/><text x="' +
          (v.x + v.a / 2) +
          '" y="' +
          (v.y + v.d / 2) +
          '" text-anchor="middle" dominant-baseline="central" font-size="' +
          Math.min(56, v.d / 2, v.a / 3) +
          '">' +
          v.id +
          "</text>",
      )
      .join("") +
    "</svg>"
  );
}
// Imported design: the drawing area shows the nested sheets.
function drawSheets(m, p) {
  const grid = node("div", null, "sheets");
  for (const s of m.sheets.slice(0, 4)) {
    const cell = node("div");
    cell.innerHTML = sheetMap(s, p);
    cell.prepend(node("small", "Sheet " + s.id + " · " + s.t + " mm"));
    grid.append(cell);
  }
  el("drawing").replaceChildren(grid);
  el("viewActions").replaceChildren(
    node(
      "small",
      m.parts.length +
        " panels on " +
        m.sheets.length +
        " sheets" +
        (m.sheets.length > 4 ? " · first 4 shown, all in Sheet layouts below" : ""),
    ),
  );
}
function preview() {
  if (custom) {
    const d = ["import", "estimate"].includes(x.design?.kind) && x.design.rows?.length ? x.design : null;
    if (!d) {
      el("drawing").replaceChildren(
        node("p", x.design ? "No CNC parts in this estimate." : "Build the estimate in Design to see the price and any sheet layout."),
      );
      el("viewActions").replaceChildren();
      return;
    }
    try {
      drawSheets(importBuild({ ...d.p, rows: d.rows }), d.p);
    } catch (e) {
      el("drawing").replaceChildren(node("p", e.message, "problem"));
    }
    return;
  }
  const p = x.design?.p || x.initial;
  try {
    draw(p, desk ? build(p) : null);
  } catch (e) {
    el("drawing").replaceChildren(node("p", e.message, "problem"));
    el("viewActions").replaceChildren();
  }
}
function estimatePage() {
  preview();
  const b = x.brief,
    q = x.quick;
  if (q.pending) {
    panel.append(
      node("h2", "No price yet"),
      node(
        "p",
        "A custom job is priced from its estimate. Continue to Design to build it in sections, with a cut list and DXF for any CNC parts.",
        "flag",
      ),
    );
    return;
  }
  panel.append(
    node("small", "Preliminary estimate · AUD"),
    node("div", money(q.target), "amount"),
    node(
      "div",
      "Indicative range " + q.range.replace("AUD ", "$").replace(" - ", " – $"),
      "range",
    ),
    node(
      "p",
      q.tax +
        " · " +
        (b.verified ? "Site dimensions verified" : "Provisional dimensions"),
    ),
  );
  if (b.budget) panel.append(line("Client budget", b.budget));
  const quickStock = q.items ? fsParse(x.csv) : null,
    note = estimateNote(q.items, quickStock);
  if (note) panel.append(note);
  if (x.rates.approved !== 1)
    panel.append(
      node(
        "p",
        "Supplier rates are not yet approved in Studio Rates. Confirm supplier prices before issuing a quotation.",
        "flag",
      ),
    );
  if (q.items) costLines(details(panel, "Every cost, line by line"), q.items, quickStock);
  const c = details(panel, "How the price is calculated", true),
    overhead = q.overhead ?? x.rates.overhead;
  c.append(
    line("Materials & hardware", money(q.supply)),
    line("Labour", money(q.labour)),
    line("Overhead", money(overhead)),
    line("Contingency", money(q.cost - q.supply - q.labour - overhead)),
    line("Estimated cost", money(q.cost)),
    line(
      "Gross margin · " + Math.round(100 * x.rates.margin) + "%",
      money(q.target - q.cost),
    ),
  );
  if (custom) {
    extra.append(
      node(
        "p",
        "Quick Quote for a custom job is the saved estimate, priced from the current price list. Change it in Design.",
      ),
    );
    return;
  }
  const d = details(panel, "Compare extra costs");
  d.append(
    node(
      "p",
      "Try an allowance for work outside the brief. This comparison won’t change the project or the draft.",
    ),
  );
  const output = node("p");
  adjust = { extra: 0, shop: 0, site: 0 };
  inputs(
    d,
    [
      ["extra", "Extra supply ($)", 0, 99999, 0.01],
      ["shop", "Workshop hours", 0, 999, 0.25],
      ["site", "Install hours", 0, 999, 0.25],
    ],
    adjust,
    () => {
      try {
        validateInputs();
        const trial = desk
          ? estimateFrom(
              cost(
                {
                  ...q.p,
                  extra: adjust.extra,
                  shop: q.p.shop + adjust.shop,
                  install: q.p.install + adjust.site,
                },
                build(q.p),
                fsParse(x.csv),
                "stock",
              ),
              x.rates.gst,
            )
          : price({ ...q.p, ...adjust }, x.rates);
        output.textContent =
          "With extras " + money(trial.target) + " · " + trial.range;
      } catch (e) {
        output.textContent = e.message;
      }
    },
  );
  d.append(output);
  extra.append(
    node(
      "p",
      desk
        ? "Quick Quote prices the default layout for this brief from the same price list and sheet layout as Design. Design changes are the only reason the two can differ."
        : "Quick Quote uses the cabinet count, drawers and extra shelves. Check the stock mapping and quantities in Cabinet Drafter before preparing a draft.",
    ),
  );
}
function download(name, body, type) {
  const a = node("a");
  a.href = URL.createObjectURL(new Blob([body], { type }));
  a.download = x.id + "-" + name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function workshop(p, m, a) {
  extra.replaceChildren();
  const d = details(extra, "Material quantities & labour");
  const note = estimateNote(a.items, stock);
  if (note) d.append(note);
  costLines(d, a.items, stock);
  const plan = details(extra, "Sheet layouts & panel schedule");
  plan.append(
    node(
      "p",
      "For supplier pricing only. Verify dimensions, fixings, hardware clearances and stock before manufacture.",
      "flag",
    ),
  );
  plan.append(
    btn("Panel CSV", () => download("RFQ.csv", cutCSV(m, x.id), "text/csv")),
    btn("Nested sheets · DXF", () =>
      download("RFQ-nest.dxf", FSGeometry.nest(m, p, false), "application/dxf"),
    ),
    btn("Supplier email draft", () =>
      download("RFQ.eml", draft(m, x.id, p), "message/rfc822"),
    ),
    btn("Print layouts", () => window.print()),
  );
  const maps = node("div", null, "grid");
  for (const s of m.sheets) {
    const n = node("div");
    n.append(
      node(
        "small",
        "Sheet " + s.id + " · " + s.t + " mm · " + p.sheetL + " × " + p.sheetW,
      ),
    );
    const fig = node("div");
    fig.innerHTML =
      '<svg viewBox="0 0 ' +
      p.sheetL +
      " " +
      p.sheetW +
      '"><rect width="100%" height="100%" fill="#e1e3da"/>' +
      s.items
        .map(
          (v) =>
            '<rect x="' +
            v.x +
            '" y="' +
            v.y +
            '" width="' +
            v.a +
            '" height="' +
            v.d +
            '" fill="#e9cba7" stroke="#52483b" stroke-width="3"/><text x="' +
            (v.x + v.a / 2) +
            '" y="' +
            (v.y + v.d / 2) +
            '" text-anchor="middle" dominant-baseline="central" font-size="' +
            Math.min(56, v.d / 2, v.a / 3) +
            '">' +
            v.id +
            "</text>",
        )
        .join("") +
      "</svg>";
    n.append(fig);
    maps.append(n);
  }
  plan.append(maps);
  const table = node("table");
  for (const row of [
    ["Part", "Name", "Blank (mm)", "Ply", "Sheet"],
    ...m.parts.map((v) => [v.id, v.name, v.a + " × " + v.d, v.t, v.sheet]),
  ]) {
    const tr = node("tr");
    for (const value of row)
      tr.append(node(row[0] === "Part" ? "th" : "td", value));
    table.append(tr);
  }
  plan.append(table);
}

// Design step for a custom job: an estimate of sections and lines (price-list
// items or allowances, any of them optional), plus an optional cut list CSV
// and DXF for CNC parts. Priced with the shared engine as you type.
function importPage() {
  const saved = ["import", "estimate"].includes(x.design?.kind) ? fromImport(structuredClone(x.design)) : null,
    est = saved
      ? { source: saved.source || "", rows: saved.rows || [], dxf: saved.dxf || null, image: saved.image || null, model3d: saved.model3d || null, drawings: saved.drawings || null, p: saved.p, sections: saved.sections }
      : estimateDefaults(x.rates);
  Object.assign(est, { columns: null, dxfText: null, dxfName: null, imageData: null, imageName: null, imageRemoved: false });
  stock = fsParse(x.csv);
  const codes = [...stock.keys()].filter((c) => c !== "OVERHEAD"),
    timber = codes.filter((c) => stock.get(c).l > 0 && ["length", "m"].includes(stock.get(c).u)),
    output = node("div"),
    error = node("div"),
    dxfInfo = node("p"),
    importNote = Object.assign(node("p", "", "flag"), { hidden: true }),
    fail = (text) => error.replaceChildren(node("p", text, "problem")),
    changed = () => {
      dirty = true;
      refresh();
    };
  panel.append(
    node("h2", "Estimate"),
    node(
      "p",
      "Build the price in sections, such as a room or a piece. Each line is a price-list item (materials, hardware, labour hours, delivery) or an allowance for trades and one-off costs. Tick Optional to offer a line as an add-on: it is priced on the quotation but not included in the total.",
    ),
  );
  // Templates: start from a starter or one of your own, or save this estimate's sections as a template.
  const tpl = details(panel, "Templates", !saved),
    pickT = node("select"),
    tName = Object.assign(node("input"), { maxLength: 60, placeholder: "Template name" }),
    fill = () => {
      pickT.replaceChildren();
      for (const t of STARTERS) pickT.add(new Option("Starter · " + t.name, "s:" + t.name));
      for (const t of x.templates || []) pickT.add(new Option(t.name + " · " + t.by.split("@")[0], "t:" + t.name));
    };
  pickT.setAttribute("aria-label", "Template");
  tName.setAttribute("aria-label", "Template name");
  fill();
  const useT = btn("Use template", () => {
    const [kind, name] = [pickT.value.slice(0, 1), pickT.value.slice(2)],
      t = (kind === "s" ? STARTERS : x.templates || []).find((v) => v.name === name);
    if (!t) return;
    if (est.sections.some((s) => s.lines.length) && !confirm("Replace this estimate's sections with “" + t.name + "”? The cut list, timber and settings stay.")) return;
    const r = applyTemplate(est, t, stock);
    est.sections = r.estimate.sections;
    sections();
    changed();
    if (r.missing.length)
      fail("Left out, not in Prices yet: " + r.missing.join(", ") + ". Add them to Prices (with unit and cost) and use the template again.");
  });
  const saveT = btn("Save as template", async () => {
    const name = tName.value.trim();
    if (!name) return fail("Name the template first.");
    if ((x.templates || []).some((t) => t.name === name) && !confirm("Replace the template “" + name + "”?")) return;
    const body = est.sections.map((s) => ({ name: s.name.trim(), lines: s.lines }));
    try {
      await api("template/" + x.id, { version: x.version, name, sections: body });
      x.templates = [...(x.templates || []).filter((t) => t.name !== name), { name, sections: structuredClone(body), by: "you", at: "" }].sort((a, b) => a.name.localeCompare(b.name));
      fill();
      message("Template “" + name + "” saved. Every job can use it.");
    } catch (e) {
      fail(e.message);
    }
  });
  const dropT = btn("Delete template", async () => {
    if (!pickT.value.startsWith("t:")) return fail("Starters cannot be deleted.");
    const name = pickT.value.slice(2);
    if (!confirm("Delete the template “" + name + "” for every job?")) return;
    try {
      await api("untemplate/" + x.id, { version: x.version, name });
      x.templates = (x.templates || []).filter((t) => t.name !== name);
      fill();
    } catch (e) {
      fail(e.message);
    }
  });
  const tRow = node("div", null, "item"),
    sRow = node("div", null, "item");
  tRow.append(pickT, useT, dropT);
  sRow.append(tName, saveT);
  tpl.append(
    node("p", "A template is a set of sections and lines. Starters: flat-pack kitchen install, entertainment wall, under-stair storage. Lines at 0 are placeholders to fill in per job."),
    tRow,
    sRow,
  );
  // Sections.
  const list = node("div", null, "sections");
  panel.append(list);
  const number = (value, min, max, step, onset, label) => {
    const i = Object.assign(node("input"), { type: "number", min, max, step, value, required: true });
    i.setAttribute("aria-label", label);
    i.oninput = () => {
      onset(i.valueAsNumber);
      changed();
    };
    return i;
  };
  function lineRow(s, l, i) {
    const row = node("div", null, "item eline"),
      kind = node("select");
    kind.setAttribute("aria-label", "Line type");
    kind.add(new Option("Item", "item"));
    kind.add(new Option("Allowance", "allowance"));
    kind.add(new Option("Timber", "timber"));
    kind.value = l.type;
    kind.onchange = () => {
      const keep = l.optional ? { optional: true } : {};
      if (kind.value === "timber" && !timber.length) {
        kind.value = l.type;
        return fail("Add a timber row to Prices first: unit length (or m) and its stock Length in mm.");
      }
      s.lines[i] =
        kind.value === "item"
          ? { type: "item", code: codes[0], qty: 1, ...keep }
          : kind.value === "timber"
            ? { type: "timber", code: timber[0], cuts: [{ name: "", len: 1000, qty: 1 }], ...keep }
            : { type: "allowance", name: "", cost: 0, markup: 0, ...keep };
      sections();
      changed();
    };
    row.append(kind);
    if (l.type === "item") {
      const pick = node("select");
      pick.setAttribute("aria-label", "Price-list item");
      for (const c of codes) pick.add(new Option(c + (stock.get(c).n && stock.get(c).n !== c ? " · " + stock.get(c).n : ""), c));
      if (!stock.has(l.code)) pick.add(new Option(l.code + " · not in Prices", l.code));
      pick.value = l.code;
      pick.onchange = () => {
        l.code = pick.value;
        unit.textContent = stock.get(l.code)?.u || "";
        changed();
      };
      const unit = node("small", stock.get(l.code)?.u || "");
      row.append(pick, number(l.qty, 0, 10000, "any", (v) => (l.qty = v), "Quantity"), unit);
    } else if (l.type === "timber") {
      // Timber: the pieces to cut; Studio works out the stock lengths to buy.
      const pick = node("select");
      pick.setAttribute("aria-label", "Timber");
      for (const c of timber) pick.add(new Option(c + " · " + (stock.get(c).n || c) + " · " + stock.get(c).l + " mm", c));
      if (!timber.includes(l.code)) pick.add(new Option(l.code + " · not timber in Prices", l.code));
      pick.value = l.code;
      pick.onchange = () => {
        l.code = pick.value;
        changed();
      };
      const cuts = node("div", null, "cuts");
      l.cuts.forEach((c, ci) => {
        const r = node("div", null, "cut"),
          name = Object.assign(node("input"), { value: c.name || "", maxLength: 60, placeholder: "e.g. Batten" });
        name.setAttribute("aria-label", "Piece name");
        name.oninput = () => {
          c.name = name.value;
          changed();
        };
        const del = btn("×", () => {
          l.cuts.splice(ci, 1);
          sections();
          changed();
        });
        del.title = "Remove this cut";
        del.disabled = l.cuts.length === 1;
        r.append(
          name,
          number(c.len, 1, 12000, 1, (v) => (c.len = v), "Cut length mm"),
          node("small", "mm ×"),
          number(c.qty, 1, 500, 1, (v) => (c.qty = v), "Number of pieces"),
          del,
        );
        cuts.append(r);
      });
      const more = btn("Add cut", () => {
        l.cuts.push({ name: "", len: 1000, qty: 1 });
        sections();
        changed();
      });
      more.disabled = l.cuts.length >= 40;
      cuts.append(more, node("small", "", "tsum"));
      row.append(pick, cuts);
    } else {
      const name = Object.assign(node("input"), { value: l.name, maxLength: 80, placeholder: "e.g. Electrician" });
      name.setAttribute("aria-label", "Allowance name");
      name.oninput = () => {
        l.name = name.value;
        changed();
      };
      row.append(
        name,
        number(l.cost, 0, 1000000, 0.01, (v) => (l.cost = v), "Cost AUD"),
        number(l.markup ?? 0, 0, 200, 0.1, (v) => (l.markup = v), "Markup %"),
      );
    }
    const opt = Object.assign(node("input"), { type: "checkbox", checked: !!l.optional }),
      optLabel = node("label", null, "check");
    opt.onchange = () => {
      if (opt.checked) l.optional = true;
      else delete l.optional;
      changed();
    };
    optLabel.append(opt, " Optional");
    row.append(
      optLabel,
      btn("Remove", () => {
        s.lines.splice(i, 1);
        sections();
        changed();
      }),
    );
    return row;
  }
  function sections() {
    list.replaceChildren();
    est.sections.forEach((s, si) => {
      const box = node("fieldset", null, "esection"),
        name = Object.assign(node("input"), { value: s.name, maxLength: 80 });
      name.setAttribute("aria-label", "Section name");
      name.oninput = () => {
        s.name = name.value;
        changed();
      };
      const head = node("div", null, "ehead");
      head.append(
        name,
        node("b", "", "eprice"),
        btn("Remove section", () => {
          if (s.lines.length && !confirm("Remove the section " + s.name + " and its lines?")) return;
          est.sections.splice(si, 1);
          sections();
          changed();
        }),
      );
      box.append(head, node("small", "Type · item or name · quantity or cost and markup %", "ehint"));
      s.lines.forEach((l, i) => box.append(lineRow(s, l, i)));
      box.append(
        btn("Add item", () => {
          s.lines.push({ type: "item", code: codes[0], qty: 1 });
          sections();
          changed();
        }),
        btn("Add allowance", () => {
          s.lines.push({ type: "allowance", name: "", cost: 0, markup: 0 });
          sections();
          changed();
        }),
        btn("Add timber", () => {
          if (!timber.length) return fail("Add a timber row to Prices first: unit length (or m) and its stock Length in mm.");
          s.lines.push({ type: "timber", code: timber[0], cuts: [{ name: "", len: 1000, qty: 1 }] });
          sections();
          changed();
        }),
      );
      list.append(box);
    });
    const add = btn("Add section", () => {
      let n = est.sections.length + 1;
      while (est.sections.some((s) => s.name === "Section " + n)) n++;
      est.sections.push({ name: "Section " + n, lines: [] });
      sections();
      changed();
    });
    add.disabled = est.sections.length >= 20;
    list.append(add);
  }
  sections();
  // A picture of the design for the client's quotation page: a SketchUp or
  // Enscape render, a sketch or a photo of similar work.
  const pic = details(panel, "Design image for the client", !!est.image);
  const imageInput = Object.assign(node("input"), { type: "file", accept: "image/jpeg,image/png,image/webp" }),
    imageLabel = node("label", "Image · JPG, PNG or WebP, 1.4 MB at most"),
    imageInfo = node("p"),
    imageView = node("img"),
    imageClear = btn("Remove image", () => {
      Object.assign(est, { image: null, imageData: null, imageName: null, imageRemoved: true });
      changed();
    });
  imageView.alt = "Design image";
  imageView.style.maxWidth = "100%";
  imageLabel.append(imageInput);
  pic.append(
    node("p", "Optional. Shown on the client's quotation page. Studio cannot draw custom work, so attach a render or sketch that matches this estimate."),
    imageLabel,
    imageInfo,
    imageView,
    imageClear,
  );
  imageInput.onchange = () => {
    const f = imageInput.files[0];
    if (!f) return;
    if (!/^image\/(jpeg|png|webp)$/.test(f.type)) return fail("Choose a JPG, PNG or WebP image.");
    if (f.size > 1400000) return fail("The image is over 1.4 MB. Export it smaller (about 1600 px wide is plenty).");
    const r = new FileReader();
    r.onload = () => {
      Object.assign(est, { image: null, imageData: r.result, imageName: f.name.slice(0, 200), imageRemoved: false });
      changed();
    };
    r.readAsDataURL(f);
  };
  // Cut list and DXF for CNC parts.
  const cnc = details(panel, "From SketchUp · cut list, timber, hardware, DXF, 3D model and drawings", !!(est.rows.length || est.model3d || est.drawings));
  cnc.append(
    node(
      "p",
      "Optional. Export the cut list from OpenCutList, Fusion or a spreadsheet as CSV in millimetres, with a heading row: Name, Count, Length, Width, Thickness, Material. Length is taken as the grain direction. The sheets and cutting are priced in a CNC panels section.",
    ),
  );
  const csvInput = Object.assign(node("input"), { type: "file", accept: ".csv,.txt,text/csv,.json,application/json" }),
    dxfInput = Object.assign(node("input"), { type: "file", accept: ".dxf" }),
    files = node("div", null, "inputs"),
    csvLabel = node("label", "Cut list · CSV, or the Studio export from SketchUp (JSON)"),
    dxfLabel = node("label", "Cutter DXF · optional"),
    clear = btn("Remove cut list and DXF", () => {
      Object.assign(est, { rows: [], source: "", columns: null, dxf: null, dxfText: null, dxfName: null });
      changed();
    });
  csvLabel.append(csvInput);
  dxfLabel.append(dxfInput);
  files.append(csvLabel, dxfLabel);
  cnc.append(
    node("p", "Fastest: install the F/S Studio extension in SketchUp (Extension Manager > Install Extension), then Extensions > F/S Studio > Export for Studio, and choose the -studio.json file here and the .glb below."),
    link("Download the SketchUp extension (.rbz)", "/fs_studio_export.rbz"),
    files,
    importNote,
    dxfInfo,
    clear,
  );
  // The SketchUp model in 3D (GLB) and the LayOut drawings (PDF), for Studio, the workshop and the client page.
  const big = node("div", null, "inputs"),
    glbLabel = node("label", "3D model · GLB from SketchUp (File > Export > 3D Model), 25 MB at most"),
    pdfLabel = node("label", "Drawings · PDF from LayOut, 25 MB at most"),
    glbInput = Object.assign(node("input"), { type: "file", accept: ".glb,model/gltf-binary" }),
    pdfInput = Object.assign(node("input"), { type: "file", accept: ".pdf,application/pdf" }),
    bigInfo = node("p"),
    view3 = node("div", null, "m3d");
  glbLabel.append(glbInput);
  pdfLabel.append(pdfInput);
  big.append(glbLabel, pdfLabel);
  let stop3 = null;
  const show3 = btn("Show 3D model", async () => {
    stop3?.();
    view3.hidden = false;
    view3.textContent = "Loading…";
    try {
      const { showModel } = await import("./model3d.js");
      stop3 = await showModel(view3, "/api/file/" + x.id + "/" + est.model3d.hash);
    } catch (e) {
      view3.textContent = e.message;
    }
  });
  const dropFiles = btn("Remove 3D model and drawings", () => {
    stop3?.();
    view3.hidden = true;
    Object.assign(est, { model3d: null, drawings: null });
    changed();
  });
  view3.hidden = true;
  cnc.append(big, bigInfo, show3, dropFiles, view3);
  const PART = 1_350_000;
  async function upload(f, type, key) {
    if (f.size > 25_000_000) return fail("The file is over 25 MB. Purge unused components and materials in SketchUp, or lower texture sizes, and export again.");
    const buf = await f.arrayBuffer(),
      hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", buf))].map((b) => b.toString(16).padStart(2, "0")).join(""),
      parts = Math.ceil(f.size / PART);
    for (let n = 0; n < parts; n++) {
      bigInfo.textContent = "Uploading " + f.name + " · " + Math.round((n / parts) * 100) + "%";
      const data = await new Promise((ok, no) => {
        const r = new FileReader();
        r.onload = () => ok(String(r.result).slice(String(r.result).indexOf(",") + 1));
        r.onerror = () => no(Error("Could not read " + f.name));
        r.readAsDataURL(new Blob([buf.slice(n * PART, (n + 1) * PART)]));
      });
      const res = await api("upload/" + x.id, { version: x.version, hash, name: f.name, type, size: f.size, n, data });
      if (res.done) break;
    }
    est[key] = { hash, name: f.name.replace(/[^\w .()-]/g, "_").slice(0, 200), size: f.size };
    changed();
  }
  glbInput.onchange = () => glbInput.files[0] && upload(glbInput.files[0], "model/gltf-binary", "model3d").catch((e) => fail(e.message));
  pdfInput.onchange = () => pdfInput.files[0] && upload(pdfInput.files[0], "application/pdf", "drawings").catch((e) => fail(e.message));
  csvInput.onchange = async () => {
    const f = csvInput.files[0];
    if (!f) return;
    try {
      if (f.size > 1000000) throw Error("The file is over 1 MB. Check you exported the cut list.");
      const text = await f.text(),
        bundle = /\.json$/i.test(f.name) || text.trimStart().startsWith("{"),
        r = bundle ? readBundle(text) : { ...cutlist(text), hardware: [] },
        routed = fromDesign(r.rows, r.hardware, stock);
      Object.assign(est, { rows: routed.rows, columns: bundle ? null : r.columns, source: (bundle ? r.source : f.name).slice(0, 200) });
      // Timber and hardware from the model go in their own section, replaced on each import.
      const at = est.sections.findIndex((s) => s.name === DESIGN_SECTION);
      if (routed.lines.length) {
        const s = { name: DESIGN_SECTION, lines: routed.lines };
        if (at >= 0) est.sections[at] = s;
        else est.sections.splice(Math.min(1, est.sections.length), 0, s);
      } else if (at >= 0) est.sections.splice(at, 1);
      sections();
      changed();
      importNote.textContent = routed.missing.length
        ? "Not in Prices, left out: " + routed.missing.join(", ") + ". Add them to Prices and import again."
        : "";
      importNote.hidden = !routed.missing.length;
    } catch (e) {
      fail(e.message);
    }
  };
  dxfInput.onchange = async () => {
    const f = dxfInput.files[0];
    if (!f) return;
    if (f.size > 1900000) return fail("The DXF is over 1.9 MB. Simplify it or split the job.");
    const text = await f.text();
    if (!/\bENTITIES\b/.test(text) || text.includes("\0"))
      return fail("This is not an ASCII DXF. Save it as ASCII DXF (R12 or later) and try again.");
    Object.assign(est, { dxfText: text, dxfName: f.name, dxf: null });
    changed();
  };
  const range = (k) => specs.find((s) => s[0] === k).slice(3, 5);
  const allow = details(panel, "Sheet stock, contingency & margin");
  inputs(
    allow,
    [
      ["sheetL", "Sheet length (mm)", ...range("sheetL")],
      ["sheetW", "Sheet width (mm)", ...range("sheetW")],
      ["kerf", "Saw kerf (mm)", ...range("kerf"), 0.1],
      ["trim", "Edge trim (mm)", ...range("trim")],
      ["risk", "Contingency %", ...range("risk"), 0.1],
      ["margin", "Gross margin %", ...range("margin"), 0.1],
    ],
    est.p,
    changed,
  );
  panel.append(error, output);
  const labels = { name: "name", qty: "quantity", a: "length (grain)", d: "width", t: "thickness", material: "material" };
  function refresh() {
    output.replaceChildren();
    error.replaceChildren();
    model = null;
    next.disabled = true;
    extra.replaceChildren();
    message("");
    el("workState").textContent = dirty ? "Unsaved estimate" : saved ? "Saved estimate" : "New estimate";
    dxfInfo.textContent = !est.rows.length
      ? "No cut list: this job has no CNC parts."
      : est.dxfText
        ? "DXF " + est.dxfName + " · " + Math.round(est.dxfText.length / 1024) + " KB · stored when you save"
        : est.dxf
          ? "DXF " + est.dxf.name + " · " + Math.round(est.dxf.size / 1024) + " KB · stored in Studio"
          : "No DXF: the CNC file will be Studio's nested sheet layout of the cut list.";
    clear.hidden = !est.rows.length && !est.dxf && !est.dxfText;
    imageInfo.textContent = est.imageData
      ? est.imageName + " · " + Math.round(est.imageData.length / 1370) + " KB · stored when you save"
      : est.image
        ? est.image.name + " · stored in Studio"
        : "No image: the client page shows the scope only.";
    imageView.hidden = !est.imageData;
    const mb = (n) => (n / 1e6).toFixed(1) + " MB";
    bigInfo.replaceChildren(
      est.model3d ? "3D model " + est.model3d.name + " · " + mb(est.model3d.size) : "No 3D model",
      " · ",
      est.drawings ? link("Drawings " + est.drawings.name + " · " + mb(est.drawings.size), "/api/file/" + x.id + "/" + est.drawings.hash) : "No drawings",
      ". Saved with the estimate; the client sees both on their quotation page.",
    );
    show3.hidden = !est.model3d;
    dropFiles.hidden = !est.model3d && !est.drawings;
    if (est.imageData) imageView.src = est.imageData;
    imageClear.hidden = !est.image && !est.imageData;
    for (const b of list.querySelectorAll(".eprice")) b.textContent = "";
    // Under each timber line: the stock lengths to buy and the offcut.
    list.querySelectorAll(".esection").forEach((box, si) =>
      box.querySelectorAll(":scope > .eline").forEach((row, li) => {
        const l = est.sections[si]?.lines[li],
          sum = row.querySelector(".tsum");
        if (!sum || l?.type !== "timber") return;
        try {
          const t = linePrice(l, stock);
          sum.textContent =
            "Buy " + t.qty + " × " + t.stock + " mm · " + t.lengths.reduce((a, x) => a + x.cuts.length, 0) + " pieces · offcut " +
            Math.round(t.lengths.reduce((a, x) => a + x.off, 0)) + " mm · " + money(t.amount);
          sum.classList.remove("problem");
        } catch (e) {
          sum.textContent = e.message;
          sum.classList.add("problem");
        }
      }),
    );
    try {
      validateInputs();
      for (const s of est.sections) {
        if (!s.name.trim()) throw Error("Name each section.");
        for (const l of s.lines)
          if (l.type === "allowance" && !l.name.trim()) throw Error("Name each allowance in " + s.name + ".");
      }
      if (new Set(est.sections.map((s) => s.name.trim())).size !== est.sections.length)
        throw Error("Give each section a different name.");
      if ((est.dxf || est.dxfText) && !est.rows.length) throw Error("Import the cut list that goes with the DXF.");
      const m = est.rows.length ? importBuild({ ...est.p, rows: est.rows }) : null,
        a = estimateCost(est, m, stock);
      if (!a.items.some((i) => i.section)) throw Error("Add at least one line or a cut list.");
      if (m) drawSheets(m, est.p);
      else {
        el("drawing").replaceChildren(node("p", "No CNC parts. Add a cut list under CNC parts to see the sheet layout."));
        el("viewActions").replaceChildren();
      }
      list.querySelectorAll(".esection").forEach((box, i) => {
        const sec = a.sections.find((s) => s.name === est.sections[i].name.trim());
        box.querySelector(".eprice").textContent = sec ? money(sec.price) : "";
      });
      output.append(
        ...(m
          ? [
              line("Cut list", est.source + " · " + est.rows.length + " rows · " + m.parts.length + " panels on " + m.sheets.length + " sheets"),
              ...(est.columns
                ? [node("p", "Columns used: " + Object.entries(est.columns).map(([k, v]) => labels[k] + " ← " + v).join(" · "))]
                : []),
            ]
          : []),
        ...a.sections.map((s) => line(s.name, money(s.price))),
        line("Cost incl. contingency", money(a.loaded)),
        line("Estimate before GST", money(a.price)),
        ...(a.hours ? [line("Labour hours", String(Math.round(a.hours * 100) / 100))] : []),
      );
      if (a.options.length)
        output.append(
          node("small", "Options · not in the total"),
          ...a.options.map((o) => line("+ " + o.name + (o.qty !== 1 ? " × " + o.qty : "") + " · " + o.section, money(o.price))),
        );
      if (a.sample) output.append(node("p", "Sample costs · For pricing only. Do not cut.", "flag"));
      if (m) workshop(est.p, m, a);
      model = {
        kind: "estimate",
        source: est.source,
        rows: est.rows,
        p: est.p,
        sections: est.sections.map((s) => ({ name: s.name.trim(), lines: s.lines })),
        dxf: est.dxf,
        ...(est.dxfText ? { dxfText: est.dxfText, dxfName: est.dxfName } : {}),
        ...(est.image ? { image: est.image } : {}),
        ...(est.model3d ? { model3d: est.model3d } : {}),
        ...(est.drawings ? { drawings: est.drawings } : {}),
        ...(est.imageData ? { imageData: est.imageData, imageName: est.imageName } : est.imageRemoved ? { imageData: null } : {}),
      };
      next.disabled = false;
    } catch (e) {
      fail(e.message);
    }
  }
  refresh();
}
function designPage() {
  if (custom) return importPage();
  if (!desk) {
    preview();
    panel.append(
      node("h2", "Cabinet layout"),
      node(
        "p",
        "Cabinet Drafter below uses this project’s dimensions and price list. Check the bays, then map stock for each material.",
      ),
      line("Quick Quote", money(x.quick.target)),
      node(
        "p",
        "Cabinet costs are for review. The draft uses the preliminary estimate until detailed costs are verified.",
        "flag",
      ),
      btn("Go to Cabinet Drafter ↓", () =>
        frame.scrollIntoView({ block: "start" }),
      ),
    );
    frame.hidden = false;
    next.disabled = true;
    ready = false;
    frame.onload = () => {
      try {
        const w = frame.contentWindow;
        if (!w.studioLoad)
          throw Error("Reopen Studio to reload Cabinet Drafter.");
        w.studioLoad(x);
        ready = true;
        mediaBaseline = JSON.stringify(w.studioSave());
        next.disabled = false;
        w.document.addEventListener("input", () => (dirty = true));
        w.document.addEventListener("change", () => (dirty = true));
      } catch (e) {
        message(e.message);
      }
    };
    frame.src = "/cabinet.html";
    return;
  }
  const b = x.brief;
  params = { ...(x.design?.p || x.initial) };
  // Designs saved before worktop shaping have a plain rectangular flap.
  for (const k of ["cornerR", "notch", "grommets", "grommetD", "monitors", "lock"])
    params[k] ??= specs.find((s) => s[0] === k)[2];
  stock = fsParse(x.csv);
  const output = node("div"),
    locked = node("div"),
    error = node("div");
  // Layout comes from the brief; a bay it leaves out stays at 0 mm.
  params.layout ??= "full";
  const has = bays(params),
    sideKeys = [has.left && ["left", "Left storage (mm)"], has.right && ["right", "Printer bay (mm)"]].filter(Boolean);
  panel.append(
    node("h2", "Bay layout"),
    node("p", (layouts.find(([k]) => k === params.layout) || [, ""])[1]),
    node(
      "p",
      sideKeys.length
        ? "Set the side " + (sideKeys.length > 1 ? "widths" : "width") + ". The desk fills the remaining space within " + b.width + " mm. Change the layout on the call sheet or brief."
        : "Desk only: the desk is the full " + b.width + " mm. Change the layout on the call sheet or brief.",
    ),
  );
  const group = (where, items) =>
    inputs(
      where,
      items.map(([key, name]) => {
        const [, label, , min, max] = specs.find((s) => s[0] === key);
        return [
          key,
          name || label,
          min,
          max,
          ["design", "shop", "install", "margin", "risk", "kerf"].includes(key)
            ? 0.1
            : 1,
        ];
      }),
      params,
      () => {
        dirty = true;
        refresh();
      },
    );
  if (sideKeys.length) group(panel, sideKeys);
  group(panel, [
    ["centreH", "Centre box height (mm)"],
    ...(sideKeys.length ? [["drop", "Side bays below centre (mm)"]] : []),
  ]);
  panel.append(locked, error, output);
  const sizes = details(panel, "Desktop, drawers & clearances");
  group(sizes, [
    ["leaf", "Fold-down depth (mm)"],
    ["depth", "Centre box depth (mm)"],
    ...(has.right
      ? [
          ["drawer", "Drawer pitch (mm)"],
          ["clearance", "Runner gap per side (mm)"],
        ]
      : []),
  ]);
  const shape = details(panel, "Worktop shape & cable access");
  group(shape, [
    ["cornerR", "Front corner radius (mm, 0 = square)"],
    ["grommets", "Cable grommets (0–3)"],
    ["grommetD", "Grommet hole diameter (mm)"],
    ["notch", "Cable notch width at hinge edge (mm, 0 = none)"],
  ]);
  shape.append(
    node(
      "p",
      "Cut by the CNC: rounded front corners, grommet holes near the hinge edge, and a 30 mm deep notch centred on the hinge edge. Priced per feature from the SHAPE row in Prices.",
    ),
  );
  const addons = details(panel, "Add-ons");
  group(addons, [
    ["monitors", "Monitor mounts (0–2)"],
    ["lock", "Worktop lock (0 or 1)"],
  ]);
  addons.append(
    node(
      "p",
      "Each mount is a slim VESA plate on an 18 mm ply backing plate inside the box; the lock is a keyed cam in the worktop. Priced from the MONMOUNT and LOCK rows in Prices, plus 0.5 workshop hours each.",
    ),
  );
  const labour = details(panel, "Labour, contingency & margin");
  group(labour, [["design"], ["shop"], ["install"], ["risk"], ["margin"]]);
  const stockInfo = details(panel, "Sheet size & cutting allowances");
  group(stockInfo, [
    ["sheetL", "Sheet length (mm)"],
    ["sheetW", "Sheet width (mm)"],
    ["kerf", "Saw kerf (mm)"],
    ["trim", "Edge trim (mm)"],
  ]);
  stockInfo.append(
    node(
      "p",
      "Sheet sizes must match supplier stock. The saw allowance and trim reduce usable area.",
    ),
  );
  panel.append(
    btn("Reset to saved layout", () => {
      dirty = false;
      show("design");
    }),
  );
  function refresh() {
    params.centre = b.width - params.left - params.right;
    output.replaceChildren();
    locked.replaceChildren(
      line(
        "Desk bay",
        Number.isFinite(params.centre) ? params.centre + " mm" : "—",
      ),
      line(
        "Worktop above floor",
        params.desktop + " mm",
      ),
      sideKeys.length
        ? line(
            "Underside: centre / side bays",
            FSGeometry.mountHeight(params) +
              " / " +
              (FSGeometry.mountHeight(params) - params.drop) +
              " mm above floor",
          )
        : line("Underside of the centre box", FSGeometry.mountHeight(params) + " mm above floor"),
    );
    error.replaceChildren();
    model = null;
    next.disabled = true;
    extra.replaceChildren();
    message("");
    el("workState").textContent = dirty
      ? "Unsaved design"
      : x.design
        ? "Saved design"
        : "From the brief";
    try {
      validateInputs();
      if (params.centre < 500 || params.centre > 2300)
        throw Error(
          "Adjust the side widths to leave 500–2,300 mm for the desk.",
        );
      const m = build(params);
      draw(params, m);
      const a = cost(params, m, stock, "stock"),
        diff = +(a.price - x.quick.target).toFixed(2);
      output.append(
        line(
          "Panel layout",
          m.parts.length + " panels · " + m.sheets.length + " sheets",
        ),
        line("Cost incl. contingency", money(a.loaded)),
        line("Design price before GST", money(a.price)),
        node(
          "p",
          diff === 0
            ? "Matches Quick Quote."
            : money(Math.abs(diff)) +
                (diff > 0 ? " above" : " below") +
                " Quick Quote.",
        ),
      );
      if (a.sample)
        output.append(
          node(
            "p",
            (a.items.some((i) => i.status === "estimate")
              ? a.items.filter((i) => i.status === "estimate").length + " of " + a.items.length + " costs are estimates"
              : "Not every price is supplier confirmed") + " · For pricing only. Do not cut.",
            "flag",
          ),
        );
      workshop(params, m, a);
      model = { ...params };
      next.disabled = false;
    } catch (e) {
      error.append(node("p", e.message, "problem"));
      el("drawing").replaceChildren(
        node("p", "Adjust the layout to update the preview."),
      );
      el("viewActions").replaceChildren();
    }
  }
  refresh();
}
function reviewPage() {
  preview();
  const d = x.design,
    q = x.quick,
    priced = desk || custom,
    // An F/S 02 draft is priced again from today's Prices sheet, so show that.
    now = desk && x.current && !x.current.problem ? x.current : null,
    amount = now ? now.target : priced ? d.cost.price : q.target,
    tax = Math.round(amount * x.rates.gst * 100) / 100;
  const history = x.history,
    latest = history.at(-1);
  panel.append(
    node("small", "Draft total · AUD"),
    node("div", money(Math.round(amount * 100) / 100 + tax), "amount"),
    line("Quick Quote before GST", money(q.target)),
    line(
      now ? "Saved design at today's prices, before GST" : priced ? "Saved design before GST" : "Estimate before GST",
      money(amount),
    ),
    line("GST", money(tax)),
  );
  if (now) {
    const reviewStock = fsParse(x.csv),
      note = estimateNote(now.items, reviewStock);
    if (note) panel.append(note);
    costLines(details(panel, "Every cost, line by line"), now.items, reviewStock);
  }
  if (desk && x.current?.problem) panel.append(node("p", "The saved design can't be priced: " + x.current.problem, "problem"));
  if (custom && d.kind === "estimate")
    panel.append(
      ...d.cost.sections.map((s) => line(s.name, money(s.price))),
      ...d.cost.options.map((o) => line("Option · " + o.name, money(o.price))),
    );
  if (priced && d.panels)
    panel.append(
      line(
        "Material take-off",
        d.panels + " panels · " + d.sheets.length + " sheets",
      ),
    );
  panel.append(
    node(
      "p",
      priced
        ? "The draft uses the saved design and current supplier rates."
        : "The draft uses the preliminary allowance. Detailed cabinet costs still need review.",
    ),
  );
  const flags = [
    x.test && "Test project",
    !x.brief.verified && "Provisional measurements",
    (!priced || (now || d.cost)?.sample || x.rates.approved !== 1) && "Rates not supplier confirmed",
    x.rates.identity !== 1 && "Business details unconfirmed",
  ].filter(Boolean);
  if (flags.length)
    panel.append(node("p", flags.join(" · ") + ". Issue disabled.", "flag"));
  if (latest) {
    panel.append(node("h2", "Quotation history"));
    const list = node("div", null, "links");
    for (const a of el("revisions").querySelectorAll("a"))
      list.append(a.cloneNode(true));
    panel.append(list);
  }
  panel.append(
    node(
      "p",
      "An unchanged draft is reused. Changes create a new revision. Nothing is sent to the client.",
    ),
  );
}
function isDirty() {
  return (
    dirty ||
    (step === "design" &&
      !desk &&
      ready &&
      mediaBaseline !== JSON.stringify(frame.contentWindow.studioSave()))
  );
}
function discard() {
  return (
    !busy && (!isDirty() || confirm("Leave without saving design changes?"))
  );
}
function leave(brief = false) {
  if (!discard()) return;
  dialog.close();
  if (brief) {
    el("briefSection").open = true;
    el("briefSection").scrollIntoView({ block: "start" });
  }
}
function show(target) {
  step = target;
  drafted = false;
  dirty = false;
  ready = false;
  model = null;
  frame.onload = null;
  frame.hidden = true;
  frame.removeAttribute("src");
  for (const id of ["decision", "advanced", "drawing", "viewActions", "scope"])
    el(id).replaceChildren();
  message("");
  summary();
  const quick = step === "quote",
    review = step === "review";
  for (const [id, key] of [
    ["toQuote", "quote"],
    ["toDesign", "design"],
    ["toReview", "review"],
  ]) {
    const b = el(id);
    if (key === step) b.setAttribute("aria-current", "step");
    else b.removeAttribute("aria-current");
  }
  el("toReview").disabled = !x.design || step === "design";
  el("toReview").title = el("toReview").disabled
    ? "Save the design to continue"
    : "Review saved design";
  el("workTitle").textContent = quick
    ? "Quick Quote"
    : review
      ? "Review quotation"
      : "Design";
  el("workState").textContent = x.brief.verified
    ? "Site measurements verified"
    : "Provisional measurements";
  el("footnote").textContent = quick
    ? "Based on the saved brief"
    : review
      ? "Draft only · No email sent"
      : "Save to use this design in the quotation";
  back.textContent = quick
    ? "Edit brief"
    : review
      ? "← Design"
      : "← Quick Quote";
  next.textContent = quick
    ? "Continue to design →"
    : review
      ? "Prepare draft"
      : "Save & review quote →";
  next.disabled = false;
  if (quick) estimatePage();
  else if (review) reviewPage();
  else designPage();
  el("workspace").scrollTop = 0;
}
function open(target) {
  if (briefEdited) {
    notice("Save your brief changes before continuing.");
    el("briefSection").open = true;
    el("briefSection").scrollIntoView();
    return;
  }
  if (!x?.brief) return;
  desk = x.brief.product === "FS02";
  custom = x.brief.product === "CUSTOM";
  closed = false;
  notice("");
  if (!dialog.open) dialog.showModal();
  try {
    show(target);
  } catch (e) {
    message(e.message);
    next.disabled = true;
  }
}
window.editor = open;
el("quick").onclick = () => open("quote");
el("design").onclick = () => open("design");
el("draft").onclick = () => open("review");
el("close").onclick = () => leave();
el("toBrief").onclick = () => leave(true);
dialog.oncancel = (e) => {
  e.preventDefault();
  leave();
};
dialog.onclose = () => {
  frame.onload = null;
  frame.removeAttribute("src");
  dirty = false;
  ready = false;
};
window.addEventListener("beforeunload", (e) => {
  if (dialog.open && isDirty()) {
    e.preventDefault();
    e.returnValue = "";
  }
});
const go = (s) => {
  if (s !== step && discard()) show(s);
};
el("toQuote").onclick = () => go("quote");
el("toDesign").onclick = () => go("design");
el("toReview").onclick = () => go("review");
back.onclick = () =>
  step === "quote" ? leave(true) : go(step === "review" ? "design" : "quote");
next.onclick = async () => {
  if (busy) return;
  if (drafted) {
    leave();
    el("nextCard").scrollIntoView({ block: "start" });
    return;
  }
  if (step === "quote") {
    show("design");
    return;
  }
  busy = true;
  next.disabled = true;
  message("");
  const old = next.textContent;
  next.textContent = step === "design" ? "Saving…" : "Preparing…";
  el("workspace").inert = true;
  try {
    if (step === "design") {
      const data = desk || custom ? model : frame.contentWindow.studioSave();
      if (!data) throw Error("Resolve the layout warning before saving.");
      await change("design", { model: data });
      show("review");
      message(
        "Design saved to " + x.id + ". Review the price before drafting.",
      );
    } else {
      const result = await change("draft", {});
      show("review");
      message(
        result.warning ||
          result.ref + " is ready. Open the PDF below. Nothing sent.",
      );
      next.textContent = "Back to project";
      drafted = true;
    }
  } catch (e) {
    message(e.message);
    next.textContent = old;
  } finally {
    busy = false;
    next.disabled = false;
    el("workspace").inert = false;
  }
};
run(load);
