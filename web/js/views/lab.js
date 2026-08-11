// Laboratorio: analysis tools anyone can drive without code.

import {
  axisTooltip, bandSeries, baseOption, categoryAxis, chartFooter, createChart, disposeAll, downloadCSV,
  lineSeries, scaleLegend, tableView, tokens, valueAxis,
} from "../charts.js";
import {
  DIRS, MONTHS, MONTHS_LONG, fmtDate, fmtNum, fmtSigned, getTimeIndex, isoDate, loadJSON, loadVar, loadVars,
} from "../data.js";
import {
  anomalies, dailyClimatology, histogram, linreg, mean, pearson, quantile, resample, sortedFinite, spearman,
  thresholdByYear,
} from "../stats.js";
import { checkbox, clear, control, el, readQuery, segmented, select, varSelect, writeQuery } from "../ui.js";

const TOOLS = [
  { id: "comparar", label: "Comparar años", run: compareYears },
  { id: "correlacion", label: "Correlación", run: correlation },
  { id: "dispersion", label: "Dispersión", run: scatter },
  { id: "distribucion", label: "Distribución", run: distribution },
  { id: "umbrales", label: "Umbrales y rachas", run: thresholds },
  { id: "calendario", label: "Calendario", run: calendar },
  { id: "ciclo", label: "Ciclo diario", run: diurnal },
  { id: "viento", label: "Rosa de vientos", run: windRose },
];

const MONTH_STARTS = [1, 32, 61, 92, 122, 153, 183, 214, 245, 275, 306, 336];

export async function render(root, meta) {
  const q = readQuery();
  let current = TOOLS.find((t) => t.id === q.tool) || TOOLS[0];

  root.append(el("div", { class: "page-head" },
    el("h1", {}, "Laboratorio"),
    el("p", {}, "Herramientas para hacer tu propio análisis: elige una, ajusta los controles y descarga lo que encuentres.")));

  const tabs = el("div", { class: "tabs", role: "tablist", "aria-label": "Herramientas" });
  const panel = el("div", { role: "tabpanel" });
  root.append(tabs, panel);

  const buttons = TOOLS.map((tool) => {
    const b = el("button", { type: "button", role: "tab", "aria-selected": String(tool === current), id: `tab-${tool.id}` }, tool.label);
    b.addEventListener("click", () => open(tool, {}));
    tabs.append(b);
    return b;
  });

  async function open(tool, params) {
    current = tool;
    buttons.forEach((b, k) => b.setAttribute("aria-selected", String(TOOLS[k] === tool)));
    panel.setAttribute("aria-labelledby", `tab-${tool.id}`);
    disposeAll();
    clear(panel);
    const state = { ...params };
    const save = () => writeQuery({ tool: tool.id, ...state });
    save();
    await tool.run(panel, meta, state, save, open);
  }
  const { tool: _, ...params } = q;
  await open(current, params);
}

// ================================================================== helpers
function card(title, sub, ...children) {
  return el("section", { class: "card" }, el("h3", {}, title), sub ? el("p", { class: "card-sub" }, sub) : null, ...children);
}

function yearRange(meta) {
  const ti = getTimeIndex();
  const last = ti.year[ti.n - 1];
  const out = [];
  for (let y = ti.year[0]; y <= last; y++) out.push(y);
  return out;
}

function lastFullYear() {
  const ti = getTimeIndex();
  return ti.month[ti.n - 1] === 12 && ti.day[ti.n - 1] === 31 ? ti.year[ti.n - 1] : ti.year[ti.n - 1] - 1;
}

function periodControls(meta, state, onChange) {
  const years = yearRange(meta);
  state.y0 = +(state.y0 || years[0]);
  state.y1 = +(state.y1 || years[years.length - 1]);
  const opts = years.map((y) => ({ value: String(y), label: String(y) }));
  const a = select(opts, String(state.y0), (v) => { state.y0 = +v; onChange(); });
  const b = select(opts, String(state.y1), (v) => { state.y1 = +v; onChange(); });
  return el("div", { class: "control" }, el("span", { class: "label" }, "Años"),
    el("div", { style: "display:flex;gap:6px;align-items:center" }, a, el("span", { class: "muted" }, "a"), b));
}

function indexForYears(y0, y1) {
  const ti = getTimeIndex();
  let i0 = 0, i1 = ti.n - 1;
  while (i0 < ti.n && ti.year[i0] < y0) i0++;
  while (i1 > 0 && ti.year[i1] > y1) i1--;
  return [i0, i1];
}

function monthAxis(t) {
  return {
    type: "value", min: 1, max: 367, axisLine: { lineStyle: { color: t.axis } }, axisTick: { show: false },
    splitLine: { show: false },
    axisLabel: { color: t.text2, fontSize: 11, customValues: MONTH_STARTS, formatter: (d) => MONTHS[MONTH_STARTS.indexOf(d)] ?? "" },
  };
}

function doyLabel(d) {
  const date = new Date(Date.UTC(2000, 0, d));
  return `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]}`;
}

function movingAverage(arr, w) {
  if (w <= 1) return arr;
  const out = new Array(arr.length).fill(null);
  const h = Math.floor(w / 2);
  for (let i = 0; i < arr.length; i++) {
    let s = 0, n = 0;
    for (let k = i - h; k <= i + h; k++) if (k >= 0 && k < arr.length && arr[k] !== null && !Number.isNaN(arr[k])) { s += arr[k]; n++; }
    out[i] = n >= Math.ceil(w / 2) && arr[i] !== null && !Number.isNaN(arr[i]) ? s / n : null;
  }
  return out;
}

const SEASONS = [
  { id: "lluviosa", label: "Época lluviosa (nov–mar)", months: [11, 12, 1, 2, 3] },
  { id: "seca", label: "Época seca (may–sep)", months: [5, 6, 7, 8, 9] },
  { id: "transicion", label: "Transición (abr y oct)", months: [4, 10] },
];
function seasonOf(month) {
  return SEASONS.findIndex((s) => s.months.includes(month));
}

const NUMERIC = (v) => v.kind === "numeric";

