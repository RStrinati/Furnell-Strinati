import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import worker from "../worker/index.mjs";
import { origin, owner, founder, google, endpoint } from "../worker/auth.mjs";
test("Google routes Sheets reads and writes separately from Calendar and Drive", () => {
  for (const operation of ["batchGet?ranges=Jobs!A1", "batchUpdate"]) {
    const path = "v4/spreadsheets/example/values:" + operation;
    assert.equal(
      endpoint("sheets/" + path)[1],
      "https://sheets.googleapis.com/" + path,
    );
  }
  for (const path of [
    "calendar/v3/calendars/example/events",
    "drive/v3/files?q=sample",
    "upload/drive/v3/files?uploadType=multipart",
  ])
    assert.equal(endpoint(path)[1], "https://www.googleapis.com/" + path);
  assert.throws(() => endpoint("https://example.org/"));
});
import {
  intake,
  initial,
  study,
  estimate,
  slot,
  local,
  validate,
  csv as csvRows,
  migrate,
} from "../worker/model.mjs";
const media = Object.fromEntries(
  [
    "D17", "D18", "D19", "D20", "D22", "D23", "D28", "D29", "D30",
    "E17", "E20", "E22", "E23", "E28", "E29", "E30",
    "F19", "F20", "F22", "F23", "F25", "F28", "F29", "F30",
  ].map((k) => [k, 1]),
);
media.base = 1;
import { appointments, calendar } from "../worker/calendar.mjs";
import { operations } from "../worker/operations.mjs";
const brief = {
  product: "FS02",
  width: 2200,
  height: 1200,
  depth: 350,
  desktop: 750,
  drawers: 3,
  shelves: 3,
  trays: 3,
  material: "Birch plywood",
  finish: "To confirm",
  storage: "Side storage and paper trays",
  hardware: "Folding mechanism, drawer runners and integrated LED lighting",
  budget: "",
  install: "Wall mounted. Verify support and site conditions.",
  notes:
    "Simulated test only. Shelf and divider counts assumed. No release for manufacture.",
  led: true,
  verified: false,
};
const rates = {
  boards: 705,
  cut: 280,
  kit: 350,
  runner: 75,
  design: 4,
  shop: 13,
  install: 6,
  margin: 0.3,
  risk: 0.1,
  overhead: 150,
  gst: 0,
  approved: 0,
  identity: 0,
  E18: 65,
  E19: 60,
  E24: 60,
  F21: 32,
  D21: 0.25,
  E21: 60,
};
const stock = [
  ["Code", "Product", "Unit", "CostAUD", "Status"],
  ...[
    ["RUNNER", "RUNNER", "pair", 75, "SAMPLE", "Hafele", "H-421", "", 0, 0, 0],
    ["PINE4219", "Pine DAR 42 x 19", "length", 12.6, "SAMPLE", "Timber Yard", "P4219-54", "", 19, 5400, 42],
    ["PINE7019", "Pine DAR 70 x 19", "m", 4, "SAMPLE", "Timber Yard", "P7019-36", "", 19, 3600, 70],
    ["CUT", "CUT", "job", 180, "SAMPLE", "", "", "", 0, 0, 0],
    ["DELIVERY", "DELIVERY", "job", 100, "SAMPLE", "", "", "", 0, 0, 0],
    ["PLY18", "PLY18", "sheet", 150, "SAMPLE", "", "", "", 18, 2400, 1200],
    ["PLY12", "PLY12", "sheet", 100, "SAMPLE", "", "", "", 12, 2400, 1200],
    ["PLY06", "PLY06", "sheet", 55, "SAMPLE", "", "", "", 6, 2400, 1200],
    ["FOLD", "FOLD", "job", 180, "SAMPLE", "", "", "", 0, 0, 0],
    ["LIGHT", "LIGHT", "job", 90, "SAMPLE", "", "", "", 0, 0, 0],
    ["FINISH", "FINISH", "job", 80, "SAMPLE", "", "", "", 0, 0, 0],
    ["DESIGN", "DESIGN", "hour", 65, "SAMPLE", "", "", "", 0, 0, 0],
    ["SHOP", "SHOP", "hour", 60, "SAMPLE", "", "", "", 0, 0, 0],
    ["INSTALL", "INSTALL", "hour", 60, "SAMPLE", "", "", "", 0, 0, 0],
    ["OVERHEAD", "OVERHEAD", "job", 150, "SAMPLE", "", "", "", 0, 0, 0],
  ],
];
const id = "K-0001",
  event = "abcde12345";
const mockEvent = {
  id: event,
  status: "confirmed",
  summary: "F/S consultation | " + id + " | Rico",
  etag: "v1",
  start: { dateTime: "2026-12-07T10:00:00+11:00" },
  end: { dateTime: "2026-12-07T10:20:00+11:00" },
};
const hdr = (s) => s.split("|");
// Durable Object storage stand-in: key-value calls plus a real SQLite
// database behind the same sql.exec(query, ...bindings) interface.
import { DatabaseSync } from "node:sqlite";
function storage() {
  const db = new DatabaseSync(":memory:"),
    store = new Map();
  store.put = store.set.bind(store);
  store.sql = {
    exec(q, ...b) {
      const s = db.prepare(q);
      if (s.columns().length) return s.all(...b);
      s.run(...b);
      return [];
    },
  };
  return store;
}
function fixture() {
  const sheets = {
    Jobs: [
      hdr("Job ID|Received|Client|Email|Phone|Suburb / address|Service|Stage"),
      [id, "", "Demo", "", "", "", "", "Consultation"],
    ],
    Consultations: [
      hdr("Job ID|Founder|Melbourne date|Local start|Action|Calendar event"),
      [
        id,
        "Rico",
        "",
        "",
        "Booked",
        "https://www.google.com/calendar/event?eid=" + btoa(event + " example"),
        "test event ID: " + event,
      ],
    ],
    Schedule: [
      hdr("Job ID|Activity|Assigned to|Start|End|Status"),
      [id, "Consultation", "Rico", "", "", "Confirmed", "", "", "", event],
    ],
    Quotes: [
      hdr(
        "Quote reference|Revision|Job ID|Client|Issued at|Status|Before GST|GST|Total AUD|Estimated job cost|Labour hours|Estimate copy|Client PDF|Frozen snapshot",
      ),
    ],
    "Studio Projects": [hdr("Job ID|Version|Brief|Design|Updated")],
    "Form Responses 1": [
      hdr("Timestamp|Name|Email|Address|Phone number|Comments"),
    ],
    "Studio Rates": [["FS_RATE", "VALUE"], ...Object.entries(rates)],
    Prices: stock,
  };
  const api = async (path, method, body) => {
    if (path.endsWith("/" + event)) {
      assert.equal(method, undefined);
      return mockEvent;
    }
    if (path.includes("batchGet"))
      return {
        valueRanges: new URL("https://example.org/" + path).searchParams
          .getAll("ranges")
          .map((r) => ({
            values: structuredClone(sheets[r.split("!")[0].replaceAll("'", "")]),
          })),
      };
    assert.ok(path.includes("values:batchUpdate"));
    assert.equal(body.valueInputOption, "RAW");
    for (const { range, values } of body.data) {
      const [, name, col, n] = range
        .replaceAll("'", "")
        .match(/^(.+)!([A-Z])(\d+)$/);
      const row = (sheets[name][n - 1] ??= []);
      values[0].forEach((v, i) => (row[i + col.charCodeAt(0) - 65] = v));
    }
  };
  const store = storage();
  return {
    sheets,
    store,
    api,
    go: (op, data = {}) =>
      operations(
        api,
        store,
        { GST_REGISTERED: "false" },
        "/" + op,
        data,
        owner,
      ),
  };
}
test("K-0001 round trip, no duplicate consultation, frozen draft, stale edits blocked", async () => {
  const { sheets, go } = fixture();
  const first = await go("project/" + id);
  assert.equal(first.events[0].start, "2026-12-07T10:00");
  await assert.rejects(go("book/" + id, { confirm: true }), /existing/);
  await go("brief/" + id, { brief, version: 0 });
  const x = await go("project/" + id);
  assert.deepEqual(x.brief, brief);
  assert.equal(x.quick.target, 5170);
  assert.equal(x.quick.range, "AUD 4,650 - 5,700");
  await assert.rejects(go("brief/" + id, { brief, version: 0 }), /changed/);
  await go("design/" + id, { version: 1, model: x.initial });
  const y = await go("project/" + id);
  assert.equal(y.design.panels, 43);
  assert.equal(y.design.sheets.length, 6);
  assert.equal(Math.round(y.design.cost.price), 5170);
  assert.equal(y.design.cost.sample, true);
  await go("design/" + id, { version: 2, model: x.initial });
  for (let i = 0; i < 2; i++) await go("draft/" + id, { version: 2 });
  for (const k of [
    "Jobs",
    "Consultations",
    "Schedule",
    "Studio Projects",
    "Quotes",
  ])
    assert.equal(sheets[k].length, 2, k);
  const ref = id + "-R1";
  const pdf = await (await go("pdf/" + id + "/" + ref)).text();
  assert.match(pdf, /DRAFT/);
  assert.match(pdf, /5170.00/);
  assert.doesNotMatch(pdf, /3619|source timestamp/);
  await assert.rejects(
    go("issue/" + id + "/" + ref, { version: 2, confirm: ref }),
    /blocked/,
  );
  const frozen = sheets.Quotes[1][13];
  await go("design/" + id, { version: 2, model: { ...x.initial, shop: 17 } });
  await go("draft/" + id, { version: 3 });
  assert.equal(sheets.Quotes[2][0], id + "-R2");
  assert.equal(sheets.Quotes[1][13], frozen);
});
test("deduplicates by timestamp/contact, preserves literal text, skips tests", () => {
  const row = ["01/01/2027 11:00", "Demo", "demo@example.org", "", "", "=1+1"];
  const a = intake([], [row, row, [...row.slice(0, 5), "test"]]);
  assert.equal(a.length, 1);
  assert.equal(intake(a, [row]).length, 0);
  assert.equal(
    intake(
      [
        [
          id,
          "",
          "",
          "demo@example.org",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "TEST; source timestamp " + row[0],
        ],
      ],
      [row],
    ).length,
    0,
  );
});
test("Melbourne winter, summer and daylight saving ambiguity", () => {
  for (const date of ["2030-01-02T10:00", "2030-07-02T10:00"])
    assert.equal(local(new Date(slot(date)[0])), date);
  assert.throws(() => slot("2030-04-07T02:30"));
  assert.throws(() => validate({ ...brief, width: -1 }));
  assert.throws(
    () =>
      study(
        brief,
        { ...initial(brief), left: 400, centre: 1200, centreH: 1200, drop: 0 },
        stock,
      ),
    /exceeds/,
  );
});
test("anonymous, tampered, wrong audience, issuer, identity and expired JWT are denied", async (t) => {
  const pair = await crypto.subtle.generateKey(
    {
      name: "RSASSA-PKCS1-v1_5",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256",
    },
    true,
    ["sign", "verify"],
  );
  const jwk = await crypto.subtle.exportKey("jwk", pair.publicKey);
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ keys: [{ ...jwk, kid: "sample" }] }),
  );
  const env = { ACCESS_AUD: "studio" };
  const base = {
    iss: "https://muddy-glade-0d08.cloudflareaccess.com",
    aud: ["studio"],
    type: "app",
    sub: "123",
    email: owner,
    exp: Date.now() / 1000 + 300,
  };
  const enc = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  async function req(overrides = {}, tamper = false) {
    const message =
      enc({ alg: "RS256", kid: "sample" }) +
      "." +
      enc({ ...base, ...overrides });
    const signature = Buffer.from(
      await crypto.subtle.sign(
        "RSASSA-PKCS1-v1_5",
        pair.privateKey,
        Buffer.from(message),
      ),
    ).toString("base64url");
    return new Request(origin + "/api/jobs", {
      headers: {
        "Cf-Access-Jwt-Assertion": message + "." + (tamper ? "abc" : signature),
      },
    });
  }
  assert.equal(await founder(await req(), env), owner);
  const signed = (await req()).headers.get("Cf-Access-Jwt-Assertion");
  const cookieRequest = new Request(origin + "/", {
    headers: { Cookie: "CF_Authorization=" + signed },
  });
  assert.equal(await founder(cookieRequest, env), owner);
  assert.equal(
    await founder(
      new Request(origin + "/", {
        headers: { Cookie: "CF_Authorization=" + signed + "bad" },
      }),
      env,
    ),
    undefined,
  );
  const page = await worker.fetch(cookieRequest, {
    ...env,
    ASSETS: { fetch: (url) => new Response(url) },
  });
  assert.equal(await page.text(), origin + "/home.html");
  for (const r of [
    new Request(origin + "/api/jobs"),
    await req({}, true),
    await req({ aud: ["other"] }),
    await req({ iss: "other" }),
    await req({ email: "nobody@example.org" }),
    await req({ exp: 0 }),
  ]) {
    const response = await worker.fetch(r, env);
    assert.equal(response.status, 403);
    assert.equal(response.headers.get("cache-control"), "private, no-store");
  }
});
test("OAuth uses one-time founder-bound state, PKCE, encrypted refresh and token renewal", async (t) => {
  const store = new Map(),
    e = { GOOGLE_CLIENT_ID: "fake", GOOGLE_CLIENT_SECRET: "fake" };
  store.put = store.set.bind(store);
  const start = await google(
    store,
    e,
    new Request(origin + "/auth/google"),
    owner,
  );
  const q = new URL(start.headers.get("location")).searchParams;
  assert.equal(q.get("code_challenge_method"), "S256");
  const url =
    origin + "/auth/google/callback?code=mock&state=" + q.get("state");
  await assert.rejects(google(store, e, new Request(url), owner), /invalid/);
  const req = new Request(url, {
    headers: { cookie: start.headers.get("set-cookie").split(";")[0] },
  });
  t.mock.method(globalThis, "fetch", async (url, args) =>
    Response.json(
      url.includes("userinfo")
        ? { email: owner, email_verified: true }
        : args.body.has("code")
          ? { refresh_token: "test-secret", access_token: "short" }
          : { access_token: "fresh" },
    ),
  );
  assert.equal((await google(store, e, req, owner)).status, 303);
  assert.ok(store.get("refresh").data instanceof ArrayBuffer);
  await assert.rejects(google(store, e, req, owner), /invalid/);
  assert.equal(
    typeof (await google(store, e, new Request(origin + "/api/jobs"), owner)),
    "function",
  );
});
test("private engine builds parse and avoid local persistence", () => {
  for (const name of ["cabinet"]) {
    const html = readFileSync("dist/" + name + ".html", "utf8");
    assert.doesNotMatch(html, /localStorage|sessionStorage/);
    assert.match(html, /window.studioLoad/);
    for (const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g))
      new Function(m[1]);
  }
});
test("legacy Studio entry points lead to Access without forwarding query data", () => {
  for (const page of ["index", "quote", "foldaway"]) {
    const html = readFileSync("studio/" + page + ".html", "utf8");
    assert.ok(html.includes('content="0;url=' + origin + '/"'));
    assert.doesNotMatch(html, /<script|localStorage|<form/i);
  }
  assert.match(readFileSync("index.html", "utf8"), /forms\.gle/);
});

