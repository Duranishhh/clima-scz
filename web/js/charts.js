// ECharts helpers: theme from CSS tokens, chart lifecycle and shared pieces
// (tooltips, axes, table view). Every chart in the portal goes through here so
// the look stays consistent and charts are disposed when the view changes.

import { fmtDate, fmtInt, fmtNum } from "./data.js";
import { t as tr } from "./i18n.js";
import { el } from "./ui.js";
import { addChartTools } from "./charttools.js";

// The chart library loads apart, without holding back the page: text and figures
// are there first, and each chart is drawn as soon as the library arrives.
const script = document.querySelector('script[src*="echarts"]');
export const chartsReady = window.echarts ? Promise.resolve() : new Promise((ok, fail) => {
  script.addEventListener("load", ok, { once: true });
  script.addEventListener("error", () => fail(new Error("echarts")), { once: true });
});
chartsReady.catch(() => {});

const live = new Set();
let resizeObserver = null;

export function css(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

export function tokens() {
  return {
    surface: css("--surface"), surface2: css("--surface-2"), surface3: css("--surface-3"),
    text: css("--text"), text2: css("--text-2"), grid: css("--grid"), axis: css("--axis"),
    accent: css("--accent"), page: css("--page"), brass: css("--brass"), starFill: +css("--star"),
    ttBg: css("--tt-bg"), ttText: css("--tt-text"), ttText2: css("--tt-text-2"),
    series: [1, 2, 3, 4, 5, 6, 7, 8].map((k) => css(`--s${k}`)),
    seq: [1, 2, 3, 4, 5, 6, 7].map((k) => css(`--q${k}`)),
    div: [-3, -2, -1, 0, 1, 2, 3].map((k) => css(`--d${k}`)),
    font: css("--font"), display: css("--font-display"),
  };
}

/** "#rrggbb" -> "rgba(r,g,b,a)". */
export function alpha(hex, a) {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** Vertical fade under a line, as in a monitoring console. */
export function fade(color, top = 0.28) {
  return new window.echarts.graphic.LinearGradient(0, 0, 0, 1,
    [{ offset: 0, color: alpha(color, top) }, { offset: 1, color: alpha(color, 0) }]);
}

export function createChart(container) {
  const chart = window.echarts.init(container, null, { renderer: "canvas" });
  live.add(chart);
  // A dense chart is painted in pieces, one per frame. If it is closed halfway
  // (changing section, theme or language), ECharts still tries to paint the
  // next piece and fails; a new paint id makes the pending ones give up.
  const dispose = chart.dispose.bind(chart);
  chart.dispose = () => {
    const painter = chart.isDisposed() ? null : chart.getZr().painter;
    if (painter) painter._redrawId = null;
    dispose();
  };
  if (!resizeObserver) {
    resizeObserver = new ResizeObserver((entries) => {
      for (const e of entries) window.echarts.getInstanceByDom(e.target)?.resize();
    });
  }
  resizeObserver.observe(container);
  addChartTools(chart, container, tokens);
  return chart;
}

export function disposeAll() {
  for (const c of live) {
    if (!c.isDisposed()) {
      resizeObserver?.unobserve(c.getDom());
      c.dispose();
    }
  }
  live.clear();
}

/** Base option every chart starts from. */
export function baseOption(t = tokens()) {
  return {
    animation: false,
    textStyle: { fontFamily: t.font, color: t.text2, fontSize: 12 },
    grid: { left: 8, right: 16, top: 16, bottom: 8, containLabel: true },
    tooltip: {
      trigger: "axis",
      backgroundColor: t.ttBg,
      borderColor: "transparent",
      borderWidth: 0,
      padding: [9, 12],
      textStyle: { color: t.ttText, fontFamily: t.font, fontSize: 13 },
      extraCssText: "box-shadow: 0 14px 36px -12px rgba(0,0,0,.45); border-radius: 0;",
      axisPointer: { type: "line", lineStyle: { color: t.text2, width: 1 } },
      confine: true,
    },
  };
}

export function valueAxis(t, extra = {}) {
  const axis = {
    type: "value",
    scale: true,
    axisLine: { show: false },
    axisTick: { show: false },
    splitLine: { lineStyle: { color: t.grid, width: 1 } },
    nameTextStyle: { color: t.text2, fontSize: 11, align: "left" },
    ...extra,
  };
  // ECharts formats ticks in English (1,500 / 24.5); templates such as
  // "{value} mm" are rewritten to Spanish formatting (1500 / 24,5).
  const label = extra.axisLabel || {};
  if (typeof label.formatter !== "function") {
    const template = label.formatter || "{value}";
    axis.axisLabel = { color: t.text2, fontSize: 11, ...label, formatter: (v) => template.replace("{value}", axisNumber(v)) };
  }
  return axis;
}

function axisNumber(v) {
  const decimals = Math.min(3, (String(v).split(".")[1] || "").length);
  return fmtNum(v, decimals);
}

export function timeAxis(t, extra = {}) {
  return {
    type: "time",
    axisLine: { lineStyle: { color: t.axis } },
    axisTick: { show: false },
    splitLine: { show: false },
    axisLabel: { color: t.text2, fontSize: 11, hideOverlap: true },
    ...extra,
  };
}

export function categoryAxis(t, data, extra = {}) {
  return {
    type: "category",
    data,
    axisLine: { lineStyle: { color: t.axis } },
    axisTick: { show: false },
    axisLabel: { color: t.text2, fontSize: 11, hideOverlap: true },
    ...extra,
  };
}

export function lineSeries(name, data, color, extra = {}) {
  return {
    name, type: "line", data, showSymbol: false, symbolSize: 8, sampling: "lttb",
    lineStyle: { width: 2, color, cap: "round", join: "round" },
    itemStyle: { color, borderColor: css("--surface"), borderWidth: 2 },
    emphasis: { disabled: true },
    connectNulls: false,
    ...extra,
  };
}

/** Shaded band between lower and upper arrays (stacked area trick). */
export function bandSeries(x, lower, upper, color, name = "Rango normal") {
  const lo = x.map((xi, k) => [xi, lower[k]]);
  const span = x.map((xi, k) => [xi, upper[k] - lower[k]]);
  const stack = `band-${Math.random().toString(36).slice(2)}`;
  // stackStrategy "all": the default stacks negatives separately, which would
  // detach the band from its lower edge whenever values go below zero.
  return [
    { name: `${name} (inferior)`, type: "line", data: lo, stack, stackStrategy: "all", symbol: "none",
      lineStyle: { opacity: 0 }, silent: true, tooltip: { show: false }, emphasis: { disabled: true }, z: 1 },
    { name, type: "line", data: span, stack, stackStrategy: "all", symbol: "none", lineStyle: { opacity: 0 },
      silent: true, areaStyle: { color, opacity: 1 }, tooltip: { show: false }, emphasis: { disabled: true }, z: 1 },
  ];
}

export function refLine(value, label, t) {
  return {
    silent: true, symbol: "none",
    lineStyle: { color: t.text2, type: [6, 4], width: 1.5 },
    label: { formatter: label, color: t.text2, position: "insideEndTop", fontSize: 11 },
    data: [{ yAxis: value }],
  };
}

/** Axis tooltip: values first, then the series name, keyed by a short line. */
export function axisTooltip({ res = "day", rows }) {
  return (params) => {
    const list = Array.isArray(params) ? params : [params];
    if (!list.length) return "";
    const head = list[0].axisValue ?? list[0].value?.[0];
    const title = typeof head === "number" ? fmtDate(head, res) : String(head ?? "");
    const wrap = document.createElement("div");
    wrap.className = "tt";
    const h = document.createElement("div");
    h.className = "tt-title";
    h.textContent = title;
    wrap.append(h);
    for (const r of rows(list)) {
      const row = document.createElement("div");
      row.className = "tt-row";
      const key = document.createElement("i");
      key.className = r.dash ? "key-dash" : "key-line";
      if (!r.dash) key.style.color = r.color;
      const b = document.createElement("b");
      b.textContent = r.value;
      const s = document.createElement("span");
      s.textContent = r.label;
      row.append(key, b, s);
      wrap.append(row);
    }
    return wrap;
  };
}

/** Continuous colour scale with its end values printed, so colour never stands alone. */
export function scaleLegend(t, min, max, colors, { decimals = 1, unit = "", signed = false, orient = "horizontal", ...pos } = {}) {
  const f = (x) => {
    const s = fmtNum(Math.abs(x), decimals);
    const sign = signed ? (x > 0 ? "+" : x < 0 ? "−" : "") : x < 0 ? "−" : "";
    return `${sign}${s}${unit ? ` ${unit}` : ""}`;
  };
  return {
    type: "continuous", min, max, calculable: false, orient, inRange: { color: colors },
    text: [f(max), f(min)], textGap: 8, itemWidth: 12, itemHeight: orient === "horizontal" ? 200 : 220,
    textStyle: { color: t.text2, fontSize: 11 },
    ...(orient === "horizontal" ? { left: "center", bottom: 0 } : { right: 0, top: "middle" }),
    ...pos,
  };
}

/**
 * Table view of a chart's data, shown in pages instead of an inner scroll area
 * (the portal has no scrollbars). Text goes in through textContent only.
 */
export function tableView(columns, rows, { pageSize = 15 } = {}) {
  const table = el("table", { class: "data" });
  const headRow = el("tr");
  for (const c of columns) headRow.append(el("th", { scope: "col" }, c));
  const tbody = el("tbody");
  table.append(el("thead", {}, headRow), tbody);
  const wrap = el("div", { class: "table-view" }, el("div", { class: "table-scroll" }, table));
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  let page = 0;
  const info = el("span", { class: "pager-info", "aria-live": "polite" });
  const button = (label, aria, fn) => {
    const b = el("button", { type: "button", class: "btn btn-ghost", "aria-label": aria }, label);
    b.addEventListener("click", fn);
    return b;
  };
  const first = button("«", tr("table.first"), () => go(0));
  const prev = button(tr("table.prev"), tr("table.prevLabel"), () => go(page - 1));
  const next = button(tr("table.next"), tr("table.nextLabel"), () => go(page + 1));
  const last = button("»", tr("table.last"), () => go(pages - 1));
  function go(p) {
    page = Math.max(0, Math.min(pages - 1, p));
    const frag = document.createDocumentFragment();
    for (const r of rows.slice(page * pageSize, (page + 1) * pageSize)) {
      const row = document.createElement("tr");
      r.forEach((cell, k) => {
        const td = document.createElement("td");
        td.textContent = cell;
        if (k === 0 && typeof cell === "string" && cell.length > 40) td.className = "text";
        row.append(td);
      });
      frag.append(row);
    }
    tbody.replaceChildren(frag);
    const a = page * pageSize + 1, b = Math.min(rows.length, (page + 1) * pageSize);
    info.textContent = tr("table.rows", { a: fmtInt(a), b: fmtInt(b), n: fmtInt(rows.length) });
    first.disabled = prev.disabled = page === 0;
    next.disabled = last.disabled = page === pages - 1;
  }
  if (pages > 1) wrap.append(el("div", { class: "pager" }, first, prev, info, next, last));
  go(0);
  return wrap;
}

export function downloadCSV(filename, columns, rows) {
  const esc = (v) => {
    const s = v === null || v === undefined || Number.isNaN(v) ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const text = [columns.map(esc).join(","), ...rows.map((r) => r.map(esc).join(","))].join("\n");
  const blob = new Blob([text], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Card footer with source credit + table/CSV actions. */
export function chartFooter({ note = "", onTable, onCSV }) {
  const left = el("span", {}, `${tr("foot.source")} `,
    el("a", { href: "https://open-meteo.com/", rel: "noopener" }, "Open-Meteo.com"),
    " · ERA5/ERA5-Land (Copernicus)", note ? ` · ${note}` : "");
  const actions = el("span", { class: "card-actions" });
  let tableEl = null;
  const foot = el("div", { class: "card-foot" }, left, actions);
  if (onTable) {
    const btn = el("button", { class: "btn btn-ghost", type: "button", "aria-expanded": "false" }, tr("foot.showTable"));
    btn.addEventListener("click", () => {
      if (tableEl) { tableEl.remove(); tableEl = null; btn.textContent = tr("foot.showTable"); btn.setAttribute("aria-expanded", "false"); return; }
      tableEl = onTable();
      foot.after(tableEl);
      btn.textContent = tr("foot.hideTable");
      btn.setAttribute("aria-expanded", "true");
    });
    actions.append(btn);
  }
  if (onCSV) {
    const btn = el("button", { class: "btn btn-ghost", type: "button" }, tr("foot.csv"));
    btn.addEventListener("click", onCSV);
    actions.append(btn);
  }
  return foot;
}

export const fmt = fmtNum;
