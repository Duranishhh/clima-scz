"""
Hourly -> daily aggregation, driven entirely by the catalog.

Time convention: Open-Meteo stamps accumulated and averaged quantities
(precipitation, radiation, sunshine, ET0, gusts) at the END of the hour they
cover, so the 00:00 value belongs to the last hour of the previous day. Those
variables are grouped by (time - 1 h); instantaneous ones (temperature,
humidity, wind speed, ...) by their own time. A day is only kept for a
variable when all 24 of its hours are present, so a partially published day
becomes NaN instead of a biased average.
"""

import numpy as np
import pandas as pd

from pipeline import config
from pipeline.astro import daylight_hours
from pipeline.catalog import VARIABLES

PRECEDING_HOUR = {
    "precipitation", "shortwave_radiation", "direct_radiation", "diffuse_radiation",
    "direct_normal_irradiance", "terrestrial_radiation", "sunshine_duration",
    "et0_fao_evapotranspiration", "wind_gusts_10m",
}

SPEED_FOR_DIRECTION = {
    "wind_direction_10m": "wind_speed_10m",
    "wind_direction_100m": "wind_speed_100m",
}


def _day_key(hourly: pd.DataFrame, source: str) -> pd.Series:
    time = hourly["time"]
    if source in PRECEDING_HOUR:
        time = time - pd.Timedelta(hours=1)
    return time.dt.normalize()


def _complete(groups) -> pd.Series:
    """True for days where the variable has all 24 hourly values."""
    return groups.count() == 24


def _aggregate_one(hourly, var):
    src, agg = var["source"], var["agg"]
    key = _day_key(hourly, src)

    if agg == "vector_dir":
        speed = hourly[SPEED_FOR_DIRECTION[src]]
        rad = np.deg2rad(hourly[src])
        frame = pd.DataFrame({"u": np.sin(rad) * speed, "w": np.cos(rad) * speed,
                              "x": hourly[src], "key": key})
        g = frame.groupby("key")
        direction = np.rad2deg(np.arctan2(g["u"].mean(), g["w"].mean())) % 360
        return direction.where(_complete(g["x"]))

    g = hourly[src].groupby(key)
    complete = _complete(g)

    if agg in ("mean", "min", "max", "sum"):
        out = getattr(g, agg)()
    elif agg == "kwh":
        out = g.sum() / 1000.0
    elif agg == "hours":
        out = g.sum() / 3600.0
    elif agg == "wet_hours":
        out = (hourly[src] >= 0.1).groupby(key).sum().astype(float)
    else:
        raise ValueError(f"unknown aggregation {agg!r} for {var['id']}")
    return out.where(complete)


def hourly_to_daily(hourly: pd.DataFrame) -> pd.DataFrame:
    """Aggregate an hourly frame (column `time` + API variables) to daily."""
    hourly = hourly.sort_values("time").reset_index(drop=True)
    columns = {}
    for var in VARIABLES:
        if var["agg"] == "derived":
            continue
        columns[var["id"]] = _aggregate_one(hourly, var)

    daily = pd.DataFrame(columns)
    daily.index.name = "date"
    daily = daily.sort_index()

    # Drop the edge days that only exist because of the 1-hour shift.
    first = hourly["time"].min().normalize()
    daily = daily[daily.index >= first]

    # Derived variables
    daily["t_range"] = daily["t_max"] - daily["t_min"]
    daily["kt"] = (daily["sw_sum"] / daily["toa_sum"]).where(daily["toa_sum"] > 0)
    daily["wbal"] = daily["p_sum"] - daily["et0_sum"]
    daily["daylight_hours"] = daylight_hours(daily.index, config.LATITUDE)

    # Catalog order and rounding
    ordered = [var["id"] for var in VARIABLES]
    daily = daily[ordered]
    for var in VARIABLES:
        daily[var["id"]] = daily[var["id"]].round(var["decimals"])
    return daily.reset_index()


def trim_incomplete_tail(daily: pd.DataFrame) -> pd.DataFrame:
    """Drop trailing days that are not fully published yet (ERA5 delay)."""
    core = [var["id"] for var in VARIABLES]
    complete = daily[core].notna().all(axis=1)
    if not complete.any():
        return daily.iloc[0:0]
    last_complete = complete[complete].index.max()
    return daily.loc[:last_complete]


def diurnal_climatology(hourly: pd.DataFrame, variables, years) -> pd.DataFrame:
    """Mean value by (month, local hour) over the baseline years."""
    sel = hourly[hourly["time"].dt.year.between(*years)]
    month = sel["time"].dt.month
    hour = sel["time"].dt.hour
    out = sel[list(variables)].groupby([month.rename("month"), hour.rename("hour")]).mean()
    return out.reset_index()
