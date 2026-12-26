// Explorar: one large chart for any combination of variables.
//
// Every selected variable goes on the same chart, with one y-axis per unit
// (alternating left and right). Each variable can be drawn as a line, area,
// bars, points or steps, in any of the palette colours. The full state
// (variables, styles, period, resolution, mode) lives in the URL.

import {
  alpha, bandSeries, baseOption, chartFooter, createChart, downloadCSV, fade, tableView, timeAxis, tokens, valueAxis,
} from "../charts.js";
import { DIRS, fmtDate, fmtNum, fmtSigned, getTimeIndex, indexOfDate, isoDate, listJoin, loadVars } from "../data.js";
import { anomalies, dailyClimatology, monthlyClimatology, resample } from "../stats.js";
import { checkbox, clear, datePicker, el, readQuery, segmented, writeQuery } from "../ui.js";
import { icon } from "../icons.js";
import { defaultColor, defaultType } from "../variables.js";
import { t as tr } from "../i18n.js";

const MAX_VARS = 8;
const RES = [
  { value: "day", q: "dia" }, { value: "week", q: "semana" }, { value: "month", q: "mes" }, { value: "year", q: "anio" },
].map((r) => ({ ...r, get label() { return tr(`ex.res.${r.value}`); } }));
const RANGES = [
  { value: "90d", days: 90, get label() { return tr("ctl.days", { n: 90 }); } },
  ...[[1, 365], [5, 365 * 5 + 1], [10, 365 * 10 + 2]].map(([n, days]) => ({ value: `${n}y`, days, get label() { return tr("ex.range.years", { n }); } })),
  { value: "all", get label() { return tr("ex.range.all"); } },
  { value: "custom", get label() { return tr("ex.range.custom"); } },
];
const TYPES = ["l", "a", "b", "p", "s"].map((value) => ({ value, get label() { return tr(`ex.type.${value}`); } }));
// What a first visit shows: three variables everyone knows, in readable detail.
const DEFAULTS = { vars: "t_mean,p_sum,ws_mean", res: "week", range: "10y" };
// What the thermometer and the gauge of Viru Viru measured, for the variables of ERA5 that have a counterpart.
const MEASURED = { t_max: "vv_t_max", t_min: "vv_t_min", t_mean: "vv_t_mean", rh_mean: "vv_rh_mean", p_sum: "vv_p_sum" };
// Internal name of the normal-range band series (never shown: the legend is HTML).
const BAND = "normal-band";
const AXIS_GAP = { wide: 58, narrow: 32 }; // room for each y axis; on a phone the plot matters more

