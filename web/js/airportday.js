// "Hora por hora, en los aeropuertos", a card of Tu día: what the thermometers
// of Viru Viru and El Trompillo read on a date, hour by hour, and what their
// observers noted. The readings come from NOAA's public archive, in one small
// file per month (data/airports/, see pipeline/airports.py).

import { baseOption, categoryAxis, createChart, lineSeries, tokens, valueAxis } from "./charts.js";
import { DIRS, fmtNum, listJoin, loadJSON, loadVars } from "./data.js";
import { t as tr } from "./i18n.js";
import { el } from "./ui.js";

// Each airport keeps the palette slot it has in the analysis.
const AIRPORTS = [{ id: "SLVR", name: "Viru Viru", slot: 1, rain: "vv_p_sum" }, { id: "SLET", name: "El Trompillo", slot: 2, rain: "et_p_sum" }];
// The observers' notes: letter in the files, key in the catalogs, palette slot (smoke is grey, as it looks).
const NOTES = [["T", "storm", 6], ["R", "rain", 0], ["F", "fog", 4], ["S", "smoke", null]];
const HOURS = Array.from({ length: 24 }, (_, h) => h);
const ROW = 22;        // height of a line under the chart
const BIG_DROP = 8;    // °C in three hours: a front or a storm, not the usual evening cooling
const CLEAR = 10;      // km: the reports write "10 km or more" with the same figure

const num = (x) => fmtNum(x, Number.isInteger(x) ? 0 : 1);
const metres = (km) => (km < 1 ? `${fmtNum(km * 1000, 0)} m` : `${num(km)} km`);

/** { SLVR: { t: [24 values or null], ..., hours }, ... }, only the airports with readings that day. */
async function readings(iso) {
  const month = await loadJSON(`airports/${iso.slice(0, 7)}.json`);
  const from = (+iso.slice(8) - 1) * 24;
  const out = {};
  for (const { id } of AIRPORTS) {
    if (!month[id]) continue;
    const day = Object.fromEntries(["t", "rh", "wd", "ws", "gust", "vis"].map((c) => [c, month[id][c]?.slice(from, from + 24) ?? HOURS.map(() => null)]));
    day.wx = month[id].wx.split("|").slice(from, from + 24);
    day.hours = day.t.filter((x) => x !== null).length;
    if (day.hours) out[id] = day;
  }
  return out;
}

/** The hour and value of the highest (or lowest) reading of a list, or null. */
function extreme(values, better) {
  let best = null;
  values.forEach((v, h) => { if (v !== null && (!best || better(v, best.v))) best = { h, v }; });
  return best;
}

