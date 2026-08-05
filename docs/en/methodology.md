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

A GitHub Action runs every day at 07:30 Santa Cruz time:

1. `pipeline.update` re-downloads the last 14 days (about 4 API calls), aggregates the complete days and merges them into `data/daily.csv`. Re-reading two weeks picks up the revisions that ECMWF publishes.
2. If there are new days, it commits `data/daily.csv`.
3. `pipeline.build_web` generates the portal's files and `analysis.compute` recomputes the analysis.
4. It deploys the site to GitHub Pages.

## 6. How the data is served

The portal is a static site with no server. Each variable is one JSON file with one value per day (the date is implied by position), about 25 KB compressed. The browser downloads only the variables a chart shows and keeps them in memory. Weekly, monthly and yearly aggregates, climatologies, correlations and thresholds are computed in the browser.

## 7. Analysis methods

- **Complete years.** Annual statistics use only years with all their days.
- **Trends.** Theil-Sen slope (robust to extremes) with a Mann-Kendall test. "Significant" means p < 0.05. The portal's wording follows the result: a non-significant trend is never described as a rise or a fall.
- **Normals and anomalies.** Relative to 1991–2020, with a ±7-day window for each day of the year.
- **Very hot days, warm nights, cold nights.** ETCCDI-style relative indices: max above the 1991–2020 90th percentile for that date (TX90p), min above p90 (TN90p) or below p10 (TN10p). Because they are relative to each date, they do not depend on the reanalysis' absolute bias.
- **Surazos (cold surges).** A day marks the start of a surazo when, compared with the previous day, mean temperature drops by at least 4 °C, the dominant wind comes from the south (112.5° to 247.5°, south-east to south-west) and mean sea-level pressure rises by at least 2 hPa. Consecutive days count as one event. The thresholds were calibrated on this record to catch sharp, wind-shifting cold fronts and leave out days that are merely cool.
- **Rainy season onset.** The first day from 1 September on when 5-day rainfall reaches 25 mm, with no 10-day spell under 5 mm in the following 30 days.
- **Dry spell.** The largest number of consecutive days with less than 1 mm within each year.

## 8. Comparison with a real station

[`analysis/validation.py`](../../analysis/validation.py) compares the reanalysis with the **El Trompillo** airport station (WMO 85245, 1.9 km from the point), using NOAA GHCN-Daily data fetched with the `meteostat` library. Only days where both sources have a value are used. For trends, each source's annual anomaly is taken against its own monthly means, in years with at least 150 comparable days. Only the resulting statistics are stored (`analysis/validation.json`), never the station data.

It is a one-off study, not part of the daily update. Rain could not be validated: in GHCN-Daily the station has only 10 months with rain reported on at least 25 days.

## 9. Limitations

- A reanalysis cell represents several kilometres, not a point. It smooths local extremes and does not capture the urban heat island.
- Absolute values differ from those of a specific station (see section 8). Variability, seasonality and trends are more reliable than the exact value of a single day.
- ERA5 uses an aerosol climatology: smoke from agricultural burning does not reduce radiation in this data.
- The most recent days may be revised by ECMWF for a few weeks.

## 10. The weather now

The home page's "Ahora en Santa Cruz" card does not use the reanalysis. It shows the airports' latest real observation: the hourly METAR reports of El Trompillo (SLET, in the city) and Viru Viru (SLVR, 17 km north, open 24 hours), from the [Iowa Environmental Mesonet](https://mesonet.agron.iastate.edu/) API. It is the only free METAR source that allows browser requests (aviationweather.gov and NOAA's server do not), and the portal has no server of its own.

- El Trompillo is used if it reported in the last 75 minutes; otherwise, Viru Viru's latest report.
- If neither reported in 3 hours, the estimate from Open-Meteo's forecast API is shown, and the card says so.
- The 24-hour and 7-day forecast always comes from Open-Meteo.
- Each response is cached in the browser for 10 minutes. The card refreshes itself every 10 minutes while the page is open.

## 11. Citations

- Zippenfenig, P. (2023). *Open-Meteo.com Weather API* [Computer software]. Zenodo. https://doi.org/10.5281/ZENODO.7970649
- Hersbach, H. et al. (2023). *ERA5 hourly data on single levels from 1940 to present*. ECMWF. https://doi.org/10.24381/cds.adbb2d47
- Muñoz Sabater, J. (2019). *ERA5-Land hourly data from 1950 to present*. ECMWF. https://doi.org/10.24381/cds.e2161bac
- Menne, M. J. et al. (2012). *Global Historical Climatology Network – Daily (GHCN-Daily)*. NOAA National Climatic Data Center. https://doi.org/10.7289/V5D21VHZ

Generated using Copernicus Climate Change Service information. Neither the European Commission nor ECMWF is responsible for any use that may be made of it.
