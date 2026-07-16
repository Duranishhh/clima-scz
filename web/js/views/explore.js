// Explorar: any variables over time, at any resolution, as values or anomalies.
// Variables with the same unit share a panel; different units get their own
// panel (never a second y-axis). Panels share zoom and crosshair.

import {
  axisTooltip, bandSeries, baseOption, chartFooter, createChart, downloadCSV, lineSeries,
  refLine, tableView, timeAxis, tokens, valueAxis,
} from "../charts.js";
import { DIRS, fmtDate, fmtNum, fmtSigned, getTimeIndex, indexOfDate, isoDate, loadVars } from "../data.js";
import { anomalies, dailyClimatology, mean, monthlyClimatology, resample } from "../stats.js";
import { checkbox, clear, control, el, readQuery, segmented, writeQuery } from "../ui.js";

const MAX_VARS = 8;
const RES = [
  { value: "day", label: "Diaria", q: "dia" },
  { value: "week", label: "Semanal", q: "semana" },
  { value: "month", label: "Mensual", q: "mes" },
  { value: "year", label: "Anual", q: "anio" },
];
const RANGES = [
  { value: "90d", label: "90 días", days: 90 },
  { value: "1y", label: "1 año", days: 365 },
  { value: "5y", label: "5 años", days: 365 * 5 + 1 },
  { value: "10y", label: "10 años", days: 365 * 10 + 2 },
  { value: "all", label: "Todo" },
  { value: "custom", label: "Elegir…" },
];

export async function render(root, meta) {
  const q = readQuery();
  const valid = (id) => id in meta.byId;
  const initialVars = (q.v ? q.v.split(",") : ["t_max", "t_min", "p_sum"]).filter(valid).slice(0, MAX_VARS);
  const state = {
    vars: initialVars.length ? initialVars : ["t_max"],
    slots: new Map(),
    res: RES.find((r) => r.q === q.r)?.value || "month",
    range: RANGES.find((r) => r.value === q.p)?.value || "all",
    from: q.d?.split("..")[0] || meta.start,
    to: q.d?.split("..")[1] || meta.end,
    mode: q.m === "anomalias" ? "anom" : "values",
    band: q.b !== "0",
  };
  state.vars.forEach((id, k) => state.slots.set(id, k));

  // ---------------------------------------------------------------- layout
  root.append(el("div", { class: "page-head" },
    el("h1", {}, "Explorar"),
    el("p", {}, `Elige variables y mira cómo cambiaron día a día desde ${meta.start.slice(0, 4)}. `
      + "Las variables con la misma unidad comparten gráfico; el zoom y el cursor se mueven juntos en todos.")));

  const picker = buildPicker(meta, state, () => update());
  const chips = el("div", { class: "chips", "aria-live": "polite" });
  const controls = el("div", { class: "controls" });
  const panels = el("div", { class: "grid", style: "gap:16px" });
  const main = el("div", {}, controls, chips, panels);
  root.append(el("div", { class: "explore" }, picker.node, main));

  // ---------------------------------------------------------------- controls
  const customBox = el("div", { class: "control", style: state.range === "custom" ? "" : "display:none" });
  const fromIn = el("input", { type: "date", min: meta.start, max: meta.end, value: state.from, "aria-label": "Desde" });
  const toIn = el("input", { type: "date", min: meta.start, max: meta.end, value: state.to, "aria-label": "Hasta" });
  customBox.append(el("span", { class: "label" }, "Desde – hasta"), el("div", { style: "display:flex;gap:6px" }, fromIn, toIn));
  [fromIn, toIn].forEach((inp) => inp.addEventListener("change", () => {
    state.from = fromIn.value || meta.start; state.to = toIn.value || meta.end; update();
  }));

  controls.append(
    segmented("Período", RANGES.map(({ value, label }) => ({ value, label })), state.range, (v) => {
      state.range = v; customBox.style.display = v === "custom" ? "" : "none"; update();
    }),
    customBox,
    segmented("Resolución", RES, state.res, (v) => { state.res = v; update(); }),
    segmented("Mostrar", [{ value: "values", label: "Valores" }, { value: "anom", label: "Anomalía" }], state.mode,
      (v) => { state.mode = v; update(); }),
    el("div", { class: "control" }, el("span", { class: "label" }, "Referencia"),
      checkbox(`Rango normal ${meta.baseline[0]}–${meta.baseline[1]}`, state.band, (c) => { state.band = c; update(); })),
  );

  // ---------------------------------------------------------------- update
  let token = 0;
  async function update() {
    const my = ++token;
    syncQuery(state, meta);
    renderChips(chips, state, meta, () => { picker.refresh(); update(); });
    panels.querySelectorAll(".chart").forEach((c) => c.classList.add("is-loading"));
    const values = await loadVars(state.vars);
    if (my !== token) return;
    const byId = Object.fromEntries(state.vars.map((id, k) => [id, values[k]]));
    drawPanels(panels, state, meta, byId);
  }
  await update();
}

