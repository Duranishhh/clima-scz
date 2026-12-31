"""
Every number, table and figure input of the article, from the data on disk.

    python -m paper.fetch      # once: CPC, GPCC, NASA POWER, ONI and maps into paper/cache
    python -m paper.analysis   # -> paper/results/results.json and series for the figures

Sources
-------
ERA5 / ERA5-Land   data/daily.csv (the portal's dataset, hourly values aggregated to local days)
Airports           data/airports, hourly reports of Viru Viru (SLVR) and El Trompillo (SLET) from NOAA's
                   GHCNh, turned into daily values by pipeline.airports.daily in the same way as ERA5's
INE                data/ine_santa_cruz.csv, official monthly rain and mean temperature (El Trompillo), 1990 onward
GPCC               Full Data Monthly v2020, gauges only, 0.5°, 1979-2019; same cell as CPC
CPC                NOAA CPC Unified gauge-based daily precipitation and CPC daily Tmax/Tmin, 0.5°,
                   cell centred at 17.75° S, 63.25° W, and how many gauges it had there
MERRA-2            through NASA POWER (daily T2M, T2M_MAX, T2M_MIN, PRECTOTCORR), 1981 onward
Official maximum   Viru Viru's maximum thermometer, from the same reports (group 1sTTT), 2000 onward
GHCN-Daily         only to show why its maximum of Viru Viru is not used
ONI                NOAA CPC Oceanic Niño Index

Conventions
-----------
* Calendar years 1979-2025 (complete years only); reference period 1991-2020 (WMO-No. 1203).
* Trends: Theil-Sen slope with its 95 % interval; significance from the Mann-Kendall test and
  from its Hamed & Rao (1998) version, which corrects the variance for autocorrelation.
  A trend is reported as significant only when the corrected test gives p < 0.05.
* Percentile indices follow ETCCDI (Zhang et al. 2011): 5-day window around each date and the
  bootstrap of Zhang et al. (2005) inside the base period, so the base years are not biased.
* Wet day: >= 1 mm. Seasons: DJF (December of the previous year), MAM, JJA, SON.
"""

import json
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
import pandas as pd
from scipy import stats

from analysis.compute import smoke as portal_smoke
from pipeline import airports, ine

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / "paper" / "cache"
OUT = ROOT / "paper" / "results"
Y0, Y1 = 1979, 2025
BASE = (1991, 2020)
YEARS = list(range(Y0, Y1 + 1))
SEASONS = {"DJF": [12, 1, 2], "MAM": [3, 4, 5], "JJA": [6, 7, 8], "SON": [9, 10, 11]}
SURAZO = {"t_drop": 4.0, "p_rise": 2.0, "dir_from": 112.5, "dir_to": 247.5}  # same rule as the portal
STATIONS = {"Viru Viru": ("SLVR", 1985), "El Trompillo": ("SLET", 1979)}      # code and first whole year
VALIDATED = {"Viru Viru": ["t_max", "t_min", "t_mean", "rh_mean", "vpd_mean"], "El Trompillo": ["t_max"]}  # El Trompillo closes at night
RAIN_PERIODS = [(1979, 1989), (1990, 1998), (1999, 2008), (2009, 2018), (2019, 2025)]


# ================================================================== loading
def load_era5():
    d = pd.read_csv(ROOT / "data" / "daily.csv", parse_dates=["date"], index_col="date")
    return d.loc[f"{Y0}-01-01":f"{Y1}-12-31"]


def load_airports():
    """The hourly readings, and one table of daily values per airport from its first whole year."""
    hourly = airports.load(last=Y1 + 1)   # the rain of 31 December is read the next morning
    tables = {name: airports.daily(hourly, code).loc[f"{first}-01-01":f"{Y1}-12-31"] for name, (code, first) in STATIONS.items()}
    return hourly[hourly["time"].dt.year <= Y1], tables


def load_official():
    """INE's monthly rain and mean temperature of whole years."""
    return ine.load().loc[:f"{Y1}-12"]


def load_gpcc():
    v = json.load(open(CACHE / "gpcc.json"))
    return pd.Series(v, index=pd.period_range("1979-01", periods=len(v), freq="M"))


def load_gauges():
    s = pd.Series(json.load(open(CACHE / "cpc_gauges.json")), dtype=float)
    s.index = pd.to_datetime(s.index)
    return s.clip(lower=0)


def load_official_tmax():
    return pd.read_csv(CACHE / "official_tmax.csv", parse_dates=["date"], index_col="date")["t_max"]


def load_ghcnd_tmax():
    """Viru Viru's daily maximum in GHCN-Daily, exactly as published."""
    d = pd.read_csv(CACHE / "ghcnd_BLM00085244.csv.gz", header=None, usecols=[1, 2, 3], names=["date", "var", "v"])
    d = d[d["var"] == "TMAX"]
    return pd.Series(d["v"].to_numpy() / 10, index=pd.to_datetime(d["date"], format="%Y%m%d"))


def load_cpc():
    j = json.load(open(CACHE / "cpc.json"))
    out = {}
    for var, years in j.items():
        parts = [pd.Series(v, index=pd.date_range(f"{y}-01-01", periods=len(v), freq="D")) for y, v in years.items()]
        s = pd.concat(parts).sort_index()
        out[var] = s.where(s > -90)
    return pd.DataFrame(out)


def load_power():
    p = json.load(open(CACHE / "power_daily.json"))["properties"]["parameter"]
    df = pd.DataFrame({k: pd.Series(v) for k, v in p.items()})
    df.index = pd.to_datetime(df.index, format="%Y%m%d")
    return df.where(df > -900).rename(columns={"T2M": "t_mean", "T2M_MAX": "t_max", "T2M_MIN": "t_min", "PRECTOTCORR": "p_sum"})


def load_oni():
    rows = [ln.split() for ln in (CACHE / "oni.txt").read_text().splitlines()[1:] if ln.strip()]
    return pd.DataFrame(rows, columns=["season", "year", "total", "anom"]).astype({"year": int, "total": float, "anom": float})


# ================================================================== statistics
def mk_tests(x):
    """Mann-Kendall p-value and its Hamed & Rao (1998) autocorrelation-corrected version."""
    x = np.asarray(x, float)
    n = len(x)
    s = np.sign(x[None, :] - x[:, None])[np.triu_indices(n, 1)].sum()
    _, t = np.unique(x, return_counts=True)
    var = (n * (n - 1) * (2 * n + 5) - np.sum(t * (t - 1) * (2 * t + 5))) / 18
    slope = stats.theilslopes(x, np.arange(n))[0]
    ranks = stats.rankdata(x - slope * np.arange(n))
    r = ranks - ranks.mean()
    acf = np.array([np.sum(r[:n - k] * r[k:]) for k in range(n)]) / np.sum(r * r)
    lim = stats.norm.ppf(0.975) / np.sqrt(n)
    k = np.arange(1, n - 2)
    sig = np.abs(acf[1:n - 2]) > lim
    corr = 1 + 2 / (n * (n - 1) * (n - 2)) * np.sum(((n - k) * (n - k - 1) * (n - k - 2) * acf[1:n - 2])[sig])
    p = lambda v: float(2 * (1 - stats.norm.cdf(abs((s - np.sign(s)) / np.sqrt(v))))) if s != 0 else 1.0
    # Only inflate the variance: a factor below 1 (negative autocorrelation at long, noisy lags)
    # would make the test more confident than the plain one, which is not conservative.
    return p(var), p(var * max(corr, 1.0)), float(corr)


