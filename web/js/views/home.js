// Inicio: the weather now, the basic figures, and a few large interactive
// views of the whole record. Everything is computed from the data on each
// visit; no text on this page needs a manual update.
//
// Layout stability: every block is created at once with its final size, and
// only its contents are filled in when data arrives, so nothing below moves.

import { alpha, baseOption, categoryAxis, chartFooter, chartsReady, createChart, fade, lineSeries, scaleLegend, tableView, tokens, valueAxis } from "../charts.js";
import { brandIcon } from "../icons.js";
import { LINKS } from "../config.js";
import { mountFlag } from "../ambient.js";
import { animate, whenVisible } from "../reveal.js";
import { iconForCode, iconForObservation, weatherIcon } from "../weather-icons.js";
import { MONTHS, compass, fmtDate, fmtDayMonth, fmtInt, fmtLongDate, fmtNum, fmtSigned, getTimeIndex, lang, locale, loadJSON, loadVar, loadVars, siteUrl } from "../data.js";
import { STATIONS, getForecast, getObservation } from "../live.js";
import { applyCompass } from "../compass.js";
import { roseData, roseLegend, roseOption } from "../windrose.js";
import { anomalies, mean, quantile, resample, sortedFinite } from "../stats.js";
import { checkbox, control, el, segmented, select, varSelect } from "../ui.js";
import { t as tr } from "../i18n.js";

const MONTH_STARTS = [1, 32, 61, 92, 122, 153, 183, 214, 245, 275, 306, 336];
let refreshTimer = null;
/** Draw a chart when it comes into view and the chart library is there. */
const drawWhenSeen = (key, node, draw) => whenVisible(key, node, (entering) => chartsReady.then(() => { if (node.isConnected) draw(entering); }));

// What the person chose in each card: kept when the page is redrawn in another language or theme.
const chosen = {};

export async function render(root, meta) {
  const ti = getTimeIndex();
  const years = Math.round(ti.n / 365.25);

  // ---------------------------------------------------------------- skeleton
  // One bento grid: every block is created now, at its final size.
  const nowCard = el("section", { class: "card now-card", "aria-live": "polite", "aria-busy": "true" });
  const tiles = Array.from({ length: 4 }, () => el("div", { class: "card tile tile-skeleton span-3" }));
  const curve = section("home.curve", "span-12", "thermometer", "--s2");
  const stripes = section("home.stripes", "span-12", "horizon", "--s6");
  const print = section("home.print", "span-12", "sunrise", "--s7");
  const wind = section("home.wind", "span-6", "windsock", "--s3");
  const rose = section("home.rose", "span-6", "compass", "--brass");
  root.append(el("div", { class: "bento" },
    el("section", { class: "hero hero-text" },
      el("h1", {}, tr("home.title")),
      // Two columns that end together: text and map, buttons and what the map shows.
      el("div", { class: "hero-grid" },
        el("div", { class: "hero-left" },
          el("p", { class: "lead" }, tr("home.lead", { years, n: meta.variables.length })), cityMap()),
        el("div", { class: "hero-right" },
          el("div", { class: "flag-box hero-flag", "aria-hidden": "true" }),
          el("div", { class: "hero-actions" },
            el("a", { class: "btn btn-halo btn-github", href: LINKS.github, rel: "noopener" }, brandIcon("github", 18), tr("home.cta.github")),
            linkedinButton()),
          mapInfo()))),
    nowCard,
    ...tiles,
    curve.node, stripes.node, print.node, wind.node, rose.node));

  mountFlag(root.querySelector(".hero-flag"));
  centreActions(root.querySelector(".hero-grid"), nowCard);
  fillNow(nowCard);
  clearInterval(refreshTimer);
  refreshTimer = setInterval(() => {
    if (!document.body.contains(nowCard)) { clearInterval(refreshTimer); return; }
    if (document.visibilityState === "visible") fillNow(nowCard);
  }, 10 * 60 * 1000);

  // ---------------------------------------------------------------- content
  await fillTiles(tiles, meta);
  historicCurve(curve, meta);
  climateStripes(stripes, meta);
  dayPrint(print, meta);
  windScatter(wind, meta);
  quickRose(rose);
}

/** The buttons go exactly halfway between the city on the map and the weather card, whatever the screen. */
function centreActions(grid, card) {
  const actions = grid.querySelector(".hero-actions"), flag = grid.querySelector(".hero-flag");
  const place = () => {
    const city = grid.querySelector(".m-cell")?.getBoundingClientRect(), right = card.getBoundingClientRect().left;
    const box = actions.getBoundingClientRect(), shift = parseFloat(actions.style.translate) || 0;
    const side = city && box.left - shift > city.right && right > box.right; // only where they are side by side
    const move = side ? Math.round((city.right + right) / 2 - (box.left - shift + box.width / 2)) : 0;
    actions.style.translate = flag.style.translate = `${move}px`;
  };
  new ResizeObserver(place).observe(grid);
  mapSvg.then(() => requestAnimationFrame(place)).catch(() => {});
}

/** The post does not exist yet: until config.js has its address, the button says so instead of leading nowhere. */
function linkedinButton() {
  const inside = [brandIcon("linkedin", 18), tr("home.cta.linkedin")];
  if (LINKS.linkedin) return el("a", { class: "btn btn-halo btn-linkedin", href: LINKS.linkedin, rel: "noopener" }, ...inside);
  return el("span", { class: "btn btn-halo btn-linkedin is-soon", "aria-disabled": "true" }, ...inside, el("small", {}, tr("home.cta.soon")));
}

// ================================================================== city map
let mapSvg = null;

/** The city and where the data comes from. The SVG is generated by pipeline/build_map.py. */
function cityMap() {
  const holder = el("div", { class: "city-map-svg" });
  if (!mapSvg) {
    mapSvg = fetch(siteUrl("assets/scz-map.svg")).then((r) => (r.ok ? r.text() : Promise.reject(new Error(r.status))))
      .then((text) => new DOMParser().parseFromString(text, "image/svg+xml").documentElement);
  }
  mapSvg.then((svg) => {
    const node = document.importNode(svg, true);
    const labels = tr("map.svgLabels");
    node.querySelectorAll("text").forEach((x) => { if (labels[x.textContent]) x.textContent = labels[x.textContent]; });
    node.setAttribute("preserveAspectRatio", "xMinYMid meet");
    holder.append(node);
  }).catch(() => holder.remove());
  return holder;
}

