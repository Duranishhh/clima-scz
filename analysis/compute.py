"""
The portal's own analysis: every number quoted on the Análisis page.

Reads data/daily.csv, the airport readings and analysis/validation.json, and
writes web/data/analysis.json. It runs in the daily GitHub Action, so the figures in
the text always match the data on the page.

    python -m analysis.compute

Conventions
-----------
* Only complete calendar years enter annual statistics.
* Trends: Theil-Sen slope (robust to outliers) with a Mann-Kendall test
  (Kendall's tau against time). "Significant" means p < 0.05.
* Hot/cold days are relative to each date's own 1991-2020 distribution
  (ETCCDI-style TX90p, TN90p, TN10p, using a +-7 day window), which makes them
  robust to the reanalysis' bias in absolute temperature.
"""

import json
from datetime import datetime, timezone

import numpy as np
import pandas as pd
from scipy import stats

from pipeline import airports, config

OUT = config.WEB_DATA_DIR / "analysis.json"
VALIDATION = config.ROOT / "analysis" / "validation.json"

SEASONS = {"lluviosa": [11, 12, 1, 2, 3], "seca": [5, 6, 7, 8, 9]}

# Surazo: a cold-air incursion from the south. Calibrated on this record so the
# rule catches sharp, wind-shifting cold fronts and not ordinary cool days.
SURAZO = {"t_drop": 4.0, "p_rise": 2.0, "dir_from": 112.5, "dir_to": 247.5}


# ------------------------------------------------------------------ helpers
def trend(years, values):
    years = np.asarray(years, dtype=float)
    values = np.asarray(values, dtype=float)
    ok = ~np.isnan(values)
    years, values = years[ok], values[ok]
    if len(values) < 8:
        return None
    slope, intercept, lo, hi = stats.theilslopes(values, years)
    tau, p = stats.kendalltau(years, values)
    return {
        "per_decade": round(float(slope * 10), 3),
        "per_decade_ci": [round(float(lo * 10), 3), round(float(hi * 10), 3)],
        "total": round(float(slope * (years[-1] - years[0])), 3),
        "intercept": float(intercept),
        "slope": float(slope),
        "p": round(float(p), 4),
        "significant": bool(p < 0.05),
        "from": int(years[0]), "to": int(years[-1]),
    }


def r(x, n=2):
    return None if x is None or (isinstance(x, float) and np.isnan(x)) else round(float(x), n)


def rlist(values, n=2):
    return [r(v, n) for v in values]


def doy366(index):
    cum = np.array([0, 31, 60, 91, 121, 152, 182, 213, 244, 274, 305, 335])
    return cum[index.month - 1] + index.day


def percentile_threshold(series, q, baseline, window=7):
    """Per-day-of-year percentile over the baseline years, +-window days pooled."""
    doy = doy366(series.index)
    base = series[(series.index.year >= baseline[0]) & (series.index.year <= baseline[1])]
    bdoy = doy366(base.index)
    thr = np.full(367, np.nan)
    vals = base.to_numpy()
    for d in range(1, 367):
        dist = np.abs(bdoy - d)
        dist = np.minimum(dist, 366 - dist)
        thr[d] = np.nanquantile(vals[dist <= window], q)
    return pd.Series(thr[doy], index=series.index)


