// Inicio: the weather now, the basic figures, and a few large interactive
// views of the whole record. Everything is computed from the data on each
// visit; no text on this page needs a manual update.
//
// Layout stability: every block is created at once with its final size, and
// only its contents are filled in when data arrives, so nothing below moves.

import { baseOption, categoryAxis, chartFooter, createChart, lineSeries, scaleLegend, tableView, tokens, valueAxis } from "../charts.js";
import { MONTHS, MONTHS_LONG, compass, fmtDate, fmtNum, fmtSigned, getTimeIndex, loadJSON, loadVar, loadVars } from "../data.js";
import { STATIONS, getForecast, getObservation } from "../live.js";
import { anomalies, mean, quantile, resample, sortedFinite } from "../stats.js";
import { checkbox, control, el, select, varSelect } from "../ui.js";

const MONTH_STARTS = [1, 32, 61, 92, 122, 153, 183, 214, 245, 275, 306, 336];
let refreshTimer = null;

export async function render(root, meta) {
  const ti = getTimeIndex();
  const years = Math.round(ti.n / 365.25);

  // ---------------------------------------------------------------- skeleton
  const nowCard = el("section", { class: "card now-card", "aria-live": "polite", "aria-busy": "true" });
  root.append(el("section", { class: "hero" },
    el("div", { class: "hero-text" },
      el("h1", {}, "El clima de Santa Cruz de la Sierra, desde 1979"),
      el("p", { class: "lead" },
        `${years} años de datos horarios convertidos en ${meta.variables.length} variables diarias: temperatura, lluvia, viento, sol, humedad, suelo y más. `
        + "Explóralos, compáralos y saca tus propias conclusiones."),
      el("div", { class: "hero-actions" },
        el("a", { class: "btn btn-primary", href: "#/explorar" }, "Explorar los datos"),
        el("a", { class: "btn", href: "#/laboratorio" }, "Abrir el laboratorio"))),
    nowCard));

  const tiles = el("div", { class: "grid grid-4" }, ...Array.from({ length: 4 }, () => el("div", { class: "card tile tile-skeleton" })));
  root.append(el("section", { class: "section" }, tiles));

  const curve = section("Curva histórica", "Cada línea gris es un año. Elige una variable y un año para compararlo con los demás y con lo normal.");
  const stripes = section("Barras del clima", "Cada barra es un año, coloreada según cuánto se apartó de lo normal.");
  const print = section("Huella de cada día", "Cada fila es un año y cada columna un día: rojo cuando estuvo por encima de lo normal para esa fecha, azul cuando estuvo por debajo.");
  const wind = section("El viento y la temperatura", "Cada punto es un día: el ángulo dice de dónde vino el viento, la distancia al centro su velocidad, y el color si fue un día cálido o frío para la fecha.");
  root.append(curve.node, stripes.node, print.node, wind.node);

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
}

function section(title, sub) {
  const controls = el("div", { class: "controls" });
  const legend = el("div", { class: "legend" });
  const body = el("div", {});
  const card = el("div", { class: "card" }, controls, legend, body);
  const node = el("section", { class: "section" },
    el("div", { class: "section-head" }, el("h2", {}, title)), el("p", { class: "muted section-sub" }, sub), card);
  return { node, card, controls, legend, body };
}

// ================================================================== now
// The card is always drawn by nowView(): while loading it gets placeholder
// values with the same structure, so the loaded card has exactly the same
// height and nothing below it moves.

const DASH = "–";
// Placeholder texts of realistic length, drawn transparent: they wrap exactly
// like the real values, so the card's height is identical on every screen.
const SKELETON = {
  loading: true, temp: "28°", feel: "Sensación 32°", today: "Hoy medido: máx 34° · mín 26°", sky: "Pocas nubes",
  facts: [["Humedad", "79 %"], ["Punto de rocío", "24 °C"], ["Viento", "11 km/h del NNO"], ["Ráfagas", "sin ráfagas"],
    ["Presión", "1.006 hPa"], ["Visibilidad", "10 km o más"]],
  source: ["Medido en el aeropuerto Viru Viru (a 17 km al norte) · METAR vía Iowa Environmental Mesonet · Ver reporte"],
  forecast: ["lun", "mar", "mié", "jue", "vie", "sáb", "dom"].map((day) => ({ day, max: "30°", min: "22°", rain: "90 %" })),
};

