// Checks for the public GitHub Pages site (index.html, foldaway-office.html, script.js).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { intake } from "../worker/model.mjs";

const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const pages = Object.fromEntries(["index.html", "foldaway-office.html", "made-to-measure.html", "fs02-100.html", "fs02-120.html", "fs02-160.html", "offcut-series.html", "stone-collection.html", "ply-collection.html", "commissions.html", "timber.html", "stone.html"].map((f) => [f, read(f)]));
const sandbox = { module: { exports: {} }, URLSearchParams };
vm.runInNewContext(read("script.js"), sandbox);
const site = sandbox.module.exports;

test("enquiry comments carry the selections and survive Studio intake as one workdesk job", () => {
  const comments = site.enquiryComments({ configuration: "storage", finish: "mdf", width: "1800", height: 2400, equipment: ["monitor", "printer"] });
  assert.match(comments, /Foldaway Office/);
  assert.match(comments, /Desk with storage/);
  assert.match(comments, /Finish: Painted MDF/);
  assert.match(comments, /1800 mm wide x 2400 mm high/);
  assert.match(comments, /monitor, printer/);
  const form = [["5/12/2026 10:00:00", "Pat Client", "pat@example.org", "Brunswick", "", comments]];
  const jobs = intake([], form);
  assert.equal(jobs.length, 1, "intake must not discard a website enquiry");
  assert.equal(jobs[0][6], "Custom workdesk");
  assert.match(jobs[0][16], /Desk with storage/);
  assert.equal(intake(jobs, form).length, 0, "the same response is never registered twice");
});

test("no generated comment contains words that make intake skip a response", () => {
  for (const configuration of [...Object.keys(site.CONFIGURATIONS), undefined])
    for (const finish of [...Object.keys(site.FINISHES), undefined]) {
      const text = site.enquiryComments({ configuration, finish, width: 900, height: 2100, equipment: ["monitor", "laptop", "printer", "other"] });
      assert.doesNotMatch(text, /\b(test|dummy|sample|testing)\b/i, text);
      assert.match(text, /desk|office/i);
    }
});

test("selections are limited to offered values and plausible sizes", () => {
  const s = site.cleanSelection({ configuration: "<script>", finish: "gold", width: "99999", height: "-5", equipment: ["monitor", "monitor", "bomb"] });
  assert.equal(s.configuration, null);
  assert.equal(s.finish, null);
  assert.equal(s.width, null);
  assert.equal(s.height, null);
  assert.deepEqual([...s.equipment], ["monitor"]);
});

test("the enquiry link prefills only the Comments question of the existing form", () => {
  const url = new URL(site.enquiryURL({ configuration: "desk" }));
  assert.equal(url.origin + url.pathname, site.FORM_URL);
  const entries = [...url.searchParams.keys()].filter((k) => k.startsWith("entry."));
  assert.deepEqual(entries, ["entry.839337160"]);
});

for (const [name, html] of Object.entries(pages)) {
  test(`${name}: images have alt text and dimensions; AI images are labelled`, () => {
    for (const img of html.match(/<img\b[^>]*>/g) || []) {
      assert.match(img, /\balt="[^"]+"/, img);
      assert.match(img, /\bwidth="\d+"/, img);
      assert.match(img, /\bheight="\d+"/, img);
      if (/ai-visualization/.test(img)) {
        const after = html.slice(html.indexOf(img), html.indexOf(img) + img.length + 200);
        assert.match(after, /Concept visualisation/, "a concept image must say it is a concept");
      }
    }
  });

  test(`${name}: prices and sizes appear only as marked provisional values; no internal tools or Studio links`, () => {
    const outside = html.replace(/<span class="tbc" data-placeholder="[a-z-]+">[^<]*<\/span>/g, "").replace(/<span class="price" data-price="[a-z0-9-]+">[^<]*<\/span>/g, "").replace(/<script type="application\/json" id="fs-prices">[^<]*<\/script>/, "");
    assert.doesNotMatch(outside, /\$\s?\d|\bAUD\b|\d+\s?%/, "a price figure outside a data-placeholder span");
    assert.doesNotMatch(outside, /\d\s?mm\b/, "a dimension outside a data-placeholder span");
    if (/data-placeholder="price/.test(html)) assert.match(html, /Provisional guide prices|Price to be confirmed/, "provisional prices must say so");
    assert.doesNotMatch(html, /workers\.dev|\/studio\/|\/api\/|margin|overhead|labour rate/i);
    assert.doesNotMatch(html, /warrant|lead time|\d+\s?(weeks?|days?)\b/i, "no unapproved warranty or lead-time claims");
  });

  test(`${name}: ids are unique and in-page links resolve`, () => {
    const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
    assert.deepEqual(ids.filter((id, i) => ids.indexOf(id) !== i), []);
    for (const [, target] of html.matchAll(/href="#([^"]+)"/g)) assert.ok(ids.includes(target), "#" + target);
    for (const [, file, target] of html.matchAll(/href="((?:\.\/|index\.html|foldaway-office\.html)?)#([^"]+)"/g)) {
      if (!file) continue;
      const other = pages[file === "./" ? "index.html" : file];
      assert.match(other, new RegExp(`id="${target}"`), file + "#" + target);
    }
  });

  test(`${name}: every form control has a label`, () => {
    for (const control of html.match(/<(input|select|textarea)\b[^>]*>/g) || []) {
      const id = control.match(/\bid="([^"]+)"/)?.[1];
      const before = html.slice(0, html.indexOf(control));
      const wrapped = before.lastIndexOf("<label") > before.lastIndexOf("</label>");
      assert.ok(wrapped || (id && html.includes(`for="${id}"`)) || /aria-label=/.test(control), control);
    }
  });
}