// ================================================================== 1. compare years
async function compareYears(root, meta, state, save) {
  const ti = getTimeIndex();
  const years = yearRange(meta);
  state.v = meta.byId[state.v] ? state.v : "t_max";
  const defaultYears = [lastFullYear(), ti.year[ti.n - 1]].filter((y, k, a) => a.indexOf(y) === k);
  let chosen = (state.anios ? state.anios.split(",").map(Number) : defaultYears).filter((y) => years.includes(y)).slice(0, 6);
  state.suave = state.suave || "7";

  const controls = el("div", { class: "controls" });
  const chips = el("div", { class: "chips" });
  const chartEl = el("div", { class: "chart chart-lg" });
  const sub = el("p", { class: "card-sub" });
  const box = el("section", { class: "card" }, el("h3", {}, "Comparar años"), sub, el("div", { class: "legend" }), chartEl);
  root.append(controls, chips, box);

  const addYear = select([{ value: "", label: "Agregar año…" }, ...years.slice().reverse().map((y) => ({ value: String(y), label: String(y) }))], "",
    (v) => { if (v && chosen.length < 6 && !chosen.includes(+v)) { chosen.push(+v); draw(); } addYear.value = ""; });
  const smoothSel = segmented("Suavizado", [{ value: "1", label: "Ninguno" }, { value: "7", label: "7 días" }, { value: "31", label: "31 días" }],
    state.suave, (v) => { state.suave = v; draw(); });
  let cumulative = state.acum === "1";
  const cumBox = el("div", { class: "control" }, el("span", { class: "label" }, "Modo"),
    checkbox("Acumulado en el año", cumulative, (c) => { cumulative = c; draw(); }));
  controls.append(control("Variable", varSelect(meta, state.v, (v) => { state.v = v; cumulative = meta.byId[v].resample === "sum"; draw(); }, { filter: NUMERIC })),
    control("Años (hasta 6)", addYear), smoothSel, cumBox);

  async function draw() {
    const v = meta.byId[state.v];
    cumBox.style.display = v.resample === "sum" ? "" : "none";
    if (v.resample !== "sum") cumulative = false;
    smoothSel.style.display = cumulative ? "none" : "";
    state.anios = chosen.join(",");
    state.acum = cumulative ? "1" : undefined;
    save();
    const values = await loadVar(state.v);
    const t = tokens();

    clear(chips);
    chosen.forEach((y, k) => {
      const rm = el("button", { type: "button", "aria-label": `Quitar ${y}` }, "×");
      rm.addEventListener("click", () => { if (chosen.length > 1) { chosen = chosen.filter((x) => x !== y); draw(); } });
      chips.append(el("span", { class: "chip" }, el("i", { class: "key-line", style: `color:${t.series[k]}` }), String(y), rm));
    });

    // per-year arrays indexed by day of year (366 calendar)
    const byYear = new Map();
    for (let i = 0; i < ti.n; i++) {
      const y = ti.year[i];
      if (!byYear.has(y)) byYear.set(y, new Array(367).fill(null));
      byYear.get(y)[ti.doy[i]] = Number.isNaN(values[i]) ? null : values[i];
    }
    const transform = (arr) => {
      if (cumulative) {
        let s = 0; let started = false;
        return arr.map((x, d) => { if (d === 0) return null; if (x === null) return started && d === 60 ? s : null; started = true; s += x; return s; });
      }
      return movingAverage(arr, +state.suave);
    };
    const xs = Array.from({ length: 366 }, (_, k) => k + 1);
    const shaped = new Map(chosen.map((y) => [y, transform(byYear.get(y) || new Array(367).fill(null))]));

    let lo, hi, mid;
    if (cumulative) {
      const pools = xs.map(() => []);
      for (let y = meta.baseline[0]; y <= meta.baseline[1]; y++) {
        const arr = transform(byYear.get(y) || []);
        xs.forEach((d, k) => { if (arr[d] !== null && arr[d] !== undefined) pools[k].push(arr[d]); });
      }
      lo = pools.map((p) => quantile(p.sort((a, b) => a - b), 0.1));
      mid = pools.map((p) => quantile(p, 0.5));
      hi = pools.map((p) => quantile(p, 0.9));
    } else {
      const clim = dailyClimatology(values, meta.baseline);
      lo = xs.map((d) => clim.p10[d]); mid = xs.map((d) => clim.p50[d]); hi = xs.map((d) => clim.p90[d]);
    }

    sub.textContent = `${v.name} (${v.unit})${cumulative ? ", acumulada desde el 1 de enero" : +state.suave > 1 ? `, media móvil de ${state.suave} días` : ", valores diarios"}. `
      + `La banda gris es el rango en que cae 8 de cada 10 años de ${meta.baseline[0]}–${meta.baseline[1]}; la línea discontinua, la mediana.`;
    const legend = box.querySelector(".legend");
    legend.replaceChildren(el("span", { class: "legend-item" }, el("i", { class: "key-band" }), "Rango normal (p10–p90)"),
      el("span", { class: "legend-item" }, el("i", { class: "key-dash" }), "Mediana 1991–2020"));

    const option = baseOption(t);
    option.xAxis = monthAxis(t);
    option.yAxis = valueAxis(t, { axisLabel: { color: t.text2, fontSize: 11, formatter: (x) => `${fmtNum(x, v.decimals > 1 ? 1 : 0)}` }, name: v.unit });
    option.series = [
      ...bandSeries(xs, lo, hi, t.surface3),
      { ...lineSeries("Mediana", xs.map((d, k) => [d, mid[k]]), t.text2), lineStyle: { width: 1.5, type: [6, 4], color: t.text2 } },
      ...chosen.map((y, k) => lineSeries(String(y), xs.map((d) => [d, shaped.get(y)[d] ?? null]), t.series[k], { connectNulls: true })),
    ];
    option.tooltip.formatter = (params) => {
      const fn = axisTooltip({ rows: (list) => list.filter((p) => !String(p.seriesName).startsWith("Rango")).map((p) => ({
        color: p.seriesName === "Mediana" ? t.text2 : t.series[chosen.indexOf(+p.seriesName)], dash: p.seriesName === "Mediana",
        value: p.value[1] === null || p.value[1] === undefined ? "–" : `${fmtNum(p.value[1], v.decimals)} ${v.unit}`, label: p.seriesName })) });
      const node = fn(params);
      node.querySelector(".tt-title").textContent = doyLabel(params[0].value[0]);
      return node;
    };
    const chart = window.echarts.getInstanceByDom(chartEl) || createChart(chartEl);
    chart.setOption(option, true);

    box.querySelector(".card-foot")?.remove();
    box.querySelector(".table-view")?.remove();
    const rows = () => xs.map((d, k) => [doyLabel(d), ...chosen.map((y) => {
      const val = shaped.get(y)[d];
      return val === null || val === undefined ? "" : val.toFixed(v.decimals);
    }), Number.isNaN(mid[k]) ? "" : mid[k].toFixed(v.decimals)]);
    const cols = ["Día", ...chosen.map(String), "Mediana 1991–2020"];
    box.append(chartFooter({ onTable: () => tableView(cols, rows()), onCSV: () => downloadCSV(`comparar-anios_${v.id}.csv`, cols, rows()) }));
  }
  await draw();
}

// ================================================================== 2. correlation
const PRESETS = {
  principales: { label: "Principales (12)", ids: ["t_max", "t_min", "rh_mean", "dp_mean", "p_sum", "cc_mean", "sw_sum", "ws_mean", "pmsl_mean", "sm_7_28", "et0_sum", "blh_mean"] },
  temperatura: { label: "Temperatura y humedad", cats: ["temperatura", "humedad"] },
  lluvia: { label: "Lluvia, nubes y sol", cats: ["lluvia", "nubes", "sol"] },
  viento: { label: "Viento y presión", cats: ["viento", "presion"] },
  suelo: { label: "Suelo, agua y atmósfera", cats: ["suelo", "agro", "atmosfera"] },
  todas: { label: "Todas las variables", all: true },
};
const ASTRONOMICAL = new Set(["toa_sum", "daylight_hours"]);

