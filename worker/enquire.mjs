// Public enquiry route for the website's own form (GitHub Pages).
// The only Studio route besides client quotation links that runs outside
// Cloudflare Access. Every enquiry must pass Cloudflare Turnstile, is kept
// short and plain, and is written to 'Form Responses 1' exactly as the
// Google Form writes it, so registration into Jobs works unchanged.
// Email alerts go through Brevo's transactional API when it is configured;
// an email failure never loses the enquiry.
export const site = "https://rstrinati.github.io";
const LIMIT = 8000;
const EMAIL = /^[^\s@<>"',;]{1,64}@[^\s@<>"',;]+\.[a-z]{2,}$/i;

const plain = (v, max) =>
  String(v == null ? "" : v)
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "")
    .replace(/\r\n?/g, "\n")
    .trim()
    .slice(0, max);
// A cell that starts with = + - @ could run as a formula if someone re-types it.
const cell = (v) => (/^[=+\-@]/.test(v) ? "'" + v : v);

export function cleanEnquiry(d) {
  const x = d || {};
  const one = (v, max) => plain(v, max).replace(/\s+/g, " ");
  const out = {
    name: one(x.name, 80),
    email: one(x.email, 120).toLowerCase(),
    phone: one(x.phone, 30),
    suburb: one(x.suburb, 60),
    comments: plain(x.comments, 2000),
  };
  const problems = [];
  if (out.name.length < 2) problems.push("name");
  if (!EMAIL.test(out.email)) problems.push("email");
  if (out.suburb.length < 2) problems.push("suburb");
  if (out.phone && !/^[0-9+() \-]{6,30}$/.test(out.phone)) problems.push("phone");
  return { enquiry: out, problems };
}

// "dd/mm/yyyy HH:mm:ss" in Melbourne time, as the Google Form writes it.
export function stamp(date = new Date()) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-AU", {
      timeZone: "Australia/Melbourne",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(date)
      .map((x) => [x.type, x.value]),
  );
  return `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}:${p.second}`;
}

export function responseRow(q, when = new Date()) {
  return [stamp(when), cell(q.name), cell(q.email), cell(q.suburb), cell(q.phone), cell(q.comments)];
}

function cors(response) {
  const r = new Response(response.body, response);
  r.headers.set("Access-Control-Allow-Origin", site);
  r.headers.set("Access-Control-Allow-Methods", "POST");
  r.headers.set("Access-Control-Allow-Headers", "content-type");
  r.headers.set("Access-Control-Max-Age", "86400");
  r.headers.set("Vary", "Origin");
  r.headers.set("Cache-Control", "no-store");
  r.headers.set("X-Content-Type-Options", "nosniff");
  return r;
}
const reply = (body, status = 200) => cors(Response.json(body, { status }));

async function human(token, ip, e) {
  if (!e.TURNSTILE_SECRET || !token) return false;
  const body = new URLSearchParams({ secret: e.TURNSTILE_SECRET, response: String(token).slice(0, 2048) });
  if (ip) body.set("remoteip", ip);
  try {
    const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body });
    const v = await r.json();
    return v.success === true && v.hostname === new URL(site).hostname;
  } catch {
    return false;
  }
}

const escape = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

export function alertEmail(q, e) {
  const to = String(e.ENQUIRY_ALERT_TO || "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => EMAIL.test(s))
    .map((email) => ({ email }));
  const lines = [
    "Name: " + q.name,
    "Email: " + q.email,
    "Phone: " + (q.phone || "not given"),
    "Suburb: " + q.suburb,
    "",
    q.comments,
  ];
  return {
    sender: { email: e.ENQUIRY_FROM, name: "Furnell Strinati website" },
    to,
    replyTo: { email: q.email, name: q.name },
    subject: "New enquiry: " + q.name + ", " + q.suburb,
    textContent: lines.join("\n"),
    htmlContent: "<pre style=\"font:15px/1.5 Helvetica,Arial,sans-serif;white-space:pre-wrap\">" + escape(lines.join("\n")) + "</pre>",
  };
}

export function confirmationEmail(q, e) {
  const first = q.name.split(" ")[0];
  const text = [
    "Hi " + first + ",",
    "",
    "Thanks for your enquiry about the Foldaway Office. We've got your details and will be in touch to arrange a consultation.",
    "",
    "If you'd like to add photos or measurements of your space, just reply to this email.",
    "",
    "Furnell Strinati",
  ].join("\n");
  return {
    sender: { email: e.ENQUIRY_FROM, name: "Furnell Strinati" },
    to: [{ email: q.email, name: q.name }],
    subject: "We've received your Foldaway Office enquiry",
    textContent: text,
    htmlContent: "<pre style=\"font:15px/1.5 Helvetica,Arial,sans-serif;white-space:pre-wrap\">" + escape(text) + "</pre>",
  };
}

async function brevo(message, e) {
  const r = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": e.BREVO_API_KEY, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify(message),
  });
  return r.ok;
}

// save(row) writes the response row through Studio's Durable Object and returns a Response.
export async function enquire(r, e, save, wait = (p) => p) {
  if (r.method === "OPTIONS")
    return r.headers.get("origin") === site ? cors(new Response(null, { status: 204 })) : new Response(null, { status: 403 });
  if (r.method !== "POST" || r.headers.get("origin") !== site || !String(r.headers.get("content-type")).startsWith("application/json"))
    return reply({ error: "Denied" }, 403);
  const raw = await r.text();
  if (raw.length > LIMIT) return reply({ error: "Too large" }, 413);
  let d;
  try {
    d = JSON.parse(raw);
  } catch {
    return reply({ error: "Invalid request" }, 400);
  }
  // A hidden field people never see; bots fill it. Accept quietly and keep nothing.
  if (d && d.website) return reply({ ok: true });
  const { enquiry, problems } = cleanEnquiry(d);
  if (problems.length) return reply({ error: "Check your " + problems.join(", ") + ".", fields: problems }, 422);
  if (!(await human(d.token, r.headers.get("cf-connecting-ip"), e)))
    return reply({ error: "We couldn't confirm the spam check. Please try again." }, 403);
  const saved = await save(responseRow(enquiry));
  if (!saved.ok) return reply({ error: "We couldn't save your enquiry just now. Please try again or use the Google Form." }, 503);
  if (e.BREVO_API_KEY && e.ENQUIRY_FROM) {
    const sends = [];
    if (e.ENQUIRY_ALERT_TO) sends.push(brevo(alertEmail(enquiry, e), e));
    if (e.ENQUIRY_CONFIRM === "on") sends.push(brevo(confirmationEmail(enquiry, e), e));
    await wait(Promise.allSettled(sends));
  }
  return reply({ ok: true });
}