export async function render(root, meta) {
  const q = readQuery();
  const state = {
    vars: parseVars(q.v, meta),
    res: RES.find((r) => r.q === q.r)?.value || DEFAULTS.res,
    range: RANGES.find((r) => r.value === q.p)?.value || DEFAULTS.range,
    from: q.d?.split("..")[0] || meta.start,
    to: q.d?.split("..")[1] || meta.end,
    mode: q.m === "anomalias" ? "anom" : "values",
    band: q.b !== "0",
    editing: null,
  };
  if (!state.vars.length) state.vars = parseVars(DEFAULTS.vars, meta);

  root.append(el("div", { class: "page-head page-head-row" },
    el("h1", {}, tr("ex.title")),
    el("p", {}, tr("ex.lead", { from: meta.start.slice(0, 4), max: MAX_VARS }))));

  // ---------------------------------------------------------------- toolbar
  const chips = el("div", { class: "chips explore-chips", "aria-live": "polite" });
  const addBtn = el("button", { type: "button", class: "btn add-var", "aria-expanded": "false" }, tr("ex.addVar"));
  const compareBtn = el("button", { type: "button", class: "btn compare-var", title: tr("ex.compareTitle") }, el("i", { class: "key-dot" }), el("span"));
  const picker = buildPicker(meta, state, () => { refreshChips(); update(); });
  const editor = el("div", { class: "popover var-editor", role: "dialog", hidden: true });
  addBtn.addEventListener("click", () => {
    const open = picker.node.hidden;
    picker.node.hidden = !open;
    addBtn.setAttribute("aria-expanded", String(open));
    if (open) { closeEditor(); picker.focus(); }
  });
  /** One click puts what was measured on top of the model, or takes it off. */
  const counterparts = () => state.vars.map((sv) => MEASURED[sv.id]).filter(Boolean);
  const compared = () => counterparts().every((id) => state.vars.some((sv) => sv.id === id));
  compareBtn.addEventListener("click", () => {
    const ids = counterparts();
    if (compared()) state.vars = state.vars.filter((sv) => !ids.includes(sv.id));
    else {
      for (const id of ids.filter((x) => !state.vars.some((sv) => sv.id === x))) {
        if (state.vars.length >= MAX_VARS) break;
        const v = meta.byId[id];
        // amounts as points, so that they are not mistaken for the model's bars
        state.vars.push({ id, type: v.resample === "sum" ? "p" : defaultType(v), color: defaultColor(v, new Set(state.vars.map((sv) => sv.color))) });
      }
    }
    if (state.editing && !state.vars.some((sv) => sv.id === state.editing)) closeEditor();
    picker.refresh(); refreshChips(); update();
  });
  picker.onClose = () => { picker.node.hidden = true; addBtn.setAttribute("aria-expanded", "false"); addBtn.focus(); };

  const customBox = el("div", { class: "date-range", style: state.range === "custom" ? "" : "display:none" },
    el("span", { class: "date-range-label" }, tr("ex.from")), datePicker(tr("ex.from"), state.from, meta.start, meta.end, (d) => { state.from = d; update(); }),
    el("span", { class: "date-range-label" }, tr("ex.to")), datePicker(tr("ex.to"), state.to, meta.start, meta.end, (d) => { state.to = d; update(); }));
  const bandCtl = el("div", { class: "control" }, el("span", { class: "label" }, tr("ex.reference")),
    checkbox(tr("ex.bandToggle", { a: meta.baseline[0], b: meta.baseline[1] }), state.band, (c) => { state.band = c; update(); }));

  const controls = el("div", { class: "controls", style: "margin:10px 0 0" },
    segmented(tr("ctl.period"), RANGES.map(({ value, label }) => ({ value, label })), state.range, (v) => {
      state.range = v; customBox.style.display = v === "custom" ? "" : "none"; update();
    }),
    customBox,
    segmented(tr("ex.resolution"), RES, state.res, (v) => { state.res = v; update(); }),
    segmented(tr("ex.show"), [{ value: "values", label: tr("ex.mode.values") }, { value: "anom", label: tr("ex.mode.anom") }], state.mode,
      (v) => { state.mode = v; update(); }),
    bandCtl);

  const toolbar = el("section", { class: "card explore-toolbar" },
    el("div", { class: "explore-vars" }, el("span", { class: "label" }, tr("ex.vars")), chips, addBtn, compareBtn), picker.node, editor, controls);
  root.append(toolbar);
  // Both panels float over the chart: a click outside or Escape closes them.
  const outside = (e) => {
    if (!toolbar.isConnected) { document.removeEventListener("pointerdown", outside); return; }
    if (!editor.hidden && !editor.contains(e.target) && !e.target.closest(".chip")) closeEditor();
    if (!picker.node.hidden && !picker.node.contains(e.target) && !addBtn.contains(e.target)) {
      picker.node.hidden = true; addBtn.setAttribute("aria-expanded", "false");
    }
  };
  document.addEventListener("pointerdown", outside);
  editor.addEventListener("keydown", (e) => { if (e.key === "Escape") closeEditor(true); });

  // ---------------------------------------------------------------- chart
  const legend = el("div", { class: "legend" });
  const help = el("p", { class: "card-sub" });
  const chartEl = el("div", { class: "chart chart-explore" });
  const footSlot = el("div");
  const resetBtn = el("button", { type: "button", class: "btn btn-ghost", hidden: true }, tr("ex.showAll"));
  root.append(el("section", { class: "card", style: "margin-top:16px" },
    el("div", { class: "chart-head" }, help, resetBtn), legend, chartEl, footSlot));
  const chart = createChart(chartEl);
  enableDragZoom(chart, resetBtn);

  // ---------------------------------------------------------------- chips & editor
  function refreshChips() {
    clear(chips);
    const t = tokens();
    for (const sv of state.vars) {
      const v = meta.byId[sv.id];
      const gear = el("button", { type: "button", class: "chip-btn", "aria-label": tr("ex.customiseVar", { name: v.name }),
        title: tr("ex.customise"), "aria-expanded": String(state.editing === sv.id), dataset: { gear: sv.id } }, icon("settings-2", { size: 15 }));
      gear.addEventListener("click", () => { if (state.editing === sv.id) closeEditor(true); else openEditor(sv.id); });
      const rm = el("button", { type: "button", class: "chip-btn", "aria-label": tr("ex.removeVar", { name: v.name }),
        title: tr("ex.remove") }, icon("x", { size: 15 }));
      rm.addEventListener("click", () => {
        if (state.vars.length === 1) return;
        state.vars = state.vars.filter((x) => x.id !== sv.id);
        if (state.editing === sv.id) closeEditor();
        picker.refresh(); refreshChips(); update();
      });
      chips.append(el("span", { class: `chip${state.editing === sv.id ? " is-editing" : ""}` },
        swatchKey(sv.type, t.series[sv.color]), v.name, v.unit ? el("span", { class: "unit" }, v.unit) : null, gear, rm));
    }
    compareBtn.hidden = !counterparts().length;
    compareBtn.disabled = !compared() && state.vars.length >= MAX_VARS; // no room for one more
    compareBtn.setAttribute("aria-pressed", String(compared()));
    compareBtn.lastChild.textContent = tr(compared() ? "ex.compareOff" : "ex.compare");
  }

  function closeEditor(backToChip = false) {
    const id = state.editing;
    state.editing = null;
    editor.hidden = true;
    refreshChips();
    if (backToChip && id) chips.querySelector(`[data-gear="${id}"]`)?.focus();
  }

  /** The settings of one variable, in a small panel that floats under its chip. */
  function openEditor(id) {
    state.editing = id;
    picker.node.hidden = true;
    addBtn.setAttribute("aria-expanded", "false");
    refreshChips();
    const sv = state.vars.find((x) => x.id === id), v = meta.byId[id], t = tokens();
    const swatches = el("div", { class: "swatches", role: "radiogroup", "aria-label": tr("ex.colour") });
    t.series.forEach((c, k) => {
      const b = el("button", { type: "button", class: "swatch", role: "radio", "aria-checked": String(sv.color === k),
        "aria-label": tr("ex.colourN", { n: k + 1 }), style: `background:${c}` });
      b.addEventListener("click", () => {
        sv.color = k;
        swatches.querySelectorAll(".swatch").forEach((x, n) => x.setAttribute("aria-checked", String(n === k)));
        refreshChips(); update();
      });
      swatches.append(b);
    });
    const done = el("button", { type: "button", class: "btn btn-primary" }, icon("check", { size: 16 }), tr("ex.done"));
    done.addEventListener("click", () => closeEditor(true));
    editor.setAttribute("aria-label", tr("ex.customiseVar", { name: v.name }));
    editor.replaceChildren(el("strong", {}, v.name),
      segmented(tr("ex.chartType"), TYPES.filter((ty) => v.kind !== "direction" || ty.value === "p" || ty.value === "l"), sv.type,
        (val) => { sv.type = val; refreshChips(); update(); }),
      el("div", { class: "control" }, el("span", { class: "label" }, tr("ex.colour")), swatches), done);
    editor.hidden = false;
    // under the chip, kept inside the toolbar's width
    const chip = chips.querySelector(`[data-gear="${id}"]`).closest(".chip").getBoundingClientRect();
    const box = toolbar.getBoundingClientRect();
    const left = Math.max(8, Math.min(chip.left - box.left, box.width - editor.offsetWidth - 8));
    editor.style.left = `${left}px`;
    editor.style.top = `${chip.bottom - box.top + 10}px`;
    editor.style.setProperty("--arrow", `${Math.max(14, Math.min(chip.left - box.left - left + 22, editor.offsetWidth - 24))}px`);
    done.focus({ preventScroll: true });
  }

  // ---------------------------------------------------------------- update
  let token = 0;
  async function update() {
    const my = ++token;
    syncQuery(state);
    const numeric = state.vars.filter((sv) => meta.byId[sv.id].kind === "numeric");
    bandCtl.style.display = numeric.length === 1 && state.vars.length === 1 && state.mode === "values" ? "" : "none";
    chartEl.classList.add("is-loading");
    const values = await loadVars(state.vars.map((sv) => sv.id));
    if (my !== token) return;
    const byId = Object.fromEntries(state.vars.map((sv, k) => [sv.id, values[k]]));
    chartEl.dataset.exportTitle = listJoin(state.vars.map((sv) => meta.byId[sv.id].name));
    draw(chart, legend, help, footSlot, state, meta, byId);
    chartEl.classList.remove("is-loading");
  }

  refreshChips();
  await update();
}