async function correlation(root, meta, state, save, open) {
  state.set = PRESETS[state.set] ? state.set : "principales";
  state.res = ["day", "month", "year"].includes(state.res) ? state.res : "month";
  state.met = state.met === "spearman" ? "spearman" : "pearson";
  const deseason = () => state.est !== "0";

  const controls = el("div", { class: "controls" });
  const chartEl = el("div", { class: "chart", style: "height:640px" });
  const info = el("p", { class: "card-sub" });
  const box = el("section", { class: "card" }, el("h3", {}, "Matriz de correlación"), info, chartEl);
  root.append(controls, box,
    el("p", { class: "note", style: "margin-top:16px" },
      "La correlación va de −1 a +1. Cerca de +1: cuando una sube, la otra también. Cerca de −1: cuando una sube, la otra baja. "
      + "Cerca de 0: no hay relación lineal. Correlación no es causalidad. Haz clic en una celda para ver la dispersión de ese par."));

  const estBox = el("div", { class: "control" }, el("span", { class: "label" }, "Estacionalidad"),
    checkbox("Quitar el ciclo anual", deseason(), (c) => { state.est = c ? undefined : "0"; draw(); }));
  controls.append(
    control("Conjunto", select(Object.entries(PRESETS).map(([value, p]) => ({ value, label: p.label })), state.set, (v) => { state.set = v; draw(); })),
    segmented("Resolución", [{ value: "day", label: "Diaria" }, { value: "month", label: "Mensual" }, { value: "year", label: "Anual" }], state.res,
      (v) => { state.res = v; draw(); }),
    segmented("Método", [{ value: "pearson", label: "Pearson" }, { value: "spearman", label: "Spearman" }], state.met, (v) => { state.met = v; draw(); }),
    estBox,
    periodControls(meta, state, () => draw()),
  );

  async function draw() {
    estBox.style.display = state.res === "year" ? "none" : "";
    save();
    const p = PRESETS[state.set];
    let ids = p.ids || meta.variables.filter((v) => p.all || p.cats.includes(v.category)).map((v) => v.id);
    ids = ids.filter((id) => meta.byId[id].kind === "numeric" && !(deseason() && state.res !== "year" && ASTRONOMICAL.has(id)));
    chartEl.classList.add("is-loading");
    const raw = await loadVars(ids);
    const [i0, i1] = indexForYears(state.y0, state.y1);
    const series = raw.map((vals, k) => {
      const v = meta.byId[ids[k]];
      const base = deseason() && state.res !== "year" ? anomalies(vals, meta.baseline) : vals;
      return resample(base, i0, i1, state.res, v.resample).y;
    });
    const f = state.met === "spearman" ? spearman : pearson;
    const n = ids.length;
    const matrix = Array.from({ length: n }, () => new Array(n).fill(NaN));
    for (let a = 0; a < n; a++) for (let b = a; b < n; b++) {
      const r = a === b ? 1 : f(series[a], series[b]);
      matrix[a][b] = matrix[b][a] = r;
    }
    const t = tokens();
    const names = ids.map((id) => meta.byId[id].name);
    const nObs = series[0].filter((x) => !Number.isNaN(x)).length;
    info.textContent = `${n} variables · ${nObs.toLocaleString("es")} ${{ day: "días", month: "meses", year: "años" }[state.res]} (${state.y0}–${state.y1}) · `
      + `${state.met === "pearson" ? "Pearson (relación lineal)" : "Spearman (relación monótona, robusta a extremos)"}`
      + `${deseason() && state.res !== "year" ? " · sin ciclo anual: compara desvíos respecto de lo normal para cada fecha" : ""}.`;

    const option = baseOption(t);
    const showLabels = n <= 14;
    option.grid = { left: 8, right: 70, top: 8, bottom: 8, containLabel: true };
    option.xAxis = categoryAxis(t, names, { position: "top", axisLabel: { color: t.text2, fontSize: n > 30 ? 9 : 11, rotate: 50, interval: 0,
      formatter: (s) => (s.length > 26 ? s.slice(0, 25) + "…" : s) }, splitArea: { show: false } });
    option.yAxis = categoryAxis(t, names, { inverse: true, axisLabel: { color: t.text2, fontSize: n > 30 ? 9 : 11, interval: 0,
      formatter: (s) => (s.length > 30 ? s.slice(0, 29) + "…" : s) } });
    option.visualMap = scaleLegend(t, -1, 1, t.div, { decimals: 0, signed: true, orient: "vertical" });
    const data = [];
    // White numbers on strong cells (saturated ends of the scale), ink on weak ones.
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
      const r = Number.isNaN(matrix[a][b]) ? "-" : +matrix[a][b].toFixed(2) || 0;
      data.push({ value: [b, a, r], label: { color: r !== "-" && Math.abs(r) >= 0.55 ? "#ffffff" : t.text } });
    }
    option.series = [{ type: "heatmap", data, itemStyle: { borderColor: t.surface, borderWidth: n > 30 ? 0.5 : 2 },
      label: { show: showLabels, color: t.text, fontSize: 11, formatter: (pp) => (pp.value[2] === "-" ? "" : fmtNum(pp.value[2], 2)) },
      emphasis: { itemStyle: { borderColor: t.text, borderWidth: 1 } } }];
    option.tooltip = { ...option.tooltip, trigger: "item", formatter: (pp) => {
      const node = el("div", { class: "tt" }, el("div", { class: "tt-title" }, `${names[pp.value[1]]} × ${names[pp.value[0]]}`),
        el("div", { class: "tt-row" }, el("b", {}, pp.value[2] === "-" ? "–" : `r = ${fmtNum(pp.value[2], 2)}`)));
      return node;
    } };
    chartEl.style.height = `${Math.max(420, Math.min(900, 140 + n * (n > 30 ? 13 : 30)))}px`;
    const chart = window.echarts.getInstanceByDom(chartEl) || createChart(chartEl);
    chart.resize();
    chart.setOption(option, true);
    chart.off("click");
    chart.on("click", (pp) => {
      const x = ids[pp.value[0]], y = ids[pp.value[1]];
      if (x !== y) open(TOOLS.find((tl) => tl.id === "dispersion"), { x, y, res: state.res, est: state.est, y0: state.y0, y1: state.y1 });
    });
    chartEl.classList.remove("is-loading");

    box.querySelector(".card-foot")?.remove();
    box.querySelector(".table-view")?.remove();
    const cols = ["Variable", ...names];
    const rows = () => names.map((nm, a) => [nm, ...matrix[a].map((r) => (Number.isNaN(r) ? "" : r.toFixed(3)))]);
    box.append(chartFooter({ onTable: () => tableView(cols, rows()), onCSV: () => downloadCSV("correlaciones.csv", cols, rows()) }));
  }
  await draw();
}