test("Studio carries the same panel schedule into both preview positions and RFQ exports", async () => {
  await import("../dist/geometry.js");
  const { build, cutCSV, price, cost, fsParse } =
    await import("../dist/calculator.js");
  const p = initial(brief),
    layout = build(p),
    g = FSGeometry.model(p, layout.parts);
  assert.equal(g.components.length, 43);
  assert.deepEqual(
    g.components.map((c) => c.id).sort(),
    layout.parts.map((c) => c.id).sort(),
  );
  assert.notEqual(FSGeometry.svg(g, false), FSGeometry.svg(g, true));
  assert.equal(cutCSV(layout, id).trim().split("\n").length, 44);
  assert.match(FSGeometry.dxf(g), /DO NOT CUT/);
  const alt = { ...p, left: 450, centre: 1150 };
  assert.equal(FSGeometry.model(alt, build(alt).parts).parameters.centre, 1150);
  const q = estimate(brief, rates, stock);
  assert.equal(q.target, 5170);
  assert.ok(estimate({ ...brief, led: false }, rates, stock).target < q.target);
  assert.ok(
    price({ ...estimate({ ...brief, product: "FS01", width: 1800, drawers: 1 }, { ...rates, ...media }).p, extra: 100 }, { ...rates, ...media }).target > 0,
  );
  // Wall-mounted: open worktop surface sits at the brief's desktop height.
  assert.equal(g.mount, 714);
  const flap = g.components.find((c) => c.name === "Worktop flap");
  assert.equal(flap.origin[2] + flap.size[2], 750);
  // Centre box sized to the flap; side bays share its top and hang below,
  // so drawers sit under the worktop as on the built desk.
  const top = (n) => Math.max(...g.components.filter((c) => c.name.startsWith(n)).map((c) => c.origin[2] + c.size[2]));
  assert.equal(top("Centre"), top("Left"));
  assert.equal(g.sides, 234);
  const drawerTop = Math.max(...g.components.filter((c) => c.name === "Drawer face").map((c) => c.origin[2] + c.size[2]));
  assert.ok(drawerTop < 750);
  // Closed, the flap covers the centre opening up to the header shelf.
  const header = g.components.find((c) => c.name === "Monitor header shelf");
  const closed = FSGeometry.pose(flap, true);
  assert.ok(header.origin[2] - (closed.origin[2] + closed.size[2]) < 60);
  assert.throws(() => build({ ...p, drop: 700 }), /floor/);
  // Draw order: wherever one part lies wholly in front of another along every
  // axis that separates them, it is drawn later. Open and closed poses.
  for (const closedPose of [false, true]) {
    const boxes = g.components.map((c0) => {
      const c = FSGeometry.pose(c0, closedPose);
      return { id: c.id, min: c.origin, max: c.origin.map((v, i) => v + c.size[i]) };
    });
    const drawn = FSGeometry.order(boxes, () => true).map((b) => b.id);
    for (const a of boxes)
      for (const b of boxes) {
        if (a === b) continue;
        const front = [0, 1, 2].some((k) => a.min[k] >= b.max[k]),
          behind = [0, 1, 2].some((k) => b.min[k] >= a.max[k]);
        if (front && !behind)
          assert.ok(drawn.indexOf(a.id) > drawn.indexOf(b.id), a.id + " over " + b.id);
      }
  }
  const nested = FSGeometry.nest(layout, p, false);
  assert.match(nested, /CUT_OUTSIDE_18MM/);
  assert.match(nested, /RFQ ONLY/);
  assert.doesNotMatch(FSGeometry.nest(layout, p, true), /RFQ ONLY/);
  const steps = FSGeometry.guide(g);
  assert.deepEqual(
    steps.flatMap((s) => s.parts).filter((v, i, a) => a.indexOf(v) === i).sort(),
    g.components.map((c) => c.id).sort(),
  );
  assert.ok(cost({ ...p, extra: 100 }, layout, fsParse(csvRows(stock)), "stock").price > cost(p, layout, fsParse(csvRows(stock)), "stock").price);
  for (const file of [
    "home.html",
    "flow.js",
    "app.js",
    "geometry.js",
    "calculator.js",
  ]) {
    const source = readFileSync("dist/" + file, "utf8");
    assert.doesNotMatch(
      source,
      /localStorage|sessionStorage|Paste one Operations|Open study JSON/,
    );
  }
});

test("saved designs with the old sheet keys still load and price", () => {
  const p = initial(brief, rates),
    old = { ...p, length: p.sheetL, width: p.sheetW };
  delete old.sheetL;
  delete old.sheetW;
  delete old.desktop;
  assert.deepEqual(migrate(old, brief), p);
  assert.equal(Math.round(study(brief, old, stock).cost.price), 5170);
  assert.throws(() => validate({ ...brief, desktop: 900 }), /650–800/);
  assert.throws(() => validate({ ...brief, drawers: 7 }), /drawers: 0–6/);
});

