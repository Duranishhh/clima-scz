// Inicio: what the weather is doing now, and the big picture in four numbers.

import {
  axisTooltip, bandSeries, baseOption, categoryAxis, chartFooter, createChart, lineSeries,
  tableView, timeAxis, tokens, valueAxis,
} from "../charts.js";
import { compass, fmtDate, fmtNum, fmtSigned, getTimeIndex, loadJSON, loadVar, loadVars } from "../data.js";
import { dailyClimatology, mean, resample } from "../stats.js";
import { el } from "../ui.js";

export async function render(root, meta) {
  const ti = getTimeIndex();
  const years = Math.round(ti.n / 365.25);

  // ---------------------------------------------------------------- hero
  const nowCard = el("section", { class: "card now-card", "aria-live": "polite" },
    el("h3", {}, "Ahora en Santa Cruz"), el("p", { class: "muted small" }, "Consultando el pronóstico…"));
  root.append(el("section", { class: "hero" },
    el("div", { class: "hero-text" },
      el("h1", {}, "El clima de Santa Cruz de la Sierra, desde 1979"),
      el("p", { class: "lead" },
        `${years} años de datos horarios convertidos en ${meta.variables.length} variables diarias: temperatura, lluvia, viento, sol, humedad, suelo y más. `
        + "Se actualiza solo, todos los días."),
      el("div", { class: "hero-actions" },
        el("a", { class: "btn btn-primary", href: "#/explorar" }, "Explorar los datos"),
        el("a", { class: "btn", href: "#/analisis" }, "Leer el análisis"))),
    nowCard));
  loadNow(nowCard);

  // ---------------------------------------------------------------- numbers
  const [tMean, tMax, pSum] = await loadVars(["t_mean", "t_max", "p_sum"]);
  const lastFullYear = ti.month[ti.n - 1] === 12 && ti.day[ti.n - 1] === 31 ? ti.year[ti.n - 1] : ti.year[ti.n - 1] - 1;
  const annual = resample(tMean, 0, ti.n - 1, "year", "mean");
  const annYears = annual.x.map((x) => new Date(x).getUTCFullYear());
  const baseMean = mean(annual.y.filter((_, k) => annYears[k] >= meta.baseline[0] && annYears[k] <= meta.baseline[1]));
  // The trend comes from the analysis (Theil-Sen), so Inicio and Análisis
  // always quote the same number.
  const trend = (await loadJSON("analysis.json")).warming.trend.t_mean;
  const hottest = annYears[annual.y.indexOf(Math.max(...annual.y))];

  const rain = resample(pSum, 0, ti.n - 1, "year", "sum");
  const rainBase = mean(rain.y.filter((_, k) => {
    const y = new Date(rain.x[k]).getUTCFullYear();
    return y >= meta.baseline[0] && y <= meta.baseline[1];
  }));

  // Warm nights: minimum above the 90th percentile of 1991-2020 for that date
  // (TN90p). Used instead of hot days because the station check confirms the
  // reanalysis' minimum-temperature trend but not its maximum-temperature one.
  const tMin = await loadVar("t_min");
  const climMin = dailyClimatology(tMin, meta.baseline);
  const clim = dailyClimatology(tMax, meta.baseline);
  const hotByYear = new Map();
  for (let i = 0; i < ti.n; i++) {
    const y = ti.year[i];
    if (y > lastFullYear) break;
    hotByYear.set(y, (hotByYear.get(y) || 0) + (tMin[i] > climMin.p90[ti.doy[i]] ? 1 : 0));
  }
  const decade = (a, b) => mean([...hotByYear].filter(([y]) => y >= a && y <= b).map(([, n]) => n));
  const first10 = decade(annYears[0], annYears[0] + 9);
  const last10 = decade(lastFullYear - 9, lastFullYear);

  root.append(el("section", { class: "section" },
    el("div", { class: "grid grid-4" },
      tile(`${fmtSigned(trend.total, 1)} °C`, `desde ${trend.from}`,
        `Cambio de la temperatura media ${trend.from}–${trend.to} (${fmtSigned(trend.per_decade, 2)} °C por década, Theil-Sen).`),
      tile(String(hottest), "el año más caluroso",
        `Temperatura media de ${fmtNum(Math.max(...annual.y), 1)} °C, ${fmtSigned(Math.max(...annual.y) - baseMean, 1)} °C sobre lo normal.`),
      tile(`${fmtNum(rainBase, 0)} mm`, "de lluvia en un año normal",
        `Promedio ${meta.baseline[0]}–${meta.baseline[1]}. Casi dos tercios caen entre noviembre y marzo.`),
      tile(`${fmtNum(last10, 0)} noches`, "cálidas por año",
        `En la última década (${lastFullYear - 9}–${lastFullYear}), frente a ${fmtNum(first10, 0)} en ${annYears[0]}–${annYears[0] + 9}. `
        + "Noche cálida: mínima entre el 10 % más alto de 1991–2020 para esa fecha."),
    )));

  // ---------------------------------------------------------------- stripes
  const stripes = el("div", { class: "chart", style: "height:200px", role: "img",
    "aria-label": `Anomalía anual de la temperatura media, ${annYears[0]} a ${annYears[annYears.length - 1]}` });
  const stripeCard = el("section", { class: "card" },
    el("h3", {}, "Cada barra es un año"),
    el("p", { class: "card-sub" }, `Temperatura media anual comparada con el promedio ${meta.baseline[0]}–${meta.baseline[1]} (${fmtNum(baseMean, 1)} °C). Azul: más frío; rojo: más cálido.`),
    stripes);
  root.append(el("section", { class: "section" }, stripeCard));
  drawStripes(stripes, annYears, annual.y.map((y) => y - baseMean));
  stripeCard.append(chartFooter({
    note: "solo años completos",
    onTable: () => tableView(["Año", "Temperatura media (°C)", "Anomalía (°C)"],
      annYears.map((y, k) => [String(y), fmtNum(annual.y[k], 2), fmtSigned(annual.y[k] - baseMean, 2)])),
  }));

  // ---------------------------------------------------------------- recent
  const recentA = el("div", { class: "chart chart-md" });
  const recentB = el("div", { class: "chart chart-md" });
  root.append(el("section", { class: "section" },
    el("div", { class: "section-head" }, el("h2", {}, "¿Cómo viene el año?"),
      el("span", { class: "muted small" }, `Datos hasta el ${fmtDate(ti.ms[ti.n - 1])} (el reanálisis llega con ~5 días de retraso)`)),
    el("div", { class: "grid grid-2" },
      el("section", { class: "card" }, el("h3", {}, "Temperatura máxima, últimos 120 días"),
        el("p", { class: "card-sub" }, "Frente al rango en que caen 8 de cada 10 días de 1991–2020 para la misma fecha."), recentA),
      el("section", { class: "card" }, el("h3", {}, `Lluvia acumulada en ${ti.year[ti.n - 1]}`),
        el("p", { class: "card-sub" }, "Frente al rango normal de lluvia acumulada a la misma fecha (1991–2020)."), recentB))));
  drawRecent(recentA, tMax, clim, meta);
  drawRainYear(recentB, pSum, meta);

  // ---------------------------------------------------------------- nav cards
  root.append(el("section", { class: "section" },
    el("div", { class: "grid grid-3 nav-cards" },
      navCard("#/explorar", "Explorar", `Las ${meta.variables.length} variables en el tiempo: diarias, semanales, mensuales o anuales, como valores o como anomalías.`),
      navCard("#/laboratorio", "Laboratorio", "Correlaciones, comparar años, umbrales y rachas, distribución, ciclo diario, calendario y rosa de vientos."),
      navCard("#/analisis", "Análisis", "Qué dicen los datos: el calentamiento, la lluvia, los surazos, el viento y el sol de Santa Cruz."),
    )));
}

