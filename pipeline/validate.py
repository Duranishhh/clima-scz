"""
Checks the daily dataset must pass before it is saved or published.

These are validity checks, not outlier filters: the bounds in the catalog are
set wide enough that any real weather passes, so a failure means a bug or a
corrupt API response, never an extreme day. Extreme days are the point of a
climate record and are never removed.
"""

import pandas as pd

from pipeline import config
from pipeline.catalog import VARIABLES


class ValidationError(Exception):
    pass


def validate(daily: pd.DataFrame, verbose=True) -> None:
    problems = []

    dates = pd.to_datetime(daily["date"])
    if dates.duplicated().any():
        problems.append(f"{int(dates.duplicated().sum())} duplicated dates")
    expected = pd.date_range(dates.min(), dates.max(), freq="D")
    if len(expected) != len(dates) or not (dates.values == expected.values).all():
        problems.append("dates are not one continuous, ordered daily calendar")

    missing = daily.drop(columns="date").isna()
    for column, (gap_start, gap_end) in config.KNOWN_GAPS.items():
        in_gap = dates.between(pd.Timestamp(gap_start), pd.Timestamp(gap_end))
        missing.loc[in_gap.to_numpy(), column] = False
    missing = missing.sum()
    if missing.any():
        problems.append(f"missing values outside the known source gaps: {missing[missing > 0].to_dict()}")

    for var in VARIABLES:
        low, high = var["bounds"]
        col = daily[var["id"]]
        bad = col.notna() & ((col < low) | (col > high))
        if bad.any():
            problems.append(f"{var['id']}: {int(bad.sum())} values outside [{low}, {high}] "
                            f"(observed {col[bad].min()} .. {col[bad].max()})")

    rules = {
        "t_min <= t_mean <= t_max": (daily["t_min"] <= daily["t_mean"] + 0.05)
                                    & (daily["t_mean"] <= daily["t_max"] + 0.05),
        "at_min <= at_max": daily["at_min"] <= daily["at_max"],
        "rh_min <= rh_max": daily["rh_min"] <= daily["rh_max"],
        "sun_hours <= daylight_hours": daily["sun_hours"] <= daily["daylight_hours"] + 0.05,
        "sw_sum <= toa_sum": daily["sw_sum"] <= daily["toa_sum"] + 0.01,
        "dir_sum + dif_sum ~= sw_sum": (daily["dir_sum"] + daily["dif_sum"] - daily["sw_sum"]).abs() <= 0.05,
        "p_hours > 0 when p_sum >= 0.1 * 24": ~((daily["p_sum"] >= 2.4) & (daily["p_hours"] == 0)),
    }
    for name, ok in rules.items():
        if not ok.all():
            problems.append(f"rule '{name}' broken on {int((~ok).sum())} days")

    if problems:
        raise ValidationError("Daily dataset failed validation:\n  - " + "\n  - ".join(problems))
    if verbose:
        print(f"  validation passed: {len(daily)} days, {daily.shape[1] - 1} variables, "
              f"{dates.min().date()} .. {dates.max().date()}")