function mapInfo() {
  return el("div", { class: "map-info" },
      el("p", { class: "map-title" }, tr("map.title")),
      el("p", {}, tr("map.intro")),
      el("ul", { class: "map-key" },
        el("li", {}, el("i", { class: "map-key-cell" }), tr("map.cell")),
        el("li", {}, el("i", { class: "map-key-station" }), tr("map.station"))),
      el("p", { class: "small muted" }, tr("map.creditBefore"),
        el("a", { href: "https://www.openstreetmap.org/copyright", rel: "noopener" }, "OpenStreetMap"), tr("map.creditAfter")));
}

// Cards whose legend arrives with the chart keep its line free.
const WITH_LEGEND = new Set(["home.rose"]);

/** A card whose title and subtitle are the catalog keys `${key}.title` and `${key}.sub`, with its icon and tint. */
function section(key, span, iconName, tint) {
  const title = tr(`${key}.title`), sub = tr(`${key}.sub`);
  const controls = el("div", { class: "controls" });
  const legend = el("div", { class: "legend" });
  const body = el("div", {});
  const card = el("section", { class: `card home-card ${span}`, style: `--tint: var(${tint})` },
    el("div", { class: "card-head" }, weatherIcon(iconName, { size: 54, cls: "card-icon" }), el("div", { class: "card-words" }, el("h2", {}, title), el("p", {}, sub)), controls),
    legend, body);
  if (WITH_LEGEND.has(key)) legend.append(el("span", { class: "legend-item" }, BLANK));
  return { node: card, card, controls, legend, body };
}

// ================================================================== now
// The card is always drawn by nowView(): while loading it gets placeholder
// values with the same structure, so the loaded card has exactly the same
// height and nothing below it moves.

const DASH = "–";
// A non-breaking space keeps an empty line at its full height.
const BLANK = "\u00a0";
// Placeholder texts of realistic length, drawn transparent: they wrap exactly
// like the real values, so the card's height is identical on every screen.
// Built on first use, because the texts depend on the page language.
let skeleton = null, skeletonLang = null;
function SKELETON_VM() {
  if (skeletonLang !== lang) { skeleton = null; skeletonLang = lang; }
  skeleton ??= {
    loading: true, temp: "28°", feel: tr("now.feel", { v: 32 }), today: tr("now.todayMeasured", { max: 34, min: 26 }), sky: tr("live.sky.FEW"),
    facts: [[tr("now.f.rh"), "79 %"], [tr("now.f.dew"), "24 °C"], [tr("now.f.wind"), tr("now.windFrom", { speed: 11, dir: "NNO" })],
      [tr("now.f.gust"), tr("now.noGusts")], [tr("now.f.pressure"), "1.006 hPa"], [tr("now.f.vis"), tr("now.vis10")]],
    source: [`${tr("now.srcObs", { station: tr("live.station.SLVR"), where: tr("live.where.SLVR") })}Iowa Environmental Mesonet · ${tr("now.srcReport")}`],
    forecast: Array.from({ length: 7 }, (_, k) => ({ day: weekday(`2001-01-0${k + 1}`), max: "30°", min: "22°", rain: "90 %" })),
  };
  return skeleton;
}

/** Same structure with dashes: a source that failed must never leave the placeholder numbers looking like data. */
function noData() {
  const s = SKELETON_VM();
  return { ...s, loading: false, temp: DASH, feel: BLANK, today: BLANK, sky: BLANK, facts: s.facts.map(([k]) => [k, DASH]),
    forecast: s.forecast.map(() => ({ day: BLANK, max: DASH, min: BLANK, rain: BLANK })) };
}

function weekday(isoDay) {
  return new Date(isoDay + "T12:00:00").toLocaleDateString(locale, { weekday: "short" }).replace(".", "");
}

function nowView(card, vm, fc) {
  card.querySelectorAll(".chart").forEach((c) => window.echarts?.getInstanceByDom(c)?.dispose());
  // same text length as the loaded badge (drawn transparent), so it wraps the same way
  const badge = vm.loading ? el("span", { class: "live-badge", "aria-hidden": "true" }, el("i", { class: "live-dot" }), tr("now.ago", { age: "1 h 5 min" }))
    : vm.obs ? el("span", { class: "live-badge", title: tr("now.measuredAgo", { age: ageText(vm.obs.ageMin) }) }, el("i", { class: "live-dot" }), tr("now.ago", { age: ageText(vm.obs.ageMin) }))
      : el("span", { class: "live-badge model" }, tr("now.model"));
  const chart24 = el("div", { class: "chart now-chart" });
  card.classList.toggle("is-loading", Boolean(vm.loading));
  card.replaceChildren(
    el("div", { class: "now-head" }, el("h2", {}, tr("now.title")), badge),
    el("div", { class: "now-main" },
      vm.icon ? weatherIcon(vm.icon, { size: 92, cls: "now-icon" }) : el("span", { class: "now-icon" }),
      el("div", { class: "now-temp" }, vm.temp),
      el("div", { class: "muted" }, vm.feel, el("br"), vm.today)),
    el("p", { class: "now-sky", title: vm.sky }, vm.sky),
    el("dl", { class: "now-facts" }, ...vm.facts.map(([k, v]) => el("div", {}, el("dt", {}, k), el("dd", {}, v)))),
    el("p", { class: "small muted now-src" }, ...vm.source),
    el("div", { dataset: { chartHost: "" } }, el("div", { class: "now-sub" }, tr("now.next24")), chart24),
    el("div", { class: "forecast", role: "list", "aria-label": tr("now.forecast7") },
      ...vm.forecast.map((f) => el("div", { role: "listitem" }, f.day,
        f.icon ? weatherIcon(f.icon, { size: 38 }) : el("span", { class: "wx-icon" }), el("strong", {}, f.max), f.min, el("br"), f.rain))),
    el("p", { class: "small muted", style: "margin:10px 0 0" }, tr("now.forecastBefore"),
      el("a", { href: "https://open-meteo.com/", rel: "noopener" }, "Open-Meteo.com"), tr("now.forecastAfter")));
  if (fc) chartsReady.then(() => { if (chart24.isConnected) draw24h(chart24, fc); });
}

