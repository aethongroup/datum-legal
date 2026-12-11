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
const dirs = readdirSync(ROOT).filter((d) => {
  const p = join(ROOT, d);
  return statSync(p).isDirectory() && !d.startsWith(".") && d !== "functions" && d !== "node_modules" && d !== "tools";
});
const products = dirs.filter((d) => PAGES.some((pg) => existsSync(join(ROOT, d, pg + ".html"))));
if (!products.length) {
  console.log("LEGAL TITLES COULD NOT RUN: no product directory holds a privacy.html or terms.html");
  process.exit(3);
}

const problems = [];
let checked = 0;

/* A directory whose pages exist but whose prefix is not in the registry is a page that will keep
   whatever title it carries. Said once, as its own problem. */
for (const product of products) {
  if (!byPrefix.has(product)) {
    problems.push(`${product}/: no registry entry has this path prefix, so its pages cannot derive a title`);
  }
}

for (const product of products) {
  const entry = byPrefix.get(product);
  if (!entry) continue;
  for (const page of PAGES) {
    const file = join(ROOT, product, page + ".html");
    if (!existsSync(file)) continue;
    checked++;
    const html = readFileSync(file, "utf8");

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
        problems.push(`${product}/${page}.html: writes its own title literal, and it says ${wrong.map((w) => `${w.lang} "${w.text}"`).join(" and ")} - not ${entry.name}`);
      } else {
        problems.push(`${product}/${page}.html: writes its own title literal, which is how a copied product name comes back`);
      }
      continue;
    }
    if (!/legal-title\.js/.test(html)) {
      problems.push(`${product}/${page}.html: does not load legal-title.js, so its title cannot follow its path`);
      continue;
    }

    for (const ar of [false, true]) {
      const lang = ar ? "ar" : "en";
      const title = legalTitle(`/${product}/${page}`, ar);
      if (!title) {
        problems.push(`${product}/${page}.html (${lang}): resolved no title for its own path`);
        continue;
      }
      /* Direction 1: exactly the registry's template for this product. */
      const tpl = TEMPLATES[page][lang];
      const expected = tpl.pre + entry.name + tpl.post;
      if (title !== expected) {
        problems.push(`${product}/${page}.html (${lang}): resolved "${title}", expected "${expected}"`);
        continue;
      }
      /* Direction 2: the variable part must be a registry name. Taken from the title itself rather
         than from the registry, so this reads what a person would read. */
      let said = title;
      if (tpl.pre && said.startsWith(tpl.pre)) said = said.slice(tpl.pre.length);
      if (tpl.post && said.endsWith(tpl.post)) said = said.slice(0, -tpl.post.length);
      if (!registryNames.has(said)) {
        problems.push(`${product}/${page}.html (${lang}): resolved "${title}", whose product name "${said}" is not in the registry`);
      }
    }

    /* The document's own static title: what a crawler reads, and what shows before the script runs. */
    const stat = /<title>([^<]*)<\/title>/i.exec(html);
    if (!stat) {
      problems.push(`${product}/${page}.html: carries no static <title>`);
    } else if (!stat[1].includes(entry.name)) {
      problems.push(`${product}/${page}.html: static <title> is "${stat[1]}", which does not name ${entry.name}`);
    } else {
      for (const other of registryNames) {
        if (other !== entry.name && stat[1].includes(other)) {
          problems.push(`${product}/${page}.html: static <title> "${stat[1]}" also names ${other}`);
        }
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