def trend(series, per=10):
    """Theil-Sen slope per decade (or per `per` units of the index), 95 % interval, MK and Hamed-Rao p."""
    s = pd.Series(series).dropna()
    if len(s) < 10:
        return None
    x, y = s.index.to_numpy(float), s.to_numpy(float)
    slope, inter, lo, hi = stats.theilslopes(y, x)
    p, p_hr, corr = mk_tests(y)
    return {"slope": round(slope * per, 4), "lo": round(lo * per, 4), "hi": round(hi * per, 4), "p": round(p, 4),
            "p_hr": round(p_hr, 4), "sig": bool(p_hr < 0.05), "n": int(len(s)), "from": int(x[0]), "to": int(x[-1]),
            "change": round(slope * (x[-1] - x[0]), 3), "intercept": float(inter), "acf_factor": round(corr, 3)}


def pettitt(series):
    s = pd.Series(series).dropna()
    x = s.to_numpy(float)
    n = len(x)
    sgn = np.sign(x[None, :] - x[:, None])
    u = np.array([sgn[:t + 1, t + 1:].sum() for t in range(n - 1)])
    k = int(np.argmax(np.abs(u)))
    kk = abs(u[k])
    p = min(1.0, 2 * np.exp(-6 * kk ** 2 / (n ** 3 + n ** 2)))
    return {"year": int(s.index[k + 1]), "p": round(float(p), 4), "before": round(float(x[:k + 1].mean()), 3),
            "after": round(float(x[k + 1:].mean()), 3)}


def annual(s, how="mean", min_days=330):
    g = s.groupby(s.index.year)
    out = g.sum(min_count=1) if how == "sum" else g.max() if how == "max" else g.min() if how == "min" else g.mean()
    return out.where(g.count() >= min_days).reindex(YEARS)


def seasonal(s, months, how="mean"):
    sub = s[s.index.month.isin(months)]
    yr = sub.index.year + ((12 in months) & (sub.index.month == 12)).astype(int)
    g = sub.groupby(yr)
    out = g.sum(min_count=1) if how == "sum" else g.mean()
    need = 85 if len(months) == 3 else 25 * len(months)
    out = out.where(g.count() >= need)
    return out.reindex([y for y in YEARS if not (12 in months and y == Y0)])


def doy365(index):
    d = index.day_of_year.to_numpy()
    leap = index.is_leap_year
    return np.where(leap & (d >= 60), d - 1, d)   # 29 Feb shares the threshold of 28 Feb


def thresholds(mat, q, half=2):
    """Per-day percentile from a years x 365 matrix, pooling +-half days."""
    win = np.concatenate([np.roll(mat, -k, axis=1) for k in range(-half, half + 1)], axis=0)
    return np.nanpercentile(win, q, axis=0)


def percentile_index(s, q, above, base=BASE):
    """ETCCDI TX90p-style index: % of days beyond the calendar-day percentile, bootstrapped in the base period."""
    s = s.loc[f"{Y0}-01-01":f"{Y1}-12-31"]
    doy = doy365(s.index)
    by_year = {y: (s[s.index.year == y].to_numpy(), doy[s.index.year == y]) for y in YEARS}
    byears = list(range(base[0], base[1] + 1))
    mat = np.full((len(byears), 365), np.nan)
    for i, y in enumerate(byears):
        v, dd = by_year[y]
        for val, k in zip(v, dd):
            if np.isnan(mat[i, k - 1]):
                mat[i, k - 1] = val
    full = thresholds(mat, q)

    def rate(v, dd, thr):
        ok = ~np.isnan(v)
        if ok.sum() < 300:
            return np.nan
        hit = v[ok] > thr[dd[ok] - 1] if above else v[ok] < thr[dd[ok] - 1]
        return 100 * hit.mean()

    out = {}
    for y in YEARS:
        v, dd = by_year[y]
        if y in byears:
            i = byears.index(y)
            vals = []
            for j in range(len(byears)):
                if j == i:
                    continue
                m2 = mat.copy()
                m2[i] = mat[j]
                vals.append(rate(v, dd, thresholds(m2, q)))
            out[y] = float(np.nanmean(vals))
        else:
            out[y] = rate(v, dd, full)
    return pd.Series(out), full


def spell_days(flag, min_len=6):
    """Days that belong to runs of at least min_len consecutive True values, per year."""
    run_id = (flag != flag.shift()).cumsum()
    length = flag.groupby(run_id).transform("size")
    inside = flag & (length >= min_len)
    return inside.groupby(inside.index.year).sum().reindex(YEARS)


def longest_run(flag):
    run = flag.astype(int).groupby((flag != flag.shift()).cumsum()).cumsum() * flag.astype(int)
    return run.groupby(run.index.year).max().reindex(YEARS)


# ================================================================== analyses
def measured_normals(viru):
    """Viru Viru's monthly normals, to draw next to ERA5's."""
    base = viru.loc[f"{BASE[0]}-01-01":f"{BASE[1]}-12-31", ["t_max", "t_mean", "t_min"]]
    return {k: [round(float(v), 2) for v in col] for k, col in base.groupby(base.index.month).mean().items()}


def climate_summary(d):
    base = d.loc[f"{BASE[0]}-01-01":f"{BASE[1]}-12-31"]
    m = base.groupby(base.index.month)
    yearly_p = base["p_sum"].groupby(base.index.year).sum()
    return {
        "monthly": {k: [round(float(v), 2) for v in m[k].mean()] for k in ["t_mean", "t_max", "t_min", "rh_mean", "ws_mean", "sw_sum", "cc_mean", "et0_sum"]},
        "monthly_p": [round(float(v), 1) for v in base["p_sum"].groupby([base.index.year, base.index.month]).sum().groupby(level=1).mean()],
        "annual_p": round(float(yearly_p.mean()), 0), "annual_p_sd": round(float(yearly_p.std()), 0),
        "annual_et0": round(float(base["et0_sum"].groupby(base.index.year).sum().mean()), 0),
        "t_mean": round(float(base["t_mean"].mean()), 2), "t_max": round(float(base["t_max"].mean()), 2), "t_min": round(float(base["t_min"].mean()), 2),
        "wet_share_NDJFM": round(float(base["p_sum"][base.index.month.isin([11, 12, 1, 2, 3])].sum() / base["p_sum"].sum()), 3),
        "wind_from_north": round(float(((base["wd_dom"] >= 292.5) | (base["wd_dom"] < 67.5)).mean()), 3),
        "wind_from_south": round(float(base["wd_dom"].between(112.5, 247.5).mean()), 3),
    }


TREND_VARS = {  # name: (column, how)
    "t_mean": ("t_mean", "mean"), "t_max": ("t_max", "mean"), "t_min": ("t_min", "mean"), "dtr": ("t_range", "mean"),
    "p_sum": ("p_sum", "sum"), "et0": ("et0_sum", "sum"), "wbal": ("wbal", "sum"), "rh": ("rh_mean", "mean"),
    "dewpoint": ("dp_mean", "mean"), "vpd": ("vpd_mean", "mean"), "sw": ("sw_sum", "mean"), "cloud": ("cc_mean", "mean"),
    "wind": ("ws_mean", "mean"), "pmsl": ("pmsl_mean", "mean"), "sm_7_28": ("sm_7_28", "mean"), "sm_28_100": ("sm_28_100", "mean"),
    "blh": ("blh_mean", "mean"),
}