function nowView(card, vm, fc) {
  card.querySelectorAll(".chart").forEach((c) => window.echarts.getInstanceByDom(c)?.dispose());
  const badge = vm.loading ? el("span", { class: "live-badge model" }, "Cargando…")
    : vm.obs ? el("span", { class: "live-badge" }, el("i", { class: "live-dot" }), `Medido hace ${ageText(vm.obs.ageMin)}`)
      : el("span", { class: "live-badge model" }, "Estimación del modelo");
  const chart24 = el("div", { class: "chart", style: "height:120px" });
  card.classList.toggle("is-loading", Boolean(vm.loading));
  card.replaceChildren(
    el("div", { class: "now-head" }, el("h3", {}, "Ahora en Santa Cruz"), badge),
    el("div", { class: "now-main" },
      el("div", { class: "now-temp" }, vm.temp),
      el("div", { class: "muted" }, vm.feel, el("br"), vm.today)),
    el("p", { class: "now-sky" }, vm.sky),
    el("dl", { class: "now-facts" }, ...vm.facts.map(([k, v]) => el("div", {}, el("dt", {}, k), el("dd", {}, v)))),
    el("p", { class: "small muted now-src" }, ...vm.source),
    el("div", { class: "now-sub" }, "Próximas 24 horas"),
    chart24,
    el("div", { class: "forecast", role: "list", "aria-label": "Pronóstico de 7 días" },
      ...vm.forecast.map((f) => el("div", { role: "listitem" }, f.day, el("strong", {}, f.max), f.min, el("br"), f.rain))),
    el("p", { class: "small muted", style: "margin:10px 0 0" }, "Pronóstico de ",
      el("a", { href: "https://open-meteo.com/", rel: "noopener" }, "Open-Meteo.com"), ". El % es la probabilidad de lluvia."));
  if (fc) draw24h(chart24, fc);
}

async function fillNow(card) {
  if (!card.childElementCount || card.getAttribute("aria-busy") === "true") nowView(card, SKELETON, null);
  const [obsR, fcR] = await Promise.allSettled([getObservation(), getForecast()]);
  const obs = obsR.status === "fulfilled" ? obsR.value : null;
  const fc = fcR.status === "fulfilled" ? fcR.value : null;
  card.removeAttribute("aria-busy");
  if (!obs && !fc) {
    nowView(card, { ...SKELETON, loading: false, source: ["No se pudo consultar el tiempo en este momento; se reintentará en unos minutos.", " "] }, null);
    return;
  }
  const now = obs ? {
    temp: obs.temp, feel: obs.feel, rh: obs.rh, dew: obs.dew, wind: obs.windKmh, dir: obs.windDir, gust: obs.gustKmh,
    pressure: obs.pressure, vis: obs.visKm, sky: [obs.weather, obs.sky].filter(Boolean).join(" · ") || null,
  } : {
    temp: fc.current.temperature_2m, feel: fc.current.apparent_temperature, rh: fc.current.relative_humidity_2m, dew: null,
    wind: fc.current.wind_speed_10m, dir: fc.current.wind_direction_10m, gust: fc.current.wind_gusts_10m,
    pressure: fc.current.pressure_msl, vis: null, sky: `${fmtNum(fc.current.cloud_cover, 0)} % de nubosidad`,
  };
  const has = (x) => x !== null && x !== undefined && !Number.isNaN(x);
  const vm = {
    obs,
    temp: `${fmtNum(now.temp, 0)}°`,
    feel: has(now.feel) ? `Sensación ${fmtNum(now.feel, 0)}°` : " ",
    today: obs && has(obs.maxToday) ? `Hoy medido: máx ${fmtNum(obs.maxToday, 0)}° · mín ${fmtNum(obs.minToday, 0)}°`
      : fc ? `Hoy: ${fmtNum(fc.daily.temperature_2m_max[0], 0)}° / ${fmtNum(fc.daily.temperature_2m_min[0], 0)}° (pronóstico)` : " ",
    sky: now.sky ? now.sky[0].toUpperCase() + now.sky.slice(1) : " ",
    // always six facts, in the same order, so the grid never changes size
    facts: [
      ["Humedad", has(now.rh) ? `${fmtNum(now.rh, 0)} %` : DASH],
      ["Punto de rocío", has(now.dew) ? `${fmtNum(now.dew, 0)} °C` : DASH],
      ["Viento", has(now.wind) ? `${fmtNum(now.wind, 0)} km/h${has(now.dir) && now.wind > 1 ? ` del ${compass(now.dir)}` : ""}` : DASH],
      ["Ráfagas", now.gust ? `${fmtNum(now.gust, 0)} km/h` : "sin ráfagas"],
      ["Presión", has(now.pressure) ? `${fmtNum(now.pressure, 0)} hPa` : DASH],
      ["Visibilidad", has(now.vis) ? (now.vis >= 9.9 ? "10 km o más" : `${fmtNum(now.vis, 1)} km`) : DASH],
    ],
    source: obs
      ? [`Medido en el ${STATIONS[obs.station].name} (${STATIONS[obs.station].where}) · METAR vía `,
        el("a", { href: "https://mesonet.agron.iastate.edu/", rel: "noopener" }, "Iowa Environmental Mesonet"), " · ",
        el("abbr", { title: obs.raw, tabindex: "0" }, "Ver reporte")]
      : ["Las estaciones no reportaron en las últimas 3 horas; se muestra la estimación de ",
        el("a", { href: "https://open-meteo.com/", rel: "noopener" }, "Open-Meteo"), "."],
    forecast: fc ? fc.daily.time.map((day, k) => ({
      day: new Date(day + "T12:00:00").toLocaleDateString("es-BO", { weekday: "short" }).replace(".", ""),
      max: `${fmtNum(fc.daily.temperature_2m_max[k], 0)}°`, min: `${fmtNum(fc.daily.temperature_2m_min[k], 0)}°`,
      rain: fc.daily.precipitation_probability_max[k] >= 30 ? `${fc.daily.precipitation_probability_max[k]} %` : " ",
    })) : SKELETON.forecast,
  };
  nowView(card, vm, fc);
}

