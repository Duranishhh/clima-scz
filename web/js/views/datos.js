// Datos, the data and methodology page: sources, licence, how every variable
// is built, what was left out and why, and the downloads.

import { MONTHS, MONTHS_LONG, fmtDate, fmtInt, getTimeIndex, loadJSON, siteUrl } from "../data.js";
import { alpha, baseOption, categoryAxis, createChart, tokens } from "../charts.js";
import { el, segmented } from "../ui.js";
import { t as tr } from "../i18n.js";
import { icon } from "../icons.js";
import { animate } from "../reveal.js";
import { weatherIcon } from "../weather-icons.js";

const RES_KEYS = { mean: "dt.res.mean", sum: "dt.res.sum", circular: "dt.res.circular" };

const FIRST_ROWS = 10;

/** One topic of the page: a card with its icon and title. */
function topic(iconName, title, ...content) {
  return el("section", { class: "card doc-card" }, el("header", {}, weatherIcon(iconName, { size: 58 }), el("h2", {}, title)), ...content);
}

/** A headline figure that counts up every time the section is entered (not when the theme or the language changes). */
function figure(entering, iconName, value, format, label) {
  const num = el("strong", {}, format(value));
  const node = el("div", { class: "finding" }, weatherIcon(iconName, { size: 50, cls: "finding-icon" }), num, el("span", {}, label));
  if (entering && value) {
    num.style.minWidth = `${format(value).length}ch`;
    num.textContent = format(0);
    setTimeout(() => animate(1500, (x) => { num.textContent = format(value * x); }), 220); // once the page has slid in
  }
  return node;
}

/** Two calendars, one per airport: how much of each month since 1979 was measured. */
function coverageCalendar(coverage, year0) {
  const AIRPORTS = [["SLVR", "Viru Viru", 1], ["SLET", "El Trompillo", 2]];
  const KINDS = ["t_max", "t_min", "rain", "notes"];
  const charts = AIRPORTS.map(([id, name, slot]) => ({ id, name, slot, node: el("div", { class: "chart coverage-chart", dataset: { exportCredit: tr("day.air.credit") } }) }));
  const draw = (kind) => {
    const t = tokens();
    for (const { id, name, slot, node } of charts) {
      node.dataset.exportTitle = `${name}. ${tr("dt.cov.what")}: ${tr(`dt.cov.${kind}`)}`;
      const values = coverage.airports[id][kind];
      const years = Array.from({ length: Math.ceil(values.length / 12) }, (_, k) => String(year0 + k));
      const o = baseOption(t);
      o.grid = { left: 34, right: 4, top: 4, bottom: 22 };
      o.xAxis = categoryAxis(t, years, { axisLine: { show: false } });
      o.yAxis = categoryAxis(t, MONTHS, { inverse: true, axisLine: { show: false }, axisLabel: { color: t.text2, fontSize: 10, interval: 2 } });
      o.series = [{ type: "custom", data: values.map((v, k) => [Math.floor(k / 12), k % 12, v]), renderItem: (_, api) => {
        const [x, y] = api.coord([api.value(0), api.value(1)]), [w, h] = api.size([1, 1]), v = api.value(2);
        return { type: "rect", shape: { x: x - w / 2 + 0.75, y: y - h / 2 + 0.75, width: w - 1.5, height: h - 1.5 }, style: { fill: v ? alpha(t.series[slot], 0.15 + (0.85 * v) / 100) : t.surface2 } };
      } }];
      o.tooltip = { ...o.tooltip, trigger: "item", formatter: ({ value: [k, m, v] }) => el("div", { class: "tt" }, el("div", { class: "tt-title" }, `${MONTHS_LONG[m]} ${years[k]}`),
        el("div", { class: "tt-row" }, el("b", {}, `${v} %`), el("span", {}, tr("dt.cov.tip")))) };
      (window.echarts.getInstanceByDom(node) || createChart(node)).setOption(o, true);
    }
  };
  const node = el("div", { class: "coverage" }, el("div", { class: "controls" }, segmented(tr("dt.cov.what"), KINDS.map((k) => ({ value: k, label: tr(`dt.cov.${k}`) })), "t_max", draw)),
    ...charts.map(({ name, node: chart }) => el("div", { class: "coverage-one", dataset: { chartHost: "" } }, el("h3", {}, name), chart)));
  return { node, draw: () => draw("t_max") };
}

