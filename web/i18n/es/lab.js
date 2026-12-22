/** A variable's name inside a sentence; proper names in it keep their capitals. */
const low = (s) => s[0].toLowerCase() + s.slice(1);

export default {
  // Page and tabs
  "lab.title": "Laboratorio",
  "lab.lead": "Herramientas para hacer tu propio análisis: elige una, ajusta los controles y descarga lo que encuentres.",
  "lab.tabs": "Herramientas",
  "lab.tool.comparar": "Comparar años",
  "lab.tool.correlacion": "Correlación",
  "lab.tool.dispersion": "Dispersión",
  "lab.tool.distribucion": "Distribución",
  "lab.tool.umbrales": "Umbrales y rachas",
  "lab.tool.calendario": "Calendario",
  "lab.tool.ciclo": "Ciclo diario",
  "lab.tool.viento": "Rosa de vientos",
  // Names of the downloaded CSV files
  "lab.file.comparar": "comparar-anios",
  "lab.file.correlacion": "correlaciones",
  "lab.file.dispersion": "dispersion",
  "lab.file.distribucion": "distribucion",
  "lab.file.umbrales": "umbral",
  "lab.file.calendario": "calendario",
  "lab.file.ciclo": "ciclo-diario",
  "lab.file.viento": "rosa-vientos",

  // Shared by several tools
  "lab.years": "Años",
  "lab.yearsTo": "a",
  "lab.median": "Mediana",
  "lab.medianLower": "mediana",
  "lab.medianNormal": "Mediana 1991–2020",
  "lab.days": "días",
  "lab.daysInRow": "días seguidos",
  "lab.nDays": ({ n }) => `${n} días`,
  "lab.pct": ({ v }) => `${v} %`,
  "lab.col.date": "Fecha",
  "lab.col.day": "Día",
  "lab.col.month": "Mes",
  "lab.res.label": "Resolución",
  "lab.res.day": "Diaria",
  "lab.res.month": "Mensual",
  "lab.res.year": "Anual",
  "lab.season": "Estacionalidad",
  "lab.deseason": "Quitar el ciclo anual",

  // 1. Compare years
  "lab.cmp.addYear": "Agregar año…",
  "lab.cmp.mode": "Modo",
  "lab.cmp.cumulative": "Acumulado en el año",
  "lab.cmp.years": "Años (hasta 6)",
  "lab.cmp.remove": ({ y }) => `Quitar ${y}`,
  "lab.cmp.sub": ({ name, unit, mode, n, a, b }) => `${name} (${unit})`
    + `${mode === "cum" ? ", acumulada desde el 1 de enero" : mode === "smooth" ? `, media móvil de ${n} días` : ", valores diarios"}. `
    + `La banda gris es el rango en que cae 8 de cada 10 años de ${a}–${b}; la línea discontinua, la mediana.`,
  "lab.cmp.band": "Rango normal (p10–p90)",

  // 2. Correlation
  "lab.corr.title": "Matriz de correlación",
  "lab.corr.note": "La correlación va de −1 a +1. Cerca de +1: cuando una sube, la otra también. Cerca de −1: cuando una sube, la otra baja. "
    + "Cerca de 0: no hay relación lineal. Correlación no es causalidad. Haz clic en una celda para ver la dispersión de ese par.",
  "lab.corr.set": "Conjunto",
  "lab.corr.set.principales": "Principales (12)",
  "lab.corr.set.temperatura": "Temperatura y humedad",
  "lab.corr.set.lluvia": "Lluvia, nubes y sol",
  "lab.corr.set.viento": "Viento y presión",
  "lab.corr.set.suelo": "Suelo, agua y atmósfera",
  "lab.corr.set.medido": "Modelo y medición (aeropuertos)",
  "lab.corr.set.todas": "Todas las variables",
  "lab.corr.method": "Método",
  "lab.corr.info": ({ n, obs, res, a, b, method, deseason }) =>
    `${n} variables · ${obs} ${{ day: "días", month: "meses", year: "años" }[res]} (${a}–${b}) · `
    + `${method === "pearson" ? "Pearson (relación lineal)" : "Spearman (relación monótona, robusta a extremos)"}`
    + `${deseason ? " · sin ciclo anual: compara desvíos respecto de lo normal para cada fecha" : ""}.`,

  // 3. Scatter
  "lab.sc.x": "Eje X",
  "lab.sc.y": "Eje Y",
  "lab.sc.sub": ({ x, y, ds, a, b }) => `${x} contra ${y}${ds ? ", como desvío respecto de lo normal" : ""} · ${a}–${b}.`,
  "lab.sc.data": "Datos",
  "lab.sc.regression": "Recta de regresión",
  "lab.sc.pearson": "Correlación de Pearson (r)",
  "lab.sc.spearman": "Correlación de Spearman",
  "lab.sc.r2": "Variación de Y explicada por X (R²)",
  "lab.sc.slope": ({ x, y }) => `Pendiente: ${y} por cada ${x}`,

  // 4. Distribution
  "lab.dist.hist": "Histograma",
  "lab.dist.histSub": "Cuántos días cayeron en cada intervalo de valores.",
  "lab.dist.byMonth": "Por mes",
  "lab.dist.byMonthSub": "La caja va del percentil 25 al 75 y la línea es la mediana; los bigotes, del percentil 5 al 95.",
  "lab.dist.mean": ({ sd }) => `Media (desvío ${sd})`,
  "lab.dist.max": ({ date }) => `Máximo: ${date}`,
  "lab.dist.min": ({ date }) => `Mínimo: ${date}`,
  "lab.dist.range": ({ a, b, unit }) => `${a} a ${b} ${unit}`,

  // 5. Thresholds and streaks
  "lab.thr.preset.calor": "Días muy calurosos (máxima sobre su p90)",
  "lab.thr.preset.noches": "Noches cálidas (mínima sobre su p90)",
  "lab.thr.preset.frio": "Días fríos (mínima bajo su p10)",
  "lab.thr.preset.lluvia20": "Lluvia fuerte (≥ 20 mm en el día)",
  "lab.thr.preset.seca": "Racha seca (días con < 1 mm)",
  "lab.thr.preset.rafagas": "Ráfagas de más de 60 km/h",
  "lab.thr.preset.bochorno": "Bochorno (punto de rocío > 22 °C)",
  "lab.thr.preset.medido37": "Días de 37 °C o más, medidos en Viru Viru",
  "lab.thr.preset.humo": "Días con 3 horas o más de humo denso",
  "lab.thr.preset.custom": "Personalizado…",
  "lab.thr.byYear": "Por año",
  "lab.thr.eachYear": "Cada año",
  "lab.thr.linearTrend": "Tendencia lineal",
  "lab.thr.gt": "mayor que",
  "lab.thr.lt": "menor que",
  "lab.thr.threshold": "Umbral",
  "lab.thr.daysPerYear": "Días por año",
  "lab.thr.longest": "Racha más larga",
  "lab.thr.measure": "Medir",
  "lab.thr.examples": "Ejemplos",
  "lab.thr.condition": "Condición",
  "lab.thr.sub": ({ metric, pct, op, name, a, b, val, unit }) => {
    const cond = pct
      ? `${low(name)} ${op === ">" ? "por encima del percentil 90" : "por debajo del percentil 10"} de ${a}–${b} para esa fecha`
      : `${low(name)} ${op === ">" ? "mayor que" : "menor que"} ${val} ${unit}`;
    return `${metric === "days" ? "Días por año" : "Racha más larga de días seguidos, por año"} con ${cond}. Solo años completos.`;
  },
  "lab.thr.p90": "p90 diario",
  "lab.thr.p10": "p10 diario",
  "lab.thr.avgPerYear": ({ a, b }) => `Promedio por año (${a}–${b})`,
  "lab.thr.avg": ({ a, b }) => `Promedio ${a}–${b}`,
  "lab.thr.trendDecade": ({ sig }) => `Tendencia por década${sig === null ? "" : sig ? " (significativa)" : " (no significativa)"}`,
  "lab.thr.colDays": "Días que cumplen",
  "lab.thr.top": ({ high }) => (high ? "Los 10 días con valores más altos" : "Los 10 días con valores más bajos"),
  "lab.thr.rank": "Puesto",

  // 6. Calendar
  "lab.cal.show": "Mostrar",
  "lab.cal.values": "Valores",
  "lab.cal.anomaly": "Anomalía",
  "lab.cal.sub": ({ name, year, anom, a, b, unit }) => `${name} cada día de ${year}`
    + `${anom ? `, como diferencia con lo normal de ${a}–${b} para esa fecha (rojo: más que lo normal; azul: menos)` : ` (${unit})`}.`,
  // Weekday initials, Sunday first (ECharts calendar nameMap)
  "lab.cal.dayNames": ["D", "L", "M", "M", "J", "V", "S"],
  "lab.cal.col": ({ name, unit, anom }) => `${name}${anom ? " (anomalía)" : ""} (${unit})`,

  // 7. Daily cycle
  "lab.day.heat": "Mes por hora",
  "lab.day.heatSub": "Valor medio para cada hora del día (eje horizontal) y cada mes (eje vertical), 1991–2020.",
  "lab.day.typical": "El día típico",
  "lab.day.typicalSub": "Valor medio hora por hora en los meses elegidos (1991–2020).",
  "lab.day.months": "Meses",
  "lab.day.monthsMax": "Meses (hasta 4)",
  "lab.day.var": "Variable horaria",
  "lab.day.hour": ({ h }) => `${h}h`,
  "lab.day.colHour": "Hora",
  "lab.day.note": "hora local (UTC−4)",

  // 8. Wind rose
  "lab.wind.sub": ({ period }) =>
    `De dónde sopla el viento a 10 m, ${period.toLowerCase()}: porcentaje de horas por dirección y velocidad, 1991–2020.`,
};
