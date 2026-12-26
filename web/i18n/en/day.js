// "Your day": the weather on any date since 1979, for birthdays and other dates.
const ord = (k) => {
  const s = k % 100 >= 11 && k % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" }[k % 10] || "th");
  return `${k}${s}`;
};

const clock = (h) => `${String(h).padStart(2, "0")}:00`;
const at = (h) => `at ${clock(h)}`;

export default {
  "day.kicker": "The day you were born",
  "day.title": "What was the weather like that day?",
  "day.lead": ({ first }) => `Pick your birthday, or any other date since ${first}, and see what the weather was like in Santa Cruz that day, how it compares with the same date in every other year and how much the climate has changed since.`,
  "day.pick": "Your date",
  "day.dayCard": "That day in Santa Cruz",

  "day.summary": ({ temp, rain, wind }) => `It was a ${temp} day for the time of year, ${rain}${wind ? `, with wind from the ${wind}` : ""}.`,
  "day.temp.vhot": "very hot", "day.temp.hot": "warm", "day.temp.normal": "typical",
  "day.temp.cool": "cool", "day.temp.vcool": "very cool",
  "day.rain.none": "dry", "day.rain.light": "with a little rain", "day.rain.some": "with rain",
  "day.rain.heavy": "with heavy rain",
  "day.dirs8": ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"],
  "day.surazo.today": ({ drop }) => `A surazo, a cold surge from the south, arrived that day: over the following days the mean temperature fell by up to ${drop} °C.`,
  "day.surazo.recent": ({ date }) => `It was cold after a surazo, a cold surge from the south, that arrived on ${date}.`,

  "day.f.tmax": "High", "day.f.tmin": "Low", "day.f.rain": "Rain",
  "day.f.wind": "Wind", "day.f.rh": "Humidity", "day.f.sun": "Sunshine",
  "day.read": ({ name, value }) => `Measured at ${name}: ${value} °C`,
  "day.note": "The large numbers are the model's estimate for the city. What was measured is what the airport's thermometer read.",
  "day.vsNormal": ({ diff, unit }) => `${diff} ${unit} vs. normal`,
  "day.normalIs": ({ value }) => `Normal: ${value}`,
  "day.gusts": ({ v }) => `gusts of ${v} km/h`,
  "day.windFrom": ({ v, dir }) => `${dir} ${v} km/h`,
  "day.sunHours": ({ v }) => `${v} h`,
  "day.rank.tmax": ({ k, n, top }) => (k === 1 ? `The hottest of ${n} years`
    : top ? `${ord(k)} hottest of ${n} years` : k === n ? `The coolest of ${n} years` : `${ord(n - k + 1)} coolest of ${n} years`),
  "day.rank.tmin": ({ k, n, top }) => (k === 1 ? `The warmest night of ${n} years`
    : top ? `${ord(k)} warmest night of ${n} years` : k === n ? `The coldest night of ${n} years` : `${ord(n - k + 1)} coldest night of ${n} years`),
  "day.rank.rain": ({ k, n }) => (k === 1 ? `The wettest of ${n} years` : `${ord(k)} wettest of ${n} years`),
  "day.rainFreq": ({ k, n }) => `It rained on this date in ${k} of ${n} years`,

  "day.yearChart": "That year, day by day",
  "day.yearLine": ({ y }) => `${y} daily high`,
  "day.yearBand": ({ a, b }) => `${a}–${b} normal range`,
  "day.yearRange": "normal range for the date",
  "day.share.title": "Your card",
  "day.share.sub": "An image to keep or share, with your day and the climate stripes since that year.",
  "day.share.download": "Download image",
  "day.share.share": "Share",
  "day.share.copy": "Copy link",
  "day.share.copied": "Link copied",
  "day.share.alt": ({ date }) => `Card with the weather on ${date} in Santa Cruz de la Sierra`,
  "day.share.text": ({ date }) => `The weather on ${date} in Santa Cruz de la Sierra`,
  "day.card.year": ({ y }) => `${y}`,
  "day.card.stripes": ({ a, b }) => `The climate of Santa Cruz, ${a}–${b}`,
  "day.card.since": ({ x }) => `It has warmed ${x} °C since then`,
  "day.card.read": ({ name, max, min }) => `Measured at ${name}: high ${max}°${min ? `, low ${min}°` : ""}`,
  "day.card.data": "Data: Open-Meteo.com · ERA5 (Copernicus)",
  "day.card.dataRead": "Data: Open-Meteo.com · ERA5 (Copernicus) · NOAA",
  "day.file": ({ d }) => `clima-scz-${d}.png`,

  // hour by hour at the airports
  "day.air.title": "Hour by hour, at the airports",
  "day.air.sub": "What the thermometers read that day and what the observers noted, from the reports kept by NOAA.",
  "day.air.export": ({ date }) => `Hour by hour, ${date}`,
  "day.air.credit": "Data: reports of Santa Cruz's airports, NOAA's GHCNh archive",
  "day.air.none": "NOAA's archive has no readings for that day at either airport.",
  "day.air.range": ({ name, max, maxH, min, minH }) => `At ${name} the highest reading was ${max} °C, ${at(maxH)}, and the lowest ${min} °C, ${at(minH)}.`,
  "day.air.drop": ({ drop, a, b }) => `Between ${clock(a)} and ${clock(b)} the temperature fell ${drop} °C.`,
  "day.air.notes": ({ list }) => `Noted by the observers: ${list}.`,
  "day.air.noted": ({ what, n }) => `${what} (${n} h)`,
  "day.air.storm": "Storm", "day.air.rain": "Rain", "day.air.fog": "Fog", "day.air.smoke": "Smoke", "day.air.wind": "Wind",
  "day.air.at": ({ name, h }) => `${name}, ${at(h)}`,
  "day.air.versus": ({ other, model }) => `${other ? `${other}. ` : ""}ERA5: ${model}`,
  "day.air.max": "Highest reading", "day.air.min": "Lowest reading",
  "day.air.rainFact": "Measured rain",
  "day.air.rainWindow": ({ name, before }) => `${name}, in the 24 h ${before ? "up to" : "from"} 08:00`,
  "day.air.rainAlso": ({ mm, before }) => `${mm} mm in the 24 h ${before ? "before" : "after"}`,
  "day.air.rainUnknown": "It rained", "day.air.rainLost": "The amount did not reach the archive",
  "day.air.rainNone": "No record for that day",
  "day.air.gust": "Strongest gust", "day.air.gustNone": "No gusts were reported",
  "day.air.vis": "Lowest visibility", "day.air.visClear": "10 km or more",
  "day.air.count": "Hours with a reading", "day.air.of24": ({ n }) => `${n} of 24`,
  "day.air.otherCount": ({ name, n }) => `${name}: ${n}`,
  "day.air.h": ({ h }) => clock(h),
  "day.air.calm": "Calm wind",
  "day.air.windTip": ({ dir, v, gust }) => `Wind from ${dir}, ${v} km/h${gust ? `, gusts of ${gust}` : ""}`,
  "day.air.humidity": "humidity", "day.air.visibility": "visibility",

  "day.years.title": ({ date }) => `Every ${date} since 1979`,
  "day.years.sub": "The same date in every year. Years before your date are grey; the line is the normal for that day.",
  "day.years.before": "Before your date",
  "day.years.after": "From your date",
  "day.years.normal": ({ a, b }) => `${a}–${b} normal`,
  "day.years.yours": "Your date",

  "day.since.title": ({ y }) => `The climate since ${y}`,
  "day.since.sub": "Each stripe is a year, coloured by how far its mean temperature was from normal. From your year on, in full colour.",
  "day.since.warming": ({ y, x }) => `Since ${y}, the mean temperature in Santa Cruz has risen by about ${x} °C, going by the trend over the whole record.`,
  "day.since.hottest": ({ k, n }) => (k === n ? `All ${n} of the hottest years since 1979 came after it.`
    : k === 0 ? `None of the ${n} hottest years since 1979 came after it.`
      : `${k} of the ${n} hottest years since 1979 came after it.`),
  "day.since.recent": "Your year is not complete in the record yet, so it cannot be compared with the others.",
};
