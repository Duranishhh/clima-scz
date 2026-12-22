"""
How well does the reanalysis match the real thermometers of Santa Cruz?

Compares ERA5-Seamless (data/daily.csv) with the hourly reports of the city's
two airports, from NOAA's hourly archive (GHCNh, public domain):

  Viru Viru (SLVR)      16 km north, open 24 hours: maximum, minimum and mean
  El Trompillo (SLET)   in the city, closed at night: maximum only

Two airports instead of one because a thermometer can be wrong too. When two
series drift apart, a third one shows which of them moved.

Only the statistics are saved (analysis/validation.json). This is a one-off
study, not part of the daily update:

    python -m analysis.validation

How the comparison is made fair:

  Same definition  daily values come from hourly readings of the local day, as
                   they do in ERA5; a day counts only if the hours that decide
                   the value were reported (see daily_values)
  Same days        every statistic uses only the days both sources have
  Same season      yearly averages are taken from anomalies against each
                   source's own calendar, so a gap in winter does not look
                   like a warm year
"""

import io
import json
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime

import numpy as np
import pandas as pd
import requests
from scipy import stats

from pipeline import config

OUT = config.ROOT / "analysis" / "validation.json"
CACHE = config.ROOT / "data" / "raw" / "ghcnh"
HOURLY = "https://www.ncei.noaa.gov/oa/global-historical-climatology-network/hourly/access/by-year/{year}/parquet/GHCNh_{id}_{year}.parquet"
DAILY = "https://www.ncei.noaa.gov/pub/data/ghcn/daily/by_station/{id}.csv.gz"

STATIONS = {
    "viru_viru": {"name": "Viru Viru", "icao": "SLVR", "hourly": "BLI0000SLVR", "daily": "BLM00085244",
                  "variables": ("t_mean", "t_max", "t_min")},
    "el_trompillo": {"name": "El Trompillo", "icao": "SLET", "hourly": "BLI0000SLET", "daily": "BLM00085245",
                     "variables": ("t_max",)},
}

MIN_DAYS_PER_YEAR = 200
UTC_OFFSET = pd.Timedelta(hours=-4)          # Santa Cruz has no daylight saving time
AFTERNOON, DAWN = range(12, 18), range(3, 9)  # local hours when the maximum and the minimum happen
# readings NOAA marks as suspect or erroneous; letters are failed automatic checks
BAD_CODES = set("2367") | set("abcdefhiklmnoprstuvwxz")


# ------------------------------------------------------------------ download
def fetch_year(station_id, year):
    """One station-year of hourly reports. Finished years are kept in data/raw (not versioned)."""
    path = CACHE / f"{station_id}_{year}.parquet"
    if not path.exists() or year >= datetime.now().year - 1:
        r = requests.get(HOURLY.format(id=station_id, year=year), timeout=120)
        if r.status_code == 404:
            return None
        r.raise_for_status()
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(r.content)
    cols = ["DATE", "LATITUDE", "LONGITUDE", "temperature", "temperature_Quality_Code"]
    df = pd.read_parquet(path, columns=cols)
    return df.astype({"LATITUDE": float, "LONGITUDE": float, "temperature": float})


def fetch_station(station_id, first, last):
    with ThreadPoolExecutor(4) as pool:
        years = [y for y in pool.map(lambda y: fetch_year(station_id, y), range(first, last + 1)) if y is not None]
    df = pd.concat(years, ignore_index=True)
    df["local"] = pd.to_datetime(df["DATE"]) + UTC_OFFSET
    good = df["temperature"].between(-5, 48) & ~df["temperature_Quality_Code"].fillna("").isin(BAD_CODES)
    return drop_spikes(df[good])


def drop_spikes(df, jump=8, hours=3):
    """
    Drop single readings that leap away from both neighbours and come straight back.

    They are typing errors that the archive lets through, such as -5 °C between
    4.6 and 5.0. A cold front also drops the temperature fast, but it stays down.
    """
    df = df.sort_values("local", kind="stable")
    t, gap = df["temperature"], df["local"].diff() <= pd.Timedelta(hours=hours)
    before, after = t - t.shift(), t - t.shift(-1)
    spike = gap & gap.shift(-1, fill_value=False) & (before * after > 0) & (np.minimum(before.abs(), after.abs()) > jump)
    print(f"  {int(spike.sum())} wrong readings dropped out of {len(df)}")
    return df[~spike]


