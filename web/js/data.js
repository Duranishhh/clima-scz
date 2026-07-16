// Data access: metadata, lazily loaded variables and a shared time index.
// Each variable is one JSON array (one value per day from meta.start), so
// a chart only downloads what it shows and nothing is fetched twice.

const cache = new Map();
let metaPromise = null;
let timeIndex = null;

export function getMeta() {
  if (!metaPromise) {
    metaPromise = fetch("data/meta.json", { cache: "no-cache" }).then((r) => {
      if (!r.ok) throw new Error("No se pudo cargar meta.json");
      return r.json();
    }).then((meta) => {
      meta.byId = Object.fromEntries(meta.variables.map((v) => [v.id, v]));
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
      fetch(`data/daily/${id}.json?v=${encodeURIComponent(meta.end)}`)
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
      fetch(`data/${name}?v=${encodeURIComponent(meta.end)}`).then((r) => {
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

// ------------------------------------------------------------------ formatting
const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const MONTHS_LONG = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto",
  "septiembre", "octubre", "noviembre", "diciembre"];
export { MONTHS, MONTHS_LONG };

export function fmtDate(ms, res = "day") {
  const d = new Date(ms);
  const y = d.getUTCFullYear(), m = d.getUTCMonth(), dd = d.getUTCDate();
  if (res === "year") return String(y);
  if (res === "month") return `${MONTHS[m]} ${y}`;
  if (res === "week") return `sem. del ${dd} ${MONTHS[m]} ${y}`;
  return `${dd} ${MONTHS[m]} ${y}`;
}

const nf = new Map();
export function fmtNum(x, decimals = 1) {
  if (x === null || x === undefined || Number.isNaN(x)) return "–";
  if (!nf.has(decimals)) {
    nf.set(decimals, new Intl.NumberFormat("es-BO", {
      minimumFractionDigits: decimals, maximumFractionDigits: decimals,
    }));
  }
  return nf.get(decimals).format(x);
}

export function fmtVal(x, v, extra = 0) {
  const s = fmtNum(x, Math.max(0, (v.decimals ?? 1) + extra));
  return v.unit ? `${s} ${v.unit}` : s;
}

export function fmtSigned(x, decimals = 1) {
  if (Number.isNaN(x)) return "–";
  const s = fmtNum(Math.abs(x), decimals);
  return (x > 0 ? "+" : x < 0 ? "−" : "±") + s;
}

const DIRS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSO", "SO", "OSO", "O", "ONO", "NO", "NNO"];
export function compass(deg) {
  if (Number.isNaN(deg)) return "–";
  return DIRS[Math.round(deg / 22.5) % 16];
}
export { DIRS };
