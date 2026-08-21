// "Tu día": the weather on any date since 1979, for birthdays and other dates.
const ord = (k, fem = false) => `${k}.${fem ? "ª" : "º"}`;

export default {
  "day.kicker": "El día que naciste",
  "day.title": "¿Qué tiempo hizo ese día?",
  "day.lead": ({ first }) => `Elige tu fecha de nacimiento, o cualquier otra desde el ${first}, y mira qué tiempo hizo ese día en Santa Cruz, cómo se compara con la misma fecha de cada año y cuánto cambió el clima desde entonces.`,
  "day.pick": "Tu fecha",
  "day.invalid": ({ first, last }) => `Elige una fecha entre el ${first} y el ${last}.`,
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
  "day.card.data": "Datos: Open-Meteo.com · ERA5 (Copernicus)",
  "day.file": ({ d }) => `clima-scz-${d}.png`,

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