test("F/S 02 delivery: accept, deposit, release, fabrication, final invoice, close", async () => {
  const { sheets, go } = fixture();
  const R1 = id + "-R1";
  await go("brief/" + id, { brief: { ...brief, verified: true }, version: 0 });
  const x = await go("project/" + id);
  assert.equal(x.flow.next.key, "accept");
  assert.match(x.flow.next.blocked, /draft/);
  await go("design/" + id, { version: 1, model: x.initial });
  await go("draft/" + id, { version: 2 });
  let y = await go("project/" + id);
  assert.equal(y.flow.next.ref, R1);
  assert.equal(y.flow.next.blocked, "");
  const pre = await (await go("cnc/" + id + "/" + R1)).text();
  assert.match(pre, /RFQ ONLY/);
  await assert.rejects(
    go("progress/" + id, { version: 2, step: "release", confirm: true }),
    /not next/,
  );
  await assert.rejects(
    go("progress/" + id, { version: 2, step: "accept", confirm: true }),
    /Confirm/,
  );
  await go("progress/" + id, { version: 2, step: "accept", confirm: R1, note: "Signed copy received" });
  assert.equal(sheets["Studio Projects"][0][5], "Workflow");
  await assert.rejects(go("design/" + id, { version: 3, model: x.initial }), /locked/);
  await assert.rejects(go("draft/" + id, { version: 3 }), /locked/);
  y = await go("project/" + id);
  const [deposit] = y.flow.invoices;
  assert.equal(deposit.no, id + "-I1");
  assert.equal(deposit.amount, 517); // 10% default deposit
  assert.equal(y.flow.next.key, "measure");
  assert.equal(y.flow.next.blocked, "");
  await go("progress/" + id, { version: 3, step: "measure", confirm: true, note: "2195 wide on site" });
  y = await go("project/" + id);
  assert.equal(y.flow.next.key, "release");
  assert.match(y.flow.next.blocked, /deposit/);
  const pdf = await (await go("invoice/" + id + "/" + deposit.no)).text();
  assert.match(pdf, /TEST INVOICE/);
  assert.match(pdf, /AUD 517.00/);
  await go("paid/" + id + "/" + deposit.no, { version: 4, confirm: deposit.no });
  let v = 5;
  for (const step of ["release", "ordered", "collected", "assembled", "installed"])
    await go("progress/" + id, { version: v++, step, confirm: true });
  y = await go("project/" + id);
  assert.equal(y.flow.invoices.length, 2);
  assert.equal(y.flow.invoices[1].kind, "Balance");
  assert.equal(y.flow.invoices[0].total + y.flow.invoices[1].total, 5170);
  assert.match(y.flow.next.blocked, /payment/);
  const cnc = await (await go("cnc/" + id + "/" + R1)).text();
  assert.doesNotMatch(cnc, /RFQ ONLY/);
  assert.match(cnc, /CUT_OUTSIDE_12MM/);
  const guide = await (await go("guide/" + id + "/" + R1)).text();
  assert.match(guide, /Released for manufacture/);
  assert.match(guide, /Centre box: underside 714 mm, top 1434 mm/);
  assert.match(guide, /Left and right boxes: underside 234 mm, top 1434 mm/);
  const parts = await (await go("parts/" + id + "/" + R1)).text();
  assert.match(parts, /^RELEASED FOR MANUFACTURE/);
  assert.equal(parts.trim().split("\n").length, 44);
  const balance = y.flow.invoices[1].no;
  await go("paid/" + id + "/" + balance, { version: v++, confirm: balance });
  await go("progress/" + id, { version: v++, step: "complete", confirm: true });
  y = await go("project/" + id);
  assert.equal(y.flow.next, null);
  assert.equal(y.flow.stage, "Closed");
  assert.ok(y.flow.steps.every((s) => s.done));
  // Test projects never move the live Jobs register.
  assert.equal(sheets.Jobs[1][7], "Consultation");
});

test("call sheet saves brief and design together, with fine-tune, until accepted", async () => {
  const { go } = fixture();
  const b = { ...brief, verified: true };
  const blank = await go("project/" + id);
  assert.ok(blank.rates && blank.csv, "call sheet can price before a brief exists");
  await go("configure/" + id, { version: 0, brief: b, tune: {} });
  let y = await go("project/" + id);
  assert.deepEqual(y.brief, b);
  assert.deepEqual(y.design.p, { ...y.initial, led: b.led });
  assert.equal(Math.round(y.design.cost.price * 100) / 100, y.quick.target);
  await go("configure/" + id, { version: y.version, brief: b, tune: { left: 500, drop: 400 } });
  y = await go("project/" + id);
  assert.equal(y.design.p.left, 500);
  assert.equal(y.design.p.drop, 400);
  assert.equal(y.design.p.left + y.design.p.centre + y.design.p.right, b.width);
  const same = await go("configure/" + id, { version: y.version, brief: b, tune: { left: 500, drop: 400 } });
  assert.equal(same.version, y.version, "no change, no new version");
  await assert.rejects(
    go("configure/" + id, { version: y.version, brief: { ...b, product: "FS01" }, tune: {} }),
    /F\/S 02/,
  );
  await assert.rejects(
    go("configure/" + id, { version: y.version, brief: b, tune: { drop: 900 } }),
    /floor/,
  );
  await go("draft/" + id, { version: y.version });
  y = await go("project/" + id);
  await go("progress/" + id, { version: y.version, step: "accept", confirm: id + "-R1" });
  y = await go("project/" + id);
  await assert.rejects(
    go("configure/" + id, { version: y.version, brief: b, tune: {} }),
    /locked/,
  );
});

test("layouts: desk only and one side bay drop the missing bay from parts, price, 3D, guide and checks", async () => {
  const { build } = await import("../dist/engines.mjs");
  const { briefProblems } = await import("../dist/rules.js");
  const G = globalThis.FSGeometry;
  const full = study(brief, initial(brief, rates), stock);
  assert.equal(full.p.layout, "full", "briefs without a layout are the full desk");
  const cases = {
    desk: { width: 1200, drawers: 0, shelves: 0, trays: 0 },
    left: { width: 1800, drawers: 0, trays: 0 },
    right: { width: 1800, shelves: 0 },
  };
  const names = (m) => new Set(m.parts.map((v) => v.name));
  for (const [layout, change] of Object.entries(cases)) {
    const b = { ...brief, ...change, layout };
    assert.deepEqual(briefProblems(b), [], layout);
    const p = initial(b, rates);
    assert.equal(p.left + p.centre + p.right, b.width);
    assert.equal(p.left > 0, layout === "left");
    assert.equal(p.right > 0, layout === "right");
    const s = study(b, p, stock),
      m = build(p),
      has = names(m);
    assert.equal(has.has("Left side"), layout === "left");
    assert.equal(has.has("Right side"), layout === "right");
    assert.equal(has.has("Printer platform"), layout === "right");
    assert.ok(has.has("Worktop flap") && has.has("Monitor header shelf"));
    assert.ok(s.cost.price < full.cost.price, layout + " costs less than the full desk");
    assert.equal(estimate(b, rates, stock).target, Math.round(s.cost.price * 100) / 100);
    const g = G.model(p, m.parts);
    assert.equal(g.components.length, m.parts.length);
    assert.match(G.svg(g, false), /<svg/);
    const keys = G.handles(g, false).map((h) => h.key);
    assert.equal(keys.includes("left"), layout === "left");
    assert.equal(keys.includes("right"), layout === "right");
    assert.equal(keys.includes("drop"), layout !== "desk");
    const titles = G.guide(g).map((s) => s.title);
    assert.equal(titles.includes("Left box"), layout === "left");
    assert.equal(titles.includes("Printer bay fit-out"), layout === "right");
    // A missing bay must stay at 0 mm.
    const missing = p.left ? "right" : "left";
    assert.throws(
      () => study(b, { ...p, [missing]: 300, centre: p.centre - 300 }, stock),
      missing === "left" ? /Left bay/ : /Printer bay/,
    );
  }
  const desk = initial({ ...brief, ...cases.desk, layout: "desk" }, rates);
  assert.equal(desk.centre, 1200);
  assert.equal(desk.drop, 0);
  assert.match(G.guide(G.model(desk, build(desk).parts)).find((s) => s.title === "Mark the wall").detail.join(" "), /desk only/);
  // Brief rules: storage needs its bay; width limits follow the layout.
  const deskBrief = { ...brief, ...cases.desk, layout: "desk" };
  assert.match(briefProblems({ ...deskBrief, drawers: 2 })[0].message, /Drawers need the printer bay/);
  assert.match(briefProblems({ ...deskBrief, shelves: 1 })[0].message, /Shelves need the left bay/);
  assert.match(briefProblems({ ...deskBrief, width: 2500 })[0].message, /700–2300/);
  assert.match(briefProblems({ ...brief, width: 1200 })[0].message, /1600–2800/);
  assert.match(briefProblems({ ...brief, layout: "middle" })[0].message, /layout/);
  assert.throws(() => build({ ...desk, drawers: 1 }), /printer bay/);
  // Changing the layout needs the brief changed first.
  assert.throws(() => study(brief, { ...initial(brief, rates), layout: "desk" }, stock), /layout/);
  // Call sheet: a desk-only brief saves; a stale left-bay fine-tune is ignored.
  const { go } = fixture();
  await go("configure/" + id, { version: 0, brief: deskBrief, tune: { left: 500, leaf: 550 } });
  const y = await go("project/" + id);
  assert.equal(y.design.p.layout, "desk");
  assert.equal(y.design.p.left, 0);
  assert.equal(y.design.p.leaf, 550);
  assert.equal(y.design.panels, build(y.design.p).parts.length);
});

