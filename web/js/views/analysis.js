// Analysis: the portal's own reading of the data, chapter by chapter.
// Every number comes from data/analysis.json (rebuilt with each update), and
// sentences that state a trend adapt to whether it is statistically significant.
// The sentences live in the catalogs (i18n/*/analysis.js) as functions, so each
// language owns its grammar; this file only picks and formats the figures.

import { LINKS } from "../config.js";
import { weatherIcon } from "../weather-icons.js";
import { applyCompass } from "../compass.js";
import {
  alpha, axisTooltip, baseOption, categoryAxis, chartFooter, createChart, lineSeries, refLine, tableView, tokens, valueAxis,
} from "../charts.js";
import { DIRS, MONTHS, MONTHS_LONG, fmtDayMonth, fmtInt, fmtLongDate, fmtNum, fmtSigned, listJoin, loadJSON } from "../data.js";
import { passage } from "../figures.js";
import { t as tr } from "../i18n.js";
import { el, segmented } from "../ui.js";

const N = fmtNum;
const pval = (p) => tr("an.pval", { p: N(p, 3), small: p < 0.001 });
const pct = (v) => tr("an.pct", { v });
const isoMs = (iso) => Date.parse(`${iso}T00:00:00Z`);
const cap = (s) => `${s[0].toUpperCase()}${s.slice(1)}`;
const isTrend = (q) => q.seriesName === tr("trend");

/** A trend as the predicate of a sentence; `kind` picks the verbs that fit its subject (see the catalogs). */
function trendText(trend, unit, kind, decimals = 2) {
  if (!trend) return tr("an.trend", { kind, dir: "nodata" });
  const sig = trend.significant;
  return tr("an.trend", { kind, unit, p: pval(trend.p), dir: !sig ? "flat" : trend.per_decade > 0 ? "up" : "down",
    value: sig ? N(Math.abs(trend.per_decade), decimals) : fmtSigned(trend.per_decade, decimals) });
}

/** "up", "down" or "flat" (no significant trend). */
function direction(trend) { return !trend.significant ? "flat" : trend.per_decade > 0 ? "up" : "down"; }

function finding(iconName, value, label) {
  return el("div", { class: "finding" }, weatherIcon(iconName, { size: 50, cls: "finding-icon" }), el("strong", {}, value), el("span", {}, label));
}

const CHAPTER_ICON = { calor: "thermometer-warmer", lluvia: "rain", surazos: "wind", viento: "compass", sol: "clear-day", suelo: "humidity",
  validacion: "barometer", humo: "smoke", resumen: "horizon" };

function chapter(id, num, title, ...content) {
  return el("section", { class: "chapter", id },
    el("header", { class: "chapter-head" }, weatherIcon(CHAPTER_ICON[id], { size: 84 }),
      el("div", {}, el("div", { class: "chapter-num" }, num), el("h2", {}, title))), ...content);
}

function p(...parts) { return el("p", {}, ...parts); }

function chartCard(title, sub, height, legendItems = null) {
  const node = el("div", { class: "chart", style: `height:${Math.round(height * 0.86)}px` });
  const card = el("figure", { class: "card", style: "margin:20px 0" },
    el("h3", {}, title), sub ? el("p", { class: "card-sub" }, sub) : null, legendItems ? el("div", { class: "legend" }, ...legendItems) : null, node);
  return { card, node };
}

function legendLine(color, label, dash = false) {
  return el("span", { class: "legend-item" }, dash ? el("i", { class: "key-dash" }) : el("i", { class: "key-line", style: `color:${color}` }), label);
}
function legendRect(color, label) {
  return el("span", { class: "legend-item" }, el("i", { class: "key-rect", style: `background:${color}` }), label);
}

function trendSeries(t, years, trend, decimals = 2) {
  return { name: tr("trend"), type: "line", data: years.map((y) => +(trend.intercept + trend.slope * y).toFixed(decimals)), symbol: "none",
    silent: true, lineStyle: { color: t.text2, type: [6, 4], width: 1.5 }, z: 5 };
}

/** Annual bars with a dashed trend line, the portal's most repeated chart. */
function barsWithTrend(node, t, years, values, trend, color, unit, decimals = 0, label = "") {
  const ch = createChart(node);
  const o = baseOption(t);
  o.xAxis = categoryAxis(t, years.map(String));
  o.yAxis = valueAxis(t, { scale: false, min: 0, axisLabel: { color: t.text2, fontSize: 11, formatter: (x) => `${N(x, 0)}${unit ? ` ${unit}` : ""}` } });
  o.series = [{ name: label, type: "bar", data: values, barMaxWidth: 24, itemStyle: { color, borderRadius: [4, 4, 0, 0] } }];
  if (trend) o.series.push(trendSeries(t, years, trend, 1));
  o.tooltip.formatter = axisTooltip({ res: "year", rows: (list) => list.map((q) => ({ color: isTrend(q) ? t.text2 : color,
    dash: isTrend(q), value: `${N(q.value, decimals)}${unit ? ` ${unit}` : ""}`, label: isTrend(q) ? tr("trend.lower") : label })) });
  ch.setOption(o);
}

