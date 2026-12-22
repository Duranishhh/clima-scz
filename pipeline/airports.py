"""
Hourly readings of the city's two airports, from NOAA's public archive (GHCNh).

ERA5 is a model; these are the instruments and the notes of the observers:
temperature, humidity, wind, visibility, rain, and whether there was smoke, fog
or a storm. Each year is saved in data/airports/<year>.csv, one row per airport
and hour, in local time.

    python -m pipeline.airports          # this year, run by the daily update
    python -m pipeline.airports --all    # every year since 1979 (once, ~40 MB)

NOAA adds new hours about three days late and can revise old ones, so the file
of the current year is always rebuilt whole.
"""

import io
import sys
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone

import numpy as np
import pandas as pd
import requests

from pipeline import config

URL = "https://www.ncei.noaa.gov/oa/global-historical-climatology-network/hourly/access/by-year/{year}/parquet/GHCNh_{id}_{year}.parquet"

# Viru Viru (since July 1984) works around the clock. El Trompillo closes at
# night since 1984; before that it was the main airport and also open at night.
STATIONS = {
    "SLVR": {"name": "Viru Viru", "id": "BLI0000SLVR", "latitude": -17.6448, "longitude": -63.1354, "first": 1984},
    "SLET": {"name": "El Trompillo", "id": "BLI0000SLET", "latitude": -17.8116, "longitude": -63.1715, "first": 1979},
}
UTC_OFFSET = pd.Timedelta(hours=-4)  # Santa Cruz has no daylight saving time

COLUMNS = ["time", "station", "t", "rh", "wd", "ws", "gust", "vis", "wx", "rain6", "rain24"]
MAX_RAIN = 250        # mm in a day; the few larger figures in the archive are typing errors
FAR = 10              # km: the reports write "10 km or more" as 9999, whatever the real distance

# Readings NOAA marks as suspect or erroneous; letters are failed automatic checks.
# A suspect one can still be true: see fits_its_neighbours().
BAD_CODES = set("2367") | set("abcdefhiklmnoprstuvwxz")

WX_COLUMNS = [f"pres_wx_{kind}{k}" for kind in ("MW", "AU", "AW") for k in (1, 2, 3)]
RAW_COLUMNS = ["DATE", "temperature", "temperature_Quality_Code", "relative_humidity", "wind_direction", "wind_speed",
               "wind_gust", "visibility", "precipitation_6_hour", "precipitation_24_hour", "REM", *WX_COLUMNS]


# ------------------------------------------------------------------ download
def fetch_year(station, year):
    """One airport-year of reports as NOAA publishes it (UTC), or None if there is no file yet."""
    r = requests.get(URL.format(id=STATIONS[station]["id"], year=year), timeout=120)
    if r.status_code == 404:
        return None
    r.raise_for_status()
    return pd.read_parquet(io.BytesIO(r.content), columns=RAW_COLUMNS)


# ------------------------------------------------------------------ cleaning
def fits_its_neighbours(t, time, step=5, hours=3):
    """
    Whether each temperature is close to both the reading before and the one after.

    NOAA marks as suspect whatever is rare for the place. Most of it are typing
    errors (2 °C between 24 and 28), but the true records are marked too: the
    whole afternoon of 22 October 2023, the hottest ever measured here (41.3 °C).
    Those rise and fall little by little with the readings around them.
    """
    s = pd.DataFrame({"t": t, "time": time}).dropna(subset=["t"]).sort_values("time", kind="stable")
    apart = lambda k: (s["t"] - s["t"].shift(k)).abs().where((s["time"] - s["time"].shift(k)).abs() <= pd.Timedelta(hours=hours))
    before, after = apart(1), apart(-1)
    fits = (before.fillna(after) < step) & (after.fillna(before) < step)   # at the ends of the day one of them can be missing
    return fits.reindex(t.index, fill_value=False)


def drop_spikes(t, time, jump=8, hours=3):
    """
    Blank single temperatures that leap away from both neighbours and come back.

    They are typing errors that pass NOAA's checks, such as -5 °C between 4.6
    and 5.0. A cold front also drops the temperature fast, but it stays down.
    """
    s = pd.DataFrame({"t": t, "time": time}).dropna(subset=["t"]).sort_values("time", kind="stable")
    close = s["time"].diff() <= pd.Timedelta(hours=hours)
    before, after = s["t"] - s["t"].shift(), s["t"] - s["t"].shift(-1)
    spike = close & close.shift(-1, fill_value=False) & (before * after > 0) & (np.minimum(before.abs(), after.abs()) > jump)
    return t.mask(t.index.isin(s.index[spike]))