test("worktop shaping: corners, grommets and notch reach price, 3D, CNC files and guide", async () => {
  const { build, cost, fsParse, cutCSV, worktop } = await import("../dist/engines.mjs");
  const G = globalThis.FSGeometry;
  const plain = initial(brief, rates);
  assert.equal(plain.cornerR, 0);
  assert.equal(build(plain).parts.find((v) => v.name === "Worktop flap").shape, undefined);
  const p = { ...plain, cornerR: 50, grommets: 2 };
  const m = build(p),
    flap = m.parts.find((v) => v.name === "Worktop flap");
  assert.equal(flap.shape.features, 3);
  assert.equal(flap.shape.holes.length, 2);
  assert.deepEqual(flap.shape.holes[0].c, [Math.round(flap.a / 3), 70]);
  const base = study(brief, plain, stock).cost,
    shaped = study(brief, p, stock).cost;
  assert.equal(shaped.items.find((i) => i.code === "SHAPE").amount, 90);
  assert.ok(shaped.price > base.price);
  const priced = [...stock, ["SHAPE", "CNC worktop feature", "each", 20, "VERIFIED"]];
  assert.equal(cost(p, m, fsParse(csvRows(priced)), "stock").items.find((i) => i.code === "SHAPE").amount, 60);
  const g = G.model(p, m.parts);
  assert.ok(g.components.find((c) => c.name === "Worktop flap").shape);
  assert.match(G.svg(g, false), /#3a332b/);
  assert.match(G.svg(g, true), /#3a332b/);
  assert.match(G.plan(flap.shape), /Hinge edge/);
  const dxf = G.nest(m, p, true);
  assert.equal((dxf.match(/\r\nARC\r\n/g) || []).length, 2);
  assert.equal((dxf.match(/\r\nCIRCLE\r\n8\r\nCUT_INSIDE_18MM/g) || []).length, 2);
  assert.match(cutCSV(m, "K-0001-R1", true), /CNC profile: R50 front corners; 2 x 60 dia\. grommet holes/);
  const steps = G.guide(g).find((s) => s.title === "Worktop flap").detail.join(" ");
  assert.match(steps, /Fit 2 cable grommet caps/);
  // Notch on its own, then a clash with a centred grommet.
  const notched = build({ ...plain, notch: 300 }).parts.find((v) => v.name === "Worktop flap").shape;
  assert.equal(notched.segs.length, 8);
  assert.throws(() => build({ ...plain, notch: 300, grommets: 1 }), /overlaps the cable notch/);
  assert.throws(() => build({ ...plain, cornerR: 400 }), /corner radius/);
  assert.throws(() => build({ ...plain, notch: 40 }), /80–/);
  assert.equal(worktop(plain, 1000, 600).segs.length, 4);
  // Designs saved before shaping load as a plain flap.
  const old = { ...plain };
  for (const k of ["cornerR", "notch", "grommets", "grommetD"]) delete old[k];
  assert.equal(Math.round(study(brief, old, stock).cost.price), 5170);
});

test("records live in Studio's SQLite; Sheets is a mirror that catches up", async () => {
  const { sheets, store, go, api } = fixture();
  const K2 = "K-0002";
  sheets.Jobs.push([K2, "", "Real Client", "", "", "", "", "Consultation"]);
  // Existing rows from before the move are adopted on first open.
  const b = { ...brief, verified: true };
  sheets["Studio Projects"].push([K2, 3, JSON.stringify(b), "", "2026-01-01T00:00:00Z"]);
  let y = await go("project/" + K2);
  assert.equal(y.version, 3);
  assert.deepEqual(y.brief, b);
  assert.equal(y.synced, true);
  const sql = (q, ...v) => [...store.sql.exec(q, ...v)];
  assert.equal(sql("SELECT version FROM project WHERE id = ?", K2)[0].version, 3);
  // After that, hand edits to the mirror do not change the record.
  sheets["Studio Projects"][1][2] = JSON.stringify({ ...b, width: 1700 });
  y = await go("project/" + K2);
  assert.equal(y.brief.width, b.width);
  // A save writes SQLite first, then mirrors the row and the Jobs stage.
  await go("configure/" + K2, { version: 3, brief: b, tune: {} });
  assert.equal(sheets["Studio Projects"][1][1], 4);
  assert.ok(JSON.parse(sheets["Studio Projects"][1][3]).p);
  assert.equal(sheets.Jobs[2][7], "Quoting");
  // Google down: the save still lands, with a warning; the next request catches up.
  let down = true;
  const realWrite = api;
  const flaky = fixtureWith(sheets, store, async (path, method, body) => {
    if (down && path.includes("batchUpdate")) throw Error("Google unavailable");
    return realWrite(path, method, body);
  });
  const saved = await flaky("configure/" + K2, { version: 4, brief: b, tune: { left: 500 } });
  assert.equal(saved.version, 5);
  assert.match(saved.warning, /catch up/);
  assert.equal(sheets["Studio Projects"][1][1], 4);
  y = await flaky("project/" + K2);
  assert.equal(y.version, 5);
  assert.equal(y.design.p.left, 500);
  assert.equal(y.synced, false);
  down = false;
  y = await flaky("project/" + K2);
  assert.equal(y.synced, true);
  assert.equal(sheets["Studio Projects"][1][1], 5);
  // Quotes are records too; the mirror row keeps the old layout.
  await go("draft/" + K2, { version: 5 });
  const q = sheets.Quotes.find((r) => r[0] === K2 + "-R1");
  assert.equal(q[5], "Draft");
  assert.equal(JSON.parse(q[13]).ref, K2 + "-R1");
  assert.equal((await go("project/" + K2)).history[0].ref, K2 + "-R1");
  // Changed mirror headings: Studio keeps working, mirroring pauses.
  sheets.Quotes[0][0] = "Ref";
  y = await go("project/" + K2);
  assert.equal(y.history.length, 1);
  sheets.Quotes[0][0] = "Quote reference";
  // No 48 KB cell cap on records; the mirror shows a note instead.
  const K3 = "K-0003";
  sheets.Jobs.push([K3, "", "Media", "", "", "", "", "Consultation"]);
  sheets["Studio Rates"].push(...Object.entries(media));
  const unit = { ...brief, product: "FS01", width: 1800, drawers: 1, verified: true };
  await go("brief/" + K3, { version: 0, brief: unit });
  const big = { state: { cabinets: [] }, lines: ["x".repeat(52000)] };
  await go("design/" + K3, { version: 1, model: big });
  y = await go("project/" + K3);
  assert.equal(y.design.lines[0].length, 52000);
  assert.match(sheets["Studio Projects"].find((r) => r[0] === K3)[3], /Too large for Sheets/);
});
function fixtureWith(sheets, store, api) {
  return (op, data = {}) =>
    operations(api, store, { GST_REGISTERED: "false" }, "/" + op, data, owner);
}

test("3D drag handles sit on the model and turn movement into design values", async () => {
  const { build } = await import("../dist/engines.mjs");
  const G = globalThis.FSGeometry,
    p = initial(brief, rates),
    m = G.model(p, build(p).parts);
  const open = Object.fromEntries(G.handles(m, false).map((h) => [h.key, h]));
  assert.deepEqual(Object.keys(open).sort(), ["centreH", "drop", "leaf", "left", "right"]);
  assert.equal(G.handles(m, true).some((h) => h.key === "leaf"), false);
  // Each handle sits where its value is measured.
  assert.equal(open.left.at[0], p.left);
  assert.equal(open.right.at[0], p.left + p.centre);
  assert.equal(open.centreH.at[2], m.mount + p.centreH);
  assert.equal(open.drop.at[2], m.sides);
  assert.equal(open.leaf.at[1], 12 + p.depth + p.leaf);
  // Moving right widens the left bay and narrows the printer bay; moving
  // down lowers the side bays (more drop). Values snap to 10 mm.
  assert.equal(G.dragValue(open.left, 37), p.left + 40);
  assert.equal(G.dragValue(open.right, 50), p.right - 50);
  assert.equal(G.dragValue(open.drop, -100), p.drop + 100);
  assert.equal(G.dragValue(open.centreH, 3), p.centreH);
  // The viewer and three.js ship with the private assets.
  for (const f of ["view3d.js", "vendor/three.module.js", "vendor/three.core.js", "vendor/OrbitControls.js"])
    assert.ok(readFileSync("dist/" + f, "utf8").length > 1000, f);
  assert.match(readFileSync("dist/vendor/OrbitControls.js", "utf8"), /from '\.\/three\.module\.js'/);
});

test("cut list import reads OpenCutList-style and plain CSVs, and refuses non-mm", async () => {
  const { cutlist } = await import("../dist/engines.mjs");
  const ocl = cutlist('\uFEFFNumber;Name;Count;Cutting length;Length;Width;Thickness;Material name\r\nA;Carcass side;2;722 mm;720 mm;560 mm;18 mm;Birch\r\nB;Back;1;;1196,5 mm;716 mm;12 mm;Birch\r\n');
  assert.deepEqual(ocl.rows[0], { name: "Carcass side", qty: 2, a: 720, d: 560, t: 18, material: "Birch" });
  assert.equal(ocl.rows[1].a, 1196.5);
  assert.equal(ocl.columns.a, "Length");
  const plain = cutlist("Part,Qty,Length,Width,Thickness\nShelf,4,800,300,18\n");
  assert.equal(plain.rows[0].qty, 4);
  assert.throws(() => cutlist("Part,Qty,Length,Width,Thickness\nShelf,1,31.5 in,12 in,0.75 in\n"), /millimetres/);
  assert.throws(() => cutlist("Part,Length,Width\nShelf,800,300\n"), /Thickness/);
  assert.throws(() => cutlist("Hello\nworld\n"), /heading row/);
});

test("custom imported design: cut list + DXF through quote, release and workshop pack", async () => {
  const { sheets, go } = fixture();
  const K = "K-0004";
  sheets.Jobs.push([K, "", "Joinery Client", "", "", "", "", "Consultation"]);
  const b = { ...brief, product: "CUSTOM", width: 2400, height: 900, depth: 600, desktop: 0, drawers: 0, shelves: 0, trays: 0, led: false, verified: true };
  await go("brief/" + K, { version: 0, brief: b });
  let y = await go("project/" + K);
  assert.equal(y.quick.pending, true);
  await assert.rejects(go("draft/" + K, { version: 1 }), /design first/);
  const { cutlist, importDefaults } = await import("../dist/engines.mjs");
  const { rows } = cutlist("Name;Count;Length;Width;Thickness\nSide;4;860;560;18\nTop;2;1180;560;18\nBack;2;1180;860;12\n");
  const p = { ...importDefaults(y.rates), items: [{ code: "RUNNER", qty: 2 }] };
  const dxf = "0\nSECTION\n2\nENTITIES\n0\nLINE\n8\nCUT\n10\n0\n20\n0\n11\n100\n21\n0\n0\nENDSEC\n0\nEOF\n";
  await go("design/" + K, { version: 1, model: { kind: "import", source: "kitchen.csv", rows, p, dxf: null, dxfText: dxf, dxfName: "kitchen/../v2.dxf" } });
  y = await go("project/" + K);
  assert.equal(y.design.kind, "estimate", "a plain import is saved as an estimate");
  assert.equal(y.design.panels, 8);
  assert.match(y.design.dxf.hash, /^[0-9a-f]{64}$/);
  assert.equal(y.design.dxf.name, "kitchen_.._v2.dxf");
  assert.equal(y.design.dxfText, undefined, "the DXF is stored once, not in the design");
  assert.ok(y.design.cost.items.some((i) => i.code === "RUNNER" && i.qty === 2));
  assert.ok(y.design.cost.items.some((i) => i.code === "PLY12"));
  assert.equal(y.quick.target, Math.round(y.design.cost.price * 100) / 100);
  // Re-saving with the stored reference keeps the same file.
  await go("design/" + K, { version: 2, model: { kind: "import", source: "kitchen.csv", rows, p: { ...p, extra: 50 }, dxf: y.design.dxf } });
  y = await go("project/" + K);
  assert.deepEqual(
    y.design.sections.find((s) => s.name === "Hardware & extras").lines.at(-1),
    { type: "allowance", name: "Other costs", cost: 50, markup: 0 },
  );
  await assert.rejects(
    go("design/" + K, { version: 3, model: { kind: "import", source: "x.csv", rows, p, dxf: { ...y.design.dxf, hash: "0".repeat(64) } } }),
    /DXF missing/,
  );
  await go("draft/" + K, { version: 3 });
  const R1 = K + "-R1";
  const pdf = await (await go("pdf/" + K + "/" + R1)).text();
  assert.match(pdf, /Custom joinery/);
  const rfq = await (await go("cnc/" + K + "/" + R1)).text();
  assert.match(rfq, /RFQ ONLY - DO NOT CUT/);
  assert.match(rfq, /LINE\n8\nCUT/);
  const guide = await (await go("guide/" + K + "/" + R1)).text();
  assert.match(guide, /Custom joinery · Assembly/);
  assert.match(guide, /kitchen\.csv/);
  assert.match(guide, /RUNNER/);
  // Not a test job: accept needs an issued quote, so record the steps directly
  // on the flow with test rules by checking release is allowed for CUSTOM.
  const { nextStep } = await import("../worker/flow.mjs");
  const blocked = nextStep({ steps: { accept: { at: "x" }, measure: { at: "x" } }, invoices: [{ kind: "Deposit", paid: { at: "x" } }], accepted: { ref: R1 } }, { test: false, brief: b, design: y.design, history: [{ ref: R1, status: "Issued" }], snapshot: () => null, equal: () => true });
  assert.doesNotMatch(String(blocked?.blocked || ""), /F\/S 02/);
  const parts = await (await go("parts/" + K + "/" + R1)).text();
  assert.equal(parts.trim().split("\n").length, 9);
  assert.match(parts, /^RFQ ONLY/);
});

test("custom estimate: sections, allowances and options price, quote and pack without a cut list", async () => {
  const { sheets, go } = fixture();
  const K = "K-0006";
  sheets.Jobs.push([K, "", "Batten Wall", "", "", "", "", "Consultation"]);
  const b = { ...brief, product: "CUSTOM", width: 3200, height: 2400, depth: 100, desktop: 0, drawers: 0, shelves: 0, trays: 0, led: false, verified: true };
  await go("brief/" + K, { version: 0, brief: b });
  let y = await go("project/" + K);
  const { estimateDefaults, estimateCost, fsParse } = await import("../dist/engines.mjs");
  const e = estimateDefaults(y.rates);
  e.sections.push({
    name: "Battened wall",
    lines: [
      { type: "item", code: "RUNNER", qty: 4 },
      { type: "allowance", name: "Electrician", cost: 400, markup: 10 },
      { type: "allowance", name: "LED strip", cost: 200, markup: 0, optional: true },
    ],
  });
  await go("design/" + K, { version: 1, model: e });
  y = await go("project/" + K);
  const c = y.design.cost;
  assert.equal(y.design.kind, "estimate");
  assert.equal(y.design.panels, 0);
  assert.ok(c.items.some((i) => i.code === "ALLOW" && i.name === "Electrician" && i.amount === 440));
  assert.ok(!c.items.some((i) => i.name === "LED strip"), "options stay out of the total");
  const k = (1 + y.design.p.risk / 100) / (1 - y.design.p.margin / 100);
  assert.equal(c.options[0].price, Math.round(200 * k * 100) / 100);
  assert.equal(Math.round(c.sections.reduce((s, x) => s + x.price, 0) * 100), Math.round(c.price * 100), "sections add up to the price");
  assert.equal(y.quick.target, Math.round(c.price * 100) / 100);
  assert.equal(c.hours, e.sections[0].lines[0].qty + e.sections[0].lines[1].qty + e.sections[1].lines[0].qty);
  // Same engine, same answer in the browser.
  assert.equal(estimateCost(e, null, fsParse(csvRows(stock))).price, c.price);
  await assert.rejects(go("design/" + K, { version: 2, model: { ...e, sections: [{ name: "Empty", lines: [] }] } }), /at least one line/);
  await assert.rejects(go("design/" + K, { version: 2, model: { ...e, sections: [...e.sections, { name: "Design & workshop", lines: [] }] } }), /different name/);
  await assert.rejects(go("design/" + K, { version: 2, model: { ...e, sections: [{ name: "X", lines: [{ type: "item", code: "NOPE", qty: 1 }] }] } }), /NOPE/);
  await go("draft/" + K, { version: 2 });
  const R1 = K + "-R1",
    pdf = await (await go("pdf/" + K + "/" + R1)).text();
  assert.match(pdf, /\(Battened wall\) Tj/);
  assert.match(pdf, /Options, not included/);
  assert.match(pdf, /\+ LED strip/);
  const guide = await (await go("guide/" + K + "/" + R1)).text();
  assert.match(guide, /Scope by section/);
  assert.match(guide, /Electrician/);
  assert.match(guide, /no cut list/);
  await assert.rejects(go("cnc/" + K + "/" + R1), /no CNC parts/);
  // Release must notice a changed section, not just changed settings.
  const { nextStep } = await import("../worker/flow.mjs");
  const snap = JSON.parse(sheets.Quotes.find((r) => r[0] === R1)[13]);
  const changed = { ...y.design, sections: [...y.design.sections, { name: "More", lines: [{ type: "item", code: "RUNNER", qty: 1 }] }] };
  const n = nextStep({ steps: { accept: { at: "x" }, measure: { at: "x" } }, invoices: [], accepted: { ref: R1 } }, { test: true, brief: b, design: changed, history: [], snapshot: () => snap, equal: (a, b) => JSON.stringify(a) === JSON.stringify(b) });
  assert.match(n.blocked, /no longer matches/);
});

test("variations after acceptance: priced, approved into the balance, or invoiced after it", async () => {
  const { go } = fixture();
  const b = { ...brief, verified: true };
  await go("configure/" + id, { version: 0, brief: b, tune: {} });
  let y = await go("project/" + id);
  await assert.rejects(go("vary/" + id, { version: y.version, title: "Early", lines: [{ type: "allowance", name: "X", cost: 10 }] }), /after the quotation is accepted/);
  await go("draft/" + id, { version: y.version });
  y = await go("project/" + id);
  const R1 = id + "-R1";
  await go("progress/" + id, { version: y.version, step: "accept", confirm: R1 });
  y = await go("project/" + id);
  const p = y.design.p,
    k = (1 + p.risk / 100) / (1 - p.margin / 100);
  await go("vary/" + id, { version: y.version, title: "Add two drawers' runners and an electrician", lines: [{ type: "item", code: "RUNNER", qty: 2 }, { type: "allowance", name: "Electrician", cost: 300, markup: 0 }] });
  y = await go("project/" + id);
  const V1 = y.flow.variations[0];
  assert.equal(V1.no, id + "-V1");
  assert.equal(V1.amount, Math.round((150 + 300) * k * 100) / 100);
  assert.equal(V1.approved, null);
  const vpdf = await (await go("variation/" + id + "/" + V1.no)).text();
  assert.match(vpdf, /FOR APPROVAL|TEST VARIATION/);
  assert.match(vpdf, /Electrician/);
  // A credit, then withdrawn.
  await go("vary/" + id, { version: y.version, title: "Client supplies own LED", lines: [{ type: "allowance", name: "LED credit", cost: -90 }] });
  y = await go("project/" + id);
  assert.ok(y.flow.variations[1].amount < 0);
  await assert.rejects(go("approve/" + id + "/" + V1.no, { version: y.version, confirm: "wrong" }), /Confirm/);
  await go("approve/" + id + "/" + V1.no, { version: y.version, confirm: V1.no, note: "Signed PDF" });
  y = await go("project/" + id);
  await go("withdraw/" + id + "/" + id + "-V2", { version: y.version, confirm: id + "-V2" });
  y = await go("project/" + id);
  assert.ok(y.flow.variations[1].withdrawn);
  // Through to installed: the balance includes V1.
  const dep = y.flow.invoices[0];
  await go("paid/" + id + "/" + dep.no, { version: y.version, confirm: dep.no });
  for (const step of ["measure", "release", "ordered", "collected", "assembled"]) {
    y = await go("project/" + id);
    await go("progress/" + id, { version: y.version, step, confirm: true });
  }
  y = await go("project/" + id);
  await go("vary/" + id, { version: y.version, title: "Pending", lines: [{ type: "allowance", name: "Extra fixing", cost: 50 }] });
  y = await go("project/" + id);
  assert.match(y.flow.next.blocked, /Approve or withdraw variation K-0001-V3/);
  await go("withdraw/" + id + "/" + id + "-V3", { version: y.version, confirm: id + "-V3" });
  y = await go("project/" + id);
  await go("progress/" + id, { version: y.version, step: "installed", confirm: true });
  y = await go("project/" + id);
  const bal = y.flow.invoices[1];
  assert.equal(bal.kind, "Balance");
  assert.equal(Math.round((dep.amount + bal.amount) * 100), Math.round((y.flow.accepted.amount + V1.amount) * 100));
  assert.deepEqual(bal.variations, [V1.no]);
  // After the balance: an approved variation gets its own invoice.
  await go("vary/" + id, { version: y.version, title: "Late extra shelf", lines: [{ type: "allowance", name: "Shelf", cost: 80 }] });
  y = await go("project/" + id);
  await go("approve/" + id + "/" + id + "-V4", { version: y.version, confirm: id + "-V4", note: "Email" });
  y = await go("project/" + id);
  const late = y.flow.invoices.at(-1);
  assert.equal(late.kind, "Variation");
  assert.equal(late.variation, id + "-V4");
  const inv = await (await go("invoice/" + id + "/" + late.no)).text();
  assert.match(inv, /Variation K-0001-V4/);
});

test("client link: page with picture and options, accept once, include options, superseded and turned off", async () => {
  const { client } = await import("../worker/client.mjs");
  const { sheets, store, go } = fixture();
  const b = { ...brief, product: "CUSTOM", width: 3200, height: 2400, depth: 100, desktop: 0, drawers: 0, shelves: 0, trays: 0, led: false, verified: true };
  await go("brief/" + id, { version: 0, brief: b });
  let y = await go("project/" + id);
  const { estimateDefaults } = await import("../dist/engines.mjs");
  const e = estimateDefaults(y.rates);
  e.sections.push({
    name: "Battened wall",
    lines: [
      { type: "allowance", name: "Electrician", cost: 400, markup: 10 },
      { type: "allowance", name: "LED strip", cost: 200, markup: 0, optional: true },
      { type: "allowance", name: "Paint <b>", cost: 100, markup: 0, optional: true },
    ],
  });
  const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==";
  await assert.rejects(go("design/" + id, { version: 1, model: { ...e, imageData: "data:image/svg+xml;base64,PHN2Zz4=" } }), /JPG, PNG or WebP/);
  await go("design/" + id, { version: 1, model: { ...e, imageData: png, imageName: "render<1>.png" } });
  y = await go("project/" + id);
  assert.equal(y.design.image.type, "image/png");
  assert.equal(y.design.image.name, "render_1_.png");
  assert.equal(y.design.imageData, undefined, "the image is stored once, not in the design");
  await go("draft/" + id, { version: 2 });
  const R1 = id + "-R1";
  y = await go("project/" + id);
  await assert.rejects(go("share/" + id + "/" + id + "-R9", { version: y.version }), /Choose a revision/);
  const { url } = await go("share/" + id + "/" + R1, { version: y.version });
  assert.match(url, new RegExp("^" + origin + "/q/[0-9a-f]{64}$"));
  assert.equal((await go("share/" + id + "/" + R1, { version: y.version })).url, url, "one live link per revision");
  const path = new URL(url).pathname;
  // The page: scope, options escaped, image, test banner; no Studio data.
  let page = await (await client(store, path, "GET")).text();
  assert.match(page, /Test quotation/);
  assert.match(page, /Battened wall/);
  assert.match(page, /LED strip/);
  assert.match(page, /Paint &#60;b&#62;/);
  assert.match(page, new RegExp('<img src="' + path + '/image"'));
  assert.doesNotMatch(page, /gross margin|contingency|overhead|hours/i);
  const img = await client(store, path + "/image", "GET");
  assert.equal(img.headers.get("Content-Type"), "image/png");
  assert.equal(new Uint8Array(await img.arrayBuffer())[1], 0x50);
  assert.match(await (await client(store, path + "/pdf", "GET")).text(), /^%PDF/);
  // Accept with the LED option.
  await assert.rejects(client(store, path + "/accept", "POST", { name: "A", agree: true, options: [] }), /full name/);
  await assert.rejects(client(store, path + "/accept", "POST", { name: "Alex Client", agree: true, options: [5] }), /options/);
  await assert.rejects(client(store, path + "/accept", "POST", { name: "Alex Client", agree: false, options: [0] }), /tick/);
  assert.ok((await client(store, path + "/accept", "POST", { name: "Alex Client", agree: true, options: [0] })).ok);
  await assert.rejects(client(store, path + "/accept", "POST", { name: "Someone Else", agree: true, options: [] }), /already been accepted/);
  page = await (await client(store, path, "GET")).text();
  assert.match(page, /Thank you, Alex Client/);
  assert.doesNotMatch(page, /id="accept"/);
  y = await go("project/" + id);
  const reply = y.shares[0].response;
  const led = y.design.cost.options[0];
  assert.equal(reply.options[0].name, "LED strip");
  assert.equal(reply.amount, Math.round((y.design.cost.price + led.price) * 100) / 100);
  // Include the chosen option: it becomes a standard line, Paint stays optional.
  await go("apply/" + id + "/" + R1, { version: y.version, confirm: R1 });
  y = await go("project/" + id);
  const wall = y.design.sections.find((s) => s.name === "Battened wall").lines;
  assert.equal(wall[1].optional, undefined);
  assert.equal(wall[2].optional, true);
  assert.equal(Math.round(y.design.cost.price * 100) / 100, reply.amount, "the new estimate is what the client accepted");
  assert.equal(y.design.image.type, "image/png", "the image carries through");
  await assert.rejects(go("apply/" + id + "/" + R1, { version: y.version, confirm: R1 }), /estimate changed/);
  // A new revision replaces the old link's page.
  await go("draft/" + id, { version: y.version });
  page = await (await client(store, path, "GET")).text();
  assert.match(page, /replaced by a newer one/);
  y = await go("project/" + id);
  await assert.rejects(go("share/" + id + "/" + R1, { version: y.version }), /newer revision/);
  const second = new URL((await go("share/" + id + "/" + id + "-R2", { version: y.version })).url).pathname;
  assert.notEqual(second, path);
  await go("unshare/" + id + "/" + id + "-R2", { version: y.version });
  const off = await client(store, second, "GET");
  assert.equal(off.status, 404);
  assert.match(await off.text(), /turned off/);
  assert.equal((await client(store, "/q/" + "0".repeat(64), "GET")).status, 404);
});

test("client links: drafts of real jobs are not shared; public routes are narrow", async () => {
  const { sheets, go } = fixture();
  const K = "K-0007";
  sheets.Jobs.push([K, "", "Real Client", "", "", "", "", "Consultation"]);
  await go("configure/" + K, { version: 0, brief: { ...brief, verified: true }, tune: {} });
  await go("draft/" + K, { version: 1 });
  await assert.rejects(go("share/" + K + "/" + K + "-R1", { version: 1 }), /issue this revision/);
  // The worker sends only /q/<64 hex>[/pdf|/image|/accept] past Access.
  const seen = [];
  const env = { STUDIO: { idFromName: () => 1, get: () => ({ fetch: async (r) => (seen.push(r.method + " " + new URL(r.url).pathname), new Response("ok")) }) } };
  const t = "a".repeat(64);
  assert.equal((await worker.fetch(new Request(origin + "/q/" + t), env)).status, 200);
  assert.equal((await worker.fetch(new Request(origin + "/q/" + t + "/accept", { method: "POST", headers: { origin, "content-type": "application/json" }, body: "{}" }), env)).status, 200);
  assert.equal((await worker.fetch(new Request(origin + "/q/" + t + "/accept", { method: "POST", headers: { origin: "https://evil.example", "content-type": "application/json" }, body: "{}" }), env)).status, 403);
  assert.equal((await worker.fetch(new Request(origin + "/q/" + t + "/accept", { method: "POST", headers: { origin, "content-type": "application/json" }, body: "x".repeat(5000) }), env)).status, 413);
  assert.equal((await worker.fetch(new Request(origin + "/q/" + t, { method: "POST", headers: { origin, "content-type": "application/json" }, body: "{}" }), env)).status, 403);
  for (const p of ["/q/" + t.slice(1), "/q/" + t + "/x", "/q/" + t.toUpperCase(), "/q/"])
    assert.equal((await worker.fetch(new Request(origin + p), env)).status, 403, p);
  assert.deepEqual(seen, ["GET /q/" + t, "POST /q/" + t + "/accept"]);
});

test("timber lines: cuts packed into stock lengths, saw list and supplier order", async () => {
  const { timberPack, TIMBER } = await import("../dist/engines.mjs");
  // Longest first, kerf per cut, trim per length.
  const packed = timberPack([{ name: "Batten", len: 2400, qty: 5 }, { name: "Noggin", len: 600, qty: 4 }], 5400, "PINE4219");
  assert.deepEqual(packed.map((l) => l.cuts.map((c) => c.len)), [[2400, 2400], [2400, 2400], [2400, 600, 600, 600, 600]]);
  assert.equal(packed[0].off, 5400 - TIMBER.trim - 4800 - TIMBER.kerf);
  assert.equal(timberPack([{ len: 5380, qty: 1 }], 5400, "X").length, 1, "a cut can use the whole length less trim");
  assert.throws(() => timberPack([{ name: "Rail", len: 5381, qty: 1 }], 5400, "PINE4219"), /Rail at 5381 mm is longer than PINE4219/);
  const { sheets, go } = fixture();
  const K = "K-0008";
  sheets.Jobs.push([K, "", "Batten Client", "", "", "", "", "Consultation"]);
  const b = { ...brief, product: "CUSTOM", width: 3000, height: 2400, depth: 60, desktop: 0, drawers: 0, shelves: 0, trays: 0, led: false, verified: true };
  await go("brief/" + K, { version: 0, brief: b });
  let y = await go("project/" + K);
  const { estimateDefaults } = await import("../dist/engines.mjs");
  const e = estimateDefaults(y.rates);
  e.sections.push({
    name: "Feature wall",
    lines: [
      { type: "timber", code: "PINE4219", cuts: [{ name: "Batten", len: 2400, qty: 5 }, { name: "Noggin", len: 600, qty: 4 }] },
      { type: "timber", code: "PINE7019", cuts: [{ name: "Cap", len: 3000, qty: 2 }] },
      { type: "item", code: "RUNNER", qty: 2 },
      { type: "timber", code: "PINE4219", cuts: [{ name: "Shelf lip", len: 900, qty: 2 }], optional: true },
    ],
  });
  await assert.rejects(go("design/" + K, { version: 1, model: { ...e, sections: [{ name: "X", lines: [{ type: "timber", code: "RUNNER", cuts: [{ len: 100, qty: 1 }] }] }] } }), /Length \(mm\)/);
  await assert.rejects(go("design/" + K, { version: 1, model: { ...e, sections: [{ name: "X", lines: [{ type: "timber", code: "PINE4219", cuts: [{ len: 100, qty: 0 }] }] }] } }), /cut lengths/);
  await go("design/" + K, { version: 1, model: e });
  y = await go("project/" + K);
  const items = y.design.cost.items;
  const pine = items.find((i) => i.code === "PINE4219");
  assert.equal(pine.qty, 3);
  assert.equal(pine.unit, "length");
  assert.equal(pine.amount, 37.8);
  assert.equal(items.find((i) => i.code === "PINE7019").amount, 28.8, "per-metre timber priced by the length");
  assert.equal(y.design.cost.options[0].qty, 1);
  await go("draft/" + K, { version: 2 });
  const R1 = K + "-R1";
  const saw = await (await go("saw/" + K + "/" + R1)).text();
  assert.match(saw, /Pre-release copy/);
  assert.match(saw, /3 × 5,400 mm · 9 pieces/);
  assert.match(saw, /2400 <small>Batten<\/small>/);
  assert.match(saw, /Cap/);
  assert.doesNotMatch(saw, /Shelf lip/, "options are not cut");
  const order = await (await go("order/" + K + "/" + R1)).text();
  assert.match(order, /<h2>Hafele<\/h2>/);
  assert.match(order, /<h2>Timber Yard<\/h2>.*P4219-54.*<td>3<\/td><td>length of 5,400 mm<\/td><td>37.80/s);
  assert.match(order, /<h2>Hafele<\/h2>.*<h2>Timber Yard<\/h2>.*<h2>Supplier not set in Prices<\/h2>/s);
  assert.doesNotMatch(order, /INSTALL|DESIGN|OVERHEAD|DELIVERY/);
  // F/S 02 jobs keep their own pack.
  await go("configure/" + id, { version: 0, brief: { ...brief, verified: true }, tune: {} });
  await go("draft/" + id, { version: 1 });
  await assert.rejects(go("saw/" + id + "/" + id + "-R1"), /custom estimates/);
  await assert.rejects(go("order/" + id + "/" + id + "-R1"), /custom estimates/);
});

test("estimate templates: starters, saved templates for every job, missing price-list codes listed", async () => {
  const { STARTERS, applyTemplate, estimateDefaults, fsParse } = await import("../dist/engines.mjs");
  const rates = fsParse(csvRows(stock));
  const kitchen = STARTERS.find((t) => /IKEA/.test(t.name)),
    r = applyTemplate(estimateDefaults(), kitchen, rates);
  assert.ok(r.missing.includes("KIT_BASE"), "flat-pack rates are listed until added to Prices");
  assert.ok(r.estimate.sections.flatMap((s) => s.lines).every((l) => l.type === "allowance" || rates.has(l.code)));
  for (const t of STARTERS.filter((t) => t !== kitchen)) assert.deepEqual(applyTemplate(estimateDefaults(), t, rates).missing, ["LIGHT"].filter((c) => !rates.has(c) && /Entertainment/.test(t.name)));
  const { sheets, go } = fixture();
  let y = await go("project/" + id);
  assert.deepEqual(y.templates, []);
  const wall = STARTERS.find((t) => /Entertainment/.test(t.name));
  await go("template/" + id, { version: y.version, name: "Batten wall · 3 m", sections: wall.sections });
  await assert.rejects(go("template/" + id, { version: y.version, name: "", sections: wall.sections }), /Name the template/);
  await assert.rejects(go("template/" + id, { version: y.version, name: "Bad", sections: [{ name: "X", lines: [{ type: "item", code: "x y", qty: 1 }] }] }), /price-list item/);
  // Shared by every job.
  sheets.Jobs.push(["K-0009", "", "Other", "", "", "", "", "Consultation"]);
  y = await go("project/K-0009");
  assert.equal(y.templates[0].name, "Batten wall · 3 m");
  assert.equal(y.templates[0].sections[2].lines[2].optional, true);
  await go("untemplate/K-0009", { version: y.version, name: "Batten wall · 3 m" });
  assert.deepEqual((await go("project/K-0009")).templates, []);
});

test("SketchUp export: parts by material code become CNC parts, timber cuts and hardware", async () => {
  const { readBundle, fromDesign, fsParse } = await import("../dist/engines.mjs");
  const rates = fsParse(csvRows(stock));
  const b = readBundle(JSON.stringify({
    format: "fs-studio/1",
    source: "Entertainment wall.skp",
    parts: [
      { name: "Carcass side", qty: 2, a: 2100, d: 450, t: 18, material: "PLY18" },
      { name: "Batten", qty: 12, a: 2400, d: 42, t: 19, material: "pine4219" },
      { name: "Batten", qty: 2, a: 2400, d: 42, t: 19, material: "PINE 4219" },
      { name: "Shelf", qty: 3, a: 900, d: 300, t: 18, material: "" },
    ],
    hardware: [{ code: "RUNNER", name: "HW RUNNER 500", qty: 4 }, { code: "HINGE", name: "HW HINGE", qty: 6 }],
  }));
  assert.equal(b.source, "Entertainment wall.skp");
  const r = fromDesign(b.rows, b.hardware, rates);
  assert.deepEqual(r.rows.map((x) => x.name), ["Carcass side", "Shelf"], "sheet parts and unnamed materials go to CNC");
  assert.deepEqual(r.lines, [
    { type: "timber", code: "PINE4219", cuts: [{ name: "Batten", len: 2400, qty: 14 }] },
    { type: "item", code: "RUNNER", qty: 4 },
  ]);
  assert.deepEqual(r.missing, ["HINGE"]);
  assert.throws(() => readBundle('{"parts":[]}'), /fs-studio\/1/);
  assert.throws(() => readBundle(JSON.stringify({ format: "fs-studio/1", parts: [{ name: "X", qty: 1, a: 0, d: 1, t: 1 }] })), /length/);
  // The SketchUp extension ships in the build.
  const rbz = readFileSync("dist/fs_studio_export.rbz");
  assert.equal(rbz.readUInt32LE(0), 0x04034b50);
  assert.match(rbz.toString("latin1"), /fs_studio_export\/main\.rb[\s\S]*fs-studio\/1/);
});

// A minimal GLB: one triangle, padded to the given size with an unused buffer.
function glb(pad = 0) {
  const pos = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]),
    bin = Buffer.alloc(36 + pad);
  Buffer.from(pos.buffer).copy(bin);
  const json = {
    asset: { version: "2.0" },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, translation: [0, 0.5, 0] }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, material: 0 }] }],
    materials: [{ pbrMetallicRoughness: { baseColorFactor: [0.8, 0.6, 0.4, 1] } }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: "VEC3", min: [0, 0, 0], max: [1, 1, 0] }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 36 }],
    buffers: [{ byteLength: bin.length }],
  };
  let j = Buffer.from(JSON.stringify(json));
  j = Buffer.concat([j, Buffer.alloc((4 - (j.length % 4)) % 4, 0x20)]);
  const b = Buffer.concat([bin, Buffer.alloc((4 - (bin.length % 4)) % 4)]);
  const head = Buffer.alloc(12),
    jh = Buffer.alloc(8),
    bh = Buffer.alloc(8);
  head.writeUInt32LE(0x46546c67, 0);
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(12 + 8 + j.length + 8 + b.length, 8);
  jh.writeUInt32LE(j.length, 0);
  jh.writeUInt32LE(0x4e4f534a, 4);
  bh.writeUInt32LE(b.length, 0);
  bh.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([head, jh, j, bh, b]);
}