// ------------------------------------------------------------------ URL
function parseVars(text, meta) {
  if (!text) return [];
  const out = [];
  const used = new Set();
  for (const part of text.split(",")) {
    const [id, type, color] = part.split(".");
    const v = meta.byId[id];
    if (!v || out.some((x) => x.id === id) || out.length >= MAX_VARS) continue;
    const c = Number.isInteger(+color) && +color >= 0 && +color < 8 && !used.has(+color) ? +color : defaultColor(v, used);
    used.add(c);
    out.push({ id, type: TYPES.some((t) => t.value === type) ? type : defaultType(v), color: c });
  }
  return out;
}

function syncQuery(state) {
  writeQuery({
    v: state.vars.map((sv) => `${sv.id}.${sv.type}.${sv.color}`).join(","),
    r: RES.find((r) => r.value === state.res).q,
    p: state.range,
    d: state.range === "custom" ? `${state.from}..${state.to}` : undefined,
    m: state.mode === "anom" ? "anomalias" : undefined,
    b: state.band ? undefined : "0",
  });
}

function indexRange(state) {
  const ti = getTimeIndex();
  if (state.range === "all") return [0, ti.n - 1];
  if (state.range === "custom") {
    const a = indexOfDate(state.from), b = indexOfDate(state.to);
    return a <= b ? [a, b] : [b, a];
  }
  return [Math.max(0, ti.n - RANGES.find((r) => r.value === state.range).days), ti.n - 1];
}

