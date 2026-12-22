// Data access: metadata, lazily loaded variables and a shared time index.
// Each variable is one JSON array (one value per day from meta.start), so
// a chart only downloads what it shows and nothing is fetched twice.

const cache = new Map();
let metaPromise = null;
let timeIndex = null;

/** Put the names of the current language in name, desc and agg_text (Spanish where there is no English). */
export function localizeMeta(meta) {
  for (const item of [...meta.variables, ...meta.measured, ...meta.categories, ...meta.diurnal]) {
    for (const f of ["name", "desc", "agg_text"]) {
      if (item[f] === undefined) continue;
      item[`${f}_es`] ??= item[f];
      item[f] = (lang === "en" && item[`${f}_en`]) || item[`${f}_es`];
    }
  }
}

// How many downloads are in progress, so the page can show that it is working.
let pending = 0;
function track(promise) {
  const tell = (d) => { pending += d; document.dispatchEvent(new CustomEvent("busy", { detail: pending })); };
  tell(1);
  promise.then(() => tell(-1), () => tell(-1));
  return promise;
}

export function getMeta() {
  if (!metaPromise) {
    metaPromise = track(fetch(siteUrl("data/meta.json"), { cache: "no-cache" })).then((r) => {
      if (!r.ok) throw new Error("No se pudo cargar meta.json");
      return r.json();
    }).then((meta) => {
      localizeMeta(meta);
      meta.all = [...meta.variables, ...meta.measured]; // ERA5's, and what the airports measured
      meta.byId = Object.fromEntries(meta.all.map((v) => [v.id, v]));
      meta.catById = Object.fromEntries(meta.categories.map((c) => [c.id, c]));
      timeIndex = buildTimeIndex(meta.start, meta.n_days);
      return meta;
    });
  }
  return metaPromise;
}

/** Float64Array of daily values (NaN for gaps). */
export function loadVar(id) {
  if (!cache.has(id)) {
    const p = getMeta().then((meta) =>
      track(fetch(siteUrl(`data/daily/${id}.json?v=${encodeURIComponent(meta.end)}`)))
        .then((r) => {
          if (!r.ok) throw new Error(`No se pudo cargar ${id}`);
          return r.json();
        })
        .then((arr) => Float64Array.from(arr, (x) => (x === null ? NaN : x))),
    );
    cache.set(id, p);
  }
  return cache.get(id);
}

export function loadVars(ids) {
  return Promise.all(ids.map(loadVar));
}

const jsonCache = new Map();
export function loadJSON(name) {
  if (!jsonCache.has(name)) {
    jsonCache.set(name, getMeta().then((meta) =>
      track(fetch(siteUrl(`data/${name}?v=${encodeURIComponent(meta.end)}`))).then((r) => {
        if (!r.ok) throw new Error(`No se pudo cargar ${name}`);
        return r.json();
      })));
  }
  return jsonCache.get(name);
}

// ------------------------------------------------------------------ time index
const DAY = 86400000;

function buildTimeIndex(start, n) {
  const t0 = Date.parse(start + "T00:00:00Z");
  const ms = new Float64Array(n);
  const year = new Int16Array(n);
  const month = new Int8Array(n);   // 1..12
  const day = new Int8Array(n);     // 1..31
  const doy = new Int16Array(n);    // 1..366 (leap-safe: Feb 29 = 60, Mar 1 = 61)
  for (let i = 0; i < n; i++) {
    const t = t0 + i * DAY;
    const d = new Date(t);
    ms[i] = t;
    year[i] = d.getUTCFullYear();
    month[i] = d.getUTCMonth() + 1;
    day[i] = d.getUTCDate();
    doy[i] = dayOfYear366(month[i], day[i]);
  }
  return { n, t0, ms, year, month, day, doy };
}

const CUM = [0, 31, 60, 91, 121, 152, 182, 213, 244, 274, 305, 335];
/** Day of year on a fixed 366-day calendar so Mar 1 is always day 61. */
export function dayOfYear366(month, day) {
  return CUM[month - 1] + day;
}

export function getTimeIndex() {
  if (!timeIndex) throw new Error("getMeta() must resolve first");
  return timeIndex;
}

export function indexOfDate(iso) {
  const ti = getTimeIndex();
  const i = Math.round((Date.parse(iso + "T00:00:00Z") - ti.t0) / DAY);
  return Math.max(0, Math.min(ti.n - 1, i));
}

export function isoDate(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

// ------------------------------------------------------------------ site files
// The Spanish page is the site root and the English one lives in /en/, so a
// file path is resolved from this module's location (js/), never from the page.
const SITE_ROOT = new URL("../", import.meta.url);
/** Absolute URL of a site file, e.g. siteUrl("data/meta.json"), the same from any language. */
export function siteUrl(path) {
  return new URL(path, SITE_ROOT).href;
}

// ------------------------------------------------------------------ formatting
// Re-exported so the views keep importing everything from data.js.
export {
  DIRS, MONTHS, MONTHS_LONG, compass, fmtDate, fmtDayMonth, fmtInt, fmtLongDate, fmtNum, fmtSigned, lang, listJoin, locale,
} from "./format.js";
import { fmtNum as _fmtNum, lang } from "./format.js";

export function fmtVal(x, v, extra = 0) {
  const s = _fmtNum(x, Math.max(0, (v.decimals ?? 1) + extra));
  return v.unit ? `${s} ${v.unit}` : s;
}