def trends_table(d):
    res, series = {}, {}
    for name, (col, how) in TREND_VARS.items():
        a = annual(d[col], how)
        series[name] = a
        res[name] = {"annual": trend(a)}
        for sname, months in SEASONS.items():
            res[name][sname] = trend(seasonal(d[col], months, how))
    # dry-season soil moisture (Aug-Oct), the moment the soil reaches its low
    dry = d.loc[d.index.month.isin([8, 9, 10]), "sm_28_100"]
    sm = dry.groupby(dry.index.year).mean().reindex(YEARS)
    res["sm_dry_ASO"] = {"annual": trend(sm)}
    series["sm_dry_ASO"] = sm
    # month by month, for the monthly profile figure
    monthly = {}
    for name in ["t_max", "t_min", "t_mean", "p_sum", "et0", "rh", "sw", "cloud"]:
        col, how = TREND_VARS[name]
        g = d[col].groupby([d.index.year, d.index.month])
        m = (g.sum() if how == "sum" else g.mean()).unstack()
        monthly[name] = [trend(m[k]) for k in range(1, 13)]
    return res, series, monthly


def decades(d):
    rows = []
    for a, b in [(1979, 1988), (1989, 1998), (1999, 2008), (2009, 2018), (2016, 2025)]:
        sub = d.loc[f"{a}-01-01":f"{b}-12-31"]
        rows.append({"period": f"{a}-{b}", "t_mean": round(float(sub["t_mean"].mean()), 2), "t_max": round(float(sub["t_max"].mean()), 2),
                     "t_min": round(float(sub["t_min"].mean()), 2), "p": round(float(sub["p_sum"].groupby(sub.index.year).sum().mean()), 0),
                     "et0": round(float(sub["et0_sum"].groupby(sub.index.year).sum().mean()), 0)})
    return rows


def extremes(d):
    tx, tn, p = d["t_max"], d["t_min"], d["p_sum"]
    idx = {}
    with ProcessPoolExecutor(4) as ex:   # the bootstrap is the slow part: one process per index
        jobs = {k: ex.submit(percentile_index, s, q, up) for k, s, q, up in
                [("TX90p", tx, 90, True), ("TX10p", tx, 10, False), ("TN90p", tn, 90, True), ("TN10p", tn, 10, False)]}
        done = {k: j.result() for k, j in jobs.items()}
    idx.update({k: v[0] for k, v in done.items()})
    thr_tx90, thr_tn10 = done["TX90p"][1], done["TN10p"][1]
    doy = doy365(d.index)
    idx["WSDI"] = spell_days(pd.Series(tx.to_numpy() > thr_tx90[doy - 1], index=d.index))
    idx["CSDI"] = spell_days(pd.Series(tn.to_numpy() < thr_tn10[doy - 1], index=d.index))
    idx["TXx"], idx["TXn"] = annual(tx, "max"), annual(tx, "min")
    idx["TNx"], idx["TNn"] = annual(tn, "max"), annual(tn, "min")
    idx["TX35"] = (tx >= 35).groupby(tx.index.year).sum().reindex(YEARS)
    idx["TR22"] = (tn > 22).groupby(tn.index.year).sum().reindex(YEARS)        # nights that never drop below 22 °C
    idx["TN15"] = (tn < 15).groupby(tn.index.year).sum().reindex(YEARS)        # cool nights
    wet = p >= 1
    idx["PRCPTOT"] = p.where(wet).groupby(p.index.year).sum().reindex(YEARS)
    idx["R10mm"] = (p >= 10).groupby(p.index.year).sum().reindex(YEARS)
    idx["R20mm"] = (p >= 20).groupby(p.index.year).sum().reindex(YEARS)
    idx["R50mm"] = (p >= 50).groupby(p.index.year).sum().reindex(YEARS)
    idx["Rx1day"] = annual(p, "max")
    idx["Rx5day"] = annual(p.rolling(5).sum(), "max")
    idx["SDII"] = (p.where(wet).groupby(p.index.year).sum() / wet.groupby(p.index.year).sum()).reindex(YEARS)
    idx["CDD"] = longest_run(p < 1)
    idx["CWD"] = longest_run(p >= 1)
    idx["wet_days"] = wet.groupby(p.index.year).sum().reindex(YEARS)
    base_wet = p[(p.index.year >= BASE[0]) & (p.index.year <= BASE[1]) & wet]
    q95 = base_wet.quantile(0.95)
    idx["R95pTOT"] = p.where(p > q95).groupby(p.index.year).sum().reindex(YEARS)
    res = {k: {"trend": trend(v), "first10": round(float(v.loc[1979:1988].mean()), 2), "last10": round(float(v.loc[2016:2025].mean()), 2),
               "base": round(float(v.loc[BASE[0]:BASE[1]].mean()), 2)} for k, v in idx.items()}
    res["R95_threshold_mm"] = round(float(q95), 1)
    return res, pd.DataFrame(idx)


def rainy_season(p, name):
    """Onset and end by the anomalous accumulation method (Liebmann & Marengo 2001), hydrological years from 1 July."""
    p = p.dropna()
    rbar = p.loc[f"{max(p.index.year.min(), Y0)}-01-01":f"{Y1}-12-31"].mean()
    rows = []
    for y in range(p.index.year.min(), Y1):
        sub = p.loc[f"{y}-07-01":f"{y + 1}-06-30"]
        if len(sub) < 360:
            continue
        a = (sub - rbar).cumsum()
        first = a.loc[:f"{y + 1}-01-31"]
        on = first.idxmin() + pd.Timedelta(days=1)
        end = a.loc[on:].idxmax()
        rows.append({"season": y, "onset": (on - pd.Timestamp(f"{y}-07-01")).days, "end": (end - pd.Timestamp(f"{y}-07-01")).days,
                     "length": (end - on).days, "total": round(float(sub.loc[on:end].sum()), 0),
                     "onset_date": on.strftime("%Y-%m-%d"), "end_date": end.strftime("%Y-%m-%d")})
    df = pd.DataFrame(rows).set_index("season")
    out = {"source": name, "rbar": round(float(rbar), 2)}
    for k in ["onset", "end", "length", "total"]:
        out[k] = {"mean": round(float(df[k].mean()), 1), "sd": round(float(df[k].std()), 1), "trend": trend(df[k])}
    out["median_onset_date"] = (pd.Timestamp("2001-07-01") + pd.Timedelta(days=float(df["onset"].median()))).strftime("%d-%m")
    out["median_end_date"] = (pd.Timestamp("2001-07-01") + pd.Timedelta(days=float(df["end"].median()))).strftime("%d-%m")
    return out, df


def gauge_onset(p, others, coverage=0.93):
    """The same onset from Viru Viru's daily gauge, in the seasons with almost every day reported."""
    mean, out = p.mean(), {}
    for y in range(p.index.year.min(), Y1):
        season = p.loc[f"{y}-07-01":f"{y + 1}-06-30"]
        if len(season) < 360 or season.notna().mean() < coverage:
            continue
        low = (season.fillna(0) - mean).cumsum().loc[:f"{y + 1}-01-31"].idxmin()
        out[y] = (low - pd.Timestamp(f"{y}-07-01")).days + 1
    s = pd.Series(out, name="onset").rename_axis("season")
    return {"n": int(len(s)), "from": int(s.index[0]), "to": int(s.index[-1]), "trend": trend(s), "median": float(s.median()),
            "same_seasons": {k: {"r": round(float(s.corr(v)), 2), "trend": trend(v.reindex(s.index).dropna())} for k, v in others.items()}}, s.to_frame()