// ================================================================== 3. scatter
async function scatter(root, meta, state, save) {
  state.x = meta.byId[state.x] ? state.x : "t_max";
  state.y = meta.byId[state.y] ? state.y : "rh_mean";
  state.res = ["day", "month", "year"].includes(state.res) ? state.res : "day";
  const deseason = () => state.est === "1";

  const controls = el("div", { class: "controls" });
  const chartEl = el("div", { class: "chart chart-xl" });
  const sub = el("p", { class: "card-sub" });
  const legend = el("div", { class: "legend" });
  const stats = el("div", { class: "grid grid-4", style: "margin-top:12px" });
  const box = el("section", { class: "card" }, el("h3", {}, "Dispersión"), sub, legend, chartEl, stats);
  root.append(controls, box);
  controls.append(
    control("Eje X", varSelect(meta, state.x, (v) => { state.x = v; draw(); }, { filter: NUMERIC })),
    control("Eje Y", varSelect(meta, state.y, (v) => { state.y = v; draw(); }, { filter: NUMERIC })),
    segmented("Resolución", [{ value: "day", label: "Diaria" }, { value: "month", label: "Mensual" }, { value: "year", label: "Anual" }], state.res,
      (v) => { state.res = v; draw(); }),
    el("div", { class: "control" }, el("span", { class: "label" }, "Estacionalidad"),
      checkbox("Quitar el ciclo anual", deseason(), (c) => { state.est = c ? "1" : undefined; draw(); })),
    periodControls(meta, state, () => draw()),
  );

  async function draw() {
    save();
    const vx = meta.byId[state.x], vy = meta.byId[state.y];
    const [ax, ay] = await loadVars([state.x, state.y]);
    const [i0, i1] = indexForYears(state.y0, state.y1);
    const ds = deseason() && state.res !== "year";
    const sx = resample(ds ? anomalies(ax, meta.baseline) : ax, i0, i1, state.res, vx.resample);
    const sy = resample(ds ? anomalies(ay, meta.baseline) : ay, i0, i1, state.res, vy.resample);
    const t = tokens();
    const colorBySeason = state.res !== "year";
    const groups = colorBySeason ? SEASONS.map(() => []) : [[]];
    sx.x.forEach((ms, k) => {
      if (Number.isNaN(sx.y[k]) || Number.isNaN(sy.y[k])) return;
      const g = colorBySeason ? seasonOf(new Date(ms).getUTCMonth() + 1) : 0;
      groups[g].push([sx.y[k], sy.y[k], ms]);
    });
    const fit = linreg(sx.y, sy.y);
    const unitX = ds ? `Δ ${vx.unit}` : vx.unit, unitY = ds ? `Δ ${vy.unit}` : vy.unit;
    sub.textContent = `${vx.name} contra ${vy.name}${ds ? ", como desvío respecto de lo normal" : ""} · ${state.y0}–${state.y1}.`;
    legend.replaceChildren(...(colorBySeason ? SEASONS.map((s, k) => el("span", { class: "legend-item" },
      el("i", { class: "key-rect", style: `background:${t.series[k]}` }), s.label)) : []),
    el("span", { class: "legend-item" }, el("i", { class: "key-dash" }), "Recta de regresión"));

    const dense = sx.x.length > 3000;
    const option = baseOption(t);
    option.grid = { left: 8, right: 24, top: 28, bottom: 28, containLabel: true };
    option.xAxis = valueAxis(t, { name: `${vx.name} (${unitX})`, nameLocation: "middle", nameGap: 28,
      nameTextStyle: { color: t.text2, fontSize: 12 }, splitLine: { lineStyle: { color: t.grid } } });
    option.yAxis = valueAxis(t, { name: `${vy.name} (${unitY})`, nameTextStyle: { color: t.text2, fontSize: 12, align: "left" } });
    option.series = groups.map((data, k) => ({
      name: colorBySeason ? SEASONS[k].label : "Datos", type: "scatter", data, large: dense, largeThreshold: 3000,
      symbolSize: dense ? 4 : state.res === "year" ? 10 : 7,
      itemStyle: { color: t.series[k], opacity: dense ? 0.45 : 0.85, borderColor: dense ? undefined : t.surface, borderWidth: dense ? 0 : 1 },
      emphasis: { focus: "none", scale: 1.6 },
    }));
    if (fit) {
      const xsAll = groups.flat().map((d) => d[0]);
      const minX = Math.min(...xsAll), maxX = Math.max(...xsAll);
      option.series.push({ name: "Regresión", type: "line", data: [[minX, fit.intercept + fit.slope * minX], [maxX, fit.intercept + fit.slope * maxX]],
        symbol: "none", silent: true, lineStyle: { color: t.text, width: 1.5, type: [6, 4] }, tooltip: { show: false }, z: 10 });
    }
    option.tooltip = { ...option.tooltip, trigger: "item", formatter: (p) => {
      if (!p.value || p.value.length < 3) return "";
      return el("div", { class: "tt" }, el("div", { class: "tt-title" }, fmtDate(p.value[2], state.res)),
        el("div", { class: "tt-row" }, el("b", {}, `${fmtNum(p.value[0], vx.decimals)} ${unitX}`), el("span", {}, vx.name)),
        el("div", { class: "tt-row" }, el("b", {}, `${fmtNum(p.value[1], vy.decimals)} ${unitY}`), el("span", {}, vy.name)));
    } };
    const chart = window.echarts.getInstanceByDom(chartEl) || createChart(chartEl);
    chart.setOption(option, true);

    const rs = spearman(sx.y, sy.y);
    stats.replaceChildren(
      stat(fit ? fmtNum(fit.r, 2) : "–", "Correlación de Pearson (r)"),
      stat(Number.isNaN(rs) ? "–" : fmtNum(rs, 2), "Correlación de Spearman"),
      stat(fit ? `${fmtNum(fit.r2 * 100, 0)} %` : "–", "Variación de Y explicada por X (R²)"),
      stat(fit ? `${fmtSigned(fit.slope, 3)}` : "–", `Pendiente: ${unitY} por cada ${unitX}`),
    );
    box.querySelector(".card-foot")?.remove();
    box.querySelector(".table-view")?.remove();
    const cols = ["Fecha", `${vx.name} (${unitX})`, `${vy.name} (${unitY})`];
    const rows = () => groups.flat().sort((a, b) => a[2] - b[2]).map((d) => [isoDate(d[2]), d[0].toFixed(vx.decimals + 1), d[1].toFixed(vy.decimals + 1)]);
    box.append(chartFooter({ note: fit ? `n = ${fit.n.toLocaleString("es")}` : "", onTable: () => tableView(cols, rows()),
      onCSV: () => downloadCSV(`dispersion_${vx.id}_${vy.id}.csv`, cols, rows()) }));
  }
  await draw();
}

function stat(value, label) {
  return el("div", { class: "tile" }, el("div", { class: "tile-value", style: "font-size:1.5rem" }, value), el("div", { class: "tile-label" }, label));
}