// ------------------------------------------------------------------ picker
function buildPicker(meta, state, onChange) {
  const search = el("input", { type: "search", placeholder: tr("ex.searchHint"), "aria-label": tr("ex.search") });
  const note = el("span", { class: "small muted", "aria-live": "polite" });
  const done = el("button", { type: "button", class: "btn btn-primary" }, icon("check", { size: 16 }), tr("ex.done"));
  const cols = el("div", { class: "picker-cols" });
  const node = el("div", { class: "popover picker-panel", hidden: true },
    el("div", { class: "picker-top" }, search, note, done), cols);
  const api = { node, onClose: null, focus: () => search.focus(), refresh };
  done.addEventListener("click", () => api.onClose?.());
  node.addEventListener("keydown", (e) => { if (e.key === "Escape") api.onClose?.(); });

  const boxes = new Map();
  for (const cat of meta.categories) {
    const group = el("fieldset", { class: "picker-group" }, el("legend", {}, cat.name));
    for (const v of meta.all.filter((x) => x.category === cat.id)) {
      const input = el("input", { type: "checkbox", value: v.id });
      input.addEventListener("change", () => {
        if (input.checked) {
          if (state.vars.length >= MAX_VARS) { input.checked = false; return; }
          const used = new Set(state.vars.map((x) => x.color));
          state.vars.push({ id: v.id, type: defaultType(v), color: defaultColor(v, used) });
        } else {
          if (state.vars.length === 1) { input.checked = true; return; }
          state.vars = state.vars.filter((x) => x.id !== v.id);
        }
        refresh();
        onChange();
      });
      boxes.set(v.id, input);
      group.append(el("label", { class: "var-option", title: v.desc, dataset: { search: norm(`${v.name} ${cat.name} ${v.desc}`) } },
        input, el("span", {}, v.name, v.unit ? el("span", { class: "unit" }, v.unit) : null)));
    }
    cols.append(group);
  }
  search.addEventListener("input", () => {
    const qn = norm(search.value);
    cols.querySelectorAll(".picker-group").forEach((g) => {
      let any = false;
      g.querySelectorAll(".var-option").forEach((o) => {
        const show = !qn || o.dataset.search.includes(qn);
        o.style.display = show ? "" : "none";
        any ||= show;
      });
      g.style.display = any ? "" : "none";
    });
  });
  function refresh() {
    for (const [id, input] of boxes) {
      input.checked = state.vars.some((x) => x.id === id);
      input.disabled = !input.checked && state.vars.length >= MAX_VARS;
    }
    note.textContent = tr("ex.chosen", { n: state.vars.length, max: MAX_VARS });
  }
  refresh();
  return api;
}