def surazo_events(d):
    s = SURAZO
    dt, dp = d["t_mean"].diff(), d["pmsl_mean"].diff()
    south = d["wd_dom"].between(s["dir_from"], s["dir_to"])
    hit = (dt <= -s["t_drop"]) & south & (dp >= s["p_rise"])
    start = hit & ~hit.shift(1, fill_value=False)
    rows = []
    for day in d.index[start]:
        prev = day - pd.Timedelta(days=1)
        win = d.loc[day: day + pd.Timedelta(days=3)]
        rows.append({"date": day, "t_before": d.at[prev, "t_mean"], "t_low": win["t_mean"].min(), "drop": d.at[prev, "t_mean"] - win["t_mean"].min(),
                     "tmin_low": win["t_min"].min(), "p_rise": win["pmsl_mean"].max() - d.at[prev, "pmsl_mean"], "gust": win["wg_max"].max(),
                     "rain": win["p_sum"].sum()})
    return pd.DataFrame(rows).set_index("date")


def surazos(d, ev, sta):
    per_year = ev.groupby(ev.index.year).size().reindex(YEARS, fill_value=0)
    by_month = ev.groupby(ev.index.month).size().reindex(range(1, 13), fill_value=0)
    drop = ev["drop"].groupby(ev.index.year).mean().reindex(YEARS)
    winter = ev[ev.index.month.isin([5, 6, 7, 8, 9])]
    w_year = winter.groupby(winter.index.year).size().reindex(YEARS, fill_value=0)
    # do the thermometers feel them? Viru Viru's daily mean, the day before against the coldest of the next four
    st = []
    for day in ev.index:
        before, after = sta.get(day - pd.Timedelta(days=1), np.nan), sta.loc[day: day + pd.Timedelta(days=3)]
        if not np.isnan(before) and after.notna().sum() >= 3:
            st.append((before - after.min(), ev.at[day, "drop"]))
    st = np.array(st)
    offsets = list(range(-3, 7))
    comp = {}
    for k in ["t_mean", "t_max", "t_min", "pmsl_mean", "dp_mean", "ws_mean", "p_sum", "rh_mean", "cc_mean"]:
        mat = np.array([[d[k].get(day + pd.Timedelta(days=o), np.nan) for o in offsets] for day in ev.index])
        comp[k] = [round(float(v), 2) for v in np.nanmean(mat, axis=0)]
    return {
        "count": int(len(ev)), "per_year_mean": round(float(per_year.mean()), 2), "trend": trend(per_year), "winter_trend": trend(w_year),
        "drop_trend": trend(drop), "by_month": by_month.astype(int).tolist(),
        "winter_share": round(float(ev.index.month.isin([5, 6, 7, 8, 9]).mean()), 3),
        "mean_drop": round(float(ev["drop"].mean()), 2), "mean_tmin_low": round(float(ev["tmin_low"].mean()), 2),
        "mean_p_rise": round(float(ev["p_rise"].mean()), 2), "mean_rain": round(float(ev["rain"].mean()), 1),
        "share_with_rain": round(float((ev["rain"] >= 1).mean()), 3),
        "first10": round(float(per_year.loc[1979:1988].mean()), 2), "last10": round(float(per_year.loc[2016:2025].mean()), 2),
        "strongest": [{"date": i.strftime("%Y-%m-%d"), **{k: round(float(v), 1) for k, v in r.items()}} for i, r in ev.sort_values("drop", ascending=False).head(10).iterrows()],
        "station_check": {"n": int(len(st)), "median_drop": round(float(np.median(st[:, 0])), 1), "median_drop_era5": round(float(np.median(st[:, 1])), 1),
                          "share_drop_ge4": round(float((st[:, 0] >= 4).mean()), 3), "r": round(float(np.corrcoef(st.T)[0, 1]), 2)},
        "composite": {"offset": offsets, **comp},
    }, per_year


def anomalies(s):
    """Departure from the series' own calendar-day climatology (31-day smoothed), so seasonal sampling does not matter."""
    doy = doy365(s.index)
    clim = s.groupby(doy).mean().reindex(range(1, 366))
    clim = pd.Series(np.convolve(np.r_[clim.to_numpy()[-15:], clim.to_numpy(), clim.to_numpy()[:15]], np.ones(31) / 31, "valid"), index=range(1, 366))
    return s - clim.reindex(doy).to_numpy()


def compare_daily(era, sta):
    both = pd.concat([era.rename("era"), sta.rename("sta")], axis=1).dropna()
    both = both.loc[f"{Y0}-01-01":f"{Y1}-12-31"]
    diff = both["era"] - both["sta"]
    ae, ast = anomalies(both["era"]), anomalies(both["sta"])
    return {"n": int(len(both)), "first": both.index.min().strftime("%Y-%m-%d"), "last": both.index.max().strftime("%Y-%m-%d"),
            "bias": round(float(diff.mean()), 3), "mae": round(float(diff.abs().mean()), 3), "rmse": round(float(np.sqrt((diff ** 2).mean())), 3),
            "r": round(float(both.corr().iloc[0, 1]), 3), "r_anom": round(float(ae.corr(ast)), 3),
            "sd_ratio": round(float(both["era"].std() / both["sta"].std()), 3),
            "p99_era": round(float(both["era"].quantile(0.99)), 1), "p99_sta": round(float(both["sta"].quantile(0.99)), 1),
            "bias_by_month": [round(float(x), 2) for x in diff.groupby(both.index.month).mean().reindex(range(1, 13))]}, both


def paired_annual_anomaly(era, sta, min_days):
    """Annual mean anomaly of each source over the days both have, in years with enough days."""
    both = pd.concat([era.rename("era"), sta.rename("sta")], axis=1).dropna().loc[f"{Y0}-01-01":f"{Y1}-12-31"]
    a = pd.DataFrame({"era": anomalies(both["era"]), "sta": anomalies(both["sta"])})
    g = a.groupby(a.index.year)
    out = g.mean().where(g.size() >= min_days, axis=0).dropna()
    out["n"] = g.size().reindex(out.index)
    return out


def pair_trends(a):
    """Trends of a pair of annual series, and whether one of them moves against the other (relative homogeneity)."""
    diff = a["sta"] - a["era"]
    brk = pettitt(diff)
    out = {"years": int(len(a)), "first": int(a.index.min()), "last": int(a.index.max()), "era": trend(a["era"]), "sta": trend(a["sta"]),
           "diff": trend(diff), "r_annual": round(float(a["era"].corr(a["sta"])), 3), "break": brk}
    if brk["p"] < 0.05:
        out["segments"] = [{"from": int(p.index[0]), "to": int(p.index[-1]), "era": trend(p["era"]), "sta": trend(p["sta"])}
                           for p in (a[a.index < brk["year"]], a[a.index >= brk["year"]]) if len(p) >= 10]
    return out


def validation(d, sta, variables, min_days=200):
    """ERA5 against one airport, over the same days and with the daily values built in the same way."""
    res, pairs, ann = {}, {}, {}
    for var in variables:
        res[var], pairs[var] = compare_daily(d[var], sta[var])
        ann[var] = paired_annual_anomaly(d[var], sta[var], min_days)
        res[var]["trend"] = pair_trends(ann[var])
        res[var]["coverage"] = round(float(sta[var].notna().mean()), 3)
    return res, pairs, ann