// ================================================================== 4. distribution
async function distribution(root, meta, state, save) {
  state.v = meta.byId[state.v] ? state.v : "t_max";
  const controls = el("div", { class: "controls" });
  const histEl = el("div", { class: "chart chart-md" });
  const boxEl = el("div", { class: "chart chart-md" });
  const summary = el("div", { class: "grid grid-4", style: "margin-top:4px" });
  const histCard = card("Histograma", "Cuántos días cayeron en cada intervalo de valores.", histEl);
  const boxCard = card("Por mes", "La caja va del percentil 25 al 75 y la línea es la mediana; los bigotes, del percentil 5 al 95.", boxEl);
  root.append(controls, summary, el("div", { class: "grid grid-2", style: "margin-top:16px" }, histCard, boxCard));
  controls.append(control("Variable", varSelect(meta, state.v, (v) => { state.v = v; draw(); }, { filter: NUMERIC })),
    periodControls(meta, state, () => draw()));

  async function draw() {
    save();
    const v = meta.byId[state.v];
    const values = await loadVar(state.v);
    const ti = getTimeIndex();
    const [i0, i1] = indexForYears(state.y0, state.y1);
    const slice = values.slice(i0, i1 + 1);
    const t = tokens();
    const s = sortedFinite(slice);
    let iMax = i0, iMin = i0;
    for (let i = i0; i <= i1; i++) {
      if (values[i] > values[iMax]) iMax = i;
      if (values[i] < values[iMin]) iMin = i;
    }
    const sd = Math.sqrt(s.reduce((acc, x) => acc + (x - mean(s)) ** 2, 0) / (s.length - 1));
    summary.replaceChildren(
      stat(`${fmtNum(mean(s), v.decimals)} ${v.unit}`, `Media (desvío ${fmtNum(sd, v.decimals)})`),
      stat(`${fmtNum(quantile(s, 0.5), v.decimals)} ${v.unit}`, "Mediana"),
      stat(`${fmtNum(values[iMax], v.decimals)} ${v.unit}`, `Máximo: ${fmtDate(ti.ms[iMax])}`),
      stat(`${fmtNum(values[iMin], v.decimals)} ${v.unit}`, `Mínimo: ${fmtDate(ti.ms[iMin])}`),
    );

    const h = histogram(slice, 40);
    const ho = baseOption(t);
    ho.xAxis = categoryAxis(t, h.counts.map((_, k) => fmtNum(h.edges[k], h.step < 1 ? 2 : 0)), { axisLabel: { color: t.text2, fontSize: 11, hideOverlap: true } });
    ho.yAxis = valueAxis(t, { name: "días", scale: false });
    ho.series = [{ type: "bar", data: h.counts, barCategoryGap: "8%", itemStyle: { color: t.series[0], borderRadius: [3, 3, 0, 0] }, emphasis: { itemStyle: { opacity: 0.8 } } }];
    ho.tooltip.formatter = (p) => {
      const k = p[0].dataIndex;
      return el("div", { class: "tt" }, el("div", { class: "tt-title" }, `${fmtNum(h.edges[k], 2)} a ${fmtNum(h.edges[k + 1], 2)} ${v.unit}`),
        el("div", { class: "tt-row" }, el("b", {}, `${p[0].value.toLocaleString("es")} días`)));
    };
    (window.echarts.getInstanceByDom(histEl) || createChart(histEl)).setOption(ho, true);

    const months = Array.from({ length: 12 }, () => []);
    for (let i = i0; i <= i1; i++) if (!Number.isNaN(values[i])) months[ti.month[i] - 1].push(values[i]);
    const boxes = months.map((arr) => {
      const ss = arr.sort((a, b) => a - b);
      return [quantile(ss, 0.05), quantile(ss, 0.25), quantile(ss, 0.5), quantile(ss, 0.75), quantile(ss, 0.95)].map((x) => +x.toFixed(v.decimals + 1));
    });
    const bo = baseOption(t);
    bo.xAxis = categoryAxis(t, MONTHS);
    bo.yAxis = valueAxis(t, { name: v.unit });
    bo.series = [{ type: "boxplot", data: boxes, boxWidth: [8, 24], itemStyle: { color: t.surface, borderColor: t.series[0], borderWidth: 1.5 } }];
    bo.tooltip = { ...bo.tooltip, trigger: "item", formatter: (p) => {
      const [a, b, c, d, e] = p.value.slice(-5);
      return el("div", { class: "tt" }, el("div", { class: "tt-title" }, MONTHS_LONG[p.dataIndex]),
        ...[["p95", e], ["p75", d], ["mediana", c], ["p25", b], ["p5", a]].map(([lab, x]) =>
          el("div", { class: "tt-row" }, el("b", {}, `${fmtNum(x, v.decimals)} ${v.unit}`), el("span", {}, lab))));
    } };
    (window.echarts.getInstanceByDom(boxEl) || createChart(boxEl)).setOption(bo, true);

    boxCard.querySelector(".card-foot")?.remove();
    boxCard.querySelector(".table-view")?.remove();
    const cols = ["Mes", "p5", "p25", "Mediana", "p75", "p95"];
    const rows = () => boxes.map((b, k) => [MONTHS_LONG[k], ...b.map(String)]);
    boxCard.append(chartFooter({ onTable: () => tableView(cols, rows()), onCSV: () => downloadCSV(`distribucion_${v.id}.csv`, cols, rows()) }));
  }
  await draw();
}

// ================================================================== 5. thresholds
const THRESHOLD_PRESETS = [
  { id: "calor", label: "Días muy calurosos (máxima sobre su p90)", v: "t_max", op: ">", pct: 0.9 },
  { id: "noches", label: "Noches cálidas (mínima sobre su p90)", v: "t_min", op: ">", pct: 0.9 },
  { id: "frio", label: "Días fríos (mínima bajo su p10)", v: "t_min", op: "<", pct: 0.1 },
  { id: "lluvia20", label: "Lluvia fuerte (≥ 20 mm en el día)", v: "p_sum", op: ">", val: 20 },
  { id: "seca", label: "Racha seca (días con < 1 mm)", v: "p_sum", op: "<", val: 1, metric: "longest" },
  { id: "rafagas", label: "Ráfagas de más de 60 km/h", v: "wg_max", op: ">", val: 60 },
  { id: "bochorno", label: "Bochorno (punto de rocío > 22 °C)", v: "dp_mean", op: ">", val: 22 },
  { id: "custom", label: "Personalizado…" },
];

