// Wind rose shared by the home page (quick version) and the Laboratorio (full
// tool): one drawing routine, so both always look and behave the same.

import { t as tr } from "./i18n.js";
import { baseOption } from "./charts.js";
import { DIRS, fmtNum } from "./data.js";
import { el } from "./ui.js";

/** Hours by direction (16 sectors) and speed bin for the given months, from windrose.json. */
export function roseData(rose, months) {
  const bins = rose.speed_bins;
  const nb = bins.length - 1;
  const counts = Array.from({ length: 16 }, () => new Array(nb).fill(0));
  let total = 0;
  for (const m of months) rose.hours[m - 1].forEach((row, s) => row.forEach((c, b) => { counts[s][b] += c; total += c; }));
  const binLabel = (b) => (bins[b + 1] === null ? `≥ ${bins[b]} km/h` : `${bins[b]}–${bins[b + 1]} km/h`);
  return { counts, total, nb, binLabel };
}

/** Ordinal ramp: never lighter than the step that still reads on the surface. */
export function roseRamp(t) {
  return [t.seq[1], t.seq[2], t.seq[3], t.seq[4], t.seq[5], t.seq[6]];
}

export function roseLegend(data, t) {
  const ramp = roseRamp(t);
  return Array.from({ length: data.nb }, (_, b) => el("span", { class: "legend-item" },
    el("i", { class: "key-rect", style: `background:${ramp[b]}` }), data.binLabel(b)));
}

export function roseOption(data, t, { radius = "78%" } = {}) {
  const { counts, total, nb, binLabel } = data;
  const ramp = roseRamp(t);
  const option = baseOption(t);
  option.polar = { radius: ["6%", radius] };
  option.angleAxis = { type: "category", data: DIRS, startAngle: 90 + 11.25, clockwise: true, boundaryGap: true,
    axisLine: { lineStyle: { color: t.axis } }, axisTick: { show: false }, axisLabel: { color: t.text2, fontSize: 11 },
    splitLine: { show: true, lineStyle: { color: t.grid } } };
  option.radiusAxis = { axisLine: { show: false }, axisTick: { show: false },
    axisLabel: { color: t.text2, fontSize: 10, formatter: (v) => `${fmtNum(v, Number.isInteger(v) ? 0 : 1)} %` },
    splitLine: { lineStyle: { color: t.grid } } };
  option.series = Array.from({ length: nb }, (_, b) => ({ type: "bar", coordinateSystem: "polar", stack: "v", name: binLabel(b),
    data: counts.map((row) => +((row[b] / total) * 100).toFixed(2)), itemStyle: { color: ramp[b], borderColor: t.surface, borderWidth: 1 } }));
  option.tooltip = { ...option.tooltip, trigger: "axis", axisPointer: { type: "shadow" }, formatter: (list) => {
    const s = list[0].dataIndex;
    const all = counts[s].reduce((a, c) => a + c, 0) / total * 100;
    return el("div", { class: "tt" }, el("div", { class: "tt-title" }, tr("rose.tooltip", { dir: DIRS[s], pct: fmtNum(all, 1) })),
      ...list.slice().reverse().map((pp) => el("div", { class: "tt-row" }, el("i", { class: "key-rect", style: `background:${ramp[pp.seriesIndex]}` }),
        el("b", {}, `${fmtNum(pp.value, 1)} %`), el("span", {}, pp.seriesName))));
  } };
  return option;
}

/** Table rows for the table view and CSV: % of hours per direction and speed. */
export function roseRows(data) {
  const { counts, total } = data;
  return counts.map((row, s) => [DIRS[s], ...row.map((c) => (c / total * 100).toFixed(2)),
    (row.reduce((a, c) => a + c, 0) / total * 100).toFixed(2)]);
}