test("3D model and drawings: uploaded in parts, checked, on the design, the client page and in Studio", async () => {
  const { createHash } = await import("node:crypto");
  const { parseGLB } = await import("../dist/model3d.js");
  const { client } = await import("../worker/client.mjs");
  const { PART } = await import("../worker/blobs.mjs");
  // The reader builds the scene SketchUp exported.
  const small = glb(),
    root = await parseGLB(small.buffer.slice(small.byteOffset, small.byteOffset + small.length));
  const mesh = root.children[0].children[0];
  assert.equal(root.children[0].position.y, 0.5);
  assert.equal(mesh.geometry.getAttribute("position").count, 3);
  assert.ok(mesh.material.color.r > mesh.material.color.b);
  await assert.rejects(parseGLB(new ArrayBuffer(24)), /Not a GLB/);
  const { sheets, store, go } = fixture();
  const b = { ...brief, product: "CUSTOM", width: 3000, height: 2400, depth: 450, desktop: 0, drawers: 0, shelves: 0, trays: 0, led: false, verified: true };
  await go("brief/" + id, { version: 0, brief: b });
  let y = await go("project/" + id);
  // A model of two parts, sent last part first.
  const file = glb(PART + 1000),
    hash = createHash("sha256").update(file).digest("hex"),
    part = (n) => file.subarray(n * PART, (n + 1) * PART).toString("base64"),
    send = (n, extra = {}) => go("upload/" + id, { version: y.version, hash, name: "wall<1>.glb", type: "model/gltf-binary", size: file.length, n, data: part(n), ...extra });
  await assert.rejects(send(0, { type: "image/png" }), /GLB 3D model or a PDF/);
  await assert.rejects(send(0, { data: part(1) }), /wrong size|not a/);
  assert.deepEqual(await send(1), { done: false, missing: [0] });
  assert.deepEqual(await send(0), { done: true, missing: [] });
  // A PDF whose bytes do not match its hash is refused and forgotten.
  const pdfBytes = Buffer.from("%PDF-1.7\n% drawings\n"),
    wrong = "0".repeat(64);
  await assert.rejects(go("upload/" + id, { version: y.version, hash: wrong, name: "d.pdf", type: "application/pdf", size: pdfBytes.length, n: 0, data: pdfBytes.toString("base64") }), /damaged/);
  const pdfHash = createHash("sha256").update(pdfBytes).digest("hex");
  await go("upload/" + id, { version: y.version, hash: pdfHash, name: "Layout drawings.pdf", type: "application/pdf", size: pdfBytes.length, n: 0, data: pdfBytes.toString("base64") });
  const { estimateDefaults } = await import("../dist/engines.mjs");
  const e = estimateDefaults(y.rates);
  await assert.rejects(go("design/" + id, { version: y.version, model: { ...e, model3d: { hash: wrong, name: "x", size: 1 } } }), /3D model \(GLB\) is missing/);
  await assert.rejects(go("design/" + id, { version: y.version, model: { ...e, drawings: { hash, name: "x", size: 1 } } }), /drawings \(PDF\) is missing/);
  await go("design/" + id, { version: y.version, model: { ...e, model3d: { hash, name: "ignored", size: 1 }, drawings: { hash: pdfHash } } });
  y = await go("project/" + id);
  assert.deepEqual(y.design.model3d, { hash, name: "wall_1_.glb", size: file.length });
  assert.equal(y.design.drawings.name, "Layout drawings.pdf");
  // Founders download it whole.
  const got = await go("file/" + id + "/" + hash);
  assert.equal(got.headers.get("Content-Type"), "model/gltf-binary");
  assert.ok(Buffer.from(await got.arrayBuffer()).equals(file));
  await assert.rejects(go("file/" + id + "/" + wrong), /unavailable/);
  // The client page shows the model in 3D and links the drawings.
  await go("draft/" + id, { version: y.version });
  const { url } = await go("share/" + id + "/" + id + "-R1", { version: y.version }),
    path = new URL(url).pathname,
    page = await (await client(store, path, "GET")).text();
  assert.match(page, /import\{showModel\}from"\/q\/v\/model3d\.js"/);
  assert.match(page, new RegExp('href="' + path + '/drawings"'));
  assert.ok(Buffer.from(await (await client(store, path + "/model", "GET")).arrayBuffer()).equals(file));
  assert.equal(await (await client(store, path + "/drawings", "GET")).text(), pdfBytes.toString());
  assert.ok(sheets);
});

