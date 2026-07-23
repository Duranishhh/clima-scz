[Español](README.md) · **English**

# Clima SCZ — the climate of Santa Cruz de la Sierra since 1979

[![Update data and publish](https://github.com/Duranzzz/clima-scz/actions/workflows/update.yml/badge.svg)](https://github.com/Duranzzz/clima-scz/actions/workflows/update.yml)
[![Data: CC BY 4.0](https://img.shields.io/badge/data-CC%20BY%204.0-blue)](https://creativecommons.org/licenses/by/4.0/)
[![Code: MIT](https://img.shields.io/badge/code-MIT-lightgrey)](LICENSE)

**Portal: https://duranzzz.github.io/clima-scz/** (in Spanish)

An open portal with **57 daily climate variables** for Santa Cruz de la Sierra, Bolivia, from 1979 to today: temperature, rain, wind, sun, humidity, pressure, clouds, soil and more. **It updates itself every morning**, and anyone can explore, compare and analyse the data without writing code.

![Mean temperature of every year in Santa Cruz de la Sierra, 1979 to today, compared with 1991–2020](analysis/figures/calentamiento_barras.png)

## What the data shows

Figures for 1979 to 2025 (complete years), computed with data up to December 2026. On the portal they are recomputed every day.

- **Santa Cruz warmed 1.5 °C** in mean temperature: +0.33 °C per decade, a significant trend (p < 0.001). The El Trompillo airport thermometer measures almost the same: +0.31 °C per decade. Every decade was warmer than the one before, and the three hottest years are 2020, 2024 and 2023.
- **Warm nights tripled**: from 20 a year in 1979–1988 to 66 in 2016–2025 (minimums in the top 10% of normal for each date).
- **Rain is concentrated and declining**: a normal year brings 1,131 mm, 63% of it between November and March. Annual rain drops about 46 mm per decade, the dry season keeps getting drier, and the regular rains start about 6 days later per decade. These trends are indicative: rain is the reanalysis' least precise variable.
- **The atmosphere demands more water**: reference evapotranspiration rises 58 mm per decade and the water balance worsens by about 106 mm per decade. Four of the five years with the driest soil at the end of the dry season fall in the last decade.
- **About 13 cold surges (surazos) a year**, mostly July to September, with no clear change in frequency. When one arrives, mean temperature drops 7 °C on average.
- **How reliable is all this**: the reanalysis follows the airport thermometer day by day (0.93 correlation for the mean). Minimums agree, but the model's maximums are 1.9 °C lower and rise faster than at the station. That is why the analysis leans on the mean and the nights, and every threshold is relative.

<p>
  <img src="analysis/figures/temperatura_anual.png" width="49%" alt="Mean annual temperature in Santa Cruz, 1979 to 2025, with its trend">
  <img src="analysis/figures/validacion_estacion.png" width="49%" alt="Annual mean-temperature anomaly: ERA5 reanalysis versus the El Trompillo station">
</p>

The full analysis, with interactive charts, is in the portal's [Análisis](https://duranzzz.github.io/clima-scz/#/analisis) section.

## What the portal offers

| Section | What it is for |
|---|---|
| **Inicio** (home) | The weather now and a 7-day forecast, key figures, one bar per year and how the current year compares with normal |
| **Explorar** (explore) | Any of the 57 variables over time, several at once, daily/weekly/monthly/yearly, as values or as anomalies against 1991–2020 |
| **Laboratorio** (lab) | Compare years, correlation matrix, scatter, distribution, thresholds and streaks, calendar, daily cycle and wind rose |
| **Análisis** | Seven chapters: warming, rain, cold surges, wind, sun, soil, and a validation against the airport station |
| **Datos** (data) | Source, decisions, limitations, how each variable is computed, and the full CSV download |

Every chart has a table view and a download button, and every view can be shared by its link.

## How it works

```mermaid
flowchart LR
    A[Open-Meteo<br/>ERA5 / ERA5-Land<br/>hourly data] -->|every morning,<br/>last 14 days| B[pipeline/update.py<br/>aggregates to daily<br/>and validates]
    B --> C[(data/daily.csv<br/>versioned in git)]
    C --> D[pipeline/build_web.py<br/>one JSON per variable]
    C --> E[analysis/compute.py<br/>analysis figures]
    D --> F[GitHub Pages<br/>static site]
    E --> F
    F --> G[The browser downloads only<br/>the variables it shows]
```

There is no server and no database. A GitHub Action downloads the new days, validates them and republishes the site. The browser does all the computation (aggregates, climatologies, correlations, thresholds) on files of ~25 KB per variable.

### Decisions that matter

- **One fixed model (ERA5-Seamless).** Open-Meteo's default switches model in 2017, and a change of model can look like a change of climate.
- **From 1979**, the start of the satellite era: before it, reanalysis for this region rests on very few observations.
- **Own hourly-to-daily aggregation**, with documented rules and Open-Meteo's hour-stamping convention corrected.
- **Relative thresholds** (percentiles of each date) for heat and cold, because the reanalysis runs cooler than a thermometer in the city.
- **No extreme value removed.** Only physically impossible values are rejected, and if one appears nothing is published.
- **Validated against a real station** (El Trompillo, NOAA GHCN-Daily).

Full details in the [methodology](docs/en/methodology.md).

## Layout

```
pipeline/            download, aggregation, validation and portal files (Python)
  config.py          point, period, model, variables to download
  catalog.py         the 57 variables: how they are computed and shown
  backfill.py        full historical download (once)
  update.py          daily incremental update
  build_daily.py     hourly -> data/daily.csv
  build_web.py       data/daily.csv -> web/data/*.json
analysis/            the portal's analysis
  compute.py         analysis figures (runs daily)
  validation.py      station comparison (one-off study)
  figures.py         static figures, social image and carousel
data/                daily.csv and hourly climatologies (versioned)
web/                 the portal: HTML, CSS and JavaScript with no build step
docs/es, docs/en     methodology in Spanish and English
.github/workflows/   daily update and deployment
```

## Reproduce

```bash
python -m venv .venv && source .venv/bin/activate     # on Windows: .venv\Scripts\activate
pip install -r requirements-extra.txt

python -m pipeline.backfill      # ~1 hour: stays within the free API limits
python -m pipeline.build_daily   # hourly -> data/daily.csv
python -m pipeline.build_web     # portal files
python -m analysis.compute       # analysis
python -m http.server -d web     # open http://localhost:8000
```

Day to day, `pip install -r requirements.txt` and `python -m pipeline.update` are enough.

## Sources and licence

Weather data by [Open-Meteo.com](https://open-meteo.com/) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)), from the ERA5 and ERA5-Land reanalyses of the [Copernicus Climate Change Service](https://climate.copernicus.eu/). Hourly values were aggregated to daily. The validation uses El Trompillo station data from NOAA GHCN-Daily, fetched with [Meteostat](https://meteostat.net/); only derived statistics are published. The home page forecast is queried live from Open-Meteo's forecast API.

The code is [MIT](LICENSE).

## Language convention

The portal and documentation are in Spanish, because the project is about Santa Cruz. There is a full English translation ([README.en.md](README.en.md), [docs/en](docs/en/)). Code, file and variable names, and commit messages are in English. Both versions of each document are updated in the same commit.
