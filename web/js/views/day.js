// "Tu día": pick any date since 1979 (a birthday, usually) and see the weather
// in Santa Cruz that day, how it ranks against the same date in every other
// year, how the climate has changed since, and a card to download or share.
//
// The date lives in the URL (#/tu-dia?d=1995-07-12&v=t_max), so every result
// can be shared as a link. Nothing here needs a manual update.

import { airportCard } from "../airportday.js";
import { alpha, bandSeries, baseOption, categoryAxis, createChart, lineSeries, tokens, valueAxis } from "../charts.js";
import { icon } from "../icons.js";
import { t as tr } from "../i18n.js";
import { MONTHS, compass, fmtDayMonth, fmtLongDate, fmtNum, fmtSigned, getTimeIndex, isoDate, loadJSON, loadVars, locale } from "../data.js";
import { dailyClimatology } from "../stats.js";
import { datePicker, el, readQuery, segmented, writeQuery } from "../ui.js";

const VARS = ["t_max", "t_min", "t_mean", "p_sum", "ws_mean", "wg_max", "wd_dom", "rh_mean", "sun_hours", "pmsl_mean"];
// What the airports' thermometers read. El Trompillo closes at night, so only its highs say something.
const MEASURED = ["vv_t_max", "vv_t_min", "et_t_max"];
const AIRPORTS = { vv: { name: "Viru Viru", color: "var(--s2)", slot: 1 }, et: { name: "El Trompillo", color: "var(--s3)", slot: 2 } };
const DAY = 86400000;
// Years needed before "it has warmed X °C since then" is worth saying (a trend over fewer is noise).
const MIN_YEARS_FOR_TREND = 10;
const MONTH_STARTS = [1, 32, 61, 92, 122, 153, 183, 214, 245, 275, 306, 336];
const CHART_VARS = ["t_max", "t_min", "p_sum"];
// The same rule as the surazo chapter of the analysis (analysis/compute.py).
const SURAZO = { tDrop: 4, pRise: 2, from: 112.5, to: 247.5 };
// The shareable card: a 4:5 image, drawn with the colours of the current theme.
const CARD = { w: 1080, h: 1350, pad: 70 };

