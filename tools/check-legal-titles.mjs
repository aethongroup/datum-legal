/* Every legal page's tab title must name the product whose path it is under, in both languages,
 * and must name nothing that is not in the registry.
 *
 * Why this exists: on 2026-12-11 Nur's privacy and terms pages announced themselves as IDENT in the
 * browser tab - right Arabic, right heading, wrong product - because the title was a literal copied
 * from the first pair that was written. Third template placeholder to surface wearing another
 * product's name, so the assertion is a script rather than a reading.
 *
 * It asserts in both directions, because either one alone has a blind spot:
 *
 *   1. path -> title. For every product directory and both pages, in both languages, the title the
 *      page resolves for its own path must be exactly the registry template for the product that
 *      prefix belongs to. A page resolving another product's name fails here.
 *   2. title -> registry. Whatever a resolved title says around the fixed template text must be a
 *      name in the registry. This is the direction that catches a retired name - SENTRIX, or the
 *      old company name - without anyone maintaining a list of banned strings: a name that is not
 *      in the registry cannot be a title, however it got there.
 *
 * It also refuses a page that writes its own title literal, because that is the shape the defect
 * came back in, and checks the static <title> in the document, which is what a crawler reads and
 * what a person sees before the script runs.
 *
 *   exit 0  every page names its own product in both languages, from the registry
 *   exit 1  a page names another product, carries a title literal, or names something unknown
 *   exit 3  could not run (no registry, no pages, or the registry would not load)
 *
 * usage: node tools/check-legal-titles.mjs [root]
 */
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const ROOT = resolve(process.argv[2] || join(dirname(fileURLToPath(import.meta.url)), ".."));
const SHARED = join(ROOT, "legal-title.js");

if (!existsSync(SHARED)) {
  console.log("LEGAL TITLES COULD NOT RUN: legal-title.js is missing, so nothing could be resolved");
  process.exit(3);
}

const sandbox = { window: {} };
vm.createContext(sandbox);
try {
  vm.runInContext(readFileSync(SHARED, "utf8"), sandbox, { filename: "legal-title.js" });
} catch (e) {
  console.log("LEGAL TITLES COULD NOT RUN: legal-title.js threw: " + (e && e.message));
  process.exit(3);
}
const legalTitle = sandbox.window.legalTitle;
const PRODUCTS = sandbox.window.legalTitleProducts;
const TEMPLATES = sandbox.window.legalTitleTemplates;
if (typeof legalTitle !== "function" || !Array.isArray(PRODUCTS) || !TEMPLATES) {
  console.log("LEGAL TITLES COULD NOT RUN: legal-title.js did not define legalTitle(), legalTitleProducts and legalTitleTemplates");
  process.exit(3);
}

const registryNames = new Set(PRODUCTS.map((p) => p.name));
const byPrefix = new Map();
for (const p of PRODUCTS) {
  if (byPrefix.has(p.prefix)) {
    console.log(`LEGAL TITLES COULD NOT RUN: two registry entries share the prefix "${p.prefix}"`);
    process.exit(3);
  }
  byPrefix.set(p.prefix, p);
}

const PAGES = Object.keys(TEMPLATES);

/* The tree is enumerated, not listed. Every .html file under a product directory is a page, and a
   page's path has to resolve to a registry entry - so a directory for a product that is not DATUM's
   turns this red because /kelmo/privacy resolves to nothing, not because somebody remembered to ban
   the word. The rule is structural: a product page lives under a product directory, so only files
   below the root are pages. The root's own index.html and 404.html are the shell, and the shell is
   skipped by depth rather than by name, which is the same reason no name list is needed here. */
const SKIP_DIRS = new Set([".git", ".github", ".wrangler", "node_modules", "functions", "tools"]);
function walk(dir, rel) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    if (SKIP_DIRS.has(entry)) continue;
    const abs = join(dir, entry);
    const relPath = rel ? rel + "/" + entry : entry;
    const st = statSync(abs);
    if (st.isDirectory()) out.push(...walk(abs, relPath));
    else if (entry.endsWith(".html")) out.push(relPath);
  }
  return out;
}
const allPages = walk(ROOT, "");
if (!allPages.length) {
  console.log("LEGAL TITLES COULD NOT RUN: the tree holds no .html files");
  process.exit(3);
}
const pagePaths = allPages.map((f) => "/" + f.replace(/\.html$/, "").replace(/(^|\/)index$/, "$1"));
const products = [...new Set(allPages.filter((f) => f.includes("/")).map((f) => f.split("/")[0]))];
if (!products.length) {
  console.log("LEGAL TITLES COULD NOT RUN: no page sits under a product directory");
  process.exit(3);
}

