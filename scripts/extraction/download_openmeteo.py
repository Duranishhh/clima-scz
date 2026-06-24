import requests
import pandas as pd
from pathlib import Path
import time

# ============================================
# CONFIGURATION: SANTA CRUZ DE LA SIERRA (26 YEARS)
# ============================================

LAT = -17.7833
LON = -63.1833
START_DATE = "2000-01-01"
END_DATE = "2026-06-30"
TIMEZONE = "America/La_Paz"
URL = "https://archive-api.open-meteo.com/v1/archive"

# Resolve output relative to the repo root, so the script runs from any cwd
ROOT = Path(__file__).resolve().parents[2]
OUTPUT_PATH = ROOT / "data" / "raw" / "openmeteo_2000_2026.csv"

# ============================================
# QUERY FUNCTION WITH AUTO-RETRY
# ============================================
def download_openmeteo_data(url, params, max_retries=3):
    """
    Try making the API request. If it detects the per-minute limit,
    it will automatically wait 65 seconds and try again.
    """
    for retry in range(max_retries):
        resp = requests.get(url, params=params)
        data = resp.json()
        
        if "error" in data:
            reason = data.get("reason", "")
            if "Minutely API request limit exceeded" in reason or "Limit Exceeded" in reason:
                print(f"[WARN] API limit reached. Waiting 65 seconds... (retry {retry + 1} of {max_retries})")
                time.sleep(65)
                continue
            else:
                raise Exception(f"API error: {data}")
        
        return data
        
    raise Exception("The waiting retries were exhausted. The API did not respond.")

# ============================================
# 1. DAILY DATA (Daily - All available parameters)
# ============================================

params_daily = {
    "latitude": LAT,
    "longitude": LON,
    "start_date": START_DATE,
    "end_date": END_DATE,
    "daily": [
        # Temperature and apparent temperature
        "temperature_2m_mean",
        "temperature_2m_min",
        "temperature_2m_max",
        "apparent_temperature_mean",
        "apparent_temperature_min",
        "apparent_temperature_max",
        # Precipitations
        "precipitation_sum",
        "rain_sum",
        "snowfall_sum",
        "precipitation_hours",
        # Wind
        "wind_speed_10m_max",
        "wind_gusts_10m_max",
        "wind_direction_10m_dominant",
        # Sun and Radiation
        "shortwave_radiation_sum",
        "sunshine_duration",
        "daylight_duration",
        "et0_fao_evapotranspiration",
        # Weather Conditions
        "weather_code",
    ],
    "timezone": TIMEZONE,
}

print("Downloading DAILY data from Open-Meteo...")
data_daily = download_openmeteo_data(URL, params_daily)

# Build Daily DataFrame
df_daily = pd.DataFrame(data_daily["daily"])
df_daily["time"] = pd.to_datetime(df_daily["time"])

# Rename columns with the prefix om_ (Open-Meteo) to avoid collisions
df_daily.rename(columns={
    "time": "date",
    "temperature_2m_mean": "om_temp_mean",
    "temperature_2m_min": "om_tmin",
    "temperature_2m_max": "om_tmax",
    "apparent_temperature_mean": "om_app_temp_mean",
    "apparent_temperature_min": "om_app_tmin",
    "apparent_temperature_max": "om_app_tmax",
    "precipitation_sum": "om_prcp_sum",
    "rain_sum": "om_rain_sum",
    "snowfall_sum": "om_snow_sum",
    "precipitation_hours": "om_prcp_hours",
    "wind_speed_10m_max": "om_wspd_max",
    "wind_gusts_10m_max": "om_wpgt_max",
    "wind_direction_10m_dominant": "om_wdir_dom",
    "shortwave_radiation_sum": "om_rad_sum",
    "sunshine_duration": "om_sun_sec",
    "daylight_duration": "om_daylight_sec",
    "et0_fao_evapotranspiration": "om_et0",
    "weather_code": "om_weather_code",
}, inplace=True)

print(f"[OK] Daily downloaded: {len(df_daily)} records\n")
print(df_daily.info())
print(df_daily)