export function airportCard() {
  const text = el("p", { class: "day-summary" });
  const legend = el("div", { class: "legend" });
  const chartEl = el("div", { class: "chart air-chart", dataset: { exportCredit: tr("day.air.credit") } });
  const facts = el("dl", { class: "day-facts air-facts" });
  const body = el("div", { class: "air-body" }, el("div", {}, legend, chartEl), facts);
  const node = el("section", { class: "card span-12", "aria-live": "polite" },
    el("div", { class: "card-head" }, el("div", {}, el("h3", {}, tr("day.air.title")), el("p", {}, tr("day.air.sub")))), text, body);
  let asked = 0;

  /** iso: the date; i: its position in the daily series; era5: the model's t_max, t_min and wg_max that day. */
  async function update(iso, i, era5, title) {
    const mine = ++asked;
    const [day, rain] = await Promise.all([readings(iso), loadVars(AIRPORTS.map((a) => a.rain))]);
    if (mine !== asked || !node.isConnected) return; // another date was chosen meanwhile
    const open = AIRPORTS.filter((a) => day[a.id]);
    body.hidden = !open.length;
    if (!open.length) { text.textContent = tr("day.air.none"); return; }
    // the airport with more readings tells the day; the other one completes it
    const main = open.reduce((a, b) => (day[b.id].hours > day[a.id].hours ? b : a));
    const other = open.find((a) => a !== main);
    chartEl.dataset.exportTitle = title;
    text.textContent = summary(day, main);
    legend.replaceChildren(...open.map((a) => el("span", { class: "legend-item" }, el("i", { class: "key-line", style: `color:${tokens().series[a.slot]}` }), a.name)));
    draw(day, open, main);
    const gauges = [main, other].filter(Boolean).map((a) => ({ name: a.name, before: rain[AIRPORTS.indexOf(a)][i - 1] ?? NaN, after: rain[AIRPORTS.indexOf(a)][i] }));
    facts.replaceChildren(...rows(day, main, other, era5, gauges));
  }

  // ---------------------------------------------------------------- words
  function summary(day, main) {
    const d = day[main.id];
    const max = extreme(d.t, (a, b) => a > b), min = extreme(d.t, (a, b) => a < b);
    const parts = [tr("day.air.range", { name: main.name, max: num(max.v), maxH: max.h, min: num(min.v), minH: min.h })];
    // the steepest fall within three hours
    let fall = null;
    for (const h of HOURS) for (let k = 1; k <= 3; k++) {
      const drop = d.t[h] === null || d.t[h + k] == null ? 0 : d.t[h] - d.t[h + k];
      if (drop >= BIG_DROP && (!fall || drop > fall.drop)) fall = { drop, a: h, b: h + k };
    }
    if (fall) parts.push(tr("day.air.drop", { drop: num(fall.drop), a: fall.a, b: fall.b }));
    // at either airport, as in the chart
    const noted = NOTES.map(([letter, key]) => [key, HOURS.filter((h) => open(day).some((x) => x.wx[h].includes(letter))).length]).filter(([, n]) => n);
    if (noted.length) parts.push(tr("day.air.notes", { list: listJoin(noted.map(([key, n]) => tr("day.air.noted", { what: tr(`day.air.${key}`).toLowerCase(), n }))) }));
    return parts.join(" ");
  }

  /**
   * The gauge is read at 8 a.m., so the rain of a day is split between two
   * figures: the 24 hours before and the 24 after. The first one only says
   * something of this day if it rained in its early hours.
   */
  function rainFact(day, gauges) {
    const noted = (a, b) => open(day).some((d) => d.wx.slice(a, b).some((w) => w.includes("R")));
    const windows = [...(noted(0, 9) ? ["before"] : []), "after"];
    const has = (g, w) => !Number.isNaN(g[w]);
    const gauge = gauges.find((g) => windows.some((w) => has(g, w)));
    if (!gauge) return [noted(0, 24) ? tr("day.air.rainUnknown") : "–", tr(noted(0, 24) ? "day.air.rainLost" : "day.air.rainNone")];
    const [first, second] = windows.filter((w) => has(gauge, w)).sort((a, b) => gauge[b] - gauge[a]);
    const others = gauges.filter((g) => g !== gauge && has(g, first)).map((g) => `${g.name}: ${num(g[first])} mm`);
    return [`${num(gauge[first])} mm`, tr("day.air.rainWindow", { name: gauge.name, before: first === "before" }),
      [second && tr("day.air.rainAlso", { mm: num(gauge[second]), before: second === "before" }), ...others].filter(Boolean).join(". ")];
  }

  function rows(day, main, other, era5, gauges) {
    const d = day[main.id], o = other && day[other.id];
    const at = (h) => tr("day.air.at", { name: main.name, h });
    const both = (value, model, unit) => tr("day.air.versus", { other: value === null || value === undefined ? "" : `${other.name}: ${num(value)} ${unit}`, model: `${num(model)} ${unit}` });
    const max = extreme(d.t, (a, b) => a > b), min = extreme(d.t, (a, b) => a < b);
    const gust = extreme(d.gust, (a, b) => a > b), vis = extreme(d.vis, (a, b) => a < b);
    const oMax = o && extreme(o.t, (a, b) => a > b)?.v;
    const cell = (k, value, a, b) => el("div", {}, el("dt", {}, k), el("dd", {}, value), a ? el("p", {}, a) : null, b ? el("p", {}, b) : null);
    return [
      cell(tr("day.air.max"), `${num(max.v)} °C`, at(max.h), both(oMax, era5.t_max, "°C")),
      cell(tr("day.air.min"), `${num(min.v)} °C`, at(min.h), both(null, era5.t_min, "°C")),
      cell(tr("day.air.rainFact"), ...rainFact(day, gauges)),
      gust ? cell(tr("day.air.gust"), `${num(gust.v)} km/h`, at(gust.h), both(null, era5.wg_max, "km/h")) : cell(tr("day.air.gust"), "–", tr("day.air.gustNone"), `ERA5: ${num(era5.wg_max)} km/h`),
      cell(tr("day.air.vis"), !vis ? "–" : vis.v >= CLEAR ? tr("day.air.visClear") : metres(vis.v), vis && vis.v < CLEAR ? at(vis.h) : main.name, ""),
      cell(tr("day.air.count"), tr("day.air.of24", { n: d.hours }), main.name, o ? tr("day.air.otherCount", { name: other.name, n: o.hours }) : ""),
    ];
  }
  const open = (day) => Object.values(day);

  // ---------------------------------------------------------------- picture
  function draw(day, shown, main) {
    const t = tokens();
    const wind = HOURS.map((h) => [main, ...shown].map((a) => day[a.id]).find((d) => d.wd[h] !== null && d.ws[h] !== null) ?? null);
    const lines = [["wind", null], ...NOTES.filter(([letter]) => open(day).some((d) => d.wx.some((w) => w.includes(letter)))).map(([letter, key, slot]) => [key, letter, slot])];
    const o = baseOption(t);
    const left = 64, right = 14, low = lines.length * ROW;
    const hours = HOURS.map(String), every = chartEl.clientWidth < 480 ? 6 : 3;
    const hourAxis = (extra) => categoryAxis(t, hours, { boundaryGap: true, ...extra });
    o.grid = [{ left, right, top: 18, bottom: low + 34 }, { left, right, height: low, bottom: 24 }];
    o.xAxis = [hourAxis({ gridIndex: 0, axisLabel: { show: false } }),
      hourAxis({ gridIndex: 1, axisLine: { show: false }, axisLabel: { color: t.text2, fontSize: 11, interval: (k) => k % every === 0, formatter: (h) => tr("day.air.h", { h }) } })];
    const all = shown.flatMap((a) => day[a.id].t).filter((x) => x !== null), range = Math.max(...all) - Math.min(...all);
    const step = range > 12 ? 5 : range > 5 ? 2 : 1; // round limits, with room for the labels of the extremes
    o.yAxis = [valueAxis(t, { gridIndex: 0, interval: step, min: Math.floor((Math.min(...all) - step * 0.35) / step) * step, max: Math.ceil((Math.max(...all) + step * 0.35) / step) * step, axisLabel: { color: t.text2, fontSize: 11, formatter: "{value} °C" } }),
      categoryAxis(t, lines.map(([key]) => tr(`day.air.${key}`)), { gridIndex: 1, inverse: true, axisLine: { show: false }, axisLabel: { color: t.text2, fontSize: 11, margin: 10 } })];
    o.axisPointer = { link: [{ xAxisIndex: "all" }] };

    const label = (e, position) => ({ coord: [String(e.h), e.v], label: { show: true, position, distance: 7, formatter: `${num(e.v)}°`, color: t.text, fontSize: 12, fontWeight: 600 } });
    const temps = day[main.id].t;
    o.series = shown.map((a) => lineSeries(a.name, day[a.id].t, t.series[a.slot], { showSymbol: true, symbolSize: 6, z: a === main ? 4 : 3,
      ...(a === main ? { markPoint: { symbol: "circle", symbolSize: 0, data: [label(extreme(temps, (x, y) => x > y), "top"), label(extreme(temps, (x, y) => x < y), "bottom")] } } : {}) }));

    // under the chart, one line for the wind and one for each thing the observers noted
    o.series.push({ type: "custom", xAxisIndex: 1, yAxisIndex: 1, data: HOURS.filter((h) => wind[h]).map((h) => [h, 0, wind[h].wd[h], wind[h].ws[h]]), clip: false,
      renderItem: (_, api) => {
        const [x, y] = api.coord([api.value(0), 0]), speed = api.value(3);
        const style = { stroke: t.text2, lineWidth: 1.6, opacity: 0.4 + 0.6 * Math.min(1, speed / 40), fill: "none" };
        if (speed < 3) return { type: "circle", shape: { cx: x, cy: y, r: 2 }, style: { stroke: t.text2, fill: "none" } };
        return { type: "group", x, y, rotation: (-(api.value(2) + 180) * Math.PI) / 180, // the arrow points where the wind goes
          children: [{ type: "line", shape: { x1: 0, y1: 6, x2: 0, y2: -6 }, style }, { type: "polyline", shape: { points: [[-3.2, -2], [0, -6], [3.2, -2]] }, style }] };
      } });
    lines.slice(1).forEach(([, letter, slot], k) => o.series.push({ type: "custom", xAxisIndex: 1, yAxisIndex: 1, clip: false,
      data: HOURS.filter((h) => open(day).some((d) => d.wx[h].includes(letter))).map((h) => [h, k + 1]),
      renderItem: (_, api) => {
        const [x, y] = api.coord([api.value(0), api.value(1)]), w = api.size([1, 1])[0];
        return { type: "rect", shape: { x: x - w / 2 + 1, y: y - 6, width: w - 2, height: 12, r: 2 }, style: { fill: slot === null ? t.text2 : t.series[slot] } };
      } }));

    o.tooltip.formatter = (params) => {
      const h = +(Array.isArray(params) ? params[0] : params).axisValue;
      const row = (value, name, color) => el("div", { class: "tt-row" }, color ? el("i", { class: "key-line", style: `color:${color}` }) : null, el("b", {}, value), name ? el("span", {}, name) : null);
      const w = wind[h], first = [main, ...shown].map((a) => day[a.id]).find((d) => d.t[h] !== null);
      const notes = lines.slice(1).filter(([, letter]) => open(day).some((d) => d.wx[h].includes(letter))).map(([key]) => tr(`day.air.${key}`));
      return el("div", { class: "tt" }, el("div", { class: "tt-title" }, tr("day.air.h", { h })),
        ...shown.filter((a) => day[a.id].t[h] !== null).map((a) => row(`${num(day[a.id].t[h])} °C`, a.name, t.series[a.slot])),
        w ? row(w.ws[h] < 3 ? tr("day.air.calm") : tr("day.air.windTip", { dir: DIRS[Math.round(w.wd[h] / 22.5) % 16], v: num(w.ws[h]), gust: w.gust[h] === null ? "" : num(w.gust[h]) })) : null,
        first?.rh[h] != null ? row(`${num(first.rh[h])} %`, tr("day.air.humidity")) : null,
        first?.vis[h] != null && first.vis[h] < CLEAR ? row(metres(first.vis[h]), tr("day.air.visibility")) : null,
        notes.length ? row(listJoin(notes)) : null);
    };
    (window.echarts.getInstanceByDom(chartEl) || createChart(chartEl)).setOption(o, true);
  }

  return { node, update };
}