test("the public pages link to each other and keep the existing enquiry form", () => {
  for (const href of ["timber.html", "stone.html", "commissions.html"]) assert.match(pages["index.html"].slice(0, pages["index.html"].indexOf('id="objects"')), new RegExp(`class="offer panel" href="${href}"`), "the hero shows all three offers: " + href);
  for (const f of ["index.html", "foldaway-office.html"]) assert.match(pages[f], /data-enquire[^>]*href="https:\/\/forms\.gle\/fJ7GCY5B9RoqRQf9A"/, "works without JavaScript");
});

test("GitHub Pages does not publish private or build files", () => {
  const config = read("_config.yml");
  for (const path of ["_engines", "worker", "private", "test", "wrangler.jsonc", "STUDIO.md"]) assert.match(config, new RegExp(`- ${path}\\b`));
});

test("city and ad campaign reach the Comments box and survive Studio intake", () => {
  const comments = site.enquiryComments(
    { configuration: "desk", city: "sydney" },
    { source: "facebook", medium: "paid", campaign: "foldaway-sydney", content: "reel-01" },
  );
  assert.match(comments, /City: Sydney/);
  assert.match(comments, /Found us via: facebook \/ paid · campaign foldaway-sydney · ad reel-01/);
  const jobs = site && intake([], [["18/12/2026 10:00:00", "Sam Client", "sam@example.org", "Surry Hills", "", comments]]);
  assert.equal(jobs.length, 1);
  assert.equal(jobs[0][6], "Custom workdesk");
});

test("campaign tags are cleaned and can never carry words that make intake skip a response", () => {
  const c = site.cleanCampaign({ source: "Face Book<script>", medium: "test", campaign: "Sydney Testing Sale!!", content: "x".repeat(80) });
  assert.equal(c.source, "face-book-script");
  assert.equal(c.medium, null);
  assert.doesNotMatch(c.campaign, /test/i);
  assert.ok(c.content.length <= 40);
  assert.equal(site.cleanSelection({ city: "brisbane" }).city, null);
  const text = site.enquiryComments({ city: "melbourne" }, { source: "sample", campaign: "dummy" });
  assert.doesNotMatch(text, /\b(test|dummy|sample|testing)\b/i);
});

test("the Meta Pixel stays off until an ID is added", () => {
  for (const html of Object.values(pages)) assert.match(html, /<meta name="fs-meta-pixel" content="">/);
});

test("the wall drawing follows the customer's width and configuration", () => {
  const desk = site.wallDrawing({ configuration: "desk", width: 1800 });
  assert.match(desk, /1800 mm/);
  assert.match(desk, /Desk only, 1800 mm wide/);
  assert.equal((desk.match(/class="unit"/g) || []).length, 1, "desk only is one box");
  const storage = site.wallDrawing({ configuration: "storage", width: 2400 });
  assert.equal((storage.match(/class="unit"/g) || []).length, 3, "desk plus a bay each side");
  const wall = site.wallDrawing({ configuration: "wall", width: 4000 });
  assert.match(wall, /2800 mm/, "widths are held to the range we make");
  assert.match(site.wallDrawing({}), /Not sure yet, 2400 mm wide/);
  assert.doesNotMatch(site.wallDrawing({ configuration: "<script>", width: "<b>" }), /<script>|<b>/);
});

