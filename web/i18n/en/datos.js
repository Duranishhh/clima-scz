export default {
  "dt.title": "Data and methodology",
  "dt.lead": "Where the data comes from, how it is transformed and what its limitations are. The whole process is open source and reproducible.",

  // ---- source
  "dt.fig.vars": "variables for every day",
  "dt.fig.days": ({ from }) => `days in a row, with no gaps, since ${from}`,
  "dt.fig.hours": "hours of data processed",
  "dt.fig.daily": "Every day",
  "dt.fig.dailyLabel": "new data is added on its own",
  "dt.vars.more": ({ n }) => `Show all ${n} variables`,
  "dt.vars.less": "Show fewer",
  "dt.dl.button": "Download everything (CSV)",
  "dt.source.title": "Source",
  "dt.source.before": "All historical values come from the ",
  "dt.source.link": "Open-Meteo Historical Weather API",
  "dt.source.mid": ", which serves the ",
  "dt.source.and": " and ",
  "dt.source.after": " reanalyses of the European Centre for Medium-Range Weather Forecasts (ECMWF), produced by the Copernicus Climate Change Service.",
  "dt.source.reanalysis": "A reanalysis is not a weather station: it is a physical model of the atmosphere that is continuously corrected with millions of observations "
    + "(weather stations, weather balloons, aircraft, satellites). The result is a complete record, hour by hour and with no gaps, for any point on the planet.",
  "dt.source.point": "Point: ",
  "dt.source.pointText": ({ lat, lon }) => `${lat}, ${lon} (central Santa Cruz de la Sierra, ~420 m above sea level).`,
  "dt.source.period": "Period: ",
  "dt.source.periodText": ({ from, to, n, years }) => `${from} to ${to}: ${n} days, about ${years} years.`,
  "dt.source.model": "Model: ",
  "dt.source.modelText": "ERA5-Seamless (ERA5-Land at ~9 km for temperature and humidity; ERA5 at ~28 km for everything else).",
  "dt.source.baseline": "Reference period: ",
  "dt.source.baselineText": ({ a, b }) => `${a}–${b}, the World Meteorological Organization's standard climate normal. "Normal" and "anomaly" always refer to it.`,
  "dt.source.update": "Updates: ",
  "dt.source.updateText": "an automatic job downloads the last 14 days every morning and adds the ones that are complete. ERA5 is published about 5 days late.",

  // ---- the weather now
  "dt.now.title": "The weather now",
  "dt.now.obsBefore": "The \"Now in Santa Cruz\" card on the home page does not use the reanalysis: it shows what the airport sensors are measuring at that moment. "
    + "These are the hourly METAR reports from El Trompillo (in the city) and Viru Viru (17 km north, open 24 hours), obtained from the ",
  "dt.now.obsAfter": " at Iowa State University. El Trompillo is used if it has reported in the last 75 minutes; otherwise, the latest report from Viru Viru. "
    + "If neither has reported in 3 hours, the Open-Meteo model estimate is shown and the card says so.",
  "dt.now.fcBefore": "The 24-hour and 7-day forecast comes from the ",
  "dt.now.fcLink": "Open-Meteo Forecast API",
  "dt.now.fcAfter": ". Everything is requested from your browser, kept for 10 minutes to avoid repeat requests, and refreshed automatically while the page is open.",

  // ---- why these choices
  "dt.why.title": "Why these choices",
  "dt.why.since.title": "Why from 1979. ",
  "dt.why.since.body": "It is the start of the satellite era. Before then, reanalysis over the interior of South America rests on very few observations, "
    + "so the early decades are less reliable and can invent trends that never happened.",
  "dt.why.model.title": "Why a fixed model. ",
  "dt.why.model.body": "Open-Meteo's default option blends several models and switches to another one (ECMWF IFS) from 2017 onwards. "
    + "A change of model halfway through the series can look like a change in climate. This portal pins ERA5-Seamless for the whole period, "
    + "so any trend comes from the climate and not from the source.",
  "dt.why.hourly.title": "Why the hourly data is aggregated here. ",
  "dt.why.hourly.body": "Instead of requesting ready-made daily summaries, the hourly values are downloaded and aggregated with documented rules "
    + "(table below). That way every daily figure can be traced back to the 24 hours that make it up, and variables that only exist hour by hour can be used.",
  "dt.why.extremes.title": "Why extreme values are not removed. ",
  "dt.why.extremes.body": "A statistical outlier filter would delete precisely the cold surges and heat waves, which are the most interesting days. "
    + "Each value is only checked to be physically possible; if one is not, the update stops instead of publishing doubtful data.",

  // ---- limitations
  "dt.limits.title": "Limitations",
  "dt.limits.cell": "The reanalysis describes a cell 9 to 28 km across, not an exact point. It smooths out local extremes: on very hot days the real maximum "
    + "in the city is usually higher than the model's. That is why this portal's heat thresholds are relative (percentiles for each date) rather than fixed.",
  "dt.limits.stationBefore": "Absolute values can differ from those of a particular station, such as the airport's. Day-to-day changes, seasonality "
    + "and trends are much more reliable than the exact value for a single day. The validation chapter in ",
  "dt.limits.stationLink": "Analysis",
  "dt.limits.stationAfter": " measures this against the station.",
  "dt.limits.urban": "The urban heat island (the city being warmer than the countryside) and smoke from land-clearing fires are not well represented in ERA5.",
  "dt.limits.revised": "ECMWF may revise the most recent days, which is why the update always re-reads the last two weeks.",

  // ---- variables table
  "dt.vars.title": "Variables",
  "dt.vars.lead": ({ n }) => `The ${n} daily variables, how they are computed from the hourly data and how Explore groups them by week, month or year.`,
  "dt.vars.filter": "Filter variables…",
  "dt.vars.filterLabel": "Filter variables",
  "dt.col.variable": "Variable",
  "dt.col.unit": "Unit",
  "dt.col.category": "Category",
  "dt.col.daily": "Daily calculation",
  "dt.col.resample": "By month/year",
  "dt.col.desc": "Description",
  "dt.res.mean": "mean",
  "dt.res.sum": "sum",
  "dt.res.circular": "vector mean",
  "dt.calc.derived": ({ formula }) => `Derived: ${formula}`,
  "dt.calc.astro": "astronomical calculation",
  "dt.calc.hourly": ({ agg, source }) => `${agg}, from ${source}`,
  "dt.timeNote": "Time convention: Open-Meteo stamps accumulated quantities (rain, radiation, sunshine, evapotranspiration, gusts) "
    + "at the end of the hour they cover, so they are moved to the previous hour before grouping by local day (UTC−4). "
    + "A day is only published once it has all 24 hours.",

  // ---- left out
  "dt.out.title": "What was left out, and why",
  "dt.out.snow": "Snow (snowfall, depth, water equivalent): ",
  "dt.out.snowWhy": "always zero in Santa Cruz.",
  "dt.out.rain": "Rain as distinct from precipitation: ",
  "dt.out.rainWhy": "identical to total precipitation, because it never snows.",
  "dt.out.code": "Weather code (WMO): ",
  "dt.out.codeWhy": "Open-Meteo derives it from cloud cover and rain alone, so it adds no information.",
  "dt.out.tilted": "Tilted and instantaneous radiation: ",
  "dt.out.tiltedWhy": "they repeat global radiation in another form.",
  "dt.out.empty": "UV index, CAPE, visibility, albedo and others: ",
  "dt.out.emptyWhy": "the API does not provide them for this model (they come back empty).",

  // ---- downloads
  "dt.dl.title": "Downloads",
  "dt.dl.csv": ({ n, rows }) => `: all ${n} variables, one day per row (${rows} rows).`,
  "dt.dl.chartsBefore": "Every chart in the portal can be saved as an image with the icon in its corner; in Explore and the Lab, ",
  "dt.dl.chartsAfter": " gives you exactly the data it shows.",
  "dt.dl.codeBefore": "The code for the whole process (download, aggregation, validation and portal) is on ",
  "dt.dl.codeAfter": ".",

  // ---- licence and citation
  "dt.lic.title": "Licence and how to cite",
  "dt.lic.before": "The data is distributed under ",
  "dt.lic.after": ": you may use and share it as long as you credit the source and state that it was transformed (aggregated from hourly to daily). "
    + "The portal's code is under the MIT licence.",
  "dt.cite.openMeteo": "Zippenfenig, P. (2023). Open-Meteo.com Weather API [Computer software]. Zenodo. ",
  "dt.cite.era5": "Hersbach, H. et al. (2023). ERA5 hourly data on single levels from 1940 to present. ECMWF. ",
  "dt.cite.era5Land": "Muñoz Sabater, J. (2019). ERA5-Land hourly data from 1950 to present. ECMWF. ",
  // The attribution wording required by the Copernicus licence.
  "dt.lic.copernicus": "Generated using Copernicus Climate Change Service information. "
    + "Neither the European Commission nor ECMWF is responsible for any use that may be made of the Copernicus information or data it contains.",
};
