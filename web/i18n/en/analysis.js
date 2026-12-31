// Analysis page. Sentences built from data are functions, so each language owns
// its grammar; numbers and dates arrive already formatted.

// Verbs for a trend that goes up / down / nowhere, chosen by the subject of the
// sentence (singular or plural, past or present).
const VERBS = {
  rose: { up: "rose by", down: "fell by", flat: "showed no clear trend", nodata: "did not have enough data to estimate a trend" },
  rise: { up: "are rising by", down: "are falling by", flat: "show no clear trend", nodata: "do not have enough data to estimate a trend" },
  grow: { up: "is rising by", down: "is falling by" },
  gain: { up: "is gaining", down: "is losing" },
  onset: { up: "is shifting later by", down: "is shifting earlier by" },
  spell: { up: "is getting longer by", down: "is getting shorter by" },
  balance: { up: "is improving by", down: "is worsening by" },
};

export default {
  // ---------------------------------------------------------------- shared
  "an.pval": ({ p, small }) => (small ? "p < 0.001" : `p = ${p}`),
  "an.pct": ({ v }) => `${v}%`,
  "an.trend": ({ kind, dir, value, unit, p }) => {
    const v = VERBS[kind];
    const amount = unit ? `${value} ${unit}` : value;
    if (dir === "nodata") return v.nodata ?? "does not have enough data to estimate a trend";
    if (dir === "flat") return `${v.flat ?? "shows no clear trend"} (${amount} per decade, ${p}, not significant)`;
    return `${dir === "up" ? v.up : v.down} ${amount} per decade (${p})`;
  },
  "an.unit.days": "days",
  // "the number of surazos per year is rising by 0.50 per decade": the subject already says "per year"
  "an.unit.perYear": "",
  "an.months.range": ({ a, b }) => `from ${a} to ${b}`,
  "an.months.list": ({ list }) => `in ${list}`,
  "an.chapter": ({ n }) => `Chapter ${n}`,
  "an.col.month": "Month",
  "an.col.rainMm": "Rain (mm)",
  "an.max": "Maximum",
  "an.mean": "Mean",
  "an.min": "Minimum",
  "an.anomaly": ({ v }) => `anomaly ${v} °C`,

  // ---------------------------------------------------------------- intro
  "an.title": "What the data tell us",
  "an.article.before": "The full study, with its methods and references, is in ",
  "an.article.link": "this article (in Spanish)",
  "an.lead": ({ years, y0, y1 }) => `A journey through ${years} years of climate in Santa Cruz de la Sierra (${y0}–${y1}), using the data on this portal. `
    + "Every figure is recalculated automatically as new data come in. Trends are estimated with the Theil–Sen slope and checked with the Mann–Kendall test; "
    + "a trend is called \"statistically significant\" when p < 0.05.",
  "an.find.temp": ({ a, b }) => `change in mean temperature, ${a}–${b}`,
  "an.find.nights": ({ a, b }) => `warm nights per year (${a} vs. ${b})`,
  "an.find.hot": ({ limit, a, b }) => `days of ${limit} °C or more a year, measured at Viru Viru (${a.from}–${a.to} vs. ${b.from}–${b.to})`,
  "an.find.rain": ({ dir }) => ({ flat: "No clear change", up: "More rain", down: "Less rain" })[dir],
  "an.find.rainLabel": ({ a, b }) => `in the city's official rain gauge, ${a}–${b}`,
  "an.find.surazos": ({ n }) => `${n} a year`,
  "an.find.surazosLabel": ({ season }) => `surazos (cold southerly surges) on average, mostly ${season}`,
  "an.find.smoke": ({ hours }) => `${hours} h`,
  "an.find.smokeLabel": ({ year }) => `of dense smoke in ${year}, the year with the most`,
  "an.toc": "Chapters",
  "an.toc.calor": "1. Warming",
  "an.toc.lluvia": "2. Rain",
  "an.toc.surazos": "3. Surazos",
  "an.toc.viento": "4. Wind",
  "an.toc.sol": "5. Sun",
  "an.toc.suelo": "6. Water and soil",
  "an.toc.validacion": "7. How reliable?",
  "an.toc.humo": "8. Smoke",
  "an.toc.resumen": "In summary",

  // ---------------------------------------------------------------- 1. warming
  "an.ch1.title": ({ warming }) => (warming ? "Yes, Santa Cruz is getting warmer" : "Is Santa Cruz getting warmer?"),
  "an.ch1.annualMean": "Mean annual temperature",
  "an.ch1.c1.sub": ({ base, mean }) => `Each dot is a year. Dashed line: trend. Grey line: ${base} average (${mean} °C).`,
  "an.ch1.c2.title": "Warm nights per year",
  "an.ch1.c2.sub": ({ base }) => `Days whose minimum is above the 90th percentile for that date in ${base}. By definition, ${base} had about 36 a year.`,
  "an.ch1.warmNights": "Warm nights",
  "an.ch1.warmNightsLower": "warm nights",
  "an.ch1.p1": ({ trend, from, to, sig, total, warmer, decades, top3 }) => `Mean annual temperature ${trend} between ${from} and ${to}`
    + (sig ? `: ${total} °C in total. ` : ". ")
    + `${warmer ? "Each decade has been warmer than the one before" : "Decade by decade, the mean temperature was"}: ${decades}. `
    + `The three hottest years on record are ${top3}.`,
  "an.ch1.decade": ({ value, decade }) => `${value} °C in ${decade.endsWith("s") ? `the ${decade}` : decade}`,
  "an.ch1.p2": ({ tx, tn }) => `Daily highs ${tx} and daily lows ${tn}. `,
  "an.ch1.seasons": ({ dryFaster, dry, wet }) => `Daily highs are warming faster in the ${dryFaster ? "dry season (May–September)" : "rainy season (November–March)"}: `
    + `${dry} °C per decade in the dry season against ${wet} °C in the rainy season. `,
  "an.ch1.txCheck": ({ from, agree }) => (agree
    ? `The thermometer at Viru Viru airport has measured the same rise in daily highs since ${from} (chapter 7).`
    : "A word of caution about the highs: the thermometer at Viru Viru airport shows a different rate of change (chapter 7)."),
  "an.ch1.p3": ({ base, first, last, warm0, warm1, cold0, cold1, hot0, hot1 }) =>
    `The change shows most clearly in the extremes. A "warm night" (TN90p) is one whose minimum falls in the top 10% of what was normal for that date in ${base}. `
    + `In ${first} there were ${warm0} a year; in ${last}, ${warm1}. `
    + `Cold nights dropped from ${cold0} to ${cold1} a year. `
    + `By the same rule, very hot days went from ${hot0} to ${hot1} a year.`,
  "an.ch1.meanTemp": "Mean temperature",
  "an.ch1.col.mean": "Mean (°C)",
  "an.ch1.col.max": "Mean maximum (°C)",
  "an.ch1.col.min": "Mean minimum (°C)",
  "an.ch1.col.cold": "Cold nights",
  "an.ch1.col.hot": "Very hot days",
  "an.ch1.c3.title": ({ limit }) => `Days of ${limit} °C or more at Viru Viru`,
  "an.ch1.c3.sub": "How many days a year the airport's thermometer reached that temperature.",
  "an.ch1.hotDays": "Days per year",
  "an.ch1.hotLower": ({ limit }) => `days of ${limit} °C or more`,
  "an.ch1.col.hotMeasured": ({ limit }) => `Days of ${limit} °C or more`,
  "an.ch1.hot": ({ limit, a, first, b, last, year, days }) =>
    `With a real thermometer there is another way to count: the days Viru Viru reached ${limit} °C. `
    + `From ${a.from} to ${a.to} there were ${first} a year on average; from ${b.from} to ${b.to}, ${last}. The record is ${year}, with ${days}.`,

  // ---------------------------------------------------------------- 2. rain
  "an.ch2.title": "Rain: plentiful, but concentrated",
  "an.ch2.c1.title": "Rain in each month of a normal year",
  "an.ch2.c1.sub": ({ base }) => `${base} average, in the model and in the official gauge at El Trompillo.`,
  "an.ch2.c2.title": "Rain each year: the model and the gauge",
  "an.ch2.c2.sub": ({ from }) => `Yearly total. The official gauge series starts in ${from}.`,
  "an.ch2.era5": "ERA5 (this portal)",
  "an.ch2.gauge": "Official gauge, El Trompillo",
  "an.ch2.gaugeShort": "gauge",
  "an.ch2.source": "Gauge. Fuente: Instituto Nacional de Estadística.",
  "an.ch2.p1": ({ total, share, wettest, wetMm, driest, dryMm, era5 }) =>
    `In a normal year the city's official rain gauge collects about ${total} mm. It is not spread evenly: ${share}% of it falls between November and March. `
    + `${wettest} is the wettest month (${wetMm} mm) and ${driest} the driest (${dryMm} mm). `
    + `The reanalysis draws the same calendar with less water: ${era5} mm a year.`,
  "an.ch2.p2": ({ era5, since, from, to, measured, confirmed }) =>
    `Does it rain less than before? According to ERA5, which starts in ${since}, annual rainfall ${era5}. `
    + `The gauge ${confirmed ? "agrees" : "does not confirm it"}: between ${from} and ${to}, its yearly total ${measured}.`,
  "an.ch2.p3": ({ from, to, before, since, after, viruBefore, viruAfter }) =>
    `The two have drifted apart. In ${from}–${to} ERA5 gave ${before}% less rain than the gauge; since ${since}, ${after}% less. `
    + `Something similar happens at Viru Viru, which measures on its own: from ${viruBefore}% less to ${viruAfter}% less, counting the same days. `
    + "That is why it cannot be taken for granted that it rains less in Santa Cruz.",
  "an.ch2.p4": ({ wetYear, wetTotal, dryYear, dryTotal }) =>
    `Rainfall varies enormously from one year to the next: in the gauge, ${wetYear} was the wettest (${wetTotal} mm) and ${dryYear} the driest (${dryTotal} mm). `,
  "an.ch2.onset": ({ date }) => `According to ERA5, the median start of the regular rains is around ${date}.`,
  "an.ch2.use": "ERA5 does not see storms a few kilometres across well, and here they bring much of the water. "
    + "It is good for telling which days and seasons were rainy; for amounts and trends, the gauge is the better guide.",
  "an.ch2.try": "Compare ERA5 and the Viru Viru gauge month by month in Explore",
  "an.ch2.correction": "Correction, December 2026: this chapter said that it rains less and less, according to ERA5. "
    + "Comparing it with the official gauge showed that this decline is not confirmed.",
  "an.ch2.col.era5": "ERA5 (mm)",
  "an.ch2.col.gauge": "Gauge (mm)",
  "an.ch2.col.p10": "ERA5, dry year (mm)",
  "an.ch2.col.p90": "ERA5, wet year (mm)",
  "an.ch2.col.spell": "Longest dry spell, ERA5 (days)",
  "an.ch2.col.rx1day": "Wettest day, ERA5 (mm)",

  // ---------------------------------------------------------------- 3. surazos
  "an.ch3.title": "Surazos: the cold that comes from the south",
  "an.ch3.c1.title": "Surazos by month",
  "an.ch3.c1.sub": ({ y0, y1, n }) => `Total for ${y0}–${y1}: ${n} surazos detected.`,
  "an.ch3.c2.title": "What happens during a surazo",
  "an.ch3.c2.sub": "Average of all the surazos detected, from 3 days before to 6 days after they arrive.",
  "an.ch3.c3.title": "Pressure during a surazo",
  "an.ch3.c3.sub": "The same average, for sea-level pressure: cold air is denser, so the pressure rises.",
  "an.ch3.p1": "A surazo is a surge of cold air from the south that pushes up from Argentina along the eastern side of the Andes. "
    + "In Santa Cruz it is felt as a sudden change: the wind swings round to the south, the temperature drops several degrees within hours "
    + "and the sky usually clouds over.",
  "an.ch3.p2": ({ drop, rise, perYear, peak, meanDrop }) =>
    `To count them, a day is classed as a surazo when, compared with the day before, the mean temperature falls by at least ${drop} °C, `
    + `the prevailing wind comes from the south (between south-east and south-west) and the pressure rises by at least ${rise} hPa. `
    + `By that rule, an average of ${perYear} surazos arrive each year, mostly in ${peak}. `
    + `Between the day before and the coldest of the next three days, the mean temperature drops by ${meanDrop} °C on average.`,
  "an.ch3.p3": ({ trend, first, last }) => `Are they becoming rarer? The number of surazos per year ${trend}: `
    + `${first} a year in the first decade and ${last} in the last. Warming has not made them disappear. The strongest on record:`,
  "an.ch3.col.date": "Arrival date",
  "an.ch3.col.before": "Mean before (°C)",
  "an.ch3.col.after": "Mean after (°C)",
  "an.ch3.col.drop": "Drop (°C)",
  "an.ch3.col.min": "Minimum (°C)",
  "an.ch3.series": "Surazos",
  "an.ch3.seriesLower": "surazos",
  "an.ch3.arrival": "arrival",
  "an.ch3.arrivalDay": "Day of arrival",
  "an.ch3.day": "Day {d}",
  "an.ch3.pressure": "Pressure",
  "an.ch3.meanPressure": "mean pressure",

  // ---------------------------------------------------------------- 4. wind
  "an.ch4.title": "Wind: almost always from the north, from the south when the cold arrives",
  "an.ch4.c1.title": "Where the wind comes from",
  "an.ch4.c1.sub": "Share of hours by direction, 1991–2020. Each season adds up to 100%.",
  "an.ch4.p1": ({ north, south, drySouth, wetSpeed, drySpeed, gust, gustDate }) =>
    `The prevailing wind in Santa Cruz is from the north. In the rainy season it blows from the north (between north-west and north-east) on ${north}% of days, `
    + `and from the south on only ${south}%. In the dry season, with the surazos, southerly winds rise to ${drySouth}% of days `
    + `and the mean speed goes from ${wetSpeed} to ${drySpeed} km/h. `
    + `The strongest gust on record was ${gust} km/h, on ${gustDate}.`,
  "an.ch4.p2": ({ trend }) => `Mean wind speed ${trend}.`,
  "an.ch4.rainy": "Rainy season",
  "an.ch4.dry": "Dry season",
  "an.ch4.from": ({ dir }) => `From the ${dir}`,
  "an.ch4.col.dir": "Direction",
  "an.ch4.col.rainy": "Rainy season (%)",
  "an.ch4.col.dry": "Dry season (%)",

  // ---------------------------------------------------------------- 5. sun
  "an.ch5.title": "Sun: energy to spare",
  "an.ch5.c1.title": "Solar energy per day, month by month",
  "an.ch5.c1.sub": ({ base }) => `Mean global radiation, in kWh per square metre per day, ${base}.`,
  "an.ch5.p1": ({ day, year }) => `Each square metre of ground in Santa Cruz receives an average of ${day} kWh of solar energy a day, about ${year} kWh a year.`,
  "an.ch5.p2": ({ best, bestSw, bestCloud, clearest, clearCloud, clearSw, worst, worstSw }) =>
    `The curious part is when. The month with the most energy is ${best} (${bestSw} kWh/m² a day), even though it is one of the cloudiest `
    + `(${bestCloud}% average cloud cover). ${clearest} is the clearest month `
    + `(${clearCloud}%) yet receives less: ${clearSw} kWh/m². The lowest is ${worst} (${worstSw}). `
    + "The height of the sun matters more than the clouds: in summer the midday sun stands almost directly overhead in Santa Cruz and, even through cloud, "
    + "delivers far more energy than the low winter sun.",
  "an.ch5.radiation": "Radiation",
  "an.ch5.tip": ({ cloud }) => `per day · ${cloud}% cloud cover`,
  "an.ch5.col.sw": "Radiation (kWh/m² per day)",
  "an.ch5.col.kt": "Clearness index",
  "an.ch5.col.cloud": "Cloud cover (%)",

  // ---------------------------------------------------------------- 6. water and soil
  "an.ch6.title": "Water and soil: a thirstier atmosphere",
  "an.ch6.c1.title": "Rain and the atmosphere's demand for water",
  "an.ch6.c1.sub": "Annual rain against reference evapotranspiration (the water that well-watered grass would use).",
  "an.ch6.c2.title": "Soil moisture at the end of the dry season",
  "an.ch6.c2.sub": "Average from August to October, in the layer from 28 cm to 1 m deep.",
  "an.ch6.rain": "Rain (ERA5)",
  "an.ch6.gauge": "Rain (gauge)",
  "an.ch6.et0": "Reference evapotranspiration",
  "an.ch6.soil": "Soil moisture",
  "an.ch6.p1": ({ et0, more, trend, vpd }) =>
    `Every year the atmosphere over Santa Cruz "asks for" about ${et0} mm of water (reference evapotranspiration)${more ? ", more than falls as rain in a normal year" : ""}. `
    + `That demand ${trend}, driven by the heat and by drier air: `
    + `the vapour pressure deficit ${vpd}.`,
  "an.ch6.p2": ({ trend, sig, diff, less, from }) => `The result is a water balance (rain minus demand) that ${trend}`
    + (sig ? `: about ${diff} mm a year ${less ? "less" : "more"} than in ${from}. ` : ". "),
  "an.ch6.soilTrend": ({ trend }) => `At the end of the dry season, soil moisture between 28 cm and 1 m deep ${trend}. `,
  "an.ch6.driest": ({ years, recent }) => `The five years with the driest soil were ${years}`
    + (recent >= 3 ? `: ${recent} of them in the last decade.` : "."),
  "an.ch6.check": ({ era, st, less }) =>
    `How much of this has been measured? The drier air has: at Viru Viru airport the vapour deficit rose by ${st} kPa per decade, and in ERA5 by ${era} on the same days. `
    + `The lack of rain has not: ERA5 gives ${less}% less water than the gauge, and that gap has been growing (chapter 2). `
    + "The soil in this model is watered with ERA5's rain, so it may be drier than the real one.",
  "an.ch6.col.et0": "Evapotranspiration (mm)",
  "an.ch6.col.balance": "Balance (mm)",

  // ---------------------------------------------------------------- 7. validation
  "an.ch7.title": "How reliable are these data?",
  "an.ch7.c1.title": "The reanalysis and the Viru Viru thermometer, year by year",
  "an.ch7.c1.sub": "How far each year was from its own source's average, using only the days on which both have data.",
  "an.ch7.c2.title": "Maximum: how far each airport is from the reanalysis",
  "an.ch7.c2.sub": "Yearly difference between the thermometer and ERA5. A line that stays near zero means both tell the same story.",
  "an.ch7.c2.average": ({ year }) => `El Trompillo average before and since ${year}`,
  "an.ch7.era5": "ERA5 (this portal)",
  "an.ch7.viru": "Viru Viru thermometer",
  "an.ch7.t_mean": "Mean",
  "an.ch7.t_max": "Maximum",
  "an.ch7.t_min": "Minimum",
  "an.ch7.p1": ({ readings, km, since, nViru, nTrompillo }) =>
    `To find out, the reanalysis was compared with ${readings} thermometer readings from the city's two airports, taken from NOAA's public archive. `
    + `Viru Viru, ${km} km to the north, has measured around the clock since ${since} and is the main reference. `
    + "El Trompillo, inside the city, closes at night, so it is only useful for the maximum. "
    + `Only the days on which both sources have data are used: for the maximum, ${nViru} at Viru Viru and ${nTrompillo} at El Trompillo.`,
  "an.ch7.p2": ({ rMean, rMin, rMax, maxBias, maxLower, minBias, minHigher }) =>
    `Day by day, the reanalysis follows the Viru Viru thermometer very closely: the correlation is ${rMean} for the mean, ${rMin} for the minimum and ${rMax} for the maximum. `
    + `On average its highs are ${maxBias} °C ${maxLower ? "lower" : "higher"} and its lows ${minBias} °C ${minHigher ? "higher" : "lower"}. `
    + "That is what you would expect from a model that averages over a cell several kilometres wide, compared with a thermometer that measures at one point.",
  "an.ch7.p3": ({ mean, max, min, agree }) =>
    `What matters most is whether the long-term changes agree${agree ? ", and they do" : ""}. Since the 1980s the mean has risen by ${mean.era} °C per decade in the reanalysis `
    + `and by ${mean.st} °C on the thermometer; the maximum, by ${max.era} and ${max.st} °C; and the minimum, by ${min.era} and ${min.st} °C.`,
  "an.ch7.p4": ({ era, st, year, jump, lower, between, before, after }) =>
    `El Trompillo tells a different story: its maximum rises by ${st} °C per decade, against ${era} in the reanalysis on the same days. `
    + `But the gap does not grow little by little, it appears all at once around ${year}. Since then that thermometer has read ${jump} °C ${lower ? "less" : "more"} than before `
    + `relative to ERA5, and ${between} °C ${lower ? "less" : "more"} when it is compared with Viru Viru alone, with no ERA5 involved. `
    + `Taken separately, before and after the step its maximum rises by ${before.st} and ${after.st} °C per decade, not far from ERA5 (${before.era} and ${after.era}). `
    + "A step like this usually comes from a change of instrument, site or measuring practice, not from the climate. No public record was found that says which one it was.",
  "an.ch7.rain": ({ r, less }) =>
    `Rain is the exception: against the official gauge, the monthly correlation is ${r} and ERA5 gives ${less}% less water (chapter 2). `
    + "And because the reanalysis smooths out the highs, the portal's heat and cold thresholds are relative to each date (percentiles) rather than fixed values such as \"35 °C\".",
  "an.ch7.try": "Compare them yourself in Explore",
  "an.ch7.correction": "Correction, December 2026: this chapter used only El Trompillo and concluded that ERA5 exaggerates the warming of daily highs. "
    + "Adding Viru Viru showed that the difference comes from that station, not from ERA5.",
  "an.ch7.tip": ({ n }) => `Viru Viru (${n} days)`,
  "an.ch7.tipGap": ({ name }) => `${name} relative to ERA5`,
  "an.ch7.source": "thermometers: NOAA GHCNh, hourly readings",
  "an.ch7.col.era": ({ kind }) => `${kind}, ERA5`,
  "an.ch7.col.viru": ({ kind }) => `${kind}, Viru Viru`,

  // ---------------------------------------------------------------- 8. smoke
  "an.ch8.title": "Smoke: what the reanalysis does not see",
  "an.ch8.c1.title": "Hours of dense smoke per year",
  "an.ch8.c1.sub": "Viru Viru airport: hours in which the observer noted smoke and could see 5 km or less. In orange, the five years with the most.",
  "an.ch8.c2.title": "The months it arrives",
  "an.ch8.c2.sub": "Each square is one month of one year: the stronger it is, the more hours of dense smoke.",
  "an.ch8.p1": ({ from }) => "ERA5 knows nothing about the fires: it uses average values of particles in the air, the same in a clean year as in a year of burning. "
    + "The airport observers, on the other hand, note hour by hour whether there is smoke. "
    + `What is counted here is dense smoke, the kind that hides everything beyond 5 km, at Viru Viru since ${from}.`,
  "an.ch8.top": ({ year, hours, first }) => `${year} (${hours}${first ? " hours" : ""})`,
  "an.ch8.p2": ({ top, low, lowHours, low2, lowHours2, trend }) =>
    `It is neither recent nor an every-year event. The years with the most dense smoke were ${top}. At the other end, ${low} had ${lowHours} hours and ${low2} had ${lowHours2}. `
    + `With swings like these, the yearly total ${trend}.`,
  "an.ch8.p3": ({ share, peak, peakHours }) =>
    `The season does repeat itself: ${share}% of the dense smoke arrives between August and October, and ${peak} is the month with the most (${peakHours} hours on average).`,
  "an.ch8.p4": ({ days, n, year, from, to, run }) =>
    `Once it settles in, it lasts. There were ${days} days with dense smoke around the clock, ${n} of them in ${year}. `
    + `The longest episode ran from ${from} to ${to}: ${run} days in a row with at least 6 hours of dense smoke. `,
  "an.ch8.link": "See one of those days, hour by hour",
  "an.ch8.p5": ({ r }) =>
    "Can something judged by eye be trusted? Different observers work at the two airports, and they tell almost the same story: "
    + `from one year to the next, the correlation between their notes is ${r}.`,
  "an.ch8.note": "Until 1992 the hourly reports noted smoke even with 10 km of visibility; since then, only with 5 km or less. "
    + "Counting every note would suggest that there used to be far more smoke. That is why only dense smoke is counted.",
  "an.ch8.hours": "hours of dense smoke",
  "an.ch8.tip": ({ h, total }) => `${h} h out of ${total}`,
  "an.ch8.source": "Viru Viru observers, NOAA's GHCNh archive",
  "an.ch8.col.hours": "Dense smoke (h)",

  // ---------------------------------------------------------------- summary
  "an.sum.kicker": "Wrapping up",
  "an.sum.title": "In summary",
  "an.sum.warming": ({ warming, total, from, to, confirmed, warm0, warm1 }) => (warming
    ? `Santa Cruz warmed by ${total} °C between ${from} and ${to}${confirmed ? ", at the same pace the Viru Viru airport thermometer recorded" : ""}. `
    : "Mean temperature shows no clear warming over the period. ")
    + `Warm nights went from ${warm0} to ${warm1} a year.`,
  "an.sum.rain": ({ total, dir, from, confirmed }) => `A normal year brings about ${total} mm of rain, most of it between November and March. `
    + `Measured rainfall ${{ flat: "shows no clear change", up: "has increased", down: "has decreased" }[dir]} since ${from}`
    + (confirmed ? ", and ERA5 agrees." : ". ERA5 says it is falling, but it drifts further and further from the gauge."),
  "an.sum.water": ({ trend, drying }) => `The atmosphere's demand for water ${trend}, `
    + `and the model's soils ${drying ? "are ending the dry season drier and drier" : "show no clear trend at the end of the dry season"}.`,
  "an.sum.surazos": ({ n, season, changed }) =>
    `About ${n} surazos arrive each year, mostly ${season}, and their frequency ${changed ? "has changed" : "has not clearly changed"}.`,
  "an.sum.smoke": ({ share, top, topHours, low, lowHours }) => `Dense smoke, which ERA5 does not see, almost always arrives between August and October (${share}%) `
    + `and varies widely from year to year: ${topHours} hours in ${top} and ${lowHours} in ${low}.`,
  "an.sum.sun": ({ sw }) => `There is sun to spare: ${sw} kWh/m² a day on average, peaking in high summer.`,
  "an.end.before": "Want to check for yourself? Everything on this page can be reproduced in the ",
  "an.end.lab": "Lab",
  "an.end.middle": " or with the data in the ",
  "an.end.data": "Data",
  "an.end.after": " section.",
  "an.end.computed": ({ long }) => `Analysis computed from data up to ${long}.`,
};