// ==================================================================
export async function render(root, meta) {
  const a = await loadJSON("analysis.json");
  const t = tokens();
  const [y0, y1] = a.years;
  const base = `${a.baseline[0]}–${a.baseline[1]}`;
  const W = a.warming, R = a.rain, S = a.surazos, V = a.wind, U = a.sun, L = a.soil;
  const tm = W.trend.t_mean, tx = W.trend.t_max, tn = W.trend.t_min;
  const ex = W.extremes;
  const airports = a.validation?.stations; // what the airport thermometers say (analysis/validation.py)
  const vv = airports?.viru_viru.variables;
  const gauge = a.validation?.rain;          // and the official rain gauge
  const surazoSeason = peakMonths(S.by_month);
  const art = el("article", { class: "article" });
  root.append(art);

  // ---------------------------------------------------------------- intro
  art.append(el("div", { class: "page-head", style: "max-width:none" },
    el("h1", {}, tr("an.title")),
    el("p", {}, tr("an.lead", { years: y1 - y0 + 1, y0, y1 }), " ", tr("an.article.before"), el("a", { href: LINKS.article, rel: "noopener" }, tr("an.article.link")), ".")),
  el("div", { class: "findings" },
    finding("thermometer-warmer", `${fmtSigned(tm.total, 1)} °C`, tr("an.find.temp", { a: tm.from, b: tm.to })),
    finding("starry-night", `${N(ex.first_decade.tn90p, 0)} → ${N(ex.last_decade.tn90p, 0)}`, tr("an.find.nights", { a: ex.first_label, b: ex.last_label })),
    finding("clear-day", `${N(a.hot_days.first.mean, 0)} → ${N(a.hot_days.last.mean, 0)}`, tr("an.find.hot", { limit: a.hot_days.limit, a: a.hot_days.first, b: a.hot_days.last })),
    finding("raindrops", tr("an.find.rain", { dir: direction(gauge.gauge_trend) }), tr("an.find.rainLabel", { a: gauge.from, b: gauge.to })),
    finding("wind", tr("an.find.surazos", { n: N(S.mean_per_year, 0) }), tr("an.find.surazosLabel", { season: surazoSeason })),
    finding("smoke", tr("an.find.smoke", { hours: fmtInt(a.smoke.top[0].hours) }), tr("an.find.smokeLabel", { year: a.smoke.top[0].year }))),
  el("nav", { class: "toc", "aria-label": tr("an.toc") },
    ...["calor", "lluvia", "surazos", "viento", "sol", "suelo", "validacion", "humo", "resumen"]
      .map((id) => el("a", { href: "#/analisis", onclick: (e) => { e.preventDefault(); document.getElementById(id)?.scrollIntoView({ behavior: "smooth" }); } },
        tr(`an.toc.${id}`)))));

  const draws = [];

  // ================================================================ 1. warming
  {
    const seasons = Object.fromEntries(W.season_trend.map((s) => [s.season, s]));
    const dryWarm = seasons.seca?.t_max?.per_decade ?? NaN;
    const wetWarm = seasons.lluviosa?.t_max?.per_decade ?? NaN;
    const top3 = W.hottest_years.slice(0, 3).map((h) => h.year);
    const decades = W.decades;
    const c1 = chartCard(tr("an.ch1.annualMean"), tr("an.ch1.c1.sub", { base, mean: N(W.baseline_mean.t_mean, 1) }), 300,
      [legendLine(t.series[0], tr("an.ch1.annualMean")), legendLine(t.text2, tr("trend"), true)]);
    const c2 = chartCard(tr("an.ch1.c2.title"), tr("an.ch1.c2.sub", { base }), 280,
      [legendRect(t.series[1], tr("an.ch1.warmNights")), legendLine(t.text2, tr("trend"), true)]);
    const H = a.hot_days; // measured: a fixed limit makes no sense with ERA5's cooler highs
    const c3 = chartCard(tr("an.ch1.c3.title", { limit: H.limit }), tr("an.ch1.c3.sub"), 270,
      [legendRect(t.series[5], tr("an.ch1.hotDays")), legendLine(t.text2, tr("trend"), true)]);
    art.append(chapter("calor", tr("an.chapter", { n: 1 }), tr("an.ch1.title", { warming: tm.significant && tm.per_decade > 0 }),
      passage({ left: "helado" }, p(tr("an.ch1.p1", { trend: trendText(tm, "°C", "rose"), from: tm.from, to: tm.to, sig: tm.significant, total: fmtSigned(tm.total, 1),
        warmer: decades.every((d, k) => k === 0 || d.t_mean > decades[k - 1].t_mean),
        decades: listJoin(decades.map((d, k) => tr("an.ch1.decade", { value: N(d.t_mean, 1), decade: d.decade, first: k === 0 }))),
        top3: listJoin(top3) })),
      c1.card),
      passage({ right: "ventilador", left: "buho" }, p(tr("an.ch1.p2", { tx: trendText(tx, "°C", "rise"), tn: trendText(tn, "°C", "rise") }),
        Number.isFinite(dryWarm) && Number.isFinite(wetWarm) && Math.abs(dryWarm - wetWarm) >= 0.05
          ? tr("an.ch1.seasons", { dryFaster: dryWarm > wetWarm, dry: fmtSigned(dryWarm, 2), wet: fmtSigned(wetWarm, 2) }) : "",
        vv ? tr("an.ch1.txCheck", { from: vv.t_max.trend.year[0], agree: agree(vv.t_max) }) : ""),
      p(tr("an.ch1.p3", { base, first: ex.first_label, last: ex.last_label, warm0: N(ex.first_decade.tn90p, 0), warm1: N(ex.last_decade.tn90p, 0),
        cold0: N(ex.first_decade.tn10p, 0), cold1: N(ex.last_decade.tn10p, 0), hot0: N(ex.first_decade.tx90p, 0), hot1: N(ex.last_decade.tx90p, 0) })),
      c2.card),
      passage({ left: "termometro" }, p(tr("an.ch1.hot", { limit: H.limit, a: H.first, first: N(H.first.mean, 0), b: H.last, last: N(H.last.mean, 0), year: H.max.year, days: H.max.days })),
        c3.card)));
    draws.push(() => {
      barsWithTrend(c3.node, t, H.year, H.days, H.trend, t.series[5], "", 0, tr("an.ch1.hotLower", { limit: H.limit }));
      c3.card.append(chartFooter({ note: tr("an.ch7.source"), onTable: () => tableView([tr("col.year"), tr("an.ch1.col.hotMeasured", { limit: H.limit })], H.year.map((y, k) => [String(y), String(H.days[k])])) }));
      const ch = createChart(c1.node);
      const o = baseOption(t);
      const yrs = W.annual.year;
      o.xAxis = categoryAxis(t, yrs.map(String));
      o.yAxis = valueAxis(t, { axisLabel: { color: t.text2, fontSize: 11, formatter: "{value} °C" } });
      o.series = [lineSeries(tr("an.ch1.meanTemp"), W.annual.t_mean, t.series[0], { showSymbol: true, symbolSize: 6, markLine: refLine(W.baseline_mean.t_mean, base, t) }),
        trendSeries(t, yrs, tm)];
      o.tooltip.formatter = axisTooltip({ res: "year", rows: (list) => list.map((q) => ({ color: isTrend(q) ? t.text2 : t.series[0],
        dash: isTrend(q), value: `${N(q.value, 2)} °C`,
        label: isTrend(q) ? tr("trend.lower") : tr("an.anomaly", { v: fmtSigned(q.value - W.baseline_mean.t_mean, 2) }) })) });
      ch.setOption(o);
      c1.card.append(chartFooter({ onTable: () => tableView([tr("col.year"), tr("an.ch1.col.mean"), tr("an.ch1.col.max"), tr("an.ch1.col.min")],
        yrs.map((y, k) => [String(y), N(W.annual.t_mean[k], 2), N(W.annual.t_max[k], 2), N(W.annual.t_min[k], 2)])) }));

      barsWithTrend(c2.node, t, ex.year, ex.tn90p, ex.trend.tn90p, t.series[1], "", 0, tr("an.ch1.warmNightsLower"));
      c2.card.append(chartFooter({ onTable: () => tableView([tr("col.year"), tr("an.ch1.warmNights"), tr("an.ch1.col.cold"), tr("an.ch1.col.hot")],
        ex.year.map((y, k) => [String(y), String(ex.tn90p[k]), String(ex.tn10p[k]), String(ex.tx90p[k])])) }));
    });
  }

  // ================================================================ 2. rain
  {
    // the model against what was collected: ERA5 falls short of the gauge, and more so every decade
    const [ERA5, , GAUGE] = t.series; // El Trompillo keeps its colour of chapter 7
    const era5Rain = legendRect(ERA5, tr("an.ch2.era5")), gaugeRain = legendLine(GAUGE, tr("an.ch2.gauge"));
    const c1 = chartCard(tr("an.ch2.c1.title"), tr("an.ch2.c1.sub", { base }), 280, [era5Rain, gaugeRain]);
    const c2 = chartCard(tr("an.ch2.c2.title"), tr("an.ch2.c2.sub", { from: gauge.from }), 280, [era5Rain.cloneNode(true), gaugeRain.cloneNode(true)]);
    const normal = gauge.monthly_normal;
    const ranked = normal.map((v, k) => [v, k]).sort((x, y) => y[0] - x[0]);
    const wetShare = [10, 11, 0, 1, 2].reduce((sum, m) => sum + normal[m], 0) / gauge.normal_total;
    const years = gauge.annual.year.map((y, k) => [gauge.annual.gauge[k], y]).sort((x, y) => y[0] - x[0]);
    const [first, last] = [gauge.periods[0], gauge.periods.at(-1)];
    const short = (q) => N(100 * (1 - q.ratio), 0);
    art.append(chapter("lluvia", tr("an.chapter", { n: 2 }), tr("an.ch2.title"),
      passage({ right: "nube" }, p(tr("an.ch2.p1", { total: fmtInt(gauge.normal_total), share: N(wetShare * 100, 0), wettest: cap(MONTHS_LONG[ranked[0][1]]), wetMm: N(ranked[0][0], 0),
        driest: MONTHS_LONG[ranked[11][1]], dryMm: N(ranked[11][0], 0), era5: fmtInt(R.normal_total) })),
      c1.card),
      passage({ left: "botas" }, p(tr("an.ch2.p2", { era5: trendText(R.trend, "mm", "grow", 0), since: R.trend.from, from: gauge.from, to: gauge.to,
        measured: trendText(gauge.gauge_trend, "mm", "grow", 0), confirmed: direction(gauge.gauge_trend) === direction(gauge.era5_trend) })),
      p(tr("an.ch2.p3", { from: first.from, to: first.to, before: short(first), since: last.from, after: short(last), viruBefore: short(gauge.viru_viru[0]), viruAfter: short(gauge.viru_viru.at(-1)) })),
      c2.card),
      passage({ right: "rana" }, p(tr("an.ch2.p4", { wetYear: years[0][1], wetTotal: fmtInt(years[0][0]), dryYear: years.at(-1)[1], dryTotal: fmtInt(years.at(-1)[0]) }),
        R.onset.median_doy ? tr("an.ch2.onset", { date: fmtDayMonth(Date.UTC(2001, 0, R.onset.median_doy)) }) : ""),
      p(tr("an.ch2.use"), " ", el("a", { href: "#/explorar?v=p_sum.b.0,vv_p_sum.p.1&r=mes&p=all" }, tr("an.ch2.try")), "."),
      el("p", { class: "note" }, tr("an.ch2.correction")))));
    draws.push(() => {
      const ch = createChart(c1.node);
      const o = baseOption(t);
      o.xAxis = categoryAxis(t, MONTHS);
      o.yAxis = valueAxis(t, { scale: false, min: 0, axisLabel: { color: t.text2, fontSize: 11, formatter: "{value} mm" } });
      o.series = [{ name: "ERA5", type: "bar", data: R.monthly_normal, barMaxWidth: 24, itemStyle: { color: ERA5, borderRadius: [4, 4, 0, 0] } },
        lineSeries(tr("an.ch2.gaugeShort"), normal, GAUGE, { showSymbol: true, symbolSize: 8 })];
      o.tooltip.formatter = titled(axisTooltip({ rows: (list) => list.map((q) => ({ color: q.seriesIndex ? GAUGE : ERA5, value: `${N(q.value, 0)} mm`, label: q.seriesName })) }),
        (list) => MONTHS_LONG[list[0].dataIndex]);
      ch.setOption(o);
      c1.card.append(chartFooter({ note: tr("an.ch2.source"), onTable: () => tableView([tr("an.col.month"), tr("an.ch2.col.era5"), tr("an.ch2.col.p10"), tr("an.ch2.col.p90"), tr("an.ch2.col.gauge")],
        MONTHS_LONG.map((m, k) => [m, N(R.monthly_normal[k], 0), N(R.monthly_p10[k], 0), N(R.monthly_p90[k], 0), N(normal[k], 0)])) }));

      const yrs = R.annual.year, measured = yrs.map((y) => gauge.annual.gauge[gauge.annual.year.indexOf(y)] ?? null);
      const o2 = baseOption(t);
      o2.xAxis = categoryAxis(t, yrs.map(String));
      o2.yAxis = valueAxis(t, { scale: false, min: 0, axisLabel: { color: t.text2, fontSize: 11, formatter: "{value} mm" } });
      o2.series = [{ name: "ERA5", type: "bar", data: R.annual.total, barMaxWidth: 24, itemStyle: { color: ERA5, borderRadius: [4, 4, 0, 0] } },
        lineSeries(tr("an.ch2.gaugeShort"), measured, GAUGE, { showSymbol: true, symbolSize: 6 })];
      o2.tooltip.formatter = axisTooltip({ res: "year", rows: (list) => list.filter((q) => q.value != null).map((q) => ({ color: q.seriesIndex ? GAUGE : ERA5,
        value: `${N(q.value, 0)} mm`, label: q.seriesName })) });
      createChart(c2.node).setOption(o2);
      c2.card.append(chartFooter({ note: tr("an.ch2.source"), onTable: () => tableView([tr("col.year"), tr("an.ch2.col.era5"), tr("an.ch2.col.gauge"), tr("an.ch2.col.spell"), tr("an.ch2.col.rx1day")],
        yrs.map((y, k) => [String(y), N(R.annual.total[k], 0), measured[k] == null ? "" : N(measured[k], 0), String(R.dry_spell.longest[k]), N(R.rx1day.value[k], 0)])) }));
    });
  }

  // ================================================================ 3. surazos
  {
    const def = S.definition;
    const peak = S.by_month.map((v, k) => [v, k]).sort((x, y) => y[0] - x[0]).slice(0, 3).map(([, k]) => k).sort((x, y) => x - y).map((k) => MONTHS_LONG[k]);
    const c1 = chartCard(tr("an.ch3.c1.title"), tr("an.ch3.c1.sub", { y0, y1, n: fmtInt(S.count) }), 240);
    const c2 = chartCard(tr("an.ch3.c2.title"), tr("an.ch3.c2.sub"), 260,
      [legendLine(t.series[1], tr("an.max")), legendLine(t.series[0], tr("an.mean")), legendLine(t.series[2], tr("an.min"))]);
    const c3 = chartCard(tr("an.ch3.c3.title"), tr("an.ch3.c3.sub"), 220);
    art.append(chapter("surazos", tr("an.chapter", { n: 3 }), tr("an.ch3.title"),
      passage({ left: "palmera" }, p(tr("an.ch3.p1")),
      p(tr("an.ch3.p2", { drop: N(def.t_drop, 0), rise: N(def.p_rise, 0), perYear: N(S.mean_per_year, 1), peak: listJoin(peak), meanDrop: N(S.mean_drop, 1) })),
      c1.card),
      passage({ right: "taza" }, c2.card),
      passage({ left: "gato" }, p(tr("an.ch3.p3", { trend: trendText(S.trend, tr("an.unit.perYear"), "grow", 2), first: N(S.first_decade, 1), last: N(S.last_decade, 1) })),
      tableView([tr("an.ch3.col.date"), tr("an.ch3.col.before"), tr("an.ch3.col.after"), tr("an.ch3.col.drop"), tr("an.ch3.col.min")],
        S.strongest.map((e) => [fmtLongDate(isoMs(e.date)), N(e.t_before, 1), N(e.t_after, 1), N(e.drop, 1), N(e.t_min, 1)])),
      c3.card)));
    draws.push(() => {
      const ch = createChart(c1.node);
      const o = baseOption(t);
      o.xAxis = categoryAxis(t, MONTHS);
      o.yAxis = valueAxis(t, { scale: false, min: 0 });
      o.series = [{ name: tr("an.ch3.series"), type: "bar", data: S.by_month, barMaxWidth: 24, itemStyle: { color: t.series[0], borderRadius: [4, 4, 0, 0] } }];
      o.tooltip.formatter = titled(axisTooltip({ rows: (list) => list.map((q) => ({ color: t.series[0], value: String(q.value), label: tr("an.ch3.seriesLower") })) }),
        (list) => MONTHS_LONG[list[0].dataIndex]);
      ch.setOption(o);

      const comp = S.composite;
      const arrival = tr("an.ch3.arrival");
      const days = comp.offset.map((d) => (d === 0 ? arrival : d > 0 ? `+${d}` : String(d)));
      const dayTitle = (list) => (list[0].axisValue === arrival ? tr("an.ch3.arrivalDay") : tr("an.ch3.day", { d: list[0].axisValue }));
      const ch2 = createChart(c2.node);
      const o2 = baseOption(t);
      o2.xAxis = categoryAxis(t, days, { boundaryGap: false });
      o2.yAxis = valueAxis(t, { axisLabel: { color: t.text2, fontSize: 11, formatter: "{value} °C" } });
      o2.series = [lineSeries(tr("an.max"), comp.t_max, t.series[1], { showSymbol: true, symbolSize: 7 }),
        lineSeries(tr("an.mean"), comp.t_mean, t.series[0], { showSymbol: true, symbolSize: 7 }),
        lineSeries(tr("an.min"), comp.t_min, t.series[2], { showSymbol: true, symbolSize: 7 })];
      o2.tooltip.formatter = titled(axisTooltip({ rows: (list) => list.map((q) => ({ color: [t.series[1], t.series[0], t.series[2]][q.seriesIndex],
        value: `${N(q.value, 1)} °C`, label: q.seriesName.toLowerCase() })) }), dayTitle);
      ch2.setOption(o2);

      const ch3 = createChart(c3.node);
      const o3 = baseOption(t);
      o3.xAxis = categoryAxis(t, days, { boundaryGap: false });
      o3.yAxis = valueAxis(t, { axisLabel: { color: t.text2, fontSize: 11, formatter: "{value} hPa" } });
      o3.series = [lineSeries(tr("an.ch3.pressure"), comp.pmsl_mean, t.series[0], { showSymbol: true, symbolSize: 7 })];
      o3.tooltip.formatter = titled(axisTooltip({ rows: (list) => list.map((q) => ({ color: t.series[0], value: `${N(q.value, 1)} hPa`,
        label: tr("an.ch3.meanPressure") })) }), dayTitle);
      ch3.setOption(o3);
    });
  }

  // ================================================================ 4. wind
  {
    const rose = await loadJSON("windrose.json");
    const c1 = chartCard(tr("an.ch4.c1.title"), tr("an.ch4.c1.sub"), 440,
      [legendRect(t.series[0], tr("season.rainy")), legendRect(t.series[1], tr("season.dry"))]);
    const ss = V.seasons;
    art.append(chapter("viento", tr("an.chapter", { n: 4 }), tr("an.ch4.title"),
      passage({ right: "volantin", left: "molinete" }, p(tr("an.ch4.p1", { north: N(ss.lluviosa.north * 100, 0), south: N(ss.lluviosa.south * 100, 0), drySouth: N(ss.seca.south * 100, 0),
        wetSpeed: N(ss.lluviosa.speed, 0), drySpeed: N(ss.seca.speed, 0), gust: N(V.max_gust.value, 0), gustDate: fmtLongDate(isoMs(V.max_gust.date)) })),
      c1.card,
      p(tr("an.ch4.p2", { trend: trendText(V.speed_trend, "km/h", "grow", 2) })))));
    draws.push(() => {
      const ch = createChart(c1.node);
      const o = baseOption(t);
      const share = (months) => {
        const tot = new Array(16).fill(0); let all = 0;
        for (const m of months) rose.hours[m - 1].forEach((row, s) => row.forEach((c) => { tot[s] += c; all += c; }));
        return tot.map((x) => +((x / all) * 100).toFixed(1));
      };
      const wet = share([11, 12, 1, 2, 3]), dry = share([5, 6, 7, 8, 9]);
      o.angleAxis = { type: "category", data: DIRS, startAngle: 90 + 11.25 };
      o.series = [
        { name: tr("an.ch4.rainy"), type: "bar", coordinateSystem: "polar", data: wet, barGap: "0%", itemStyle: { color: t.series[0], borderColor: t.surface, borderWidth: 1 } },
        { name: tr("an.ch4.dry"), type: "bar", coordinateSystem: "polar", data: dry, itemStyle: { color: t.series[1], borderColor: t.surface, borderWidth: 1 } }];
      applyCompass(o, t, { max: Math.max(...wet, ...dry), unit: " %", radius: "74%", all16: true });
      o.tooltip = { ...o.tooltip, trigger: "axis", axisPointer: { type: "shadow" } };
      o.tooltip.formatter = titled(axisTooltip({ rows: (list) => list.filter((q) => q.seriesType === "bar").map((q) => ({ color: t.series[q.seriesIndex],
        value: pct(N(q.value, 1)), label: q.seriesName.toLowerCase() })) }), (list) => tr("an.ch4.from", { dir: list[0].name }));
      ch.setOption(o);
      c1.card.append(chartFooter({ onTable: () => tableView([tr("an.ch4.col.dir"), tr("an.ch4.col.rainy"), tr("an.ch4.col.dry")],
        DIRS.map((d, k) => [d, N(wet[k], 1), N(dry[k], 1)])) }));
    });
  }

  // ================================================================ 5. sun
  {
    const c1 = chartCard(tr("an.ch5.c1.title"), tr("an.ch5.c1.sub", { base }), 260);
    const best = U.best_month - 1, worst = U.worst_month - 1;
    const clearest = U.monthly_cloud.indexOf(Math.min(...U.monthly_cloud));
    art.append(chapter("sol", tr("an.chapter", { n: 5 }), tr("an.ch5.title"),
      passage({ left: "sol", right: "panel" }, p(tr("an.ch5.p1", { day: N(U.annual_sw, 1), year: N(U.annual_sw_total, 0) })),
      p(tr("an.ch5.p2", { best: MONTHS_LONG[best], bestSw: N(U.monthly_sw[best], 1), bestCloud: N(U.monthly_cloud[best], 0),
        clearest: cap(MONTHS_LONG[clearest]), clearCloud: N(U.monthly_cloud[clearest], 0), clearSw: N(U.monthly_sw[clearest], 1),
        worst: MONTHS_LONG[worst], worstSw: N(U.monthly_sw[worst], 1) })),
      c1.card)));
    draws.push(() => {
      const ch = createChart(c1.node);
      const o = baseOption(t);
      o.xAxis = categoryAxis(t, MONTHS);
      o.yAxis = valueAxis(t, { scale: false, min: 0, name: "kWh/m²" });
      o.grid = { ...o.grid, top: 30 }; // room for the unit above the axis
      o.series = [{ name: tr("an.ch5.radiation"), type: "bar", data: U.monthly_sw, barMaxWidth: 24, itemStyle: { color: t.series[3], borderRadius: [4, 4, 0, 0] } }];
      o.tooltip.formatter = titled(axisTooltip({ rows: (list) => list.map((q) => ({ color: t.series[3], value: `${N(q.value, 2)} kWh/m²`,
        label: tr("an.ch5.tip", { cloud: N(U.monthly_cloud[q.dataIndex], 0) }) })) }), (list) => MONTHS_LONG[list[0].dataIndex]);
      ch.setOption(o);
      c1.card.append(chartFooter({ onTable: () => tableView([tr("an.col.month"), tr("an.ch5.col.sw"), tr("an.ch5.col.kt"), tr("an.ch5.col.cloud")],
        MONTHS_LONG.map((m, k) => [m, N(U.monthly_sw[k], 2), N(U.monthly_kt[k], 2), N(U.monthly_cloud[k], 0)])) }));
    });
  }

  // ================================================================ 6. water and soil
  {
    const lt = L.trend;
    const recentDry = L.driest_years.filter((d) => d.year >= y1 - 9).length;
    const c1 = chartCard(tr("an.ch6.c1.title"), tr("an.ch6.c1.sub"), 280,
      [legendLine(t.series[0], tr("an.ch6.rain")), legendLine(t.series[2], tr("an.ch6.gauge")), legendLine(t.series[1], tr("an.ch6.et0"))]);
    const c2 = chartCard(tr("an.ch6.c2.title"), tr("an.ch6.c2.sub"), 260,
      [legendLine(t.series[0], tr("an.ch6.soil")), legendLine(t.text2, tr("trend"), true)]);
    art.append(chapter("suelo", tr("an.chapter", { n: 6 }), tr("an.ch6.title"),
      passage({ right: "regadera" }, p(tr("an.ch6.p1", { et0: N(L.normal_et0, 0), more: L.normal_et0 > gauge.normal_total, trend: trendText(lt.et0, "mm", "grow", 0), vpd: trendText(lt.vpd_mean, "kPa", "grow", 3) })),
      c1.card),
      passage({ left: "cactus", right: "tractor" }, p(tr("an.ch6.p2", { trend: trendText(lt.wbal, "mm", "balance", 0), sig: lt.wbal.significant, diff: N(Math.abs(lt.wbal.total), 0),
        less: lt.wbal.total < 0, from: lt.wbal.from }),
        tr("an.ch6.soilTrend", { trend: trendText(lt.sm_dry_season, "m³/m³", "grow", 3) }),
        tr("an.ch6.driest", { years: listJoin(L.driest_years.map((d) => d.year).sort()), recent: recentDry })),
      c2.card,
      p(tr("an.ch6.check", { era: N(vv.vpd_mean.trend.era5_trend.per_decade, 2), st: N(vv.vpd_mean.trend.station_trend.per_decade, 2), less: N(100 * (1 - gauge.ratio), 0) })))));
    draws.push(() => {
      const ch = createChart(c1.node);
      const o = baseOption(t);
      const yrs = L.annual.year;
      o.xAxis = categoryAxis(t, yrs.map(String));
      o.yAxis = valueAxis(t, { axisLabel: { color: t.text2, fontSize: 11, formatter: "{value} mm" } });
      const measured = yrs.map((y) => gauge.annual.gauge[gauge.annual.year.indexOf(y)] ?? null);
      const lines = [[tr("an.ch6.rain"), R.annual.total, t.series[0]], [tr("an.ch6.gauge"), measured, t.series[2]], [tr("an.ch6.et0"), L.annual.et0, t.series[1]]];
      o.series = lines.map(([name, values, color]) => lineSeries(name, values, color, { showSymbol: true, symbolSize: 6 }));
      o.tooltip.formatter = axisTooltip({ res: "year", rows: (list) => list.filter((q) => q.value != null).map((q) => ({ color: lines[q.seriesIndex][2], value: `${N(q.value, 0)} mm`, label: q.seriesName })) });
      ch.setOption(o);
      c1.card.append(chartFooter({ onTable: () => tableView([tr("col.year"), tr("an.col.rainMm"), tr("an.ch6.col.et0"), tr("an.ch6.col.balance")],
        yrs.map((y, k) => [String(y), N(R.annual.total[k], 0), N(L.annual.et0[k], 0), fmtSigned(L.annual.wbal[k], 0)])) }));

      const ch2 = createChart(c2.node);
      const o2 = baseOption(t);
      const ts = lt.sm_dry_season;
      o2.xAxis = categoryAxis(t, yrs.map(String));
      o2.yAxis = valueAxis(t, { axisLabel: { color: t.text2, fontSize: 11, formatter: (x) => N(x, 2) }, name: "m³/m³" });
      o2.grid = { ...o2.grid, top: 30 };
      o2.series = [lineSeries(tr("an.ch6.soil"), L.annual.sm_dry_season, t.series[0], { showSymbol: true, symbolSize: 6 })];
      if (ts) o2.series.push(trendSeries(t, yrs, ts, 4));
      o2.tooltip.formatter = axisTooltip({ res: "year", rows: (list) => list.map((q) => ({ color: isTrend(q) ? t.text2 : t.series[0],
        dash: isTrend(q), value: `${N(q.value, 3)} m³/m³`, label: q.seriesName.toLowerCase() })) });
      ch2.setOption(o2);
    });
  }

  // ================================================================ 7. validation
  if (airports) {
    const et = airports.el_trompillo.variables.t_max;
    const [ERA5, VIRU, TROMPILLO] = t.series; // each source keeps its colour in both charts
    const perDecade = ({ era5_trend: era, station_trend: st }) => ({ era: N(era.per_decade, 2), st: N(st.per_decade, 2) });
    const span = (y0, y1) => Array.from({ length: y1 - y0 + 1 }, (_, k) => y0 + k);
    /** A yearly series over all the years of the chart, with a gap where the airport reported too little. */
    const over = (yrs, year, values) => yrs.map((y) => values[year.indexOf(y)] ?? null);
    const c1 = chartCard(tr("an.ch7.c1.title"), tr("an.ch7.c1.sub"), 260, [legendLine(ERA5, tr("an.ch7.era5")), legendLine(VIRU, tr("an.ch7.viru"))]);
    const c2 = chartCard(tr("an.ch7.c2.title"), tr("an.ch7.c2.sub"), 260, [legendLine(VIRU, "Viru Viru"), legendLine(TROMPILLO, "El Trompillo"),
      ...(et.break.significant ? [legendLine(t.text2, tr("an.ch7.c2.average", { year: et.break.year }), true)] : [])]);
    art.append(chapter("validacion", tr("an.chapter", { n: 7 }), tr("an.ch7.title"),
      passage({ left: "satelite" }, p(tr("an.ch7.p1", { readings: fmtInt(airports.viru_viru.readings + airports.el_trompillo.readings),
        km: N(airports.viru_viru.distance_km, 0), since: airports.viru_viru.first.slice(0, 4), nViru: fmtInt(vv.t_max.n_days), nTrompillo: fmtInt(et.n_days) })),
      p(tr("an.ch7.p2", { rMean: N(vv.t_mean.r, 2), rMin: N(vv.t_min.r, 2), rMax: N(vv.t_max.r, 2),
        maxBias: N(Math.abs(vv.t_max.bias), 1), maxLower: vv.t_max.bias < 0, minBias: N(Math.abs(vv.t_min.bias), 1), minHigher: vv.t_min.bias > 0 })),
      p(tr("an.ch7.p3", { mean: perDecade(vv.t_mean.trend), max: perDecade(vv.t_max.trend), min: perDecade(vv.t_min.trend), agree: ["t_mean", "t_max", "t_min"].every((k) => agree(vv[k])) })),
      c1.card),
      passage({ right: "antena", left: "lupa" },
        et.break.significant && et.segments ? p(tr("an.ch7.p4", { ...perDecade(et.trend), year: et.break.year, jump: N(Math.abs(et.break.jump), 1), lower: et.break.jump < 0,
          between: N(Math.abs(a.validation.between_airports.t_max.break.jump), 1),
          before: perDecade(et.segments[0]), after: perDecade(et.segments[1]) }), " ", el("a", { href: "#/explorar?v=t_max.l.5,vv_t_max.l.1,et_t_max.l.2&r=anio&p=all" }, tr("an.ch7.try")), ".") : null,
        c2.card,
        p(tr("an.ch7.rain", { r: N(gauge.r_monthly, 2), less: N(100 * (1 - gauge.ratio), 0) })),
        el("p", { class: "note" }, tr("an.ch7.correction")))));

    // ---- Viru Viru and the reanalysis, one variable at a time
    const KINDS = ["t_mean", "t_max", "t_min"];
    const years1 = span(Math.min(...KINDS.map((k) => vv[k].trend.year[0])), Math.max(...KINDS.map((k) => vv[k].trend.year.at(-1))));
    const drawPair = (kind) => {
      const { trend } = vv[kind];
      const ch = window.echarts.getInstanceByDom(c1.node) || createChart(c1.node);
      const days = over(years1, trend.year, trend.n_days);
      const o = baseOption(t);
      o.xAxis = categoryAxis(t, years1.map(String));
      o.yAxis = valueAxis(t, { axisLabel: { color: t.text2, fontSize: 11, formatter: "{value} °C" } });
      o.series = [lineSeries("ERA5", over(years1, trend.year, trend.era5), ERA5, { showSymbol: true, symbolSize: 6 }),
        lineSeries("Viru Viru", over(years1, trend.year, trend.station), VIRU, { showSymbol: true, symbolSize: 6 })];
      o.tooltip.formatter = axisTooltip({ res: "year", rows: (list) => list.filter((q) => q.value != null).map((q) => ({ color: t.series[q.seriesIndex],
        value: `${fmtSigned(q.value, 2)} °C`, label: q.seriesIndex === 0 ? "ERA5" : tr("an.ch7.tip", { n: days[q.dataIndex] }) })) });
      ch.setOption(o, true);
    };
    c1.card.insertBefore(el("div", { class: "controls" }, segmented(tr("ctl.variable"), KINDS.map((k) => ({ value: k, label: tr(`an.ch7.${k}`) })), "t_mean", drawPair)),
      c1.card.querySelector(".legend"));

    // ---- each airport minus the reanalysis: a line that stays near zero agrees, a step is the thermometer's doing
    const gap = (v) => v.trend.station.map((x, k) => +(x - v.trend.era5[k]).toFixed(2));
    const years2 = span(et.trend.year[0], Math.max(et.trend.year.at(-1), vv.t_max.trend.year.at(-1)));
    const drawGaps = () => {
      const o = baseOption(t);
      o.xAxis = categoryAxis(t, years2.map(String), { axisLine: { onZero: true, lineStyle: { color: t.axis } }, axisLabel: { color: t.text2, fontSize: 11, hideOverlap: true } });
      o.yAxis = valueAxis(t, { axisLabel: { color: t.text2, fontSize: 11, formatter: "{value} °C" } });
      o.series = [lineSeries("Viru Viru", over(years2, vv.t_max.trend.year, gap(vv.t_max)), VIRU, { showSymbol: true, symbolSize: 6 }),
        lineSeries("El Trompillo", over(years2, et.trend.year, gap(et)), TROMPILLO, { showSymbol: true, symbolSize: 6 })];
      if (et.break.significant) {
        for (const [y0, y1, v] of [[years2[0], et.break.year - 1, et.break.before], [et.break.year, years2.at(-1), et.break.after]]) {
          o.series.push({ name: tr("trend"), type: "line", data: years2.map((y) => (y >= y0 && y <= y1 ? v : null)), symbol: "none", silent: true,
            lineStyle: { color: t.text2, type: [6, 4], width: 1.5 }, z: 5 });
        }
      }
      o.tooltip.formatter = axisTooltip({ res: "year", rows: (list) => list.filter((q) => q.value != null && !isTrend(q)).map((q) => ({
        color: q.seriesIndex === 0 ? VIRU : TROMPILLO, value: `${fmtSigned(q.value, 2)} °C`, label: tr("an.ch7.tipGap", { name: q.seriesName }) })) });
      createChart(c2.node).setOption(o);
    };

    draws.push(() => {
      drawPair("t_mean");
      drawGaps();
      const cell = (yrs, year, values, k) => { const v = over(yrs, year, values)[k]; return v == null ? "" : fmtSigned(v, 2); };
      c1.card.append(chartFooter({ note: tr("an.ch7.source"),
        onTable: () => tableView([tr("col.year"), ...KINDS.flatMap((k) => [tr("an.ch7.col.era", { kind: tr(`an.ch7.${k}`) }), tr("an.ch7.col.viru", { kind: tr(`an.ch7.${k}`) })])],
          years1.map((y, i) => [String(y), ...KINDS.flatMap((k) => [cell(years1, vv[k].trend.year, vv[k].trend.era5, i), cell(years1, vv[k].trend.year, vv[k].trend.station, i)])])) }));
      c2.card.append(chartFooter({ note: tr("an.ch7.source"),
        onTable: () => tableView([tr("col.year"), "Viru Viru (°C)", "El Trompillo (°C)"],
          years2.map((y, i) => [String(y), cell(years2, vv.t_max.trend.year, gap(vv.t_max), i), cell(years2, et.trend.year, gap(et), i)])) }));
    });
  }

  // ================================================================ 8. smoke
  {
    const Z = a.smoke;
    const { year, hours } = Z.annual;
    const [low, low2] = Z.quiet;
    const top = new Set(Z.top.map((x) => x.year));
    const peak = Z.monthly_normal.indexOf(Math.max(...Z.monthly_normal));
    const c1 = chartCard(tr("an.ch8.c1.title"), tr("an.ch8.c1.sub"), 270);
    const c2 = chartCard(tr("an.ch8.c2.title"), tr("an.ch8.c2.sub"), 300);
    art.append(chapter("humo", tr("an.chapter", { n: 8 }), tr("an.ch8.title"),
      passage({ left: "avion" }, p(tr("an.ch8.p1", { from: year[0] })),
        p(tr("an.ch8.p2", { top: listJoin(Z.top.map((x, k) => tr("an.ch8.top", { year: x.year, hours: fmtInt(x.hours), first: k === 0 }))),
          low: low.year, lowHours: low.hours, low2: low2.year, lowHours2: low2.hours, trend: trendText(Z.trend, "h", "grow", 0) })),
        c1.card),
      passage({ right: "fogata", left: "observador" }, p(tr("an.ch8.p3", { share: N(Z.season_share * 100, 0), peak: MONTHS_LONG[peak], peakHours: N(Z.monthly_normal[peak], 0) })),
        c2.card,
        p(tr("an.ch8.p4", { days: Z.whole_days.total, n: Z.whole_days.n, year: Z.whole_days.year, from: fmtDayMonth(isoMs(Z.episode.from)), to: fmtLongDate(isoMs(Z.episode.to)), run: Z.episode.days }),
          el("a", { href: `#/tu-dia?d=${Z.episode.worst}` }, tr("an.ch8.link")), "."),
        p(tr("an.ch8.p5", { r: N(Z.agreement, 2) })),
        el("p", { class: "note" }, tr("an.ch8.note")))));
    draws.push(() => {
      const o = baseOption(t);
      o.xAxis = categoryAxis(t, year.map(String));
      o.yAxis = valueAxis(t, { scale: false, min: 0, axisLabel: { color: t.text2, fontSize: 11, formatter: "{value} h" } });
      o.series = [{ type: "bar", barMaxWidth: 24, data: hours.map((h, k) => ({ value: h, itemStyle: { color: top.has(year[k]) ? t.series[1] : t.text2, borderRadius: [4, 4, 0, 0] } })) }];
      o.tooltip.formatter = axisTooltip({ res: "year", rows: (list) => list.map((q) => ({ color: top.has(year[q.dataIndex]) ? t.series[1] : t.text2, value: `${fmtInt(q.value)} h`, label: tr("an.ch8.hours") })) });
      createChart(c1.node).setOption(o);
      const table = () => tableView([tr("col.year"), tr("an.ch8.col.hours"), ...MONTHS.map(cap)], year.map((y, k) => [String(y), fmtInt(hours[k]), ...Z.monthly[k].map((h) => N(h, 0))]));
      c1.card.append(chartFooter({ note: tr("an.ch8.source"), onTable: table }));

      // year by month: the darker (or, on the dark theme, the brighter) the thicker the season
      const o2 = baseOption(t), most = Math.max(...Z.monthly.flat());
      o2.xAxis = categoryAxis(t, year.map(String), { axisLine: { show: false } });
      o2.yAxis = categoryAxis(t, MONTHS, { inverse: true, axisLine: { show: false } });
      o2.series = [{ type: "custom", data: year.flatMap((_, k) => Z.monthly[k].map((h, m) => [k, m, h])), renderItem: (_, api) => {
        const [x, y] = api.coord([api.value(0), api.value(1)]), [w, h] = api.size([1, 1]), v = api.value(2);
        return { type: "rect", shape: { x: x - w / 2 + 1, y: y - h / 2 + 1, width: w - 2, height: h - 2, r: 2 }, style: { fill: v ? alpha(t.text, 0.14 + 0.86 * Math.sqrt(v / most)) : t.surface2 } };
      } }];
      o2.tooltip = { ...o2.tooltip, trigger: "item", formatter: ({ value: [k, m, h] }) => el("div", { class: "tt" }, el("div", { class: "tt-title" }, `${cap(MONTHS_LONG[m])} ${year[k]}`),
        el("div", { class: "tt-row" }, el("b", {}, tr("an.ch8.tip", { h: N(h, 0), total: 24 * new Date(Date.UTC(year[k], m + 1, 0)).getUTCDate() })), el("span", {}, tr("an.ch8.hours")))) };
      createChart(c2.node).setOption(o2);
      c2.card.append(chartFooter({ note: tr("an.ch8.source"), onTable: table }));
    });
  }

  // ================================================================ summary
  art.append(chapter("resumen", tr("an.sum.kicker"), tr("an.sum.title"),
    passage({ right: "lector", left: "jaguar" }, el("ul", { class: "prose" },
      el("li", {}, tr("an.sum.warming", { warming: tm.significant && tm.per_decade > 0, total: N(tm.total, 1), from: tm.from, to: tm.to,
        confirmed: Boolean(vv && agree(vv.t_mean)), warm0: N(ex.first_decade.tn90p, 0), warm1: N(ex.last_decade.tn90p, 0) })),
      el("li", {}, tr("an.sum.rain", { total: fmtInt(gauge.normal_total), dir: direction(gauge.gauge_trend), from: gauge.from,
        confirmed: direction(gauge.gauge_trend) === direction(gauge.era5_trend) })),
      el("li", {}, tr("an.sum.water", { trend: trendText(L.trend.et0, "mm", "grow", 0),
        drying: Boolean(L.trend.sm_dry_season?.significant && L.trend.sm_dry_season.per_decade < 0) })),
      el("li", {}, tr("an.sum.surazos", { n: N(S.mean_per_year, 0), season: surazoSeason, changed: Boolean(S.trend?.significant) })),
      el("li", {}, tr("an.sum.smoke", { share: N(a.smoke.season_share * 100, 0), top: a.smoke.top[0].year, topHours: fmtInt(a.smoke.top[0].hours), low: a.smoke.quiet[0].year, lowHours: a.smoke.quiet[0].hours })),
      el("li", {}, tr("an.sum.sun", { sw: N(U.annual_sw, 1) }))),
    p(tr("an.end.before"), el("a", { href: "#/laboratorio" }, tr("an.end.lab")), tr("an.end.middle"),
      el("a", { href: "#/datos" }, tr("an.end.data")), tr("an.end.after")),
    el("p", { class: "small muted" }, tr("an.end.computed", { date: a.data_end.split("-").reverse().join("/"), long: fmtLongDate(isoMs(a.data_end)) })))));

  for (const draw of draws) draw();
}

/** The three busiest months, as a range ("from July to September") when they are consecutive, else as a list. */
function peakMonths(byMonth) {
  const top = byMonth.map((v, k) => [v, k]).sort((x, y) => y[0] - x[0]).slice(0, 3).map(([, k]) => k).sort((x, y) => x - y);
  const consecutive = top[1] === top[0] + 1 && top[2] === top[1] + 1;
  return consecutive ? tr("an.months.range", { a: MONTHS_LONG[top[0]], b: MONTHS_LONG[top[2]] })
    : tr("an.months.list", { list: listJoin(top.map((k) => MONTHS_LONG[k])) });
}

function agree(v) {
  return Math.abs(v.trend.era5_trend.per_decade - v.trend.station_trend.per_decade) < 0.1;
}

function titled(fn, title) {
  return (params) => {
    const node = fn(params);
    const list = Array.isArray(params) ? params : [params];
    node.querySelector(".tt-title").textContent = title(list);
    return node;
  };
}
