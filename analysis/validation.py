"""
How well does the reanalysis match what was measured in Santa Cruz?

Compares ERA5-Seamless (data/daily.csv) with two kinds of measurements:

  The two airports (data/airports, NOAA's hourly archive)
      Viru Viru (SLVR)      16 km north, open 24 hours: maximum, minimum, mean, humidity
      El Trompillo (SLET)   in the city, closed at night: maximum only
  The official rain gauge (data/ine_santa_cruz.csv, INE)
      monthly totals at El Trompillo since 1990, with no month missing

Two airports instead of one because a thermometer can be wrong too. When two
series drift apart, a third one shows which of them moved.

Only the statistics are saved (analysis/validation.json), and the analysis page
shows them. It is not part of the daily update; run it again once a year:

    python -m analysis.validation

How the comparison is made fair:

  Same definition  daily values come from hourly readings of the local day, as
                   they do in ERA5 (see pipeline.airports.daily)
  Same days        every statistic uses only the days both sources have
  Same season      yearly averages are taken from anomalies against each
                   source's own calendar, so a gap in winter does not look
                   like a warm year
"""

import json
from datetime import datetime

import numpy as np
import pandas as pd
from scipy import stats

from pipeline import airports, config, ine

OUT = config.ROOT / "analysis" / "validation.json"
VARIABLES = {"SLVR": ("t_mean", "t_max", "t_min", "vpd_mean"), "SLET": ("t_max",)}
KEYS = {"SLVR": "viru_viru", "SLET": "el_trompillo"}
MIN_DAYS_PER_YEAR = 200
RAIN_PERIODS = ((1990, 1998), (1999, 2008), (2009, 2018), (2019, None))
VIRU_PERIODS = ((1988, 1998), (2000, 2008), (2019, None))  # years when its daily rain reached the archive


def rnd(x, decimals=2):
    return round(float(x), decimals)


# --------------------------------------------------------------- temperature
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
    return {"per_decade": rnd(slope * 10, 4), "ci": [rnd(lo * 10, 4), rnd(hi * 10, 4)], "p": rnd(p, 4), "significant": bool(p < 0.05)}