async function thresholds(root, meta, state, save) {
  const preset = THRESHOLD_PRESETS.find((p) => p.id === state.preset) || (state.v ? THRESHOLD_PRESETS.at(-1) : THRESHOLD_PRESETS[0]);
  state.preset = preset.id;
  state.v = meta.byId[state.v] ? state.v : preset.v || "t_max";
  state.op = state.op || preset.op || ">";
  state.metric = state.metric || preset.metric || "days";

  const controls = el("div", { class: "controls" });
  const chartEl = el("div", { class: "chart chart-lg" });
  const sub = el("p", { class: "card-sub" });
  const summary = el("div", { class: "grid grid-4", style: "margin-bottom:16px" });
  const box = el("section", { class: "card" }, el("h3", {}, "Por año"), sub,
    el("div", { class: "legend" }, el("span", { class: "legend-item" }, el("i", { class: "key-rect", style: `background:${tokens().series[0]}` }), "Cada año"),
      el("span", { class: "legend-item" }, el("i", { class: "key-dash" }), "Tendencia lineal")), chartEl);
  const topBox = el("section", { class: "card", style: "margin-top:16px" });
  root.append(controls, summary, box, topBox);

  const varSel = varSelect(meta, state.v, (v) => { state.v = v; state.preset = "custom"; presetSel.value = "custom"; setDefaultThreshold(); draw(); }, { filter: NUMERIC });
  const opSel = select([{ value: ">", label: "mayor que" }, { value: "<", label: "menor que" }], state.op,
    (v) => { state.op = v; state.preset = "custom"; presetSel.value = "custom"; draw(); });
  const thr = el("input", { type: "number", step: "any", "aria-label": "Umbral" });
  thr.addEventListener("change", () => { state.val = thr.value; state.preset = "custom"; presetSel.value = "custom"; draw(); });
  const presetSel = select(THRESHOLD_PRESETS.map((p) => ({ value: p.id, label: p.label })), state.preset, (id) => {
    const p = THRESHOLD_PRESETS.find((x) => x.id === id);
    state.preset = id;
    if (p.v) {
      state.v = p.v; varSel.value = p.v; state.op = p.op; opSel.value = p.op; state.metric = p.metric || "days";
      metricCtl.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.textContent === (state.metric === "days" ? "Días por año" : "Racha más larga"))));
      setDefaultThreshold(p);
    }
    draw();
  });
  const metricCtl = segmented("Medir", [{ value: "days", label: "Días por año" }, { value: "longest", label: "Racha más larga" }], state.metric,
    (v) => { state.metric = v; draw(); });
  controls.append(control("Ejemplos", presetSel), control("Variable", varSel), control("Condición", opSel), control("Umbral", thr), metricCtl,
    periodControls(meta, state, () => draw()));

  async function setDefaultThreshold(p = null) {
    const values = await loadVar(state.v);
    const v = meta.byId[state.v];
    if (p && p.val !== undefined) state.val = String(p.val);
    else {
      const ti = getTimeIndex();
      const base = [];
      for (let i = 0; i < ti.n; i++) if (ti.year[i] >= meta.baseline[0] && ti.year[i] <= meta.baseline[1] && !Number.isNaN(values[i])) base.push(values[i]);
      base.sort((a, b) => a - b);
      state.val = quantile(base, p?.pct ?? (state.op === ">" ? 0.9 : 0.1)).toFixed(v.decimals);
    }
    thr.value = state.val;
  }
  if (state.val === undefined) await setDefaultThreshold(preset.v ? preset : null);
  thr.value = state.val;

  async function draw() {
    save();
    const v = meta.byId[state.v];
    const values = await loadVar(state.v);
    const ti = getTimeIndex();
    const val = +state.val;
    const usePct = (state.preset === "calor" || state.preset === "noches" || state.preset === "frio");
    const preset = THRESHOLD_PRESETS.find((p) => p.id === state.preset);
    const clim = usePct ? dailyClimatology(values, meta.baseline) : null;
    const pctArr = usePct ? (preset.pct === 0.9 ? clim.p90 : clim.p10) : null;

    // per-day test; percentile presets compare against that date's own threshold
    const flags = new Float64Array(ti.n);
    for (let i = 0; i < ti.n; i++) {
      const x = values[i];
      const lim = usePct ? pctArr[ti.doy[i]] : val;
      flags[i] = Number.isNaN(x) ? NaN : (state.op === ">" ? x > lim : x < lim) ? 1 : 0;
    }
    const fullTo = Math.min(state.y1, lastFullYear());
    const rows = thresholdByYear(flags, (x) => x === 1, state.y0, fullTo);
    const ys = rows.map((r) => (state.metric === "days" ? r.days : r.longest));
    const years = rows.map((r) => r.year);
    const fit = linreg(years, ys);
    const t = tokens();
    const cond = usePct ? `${v.name.toLowerCase()} ${state.op === ">" ? "por encima del percentil 90" : "por debajo del percentil 10"} de ${meta.baseline[0]}–${meta.baseline[1]} para esa fecha`
      : `${v.name.toLowerCase()} ${state.op === ">" ? "mayor que" : "menor que"} ${fmtNum(val, v.decimals)} ${v.unit}`;
    sub.textContent = `${state.metric === "days" ? "Días por año" : "Racha más larga de días seguidos, por año"} con ${cond}. Solo años completos.`;
    if (usePct) { thr.value = ""; thr.placeholder = preset.pct === 0.9 ? "p90 diario" : "p10 diario"; } else thr.placeholder = "";

    const decadeMean = (a, b) => mean(rows.filter((r) => r.year >= a && r.year <= b).map((r) => (state.metric === "days" ? r.days : r.longest)));
    const y0 = years[0], y1 = years[years.length - 1];
    summary.replaceChildren(
      stat(fmtNum(mean(ys), 1), `Promedio por año (${y0}–${y1})`),
      stat(fmtNum(decadeMean(y0, y0 + 9), 1), `Promedio ${y0}–${y0 + 9}`),
      stat(fmtNum(decadeMean(y1 - 9, y1), 1), `Promedio ${y1 - 9}–${y1}`),
      stat(fit ? `${fmtSigned(fit.slope * 10, 1)} días` : "–", `Tendencia por década${fit ? (fit.p < 0.05 ? " (significativa)" : " (no significativa)") : ""}`),
    );

    const option = baseOption(t);
    option.xAxis = categoryAxis(t, years.map(String));
    option.yAxis = valueAxis(t, { scale: false, min: 0, name: state.metric === "days" ? "días" : "días seguidos" });
    option.series = [
      { name: "Año", type: "bar", data: ys, barMaxWidth: 24, itemStyle: { color: t.series[0], borderRadius: [4, 4, 0, 0] } },
    ];
    if (fit) option.series.push({ name: "Tendencia", type: "line", data: years.map((y) => +(fit.intercept + fit.slope * y).toFixed(2)), symbol: "none",
      silent: true, lineStyle: { color: t.text2, type: [6, 4], width: 1.5 }, z: 5 });
    option.tooltip.formatter = axisTooltip({ res: "year", rows: (list) => list.map((p) => ({
      color: p.seriesName === "Año" ? t.series[0] : t.text2, dash: p.seriesName !== "Año",
      value: fmtNum(p.value, p.seriesName === "Año" ? 0 : 1), label: p.seriesName === "Año" ? (state.metric === "days" ? "días" : "días seguidos") : "tendencia" })) });
    const chart = window.echarts.getInstanceByDom(chartEl) || createChart(chartEl);
    chart.setOption(option, true);

    box.querySelector(".card-foot")?.remove();
    box.querySelector(".table-view")?.remove();
    const cols = ["Año", "Días que cumplen", "Racha más larga"];
    const trows = () => rows.map((r) => [String(r.year), String(r.days), String(r.longest)]);
    box.append(chartFooter({ onTable: () => tableView(cols, trows()), onCSV: () => downloadCSV(`umbral_${v.id}.csv`, cols, trows()) }));

    // the most extreme days in the period
    const [i0, i1] = indexForYears(state.y0, state.y1);
    const idx = [];
    for (let i = i0; i <= i1; i++) if (!Number.isNaN(values[i])) idx.push(i);
    idx.sort((a, b) => (state.op === ">" ? values[b] - values[a] : values[a] - values[b]));
    topBox.replaceChildren(el("h3", {}, state.op === ">" ? "Los 10 días con valores más altos" : "Los 10 días con valores más bajos"),
      el("p", { class: "card-sub" }, `${v.name}, ${state.y0}–${state.y1}.`),
      tableView(["Puesto", "Fecha", `${v.name} (${v.unit})`], idx.slice(0, 10).map((i, k) => [String(k + 1), fmtDate(ti.ms[i]), fmtNum(values[i], v.decimals)])));
  }
  await draw();
}