function ageText(min) {
  if (min < 1) return "menos de un minuto";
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
  o.series = [lineSeries("Temperatura", h.temperature_2m, t.series[1], { smooth: true, areaStyle: { color: t.series[1], opacity: 0.08 } })];
  o.tooltip.formatter = (params) => {
    const k = params[0].dataIndex;
    return el("div", { class: "tt" }, el("div", { class: "tt-title" }, `${h.time[k].slice(11, 16)} h`),
      el("div", { class: "tt-row" }, el("b", {}, `${fmtNum(h.temperature_2m[k], 0)} °C`), el("span", {}, "temperatura")),
      el("div", { class: "tt-row" }, el("b", {}, `${h.precipitation_probability[k] ?? "–"} %`), el("span", {}, "probabilidad de lluvia")));
  };
  chart.setOption(o);
}

// ================================================================== tiles
async function fillTiles(container, meta) {
  const ti = getTimeIndex();
  const [a, pSum] = await Promise.all([loadJSON("analysis.json"), loadVar("p_sum")]);
  const w = a.warming;
  const rain = resample(pSum, 0, ti.n - 1, "year", "sum");
  const rainBase = mean(rain.y.filter((_, k) => {
    const y = new Date(rain.x[k]).getUTCFullYear();
    return y >= meta.baseline[0] && y <= meta.baseline[1];
  }));
  const ex = w.extremes;
  const hottest = w.hottest_years[0];
  const tr = w.trend.t_mean;
  container.replaceChildren(
    tile(`${fmtSigned(tr.total, 1)} °C`, `desde ${tr.from}`,
      `Cambio de la temperatura media ${tr.from}–${tr.to} (${fmtSigned(tr.per_decade, 2)} °C por década).`),
    tile(String(hottest.year), "el año más caluroso",
      `Temperatura media de ${fmtNum(hottest.t_mean, 1)} °C, ${fmtSigned(hottest.anom, 1)} °C sobre lo normal.`),
    tile(`${fmtNum(rainBase, 0)} mm`, "de lluvia en un año normal", `Promedio ${meta.baseline[0]}–${meta.baseline[1]}.`),
    tile(`${fmtNum(ex.last_decade.tn90p, 0)} noches`, "cálidas por año",
      `En ${ex.last_label}, frente a ${fmtNum(ex.first_decade.tn90p, 0)} en ${ex.first_label}. `
      + `Noche cálida: mínima entre el 10 % más alto de ${meta.baseline[0]}–${meta.baseline[1]} para esa fecha.`),
  );
}

function tile(value, label, note) {
  return el("div", { class: "card tile" },
    el("div", { class: "tile-value" }, value), el("div", { class: "tile-label" }, label), el("div", { class: "tile-note" }, note));
}

// ================================================================== 1. historic curve
function monthAxis(t) {
  return {
    type: "value", min: 1, max: 367, axisLine: { lineStyle: { color: t.axis } }, axisTick: { show: false }, splitLine: { show: false },
    axisLabel: { color: t.text2, fontSize: 11, customValues: MONTH_STARTS, formatter: (d) => MONTHS[MONTH_STARTS.indexOf(d)] ?? "" },
  };
}

