// Live weather: what the airport sensors measure now, plus the forecast.
//
// Observations: the hourly METAR reports of Santa Cruz's two airports, through
// the Iowa Environmental Mesonet (Iowa State University) API. It is the only
// free METAR source that allows calls from a browser (CORS); aviationweather.gov
// and NOAA's tgftp do not. El Trompillo (SLET) is in the city, 1.9 km from the
// portal's point, but closes at night; Viru Viru (SLVR) reports 24 hours a day.
//
// Forecast: Open-Meteo's forecast API (the best available model per hour).
//
// Every response is cached for 10 minutes in memory and in sessionStorage, so
// switching theme or page never refetches or re-lays out the card.

import { t as tr } from "./i18n.js";

const TTL = 10 * 60 * 1000;
const TIMEOUT = 8000; // a source that does not answer must not keep the card waiting
const mem = new Map();

function readCache(key, ttl) {
  const now = Date.now();
  const m = mem.get(key);
  if (m && now - m.t < ttl) return m.data;
  try {
    const s = JSON.parse(sessionStorage.getItem(key) || "null");
    if (s && now - s.t < ttl) { mem.set(key, s); return s.data; }
  } catch { /* storage disabled */ }
  return undefined;
}

const inFlight = new Map();

/** Cached download. Several parts of the page ask for the same report at once: they share one request. */
async function cachedJSON(key, url, ttl = TTL) {
  const hit = readCache(key, ttl);
  if (hit !== undefined) return hit;
  if (!inFlight.has(key)) inFlight.set(key, download(key, url).finally(() => inFlight.delete(key)));
  return inFlight.get(key);
}

async function download(key, url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const data = await r.json();
  const rec = { t: Date.now(), data };
  mem.set(key, rec);
  try { sessionStorage.setItem(key, JSON.stringify(rec)); } catch { /* quota */ }
  return data;
}

// ------------------------------------------------------------------ observations
// Display names and places come from the catalog (live.station.*, live.where.*).
export const STATIONS = {
  SLET: { get name() { return tr("live.station.SLET"); }, get where() { return tr("live.where.SLET"); } },
  SLVR: { get name() { return tr("live.station.SLVR"); }, get where() { return tr("live.where.SLVR"); } },
};
const MAX_AGE_MIN = 180;
const PREFER_CITY_MIN = 75;

const fToC = (f) => (f - 32) * 5 / 9;

function parseObs(row) {
  if (!row || row.tmpf === null || row.tmpf === undefined) return null;
  const raw = row.raw || "";
  const q = raw.match(/\bQ(\d{4})\b/);
  const ageMin = (Date.now() - Date.parse(row.utc_valid)) / 60000;
  return {
    station: row.station,
    time: row.utc_valid,
    ageMin,
    temp: fToC(row.tmpf),
    feel: row.feel !== null && row.feel !== undefined ? fToC(row.feel) : null,
    dew: row.dwpf !== null && row.dwpf !== undefined ? fToC(row.dwpf) : null,
    rh: row.relh,
    windKmh: row.sknt !== null && row.sknt !== undefined ? row.sknt * 1.852 : null,
    windDir: row.drct,
    gustKmh: gustFromRaw(raw),
    pressure: q ? Number(q[1]) : row.alti ? row.alti * 33.8639 : null,
    visKm: row.vsby !== null && row.vsby !== undefined ? row.vsby * 1.609 : null,
    maxToday: row.max_tmpf !== null && row.max_tmpf !== undefined ? fToC(row.max_tmpf) : null,
    minToday: row.min_tmpf !== null && row.min_tmpf !== undefined ? fToC(row.min_tmpf) : null,
    skyKey: skyLayer(raw).key,
    wxKey: weatherKey(raw),
    sky: skyText(raw),
    weather: weatherKey(raw) ? tr(`live.wx.${weatherKey(raw)}`) : null,
    raw,
  };
}

function gustFromRaw(raw) {
  const m = raw.match(/\b\d{3}\d{2,3}G(\d{2,3})KT\b/);
  return m ? Number(m[1]) * 1.852 : null;
}

/** The most covered layer of the report, and whether there are storm clouds. */
function skyLayer(raw) {
  if (/\b(CAVOK|SKC|CLR|NSC|NCD)\b/.test(raw)) return { key: "clear" };
  const layers = [...raw.matchAll(/\b(FEW|SCT|BKN|OVC)(\d{3})(CB|TCU)?\b/g)];
  if (!layers.length) return { key: null };
  const rank = ["FEW", "SCT", "BKN", "OVC"];
  const top = layers.reduce((a, b) => (rank.indexOf(b[1]) > rank.indexOf(a[1]) ? b : a));
  return { key: top[1], storms: layers.some((l) => l[3]) };
}

function skyText(raw) {
  const { key, storms } = skyLayer(raw);
  return key && tr(`live.sky.${key}`) + (storms ? tr("live.sky.storms") : "");
}

const WX = [
  [/\+?TSRA\b/, "tsra"], [/\bVCTS\b/, "vcts"], [/\bTS\b/, "ts"],
  [/\+SHRA\b/, "shra_heavy"], [/-?SHRA\b/, "shra"], [/\bVCSH\b/, "vcsh"],
  [/\+RA\b/, "ra_heavy"], [/-RA\b/, "ra_light"], [/\bRA\b/, "ra"], [/\bDZ\b|-DZ\b/, "dz"],
  [/\bFG\b/, "fg"], [/\bBR\b/, "br"], [/\bFU\b/, "fu"], [/\bHZ\b/, "hz"], [/\bDU\b|\bSA\b/, "du"],
];
function weatherKey(raw) {
  const body = raw.split(" RMK")[0];
  for (const [re, key] of WX) if (re.test(body)) return key;
  return null;
}

/** Latest airport observation, preferring the city station when it is recent. */
export async function getObservation() {
  const url = (st) => `https://mesonet.agron.iastate.edu/api/1/currents.json?station=${st}&network=BO__ASOS`;
  const rows = await Promise.allSettled(Object.keys(STATIONS).map((st) =>
    cachedJSON(`obs-${st}`, url(st)).then((d) => parseObs(d.data?.[0]))));
  const obs = rows.filter((r) => r.status === "fulfilled" && r.value).map((r) => r.value)
    .filter((o) => o.ageMin <= MAX_AGE_MIN);
  if (!obs.length) return null;
  const city = obs.find((o) => o.station === "SLET" && o.ageMin <= PREFER_CITY_MIN);
  return city || obs.sort((a, b) => a.ageMin - b.ageMin)[0];
}

// ------------------------------------------------------------------ forecast
export function getForecast() {
  const p = new URLSearchParams({
    latitude: "-17.7833", longitude: "-63.1833", timezone: "America/La_Paz", forecast_days: "7", forecast_hours: "24",
    current: "temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,wind_direction_10m,wind_gusts_10m,precipitation,cloud_cover,pressure_msl,weather_code,is_day",
    hourly: "temperature_2m,precipitation_probability,precipitation",
    daily: "temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,weather_code",
  });
  return cachedJSON("forecast-2", `https://api.open-meteo.com/v1/forecast?${p}`);
}