# ============================================
# 2. HOURLY DATA (Extended Variables)
# ============================================

params_hourly = {
    "latitude": LAT,
    "longitude": LON,
    "start_date": START_DATE,
    "end_date": END_DATE,
    "hourly": [
        "temperature_2m",
        "relative_humidity_2m",
        "dew_point_2m",
        "apparent_temperature",
        "pressure_msl",              # Mean sea level pressure (standard)
        "surface_pressure",           # Surface pressure
        "cloud_cover",                # Total cloud cover (%)
        "cloud_cover_low",            # Low cloud cover (%)
        "cloud_cover_mid",            # Mid-level cloud cover (%)
        "cloud_cover_high",           # High cloud cover (%)
        "vapour_pressure_deficit",    # Vapour pressure deficit
        "wind_speed_10m",
        "wind_speed_100m",
        "soil_temperature_0_to_7cm",  # Soil temperature (0-7cm)
        "soil_moisture_0_to_7cm"      # Soil moisture (0-7cm)
    ],
    "timezone": TIMEZONE,
}

print("Downloading HOURLY data from Open-Meteo...")
data_hourly = download_openmeteo_data(URL, params_hourly)

# Build DataFrame Hourly
df_hourly = pd.DataFrame(data_hourly["hourly"])
df_hourly["time"] = pd.to_datetime(df_hourly["time"])
df_hourly["date"] = df_hourly["time"].dt.date
df_hourly["date"] = pd.to_datetime(df_hourly["date"])

print(f"[OK] Hourly downloaded: {len(df_hourly)} records\n")
print(df_hourly.info())
print(df_hourly)

# ============================================
# 3. HOURLY TO DAILY AGGREGATION
# ============================================
print("Aggregating hourly metrics to daily scale...")

df_hourly_daily = df_hourly.groupby("date").agg({
    "relative_humidity_2m": "mean",
    "dew_point_2m": "mean",
    "pressure_msl": "mean",
    "surface_pressure": "mean",
    "cloud_cover": "mean",
    "cloud_cover_low": "mean",
    "cloud_cover_mid": "mean",
    "cloud_cover_high": "mean",
    "vapour_pressure_deficit": "mean",
    "wind_speed_100m": "max",
    "soil_temperature_0_to_7cm": "mean",
    "soil_moisture_0_to_7cm": "mean",
}).reset_index()

# Rename aggregated variables
df_hourly_daily.rename(columns={
    "relative_humidity_2m": "om_rhum_mean",
    "dew_point_2m": "om_dew_point_mean",
    "pressure_msl": "om_pres_msl_mean",
    "surface_pressure": "om_pres_surface_mean",
    "cloud_cover": "om_cloud_cover_mean",
    "cloud_cover_low": "om_cloud_low_mean",
    "cloud_cover_mid": "om_cloud_mid_mean",
    "cloud_cover_high": "om_cloud_high_mean",
    "vapour_pressure_deficit": "om_vpd_mean",
    "wind_speed_100m": "om_wspd_100m_max",
    "soil_temperature_0_to_7cm": "om_soil_temp_0_7cm_mean",
    "soil_moisture_0_to_7cm": "om_soil_moist_0_7cm_mean",
}, inplace=True)

# Round floating-point values
df_hourly_daily = df_hourly_daily.round(3)

# NOTE: no imputation, column dropping or outlier handling happens here.
# Extraction only extracts — every such decision belongs to scripts/cleaning/,
# so that the raw table stays an honest record of what the source returned.

# ============================================
# 4. FINAL TABLE MERGE (CONSOLIDATED OPEN-METEO)
# ============================================

df_openmeteo_final = pd.merge(df_daily, df_hourly_daily, on="date", how="left")

print("--- FINAL OPEN-METEO TABLE ---")
print(df_openmeteo_final.head())
df_openmeteo_final.info()

# Save consolidated Open-Meteo result
OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
df_openmeteo_final.to_csv(OUTPUT_PATH, index=False)
print(f"\n[OK] Saved to {OUTPUT_PATH.relative_to(ROOT)}")