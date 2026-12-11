/* No credential may be committed to this repository.
 *
 * Why: datum-legal became public on 2026-12-11. Every commit is permanent and world-readable from
 * the moment it is pushed, so the one-off scan that cleared it for publication is not enough - the
 * next commit is the one that matters, and it is made by whoever is in a hurry.
 *
 * It is deliberately narrow. A scanner that cries wolf is a scanner somebody switches off, so it
 * looks for shapes that are a credential and nothing else: the provider prefixes, a PRIVATE KEY
 * block, and an assignment of a long value to a word that means secret. It does not guess at
 * entropy alone, because a 32-character hex account id is not a secret and a check that says it is
 * teaches people to ignore the check.
 *
 *   exit 0  nothing credential-shaped in the tree or in the history
 *   exit 1  something found; the file and line are named
 *   exit 3  could not run (no git, or a git command failed)
 *
 * usage: node tools/check-no-secrets.mjs
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, dirname, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

/* Shapes that are a credential on their own. */
const PATTERNS = [
  ["a GitHub token", /\b(ghp_[A-Za-z0-9]{30,}|gho_[A-Za-z0-9]{30,}|ghu_[A-Za-z0-9]{30,}|ghs_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,})\b/],
  ["an OpenAI-style key", /\bsk-(?:proj-|ant-)?[A-Za-z0-9_-]{20,}\b/],
  ["an AWS access key id", /\bAKIA[0-9A-Z]{16}\b/],
  ["a Slack token", /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/],
  ["a Google API key", /\bAIza[0-9A-Za-z_-]{35}\b/],
  ["a private key block", /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ["a bearer token", /\bBearer\s+[A-Za-z0-9._-]{24,}/]
];

/* A long value assigned to a word that means secret. Narrow on purpose: the word has to be one of
   these, the value has to be long enough to be a key rather than a word, and it has to be quoted. */
const ASSIGNMENT = /\b(password|passwd|secret|token|api[_-]?key|apikey|access[_-]?key|client[_-]?secret|private[_-]?key)\b\s*[:=]\s*["']([^"'\s]{12,})["']/i;

/* Values that look like an assignment but are not a credential: placeholders and obvious prose. */
const BENIGN = /^(?:x{4,}|\*{4,}|\.{3,}|<[^>]*>|\$\{[^}]*\}|%[A-Z_]+%|changeme|placeholder|example|redacted|none|null|true|false)$/i;

const SKIP_DIRS = new Set([".git", "node_modules"]);
function walk(dir, rel) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    if (SKIP_DIRS.has(entry)) continue;
    const abs = join(dir, entry);
    const relPath = rel ? rel + "/" + entry : entry;
    const st = statSync(abs);
    if (st.isDirectory()) out.push(...walk(abs, relPath));
    else if (st.size < 2 * 1024 * 1024) out.push(relPath);
  }
  return out;
}

const findings = [];
let filesScanned = 0;
let bytesScanned = 0;

function scanText(text, where) {
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.length > 20000) continue;
    for (const [what, re] of PATTERNS) {
      if (re.test(line)) findings.push(`${where}:${i + 1}: looks like ${what}`);
    }
    const m = ASSIGNMENT.exec(line);
    if (m && !BENIGN.test(m[2]) && /[A-Za-z]/.test(m[2]) && /\d/.test(m[2])) {
      findings.push(`${where}:${i + 1}: a long value assigned to "${m[1]}" - looks like a credential`);
    }
  }
}

/* The tree, as it will be published. */
let files;
try {
  files = walk(ROOT, "");
} catch (e) {
  console.log("SECRET SCAN COULD NOT RUN: the tree could not be walked: " + (e && e.message));
  process.exit(3);
}
for (const rel of files) {
  let text;
  try {
    text = readFileSync(join(ROOT, rel), "utf8");
  } catch {
    continue; /* binary */
  }
  if (text.includes("\u0000")) continue;
  filesScanned++;
  bytesScanned += text.length;
  scanText(text, rel);
}

/* The history, because a file deleted in the next commit is still public forever. A shallow clone
   has no history to read, and that is said rather than passed over: "scanned 1 commit" and
   "scanned 14" are different claims. */
let commits = 0;
let historyNote = "";
try {
  const count = execFileSync("git", ["rev-list", "--all", "--count"], { cwd: ROOT, encoding: "utf8" }).trim();
  commits = Number(count) || 0;
  if (commits <= 1) {
    historyNote = " (a shallow clone: only the tip was readable, so this is not a history scan)";
  } else {
    const diff = execFileSync("git", ["log", "--all", "-p", "--no-color"], { cwd: ROOT, encoding: "utf8", maxBuffer: 512 * 1024 * 1024 });
    bytesScanned += diff.length;
    scanText(diff, "history");
  }
  const names = execFileSync("git", ["rev-list", "--all", "--objects"], { cwd: ROOT, encoding: "utf8" });
  for (const line of names.split("\n")) {
    const name = line.split(" ").slice(1).join(" ");
    if (!name) continue;
    if (/(^|\/)(\.env|\.env\.[a-z]+|id_rsa|id_ed25519|.*\.pem|.*\.p12|.*\.pfx|.*\.keystore)$/i.test(name)) {
      findings.push(`history: a file named ${name} was committed at some point`);
    }
  }
} catch (e) {
  console.log("SECRET SCAN COULD NOT RUN: git could not be read: " + (e && e.message));
  process.exit(3);
}

if (findings.length) {
  console.log(`SECRET SCAN FAILED: ${findings.length} credential-shaped finding(s)`);
  for (const f of findings) console.log("  " + f);
  process.exit(1);
}
console.log(`SECRET SCAN OK: ${filesScanned} file(s) in the tree and ${commits} commit(s) of history, ${bytesScanned} bytes read${historyNote} - nothing credential-shaped`);
process.exit(0);