# ------------------------------------------------------------------ chapters
def warming(d, full_years, baseline):
    annual = d[["t_mean", "t_max", "t_min"]].groupby(d.index.year).mean().loc[full_years]
    base = annual.loc[baseline[0]:baseline[1]].mean()

    hot = d["t_max"] > percentile_threshold(d["t_max"], 0.9, baseline)
    warm_nights = d["t_min"] > percentile_threshold(d["t_min"], 0.9, baseline)
    cold_nights = d["t_min"] < percentile_threshold(d["t_min"], 0.1, baseline)
    counts = pd.DataFrame({"tx90p": hot, "tn90p": warm_nights, "tn10p": cold_nights}).groupby(d.index.year).sum().loc[full_years]

    first = (full_years[0], full_years[0] + 9)
    last = (full_years[-1] - 9, full_years[-1])
    dec = lambda s, a, b: r(s.loc[a:b].mean(), 1)

    season_trends = []
    for name, months in SEASONS.items():
        sub = d[d.index.month.isin(months)]
        # season belongs to the year of its last month (nov-dec go with next year's jan-mar)
        sy = sub.index.year + ((name == "lluviosa") & (sub.index.month >= 11)).astype(int)
        means = sub[["t_max", "t_min"]].groupby(sy).mean()
        means = means[means.index.isin(full_years)]
        if name == "lluviosa":
            means = means.loc[means.index > full_years[0]]  # first season is incomplete
        season_trends.append({"season": name,
                              "t_max": trend(means.index, means["t_max"]),
                              "t_min": trend(means.index, means["t_min"])})

    decades = []
    for start in range(1980, full_years[-1] + 1, 10):
        yrs = [y for y in full_years if start <= y < start + 10]
        if len(yrs) >= 5:
            decades.append({"decade": f"{start}s" if len(yrs) == 10 else f"{start}–{yrs[-1]}",
                            "t_mean": r(annual.loc[yrs, "t_mean"].mean(), 2), "years": len(yrs)})

    ranked = annual["t_mean"].sort_values(ascending=False)
    recent = d.loc[str(full_years[0]):str(full_years[-1])]
    hottest_days = recent["t_max"].nlargest(5)
    coldest_days = recent["t_min"].nsmallest(5)

    # humid heat: the yearly maximum of the daily max wet-bulb temperature
    wb = d["wb_max"].groupby(d.index.year).max().loc[full_years]

    return {
        "annual": {"year": full_years, **{k: rlist(annual[k], 2) for k in ["t_mean", "t_max", "t_min"]}},
        "baseline_mean": {k: r(base[k], 2) for k in ["t_mean", "t_max", "t_min"]},
        "trend": {k: trend(full_years, annual[k]) for k in ["t_mean", "t_max", "t_min"]},
        "season_trend": season_trends,
        "decades": decades,
        "extremes": {"year": full_years, "tx90p": counts["tx90p"].astype(int).tolist(),
                     "tn90p": counts["tn90p"].astype(int).tolist(), "tn10p": counts["tn10p"].astype(int).tolist(),
                     "trend": {k: trend(full_years, counts[k]) for k in ["tx90p", "tn90p", "tn10p"]},
                     "first_decade": {k: dec(counts[k], *first) for k in ["tx90p", "tn90p", "tn10p"]},
                     "last_decade": {k: dec(counts[k], *last) for k in ["tx90p", "tn90p", "tn10p"]},
                     "first_label": f"{first[0]}–{first[1]}", "last_label": f"{last[0]}–{last[1]}"},
        "hottest_years": [{"year": int(y), "t_mean": r(v, 2), "anom": r(v - base["t_mean"], 2)} for y, v in ranked.head(5).items()],
        "coolest_years": [{"year": int(y), "t_mean": r(v, 2), "anom": r(v - base["t_mean"], 2)} for y, v in ranked.tail(3).items()],
        "warmest_rank_recent": int(sum(ranked.head(10).index >= full_years[-1] - 9)),
        "hottest_days": [{"date": i.strftime("%Y-%m-%d"), "value": r(v, 1)} for i, v in hottest_days.items()],
        "coldest_days": [{"date": i.strftime("%Y-%m-%d"), "value": r(v, 1)} for i, v in coldest_days.items()],
        "wet_bulb_max": {"year": full_years, "value": rlist(wb, 1), "trend": trend(full_years, wb)},
    }