def find_break(diff):
    """
    Pettitt test on the yearly difference between two instruments.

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


def distance_km(lat, lon):
    dlat, dlon = np.radians(lat - config.LATITUDE), np.radians(lon - config.LONGITUDE)
    h = np.sin(dlat / 2) ** 2 + np.cos(np.radians(lat)) * np.cos(np.radians(config.LATITUDE)) * np.sin(dlon / 2) ** 2
    return 2 * 6371 * np.arcsin(np.sqrt(h))


# ---------------------------------------------------------------------- rain
def compare_rain(era, viru, last_year):
    """
    Yearly and monthly rain of ERA5 against the official gauge, and its total
    against Viru Viru's over the days that airport reported.

    Day-by-day rain is too local to compare a gauge with a model cell.
    """
    both = pd.concat([era.rename("era"), viru.rename("sta")], axis=1).dropna()
    gauge = ine.load()["rain"].loc[:f"{last_year}-12"]
    model = era.groupby(era.index.to_period("M")).sum().reindex(gauge.index)
    year = gauge.index.year
    g, m = gauge.groupby(year).sum(), model.groupby(year).sum()
    base = (year >= config.BASELINE[0]) & (year <= config.BASELINE[1])
    return {
        "source": "INE", "station": "El Trompillo", "n_months": len(gauge), "from": int(g.index[0]), "to": int(g.index[-1]),
        "r_monthly": rnd(gauge.corr(model)), "ratio": rnd(m.sum() / g.sum()),
        "annual": {"year": [int(y) for y in g.index], "gauge": [rnd(v, 1) for v in g], "era5": [rnd(v, 1) for v in m]},
        "gauge_trend": trend(g), "era5_trend": trend(m),
        "monthly_normal": [rnd(v, 1) for v in gauge[base].groupby(gauge.index.month[base]).mean()],
        "normal_total": rnd(g.loc[config.BASELINE[0]:config.BASELINE[1]].mean(), 0),
        "periods": [{"from": a, "to": min(b or last_year, last_year), "gauge": rnd(g.loc[a:b].mean(), 0), "era5": rnd(m.loc[a:b].mean(), 0),
                     "ratio": rnd(m.loc[a:b].sum() / g.loc[a:b].sum())} for a, b in RAIN_PERIODS],
        "viru_viru": [{"from": a, "to": min(b or last_year, last_year), "n_days": len(d), "gauge": rnd(d["sta"].mean() * 365, 0), "era5": rnd(d["era"].mean() * 365, 0),
                       "ratio": rnd(d["era"].sum() / d["sta"].sum())} for a, b in VIRU_PERIODS for d in [both.loc[str(a):str(b or last_year)]]],
    }


def main():
    era = pd.read_csv(config.DAILY_CSV, parse_dates=["date"]).set_index("date")
    last_full_year = era.index.max().year - (era.index.max().dayofyear < 365)
    era = era.loc[:str(last_full_year)]
    hourly = airports.load(last=last_full_year)

    result = {"source": "NOAA GHCNh", "stations": {}}
    daily = {}
    for station, variables in VARIABLES.items():
        info = airports.STATIONS[station]
        daily[station] = d = airports.daily(hourly, station, end=era.index[-1])
        rows = hourly[(hourly["station"] == station) & hourly["t"].notna()]
        out = {"name": info["name"], "icao": station, "distance_km": rnd(distance_km(info["latitude"], info["longitude"]), 1),
               "readings": len(rows), "first": f"{rows['time'].min():%Y-%m-%d}", "variables": {}}
        for var in variables:
            v = out["variables"][var] = compare(era[var], d[var])
            t = v["trend"]
            print(f"{info['name']:13}{var:7} {t['year'][0]}-{t['year'][-1]} ({len(t['year'])} years, {v['n_days']} days)  bias {v['bias']:+.2f}  r {v['r']:.3f}  "
                  f"trend ERA5 {t['era5_trend']['per_decade']:+.2f}, station {t['station_trend']['per_decade']:+.2f} °C/decade  "
                  f"break {v['break']['year']} (p = {v['break']['p']}, {v['break']['jump']:+.2f} °C)")
        result["stations"][KEYS[station]] = out

    # the two thermometers against each other, with no reanalysis involved
    y = yearly_pair(daily["SLVR"]["t_max"], daily["SLET"]["t_max"])
    result["between_airports"] = {"t_max": {"year": [int(v) for v in y.index], "break": find_break(y["b"] - y["a"]),
                                            "viru_viru_trend": trend(y["a"]), "el_trompillo_trend": trend(y["b"])}}
    print(f"El Trompillo minus Viru Viru, maximum: {result['between_airports']['t_max']['break']}")

    result["rain"] = r = compare_rain(era["p_sum"], daily["SLVR"]["rain"], last_full_year)
    print(f"Rain, official gauge {r['from']}-{r['to']}: r {r['r_monthly']}, ERA5/gauge {r['ratio']}, trend gauge {r['gauge_trend']['per_decade']:+.0f} "
          f"(p = {r['gauge_trend']['p']}), ERA5 {r['era5_trend']['per_decade']:+.0f} mm/decade (p = {r['era5_trend']['p']})")
    for name in ("periods", "viru_viru"):
        print(f"  {name}: " + "; ".join(f"{p['from']}-{p['to']}: {p['gauge']:.0f} mm measured, {p['era5']:.0f} in ERA5" for p in r[name]))

    result["generated"] = f"{datetime.now():%Y-%m-%d}"
    OUT.write_text(json.dumps(result, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"[OK] {OUT.relative_to(config.ROOT)}")


if __name__ == "__main__":
    main()
