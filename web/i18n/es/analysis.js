// Analysis page. Sentences built from data are functions, so each language owns
// its grammar; numbers and dates arrive already formatted.

// Verbs for a trend that goes up / down, chosen by the subject of the sentence.
const VERBS = {
  rose: ["subió", "bajó"],
  rise: ["suben", "bajan"],
  grow: ["aumenta", "disminuye"],
  gain: ["gana", "pierde"],
  onset: ["se atrasa", "se adelanta"],
  spell: ["se alarga", "se acorta"],
  balance: ["mejora", "empeora"],
};

export default {
  // ---------------------------------------------------------------- shared
  "an.pval": ({ p, small }) => (small ? "p < 0,001" : `p = ${p}`),
  "an.pct": ({ v }) => `${v} %`,
  "an.trend": ({ kind, dir, value, unit, p }) => {
    // "rise" has a plural subject ("las máximas suben"); the other subjects are singular.
    const plural = kind === "rise";
    if (dir === "nodata") return `no ${plural ? "tienen" : "tiene"} datos suficientes para estimar una tendencia`;
    if (dir === "flat") return `no ${plural ? "muestran" : "muestra"} una tendencia clara (${value} ${unit} por década, ${p}, no significativa)`;
    return `${VERBS[kind][dir === "up" ? 0 : 1]} ${value} ${unit} por década (${p})`;
  },
  "an.unit.days": "días",
  "an.unit.perYear": "por año",
  "an.months.range": ({ a, b }) => `de ${a} a ${b}`,
  "an.months.list": ({ list }) => `en ${list}`,
  "an.chapter": ({ n }) => `Capítulo ${n}`,
  "an.col.month": "Mes",
  "an.col.rainMm": "Lluvia (mm)",
  "an.max": "Máxima",
  "an.mean": "Media",
  "an.min": "Mínima",
  "an.anomaly": ({ v }) => `anomalía ${v} °C`,

  // ---------------------------------------------------------------- intro
  "an.title": "Qué dicen los datos",
  "an.article.before": "El estudio completo, con sus métodos y referencias, está en ",
  "an.article.link": "este artículo",
  "an.lead": ({ years, y0, y1 }) => `Un recorrido por ${years} años del clima de Santa Cruz de la Sierra (${y0}–${y1}), con los datos de este portal. `
    + "Cada cifra se recalcula sola cuando llegan datos nuevos. Las tendencias se estiman con la pendiente de Theil-Sen y la prueba de Mann-Kendall; "
    + "se llaman \"significativas\" cuando p < 0,05.",
  "an.find.temp": ({ a, b }) => `cambio de la temperatura media, ${a}–${b}`,
  "an.find.nights": ({ a, b }) => `noches cálidas por año (${a} frente a ${b})`,
  "an.find.hot": ({ limit, a, b }) => `días de ${limit} °C o más por año, medidos en Viru Viru (${a.from}–${a.to} frente a ${b.from}–${b.to})`,
  "an.find.rain": ({ dir }) => ({ flat: "Sin cambio claro", up: "Llueve más", down: "Llueve menos" })[dir],
  "an.find.rainLabel": ({ a, b }) => `en el pluviómetro oficial de la ciudad, ${a}–${b}`,
  "an.find.surazos": ({ n }) => `${n} por año`,
  "an.find.surazosLabel": ({ season }) => `surazos en promedio, sobre todo ${season}`,
  "an.find.smoke": ({ hours }) => `${hours} h`,
  "an.find.smokeLabel": ({ year }) => `de humo denso en ${year}, el año con más`,
  "an.toc": "Capítulos",
  "an.toc.calor": "1. Calentamiento",
  "an.toc.lluvia": "2. Lluvia",
  "an.toc.surazos": "3. Surazos",
  "an.toc.viento": "4. Viento",
  "an.toc.sol": "5. Sol",
  "an.toc.suelo": "6. Agua y suelo",
  "an.toc.validacion": "7. ¿Son confiables?",
  "an.toc.humo": "8. El humo",
  "an.toc.resumen": "En resumen",

  // ---------------------------------------------------------------- 1. warming
  "an.ch1.title": ({ warming }) => (warming ? "Sí, Santa Cruz se está calentando" : "¿Santa Cruz se está calentando?"),
  "an.ch1.annualMean": "Temperatura media anual",
  "an.ch1.c1.sub": ({ base, mean }) => `Cada punto es un año. Línea discontinua: tendencia. Línea gris: promedio ${base} (${mean} °C).`,
  "an.ch1.c2.title": "Noches cálidas por año",
  "an.ch1.c2.sub": ({ base }) => `Días cuya mínima supera el percentil 90 de ${base} para esa fecha. Por definición, en ${base} hubo ~36 por año.`,
  "an.ch1.warmNights": "Noches cálidas",
  "an.ch1.warmNightsLower": "noches cálidas",
  "an.ch1.p1": ({ trend, from, to, sig, total, warmer, decades, top3 }) => `La temperatura media anual ${trend} entre ${from} y ${to}`
    + (sig ? `: ${total} °C en total. ` : ". ")
    + `${warmer ? "Cada década fue más cálida que la anterior" : "La temperatura media por década fue"}: ${decades}. `
    + `Los tres años más calurosos del registro son ${top3}.`,
  "an.ch1.decade": ({ value, decade, first }) =>
    `${value} °C ${decade.endsWith("s") ? `${first ? "en la década de" : "en la de"} ${decade.slice(0, 4)}` : `en ${decade}`}`,
  "an.ch1.p2": ({ tx, tn }) => `Las máximas ${tx} y las mínimas ${tn}. `,
  "an.ch1.seasons": ({ dryFaster, dry, wet }) => `El calentamiento de las máximas es mayor en la época ${dryFaster ? "seca (mayo–septiembre)" : "lluviosa (noviembre–marzo)"}: `
    + `${dry} °C por década en la seca y ${wet} °C en la lluviosa. `,
  "an.ch1.txCheck": ({ from, agree }) => (agree
    ? `El termómetro del aeropuerto Viru Viru midió desde ${from} la misma subida de las máximas (capítulo 7).`
    : "Ojo con las máximas: el termómetro del aeropuerto Viru Viru muestra otro ritmo de cambio (capítulo 7)."),
  "an.ch1.p3": ({ base, first, last, warm0, warm1, cold0, cold1, hot0, hot1 }) =>
    `Donde más se nota es en los extremos. Una "noche cálida" es una cuya mínima está entre el 10 % más alto de lo que era normal para esa fecha en ${base}. `
    + `En ${first} había ${warm0} por año; en ${last}, ${warm1}. `
    + `Las noches frías bajaron de ${cold0} a ${cold1} por año. `
    + `Con la misma regla, los días muy calurosos pasaron de ${hot0} a ${hot1} por año.`,
  "an.ch1.meanTemp": "Temperatura media",
  "an.ch1.col.mean": "Media (°C)",
  "an.ch1.col.max": "Máxima media (°C)",
  "an.ch1.col.min": "Mínima media (°C)",
  "an.ch1.col.cold": "Noches frías",
  "an.ch1.col.hot": "Días muy calurosos",
  "an.ch1.c3.title": ({ limit }) => `Días de ${limit} °C o más en Viru Viru`,
  "an.ch1.c3.sub": "Cuántos días al año el termómetro del aeropuerto llegó a esa temperatura.",
  "an.ch1.hotDays": "Días por año",
  "an.ch1.hotLower": ({ limit }) => `días de ${limit} °C o más`,
  "an.ch1.col.hotMeasured": ({ limit }) => `Días de ${limit} °C o más`,
  "an.ch1.hot": ({ limit, a, first, b, last, year, days }) =>
    `Con un termómetro real se puede contar de otra forma: los días en que Viru Viru llegó a ${limit} °C. `
    + `Entre ${a.from} y ${a.to} fueron ${first} por año en promedio; entre ${b.from} y ${b.to}, ${last}. El récord es ${year}, con ${days}.`,

  // ---------------------------------------------------------------- 2. rain
  "an.ch2.title": "La lluvia: mucha, pero concentrada",
  "an.ch2.c1.title": "Lluvia de cada mes en un año normal",
  "an.ch2.c1.sub": ({ base }) => `Promedio ${base}, en el modelo y en el pluviómetro oficial de El Trompillo.`,
  "an.ch2.c2.title": "Lluvia de cada año: el modelo y el pluviómetro",
  "an.ch2.c2.sub": ({ from }) => `Total anual. La serie oficial del pluviómetro empieza en ${from}.`,
  "an.ch2.era5": "ERA5 (este portal)",
  "an.ch2.gauge": "Pluviómetro oficial, El Trompillo",
  "an.ch2.gaugeShort": "pluviómetro",
  "an.ch2.source": "Pluviómetro. Fuente: Instituto Nacional de Estadística.",
  "an.ch2.p1": ({ total, share, wettest, wetMm, driest, dryMm, era5 }) =>
    `En un año normal, el pluviómetro oficial de la ciudad junta unos ${total} mm. No se reparten: el ${share} % llega entre noviembre y marzo. `
    + `${wettest} es el mes más lluvioso (${wetMm} mm) y ${driest} el más seco (${dryMm} mm). `
    + `El reanálisis dibuja el mismo calendario con menos agua: ${era5} mm al año.`,
  "an.ch2.p2": ({ era5, since, from, to, measured, confirmed }) =>
    `¿Llueve menos que antes? Según ERA5, la lluvia anual ${era5} desde ${since}. `
    + `El pluviómetro ${confirmed ? "coincide" : "no lo confirma"}: entre ${from} y ${to}, su total anual ${measured}.`,
  "an.ch2.p3": ({ from, to, before, since, after, viruBefore, viruAfter }) =>
    `Los dos se fueron separando. En ${from}–${to}, ERA5 daba un ${before} % menos de lluvia que el pluviómetro; desde ${since}, un ${after} % menos. `
    + `En Viru Viru, que mide aparte, pasa algo parecido: de un ${viruBefore} % menos a un ${viruAfter} % menos, contando los mismos días. `
    + "Por eso no se puede dar por cierto que en Santa Cruz llueva menos.",
  "an.ch2.p4": ({ wetYear, wetTotal, dryYear, dryTotal }) =>
    `De un año a otro la variación es enorme: en el pluviómetro, ${wetYear} fue el más lluvioso (${wetTotal} mm) y ${dryYear} el más seco (${dryTotal} mm). `,
  "an.ch2.onset": ({ date }) => `Según ERA5, las lluvias regulares empiezan, en mediana, alrededor del ${date}.`,
  "an.ch2.use": "ERA5 no ve bien las tormentas de pocos kilómetros, que aquí dejan buena parte del agua. "
    + "Sirve para saber qué días y qué épocas fueron lluviosos; para cantidades y tendencias, conviene el pluviómetro.",
  "an.ch2.try": "Compara mes a mes ERA5 y el pluviómetro de Viru Viru en Explorar",
  "an.ch2.correction": "Corrección, diciembre de 2026: este capítulo decía que llueve cada vez menos, según ERA5. "
    + "Al compararlo con el pluviómetro oficial se vio que esa baja no está confirmada.",
  "an.ch2.col.era5": "ERA5 (mm)",
  "an.ch2.col.gauge": "Pluviómetro (mm)",
  "an.ch2.col.p10": "ERA5, año seco (mm)",
  "an.ch2.col.p90": "ERA5, año lluvioso (mm)",
  "an.ch2.col.spell": "Racha seca más larga, ERA5 (días)",
  "an.ch2.col.rx1day": "Día más lluvioso, ERA5 (mm)",

  // ---------------------------------------------------------------- 3. surazos
  "an.ch3.title": "Surazos: el frío que llega del sur",
  "an.ch3.c1.title": "Surazos por mes",
  "an.ch3.c1.sub": ({ y0, y1, n }) => `Total de ${y0}–${y1}: ${n} surazos detectados.`,
  "an.ch3.c2.title": "Qué pasa durante un surazo",
  "an.ch3.c2.sub": "Promedio de todos los surazos detectados, desde 3 días antes hasta 6 días después de su llegada.",
  "an.ch3.c3.title": "La presión durante un surazo",
  "an.ch3.c3.sub": "Mismo promedio, para la presión a nivel del mar: el aire frío es más denso y la presión sube.",
  "an.ch3.p1": "Un surazo es la entrada de aire frío desde el sur, que avanza desde la Argentina por el este de los Andes. En Santa Cruz se siente como un cambio brusco: "
    + "el viento gira al sur, la temperatura cae varios grados en horas y el cielo suele cubrirse.",
  "an.ch3.p2": ({ drop, rise, perYear, peak, meanDrop }) =>
    `Para contarlos se marcó como surazo cada día en que, respecto del anterior, la temperatura media cae al menos ${drop} °C, `
    + `el viento dominante viene del sur (entre sureste y suroeste) y la presión sube al menos ${rise} hPa. `
    + `Con esa regla llegan ${perYear} surazos por año en promedio, sobre todo en ${peak}. `
    + `Entre el día anterior y el más frío de los tres siguientes, la temperatura media baja en promedio ${meanDrop} °C.`,
  "an.ch3.p3": ({ trend, first, last }) => `¿Llegan menos que antes? El número de surazos por año ${trend}: `
    + `${first} por año en la primera década y ${last} en la última. El calentamiento no los hizo desaparecer. Los más intensos del registro:`,
  "an.ch3.col.date": "Fecha de llegada",
  "an.ch3.col.before": "Media antes (°C)",
  "an.ch3.col.after": "Media después (°C)",
  "an.ch3.col.drop": "Caída (°C)",
  "an.ch3.col.min": "Mínima (°C)",
  "an.ch3.series": "Surazos",
  "an.ch3.seriesLower": "surazos",
  "an.ch3.arrival": "llegada",
  "an.ch3.arrivalDay": "Día de llegada",
  "an.ch3.day": "Día {d}",
  "an.ch3.pressure": "Presión",
  "an.ch3.meanPressure": "presión media",

  // ---------------------------------------------------------------- 4. wind
  "an.ch4.title": "El viento: norte casi siempre, sur cuando llega el frío",
  "an.ch4.c1.title": "De dónde viene el viento",
  "an.ch4.c1.sub": "Porcentaje de horas por dirección, 1991–2020. Cada época suma 100 %.",
  "an.ch4.p1": ({ north, south, drySouth, wetSpeed, drySpeed, gust, gustDate }) =>
    `El viento dominante en Santa Cruz es del norte. En la época lluviosa viene del norte (de noroeste a noreste) el ${north} % de los días `
    + `y del sur solo el ${south} %. En la época seca, con los surazos, el viento sur sube al ${drySouth} % de los días `
    + `y la velocidad media pasa de ${wetSpeed} a ${drySpeed} km/h. `
    + `La ráfaga más fuerte del registro fue de ${gust} km/h, el ${gustDate}.`,
  "an.ch4.p2": ({ trend }) => `La velocidad media del viento ${trend}.`,
  "an.ch4.rainy": "Época lluviosa",
  "an.ch4.dry": "Época seca",
  "an.ch4.from": ({ dir }) => `Del ${dir}`,
  "an.ch4.col.dir": "Dirección",
  "an.ch4.col.rainy": "Época lluviosa (%)",
  "an.ch4.col.dry": "Época seca (%)",

  // ---------------------------------------------------------------- 5. sun
  "an.ch5.title": "Sol: energía de sobra",
  "an.ch5.c1.title": "Energía solar por día, mes a mes",
  "an.ch5.c1.sub": ({ base }) => `Radiación global media, en kWh por metro cuadrado y por día, ${base}.`,
  "an.ch5.p1": ({ day, year }) => `Cada metro cuadrado de suelo en Santa Cruz recibe en promedio ${day} kWh de energía solar por día, unos ${year} kWh al año.`,
  "an.ch5.p2": ({ best, bestSw, bestCloud, clearest, clearCloud, clearSw, worst, worstSw }) =>
    `Lo curioso es cuándo. El mes con más energía es ${best} (${bestSw} kWh/m² por día), aunque es de los más nublados `
    + `(${bestCloud} % de nubosidad media). ${clearest} es el mes más despejado `
    + `(${clearCloud} %) y recibe menos: ${clearSw} kWh/m². El mínimo es ${worst} (${worstSw}). `
    + "Pesa más la altura del sol que las nubes: en verano el sol del mediodía está casi vertical sobre Santa Cruz y, aun entre nubes, "
    + "entrega mucha más energía que el sol bajo del invierno.",
  "an.ch5.radiation": "Radiación",
  "an.ch5.tip": ({ cloud }) => `por día · ${cloud} % de nubosidad`,
  "an.ch5.col.sw": "Radiación (kWh/m² por día)",
  "an.ch5.col.kt": "Índice de claridad",
  "an.ch5.col.cloud": "Nubosidad (%)",

  // ---------------------------------------------------------------- 6. water and soil
  "an.ch6.title": "Agua y suelo: la atmósfera pide más",
  "an.ch6.c1.title": "Lluvia y demanda de agua de la atmósfera",
  "an.ch6.c1.sub": "Lluvia anual frente a la evapotranspiración de referencia (el agua que pediría un pasto bien regado).",
  "an.ch6.c2.title": "Humedad del suelo al final de la época seca",
  "an.ch6.c2.sub": "Promedio de agosto a octubre, capa de 28 cm a 1 m.",
  "an.ch6.rain": "Lluvia (ERA5)",
  "an.ch6.gauge": "Lluvia (pluviómetro)",
  "an.ch6.et0": "Evapotranspiración de referencia",
  "an.ch6.soil": "Humedad del suelo",
  "an.ch6.p1": ({ et0, more, trend, vpd }) =>
    `La atmósfera de Santa Cruz "pide" cada año unos ${et0} mm de agua (evapotranspiración de referencia)${more ? ", más de lo que llueve en un año normal" : ""}. `
    + `Esa demanda ${trend}, empujada por el calor y por un aire más seco: `
    + `el déficit de presión de vapor ${vpd}.`,
  "an.ch6.p2": ({ trend, sig, diff, less, from }) => `El resultado es un balance hídrico (lluvia menos demanda) que ${trend}`
    + (sig ? `: unos ${diff} mm por año ${less ? "menos" : "más"} que en ${from}. ` : ". "),
  "an.ch6.soilTrend": ({ trend }) => `Al final de la época seca, la humedad del suelo entre 28 cm y 1 m ${trend}. `,
  "an.ch6.driest": ({ years, recent }) => `Los cinco años con el suelo más seco fueron ${years}`
    + (recent >= 3 ? `: ${recent} de ellos en la última década.` : "."),
  "an.ch6.check": ({ era, st, less }) =>
    `¿Cuánto de esto está medido? El aire más seco, sí: en el aeropuerto Viru Viru el déficit de vapor subió ${st} kPa por década, y en ERA5 ${era} en los mismos días. `
    + `La falta de lluvia, no: ERA5 da un ${less} % menos de agua que el pluviómetro, y esa diferencia fue creciendo (capítulo 2). `
    + "El suelo de este modelo se riega con la lluvia de ERA5, así que puede estar más seco que el real.",
  "an.ch6.col.et0": "Evapotranspiración (mm)",
  "an.ch6.col.balance": "Balance (mm)",

  // ---------------------------------------------------------------- 7. validation
  "an.ch7.title": "¿Qué tan confiables son estos datos?",
  "an.ch7.c1.title": "El reanálisis y el termómetro de Viru Viru, año por año",
  "an.ch7.c1.sub": "Cuánto se apartó cada año del promedio de su propia fuente, usando solo los días en que ambas tienen dato.",
  "an.ch7.c2.title": "Máxima: cuánto se aparta cada aeropuerto del reanálisis",
  "an.ch7.c2.sub": "Diferencia anual entre el termómetro y ERA5. Una línea que se queda cerca de cero indica que los dos cuentan lo mismo.",
  "an.ch7.c2.average": ({ year }) => `Promedio de El Trompillo antes y desde ${year}`,
  "an.ch7.era5": "ERA5 (este portal)",
  "an.ch7.viru": "Termómetro de Viru Viru",
  "an.ch7.t_mean": "Media",
  "an.ch7.t_max": "Máxima",
  "an.ch7.t_min": "Mínima",
  "an.ch7.p1": ({ readings, km, since, nViru, nTrompillo }) =>
    `Para comprobarlo se comparó el reanálisis con ${readings} lecturas de los termómetros de los dos aeropuertos, del archivo público de NOAA. `
    + `Viru Viru, ${km} km al norte, mide las 24 horas desde ${since} y es la referencia principal. `
    + "El Trompillo, dentro de la ciudad, cierra de noche, así que solo sirve para la máxima. "
    + `Se usan solo los días en que ambas fuentes tienen dato: para la máxima, ${nViru} en Viru Viru y ${nTrompillo} en El Trompillo.`,
  "an.ch7.p2": ({ rMean, rMin, rMax, maxBias, maxLower, minBias, minHigher }) =>
    `Día a día, el reanálisis sigue muy de cerca al termómetro de Viru Viru: la correlación es de ${rMean} para la media, ${rMin} para la mínima y ${rMax} para la máxima. `
    + `En promedio, sus máximas son ${maxBias} °C ${maxLower ? "más bajas" : "más altas"} y sus mínimas ${minBias} °C ${minHigher ? "más altas" : "más bajas"}. `
    + "Es lo esperable de un modelo que promedia una celda de varios kilómetros, frente a un termómetro que mide en un punto.",
  "an.ch7.p3": ({ mean, max, min, agree }) =>
    `Lo más importante es si coinciden los cambios a largo plazo${agree ? ", y coinciden" : ""}. Desde los años ochenta, la media subió ${mean.era} °C por década en el reanálisis `
    + `y ${mean.st} °C en el termómetro; la máxima, ${max.era} y ${max.st} °C, y la mínima, ${min.era} y ${min.st} °C.`,
  "an.ch7.p4": ({ era, st, year, jump, lower, between, before, after }) =>
    `El Trompillo cuenta algo distinto: su máxima sube ${st} °C por década, y la del reanálisis en esos mismos días, ${era}. `
    + `Pero la diferencia no crece de a poco, aparece de golpe alrededor de ${year}. Desde entonces ese termómetro marca ${jump} °C ${lower ? "menos" : "más"} que antes `
    + `en comparación con ERA5, y ${between} °C ${lower ? "menos" : "más"} al compararlo solo con Viru Viru, sin ERA5 de por medio. `
    + `Antes y después del salto, por separado, su máxima sube ${before.st} y ${after.st} °C por década, no muy lejos de ERA5 (${before.era} y ${after.era}). `
    + "Un salto así suele venir de un cambio de instrumento, de lugar o de forma de medir, no del clima. No se encontró un registro público que diga cuál fue.",
  "an.ch7.rain": ({ r, less }) =>
    `La lluvia es la excepción: frente al pluviómetro oficial, la correlación mensual es de ${r} y ERA5 da un ${less} % menos de agua (capítulo 2). `
    + "Y como el reanálisis suaviza las máximas, los umbrales de calor y frío del portal son relativos a cada fecha (percentiles) y no valores fijos como \"35 °C\".",
  "an.ch7.try": "Compáralos tú en Explorar",
  "an.ch7.correction": "Corrección, diciembre de 2026: este capítulo usaba solo El Trompillo y concluía que ERA5 exagera el calentamiento de las máximas. "
    + "Al sumar Viru Viru se vio que la diferencia viene de esa estación, no de ERA5.",
  "an.ch7.tip": ({ n }) => `Viru Viru (${n} días)`,
  "an.ch7.tipGap": ({ name }) => `${name} respecto de ERA5`,
  "an.ch7.source": "termómetros: NOAA GHCNh, lecturas horarias",
  "an.ch7.col.era": ({ kind }) => `${kind} ERA5`,
  "an.ch7.col.viru": ({ kind }) => `${kind} Viru Viru`,

  // ---------------------------------------------------------------- 8. smoke
  "an.ch8.title": "El humo: lo que el reanálisis no ve",
  "an.ch8.c1.title": "Horas de humo denso por año",
  "an.ch8.c1.sub": "Aeropuerto Viru Viru: horas en que el observador anotó humo y se veía a 5 km o menos. En naranja, los cinco años con más.",
  "an.ch8.c2.title": "En qué meses llega",
  "an.ch8.c2.sub": "Cada cuadro es un mes de un año: cuanto más marcado, más horas de humo denso.",
  "an.ch8.p1": ({ from }) => "ERA5 no se entera de los incendios: usa valores promedio de partículas en el aire, iguales en un año limpio y en uno de fuegos. "
    + "Los observadores de los aeropuertos, en cambio, anotan hora por hora si hay humo. "
    + `Aquí se cuenta el humo denso, el que no deja ver más allá de 5 km, en Viru Viru desde ${from}.`,
  "an.ch8.top": ({ year, hours, first }) => `${year} (${hours}${first ? " horas" : ""})`,
  "an.ch8.p2": ({ top, low, lowHours, low2, lowHours2, trend }) =>
    `No es algo reciente ni de todos los años. Los de más humo denso fueron ${top}. En el otro extremo, ${low} tuvo ${lowHours} horas y ${low2}, ${lowHours2}. `
    + `Con saltos así, el total de cada año ${trend}.`,
  "an.ch8.p3": ({ share, peak, peakHours }) =>
    `La temporada sí se repite: el ${share} % del humo denso llega entre agosto y octubre, y ${peak} es el mes con más (${peakHours} horas en promedio).`,
  "an.ch8.p4": ({ days, n, year, from, to, run }) =>
    `Cuando se instala, dura. Hubo ${days} días con humo denso las 24 horas, ${n} de ellos en ${year}. `
    + `El episodio más largo fue del ${from} al ${to}: ${run} días seguidos con al menos 6 horas de humo denso. `,
  "an.ch8.link": "Mira uno de esos días, hora por hora",
  "an.ch8.p5": ({ r }) =>
    "¿Se puede confiar en algo anotado a ojo? En los dos aeropuertos trabajan observadores distintos y cuentan casi lo mismo: "
    + `de un año a otro, la correlación entre sus anotaciones es de ${r}.`,
  "an.ch8.note": "Hasta 1992 los reportes de cada hora anotaban humo aunque se viera a 10 km; desde entonces, solo si se ve a 5 km o menos. "
    + "Contar todas las anotaciones haría creer que antes había mucho más humo. Por eso se cuenta solo el denso.",
  "an.ch8.hours": "horas de humo denso",
  "an.ch8.tip": ({ h, total }) => `${h} h de ${total}`,
  "an.ch8.source": "observadores de Viru Viru, archivo GHCNh de NOAA",
  "an.ch8.col.hours": "Humo denso (h)",

  // ---------------------------------------------------------------- summary
  "an.sum.kicker": "Para cerrar",
  "an.sum.title": "En resumen",
  "an.sum.warming": ({ warming, total, from, to, confirmed, warm0, warm1 }) => (warming
    ? `Santa Cruz se calentó ${total} °C entre ${from} y ${to}${confirmed ? ", al mismo ritmo que midió el termómetro del aeropuerto Viru Viru" : ""}. `
    : "La temperatura media no muestra un calentamiento claro en el período. ")
    + `Las noches cálidas pasaron de ${warm0} a ${warm1} por año.`,
  "an.sum.rain": ({ total, dir, from, confirmed }) => `Llueven unos ${total} mm en un año normal, la mayor parte entre noviembre y marzo. `
    + `La lluvia medida ${{ flat: "no muestra un cambio claro", up: "aumentó", down: "disminuyó" }[dir]} desde ${from}`
    + (confirmed ? ", y ERA5 coincide." : ". ERA5 dice que baja, pero cada vez se aparta más del pluviómetro."),
  "an.sum.water": ({ trend, drying }) =>
    `La demanda de agua de la atmósfera ${trend}, y los suelos del modelo terminan la época seca ${drying ? "cada vez más secos" : "sin una tendencia clara"}.`,
  "an.sum.surazos": ({ n, season, changed }) =>
    `Llegan unos ${n} surazos por año, sobre todo ${season}, y su frecuencia ${changed ? "cambió" : "no cambió de forma clara"}.`,
  "an.sum.smoke": ({ share, top, topHours, low, lowHours }) => `El humo denso, que ERA5 no ve, llega casi siempre entre agosto y octubre (el ${share} %) `
    + `y cambia mucho de un año a otro: ${topHours} horas en ${top} y ${lowHours} en ${low}.`,
  "an.sum.sun": ({ sw }) => `Hay sol de sobra: ${sw} kWh/m² por día en promedio, con el máximo en pleno verano.`,
  "an.end.before": "¿Quieres comprobarlo tú? Todo lo de esta página se puede reproducir en el ",
  "an.end.lab": "Laboratorio",
  "an.end.middle": " o con los datos de la sección ",
  "an.end.data": "Datos",
  "an.end.after": ".",
  "an.end.computed": ({ date }) => `Análisis calculado con datos hasta el ${date}.`,
};