def official_mean(d, viru, official):
    """The official monthly mean temperature of El Trompillo (INE) against ERA5 and against Viru Viru."""
    t = official["t_mean"]
    month = lambda s: s.groupby(s.index.to_period("M")).mean().where(s.groupby(s.index.to_period("M")).count() >= 25).reindex(t.index)
    M = pd.DataFrame({"sta": t, "era": month(d["t_mean"]), "viru": month(viru["t_mean"])})
    anom = M - M.groupby(M.index.month).transform("mean")
    Y = M.groupby(M.index.year).mean().where(M.groupby(M.index.year).count() == 12)
    out = {"n_months": int(len(t)), "bias": round(float((M["era"] - M["sta"]).mean()), 2), "r_anom": round(float(anom["sta"].corr(anom["era"])), 3),
           "trend": pair_trends(Y[["era", "sta"]].dropna()), "break_vs_viru": pettitt((Y["sta"] - Y["viru"]).dropna()),
           "viru_vs_era5": pettitt((Y["viru"] - Y["era"]).dropna())}
    return out, Y


def between_airports(tables, min_days=200):
    """El Trompillo against Viru Viru, with no reanalysis involved, with and without the two years that stand apart."""
    a = paired_annual_anomaly(tables["Viru Viru"]["t_max"], tables["El Trompillo"]["t_max"], min_days)   # "era" column = Viru Viru
    return {**pair_trends(a), "without_1997_98": pettitt((a["sta"] - a["era"]).drop([1997, 1998], errors="ignore"))}, a


def official_maximum(d, viru, official):
    """How far the maximum thermometer reads above the highest hourly report, and what that means for ERA5's bias."""
    q = pd.concat([official.rename("official"), viru["t_max"].rename("hourly"), d["t_max"].rename("era")], axis=1).dropna()
    ghcnd = load_ghcnd_tmax()
    g = pd.concat([ghcnd.rename("ghcnd"), viru["t_max"].rename("hourly"), official.rename("today"), official.shift(1, freq="D").rename("yesterday")], axis=1).dropna()
    same = lambda a, b: (a - b).abs() <= 0.15
    far = g[g["ghcnd"] - g["hourly"] > 3]
    return {"n": int(len(q)), "first": int(q.index.year.min()), "last": int(q.index.year.max()),
            "median_above_hourly": round(float((q["official"] - q["hourly"]).median()), 2), "mean_above_hourly": round(float((q["official"] - q["hourly"]).mean()), 2),
            "bias_era5_official": round(float((q["era"] - q["official"]).mean()), 2), "bias_era5_hourly": round(float((q["era"] - q["hourly"]).mean()), 2),
            "ghcnd": {"n": int(len(g)), "is_max_of_two_days": round(float(same(g["ghcnd"], g[["today", "yesterday"]].max(axis=1)).mean()), 3),
                      "over_3_degrees": round(float(len(far) / len(g)), 3), "over_3_is_yesterday": round(float(same(far["ghcnd"], far["yesterday"]).mean()), 3)}}


def thermometer(d, viru, trompillo):
    """Fixed limits need a real thermometer: hot days and warm nights measured, against ERA5 in the same years."""
    def count(s, limit, above=np.greater_equal, coverage=0.9):
        n = pd.Series(above(s.to_numpy(), limit), index=s.index).groupby(s.index.year).sum()
        return n.where(s.notna().groupby(s.index.year).mean() >= coverage).dropna()
    out = {}
    for key, var, limit, above in [("days35", "t_max", 35, np.greater_equal), ("days37", "t_max", 37, np.greater_equal), ("nights22", "t_min", 22, np.greater)]:
        sta = count(viru[var], limit, above)
        era = count(d[var], limit, above).reindex(sta.index)
        first = sta.index[:10]
        out[key] = {"years": [int(y) for y in sta.index], "measured": [int(v) for v in sta], "era5": [int(v) for v in era],
                    "first": {"from": int(first[0]), "to": int(first[-1]), "measured": round(float(sta.loc[first].mean()), 1), "era5": round(float(era.loc[first].mean()), 1)},
                    "last": {"from": 2016, "to": Y1, "measured": round(float(sta.loc[2016:].mean()), 1), "era5": round(float(era.loc[2016:].mean()), 1)},
                    "trend": trend(sta), "era5_trend": trend(era), "max": {"year": int(sta.idxmax()), "n": int(sta.max())}}
    et = count(trompillo["t_max"], 35)
    et = et.loc[(et.index.to_series().diff().fillna(1) == 1)[::-1].cumprod()[::-1].astype(bool)]   # the last unbroken run of years
    out["days35"]["trompillo"] = {"from": int(et.index[0]), "first": round(float(et.iloc[:10].mean()), 1), "last": round(float(et.loc[2016:].mean()), 1), "trend": trend(et)}
    return out


def rain_sources(d, cpc, pw, gpcc, official, gauges, tables):
    """Does it rain less? Every source against the city's official gauge."""
    month = lambda s: s.groupby(s.index.to_period("M")).sum(min_count=25)
    M = pd.DataFrame({"INE": official["rain"], "GPCC": gpcc, "ERA5": month(d["p_sum"]), "CPC": month(cpc["precip"]), "MERRA-2": month(pw["p_sum"])})
    M = M.loc[f"{Y0}-01":f"{Y1}-12"]
    A = M.groupby(M.index.year).sum(min_count=12)
    anom = M - M.groupby(M.index.month).transform("mean")
    years = lambda s, a, b: s.loc[a:b].dropna()
    out = {"sources": {}}
    for name in M:
        s = A[name].dropna()
        out["sources"][name] = {
            "from": int(s.index[0]), "to": int(s.index[-1]), "trend": trend(s), "trend_since_1990": trend(s.loc[1990:]),
            "periods": [round(float(years(s, a, b).mean()), 0) if len(years(s, a, b)) >= 5 else None for a, b in RAIN_PERIODS],
            "r_monthly_ine": round(float(anom[name].corr(anom["INE"])), 2), "r_annual_ine": round(float(A[name].corr(A["INE"])), 2),
            "break_vs_ine": pettitt((A[name] - A["INE"]).dropna()) if name != "INE" else None}
    out["periods"] = [list(p) for p in RAIN_PERIODS]

    r, y = official["rain"], official.index.year
    base = r[(y >= BASE[0]) & (y <= BASE[1])]
    total = A["INE"].dropna()
    season = lambda s, months: s[s.index.month.isin(months)]
    def seasonal_trend(s, months):
        x = season(s, months)
        yr = x.index.year + ((12 in months) & (x.index.month == 12)).astype(int)
        g = x.groupby(yr)
        return trend(g.sum().where(g.size() == len(months)))
    era = M["ERA5"].reindex(r.index)
    out["ine"] = {"normal": round(float(base.groupby(base.index.year).sum().mean()), 0), "monthly_normal": [round(float(v), 1) for v in base.groupby(base.index.month).mean()],
                  "share_NDJFM": round(float(season(base, [11, 12, 1, 2, 3]).sum() / base.sum()), 3), "wettest": {"year": int(total.idxmax()), "mm": round(float(total.max()), 0)},
                  "driest": {"year": int(total.idxmin()), "mm": round(float(total.min()), 0)}, "sd": round(float(total.std()), 0), "r_monthly_raw_era5": round(float(r.corr(era)), 2),
                  "ratio_era5": round(float(era.sum() / r.sum()), 2),
                  "seasons": {k: {"INE": seasonal_trend(r, m), "ERA5": seasonal_trend(era, m)} for k, m in {**SEASONS, "Sep": [9]}.items()}}

    # the second gauge: Viru Viru's daily rain, over the days that reached the archive
    both = pd.concat([d["p_sum"].rename("era"), tables["Viru Viru"]["rain"].rename("sta")], axis=1).dropna()
    out["viru_viru"] = [{"from": a, "to": b, "n_days": int(len(q)), "gauge": round(float(q["sta"].mean() * 365), 0), "era5": round(float(q["era"].mean() * 365), 0),
                         "ratio": round(float(q["era"].sum() / q["sta"].sum()), 2)} for a, b in [(1988, 1998), (2000, 2008), (2019, 2025)] for q in [both.loc[str(a):str(b)]]]
    rain = tables["El Trompillo"]["rain"]
    g = rain.groupby(rain.index.to_period("M"))
    j = pd.concat([g.sum()[g.apply(lambda x: x.notna().mean()) >= 0.95].rename("airport"), r.rename("ine")], axis=1).dropna()
    out["airport_vs_ine"] = {"n_months": int(len(j)), "r": round(float(j.corr().iloc[0, 1]), 2), "ratio": round(float(j["airport"].sum() / j["ine"].sum()), 2)}

    # were the 1980s that wet? the airport's own daily figures, in the years of that decade with almost every day
    days = rain.notna().groupby(rain.index.year).mean()
    out["trompillo_1980s"] = [{"year": int(y), "share": round(float(days[y]), 2), "airport": round(float(rain.loc[str(y)].sum()), 0), "GPCC": round(float(A.at[y, "GPCC"]), 0)}
                              for y in range(1979, 1990) if days[y] >= 0.9]

    # Colque et al. (2023) compare 1981-1990 with 2011-2022 in NASA POWER (MERRA-2); GPCC ends in 2019
    span = lambda name, a, b: round(float(A[name].loc[a:b].mean()), 0)
    out["since_1980s"] = {"MERRA-2": [span("MERRA-2", 1981, 1990), span("MERRA-2", 2011, 2022)], "GPCC": [span("GPCC", 1981, 1990), span("GPCC", 2011, 2019)],
                          "INE_2011_2022": span("INE", 2011, 2022)}

    n = gauges.groupby(gauges.index.year).mean()
    out["cpc_gauges"] = {"by_year": {int(k): round(float(v), 1) for k, v in n.items()},
                         "means": {f"{a}-{b}": round(float(n.loc[a:b].mean()), 1) for a, b in [(1979, 1987), (1988, 1999), (2000, 2003), (2004, 2012), (2013, 2018), (2019, 2025)]}}
    A.to_csv(OUT / "rain_annual.csv", index_label="year")
    return out


