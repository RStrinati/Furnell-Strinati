export const origin = "https://furnell-strinati.r-strinati.workers.dev";
export const owner = "strinatidesign@gmail.com";
const issuer = "https://muddy-glade-0d08.cloudflareaccess.com";
const utf = new TextEncoder(),
  decode = (s) =>
    Uint8Array.from(
      atob(
        s
          .replaceAll("-", "+")
          .replaceAll("_", "/")
          .padEnd(Math.ceil(s.length / 4) * 4, "="),
      ),
      (c) => c.charCodeAt(0),
    );
const encode = (b) =>
  btoa(String.fromCharCode(...new Uint8Array(b)))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
const json = (s) => JSON.parse(new TextDecoder().decode(decode(s)));
let keys,
  until = 0;
export async function founder(request, env, diagnostic = {}) {
  try {
    diagnostic.step = "assertion";
    const jwt =
      request.headers.get("Cf-Access-Jwt-Assertion") ||
      request.headers
        .get("Cookie")
        ?.match(/(?:^|;\s*)CF_Authorization=([\w.-]+)/)?.[1];
    if (!jwt) return;
    const parts = jwt.split(".");
    if (parts.length !== 3 || !env.ACCESS_AUD) return;
    diagnostic.step = "format";
    const [a, b, c] = parts,
      h = json(a),
      p = json(b),
      now = Date.now() / 1000;
    diagnostic.step = "issuer";
    if (h.alg !== "RS256" || !h.kid || p.iss !== issuer) return;
    diagnostic.step = "audience";
    if (![p.aud].flat().includes(env.ACCESS_AUD)) return;
    diagnostic.step = "session";
    if (
      p.type !== "app" ||
      !Number.isFinite(p.exp) ||
      p.exp <= now ||
      p.nbf > now ||
      p.iat > now + 30 ||
      !p.sub ||
      ![owner, "patrick.furnell@hotmail.co.uk"].includes(p.email)
    )
      return;
    diagnostic.step = "certificates";
    if (now >= until || !keys?.some((k) => k.kid === h.kid)) {
      keys = (
        await (
          await fetch(issuer + "/cdn-cgi/access/certs", { redirect: "manual" })
        ).json()
      ).keys;
      until = now + 300;
    }
    diagnostic.step = "key";
    const key = await crypto.subtle.importKey(
      "jwk",
      keys.find((k) => k.kid === h.kid),
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["verify"],
    );
    diagnostic.step = "signature";
    if (
      await crypto.subtle.verify(
        "RSASSA-PKCS1-v1_5",
        key,
        decode(c),
        utf.encode(a + "." + b),
      )
    )
      return p.email;
  } catch {}
}
export function check(ok, message = "Invalid request", status = 400) {
  if (!ok) throw Object.assign(Error(message), { status });
}
export function endpoint(path) {
  if (path.startsWith("sheets/v4/spreadsheets/"))
    return ["Sheets", "https://sheets.googleapis.com/" + path.slice(7)];
  if (path.startsWith("calendar/v3/calendars/"))
    return ["Calendar", "https://www.googleapis.com/" + path];
  if (/^(upload\/)?drive\/v3\/files(?:\?|$)/.test(path))
    return ["Drive", "https://www.googleapis.com/" + path];
  check(false, "Unsupported Google operation");
}
export async function google(storage, e, req, email) {
  const url = new URL(req.url),
    callback = origin + "/auth/google/callback";
  const token = async (args) => {
    const res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      body: new URLSearchParams({
        ...args,
        client_id: e.GOOGLE_CLIENT_ID,
        client_secret: e.GOOGLE_CLIENT_SECRET,
      }),
    });
    check(res.ok, "Reconnect the studio Google account", 428);
    return res.json();
  };
  if (url.pathname.startsWith("/auth/")) {
    check(
      email === owner && req.method === "GET",
      "Only Rico can connect Google",
      403,
    );
    if (url.pathname === "/auth/google") {
      const state = crypto.randomUUID(),
        verifier = encode(crypto.getRandomValues(new Uint8Array(48)));
      await storage.put("oauth", {
        state,
        verifier,
        expires: Date.now() + 600000,
      });
      const query = new URLSearchParams({
        client_id: e.GOOGLE_CLIENT_ID,
        redirect_uri: callback,
        response_type: "code",
        access_type: "offline",
        prompt: "consent",
        login_hint: owner,
        state,
        code_challenge_method: "S256",
        code_challenge: encode(
          await crypto.subtle.digest("SHA-256", utf.encode(verifier)),
        ),
        scope:
          "openid email https://www.googleapis.com/auth/spreadsheets https://www.googleapis.com/auth/calendar.events.owned https://www.googleapis.com/auth/drive.file",
      });
      return new Response(null, {
        status: 302,
        headers: {
          Location: "https://accounts.google.com/o/oauth2/v2/auth?" + query,
          "Set-Cookie":
            "__Host-fs=" +
            state +
            "; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600",
        },
      });
    }
    const s = await storage.get("oauth");
    check(
      url.pathname === "/auth/google/callback" &&
        s?.expires > Date.now() &&
        s.state === url.searchParams.get("state") &&
        req.headers
          .get("cookie")
          ?.split(/; */)
          .includes("__Host-fs=" + s.state),
      "Expired or invalid Google callback",
      403,
    );
    await storage.delete("oauth");
    const t = await token({
      grant_type: "authorization_code",
      code_verifier: s.verifier,
      code: url.searchParams.get("code"),
      redirect_uri: callback,
    });
    const me = await (
      await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
        headers: { Authorization: "Bearer " + t.access_token },
      })
    ).json();
    check(
      me.email_verified === true && me.email === owner && t.refresh_token,
      "Connect the designated studio account with offline access",
      403,
    );
    await seal(t.refresh_token);
    return new Response(null, {
      status: 303,
      headers: {
        Location: origin + "/",
        "Set-Cookie":
          "__Host-fs=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0",
      },
    });
  }
  async function key() {
    check(e.GOOGLE_CLIENT_SECRET, "Missing Google configuration", 503);
    return crypto.subtle.importKey(
      "raw",
      await crypto.subtle.digest(
        "SHA-256",
        utf.encode("FS token v1:" + e.GOOGLE_CLIENT_SECRET),
      ),
      "AES-GCM",
      false,
      ["encrypt", "decrypt"],
    );
  }
  async function seal(value) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    await storage.put("refresh", {
      iv,
      data: await crypto.subtle.encrypt(
        { name: "AES-GCM", iv },
        await key(),
        utf.encode(value),
      ),
    });
  }
  const r = await storage.get("refresh");
  check(r, "Connect Google to load projects", 428);
  const refresh_token = new TextDecoder().decode(
    await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: r.iv },
      await key(),
      r.data,
    ),
  );
  const t = await token({ grant_type: "refresh_token", refresh_token });
  if (t.refresh_token) await seal(t.refresh_token);
  return async (path, method = "GET", data, headers = {}) => {
    const [service, target] = endpoint(path);
    const res = await fetch(target, {
      method,
      redirect: "manual",
      headers: {
        Authorization: "Bearer " + t.access_token,
        "Content-Type": "application/json",
        ...headers,
      },
      body: typeof data === "string" ? data : JSON.stringify(data),
    });
    if (!res.ok) {
      const detail = await res.json().catch(() => null);
      const reason = detail?.error?.details?.find((d) => d.reason)?.reason;
      const hint =
        reason === "SERVICE_DISABLED"
          ? "Enable the API in the Studio Google Cloud project."
          : reason === "ACCESS_TOKEN_SCOPE_INSUFFICIENT"
            ? "Reconnect Google and approve the requested permissions."
            : res.status === 404
              ? "Check the linked record and account access."
              : "Check the Studio account permissions.";
      check(
        false,
        "Google " + service + " (" + res.status + "). " + hint,
        reason === "ACCESS_TOKEN_SCOPE_INSUFFICIENT" ? 428 : 502,
      );
    }
    return res.status === 204 ? {} : res.json();
  };
}