test("the desk page keeps its wall drawing and no longer compares itself with overseas desks", () => {
  const html = pages["foldaway-office.html"];
  assert.doesNotMatch(html, /Shipped fold-down desk/);
  assert.match(html, /id="wall-drawing"/);
  assert.doesNotMatch(html, /pith|stem|droptop/i);
});

test("the three ready-to-order models carry into the drawing and the enquiry", () => {
  for (const [key, mm] of [["m100", 1000], ["m120", 1200], ["m160", 1600]]) {
    const svg = site.wallDrawing({ configuration: key, width: 2600 });
    assert.match(svg, new RegExp(mm + " mm wide"), "a model's width is fixed, whatever the wall");
    assert.equal((svg.match(/class="unit"/g) || []).length, 1);
  }
  const text = site.enquiryComments({ configuration: "m120", delivery: "sent", city: "sydney" });
  assert.match(text, /Configuration: F\/S 02 · 120 \(ready to order\)\nDelivery: Sent assembled, ready to hang/);
  const [job] = intake([], [["20/12/2026 09:00:00", "Alex Chen", "alex@example.com", "Bondi", "", text]]);
  assert.equal(job[6], "Custom workdesk");
  assert.equal(site.cleanSelection({ delivery: "teleport" }).delivery, null);
  const html = pages["foldaway-office.html"];
  for (const key of ["m100", "m120", "m160"]) {
    assert.match(pages[`fs02-${key.slice(1)}.html`], new RegExp(`data-model="${key}"`));
    assert.match(html, new RegExp(`name="configuration" value="${key}"`));
  }
});

test("confirmed desk prices on the pages match tools/prices.json, which Rico approved", () => {
  let prices = null;
  try { prices = JSON.parse(read("tools/prices.json")); } catch {}
  for (const [file, html] of Object.entries(pages)) {
    const spans = [...html.matchAll(/<span class="price" data-price="(\d+)-([a-z]+)-(fitted|sent)">\$([\d,]+)<\/span>/g)];
    if (!prices) { assert.equal(spans.length, 0, `${file}: no prices until tools/prices.json exists`); continue; }
    for (const [, ref, finish, kind, shown] of spans) assert.equal(Number(shown.replace(/,/g, "")), Math.round(prices.models[ref][finish][kind]), `${file} ${ref} ${finish} ${kind}`);
  }
  if (!prices) return;
  for (const ref of ["100", "120", "160"]) {
    const page = pages[`fs02-${ref}.html`];
    for (const f of ["ply", "white", "oak", "mdf"]) for (const k of ["fitted", "sent"]) assert.match(page, new RegExp(`data-price="${ref}-${f}-${k}"`));
    assert.match(page, /including GST/);
    assert.match(pages["foldaway-office.html"], new RegExp(`data-price="${ref}-ply-fitted"`));
  }
  const data = JSON.parse(pages["foldaway-office.html"].match(/id="fs-prices">([^<]*)</)[1]);
  assert.equal(data["120"].oak, prices.models["120"].oak.fitted);
});

test("each ready-to-order model has open and closed 3D files and a View in 3D button", () => {
  for (const m of ["100", "120", "160"]) {
    assert.match(pages[`fs02-${m}.html`], new RegExp(`data-view="FS02-${m}"`));
    for (const f of [`FS02-${m}.glb`, `FS02-${m}-closed.glb`]) {
      const b = readFileSync(new URL("../assets/models/" + f, import.meta.url));
      assert.equal(b.readUInt32LE(0), 0x46546c67, f + " is a GLB");
    }
  }
  assert.match(read("assets/vendor/OrbitControls.js"), /from '\.\/three\.module\.js';/);
});