export async function render(root, meta) {
  const ti = getTimeIndex();
  const first = isoDate(ti.ms[0]), last = isoDate(ti.ms[ti.n - 1]);
  const q = readQuery();
  const state = { d: validDate(q.d) ? q.d : defaultDate(), v: CHART_VARS.includes(q.v) ? q.v : "t_max" };

  function validDate(d) {
    return /^\d{4}-\d{2}-\d{2}$/.test(d || "") && !Number.isNaN(Date.parse(d)) && d >= first && d <= last;
  }
  function defaultDate() { // the same day of the year, 30 years before the latest data
    const e = new Date(ti.ms[ti.n - 1]);
    const m = e.getUTCMonth(), day = Math.min(e.getUTCDate(), m === 1 ? 28 : 31);
    return isoDate(Date.UTC(e.getUTCFullYear() - 30, m, day));
  }

  // ---------------------------------------------------------------- skeleton
  const picker = datePicker(tr("day.pick"), state.d, first, last, (d) => { state.d = d; save(); update(); });
  const weekday = el("p", { class: "day-weekday" });
  const dateH = el("h2", { class: "day-date" });
  const summary = el("p", { class: "day-summary" });
  const surazo = el("p", { class: "day-surazo", hidden: true });
  const facts = el("dl", { class: "day-facts" });
  const factsNote = el("p", { class: "day-note", hidden: true }, tr("day.note"));
  const yearLegend = el("div", { class: "legend" });
  const yearChart = el("div", { class: "chart day-year-chart" });
  const dayCard = el("section", { class: "card day-card span-7", "aria-live": "polite" },
    el("div", { class: "day-top" }, el("div", {}, weekday, dateH), picker), summary, surazo, facts, factsNote,
    el("div", { class: "day-year", dataset: { chartHost: "" } }, el("p", { class: "day-year-title" }, tr("day.yearChart")), yearLegend, yearChart));

  const canvas = el("canvas", { class: "day-canvas", width: CARD.w, height: CARD.h, role: "img" });
  const copyBtn = el("button", { class: "btn", type: "button" }, icon("link", { size: 16 }), tr("day.share.copy"));
  const downloadBtn = el("button", { class: "btn btn-primary", type: "button" }, icon("download", { size: 16 }), tr("day.share.download"));
  const shareBtn = navigator.share ? el("button", { class: "btn", type: "button" }, icon("share-2", { size: 16 }), tr("day.share.share")) : null;
  const shareCard = el("section", { class: "card share-card span-5" },
    el("div", { class: "card-head" }, el("div", {}, el("h3", {}, tr("day.share.title")), el("p", {}, tr("day.share.sub")))),
    el("div", { class: "day-canvas-frame" }, canvas),
    el("div", { class: "share-actions" }, downloadBtn, shareBtn, copyBtn));

  const yearsTitle = el("h3");
  const yearsCtl = el("div", { class: "controls" });
  const yearsLegend = el("div", { class: "legend" });
  const yearsChart = el("div", { class: "chart h-years" });
  const yearsCard = el("section", { class: "card span-12" },
    el("div", { class: "card-head" }, el("div", {}, yearsTitle, el("p", {}, tr("day.years.sub"))), yearsCtl), yearsLegend, yearsChart);

  const sinceTitle = el("h3");
  const sinceChart = el("div", { class: "chart h-since" });
  const sinceNote = el("p", { class: "card-sub", style: "margin:10px 0 0" });
  const sinceCard = el("section", { class: "card span-12" },
    el("div", { class: "card-head" }, el("div", {}, sinceTitle, el("p", {}, tr("day.since.sub")))), sinceChart, sinceNote);

  const air = airportCard();

  root.append(
    el("div", { class: "page-head page-head-row" }, el("div", {}, el("span", { class: "kicker" }, tr("day.kicker")), el("h1", {}, tr("day.title"))),
      el("p", {}, tr("day.lead", { first: fmtLongDate(ti.ms[0]) }))),
    el("div", { class: "bento" }, dayCard, shareCard, air.node, yearsCard, sinceCard));

  const ids = [...VARS, ...MEASURED];
  const [cols, analysis] = await Promise.all([loadVars(ids), loadJSON("analysis.json")]);
  const data = Object.fromEntries(ids.map((id, k) => [id, cols[k]]));
  const clim = Object.fromEntries(["t_max", "t_min", "t_mean", "p_sum", "ws_mean", "rh_mean", "sun_hours"]
    .map((id) => [id, dailyClimatology(data[id], meta.baseline)]));
  const annual = analysis.warming.annual;
  const lastFull = annual.year[annual.year.length - 1];
  const top10 = annual.year.map((y, k) => [y, annual.t_mean[k]]).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([y]) => y);
  const perDecade = analysis.warming.trend.t_mean.per_decade;

  yearsCtl.append(segmented(tr("ctl.variable"), CHART_VARS.map((v) => ({ value: v, label: meta.byId[v].name })), state.v, (v) => {
    state.v = v; save(); drawYears();
  }));

  downloadBtn.addEventListener("click", () => {
    canvas.toBlob((blob) => {
      const a = el("a", { href: URL.createObjectURL(blob), download: tr("day.file", { d: state.d }) });
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }, "image/png");
  });
  shareBtn?.addEventListener("click", () => {
    const text = tr("day.share.text", { date: fmtLongDate(Date.parse(state.d)) });
    canvas.toBlob(async (blob) => {
      const file = new File([blob], tr("day.file", { d: state.d }), { type: "image/png" });
      const withFile = navigator.canShare?.({ files: [file] });
      try {
        await navigator.share(withFile ? { files: [file], title: text, text, url: location.href } : { title: text, text, url: location.href });
      } catch { /* the person closed the share sheet */ }
    }, "image/png");
  });
  copyBtn.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      copyBtn.replaceChildren(icon("check", { size: 16 }), tr("day.share.copied"));
      setTimeout(() => copyBtn.replaceChildren(icon("link", { size: 16 }), tr("day.share.copy")), 2000);
    } catch { /* clipboard blocked: the address bar still has the link */ }
  });

  function save() { writeQuery({ d: state.d, v: state.v }); }

  // ---------------------------------------------------------------- the day
  /** Index of each year's occurrence of the date's month and day (Feb 29: leap years only). */
  function sameDate(ms) {
    const d = new Date(ms), m = d.getUTCMonth(), dd = d.getUTCDate(), out = [];
    for (let y = ti.year[0]; y <= ti.year[ti.n - 1]; y++) {
      const t = Date.UTC(y, m, dd);
      if (new Date(t).getUTCMonth() !== m) continue;
      const i = Math.round((t - ti.t0) / DAY);
      if (i >= 0 && i < ti.n) out.push({ year: y, i });
    }
    return out;
  }

  /** Position of the day's value among the same date in every year (1 = highest). */
  function rank(id, i, occ) {
    const vals = occ.map((o) => data[id][o.i]).filter((x) => !Number.isNaN(x));
    const x = data[id][i];
    return { k: vals.filter((v) => v > x).length + 1, n: vals.length };
  }

  function surazoAt(i) {
    const hit = (j) => j > 0 && data.t_mean[j] - data.t_mean[j - 1] <= -SURAZO.tDrop
      && data.pmsl_mean[j] - data.pmsl_mean[j - 1] >= SURAZO.pRise && data.wd_dom[j] >= SURAZO.from && data.wd_dom[j] <= SURAZO.to;
    // drop: as in the analysis, from the day before to the coldest of that day and the next three
    if (hit(i)) return tr("day.surazo.today", { drop: fmtNum(data.t_mean[i - 1] - Math.min(...Array.from(data.t_mean.slice(i, i + 4)).filter(Number.isFinite)), 1) });
    for (let j = i - 1; j >= i - 3; j--) if (hit(j)) return tr("day.surazo.recent", { date: fmtDayMonth(ti.ms[j]) });
    return "";
  }

  /**
   * What a thermometer read that day: Viru Viru's or, for the high, El Trompillo's
   * when Viru Viru has none (before July 1984, mostly). Null where nobody measured.
   */
  function measuredAt(i) {
    const read = (airport, id) => (Number.isNaN(data[id][i]) ? null : { ...AIRPORTS[airport], value: data[id][i] });
    return { max: read("vv", "vv_t_max") ?? read("et", "et_t_max"), min: read("vv", "vv_t_min") };
  }

  function dayStats() {
    const ms = Date.parse(state.d + "T00:00:00Z");
    const i = Math.round((ms - ti.t0) / DAY);
    const doy = ti.doy[i];
    const occ = sameDate(ms);
    const v = (id) => data[id][i];
    const c = clim.t_mean;
    const tm = v("t_mean");
    const temp = tm >= c.p90[doy] ? "vhot" : tm > c.p50[doy] + (c.p90[doy] - c.p50[doy]) / 3 ? "hot"
      : tm <= c.p10[doy] ? "vcool" : tm < c.p50[doy] - (c.p50[doy] - c.p10[doy]) / 3 ? "cool" : "normal";
    const p = v("p_sum");
    const rain = p >= 20 ? "heavy" : p >= 5 ? "some" : p >= 0.5 ? "light" : "none";
    const dir = Number.isNaN(v("wd_dom")) || v("ws_mean") < 2 ? "" : tr("day.dirs8")[Math.round(v("wd_dom") / 45) % 8];
    const rainyYears = occ.filter((o) => data.p_sum[o.i] >= 1).length;
    return { ms, i, doy, occ, temp, rain, dir, year: ti.year[i], rainyYears,
      rTmax: rank("t_max", i, occ), rTmin: rank("t_min", i, occ), rRain: rank("p_sum", i, occ), surazo: surazoAt(i), measured: measuredAt(i) };
  }

  function update() {
    const s = dayStats();
    const v = (id) => data[id][s.i];
    const n = (id) => clim[id].mean[s.doy];
    weekday.textContent = new Date(s.ms).toLocaleDateString(locale, { weekday: "long", timeZone: "UTC" });
    dateH.textContent = fmtLongDate(s.ms);
    summary.textContent = tr("day.summary", { temp: tr(`day.temp.${s.temp}`), rain: tr(`day.rain.${s.rain}`), wind: s.dir });
    surazo.textContent = s.surazo;
    surazo.hidden = !s.surazo;
    const anomaly = (id, unit, dec = 1) => tr("day.vsNormal", { diff: fmtSigned(v(id) - n(id), dec), unit });
    const top = (r) => r.k <= r.n / 2;
    const rows = [
      [tr("day.f.tmax"), `${fmtNum(v("t_max"), 1)} °C`, anomaly("t_max", "°C"), tr("day.rank.tmax", { ...s.rTmax, top: top(s.rTmax) }), s.measured.max],
      [tr("day.f.tmin"), `${fmtNum(v("t_min"), 1)} °C`, anomaly("t_min", "°C"), tr("day.rank.tmin", { ...s.rTmin, top: top(s.rTmin) }), s.measured.min],
      [tr("day.f.rain"), `${fmtNum(v("p_sum"), 1)} mm`,
        v("p_sum") >= 1 ? tr("day.rank.rain", s.rRain) : tr("day.rainFreq", { k: s.rainyYears, n: s.occ.length }), ""],
      [tr("day.f.wind"), tr("day.windFrom", { v: fmtNum(v("ws_mean"), 0), dir: compass(v("wd_dom")) }),
        tr("day.gusts", { v: fmtNum(v("wg_max"), 0) }), tr("day.normalIs", { value: `${fmtNum(n("ws_mean"), 0)} km/h` })],
      [tr("day.f.rh"), `${fmtNum(v("rh_mean"), 0)} %`, anomaly("rh_mean", "%", 0), ""],
      [tr("day.f.sun"), tr("day.sunHours", { v: fmtNum(v("sun_hours"), 1) }), anomaly("sun_hours", "h"), ""],
    ];
    facts.replaceChildren(...rows.map(([k, val, a, b, read]) => el("div", {},
      el("dt", {}, k), el("dd", {}, val), el("p", {}, a), b ? el("p", {}, b) : null,
      read ? el("p", { class: "day-read" }, el("i", { class: "key-dot", style: `background:${read.color}` }), tr("day.read", { name: read.name, value: reading(read.value) })) : null)));
    factsNote.hidden = !s.measured.max && !s.measured.min;
    yearsTitle.textContent = tr("day.years.title", { date: fmtDayMonth(s.ms) });
    sinceTitle.textContent = tr("day.since.title", { y: s.year });
    drawYear(s);
    air.update(state.d, s.i, { t_max: v("t_max"), t_min: v("t_min"), wg_max: v("wg_max") }, tr("day.air.export", { date: fmtLongDate(s.ms) }));
    drawYears(s);
    drawSince(s);
    drawCard(s);
  }

  // ---------------------------------------------------------------- that year, day by day
  function drawYear(s) {
    const t = tokens();
    const c = clim.t_max;
    const days = Array.from({ length: 366 }, (_, k) => k + 1);
    const pts = [];
    for (let i = 0; i < ti.n; i++) if (ti.year[i] === s.year) pts.push([ti.doy[i], Number.isNaN(data.t_max[i]) ? null : +data.t_max[i].toFixed(1)]);
    yearLegend.replaceChildren(
      el("span", { class: "legend-item" }, el("i", { class: "key-line", style: `color:${t.series[1]}` }), tr("day.yearLine", { y: s.year })),
      el("span", { class: "legend-item" }, el("i", { class: "key-rect", style: `background:${alpha(t.series[0], 0.28)}` }),
        tr("day.yearBand", { a: meta.baseline[0], b: meta.baseline[1] })),
      el("span", { class: "legend-item" }, el("i", { class: "key-dot", style: `background:${t.text}` }), tr("day.years.yours")));
    const o = baseOption(t);
    o.grid = { left: 4, right: 10, top: 10, bottom: 4, containLabel: true };
    o.xAxis = { type: "value", min: 1, max: 367, axisLine: { lineStyle: { color: t.axis } }, axisTick: { show: false }, splitLine: { show: false },
      axisLabel: { color: t.text2, fontSize: 10, customValues: MONTH_STARTS, formatter: (d) => MONTHS[MONTH_STARTS.indexOf(d)] ?? "" } };
    o.yAxis = valueAxis(t, { scale: true, splitNumber: 3, axisLabel: { color: t.text2, fontSize: 10, formatter: "{value}°" } });
    o.series = [
      ...bandSeries(days, days.map((d) => +c.p10[d].toFixed(1)), days.map((d) => +c.p90[d].toFixed(1)), alpha(t.series[0], 0.28)),
      lineSeries("year", pts, t.series[1], { lineStyle: { width: 1.6, color: t.series[1] }, connectNulls: false, z: 3,
        markPoint: { symbol: "circle", symbolSize: 11, itemStyle: { color: t.text, borderColor: t.surface, borderWidth: 2 }, label: { show: false },
          data: Number.isNaN(data.t_max[s.i]) ? [] : [{ coord: [s.doy, +data.t_max[s.i].toFixed(1)] }] } }),
    ];
    o.tooltip.formatter = (params) => {
      const p = (Array.isArray(params) ? params : [params]).find((x) => x.seriesName === "year");
      if (!p || p.value[1] === null) return "";
      const d = p.value[0];
      const date = new Date(Date.UTC(2000, 0, d));
      return el("div", { class: "tt" }, el("div", { class: "tt-title" }, fmtLongDate(Date.UTC(s.year, date.getUTCMonth(), date.getUTCDate()))),
        el("div", { class: "tt-row" }, el("b", {}, `${fmtNum(p.value[1], 1)} °C`), el("span", {}, meta.byId.t_max.name.toLowerCase())),
        el("div", { class: "tt-row" }, el("b", {}, `${fmtNum(c.p10[d], 0)}–${fmtNum(c.p90[d], 0)} °C`), el("span", {}, tr("day.yearRange"))));
    };
    (window.echarts.getInstanceByDom(yearChart) || createChart(yearChart)).setOption(o, true);
  }

  // ---------------------------------------------------------------- every year on that date
  function drawYears(s = dayStats()) {
    const t = tokens();
    const id = state.v, meta_v = meta.byId[id];
    const isRain = id === "p_sum";
    const normal = clim[id].mean[s.doy];
    const rows = s.occ.map((o) => ({ year: o.year, value: data[id][o.i], mine: o.year === s.year, before: o.year < s.year }));
    const lim = Math.max(1, ...rows.map((r) => Math.abs(r.value - normal)).filter(Number.isFinite));
    const color = (r) => {
      if (r.before) return t.axis;
      if (isRain) return t.series[0];
      return t.div[Math.max(0, Math.min(6, Math.round(3 + ((r.value - normal) / lim) * 3)))];
    };
    yearsLegend.replaceChildren(
      el("span", { class: "legend-item" }, el("i", { class: "key-rect", style: `background:${t.axis}` }), tr("day.years.before")),
      el("span", { class: "legend-item" }, el("i", { class: "key-rect", style: `background:${isRain ? t.series[0] : t.div[6]}` }), tr("day.years.after")),
      el("span", { class: "legend-item" }, el("i", { class: "key-dash" }), tr("day.years.normal", { a: meta.baseline[0], b: meta.baseline[1] })));
    const o = baseOption(t);
    o.grid = { left: 8, right: 16, top: 26, bottom: 8, containLabel: true };
    o.xAxis = categoryAxis(t, rows.map((r) => String(r.year)), { axisLabel: { color: t.text2, fontSize: 11, interval: (k, y) => +y % 5 === 0 } });
    // Rain bars start at zero. Temperature bars start at the normal for the date
    // and go up or down from it, so their length is the difference from normal
    // (an axis cut at some arbitrary minimum would exaggerate it).
    const finite = rows.map((r) => r.value).filter(Number.isFinite);
    const lo = Math.floor((Math.min(normal, ...finite) - 1) / 5) * 5, hi = Math.ceil((Math.max(normal, ...finite) + 1) / 5) * 5;
    o.yAxis = valueAxis(t, { name: `${meta_v.name} (${meta_v.unit})`, nameTextStyle: { color: t.text2, fontSize: 12, align: "left" },
      ...(isRain ? { min: 0 } : { min: lo, max: hi }) });
    const top = (r) => (isRain ? r.value : Math.max(r.value, normal));
    o.series = [];
    if (!isRain) {
      o.series.push({ type: "bar", stack: "d", barCategoryGap: "22%", silent: true, tooltip: { show: false }, emphasis: { disabled: true },
        itemStyle: { color: "transparent" }, data: rows.map((r) => (Number.isNaN(r.value) ? null : +Math.min(r.value, normal).toFixed(2))) });
    }
    o.series.push({
      type: "bar", stack: isRain ? undefined : "d", barCategoryGap: "22%",
      data: rows.map((r) => ({ value: Number.isNaN(r.value) ? null : +(isRain ? r.value : Math.abs(r.value - normal)).toFixed(2),
        itemStyle: { color: color(r), borderColor: r.mine ? t.text : "transparent", borderWidth: r.mine ? 2 : 0 } })),
      markLine: { silent: true, symbol: "none", lineStyle: { color: t.text2, type: "dashed", width: 1 }, label: { show: false },
        data: [{ yAxis: +normal.toFixed(2) }] },
      markPoint: { symbol: "pin", symbolSize: 0, data: rows.filter((r) => r.mine && !Number.isNaN(r.value)).map((r) => ({
        coord: [String(r.year), top(r)], label: { show: true, formatter: tr("day.years.yours"), position: "top", distance: 6,
          color: t.text, fontSize: 11, fontWeight: 600 } })) },
    });
    o.tooltip = { ...o.tooltip, trigger: "item", formatter: (p) => {
      const r = rows[p.dataIndex];
      return el("div", { class: "tt" }, el("div", { class: "tt-title" }, fmtLongDate(Date.UTC(r.year, new Date(s.ms).getUTCMonth(), new Date(s.ms).getUTCDate()))),
        el("div", { class: "tt-row" }, el("b", {}, `${fmtNum(r.value, meta_v.decimals)} ${meta_v.unit}`), el("span", {}, meta_v.name.toLowerCase())),
        el("div", { class: "tt-row" }, el("b", {}, `${fmtSigned(r.value - normal, meta_v.decimals)} ${meta_v.unit}`), el("span", {}, tr("vsNormal"))));
    } };
    (window.echarts.getInstanceByDom(yearsChart) || createChart(yearsChart)).setOption(o, true);
  }

  // ---------------------------------------------------------------- since then
  function drawSince(s) {
    const t = tokens();
    const base = analysis.warming.baseline_mean.t_mean;
    const anom = annual.t_mean.map((x) => x - base);
    const lim = Math.max(...anom.map(Math.abs));
    const o = baseOption(t);
    o.grid = { left: 0, right: 0, top: 0, bottom: 22, containLabel: false };
    o.xAxis = categoryAxis(t, annual.year.map(String), { axisLine: { show: false },
      axisLabel: { color: t.text2, fontSize: 11, interval: (k, y) => +y % 10 === 0 || +y === s.year || k === annual.year.length - 1 } });
    o.yAxis = { type: "value", show: false, min: 0, max: 1 };
    o.series = [{ type: "bar", barWidth: "100%", barCategoryGap: 0, data: annual.year.map((y, k) => ({ value: 1,
      itemStyle: { color: t.div[Math.max(0, Math.min(6, Math.round(3 + (anom[k] / lim) * 3)))], opacity: y < s.year ? 0.22 : 1 } })) }];
    o.tooltip = { ...o.tooltip, trigger: "item", formatter: (p) => el("div", { class: "tt" }, el("div", { class: "tt-title" }, String(annual.year[p.dataIndex])),
      el("div", { class: "tt-row" }, el("b", {}, `${fmtNum(annual.t_mean[p.dataIndex], 1)} °C`), el("span", {}, meta.byId.t_mean.name.toLowerCase())),
      el("div", { class: "tt-row" }, el("b", {}, `${fmtSigned(anom[p.dataIndex], 2)} °C`), el("span", {}, tr("vsNormal")))) };
    (window.echarts.getInstanceByDom(sinceChart) || createChart(sinceChart)).setOption(o, true);
    if (s.year > lastFull) { sinceNote.textContent = tr("day.since.recent"); return; }
    const parts = [];
    if (lastFull - s.year >= MIN_YEARS_FOR_TREND) parts.push(tr("day.since.warming", { y: s.year, x: fmtNum((perDecade * (lastFull - s.year)) / 10, 1) }));
    parts.push(tr("day.since.hottest", { k: top10.filter((y) => y >= s.year).length, n: top10.length }));
    sinceNote.textContent = parts.join(" ");
  }

  // ---------------------------------------------------------------- the card
  async function drawCard(s) {
    const ctx = canvas.getContext("2d");
    const t = tokens();
    const C = { ...CARD, page: t.surface, text: t.text, text2: t.text2, link: t.accent, amber: t.series[1], div: t.div };
    const W = C.w, X = C.pad, inner = W - 2 * C.pad;
    const display = "Unbounded", ui = "'Bricolage Grotesque'", serif = "'Instrument Serif'";
    await Promise.all([`600 100px ${display}`, `500 40px ${display}`, `400 36px ${ui}`, `600 28px ${ui}`, `italic 400 54px ${serif}`]
      .map((f) => document.fonts.load(f).catch(() => null)));
    canvas.setAttribute("aria-label", tr("day.share.alt", { date: fmtLongDate(s.ms) }));

    ctx.fillStyle = C.page; ctx.fillRect(0, 0, W, C.h);
    // header
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = C.text; ctx.font = `600 34px ${display}`; ctx.fillText("Clima SCZ", X, X + 30);
    ctx.fillStyle = C.text2; ctx.font = `400 30px ${ui}`; ctx.textAlign = "right"; ctx.fillText("Santa Cruz de la Sierra", W - X, X + 28);
    ctx.textAlign = "left";
    // date
    let y = 250;
    ctx.fillStyle = C.text2; ctx.font = `italic 400 54px ${serif}`;
    ctx.fillText(new Date(s.ms).toLocaleDateString(locale, { weekday: "long", timeZone: "UTC" }), X, y);
    ctx.fillStyle = C.text; ctx.font = `600 100px ${display}`;
    y += 112; ctx.fillText(fmtDayMonth(s.ms), X, y, inner);
    y += 112; ctx.fillText(tr("day.card.year", { y: s.year }), X, y, inner);
    // summary
    ctx.font = `400 38px ${ui}`; ctx.fillStyle = C.text;
    y += 84;
    for (const line of wrap(ctx, tr("day.summary", { temp: tr(`day.temp.${s.temp}`), rain: tr(`day.rain.${s.rain}`), wind: s.dir }), inner)) {
      ctx.fillText(line, X, y); y += 50;
    }
    // three numbers
    y += 40;
    const colW = inner / 3;
    const nums = [[tr("day.f.tmax"), `${fmtNum(data.t_max[s.i], 0)}°`], [tr("day.f.tmin"), `${fmtNum(data.t_min[s.i], 0)}°`],
      [tr("day.f.rain"), `${fmtNum(data.p_sum[s.i], data.p_sum[s.i] < 10 ? 1 : 0)} mm`]];
    nums.forEach(([label, value], k) => {
      const x = X + k * colW;
      ctx.fillStyle = C.text2; ctx.font = `600 28px ${ui}`; ctx.fillText(label, x, y);
      ctx.fillStyle = C.text; ctx.font = `500 ${value.length > 6 ? 56 : 80}px ${display}`; ctx.fillText(value, x, y + 88, colW - 20);
    });
    y += 88;
    const { max, min } = s.measured;
    if (max) {
      y += 62; ctx.fillStyle = t.series[max.slot];
      ctx.beginPath(); ctx.arc(X + 8, y - 10, 8, 0, 2 * Math.PI); ctx.fill();
      ctx.fillStyle = C.text; ctx.font = `400 32px ${ui}`;
      ctx.fillText(tr("day.card.read", { name: max.name, max: reading(max.value), min: min?.name === max.name ? reading(min.value) : "" }), X + 28, y, inner - 28);
    }
    if (s.surazo) {
      y += 56; ctx.fillStyle = C.amber; ctx.font = `600 28px ${ui}`;
      for (const line of wrap(ctx, s.surazo, inner).slice(0, 2)) { ctx.fillText(line, X, y); y += 38; }
    }
    // stripes from that year
    const since = annual.year.filter((yy) => yy >= s.year);
    const years = since.length >= 2 ? since : annual.year; // too recent: show the whole record
    const stripesTop = C.h - 330, stripesH = 150;
    if (years.length >= 2) {
      const base = analysis.warming.baseline_mean.t_mean;
      const anomAll = annual.t_mean.map((x) => x - base);
      const lim = Math.max(...anomAll.map(Math.abs));
      const w = inner / years.length;
      years.forEach((yy, k) => {
        const a = anomAll[annual.year.indexOf(yy)];
        ctx.fillStyle = C.div[Math.max(0, Math.min(6, Math.round(3 + (a / lim) * 3)))];
        ctx.fillRect(X + k * w, stripesTop, Math.ceil(w) + 0.5, stripesH);
      });
      ctx.fillStyle = C.text2; ctx.font = `600 26px ${ui}`;
      ctx.fillText(tr("day.card.stripes", { a: years[0], b: years[years.length - 1] }), X, stripesTop - 18);
      if (lastFull - s.year >= MIN_YEARS_FOR_TREND) {
        ctx.fillStyle = C.text; ctx.font = `400 30px ${ui}`;
        ctx.fillText(tr("day.card.since", { x: fmtNum((perDecade * (lastFull - s.year)) / 10, 1) }), X, stripesTop + stripesH + 46);
      }
    }
    // footer: the address and the data credit (Open-Meteo asks for attribution)
    ctx.font = `600 26px ${ui}`; ctx.fillStyle = C.link;
    ctx.fillText("duranishhh.github.io/clima-scz", X, C.h - X + 6);
    ctx.font = `400 22px ${ui}`; ctx.fillStyle = C.text2; ctx.textAlign = "right";
    ctx.fillText(tr(max ? "day.card.dataRead" : "day.card.data"), W - X, C.h - X + 6);
    ctx.textAlign = "left";
  }

  update();
}

/** The reports of the airports round to whole degrees, except some: 25, 41,3. */
const reading = (x) => fmtNum(x, Number.isInteger(x) ? 0 : 1);

/** Split text into lines that fit maxWidth with the context's current font. */
function wrap(ctx, text, maxWidth) {
  const lines = [];
  let line = "";
  for (const word of text.split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > maxWidth && line) { lines.push(line); line = word; } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}