test("client page assets: only the 3D viewer and three.js are public, read-only", async () => {
  const seen = [];
  const env = { ASSETS: { fetch: async (u) => (seen.push(new URL(u).pathname), new Response("js", { headers: { "content-type": "text/javascript" } })) } };
  for (const f of ["model3d.js", "vendor/three.module.js", "vendor/three.core.js", "vendor/OrbitControls.js"])
    assert.equal((await worker.fetch(new Request(origin + "/q/v/" + f), env)).status, 200, f);
  assert.deepEqual(seen, ["/model3d.js", "/vendor/three.module.js", "/vendor/three.core.js", "/vendor/OrbitControls.js"]);
  assert.equal((await worker.fetch(new Request(origin + "/q/v/model3d.js", { method: "POST", body: "x" }), env)).status, 403);
  for (const p of ["/q/v/app.js", "/q/v/../app.js", "/q/v/vendor/x.js", "/fs_studio_export.rbz"])
    assert.equal((await worker.fetch(new Request(origin + p), env)).status, 403, p);
});

test("custom design without a DXF gets Studio's nested sheet layout", async () => {
  const { sheets, go } = fixture();
  const K = "K-0005";
  sheets.Jobs.push([K, "", "Shelves", "", "", "", "", "Consultation"]);
  const b = { ...brief, product: "CUSTOM", desktop: 0, verified: true };
  await go("brief/" + K, { version: 0, brief: b });
  const { importDefaults } = await import("../dist/engines.mjs");
  const y = await go("project/" + K);
  await go("design/" + K, { version: 1, model: { kind: "import", source: "shelves.csv", rows: [{ name: "Shelf", qty: 6, a: 900, d: 280, t: 18, material: "" }], p: importDefaults(y.rates), dxf: null } });
  await go("draft/" + K, { version: 2 });
  const cnc = await (await go("cnc/" + K + "/" + K + "-R1")).text();
  assert.match(cnc, /CUT_OUTSIDE_18MM/);
  assert.match(cnc, /RFQ ONLY - DO NOT CUT/);
  await assert.rejects(
    go("design/" + K, { version: 2, model: { kind: "import", source: "bad.csv", rows: [{ name: "Huge", qty: 1, a: 5000, d: 280, t: 18 }], p: importDefaults(y.rates), dxf: null } }),
    /exceeds usable stock/,
  );
});

