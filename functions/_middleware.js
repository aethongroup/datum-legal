// Request-time CSP.
// Every script hash is computed from the exact body being served, so a copy
// change can never leave a stale hash behind. Cached per body digest.
const CACHE = new Map();
const CACHE_MAX = 64;
const EXEC_TYPES = new Set(["", "text/javascript", "application/javascript", "module", "text/ecmascript", "application/ecmascript"]);

function b64(bytes) {
  let s = "";
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
  return btoa(s);
}

async function digest(bytes) {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
}

function inlineScripts(body) {
  const out = [];
  const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(body))) {
    const attrs = m[1] || "";
    if (/\bsrc\s*=/i.test(attrs)) continue;
    const t = /\btype\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(attrs);
    const type = t ? (t[1] ?? t[2] ?? t[3] ?? "").trim().toLowerCase() : "";
    if (!EXEC_TYPES.has(type)) continue;
    out.push(m[2]);
  }
  return out;
}

async function buildCsp(body) {
  const enc = new TextEncoder();
  const hashes = [];
  for (const s of inlineScripts(body)) hashes.push("'sha256-" + b64(await digest(enc.encode(s))) + "'");
  const needsEval = /\beval\s*\(|new\s+Function\s*\(/.test(body);
  const scriptSrc = ["'self'", ...hashes, ...(needsEval ? ["'unsafe-eval'"] : [])].join(" ");
  return [
    "default-src 'self'",
    "script-src " + scriptSrc,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "media-src 'self' blob:",
    "frame-src 'self'",
    "worker-src 'self' blob:",
    "connect-src 'self' https:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self'",
  ].join("; ");
}

async function withCsp(response) {
  const ct = response.headers.get("content-type") || "";
  if (!ct.includes("text/html")) return response;
  const body = await response.text();
  const enc = new TextEncoder();
  const key = b64(await digest(enc.encode(body)));
  let csp = CACHE.get(key);
  if (!csp) {
    csp = await buildCsp(body);
    if (CACHE.size >= CACHE_MAX) CACHE.delete(CACHE.keys().next().value);
    CACHE.set(key, csp);
  }
  const headers = new Headers(response.headers);
  headers.set("content-security-policy", csp);
  headers.delete("content-length");
  return new Response(body, { status: response.status, statusText: response.statusText, headers });
}

export { withCsp };

/* The document declares its language, not just its sections.
 *
 * Both languages ship in the same bytes: an English section and an Arabic one, and a stylesheet rule
 * that hides whichever does not match html[dir]. That rule only works once dir is right, and dir was
 * only ever set by a client script - so the served document said lang="en" dir="ltr" for every reader,
 * and the first h1 in it was "Nur privacy" on a page whose body was Arabic. A store reviewer reading
 * the page before its script ran saw an Arabic policy whose first line was English (measured
 * 2026-12-12 on datum-legal.pages.dev/nur/privacy?lang=ar).
 *
 * So the request's own language decides the document's attributes, here, before anything runs. The
 * client script still flips them when someone switches language in place; this only makes the served
 * document say what it is.
 */
const ARABIC = /[?&]lang=ar(?:&|=|$)/i;

function declareLanguage(html, arabic) {
  if (!arabic) return html;
  return html.replace(/<html lang="en" dir="ltr">/i, '<html lang="ar" dir="rtl">');
}

export async function onRequest(context) {
  const res = await context.next();
  const ct = res.headers.get("content-type") || "";
  if (!ct.includes("text/html")) return withCsp(res);
  const arabic = ARABIC.test(new URL(context.request.url).search);
  if (!arabic) return withCsp(res);
  /* Read the body once, declare the language, then let withCsp compute its hashes over the bytes that
     are actually served - the same order the CSP needs, since a rewritten body is a new digest. */
  const body = await res.text();
  const headers = new Headers(res.headers);
  headers.delete("content-length");
  return withCsp(new Response(declareLanguage(body, true), { status: res.status, statusText: res.statusText, headers }));
}
