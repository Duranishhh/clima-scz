// Análisis: the portal's own reading of the data, chapter by chapter.
// Every number comes from data/analysis.json (rebuilt with each update), and
// sentences that state a trend adapt to whether it is statistically significant.

import {
  axisTooltip, baseOption, categoryAxis, chartFooter, createChart, lineSeries, refLine, tableView, tokens, valueAxis,
} from "../charts.js";
import { DIRS, MONTHS, MONTHS_LONG, fmtNum, fmtSigned, loadJSON } from "../data.js";
import { el } from "../ui.js";

const N = fmtNum;
const pval = (p) => (p < 0.001 ? "p < 0,001" : `p = ${N(p, 3)}`);

function trendText(tr, unit, { up = "sube", down = "baja", decimals = 2 } = {}) {
  if (!tr) return "no tiene datos suficientes para estimar una tendencia";
  if (!tr.significant) return `no muestra una tendencia clara (${fmtSigned(tr.per_decade, decimals)} ${unit} por década, ${pval(tr.p)}, no significativa)`;
  return `${tr.per_decade > 0 ? up : down} ${N(Math.abs(tr.per_decade), decimals)} ${unit} por década (${pval(tr.p)})`;
}

function dateText(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} de ${MONTHS_LONG[m - 1]} de ${y}`;
}

function doyText(doy) {
  const d = new Date(Date.UTC(2001, 0, doy));
  return `${d.getUTCDate()} de ${MONTHS_LONG[d.getUTCMonth()]}`;
}

function finding(value, label) {
  return el("div", { class: "finding" }, el("strong", {}, value), el("span", {}, label));
}

function chapter(id, num, title, ...content) {
  return el("section", { class: "chapter", id }, el("div", { class: "chapter-num" }, num), el("h2", {}, title), ...content);
}

function p(...parts) { return el("p", {}, ...parts); }

function chartCard(title, sub, height, legendItems = null) {
  const node = el("div", { class: "chart", style: `height:${height}px` });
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

function trendSeries(t, years, tr, decimals = 2) {
  return { name: "Tendencia", type: "line", data: years.map((y) => +(tr.intercept + tr.slope * y).toFixed(decimals)), symbol: "none",
    silent: true, lineStyle: { color: t.text2, type: [6, 4], width: 1.5 }, z: 5 };
}

/** Annual bars with a dashed trend line, the portal's most repeated chart. */
function barsWithTrend(node, t, years, values, tr, color, unit, decimals = 0, label = "") {
  const ch = createChart(node);
  const o = baseOption(t);
  o.xAxis = categoryAxis(t, years.map(String));
  o.yAxis = valueAxis(t, { scale: false, min: 0, axisLabel: { color: t.text2, fontSize: 11, formatter: (x) => `${N(x, 0)}${unit ? ` ${unit}` : ""}` } });
  o.series = [{ name: label, type: "bar", data: values, barMaxWidth: 24, itemStyle: { color, borderRadius: [4, 4, 0, 0] } }];
  if (tr) o.series.push(trendSeries(t, years, tr, 1));
  o.tooltip.formatter = axisTooltip({ res: "year", rows: (list) => list.map((q) => ({ color: q.seriesName === "Tendencia" ? t.text2 : color,
    dash: q.seriesName === "Tendencia", value: `${N(q.value, decimals)}${unit ? ` ${unit}` : ""}`, label: q.seriesName === "Tendencia" ? "tendencia" : label })) });
  ch.setOption(o);
}

// ==================================================================
export async function render(root, meta) {
  const a = await loadJSON("analysis.json");
  const t = tokens();
  const [y0, y1] = a.years;
  const base = `${a.baseline[0]}–${a.baseline[1]}`;
  const W = a.warming, R = a.rain, S = a.surazos, V = a.wind, U = a.sun, L = a.soil;
  const val = a.validation?.variables;
  const tm = W.trend.t_mean, tx = W.trend.t_max, tn = W.trend.t_min;
  const ex = W.extremes;
  // the station check decides how much weight the max-temperature trend can carry
  const txOverstated = val && val.t_max.trend.era5_trend.per_decade - val.t_max.trend.station_trend.per_decade > 0.15;
  const surazoSeason = peakMonths(S.by_month);
  const art = el("article", { class: "article" });
  root.append(art);

  // ---------------------------------------------------------------- intro
  art.append(el("div", { class: "page-head", style: "max-width:none" },
    el("h1", {}, "Qué dicen los datos"),
    el("p", {}, `Un recorrido por ${y1 - y0 + 1} años del clima de Santa Cruz de la Sierra (${y0}–${y1}), con los datos de este portal. `
      + "Cada cifra se recalcula sola cuando llegan datos nuevos. Las tendencias se estiman con la pendiente de Theil-Sen y la prueba de Mann-Kendall; "
      + "se llaman \"significativas\" cuando p < 0,05.")),
  el("div", { class: "findings" },
    finding(`${fmtSigned(tm.total, 1)} °C`, `cambio de la temperatura media, ${tm.from}–${tm.to}`),
    finding(`${N(ex.first_decade.tn90p, 0)} → ${N(ex.last_decade.tn90p, 0)}`, `noches cálidas por año (${ex.first_label} frente a ${ex.last_label})`),
    finding(`${fmtSigned(R.trend.total, 0)} mm`, `cambio de la lluvia anual, ${R.trend.from}–${R.trend.to}${R.trend.significant ? "" : " (no significativo)"}`),
    finding(`${N(S.mean_per_year, 0)} por año`, `surazos en promedio, sobre todo ${surazoSeason}`)),
  el("nav", { class: "toc", "aria-label": "Capítulos" },
    ...[["calor", "1. Calentamiento"], ["lluvia", "2. Lluvia"], ["surazos", "3. Surazos"], ["viento", "4. Viento"], ["sol", "5. Sol"],
      ["suelo", "6. Agua y suelo"], ["validacion", "7. ¿Son confiables?"], ["resumen", "En resumen"]]
      .map(([id, label]) => el("a", { href: "#/analisis", onclick: (e) => { e.preventDefault(); document.getElementById(id)?.scrollIntoView({ behavior: "smooth" }); } }, label))));

  const draws = [];

  // ================================================================ 1. warming
  {
    const seasons = Object.fromEntries(W.season_trend.map((s) => [s.season, s]));
    const dryWarm = seasons.seca?.t_max?.per_decade ?? NaN;
    const wetWarm = seasons.lluviosa?.t_max?.per_decade ?? NaN;
    const top3 = W.hottest_years.slice(0, 3).map((h) => h.year);
    const decades = W.decades;
    const c1 = chartCard("Temperatura media anual", `Cada punto es un año. Línea discontinua: tendencia. Línea gris: promedio ${base} (${N(W.baseline_mean.t_mean, 1)} °C).`, 300,
      [legendLine(t.series[0], "Temperatura media anual"), legendLine(t.text2, "Tendencia", true)]);
    const c2 = chartCard("Noches cálidas por año", `Días cuya mínima supera el percentil 90 de ${base} para esa fecha. Por definición, en ${base} hubo ~36 por año.`, 280,
      [legendRect(t.series[1], "Noches cálidas"), legendLine(t.text2, "Tendencia", true)]);
    art.append(chapter("calor", "Capítulo 1", tm.significant && tm.per_decade > 0 ? "Sí, Santa Cruz se está calentando" : "¿Santa Cruz se está calentando?",
      p(`La temperatura media anual ${trendText(tm, "°C", { up: "subió", down: "bajó" })} entre ${tm.from} y ${tm.to}`,
        tm.significant ? `: ${fmtSigned(tm.total, 1)} °C en total. ` : ". ",
        `${decades.every((d, k) => k === 0 || d.t_mean > decades[k - 1].t_mean) ? "Cada década fue más cálida que la anterior" : "La temperatura media por década fue"}: `
          + listJoin(decades.map((d, k) => `${N(d.t_mean, 1)} °C ${d.decade.endsWith("s") ? `${k === 0 ? "en la década de" : "en la de"} ${d.decade.slice(0, 4)}` : `en ${d.decade}`}`)) + ". ",
        `Los tres años más calurosos del registro son ${top3.slice(0, 2).join(", ")} y ${top3[2]}.`),
      c1.card,
      p(`Las máximas ${trendText(tx, "°C", { up: "suben", down: "bajan" })} y las mínimas ${trendText(tn, "°C", { up: "suben", down: "bajan" })}. `,
        Number.isFinite(dryWarm) && Number.isFinite(wetWarm) && Math.abs(dryWarm - wetWarm) >= 0.05
          ? `El calentamiento de las máximas es mayor en la época ${dryWarm > wetWarm ? "seca (mayo–septiembre)" : "lluviosa (noviembre–marzo)"}: `
            + `${fmtSigned(dryWarm, 2)} °C por década en la seca y ${fmtSigned(wetWarm, 2)} °C en la lluviosa. ` : "",
        txOverstated ? "Ojo con las máximas: el termómetro del aeropuerto muestra que suben bastante más despacio que en el reanálisis (capítulo 7). "
          + "La media y las mínimas, en cambio, coinciden con lo que midió la estación." : ""),
      p(`Donde más se nota es en los extremos. Una "noche cálida" es una cuya mínima está entre el 10 % más alto de lo que era normal para esa fecha en ${base}. `
        + `En ${ex.first_label} había ${N(ex.first_decade.tn90p, 0)} por año; en ${ex.last_label}, ${N(ex.last_decade.tn90p, 0)}. `
        + `Las noches frías bajaron de ${N(ex.first_decade.tn10p, 0)} a ${N(ex.last_decade.tn10p, 0)} por año. `
        + `Con la misma regla, los días muy calurosos pasaron de ${N(ex.first_decade.tx90p, 0)} a ${N(ex.last_decade.tx90p, 0)} por año`
        + (txOverstated ? ", aunque esa cifra probablemente exagera el cambio real por lo que se ve en el capítulo 7." : ".")),
      c2.card));
    draws.push(() => {
      const ch = createChart(c1.node);
      const o = baseOption(t);
      const yrs = W.annual.year;
      o.xAxis = categoryAxis(t, yrs.map(String));
      o.yAxis = valueAxis(t, { axisLabel: { color: t.text2, fontSize: 11, formatter: "{value} °C" } });
      o.series = [lineSeries("Temperatura media", W.annual.t_mean, t.series[0], { showSymbol: true, symbolSize: 6, markLine: refLine(W.baseline_mean.t_mean, base, t) }),
        trendSeries(t, yrs, tm)];
      o.tooltip.formatter = axisTooltip({ res: "year", rows: (list) => list.map((q) => ({ color: q.seriesName === "Tendencia" ? t.text2 : t.series[0],
        dash: q.seriesName === "Tendencia", value: `${N(q.value, 2)} °C`, label: q.seriesName === "Tendencia" ? "tendencia" : `anomalía ${fmtSigned(q.value - W.baseline_mean.t_mean, 2)} °C` })) });
      ch.setOption(o);
      c1.card.append(chartFooter({ onTable: () => tableView(["Año", "Media (°C)", "Máxima media (°C)", "Mínima media (°C)"],
        yrs.map((y, k) => [String(y), N(W.annual.t_mean[k], 2), N(W.annual.t_max[k], 2), N(W.annual.t_min[k], 2)])) }));

      barsWithTrend(c2.node, t, ex.year, ex.tn90p, ex.trend.tn90p, t.series[1], "", 0, "noches cálidas");
      c2.card.append(chartFooter({ onTable: () => tableView(["Año", "Noches cálidas", "Noches frías", "Días muy calurosos"],
        ex.year.map((y, k) => [String(y), String(ex.tn90p[k]), String(ex.tn10p[k]), String(ex.tx90p[k])])) }));
    });
  }

  // ================================================================ 2. rain
  {
    const c1 = chartCard("Lluvia de cada mes en un año normal", `Promedio ${base}. La línea vertical va del 10 % de los años más secos al 10 % más lluviosos.`, 280);
    const c2 = chartCard("Lluvia de cada año", `Total anual. Línea gris: promedio ${base} (${N(R.normal_total, 0)} mm).`, 280,
      [legendRect(t.series[0], "Lluvia anual"), legendLine(t.text2, "Tendencia", true)]);
    const ranked = R.monthly_normal.map((v, k) => [v, k]).sort((x, y) => y[0] - x[0]);
    const dry = R.seasons.seca, wet = R.seasons.lluviosa;
    art.append(chapter("lluvia", "Capítulo 2", R.trend.significant && R.trend.per_decade < 0 ? "La lluvia: concentrada, y cada vez menos" : "La lluvia: mucha, pero concentrada",
      p(`En un año normal caen unos ${N(R.normal_total, 0)} mm, pero no se reparten: casi dos tercios (${N(R.wet_share * 100, 0)} %) llegan entre noviembre y marzo. `
        + `${MONTHS_LONG[ranked[0][1]][0].toUpperCase()}${MONTHS_LONG[ranked[0][1]].slice(1)} es el mes más lluvioso (${N(ranked[0][0], 0)} mm) y ${MONTHS_LONG[ranked[11][1]]} el más seco (${N(ranked[11][0], 0)} mm).`),
      c1.card,
      p(`La lluvia total del año ${trendText(R.trend, "mm", { up: "aumenta", down: "disminuye", decimals: 0 })}`,
        R.trend.significant ? `: unos ${N(Math.abs(R.trend.total), 0)} mm ${R.trend.total < 0 ? "menos" : "más"} que en ${R.trend.from}. ` : ". ",
        `Por épocas, la seca (mayo–septiembre, ${N(dry.normal, 0)} mm en un año normal) ${trendText(dry.trend, "mm", { up: "gana", down: "pierde", decimals: 0 })}, `
        + `y la lluvia de la época lluviosa ${trendText(wet.trend, "mm", { up: "aumenta", down: "disminuye", decimals: 0 })}. `,
        R.onset.median_doy ? `Las lluvias regulares empiezan, en mediana, alrededor del ${doyText(R.onset.median_doy)}, y ese inicio ${trendText(R.onset.trend, "días", { up: "se atrasa", down: "se adelanta", decimals: 1 })}.` : ""),
      c2.card,
      p(`De un año a otro la variación es enorme: ${R.wettest[0].year} fue el más lluvioso (${N(R.wettest[0].total, 0)} mm) y ${R.driest[0].year} el más seco (${N(R.driest[0].total, 0)} mm). `
        + `El día más lluvioso del registro fue el ${dateText(R.rx1day.record.date)}, con ${N(R.rx1day.record.value, 0)} mm. `
        + `En cambio, la lluvia del día más lluvioso de cada año ${trendText(R.rx1day.trend, "mm", { up: "aumenta", down: "disminuye", decimals: 1 })}, `
        + `y la racha seca más larga de cada año ${trendText(R.dry_spell.trend, "días", { up: "se alarga", down: "se acorta", decimals: 1 })}.`),
      el("p", { class: "note" }, "La lluvia es la variable menos precisa del reanálisis: depende de tormentas de pocos kilómetros que el modelo no resuelve, "
        + "y la estación del aeropuerto casi no tiene meses completos para comprobarla. Las tendencias de este capítulo son indicativas.")));
    draws.push(() => {
      const ch = createChart(c1.node);
      const o = baseOption(t);
      o.xAxis = categoryAxis(t, MONTHS);
      o.yAxis = valueAxis(t, { scale: false, min: 0, axisLabel: { color: t.text2, fontSize: 11, formatter: "{value} mm" } });
      o.series = [{ name: "Lluvia normal", type: "bar", data: R.monthly_normal, barMaxWidth: 24, itemStyle: { color: t.series[0], borderRadius: [4, 4, 0, 0] } },
        { name: "Rango", type: "custom", renderItem: (params, api) => {
          const lo = api.coord([api.value(0), api.value(1)]); const hi = api.coord([api.value(0), api.value(2)]);
          return { type: "line", shape: { x1: lo[0], y1: lo[1], x2: hi[0], y2: hi[1] }, style: { stroke: t.text2, lineWidth: 1.5 } };
        }, data: R.monthly_p10.map((lo, k) => [k, lo, R.monthly_p90[k]]), z: 5, silent: true, tooltip: { show: false } }];
      o.tooltip.formatter = titled(axisTooltip({ rows: (list) => list.filter((q) => q.seriesName === "Lluvia normal").map((q) => ({
        color: t.series[0], value: `${N(q.value, 0)} mm`, label: `normal (${N(R.monthly_p10[q.dataIndex], 0)}–${N(R.monthly_p90[q.dataIndex], 0)} mm)` })) }),
      (list) => MONTHS_LONG[list[0].dataIndex]);
      ch.setOption(o);
      c1.card.append(chartFooter({ onTable: () => tableView(["Mes", "Normal (mm)", "Año seco, p10 (mm)", "Año lluvioso, p90 (mm)"],
        MONTHS_LONG.map((m, k) => [m, N(R.monthly_normal[k], 0), N(R.monthly_p10[k], 0), N(R.monthly_p90[k], 0)])) }));

      barsWithTrend(c2.node, t, R.annual.year, R.annual.total, R.trend, t.series[0], "mm", 0, "lluvia anual");
      window.echarts.getInstanceByDom(c2.node).setOption({ series: [{ markLine: refLine(R.normal_total, base, t) }] });
      c2.card.append(chartFooter({ onTable: () => tableView(["Año", "Lluvia (mm)", "Racha seca más larga (días)", "Día más lluvioso (mm)"],
        R.annual.year.map((y, k) => [String(y), N(R.annual.total[k], 0), String(R.dry_spell.longest[k]), N(R.rx1day.value[k], 0)])) }));
    });
  }

  // ================================================================ 3. surazos
  {
    const def = S.definition;
    const peak = S.by_month.map((v, k) => [v, k]).sort((x, y) => y[0] - x[0]).slice(0, 3).map(([, k]) => k).sort((x, y) => x - y).map((k) => MONTHS_LONG[k]);
    const c1 = chartCard("Surazos por mes", `Total de ${y0}–${y1}: ${S.count} surazos detectados.`, 240);
    const c2 = chartCard("Qué pasa durante un surazo", "Promedio de todos los surazos detectados, desde 3 días antes hasta 6 días después de su llegada.", 260,
      [legendLine(t.series[1], "Máxima"), legendLine(t.series[0], "Media"), legendLine(t.series[2], "Mínima")]);
    const c3 = chartCard("La presión durante un surazo", "Mismo promedio, para la presión a nivel del mar: el aire frío es más denso y la presión sube.", 220);
    art.append(chapter("surazos", "Capítulo 3", "Surazos: el frío que llega del sur",
      p("Un surazo es la entrada de aire frío desde el sur, que avanza desde la Argentina por el este de los Andes. En Santa Cruz se siente como un cambio brusco: "
        + "el viento gira al sur, la temperatura cae varios grados en horas y el cielo suele cubrirse."),
      p(`Para contarlos se marcó como surazo cada día en que, respecto del anterior, la temperatura media cae al menos ${N(def.t_drop, 0)} °C, `
        + `el viento dominante viene del sur (entre sureste y suroeste) y la presión sube al menos ${N(def.p_rise, 0)} hPa. `
        + `Con esa regla llegan ${N(S.mean_per_year, 1)} surazos por año en promedio, sobre todo en ${listJoin(peak)}. `
        + `Entre el día anterior y el más frío de los tres siguientes, la temperatura media baja en promedio ${N(S.mean_drop, 1)} °C.`),
      c1.card, c2.card,
      p(`¿Llegan menos que antes? El número de surazos por año ${trendText(S.trend, "por año", { up: "aumenta", down: "disminuye", decimals: 2 })}: `
        + `${N(S.first_decade, 1)} por año en la primera década y ${N(S.last_decade, 1)} en la última. El calentamiento no los hizo desaparecer. Los más intensos del registro:`),
      tableView(["Fecha de llegada", "Media antes (°C)", "Media después (°C)", "Caída (°C)", "Mínima (°C)"],
        S.strongest.map((e) => [dateText(e.date), N(e.t_before, 1), N(e.t_after, 1), N(e.drop, 1), N(e.t_min, 1)])),
      c3.card));
    draws.push(() => {
      const ch = createChart(c1.node);
      const o = baseOption(t);
      o.xAxis = categoryAxis(t, MONTHS);
      o.yAxis = valueAxis(t, { scale: false, min: 0 });
      o.series = [{ name: "Surazos", type: "bar", data: S.by_month, barMaxWidth: 24, itemStyle: { color: t.series[0], borderRadius: [4, 4, 0, 0] } }];
      o.tooltip.formatter = titled(axisTooltip({ rows: (list) => list.map((q) => ({ color: t.series[0], value: String(q.value), label: "surazos" })) }), (list) => MONTHS_LONG[list[0].dataIndex]);
      ch.setOption(o);

      const comp = S.composite;
      const days = comp.offset.map((d) => (d === 0 ? "llegada" : d > 0 ? `+${d}` : String(d)));
      const ch2 = createChart(c2.node);
      const o2 = baseOption(t);
      o2.xAxis = categoryAxis(t, days, { boundaryGap: false });
      o2.yAxis = valueAxis(t, { axisLabel: { color: t.text2, fontSize: 11, formatter: "{value} °C" } });
      o2.series = [lineSeries("Máxima", comp.t_max, t.series[1], { showSymbol: true, symbolSize: 7 }),
        lineSeries("Media", comp.t_mean, t.series[0], { showSymbol: true, symbolSize: 7 }),
        lineSeries("Mínima", comp.t_min, t.series[2], { showSymbol: true, symbolSize: 7 })];
      o2.tooltip.formatter = titled(axisTooltip({ rows: (list) => list.map((q) => ({ color: [t.series[1], t.series[0], t.series[2]][q.seriesIndex],
        value: `${N(q.value, 1)} °C`, label: q.seriesName.toLowerCase() })) }), (list) => (list[0].axisValue === "llegada" ? "Día de llegada" : `Día ${list[0].axisValue}`));
      ch2.setOption(o2);

      const ch3 = createChart(c3.node);
      const o3 = baseOption(t);
      o3.xAxis = categoryAxis(t, days, { boundaryGap: false });
      o3.yAxis = valueAxis(t, { axisLabel: { color: t.text2, fontSize: 11, formatter: "{value} hPa" } });
      o3.series = [lineSeries("Presión", comp.pmsl_mean, t.series[0], { showSymbol: true, symbolSize: 7 })];
      o3.tooltip.formatter = titled(axisTooltip({ rows: (list) => list.map((q) => ({ color: t.series[0], value: `${N(q.value, 1)} hPa`, label: "presión media" })) }),
        (list) => (list[0].axisValue === "llegada" ? "Día de llegada" : `Día ${list[0].axisValue}`));
      ch3.setOption(o3);
    });
  }

  // ================================================================ 4. wind
  {
    const rose = await loadJSON("windrose.json");
    const c1 = chartCard("De dónde viene el viento", "Porcentaje de horas por dirección, 1991–2020. Cada época suma 100 %.", 360,
      [legendRect(t.series[0], "Época lluviosa (nov–mar)"), legendRect(t.series[1], "Época seca (may–sep)")]);
    const ss = V.seasons;
    art.append(chapter("viento", "Capítulo 4", "El viento: norte casi siempre, sur cuando llega el frío",
      p(`El viento dominante en Santa Cruz es del norte. En la época lluviosa viene del norte (de noroeste a noreste) el ${N(ss.lluviosa.north * 100, 0)} % de los días `
        + `y del sur solo el ${N(ss.lluviosa.south * 100, 0)} %. En la época seca, con los surazos, el viento sur sube al ${N(ss.seca.south * 100, 0)} % de los días `
        + `y la velocidad media pasa de ${N(ss.lluviosa.speed, 0)} a ${N(ss.seca.speed, 0)} km/h. `
        + `La ráfaga más fuerte del registro fue de ${N(V.max_gust.value, 0)} km/h, el ${dateText(V.max_gust.date)}.`),
      c1.card,
      p(`La velocidad media del viento ${trendText(V.speed_trend, "km/h", { up: "aumenta", down: "disminuye", decimals: 2 })}.`)));
    draws.push(() => {
      const ch = createChart(c1.node);
      const o = baseOption(t);
      const share = (months) => {
        const tot = new Array(16).fill(0); let all = 0;
        for (const m of months) rose.hours[m - 1].forEach((row, s) => row.forEach((c) => { tot[s] += c; all += c; }));
        return tot.map((x) => +((x / all) * 100).toFixed(1));
      };
      const wet = share([11, 12, 1, 2, 3]), dry = share([5, 6, 7, 8, 9]);
      o.polar = { radius: ["5%", "75%"] };
      o.angleAxis = { type: "category", data: DIRS, startAngle: 90 + 11.25, axisLine: { lineStyle: { color: t.axis } }, axisTick: { show: false },
        axisLabel: { color: t.text2, fontSize: 11 }, splitLine: { show: true, lineStyle: { color: t.grid } } };
      o.radiusAxis = { axisLine: { show: false }, axisTick: { show: false }, axisLabel: { color: t.text2, fontSize: 10, formatter: (v) => `${N(v, Number.isInteger(v) ? 0 : 1)} %` }, splitLine: { lineStyle: { color: t.grid } } };
      o.series = [
        { name: "Época lluviosa", type: "bar", coordinateSystem: "polar", data: wet, barGap: "0%", itemStyle: { color: t.series[0], borderColor: t.surface, borderWidth: 1 } },
        { name: "Época seca", type: "bar", coordinateSystem: "polar", data: dry, itemStyle: { color: t.series[1], borderColor: t.surface, borderWidth: 1 } }];
      o.tooltip = { ...o.tooltip, trigger: "axis", axisPointer: { type: "shadow" } };
      o.tooltip.formatter = titled(axisTooltip({ rows: (list) => list.map((q) => ({ color: t.series[q.seriesIndex], value: `${N(q.value, 1)} %`, label: q.seriesName.toLowerCase() })) }),
        (list) => `Del ${list[0].name}`);
      ch.setOption(o);
      c1.card.append(chartFooter({ onTable: () => tableView(["Dirección", "Época lluviosa (%)", "Época seca (%)"], DIRS.map((d, k) => [d, N(wet[k], 1), N(dry[k], 1)])) }));
    });
  }

  // ================================================================ 5. sun
  {
    const c1 = chartCard("Energía solar por día, mes a mes", `Radiación global media, en kWh por metro cuadrado y por día, ${base}.`, 260);
    const best = U.best_month - 1, worst = U.worst_month - 1;
    const clearest = U.monthly_cloud.indexOf(Math.min(...U.monthly_cloud));
    art.append(chapter("sol", "Capítulo 5", "Sol: energía de sobra",
      p(`Cada metro cuadrado de suelo en Santa Cruz recibe en promedio ${N(U.annual_sw, 1)} kWh de energía solar por día, unos ${N(U.annual_sw_total, 0)} kWh al año.`),
      p(`Lo curioso es cuándo. El mes con más energía es ${MONTHS_LONG[best]} (${N(U.monthly_sw[best], 1)} kWh/m² por día), aunque es de los más nublados `
        + `(${N(U.monthly_cloud[best], 0)} % de nubosidad media). ${MONTHS_LONG[clearest][0].toUpperCase()}${MONTHS_LONG[clearest].slice(1)} es el mes más despejado `
        + `(${N(U.monthly_cloud[clearest], 0)} %) y recibe menos: ${N(U.monthly_sw[clearest], 1)} kWh/m². El mínimo es ${MONTHS_LONG[worst]} (${N(U.monthly_sw[worst], 1)}). `
        + "Pesa más la altura del sol que las nubes: en verano el sol del mediodía está casi vertical sobre Santa Cruz y, aun entre nubes, entrega mucha más energía que el sol bajo del invierno."),
      c1.card));
    draws.push(() => {
      const ch = createChart(c1.node);
      const o = baseOption(t);
      o.xAxis = categoryAxis(t, MONTHS);
      o.yAxis = valueAxis(t, { scale: false, min: 0, name: "kWh/m²" });
      o.series = [{ name: "Radiación", type: "bar", data: U.monthly_sw, barMaxWidth: 24, itemStyle: { color: t.series[3], borderRadius: [4, 4, 0, 0] } }];
      o.tooltip.formatter = titled(axisTooltip({ rows: (list) => list.map((q) => ({ color: t.series[3], value: `${N(q.value, 2)} kWh/m²`,
        label: `por día · ${N(U.monthly_cloud[q.dataIndex], 0)} % de nubosidad` })) }), (list) => MONTHS_LONG[list[0].dataIndex]);
      ch.setOption(o);
      c1.card.append(chartFooter({ onTable: () => tableView(["Mes", "Radiación (kWh/m² por día)", "Índice de claridad", "Nubosidad (%)"],
        MONTHS_LONG.map((m, k) => [m, N(U.monthly_sw[k], 2), N(U.monthly_kt[k], 2), N(U.monthly_cloud[k], 0)])) }));
    });
  }

  // ================================================================ 6. water and soil
  {
    const tr = L.trend;
    const recentDry = L.driest_years.filter((d) => d.year >= y1 - 9).length;
    const c1 = chartCard("Lluvia y demanda de agua de la atmósfera", "Lluvia anual frente a la evapotranspiración de referencia (el agua que pediría un pasto bien regado).", 280,
      [legendLine(t.series[0], "Lluvia"), legendLine(t.series[1], "Evapotranspiración de referencia")]);
    const c2 = chartCard("Humedad del suelo al final de la época seca", "Promedio de agosto a octubre, capa de 28 cm a 1 m.", 260,
      [legendLine(t.series[0], "Humedad del suelo"), legendLine(t.text2, "Tendencia", true)]);
    art.append(chapter("suelo", "Capítulo 6", "Agua y suelo: la atmósfera pide más",
      p(`La atmósfera de Santa Cruz "pide" cada año unos ${N(L.normal_et0, 0)} mm de agua (evapotranspiración de referencia), más de lo que llueve en un año normal. `
        + `Esa demanda ${trendText(tr.et0, "mm", { up: "aumenta", down: "disminuye", decimals: 0 })}, empujada por el calor y por un aire más seco: `
        + `el déficit de presión de vapor ${trendText(tr.vpd_mean, "kPa", { up: "aumenta", down: "disminuye", decimals: 3 })}.`),
      c1.card,
      p(`El resultado es un balance hídrico (lluvia menos demanda) que ${trendText(tr.wbal, "mm", { up: "mejora", down: "empeora", decimals: 0 })}`,
        tr.wbal.significant ? `: unos ${N(Math.abs(tr.wbal.total), 0)} mm por año ${tr.wbal.total < 0 ? "menos" : "más"} que en ${tr.wbal.from}. ` : ". ",
        `Al final de la época seca, la humedad del suelo entre 28 cm y 1 m ${trendText(tr.sm_dry_season, "m³/m³", { up: "aumenta", down: "disminuye", decimals: 3 })}. `,
        `Los cinco años con el suelo más seco fueron ${listJoin(L.driest_years.map((d) => d.year).sort())}`,
        recentDry >= 3 ? `: ${recentDry} de ellos en la última década.` : "."),
      c2.card));
    draws.push(() => {
      const ch = createChart(c1.node);
      const o = baseOption(t);
      const yrs = L.annual.year;
      o.xAxis = categoryAxis(t, yrs.map(String));
      o.yAxis = valueAxis(t, { axisLabel: { color: t.text2, fontSize: 11, formatter: "{value} mm" } });
      o.series = [lineSeries("Lluvia", R.annual.total, t.series[0], { showSymbol: true, symbolSize: 6 }),
        lineSeries("Evapotranspiración de referencia", L.annual.et0, t.series[1], { showSymbol: true, symbolSize: 6 })];
      o.tooltip.formatter = axisTooltip({ res: "year", rows: (list) => list.map((q) => ({ color: t.series[q.seriesIndex], value: `${N(q.value, 0)} mm`, label: q.seriesName.toLowerCase() })) });
      ch.setOption(o);
      c1.card.append(chartFooter({ onTable: () => tableView(["Año", "Lluvia (mm)", "Evapotranspiración (mm)", "Balance (mm)"],
        yrs.map((y, k) => [String(y), N(R.annual.total[k], 0), N(L.annual.et0[k], 0), fmtSigned(L.annual.wbal[k], 0)])) }));

      const ch2 = createChart(c2.node);
      const o2 = baseOption(t);
      const ts = tr.sm_dry_season;
      o2.xAxis = categoryAxis(t, yrs.map(String));
      o2.yAxis = valueAxis(t, { axisLabel: { color: t.text2, fontSize: 11, formatter: (x) => N(x, 2) }, name: "m³/m³" });
      o2.series = [lineSeries("Humedad del suelo", L.annual.sm_dry_season, t.series[0], { showSymbol: true, symbolSize: 6 })];
      if (ts) o2.series.push(trendSeries(t, yrs, ts, 4));
      o2.tooltip.formatter = axisTooltip({ res: "year", rows: (list) => list.map((q) => ({ color: q.seriesName === "Tendencia" ? t.text2 : t.series[0],
        dash: q.seriesName === "Tendencia", value: `${N(q.value, 3)} m³/m³`, label: q.seriesName.toLowerCase() })) });
      ch2.setOption(o2);
    });
  }

  // ================================================================ 7. validation
  if (val) {
    const st = a.validation.station;
    const vx = val.t_max, vn = val.t_min, vm = val.t_mean;
    const agree = (v) => Math.abs(v.trend.era5_trend.per_decade - v.trend.station_trend.per_decade) < 0.1;
    const cm = chartCard("Temperatura media: reanálisis y estación, año por año", "Anomalía anual respecto del promedio de cada fuente, usando solo los días en que ambas tienen dato.", 260,
      [legendLine(t.series[0], "ERA5 (este portal)"), legendLine(t.series[1], `Estación ${st.name}`)]);
    const cx = chartCard("Temperatura máxima: reanálisis y estación", "Lo mismo para la máxima, donde las dos fuentes difieren más.", 260,
      [legendLine(t.series[0], "ERA5 (este portal)"), legendLine(t.series[1], `Estación ${st.name}`)]);
    art.append(chapter("validacion", "Capítulo 7", "¿Qué tan confiables son estos datos?",
      p(`Para comprobarlo se comparó el reanálisis con el registro de la estación del aeropuerto El Trompillo, a ${N(st.distance_km, 1)} km del punto del portal `
        + `(${st.source}). Solo se usan los días en que ambos tienen dato: ${vx.n_days.toLocaleString("es")} días de temperatura máxima y media, y ${vn.n_days.toLocaleString("es")} de mínima.`),
      p(`Día a día, el reanálisis sigue muy de cerca al termómetro real: la correlación es de ${N(vm.r, 2)} para la media, ${N(vn.r, 2)} para la mínima y ${N(vx.r, 2)} para la máxima. `
        + `Las mínimas coinciden casi exactamente (diferencia media ${Math.abs(vn.bias) < 0.05 ? "prácticamente nula" : `de ${fmtSigned(vn.bias, 1)} °C`}), pero las máximas del reanálisis son ${N(Math.abs(vx.bias), 1)} °C ${vx.bias < 0 ? "más bajas" : "más altas"} en promedio. `
        + "Es lo esperable de un modelo que promedia una celda de varios kilómetros, con campo alrededor, frente a un termómetro en medio de una ciudad que se calienta de día."),
      cm.card,
      p(`Lo más importante es si las tendencias coinciden. Para la temperatura media, sí: ${fmtSigned(vm.trend.era5_trend.per_decade, 2)} °C por década en el reanálisis y `
        + `${fmtSigned(vm.trend.station_trend.per_decade, 2)} °C en la estación${agree(vm) ? ", prácticamente lo mismo" : ""}. `
        + `Para la mínima, ${fmtSigned(vn.trend.era5_trend.per_decade, 2)} y ${fmtSigned(vn.trend.station_trend.per_decade, 2)} °C. `
        + `Para la máxima, no: el reanálisis sube ${fmtSigned(vx.trend.era5_trend.per_decade, 2)} °C por década y la estación ${fmtSigned(vx.trend.station_trend.per_decade, 2)}. `
        + (txOverstated ? "Por eso este análisis se apoya en la temperatura media y en las noches, y trata con cautela las cifras de máximas." : "")),
      cx.card,
      el("p", { class: "note" }, "Por el sesgo de las máximas, todos los umbrales de calor y frío del portal son relativos a cada fecha (percentiles) y no valores fijos como \"35 °C\". "
        + "La lluvia no se pudo validar: en GHCN-Daily la estación solo tiene " + `${val.p_sum.n_months}` + " meses con lluvia registrada casi todos los días.")));
    const drawPair = (node, v) => {
      const ch = createChart(node);
      const o = baseOption(t);
      const tr = v.trend;
      o.xAxis = categoryAxis(t, tr.year.map(String));
      o.yAxis = valueAxis(t, { axisLabel: { color: t.text2, fontSize: 11, formatter: "{value} °C" } });
      o.series = [lineSeries("ERA5", tr.era5, t.series[0], { showSymbol: true, symbolSize: 6 }),
        lineSeries("Estación", tr.station, t.series[1], { showSymbol: true, symbolSize: 6 })];
      o.tooltip.formatter = axisTooltip({ res: "year", rows: (list) => list.map((q) => ({ color: t.series[q.seriesIndex], value: `${fmtSigned(q.value, 2)} °C`,
        label: q.seriesIndex === 0 ? "ERA5" : `estación (${tr.n_days[q.dataIndex]} días)` })) });
      ch.setOption(o);
    };
    draws.push(() => {
      drawPair(cm.node, vm);
      drawPair(cx.node, vx);
      cx.card.append(chartFooter({ note: "estación: NOAA GHCN-Daily vía Meteostat",
        onTable: () => tableView(["Año", "Media ERA5", "Media estación", "Máxima ERA5", "Máxima estación", "Días"],
          vx.trend.year.map((y, k) => [String(y), fmtSigned(vm.trend.era5[k], 2), fmtSigned(vm.trend.station[k], 2), fmtSigned(vx.trend.era5[k], 2),
            fmtSigned(vx.trend.station[k], 2), String(vx.trend.n_days[k])])) }));
    });
  }

  // ================================================================ summary
  art.append(chapter("resumen", "Para cerrar", "En resumen",
    el("ul", { class: "prose" },
      el("li", {}, tm.significant && tm.per_decade > 0
        ? `Santa Cruz se calentó ${N(tm.total, 1)} °C entre ${tm.from} y ${tm.to}${val && agree(val.t_mean) ? ", y el termómetro del aeropuerto lo confirma" : ""}. `
        : "La temperatura media no muestra un calentamiento claro en el período. ",
      `Las noches cálidas pasaron de ${N(ex.first_decade.tn90p, 0)} a ${N(ex.last_decade.tn90p, 0)} por año.`),
      el("li", {}, `Llueve ${N(R.normal_total, 0)} mm en un año normal, casi dos tercios entre noviembre y marzo. La lluvia anual ${trendText(R.trend, "mm", { up: "aumenta", down: "disminuye", decimals: 0 })}.`),
      el("li", {}, `La demanda de agua de la atmósfera ${trendText(L.trend.et0, "mm", { up: "aumenta", down: "disminuye", decimals: 0 })}, y los suelos terminan la época seca ${L.trend.sm_dry_season?.significant && L.trend.sm_dry_season.per_decade < 0 ? "cada vez más secos" : "sin una tendencia clara"}.`),
      el("li", {}, `Llegan unos ${N(S.mean_per_year, 0)} surazos por año, sobre todo ${surazoSeason}, y su frecuencia ${S.trend?.significant ? "cambió" : "no cambió de forma clara"}.`),
      el("li", {}, `Hay sol de sobra: ${N(U.annual_sw, 1)} kWh/m² por día en promedio, con el máximo en pleno verano.`)),
    p("¿Quieres comprobarlo tú? Todo lo de esta página se puede reproducir en el ", el("a", { href: "#/laboratorio" }, "Laboratorio"),
      " o con los datos de la sección ", el("a", { href: "#/datos" }, "Datos"), "."),
    el("p", { class: "small muted" }, `Análisis calculado con datos hasta el ${a.data_end.split("-").reverse().join("/")}.`)));

  for (const draw of draws) draw();
}

/** The three busiest months, as "de julio a septiembre" when they are consecutive. */
function peakMonths(byMonth) {
  const top = byMonth.map((v, k) => [v, k]).sort((x, y) => y[0] - x[0]).slice(0, 3).map(([, k]) => k).sort((x, y) => x - y);
  const consecutive = top[1] === top[0] + 1 && top[2] === top[1] + 1;
  return consecutive ? `de ${MONTHS_LONG[top[0]]} a ${MONTHS_LONG[top[2]]}` : `en ${listJoin(top.map((k) => MONTHS_LONG[k]))}`;
}

/** "a, b y c" — joined by hand because Spanish decimals contain commas. */
function listJoin(items) {
  const xs = items.map(String);
  return xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} y ${xs[xs.length - 1]}`;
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