// ================================================================== 6. calendar
async function calendar(root, meta, state, save) {
  const ti = getTimeIndex();
  state.v = meta.byId[state.v] ? state.v : "t_max";
  state.anio = +(state.anio || ti.year[ti.n - 1]);
  const anomMode = () => state.m === "anomalia";
  const controls = el("div", { class: "controls" });
  const chartEl = el("div", { class: "chart", style: "height:250px;min-width:880px" });
  const sub = el("p", { class: "card-sub" });
  const box = el("section", { class: "card" }, el("h3", {}, "Calendario"), sub, el("div", { style: "overflow-x:auto" }, chartEl));
  root.append(controls, box);
  controls.append(
    control("Variable", varSelect(meta, state.v, (v) => { state.v = v; draw(); }, { filter: NUMERIC })),
    control("Año", select(yearRange(meta).slice().reverse().map((y) => ({ value: String(y), label: String(y) })), String(state.anio), (v) => { state.anio = +v; draw(); })),
    segmented("Mostrar", [{ value: "valor", label: "Valores" }, { value: "anomalia", label: "Anomalía" }], anomMode() ? "anomalia" : "valor",
      (v) => { state.m = v === "anomalia" ? "anomalia" : undefined; draw(); }),
  );

  async function draw() {
    save();
    const v = meta.byId[state.v];
    const raw = await loadVar(state.v);
    const vals = anomMode() ? anomalies(raw, meta.baseline) : raw;
    const t = tokens();
    const data = [];
    for (let i = 0; i < ti.n; i++) if (ti.year[i] === state.anio && !Number.isNaN(vals[i])) data.push([isoDate(ti.ms[i]), +vals[i].toFixed(v.decimals + (anomMode() ? 1 : 0))]);
    const nums = data.map((d) => d[1]);
    const lo = quantile(sortedFinite(nums), 0.02), hi = quantile(sortedFinite(nums), 0.98);
    const maxAbs = Math.max(Math.abs(lo), Math.abs(hi));
    sub.textContent = `${v.name} cada día de ${state.anio}${anomMode() ? `, como diferencia con lo normal de ${meta.baseline[0]}–${meta.baseline[1]} para esa fecha (rojo: más que lo normal; azul: menos)` : ` (${v.unit})`}.`;

    const option = baseOption(t);
    option.calendar = { range: String(state.anio), top: 30, left: 40, right: 20, cellSize: ["auto", 22], orient: "horizontal",
      itemStyle: { color: t.surface2, borderColor: t.surface, borderWidth: 2 }, splitLine: { show: false },
      dayLabel: { firstDay: 1, nameMap: ["D", "L", "M", "M", "J", "V", "S"], color: t.text2, fontSize: 10 },
      monthLabel: { nameMap: MONTHS, color: t.text2, fontSize: 11 }, yearLabel: { show: false } };
    option.visualMap = anomMode()
      ? scaleLegend(t, -(maxAbs || 1), maxAbs || 1, t.div, { decimals: v.decimals, unit: v.unit, signed: true })
      : scaleLegend(t, lo, hi, t.seq, { decimals: v.decimals, unit: v.unit });
    option.series = [{ type: "heatmap", coordinateSystem: "calendar", data }];
    option.tooltip = { ...option.tooltip, trigger: "item", formatter: (p) => el("div", { class: "tt" },
      el("div", { class: "tt-title" }, fmtDate(Date.parse(p.value[0] + "T00:00:00Z"))),
      el("div", { class: "tt-row" }, el("b", {}, `${anomMode() ? fmtSigned(p.value[1], v.decimals) : fmtNum(p.value[1], v.decimals)} ${v.unit}`), el("span", {}, v.name))) };
    const chart = window.echarts.getInstanceByDom(chartEl) || createChart(chartEl);
    chart.setOption(option, true);
    box.querySelector(".card-foot")?.remove();
    box.querySelector(".table-view")?.remove();
    const cols = ["Fecha", `${v.name}${anomMode() ? " (anomalía)" : ""} (${v.unit})`];
    box.append(chartFooter({ onTable: () => tableView(cols, data.map((d) => [d[0], String(d[1])])), onCSV: () => downloadCSV(`calendario_${v.id}_${state.anio}.csv`, cols, data) }));
  }
  await draw();
}

