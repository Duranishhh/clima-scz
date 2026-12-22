/** A variable's name inside a sentence; proper names in it keep their capitals. */
const low = (s) => s[0].toLowerCase() + s.slice(1);

export default {
  // Page and tabs
  "lab.title": "Lab",
  "lab.lead": "Tools for your own analysis: pick one, adjust the controls and download whatever you find.",
  "lab.tabs": "Tools",
  "lab.tool.comparar": "Compare years",
  "lab.tool.correlacion": "Correlation",
  "lab.tool.dispersion": "Scatter plot",
  "lab.tool.distribucion": "Distribution",
  "lab.tool.umbrales": "Thresholds and streaks",
  "lab.tool.calendario": "Calendar",
  "lab.tool.ciclo": "Daily cycle",
  "lab.tool.viento": "Wind rose",
  // Names of the downloaded CSV files
  "lab.file.comparar": "compare-years",
  "lab.file.correlacion": "correlations",
  "lab.file.dispersion": "scatter",
  "lab.file.distribucion": "distribution",
  "lab.file.umbrales": "threshold",
  "lab.file.calendario": "calendar",
  "lab.file.ciclo": "daily-cycle",
  "lab.file.viento": "wind-rose",

  // Shared by several tools
  "lab.years": "Years",
  "lab.yearsTo": "to",
  "lab.median": "Median",
  "lab.medianLower": "median",
  "lab.medianNormal": "Median 1991–2020",
  "lab.days": "days",
  "lab.daysInRow": "consecutive days",
  "lab.nDays": ({ n, count }) => (count === 1 ? `${n} day` : `${n} days`),
  "lab.pct": ({ v }) => `${v}%`,
  "lab.col.date": "Date",
  "lab.col.day": "Day",
  "lab.col.month": "Month",
  "lab.res.label": "Resolution",
  "lab.res.day": "Daily",
  "lab.res.month": "Monthly",
  "lab.res.year": "Yearly",
  "lab.season": "Seasonality",
  "lab.deseason": "Remove the annual cycle",

  // 1. Compare years
  "lab.cmp.addYear": "Add a year…",
  "lab.cmp.mode": "Mode",
  "lab.cmp.cumulative": "Cumulative over the year",
  "lab.cmp.years": "Years (up to 6)",
  "lab.cmp.remove": ({ y }) => `Remove ${y}`,
  "lab.cmp.sub": ({ name, unit, mode, n, a, b }) => `${name} (${unit})`
    + `${mode === "cum" ? ", cumulative from 1 January" : mode === "smooth" ? `, ${n}-day moving average` : ", daily values"}. `
    + `The grey band is the range that 8 in 10 years of ${a}–${b} fall within; the dashed line is the median.`,
  "lab.cmp.band": "Normal range (p10–p90)",

  // 2. Correlation
  "lab.corr.title": "Correlation matrix",
  "lab.corr.note": "Correlation ranges from −1 to +1. Near +1: when one rises, so does the other. Near −1: when one rises, the other falls. "
    + "Near 0: there is no linear relationship. Correlation is not causation. Click a cell to see the scatter plot for that pair.",
  "lab.corr.set": "Set",
  "lab.corr.set.principales": "Key variables (12)",
  "lab.corr.set.temperatura": "Temperature and humidity",
  "lab.corr.set.lluvia": "Rain, clouds and sun",
  "lab.corr.set.viento": "Wind and pressure",
  "lab.corr.set.suelo": "Soil, water and atmosphere",
  "lab.corr.set.medido": "Model and measurements (airports)",
  "lab.corr.set.todas": "All variables",
  "lab.corr.method": "Method",
  "lab.corr.info": ({ n, obs, count, res, a, b, method, deseason }) => {
    const unit = { day: ["day", "days"], month: ["month", "months"], year: ["year", "years"] }[res][count === 1 ? 0 : 1];
    return `${n} variables · ${obs} ${unit} (${a}–${b}) · `
      + `${method === "pearson" ? "Pearson (linear relationship)" : "Spearman (monotonic relationship, robust to extremes)"}`
      + `${deseason ? " · annual cycle removed: compares departures from normal for each date" : ""}.`;
  },

  // 3. Scatter
  "lab.sc.x": "X axis",
  "lab.sc.y": "Y axis",
  "lab.sc.sub": ({ x, y, ds, a, b }) => `${x} against ${low(y)}${ds ? ", as departures from normal" : ""} · ${a}–${b}.`,
  "lab.sc.data": "Data",
  "lab.sc.regression": "Regression line",
  "lab.sc.pearson": "Pearson correlation (r)",
  "lab.sc.spearman": "Spearman correlation",
  "lab.sc.r2": "Variation in Y explained by X (R²)",
  "lab.sc.slope": ({ x, y }) => `Slope: ${y} per ${x}`,

  // 4. Distribution
  "lab.dist.hist": "Histogram",
  "lab.dist.histSub": "How many days fell within each range of values.",
  "lab.dist.byMonth": "By month",
  "lab.dist.byMonthSub": "Box: 25th to 75th percentile; line: median; whiskers: 5th to 95th percentile.",
  "lab.dist.mean": ({ sd }) => `Mean (std. dev. ${sd})`,
  "lab.dist.max": ({ date }) => `Highest: ${date}`,
  "lab.dist.min": ({ date }) => `Lowest: ${date}`,
  "lab.dist.range": ({ a, b, unit }) => `${a} to ${b} ${unit}`,

  // 5. Thresholds and streaks
  "lab.thr.preset.calor": "Very hot days (maximum above its p90)",
  "lab.thr.preset.noches": "Warm nights (minimum above its p90)",
  "lab.thr.preset.frio": "Cold days (minimum below its p10)",
  "lab.thr.preset.lluvia20": "Heavy rain (≥ 20 mm in a day)",
  "lab.thr.preset.seca": "Dry spell (days with < 1 mm)",
  "lab.thr.preset.rafagas": "Gusts over 60 km/h",
  "lab.thr.preset.bochorno": "Muggy days (dew point > 22 °C)",
  "lab.thr.preset.medido37": "Days of 37 °C or more, measured at Viru Viru",
  "lab.thr.preset.humo": "Days with 3 hours or more of dense smoke",
  "lab.thr.preset.custom": "Custom…",
  "lab.thr.byYear": "By year",
  "lab.thr.eachYear": "Each year",
  "lab.thr.linearTrend": "Linear trend",
  "lab.thr.gt": "greater than",
  "lab.thr.lt": "less than",
  "lab.thr.threshold": "Threshold",
  "lab.thr.daysPerYear": "Days per year",
  "lab.thr.longest": "Longest streak",
  "lab.thr.measure": "Measure",
  "lab.thr.examples": "Examples",
  "lab.thr.condition": "Condition",
  "lab.thr.sub": ({ metric, pct, op, name, a, b, val, unit }) => {
    const cond = pct
      ? `${low(name)} ${op === ">" ? "above the 90th percentile" : "below the 10th percentile"} of ${a}–${b} for that date`
      : `${low(name)} ${op === ">" ? "greater than" : "less than"} ${val} ${unit}`;
    return `${metric === "days" ? "Days per year" : "Longest run of consecutive days per year"} with ${cond}. Complete years only.`;
  },
  "lab.thr.p90": "daily p90",
  "lab.thr.p10": "daily p10",
  "lab.thr.avgPerYear": ({ a, b }) => `Average per year (${a}–${b})`,
  "lab.thr.avg": ({ a, b }) => `${a}–${b} average`,
  "lab.thr.trendDecade": ({ sig }) => `Trend per decade${sig === null ? "" : sig ? " (significant)" : " (not significant)"}`,
  "lab.thr.colDays": "Days meeting the condition",
  "lab.thr.top": ({ high }) => (high ? "The 10 days with the highest values" : "The 10 days with the lowest values"),
  "lab.thr.rank": "Rank",

  // 6. Calendar
  "lab.cal.show": "Show",
  "lab.cal.values": "Values",
  "lab.cal.anomaly": "Anomaly",
  "lab.cal.sub": ({ name, year, anom, a, b, unit }) => `${name} on each day of ${year}`
    + `${anom ? `, as the difference from the ${a}–${b} normal for that date (red: above normal; blue: below)` : ` (${unit})`}.`,
  // Weekday initials, Sunday first (ECharts calendar nameMap)
  "lab.cal.dayNames": ["S", "M", "T", "W", "T", "F", "S"],
  "lab.cal.col": ({ name, unit, anom }) => `${name}${anom ? " (anomaly)" : ""} (${unit})`,

  // 7. Daily cycle
  "lab.day.heat": "Month by hour",
  "lab.day.heatSub": "Mean value for each hour of the day (horizontal axis) and each month (vertical axis), 1991–2020.",
  "lab.day.typical": "A typical day",
  "lab.day.typicalSub": "Mean value hour by hour in the selected months (1991–2020).",
  "lab.day.months": "Months",
  "lab.day.monthsMax": "Months (up to 4)",
  "lab.day.var": "Hourly variable",
  "lab.day.hour": ({ h }) => `${h}:00`,
  "lab.day.colHour": "Hour",
  "lab.day.note": "local time (UTC−4)",

  // 8. Wind rose
  "lab.wind.sub": ({ period }) =>
    `${period}: where the wind at 10 m blows from, as a share of hours by direction and speed, 1991–2020.`,
};
