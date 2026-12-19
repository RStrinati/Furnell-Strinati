import { founder, google, origin, check, owner } from "./auth.mjs";
import { operations } from "./operations.mjs";
import { client } from "./client.mjs";
import { enquire } from "./enquire.mjs";
function secure(response) {
  const r = new Response(response.body, response);
  r.headers.set("Cache-Control", "private, no-store");
  r.headers.set("Referrer-Policy", "no-referrer");
  r.headers.set("X-Content-Type-Options", "nosniff");
  r.headers.set(
    "Content-Security-Policy",
    "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; frame-src 'self' blob:; frame-ancestors 'self'; base-uri 'none'; form-action 'self'",
  );
  return r;
}
export class Studio {
  constructor(ctx, env) {
    this.store = ctx.storage;
    this.env = env;
    this.tail = Promise.resolve();
  }
  fetch(req) {
    const task = this.tail.then(async () => {
      const path = new URL(req.url).pathname;
      // Client quotation links: no Google access and no founder identity.
      if (path.startsWith("/q/"))
        try {
          return await client(this.store, path, req.method, req.method === "POST" ? await req.json() : null);
        } catch (err) {
          return Response.json({ error: err.status ? err.message : "Something went wrong. Please try again." }, { status: err.status || 500 });
        }
      try {
        const email = req.headers.get("x-studio-user");
        const api = await google(this.store, this.env, req, email);
        if (api instanceof Response) return api;
        const result = await operations(
          api,
          this.store,
          this.env,
          new URL(req.url).pathname.slice(4),
          req.method === "POST" ? await req.json() : {},
          email,
        );
        return result instanceof Response ? result : Response.json(result);
      } catch (err) {
        return Response.json(
          {
            error: err.status
              ? err.message
              : "Studio unavailable. Reload and check the Google connection.",
          },
          { status: err.status || 500 },
        );
      }
    });
    this.tail = task.catch(() => {});
    return task;
  }
}
function send(e, r, user) {
  const h = new Headers(r.headers);
  h.set("x-studio-user", user);
  h.delete("Cf-Access-Jwt-Assertion");
  return e.STUDIO.get(e.STUDIO.idFromName("operations")).fetch(
    new Request(r, { headers: h }),
  );
}
export default {
  async fetch(r, e) {
    const u = new URL(r.url),
      p = u.pathname;
    // Client quotation links are the only routes outside Cloudflare Access:
    // an unguessable token per quotation, turned on and off in Studio.
    // The client page's 3D viewer and three.js, the only static files outside Access.
    const asset = /^\/q\/v\/(model3d\.js|vendor\/(three\.core|three\.module|OrbitControls)\.js)$/.exec(p);
    if (u.origin === origin && asset)
      return r.method === "GET" ? secure(await e.ASSETS.fetch(origin + "/" + asset[1])) : secure(new Response("Denied", { status: 403 }));
    if (u.origin === origin && /^\/q\/[0-9a-f]{64}(\/(pdf|image|accept|model|drawings))?$/.test(p)) {
      const post = p.endsWith("/accept");
      if (
        post
          ? r.method !== "POST" || r.headers.get("origin") !== origin || r.headers.get("content-type") !== "application/json"
          : r.method !== "GET"
      )
        return secure(new Response("Denied", { status: 403 }));
      if (post && (await r.clone().arrayBuffer()).byteLength > 4000) return secure(new Response("Too large", { status: 413 }));
      const h = new Headers({ "content-type": "application/json" });
      return secure(
        await e.STUDIO.get(e.STUDIO.idFromName("operations")).fetch(
          new Request(origin + p, { method: r.method, headers: h, body: post ? await r.text() : null }),
        ),
      );
    }
    // The website's enquiry form (see worker/enquire.mjs). Needs its own
    // Cloudflare Access Bypass application for the path /enquire.
    if (u.origin === origin && p === "/enquire")
      return enquire(r, e, (row) =>
        send(
          e,
          new Request(origin + "/api/enquire", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ row }),
          }),
          owner,
        ),
      );
    const diagnostic = { step: "hostname" };
    const user = u.origin === origin && (await founder(r, e, diagnostic));
    if (!user)
      return secure(
        new Response("Studio sign-in failed. Check: " + diagnostic.step, {
          status: 403,
        }),
      );
    if (p.startsWith("/api/") || p.startsWith("/auth/")) {
      const read =
        /^\/(auth\/google(\/callback)?|api\/(jobs|project\/K-\d+|(pdf|estimate|cnc|parts|guide|saw|order)\/K-\d+\/K-\d+-R\d+|invoice\/K-\d+\/K-\d+-I\d+|variation\/K-\d+\/K-\d+-V\d+|file\/K-\d+\/[0-9a-f]{64}))$/.test(
          p,
        );
      if (
        read
          ? r.method !== "GET"
          : r.method !== "POST" ||
            r.headers.get("origin") !== origin ||
            r.headers.get("content-type") !== "application/json" ||
            r.headers.get("x-studio") !== "1"
      )
        return secure(new Response("Denied", { status: 403 }));
      // Designs may carry an imported DXF (stored up to 1.9 MB).
      const cap = /^\/api\/(design|upload)\/K-\d+$/.test(p) ? 2_500_000 : 60000;
      if (!read && (await r.clone().arrayBuffer()).byteLength > cap)
        return secure(new Response("Too large", { status: 413 }));
      return secure(await send(e, r, user));
    }
    if (
      [
        "/quote.html",
        "/foldaway.html",
        "/studio",
        "/studio/",
        "/studio/index.html",
        "/studio/quote.html",
        "/studio/foldaway.html",
      ].includes(p)
    )
      return secure(Response.redirect(origin + "/", 302));
    if (
      ![
        "/",
        "/home.html",
        "/app.js",
        "/style.css",
        "/cabinet.html",
        "/flow.css",
        "/flow.js",
        "/calculator.js",
        "/geometry.js",
        "/call.js",
        "/call.css",
        "/rules.js",
        "/view3d.js",
        "/model3d.js",
        "/fs_studio_export.rbz",
        "/vendor/three.core.js",
        "/vendor/three.module.js",
        "/vendor/OrbitControls.js",
      ].includes(p)
    )
      return new Response("Not found", { status: 404 });
    return secure(
      await e.ASSETS.fetch(origin + (p === "/" ? "/home.html" : p)),
    );
  },
  async scheduled(_, e) {
    if (e.REGISTER_FORMS === "on") {
      const r = await send(
        e,
        new Request(origin + "/api/sync", { method: "POST", body: "{}" }),
        owner,
      );
      check(r.ok, "Registration failed");
    }
  },
};
