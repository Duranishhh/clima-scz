[Español](../es/methodology.md) · **English**

# Methodology

How the portal's data is built, which decisions were made and why, and how every figure in the analysis is computed.

## 1. Source and model

| | |
|---|---|
| Provider | [Open-Meteo](https://open-meteo.com/), Historical Weather API (`archive-api.open-meteo.com/v1/archive`) |
| Model | `era5_seamless`: ERA5-Land (~9 km) for temperature and humidity, ERA5 (~28 km) for everything else |
| Point | −17.7833, −63.1833 (central Santa Cruz de la Sierra, ~420 m) |
| Period | 1979-01-01 to the latest published day (ERA5 arrives ~5 days late) |
| Downloaded resolution | hourly, local time (`America/La_Paz`, UTC−4) |
| Reference period | 1991–2020 (WMO standard climate normal) |

**Why a fixed model.** Open-Meteo's default (`best_match`) blends ERA5 with the operational ECMWF IFS model, available from 2017. A change of model halfway through a series adds an artificial jump that looks like climate change, so the model is pinned explicitly for the whole period. Open-Meteo's own documentation recommends using only ERA5 or ERA5-Land for multi-decade climate analysis.

**Why from 1979.** It is the start of the satellite era. Before it, reanalysis over the interior of South America rests on few observations and can show trends that never happened.

## 2. Downloaded variables

More than 60 hourly variables were probed against this model and point. The 36 that return real data and carry their own information are downloaded:

temperature, apparent temperature, wet-bulb temperature, relative humidity, dew point, vapour pressure deficit, precipitable water, precipitation, wind speed and direction at 10 m and 100 m, gusts, sea-level and surface pressure, total/low/mid/high cloud cover, global/direct/diffuse/direct-normal/extraterrestrial radiation, sunshine duration, soil temperature and moisture at four depths (0–7, 7–28, 28–100 and 100–255 cm), boundary layer height, FAO-56 reference evapotranspiration and leaf wetness probability.

**Deliberately excluded:**

| Variable | Reason |
|---|---|
| `rain` | identical to `precipitation` (no snow) |
| `snowfall`, `snow_depth`, `snowfall_water_equivalent`, `showers` | always 0 in Santa Cruz |
| `global_tilted_irradiance` | equal to global radiation at zero tilt |
| `*_instant` radiation variants | the same quantity, sampled instead of averaged |
| `is_day` | replaced by the exact astronomical day length |
| `weather_code` | derived by Open-Meteo from cloud cover and precipitation only (clear, cloudy, drizzle, rain): adds no information |
| `uv_index`, `cape`, `visibility`, `albedo`, `runoff`, heat fluxes, etc. | empty for this model |

## 3. Hourly to daily

Every daily variable is defined in a single catalog ([`pipeline/catalog.py`](../../pipeline/catalog.py)) that both the pipeline and the portal read. The rules:

| Rule | Examples |
|---|---|
| mean, min or max of the 24 hours | mean, max and min temperature; humidity; pressure |
| sum of the 24 hours | precipitation, evapotranspiration |
| sum of hourly means (W/m²) ÷ 1000 → kWh/m² | global, direct, diffuse radiation |
| sum of sunshine seconds ÷ 3600 → hours | sunshine hours |
| hours with ≥ 0.1 mm | wet hours |
| speed-weighted vector mean | dominant wind direction |
| derived | diurnal range (max − min), clearness index (global ÷ extraterrestrial), water balance (rain − ET0), day length (astronomical) |

**Time convention.** Open-Meteo stamps accumulated or averaged quantities (rain, radiation, sunshine, evapotranspiration, gusts) at the end of the hour they cover: the 00:00 value belongs to 23:00–24:00 of the previous day. Those variables are shifted back one hour before grouping by local day. Instantaneous variables (temperature, humidity, wind) are grouped by their own hour.

**Complete days only.** A day is kept only when the variable has all 24 hours. The most recent days, which ERA5 publishes gradually, stay out until they are complete.

## 4. Data validation

Before anything is saved or published, [`pipeline/validate.py`](../../pipeline/validate.py) checks:

- a continuous daily calendar with no repeated or missing dates;
- no empty values, except one known gap in the source itself: Open-Meteo has no precipitable water or boundary layer height between 31 December 2023 and 30 June 2024 (checked against all its models). Those days stay empty, are not interpolated, and any other gap stops the pipeline;
- every variable within **physical** (not statistical) limits;
- cross-variable consistency: min ≤ mean ≤ max, sunshine ≤ day length, global ≤ extraterrestrial radiation, direct + diffuse = global.

If anything fails, the update stops and nothing is published. **Extreme values are never removed:** a statistical outlier filter would delete exactly the cold surges and heat waves.

## 5. Daily update

A GitHub Action is scheduled every day at 00:07 Santa Cruz time. GitHub usually starts scheduled jobs several hours late, so the new data is ready in the morning:

1. `pipeline.update` re-downloads the last 14 days (about 4 API calls), aggregates the complete days and merges them into `data/daily.csv`. Re-reading two weeks picks up the revisions that ECMWF publishes.
2. If there are new days, it commits `data/daily.csv`.
3. `pipeline.build_web` generates the portal's files and `analysis.compute` recomputes the analysis.
4. It deploys the site to GitHub Pages.

## 6. How the data is served

The portal is a static site with no server. Each variable is one JSON file with one value per day (the date is implied by position), about 25 KB compressed. The browser downloads only the variables a chart shows and keeps them in memory. Weekly, monthly and yearly aggregates, climatologies, correlations and thresholds are computed in the browser.

Everything can be downloaded from the Data page. `pipeline.build_web` writes each file with the same update:

| File | What it has |
|---|---|
| `clima_scz_completo.csv` | One day per row: ERA5's variables and, in columns of their own, what was measured at the airports (`vv_`, Viru Viru; `et_`, El Trompillo). The two sources are never mixed in one column |
| `clima_scz_diario.csv` | ERA5 only |
| `clima_scz_aeropuertos.csv` | Only what was measured each day |
| `clima_scz_aeropuertos_horario.zip` | The readings of both airports hour by hour, in a single CSV |
| `clima_scz_columnas.csv` | What each column is, its unit and its source |

## 7. Analysis methods

- **Complete years.** Annual statistics use only years with all their days.
- **Trends.** Theil-Sen slope (robust to extremes) with a Mann-Kendall test. "Significant" means p < 0.05. The portal's wording follows the result: a non-significant trend is never described as a rise or a fall.
- **Normals and anomalies.** Relative to 1991–2020, with a ±7-day window for each day of the year.
- **Very hot days, warm nights, cold nights.** ETCCDI-style relative indices: max above the 1991–2020 90th percentile for that date (TX90p), min above p90 (TN90p) or below p10 (TN10p). Because they are relative to each date, they do not depend on the reanalysis' absolute bias.
- **Surazos (cold surges).** A day marks the start of a surazo when, compared with the previous day, mean temperature drops by at least 4 °C, the dominant wind comes from the south (112.5° to 247.5°, south-east to south-west) and mean sea-level pressure rises by at least 2 hPa. Consecutive days count as one event. The thresholds were calibrated on this record to catch sharp, wind-shifting cold fronts and leave out days that are merely cool.
- **Rainy season onset.** The first day from 1 September on when 5-day rainfall reaches 25 mm, with no 10-day spell under 5 mm in the following 30 days.
- **Dry spell.** The largest number of consecutive days with less than 1 mm within each year.

## 8. What was measured in the city

ERA5 is a model. To know how close it is to what happened, and to see what a model cannot see, the portal also uses two sources of measurements.

### 8.1. The airport readings

[`pipeline/airports.py`](../../pipeline/airports.py) downloads the hourly reports of the two airports from NOAA's [GHCNh](https://www.ncei.noaa.gov/products/global-historical-climatology-network-hourly) archive (public domain, CC0) and saves them in `data/airports/`, one file per year, in local time. NOAA adds new hours about three days late.

| | Viru Viru (SLVR) | El Trompillo (SLET) |
|---|---|---|
| Distance to the portal's point | 16.2 km | 3.4 km |
| Since | July 1984 | 1979 in this portal |
| Hours | around the clock | closed at night since 1984 |

- **Cleaning.** Readings that NOAA marks as suspect are discarded, except those less than 5 °C away from both the previous and the next one. NOAA marks whatever is rare for the place: almost always typing errors (a 2 °C between 24 and 28), but it also marked the records, such as the afternoon of 22 October 2023, the hottest of the whole record (41.3 °C at 14:00 at Viru Viru). The errors NOAA lets through are discarded too: readings that leap more than 8 °C away from both neighbours, such as a −5 °C between 4.6 and 5.0 (about 100 out of 590,000).
- **Daily values.** They come from the hourly readings of the local day, as ERA5's do. A day counts only if the hours that decide the value were reported: 4 of the 6 afternoon hours (12:00 to 17:00) for the maximum, 4 of the 6 around dawn (03:00 to 08:00) for the minimum, and 20 of the 24 for the means. What is missing is left blank, never estimated.
- **Smoke.** The observer notes it. Until 1992 the hourly reports (METAR) noted it even with 10 km of visibility, and since then only with 5 km or less; the ones sent every three hours (SYNOP) have always noted it. So that every year can be compared, only **dense smoke** is counted: smoke with visibility of 5 km or less. An episode is a run of days with at least 6 hours of it. The two airports agree (correlation of 0.94 between years, in the readings from 07:00 to 18:00), and since 2001 Viru Viru's hours follow the July to November aerosols of NASA's MERRA-2 reanalysis, which assimilates satellites (correlation of 0.84 between years).
- **Rain.** The 8 a.m. report carries the rain of the previous 24 hours, but almost only when it rained. If there is no figure and nobody noted rain, the day is 0; if rain was noted and there is no figure, it is left blank. Between 2009 and 2018 almost no figure reached the archive, so that whole stretch is blank. In El Trompillo's complete months the total matches INE's official one (157 months, correlation 0.97, same overall amount).

### 8.2. The official rain gauge

`data/ine_santa_cruz.csv` has the rain and the mean temperature of each month since January 1990, with no month missing. They are published by Bolivia's [Instituto Nacional de Estadística](https://www.ine.gob.bo/index.php/medio-ambiente/clima-y-atmosfera/) with data from SENAMHI, measured at El Trompillo. They are downloaded by hand, and [`pipeline/ine.py`](../../pipeline/ine.py) extracts the city's column. Fuente: Instituto Nacional de Estadística. They may be republished naming the source, not for commercial purposes.

### 8.3. Comparison with ERA5

[`analysis/validation.py`](../../analysis/validation.py) makes the comparison. It is separate from the daily update, and its results are in `analysis/validation.json`.

- **Same days.** Only days with data in both sources are used, in years with at least 200 of them.
- **Same time of year.** Yearly averages are taken from anomalies against each source's own calendar, so a gap in winter does not look like a warm year.
- **Steps.** The Pettitt test is applied to the yearly difference between two series. A real change in climate moves both series; a change of instrument, site or measuring practice moves only one.

Trends per decade, with their 95% interval:

| | ERA5, same days | Measured | Step in the difference |
|---|---|---|---|
| Viru Viru, mean (1987–2025) | +0.29 °C [0.20 to 0.44] | +0.32 °C [0.21 to 0.45] | no (p = 0.81) |
| Viru Viru, maximum (1985–2025) | +0.35 °C [0.20 to 0.54] | +0.32 °C [0.21 to 0.45] | no (p = 0.59) |
| Viru Viru, minimum (1985–2025) | +0.21 °C [0.13 to 0.32] | +0.27 °C [0.18 to 0.36] | no (p = 0.05) |
| Viru Viru, vapour deficit (1987–2025) | +0.07 kPa [0.04 to 0.11] | +0.05 kPa [0.02 to 0.08] | no (p = 0.07) |
| El Trompillo, maximum (1979–2025) | +0.49 °C [0.36 to 0.61] | +0.28 °C [0.18 to 0.40] | 2002, −0.6 °C (p < 0.001) |

When the two airports are compared with each other, without ERA5, El Trompillo also drops relative to Viru Viru (2002, −0.3 °C, p = 0.01). That is why the difference is attributed to that station or its surroundings. If 1997 and 1998, its two most distant years, are left out, the step relative to ERA5 holds (2002, −0.5 °C, p = 0.002); between airports a smaller difference with no clear date remains (−0.2 °C, p = 0.03). No public record was found that says what changed.

### 8.4. Rain

ERA5 gives less rain than the gauges, and the gap has been growing:

| Mean annual rain | Measured | ERA5 | Difference |
|---|---|---|---|
| Official gauge, 1990–1998 | 1,332 mm | 1,274 mm | −4% |
| Official gauge, 1999–2008 | 1,267 mm | 1,068 mm | −16% |
| Official gauge, 2009–2018 | 1,583 mm | 1,106 mm | −30% |
| Official gauge, 2019–2025 | 1,302 mm | 1,013 mm | −22% |
| Viru Viru, same days, 1988–1998 | 1,222 mm | 1,145 mm | −6% |
| Viru Viru, same days, 2000–2008 | 1,319 mm | 1,005 mm | −24% |
| Viru Viru, same days, 2019–2025 | 1,263 mm | 970 mm | −23% |

Between 1990 and 2025 the official gauge shows no clear trend (+40 mm per decade, p = 0.37), while ERA5 falls by 69 mm per decade (p = 0.03). The correlation of the monthly totals is 0.57. Since 1979 ERA5 falls by 46 mm per decade (p = 0.02); part of that comes from the very rainy early 1980s, and there is no open official series to check those years against.

### 8.5. What this comparison cannot tell

- Viru Viru starts in 1984 and the official gauge in 1990. For earlier years the only check is El Trompillo, with gaps.
- ERA5 takes in surface reports (Simmons et al., 2021), which may include those of these airports. The sources are not fully independent.
- A gauge measures at one point, and storms here are a few kilometres across, so part of the difference is normal. What that does not explain is that it grows over the years at both airports.

**Corrections of December 2026.** An earlier version compared only El Trompillo's maximum and concluded that ERA5 exaggerates the warming of daily highs; Viru Viru showed that the difference comes from that station. It also said that it rains less and less, according to ERA5; the official gauge does not confirm it.

## 9. Limitations

- A reanalysis cell represents several kilometres, not a point. It smooths local extremes and does not capture the urban heat island.
- Absolute values differ from those of a specific station (see section 8). Variability, seasonality and trends are more reliable than the exact value of a single day.
- ERA5 uses an aerosol climatology: smoke from agricultural burning does not reduce radiation in this data.
- The most recent days may be revised by ECMWF for a few weeks.

## 10. The weather now

The home page's "Ahora en Santa Cruz" card does not use the reanalysis. It shows the airports' latest real observation: the hourly METAR reports of El Trompillo (SLET, in the city) and Viru Viru (SLVR, 16 km north, open 24 hours), from the [Iowa Environmental Mesonet](https://mesonet.agron.iastate.edu/) API. It is the only free METAR source that allows browser requests (aviationweather.gov and NOAA's server do not), and the portal has no server of its own.

- El Trompillo is used if it reported in the last 75 minutes; otherwise, Viru Viru's latest report.
- If neither reported in 3 hours, the estimate from Open-Meteo's forecast API is shown, and the card says so.
- The 24-hour and 7-day forecast always comes from Open-Meteo.
- Each response is cached in the browser for 10 minutes. The card refreshes itself every 10 minutes while the page is open.

## 11. Citations

- Zippenfenig, P. (2023). *Open-Meteo.com Weather API* [Computer software]. Zenodo. https://doi.org/10.5281/ZENODO.7970649
- Hersbach, H. et al. (2023). *ERA5 hourly data on single levels from 1940 to present*. ECMWF. https://doi.org/10.24381/cds.adbb2d47
- Muñoz Sabater, J. (2019). *ERA5-Land hourly data from 1950 to present*. ECMWF. https://doi.org/10.24381/cds.e2161bac
- Instituto Nacional de Estadística (Bolivia). *Monthly rainfall and mean air temperature by capital city, 1990–2026* (in Spanish). With data from SENAMHI. https://www.ine.gob.bo
- Menne, M. J. et al. (2023). *Global Historical Climatology Network – Hourly (GHCNh)*. NOAA National Centers for Environmental Information. https://doi.org/10.25921/jp3d-3v19
- Simmons, A. et al. (2021). *Low frequency variability and trends in surface air temperature and humidity from ERA5 and other datasets*. ECMWF Technical Memorandum 881. https://doi.org/10.21957/ly5vbtbfd

Generated using Copernicus Climate Change Service information. Neither the European Commission nor ECMWF is responsible for any use that may be made of it.
