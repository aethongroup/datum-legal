/* The tab title of a legal page names the product whose path the page is under.
 *
 * This is the one registry of legal products: a key, the path prefix its pages live under, and how
 * its name is printed. A page's title is derived from its path through this table; nothing else in
 * the tree is allowed to write a product name into a title.
 *
 * It used to be a literal inside each page's own script, copied from the first pair that was
 * written, and on 2026-12-11 Nur's privacy and terms pages both announced themselves as IDENT -
 * correct Arabic, correct heading, wrong product in the tab. That is what a literal does: right for
 * the page it was typed on, wrong for every page it is copied to.
 *
 * The prefix is kept separate from the key and from the printed name on purpose. IDENT's app host
 * is still sentrix.aethongroup.workers.dev and its pages lived at /sentrix/ before the rename; a
 * registry that assumes the three are the same string is how a rename becomes a 404. If a product
 * ever needs a second prefix, it goes here as a second entry pointing at the same name, and the
 * check will accept it because it reads this table rather than a list of names.
 *
 * Both languages are in the same document - the ?lang= parameter is a client-side hint, both
 * languages ship in the same bytes - so both titles are derived here rather than in a per-request
 * template that only ever sees one of them.
 */
(function () {
  var PRODUCTS = [
    { key: "cortex",  prefix: "cortex",  name: "CORTEX" },
    { key: "eon",     prefix: "eon",     name: "EON" },
    { key: "forge",   prefix: "forge",   name: "FORGE" },
    { key: "ident",   prefix: "ident",   name: "IDENT" },
    { key: "lucid",   prefix: "lucid",   name: "Lucid" },
    { key: "nur",     prefix: "nur",     name: "Nur" },
    { key: "orion",   prefix: "orion",   name: "ORION" },
    { key: "prism",   prefix: "prism",   name: "PRISM" },
    { key: "redline", prefix: "redline", name: "REDLINE" },
    /* Al-Hayat is not a DATUM product and its pages carry no DATUM credit: the Al-Hayat Centre for
       Vocational Training commissioned its own pair, written from the room program's code. It is here
       because a store listing needs a URL and there is nowhere else for it to live; its label on the
       page says الحياة, not DATUM. Added 2026-12-22. */
    { key: "alhayat", prefix: "alhayat", name: "Al-Hayat" }
  ];

  /* The sentence around the name, per page type and language. The name is the only variable part,
     which is what lets a title be checked rather than eyeballed: whatever a title says that is not
     one of these templates is a name, and it has to be a name in this table. */
  var TEMPLATES = {
    privacy: {
      en: { pre: "",                post: " privacy policy" },
      ar: { pre: "\u0633\u064a\u0627\u0633\u0629 \u0627\u0644\u062e\u0635\u0648\u0635\u064a\u0629 \u0641\u064a ", post: "" }
    },
    terms: {
      en: { pre: "",                 post: " terms of service" },
      ar: { pre: "\u0634\u0631\u0648\u0637 \u0627\u0633\u062a\u062e\u062f\u0627\u0645 ", post: "" }
    }
  };

  function productForPrefix(prefix) {
    for (var i = 0; i < PRODUCTS.length; i++) if (PRODUCTS[i].prefix === prefix) return PRODUCTS[i];
    return null;
  }

  function legalTitle(pathname, ar) {
    var seg = String(pathname || "").split("/").filter(Boolean);
    var product = productForPrefix(seg[0]);
    var tpl = TEMPLATES[seg[1]];
    if (!product || !tpl) return null;
    var t = ar ? tpl.ar : tpl.en;
    return t.pre + product.name + t.post;
  }

  window.legalTitle = legalTitle;
  window.legalTitleProducts = PRODUCTS;
  window.legalTitleTemplates = TEMPLATES;
})();