async function fillNow(card) {
  if (!card.childElementCount || card.getAttribute("aria-busy") === "true") nowView(card, SKELETON_VM(), null);
  const first = card.getAttribute("aria-busy") === "true";
  const parts = { obs: null, fc: null };
  const all = Promise.allSettled([getObservation().then((x) => { parts.obs = x; }), getForecast().then((x) => { parts.fc = x; })]);
  // The measurement does not wait for a slow forecast: it goes up as soon as it
  // is here, and the forecast keeps its grey blocks until it arrives.
  if (first) {
    const done = await Promise.race([all.then(() => true), new Promise((r) => setTimeout(r, 700, false))]);
    for (let k = 0; !done && !parts.obs && !parts.fc && k < 80; k++) await new Promise((r) => setTimeout(r, 100));
    if (parts.obs && !parts.fc) showNow(card, parts.obs, null, true);
  }
  await all;
  card.removeAttribute("aria-busy");
  showNow(card, parts.obs, parts.fc);
}

function showNow(card, obs, fc, waitingForecast = false) {
  if (!obs && !fc) {
    nowView(card, { ...noData(), source: [tr("now.error"), BLANK] }, null);
    return;
  }
  const now = obs ? {
    temp: obs.temp, feel: obs.feel, rh: obs.rh, dew: obs.dew, wind: obs.windKmh, dir: obs.windDir, gust: obs.gustKmh,
    pressure: obs.pressure, vis: obs.visKm, sky: [obs.weather, obs.sky].filter(Boolean).join(" · ") || null,
  } : {
    temp: fc.current.temperature_2m, feel: fc.current.apparent_temperature, rh: fc.current.relative_humidity_2m, dew: null,
    wind: fc.current.wind_speed_10m, dir: fc.current.wind_direction_10m, gust: fc.current.wind_gusts_10m,
    pressure: fc.current.pressure_msl, vis: null, sky: tr("now.cloudPct", { pct: fmtNum(fc.current.cloud_cover, 0) }),
  };
  const has = (x) => x !== null && x !== undefined && !Number.isNaN(x);
  const day = fc ? Boolean(fc.current.is_day) : isDayInSantaCruz();
  const vm = {
    obs,
    icon: obs ? iconForObservation(obs, day) : iconForCode(fc.current.weather_code, day),
    temp: `${fmtNum(now.temp, 0)}°`,
    feel: has(now.feel) ? tr("now.feel", { v: fmtNum(now.feel, 0) }) : BLANK,
    today: obs && has(obs.maxToday) ? tr("now.todayMeasured", { max: fmtNum(obs.maxToday, 0), min: fmtNum(obs.minToday, 0) })
      : fc ? tr("now.todayForecast", { max: fmtNum(fc.daily.temperature_2m_max[0], 0), min: fmtNum(fc.daily.temperature_2m_min[0], 0) }) : BLANK,
    sky: now.sky ? now.sky[0].toUpperCase() + now.sky.slice(1) : BLANK,
    // always six facts, in the same order, so the grid never changes size
    facts: [
      [tr("now.f.rh"), has(now.rh) ? `${fmtNum(now.rh, 0)} %` : DASH],
      [tr("now.f.dew"), has(now.dew) ? `${fmtNum(now.dew, 0)} °C` : DASH],
      [tr("now.f.wind"), has(now.wind) ? (has(now.dir) && now.wind > 1 ? tr("now.windFrom", { speed: fmtNum(now.wind, 0), dir: compass(now.dir) })
        : `${fmtNum(now.wind, 0)} km/h`) : DASH],
      [tr("now.f.gust"), now.gust ? `${fmtNum(now.gust, 0)} km/h` : tr("now.noGusts")],
      [tr("now.f.pressure"), has(now.pressure) ? `${fmtNum(now.pressure, 0)} hPa` : DASH],
      [tr("now.f.vis"), has(now.vis) ? (now.vis >= 9.9 ? tr("now.vis10") : `${fmtNum(now.vis, 1)} km`) : DASH],
    ],
    source: obs
      ? [tr("now.srcObs", { station: STATIONS[obs.station].name, where: STATIONS[obs.station].where }),
        el("a", { href: "https://mesonet.agron.iastate.edu/", rel: "noopener" }, "Iowa Environmental Mesonet"), " · ",
        el("abbr", { title: obs.raw, tabindex: "0" }, tr("now.srcReport"))]
      : [tr("now.srcModel"),
        el("a", { href: "https://open-meteo.com/", rel: "noopener" }, "Open-Meteo"), "."],
    forecast: fc ? fc.daily.time.map((date, k) => ({
      day: weekday(date), icon: iconForCode(fc.daily.weather_code[k]),
      max: `${fmtNum(fc.daily.temperature_2m_max[k], 0)}°`, min: `${fmtNum(fc.daily.temperature_2m_min[k], 0)}°`,
      rain: fc.daily.precipitation_probability_max[k] >= 30 ? `${fc.daily.precipitation_probability_max[k]} %` : BLANK,
    })) : waitingForecast ? SKELETON_VM().forecast : noData().forecast,
  };
  nowView(card, vm, fc);
  card.classList.toggle("is-waiting-forecast", waitingForecast);
}

/** Without a forecast to tell: daylight is roughly 6 to 18 h all year at this latitude. */
function isDayInSantaCruz() {
  const h = +new Date().toLocaleString("en-GB", { hour: "2-digit", hour12: false, timeZone: "America/La_Paz" });
  return h >= 6 && h < 18;
}

function ageText(min) {
  if (min < 1) return "< 1 min";
  if (min < 60) return `${Math.round(min)} min`;
  const h = Math.floor(min / 60), m = Math.round(min % 60);
  return m ? `${h} h ${m} min` : `${h} h`;
}

function draw24h(node, fc) {
  const t = tokens();
  const h = fc.hourly;
  const chart = createChart(node);
  const o = baseOption(t);
  o.grid = { left: 4, right: 8, top: 18, bottom: 2, containLabel: true };
  o.xAxis = categoryAxis(t, h.time.map((x) => `${x.slice(11, 13)}h`), { boundaryGap: false, axisLabel: { color: t.text2, fontSize: 10, interval: 2 } });
  o.yAxis = valueAxis(t, { splitNumber: 2, axisLabel: { color: t.text2, fontSize: 10, formatter: "{value}°" } });
  o.series = [lineSeries(tr("now.temperature"), h.temperature_2m, t.series[1], { smooth: true, areaStyle: { color: fade(t.series[1], 0.35) } })];
  o.tooltip.formatter = (params) => {
    const k = params[0].dataIndex;
    return el("div", { class: "tt" }, el("div", { class: "tt-title" }, `${h.time[k].slice(11, 16)} h`),
      el("div", { class: "tt-row" }, el("b", {}, `${fmtNum(h.temperature_2m[k], 0)} °C`), el("span", {}, tr("now.temperature"))),
      el("div", { class: "tt-row" }, el("b", {}, `${h.precipitation_probability[k] ?? "–"} %`), el("span", {}, tr("now.rainChance"))));
  };
  chart.setOption(o);
}

