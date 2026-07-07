"""
Rebuild data/daily.csv and the daily-cycle climatology from the raw hourly
files written by pipeline.backfill.

    python -m pipeline.build_daily
"""

import pandas as pd

from pipeline import config
from pipeline.aggregate import diurnal_climatology, hourly_to_daily, trim_incomplete_tail
from pipeline.catalog import DIURNAL
from pipeline.validate import validate


def load_raw_hourly() -> pd.DataFrame:
    files = sorted(config.RAW_HOURLY_DIR.glob("*.parquet"))
    if not files:
        raise FileNotFoundError("No raw hourly files. Run `python -m pipeline.backfill` first.")
    hourly = pd.concat([pd.read_parquet(f) for f in files], ignore_index=True)
    hourly = hourly.drop_duplicates("time").sort_values("time").reset_index(drop=True)
    print(f"Loaded {len(files)} yearly files: {len(hourly):,} hours "
          f"({hourly['time'].min()} .. {hourly['time'].max()})")
    return hourly


def main():
    hourly = load_raw_hourly()

    print("Aggregating to daily...")
    daily = trim_incomplete_tail(hourly_to_daily(hourly))
    validate(daily)
    daily.to_csv(config.DAILY_CSV, index=False, date_format="%Y-%m-%d")
    print(f"[OK] {config.DAILY_CSV.relative_to(config.ROOT)}: {daily.shape[0]} rows x {daily.shape[1]} cols")

    print("Computing daily-cycle climatology...")
    diurnal = diurnal_climatology(hourly, DIURNAL.keys(), config.BASELINE)
    for var, (_, _, decimals) in DIURNAL.items():
        diurnal[var] = diurnal[var].round(decimals + 1)
    # Sunshine is shown as minutes of sun per hour.
    diurnal["sunshine_duration"] = (diurnal["sunshine_duration"] / 60).round(1)
    diurnal.to_csv(config.DIURNAL_CSV, index=False)
    print(f"[OK] {config.DIURNAL_CSV.relative_to(config.ROOT)}: {diurnal.shape[0]} rows")

    print("Computing hourly wind rose...")
    rose = wind_rose(hourly, config.BASELINE)
    rose.to_csv(config.WINDROSE_CSV, index=False)
    print(f"[OK] {config.WINDROSE_CSV.relative_to(config.ROOT)}: {rose.shape[0]} rows")


SPEED_BINS = [0, 5, 10, 15, 20, 30, float("inf")]


def wind_rose(hourly: pd.DataFrame, years) -> pd.DataFrame:
    """Hours by month x 16 direction sectors x speed bin (10 m wind)."""
    sel = hourly[hourly["time"].dt.year.between(*years)]
    sector = ((sel["wind_direction_10m"] + 11.25) // 22.5 % 16).astype(int)
    speed_bin = pd.cut(sel["wind_speed_10m"], SPEED_BINS, right=False, labels=False)
    counts = (pd.DataFrame({"month": sel["time"].dt.month, "sector": sector, "speed_bin": speed_bin})
              .value_counts().rename("hours").reset_index()
              .sort_values(["month", "sector", "speed_bin"]))
    return counts


if __name__ == "__main__":
    main()
