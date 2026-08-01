// Datos y metodología: sources, licence, how every variable is built,
// what was left out and why, and the downloads.

import { fmtDate, getTimeIndex } from "../data.js";
import { el } from "../ui.js";

export async function render(root, meta) {
  const ti = getTimeIndex();
  const years = (ti.n / 365.25).toFixed(0);

  root.append(el("div", { class: "page-head" },
    el("h1", {}, "Datos y metodología"),
    el("p", {}, "De dónde salen los datos, cómo se transforman y qué limitaciones tienen. Todo el proceso es código abierto y reproducible.")));

  const prose = el("div", { class: "prose-block" });
  root.append(prose);

  prose.append(
    el("h2", {}, "Fuente"),
    el("p", {}, "Todos los valores históricos provienen de la ",
      el("a", { href: "https://open-meteo.com/en/docs/historical-weather-api", rel: "noopener" }, "API histórica de Open-Meteo"),
      ", que distribuye el reanálisis ", el("strong", {}, "ERA5"), " y ", el("strong", {}, "ERA5-Land"),
      " del Centro Europeo de Pronósticos a Medio Plazo (ECMWF), producido por el Copernicus Climate Change Service."),
    el("p", {}, "Un reanálisis no es una estación meteorológica: es un modelo físico de la atmósfera que se corrige continuamente con millones de observaciones "
      + "(estaciones, globos sonda, aviones, satélites). El resultado es un registro completo, hora por hora y sin vacíos, para cualquier punto del planeta."),
    el("ul", {},
      el("li", {}, el("strong", {}, "Punto: "), `${meta.latitude}, ${meta.longitude} (centro de Santa Cruz de la Sierra, ~420 m de altitud).`),
      el("li", {}, el("strong", {}, "Período: "), `${fmtDate(ti.ms[0])} a ${fmtDate(ti.ms[ti.n - 1])}: ${ti.n.toLocaleString("es")} días, unos ${years} años.`),
      el("li", {}, el("strong", {}, "Modelo: "), "ERA5-Seamless (ERA5-Land a ~9 km para temperatura y humedad; ERA5 a ~28 km para el resto)."),
      el("li", {}, el("strong", {}, "Período de referencia: "), `${meta.baseline[0]}–${meta.baseline[1]}, la normal climática estándar de la Organización Meteorológica Mundial. "Normal" y "anomalía" siempre se refieren a él.`),
      el("li", {}, el("strong", {}, "Actualización: "), "una tarea automática descarga cada mañana los últimos 14 días y agrega los que ya están completos. ERA5 se publica con unos 5 días de retraso.")),

    el("h2", {}, "El tiempo ahora"),
    el("p", {}, "La tarjeta \"Ahora en Santa Cruz\" de la página de inicio no usa el reanálisis: muestra lo que miden en ese momento los sensores de los aeropuertos. "
      + "Son los reportes METAR horarios de El Trompillo (en la ciudad) y de Viru Viru (17 km al norte, abierto las 24 horas), obtenidos de la ",
      el("a", { href: "https://mesonet.agron.iastate.edu/", rel: "noopener" }, "Iowa Environmental Mesonet"),
      " de la Universidad Estatal de Iowa. Se usa El Trompillo si reportó en la última hora y cuarto; si no, el reporte más reciente de Viru Viru. "
      + "Si ninguno reportó en 3 horas, se muestra la estimación del modelo de Open-Meteo y la tarjeta lo indica."),
    el("p", {}, "El pronóstico de 24 horas y 7 días viene de la ",
      el("a", { href: "https://open-meteo.com/en/docs", rel: "noopener" }, "API de pronóstico de Open-Meteo"),
      ". Todo se consulta desde tu navegador, se guarda 10 minutos para no repetir consultas y se actualiza solo mientras la página está abierta."),

    el("h2", {}, "Por qué estas decisiones"),
    el("p", {}, el("strong", {}, "Por qué desde 1979. "), "Es el comienzo de la era satelital. Antes, el reanálisis sobre el interior de Sudamérica se apoya en muy pocas observaciones, "
      + "así que las primeras décadas son menos confiables y pueden inventar tendencias que no existieron."),
    el("p", {}, el("strong", {}, "Por qué un modelo fijo. "), "La opción por defecto de Open-Meteo combina varios modelos y cambia a otro (ECMWF IFS) a partir de 2017. "
      + "Un cambio de modelo a mitad de la serie puede parecer un cambio de clima. Este portal fija ERA5-Seamless para todo el período, así cualquier tendencia es del clima y no de la fuente."),
    el("p", {}, el("strong", {}, "Por qué se agregan los datos horarios aquí. "), "En lugar de pedir resúmenes diarios ya hechos, se descargan los valores horarios y se agregan con reglas documentadas "
      + "(tabla de abajo). Así cada número diario se puede rastrear hasta las 24 horas que lo forman, y se aprovechan variables que solo existen hora a hora."),
    el("p", {}, el("strong", {}, "Por qué no se eliminan valores extremos. "), "Un filtro estadístico de atípicos borraría justamente los surazos y las olas de calor, que son los días más interesantes. "
      + "Solo se verifica que cada valor sea físicamente posible; si alguno no lo es, la actualización se detiene en lugar de publicar datos dudosos."),

    el("h2", {}, "Limitaciones"),
    el("ul", {},
      el("li", {}, "El reanálisis representa una celda de entre 9 y 28 km, no un punto exacto. Suaviza los extremos locales: en días muy calurosos la máxima real "
        + "en la ciudad suele ser más alta que la del modelo. Por eso los umbrales de calor de este portal son relativos (percentiles de cada fecha) y no fijos."),
      el("li", {}, "Los valores absolutos pueden diferir de los de una estación concreta, como la del aeropuerto. Las variaciones de un día a otro, la estacionalidad "
        + "y las tendencias son mucho más confiables que el valor exacto de un día. El capítulo de validación del ", el("a", { href: "#/analisis" }, "Análisis"),
        " lo cuantifica contra la estación."),
      el("li", {}, "El efecto urbano (la ciudad más caliente que el campo) y el humo de los chaqueos no están bien representados en ERA5."),
      el("li", {}, "Los últimos días pueden ser revisados por el ECMWF; por eso la actualización relee siempre las dos últimas semanas.")),

    el("h2", {}, "Variables"),
    el("p", {}, `Las ${meta.variables.length} variables diarias, cómo se calculan a partir de los datos horarios y cómo se agrupan por semana, mes o año en el explorador.`),
  );

  // ---- variables table with search
  const search = el("input", { type: "search", placeholder: "Filtrar variables…", "aria-label": "Filtrar variables", style: "width:100%;max-width:360px;margin-bottom:10px" });
  const table = el("table", { class: "data" });
  table.append(el("thead", {}, el("tr", {}, ...["Variable", "Unidad", "Categoría", "Cálculo diario", "Por mes/año", "Descripción"].map((h) => el("th", { scope: "col" }, h)))));
  const tbody = el("tbody");
  const RES_TEXT = { mean: "promedio", sum: "suma", circular: "media vectorial" };
  for (const v of meta.variables) {
    const calc = v.agg === "derived" ? `Derivada: ${v.formula || "cálculo astronómico"}` : `${v.agg_text} de ${v.source}`;
    const tr = el("tr", { dataset: { q: `${v.name} ${v.id} ${v.desc} ${meta.catById[v.category].name}`.toLowerCase() } },
      el("td", { style: "white-space:normal;min-width:180px" }, v.name, el("br"), el("code", { class: "muted small" }, v.id)),
      el("td", {}, v.unit || "–"),
      el("td", {}, meta.catById[v.category].name),
      el("td", { class: "text", style: "min-width:220px" }, calc),
      el("td", {}, RES_TEXT[v.resample]),
      el("td", { class: "text" }, v.desc));
    tbody.append(tr);
  }
  table.append(tbody);
  search.addEventListener("input", () => {
    const q = search.value.toLowerCase();
    tbody.querySelectorAll("tr").forEach((tr) => { tr.style.display = !q || tr.dataset.q.includes(q) ? "" : "none"; });
  });
  root.append(el("div", {}, search, el("div", { class: "table-view", style: "max-height:600px" }, table)));

  const rest = el("div", { class: "prose-block" });
  root.append(rest);
  rest.append(
    el("p", { class: "small muted", style: "margin-top:12px" }, "Convención horaria: Open-Meteo registra las cantidades acumuladas (lluvia, radiación, sol, evapotranspiración, ráfagas) "
      + "al final de la hora que cubren, por eso se asignan a la hora anterior antes de agrupar por día local (UTC−4). Un día solo se publica cuando tiene sus 24 horas."),

    el("h2", {}, "Lo que se dejó fuera, y por qué"),
    el("ul", {},
      el("li", {}, el("strong", {}, "Nieve (nevada, espesor, equivalente en agua): "), "siempre cero en Santa Cruz."),
      el("li", {}, el("strong", {}, "Lluvia separada de la precipitación: "), "idéntica a la precipitación total, porque no nieva."),
      el("li", {}, el("strong", {}, "Código de tiempo (OMM): "), "Open-Meteo lo deduce solo de la nubosidad y la lluvia, así que no agrega información."),
      el("li", {}, el("strong", {}, "Radiación inclinada e instantánea: "), "repiten la radiación global con otro formato."),
      el("li", {}, el("strong", {}, "Índice UV, CAPE, visibilidad, albedo y otras: "), "la API no las ofrece para este modelo (vuelven vacías).")),

    el("h2", {}, "Descargas"),
    el("ul", {},
      el("li", {}, el("a", { href: "data/clima_scz_diario.csv", download: "" }, "clima_scz_diario.csv"),
        ` — las ${meta.variables.length} variables, un día por fila (${ti.n.toLocaleString("es")} filas).`),
      el("li", {}, "Cada gráfico del portal tiene su propio botón ", el("em", {}, "Descargar CSV"), " con exactamente lo que muestra."),
      el("li", {}, "El código del proceso completo (descarga, agregación, validación y portal) está en ",
        el("a", { href: "https://github.com/Duranzzz/clima-scz", rel: "noopener" }, "GitHub"), ".")),

    el("h2", {}, "Licencia y cómo citar"),
    el("p", {}, "Los datos se distribuyen bajo ", el("a", { href: "https://creativecommons.org/licenses/by/4.0/", rel: "noopener" }, "CC BY 4.0"),
      ": puedes usarlos y compartirlos citando la fuente e indicando que fueron transformados (agregados de horario a diario). El código del portal es MIT."),
    el("p", { class: "cite" }, "Zippenfenig, P. (2023). Open-Meteo.com Weather API [Computer software]. Zenodo. ",
      el("a", { href: "https://doi.org/10.5281/ZENODO.7970649", rel: "noopener" }, "https://doi.org/10.5281/ZENODO.7970649")),
    el("p", { class: "cite" }, "Hersbach, H. et al. (2023). ERA5 hourly data on single levels from 1940 to present. ECMWF. ",
      el("a", { href: "https://doi.org/10.24381/cds.adbb2d47", rel: "noopener" }, "https://doi.org/10.24381/cds.adbb2d47")),
    el("p", { class: "cite" }, "Muñoz Sabater, J. (2019). ERA5-Land hourly data from 1950 to present. ECMWF. ",
      el("a", { href: "https://doi.org/10.24381/cds.e2161bac", rel: "noopener" }, "https://doi.org/10.24381/cds.e2161bac")),
    el("p", { class: "small muted" }, "Generado con información del Copernicus Climate Change Service. Ni la Comisión Europea ni el ECMWF son responsables del uso que se haga de ella."),
  );
}