def daily_values(hourly):
    """
    Maximum, minimum and mean of each local day, from hourly readings.

    The maximum needs at least 4 of the 6 afternoon hours, the minimum 4 of the
    6 hours around dawn, and the mean 20 of the 24.
    """
    day, hour = hourly["local"].dt.normalize(), hourly["local"].dt.round("h").dt.hour
    grid = hourly.groupby([day.rename("day"), hour.rename("hour")])["temperature"].mean().unstack().reindex(columns=range(24))
    whole = hourly.groupby(day.rename("day"))["temperature"]
    return pd.DataFrame({
        "t_max": whole.max().where(grid[list(AFTERNOON)].notna().sum(axis=1) >= 4),
        "t_min": whole.min().where(grid[list(DAWN)].notna().sum(axis=1) >= 4),
        "t_mean": grid.mean(axis=1).where(grid.notna().sum(axis=1) >= 20),
    }).asfreq("D")


# ---------------------------------------------------------------- statistics
def calendar_anomaly(s):
    """Departure from the series' own normal for each calendar day (31-day smoothing)."""
    doy = np.minimum(s.index.dayofyear, 365)
    normal = s.groupby(doy).mean().reindex(range(1, 366)).interpolate(limit_direction="both").to_numpy()
    smooth = np.convolve(np.r_[normal[-15:], normal, normal[:15]], np.ones(31) / 31, "valid")
    return s - smooth[doy - 1]


def yearly_pair(a, b):
    """Yearly mean anomaly of two series over the days both have, in years with enough of them."""
    both = pd.concat([a.rename("a"), b.rename("b")], axis=1).dropna()
    anomaly = both.apply(calendar_anomaly).groupby(both.index.year)
    n = anomaly.size()
    return anomaly.mean()[n >= MIN_DAYS_PER_YEAR].assign(n=n[n >= MIN_DAYS_PER_YEAR])


def trend(s):
    """Theil-Sen slope per decade with its 95% interval and the Mann-Kendall p-value."""
    slope, _, lo, hi = stats.theilslopes(s.to_numpy(), s.index.to_numpy(dtype=float))
    _, p = stats.kendalltau(s.index, s)
    return {"per_decade": rnd(slope * 10, 4), "ci": [rnd(lo * 10, 4), rnd(hi * 10, 4)], "p": rnd(p, 4)}


def find_break(diff):
    """
    Pettitt test on the yearly difference between two thermometers.

    A real change in climate moves both series. A new instrument, shelter or
    site moves only one, and shows up as a step in the difference.
    """
    x = diff.to_numpy()
    n = len(x)
    sign = np.sign(x[None, :] - x[:, None])
    u = np.array([sign[:k + 1, k + 1:].sum() for k in range(n - 1)])
    k = int(np.abs(u).argmax())
    p = min(1.0, 2 * np.exp(-6 * u[k] ** 2 / (n ** 3 + n ** 2)))
    before, after = x[:k + 1].mean(), x[k + 1:].mean()
    return {"year": int(diff.index[k + 1]), "p": rnd(p, 4), "significant": bool(p < 0.05),
            "before": rnd(before), "after": rnd(after), "jump": rnd(after - before)}


def rnd(x, decimals=2):
    return round(float(x), decimals)


def compare(era, sta):
    both = pd.concat([era.rename("era"), sta.rename("sta")], axis=1).dropna()
    diff = both["era"] - both["sta"]
    y = yearly_pair(era, sta)
    brk = find_break(y["b"] - y["a"])
    out = {
        "n_days": len(both), "first": f"{both.index.min():%Y-%m-%d}", "last": f"{both.index.max():%Y-%m-%d}",
        "bias": rnd(diff.mean()), "mae": rnd(diff.abs().mean()), "r": rnd(both["era"].corr(both["sta"]), 3),
        "r_anomaly": rnd(calendar_anomaly(both["era"]).corr(calendar_anomaly(both["sta"])), 3),
        "trend": {"year": [int(v) for v in y.index], "era5": [rnd(v) for v in y["a"]], "station": [rnd(v) for v in y["b"]],
                  "n_days": [int(v) for v in y["n"]], "era5_trend": trend(y["a"]), "station_trend": trend(y["b"])},
        "break": brk,
    }
    if brk["significant"]:
        parts = (y[y.index < brk["year"]], y[y.index >= brk["year"]])
        out["segments"] = [{"from": int(s.index[0]), "to": int(s.index[-1]), "era5_trend": trend(s["a"]), "station_trend": trend(s["b"])}
                           for s in parts if len(s) >= 10]
    return out


