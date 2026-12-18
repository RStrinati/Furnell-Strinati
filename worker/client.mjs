import "../dist/geometry.js";
import { build } from "../dist/engines.mjs";
import { check } from "./auth.mjs";
import { records } from "./records.mjs";
import { readFlow, depositRate } from "./flow.mjs";
import { pdf } from "./quote.mjs";
import { read } from "./blobs.mjs";
// The client's view of one quotation, reached by an unguessable link that a
// founder turns on in Studio. It shows that quotation only: a drawing of the
// quoted design (or the picture attached to a custom estimate), the price,
// the options to tick, and an accept form. Accepting records the client's
// choice for the founders to confirm; it does not change the job.
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
const aud = (v) => "$" + (+v).toLocaleString("en-AU", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const r2 = (v) => Math.round(v * 100) / 100;
const html = (body, status = 200) =>
  new Response(body, {
    status,
    headers: { "Content-Type": "text/html; charset=utf-8", "X-Robots-Tag": "noindex, nofollow" },
  });
const STYLE =
  "<style>*{box-sizing:border-box}body{margin:0;background:#f6f4ee;color:#242522;font:16px/1.5 Arial,sans-serif}" +
  "main{max-width:860px;margin:auto;padding:28px 20px 60px}header{display:flex;justify-content:space-between;align-items:baseline;border-bottom:1px solid #b9bab5;padding-bottom:14px}" +
  "header b{font-size:22px;letter-spacing:-1px}h1{font-size:clamp(28px,5vw,44px);font-weight:400;letter-spacing:-.04em;margin:22px 0 4px}" +
  "small,.muted{color:#6b7068}section{background:white;padding:20px;margin:18px 0}figure{margin:0}figure svg,figure img{width:100%;height:auto;display:block}" +
  ".views{display:grid;grid-template-columns:1fr 1fr;gap:12px}.views figcaption{font-size:13px;color:#6b7068;text-align:center}" +
  ".row{display:flex;justify-content:space-between;gap:12px;padding:7px 0;border-bottom:1px solid #ece9e1}.row b{white-space:nowrap}" +
  "label.opt{display:flex;gap:10px;align-items:center;padding:9px 0;border-bottom:1px solid #ece9e1;cursor:pointer}label.opt span{flex:1}" +
  ".total{background:#242522;color:#f6f4ee;padding:18px 20px;font-size:20px;display:flex;justify-content:space-between}" +
  "input[type=text]{width:100%;padding:10px;font:inherit;border:1px solid #b9bab5}button{font:inherit;padding:12px 18px;border:0;background:#805438;color:white;cursor:pointer}" +
  "button:disabled{opacity:.5}.flag{background:#f2dcbf;padding:12px}.ok{background:#dfe9df;padding:12px}a{color:inherit}" +
  "@media(max-width:600px){.views{grid-template-columns:1fr}}</style>";
const page = (title, body) =>
  '<!doctype html><html lang="en-AU"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
  '<meta name="robots" content="noindex, nofollow"><title>' + esc(title) + " · Furnell Strinati</title>" + STYLE +
  "<main><header><b>F/S &nbsp;Furnell Strinati</b><small>Design &amp; joinery · Melbourne</small></header>" + body + "</main></html>";
const closed = (why) =>
  html(page("Quotation", "<h1>This link is not active</h1><p>" + esc(why) + "</p><p>Please contact Furnell Strinati for an up-to-date link.</p>"), 404);
// Look up a link and its quotation. Returns null with a reason when the client should not see it.
function lookup(db, token) {
  const s = /^[0-9a-f]{64}$/.test(token) ? db.shared(token) : null;
  if (!s || s.revoked) return { why: "This quotation link has been turned off or does not exist." };
  const cells = db.quote(s.ref);
  if (!cells?.[13]) return { why: "This quotation is no longer available." };
  const snap = JSON.parse(cells[13]),
    newer = db.quotes(s.id).some((q) => Number(q[1]) > snap.rev && (q[5] === "Issued" || s.test));
  if (newer) return { why: "This quotation has been replaced by a newer one." };
  const row = db.project(s.id),
    flow = readFlow(row?.[5]),
    r = snap.rates || {},
    validity = Number.isFinite(+r.validity) && r.validity !== "" ? +r.validity : 30,
    valid = new Date(Date.parse(snap.date) + validity * 864e5).toISOString().slice(0, 10),
    options = snap.design?.kind === "estimate" ? snap.design.cost.options : [];
  return { s, snap, issued: cells[5] === "Issued", flow, valid, options, expired: new Date().toISOString().slice(0, 10) > valid };
}
// Drawing of the quoted F/S 02 design, open and closed, from its frozen layout.
function drawing(snap) {
  try {
    const p = snap.design.p,
      m = build(p),
      G = globalThis.FSGeometry,
      g = G.model(p, m.parts),
      flap = m.parts.find((v) => v.name === "Worktop flap");
    return (
      '<div class="views"><figure>' + G.svg(g, false) + "<figcaption>Open</figcaption></figure><figure>" + G.svg(g, true) +
      "<figcaption>Closed</figcaption></figure></div>" +
      (flap?.shape ? '<figure style="max-width:420px;margin:14px auto 0">' + G.plan(flap.shape) + "<figcaption>Worktop from above</figcaption></figure>" : "")
    );
  } catch {
    return "";
  }
}
function view(token, q) {
  const { snap, s, flow, valid, options, expired } = q,
    b = snap.brief,
    gst = snap.rates?.gst || 0,
    done = s.response,
    accepted = flow.accepted?.ref === snap.ref,
    fs02 = b.product === "FS02",
    custom = b.product === "CUSTOM",
    est = custom && snap.design?.kind === "estimate" ? snap.design.cost : null,
    deposit = depositRate(snap.rates);
  // Custom work: the SketchUp model in 3D when there is one, with the attached image as the fallback.
  const still = snap.design?.image ? '<figure><img src="/q/' + token + '/image" alt="' + esc(snap.design.image.name) + '"></figure>' : "";
  const picture = fs02
    ? drawing(snap)
    : snap.design?.model3d
      ? '<div id="m3d" style="height:min(70vh,480px);background:#f3f1ec"></div><p class=muted>Drag to turn the model, scroll or pinch to zoom.</p>' +
        '<noscript>' + still + "</noscript>" +
        '<script type="module">import{showModel}from"/q/v/model3d.js";const h=document.getElementById("m3d");' +
        "showModel(h,location.pathname+'/model').catch(()=>{h.outerHTML=" + JSON.stringify(still || "<p class=muted>The 3D view could not be shown on this device.</p>").replace(/</g, "\\u003c") + "})</script>"
      : still;
  const scope = fs02
    ? [
        ["Overall width", (snap.design.p.left + snap.design.p.centre + snap.design.p.right) + " mm"],
        ["Worktop height", b.desktop + " mm"],
        ...(b.layout && b.layout !== "full" ? [["Layout", { left: "Desk with shelving", right: "Desk with drawers and printer bay", desk: "Desk only" }[b.layout]]] : []),
        ...(b.drawers ? [["Drawers", b.drawers]] : []),
        ...(b.shelves ? [["Shelves", b.shelves]] : []),
        ...(b.trays ? [["Paper dividers", b.trays]] : []),
        ...(b.led ? [["Lighting", "Integrated LED"]] : []),
        ["Material", b.material + (b.finish ? " · " + b.finish : "")],
      ]
    : est
      ? [...est.sections.map((x) => [x.name, aud(x.price)]), ["Material", b.material + (b.finish ? " · " + b.finish : "")]]
      : [["Material", b.material]];
  if (!b.verified) scope.push(["Sizes", "Subject to site measure before manufacture"]);
  const rows = (list) => list.map(([k, v]) => '<div class="row"><span>' + esc(k) + "</span><b>" + esc(v) + "</b></div>").join("");
  const chosen = new Set((done?.options || []).map((o) => o.i));
  const optionList = options.length
    ? "<section><h2>Options</h2><p class=muted>Tick any you would like. The total updates as you choose.</p>" +
      options
        .map(
          (o, i) =>
            '<label class="opt"><input type="checkbox" name="opt" value="' + i + '" data-price="' + o.price + '"' +
            (chosen.has(i) ? " checked" : "") + (done || accepted ? " disabled" : "") + "><span>" +
            esc(o.name) + (o.qty !== 1 && o.code !== "ALLOW" && !o.lengths ?" × " + esc(o.qty) : "") + " <small>· " + esc(o.section) + "</small></span><b>+" +
            aud(o.price * (1 + gst)) + "</b></label>",
        )
        .join("") +
      "</section>"
    : "";
  const status = accepted
    ? '<p class="ok">Accepted. Thank you. We will be in touch about the next steps.</p>'
    : done
      ? '<p class="ok">Thank you, ' + esc(done.name) + ". You accepted this quotation on " + esc(done.at.slice(0, 10)) + " for " + aud(done.total) +
        ". We will confirm and send the deposit invoice. To change anything, please contact us.</p>"
      : expired
        ? '<p class="flag">This quotation expired on ' + esc(valid) + ". Please contact us for an updated price.</p>"
        : "";
  const form =
    accepted || done || expired
      ? ""
      : '<section><h2>Accept this quotation</h2><form id="accept"><p><label>Your full name<br><input type="text" name="name" maxlength="80" required autocomplete="name"></label></p>' +
        '<p><label><input type="checkbox" name="agree" required> I accept this quotation' + (options.length ? " with the options ticked above" : "") +
        ", and a " + Math.round(deposit * 100) + "% deposit on acceptance with the balance on installation" +
        (b.verified ? "" : ", subject to a site measure before manufacture") + ".</label></p>" +
        '<button>Accept quotation</button> <span id="msg" role="status"></span></form></section>';
  const script =
    "<script>(()=>{const gst=" + gst + ",base=" + snap.amount + ",f=n=>'$'+n.toLocaleString('en-AU',{minimumFractionDigits:2,maximumFractionDigits:2});" +
    "const sum=()=>[...document.querySelectorAll('input[name=opt]:checked')].reduce((a,i)=>a+ +i.dataset.price,0);" +
    "const show=()=>{const t=Math.round((base+sum())*100)/100;document.getElementById('total').textContent=f(t*(1+gst));document.getElementById('before').textContent=f(t)};" +
    "document.addEventListener('change',e=>{if(e.target.name==='opt')show()});show();" +
    "const form=document.getElementById('accept');if(form)form.onsubmit=async e=>{e.preventDefault();const b=form.querySelector('button'),m=document.getElementById('msg');b.disabled=true;m.textContent='Sending…';" +
    "try{const r=await fetch(location.pathname+'/accept',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:form.elements.name.value,agree:form.elements.agree.checked," +
    "options:[...document.querySelectorAll('input[name=opt]:checked')].map(i=>+i.value)})});const j=await r.json();if(!r.ok)throw Error(j.error);location.reload()}" +
    "catch(err){m.textContent=err.message||'Could not send. Please try again.';b.disabled=false}}})()</script>";
  return html(
    page(
      "Quotation " + snap.ref,
      (s.test ? '<p class="flag">Test quotation. Not an offer.</p>' : !q.issued ? '<p class="flag">Draft for discussion. Not yet an offer.</p>' : "") +
        "<h1>" + esc(fs02 ? "F/S 02 Folding workstation" : custom ? "Custom joinery" : "Joinery") + "</h1>" +
        "<p class=muted>Quotation " + esc(snap.ref) + " for " + esc(snap.client) + " · " + esc(snap.date) + " · valid until " + esc(valid) +
        ' · <a href="/q/' + token + '/pdf">PDF</a>' +
        (snap.design?.drawings ? ' · <a href="/q/' + token + '/drawings">Drawings</a>' : "") +
        "</p>" +
        status +
        (picture ? "<section>" + picture + (fs02 ? "<p class=muted>Drawn from the quoted design. Final details are confirmed on site.</p>" : "") + "</section>" : "") +
        "<section><h2>What's included</h2>" + rows(scope) + "</section>" +
        optionList +
        '<div class="total"><span>Total' + (gst ? " incl. GST" : "") + '</span><b id="total">' + aud(snap.amount * (1 + gst)) + "</b></div>" +
        "<p class=muted>Before GST <span id=before>" + aud(snap.amount) + "</span>" + (gst ? "" : " · No GST charged") + "</p>" +
        form +
        script,
    ),
  );
}
// Routes under /q/<token>: the page, its PDF and picture, and the accept form.
export async function client(store, path, method, body) {
  const [, , token, part] = path.split("/"),
    db = records(store),
    q = lookup(db, token || "");
  if (!q.s) return closed(q.why);
  const { snap, s } = q;
  if (method === "GET" && !part) return view(token, q);
  if (method === "GET" && part === "pdf")
    return new Response(pdf(snap, q.issued), { headers: { "Content-Type": "application/pdf", "X-Robots-Tag": "noindex" } });
  if (method === "GET" && part === "image") {
    const img = snap.design?.image,
      f = img && db.file(img.hash),
      m = f && /^data:(image\/(png|jpeg|webp));base64,(.+)$/.exec(f.body);
    if (!m) return new Response("Not found", { status: 404 });
    return new Response(Uint8Array.from(atob(m[3]), (c) => c.charCodeAt(0)), {
      headers: { "Content-Type": m[1], "Cache-Control": "private, max-age=3600" },
    });
  }
  if (method === "GET" && (part === "model" || part === "drawings")) {
    const f = snap.design?.[part === "model" ? "model3d" : "drawings"],
      body = f && read(db, f.hash);
    if (!body) return new Response("Not found", { status: 404 });
    return new Response(body, {
      headers: {
        "Content-Type": part === "model" ? "model/gltf-binary" : "application/pdf",
        ...(part === "drawings" ? { "Content-Disposition": 'inline; filename="' + snap.ref + '-drawings.pdf"' } : {}),
      },
    });
  }
  if (method === "POST" && part === "accept") {
    check(!s.response, "This quotation has already been accepted. Please contact us to change it.", 409);
    check(q.flow.accepted?.ref !== snap.ref, "This quotation has already been accepted.", 409);
    check(!q.expired, "This quotation has expired. Please contact us for an updated price.", 409);
    const name = String(body?.name || "").trim(),
      picks = body?.options;
    check(name.length >= 2 && name.length <= 80, "Please enter your full name.");
    check(body?.agree === true, "Please tick the box to accept.");
    check(
      Array.isArray(picks) && picks.length <= q.options.length && new Set(picks).size === picks.length &&
        picks.every((i) => Number.isInteger(i) && i >= 0 && i < q.options.length),
      "Please check the options.",
    );
    const options = picks.sort((a, b) => a - b).map((i) => ({ i, name: q.options[i].name, price: q.options[i].price, line: q.options[i].line })),
      amount = r2(snap.amount + options.reduce((a, o) => a + o.price, 0)),
      gst = r2(amount * (snap.rates?.gst || 0));
    db.respond(token, { at: new Date().toISOString(), name, options, amount, gst, total: r2(amount + gst) });
    return Response.json({ ok: true });
  }
  return new Response("Not found", { status: 404 });
}