function norm(s) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

function swatchKey(type, color) {
  if (type === "b") return el("i", { class: "key-rect", style: `background:${color}` });
  if (type === "p") return el("i", { class: "key-dot", style: `background:${color}` });
  if (type === "a") return el("i", { class: "key-area", style: `color:${color}` });
  return el("i", { class: "key-line", style: `color:${color}` });
}

// ------------------------------------------------------------------ chart
/** What each point is at this resolution: "valores diarios", "total mensual"... */
function resText(res, how) {
  return tr(res === "day" ? "ex.agg.day" : `ex.agg.${res}.${how}`);
}

function draw(chart, legend, help, footSlot, state, meta, byId) {
  const t = tokens();
  const ti = getTimeIndex();
  const [i0, i1] = indexRange(state);
  const anom = state.mode === "anom";

  // one axis per unit, in order of first appearance; alternate left / right
  const axes = [];
  const axisOf = new Map();
  for (const sv of state.vars) {
    const v = meta.byId[sv.id];
    const key = `${v.kind}|${v.unit}`;
    if (!axisOf.has(key)) {
      axisOf.set(key, axes.length);
      axes.push({ key, v, side: axes.length % 2 === 0 ? "left" : "right" });
    }
  }
  const left = axes.filter((a) => a.side === "left").length;
  const right = axes.filter((a) => a.side === "right").length;
  let li = 0, ri = 0;
  const narrow = chart.getWidth() < 560;
  const gap = narrow ? AXIS_GAP.narrow : AXIS_GAP.wide, margin = narrow ? 2 : 16, tick = narrow ? 10 : 11;
  const yAxis = axes.map((a) => {
    const offset = (a.side === "left" ? li++ : ri++) * gap;
    const isDir = a.v.kind === "direction";
    const unit = isDir ? tr("ex.axis.direction") : anom ? `Δ ${a.v.unit}` : a.v.unit;
    return isDir
      ? valueAxis(t, { position: a.side, offset, min: 0, max: 360, interval: 90, scale: false, name: unit, splitLine: { show: a === axes[0] },
        nameTextStyle: { color: t.text2, fontSize: tick, align: a.side === "left" ? "right" : "left" },
        axisLabel: { color: t.text2, fontSize: tick, formatter: (d) => ({ 0: DIRS[0], 90: DIRS[4], 180: DIRS[8], 270: DIRS[12], 360: DIRS[0] }[d]) } })
      : valueAxis(t, { position: a.side, offset, name: unit, splitLine: { show: a === axes[0], lineStyle: { color: t.grid } }, axisLabel: { fontSize: tick, margin: narrow ? 4 : 8 },
        nameTextStyle: { color: t.text2, fontSize: tick, align: a.side === "left" ? "right" : "left" } });
  });

  const series = [];
  const table = new Map();
  const notes = new Set(), notNormal = [];
  const single = state.vars.length === 1;
  for (const sv of state.vars) {
    const v = meta.byId[sv.id];
    const raw = byId[sv.id];
    const isDir = v.kind === "direction";
    // too few measured years in the baseline to say what is normal: nothing to compare with
    const noNormal = v.has_normal === false;
    if (noNormal && anom) notNormal.push(v.name);
    const base = !anom || isDir ? raw : noNormal ? raw.map(() => NaN) : anomalies(raw, meta.baseline);
    const s = resample(base, i0, i1, state.res, v.resample);
    notes.add(resText(state.res, v.resample));
    s.x.forEach((x, k) => {
      if (!table.has(x)) table.set(x, {});
      table.get(x)[sv.id] = s.y[k];
    });
    const yAxisIndex = axisOf.get(`${v.kind}|${v.unit}`);
    const color = t.series[sv.color];
    const data = s.x.map((x, k) => [x, Number.isNaN(s.y[k]) ? null : s.y[k]]);
    const many = data.length > 1500;

    if (single && !anom && !isDir && !noNormal && state.band && (state.res === "day" || state.res === "month")) {
      let lo, hi;
      if (state.res === "day") {
        const clim = dailyClimatology(raw, meta.baseline);
        lo = s.x.map((x) => clim.p10[doyOf(x)]);
        hi = s.x.map((x) => clim.p90[doyOf(x)]);
      } else {
        const mc = monthlyClimatology(raw, v.resample, meta.baseline);
        lo = s.x.map((x) => mc[new Date(x).getUTCMonth() + 1].p10);
        hi = s.x.map((x) => mc[new Date(x).getUTCMonth() + 1].p90);
      }
      series.push(...bandSeries(s.x, lo, hi, t.surface3, BAND).map((b) => ({ ...b, yAxisIndex })));
    }

    const common = { name: v.name, yAxisIndex, data, emphasis: { disabled: true }, z: 3 };
    if (sv.type === "b") {
      series.push({ ...common, type: "bar", large: many, barMaxWidth: 18, barMinWidth: 1,
        itemStyle: { color, borderRadius: many ? 0 : [3, 3, 0, 0] }, z: 2 });
    } else if (sv.type === "p") {
      series.push({ ...common, type: "scatter", large: many, symbolSize: many ? 3 : 6,
        itemStyle: { color, opacity: many ? 0.6 : 0.9, borderColor: many ? undefined : t.surface, borderWidth: many ? 0 : 1 } });
    } else {
      series.push({ ...common, type: "line", showSymbol: false, sampling: "lttb", connectNulls: false,
        step: sv.type === "s" ? "middle" : false,
        lineStyle: { width: many ? 1.25 : 2, color }, itemStyle: { color },
        areaStyle: sv.type === "a" ? { color: fade(color, 0.32) } : undefined });
    }
  }
  if (anom) {
    // a zero line on each numeric axis
    axes.forEach((a, k) => {
      if (a.v.kind === "direction") return;
      const first = series.find((s) => s.yAxisIndex === k && !String(s.name).startsWith(BAND));
      if (first) first.markLine = { silent: true, symbol: "none", lineStyle: { color: t.text2, type: [6, 4], width: 1.5 },
        label: { show: k === 0, formatter: tr("ex.zeroLine", { a: meta.baseline[0], b: meta.baseline[1] }), color: t.text2, fontSize: 11,
          position: "insideEndTop" }, data: [{ yAxis: 0 }] };
    });
  }

  const option = baseOption(t);
  option.grid = { left: margin + left * gap, right: margin + Math.max(0, right) * gap, top: 36, bottom: 70, containLabel: false };
  option.xAxis = timeAxis(t, { min: ti.ms[i0], max: ti.ms[i1] });
  option.yAxis = yAxis;
  option.series = series;
  option.dataZoom = [
    // No "inside" zoom: ECharts' version swallows every wheel event, so a
    // two-finger scroll over the chart stopped scrolling the page. Drag, Shift
    // + drag and pinch are handled by enableDragZoom instead.
    { type: "slider", left: option.grid.left, right: option.grid.right, height: 28, bottom: 8, filterMode: "none", brushSelect: false,
      borderColor: "transparent", borderRadius: 0, backgroundColor: t.surface2, fillerColor: alpha(t.accent, 0.12),
      dataBackground: { lineStyle: { color: t.axis, width: 1 }, areaStyle: { color: t.surface3, opacity: 1 } },
      selectedDataBackground: { lineStyle: { color: t.accent, width: 1 }, areaStyle: { color: alpha(t.accent, 0.18), opacity: 1 } },
      textStyle: { color: t.text2, fontSize: 11 }, labelFormatter: (ms) => fmtDate(ms, "month"),
      // Full-height bars at both ends; ECharts' default strip above and floating handle looked out of line.
      moveHandleSize: 0, handleIcon: "path://M0,0L5,0L5,28L0,28Z", handleSize: "100%",
      handleStyle: { color: t.accent, borderWidth: 0 }, emphasis: { handleStyle: { color: t.accent, borderWidth: 0 } } },
  ];
  option.tooltip.formatter = (params) => {
    const list = (Array.isArray(params) ? params : [params]).filter((p) => !String(p.seriesName).startsWith(BAND));
    if (!list.length) return "";
    const x = list[0].value[0];
    const node = el("div", { class: "tt" }, el("div", { class: "tt-title" }, fmtDate(x, state.res)));
    for (const sv of state.vars) {
      const v = meta.byId[sv.id];
      const y = table.get(x)?.[sv.id];
      const val = y === undefined || Number.isNaN(y) ? "–"
        : v.kind === "direction" ? `${DIRS[Math.round(y / 22.5) % 16]} (${fmtNum(y, 0)}°)`
          : anom ? `${fmtSigned(y, v.decimals)} ${v.unit}` : `${fmtNum(y, v.decimals)} ${v.unit}`;
      node.append(el("div", { class: "tt-row" }, swatchKey(sv.type, t.series[sv.color]), el("b", {}, val), el("span", {}, v.name)));
    }
    return node;
  };
  chart.setOption(option, true);

  // legend (HTML: names stay text-coloured, the key carries the colour)
  const baseYears = { a: meta.baseline[0], b: meta.baseline[1] };
  legend.replaceChildren(...state.vars.map((sv) => {
    const v = meta.byId[sv.id];
    return el("span", { class: "legend-item" }, swatchKey(sv.type, t.series[sv.color]), `${v.name}${v.unit ? ` (${anom && v.kind !== "direction" ? "Δ " : ""}${v.unit})` : ""}`);
  }), ...(series.some((s) => s.name === BAND)
    ? [el("span", { class: "legend-item" }, el("i", { class: "key-band" }), tr("ex.legend.band", { res: state.res, ...baseYears }))]
    : []));
  const what = `${[...notes].join(" · ")}${anom ? ` · ${tr("ex.help.diff", baseYears)}` : ""}`;
  help.textContent = `${what[0].toUpperCase()}${what.slice(1)}. ${tr("ex.help.axes")} ${tr(COARSE ? "ex.help.touch" : "ex.help.mouse")}`;

  // table and CSV of exactly what is shown
  const xs = [...table.keys()].sort((a, b) => a - b);
  const cols = [tr("ex.col.date"), ...state.vars.map((sv) => {
    const v = meta.byId[sv.id];
    return `${v.name}${anom && v.kind !== "direction" ? ` (${tr("ex.col.anomaly")})` : ""}${v.unit ? ` [${v.unit}]` : ""}`;
  })];
  const rows = () => xs.map((x) => [isoDate(x), ...state.vars.map((sv) => {
    const y = table.get(x)[sv.id];
    return y === undefined || Number.isNaN(y) ? "" : +y.toFixed(meta.byId[sv.id].decimals + (state.res === "day" ? 0 : 1));
  })]);
  footSlot.replaceChildren(chartFooter({
    note: [anom && tr("ex.note.anom", baseYears), notNormal.length && tr("ex.note.noNormal", { names: listJoin(notNormal), ...baseYears }),
      state.vars.some((sv) => meta.byId[sv.id].station) && tr("ex.note.measured")].filter(Boolean).map((x) => x.replace(/\.$/, "")).join(". "),
    onTable: () => tableView(cols, rows().map((r) => [fmtDate(Date.parse(r[0] + "T00:00:00Z"), state.res), ...r.slice(1).map(String)])),
    onCSV: () => downloadCSV(`clima-scz_${state.vars.map((sv) => sv.id).join("-")}_${state.res}.csv`, cols, rows()),
  }));
}