// ================================================================== 7. daily cycle
async function diurnal(root, meta, state, save) {
  const cycles = await loadJSON("diurnal.json");
  const vars = meta.diurnal;
  state.h = vars.find((v) => v.id === state.h) ? state.h : "temperature_2m";
  state.meses = state.meses || "1,7";
  const controls = el("div", { class: "controls" });
  const heatEl = el("div", { class: "chart chart-md" });
  const lineEl = el("div", { class: "chart chart-md" });
  const legend = el("div", { class: "legend" });
  const heatCard = card("Mes por hora", "Valor medio para cada hora del día (eje horizontal) y cada mes (eje vertical), 1991–2020.", heatEl);
  const lineCard = card("El día típico", "Valor medio hora por hora en los meses elegidos (1991–2020).", legend, lineEl);
  root.append(controls, el("div", { class: "grid grid-2" }, heatCard, lineCard));
  const monthsCtl = el("div", { class: "seg", role: "group", "aria-label": "Meses" });
  const chosen = new Set(state.meses.split(",").map(Number));
  MONTHS.forEach((m, k) => {
    const b = el("button", { type: "button", "aria-pressed": String(chosen.has(k + 1)) }, m);
    b.addEventListener("click", () => {
      if (chosen.has(k + 1)) { if (chosen.size > 1) chosen.delete(k + 1); } else if (chosen.size < 4) chosen.add(k + 1);
      monthsCtl.querySelectorAll("button").forEach((x, j) => x.setAttribute("aria-pressed", String(chosen.has(j + 1))));
      draw();
    });
    monthsCtl.append(b);
  });
  controls.append(control("Variable horaria", select(vars.map((v) => ({ value: v.id, label: `${v.name} (${v.unit})` })), state.h, (v) => { state.h = v; draw(); })),
    el("div", { class: "control" }, el("span", { class: "label" }, "Meses (hasta 4)"), monthsCtl));

  function draw() {
    state.meses = [...chosen].sort((a, b) => a - b).join(",");
    save();
    const v = vars.find((x) => x.id === state.h);
    const grid = cycles[state.h];
    const t = tokens();
    const hours = Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, "0")}h`);
    const data = [];
    grid.forEach((row, m) => row.forEach((val, h) => data.push([h, m, val])));
    const flat = grid.flat();
    const ho = baseOption(t);
    ho.grid = { left: 8, right: 16, top: 8, bottom: 48, containLabel: true };
    ho.xAxis = categoryAxis(t, hours, { axisLabel: { color: t.text2, fontSize: 11, interval: 2 } });
    ho.yAxis = categoryAxis(t, MONTHS, { inverse: true });
    ho.visualMap = scaleLegend(t, Math.min(...flat), Math.max(...flat), t.seq, { decimals: v.decimals, unit: v.unit });
    ho.series = [{ type: "heatmap", data, itemStyle: { borderColor: t.surface, borderWidth: 1 } }];
    ho.tooltip = { ...ho.tooltip, trigger: "item", formatter: (p) => el("div", { class: "tt" },
      el("div", { class: "tt-title" }, `${MONTHS_LONG[p.value[1]]}, ${hours[p.value[0]]}`),
      el("div", { class: "tt-row" }, el("b", {}, `${fmtNum(p.value[2], v.decimals)} ${v.unit}`), el("span", {}, v.name))) };
    (window.echarts.getInstanceByDom(heatEl) || createChart(heatEl)).setOption(ho, true);

    const months = [...chosen].sort((a, b) => a - b);
    legend.replaceChildren(...months.map((m, k) => el("span", { class: "legend-item" }, el("i", { class: "key-line", style: `color:${t.series[k]}` }), MONTHS_LONG[m - 1])));
    const lo = baseOption(t);
    lo.xAxis = categoryAxis(t, hours, { boundaryGap: false, axisLabel: { color: t.text2, fontSize: 11, interval: 2 } });
    lo.yAxis = valueAxis(t, { name: v.unit });
    lo.series = months.map((m, k) => lineSeries(MONTHS_LONG[m - 1], grid[m - 1], t.series[k], { showSymbol: false }));
    lo.tooltip.formatter = axisTooltip({ res: "day", rows: (list) => list.map((p) => ({ color: t.series[p.seriesIndex], value: `${fmtNum(p.value, v.decimals)} ${v.unit}`, label: p.seriesName })) });
    (window.echarts.getInstanceByDom(lineEl) || createChart(lineEl)).setOption(lo, true);

    lineCard.querySelector(".card-foot")?.remove();
    lineCard.querySelector(".table-view")?.remove();
    const cols = ["Hora", ...MONTHS_LONG];
    const rows = () => hours.map((hh, h) => [hh, ...grid.map((row) => String(row[h]))]);
    lineCard.append(chartFooter({ note: "hora local (UTC−4)", onTable: () => tableView(cols, rows()), onCSV: () => downloadCSV(`ciclo-diario_${v.id}.csv`, cols, rows()) }));
  }
  draw();
}

// ================================================================== 8. wind rose
async function windRose(root, meta, state, save) {
  const rose = await loadJSON("windrose.json");
  state.per = state.per || "todo";
  const periods = [
    { value: "todo", label: "Todo el año", months: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] },
    ...SEASONS.map((s) => ({ value: s.id, label: s.label, months: s.months })),
    ...MONTHS_LONG.map((m, k) => ({ value: `m${k + 1}`, label: m[0].toUpperCase() + m.slice(1), months: [k + 1] })),
  ];
  const controls = el("div", { class: "controls" });
  const chartEl = el("div", { class: "chart", style: "height:520px" });
  const legend = el("div", { class: "legend" });
  const sub = el("p", { class: "card-sub" });
  const box = el("section", { class: "card" }, el("h3", {}, "Rosa de vientos"), sub, legend, chartEl);
  root.append(controls, box);
  controls.append(control("Período", select(periods, state.per, (v) => { state.per = v; draw(); })));

  function draw() {
    save();
    const p = periods.find((x) => x.value === state.per) || periods[0];
    const t = tokens();
    const bins = rose.speed_bins;
    const nb = bins.length - 1;
    const counts = Array.from({ length: 16 }, () => new Array(nb).fill(0));
    let total = 0;
    for (const m of p.months) rose.hours[m - 1].forEach((row, s) => row.forEach((c, b) => { counts[s][b] += c; total += c; }));
    const binLabel = (b) => (bins[b + 1] === null ? `≥ ${bins[b]} km/h` : `${bins[b]}–${bins[b + 1]} km/h`);
    // ordinal ramp: never lighter than the step that still reads on the surface
    const ramp = [t.seq[1], t.seq[2], t.seq[3], t.seq[4], t.seq[5], t.seq[6]];
    sub.textContent = `De dónde sopla el viento a 10 m, ${p.label.toLowerCase()}: porcentaje de horas por dirección y velocidad, 1991–2020.`;
    legend.replaceChildren(...Array.from({ length: nb }, (_, b) => el("span", { class: "legend-item" }, el("i", { class: "key-rect", style: `background:${ramp[b]}` }), binLabel(b))));
    const option = baseOption(t);
    option.polar = { radius: ["6%", "78%"] };
    option.angleAxis = { type: "category", data: DIRS, startAngle: 90 + 11.25, clockwise: true, boundaryGap: true,
      axisLine: { lineStyle: { color: t.axis } }, axisTick: { show: false }, axisLabel: { color: t.text2, fontSize: 11 }, splitLine: { show: true, lineStyle: { color: t.grid } } };
    option.radiusAxis = { axisLine: { show: false }, axisTick: { show: false }, axisLabel: { color: t.text2, fontSize: 10, formatter: (v) => `${fmtNum(v, Number.isInteger(v) ? 0 : 1)} %` }, splitLine: { lineStyle: { color: t.grid } } };
    option.series = Array.from({ length: nb }, (_, b) => ({ type: "bar", coordinateSystem: "polar", stack: "v", name: binLabel(b),
      data: counts.map((row) => +((row[b] / total) * 100).toFixed(2)), itemStyle: { color: ramp[b], borderColor: t.surface, borderWidth: 1 } }));
    option.tooltip = { ...option.tooltip, trigger: "axis", axisPointer: { type: "shadow" }, formatter: (list) => {
      const s = list[0].dataIndex;
      const all = counts[s].reduce((a, c) => a + c, 0) / total * 100;
      return el("div", { class: "tt" }, el("div", { class: "tt-title" }, `Del ${DIRS[s]}: ${fmtNum(all, 1)} % de las horas`),
        ...list.slice().reverse().map((pp) => el("div", { class: "tt-row" }, el("i", { class: "key-rect", style: `background:${ramp[pp.seriesIndex]}` }),
          el("b", {}, `${fmtNum(pp.value, 1)} %`), el("span", {}, pp.seriesName))));
    } };
    const chart = window.echarts.getInstanceByDom(chartEl) || createChart(chartEl);
    chart.setOption(option, true);
    box.querySelector(".card-foot")?.remove();
    box.querySelector(".table-view")?.remove();
    const cols = ["Dirección", ...Array.from({ length: nb }, (_, b) => binLabel(b)), "Total"];
    const rows = () => counts.map((row, s) => [DIRS[s], ...row.map((c) => (c / total * 100).toFixed(2)), (row.reduce((a, c) => a + c, 0) / total * 100).toFixed(2)]);
    box.append(chartFooter({ note: "porcentaje de horas", onTable: () => tableView(cols, rows()), onCSV: () => downloadCSV(`rosa-vientos_${state.per}.csv`, cols, rows()) }));
  }
  draw();
}