// ------------------------------------------------------------------ state <-> URL
function syncQuery(state, meta) {
  writeQuery({
    v: state.vars.join(","),
    r: RES.find((r) => r.value === state.res).q,
    p: state.range,
    d: state.range === "custom" ? `${state.from}..${state.to}` : undefined,
    m: state.mode === "anom" ? "anomalias" : undefined,
    b: state.band ? undefined : "0",
  });
}

function indexRange(state, meta) {
  const ti = getTimeIndex();
  if (state.range === "all") return [0, ti.n - 1];
  if (state.range === "custom") {
    const a = indexOfDate(state.from), b = indexOfDate(state.to);
    return a <= b ? [a, b] : [b, a];
  }
  const days = RANGES.find((r) => r.value === state.range).days;
  return [Math.max(0, ti.n - days), ti.n - 1];
}

// ------------------------------------------------------------------ picker
function buildPicker(meta, state, onChange) {
  const node = el("aside", { class: "card picker", "aria-label": "Variables" });
  const head = el("div", { style: "display:flex;justify-content:space-between;align-items:center;gap:8px" },
    el("h3", { style: "margin:0" }, "Variables"),
    el("span", { class: "small muted" }, `${meta.variables.length} disponibles`));
  const toggle = el("button", { class: "btn picker-toggle", type: "button", "aria-expanded": "false" }, "Elegir variables");
  toggle.addEventListener("click", () => {
    const open = node.classList.toggle("open");
    toggle.setAttribute("aria-expanded", String(open));
  });
  const search = el("input", { type: "search", class: "picker-search", placeholder: "Buscar (ej. lluvia, viento)…",
    "aria-label": "Buscar variable", style: "margin-top:10px;width:100%" });
  const list = el("div", { class: "picker-list" });
  const note = el("p", { class: "small muted", style: "margin:8px 0 0", "aria-live": "polite" });
  node.append(head, toggle, search, list, note);

  const boxes = new Map();
  for (const cat of meta.categories) {
    const vars = meta.variables.filter((v) => v.category === cat.id);
    const details = el("details", { open: cat.id === "temperatura" || cat.id === "lluvia" });
    const count = el("span", { class: "count" });
    details.append(el("summary", {}, cat.name, count));
    for (const v of vars) {
      const input = el("input", { type: "checkbox", value: v.id });
      input.addEventListener("change", () => {
        if (input.checked) {
          if (state.vars.length >= MAX_VARS) { input.checked = false; return; }
          state.vars.push(v.id);
          const used = new Set(state.slots.values());
          let slot = 0; while (used.has(slot)) slot++;
          state.slots.set(v.id, slot);
        } else {
          state.vars = state.vars.filter((x) => x !== v.id);
          state.slots.delete(v.id);
        }
        refresh();
        onChange();
      });
      boxes.set(v.id, input);
      const label = el("label", { class: "var-option", title: v.desc, dataset: { search: norm(`${v.name} ${cat.name} ${v.desc}`) } },
        input, el("span", {}, v.name, v.unit ? el("span", { class: "unit" }, v.unit) : null));
      details.append(label);
    }
    details.dataset.cat = cat.id;
    details._count = count;
    list.append(details);
  }

  search.addEventListener("input", () => {
    const qn = norm(search.value);
    list.querySelectorAll("details").forEach((d) => {
      let any = false;
      d.querySelectorAll(".var-option").forEach((o) => {
        const show = !qn || o.dataset.search.includes(qn);
        o.style.display = show ? "" : "none";
        any = any || show;
      });
      d.style.display = any ? "" : "none";
      if (qn && any) d.open = true;
    });
  });

  function refresh() {
    for (const [id, input] of boxes) {
      input.checked = state.vars.includes(id);
      input.disabled = !input.checked && state.vars.length >= MAX_VARS;
    }
    list.querySelectorAll("details").forEach((d) => {
      const n = state.vars.filter((id) => (meta.byId[id].category === d.dataset.cat)).length;
      d._count.textContent = n ? `${n}` : "";
    });
    note.textContent = state.vars.length >= MAX_VARS
      ? `Máximo ${MAX_VARS} variables a la vez. Quita una para agregar otra.` : "";
    toggle.textContent = `Elegir variables (${state.vars.length})`;
  }
  refresh();
  return { node, refresh };
}

