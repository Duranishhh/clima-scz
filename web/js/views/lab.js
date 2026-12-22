// Laboratorio: analysis tools anyone can drive without code.

import {
  axisTooltip, bandSeries, baseOption, categoryAxis, chartFooter, createChart, disposeAll, downloadCSV,
  lineSeries, scaleLegend, tableView, tokens, valueAxis,
} from "../charts.js";
import {
  MONTHS, MONTHS_LONG, fmtDate, fmtInt, fmtNum, fmtSigned, getTimeIndex, isoDate, loadJSON, loadVar, loadVars,
} from "../data.js";
import { t as tr } from "../i18n.js";
import {
  anomalies, dailyClimatology, histogram, linreg, mean, pearson, quantile, resample, sortedFinite, spearman,
  thresholdByYear,
} from "../stats.js";
import { checkbox, clear, control, el, readQuery, segmented, select, slidingThumb, varSelect, writeQuery } from "../ui.js";
import { roseData, roseLegend, roseOption, roseRows } from "../windrose.js";

// Tool ids are URL values and stay Spanish; names and CSV file names come from the catalog.
const TOOLS = [
  { id: "comparar", run: compareYears },
  { id: "correlacion", run: correlation },
  { id: "dispersion", run: scatter },
  { id: "distribucion", run: distribution },
  { id: "umbrales", run: thresholds },
  { id: "calendario", run: calendar },
  { id: "ciclo", run: diurnal },
  { id: "viento", run: windRose },
];
const toolName = (id) => tr(`lab.tool.${id}`);
const csvName = (id, ...parts) => `${[tr(`lab.file.${id}`), ...parts].join("_")}.csv`;

const MONTH_STARTS = [1, 32, 61, 92, 122, 153, 183, 214, 245, 275, 306, 336];

export async function render(root, meta) {
  const q = readQuery();
  let current = TOOLS.find((t) => t.id === q.tool) || TOOLS[0];

  root.append(el("div", { class: "page-head page-head-row" },
    el("h1", {}, tr("lab.title")),
    el("p", {}, tr("lab.lead"))));

  const tabs = el("div", { class: "tabs tabs-center", role: "tablist", "aria-label": tr("lab.tabs") });
  const panel = el("div", { role: "tabpanel" });
  root.append(tabs, panel);

  const buttons = TOOLS.map((tool) => {
    const b = el("button", { type: "button", role: "tab", "aria-selected": String(tool === current), id: `tab-${tool.id}` }, toolName(tool.id));
    b.addEventListener("click", () => { if (tool !== current) open(tool, {}); });
    tabs.append(b);
    return b;
  });
  slidingThumb(tabs, "aria-selected");

  // Changing tool: the old one fades out, grey blocks with a sheen take its
  // place, and the new one fades in once its charts are drawn. The blocks stay
  // a moment even if the data is already here: a flash would be worse.
  let turn = 0;
  async function open(tool, params, first = false) {
    const mine = ++turn, t0 = performance.now();
    current = tool;
    buttons.forEach((b, k) => b.setAttribute("aria-selected", String(TOOLS[k] === tool)));
    panel.setAttribute("aria-labelledby", `tab-${tool.id}`);
    const tab = buttons[TOOLS.indexOf(tool)];
    if (tabs.scrollWidth > tabs.clientWidth) {
      tabs.scrollTo({ left: tab.offsetLeft - (tabs.clientWidth - tab.offsetWidth) / 2, behavior: first ? "instant" : "smooth" });
    }
    const old = panel.querySelector(".lab-stage"), blocks = toolSkeleton();
    if (old && !first) {
      panel.style.minHeight = `${panel.offsetHeight}px`; // the footer must not jump meanwhile
      panel.querySelectorAll(".lab-blocks").forEach((b) => b.remove());
      panel.append(blocks); // they come in while the old tool goes out
      old.classList.add("is-leaving");
      await wait(FADE);
      if (mine !== turn) return;
    }
    disposeAll();
    const stage = el("div", { class: "lab-stage is-waiting" });
    if (old) old.replaceWith(stage); else panel.prepend(stage);
    if (!blocks.isConnected) panel.append(blocks);
    const state = { ...params };
    const save = () => { if (mine === turn) writeQuery({ tool: tool.id, ...state }); };
    save();
    await tool.run(stage, meta, state, save, open);
    await chartsDrawn(stage);
    if (!first) await wait(Math.max(0, MIN_BLOCKS - (performance.now() - t0)));
    if (mine !== turn) return;
    const quick = first && performance.now() - t0 < 200; // theme or language change: no second entrance
    stage.classList.remove("is-waiting");
    if (quick) blocks.remove();
    else {
      stage.classList.add("is-arriving");
      blocks.classList.add("is-leaving");
      await wait(FADE * 2);
      blocks.remove();
    }
    if (mine === turn) panel.style.minHeight = "";
  }
  const { tool: _, ...params } = q;
  await open(current, params, true);
}

