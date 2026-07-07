"""
Daily incremental update, run by the GitHub Action every morning.

Re-downloads the last UPDATE_LOOKBACK_DAYS days (ERA5 arrives ~5 days late
and recent values can be revised), aggregates them, and upserts them into
data/daily.csv. Costs ~4 API calls a day.

    python -m pipeline.update
"""

from datetime import datetime, timedelta, timezone

import pandas as pd

from pipeline import config
from pipeline.aggregate import hourly_to_daily, trim_incomplete_tail
from pipeline.openmeteo import fetch_hourly
from pipeline.validate import validate


def main():
    daily = pd.read_csv(config.DAILY_CSV, parse_dates=["date"])
    last = daily["date"].max().date()
    # Bolivia is UTC-4 all year (no daylight saving), so a fixed offset is exact
    # and avoids depending on the system's time-zone database.
    today = datetime.now(timezone(timedelta(hours=-4))).date()
    start = last - timedelta(days=config.UPDATE_LOOKBACK_DAYS)

    print(f"Dataset ends {last}. Fetching {start} .. {today}")
    hourly = fetch_hourly(start, today)
    fresh = trim_incomplete_tail(hourly_to_daily(hourly))
    if fresh.empty:
        print("No complete new days available yet.")
        return

    fresh["date"] = pd.to_datetime(fresh["date"])
    kept = daily[~daily["date"].isin(fresh["date"])]
    updated = pd.concat([kept, fresh], ignore_index=True).sort_values("date").reset_index(drop=True)

    validate(updated)
    new_days = int((updated["date"] > pd.Timestamp(last)).sum())
    revised = int(fresh["date"].le(pd.Timestamp(last)).sum())
    updated.to_csv(config.DAILY_CSV, index=False, date_format="%Y-%m-%d")
    print(f"[OK] {new_days} new day(s), {revised} day(s) re-checked; "
          f"dataset now ends {updated['date'].max().date()}")


if __name__ == "__main__":
    main()
