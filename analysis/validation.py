"""
How well does the reanalysis match a real thermometer in Santa Cruz?

Compares ERA5-Seamless (data/daily.csv) with the quality-controlled daily
record of the El Trompillo airport station (WMO 85245, 1.9 km from the grid
point) from NOAA's GHCN-Daily, fetched through the meteostat library.

Only the summary statistics are saved (analysis/validation.json). The station
data itself is not redistributed. This is a one-off study, not part of the
daily update, so meteostat is an optional dependency:

    pip install meteostat==2.1.4
    python -m analysis.validation

Pairing: every statistic uses only days where BOTH sources have a value, so
the station's gaps cannot bias the comparison.
"""

import json
from datetime import datetime

import numpy as np
import pandas as pd
from scipy import stats

from pipeline import config

STATION_ID = "85245"
STATION_NAME = "Santa Cruz / El Trompillo"
OUT = config.ROOT / "analysis" / "validation.json"
MIN_DAYS_PER_YEAR = 150


def fetch_station():
    import meteostat as ms
    from meteostat.enumerations import Provider

    ms.config.block_large_requests = False
    df = ms.daily(STATION_ID, datetime(1979, 1, 1), datetime.now(), providers=[Provider.GHCND]).fetch()
    df = df.reset_index().rename(columns={"time": "date"})
    df.columns = [str(getattr(c, "value", c)) for c in df.columns]
    return df.set_index("date")[["temp", "tmax", "tmin", "prcp"]]


def compare(era, sta, decimals=2):
    both = pd.concat([era.rename("era"), sta.rename("sta")], axis=1).dropna()
    diff = both["era"] - both["sta"]
    by_month = diff.groupby(both.index.month).mean()
    return both, {
        "n_days": int(len(both)),
        "first": both.index.min().strftime("%Y-%m-%d"),
        "last": both.index.max().strftime("%Y-%m-%d"),
        "era5_mean": round(float(both["era"].mean()), decimals),
        "station_mean": round(float(both["sta"].mean()), decimals),
        "bias": round(float(diff.mean()), decimals),
        "mae": round(float(diff.abs().mean()), decimals),
        "r": round(float(both["era"].corr(both["sta"])), 3),
        "r_anomaly": round(float(_anom(both["era"]).corr(_anom(both["sta"]))), 3),
        "bias_by_month": [round(float(x), decimals) for x in by_month.reindex(range(1, 13))],
    }


def _anom(s):
    """Remove the mean seasonal cycle so r measures day-to-day agreement only."""
    return s - s.groupby(s.index.month).transform("mean")


def paired_trend(both):
    counts = both.groupby(both.index.year).size()
    years = counts[counts >= MIN_DAYS_PER_YEAR].index
    # anomalies against each source's own monthly means, so uneven monthly
    # sampling from year to year does not masquerade as a trend
    a = _anom(both["era"]).groupby(both.index.year).mean().loc[years]
    b = _anom(both["sta"]).groupby(both.index.year).mean().loc[years]
    out = {"year": [int(y) for y in years], "era5": [round(float(x), 2) for x in a], "station": [round(float(x), 2) for x in b],
           "n_days": [int(counts[y]) for y in years]}
    for key, s in (("era5_trend", a), ("station_trend", b)):
        slope, _, lo, hi = stats.theilslopes(s.to_numpy(), s.index.to_numpy(dtype=float))
        _, p = stats.kendalltau(s.index, s)
        out[key] = {"per_decade": round(float(slope * 10), 3), "ci": [round(float(lo * 10), 3), round(float(hi * 10), 3)],
                    "p": round(float(p), 4)}
    return out


def main():
    era = pd.read_csv(config.DAILY_CSV, parse_dates=["date"]).set_index("date")
    sta = fetch_station()
    print(f"Station rows: {len(sta)} ({sta.index.min().date()} .. {sta.index.max().date()})")

    result = {"station": {"id": STATION_ID, "name": STATION_NAME, "source": "NOAA GHCN-Daily vía Meteostat",
                          "distance_km": 1.9}, "variables": {}}
    for era_col, sta_col in (("t_max", "tmax"), ("t_min", "tmin"), ("t_mean", "temp")):
        both, summary = compare(era[era_col], sta[sta_col])
        summary["trend"] = paired_trend(both)
        result["variables"][era_col] = summary
        print(f"{era_col}: n={summary['n_days']}, bias={summary['bias']:+.2f} °C, r={summary['r']}, "
              f"r(anom)={summary['r_anomaly']}, trend ERA5 {summary['trend']['era5_trend']['per_decade']:+.2f} "
              f"vs station {summary['trend']['station_trend']['per_decade']:+.2f} °C/decade")

    # precipitation: monthly totals, only for months the station (almost) fully
    # reported; daily rain is too local to compare point-to-cell day by day
    p = pd.concat([era["p_sum"].rename("era"), sta["prcp"].rename("sta")], axis=1).dropna()
    full = p.groupby([p.index.year, p.index.month]).agg(["sum", "size"])
    complete = full[full[("sta", "size")] >= 25]
    pr = {"n_months": int(len(complete)), "r_monthly": None, "ratio": None}
    if len(complete) >= 12:
        pr["r_monthly"] = round(float(complete[("era", "sum")].corr(complete[("sta", "sum")])), 3)
        pr["ratio"] = round(float(complete[("era", "sum")].sum() / complete[("sta", "sum")].sum()), 3)
    result["variables"]["p_sum"] = pr
    print(f"p_sum monthly: n={pr['n_months']} complete months, r={pr['r_monthly']}, ERA5/station = {pr['ratio']}")

    result["generated"] = datetime.now().strftime("%Y-%m-%d")
    OUT.write_text(json.dumps(result, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"[OK] {OUT.relative_to(config.ROOT)}")


if __name__ == "__main__":
    main()