test("the desk grid shows each model with a picture, and the enquiry offers the four finishes", () => {
  for (const m of ["100", "120", "160"]) assert.match(pages["foldaway-office.html"], new RegExp(`class="tile" href="fs02-${m}.html"`));
  assert.match(pages["foldaway-office.html"], /class="tile" href="made-to-measure.html"/);
  // Variations live on the desk page; the homepage shows the desk once.
  assert.match(pages["index.html"], /class="item" href="foldaway-office.html#desks"/);
  assert.doesNotMatch(pages["index.html"], /class="item" href="fs02-\d{3}\.html"/);
  assert.match(pages["foldaway-office.html"], /id="open-closed"[\s\S]*fs02-160-closed-field\.webp/);
  const options = [...pages["foldaway-office.html"].matchAll(/<select id="cfg-finish"[^>]*>([\s\S]*?)<\/select>/g)][0][1];
  assert.deepEqual([...options.matchAll(/value="([a-z]*)"/g)].map((v) => v[1]), ["", "ply", "white", "oak", "mdf"]);
  for (const m of ["100", "120", "160"])
    for (const f of ["", "-closed", "-white", "-oak", "-mdf"]) {
      const b = readFileSync(new URL(`../assets/desks/fs02-${m}${f}.webp`, import.meta.url));
      assert.equal(b.toString("latin1", 8, 12), "WEBP", `fs02-${m}${f}.webp`);
    }
  for (const m of ["100", "120", "160"])
    for (const f of ["", "-WHITE", "-OAK", "-MDF"])
      for (const c of ["", "-closed"]) assert.ok(readFileSync(new URL(`../assets/models/FS02-${m}${f}${c}.glb`, import.meta.url)).length > 1000);
});

test("Offcut Series enquiries prefill only Comments and reach Studio as one job, not a workdesk", () => {
  const html = pages["offcut-series.html"];
  const links = [...html.matchAll(/data-offcut[^>]*href="([^"]+)"/g)].map((m) => m[1].replace(/&amp;/g, "&"));
  assert.equal(links.length, 7, "one link per piece plus the main enquiry");
  for (const href of links) {
    const url = new URL(href);
    assert.equal(url.origin + url.pathname, site.FORM_URL);
    assert.deepEqual([...url.searchParams.keys()].filter((k) => k.startsWith("entry.")), ["entry.839337160"]);
    const comments = url.searchParams.get("entry.839337160");
    assert.match(comments, /^Offcut Series enquiry/);
    const jobs = intake([], [["26/12/2026 10:00:00", "Alex Client", "alex@example.org", "Fitzroy", "", comments]]);
    assert.equal(jobs.length, 1, comments);
    assert.notEqual(jobs[0][6], "Custom workdesk", comments);
  }
  assert.doesNotMatch(html, /data-enquire/, "the desk selections must not overwrite marble enquiries");
});

test("every public page has the same nav: Timber, Stone, Custom Joinery, Studio, Enquire (to the page's own enquiry where it has one)", () => {
  for (const [name, html] of Object.entries(pages))
    assert.match(html, /<nav id="navigation"><a href="timber.html"(?: aria-current="page")?>Timber<\/a><a href="stone.html"(?: aria-current="page")?>Stone<\/a><a href="commissions.html"(?: aria-current="page")?>Custom Joinery<\/a><a href=".\/#studio">Studio<\/a><a class="button small" href="(?:foldaway-office.html#configure|#enquire)">Enquire<\/a><\/nav>/, name);
});

test("no visitor-facing square-bracket placeholders remain", () => {
  for (const [name, html] of Object.entries(pages)) assert.doesNotMatch(html.replace(/<script[\s\S]*?<\/script>/g, ""), />\[[^\]<]+\]</, name);
});

test("commission enquiries prefill only Comments and reach Studio as one job", () => {
  const links = [...pages["commissions.html"].matchAll(/data-brief[^>]*href="([^"]+)"/g)].map((m) => m[1].replace(/&amp;/g, "&"));
  assert.ok(links.length >= 1);
  for (const href of links) {
    const url = new URL(href);
    assert.equal(url.origin + url.pathname, site.FORM_URL);
    assert.deepEqual([...url.searchParams.keys()].filter((k) => k.startsWith("entry.")), ["entry.839337160"]);
    const jobs = intake([], [["26/12/2026 11:00:00", "Jo Client", "jo@example.org", "Northcote", "", url.searchParams.get("entry.839337160")]]);
    assert.equal(jobs.length, 1);
  }
});