function norm(s) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

function renderChips(node, state, meta, onRemove) {
  clear(node);
  const t = tokens();
  for (const id of state.vars) {
    const v = meta.byId[id];
    const key = el("i", { class: "key-line", style: `color:${t.series[state.slots.get(id)]}` });
    const rm = el("button", { type: "button", "aria-label": `Quitar ${v.name}`, title: "Quitar" }, "×");
    rm.addEventListener("click", () => {
      if (state.vars.length === 1) return;
      state.vars = state.vars.filter((x) => x !== id);
      state.slots.delete(id);
      onRemove();
    });
    node.append(el("span", { class: "chip" }, key, v.name, rm));
  }
}

// ------------------------------------------------------------------ panels
function groupByUnit(state, meta) {
  const groups = new Map();
  for (const id of state.vars) {
    const v = meta.byId[id];
    const key = `${v.kind}|${v.unit}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(v);
  }
  return [...groups.values()];
}

const RES_TEXT = {
  week: { mean: "media semanal", sum: "total semanal", circular: "dirección media semanal" },
  month: { mean: "media mensual", sum: "total mensual", circular: "dirección media mensual" },
  year: { mean: "media anual", sum: "total anual", circular: "dirección media anual" },
};

function drawPanels(container, state, meta, byId) {
  const echarts = window.echarts;
  container.querySelectorAll(".chart").forEach((c) => echarts.getInstanceByDom(c)?.dispose());
  clear(container);

  const t = tokens();
  const [i0, i1] = indexRange(state, meta);
  const groups = groupByUnit(state, meta);
  const anom = state.mode === "anom";
  const allRows = new Map();   // x -> {id: value}
  const charts = [];

  groups.forEach((vars, gi) => {
    const isLast = gi === groups.length - 1;
    const isDir = vars[0].kind === "direction";
    const single = vars.length === 1;

    // ---- series data
    const prepared = vars.map((v) => {
      const raw = byId[v.id];
      const base = anom && !isDir ? anomalies(raw, meta.baseline) : raw;
      const how = v.resample;
      const s = resample(base, i0, i1, state.res, how);
      s.x.forEach((x, k) => {
        if (!allRows.has(x)) allRows.set(x, {});
        allRows.get(x)[v.id] = s.y[k];
      });
      return { v, s, raw, how };
    });

    const card = el("section", { class: "card" });
    const title = single ? prepared[0].v.name : `${meta.catById[vars[0].category].name}`;
    const unit = anom && !isDir ? `Anomalía (${vars[0].unit})` : vars[0].unit;
    const resNote = state.res === "day" ? "valores diarios"
      : [...new Set(prepared.map((p) => RES_TEXT[state.res][p.how]))].join(" · ");
    card.append(el("h3", {}, title), el("p", { class: "card-sub" }, [unit, resNote].filter(Boolean).join(" · ")));

    if (!single) {
      const legend = el("div", { class: "legend" });
      for (const { v } of prepared) {
        legend.append(el("span", { class: "legend-item" },
          el("i", { class: "key-line", style: `color:${t.series[state.slots.get(v.id)]}` }), v.name));
      }
      card.append(legend);
    }

    const chartEl = el("div", { class: `chart ${isLast ? "chart-md" : "chart-sm"}`, style: isLast ? "height:300px" : "height:230px" });
    card.append(chartEl);
    container.append(card);

    // ---- option
    const option = baseOption(t);
    option.grid = { left: 8, right: 18, top: 14, bottom: isLast ? 56 : 8, containLabel: true };
    option.xAxis = timeAxis(t, { min: getTimeIndex().ms[i0], max: getTimeIndex().ms[i1] });
    option.yAxis = isDir
      ? valueAxis(t, { min: 0, max: 360, interval: 90, scale: false,
        axisLabel: { color: t.text2, fontSize: 11, formatter: (d) => ({ 0: "N", 90: "E", 180: "S", 270: "O", 360: "N" }[d]) } })
      : valueAxis(t, { axisLabel: { color: t.text2, fontSize: 11, formatter: (x) => fmtNum(x, Math.max(0, axisDecimals(vars[0]))) } });
    option.dataZoom = [{ type: "inside", filterMode: "none", zoomOnMouseWheel: "ctrl", moveOnMouseWheel: false }];
    if (isLast) {
      option.dataZoom.push({ type: "slider", height: 22, bottom: 8, filterMode: "none", borderColor: t.grid,
        backgroundColor: t.surface2, fillerColor: "rgba(127,127,127,.12)", dataBackground: { lineStyle: { color: t.axis }, areaStyle: { color: t.surface3 } },
        textStyle: { color: t.text2, fontSize: 11 }, labelFormatter: (ms) => fmtDate(ms, "month"),
        handleStyle: { color: t.surface, borderColor: t.axis }, moveHandleStyle: { color: t.axis } });
    }
    option.series = [];

    // band (single variable, values mode, day/month)
    if (single && !anom && !isDir && state.band && (state.res === "day" || state.res === "month")) {
      const { v, s, raw, how } = prepared[0];
      let lo, hi;
      if (state.res === "day") {
        const clim = dailyClimatology(raw, meta.baseline);
        lo = s.x.map((x) => clim.p10[doyOf(x)]);
        hi = s.x.map((x) => clim.p90[doyOf(x)]);
      } else {
        const mc = monthlyClimatology(raw, how, meta.baseline);
        lo = s.x.map((x) => mc[new Date(x).getUTCMonth() + 1].p10);
        hi = s.x.map((x) => mc[new Date(x).getUTCMonth() + 1].p90);
      }
      option.series.push(...bandSeries(s.x, lo, hi, t.surface3));
      card.querySelector(".card-sub").after(el("div", { class: "legend" },
        el("span", { class: "legend-item" }, el("i", { class: "key-line", style: `color:${t.series[state.slots.get(v.id)]}` }), v.name),
        el("span", { class: "legend-item" }, el("i", { class: "key-band" }),
          `Rango normal: 8 de cada 10 ${state.res === "day" ? "días" : "meses"} de ${meta.baseline[0]}–${meta.baseline[1]} caen aquí`)));
    }

    const barsForAnomaly = anom && single && !isDir && (state.res === "month" || state.res === "year");
    for (const { v, s } of prepared) {
      const color = t.series[state.slots.get(v.id)];
      const data = s.x.map((x, k) => [x, Number.isNaN(s.y[k]) ? null : s.y[k]]);
      if (isDir) {
        option.series.push({ name: v.name, type: "scatter", data, symbolSize: state.res === "day" ? 4 : 7,
          itemStyle: { color, opacity: state.res === "day" ? 0.55 : 0.9 }, large: true, emphasis: { disabled: true } });
      } else if (barsForAnomaly) {
        option.series.push({ name: v.name, type: "bar", data: data.map(([x, y]) => ({
          value: [x, y], itemStyle: { color: y >= 0 ? t.div[5] : t.div[1], borderRadius: y >= 0 ? [3, 3, 0, 0] : [0, 0, 3, 3] } })),
          barMaxWidth: 24, barCategoryGap: "20%", emphasis: { disabled: true } });
      } else {
        option.series.push(lineSeries(v.name, data, color, {
          step: false,
          lineStyle: { width: state.res === "day" && s.x.length > 800 ? 1.25 : 2, color },
        }));
      }
    }

    // reference lines: zero for anomalies, normal for annual values
    const firstData = option.series.find((sr) => !String(sr.name).startsWith("Rango"));
    if (anom && !isDir && firstData) firstData.markLine = refLine(0, `Normal ${meta.baseline[0]}–${meta.baseline[1]}`, t);
    if (!anom && single && !isDir && state.res === "year" && firstData) {
      const annual = resample(prepared[0].raw, 0, getTimeIndex().n - 1, "year", prepared[0].how);
      const inBase = annual.y.filter((_, k) => {
        const y = new Date(annual.x[k]).getUTCFullYear();
        return y >= meta.baseline[0] && y <= meta.baseline[1];
      });
      const normal = mean(inBase);
      firstData.markLine = refLine(normal, `Normal ${meta.baseline[0]}–${meta.baseline[1]}: ${fmtNum(normal, prepared[0].v.decimals)}`, t);
    }

    option.tooltip.formatter = axisTooltip({
      res: state.res,
      rows: (list) => list.filter((p) => !String(p.seriesName).startsWith("Rango")).map((p) => {
        const v = vars.find((x) => x.name === p.seriesName);
        const y = Array.isArray(p.value) ? p.value[1] : p.value?.value?.[1];
        const val = y === null || y === undefined ? "–"
          : isDir ? `${DIRS[Math.round(y / 22.5) % 16]} (${fmtNum(y, 0)}°)`
            : anom ? `${fmtSigned(y, v.decimals)} ${v.unit}` : `${fmtNum(y, v.decimals)} ${v.unit}`;
        return { color: t.series[state.slots.get(v.id)], value: val, label: v.name };
      }),
    });
    if (isDir) option.tooltip.trigger = "axis";

    const chart = createChart(chartEl);
    chart.setOption(option);
    chart.group = "explore";
    charts.push(chart);
  });
  window.echarts.connect("explore");

  // ---- one table / CSV for everything shown
  const xs = [...allRows.keys()].sort((a, b) => a - b);
  const cols = ["Fecha", ...state.vars.map((id) => {
    const v = meta.byId[id];
    return `${v.name}${anom && v.kind !== "direction" ? " (anomalía)" : ""}${v.unit ? ` [${v.unit}]` : ""}`;
  })];
  const rows = () => xs.map((x) => [isoDate(x), ...state.vars.map((id) => {
    const y = allRows.get(x)[id];
    return y === undefined || Number.isNaN(y) ? "" : +y.toFixed(meta.byId[id].decimals + (state.res === "day" ? 0 : 1));
  })]);
  const foot = chartFooter({
    note: anom ? `anomalía respecto de ${meta.baseline[0]}–${meta.baseline[1]}` : "",
    onTable: () => tableView(cols, rows().map((r) => [fmtDate(Date.parse(r[0] + "T00:00:00Z"), state.res), ...r.slice(1).map(String)])),
    onCSV: () => downloadCSV(`clima-scz_${state.vars.join("-")}_${state.res}.csv`, cols, rows()),
  });
  container.append(el("div", { class: "card", style: "padding:10px 16px" }, foot));
}

function doyOf(ms) {
  const d = new Date(ms);
  const cum = [0, 31, 60, 91, 121, 152, 182, 213, 244, 274, 305, 335];
  return cum[d.getUTCMonth()] + d.getUTCDate();
}

function axisDecimals(v) {
  return v.decimals >= 2 ? v.decimals - 1 : 0;
}