function tile(value, label, note) {
  return el("div", { class: "card tile" },
    el("div", { class: "tile-value" }, value),
    el("div", { class: "tile-label" }, label),
    el("div", { class: "tile-note" }, note));
}

function navCard(href, title, text) {
  return el("a", { class: "card", href }, el("h3", {}, title, " →"), el("p", {}, text));
}

function drawStripes(node, years, anomalies) {
  const t = tokens();
  const maxAbs = Math.max(...anomalies.map(Math.abs));
  const chart = createChart(node);
  const option = baseOption(t);
  option.grid = { left: 0, right: 0, top: 0, bottom: 22, containLabel: false };
  option.xAxis = categoryAxis(t, years.map(String), { axisLine: { show: false },
    axisLabel: { color: t.text2, fontSize: 11, interval: (i, v) => +v % 10 === 0 || i === years.length - 1 } });
  option.yAxis = { type: "value", show: false, min: 0, max: 1 };
  option.visualMap = { show: false, type: "continuous", dimension: 2, min: -maxAbs, max: maxAbs,
    inRange: { color: t.div }, seriesIndex: 0 };
  option.series = [{ type: "bar", data: years.map((y, k) => [k, 1, anomalies[k]]), barWidth: "100%",
    barCategoryGap: 0, emphasis: { itemStyle: { borderColor: t.text, borderWidth: 1 } } }];
  option.tooltip = { ...option.tooltip, trigger: "item",
    formatter: (p) => `${years[p.dataIndex]}: ${fmtSigned(anomalies[p.dataIndex], 2)} °C` };
  chart.setOption(option);
}