def weather_letters(codes):
    """
    The observer's notes of one report, as letters: S smoke, D dust or haze,
    F fog, M mist, T thunderstorm, R rain or drizzle.

    Codes come as "FU:04" (METAR abbreviation and WMO number) or only one of the
    two. What was seen far away or in the past hour does not count.
    """
    out = set()
    for code in codes.split():
        name, _, number = code.partition(":")
        if name.isdigit():
            name, number = "", name
        name = name.lstrip("+-")
        if name.startswith("VC"):
            continue
        if name == "FU" or number == "04":
            out.add("S")
        elif name in ("HZ", "DU", "SA"):
            out.add("D")
        elif name == "FG" and number not in ("11", "12", "28", "40"):  # not shallow, distant or past fog
            out.add("F")
        elif name == "BR":
            out.add("M")
        if name.startswith("TS"):
            out.add("T")
        if "RA" in name or "DZ" in name or (name == "TS" and number in ("92", "95", "96", "97", "99")):
            out.add("R")
    return "".join(x for x in "SDFMTR" if x in out)


def clean(raw, station):
    """Reports of any minute (UTC) -> one row per local hour."""
    num = lambda c: pd.to_numeric(raw[c], errors="coerce")
    df = pd.DataFrame({"time": pd.to_datetime(raw["DATE"]) + UTC_OFFSET})
    t = num("temperature")
    suspect = raw["temperature_Quality_Code"].fillna("").astype(str).isin(BAD_CODES)
    ok = t.between(-5, 48) & (~suspect | fits_its_neighbours(t, df["time"]))
    df["t"] = drop_spikes(t.where(ok), df["time"])
    df["rh"] = num("relative_humidity").where(lambda x: x.between(1, 100)).where(df["t"].notna())
    df["wd"] = num("wind_direction").where(lambda x: x.between(0, 360))
    df["ws"] = (num("wind_speed") * 3.6).where(lambda x: x.between(0, 120))
    df["gust"] = (num("wind_gust") * 3.6).where(lambda x: x.between(1, 140))
    # recent reports come without the visibility decoded: it is read from the METAR ("... 33017G28KT 9999 FEW015 ...")
    metar = raw["REM"].fillna("").astype(str)
    read = pd.to_numeric(metar.str.extract(r"KT (?:\d{3}V\d{3} )?(\d{4})(?:NDV)? ")[0]) / 1000
    df["vis"] = num("visibility").fillna(read).fillna(metar.str.contains("CAVOK").map({True: FAR, False: np.nan})).clip(upper=FAR)
    codes = raw[WX_COLUMNS].fillna("").astype(str).agg(" ".join, axis=1)
    known = {c: weather_letters(c) for c in codes.unique()}
    df["wx"] = codes.map(known)
    df["rain6"] = num("precipitation_6_hour").where(lambda x: x.between(0, MAX_RAIN))
    df["rain24"] = num("precipitation_24_hour").where(lambda x: x.between(0, MAX_RAIN))

    # the routine report is the one closest to the hour; storms, smoke, gusts
    # and poor visibility count whichever minute they were reported
    df["hour"] = df["time"].dt.round("h")
    df["off"] = (df["time"] - df["hour"]).abs()
    df = df.sort_values(["hour", "off"], kind="stable")
    g = df.groupby("hour")
    out = g[["t", "rh", "wd", "ws"]].first()   # first value that is not missing, nearest first
    out["gust"], out["vis"] = g["gust"].max(), g["vis"].min()
    out["wx"] = g["wx"].agg(lambda x: "".join(c for c in "SDFMTR" if c in "".join(x)))
    out[["rain6", "rain24"]] = g[["rain6", "rain24"]].max()
    out["gust"] = out["gust"].where(out["gust"] <= 3 * out["ws"] + 40)  # "35007G99KT", 99 knots in a light wind, is a typing error
    out = out.dropna(how="all", subset=["t", "wd", "ws", "vis"])
    out = out.round({"t": 1, "rh": 0, "wd": 0, "ws": 0, "gust": 0, "vis": 1, "rain6": 1, "rain24": 1})
    return out.reset_index(names="time").assign(station=station)[COLUMNS]