const COARSE = matchMedia("(pointer: coarse)").matches;

/**
 * Pointer gestures on the chart, without capturing the page's scrolling:
 *   drag            select a period and zoom into it (a band follows the pointer)
 *   Shift + drag    pan the zoomed window
 *   pinch / Ctrl + wheel   zoom around the pointer (a touchpad pinch arrives as Ctrl + wheel)
 *   plain wheel     scrolls the page, as anywhere else
 *   double-click    show the whole period again
 * On touch screens only the slider is used, so a finger always scrolls the page.
 */
function enableDragZoom(chart, resetBtn) {
  const zr = chart.getZr();
  const dom = chart.getDom();
  let drag = null; // { mode: "select" | "pan", x0, win }
  const gridRect = () => chart.getModel().getComponent("grid").coordinateSystem.getRect();
  const clampX = (x) => { const r = gridRect(); return Math.max(r.x, Math.min(r.x + r.width, x)); };
  const windowNow = () => {
    const o = chart.getOption();
    const min = o.xAxis[0].min, max = o.xAxis[0].max, dz = o.dataZoom?.[0] || { start: 0, end: 100 };
    return { min, max, lo: min + (max - min) * dz.start / 100, hi: min + (max - min) * dz.end / 100 };
  };
  const setWindow = (lo, hi) => {
    const { min, max } = windowNow();
    const span = Math.min(hi - lo, max - min);
    lo = Math.max(min, Math.min(lo, max - span));
    chart.dispatchAction({ type: "dataZoom", dataZoomIndex: 0, startValue: lo, endValue: lo + span });
  };
  const band = (x0, x1) => {
    const r = gridRect();
    chart.setOption({ graphic: [{ id: "zoom-band", type: "rect", silent: true, z: 100,
      shape: { x: Math.min(x0, x1), y: r.y, width: Math.abs(x1 - x0), height: r.height },
      style: { fill: "rgba(127,127,127,0.16)", stroke: tokens().text2, lineWidth: 1 } }] });
  };
  // Removing a band that does not exist makes ECharts throw (a plain click, a
  // double-click, or a redraw mid-drag), so check the live option first.
  const clearBand = () => {
    const exists = (chart.getOption().graphic || []).some((g) => (g.elements || []).some((e) => e.id === "zoom-band"));
    if (exists) chart.setOption({ graphic: [{ id: "zoom-band", $action: "remove" }] });
  };
  const reset = () => chart.dispatchAction({ type: "dataZoom", dataZoomIndex: 0, start: 0, end: 100 });

  resetBtn.addEventListener("click", reset);
  chart.on("datazoom", () => {
    const dz = chart.getOption().dataZoom?.[0];
    resetBtn.hidden = !dz || (dz.start <= 0.01 && dz.end >= 99.99);
  });
  if (COARSE) return;

  zr.on("mousedown", (e) => {
    if (e.event.button !== 0 || !chart.containPixel({ gridIndex: 0 }, [e.offsetX, e.offsetY])) return;
    drag = { mode: e.event.shiftKey ? "pan" : "select", x0: e.offsetX, win: windowNow() };
    dom.style.cursor = drag.mode === "pan" ? "grabbing" : "col-resize";
  });
  zr.on("mousemove", (e) => {
    if (!drag) return;
    if (drag.mode === "select") { band(drag.x0, clampX(e.offsetX)); return; }
    const perPx = (drag.win.hi - drag.win.lo) / gridRect().width;
    const dv = (e.offsetX - drag.x0) * perPx;
    setWindow(drag.win.lo - dv, drag.win.hi - dv);
  });
  const finish = (e) => {
    if (!drag) return;
    const d = drag;
    drag = null;
    dom.style.cursor = "";
    if (d.mode !== "select") return;
    clearBand();
    const x1 = clampX(e.offsetX);
    if (Math.abs(x1 - d.x0) < 6) return;
    const [a, b] = [d.x0, x1].sort((p, q) => p - q).map((x) => chart.convertFromPixel({ xAxisIndex: 0 }, x));
    setWindow(a, b);
  };
  zr.on("mouseup", finish);
  zr.on("globalout", (e) => { if (drag) finish(e); });
  zr.on("dblclick", reset);

  dom.addEventListener("wheel", (e) => {
    if (!e.ctrlKey) return; // let the page scroll
    const r = gridRect();
    const rect = dom.getBoundingClientRect();
    const x = e.clientX - rect.left;
    if (x < r.x || x > r.x + r.width) return;
    e.preventDefault();
    const { min, max, lo, hi } = windowNow();
    const at = chart.convertFromPixel({ xAxisIndex: 0 }, x);
    const factor = Math.exp(e.deltaY * 0.01);
    const minSpan = 14 * 86400000;
    const span = Math.max(minSpan, Math.min(max - min, (hi - lo) * factor));
    const t = (at - lo) / (hi - lo);
    setWindow(at - span * t, at + span * (1 - t));
  }, { passive: false });
}

function doyOf(ms) {
  const d = new Date(ms);
  const cum = [0, 31, 60, 91, 121, 152, 182, 213, 244, 274, 305, 335];
  return cum[d.getUTCMonth()] + d.getUTCDate();
}