def rain(d, full_years, baseline):
    p = d["p_sum"]
    monthly = p.groupby([d.index.year, d.index.month]).sum().unstack()
    base_m = monthly.loc[baseline[0]:baseline[1]]
    annual = p.groupby(d.index.year).sum().loc[full_years]
    normal_total = annual.loc[baseline[0]:baseline[1]].mean()
    wet_share = base_m[[11, 12, 1, 2, 3]].sum(axis=1).mean() / base_m.sum(axis=1).mean()

    rx1 = p.groupby(d.index.year).max().loc[full_years]
    r20 = (p >= 20).groupby(d.index.year).sum().loc[full_years]

    # longest run of days with < 1 mm in each year
    dry = (p < 1).astype(int)
    run = dry.groupby((dry != dry.shift()).cumsum()).cumsum() * dry
    longest = run.groupby(d.index.year).max().loc[full_years]

    # rainy-season onset: first day from 1 Sep on when 5-day rain reaches 25 mm
    # with no 10-day dry spell (< 5 mm) in the following 30 days (Marteau-style rule)
    onset = []
    for y in full_years:
        sub = p.loc[f"{y}-09-01":f"{y + 1}-01-31"]
        found = None
        roll5 = sub.rolling(5).sum()
        for day in roll5.index[roll5 >= 25]:
            after = p.loc[day + pd.Timedelta(days=1): day + pd.Timedelta(days=30)]
            if len(after) < 30:
                break
            if after.rolling(10).sum().min() >= 5:
                found = day
                break
        onset.append(None if found is None else int(found.day_of_year))
    onset_years = [y for y, o in zip(full_years, onset) if o is not None]
    onset_vals = [o for o in onset if o is not None]

    season_tot = {}
    for name, months in SEASONS.items():
        sub = p[p.index.month.isin(months)]
        sy = sub.index.year + ((name == "lluviosa") & (sub.index.month >= 11)).astype(int)
        tot = sub.groupby(sy).sum()
        tot = tot[tot.index.isin(full_years)]
        if name == "lluviosa":
            tot = tot.loc[tot.index > full_years[0]]
        season_tot[name] = {"normal": r(tot.loc[baseline[0]:baseline[1]].mean(), 0), "trend": trend(tot.index, tot)}

    ranked = annual.sort_values()
    return {
        "monthly_normal": rlist(base_m.mean(), 1),
        "monthly_p10": rlist(base_m.quantile(0.1), 1),
        "monthly_p90": rlist(base_m.quantile(0.9), 1),
        "normal_total": r(normal_total, 0),
        "wet_share": r(wet_share, 3),
        "annual": {"year": full_years, "total": rlist(annual, 0)},
        "trend": trend(full_years, annual),
        "wettest": [{"year": int(y), "total": r(v, 0)} for y, v in ranked[::-1].head(3).items()],
        "driest": [{"year": int(y), "total": r(v, 0)} for y, v in ranked.head(3).items()],
        "rx1day": {"year": full_years, "value": rlist(rx1, 1), "trend": trend(full_years, rx1),
                   "record": {"date": p.loc[str(full_years[0]):str(full_years[-1])].idxmax().strftime("%Y-%m-%d"),
                              "value": r(p.loc[str(full_years[0]):str(full_years[-1])].max(), 1)}},
        "r20": {"year": full_years, "days": r20.astype(int).tolist(), "trend": trend(full_years, r20)},
        "dry_spell": {"year": full_years, "longest": longest.astype(int).tolist(), "trend": trend(full_years, longest),
                      "first_decade": r(longest.iloc[:10].mean(), 0), "last_decade": r(longest.iloc[-10:].mean(), 0)},
        "onset": {"year": onset_years, "doy": onset_vals, "trend": trend(onset_years, onset_vals),
                  "median_doy": r(float(np.median(onset_vals)), 0) if onset_vals else None},
        "seasons": season_tot,
    }


def surazos(d, full_years):
    s = SURAZO
    dt = d["t_mean"].diff()
    dp = d["pmsl_mean"].diff()
    south = d["wd_dom"].between(s["dir_from"], s["dir_to"])
    hit = (dt <= -s["t_drop"]) & south & (dp >= s["p_rise"])
    start = hit & ~hit.shift(1, fill_value=False)
    events = d.index[start]
    events = events[events.year.isin(full_years)]

    rows = []
    for day in events:
        before = d.loc[day - pd.Timedelta(days=1), "t_mean"]
        window = d.loc[day: day + pd.Timedelta(days=3)]
        rows.append({"date": day.strftime("%Y-%m-%d"), "t_before": r(before, 1),
                     "t_after": r(window["t_mean"].min(), 1),
                     "drop": r(before - window["t_mean"].min(), 1),
                     "t_min": r(window["t_min"].min(), 1),
                     "p_rise": r(window["pmsl_mean"].max() - d.loc[day - pd.Timedelta(days=1), "pmsl_mean"], 1)})
    ev = pd.DataFrame(rows)
    ev["year"] = pd.to_datetime(ev["date"]).dt.year
    per_year = ev.groupby("year").size().reindex(full_years, fill_value=0)
    drop_by_year = ev.groupby("year")["drop"].mean().reindex(full_years)
    by_month = pd.to_datetime(ev["date"]).dt.month.value_counts().reindex(range(1, 13), fill_value=0)

    # superposed epoch: mean evolution from 3 days before to 6 days after
    offsets = list(range(-3, 7))
    comp = {k: [] for k in ["t_mean", "t_min", "t_max", "pmsl_mean", "dp_mean", "ws_mean", "rh_mean"]}
    for k in comp:
        mat = np.array([[d[k].get(day + pd.Timedelta(days=o), np.nan) for o in offsets] for day in events])
        comp[k] = rlist(np.nanmean(mat, axis=0), 2)
    # share of events whose dominant direction on the day is S/SSE/SSW
    strongest = ev.sort_values("drop", ascending=False).head(8)

    return {
        "definition": s,
        "count": int(len(ev)),
        "per_year": {"year": full_years, "count": per_year.astype(int).tolist()},
        "mean_per_year": r(per_year.mean(), 1),
        "trend": trend(full_years, per_year),
        "drop_trend": trend(full_years, drop_by_year),
        "by_month": by_month.astype(int).tolist(),
        "mean_drop": r(ev["drop"].mean(), 1),
        "strongest": strongest.drop(columns="year").to_dict("records"),
        "composite": {"offset": offsets, **comp},
        "first_decade": r(per_year.iloc[:10].mean(), 1),
        "last_decade": r(per_year.iloc[-10:].mean(), 1),
    }