# --------------------------------------------------------------------- files
def path(year):
    return config.AIRPORTS_DIR / f"{year}.csv"


def load(first=None, last=None):
    """The saved readings, as one table."""
    files = sorted(config.AIRPORTS_DIR.glob("*.csv"))
    files = [f for f in files if (first is None or int(f.stem) >= first) and (last is None or int(f.stem) <= last)]
    types = {"station": "category", "wx": "string"}
    df = pd.concat([pd.read_csv(f, dtype=types) for f in files], ignore_index=True)
    df["time"] = pd.to_datetime(df["time"], format="%Y-%m-%dT%H")
    df["station"] = df["station"].astype(str)
    df["wx"] = df["wx"].fillna("").astype(str)
    return df


def save(df):
    """Write whole local years, in a fixed order so a daily commit only shows what changed."""
    config.AIRPORTS_DIR.mkdir(parents=True, exist_ok=True)
    df = df.sort_values(["time", "station"], ascending=[True, False], kind="stable")
    for year, rows in df.groupby(df["time"].dt.year):
        out = rows.copy()
        for c in ("rh", "wd", "ws", "gust"):
            out[c] = out[c].astype("Int64")
        out["time"] = out["time"].dt.strftime("%Y-%m-%dT%H")
        out.to_csv(path(year), index=False, float_format="%g", lineterminator="\n")


def update(years):
    """Download those years (UTC) of both airports and replace the hours they cover."""
    jobs = [(s, y) for s, info in STATIONS.items() for y in years if y >= info["first"]]
    with ThreadPoolExecutor(4) as pool:
        raws = list(pool.map(lambda job: fetch_year(*job), jobs))
    fresh = [clean(raw, station) for (station, _), raw in zip(jobs, raws) if raw is not None]
    if not fresh:
        print("No airport files at NOAA for those years yet.")
        return
    fresh = pd.concat(fresh, ignore_index=True)
    start = pd.Timestamp(config.START_DATE)
    fresh = fresh[fresh["time"] >= start]

    first, last = fresh["time"].dt.year.min(), fresh["time"].dt.year.max()
    saved = load(first, last) if any(path(y).exists() for y in range(first, last + 1)) else fresh.iloc[:0]
    for (station, year), raw in zip(jobs, raws):
        a, b = pd.Timestamp(year, 1, 1) + UTC_OFFSET, pd.Timestamp(year + 1, 1, 1) + UTC_OFFSET
        inside = lambda d: (d["station"] == station) & (d["time"] >= a) & (d["time"] < b)
        old, new = int(inside(saved).sum()), int(inside(fresh).sum())
        if new < 0.9 * old:  # a broken file at the source must not erase what is already here
            print(f"  [WARN] {station} {year}: {new} hours at NOAA, {old} saved; keeping the saved ones")
            fresh = fresh[~inside(fresh)]
        else:
            saved = saved[~inside(saved)]
    table = pd.concat([saved, fresh], ignore_index=True).drop_duplicates(["time", "station"], keep="last")
    save(table)
    ends = table.groupby("station")["time"].max()
    print(f"[OK] airports: {len(fresh)} hourly readings; " + ", ".join(f"{STATIONS[s]['name']} until {t:%Y-%m-%d %H:%M}" for s, t in ends.items()))


# -------------------------------------------------------------- daily values
AFTERNOON, DAWN = range(12, 18), range(3, 9)  # local hours when the maximum and the minimum happen
OPEN = 12          # hours with a report for a day to count smoke, fog and storms
DENSE_SMOKE = 5    # km. Until 1992 the hourly METARs noted smoke even with 10 km of visibility; since then, only up to 5
RAIN_REPORTED = 0.7


