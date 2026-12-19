import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import worker from "../worker/index.mjs";
import { origin } from "../worker/auth.mjs";
import { enquire, cleanEnquiry, responseRow, stamp, site, alertEmail } from "../worker/enquire.mjs";
import { intake } from "../worker/model.mjs";
const require = createRequire(import.meta.url);
const { enquiryPayload, onsiteSettings } = require("../script.js");

const post = (body, headers = {}) =>
  new Request(origin + "/enquire", {
    method: "POST",
    headers: { origin: site, "content-type": "application/json", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
const good = { name: "Alex Chen", email: "alex@example.com.au", phone: "0400 000 000", suburb: "Marrickville", comments: "Foldaway Office enquiry from the website\nCity: Sydney", token: "tok" };

function withFetch(handler, fn) {
  const real = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, init) => (calls.push({ url: String(url), init }), handler(String(url), init));
  return fn(calls).finally(() => (globalThis.fetch = real));
}
const turnstileOk = (host = "rstrinati.github.io") => (url) =>
  url.includes("siteverify") ? Response.json({ success: true, hostname: host }) : Response.json({ messageId: "x" }, { status: 201 });

test("enquiry fields are trimmed, capped and checked", () => {
  const { enquiry, problems } = cleanEnquiry({ name: "  Al\u0007ex   Chen ", email: "ALEX@Example.com", suburb: "Bondi", phone: "+61 400 000 000", comments: "a".repeat(3000) });
  assert.deepEqual(problems, []);
  assert.equal(enquiry.name, "Alex Chen");
  assert.equal(enquiry.email, "alex@example.com");
  assert.equal(enquiry.comments.length, 2000);
  assert.deepEqual(cleanEnquiry({ name: "A", email: "nope", suburb: "", phone: "call me" }).problems, ["name", "email", "suburb", "phone"]);
});

test("a saved row matches the Google Form's columns and becomes a workdesk job", () => {
  const row = responseRow(cleanEnquiry(good).enquiry, new Date("2026-12-19T01:30:05Z"));
  assert.equal(row[0], "19/12/2026 12:30:05");
  assert.deepEqual(row.slice(1, 5), ["Alex Chen", "alex@example.com.au", "Marrickville", "0400 000 000"]);
  const [job] = intake([], [row]);
  assert.equal(job[6], "Custom workdesk");
  assert.equal(job[1], "19/12/2026");
  assert.match(job[16], /Source timestamp 19\/12\/2026 12:30:05/);
  assert.equal(intake([job], [row]).length, 0, "the same response is never registered twice");
  assert.equal(responseRow({ ...cleanEnquiry(good).enquiry, name: "=HYPERLINK(1)" })[1], "'=HYPERLINK(1)");
  assert.match(stamp(new Date("2026-07-01T00:00:00Z")), /^01\/07\/2026 10:00:00$/);
});

test("only the website may post, and only JSON under the size cap", async () => {
  const e = { TURNSTILE_SECRET: "s" };
  const save = async () => new Response("{}");
  assert.equal((await enquire(post(good, { origin: "https://evil.example" }), e, save)).status, 403);
  assert.equal((await enquire(post(good, { "content-type": "text/plain" }), e, save)).status, 403);
  assert.equal((await enquire(post("x".repeat(9000)), e, save)).status, 413);
  assert.equal((await enquire(new Request(origin + "/enquire", { method: "GET", headers: { origin: site } }), e, save)).status, 403);
  const pre = await enquire(new Request(origin + "/enquire", { method: "OPTIONS", headers: { origin: site } }), e, save);
  assert.equal(pre.status, 204);
  assert.equal(pre.headers.get("access-control-allow-origin"), site);
});

test("the spam check must pass for the website's own hostname", async () => {
  let saved = 0;
  const save = async () => (saved++, new Response("{}"));
  await withFetch(() => Response.json({ success: false }), async () => {
    assert.equal((await enquire(post(good), { TURNSTILE_SECRET: "s" }, save)).status, 403);
  });
  await withFetch(turnstileOk("evil.example"), async () => {
    assert.equal((await enquire(post(good), { TURNSTILE_SECRET: "s" }, save)).status, 403);
  });
  assert.equal((await enquire(post(good), {}, save)).status, 403, "no secret, no enquiry");
  assert.equal(saved, 0);
});

test("a filled hidden field is accepted quietly and nothing is kept", async () => {
  let saved = 0;
  const r = await enquire(post({ ...good, website: "spam.example" }), { TURNSTILE_SECRET: "s" }, async () => (saved++, new Response("{}")));
  assert.equal(r.status, 200);
  assert.equal(saved, 0);
});

test("a good enquiry is saved, then both partners are emailed through Brevo", async () => {
  const rows = [];
  const e = { TURNSTILE_SECRET: "s", BREVO_API_KEY: "k", ENQUIRY_FROM: "hello@example.com", ENQUIRY_ALERT_TO: "a@example.com, b@example.com" };
  await withFetch(turnstileOk(), async (calls) => {
    const r = await enquire(post(good), e, async (row) => (rows.push(row), new Response("{}")));
    assert.equal(r.status, 200);
    const mail = calls.filter((c) => c.url === "https://api.brevo.com/v3/smtp/email");
    assert.equal(mail.length, 1, "no customer confirmation unless ENQUIRY_CONFIRM is on");
    const sent = JSON.parse(mail[0].init.body);
    assert.deepEqual(sent.to.map((t) => t.email), ["a@example.com", "b@example.com"]);
    assert.equal(sent.replyTo.email, "alex@example.com.au");
    assert.equal(mail[0].init.headers["api-key"], "k");
  });
  assert.equal(rows.length, 1);
  await withFetch(turnstileOk(), async (calls) => {
    await enquire(post(good), { ...e, ENQUIRY_CONFIRM: "on" }, async () => new Response("{}"));
    assert.equal(calls.filter((c) => c.url.includes("brevo")).length, 2);
  });
});

test("an enquiry Studio can't save is reported, and no email claims it arrived", async () => {
  const e = { TURNSTILE_SECRET: "s", BREVO_API_KEY: "k", ENQUIRY_FROM: "hello@example.com", ENQUIRY_ALERT_TO: "a@example.com" };
  await withFetch(turnstileOk(), async (calls) => {
    const r = await enquire(post(good), e, async () => new Response("{}", { status: 500 }));
    assert.equal(r.status, 503);
    assert.equal(calls.filter((c) => c.url.includes("brevo")).length, 0);
  });
});

test("alert email escapes what the visitor typed", () => {
  const q = cleanEnquiry({ ...good, comments: "<script>x</script>" }).enquiry;
  assert.doesNotMatch(alertEmail(q, { ENQUIRY_FROM: "f@example.com", ENQUIRY_ALERT_TO: "a@example.com" }).htmlContent, /<script>/);
});

test("the Worker serves /enquire without a founder sign-in and passes the row to Studio", async () => {
  const seen = [];
  const env = {
    TURNSTILE_SECRET: "s",
    STUDIO: { idFromName: () => 1, get: () => ({ fetch: async (r) => (seen.push([new URL(r.url).pathname, r.headers.get("x-studio-user"), await r.json()]), Response.json({ ok: true })) }) },
  };
  await withFetch(turnstileOk(), async () => {
    const r = await worker.fetch(post(good), env);
    assert.equal(r.status, 200);
  });
  assert.equal(seen[0][0], "/api/enquire");
  assert.equal(seen[0][1], "strinatidesign@gmail.com");
  assert.equal(seen[0][2].row.length, 6);
  // Studio's own /api/enquire is still behind the founder sign-in.
  assert.equal((await worker.fetch(new Request(origin + "/api/enquire", { method: "POST", headers: { origin, "content-type": "application/json", "x-studio": "1" }, body: "{}" }), env)).status, 403);
});

test("the site's form payload reads like a Google Form response", () => {
  const p = enquiryPayload({ name: " Alex ", email: "a@example.com", suburb: "Bondi", message: "A test of the sample wall", token: "t" }, { city: "sydney", configuration: "desk" }, { source: "facebook", medium: "paid", campaign: "foldaway-sydney" });
  assert.equal(p.name, "Alex");
  assert.match(p.comments, /^Foldaway Office enquiry from the website\nCity: Sydney\nConfiguration: Desk only\nFound us via: facebook \/ paid · campaign foldaway-sydney\nMore about my space:/);
  assert.doesNotMatch(p.comments, /\b(test|sample)\b/i, "words that make Studio skip a response are removed");
  const [job] = intake([], [responseRow(cleanEnquiry({ ...p, comments: p.comments }).enquiry)]);
  assert.equal(job[6], "Custom workdesk");
});

test("the on-site form stays off until both settings are filled in", () => {
  assert.equal(onsiteSettings("", ""), null);
  assert.equal(onsiteSettings("https://furnell-strinati.r-strinati.workers.dev/enquire", ""), null);
  assert.equal(onsiteSettings("https://evil.example/enquire", "0x4AAAAAAA"), null);
  assert.deepEqual(onsiteSettings("https://furnell-strinati.r-strinati.workers.dev/enquire", "0x4AAAAAAAkey"), { endpoint: "https://furnell-strinati.r-strinati.workers.dev/enquire", sitekey: "0x4AAAAAAAkey" });
  for (const page of ["index.html", "foldaway-office.html"]) {
    const html = readFileSync(new URL("../" + page, import.meta.url), "utf8");
    assert.match(html, /<meta name="fs-enquiry" content="">/);
    assert.match(html, /<meta name="fs-turnstile" content="">/);
  }
});