def wind(d, full_years):
    south = d["wd_dom"].between(112.5, 247.5)
    north = (d["wd_dom"] >= 292.5) | (d["wd_dom"] < 67.5)
    out = {}
    for name, months in SEASONS.items():
        m = d.index.month.isin(months)
        out[name] = {"south": r(south[m].mean(), 3), "north": r(north[m].mean(), 3), "speed": r(d.loc[m, "ws_mean"].mean(), 1)}
    annual_speed = d["ws_mean"].groupby(d.index.year).mean().loc[full_years]
    gust = d["wg_max"].groupby(d.index.year).max().loc[full_years]
    return {"seasons": out, "annual_speed": {"year": full_years, "value": rlist(annual_speed, 2)},
            "speed_trend": trend(full_years, annual_speed), "gust_trend": trend(full_years, gust),
            "max_gust": {"date": d.loc[str(full_years[0]):str(full_years[-1]), "wg_max"].idxmax().strftime("%Y-%m-%d"),
                         "value": r(d.loc[str(full_years[0]):str(full_years[-1]), "wg_max"].max(), 0)}}


def sun(d, baseline):
    base = d.loc[str(baseline[0]):str(baseline[1])]
    sw = base["sw_sum"].groupby(base.index.month).mean()
    sh = base["sun_hours"].groupby(base.index.month).mean()
    kt = base["kt"].groupby(base.index.month).mean()
    cc = base["cc_mean"].groupby(base.index.month).mean()
    return {"monthly_sw": rlist(sw, 2), "monthly_sun_hours": rlist(sh, 1), "monthly_kt": rlist(kt, 2),
            "monthly_cloud": rlist(cc, 0),
            "annual_sw": r(base["sw_sum"].mean(), 2), "annual_sw_total": r(base["sw_sum"].groupby(base.index.year).sum().mean(), 0),
            "best_month": int(sw.idxmax()), "worst_month": int(sw.idxmin()),
            "sun_hours_year": r(base["sun_hours"].groupby(base.index.year).sum().mean(), 0)}


def soil(d, full_years, baseline):
    annual = d[["sm_7_28", "sm_28_100", "sm_100_255", "vpd_mean", "et0_sum", "wbal"]].groupby(d.index.year)
    means = annual.mean().loc[full_years]
    sums = annual.sum().loc[full_years]
    # driest years by deep-ish soil moisture in the dry season
    dry = d[d.index.month.isin([8, 9, 10])]["sm_28_100"].groupby(d[d.index.month.isin([8, 9, 10])].index.year).mean().loc[full_years]
    return {
        "annual": {"year": full_years, "sm_28_100": rlist(means["sm_28_100"], 3), "vpd_mean": rlist(means["vpd_mean"], 3),
                   "et0": rlist(sums["et0_sum"], 0), "wbal": rlist(sums["wbal"], 0), "sm_dry_season": rlist(dry, 3)},
        "trend": {"sm_28_100": trend(full_years, means["sm_28_100"]), "vpd_mean": trend(full_years, means["vpd_mean"]),
                  "et0": trend(full_years, sums["et0_sum"]), "wbal": trend(full_years, sums["wbal"]),
                  "sm_dry_season": trend(full_years, dry)},
        "driest_years": [{"year": int(y), "value": r(v, 3)} for y, v in dry.nsmallest(5).items()],
        "normal_et0": r(sums["et0_sum"].loc[baseline[0]:baseline[1]].mean(), 0),
    }