def daily(hourly, station, end=None):
    """
    Local-day values of one airport, each only where the hours that decide it
    were reported; anything else is left blank, never estimated.

    t_max, t_min, t_mean   highest, lowest and mean reading, as ERA5's are built
    rh_mean, vpd_mean      mean humidity (%) and vapour pressure deficit (kPa)
    smoke, fog, storm      hours in which the observer noted dense smoke
                           (visibility of 5 km or less), fog or a thunderstorm
    vis, gust              lowest visibility (km) and strongest gust (km/h)
    rain                   mm from 8 a.m. of that day to 8 a.m. of the next
    """
    h = hourly[hourly["station"] == station].set_index("time").sort_index()
    calendar = pd.date_range(config.START_DATE, end or h.index.max().normalize(), freq="D")
    day, hour = h.index.normalize(), h.index.hour
    by_hour = lambda x: pd.DataFrame({"x": x, "day": day, "hour": hour}).pivot(index="day", columns="hour", values="x").reindex(columns=range(24))
    whole_day = lambda x: by_hour(x).mean(axis=1).where(by_hour(x).notna().sum(axis=1) >= 20)
    grid = by_hour(h["t"])
    out = pd.DataFrame(index=grid.index)
    out["hours"] = h.groupby(day).size()
    out["t_max"] = grid.max(axis=1).where(grid[list(AFTERNOON)].notna().sum(axis=1) >= 4)
    out["t_min"] = grid.min(axis=1).where(grid[list(DAWN)].notna().sum(axis=1) >= 4)
    out["t_mean"], out["rh_mean"] = whole_day(h["t"]), whole_day(h["rh"])
    out["vpd_mean"] = whole_day(0.6108 * np.exp(17.27 * h["t"] / (h["t"] + 237.3)) * (1 - h["rh"] / 100))  # FAO-56, kPa
    seen = {"smoke": h["wx"].str.contains("S") & (h["vis"] <= DENSE_SMOKE), "fog": h["wx"].str.contains("F"), "storm": h["wx"].str.contains("T")}
    for name, flag in seen.items():
        out[name] = flag.groupby(day).sum().where(out["hours"] >= OPEN)
    out["vis"] = h["vis"].groupby(day).min().where(out["hours"] >= OPEN)
    out["gust"] = h["gust"].groupby(day).max()
    out = out.reindex(calendar)
    out["hours"] = out["hours"].fillna(0).astype(int)
    out["rain"] = daily_rain(h, calendar)
    return out


def daily_rain(h, calendar):
    """
    The 8 a.m. report carries the rain of the previous 24 hours, but only when
    it rained, so a day without a figure can be a dry day or a missing report.
    The hourly notes tell them apart: nobody saw rain, 0; it rained and there is
    no figure, blank.

    Blanks only on the rainy days would make a stretch look dry. So while the
    figures stop arriving (almost all of 2009-2018, a month now and then) the
    dry days are left blank too, and so are the half-years in which many are
    missing.
    """
    since8 = (h.index - pd.Timedelta(hours=9)).normalize()  # readings from 9 a.m. to 8 a.m. describe the same 24 hours
    at = lambda hours: h.index.hour.isin(hours)
    figure = h.loc[at([8]), "rain24"].groupby(since8[at([8])]).max()
    six = h.loc[at([14, 20, 2, 8]), "rain6"].groupby(since8[at([14, 20, 2, 8])]).agg(["sum", "count"])
    figure = figure.reindex(calendar).fillna(six["sum"].where(six["count"] == 4).reindex(calendar))
    rainy = h["wx"].str.contains("R").groupby(since8).sum().reindex(calendar)
    watched = h.groupby(since8).size().reindex(calendar).fillna(0)
    rain = figure.where(figure.notna() | ~((rainy == 0) & (watched >= 6)), 0.0)

    wet = rainy[rainy >= 2].index
    lost = figure[wet].isna()
    outage = pd.Series(False, index=calendar)
    for _, run in lost.groupby((lost != lost.shift()).cumsum()):
        if run.iloc[0] and len(run) >= 4:  # four rainy days in a row without a figure
            before, after = wet[wet < run.index[0]], wet[wet > run.index[-1]]
            outage[(before[-1] if len(before) else calendar[0]):(after[0] if len(after) else calendar[-1])] = True
    outage &= figure.isna()
    counted = pd.Series(calendar.isin(wet), index=calendar) & ~outage
    around = lambda flag: flag.rolling(181, center=True, min_periods=1).sum()
    return rain.where(~outage & (around(counted & figure.notna()) >= RAIN_REPORTED * around(counted)))


def main():
    now = datetime.now(timezone.utc)
    if "--all" in sys.argv:
        years = range(config.START_DATE.year, now.year + 1)
    else:  # until March the previous year may still get late reports
        years = range(now.year - (now.month <= 3), now.year + 1)
    update(years)


if __name__ == "__main__":
    main()
