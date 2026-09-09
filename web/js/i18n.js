// Translations, the way large sites do it: no visible text in the code, only
// keys looked up in a catalog per language.
//
//   t("home.tiles.warming")                 plain text
//   t("table.rows", { a, b, n })            "{a}" placeholders
//   t("an.ch1.lead", ctx)                   a function, for sentences whose
//                                           grammar depends on the data
//
// Spanish (web/i18n/es.js) is the source of truth. If a key is missing in
// English the Spanish text is shown instead, so adding or removing content
// never breaks the English site; tools/check_i18n.mjs lists what still needs
// translating on every deploy.

import es from "../i18n/es.js";
import { lang } from "./format.js";

export { lang };
const CATALOG = { es };
/** Download a language's texts (once). Spanish is always there: it is the fallback. */
export async function loadCatalog(l) {
  CATALOG[l] ??= (await import(`../i18n/${l}.js`)).default;
}
await loadCatalog(lang);

export function t(key, vars = {}) {
  let v = CATALOG[lang][key];
  if (v === undefined) v = es[key];
  if (v === undefined) {
    console.warn(`i18n: missing key "${key}"`);
    return key;
  }
  if (typeof v === "function") return v(vars);
  if (typeof v !== "string") return v;
  return v.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
}

/** URL of the same view in the other language (the hash route is kept). */
export function otherLanguageUrl() {
  return (lang === "en" ? "../" : "en/") + location.hash;
}