def multi_dataset(d, cpc, pw, official):
    """Annual series and trends over 1981-2025 for every source."""
    yrs = range(1981, Y1 + 1)
    def ann(s, how):
        g = s.loc["1981-01-01":f"{Y1}-12-31"].groupby(s.loc["1981-01-01":f"{Y1}-12-31"].index.year)
        out = g.sum(min_count=1) if how == "sum" else g.mean()
        return out.where(g.count() >= 330).reindex(yrs)
    series = {
        "t_max": {"ERA5": ann(d["t_max"], "mean"), "MERRA-2": ann(pw["t_max"], "mean"), "CPC": ann(cpc["tmax"], "mean")},
        "t_min": {"ERA5": ann(d["t_min"], "mean"), "MERRA-2": ann(pw["t_min"], "mean"), "CPC": ann(cpc["tmin"], "mean")},
        "t_mean": {"ERA5": ann(d["t_mean"], "mean"), "MERRA-2": ann(pw["t_mean"], "mean"), "CPC": ann((cpc["tmax"] + cpc["tmin"]) / 2, "mean")},
        "p_sum": {"ERA5": ann(d["p_sum"], "sum"), "MERRA-2": ann(pw["p_sum"], "sum"), "CPC": ann(cpc["precip"], "sum")},
    }
    out = {}
    for var, srcs in series.items():
        out[var] = {}
        for src, s in srcs.items():
            base = s.loc[BASE[0]:BASE[1]].mean()
            out[var][src] = {"trend": trend(s), "mean_base": round(float(base), 2) if not np.isnan(base) else None,
                             "r_vs_era5": round(float(s.corr(srcs["ERA5"])), 3), "valid_years": int(s.notna().sum())}
    # monthly anomaly correlations of precipitation (common months)
    m = pd.DataFrame({k: v.loc["1981-01-01":f"{Y1}-12-31"].resample("MS").sum(min_count=25) for k, v in
                      {"ERA5": d["p_sum"], "MERRA-2": pw["p_sum"], "CPC": cpc["precip"]}.items()})
    ma = m - m.groupby(m.index.month).transform("mean")
    out["p_monthly_anom_corr"] = {f"{a}~{b}": round(float(ma[a].corr(ma[b])), 3) for a, b in [("ERA5", "CPC"), ("ERA5", "MERRA-2"), ("CPC", "MERRA-2")]}
    m["INE"] = official["rain"].to_timestamp()
    m = m.loc[f"{BASE[0]}":f"{BASE[1]}"]
    out["p_monthly_clim"] = {k: [round(float(x), 1) for x in m[k].groupby(m.index.month).mean()] for k in m}
    return out, series


def enso(d, cpc, oni):
    o = oni.set_index(["season", "year"])["anom"]
    res = {}
    for season, months, label in [("DJF", [12, 1, 2], "DJF"), ("JJA", [6, 7, 8], "JJA"), ("SON", [9, 10, 11], "SON")]:
        idx = pd.Series({y: o.get((label, y), np.nan) for y in YEARS})
        for name, s, how in [("p_era5", d["p_sum"], "sum"), ("p_cpc", cpc["precip"], "sum"), ("t_mean", d["t_mean"], "mean"),
                             ("t_max", d["t_max"], "mean"), ("t_min", d["t_min"], "mean")]:
            v = seasonal(s.loc[:f"{Y1}-12-31"], months, how)
            ok = v.notna() & idx.reindex(v.index).notna()
            x, y = idx.reindex(v.index)[ok], v[ok]
            yd = y - np.polyval(np.polyfit(y.index, y, 1), y.index)          # detrended
            r, p = stats.pearsonr(x, yd)
            nino, nina = yd[x >= 0.5].mean(), yd[x <= -0.5].mean()
            res[f"{season}_{name}"] = {"r": round(float(r), 3), "p": round(float(p), 4), "n": int(ok.sum()),
                                       "nino_anom": round(float(nino), 2), "nina_anom": round(float(nina), 2)}
    return res


def load_aod():
    p = json.load(open(CACHE / "power_aod.json"))["properties"]["parameter"]
    df = pd.DataFrame({k: pd.Series(v) for k, v in p.items()})
    df.index = pd.to_datetime(df.index, format="%Y%m%d")
    return df.where(df > -900)


def smoke_record(hourly, viru, aod):
    """The observers' notes, 1985-2025: the portal's own summary, plus the tests the article needs."""
    out = portal_smoke(hourly, viru)
    hours = pd.Series(out["annual"]["hours"], index=out["annual"]["year"])
    out["trend"] = trend(hours)
    season = viru["smoke"][viru.index.month.isin([8, 9, 10])]
    aso, clean_air = season.groupby(season.index.year).sum(), aod["AOD_55"][aod.index.month.isin([8, 9, 10])]
    aod_aso = clean_air.groupby(clean_air.index.year).mean().dropna()
    out["aod_ASO"] = {int(k): round(float(v), 3) for k, v in aod_aso.items()}
    out["hours_ASO"] = {int(k): int(v) for k, v in aso.items()}
    x = aso.reindex(aod_aso.index)
    out["r_aod"], out["r_aod_rank"] = round(float(x.corr(aod_aso)), 2), round(float(x.corr(aod_aso, method="spearman")), 2)
    # who noted smoke with more than 5 km of visibility: the hours with only a METAR changed in 1993, the SYNOP ones did not
    h = hourly[(hourly["station"] == "SLVR") & hourly["wx"].str.contains("S") & hourly["vis"].notna()]
    y, synop = h["time"].dt.year, (h["time"].dt.hour + 4) % 3 == 0
    far = h["vis"] > airports.DENSE_SMOKE
    out["noted_beyond_5km"] = {f"{a}-{b}": {"metar": round(float(far[y.between(a, b) & ~synop].mean()), 3), "synop": round(float(far[y.between(a, b) & synop].mean()), 3)}
                               for a, b in [(1985, 1992), (1993, 1998), (1999, 2025)]}
    return out