// ================================================================== tiles
const SVGNS = "http://www.w3.org/2000/svg";
function svgEl(tag, attrs = {}) {
  const n = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  return n;
}

/** Tiny line chart with a fading area, drawn as plain SVG (no chart instance). */
function sparkline(values, color, id) {
  const ok = values.filter((v) => v !== null && !Number.isNaN(v));
  const lo = Math.min(...ok), hi = Math.max(...ok), n = values.length;
  const pts = values.map((v, k) => [(k / (n - 1)) * 100, 28 - ((v - lo) / (hi - lo || 1)) * 26]);
  const line = pts.map(([x, y], k) => `${k ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");
  const svg = svgEl("svg", { viewBox: "0 0 100 30", preserveAspectRatio: "none", "aria-hidden": "true" });
  const grad = svgEl("linearGradient", { id, x1: 0, y1: 0, x2: 0, y2: 1 });
  grad.append(svgEl("stop", { offset: 0, "stop-color": color, "stop-opacity": 0.35 }), svgEl("stop", { offset: 1, "stop-color": color, "stop-opacity": 0 }));
  const defs = svgEl("defs"); defs.append(grad);
  svg.append(defs, svgEl("path", { d: `${line}L100 30L0 30Z`, fill: `url(#${id})` }),
    svgEl("path", { class: "spark-line", d: line, fill: "none", stroke: color, "stroke-width": 1.6, "vector-effect": "non-scaling-stroke", "stroke-linejoin": "round" }));
  return svg;
}

/** Tiny bars; colors can be one colour or one per bar. Signed values grow from a middle line. */
function minibars(values, colors) {
  const signed = values.some((v) => v < 0);
  const hi = Math.max(...values.map(Math.abs)), n = values.length, w = 100 / n;
  const base = signed ? 15 : 30, room = signed ? 14 : 28;
  const svg = svgEl("svg", { viewBox: "0 0 100 30", preserveAspectRatio: "none", "aria-hidden": "true" });
  values.forEach((v, k) => {
    const h = Math.max(1.2, (Math.abs(v) / (hi || 1)) * room);
    svg.append(svgEl("rect", { x: (k * w + w * 0.14).toFixed(2), y: (v >= 0 ? base - h : base).toFixed(2), width: (w * 0.72).toFixed(2),
      height: h.toFixed(2), rx: Math.min(1.2, w * 0.3), fill: Array.isArray(colors) ? colors[k] : colors }));
  });
  return svg;
}

async function fillTiles(tiles, meta) {
  const a = await loadJSON("analysis.json");
  const t = tokens();
  const w = a.warming, r = a.rain, ex = w.extremes, trend = w.trend.t_mean, hottest = w.hottest_years[0];
  const anom = w.annual.t_mean.map((v) => v - w.baseline_mean.t_mean);
  const lim = Math.max(...anom.map(Math.abs));
  const divColor = (x) => t.div[Math.max(0, Math.min(6, Math.round(3 + (x / lim) * 3)))];
  const specs = [
    { icon: "thermometer-warmer", color: t.series[1], kicker: tr("tiles.warming"), num: trend.total, fmt: (x) => `${fmtSigned(x, 1)} °C`, label: tr("tiles.since", { y: trend.from }),
      note: tr("tiles.warmingNote", { pd: fmtSigned(trend.per_decade, 2) }), viz: sparkline(w.annual.t_mean, t.series[1], "spark-temp") },
    { icon: "clear-day", color: t.series[5], kicker: tr("tiles.record"), num: hottest.year, from: hottest.year - 40, fmt: (x) => String(Math.round(x)), label: tr("tiles.hottest"),
      note: tr("tiles.hottestNote", { mean: fmtNum(hottest.t_mean, 1), anom: fmtSigned(hottest.anom, 1) }), viz: minibars(anom, anom.map(divColor)) },
    { icon: "raindrops", color: t.series[0], kicker: tr("tiles.rain"), num: r.normal_total, fmt: (x) => `${fmtNum(x, 0)} mm`, label: tr("tiles.normalYear"),
      note: tr("tiles.rainNote", { a: meta.baseline[0], b: meta.baseline[1] }), viz: minibars(r.monthly_normal, t.series[0]) },
    { icon: "starry-night", color: t.series[2], kicker: tr("tiles.nights"), num: ex.last_decade.tn90p, fmt: (x) => fmtNum(x, 0), label: tr("tiles.perYearIn", { label: ex.last_label }),
      note: tr("tiles.nightsNote", { n: fmtNum(ex.first_decade.tn90p, 0), label: ex.first_label }), viz: sparkline(ex.tn90p, t.series[2], "spark-nights") },
  ];
  tiles.forEach((tile, k) => {
    const sp = specs[k];
    tile.classList.remove("tile-skeleton");
    tile.style.setProperty("--tile-color", sp.color);
    const value = el("div", { class: "tile-value" }, sp.fmt(sp.num));
    tile.replaceChildren(
      weatherIcon(sp.icon, { size: 62, cls: "tile-icon" }),
      el("div", { class: "tile-kicker" }, sp.kicker),
      value,
      el("div", { class: "tile-label" }, sp.label),
      el("div", { class: "tile-note" }, sp.note),
      el("div", { class: "tile-viz" }, sp.viz));
    // The figure counts up and its little chart draws itself, only on the first visit.
    whenVisible(`tile-${k}`, tile, (entering) => {
      if (!entering) return;
      tile.classList.add("is-entering");
      const from = sp.from ?? 0;
      animate(1100 + k * 120, (x) => { value.textContent = sp.fmt(from + (sp.num - from) * x); });
    });
  });
}

// ================================================================== 1. historic curve
function monthAxis(t) {
  return {
    type: "value", min: 1, max: 367, axisLine: { lineStyle: { color: t.axis } }, axisTick: { show: false }, splitLine: { show: false },
    axisLabel: { color: t.text2, fontSize: 11, customValues: MONTH_STARTS, formatter: (d) => MONTHS[MONTH_STARTS.indexOf(d)] ?? "" },
  };
}

/** Day d of the fixed 366-day calendar (day 60 = Feb 29), as a long date of the given year. */
function doyDate(d, year) {
  const ms = Date.UTC(2000, 0, d); // 2000 is a leap year: same calendar
  if (year === undefined) return fmtDayMonth(ms);
  const date = new Date(ms);
  return fmtLongDate(Date.UTC(year, date.getUTCMonth(), date.getUTCDate()));
}

function smoothCircular(arr, w) {
  const n = arr.length - 1, h = Math.floor(w / 2), out = new Array(arr.length).fill(null);
  for (let d = 1; d <= n; d++) {
    let s = 0, c = 0;
    for (let k = -h; k <= h; k++) {
      let j = d + k;
      if (j < 1) j += n;
      if (j > n) j -= n;
      if (arr[j] !== null && !Number.isNaN(arr[j])) { s += arr[j]; c++; }
    }
    out[d] = c ? s / c : null;
  }
  return out;
}

function historicCurve(sec, meta) {
  const ti = getTimeIndex();
  const years = [];
  for (let y = ti.year[0]; y <= ti.year[ti.n - 1]; y++) years.push(y);
  const state = chosen.curve ??= { v: "t_max", year: ti.year[ti.n - 1], smooth: 15 };
  const chartEl = el("div", { class: "chart h-curve" });
  sec.body.append(chartEl);

  const yearSel = select(years.slice().reverse().map((y) => ({ value: String(y), label: String(y) })), String(state.year), (v) => { state.year = +v; draw(); });
  const smoothSel = select([{ value: "1", label: tr("ctl.none") }, ...[7, 15, 31].map((n) => ({ value: String(n), label: tr("ctl.days", { n }) }))],
    String(state.smooth), (v) => { state.smooth = +v; draw(); });
  const smoothCtl = control(tr("ctl.smoothing"), smoothSel);
  sec.controls.append(control(tr("ctl.variable"), varSelect(meta, state.v, (v) => { state.v = v; draw(); }, { filter: (v) => v.kind === "numeric" })),
    control(tr("curve.year"), yearSel), smoothCtl);

  /** Returns the colours of "below" and "above" for the variable. */
  function paintLegend(v, t) {
    // More rain than normal is blue and less is red; for everything else, more is red.
    const [cold, hot] = v.category === "lluvia" ? [t.div[5], t.div[1]] : [t.div[1], t.div[5]];
    sec.legend.replaceChildren(
      el("span", { class: "legend-item" }, el("i", { class: "key-line", style: `color:${t.series[1]}` }), String(state.year)),
      el("span", { class: "legend-item" }, el("i", { class: "key-line", style: `color:${t.series[0]}` }), tr("curve.normal", { a: meta.baseline[0], b: meta.baseline[1] })),
      el("span", { class: "legend-item" }, el("i", { class: "key-rect", style: `background:${alpha(hot, 0.45)}` }), tr("curve.above")),
      el("span", { class: "legend-item" }, el("i", { class: "key-rect", style: `background:${alpha(cold, 0.45)}` }), tr("curve.below")),
      el("span", { class: "legend-item" }, el("i", { class: "key-line", style: `color:${t.axis}` }), tr("curve.others")));
    return [cold, hot];
  }
  paintLegend(meta.byId[state.v], tokens()); // before the chart, so its place is already taken

  let chart = null;
  async function draw(entering = false) {
    const v = meta.byId[state.v];
    const values = await loadVar(state.v);
    const t = tokens();
    const cumulative = v.resample === "sum";
    smoothCtl.style.display = cumulative ? "none" : "";

    const byYear = new Map();
    for (let i = 0; i < ti.n; i++) {
      const y = ti.year[i];
      if (!byYear.has(y)) byYear.set(y, new Array(367).fill(null));
      byYear.get(y)[ti.doy[i]] = Number.isNaN(values[i]) ? null : values[i];
    }
    const shape = (arr) => {
      if (cumulative) {
        let s = 0; let seen = false;
        return arr.map((x, d) => {
          if (d === 0) return null;
          if (x === null) return seen && d === 60 ? s : null;
          seen = true; s += x; return s;
        });
      }
      if (state.smooth <= 1) return arr;
      const h = Math.floor(state.smooth / 2);
      return arr.map((x, d) => {
        if (d === 0 || x === null) return null;
        let s = 0, c = 0;
        for (let k = d - h; k <= d + h; k++) if (k >= 1 && k <= 366 && arr[k] !== null) { s += arr[k]; c++; }
        return c >= h ? s / c : null;
      });
    };
    const shaped = new Map([...byYear].map(([y, arr]) => [y, shape(arr)]));
    const norm = new Array(367).fill(null);
    for (let d = 1; d <= 366; d++) {
      const vals = [];
      for (let y = meta.baseline[0]; y <= meta.baseline[1]; y++) {
        const x = shaped.get(y)?.[d];
        if (x !== null && x !== undefined) vals.push(x);
      }
      norm[d] = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
    }
    const normLine = cumulative ? norm : smoothCircular(norm, 31);
    const xs = Array.from({ length: 366 }, (_, k) => k + 1);
    const pts = (arr) => xs.map((d) => [d, arr[d] === null || arr[d] === undefined ? null : +arr[d].toFixed(3)]);

    const [cold, hot] = paintLegend(v, t);
    const mine = shaped.get(state.year);
    const days = xs.filter((d) => mine[d] !== null && mine[d] !== undefined && normLine[d] !== null);
    // The gap between the year and normal, filled by sign: an invisible base and the difference on top of it.
    const gap = (sign, color) => {
      const base = days.map((d) => [d, +Math.min(mine[d], normLine[d]).toFixed(3)]);
      const size = days.map((d) => [d, +Math.max(0, sign * (mine[d] - normLine[d])).toFixed(3)]);
      const common = { type: "line", stack: `gap${sign}`, stackStrategy: "all", symbol: "none", lineStyle: { opacity: 0 }, silent: true,
        tooltip: { show: false }, emphasis: { disabled: true }, z: 2 };
      return [{ ...common, name: "gap", data: base }, { ...common, name: "gap", data: size, areaStyle: { color: alpha(color, 0.34), opacity: 1 } }];
    };
    const lastDay = days.at(-1);


    const o = baseOption(t);
    o.grid = { left: 8, right: 16, top: 28, bottom: 8, containLabel: true };
    o.xAxis = monthAxis(t);
    o.yAxis = valueAxis(t, { name: `${cumulative ? tr("curve.cumulative", { name: v.name }) : v.name} (${v.unit})`, nameTextStyle: { color: t.text2, fontSize: 12, align: "left" } });
    o.animation = entering;
    o.animationDuration = 1700;
    o.animationEasing = "cubicInOut";
    o.series = [
      ...gap(1, hot), ...gap(-1, cold),
      ...years.filter((y) => y !== state.year).map((y) => ({
        name: String(y), type: "line", animation: false, data: pts(shaped.get(y)), showSymbol: false, triggerLineEvent: true, connectNulls: true,
        lineStyle: { width: 1, color: t.axis, opacity: 0.45 }, emphasis: { focus: "none", lineStyle: { width: 2, color: t.text2, opacity: 1 } },
        tooltip: { show: false }, z: 1,
      })),
      lineSeries("norm", pts(normLine), t.series[0], { lineStyle: { width: 2.5, color: t.series[0] }, z: 3, connectNulls: true }),
      lineSeries("year", pts(mine), t.series[1], { z: 4, connectNulls: true,
        lineStyle: { width: 3, color: t.series[1], shadowColor: alpha(t.series[1], 0.55), shadowBlur: 14 } }),
      // the latest day, beating
      { name: "last", type: "effectScatter", data: lastDay ? [[lastDay, +mine[lastDay].toFixed(3)]] : [], symbolSize: 9, z: 5, silent: true, tooltip: { show: false },
        rippleEffect: { scale: 4.5, brushType: "stroke", period: 3.2 }, itemStyle: { color: t.series[1] },
        label: { show: true, position: lastDay > 330 ? "left" : "right", distance: 12, formatter: lastDay ? `${fmtNum(mine[lastDay], v.decimals)} ${v.unit}` : "",
          fontFamily: t.display, fontSize: 13, fontWeight: 600, color: t.text, textBorderColor: t.surface, textBorderWidth: 4 } },
    ];
    o.tooltip.formatter = (params) => {
      const list = Array.isArray(params) ? params : [params];
      const d = list[0].value[0];
      const yv = shaped.get(state.year)?.[d];
      const nv = normLine[d];
      const dec = Math.max(1, v.decimals);
      const node = el("div", { class: "tt" }, el("div", { class: "tt-title" }, doyDate(d, state.year)));
      if (yv !== null && yv !== undefined) node.append(el("div", { class: "tt-row" }, el("i", { class: "key-line", style: `color:${t.series[1]}` }),
        el("b", {}, `${fmtNum(yv, dec)} ${v.unit}`), el("span", {}, String(state.year))));
      if (nv !== null) node.append(el("div", { class: "tt-row" }, el("i", { class: "key-line", style: `color:${t.series[0]}` }),
        el("b", {}, `${fmtNum(nv, dec)} ${v.unit}`), el("span", {}, tr("curve.normalShort"))));
      if (yv !== null && yv !== undefined && nv !== null) {
        const diff = yv - nv;
        node.append(el("div", { class: "tt-row" }, el("i", { class: "key-dash" }),
          el("b", {}, `${fmtSigned(diff, dec)} ${v.unit}`), el("span", {}, diff >= 0 ? tr("aboveNormal") : tr("belowNormal"))));
      }
      return node;
    };
    if (!chart) {
      chart = createChart(chartEl);
      chart.on("click", (p) => {
        const y = Number(p.seriesName);
        if (Number.isInteger(y)) { state.year = y; yearSel.value = String(y); draw(); }
      });
    }
    chart.setOption(o, true);
  }
  drawWhenSeen("curve", chartEl, draw);
}

// ================================================================== 2. stripes
const STRIPE_VARS = [
  { value: "t_mean", how: "mean", unit: "°C", invert: false, dec: 2 },
  { value: "t_min", how: "mean", unit: "°C", invert: false, dec: 2 },
  { value: "t_max", how: "mean", unit: "°C", invert: false, dec: 2 },
  { value: "p_sum", how: "sum", unit: "mm", invert: true, dec: 0 },
  { value: "et0_sum", how: "sum", unit: "mm", invert: false, dec: 0 },
].map((s) => ({ ...s, get label() { return tr(`stripes.var.${s.value}`); } }));

function climateStripes(sec, meta) {
  const ti = getTimeIndex();
  const chartEl = el("div", { class: "chart bleed h-stripes" });
  const note = el("p", { class: "card-sub chart-note" }, BLANK);
  sec.body.append(chartEl, note);
  let cur = STRIPE_VARS.find((s) => s.value === chosen.stripes) || STRIPE_VARS[0];
  sec.controls.append(control(tr("ctl.variable"), select(STRIPE_VARS.map(({ value, label }) => ({ value, label })), cur.value, (v) => {
    cur = STRIPE_VARS.find((s) => s.value === v); chosen.stripes = v; draw();
  })));
  // in place from the start, so nothing moves when the chart is drawn
  let table = null;
  const foot = chartFooter({ note: tr("fullYearsOnly"), onTable: () => (table ? table() : el("div")) });
  sec.card.append(foot);
  async function draw(entering = false) {
    const values = await loadVar(cur.value);
    const t = tokens();
    const annual = resample(values, 0, ti.n - 1, "year", cur.how);
    const yrs = annual.x.map((x) => new Date(x).getUTCFullYear());
    const base = mean(annual.y.filter((_, k) => yrs[k] >= meta.baseline[0] && yrs[k] <= meta.baseline[1]));
    const anom = annual.y.map((y) => y - base);
    const maxAbs = Math.max(...anom.map(Math.abs));
    const d = cur.dec === 0 ? 0 : 1;
    note.textContent = tr("stripes.note", { label: cur.label, a: meta.baseline[0], b: meta.baseline[1], base: fmtNum(base, d), unit: cur.unit })
      + tr(cur.invert ? "stripes.colorsRain" : "stripes.colors") + tr("stripes.fullYears");
    const chart = window.echarts.getInstanceByDom(chartEl) || createChart(chartEl);
    const o = baseOption(t);
    o.grid = { left: 0, right: 0, top: 0, bottom: 26, containLabel: false };
    o.xAxis = categoryAxis(t, yrs.map(String), { axisLine: { show: false },
      axisLabel: { color: t.text2, fontSize: 11, interval: (i, v) => +v % 10 === 0 || i === yrs.length - 1 } });
    const [low, high] = [Math.min(...annual.y), Math.max(...annual.y)], room = high - low;
    o.yAxis = [{ type: "value", show: false, min: 0, max: 1 }, { type: "value", show: false, min: low - room * 0.35, max: high + room * 0.35 }];
    o.animation = entering;
    o.visualMap = { show: false, type: "continuous", dimension: 2, min: -maxAbs, max: maxAbs,
      inRange: { color: cur.invert ? [...t.div].reverse() : t.div }, seriesIndex: 0 };
    o.series = [{ type: "bar", data: yrs.map((y, k) => [k, 1, anom[k]]), barWidth: "100%", barCategoryGap: 0,
      animationDuration: 520, animationDelay: (k) => k * 26, emphasis: { itemStyle: { borderColor: t.text, borderWidth: 1 } } },
    // the value of each year, drawn over its stripe
    { type: "line", yAxisIndex: 1, data: annual.y.map((y) => +y.toFixed(3)), smooth: 0.25, showSymbol: false, silent: true, tooltip: { show: false }, z: 4,
      lineStyle: { color: "#fff", width: 3, shadowColor: "rgba(0,0,0,.6)", shadowBlur: 8, shadowOffsetY: 1 }, animationDuration: 1500, animationDelay: 400,
      markPoint: { symbol: "circle", symbolSize: 10, silent: true, itemStyle: { color: "#fff", shadowColor: "rgba(0,0,0,.6)", shadowBlur: 6 },
        data: [0, yrs.length - 1].map((k) => ({ coord: [k, annual.y[k]],
          label: { show: true, position: "top", offset: [k ? -28 : 28, -6], distance: 10, formatter: `${fmtNum(annual.y[k], d)} ${cur.unit}`,
            fontFamily: t.display, fontSize: 15, fontWeight: 600, color: "#fff", textShadowColor: "rgba(0,0,0,.75)", textShadowBlur: 7 } })) } }];
    o.tooltip = { ...o.tooltip, trigger: "item", formatter: (p) => el("div", { class: "tt" }, el("div", { class: "tt-title" }, String(yrs[p.dataIndex])),
      el("div", { class: "tt-row" }, el("b", {}, `${fmtNum(annual.y[p.dataIndex], d)} ${cur.unit}`), el("span", {}, cur.label.toLowerCase())),
      el("div", { class: "tt-row" }, el("b", {}, `${fmtSigned(anom[p.dataIndex], cur.dec === 0 ? 0 : 2)} ${cur.unit}`), el("span", {}, tr("vsNormal")))) };
    chart.setOption(o, true);
    table = () => tableView([tr("col.year"), `${cur.label} (${cur.unit})`, tr("stripes.diff")],
      yrs.map((y, k) => [String(y), fmtNum(annual.y[k], 1), fmtSigned(anom[k], cur.dec === 0 ? 0 : 2)]));
    // an open table would show the previous variable
    if (sec.card.querySelector(".table-view")) foot.querySelector("button").click();
  }
  drawWhenSeen("stripes", chartEl, draw);
}

// ================================================================== 3. daily fingerprint
const PRINT_VARS = ["t_mean", "t_max", "t_min", "dp_mean", "rh_mean", "sw_sum", "sm_7_28", "ws_mean", "pmsl_mean"];

function dayPrint(sec, meta) {
  const ti = getTimeIndex();
  const chartEl = el("div", { class: "chart h-print" });
  sec.body.append(chartEl);
  const state = chosen.print ??= { v: "t_mean", smooth: true };
  sec.controls.append(
    control(tr("ctl.variable"), varSelect(meta, state.v, (v) => { state.v = v; draw(); }, { filter: (v) => PRINT_VARS.includes(v.id) })),
    el("div", { class: "control" }, el("span", { class: "label" }, tr("ctl.detail")), checkbox(tr("print.smooth"), state.smooth, (c) => { state.smooth = c; draw(); })));

  async function draw() {
    const v = meta.byId[state.v];
    const values = await loadVar(state.v);
    const t = tokens();
    let anom = anomalies(values, meta.baseline);
    if (state.smooth) {
      const s = new Float64Array(ti.n).fill(NaN);
      for (let i = 3; i < ti.n - 3; i++) {
        let sum = 0, c = 0;
        for (let k = i - 3; k <= i + 3; k++) if (!Number.isNaN(anom[k])) { sum += anom[k]; c++; }
        s[i] = c >= 4 ? sum / c : NaN;
      }
      anom = s;
    }
    const years = [];
    for (let y = ti.year[0]; y <= ti.year[ti.n - 1]; y++) years.push(y);
    const data = [];
    for (let i = 0; i < ti.n; i++) {
      if (Number.isNaN(anom[i])) continue;
      const cell = [ti.doy[i] - 1, ti.year[i] - years[0], +anom[i].toFixed(2)];
      data.push(cell);
      // Non-leap years have no Feb 29 (column 59): repeat Feb 28 so no blank stripe appears.
      const y = ti.year[i];
      if (ti.doy[i] === 59 && !((y % 4 === 0 && y % 100 !== 0) || y % 400 === 0)) data.push([59, cell[1], cell[2]]);
    }
    const lim = quantile(sortedFinite(Array.from(anom, Math.abs)), 0.98) || 1;
    const o = baseOption(t);
    o.grid = { left: 8, right: 16, top: 8, bottom: 48, containLabel: true };
    o.xAxis = categoryAxis(t, Array.from({ length: 366 }, (_, k) => String(k + 1)), {
      axisLabel: { color: t.text2, fontSize: 11, interval: (i) => MONTH_STARTS.includes(i + 1), formatter: (s) => MONTHS[MONTH_STARTS.indexOf(+s)] ?? "" },
      splitArea: { show: false } });
    o.yAxis = categoryAxis(t, years.map(String), { inverse: true, axisLabel: { color: t.text2, fontSize: 10, interval: (i, s) => +s % 5 === 0 } });
    o.visualMap = scaleLegend(t, -lim, lim, t.div, { decimals: v.decimals, unit: v.unit, signed: true });
    o.series = [{ type: "heatmap", data, progressive: 4000, emphasis: { itemStyle: { borderColor: t.text, borderWidth: 1 } } }];
    o.tooltip = { ...o.tooltip, trigger: "item", formatter: (p) => {
      const y = years[p.value[1]];
      return el("div", { class: "tt" }, el("div", { class: "tt-title" }, doyDate(p.value[0] + 1, y)),
        el("div", { class: "tt-row" }, el("b", {}, `${fmtSigned(p.value[2], v.decimals)} ${v.unit}`), el("span", {}, tr("vsNormal"))));
    } };
    (window.echarts.getInstanceByDom(chartEl) || createChart(chartEl)).setOption(o, true);
  }
  drawWhenSeen("print", chartEl, draw);
}

// ================================================================== 4. wind scatter
function windScatter(sec, meta) {
  const ti = getTimeIndex();
  const chartEl = el("div", { class: "chart h-circle" });
  const note = el("p", { class: "card-sub chart-note" }, BLANK);
  sec.body.append(chartEl, note);
  const lastYear = ti.year[ti.n - 1];
  const periods = [
    { value: "365", label: tr("wind.last12") },
    { value: "1825", label: tr("wind.last5") },
    ...Array.from({ length: lastYear - ti.year[0] }, (_, k) => ({ value: `y${lastYear - 1 - k}`, label: String(lastYear - 1 - k) })),
    { value: "all", label: tr("wind.all", { a: ti.year[0], b: lastYear }) },
  ];
  let period = chosen.wind ?? "365";
  sec.controls.append(control(tr("ctl.period"), select(periods, period, (v) => { period = chosen.wind = v; draw(); })));

  async function draw(entering = false) {
    const [wd, ws, tm] = await loadVars(["wd_dom", "ws_mean", "t_mean"]);
    const t = tokens();
    const anom = anomalies(tm, meta.baseline);
    let i0 = 0, i1 = ti.n - 1;
    if (period.startsWith("y")) {
      const y = +period.slice(1);
      while (i0 < ti.n && ti.year[i0] < y) i0++;
      i1 = i0;
      while (i1 + 1 < ti.n && ti.year[i1 + 1] === y) i1++;
    } else if (period !== "all") i0 = Math.max(0, ti.n - +period);
    const data = [];
    for (let i = i0; i <= i1; i++) {
      if (Number.isNaN(wd[i]) || Number.isNaN(ws[i]) || Number.isNaN(anom[i])) continue;
      data.push([+ws[i].toFixed(1), wd[i], +anom[i].toFixed(1), ti.ms[i], tm[i]]);
    }
    const south = data.filter((d) => d[1] >= 112.5 && d[1] <= 247.5);
    const north = data.filter((d) => d[1] >= 292.5 || d[1] < 67.5);
    note.textContent = tr("wind.note", { n: fmtInt(data.length), north: fmtSigned(mean(north.map((d) => d[2])), 1),
      south: fmtSigned(mean(south.map((d) => d[2])), 1) });
    const dense = data.length > 3000;
    const o = baseOption(t);
    o.angleAxis = { type: "value", min: 0, max: 360, interval: 45, startAngle: 90, clockwise: true };
    o.visualMap = scaleLegend(t, -6, 6, t.div, { decimals: 0, unit: "°C", signed: true, dimension: 2, seriesIndex: 0 });
    o.series = [{ type: "scatter", coordinateSystem: "polar", data, symbolSize: dense ? 4 : 7, large: dense, largeThreshold: 3000,
      itemStyle: { opacity: dense ? 0.55 : 0.85, borderColor: dense ? undefined : t.surface, borderWidth: dense ? 0 : 1 }, emphasis: { scale: 1.8 }, z: 3 }];
    o.animation = entering;
    // the latest day stands out with a ripple
    if (data.length) o.series.push({ type: "effectScatter", coordinateSystem: "polar", data: [data.at(-1)], symbolSize: 10, z: 4, silent: true, tooltip: { show: false },
      itemStyle: { color: t.brass }, rippleEffect: { scale: 5, brushType: "stroke", period: 3 } });
    applyCompass(o, t, { max: Math.max(...data.map((d) => d[0])), unit: " km/h", radius: "69%", center: ["50%", "46%"] });
    o.tooltip = { ...o.tooltip, trigger: "item", formatter: (p) => el("div", { class: "tt" }, el("div", { class: "tt-title" }, fmtDate(p.value[3])),
      el("div", { class: "tt-row" }, el("b", {}, `${fmtNum(p.value[0], 0)} km/h`), el("span", {}, tr("wind.from", { dir: compass(p.value[1]) }))),
      el("div", { class: "tt-row" }, el("b", {}, `${fmtNum(p.value[4], 1)} °C`), el("span", {}, tr("wind.meanVs", { anom: fmtSigned(p.value[2], 1) })))) };
    (window.echarts.getInstanceByDom(chartEl) || createChart(chartEl)).setOption(o, true);
  }
  drawWhenSeen("wind", chartEl, draw);
}

// ================================================================== 5. quick wind rose
// The simple version: whole year or one season. The Laboratorio has the full
// tool (any month, table, CSV), drawn by the same shared code.
const ROSE_PERIODS = [
  { value: "todo", key: "period.allYear", months: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] },
  { value: "lluviosa", key: "rose.rainy", months: [11, 12, 1, 2, 3] },
  { value: "seca", key: "rose.dry", months: [5, 6, 7, 8, 9] },
];