/** Day d of the fixed 366-day calendar (day 60 = Feb 29) as "12 de julio". */
function doyDate(d) {
  const date = new Date(Date.UTC(2000, 0, d)); // 2000 is a leap year: same calendar
  return `${date.getUTCDate()} de ${MONTHS_LONG[date.getUTCMonth()]}`;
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
  const state = { v: "t_max", year: ti.year[ti.n - 1], smooth: 15 };
  const chartEl = el("div", { class: "chart", style: "height:480px" });
  sec.body.append(chartEl);

  const yearSel = select(years.slice().reverse().map((y) => ({ value: String(y), label: String(y) })), String(state.year), (v) => { state.year = +v; draw(); });
  const smoothSel = select([{ value: "1", label: "Ninguno" }, { value: "7", label: "7 días" }, { value: "15", label: "15 días" }, { value: "31", label: "31 días" }],
    "15", (v) => { state.smooth = +v; draw(); });
  const smoothCtl = control("Suavizado", smoothSel);
  sec.controls.append(control("Variable", varSelect(meta, state.v, (v) => { state.v = v; draw(); }, { filter: (v) => v.kind === "numeric" })),
    control("Año destacado", yearSel), smoothCtl);

  let chart = null;
  async function draw() {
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

    sec.legend.replaceChildren(
      el("span", { class: "legend-item" }, el("i", { class: "key-line", style: `color:${t.series[1]}` }), String(state.year)),
      el("span", { class: "legend-item" }, el("i", { class: "key-line", style: `color:${t.series[0]}` }), `Lo normal (${meta.baseline[0]}–${meta.baseline[1]})`),
      el("span", { class: "legend-item" }, el("i", { class: "key-line", style: `color:${t.axis}` }), "Otros años (toca una línea para destacarla)"));

    const o = baseOption(t);
    o.grid = { left: 8, right: 16, top: 28, bottom: 8, containLabel: true };
    o.xAxis = monthAxis(t);
    o.yAxis = valueAxis(t, { name: `${cumulative ? `${v.name} acumulada` : v.name} (${v.unit})`, nameTextStyle: { color: t.text2, fontSize: 12, align: "left" } });
    o.series = [
      ...years.filter((y) => y !== state.year).map((y) => ({
        name: String(y), type: "line", data: pts(shaped.get(y)), showSymbol: false, triggerLineEvent: true, connectNulls: true,
        lineStyle: { width: 1, color: t.axis, opacity: 0.45 }, emphasis: { focus: "none", lineStyle: { width: 2, color: t.text2, opacity: 1 } },
        tooltip: { show: false }, z: 1,
      })),
      lineSeries("norm", pts(normLine), t.series[0], { lineStyle: { width: 2.5, color: t.series[0] }, z: 3, connectNulls: true }),
      lineSeries("year", pts(shaped.get(state.year)), t.series[1], { lineStyle: { width: 2.5, color: t.series[1] }, z: 4, connectNulls: true }),
    ];
    o.tooltip.formatter = (params) => {
      const list = Array.isArray(params) ? params : [params];
      const d = list[0].value[0];
      const yv = shaped.get(state.year)?.[d];
      const nv = normLine[d];
      const dec = Math.max(1, v.decimals);
      const node = el("div", { class: "tt" }, el("div", { class: "tt-title" }, `${doyDate(d, state.year)} de ${state.year}`));
      if (yv !== null && yv !== undefined) node.append(el("div", { class: "tt-row" }, el("i", { class: "key-line", style: `color:${t.series[1]}` }),
        el("b", {}, `${fmtNum(yv, dec)} ${v.unit}`), el("span", {}, String(state.year))));
      if (nv !== null) node.append(el("div", { class: "tt-row" }, el("i", { class: "key-line", style: `color:${t.series[0]}` }),
        el("b", {}, `${fmtNum(nv, dec)} ${v.unit}`), el("span", {}, "lo normal")));
      if (yv !== null && yv !== undefined && nv !== null) {
        const diff = yv - nv;
        node.append(el("div", { class: "tt-row" }, el("i", { class: "key-dash" }),
          el("b", {}, `${fmtSigned(diff, dec)} ${v.unit}`), el("span", {}, diff >= 0 ? "por encima de lo normal" : "por debajo de lo normal")));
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
  draw();
}

// ================================================================== 2. stripes
const STRIPE_VARS = [
  { value: "t_mean", label: "Temperatura media", how: "mean", unit: "°C", invert: false, dec: 2 },
  { value: "t_min", label: "Temperatura mínima", how: "mean", unit: "°C", invert: false, dec: 2 },
  { value: "t_max", label: "Temperatura máxima", how: "mean", unit: "°C", invert: false, dec: 2 },
  { value: "p_sum", label: "Lluvia del año", how: "sum", unit: "mm", invert: true, dec: 0 },
  { value: "et0_sum", label: "Demanda de agua (evapotranspiración)", how: "sum", unit: "mm", invert: false, dec: 0 },
];

function climateStripes(sec, meta) {
  const ti = getTimeIndex();
  const chartEl = el("div", { class: "chart", style: "height:230px" });
  const note = el("p", { class: "card-sub", style: "margin:8px 0 0" });
  sec.body.append(chartEl, note);
  let cur = STRIPE_VARS[0];
  sec.controls.append(control("Variable", select(STRIPE_VARS.map(({ value, label }) => ({ value, label })), cur.value, (v) => {
    cur = STRIPE_VARS.find((s) => s.value === v); draw();
  })));
  let foot = null;
  async function draw() {
    const values = await loadVar(cur.value);
    const t = tokens();
    const annual = resample(values, 0, ti.n - 1, "year", cur.how);
    const yrs = annual.x.map((x) => new Date(x).getUTCFullYear());
    const base = mean(annual.y.filter((_, k) => yrs[k] >= meta.baseline[0] && yrs[k] <= meta.baseline[1]));
    const anom = annual.y.map((y) => y - base);
    const maxAbs = Math.max(...anom.map(Math.abs));
    const d = cur.dec === 0 ? 0 : 1;
    note.textContent = `${cur.label}, comparada con el promedio ${meta.baseline[0]}–${meta.baseline[1]} (${fmtNum(base, d)} ${cur.unit}). `
      + (cur.invert ? "Azul: más lluvioso; rojo: más seco." : "Azul: menos; rojo: más.") + " Solo años completos.";
    const chart = window.echarts.getInstanceByDom(chartEl) || createChart(chartEl);
    const o = baseOption(t);
    o.grid = { left: 0, right: 0, top: 0, bottom: 22, containLabel: false };
    o.xAxis = categoryAxis(t, yrs.map(String), { axisLine: { show: false },
      axisLabel: { color: t.text2, fontSize: 11, interval: (i, v) => +v % 10 === 0 || i === yrs.length - 1 } });
    o.yAxis = { type: "value", show: false, min: 0, max: 1 };
    o.visualMap = { show: false, type: "continuous", dimension: 2, min: -maxAbs, max: maxAbs,
      inRange: { color: cur.invert ? [...t.div].reverse() : t.div }, seriesIndex: 0 };
    o.series = [{ type: "bar", data: yrs.map((y, k) => [k, 1, anom[k]]), barWidth: "100%", barCategoryGap: 0,
      emphasis: { itemStyle: { borderColor: t.text, borderWidth: 1 } } }];
    o.tooltip = { ...o.tooltip, trigger: "item", formatter: (p) => el("div", { class: "tt" }, el("div", { class: "tt-title" }, String(yrs[p.dataIndex])),
      el("div", { class: "tt-row" }, el("b", {}, `${fmtNum(annual.y[p.dataIndex], d)} ${cur.unit}`), el("span", {}, cur.label.toLowerCase())),
      el("div", { class: "tt-row" }, el("b", {}, `${fmtSigned(anom[p.dataIndex], cur.dec === 0 ? 0 : 2)} ${cur.unit}`), el("span", {}, "frente a lo normal"))) };
    chart.setOption(o, true);
    foot?.remove();
    sec.card.querySelector(".table-view")?.remove();
    foot = chartFooter({ note: "solo años completos", onTable: () => tableView(["Año", `${cur.label} (${cur.unit})`, "Diferencia con lo normal"],
      yrs.map((y, k) => [String(y), fmtNum(annual.y[k], 1), fmtSigned(anom[k], cur.dec === 0 ? 0 : 2)])) });
    sec.card.append(foot);
  }
  draw();
}

// ================================================================== 3. daily fingerprint
const PRINT_VARS = ["t_mean", "t_max", "t_min", "dp_mean", "rh_mean", "sw_sum", "sm_7_28", "ws_mean", "pmsl_mean"];

function dayPrint(sec, meta) {
  const ti = getTimeIndex();
  const chartEl = el("div", { class: "chart", style: "height:520px" });
  sec.body.append(chartEl);
  const state = { v: "t_mean", smooth: true };
  sec.controls.append(
    control("Variable", varSelect(meta, state.v, (v) => { state.v = v; draw(); }, { filter: (v) => PRINT_VARS.includes(v.id) })),
    el("div", { class: "control" }, el("span", { class: "label" }, "Detalle"), checkbox("Suavizar una semana", state.smooth, (c) => { state.smooth = c; draw(); })));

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
      return el("div", { class: "tt" }, el("div", { class: "tt-title" }, `${doyDate(p.value[0] + 1, y)} de ${y}`),
        el("div", { class: "tt-row" }, el("b", {}, `${fmtSigned(p.value[2], v.decimals)} ${v.unit}`), el("span", {}, "frente a lo normal")));
    } };
    (window.echarts.getInstanceByDom(chartEl) || createChart(chartEl)).setOption(o, true);
  }
  draw();
}