const FADE = 130, MIN_BLOCKS = 520;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Rows as tall as the screen allows, so a matrix of up to 14 variables is seen whole. */
function matrixHeight(n) {
  if (n > 14) return Math.max(420, Math.min(900, 130 + n * (n > 30 ? 13 : 24)));
  return Math.max(124 + n * 17, Math.min(130 + n * 30, innerHeight - 364));
}

/** Resolves when every chart of the tool has something drawn (or after a while, so an error never hides the page). */
async function chartsDrawn(stage) {
  const pending = () => !stage.querySelector(".chart") || stage.querySelector(".chart:empty, .chart.is-loading");
  for (let k = 0; k < 300 && pending(); k++) await wait(20);
}

/** The shape every tool shares: a row of options and a card with its chart. */
function toolSkeleton() {
  const option = (w) => el("span", {}, el("i", { class: "sk", style: "width:64px;height:12px" }), el("i", { class: "sk", style: `width:${w}px;height:38px` }));
  return el("div", { class: "lab-blocks", "aria-hidden": "true" },
    el("div", { class: "lab-blocks-options" }, option(230), option(130), option(170)),
    el("div", { class: "card" }, el("i", { class: "sk", style: "width:190px;height:18px" }), el("i", { class: "sk", style: "width:min(460px,80%);height:13px" }),
      el("i", { class: "sk sk-fill" })));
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
  return el("div", { class: "control" }, el("span", { class: "label" }, tr("lab.years")),
    el("div", { style: "display:flex;gap:6px;align-items:center" }, a, el("span", { class: "muted" }, tr("lab.yearsTo")), b));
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

// Season ids are URL values; the labels are looked up when they are shown.
const SEASONS = [
  { id: "lluviosa", get label() { return tr("season.rainy"); }, months: [11, 12, 1, 2, 3] },
  { id: "seca", get label() { return tr("season.dry"); }, months: [5, 6, 7, 8, 9] },
  { id: "transicion", get label() { return tr("season.transition"); }, months: [4, 10] },
];
function seasonOf(month) {
  return SEASONS.findIndex((s) => s.months.includes(month));
}

const NUMERIC = (v) => v.kind === "numeric";
const WITH_NORMAL = (v) => NUMERIC(v) && v.has_normal !== false; // the gauges lack too many years of 1991–2020

// ================================================================== 1. compare years
async function compareYears(root, meta, state, save) {
  const ti = getTimeIndex();
  const years = yearRange(meta);
  state.v = meta.byId[state.v] ? state.v : "t_max";
  const defaultYears = [lastFullYear(), ti.year[ti.n - 1]].filter((y, k, a) => a.indexOf(y) === k);
  let chosen = (state.anios ? state.anios.split(",").map(Number) : defaultYears).filter((y) => years.includes(y)).slice(0, 6);
  state.suave = state.suave || "7";

  const controls = el("div", { class: "controls" });
  const chips = el("div", { class: "chips", dataset: { exportLegend: "" } });
  const chartEl = el("div", { class: "chart chart-lg" });
  const sub = el("p", { class: "card-sub" });
  const box = el("section", { class: "card" }, el("h3", {}, toolName("comparar")), sub, el("div", { class: "legend" }), chartEl);
  root.append(controls, chips, box);

  const addYear = select(
    [{ value: "", label: tr("lab.cmp.addYear") }, ...years.slice().reverse().map((y) => ({ value: String(y), label: String(y) }))], "",
    (v) => { if (v && chosen.length < 6 && !chosen.includes(+v)) { chosen.push(+v); draw(); } addYear.value = ""; });
  const smoothSel = segmented(tr("ctl.smoothing"),
    [{ value: "1", label: tr("ctl.none") }, { value: "7", label: tr("ctl.days", { n: 7 }) }, { value: "31", label: tr("ctl.days", { n: 31 }) }],
    state.suave, (v) => { state.suave = v; draw(); });
  let cumulative = state.acum === "1";
  const cumBox = el("div", { class: "control" }, el("span", { class: "label" }, tr("lab.cmp.mode")),
    checkbox(tr("lab.cmp.cumulative"), cumulative, (c) => { cumulative = c; draw(); }));
  controls.append(
    control(tr("ctl.variable"), varSelect(meta, state.v, (v) => { state.v = v; cumulative = meta.byId[v].resample === "sum"; draw(); },
      { filter: WITH_NORMAL, measured: true })),
    control(tr("lab.cmp.years"), addYear), smoothSel, cumBox);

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
      const rm = el("button", { type: "button", "aria-label": tr("lab.cmp.remove", { y }) }, "×");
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

    sub.textContent = tr("lab.cmp.sub", { name: v.name, unit: v.unit, mode: cumulative ? "cum" : +state.suave > 1 ? "smooth" : "daily",
      n: state.suave, a: meta.baseline[0], b: meta.baseline[1] });
    const legend = box.querySelector(".legend");
    legend.replaceChildren(el("span", { class: "legend-item" }, el("i", { class: "key-band" }), tr("lab.cmp.band")),
      el("span", { class: "legend-item" }, el("i", { class: "key-dash" }), tr("lab.medianNormal")));

    const median = tr("lab.median");
    const option = baseOption(t);
    option.xAxis = monthAxis(t);
    option.yAxis = valueAxis(t, { axisLabel: { color: t.text2, fontSize: 11, formatter: (x) => `${fmtNum(x, v.decimals > 1 ? 1 : 0)}` }, name: v.unit });
    option.grid = { ...option.grid, top: 30 }; // room for the unit above the axis
    option.series = [
      ...bandSeries(xs, lo, hi, t.surface3),
      { ...lineSeries(median, xs.map((d, k) => [d, mid[k]]), t.text2), lineStyle: { width: 1.5, type: [6, 4], color: t.text2 } },
      ...chosen.map((y, k) => lineSeries(String(y), xs.map((d) => [d, shaped.get(y)[d] ?? null]), t.series[k], { connectNulls: true })),
    ];
    option.tooltip.formatter = (params) => {
      // Only the median and the chosen years; the band's helper series are left out.
      const shown = (p) => p.seriesName === median || chosen.includes(+p.seriesName);
      const fn = axisTooltip({ rows: (list) => list.filter(shown).map((p) => ({
        color: p.seriesName === median ? t.text2 : t.series[chosen.indexOf(+p.seriesName)], dash: p.seriesName === median,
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
    const cols = [tr("lab.col.day"), ...chosen.map(String), tr("lab.medianNormal")];
    box.append(chartFooter({ onTable: () => tableView(cols, rows()), onCSV: () => downloadCSV(csvName("comparar", v.id), cols, rows()) }));
  }
  await draw();
}

// ================================================================== 2. correlation
// Preset ids are URL values; their names are "lab.corr.set.<id>" in the catalog.
const PRESETS = {
  principales: { ids: ["t_max", "t_min", "rh_mean", "dp_mean", "p_sum", "cc_mean", "sw_sum", "ws_mean", "pmsl_mean", "sm_7_28", "et0_sum", "blh_mean"] },
  temperatura: { cats: ["temperatura", "humedad"] },
  lluvia: { cats: ["lluvia", "nubes", "sol"] },
  viento: { cats: ["viento", "presion"] },
  suelo: { cats: ["suelo", "agro", "atmosfera"] },
  medido: { ids: ["t_max", "vv_t_max", "et_t_max", "t_min", "vv_t_min", "t_mean", "vv_t_mean", "rh_mean", "vv_rh_mean", "p_sum", "vv_p_sum", "et_p_sum"] },
  todas: { all: true },
};
const RESOLUTIONS = () => ["day", "month", "year"].map((value) => ({ value, label: tr(`lab.res.${value}`) }));
const ASTRONOMICAL = new Set(["toa_sum", "daylight_hours"]);

async function correlation(root, meta, state, save, open) {
  state.set = PRESETS[state.set] ? state.set : "principales";
  state.res = ["day", "month", "year"].includes(state.res) ? state.res : "month";
  state.met = state.met === "spearman" ? "spearman" : "pearson";
  const deseason = () => state.est !== "0";

  const controls = el("div", { class: "controls" });
  const chartEl = el("div", { class: "chart", style: "height:640px" });
  const info = el("p", { class: "card-sub" });
  const box = el("section", { class: "card" }, el("h3", {}, tr("lab.corr.title")), info, chartEl);
  root.append(controls, box,
    el("p", { class: "note", style: "margin-top:16px" }, tr("lab.corr.note")));

  const estBox = el("div", { class: "control" }, el("span", { class: "label" }, tr("lab.season")),
    checkbox(tr("lab.deseason"), deseason(), (c) => { state.est = c ? undefined : "0"; draw(); }));
  controls.append(
    control(tr("lab.corr.set"), select(Object.keys(PRESETS).map((value) => ({ value, label: tr(`lab.corr.set.${value}`) })), state.set,
      (v) => { state.set = v; draw(); })),
    segmented(tr("lab.res.label"), RESOLUTIONS(), state.res, (v) => { state.res = v; draw(); }),
    // Pearson and Spearman are names, the same in every language.
    segmented(tr("lab.corr.method"), [{ value: "pearson", label: "Pearson" }, { value: "spearman", label: "Spearman" }], state.met,
      (v) => { state.met = v; draw(); }),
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
    const nObs = Math.min(...series.map((s) => s.filter((x) => !Number.isNaN(x)).length)); // the measured ones have gaps
    info.textContent = tr("lab.corr.info", { n, obs: fmtInt(nObs), count: nObs, res: state.res, a: state.y0, b: state.y1, method: state.met,
      deseason: deseason() && state.res !== "year" });

    const option = baseOption(t);
    // On a phone there is no room for names on both sides: they are numbered on
    // the left, only the number goes on top, and touching a cell gives its value.
    const narrow = chartEl.clientWidth < 620;
    const showLabels = n <= 14 && !narrow;
    option.grid = narrow ? { left: 4, right: 4, top: 4, bottom: 46, containLabel: true } : { left: 8, right: 70, top: 8, bottom: 8, containLabel: true };
    option.xAxis = categoryAxis(t, names, { position: "top", axisLabel: { color: t.text2, fontSize: n > 30 ? 9 : 11, rotate: 50, interval: 0,
      formatter: (s) => (s.length > 26 ? s.slice(0, 25) + "…" : s) }, splitArea: { show: false } });
    option.yAxis = categoryAxis(t, names, { inverse: true, axisLabel: { color: t.text2, fontSize: n > 30 ? 9 : 11, interval: 0,
      formatter: (s) => (s.length > 30 ? s.slice(0, 29) + "…" : s) } });
    if (narrow) {
      const every = n > 20 ? "auto" : 0;
      Object.assign(option.xAxis.axisLabel, { rotate: 0, interval: every, fontSize: 10, formatter: (s, k) => String(k + 1) });
      Object.assign(option.yAxis.axisLabel, { interval: every, fontSize: 10, formatter: (s, k) => `${s.length > 17 ? s.slice(0, 16) + "…" : s} ${k + 1}` });
    }
    option.visualMap = scaleLegend(t, -1, 1, t.div, { decimals: 0, signed: true, orient: narrow ? "horizontal" : "vertical" });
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
    chartEl.style.height = `${narrow ? Math.max(340, Math.min(620, 80 + n * 24)) : matrixHeight(n)}px`;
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
    const cols = [tr("ctl.variable"), ...names];
    const rows = () => names.map((nm, a) => [nm, ...matrix[a].map((r) => (Number.isNaN(r) ? "" : r.toFixed(3)))]);
    box.append(chartFooter({ onTable: () => tableView(cols, rows()), onCSV: () => downloadCSV(csvName("correlacion"), cols, rows()) }));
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
  const box = el("section", { class: "card" }, el("h3", {}, toolName("dispersion")), sub, legend, chartEl, stats);
  root.append(controls, box);
  controls.append(
    control(tr("lab.sc.x"), varSelect(meta, state.x, (v) => { state.x = v; draw(); }, { filter: NUMERIC, measured: true })),
    control(tr("lab.sc.y"), varSelect(meta, state.y, (v) => { state.y = v; draw(); }, { filter: NUMERIC, measured: true })),
    segmented(tr("lab.res.label"), RESOLUTIONS(), state.res, (v) => { state.res = v; draw(); }),
    el("div", { class: "control" }, el("span", { class: "label" }, tr("lab.season")),
      checkbox(tr("lab.deseason"), deseason(), (c) => { state.est = c ? "1" : undefined; draw(); })),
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
    sub.textContent = tr("lab.sc.sub", { x: vx.name, y: vy.name, ds, a: state.y0, b: state.y1 });
    legend.replaceChildren(...(colorBySeason ? SEASONS.map((s, k) => el("span", { class: "legend-item" },
      el("i", { class: "key-rect", style: `background:${t.series[k]}` }), s.label)) : []),
    el("span", { class: "legend-item" }, el("i", { class: "key-dash" }), tr("lab.sc.regression")));

    const dense = sx.x.length > 3000;
    const option = baseOption(t);
    option.grid = { left: 8, right: 24, top: 28, bottom: 28, containLabel: true };
    option.xAxis = valueAxis(t, { name: `${vx.name} (${unitX})`, nameLocation: "middle", nameGap: 28,
      nameTextStyle: { color: t.text2, fontSize: 12 }, splitLine: { lineStyle: { color: t.grid } } });
    option.yAxis = valueAxis(t, { name: `${vy.name} (${unitY})`, nameTextStyle: { color: t.text2, fontSize: 12, align: "left" } });
    option.series = groups.map((data, k) => ({
      name: colorBySeason ? SEASONS[k].label : tr("lab.sc.data"), type: "scatter", data, large: dense, largeThreshold: 3000,
      symbolSize: dense ? 4 : state.res === "year" ? 10 : 7,
      itemStyle: { color: t.series[k], opacity: dense ? 0.45 : 0.85, borderColor: dense ? undefined : t.surface, borderWidth: dense ? 0 : 1 },
      emphasis: { focus: "none", scale: 1.6 },
    }));
    if (fit) {
      const xsAll = groups.flat().map((d) => d[0]);
      const minX = Math.min(...xsAll), maxX = Math.max(...xsAll);
      option.series.push({ name: tr("lab.sc.regression"), type: "line",
        data: [[minX, fit.intercept + fit.slope * minX], [maxX, fit.intercept + fit.slope * maxX]],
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
      stat(fit ? fmtNum(fit.r, 2) : "–", tr("lab.sc.pearson")),
      stat(Number.isNaN(rs) ? "–" : fmtNum(rs, 2), tr("lab.sc.spearman")),
      stat(fit ? tr("lab.pct", { v: fmtNum(fit.r2 * 100, 0) }) : "–", tr("lab.sc.r2")),
      stat(fit ? `${fmtSigned(fit.slope, 3)}` : "–", tr("lab.sc.slope", { x: unitX, y: unitY })),
    );
    box.querySelector(".card-foot")?.remove();
    box.querySelector(".table-view")?.remove();
    const cols = [tr("lab.col.date"), `${vx.name} (${unitX})`, `${vy.name} (${unitY})`];
    const rows = () => groups.flat().sort((a, b) => a[2] - b[2]).map((d) => [isoDate(d[2]), d[0].toFixed(vx.decimals + 1), d[1].toFixed(vy.decimals + 1)]);
    box.append(chartFooter({ note: fit ? `n = ${fmtInt(fit.n)}` : "", onTable: () => tableView(cols, rows()),
      onCSV: () => downloadCSV(csvName("dispersion", vx.id, vy.id), cols, rows()) }));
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
  const histCard = card(tr("lab.dist.hist"), tr("lab.dist.histSub"), histEl);
  const boxCard = card(tr("lab.dist.byMonth"), tr("lab.dist.byMonthSub"), boxEl);
  root.append(controls, summary, el("div", { class: "grid grid-2", style: "margin-top:16px" }, histCard, boxCard));
  controls.append(control(tr("ctl.variable"), varSelect(meta, state.v, (v) => { state.v = v; draw(); }, { filter: NUMERIC, measured: true })),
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
      stat(`${fmtNum(mean(s), v.decimals)} ${v.unit}`, tr("lab.dist.mean", { sd: fmtNum(sd, v.decimals) })),
      stat(`${fmtNum(quantile(s, 0.5), v.decimals)} ${v.unit}`, tr("lab.median")),
      stat(`${fmtNum(values[iMax], v.decimals)} ${v.unit}`, tr("lab.dist.max", { date: fmtDate(ti.ms[iMax]) })),
      stat(`${fmtNum(values[iMin], v.decimals)} ${v.unit}`, tr("lab.dist.min", { date: fmtDate(ti.ms[iMin]) })),
    );

    const h = histogram(slice, 40);
    const ho = baseOption(t);
    ho.xAxis = categoryAxis(t, h.counts.map((_, k) => fmtNum(h.edges[k], h.step < 1 ? 2 : 0)), { axisLabel: { color: t.text2, fontSize: 11, hideOverlap: true } });
    ho.yAxis = valueAxis(t, { name: tr("lab.days"), scale: false });
    ho.grid = { ...ho.grid, top: 30 }; // room for the unit above the axis
    ho.series = [{ type: "bar", data: h.counts, barCategoryGap: "8%", itemStyle: { color: t.series[0], borderRadius: [3, 3, 0, 0] }, emphasis: { itemStyle: { opacity: 0.8 } } }];
    ho.tooltip.formatter = (p) => {
      const k = p[0].dataIndex;
      return el("div", { class: "tt" },
        el("div", { class: "tt-title" }, tr("lab.dist.range", { a: fmtNum(h.edges[k], 2), b: fmtNum(h.edges[k + 1], 2), unit: v.unit })),
        el("div", { class: "tt-row" }, el("b", {}, tr("lab.nDays", { n: fmtInt(p[0].value), count: p[0].value }))));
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
    bo.grid = { ...bo.grid, top: 30 }; // room for the unit above the axis
    bo.series = [{ type: "boxplot", data: boxes, boxWidth: [8, 24], itemStyle: { color: t.surface, borderColor: t.series[0], borderWidth: 1.5 } }];
    bo.tooltip = { ...bo.tooltip, trigger: "item", formatter: (p) => {
      const [a, b, c, d, e] = p.value.slice(-5);
      return el("div", { class: "tt" }, el("div", { class: "tt-title" }, MONTHS_LONG[p.dataIndex]),
        ...[["p95", e], ["p75", d], [tr("lab.medianLower"), c], ["p25", b], ["p5", a]].map(([lab, x]) =>
          el("div", { class: "tt-row" }, el("b", {}, `${fmtNum(x, v.decimals)} ${v.unit}`), el("span", {}, lab))));
    } };
    (window.echarts.getInstanceByDom(boxEl) || createChart(boxEl)).setOption(bo, true);

    boxCard.querySelector(".card-foot")?.remove();
    boxCard.querySelector(".table-view")?.remove();
    const cols = [tr("lab.col.month"), "p5", "p25", tr("lab.median"), "p75", "p95"];
    const rows = () => boxes.map((b, k) => [MONTHS_LONG[k], ...b.map(String)]);
    boxCard.append(chartFooter({ onTable: () => tableView(cols, rows()), onCSV: () => downloadCSV(csvName("distribucion", v.id), cols, rows()) }));
  }
  await draw();
}

// ================================================================== 5. thresholds
// Preset ids are URL values; their names are "lab.thr.preset.<id>" in the catalog.
const THRESHOLD_PRESETS = [
  { id: "calor", v: "t_max", op: ">", pct: 0.9 },
  { id: "noches", v: "t_min", op: ">", pct: 0.9 },
  { id: "frio", v: "t_min", op: "<", pct: 0.1 },
  { id: "lluvia20", v: "p_sum", op: ">", val: 20 },
  { id: "seca", v: "p_sum", op: "<", val: 1, metric: "longest" },
  { id: "rafagas", v: "wg_max", op: ">", val: 60 },
  { id: "bochorno", v: "dp_mean", op: ">", val: 22 },
  { id: "medido37", v: "vv_t_max", op: ">", val: 36.9 }, // the reports round to whole degrees
  { id: "humo", v: "vv_smoke", op: ">", val: 2 },
  { id: "custom" },
];

async function thresholds(root, meta, state, save) {
  const preset = THRESHOLD_PRESETS.find((p) => p.id === state.preset) || (state.v ? THRESHOLD_PRESETS.at(-1) : THRESHOLD_PRESETS[0]);
  state.preset = preset.id;
  state.v = meta.byId[state.v] ? state.v : preset.v || "t_max";
  state.op = state.op || preset.op || ">";
  state.metric = state.metric || preset.metric || "days";

  const controls = el("div", { class: "controls" });
  const chartEl = el("div", { class: "chart h-thresholds" });
  const sub = el("p", { class: "card-sub" });
  const summary = el("div", { class: "grid grid-4", style: "margin-bottom:16px" });
  const box = el("section", { class: "card" }, el("h3", {}, tr("lab.thr.byYear")), sub,
    el("div", { class: "legend" },
      el("span", { class: "legend-item" }, el("i", { class: "key-rect", style: `background:${tokens().series[0]}` }), tr("lab.thr.eachYear")),
      el("span", { class: "legend-item" }, el("i", { class: "key-dash" }), tr("lab.thr.linearTrend"))), chartEl);
  const topBox = el("section", { class: "card", style: "margin-top:16px" });
  root.append(controls, summary, box, topBox);

  // The default threshold depends on the variable's data: wait for it before drawing.
  const varSel = varSelect(meta, state.v, async (v) => {
    state.v = v; state.preset = "custom"; presetSel.value = "custom"; await setDefaultThreshold(); draw();
  }, { filter: NUMERIC, measured: true });
  const opSel = select([{ value: ">", label: tr("lab.thr.gt") }, { value: "<", label: tr("lab.thr.lt") }], state.op,
    (v) => { state.op = v; state.preset = "custom"; presetSel.value = "custom"; draw(); });
  const thr = el("input", { type: "number", step: "any", "aria-label": tr("lab.thr.threshold") });
  thr.addEventListener("change", () => { state.val = thr.value; state.preset = "custom"; presetSel.value = "custom"; draw(); });
  const presetSel = select(THRESHOLD_PRESETS.map((p) => ({ value: p.id, label: tr(`lab.thr.preset.${p.id}`) })), state.preset, async (id) => {
    const p = THRESHOLD_PRESETS.find((x) => x.id === id);
    state.preset = id;
    if (p.v) {
      state.v = p.v; varSel.value = p.v; state.op = p.op; opSel.value = p.op; state.metric = p.metric || "days";
      const pressed = tr(state.metric === "days" ? "lab.thr.daysPerYear" : "lab.thr.longest");
      metricCtl.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.textContent === pressed)));
      await setDefaultThreshold(p);
    }
    draw();
  });
  const metricCtl = segmented(tr("lab.thr.measure"),
    [{ value: "days", label: tr("lab.thr.daysPerYear") }, { value: "longest", label: tr("lab.thr.longest") }], state.metric,
    (v) => { state.metric = v; draw(); });
  controls.append(control(tr("lab.thr.examples"), presetSel), control(tr("ctl.variable"), varSel), control(tr("lab.thr.condition"), opSel),
    control(tr("lab.thr.threshold"), thr), metricCtl, periodControls(meta, state, () => draw()));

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
    // a year with many gaps would seem to have few of these days: it is left blank
    const all = thresholdByYear(flags, (x) => x === 1, state.y0, fullTo), whole = (r) => r.valid >= 0.9 * r.total;
    const rows = all.slice(Math.max(0, all.findIndex(whole)), all.findLastIndex(whole) + 1).map((r) => (whole(r) ? r : { ...r, days: NaN, longest: NaN }));
    box.hidden = summary.hidden = !rows.length;
    const ys = rows.map((r) => (state.metric === "days" ? r.days : r.longest));
    const years = rows.map((r) => r.year);
    const fit = linreg(years, ys);
    const t = tokens();
    sub.textContent = tr("lab.thr.sub", { metric: state.metric, pct: usePct, op: state.op, name: v.name, a: meta.baseline[0], b: meta.baseline[1],
      val: fmtNum(val, v.decimals), unit: v.unit });
    if (usePct) { thr.value = ""; thr.placeholder = tr(preset.pct === 0.9 ? "lab.thr.p90" : "lab.thr.p10"); } else thr.placeholder = "";

    const decadeMean = (a, b) => mean(rows.filter((r) => r.year >= a && r.year <= b).map((r) => (state.metric === "days" ? r.days : r.longest)));
    const y0 = years[0], y1 = years[years.length - 1];
    summary.replaceChildren(
      stat(fmtNum(mean(ys), 1), tr("lab.thr.avgPerYear", { a: y0, b: y1 })),
      stat(fmtNum(decadeMean(y0, y0 + 9), 1), tr("lab.thr.avg", { a: y0, b: y0 + 9 })),
      stat(fmtNum(decadeMean(y1 - 9, y1), 1), tr("lab.thr.avg", { a: y1 - 9, b: y1 })),
      stat(fit ? tr("ctl.days", { n: fmtSigned(fit.slope * 10, 1) }) : "–", tr("lab.thr.trendDecade", { sig: fit ? fit.p < 0.05 : null })),
    );

    // The bars are series 0 and the trend line series 1.
    const unitLabel = tr(state.metric === "days" ? "lab.days" : "lab.daysInRow");
    const option = baseOption(t);
    option.xAxis = categoryAxis(t, years.map(String));
    option.yAxis = valueAxis(t, { scale: false, min: 0, name: unitLabel });
    option.grid = { ...option.grid, top: 28 }; // room for the unit above the axis
    option.series = [
      { name: tr("col.year"), type: "bar", data: ys, barMaxWidth: 24, itemStyle: { color: t.series[0], borderRadius: [4, 4, 0, 0] } },
    ];
    if (fit) option.series.push({ name: tr("trend"), type: "line", data: years.map((y) => +(fit.intercept + fit.slope * y).toFixed(2)),
      symbol: "none",
      silent: true, lineStyle: { color: t.text2, type: [6, 4], width: 1.5 }, z: 5 });
    option.tooltip.formatter = axisTooltip({ res: "year", rows: (list) => list.map((p) => ({
      color: p.seriesIndex === 0 ? t.series[0] : t.text2, dash: p.seriesIndex !== 0,
      value: fmtNum(p.value, p.seriesIndex === 0 ? 0 : 1), label: p.seriesIndex === 0 ? unitLabel : tr("trend.lower") })) });
    const chart = window.echarts.getInstanceByDom(chartEl) || createChart(chartEl);
    chart.setOption(option, true);

    box.querySelector(".card-foot")?.remove();
    box.querySelector(".table-view")?.remove();
    const cols = [tr("col.year"), tr("lab.thr.colDays"), tr("lab.thr.longest")];
    const trows = () => rows.map((r) => [String(r.year), ...[r.days, r.longest].map((x) => (Number.isNaN(x) ? "" : String(x)))]);
    box.append(chartFooter({ onTable: () => tableView(cols, trows()), onCSV: () => downloadCSV(csvName("umbrales", v.id), cols, trows()) }));

    // the most extreme days in the period
    const [i0, i1] = indexForYears(state.y0, state.y1);
    const idx = [];
    for (let i = i0; i <= i1; i++) if (!Number.isNaN(values[i])) idx.push(i);
    idx.sort((a, b) => (state.op === ">" ? values[b] - values[a] : values[a] - values[b]));
    topBox.replaceChildren(el("h3", {}, tr("lab.thr.top", { high: state.op === ">" })),
      el("p", { class: "card-sub" }, `${v.name}, ${state.y0}–${state.y1}.`),
      tableView([tr("lab.thr.rank"), tr("lab.col.date"), `${v.name} (${v.unit})`],
        idx.slice(0, 10).map((i, k) => [String(k + 1), fmtDate(ti.ms[i]), fmtNum(values[i], v.decimals)])));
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
  const box = el("section", { class: "card" }, el("h3", {}, toolName("calendario")), sub, el("div", { style: "overflow-x:auto" }, chartEl));
  root.append(controls, box);
  controls.append(
    control(tr("ctl.variable"), varSelect(meta, state.v, (v) => { state.v = v; draw(); }, { filter: WITH_NORMAL, measured: true })),
    control(tr("col.year"), select(yearRange(meta).slice().reverse().map((y) => ({ value: String(y), label: String(y) })), String(state.anio),
      (v) => { state.anio = +v; draw(); })),
    segmented(tr("lab.cal.show"), [{ value: "valor", label: tr("lab.cal.values") }, { value: "anomalia", label: tr("lab.cal.anomaly") }],
      anomMode() ? "anomalia" : "valor", (v) => { state.m = v === "anomalia" ? "anomalia" : undefined; draw(); }),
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
    sub.textContent = tr("lab.cal.sub", { name: v.name, year: state.anio, anom: anomMode(), a: meta.baseline[0], b: meta.baseline[1], unit: v.unit });

    const option = baseOption(t);
    option.calendar = { range: String(state.anio), top: 30, left: 40, right: 20, cellSize: ["auto", 22], orient: "horizontal",
      itemStyle: { color: t.surface2, borderColor: t.surface, borderWidth: 2 }, splitLine: { show: false },
      dayLabel: { firstDay: 1, nameMap: tr("lab.cal.dayNames"), color: t.text2, fontSize: 10 },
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
    const cols = [tr("lab.col.date"), tr("lab.cal.col", { name: v.name, unit: v.unit, anom: anomMode() })];
    box.append(chartFooter({ onTable: () => tableView(cols, data.map((d) => [d[0], String(d[1])])),
      onCSV: () => downloadCSV(csvName("calendario", v.id, state.anio), cols, data) }));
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
  const heatCard = card(tr("lab.day.heat"), tr("lab.day.heatSub"), heatEl);
  const lineCard = card(tr("lab.day.typical"), tr("lab.day.typicalSub"), legend, lineEl);
  root.append(controls, el("div", { class: "grid grid-2" }, heatCard, lineCard));
  const monthsCtl = el("div", { class: "seg", role: "group", "aria-label": tr("lab.day.months") });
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
  controls.append(
    control(tr("lab.day.var"), select(vars.map((v) => ({ value: v.id, label: `${v.name} (${v.unit})` })), state.h, (v) => { state.h = v; draw(); })),
    el("div", { class: "control" }, el("span", { class: "label" }, tr("lab.day.monthsMax")), monthsCtl));

  function draw() {
    state.meses = [...chosen].sort((a, b) => a - b).join(",");
    save();
    const v = vars.find((x) => x.id === state.h);
    const grid = cycles[state.h];
    const t = tokens();
    const hours = Array.from({ length: 24 }, (_, h) => tr("lab.day.hour", { h: String(h).padStart(2, "0") }));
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
    lo.grid = { ...lo.grid, top: 30 }; // room for the unit above the axis
    lo.series = months.map((m, k) => lineSeries(MONTHS_LONG[m - 1], grid[m - 1], t.series[k], { showSymbol: false }));
    lo.tooltip.formatter = axisTooltip({ res: "day", rows: (list) => list.map((p) => ({ color: t.series[p.seriesIndex], value: `${fmtNum(p.value, v.decimals)} ${v.unit}`, label: p.seriesName })) });
    (window.echarts.getInstanceByDom(lineEl) || createChart(lineEl)).setOption(lo, true);

    lineCard.querySelector(".card-foot")?.remove();
    lineCard.querySelector(".table-view")?.remove();
    const cols = [tr("lab.day.colHour"), ...MONTHS_LONG];
    const rows = () => hours.map((hh, h) => [hh, ...grid.map((row) => String(row[h]))]);
    lineCard.append(chartFooter({ note: tr("lab.day.note"), onTable: () => tableView(cols, rows()),
      onCSV: () => downloadCSV(csvName("ciclo", v.id), cols, rows()) }));
  }
  draw();
}

// ================================================================== 8. wind rose
async function windRose(root, meta, state, save) {
  const rose = await loadJSON("windrose.json");
  state.per = state.per || "todo";
  const periods = [
    { value: "todo", label: tr("period.allYear"), months: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] },
    ...SEASONS.map((s) => ({ value: s.id, label: s.label, months: s.months })),
    ...MONTHS_LONG.map((m, k) => ({ value: `m${k + 1}`, label: m[0].toUpperCase() + m.slice(1), months: [k + 1] })),
  ];
  const controls = el("div", { class: "controls" });
  const chartEl = el("div", { class: "chart h-rose" });
  const legend = el("div", { class: "legend" });
  const sub = el("p", { class: "card-sub" });
  const box = el("section", { class: "card" }, el("h3", {}, toolName("viento")), sub, legend, chartEl);
  root.append(controls, box);
  controls.append(control(tr("ctl.period"), select(periods, state.per, (v) => { state.per = v; draw(); })));

  function draw() {
    save();
    const p = periods.find((x) => x.value === state.per) || periods[0];
    const t = tokens();
    const data = roseData(rose, p.months);
    sub.textContent = tr("lab.wind.sub", { period: p.label });
    legend.replaceChildren(...roseLegend(data, t));
    const chart = window.echarts.getInstanceByDom(chartEl) || createChart(chartEl);
    const radius = Math.min(76, 100 - (45 / (chart.getHeight() / 2)) * 100); // the letters around it need 45 px, however low the chart is
    chart.setOption(roseOption(data, t, { radius: `${radius.toFixed(1)}%` }), true);
    box.querySelector(".card-foot")?.remove();
    box.querySelector(".table-view")?.remove();
    const cols = [tr("rose.direction"), ...Array.from({ length: data.nb }, (_, b) => data.binLabel(b)), tr("rose.total")];
    box.append(chartFooter({ note: tr("rose.percentHours"), onTable: () => tableView(cols, roseRows(data)),
      onCSV: () => downloadCSV(csvName("viento", state.per), cols, roseRows(data)) }));
  }
  draw();
}