async function quickRose(sec) {
  let rose = null;
  const chartEl = el("div", { class: "chart h-circle" });
  const more = el("p", { class: "card-sub", style: "margin:8px 0 0" }, tr("rose.moreBefore"),
    el("a", { href: "#/laboratorio?tool=viento" }, tr("rose.moreLink")), tr("rose.moreAfter"));
  sec.body.append(chartEl, more);
  let period = ROSE_PERIODS.find((x) => x.value === chosen.rose) || ROSE_PERIODS[0];
  sec.controls.append(segmented(tr("ctl.period"), ROSE_PERIODS.map(({ value, key }) => ({ value, label: tr(key) })), period.value, (v) => {
    period = ROSE_PERIODS.find((x) => x.value === v); chosen.rose = v; draw();
  }));
  function draw(entering = false) {
    if (!rose) return; // still downloading: it draws itself when it arrives
    const t = tokens();
    const data = roseData(rose, period.months);
    sec.legend.replaceChildren(...roseLegend(data, t));
    const o = roseOption(data, t, { radius: "71%" });
    Object.assign(o, { animation: entering, animationDuration: 900, animationDelay: (k) => k * 45, animationEasing: "cubicOut" });
    (window.echarts.getInstanceByDom(chartEl) || createChart(chartEl)).setOption(o, true);
  }
  rose = await loadJSON("windrose.json");
  drawWhenSeen("rose", chartEl, draw);
}
