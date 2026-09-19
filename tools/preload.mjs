// Lists in web/index.html every module the first page needs, so the browser
// asks for all of them at once instead of discovering them level by level.
//
//   node tools/preload.mjs          rewrites the list
//   node tools/preload.mjs --check  only warns if it is out of date (CI)

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const web = join(dirname(fileURLToPath(import.meta.url)), "..", "web");
const seen = new Set();
function visit(file) {
  if (seen.has(file) || !existsSync(file)) return;
  seen.add(file);
  for (const m of readFileSync(file, "utf8").matchAll(/^\s*(?:import|export)\b[^"';]*?from\s+"(\.[^"]+)"|^import\s+"(\.[^"]+)"/gm)) visit(join(dirname(file), m[1] || m[2]));
}
visit(join(web, "js", "main.js"));
visit(join(web, "js", "views", "home.js")); // the page most people land on

const START = "  <!-- modules of the first page, listed by tools/preload.mjs -->\n", END = "  <!-- /modules -->\n";
const list = [...seen].map((f) => relative(web, f).replaceAll("\\", "/")).filter((f) => f !== "js/main.js").sort()
  .map((f) => `  <link rel="modulepreload" href="${f}">\n`).join("");
const path = join(web, "index.html"), html = readFileSync(path, "utf8").replaceAll("\r\n", "\n");
const i = html.indexOf(START), j = html.indexOf(END);
if (i < 0 || j < 0) throw new Error("module markers not found in web/index.html");
const next = html.slice(0, i + START.length) + list + html.slice(j);
if (next === html) console.log(`preload: up to date (${seen.size - 1} modules)`);
else if (process.argv.includes("--check")) console.log(`${process.env.GITHUB_ACTIONS ? "::warning title=preload::" : "warning: "}the module list in web/index.html is out of date; run node tools/preload.mjs`);
else { writeFileSync(path, next); console.log(`preload: ${seen.size - 1} modules listed`); }
