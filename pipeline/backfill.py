"""
One-time historical download: every hourly variable, 1979 to the latest
available day, saved as one parquet file per year in data/raw/hourly/.

Years already on disk are skipped, so an interrupted run resumes where it
stopped. Only needed to rebuild the dataset from scratch; the daily GitHub
Action uses pipeline.update instead.

    python -m pipeline.backfill
"""

import time
from datetime import date, timedelta

from pipeline import config
from pipeline.openmeteo import fetch_hourly, request_weight

# Calls per hour to aim for, under the documented 5,000 limit.
TARGET_CALLS_PER_HOUR = 4200


def main():
    config.RAW_HOURLY_DIR.mkdir(parents=True, exist_ok=True)
    today = date.today()
    last_year = today.year

    for year in range(config.START_DATE.year, last_year + 1):
        path = config.RAW_HOURLY_DIR / f"{year}.parquet"
        start = date(year, 1, 1)
        end = min(date(year, 12, 31), today)
        is_current = year == last_year

        if path.exists() and not is_current:
            continue

        weight = request_weight(len(config.HOURLY_VARIABLES), start, end)
        t0 = time.time()
        df = fetch_hourly(start, end)
        df.to_parquet(path, index=False)
        valid = df["temperature_2m"].notna().sum()
        print(f"[{year}] {len(df)} hours ({valid} with data), weight ~{weight:.0f} calls",
              flush=True)

        # Pace so the hourly call budget is never exceeded.
        min_interval = weight / TARGET_CALLS_PER_HOUR * 3600
        elapsed = time.time() - t0
        if year != last_year and elapsed < min_interval:
            time.sleep(min_interval - elapsed)

    print("[OK] backfill complete")


if __name__ == "__main__":
    main()