test("Stone Collection enquiries prefill only Comments and reach Studio as one job, not a workdesk", () => {
  const html = pages["stone-collection.html"];
  const links = [...html.matchAll(/data-stone[^>]*href="([^"]+)"/g)].map((m) => m[1].replace(/&amp;/g, "&"));
  assert.equal(links.length, 5, "one link per piece plus the main enquiry");
  for (const href of links) {
    const url = new URL(href);
    assert.equal(url.origin + url.pathname, site.FORM_URL);
    assert.deepEqual([...url.searchParams.keys()].filter((k) => k.startsWith("entry.")), ["entry.839337160"]);
    const comments = url.searchParams.get("entry.839337160");
    assert.match(comments, /^Stone Collection enquiry/);
    const jobs = intake([], [["27/12/2026 10:00:00", "Alex Client", "alex@example.org", "Fitzroy", "", comments]]);
    assert.equal(jobs.length, 1, comments);
    assert.notEqual(jobs[0][6], "Custom workdesk", comments);
  }
  assert.doesNotMatch(html, /data-enquire/, "the desk selections must not overwrite stone enquiries");
});

test("every Stone Collection image is a WebP on disk with alt text", () => {
  const html = pages["stone-collection.html"];
  const srcs = [...html.matchAll(/<img src="(assets\/stone\/[^"?]+)[^"]*"[^>]*alt="([^"]*)"/g)];
  assert.ok(srcs.length >= 15);
  for (const [, src, alt] of srcs) {
    const b = readFileSync(new URL("../" + src, import.meta.url));
    assert.equal(b.toString("latin1", 8, 12), "WEBP", src);
    assert.ok(alt.length > 10, src);
  }
  
});

test("Ply Collection enquiries prefill only Comments and reach Studio as one job, not a workdesk", () => {
  const html = pages["ply-collection.html"];
  const links = [...html.matchAll(/data-ply[^>]*href="([^"]+)"/g)].map((m) => m[1].replace(/&amp;/g, "&"));
  assert.equal(links.length, 5, "one link per piece plus the main enquiry");
  for (const href of links) {
    const url = new URL(href);
    assert.equal(url.origin + url.pathname, site.FORM_URL);
    assert.deepEqual([...url.searchParams.keys()].filter((k) => k.startsWith("entry.")), ["entry.839337160"]);
    const comments = url.searchParams.get("entry.839337160");
    assert.match(comments, /^Ply Collection enquiry/);
    const jobs = intake([], [["28/12/2026 10:00:00", "Sam Client", "sam@example.org", "Carlton", "", comments]]);
    assert.equal(jobs.length, 1, comments);
    assert.notEqual(jobs[0][6], "Custom workdesk", comments);
  }
  assert.doesNotMatch(html, /data-enquire/, "the desk selections must not overwrite ply enquiries");
});

test("every Ply Collection image is a WebP on disk with alt text, and the pages link to it", () => {
  const html = pages["ply-collection.html"];
  const srcs = [...html.matchAll(/<img src="(assets\/ply\/[^"?]+)[^"]*"[^>]*alt="([^"]*)"/g)];
  assert.ok(srcs.length >= 12);
  for (const [, src, alt] of srcs) {
    const b = readFileSync(new URL("../" + src, import.meta.url));
    assert.equal(b.toString("latin1", 8, 12), "WEBP", src);
    assert.ok(alt.length > 10, src);
  }
  for (const [, href] of html.matchAll(/class="thumb"[^>]*|href="(assets\/ply\/[^"?]+)/g)) if (href) assert.equal(readFileSync(new URL("../" + href, import.meta.url)).toString("latin1", 8, 12), "WEBP", href);
  
  for (const id of ["floating-bedside", "low-sideboard", "cross-coffee-table", "hall-bench"]) assert.match(pages["timber.html"], new RegExp(`href="ply-collection.html#${id}"`));
  assert.match(pages["timber.html"], /href="ply-collection.html"/);
});

