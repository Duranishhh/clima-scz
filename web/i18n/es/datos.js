export default {
  "dt.title": "Datos y metodología",
  "dt.lead": "De dónde salen los datos, cómo se transforman y qué limitaciones tienen. Todo el proceso es código abierto y reproducible.",

  // ---- source
  "dt.fig.vars": "variables de cada día",
  "dt.fig.days": ({ from }) => `días seguidos, sin huecos, desde ${from}`,
  "dt.fig.hours": "horas de datos procesadas",
  "dt.fig.daily": "Cada día",
  "dt.fig.dailyLabel": "se agregan los datos nuevos, solos",
  "dt.vars.more": ({ n }) => `Ver las ${n} variables`,
  "dt.vars.less": "Ver menos",
  "dt.dl.button": "Descargar todo (CSV)",
  "dt.source.title": "Fuente",
  // before <link> mid <ERA5> and <ERA5-Land> after
  "dt.source.before": "Todos los valores históricos provienen de la ",
  "dt.source.link": "API histórica de Open-Meteo",
  "dt.source.mid": ", que distribuye el reanálisis ",
  "dt.source.and": " y ",
  "dt.source.after": " del Centro Europeo de Pronósticos a Medio Plazo (ECMWF), producido por el Copernicus Climate Change Service.",
  "dt.source.reanalysis": "Un reanálisis no es una estación meteorológica: es un modelo físico de la atmósfera que se corrige continuamente con millones de observaciones "
    + "(estaciones, globos sonda, aviones, satélites). El resultado es un registro completo, hora por hora y sin vacíos, para cualquier punto del planeta.",
  "dt.source.point": "Punto: ",
  "dt.source.pointText": ({ lat, lon }) => `${lat}, ${lon} (centro de Santa Cruz de la Sierra, ~420 m de altitud).`,
  "dt.source.period": "Período: ",
  "dt.source.periodText": ({ from, to, n, years }) => `${from} a ${to}: ${n} días, unos ${years} años.`,
  "dt.source.model": "Modelo: ",
  "dt.source.modelText": "ERA5-Seamless (ERA5-Land a ~9 km para temperatura y humedad; ERA5 a ~28 km para el resto).",
  "dt.source.baseline": "Período de referencia: ",
  "dt.source.baselineText": ({ a, b }) => `${a}–${b}, la normal climática estándar de la Organización Meteorológica Mundial. `
    + `"Normal" y "anomalía" siempre se refieren a él.`,
  "dt.source.update": "Actualización: ",
  "dt.source.updateText": "una tarea automática descarga cada mañana los últimos 14 días y agrega los que ya están completos. ERA5 se publica con unos 5 días de retraso. También suma las lecturas nuevas de los aeropuertos.",

  // ---- what was measured
  "dt.meas.title": "Lo medido en la ciudad",
  "dt.meas.lead": "ERA5 es un modelo. El portal lo compara con lo que se midió en Santa Cruz, y suma lo que un modelo no ve:",
  "dt.meas.airports": "Los dos aeropuertos: ",
  "dt.meas.airportsText": ({ n }) => `${n} lecturas, una por hora, de Viru Viru (desde julio de 1984, las 24 horas) y de El Trompillo (desde 1979; cierra de noche). `
    + "Traen temperatura, humedad, viento, visibilidad, lluvia y lo que anotó el observador: humo, niebla o tormenta. Son del ",
  "dt.meas.airportsLink": "archivo horario de NOAA",
  "dt.meas.airportsAfter": ", de dominio público, y llegan con unos tres días de retraso.",
  "dt.meas.gauge": "El pluviómetro oficial: ",
  "dt.meas.gaugeText": "la lluvia y la temperatura media de cada mes desde 1990, sin meses faltantes, medidas por el SENAMHI en El Trompillo. ",
  "dt.meas.gaugeSource": "Fuente: Instituto Nacional de Estadística.",
  "dt.meas.gaps": "Lo medido tiene huecos, y aquí no se rellenan. Cada cuadro es un mes: cuanto más intenso, más días con dato. "
    + "El hueco grande de la lluvia, de 2009 a 2018, está en el archivo original: se anotaba que llovía, pero la cantidad no llegó.",
  "dt.cov.what": "Días con dato de",
  "dt.cov.t_max": "Máxima", "dt.cov.t_min": "Mínima", "dt.cov.rain": "Lluvia", "dt.cov.notes": "Humo, niebla y tormenta",
  "dt.cov.tip": "de los días del mes tienen dato",

  // ---- the weather now
  "dt.now.title": "El tiempo ahora",
  "dt.now.obsBefore": "La tarjeta \"Ahora en Santa Cruz\" de la página de inicio no usa el reanálisis: "
    + "muestra lo que miden en ese momento los sensores de los aeropuertos. "
    + "Son los reportes METAR horarios de El Trompillo (en la ciudad) y de Viru Viru (16 km al norte, abierto las 24 horas), obtenidos de la ",
  "dt.now.obsAfter": " de la Universidad Estatal de Iowa. Se usa El Trompillo si reportó en la última hora y cuarto; si no, el reporte más reciente de Viru Viru. "
    + "Si ninguno reportó en 3 horas, se muestra la estimación del modelo de Open-Meteo y la tarjeta lo indica.",
  "dt.now.fcBefore": "El pronóstico de 24 horas y 7 días viene de la ",
  "dt.now.fcLink": "API de pronóstico de Open-Meteo",
  "dt.now.fcAfter": ". Todo se consulta desde tu navegador, se guarda 10 minutos para no repetir consultas y se actualiza solo mientras la página está abierta.",

  // ---- why these choices
  "dt.why.title": "Por qué estas decisiones",
  "dt.why.since.title": "Por qué desde 1979. ",
  "dt.why.since.body": "Es el comienzo de la era satelital. Antes, el reanálisis sobre el interior de Sudamérica se apoya en muy pocas observaciones, "
    + "así que las primeras décadas son menos confiables y pueden inventar tendencias que no existieron.",
  "dt.why.model.title": "Por qué un modelo fijo. ",
  "dt.why.model.body": "La opción por defecto de Open-Meteo combina varios modelos y cambia a otro (ECMWF IFS) a partir de 2017. "
    + "Un cambio de modelo a mitad de la serie puede parecer un cambio de clima. Este portal fija ERA5-Seamless para todo el período, "
    + "así un cambio de modelo no se confunde con uno del clima.",
  "dt.why.hourly.title": "Por qué se agregan los datos horarios aquí. ",
  "dt.why.hourly.body": "En lugar de pedir resúmenes diarios ya hechos, se descargan los valores horarios y se agregan con reglas documentadas "
    + "(tabla de abajo). Así cada número diario se puede rastrear hasta las 24 horas que lo forman, y se aprovechan variables que solo existen hora a hora.",
  "dt.why.extremes.title": "Por qué no se eliminan valores extremos. ",
  "dt.why.extremes.body": "Un filtro estadístico de atípicos borraría justamente los surazos y las olas de calor, que son los días más interesantes. "
    + "Solo se verifica que cada valor sea físicamente posible; si alguno no lo es, la actualización se detiene en lugar de publicar datos dudosos.",

  // ---- limitations
  "dt.limits.title": "Limitaciones",
  "dt.limits.cell": "El reanálisis representa una celda de entre 9 y 28 km, no un punto exacto. Suaviza los extremos locales: en días muy calurosos la máxima real "
    + "en la ciudad suele ser más alta que la del modelo. Por eso los umbrales de calor de este portal son relativos (percentiles de cada fecha) y no fijos.",
  "dt.limits.stationBefore": "Los valores absolutos pueden diferir de los de un termómetro concreto, como el de un aeropuerto. Las variaciones de un día a otro, la estacionalidad "
    + "y las tendencias son mucho más confiables que el valor exacto de un día. El capítulo de validación del ",
  "dt.limits.stationLink": "Análisis",
  "dt.limits.stationAfter": " mide esa diferencia con los termómetros de los dos aeropuertos.",
  "dt.limits.urban": "El efecto urbano (la ciudad más caliente que el campo) y el humo de los chaqueos no están bien representados en ERA5.",
  "dt.limits.revised": "Los últimos días pueden ser revisados por el ECMWF; por eso la actualización relee siempre las dos últimas semanas.",

  // ---- variables table
  "dt.vars.title": "Variables",
  "dt.vars.lead": ({ n, measured }) => `Las ${n} variables diarias de ERA5 y las ${measured} medidas en los aeropuertos, cómo se calculan a partir de los datos horarios y cómo se agrupan por semana, mes o año en el explorador.`,
  "dt.vars.filter": "Filtrar variables…",
  "dt.vars.filterLabel": "Filtrar variables",
  "dt.col.variable": "Variable",
  "dt.col.unit": "Unidad",
  "dt.col.category": "Categoría",
  "dt.col.daily": "Cálculo diario",
  "dt.col.resample": "Por mes/año",
  "dt.col.desc": "Descripción",
  "dt.res.mean": "promedio",
  "dt.res.sum": "suma",
  "dt.res.circular": "media vectorial",
  "dt.calc.derived": ({ formula }) => `Derivada: ${formula}`,
  "dt.calc.astro": "cálculo astronómico",
  // agg: the variable's aggregation text; source: the Open-Meteo hourly variable it comes from
  "dt.calc.hourly": ({ agg, source }) => `${agg} de ${source}`,
  "dt.timeNote": "Convención horaria: Open-Meteo registra las cantidades acumuladas (lluvia, radiación, sol, evapotranspiración, ráfagas) "
    + "al final de la hora que cubren, por eso se asignan a la hora anterior antes de agrupar por día local (UTC−4). "
    + "Un día solo se publica cuando tiene sus 24 horas.",

  // ---- left out
  "dt.out.title": "Lo que se dejó fuera, y por qué",
  "dt.out.snow": "Nieve (nevada, espesor, equivalente en agua): ",
  "dt.out.snowWhy": "siempre cero en Santa Cruz.",
  "dt.out.rain": "Lluvia separada de la precipitación: ",
  "dt.out.rainWhy": "idéntica a la precipitación total, porque no nieva.",
  "dt.out.code": "Código de tiempo (OMM): ",
  "dt.out.codeWhy": "Open-Meteo lo deduce solo de la nubosidad y la lluvia, así que no agrega información.",
  "dt.out.tilted": "Radiación inclinada e instantánea: ",
  "dt.out.tiltedWhy": "repiten la radiación global con otro formato.",
  "dt.out.empty": "Índice UV, CAPE, visibilidad, albedo y otras: ",
  "dt.out.emptyWhy": "la API no las ofrece para este modelo (vuelven vacías).",

  // ---- downloads
  "dt.dl.title": "Descargas",
  "dt.dl.all": ({ n, rows }) => ` — todo junto, un día por fila (${rows} filas): las ${n} variables de ERA5 y, en columnas aparte, lo medido en los aeropuertos.`,
  "dt.dl.csv": ({ n }) => ` — solo las ${n} variables de ERA5.`,
  "dt.dl.airports": " — solo lo medido cada día en Viru Viru (vv) y El Trompillo (et), con sus huecos.",
  "dt.dl.hourly": ({ n }) => ` — los dos aeropuertos hora por hora desde 1979: ${n} lecturas.`,
  "dt.dl.columns": " — qué es cada columna, en qué unidad está y de dónde sale.",
  "dt.dl.gaugeBefore": "En GitHub está también ",
  "dt.dl.gaugeAfter": ", la lluvia oficial de cada mes (no se puede usar con fines comerciales sin permiso del INE).",
  "dt.dl.chartsBefore": "Cada gráfico del portal se puede guardar como imagen con el ícono de su esquina; en Explorar y en el Laboratorio, ",
  "dt.dl.chartsAfter": " baja los datos exactos que muestra.",
  "dt.dl.codeBefore": "El código del proceso completo (descarga, agregación, validación y portal) está en ",
  "dt.dl.codeAfter": ".",
};