export async function render(root, meta, { entering }) {
  const ti = getTimeIndex();
  const years = (ti.n / 365.25).toFixed(0);
  const coverage = await loadJSON("coverage.json");

  const doc = el("div", { class: "doc" });
  root.append(doc);
  doc.append(el("div", { class: "page-head" },
    el("h1", {}, tr("dt.title")),
    el("p", {}, tr("dt.lead"))));
  doc.append(el("div", { class: "findings" },
    figure(entering, "barometer", meta.variables.length, fmtInt, tr("dt.fig.vars")),
    figure(entering, "sunrise", ti.n, fmtInt, tr("dt.fig.days", { from: ti.year[0] })),
    figure(entering, "starry-night", ti.n * 24, fmtInt, tr("dt.fig.hours")),
    figure(false, "wind", 0, () => tr("dt.fig.daily"), tr("dt.fig.dailyLabel"))));

  doc.append(topic("horizon", tr("dt.source.title"),
    el("p", {}, tr("dt.source.before"),
      el("a", { href: "https://open-meteo.com/en/docs/historical-weather-api", rel: "noopener" }, tr("dt.source.link")),
      tr("dt.source.mid"), el("strong", {}, "ERA5"), tr("dt.source.and"), el("strong", {}, "ERA5-Land"),
      tr("dt.source.after")),
    el("p", {}, tr("dt.source.reanalysis")),
    el("ul", {},
      el("li", {}, el("strong", {}, tr("dt.source.point")), tr("dt.source.pointText", { lat: meta.latitude, lon: meta.longitude })),
      el("li", {}, el("strong", {}, tr("dt.source.period")),
        tr("dt.source.periodText", { from: fmtDate(ti.ms[0]), to: fmtDate(ti.ms[ti.n - 1]), n: fmtInt(ti.n), years })),
      el("li", {}, el("strong", {}, tr("dt.source.model")), tr("dt.source.modelText")),
      el("li", {}, el("strong", {}, tr("dt.source.baseline")), tr("dt.source.baselineText", { a: meta.baseline[0], b: meta.baseline[1] })),
      el("li", {}, el("strong", {}, tr("dt.source.update")), tr("dt.source.updateText")))));

  const calendar = coverageCalendar(coverage, ti.year[0]);
  doc.append(topic("thermometer-warmer", tr("dt.meas.title"),
    el("p", {}, tr("dt.meas.lead")),
    el("ul", {},
      el("li", {}, el("strong", {}, tr("dt.meas.airports")), tr("dt.meas.airportsText", { n: fmtInt(coverage.readings) }),
        el("a", { href: "https://www.ncei.noaa.gov/products/global-historical-climatology-network-hourly", rel: "noopener" }, tr("dt.meas.airportsLink")), tr("dt.meas.airportsAfter")),
      el("li", {}, el("strong", {}, tr("dt.meas.gauge")), tr("dt.meas.gaugeText"), tr("dt.meas.gaugeSource"))),
    el("p", {}, tr("dt.meas.gaps")),
    calendar.node));
  calendar.draw();

  doc.append(topic("windsock", tr("dt.now.title"),
    el("p", {}, tr("dt.now.obsBefore"),
      el("a", { href: "https://mesonet.agron.iastate.edu/", rel: "noopener" }, "Iowa Environmental Mesonet"),
      tr("dt.now.obsAfter")),
    el("p", {}, tr("dt.now.fcBefore"),
      el("a", { href: "https://open-meteo.com/en/docs", rel: "noopener" }, tr("dt.now.fcLink")),
      tr("dt.now.fcAfter"))));

  doc.append(topic("compass", tr("dt.why.title"),
    ...["since", "model", "hourly", "extremes"].map((k) => el("p", {}, el("strong", {}, tr(`dt.why.${k}.title`)), tr(`dt.why.${k}.body`)))));

  doc.append(topic("fog", tr("dt.limits.title"),
    el("ul", {},
      el("li", {}, tr("dt.limits.cell")),
      el("li", {}, tr("dt.limits.stationBefore"), el("a", { href: "#/analisis" }, tr("dt.limits.stationLink")), tr("dt.limits.stationAfter")),
      el("li", {}, tr("dt.limits.urban")),
      el("li", {}, tr("dt.limits.revised")))));

  // ---- variables table with search
  const search = el("input", { type: "search", placeholder: tr("dt.vars.filter"), "aria-label": tr("dt.vars.filterLabel"), class: "doc-search" });
  const table = el("table", { class: "data" });
  const heads = ["variable", "unit", "category", "daily", "resample", "desc"].map((k) => tr(`dt.col.${k}`));
  table.append(el("thead", {}, el("tr", {}, ...heads.map((h) => el("th", { scope: "col" }, h)))));
  const tbody = el("tbody");
  for (const v of meta.all) {
    const calc = v.agg === "measured" ? v.agg_text : v.agg === "derived" ? tr("dt.calc.derived", { formula: v.formula || tr("dt.calc.astro") })
      : tr("dt.calc.hourly", { agg: v.agg_text, source: v.source });
    const row = el("tr", { dataset: { q: `${v.name} ${v.id} ${v.desc} ${meta.catById[v.category].name}`.toLowerCase() } },
      el("td", { style: "white-space:normal;min-width:180px" }, v.name, el("br"), el("code", { class: "muted small" }, v.id)),
      el("td", {}, v.unit || "–"),
      el("td", {}, meta.catById[v.category].name),
      el("td", { class: "text", style: "min-width:220px" }, calc),
      el("td", {}, tr(RES_KEYS[v.resample])),
      el("td", { class: "text" }, v.desc));
    tbody.append(row);
  }
  table.append(tbody);
  // The first rows give the idea; the rest on request, or by searching.
  let all = false;
  const more = el("button", { type: "button", class: "btn", "aria-expanded": "false" });
  const paint = () => {
    const q = search.value.trim().toLowerCase();
    [...tbody.rows].forEach((row, k) => { row.hidden = q ? !row.dataset.q.includes(q) : !all && k >= FIRST_ROWS; });
    more.hidden = Boolean(q);
    more.textContent = all ? tr("dt.vars.less") : tr("dt.vars.more", { n: meta.all.length });
    more.setAttribute("aria-expanded", String(all));
  };
  more.addEventListener("click", () => { all = !all; paint(); });
  search.addEventListener("input", paint);
  paint();
  const wide = topic("thermometer", tr("dt.vars.title"), el("p", {}, tr("dt.vars.lead", { n: meta.variables.length, measured: meta.measured.length })), search,
    el("div", { class: "table-view" }, el("div", { class: "table-scroll" }, table)), el("div", { class: "doc-more" }, more),
    el("p", { class: "small muted" }, tr("dt.timeNote")));
  wide.classList.add("doc-wide");
  doc.append(wide);

  doc.append(topic("umbrella", tr("dt.out.title"),
    el("ul", {}, ...["snow", "rain", "code", "tilted", "empty"].map((k) =>
      el("li", {}, el("strong", {}, tr(`dt.out.${k}`)), tr(`dt.out.${k}Why`))))));

  const file = (name, text) => el("li", {}, el("a", { href: siteUrl(`data/${name}`), download: "" }, name), text);
  doc.append(topic("raindrops", tr("dt.dl.title"),
    el("a", { class: "btn btn-primary", href: siteUrl("data/clima_scz_completo.csv"), download: "" }, icon("download", { size: 16 }), tr("dt.dl.button")),
    el("ul", {},
      file("clima_scz_completo.csv", tr("dt.dl.all", { n: meta.variables.length, rows: fmtInt(ti.n) })),
      file("clima_scz_diario.csv", tr("dt.dl.csv", { n: meta.variables.length })),
      file("clima_scz_aeropuertos.csv", tr("dt.dl.airports")),
      file("clima_scz_aeropuertos_horario.zip", tr("dt.dl.hourly", { n: fmtInt(coverage.readings) })),
      file("clima_scz_columnas.csv", tr("dt.dl.columns")),
      el("li", {}, tr("dt.dl.gaugeBefore"), el("a", { href: "https://github.com/Duranishhh/clima-scz/blob/main/data/ine_santa_cruz.csv", rel: "noopener" }, "ine_santa_cruz.csv"), tr("dt.dl.gaugeAfter")),
      el("li", {}, tr("dt.dl.chartsBefore"), el("em", {}, tr("foot.csv")), tr("dt.dl.chartsAfter")),
      el("li", {}, tr("dt.dl.codeBefore"),
        el("a", { href: "https://github.com/Duranishhh/clima-scz", rel: "noopener" }, "GitHub"), tr("dt.dl.codeAfter")))));
}