test("the Timber and Stone pages list every piece, and the homepage enquiry covers all four routes", () => {
  for (const id of ["cross-table", "ledge-mirror", "fluted-podium", "stack-candle-holder"]) assert.match(pages["stone.html"], new RegExp(`href="stone-collection.html#${id}"`));
  for (const id of ["desk-set", "bookends", "trays-and-boards", "plinths-and-risers", "candle-and-incense-holders", "side-table"]) {
    assert.match(pages["stone.html"], new RegExp(`class="item" href="offcut-series.html#${id}"`), id);
    assert.match(pages["offcut-series.html"], new RegExp(`<article class="piece" id="${id}">`), id);
  }
  assert.match(pages["timber.html"], /class="item" href="foldaway-office.html#desks"/);
  const home = pages["index.html"];
  for (const h of ["Timber furniture", "Stone furniture or objects", "Custom joinery", "Something else"]) assert.match(home, new RegExp(`<h3>${h}</h3>`));
  for (const [, href] of home.matchAll(/data-(?:ply|stone|other|brief)[^>]*href="([^"]+)"/g)) {
    const url = new URL(href.replace(/&amp;/g, "&"));
    assert.equal(url.origin + url.pathname, site.FORM_URL);
    assert.deepEqual([...url.searchParams.keys()].filter((k) => k.startsWith("entry.")), ["entry.839337160"]);
    const jobs = intake([], [["28/12/2026 11:00:00", "Jo Client", "jo@example.org", "Northcote", "", url.searchParams.get("entry.839337160")]]);
    assert.equal(jobs.length, 1, href);
  }
  assert.doesNotMatch(home, /id="foldaway"/, "the Foldaway Office has no section of its own on the homepage");
});

test("the homepage enquiry step files each category as one job, never as a workdesk, and keeps only Comments", () => {
  const cases = [
    ["timber", { timber_piece: "Low Sideboard", timber_size: "1.8 m", timber_top: "Stone top", timber_where: "Brunswick" }, /^Ply Collection enquiry/],
    ["stone", { stone_piece: "Cross Table", stone_stone: "Carrara", stone_qty: "1" }, /^Stone Collection enquiry/],
    ["stone", { stone_piece: "Offcut Series: bookends", stone_stone: "Arabescato" }, /^Offcut Series enquiry/],
    ["joinery", { joinery_type: "A study or workspace", joinery_material: "Timber", joinery_where: "Carlton" }, /^Commission enquiry: fitted joinery/],
    ["general", { general_where: "Geelong" }, /^General enquiry from the website/],
    ["joinery", { joinery_size: "home office desk, a test sample" }, /^Commission enquiry/],
  ];
  for (const [kind, answers, prefix] of cases) {
    const url = new URL(site.briefURL(kind, answers));
    assert.equal(url.origin + url.pathname, site.FORM_URL);
    assert.deepEqual([...url.searchParams.keys()].filter((k) => k.startsWith("entry.")), ["entry.839337160"]);
    const comments = url.searchParams.get("entry.839337160");
    assert.match(comments, prefix);
    assert.doesNotMatch(comments, /\b(test|dummy|sample|testing)\b/i);
    const jobs = intake([], [["28/12/2026 12:00:00", "Sam Client", "sam@example.org", "Carlton", "", comments]]);
    assert.equal(jobs.length, 1, comments);
    assert.notEqual(jobs[0][6], "Custom workdesk", comments);
  }
  assert.doesNotMatch(site.briefComments("timber", {}), /Configuration|Finish|Delivery/, "desk selections never reach other enquiries");
  assert.match(pages["index.html"], /data-brief-form hidden/, "without JavaScript the plain links stay");
});

test("concept images carry a discreet tag that one CSS setting turns off, and real photos say so", () => {
  for (const f of ["index.html", "timber.html", "stone.html", "stone-collection.html", "ply-collection.html", "offcut-series.html"]) {
    for (const [holder] of pages[f].matchAll(/<(?:span|figure) class="(?:item-image|panel-image|piece-image)[^"]*"[^>]*>\s*<img src="assets\/(?:ply|stone|offcut)\/[^>]*>[^<]*(?:<span[^>]*>[^<]*<\/span>)?/g))
      assert.match(holder, /<span class="tag prov">Concept visualisation<\/span>/, f + ": " + holder.slice(0, 90));
  }
  assert.match(pages["commissions.html"], /room-view\.webp[^>]*><span class="tag prov">Completed project<\/span>/);
  assert.match(read("design.css"), /--prov:block/);
  assert.match(read("design.css"), /\.prov\{display:var\(--prov\)/);
});

