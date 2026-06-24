from datetime import datetime
from pathlib import Path
import meteostat as ms
import numpy as np
import pandas as pd

# ============================================
# METEOSTAT CONFIGURATION (to unlock limit)
# ============================================
# Disable the 3-year restriction for time data
ms.config.block_large_requests = False

# ============================================
# CONFIGURATION: SANTA CRUZ DE LA SIERRA (26 YEARS)
# ============================================

LAT = -17.7833
LON = -63.1833
START_DATE = datetime(2000, 1, 1)
END_DATE = datetime(2026, 6, 30)

# Resolve output relative to the repo root, so the script runs from any cwd
ROOT = Path(__file__).resolve().parents[2]
OUTPUT_PATH = ROOT / "data" / "raw" / "noaa_2000_2026.csv"


def circular_mean_deg(values):
    """
    Mean of a set of compass bearings.

    Wind direction is circular: averaging 350° and 10° arithmetically gives
    180° (due south) when the real answer is 0° (due north). Averaging the
    unit vectors instead and converting back avoids that.
    """
    values = values.dropna()
    if values.empty:
        return np.nan
    radians = np.deg2rad(values.astype("float64"))
    mean_angle = np.arctan2(np.sin(radians).mean(), np.cos(radians).mean())
    return np.rad2deg(mean_angle) % 360

print("Looking for the nearest physical station in Santa Cruz...")
sitio = ms.Point(LAT, LON)

# Find nearest stations
stations = ms.stations.nearby(sitio).head(5)

# Select the main station
id_station = stations.index[0]
name_station = stations.loc[id_station, 'name']
print(f"[OK] Using station: {id_station} ({name_station})")

# ============================================
# 1. DAILY DATA (Meteostat Daily)
# ============================================
print("Downloading DAILY data from Meteostat/NOAA...")

daily_query = ms.daily(id_station, START_DATE, END_DATE)
df_daily = daily_query.fetch()

# Security validation
if df_daily is not None and not df_daily.empty:
    df_daily = df_daily.reset_index()
else:
    df_daily = pd.DataFrame()
    print("[WARN] No daily data was obtained.")

print(f"[OK] Daily logs downloaded: {len(df_daily)}")

if not df_daily.empty:
    df_daily.rename(columns={
        "time": "date",
        "temp": "noaa_temp_mean",
        "tmin": "noaa_tmin",
        "tmax": "noaa_tmax",
        "prcp": "noaa_prcp_sum",
        "snow": "noaa_snow",
        "wspd": "noaa_wspd_mean",
        "wpgt": "noaa_wpgt_max",
        "pres": "noaa_pres_mean",
        "tsun": "noaa_tsun_min",
        "rhum": "noaa_rhum_mean",
        "cldc": "noaa_cldc_mean"
    }, inplace=True)
    
    # Ensure datetime data type in the date
    df_daily["date"] = pd.to_datetime(df_daily["date"])
    
print(df_daily.info())
print(df_daily)

# ============================================
# 2. HOURLY DATA (Meteostat Hourly)
# ============================================
print("Downloading hourly data from Meteostat/NOAA...")

hourly_query = ms.hourly(id_station, START_DATE, END_DATE)
df_hourly = hourly_query.fetch()

if df_hourly is not None and not df_hourly.empty:
    df_hourly = df_hourly.reset_index()
    df_hourly["date"] = pd.to_datetime(df_hourly["time"].dt.date)
else:
    df_hourly = pd.DataFrame()
    print("[WARN] No hourly data was obtained.")

print(f"[OK] Hourly records downloaded: {len(df_hourly)}")
print(df_hourly.info())
print(df_hourly)

# ============================================
# 3. DAILY HOURLY AGGREGATION
# ============================================
if not df_hourly.empty:
    print("Processing and aggregating hourly metrics...")
    
    # Identify metrics present in the hourly response.
    # wdir uses a circular mean; a plain mean is invalid for compass bearings.
    cols_aggregation = {}
    for col, agg_func in [("dwpt", "mean"), ("rhum", "mean"), ("wdir", circular_mean_deg),
                          ("wpgt", "max"), ("pres", "mean"), ("coco", "max")]:
        if col in df_hourly.columns:
            cols_aggregation[col] = agg_func

    if cols_aggregation:
        df_hourly_daily = df_hourly.groupby("date").agg(cols_aggregation).reset_index()

        df_hourly_daily.rename(columns={
            "dwpt": "noaa_dwpt_from_hourly",
            "rhum": "noaa_rhum_from_hourly",
            "wdir": "noaa_wdir_from_hourly",
            "wpgt": "noaa_wpgt_from_hourly",
            "pres": "noaa_pres_from_hourly",
            "coco": "noaa_weather_code"
        }, inplace=True)

        df_hourly_daily = df_hourly_daily.round(2)
    else:
        df_hourly_daily = pd.DataFrame({"date": df_hourly["date"].unique()})

# ============================================
# 4. MERGING AND CONSOLIDATION OF NOAA TABLES
# ============================================
print("Consolidating final NOAA/Meteostat table...")

if not df_daily.empty and not df_hourly_daily.empty and "date" in df_hourly_daily.columns:
    df_noaa_final = pd.merge(df_daily, df_hourly_daily, on="date", how="outer")
elif not df_daily.empty:
    df_noaa_final = df_daily.copy()
else:
    df_noaa_final = df_hourly_daily.copy()

# NOTE: no imputation or column dropping happens here. Earlier versions filled
# noaa_rhum_mean from the hourly aggregate and dropped all-empty columns at this
# point, which made the raw table look more complete than the station actually
# was. Both decisions now live in scripts/cleaning/, so the raw table stays an
# honest record of what the source returned.

if not df_noaa_final.empty and "date" in df_noaa_final.columns:
    df_noaa_final.sort_values(by="date", inplace=True)

# Save consolidated results from noaa/meteostat
print("\n--- NOAA/METEOSTAT CONSOLIDATED TABLE ---")
print(df_noaa_final.head())
df_noaa_final.info()

OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
df_noaa_final.to_csv(OUTPUT_PATH, index=False)
print(f"\n[OK] Saved to {OUTPUT_PATH.relative_to(ROOT)}")