function drawRecent(node, tMax, clim, meta) {
  const ti = getTimeIndex();
  const t = tokens();
  const i0 = Math.max(0, ti.n - 120);
  const x = [], y = [], lo = [], hi = [];
  for (let i = i0; i < ti.n; i++) {
    x.push(ti.ms[i]); y.push([ti.ms[i], tMax[i]]);
    lo.push(clim.p10[ti.doy[i]]); hi.push(clim.p90[ti.doy[i]]);
  }
  const chart = createChart(node);
  const option = baseOption(t);
  option.xAxis = timeAxis(t);
  option.yAxis = valueAxis(t, { axisLabel: { color: t.text2, fontSize: 11, formatter: "{value} °C" } });
  option.series = [...bandSeries(x, lo, hi, t.surface3), lineSeries("Temperatura máxima", y, t.series[0])];
  option.tooltip.formatter = axisTooltip({ rows: (list) => list.filter((p) => p.seriesName === "Temperatura máxima").map((p) => {
    const i = ti.n - 120 + p.dataIndex;
    return { color: t.series[0], value: `${fmtNum(p.value[1], 1)} °C`, label: `máxima (normal ${fmtNum(clim.p10[ti.doy[i]], 1)}–${fmtNum(clim.p90[ti.doy[i]], 1)})` };
  }) });
  chart.setOption(option);
}

