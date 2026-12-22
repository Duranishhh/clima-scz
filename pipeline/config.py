"""
Project-wide settings: location, period, model and file locations.

Everything that a reader might want to change to point the portal at another
city lives here, so no other module hardcodes a coordinate or a path.
"""

from datetime import date
from pathlib import Path

# --------------------------------------------------------------------------
# Location
# --------------------------------------------------------------------------
LATITUDE = -17.7833
LONGITUDE = -63.1833
TIMEZONE = "America/La_Paz"  # UTC-4 all year; days are aggregated in local time
PLACE_NAME = "Santa Cruz de la Sierra"

# --------------------------------------------------------------------------
# Period and model
# --------------------------------------------------------------------------
# 1979 is the start of the satellite era. Before it, reanalysis over the
# interior of South America rests on very few observations, so early decades
# are less reliable and can create spurious trends.
START_DATE = date(1979, 1, 1)

# ERA5-Seamless = ERA5-Land (0.1°) for temperature and humidity, ERA5 (0.25°)
# for everything else. It is pinned explicitly: Open-Meteo's default
# "best_match" switches to the ECMWF IFS model from 2017, which would make the
# series inhomogeneous and turn a change of model into a fake climate trend.
MODEL = "era5_seamless"

# WMO standard climate normal. "Normal" and "anomaly" always refer to this.
BASELINE = (1991, 2020)

# ERA5 is published with a ~5 day delay; the daily update re-reads this many
# days so late or revised values are picked up.
UPDATE_LOOKBACK_DAYS = 14

# Gaps that exist in the source itself, verified against every Open-Meteo
# model: they stay empty (never interpolated) and are the only missing values
# validation accepts. Any other gap stops the pipeline.
KNOWN_GAPS = {
    "tcwv_mean": ("2023-12-31", "2024-06-30"),
    "blh_mean": ("2023-12-31", "2024-06-30"),
    "blh_max": ("2023-12-31", "2024-06-30"),
}

# --------------------------------------------------------------------------
# API
# --------------------------------------------------------------------------
ARCHIVE_URL = "https://archive-api.open-meteo.com/v1/archive"

# Hourly variables downloaded from the archive. Every one was probed against
# era5_seamless for this location and returns real data. Variables left out on
# purpose (see docs/*/methodology.md):
#   rain                 identical to precipitation (no snow here)
#   snowfall, snow_depth, snowfall_water_equivalent, showers   always 0
#   global_tilted_irradiance  identical to shortwave_radiation at tilt 0
#   *_instant radiation  same quantity as the hourly mean, sampled instead
#   is_day               replaced by an exact astronomical day length
#   weather_code         derived by Open-Meteo from cloud cover and
#                        precipitation only (clear/cloudy/drizzle/rain), so it
#                        adds nothing those two variables do not already say
#   uv_index, cape, visibility, albedo, runoff, ...  empty for this model
HOURLY_VARIABLES = [
    "temperature_2m",
    "apparent_temperature",
    "wet_bulb_temperature_2m",
    "relative_humidity_2m",
    "dew_point_2m",
    "vapour_pressure_deficit",
    "total_column_integrated_water_vapour",
    "precipitation",
    "wind_speed_10m",
    "wind_gusts_10m",
    "wind_direction_10m",
    "wind_speed_100m",
    "wind_direction_100m",
    "pressure_msl",
    "surface_pressure",
    "cloud_cover",
    "cloud_cover_low",
    "cloud_cover_mid",
    "cloud_cover_high",
    "shortwave_radiation",
    "direct_radiation",
    "diffuse_radiation",
    "direct_normal_irradiance",
    "terrestrial_radiation",
    "sunshine_duration",
    "soil_temperature_0_to_7cm",
    "soil_temperature_7_to_28cm",
    "soil_temperature_28_to_100cm",
    "soil_temperature_100_to_255cm",
    "soil_moisture_0_to_7cm",
    "soil_moisture_7_to_28cm",
    "soil_moisture_28_to_100cm",
    "soil_moisture_100_to_255cm",
    "boundary_layer_height",
    "et0_fao_evapotranspiration",
    "leaf_wetness_probability",
]

# --------------------------------------------------------------------------
# Paths
# --------------------------------------------------------------------------
ROOT = Path(__file__).resolve().parents[1]
RAW_HOURLY_DIR = ROOT / "data" / "raw" / "hourly"     # one parquet per year, local only
DAILY_CSV = ROOT / "data" / "daily.csv"               # the versioned dataset
DIURNAL_CSV = ROOT / "data" / "diurnal_1991_2020.csv"  # mean daily cycle by month
WINDROSE_CSV = ROOT / "data" / "windrose_1991_2020.csv"  # hourly wind by month/sector/speed
AIRPORTS_DIR = ROOT / "data" / "airports"             # hourly airport readings, one CSV per year
INE_CSV = ROOT / "data" / "ine_santa_cruz.csv"         # official monthly rain and temperature
WEB_DATA_DIR = ROOT / "web" / "data"                   # generated for the portal
