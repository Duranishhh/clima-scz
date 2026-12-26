// "Tu día": the weather on any date since 1979, for birthdays and other dates.
const ord = (k, fem = false) => `${k}.${fem ? "ª" : "º"}`;

const aLas = (h) => `${+h === 1 ? "a la" : "a las"} ${h} h`;

export default {
  "day.kicker": "El día que naciste",
  "day.title": "¿Qué tiempo hizo ese día?",
  "day.lead": ({ first }) => `Elige tu fecha de nacimiento, o cualquier otra desde el ${first}, y mira qué tiempo hizo ese día en Santa Cruz, cómo se compara con la misma fecha de cada año y cuánto cambió el clima desde entonces.`,
  "day.pick": "Tu fecha",
  "day.dayCard": "Ese día en Santa Cruz",

  // summary sentence
  "day.summary": ({ temp, rain, wind }) => `Fue un día ${temp} para la fecha, ${rain}${wind ? ` y con viento del ${wind}` : ""}.`,
  "day.temp.vhot": "muy caluroso", "day.temp.hot": "caluroso", "day.temp.normal": "normal",
  "day.temp.cool": "fresco", "day.temp.vcool": "muy fresco",
  "day.rain.none": "sin lluvia", "day.rain.light": "con algo de lluvia", "day.rain.some": "con lluvia",
  "day.rain.heavy": "con lluvia fuerte",
  "day.dirs8": ["norte", "noreste", "este", "sureste", "sur", "suroeste", "oeste", "noroeste"],
  "day.surazo.today": ({ drop }) => `Ese día entró un surazo: en los días siguientes, la temperatura media llegó a bajar ${drop} °C.`,
  "day.surazo.recent": ({ date }) => `Hacía frío por un surazo que había entrado el ${date}.`,

  // facts
  "day.f.tmax": "Máxima", "day.f.tmin": "Mínima", "day.f.rain": "Lluvia",
  "day.f.wind": "Viento", "day.f.rh": "Humedad", "day.f.sun": "Sol",
  "day.read": ({ name, value }) => `Medida en ${name}: ${value} °C`,
  "day.note": "Los números grandes son la estimación del modelo para la ciudad. Lo medido es lo que marcó el termómetro del aeropuerto.",
  "day.vsNormal": ({ diff, unit }) => `${diff} ${unit} frente a lo normal`,
  "day.normalIs": ({ value }) => `Lo normal: ${value}`,
  "day.gusts": ({ v }) => `ráfagas de ${v} km/h`,
  "day.windFrom": ({ v, dir }) => `${v} km/h del ${dir}`,
  "day.sunHours": ({ v }) => `${v} h`,
  "day.rank.tmax": ({ k, n, top }) => (k === 1 ? `El más caluroso de ${n} años`
    : top ? `El ${ord(k)} más caluroso de ${n} años` : k === n ? `El más fresco de ${n} años` : `El ${ord(n - k + 1)} más fresco de ${n} años`),
  "day.rank.tmin": ({ k, n, top }) => (k === 1 ? `La noche más cálida de ${n} años`
    : top ? `La ${ord(k, true)} noche más cálida de ${n} años` : k === n ? `La noche más fría de ${n} años` : `La ${ord(n - k + 1, true)} noche más fría de ${n} años`),
  "day.rank.rain": ({ k, n }) => (k === 1 ? `El más lluvioso de ${n} años` : `El ${ord(k)} más lluvioso de ${n} años`),
  "day.rainFreq": ({ k, n }) => `Llovió en ${k} de los ${n} años en esta fecha`,

  "day.yearChart": "Ese año, día a día",
  "day.yearLine": ({ y }) => `Máxima de ${y}`,
  "day.yearBand": ({ a, b }) => `Rango normal ${a}–${b}`,
  "day.yearRange": "rango normal para la fecha",
  // share card
  "day.share.title": "Tu tarjeta",
  "day.share.sub": "Una imagen para guardar o compartir, con tus datos y las barras del clima desde ese año.",
  "day.share.download": "Descargar imagen",
  "day.share.share": "Compartir",
  "day.share.copy": "Copiar enlace",
  "day.share.copied": "Enlace copiado",
  "day.share.alt": ({ date }) => `Tarjeta con el tiempo del ${date} en Santa Cruz de la Sierra`,
  "day.share.text": ({ date }) => `El tiempo del ${date} en Santa Cruz de la Sierra`,
  "day.card.year": ({ y }) => `de ${y}`,
  "day.card.stripes": ({ a, b }) => `El clima de Santa Cruz, ${a}–${b}`,
  "day.card.since": ({ x }) => `Desde entonces se calentó ${x} °C`,
  "day.card.read": ({ name, max, min }) => `Medido en ${name}: máxima ${max}°${min ? `, mínima ${min}°` : ""}`,
  "day.card.data": "Datos: Open-Meteo.com · ERA5 (Copernicus)",
  "day.card.dataRead": "Datos: Open-Meteo.com · ERA5 (Copernicus) · NOAA",
  "day.file": ({ d }) => `clima-scz-${d}.png`,

  // hour by hour at the airports
  "day.air.title": "Hora por hora, en los aeropuertos",
  "day.air.sub": "Lo que marcaron los termómetros ese día y lo que anotaron los observadores, según los reportes que guarda NOAA.",
  "day.air.export": ({ date }) => `Hora por hora, ${date}`,
  "day.air.credit": "Datos: reportes de los aeropuertos de Santa Cruz, archivo GHCNh de NOAA",
  "day.air.none": "El archivo de NOAA no tiene lecturas de ese día en ninguno de los dos aeropuertos.",
  "day.air.range": ({ name, max, maxH, min, minH }) => `En ${name} la lectura más alta fue de ${max} °C, ${aLas(maxH)}, y la más baja, de ${min} °C, ${aLas(minH)}.`,
  "day.air.drop": ({ drop, a, b }) => `Entre las ${a} y las ${b} h la temperatura cayó ${drop} °C.`,
  "day.air.notes": ({ list }) => `Los observadores anotaron ${list}.`,
  "day.air.noted": ({ what, n }) => `${what} (${n} h)`,
  "day.air.storm": "Tormenta", "day.air.rain": "Lluvia", "day.air.fog": "Niebla", "day.air.smoke": "Humo", "day.air.wind": "Viento",
  "day.air.at": ({ name, h }) => `${name}, ${aLas(h)}`,
  "day.air.versus": ({ other, model }) => `${other ? `${other}. ` : ""}ERA5: ${model}`,
  "day.air.max": "Máxima leída", "day.air.min": "Mínima leída",
  "day.air.rainFact": "Lluvia medida",
  "day.air.rainWindow": ({ name, before }) => `${name}, en las 24 h ${before ? "hasta" : "desde"} las 8 de la mañana`,
  "day.air.rainAlso": ({ mm, before }) => `${mm} mm en las 24 h ${before ? "anteriores" : "siguientes"}`,
  "day.air.rainUnknown": "Llovió", "day.air.rainLost": "La cantidad no llegó al archivo",
  "day.air.rainNone": "Sin registro para ese día",
  "day.air.gust": "Ráfaga más fuerte", "day.air.gustNone": "No se informaron ráfagas",
  "day.air.vis": "Visibilidad más baja", "day.air.visClear": "10 km o más",
  "day.air.count": "Horas con lectura", "day.air.of24": ({ n }) => `${n} de 24`,
  "day.air.otherCount": ({ name, n }) => `${name}: ${n}`,
  "day.air.h": ({ h }) => `${h} h`,
  "day.air.calm": "Viento en calma",
  "day.air.windTip": ({ dir, v, gust }) => `Viento del ${dir}, ${v} km/h${gust ? `, ráfagas de ${gust}` : ""}`,
  "day.air.humidity": "humedad", "day.air.visibility": "visibilidad",

  // every year on that date
  "day.years.title": ({ date }) => `Cada ${date} desde 1979`,
  "day.years.sub": "La misma fecha en cada año. Los años anteriores a tu fecha están en gris; la línea es lo normal para ese día.",
  "day.years.before": "Antes de tu fecha",
  "day.years.after": "Desde tu fecha",
  "day.years.normal": ({ a, b }) => `Normal ${a}–${b}`,
  "day.years.yours": "Tu fecha",

  // since then
  "day.since.title": ({ y }) => `El clima desde ${y}`,
  "day.since.sub": "Cada barra es un año, según cuánto se apartó su temperatura media de lo normal. Desde tu año, a todo color.",
  "day.since.warming": ({ y, x }) => `Desde ${y}, la temperatura media de Santa Cruz subió unos ${x} °C, según la tendencia de todo el registro.`,
  "day.since.hottest": ({ k, n }) => (k === n ? `Los ${n} años más calurosos desde 1979 ocurrieron desde entonces.`
    : k === 0 ? `Ninguno de los ${n} años más calurosos desde 1979 ocurrió desde entonces.`
      : `${k} de los ${n} años más calurosos desde 1979 ocurrieron desde entonces.`),
  "day.since.recent": "Tu año todavía no está completo en el registro, así que aún no se puede comparar con los demás.",
};