def smoke_effect(d, tables, hourly, aod, draws=2000):
    """
    How much cooler than ERA5 believes are the afternoons with smoke?

    Two independent signs of smoke: the aerosol of the whole column (MERRA-2) and
    the dense smoke the observers noted from 9 a.m. to 5 p.m. A cold front with
    clouds also cools the city and sweeps the smoke around, so the cleanest
    contrast is between days when both signs agree and days with neither.
    """
    out, rng = {}, np.random.default_rng(42)
    a = aod["AOD_55"]
    bins, labels = [0, 0.3, 0.6, 1.0, 9], ["<0.3", "0.3-0.6", "0.6-1.0", ">1.0"]
    for name, (code, _) in STATIONS.items():
        h = hourly[(hourly["station"] == code) & hourly["time"].dt.hour.between(9, 17)]
        day = h["time"].dt.normalize()
        seen = (h["wx"].str.contains("S") & (h["vis"] <= airports.DENSE_SMOKE)).groupby(day).sum().where(h.groupby(day).size() >= 7)
        diff = anomalies(tables[name]["t_max"].loc["2001":]) - anomalies(d["t_max"].loc["2001":])
        q = pd.DataFrame({"diff": diff, "aod": a, "seen": seen, "south": d["wd_dom"].between(112.5, 247.5).astype(float)}).loc["2001":str(Y1)]
        q = q[q.index.month.isin([8, 9, 10, 11])].dropna()
        x, years = q.to_numpy(float), q.index.year.to_numpy()
        thick, thin, smoky, clear = x[:, 1] > 1, x[:, 1] <= 0.3, x[:, 2] >= 5, x[:, 2] == 0
        rows = {y: np.flatnonzero(years == y) for y in np.unique(years)}
        def contrast(hi, lo):
            """Mean difference with its interval, resampling whole years: the days of one season are not independent."""
            f = lambda i: x[i[hi[i]], 0].mean() - x[i[lo[i]], 0].mean()
            boot = [f(np.concatenate([rows[y] for y in rng.choice(list(rows), len(rows))])) for _ in range(draws)]
            return {"diff": round(float(f(np.arange(len(x)))), 2), "ci": [round(float(v), 2) for v in np.nanpercentile(boot, [2.5, 97.5])], "n": int(hi.sum()), "n_ref": int(lo.sum()),
                    "years": int(len(np.unique(years[hi])))}
        slope = lambda i: np.polyfit(x[i[smoky[i]], 1], x[i[smoky[i]], 0], 1)[0]
        boot = [slope(np.concatenate([rows[y] for y in rng.choice(list(rows), len(rows))])) for _ in range(draws)]
        cls = pd.cut(q["aod"], bins, labels=labels)
        table = lambda sub: {str(k): {"n": int(v.size), "mean": round(float(v.mean()), 2) if v.size else None} for k, v in sub["diff"].groupby(cls.reindex(sub.index), observed=False)}
        out[name] = {"n": int(len(q)), "aod_only": contrast(thick, thin), "both": contrast(thick & smoky, thin & clear), "seen_only": contrast(smoky, clear),
                     "slope_when_seen": {"slope": round(float(slope(np.arange(len(x)))), 2), "ci": [round(float(v), 2) for v in np.percentile(boot, [2.5, 97.5])], "n": int(smoky.sum())},
                     "by_class": {"all": table(q), "seen": table(q[smoky]), "not_seen": table(q[clear])},
                     "thick_days": {"n": int(thick.sum()), "not_seen": int((thick & clear).sum()), "south_when_not_seen": round(float(x[thick & clear, 3].mean()), 2),
                                    "south_when_seen": round(float(x[thick & smoky, 3].mean()), 2)}}
    # ERA5 itself against smoke: the reanalysis' Tmax does not drop on smoky days, and MERRA-2's clear-sky radiation does
    era = pd.DataFrame({"tmax": anomalies(d["t_max"].loc["2001":]), "aod": a}).dropna()
    era = era[era.index.month.isin([8, 9, 10, 11])]
    out["ERA5_tmax_per_aod"] = round(float(stats.linregress(era["aod"], era["tmax"]).slope), 2)
    sw = aod[["CLRSKY_SFC_SW_DWN"]].assign(aod=a).loc["2001":].dropna()
    sw = sw[sw.index.month.isin([8, 9, 10, 11])]
    out["MERRA2_clear_sky_sw_per_aod"] = round(float(stats.linregress(sw["aod"], sw["CLRSKY_SFC_SW_DWN"]).slope), 2)
    return out


def by_month_all_sources(d, cpc, pw, stations):
    """Monthly-mean trends of Tmax/Tmin/rain in every source, to check the seasonal pattern is not ERA5's alone."""
    def mon(s, m, how="mean", need=20):
        sub = s[(s.index.month == m) & (s.index.year >= Y0) & (s.index.year <= Y1)]
        g = sub.groupby(sub.index.year)
        return (g.sum(min_count=28) if how == "sum" else g.mean().where(g.count() >= need))
    src = {"t_max": {"ERA5": d["t_max"], "CPC": cpc["tmax"], "MERRA-2": pw["t_max"], **{k: v["t_max"] for k, v in stations.items()}},
           "t_min": {"ERA5": d["t_min"], "CPC": cpc["tmin"], "MERRA-2": pw["t_min"], "Viru Viru": stations["Viru Viru"]["t_min"]},
           "rh_mean": {"ERA5": d["rh_mean"].loc["1987":], "Viru Viru": stations["Viru Viru"]["rh_mean"]},
           "vpd_mean": {"ERA5": d["vpd_mean"].loc["1987":], "Viru Viru": stations["Viru Viru"]["vpd_mean"]},
           "p_sum": {"ERA5": d["p_sum"], "CPC": cpc["precip"], "MERRA-2": pw["p_sum"]}}
    out, sept = {}, {}
    for var, sources in src.items():
        out[var] = {name: [trend(mon(s, m, "sum" if var == "p_sum" else "mean")) for m in range(1, 13)] for name, s in sources.items()}
    for name, s in src["t_max"].items():
        sept[name] = mon(s, 9)
        sept[name] = sept[name] - sept[name].loc[BASE[0]:BASE[1]].mean()
    dec = {}
    for name, s in src["t_max"].items():
        sub = s[s.index.month == 9]
        dec[name] = {f"{a}-{b}": round(float(sub.loc[str(a):str(b)].mean()), 2) for a, b in [(1985, 1994), (1995, 2004), (2005, 2014), (2015, 2025)]}
    return out, pd.DataFrame(sept), dec


