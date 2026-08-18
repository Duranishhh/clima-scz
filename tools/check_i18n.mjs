// Translation check, run on every deploy (and by hand: `node tools/check_i18n.mjs`).
//
// Spanish (web/i18n/es) is the source of truth. This lists:
//   - keys used in the code (tr("...")) that the Spanish catalog does not have,
//   - Spanish keys with no English translation (the English site shows the
//     Spanish text there until someone translates it),
//   - English keys that no longer exist in Spanish (left over after a change).
//
// It only warns, so a missing translation never stops the daily data update.
// Pass --strict to make it fail instead (exit code 1).

import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const load = async (lang) => (await import(pathToFileURL(join(root, "web", "i18n", `${lang}.js`)))).default;
const es = await load("es");
const en = await load("en");

// Keys written literally in the code. Keys built at run time (tr(`live.wx.${k}`))
// cannot be checked here; they are covered by the Spanish catalog itself.
function jsFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? jsFiles(join(dir, d.name)) : d.name.endsWith(".js") ? [join(dir, d.name)] : []);
}
const used = new Map();
for (const file of jsFiles(join(root, "web", "js"))) {
  const text = readFileSync(file, "utf8");
  for (const m of text.matchAll(/\btr\(\s*"([^"]+)"/g)) {
    if (!used.has(m[1])) used.set(m[1], file.slice(root.length + 1).replaceAll("\\", "/"));
  }
}

const undefinedKeys = [...used].filter(([k]) => !(k in es));
const untranslated = Object.keys(es).filter((k) => !(k in en));
const stale = Object.keys(en).filter((k) => !(k in es));

const gh = process.env.GITHUB_ACTIONS === "true";
const warn = (msg) => console.log(gh ? `::warning title=i18n::${msg}` : `  warning: ${msg}`);

console.log(`i18n: ${Object.keys(es).length} Spanish keys, ${Object.keys(en).length} English keys, ${used.size} used literally in web/js`);
for (const [k, file] of undefinedKeys) warn(`"${k}" is used in ${file} but missing from the Spanish catalog`);
for (const k of untranslated) warn(`"${k}" has no English translation (the English site shows the Spanish text)`);
for (const k of stale) warn(`"${k}" is in the English catalog but no longer in Spanish; it can be deleted`);

const problems = undefinedKeys.length + untranslated.length + stale.length;
console.log(problems ? `i18n: ${problems} warning(s)` : "i18n: all keys translated");
if (problems && process.argv.includes("--strict")) process.exit(1);
