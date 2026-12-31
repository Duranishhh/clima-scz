"""
Downloads the comparison data of the article into paper/cache (about ten minutes; not redistributed).

    python -m paper.fetch                 # everything
    python -m paper.fetch oni gpcc        # only some of: cpc gauges gpcc power official ghcnd oni maps

ERA5, the airports' hourly readings and INE's monthly series are already in data/.
"""

import csv
import gzip
import json
import re
import sys
import threading
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import date

import numpy as np
import pandas as pd
import requests

from paper.analysis import CACHE, Y1
from pipeline import airports

LAT, LON = -17.78, -63.18
CPC_ROW, CPC_COL = 215, 593   # 17.75° S, 63.25° W in a 0.5° grid that starts at 89.75° N, 0.25° E (CPC and GPCC)
PSL = "https://psl.noaa.gov/thredds/dodsC/Datasets"
CPC_RAW = "https://ftp.cpc.ncep.noaa.gov/precip/CPC_UNI_PRCP/GAUGE_GLB"
POWER = "https://power.larc.nasa.gov/api/temporal/daily/point"
NATURAL_EARTH = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson"


def get(url, tries=4):
    for k in range(tries):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "clima-scz-paper"}), timeout=180).read()
        except OSError:
            if k == tries - 1:
                raise
            time.sleep(3 * (k + 1))


def opendap_series(path, var, first, last):
    """Values of the city's cell between two positions of the time axis."""
    text = get(f"{PSL}/{path}.ascii?{var}%5B{first}:1:{last}%5D%5B{CPC_ROW}%5D%5B{CPC_COL}%5D").decode()
    values = [float(v) for v in re.findall(r"^\[\d+\]\[0\], ([-\d.eE+]+)", text.split("-" * 45)[1].split("\n\n")[0], re.M)]
    if len(values) != last - first + 1:
        raise ValueError(f"{path}: {len(values)} values")
    return values


def cpc(years=None):
    out = {}
    with ThreadPoolExecutor(6) as ex:
        for var, dataset in [("precip", "cpc_global_precip"), ("tmax", "cpc_global_temp"), ("tmin", "cpc_global_temp")]:
            jobs = {y: ex.submit(opendap_series, f"{dataset}/{var}.{y}.nc", var, 0, 365 if y % 4 == 0 else 364) for y in years or range(1979, Y1 + 1)}
            out[var] = {y: j.result() for y, j in jobs.items()}
    (CACHE / "cpc.json").write_text(json.dumps(out))


def gpcc():
    """GPCC Full Data Monthly v2020 (gauges only), January 1979 to December 2019; its first month is January 1891."""
    start = (1979 - 1891) * 12
    (CACHE / "gpcc.json").write_text(json.dumps(opendap_series("gpcc/full_v2020/precip.mon.total.v2020.nc", "precip", start, (2020 - 1891) * 12 - 1)))


def gauges():
    """
    How many gauges CPC had in the city's cell, on the 15th of every month.

    Each daily file holds two global fields, rain and number of gauges, from
    south to north. From 2009 on they are not compressed, so only the bytes of
    the cell are asked for.
    """
    nx, ny, cell = 720, 360, (359 - CPC_ROW) * 720 + CPC_COL
    local = threading.local()

    def count(day):
        if not hasattr(local, "session"):
            local.session = requests.Session()
        y, name = day.year, f"PRCP_CU_GAUGE_V1.0GLB_0.50deg.lnx.{day:%Y%m%d}"
        if y >= 2009:
            at = (nx * ny + cell) * 4
            r = local.session.get(f"{CPC_RAW}/RT/{y}/{name}.RT", headers={"Range": f"bytes={at}-{at + 3}"}, timeout=60)
            r.raise_for_status()
            return float(np.frombuffer(r.content, "<f4")[0])
        url = f"{CPC_RAW}/V1.0/{y}/{name}.gz" if y <= 2005 else f"{CPC_RAW}/RT/{y}/{name}{'RT' if y == 2006 else '.RT'}.gz"
        r = local.session.get(url, timeout=60)
        r.raise_for_status()
        return float(np.frombuffer(gzip.decompress(r.content), "<f4").reshape(2, -1)[1, cell])

    days = [date(y, m, 15) for y in range(1979, Y1 + 1) for m in range(1, 13)]
    with ThreadPoolExecutor(6) as ex:
        n = dict(zip([f"{d}" for d in days], ex.map(count, days)))
    (CACHE / "cpc_gauges.json").write_text(json.dumps(n))


def power():
    for name, params in [("power_daily", "T2M,T2M_MAX,T2M_MIN,PRECTOTCORR"), ("power_aod", "AOD_55,ALLSKY_SFC_SW_DWN,CLRSKY_SFC_SW_DWN")]:
        (CACHE / f"{name}.json").write_bytes(get(f"{POWER}?parameters={params}&community=AG&longitude={LON}&latitude={LAT}&start=19810101&end={Y1}1231&format=JSON"))


def official():
    """
    Viru Viru's official maximum of each day, read by the observer in the maximum thermometer.

    It travels in the report of 00 UTC (8 p.m. local) as the group 1sTTT of
    section 333; the archive keeps those reports since 2000.
    """
    def one(year):
        raw = airports.fetch_year("SLVR", year)
        t = pd.to_datetime(raw["DATE"])
        found = raw["REM"].fillna("").astype(str).str.extract(r" 333 (?:0\d{4} )?1([01])(\d{3})\b")
        s = pd.Series(pd.to_numeric(found[1]).to_numpy() / 10 * np.where(found[0] == "1", -1, 1), t)
        return s[(t.dt.hour == 0).to_numpy() & s.notna().to_numpy() & s.between(5, 45).to_numpy()]

    with ThreadPoolExecutor(4) as ex:
        s = pd.concat(ex.map(one, range(2000, Y1 + 2)))   # the last night of the year belongs to the next file
    s.index = (s.index + airports.UTC_OFFSET).normalize()
    s.groupby(level=0).max().loc["2000":str(Y1)].to_csv(CACHE / "official_tmax.csv", index_label="date", header=["t_max"], quoting=csv.QUOTE_MINIMAL)


def ghcnd():
    """Viru Viru in GHCN-Daily (BLM00085244), only to show why its maximum is not used."""
    (CACHE / "ghcnd_BLM00085244.csv.gz").write_bytes(get("https://www.ncei.noaa.gov/pub/data/ghcn/daily/by_station/BLM00085244.csv.gz"))


def oni():
    (CACHE / "oni.txt").write_bytes(get("https://www.cpc.ncep.noaa.gov/data/indices/oni.ascii.txt"))


def maps():
    for name in ("ne_50m_admin_0_countries", "ne_10m_urban_areas", "ne_50m_rivers_lake_centerlines"):
        (CACHE / f"{name}.geojson").write_bytes(get(f"{NATURAL_EARTH}/{name}.geojson"))


def main():
    CACHE.mkdir(parents=True, exist_ok=True)
    steps = {"cpc": cpc, "gauges": gauges, "gpcc": gpcc, "power": power, "official": official, "ghcnd": ghcnd, "oni": oni, "maps": maps}
    for name in sys.argv[1:] or steps:
        steps[name]()
        print("[OK]", name, flush=True)


if __name__ == "__main__":
    main()