// ================================================================== 4. wind scatter
function windScatter(sec, meta) {
  const ti = getTimeIndex();
  const chartEl = el("div", { class: "chart", style: "height:560px" });
  const note = el("p", { class: "card-sub", style: "margin:8px 0 0" });
  sec.body.append(chartEl, note);
  const lastYear = ti.year[ti.n - 1];
  const periods = [
    { value: "365", label: "Últimos 12 meses" },
    { value: "1825", label: "Últimos 5 años" },
    ...Array.from({ length: lastYear - ti.year[0] }, (_, k) => ({ value: `y${lastYear - 1 - k}`, label: String(lastYear - 1 - k) })),
    { value: "all", label: `Todo (${ti.year[0]}–${lastYear})` },
  ];
  let period = "365";
  sec.controls.append(control("Período", select(periods, period, (v) => { period = v; draw(); })));

  async function draw() {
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
    note.textContent = `${data.length.toLocaleString("es")} días. Con viento del norte, la temperatura media quedó en promedio ${fmtSigned(mean(north.map((d) => d[2])), 1)} °C `
      + `respecto de lo normal para la fecha; con viento del sur, ${fmtSigned(mean(south.map((d) => d[2])), 1)} °C.`;
    const dense = data.length > 3000;
    const o = baseOption(t);
    o.polar = { radius: ["0%", "78%"], center: ["50%", "48%"] };
    o.angleAxis = { type: "value", min: 0, max: 360, interval: 45, startAngle: 90, clockwise: true,
      axisLine: { lineStyle: { color: t.axis } }, axisTick: { show: false }, splitLine: { show: true, lineStyle: { color: t.grid } },
      axisLabel: { color: t.text2, fontSize: 12, formatter: (d) => ({ 0: "N", 45: "NE", 90: "E", 135: "SE", 180: "S", 225: "SO", 270: "O", 315: "NO" }[d] ?? "") } };
    o.radiusAxis = { type: "value", min: 0, axisLine: { show: false }, axisTick: { show: false }, splitLine: { lineStyle: { color: t.grid } },
      axisLabel: { color: t.text2, fontSize: 10, formatter: (x) => `${fmtNum(x, 0)} km/h` } };
    o.visualMap = scaleLegend(t, -6, 6, t.div, { decimals: 0, unit: "°C", signed: true, dimension: 2, seriesIndex: 0 });
    o.series = [{ type: "scatter", coordinateSystem: "polar", data, symbolSize: dense ? 4 : 7, large: dense, largeThreshold: 3000,
      itemStyle: { opacity: dense ? 0.55 : 0.85, borderColor: dense ? undefined : t.surface, borderWidth: dense ? 0 : 1 }, emphasis: { scale: 1.8 } }];
    o.tooltip = { ...o.tooltip, trigger: "item", formatter: (p) => el("div", { class: "tt" }, el("div", { class: "tt-title" }, fmtDate(p.value[3])),
      el("div", { class: "tt-row" }, el("b", {}, `${fmtNum(p.value[0], 0)} km/h`), el("span", {}, `viento del ${compass(p.value[1])}`)),
      el("div", { class: "tt-row" }, el("b", {}, `${fmtNum(p.value[4], 1)} °C`), el("span", {}, `media (${fmtSigned(p.value[2], 1)} °C frente a lo normal)`))) };
    (window.echarts.getInstanceByDom(chartEl) || createChart(chartEl)).setOption(o, true);
  }
  draw();
}
