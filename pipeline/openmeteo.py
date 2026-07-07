"""
Minimal Open-Meteo archive client with retry and rate-limit handling.

The free API counts a request with more than 10 variables or more than two
weeks of data as several calls (weight ~ variables/10 * days/14). A full year
of 37 hourly variables weighs ~97 calls, so the backfill paces itself to stay
under the documented 5,000 calls/hour.
"""

import time
from datetime import date

import pandas as pd
import requests

from pipeline import config

SESSION = requests.Session()
SESSION.headers["User-Agent"] = "clima-scz/1.0 (open-source climate portal)"


def request_weight(n_variables: int, start: date, end: date) -> float:
    days = (end - start).days + 1
    return max(1.0, n_variables / 10) * max(1.0, days / 14)


def fetch_hourly(start: date, end: date, variables=None, max_retries=6) -> pd.DataFrame:
    """Return hourly data for [start, end] in local time, one column per variable."""
    variables = variables or config.HOURLY_VARIABLES
    params = {
        "latitude": config.LATITUDE,
        "longitude": config.LONGITUDE,
        "start_date": start.isoformat(),
        "end_date": end.isoformat(),
        "hourly": ",".join(variables),
        "models": config.MODEL,
        "timezone": config.TIMEZONE,
    }

    for attempt in range(1, max_retries + 1):
        try:
            resp = SESSION.get(config.ARCHIVE_URL, params=params, timeout=180)
        except requests.RequestException as exc:
            wait = 30 * attempt
            print(f"    network error ({exc.__class__.__name__}), retry in {wait}s")
            time.sleep(wait)
            continue

        data = resp.json() if resp.headers.get("content-type", "").startswith("application/json") else {}
        reason = str(data.get("reason", ""))
        if resp.status_code == 429 or "limit" in reason.lower():
            # Minutely limit clears in a minute; hourly takes longer. Back off
            # progressively so either case recovers without manual help.
            wait = 65 if attempt == 1 else 600
            print(f"    rate limited, waiting {wait}s (attempt {attempt}/{max_retries})")
            time.sleep(wait)
            continue

        if resp.status_code >= 500:
            wait = 30 * attempt
            print(f"    server error {resp.status_code}, retry in {wait}s")
            time.sleep(wait)
            continue

        if data.get("error") or resp.status_code != 200:
            raise RuntimeError(f"Open-Meteo error {resp.status_code}: {reason or resp.text[:200]}")

        hourly = data["hourly"]
        df = pd.DataFrame(hourly)
        df["time"] = pd.to_datetime(df["time"])
        return df

    raise RuntimeError(f"Gave up after {max_retries} attempts for {start}..{end}")