# Dated events reported by Bolivian media and SENAMHI (paper/notes/eventos.md), with the reported value.
# SENAMHI's bulletins give the month of the last three records, not the day: it comes from the airports' reports.
EVENTS = [
    ("2010-07-19", "Ola de frío (mínima)", "t_min", 6.0, "°C", "eju.tv / El Deber, 17-07-2010"),
    ("2013-03-14", "Lluvia de 24 h", "rain", 107.0, "mm", "Al Jazeera, 15-03-2013"),
    ("2014-05-23", "Surazo (mínima)", "t_min", 11.0, "°C", "eju.tv / La Razón, 24-05-2014"),
    ("2015-10-14", "Ráfagas prefrontales", "gust", 93.0, "km/h", "eju.tv / El Día, 15-10-2015"),
    ("2018-01-02", "Tormenta e inundación", "rain", 100.0, "mm", "eju.tv / El Deber, 02-01-2018"),
    ("2020-08-19", "Tormenta fuera de época", "rain", 90.0, "mm", "eju.tv / El Deber, 20-08-2020"),
    ("2021-06-30", "Frente frío (mínima)", "t_min", 5.0, "°C", "El Deber, 30-06-2021"),
    ("2022-06-14", "Día frío (mínima)", "t_min", 7.0, "°C", "El Deber, 14-06-2022"),
    ("2022-11-28", "Ola de calor (máxima)", "t_max", 40.3, "°C", "eju.tv / Unitel, 28-11-2022"),
    ("2023-03-10", "Aguacero", "rain", 94.0, "mm", "El Deber, 10-03-2023"),
    ("2023-10-22", "Récord absoluto, El Trompillo", "t_max", 40.2, "°C", "SENAMHI, Resumen climático oct-2023"),
    ("2023-10-22", "Récord absoluto, Viru Viru", "t_max", 41.4, "°C", "SENAMHI, Resumen climático oct-2023"),
    ("2025-07-01", "Frente frío (mínima)", "t_min", 8.0, "°C", "eju.tv / La Hora Pico, 01-07-2025"),
    ("2025-09-30", "Récord de lluvia de septiembre, Viru Viru", "rain", 134.3, "mm", "SENAMHI, Resumen climático sep-2025"),
    ("2025-10-25", "Récord de lluvia de octubre, Viru Viru", "rain", 168.9, "mm", "SENAMHI, Resumen climático oct-2025"),
]


def events_check(d, tables):
    """Each source on the day and, because a front or a storm can fall on either side of midnight, the most extreme of the day before and after."""
    rows = []
    for day, name, var, value, unit, source in EVENTS:
        t = pd.Timestamp(day)
        pick = (lambda s: s.min()) if var == "t_min" else (lambda s: s.max())
        near = lambda s: s.loc[t - pd.Timedelta(days=1): t + pd.Timedelta(days=1)]
        show = lambda v: None if v is None or np.isnan(v) else round(float(v), 1)
        era = d[{"rain": "p_sum", "gust": "wg_max"}.get(var, var)]
        rows.append({"date": day, "event": name, "var": var, "reported": value, "unit": unit, "source": source, "era5_day": show(era.at[t]), "era5_near": show(pick(near(era))),
                     **{f"{k}_day": show(s[var].at[t]) for k, s in tables.items()}, **{f"{k}_near": show(pick(near(s[var]))) for k, s in tables.items()}})
    return rows


# ================================================================== main
def main():
    OUT.mkdir(parents=True, exist_ok=True)
    d, cpc, pw, oni, aod = load_era5(), load_cpc(), load_power(), load_oni(), load_aod()
    hourly, tables = load_airports()
    official = load_official()
    viru, trompillo = tables["Viru Viru"], tables["El Trompillo"]
    readings = hourly[hourly["t"].notna()].groupby("station").size()
    R = {"period": [Y0, Y1], "base": list(BASE), "n_days": int(len(d)), "n_variables": int(d.shape[1]),
         "airports": {name: {"readings": int(readings[code]), "first": f"{hourly.loc[hourly['station'] == code, 'time'].min():%Y-%m-%d}"} for name, (code, _) in STATIONS.items()}}
    R["climate"] = climate_summary(d)
    R["measured_normals"] = measured_normals(viru)
    R["trends"], tseries, R["monthly_trends"] = trends_table(d)
    R["pettitt"] = {k: pettitt(tseries[k]) for k in ["t_mean", "t_max", "t_min", "p_sum", "et0", "vpd"]}
    R["decades"] = decades(d)
    R["extremes"], idx = extremes(d)

    R["rainy_season"], seasons = {}, {}
    for name, s in [("ERA5", d["p_sum"]), ("CPC", cpc["precip"]), ("MERRA-2", pw["p_sum"])]:
        R["rainy_season"][name], seasons[name] = rainy_season(s, name)
        R["rainy_season"][name]["onset_since_1990"] = trend(seasons[name]["onset"].loc[1990:])
        R["rainy_season"][name]["onset_medians"] = [round(float(seasons[name]["onset"].loc[a:b].median()), 0) for a, b in [(1979, 1989), (1990, 2007), (2008, Y1 - 1)]]
    R["rainy_season"]["Viru Viru"], seasons["Viru Viru"] = gauge_onset(viru["rain"], {k: v["onset"] for k, v in seasons.items()})
    R["rain"] = rain_sources(d, cpc, pw, load_gpcc(), official, load_gauges(), tables)

    ev = surazo_events(d)
    R["surazos"], sur_year = surazos(d, ev, viru["t_mean"])

    R["validation"], pairs, ann = {}, {}, {}
    for name, variables in VALIDATED.items():
        R["validation"][name], pairs[name], ann[name] = validation(d, tables[name], variables)
    R["official_mean"], official_years = official_mean(d, viru, official)
    R["between_airports"], _ = between_airports(tables)
    R["official_maximum"] = official_maximum(d, viru, load_official_tmax())
    R["thermometer"] = thermometer(d, viru, trompillo)

    R["multi_dataset"], mseries = multi_dataset(d, cpc, pw, official)
    R["enso"] = enso(d, cpc, oni)
    R["smoke_record"] = smoke_record(hourly, viru, aod)
    R["smoke_effect"] = smoke_effect(d, tables, hourly, aod)
    R["events"] = events_check(d, tables)
    R["by_month_sources"], sept, R["september_decades"] = by_month_all_sources(d, cpc, pw, tables)
    (OUT / "results.json").write_text(json.dumps(R, ensure_ascii=False, indent=1, default=float), encoding="utf-8")

    # series the figures need
    sept.to_csv(OUT / "september_tmax_anomaly.csv", index_label="year")
    pd.DataFrame(tseries).to_csv(OUT / "annual_era5.csv", index_label="year")
    idx.to_csv(OUT / "extremes_era5.csv", index_label="year")
    for k, v in seasons.items():
        v.to_csv(OUT / f"rainy_season_{k.replace(' ', '_').lower()}.csv")
    sur_year.rename("count").to_csv(OUT / "surazos_per_year.csv", index_label="year")
    ev.to_csv(OUT / "surazo_events.csv")
    for name, a in ann.items():
        for var, df in a.items():
            df.to_csv(OUT / f"paired_{name.replace(' ', '_').lower()}_{var}.csv", index_label="year")
    official_years.to_csv(OUT / "official_mean_annual.csv", index_label="year")
    pd.DataFrame({f"{var}|{src}": s for var, srcs in mseries.items() for src, s in srcs.items()}).to_csv(OUT / "multi_dataset_annual.csv", index_label="year")
    pairs["Viru Viru"]["t_max"].to_csv(OUT / "daily_pairs_viru_viru_t_max.csv", index_label="date")
    print(f"[OK] paper/results: {len(R)} sections")


if __name__ == "__main__":
    main()