const problems = [];
let checked = 0;

for (const relPath of allPages) {
  /* A page below the root is a product page; its path is what the browser will ask for. */
  if (!relPath.includes("/")) continue;
  checked++;
  const segs = relPath.replace(/\.html$/, "").split("/");
  const urlPath = "/" + segs.join("/");
  const entry = byPrefix.get(segs[0]);
  const page = segs[segs.length - 1];

  /* Direction 1, at the level of paths: every page's path must resolve to a registry entry. This is
     what turns a directory for a product that is not DATUM's red without a list of names to keep in
     step - the path resolves to nothing, and a page whose title cannot be derived is a page that
     will keep whatever title it carries. */
  if (!entry) {
    problems.push(`${relPath}: its path ${urlPath} resolves to no registry entry, so this page cannot derive a title - a directory here is a product this site does not serve`);
    continue;
  }
  if (!TEMPLATES[page]) {
    problems.push(`${relPath}: its path ${urlPath} names no known page type (${Object.keys(TEMPLATES).join(", ")}), so no title can be derived`);
    continue;
  }

  const html = readFileSync(join(ROOT, relPath), "utf8");

  /* Direction 0: a page that writes its own title is the defect's shape, whatever it says today.
     Its two strings are still read and named, because "this page carries a literal" is a weaker
     report than "this page says IDENT and it is Nur's" - and the second is what happened. */
  const lit = /document\.title\s*=\s*ar\s*\?\s*(["'])([^"']*)\1\s*:\s*(["'])([^"']*)\3/.exec(html)
    || /document\.title\s*=\s*(["'])([^"']*)\1/.exec(html);
  if (lit) {
    const said = lit[4] !== undefined
      ? [{ lang: "ar", text: lit[2] }, { lang: "en", text: lit[4] }]
      : [{ lang: "en", text: lit[2] }];
    const wrong = said.filter((x) => !x.text.includes(entry.name));
    if (wrong.length) {
      problems.push(`${relPath}: writes its own title literal, and it says ${wrong.map((w) => `${w.lang} "${w.text}"`).join(" and ")} - not ${entry.name}`);
    } else {
      problems.push(`${relPath}: writes its own title literal, which is how a copied product name comes back`);
    }
    continue;
  }
  if (!/legal-title\.js/.test(html)) {
    problems.push(`${relPath}: does not load legal-title.js, so its title cannot follow its path`);
    continue;
  }

  for (const ar of [false, true]) {
    const lang = ar ? "ar" : "en";
    const title = legalTitle(urlPath, ar);
    if (!title) {
      problems.push(`${relPath} (${lang}): resolved no title for its own path`);
      continue;
    }
    const tpl = TEMPLATES[page][lang];
    const expected = tpl.pre + entry.name + tpl.post;
    if (title !== expected) {
      problems.push(`${relPath} (${lang}): resolved "${title}", expected "${expected}"`);
      continue;
    }
    /* Direction 2: the variable part must be a registry name. Taken from the title itself rather
       than from the registry, so this reads what a person would read. */
    let said = title;
    if (tpl.pre && said.startsWith(tpl.pre)) said = said.slice(tpl.pre.length);
    if (tpl.post && said.endsWith(tpl.post)) said = said.slice(0, -tpl.post.length);
    if (!registryNames.has(said)) {
      problems.push(`${relPath} (${lang}): resolved "${title}", whose product name "${said}" is not in the registry`);
    }
  }

  /* The document's own static title: what a crawler reads, and what shows before the script runs. */
  const stat = /<title>([^<]*)<\/title>/i.exec(html);
  if (!stat) {
    problems.push(`${relPath}: carries no static <title>`);
  } else if (!stat[1].includes(entry.name)) {
    problems.push(`${relPath}: static <title> is "${stat[1]}", which does not name ${entry.name}`);
  } else {
    for (const other of registryNames) {
      if (other !== entry.name && stat[1].includes(other)) {
        problems.push(`${relPath}: static <title> "${stat[1]}" also names ${other}`);
      }
    }
  }
}

if (problems.length) {
  console.log(`LEGAL TITLES FAILED: ${problems.length} problem(s) across ${checked} page(s)`);
  for (const p of problems) console.log("  " + p);
  process.exit(1);
}
console.log(`LEGAL TITLES OK: ${checked} page(s) under ${products.length} product(s), both languages, each naming its own product from the registry (${products.join(", ")})`);
process.exit(0);
