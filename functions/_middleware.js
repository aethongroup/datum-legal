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

export async function onRequest(context) {
  return withCsp(await context.next());
}