test("custom job on the test project: accept, deposit, release; released DXF is the file as uploaded", async () => {
  const { go } = fixture();
  const b = { ...brief, product: "CUSTOM", desktop: 0, verified: true };
  await go("brief/" + id, { version: 0, brief: b });
  const { importDefaults } = await import("../dist/engines.mjs");
  const y = await go("project/" + id);
  const dxf = "  0\r\nSECTION\r\n  2\r\nENTITIES\r\n  0\r\nCIRCLE\r\n  8\r\nHOLES\r\n 10\r\n50\r\n 20\r\n50\r\n 40\r\n5\r\n  0\r\nENDSEC\r\n  0\r\nEOF\r\n";
  await go("design/" + id, { version: 1, model: { kind: "import", source: "unit.csv", rows: [{ name: "Panel", qty: 2, a: 800, d: 400, t: 18 }], p: importDefaults(y.rates), dxf: null, dxfText: dxf, dxfName: "unit.dxf" } });
  await go("draft/" + id, { version: 2 });
  const R1 = id + "-R1";
  const rfq = await (await go("cnc/" + id + "/" + R1)).text();
  assert.match(rfq, /ENTITIES\r\n0\r\nTEXT\r\n8\r\nRFQ_ONLY/);
  await go("progress/" + id, { version: 2, step: "accept", confirm: R1 });
  const z = await go("project/" + id);
  const deposit = z.flow.invoices[0].no;
  await go("paid/" + id + "/" + deposit, { version: 3, confirm: deposit });
  await go("progress/" + id, { version: 4, step: "measure", confirm: true });
  await go("progress/" + id, { version: 5, step: "release", confirm: true });
  const released = await go("cnc/" + id + "/" + R1);
  assert.equal(await released.text(), dxf);
  assert.match(released.headers.get("content-disposition"), /K-0001-R1-unit\.dxf/);
});
import { pdf as quotePdf } from "../worker/quote.mjs";
import { phase, STAGES, depositRate } from "../worker/flow.mjs";
test("one stage list: older stage names read as the eight stages", () => {
  assert.deepEqual(STAGES, ["Enquiry", "Consultation", "Quoting", "Quote sent", "Deposit & measure", "In production", "Installed", "Closed"]);
  for (const [old, now] of [["Design brief", "Quoting"], ["Design", "Quoting"], ["Formal quotation", "Quote sent"], ["Accepted", "Deposit & measure"], ["Released", "In production"], ["Fabrication", "In production"], ["Ready to install", "In production"], ["Complete", "Closed"], ["Consultation", "Consultation"], ["", ""]])
    assert.equal(phase(old), now);
});
test("quotes are subject to site measure until the site is measured; deposit defaults to 10%", () => {
  assert.equal(depositRate({}), 0.1);
  assert.equal(depositRate({ deposit: "" }), 0.1);
  assert.equal(depositRate({ deposit: 0.25 }), 0.25);
  const s = { ref: "K-0002-R1", client: "Test", brief: { product: "FS02", layout: "desk", width: 1800, led: false, verified: false, desktop: 750 }, amount: 4000, gst: 0, date: "2026-12-18", rates: {} };
  const text = (x) => (typeof x === "string" ? x : new TextDecoder().decode(x));
  const issued = text(quotePdf(s, true));
  assert.match(issued, /Subject to site measure/);
  assert.match(issued, /Subject to site measure before manufacture/);
  assert.match(issued, /10% deposit on acceptance/);
  const measured = text(quotePdf({ ...s, brief: { ...s.brief, verified: true } }, true));
  assert.doesNotMatch(measured, /site measure/);
  assert.match(measured, /Measurements checked/);
});