function drawRainYear(node, pSum, meta) {
  const ti = getTimeIndex();
  const t = tokens();
  const year = ti.year[ti.n - 1];
  // cumulative rain by day of year for every baseline year, then percentiles
  const cum = new Map();
  for (let i = 0; i < ti.n; i++) {
    const y = ti.year[i];
    if (!cum.has(y)) cum.set(y, new Float64Array(367).fill(NaN));
    const arr = cum.get(y);
    const prev = ti.doy[i] > 1 ? lastFinite(arr, ti.doy[i] - 1) : 0;
    arr[ti.doy[i]] = prev + (Number.isNaN(pSum[i]) ? 0 : pSum[i]);
  }
  // non-leap years have no Feb 29 (day 60): carry the total so every year has a value there
  for (const [y, arr] of cum) if (Number.isNaN(arr[60]) && !Number.isNaN(arr[59])) arr[60] = arr[59];
  const lo = [], hi = [], mid = [], x = [];
  for (let d = 1; d <= 366; d++) {
    const vals = [];
    for (let y = meta.baseline[0]; y <= meta.baseline[1]; y++) {
      const v = cum.get(y)?.[d];
      if (v !== undefined && !Number.isNaN(v)) vals.push(v);
    }
    vals.sort((a, b) => a - b);
    x.push(d);
    lo.push(q(vals, 0.1)); mid.push(q(vals, 0.5)); hi.push(q(vals, 0.9));
  }
  const cur = cum.get(year);
  const curData = x.map((d) => [d, Number.isNaN(cur[d]) ? null : +cur[d].toFixed(1)]);
  const chart = createChart(node);
  const option = baseOption(t);
  const monthStarts = [1, 32, 61, 92, 122, 153, 183, 214, 245, 275, 306, 336];
  option.xAxis = { type: "value", min: 1, max: 366, axisLine: { lineStyle: { color: t.axis } }, axisTick: { show: false },
    splitLine: { show: false }, interval: 30.5,
    axisLabel: { color: t.text2, fontSize: 11, customValues: monthStarts,
      formatter: (d) => ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"][monthStarts.indexOf(d)] ?? "" } };
  option.yAxis = valueAxis(t, { min: 0, axisLabel: { color: t.text2, fontSize: 11, formatter: "{value} mm" } });
  option.series = [
    ...bandSeries(x, lo, hi, t.surface3),
    { ...lineSeries("Mediana 1991–2020", x.map((d, k) => [d, +mid[k].toFixed(1)]), t.text2),
      lineStyle: { width: 1.5, type: [6, 4], color: t.text2 } },
    lineSeries(String(year), curData, t.series[0]),
  ];
  option.tooltip.formatter = axisTooltip({ rows: (list) => list.filter((p) => !String(p.seriesName).startsWith("Rango")).map((p) => ({
    color: p.seriesName === String(year) ? t.series[0] : t.text2, dash: p.seriesName !== String(year),
    value: p.value[1] === null ? "–" : `${fmtNum(p.value[1], 0)} mm`, label: p.seriesName })) });
  option.tooltip.formatter = wrapDoyTitle(option.tooltip.formatter);
  chart.setOption(option);
}

function wrapDoyTitle(fn) {
  return (params) => {
    const node = fn(params);
    const d = (Array.isArray(params) ? params[0] : params).value[0];
    const date = new Date(Date.UTC(2000, 0, d));
    node.querySelector(".tt-title").textContent = `al ${date.getUTCDate()} de ${["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"][date.getUTCMonth()]}`;
    return node;
  };
}

function lastFinite(arr, d) {
  for (let k = d; k >= 1; k--) if (!Number.isNaN(arr[k])) return arr[k];
  return 0;
}
function q(s, p) {
  if (!s.length) return NaN;
  const h = (s.length - 1) * p, lo = Math.floor(h), hi = Math.ceil(h);
  return s[lo] + (s[hi] - s[lo]) * (h - lo);
}

// ------------------------------------------------------------------ live
async function loadNow(card) {
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.search = new URLSearchParams({
    latitude: "-17.7833", longitude: "-63.1833", timezone: "America/La_Paz", forecast_days: "7",
    current: "temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,wind_direction_10m,precipitation,cloud_cover",
    daily: "temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max",
  });
  try {
    const r = await fetch(url);
    if (!r.ok) throw new Error(r.status);
    const d = await r.json();
    const c = d.current;
    const time = new Date(c.time);
    card.replaceChildren(
      el("h3", {}, "Ahora en Santa Cruz"),
      el("p", { class: "card-sub" }, `${time.toLocaleDateString("es-BO", { weekday: "long", day: "numeric", month: "long" })}, ${c.time.slice(11, 16)} h`),
      el("div", { class: "now-main" },
        el("div", { class: "now-temp" }, `${fmtNum(c.temperature_2m, 0)}°`),
        el("div", { class: "muted" }, `Sensación ${fmtNum(c.apparent_temperature, 0)}°`, el("br"),
          `Hoy ${fmtNum(d.daily.temperature_2m_max[0], 0)}° / ${fmtNum(d.daily.temperature_2m_min[0], 0)}°`)),
      el("dl", { class: "now-facts" },
        el("dt", {}, "Humedad"), el("dd", {}, `${fmtNum(c.relative_humidity_2m, 0)} %`),
        el("dt", {}, "Viento"), el("dd", {}, `${fmtNum(c.wind_speed_10m, 0)} km/h del ${compass(c.wind_direction_10m)}`),
        el("dt", {}, "Nubosidad"), el("dd", {}, `${fmtNum(c.cloud_cover, 0)} %`),
        el("dt", {}, "Lluvia (última hora)"), el("dd", {}, `${fmtNum(c.precipitation, 1)} mm`)),
      el("div", { class: "forecast", role: "list", "aria-label": "Pronóstico de 7 días" },
        ...d.daily.time.map((day, k) => el("div", { role: "listitem" },
          new Date(day + "T12:00:00").toLocaleDateString("es-BO", { weekday: "short" }).replace(".", ""),
          el("strong", {}, `${fmtNum(d.daily.temperature_2m_max[k], 0)}°`),
          `${fmtNum(d.daily.temperature_2m_min[k], 0)}°`, el("br"),
          d.daily.precipitation_probability_max[k] >= 30 ? `${d.daily.precipitation_probability_max[k]} % lluvia` : " "))),
      el("p", { class: "small muted", style: "margin:12px 0 0" }, "Pronóstico en tiempo real de ",
        el("a", { href: "https://open-meteo.com/", rel: "noopener" }, "Open-Meteo.com"),
        ". Es otra fuente que el histórico (modelos de pronóstico, no reanálisis), por eso no se compara con él."),
    );
  } catch {
    card.replaceChildren(el("h3", {}, "Ahora en Santa Cruz"),
      el("p", { class: "muted small" }, "No se pudo consultar el pronóstico en este momento."));
  }
}