# ---------------------------------------------------------------------- rain
def compare_rain(era, station_id):
    """
    Monthly rain, from NOAA's daily archive (the hourly one has almost none).

    Day-by-day rain is too local to compare a gauge with a model cell, so only
    totals are used, and only of months with a report on at least 25 days.
    """
    r = requests.get(DAILY.format(id=station_id), timeout=120)
    r.raise_for_status()
    names = ["id", "date", "element", "value", "measurement", "quality", "source", "time"]
    df = pd.read_csv(io.BytesIO(r.content), names=names, dtype=str, compression="gzip")
    df = df[(df["element"] == "PRCP") & df["quality"].isna()]
    gauge = pd.Series(df["value"].astype(float).to_numpy() / 10, index=pd.to_datetime(df["date"]))
    both = pd.concat([era.rename("era"), gauge.rename("sta")], axis=1).dropna()
    months = both.groupby([both.index.year, both.index.month]).agg(era=("era", "sum"), sta=("sta", "sum"), n=("sta", "size"))
    months = months[months["n"] >= 25]
    years = months.index.get_level_values(0)
    return {"n_months": len(months), "from": int(years.min()), "to": int(years.max()), "r_monthly": rnd(months["era"].corr(months["sta"])),
            "ratio": rnd(months["era"].sum() / months["sta"].sum())}


def distance_km(lat, lon):
    dlat, dlon = np.radians(lat - config.LATITUDE), np.radians(lon - config.LONGITUDE)
    h = np.sin(dlat / 2) ** 2 + np.cos(np.radians(lat)) * np.cos(np.radians(config.LATITUDE)) * np.sin(dlon / 2) ** 2
    return 2 * 6371 * np.arcsin(np.sqrt(h))


def main():
    era = pd.read_csv(config.DAILY_CSV, parse_dates=["date"]).set_index("date")
    last_full_year = era.index.max().year - (era.index.max().dayofyear < 365)
    era = era.loc[:str(last_full_year)]

    result = {"source": "NOAA GHCNh", "stations": {}}
    daily = {}
    for key, st in STATIONS.items():
        hourly = fetch_station(st["hourly"], config.START_DATE.year, last_full_year + 1)
        daily[key] = d = daily_values(hourly).loc[:str(last_full_year)]
        km = distance_km(hourly["LATITUDE"].iloc[-1], hourly["LONGITUDE"].iloc[-1])
        out = {"name": st["name"], "icao": st["icao"], "distance_km": rnd(km, 1), "readings": int((hourly["local"].dt.year <= last_full_year).sum()),
               "first": f"{hourly['local'].min():%Y-%m-%d}", "variables": {}}
        for var in st["variables"]:
            v = out["variables"][var] = compare(era[var], d[var])
            t = v["trend"]
            print(f"{st['name']:13}{var:7} {t['year'][0]}-{t['year'][-1]} ({len(t['year'])} years, {v['n_days']} days)  bias {v['bias']:+.2f}  r {v['r']:.3f}  "
                  f"trend ERA5 {t['era5_trend']['per_decade']:+.2f}, station {t['station_trend']['per_decade']:+.2f} °C/decade  "
                  f"break {v['break']['year']} (p = {v['break']['p']}, {v['break']['jump']:+.2f} °C)")
        out["rain"] = compare_rain(era["p_sum"], st["daily"])
        print(f"{st['name']:13}rain    {out['rain']}")
        result["stations"][key] = out

    # the two thermometers against each other, with no reanalysis involved
    y = yearly_pair(daily["viru_viru"]["t_max"], daily["el_trompillo"]["t_max"])
    result["between_airports"] = {"t_max": {"year": [int(v) for v in y.index], "break": find_break(y["b"] - y["a"]),
                                            "viru_viru_trend": trend(y["a"]), "el_trompillo_trend": trend(y["b"])}}
    print(f"El Trompillo minus Viru Viru, maximum: {result['between_airports']['t_max']['break']}")

    result["generated"] = f"{datetime.now():%Y-%m-%d}"
    OUT.write_text(json.dumps(result, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"[OK] {OUT.relative_to(config.ROOT)}")


if __name__ == "__main__":
    main()
