[Español](README.md) · **English**

# Clima SCZ — the climate of Santa Cruz de la Sierra since 1979

[![Update data and publish](https://github.com/Duranishhh/clima-scz/actions/workflows/update.yml/badge.svg)](https://github.com/Duranishhh/clima-scz/actions/workflows/update.yml)
[![Data: CC BY 4.0](https://img.shields.io/badge/data-CC%20BY%204.0-blue)](https://creativecommons.org/licenses/by/4.0/)
[![Code: MIT](https://img.shields.io/badge/code-MIT-lightgrey)](LICENSE)
[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.25819797.svg)](https://doi.org/10.5281/zenodo.25819797)

**Portal: https://duranishhh.github.io/clima-scz/** (Spanish and English, with the EN button)

An open portal with **57 daily climate variables** for Santa Cruz de la Sierra, Bolivia, from 1979 to today: temperature, rain, wind, sun, humidity, pressure, clouds, soil and more. **It updates itself every morning**, and anyone can explore, compare and analyse the data without writing code.

<p align="center">
  <a href="https://duranishhh.github.io/clima-scz/">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/img/portal-dark.webp">
      <img src="docs/img/portal-light.webp" alt="Home page of the portal: map of Santa Cruz and its ring roads, the weather measured now and the forecast">
    </picture>
  </a>
</p>

## What you can investigate

- **Warming**: mean temperature, maximums and minimums, extreme days and nights, always compared with 1991–2020.
- **Rain and water**: how much and when it rains, the start of the rainy season, dry spells, the atmosphere's water demand and soil moisture.
- **Cold surges (surazos)**: every cold front in the record, when they arrive and how they change temperature and pressure.
- **Wind and sun**: where the wind comes from in each season and how much solar energy arrives month by month.
- **How reliable is it?**: a comparison of the reanalysis with the thermometers of the two airports and with the official rain gauge.

The figures for each topic are recomputed with every update and live in the portal's [Análisis](https://duranishhh.github.io/clima-scz/#/analisis) section. Animated figures keep each chapter company: they come in from the sides when it is reached and leave when it ends, and some are moved by the reading itself: the ice cream melts as you go down the chapter on warming.

<p align="center">
  <a href="https://duranishhh.github.io/clima-scz/#/analisis">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/img/analisis-dark.webp">
      <img src="docs/img/analisis-light.webp" alt="A chapter of the Análisis section, with an animated figure on each side of the text">
    </picture>
  </a>
</p>

## What the portal offers

| Section | What it is for |
|---|---|
| **Inicio** (home) | A map of the city showing where the data comes from, the weather measured right now at the airports plus the forecast, key figures, the historical curve of any variable, climate stripes, a day-by-day fingerprint and the wind |
| **Explorar** (explore) | ERA5's 57 variables and the 10 measured at the airports, on a single chart: several at once, each drawn your way (line, area, bars, points, steps), daily/weekly/monthly/yearly, as values or anomalies. A button puts what the airport measured on top of what the model says |
| **Laboratorio** (lab) | Compare years, correlation matrix, scatter, distribution, thresholds and streaks, calendar, daily cycle and wind rose |
| **Tu día** | The weather on any date since 1979 (a birthday, say): how it compares with the same date in every year, what the airports read hour by hour, whether there was smoke, rain or a storm, whether a cold surge arrived, how much the climate has changed since, and a card to download or share |
| **Análisis** (analysis) | Eight chapters: warming, rain, cold surges, wind, sun, soil, a comparison with what was measured, and the smoke noted at the airports |
| **Datos** (data) | Sources, decisions, limitations, a calendar of the days with and without measurements, how each variable is computed, and the downloads: everything in one CSV, each source on its own, or the airports hour by hour |

<p align="center">
  <a href="https://duranishhh.github.io/clima-scz/#/tu-dia?d=2004-11-05">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/img/tu-dia-dark.webp">
      <img src="docs/img/tu-dia-light.webp" alt="The card of Tu día with the readings of the two airports, the wind, the rain and the storm of each hour">
    </picture>
  </a>
  <br><sub>5 November 2004 in Tu día: a front from the south took the temperature from 30 to 15 °C in two hours.</sub>
</p>

Every chart can be downloaded as an image with its title, legend and source; in Explorar and Laboratorio, its data too, as CSV. Every view can be shared by its link. The portal is in Spanish and English, in light and dark, and switches between them without reloading.

**The background shows the weather in Santa Cruz right now**, from the latest report of its airports: sun or moon, clouds, rain as heavy and as slanted as the real one, storms, fog or smoke. By day macaws, a toucan and a hummingbird fly by, except in heavy rain, when they take shelter; at night there are fireflies. To see another weather, add `?clima=` to the address: [`lluvia`](https://duranishhh.github.io/clima-scz/?clima=lluvia) (rain), [`tormenta`](https://duranishhh.github.io/clima-scz/?clima=tormenta) (storm), [`despejado,dia`](https://duranishhh.github.io/clima-scz/?clima=despejado,dia) (clear day), [`despejado,noche`](https://duranishhh.github.io/clima-scz/?clima=despejado,noche) (clear night), `nublado` (cloudy), `niebla` (fog), `humo` (smoke), `viento` (wind) or `surazo` (cold surge).

## How it works

```mermaid
flowchart LR
    A[Open-Meteo<br/>ERA5 / ERA5-Land<br/>hourly data] -->|every morning,<br/>last 14 days| B[pipeline/update.py<br/>aggregates to daily<br/>and validates]
    B --> C[(data/daily.csv<br/>versioned in git)]
    H[NOAA GHCNh<br/>hourly reports of<br/>the two airports] -->|every morning,<br/>the current year| I[pipeline/airports.py<br/>cleans and converts<br/>to local time]
    I --> J[(data/airports/<br/>one CSV per year)]
    J --> D
    J --> E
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
- **Compared with what was measured**: the thermometers of the Viru Viru and El Trompillo airports (NOAA hourly readings) and the official rain gauge (INE). The warming agrees; the decline in rain that ERA5 shows does not, and the portal says so.

Full details in the [methodology](docs/en/methodology.md).

## Layout

```
pipeline/            download, aggregation, validation and portal files (Python)
  config.py          point, period, model, variables to download
  catalog.py         the 57 variables: how they are computed and shown
  backfill.py        full historical download (once)
  update.py          daily incremental update
  build_daily.py     hourly -> data/daily.csv
  build_web.py       data/daily.csv -> web/data/*.json, and the English page web/en/
  airports.py        hourly readings of the two airports (NOAA) -> data/airports/
  ine.py             official monthly rain and temperature (INE) -> data/ine_santa_cruz.csv
  build_map.py       city map from OpenStreetMap -> web/assets/scz-map.svg
tools/build_art.py   background line art (toborochi, sun, moon, clouds, storm) -> web/assets/art.svg
tools/check_i18n.mjs checks that every portal text has its English translation
tools/preload.mjs    lists the first page's modules in web/index.html, so they are requested all at once
tools/echarts_bundle.mjs  builds the chart library with only what the portal uses -> web/vendor/
analysis/            the portal's analysis
  compute.py         analysis figures (runs daily)
  validation.py      comparison with what was measured (separate study)
  figures.py         static figures, social image and carousel (not versioned)
paper/               the article: download of the sources it compares, analysis, figures and manuscript
data/                daily.csv, hourly climatologies, airport readings and INE's series (versioned)
web/                 the portal: HTML, CSS and JavaScript with no build step
  i18n/es, i18n/en   every portal text, by section, in Spanish and English
docs/es, docs/en     methodology in Spanish and English
.github/workflows/   daily update and deployment
```

## Reproduce

```bash
python -m venv .venv && source .venv/bin/activate     # on Windows: .venv\Scripts\activate
pip install -r requirements.txt

python -m pipeline.backfill      # ~1 hour: stays within the free API limits
python -m pipeline.build_daily   # hourly -> data/daily.csv
python -m pipeline.build_web     # portal files
python -m analysis.compute       # analysis
python -m http.server -d web     # open http://localhost:8000
```

Day to day, `python -m pipeline.update` is enough.

## The article and how to cite

The full study is published as a preprint, in Spanish and not peer-reviewed yet:

> Durán Cuenca, L. (2026). *Calentamiento concentrado al final de la estación seca en Santa Cruz de la Sierra, Bolivia (1979–2025): el reanálisis ERA5 contrastado con estaciones, pluviómetros y MERRA-2*. Zenodo. https://doi.org/10.5281/zenodo.25820072

To cite the data or the code:

> Durán Cuenca, L. (2026). *Clima SCZ: datos y código del clima de Santa Cruz de la Sierra, Bolivia (1979–2026)* (version 1.0.0). Zenodo. https://doi.org/10.5281/zenodo.25819798

## Sources and licence

Weather data by [Open-Meteo.com](https://open-meteo.com/) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)), from the ERA5 and ERA5-Land reanalyses of the [Copernicus Climate Change Service](https://climate.copernicus.eu/). Hourly values were aggregated to daily. The readings of the Viru Viru and El Trompillo airports come from NOAA's [GHCNh](https://www.ncei.noaa.gov/products/global-historical-climatology-network-hourly) archive (public domain). Official monthly rain and temperature: Fuente: Instituto Nacional de Estadística, with data from SENAMHI; commercial use needs INE's permission. The current weather on the home page comes from the METAR reports of the El Trompillo and Viru Viru airports, via the [Iowa Environmental Mesonet](https://mesonet.agron.iastate.edu/) (Iowa State University), and the forecast from Open-Meteo's forecast API. The city map uses data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors (ODbL). Typefaces Unbounded, Bricolage Grotesque, Instrument Serif and, only for the letters on the compasses, UnifrakturCook (SIL Open Font License, bundled in `web/fonts`), icons by [Lucide](https://lucide.dev) (ISC) and animated weather icons from [Meteocons](https://github.com/basmilius/weather-icons) by Bas Milius (MIT, licence in `web/assets/weather`). The animals in the background are animations from [LottieFiles](https://lottiefiles.com) (Lottie Simple License, in `web/assets/wildlife`): the macaw and the toucan by Summer kc and the hummingbird by Ridwan Ridun. The figures of the Análisis section are from LottieFiles too; their authors are in [`web/assets/figures/LICENSE.txt`](web/assets/figures/LICENSE.txt), and [lottie-web](https://github.com/airbnb/lottie-web) (MIT) moves them. The charts use [Apache ECharts](https://echarts.apache.org) (Apache 2.0).

The data may be used and shared as long as the source is credited and the change is stated (aggregated from hourly to daily). The full references are in the [methodology](docs/en/methodology.md#11-citations).

The code is [MIT](LICENSE).

## Language convention

The portal and documentation are in Spanish, because the project is about Santa Cruz. There is a full English translation: the portal (**EN** button), [README.en.md](README.en.md) and [docs/en](docs/en/). Code, file and variable names, and commit messages are in English. Both versions of each document are updated in the same commit.

**How the portal is translated.** The code holds no text: every visible text has a key in `web/i18n/es/<section>.js` and is shown with `tr("key")`. To add a text, write it in Spanish under a new key; until it is translated, the English page shows the Spanish text in that spot, so it never breaks. On every deploy, `tools/check_i18n.mjs` warns about keys missing from `web/i18n/en/` and keys left over there. Dates and numbers are formatted for each language (`web/js/format.js`), and the English names and descriptions of the variables live in `pipeline/catalog.py`. Each language has its own address, linked with `hreflang` for search engines.