// The detail's hardware rows, as in the Prices sheet: checked web prices and two estimates.
const detailRows = [
  ["PIANO", "Piano hinge 1200", "each", 30.59, "WEB PRICE", "Ovesco", "1200mm", "2026-12-18", 0, 1200, 32, "x", "Ex GST"],
  ["PIANO1800", "Piano hinge 1800", "each", 57.08, "WEB PRICE", "Ovesco", "1800mm", "2026-12-18", 0, 1800, 32, "x", "Ex GST"],
  ["STAY", "Locking lid stay", "each", 40.38, "WEB PRICE - CHECK", "Essentra", "0794", "2026-12-20", 0, 292, 0, "x", "Average"],
  ["CATCH", "Magnetic catch", "each", 79.05, "WEB PRICE - CHECK PACK", "Bowens", "PLS24", "2026-12-18", 0, 0, 0, "x", "less GST"],
  ["RAIL", "Hang rail pair 1220", "each", 25.2, "WEB PRICE", "Shopfittings", "Type B", "2026-12-20", 0, 1220, 0, "x", "ex GST"],
  ["FIXKIT", "Wall fixing kit", "each", 25, "SAMPLE", "", "", "", 0, 0, 0, "x", "Illustrative only"],
  ["CONNECT", "Connector bolt", "each", 0.24, "WEB PRICE - CHECK", "Bunnings", "0035535", "2026-12-18", 0, 0, 0, "x", "12 pack"],
  ["LEDCH", "LED profile 2 m", "each", 49.09, "WEB PRICE - CHECK", "Lighting Style", "12444", "2026-12-18", 8, 2000, 17, "x", "a metre"],
  ["LEDSTRIP", "LED strip 2 m", "each", 39.24, "WEB PRICE - CHECK", "Lighting Superstore", "PLEX", "2026-12-18", 0, 2000, 0, "x", "a reel"],
  ["DRIVER", "LED driver", "each", 41.5, "WEB PRICE", "Linear Lux", "GST40A24", "2026-12-18", 0, 0, 0, "x", "less GST"],
  ["SENSOR", "Door sensor", "each", 50, "WEB PRICE", "Online Lighting", "HV9283", "2026-12-18", 0, 0, 0, "x", "less GST"],
  ["MONMOUNT", "VESA mount", "each", 12.31, "WEB PRICE", "PB Tech", "WMB201", "2026-12-20", 0, 0, 0, "x", "ex GST"],
  ["LOCK", "Cabinet lock", "each", 16.27, "WEB PRICE", "RS", "192-9655", "2026-12-20", 0, 0, 0, "x", "ex GST"],
  ["PLYV", "Verified board", "sheet", 10, "VERIFIED", "Plyco", "V1", "2026-12-20", 18, 2400, 1200, "x", "Quote 123"],
];
const detailStock = [stock[0], ...stock.slice(1), ...detailRows];

test("F/S 02 prices the detail's hardware item by item once Prices has the rows, and marks estimates", async () => {
  const { build, cost, fsParse } = await import("../dist/engines.mjs");
  const rates2 = fsParse(csvRows(detailStock));
  assert.equal(rates2.get("PIANO").status, "checked");
  assert.equal(rates2.get("FIXKIT").status, "estimate");
  assert.equal(rates2.get("PLYV").status, "verified");
  assert.equal(rates2.get("CUT").status, "estimate");
  // Desk only, 1000 wide: the ready-to-order F/S 02 · 100.
  const b = { ...brief, layout: "desk", width: 1000, height: 1150, depth: 400, drawers: 0, shelves: 0, trays: 0, led: true };
  const p = { ...initial(b, rates), design: 1, shop: 10, install: 4, grommets: 2, grommetD: 60, cornerR: 20 };
  const a = cost(p, build(p), rates2, "stock"),
    qty = Object.fromEntries(a.items.map((i) => [i.code, i.qty]));
  assert.equal(qty.FOLD, undefined, "no lump sum for the mechanism");
  assert.equal(qty.LIGHT, undefined, "no lump sum for the lighting");
  assert.deepEqual(
    [qty.PIANO, qty.STAY, qty.CATCH, qty.RAIL, qty.FIXKIT, qty.LEDCH, qty.LEDSTRIP, qty.DRIVER, qty.SENSOR, qty.CONNECT],
    [1, 2, 2, 1, 1, 1, 1, 1, 1, undefined],
  );
  assert.ok(a.items.every((i) => ["verified", "checked", "estimate"].includes(i.status)));
  assert.equal(a.items.find((i) => i.code === "PIANO").status, "checked");
  assert.equal(a.items.find((i) => i.code === "FIXKIT").status, "estimate");
  // Wider worktops take the 1800 hinge; a full layout has a rail per box and bolts where boxes meet.
  const wide = { ...initial({ ...b, width: 1600 }, rates) };
  assert.ok(cost(wide, build(wide), rates2, "stock").items.some((i) => i.code === "PIANO1800"));
  const full = initial(brief, rates),
    fq = Object.fromEntries(cost(full, build(full), rates2, "stock").items.map((i) => [i.code, i.qty]));
  assert.equal(fq.FIXKIT, 3);
  assert.equal(fq.CONNECT, 8);
  assert.equal(fq.RAIL, [full.left, full.centre, full.right].reduce((n, w) => n + Math.ceil((w - 36) / 1220), 0));
  // Add-ons: mount and lock rows, plus half an hour of workshop time each.
  const more = cost({ ...p, monitors: 1, lock: 1 }, build(p), rates2, "stock"),
    mq = Object.fromEntries(more.items.map((i) => [i.code, i.qty]));
  assert.equal(mq.MONMOUNT, 1);
  assert.equal(mq.LOCK, 1);
  assert.equal(mq.SHOP, 11);
  // Without the detail's rows, the old allowances are used (older price lists keep working).
  const old = cost(p, build(p), fsParse(csvRows(stock)), "stock");
  assert.ok(old.items.some((i) => i.code === "FOLD") && old.items.some((i) => i.code === "LIGHT"));
  assert.ok(!old.items.some((i) => i.code === "PIANO"));
});

test("add-ons stay out of designs without them, so earlier quotations still match", () => {
  const p = initial(brief, rates);
  assert.ok(!("monitors" in p) && !("lock" in p), "no add-ons by default");
  const s = study(brief, { ...p, monitors: 0, lock: 0 }, stock);
  assert.ok(!("monitors" in s.p) && !("lock" in s.p));
  assert.deepEqual(study(brief, p, stock).p, s.p);
  const withLock = study(brief, { ...p, lock: 1 }, detailStock);
  assert.equal(withLock.p.lock, 1);
  assert.ok(withLock.cost.items.some((i) => i.code === "LOCK"));
  assert.throws(() => study(brief, { ...p, monitors: 3 }, detailStock), /Monitor mounts/);
  assert.throws(() => study(brief, { ...p, lock: 0.5 }, detailStock), /Worktop lock/);
});

test("the project shows the saved design at today's prices, line by line", async () => {
  const { go } = fixture();
  await go("configure/" + id, { version: 0, brief: { ...brief, verified: true }, tune: {} });
  const y = await go("project/" + id);
  assert.equal(y.current.target, y.quick.target, "unchanged design matches Quick Quote");
  assert.ok(y.current.items.length && y.current.items.every((i) => i.status));
  assert.ok(y.quick.items.length, "Quick Quote lists its lines too");
});
