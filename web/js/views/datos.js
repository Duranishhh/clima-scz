// Datos, the data and methodology page: sources, licence, how every variable
// is built, what was left out and why, and the downloads.

import { mountFlag } from "../ambient.js";
import { fmtDate, fmtInt, getTimeIndex, siteUrl } from "../data.js";
import { el } from "../ui.js";
import { t as tr } from "../i18n.js";
import { icon } from "../icons.js";
import { animate, whenVisible } from "../reveal.js";
import { weatherIcon } from "../weather-icons.js";

const RES_KEYS = { mean: "dt.res.mean", sum: "dt.res.sum", circular: "dt.res.circular" };

const FIRST_ROWS = 10;

/** One topic of the page: a card with its icon and title. */
function topic(iconName, title, ...content) {
  return el("section", { class: "card doc-card" }, el("header", {}, weatherIcon(iconName, { size: 58 }), el("h2", {}, title)), ...content);
}

/** A headline figure that counts up the first time it is seen. */
function figure(key, iconName, value, format, label) {
  const num = el("strong", {}, format(value));
  const node = el("div", { class: "finding" }, weatherIcon(iconName, { size: 50, cls: "finding-icon" }), num, el("span", {}, label));
  whenVisible(`data-${key}`, node, (entering) => { if (entering && value) animate(1100, (x) => { num.textContent = format(value * x); }); });
  return node;
}

export async function render(root, meta) {
  const ti = getTimeIndex();
  const years = (ti.n / 365.25).toFixed(0);

  const doc = el("div", { class: "doc" });
  root.append(doc);
  const corner = el("div", { class: "flag-box flag-corner", "aria-hidden": "true" });
  root.append(corner);
  mountFlag(corner);
  doc.append(el("div", { class: "page-head" },
    el("h1", {}, tr("dt.title")),
    el("p", {}, tr("dt.lead"))));
  doc.append(el("div", { class: "findings" },
    figure("vars", "barometer", meta.variables.length, fmtInt, tr("dt.fig.vars")),
    figure("days", "sunrise", ti.n, fmtInt, tr("dt.fig.days", { from: ti.year[0] })),
    figure("hours", "starry-night", ti.n * 24, fmtInt, tr("dt.fig.hours")),
    figure("daily", "wind", 0, () => tr("dt.fig.daily"), tr("dt.fig.dailyLabel"))));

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
  for (const v of meta.variables) {
    const calc = v.agg === "derived" ? tr("dt.calc.derived", { formula: v.formula || tr("dt.calc.astro") })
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
    more.textContent = all ? tr("dt.vars.less") : tr("dt.vars.more", { n: meta.variables.length });
    more.setAttribute("aria-expanded", String(all));
  };
  more.addEventListener("click", () => { all = !all; paint(); });
  search.addEventListener("input", paint);
  paint();
  const wide = topic("thermometer", tr("dt.vars.title"), el("p", {}, tr("dt.vars.lead", { n: meta.variables.length })), search,
    el("div", { class: "table-view" }, el("div", { class: "table-scroll" }, table)), el("div", { class: "doc-more" }, more),
    el("p", { class: "small muted" }, tr("dt.timeNote")));
  wide.classList.add("doc-wide");
  doc.append(wide);

  doc.append(topic("umbrella", tr("dt.out.title"),
    el("ul", {}, ...["snow", "rain", "code", "tilted", "empty"].map((k) =>
      el("li", {}, el("strong", {}, tr(`dt.out.${k}`)), tr(`dt.out.${k}Why`))))));

  doc.append(topic("raindrops", tr("dt.dl.title"),
    el("a", { class: "btn btn-primary", href: siteUrl("data/clima_scz_diario.csv"), download: "" }, icon("download", { size: 16 }), tr("dt.dl.button")),
    el("ul", {},
      el("li", {}, el("a", { href: siteUrl("data/clima_scz_diario.csv"), download: "" }, "clima_scz_diario.csv"),
        tr("dt.dl.csv", { n: meta.variables.length, rows: fmtInt(ti.n) })),
      el("li", {}, tr("dt.dl.chartsBefore"), el("em", {}, tr("foot.csv")), tr("dt.dl.chartsAfter")),
      el("li", {}, tr("dt.dl.codeBefore"),
        el("a", { href: "https://github.com/Duranzzz/clima-scz", rel: "noopener" }, "GitHub"), tr("dt.dl.codeAfter")))));

  doc.append(topic("star", tr("dt.lic.title"),
    el("p", {}, tr("dt.lic.before"), el("a", { href: "https://creativecommons.org/licenses/by/4.0/", rel: "noopener" }, "CC BY 4.0"),
      tr("dt.lic.after")),
    el("p", { class: "cite" }, tr("dt.cite.openMeteo"),
      el("a", { href: "https://doi.org/10.5281/ZENODO.7970649", rel: "noopener" }, "https://doi.org/10.5281/ZENODO.7970649")),
    el("p", { class: "cite" }, tr("dt.cite.era5"),
      el("a", { href: "https://doi.org/10.24381/cds.adbb2d47", rel: "noopener" }, "https://doi.org/10.24381/cds.adbb2d47")),
    el("p", { class: "cite" }, tr("dt.cite.era5Land"),
      el("a", { href: "https://doi.org/10.24381/cds.e2161bac", rel: "noopener" }, "https://doi.org/10.24381/cds.e2161bac")),
    el("p", { class: "small muted" }, tr("dt.lic.copernicus"))));
}