test("the desk enquiry shows the sent price when sent is chosen, from the approved price list", () => {
  const prices = JSON.parse(read("tools/prices.json")).models;
  const sent = JSON.parse(pages["foldaway-office.html"].match(/id="fs-prices-sent">([^<]*)</)[1]);
  for (const m of ["100", "120", "160"]) for (const f of ["ply", "white", "oak", "mdf"]) assert.equal(sent[m][f], prices[m][f].sent, m + f);
  const js = read("script.js");
  assert.match(js, /s\.delivery === 'sent' && SENT_DATA/);
  assert.match(js, /Nothing chosen yet: show the middle size/);
});

test("no page offers fitting in Sydney (NSW licence)", () => {
  for (const [f, html] of Object.entries(pages)) {
    const text = html.replace(/<title>[^<]*<\/title>|<meta property="og:title"[^>]*>/g, "");
    assert.doesNotMatch(text, /fit(ted)?[^.<]{0,40}Sydney/i, f);
  }
  assert.match(read("script.js"), /fitOnlyMelbourne/);
});


test("Sydney desk landing normalizes saved Melbourne fitting before pricing and enquiry", () => {
  const html = pages["foldaway-office.html"];
  const boot = (saved, search, hasSentPrices = true) => {
    const storage = new Map([["fs-enquiry", JSON.stringify(saved)]]);
    const fitted = { disabled: false }, unsure = { disabled: false };
    const elements = {
      city: { value: "" }, finish: { value: "" }, width: { value: "" }, height: { value: "" },
      delivery: { value: "", querySelector: (selector) => selector.includes("fitted") ? fitted : unsure },
    };
    const form = { elements, querySelector: (selector) => selector.includes("configuration") ? {} : null, addEventListener() {} };
    const caption = { textContent: "" }, link = { href: "", addEventListener() {} };
    const byId = {
      "configure-form": form, "plan-caption": caption, "wall-drawing": { innerHTML: "" },
      "fs-prices": { textContent: html.match(/id="fs-prices">([^<]*)</)[1] },
      "fs-prices-sent": { textContent: hasSentPrices ? html.match(/id="fs-prices-sent">([^<]*)</)[1] : "{}" },
    };
    const document = {
      body: { dataset: {} },
      getElementById: (key) => byId[key] || null,
      querySelector: () => null,
      querySelectorAll: (selector) => selector === "a[data-enquire]" ? [link] : [],
    };
    const localStorage = { getItem: (key) => storage.get(key) || null, setItem: (key, value) => storage.set(key, value) };
    vm.runInNewContext(read("script.js"), { document, location: { search }, localStorage, URLSearchParams });
    return {
      city: elements.city.value, delivery: elements.delivery.value, fittedDisabled: fitted.disabled,
      caption: caption.textContent, comments: new URL(link.href).searchParams.get("entry.839337160"),
      saved: JSON.parse(storage.get("fs-enquiry")),
    };
  };
  const previous = { city: "melbourne", configuration: "m120", finish: "oak", delivery: "fitted" };
  const sydney = boot(previous, "?city=sydney&model=m120&utm_source=facebook&utm_medium=paid&utm_campaign=foldaway-sydney");
  assert.equal(sydney.city, "sydney");
  assert.equal(sydney.delivery, "sent");
  assert.equal(sydney.saved.delivery, "sent");
  assert.equal(sydney.fittedDisabled, true);
  assert.match(sydney.caption, /\$4,307 sent ready to hang, before freight/);
  assert.match(sydney.comments, /City: Sydney/);
  assert.match(sydney.comments, /Delivery: Sent assembled, ready to hang/);
  assert.match(sydney.comments, /Found us via: facebook \/ paid · campaign foldaway-sydney/);
  assert.doesNotMatch(sydney.comments, /Fitted by Furnell Strinati/);
  const fresh = boot({}, "?city=sydney&model=m120");
  assert.equal(fresh.delivery, "sent");
  assert.match(fresh.caption, /\$3,807 sent ready to hang/);
  const melbourne = boot(previous, "?city=melbourne&model=m120");
  assert.equal(melbourne.delivery, "fitted");
  assert.equal(melbourne.fittedDisabled, false);
  assert.match(melbourne.caption, /\$4,722 fitted/);
  assert.match(melbourne.comments, /Delivery: Fitted by Furnell Strinati/);
  const missingSentPrice = boot(previous, "?city=sydney&model=m120", false);
  assert.doesNotMatch(missingSentPrice.caption, /fitted|\$4,722/);
});
