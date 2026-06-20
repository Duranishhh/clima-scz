# Extraction

Two independent scripts in `scripts/extraction/`, one per source. Both target Santa Cruz de la Sierra (`-17.7833, -63.1833`) for 2000-01-01 to 2026-06-30 and write a consolidated daily CSV to `data/`.

```bash
pip install -r requirements.txt
python scripts/extraction/download_openmeteo.py
python scripts/extraction/download_noaa_meteostat.py
```

Both scripts pull daily-resolution variables directly, plus hourly-resolution variables that are aggregated to daily (mean/max, depending on the variable) and merged in. This is why some columns are suffixed by their aggregation intent (e.g. `_mean`, `_max`) even though they originate from hourly data.

## Open-Meteo (`openmeteo_consolidated_2000_2026.csv`)

Source: Open-Meteo Archive API (`archive-api.open-meteo.com`) — ERA5/ERA5-Land reanalysis. 9,679 daily records, 31 columns, no nulls.

| Column | Description | Origin |
|---|---|---|
| `date` | Calendar date | — |
| `om_temp_mean` / `om_tmin` / `om_tmax` | Air temperature, 2m — mean/min/max (°C) | Daily |
| `om_app_temp_mean` / `om_app_tmin` / `om_app_tmax` | Apparent (feels-like) temperature (°C) | Daily |
| `om_prcp_sum` | Total precipitation (mm) | Daily |
| `om_rain_sum` | Rainfall only (mm) | Daily |
| `om_snow_sum` | Snowfall (cm) | Daily |
| `om_prcp_hours` | Hours with measurable precipitation | Daily |
| `om_wspd_max` | Max wind speed, 10m (km/h) | Daily |
| `om_wpgt_max` | Max wind gust, 10m (km/h) | Daily |
| `om_wdir_dom` | Dominant wind direction, 10m (deg) | Daily |
| `om_rad_sum` | Shortwave radiation sum (MJ/m²) | Daily |
| `om_sun_sec` | Sunshine duration (seconds) | Daily |
| `om_daylight_sec` | Daylight duration (seconds) | Daily |
| `om_et0` | Reference evapotranspiration, FAO (mm) | Daily |
| `om_weather_code` | WMO weather code | Daily |
| `om_rhum_mean` | Relative humidity, 2m (%) | Hourly → mean |
| `om_dew_point_mean` | Dew point, 2m (°C) | Hourly → mean |
| `om_pres_msl_mean` | Mean sea level pressure (hPa) | Hourly → mean |
| `om_pres_surface_mean` | Surface pressure (hPa) | Hourly → mean |
| `om_cloud_cover_mean` | Total cloud cover (%) | Hourly → mean |
| `om_cloud_low_mean` / `om_cloud_mid_mean` / `om_cloud_high_mean` | Cloud cover by altitude band (%) | Hourly → mean |
| `om_vpd_mean` | Vapour pressure deficit (kPa) | Hourly → mean |
| `om_wspd_100m_max` | Max wind speed, 100m (km/h) | Hourly → max |
| `om_soil_temp_0_7cm_mean` | Soil temperature, 0–7cm (°C) | Hourly → mean |
| `om_soil_moist_0_7cm_mean` | Soil moisture, 0–7cm (m³/m³) | Hourly → mean |

## NOAA / Meteostat (`noaa_consolidated_2000_2026.csv`)

Source: nearest physical station to Santa Cruz, queried via the `meteostat` library (GHCN-backed). 9,651 daily records, 15 columns. Station reporting is inconsistent — coverage varies sharply by variable (see [`cleaning suggestions`](#) in the project's cleaning notes / next session).

| Column | Description | Origin | Null % |
|---|---|---|---|
| `date` | Calendar date | — | 0% |
| `noaa_temp_mean` | Mean temperature (°C) | Daily | 14.9% |
| `noaa_tmin` | Min temperature (°C) | Daily | 48.6% |
| `noaa_tmax` | Max temperature (°C) | Daily | 14.9% |
| `noaa_rhum_mean` | Relative humidity (%) — backfilled from hourly at extraction time | Daily, backfilled | 0% |
| `noaa_prcp_sum` | Precipitation (mm) | Daily | 73.3% |
| `noaa_wspd_mean` | Wind speed (km/h) | Daily | 69.9% |
| `noaa_wpgt_max` | Wind gust (km/h) | Daily | 93.7% |
| `noaa_pres_mean` | Air pressure (hPa) | Daily | 69.9% |
| `noaa_cldc_mean` | Cloud cover (octas) | Daily | 85.3% |
| `noaa_rhum_from_hourly` | Relative humidity (%), hourly aggregate | Hourly → mean | 0% |
| `noaa_wdir_from_hourly` | Wind direction (deg), hourly aggregate | Hourly → mean | 0% |
| `noaa_wpgt_from_hourly` | Wind gust (km/h), hourly aggregate | Hourly → max | 93.7% |
| `noaa_pres_from_hourly` | Air pressure (hPa), hourly aggregate | Hourly → mean | 0.9% |
| `noaa_weather_code` | Weather condition code | Hourly → max | 66.4% |

Sanity-checked: 0 duplicate dates, 0 rows with `tmin > tmax`, 0 rows with `temp_mean` outside `[tmin, tmax]`, 27 calendar days missing entirely from the 26-year range.