def hot_days(viru, limit=35):
    """
    Days the thermometer of Viru Viru reached 35 °C.

    A fixed limit only makes sense with a real thermometer: ERA5's highs run
    more than a degree lower. Years with less than 90% of the days are left out
    at the start of the record.
    """
    t = viru["t_max"]
    valid = t.notna().groupby(t.index.year).mean()
    first = int(valid.index[(valid >= 0.9) & (valid.index >= 1985)][0])
    n = (t >= limit).groupby(t.index.year).sum().loc[first:]
    return {
        "limit": limit, "year": [int(y) for y in n.index], "days": [int(v) for v in n],
        "first": {"from": int(n.index[0]), "to": int(n.index[9]), "mean": r(n.iloc[:10].mean(), 1)},
        "last": {"from": int(n.index[-10]), "to": int(n.index[-1]), "mean": r(n.iloc[-10:].mean(), 1)},
        "max": {"year": int(n.idxmax()), "days": int(n.max())}, "trend": trend(n.index, n),
    }


def smoke(hourly, viru):
    """
    Dense smoke at Viru Viru, as its observers noted it hour by hour.

    ERA5 has no smoke. Only smoke with visibility of 5 km or less is counted:
    the hourly reports changed their criterion for noting it in 1993 (see
    pipeline/airports.py).
    """
    d = viru.loc["1985":]  # 1984 is not a whole year
    hours = d["smoke"].groupby(d.index.year).sum()
    month = d["smoke"].groupby([d.index.year, d.index.month]).sum().unstack()
    normal = month.mean()

    # the longest run of days with smoke, and its worst day
    smoky = d["smoke"] >= 6
    runs = [r for _, r in d[smoky].groupby((~smoky).cumsum()[smoky])]
    longest = max(runs, key=len)
    worst = longest.sort_values(["smoke", "vis"], ascending=[False, True]).index[0]
    whole = d.index[d["smoke"] == 24].year.value_counts()

    # two airports, two groups of observers: do they tell the same story?
    day = hourly[hourly["time"].dt.hour.between(7, 18) & (hourly["time"].dt.year >= 1985)]
    dense = day["wx"].str.contains("S") & (day["vis"] <= airports.DENSE_SMOKE)
    share = dense.groupby([day["time"].dt.year, day["station"]]).mean().unstack()

    ranked = hours.sort_values(ascending=False)
    return {
        "annual": {"year": [int(y) for y in hours.index], "hours": [int(h) for h in hours]},
        "monthly": [[int(h) for h in row] for row in month.to_numpy()],
        "monthly_normal": rlist(normal, 1),
        "season_share": r(normal.loc[8:10].sum() / normal.sum(), 3),
        "trend": trend(hours.index, hours),
        "top": [{"year": int(y), "hours": int(h)} for y, h in ranked.head(5).items()],
        "quiet": [{"year": int(y), "hours": int(h)} for y, h in ranked.tail(2)[::-1].items()],
        "whole_days": {"total": int(whole.sum()), "year": int(whole.index[0]), "n": int(whole.iloc[0])},
        "episode": {"from": f"{longest.index[0]:%Y-%m-%d}", "to": f"{longest.index[-1]:%Y-%m-%d}", "days": len(longest), "worst": f"{worst:%Y-%m-%d}"},
        "agreement": r(share["SLVR"].corr(share["SLET"])),
    }


def main():
    d = pd.read_csv(config.DAILY_CSV, parse_dates=["date"]).set_index("date")
    last = d.index.max()
    full_years = [y for y in sorted(d.index.year.unique())
                  if (d.index.year == y).sum() >= (366 if pd.Timestamp(y, 12, 31).is_leap_year else 365)]
    baseline = config.BASELINE
    hourly = airports.load(last=full_years[-1])
    viru = airports.daily(hourly, "SLVR")

    out = {
        "generated": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%MZ"),
        "data_end": last.strftime("%Y-%m-%d"),
        "years": [full_years[0], full_years[-1]],
        "baseline": list(baseline),
        "warming": warming(d, full_years, baseline),
        "rain": rain(d, full_years, baseline),
        "surazos": surazos(d, full_years),
        "wind": wind(d, full_years),
        "sun": sun(d, baseline),
        "soil": soil(d, full_years, baseline),
        "hot_days": hot_days(viru),
        "smoke": smoke(hourly, viru),
    }
    if VALIDATION.exists():
        out["validation"] = json.loads(VALIDATION.read_text(encoding="utf-8"))

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":"), allow_nan=False), encoding="utf-8")
    w = out["warming"]["trend"]["t_mean"]
    print(f"[OK] {OUT.relative_to(config.ROOT)}: {full_years[0]}-{full_years[-1]}, "
          f"t_mean trend {w['per_decade']:+.2f} °C/decade (p={w['p']})")


if __name__ == "__main__":
    main()
