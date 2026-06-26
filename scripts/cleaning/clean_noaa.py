"""
Cleaning stage for the NOAA/Meteostat station source.

data/raw/noaa_2000_2026.csv -> data/interim/noaa_clean.csv

NOAA's role in this project is to act as a judge: it is the real observation
record that says whether the Open-Meteo reanalysis matches what a physical
instrument in Santa Cruz actually measured. That role dictates the entire
cleaning strategy.

A judge that invents evidence is worthless, so THIS SCRIPT PERFORMS NO
IMPUTATION. No interpolation across gaps, no filling precipitation with zero,
no carrying values forward. Every number that survives is a real reading. The
gaps stay as gaps, and the master table simply has no verdict on those days.

What the script does instead: fix the structure (missing calendar days,
all-empty columns), consolidate variables the source reports twice, and remove
values that are physically impossible and therefore cannot be observations.
"""

import pandas as pd

from utils import (assert_unique_dates, check_bounds, check_rule,
                   coverage_report, enforce_daily_calendar, load_raw,
                   save_interim)

# Widest values physically possible at this site. Sea-level pressure is the
# tight one: the subtropics do not produce the deep cyclones that would push a
# genuine reading below ~990 hPa, so anything lower is instrument error.
PHYSICAL_BOUNDS = {
    "noaa_temp_mean": (-10, 50),
    "noaa_tmin": (-10, 50),
    "noaa_tmax": (-10, 50),
    "noaa_rhum_mean": (0, 100),
    "noaa_prcp_sum": (0, 500),
    "noaa_wspd_mean": (0, 200),
    "noaa_wpgt_max": (0, 250),
    "noaa_pres_mean": (990, 1040),
    "noaa_cldc_mean": (0, 8),
    "noaa_wdir_mean": (0, 360),
    "noaa_weather_code": (1, 27),
}


def drop_empty_columns(df):
    """
    Remove columns the station never reported at all.

    Meteostat returns a fixed schema regardless of what a given station
    measures, so variables it does not instrument come back entirely null.
    """
    print("\n[2] Dropping never-reported columns")
    empty = [c for c in df.columns if c != "date" and df[c].isna().all()]
    for column in empty:
        print(f"  dropped {column} (0 non-null values in 26 years)")
    if not empty:
        print("  none found")
    return df.drop(columns=empty)


def consolidate_duplicate_pair(df, daily_col, hourly_col, final_name):
    """
    Merge a variable the source reports twice into one column.

    Meteostat exposes the station's own daily summary and, separately, the
    hourly record that the extraction step re-aggregated to daily. The two are
    the same physical quantity and agree closely where they overlap; they
    differ mainly in coverage. Keeping both would leave the master table with
    near-duplicate columns and force every downstream analysis to pick one.

    The more complete series becomes the base and the sparser one fills its
    remaining gaps, so the result is the union of what the station reported by
    either route. Disagreement in the overlap is reported before merging, since
    a large discrepancy would mean the two are not actually the same quantity.
    """
    if daily_col not in df.columns or hourly_col not in df.columns:
        return df

    overlap = df[[daily_col, hourly_col]].dropna()
    if len(overlap):
        mean_gap = (overlap[daily_col] - overlap[hourly_col]).abs().mean()
        correlation = overlap[daily_col].corr(overlap[hourly_col])
        print(f"  {final_name}: overlap {len(overlap)} days, "
              f"corr {correlation:.3f}, mean abs diff {mean_gap:.2f}")

    base, filler = ((hourly_col, daily_col)
                    if df[hourly_col].notna().sum() >= df[daily_col].notna().sum()
                    else (daily_col, hourly_col))

    merged = df[base].fillna(df[filler])
    recovered = int(merged.notna().sum() - df[base].notna().sum())
    print(f"    base {base} ({df[base].notna().sum()} days) "
          f"+ {recovered} day(s) recovered from {filler} "
          f"-> {final_name} ({merged.notna().sum()} days)")

    df = df.drop(columns=[daily_col, hourly_col])
    df[final_name] = merged
    return df


def consolidate(df):
    print("\n[3] Consolidating variables reported twice")
    df = consolidate_duplicate_pair(df, "noaa_rhum_mean", "noaa_rhum_from_hourly",
                                    "noaa_rhum_mean")
    df = consolidate_duplicate_pair(df, "noaa_pres_mean", "noaa_pres_from_hourly",
                                    "noaa_pres_mean")
    df = consolidate_duplicate_pair(df, "noaa_wpgt_max", "noaa_wpgt_from_hourly",
                                    "noaa_wpgt_max")

    # Wind direction only exists via the hourly route, so it has no pair to
    # merge - just drop the suffix now that provenance lives in the docs.
    if "noaa_wdir_from_hourly" in df.columns:
        df = df.rename(columns={"noaa_wdir_from_hourly": "noaa_wdir_mean"})
        print("  noaa_wdir_from_hourly -> noaa_wdir_mean (no daily counterpart to merge)")
    return df


def remove_impossible_values(df):
    """
    Null out readings that cannot be real, leaving them as gaps.

    Note the asymmetry with the Open-Meteo script, which only reports such
    values. This is station data, so a physically impossible number is a faulty
    instrument rather than a coding slip, and a faulty reading must not be
    allowed to judge the reanalysis. It becomes a gap like any other.

    Only impossibility is treated this way. Statistically extreme but physical
    values are kept: a 40 C afternoon or a 5 C surazo morning is exactly the
    kind of day the validation needs to cover.
    """
    print("\n[4] Removing physically impossible readings")
    flagged = check_bounds(df, PHYSICAL_BOUNDS)
    for column, mask in flagged.items():
        df.loc[mask, column] = pd.NA
        print(f"    nulled {int(mask.sum())} impossible value(s) in {column}")
    return df


def validate(df):
    print("\n[5] Cross-field consistency")
    check_rule(df, df["noaa_tmin"] > df["noaa_tmax"], "tmin <= tmax")
    check_rule(df,
               (df["noaa_temp_mean"] < df["noaa_tmin"]) | (df["noaa_temp_mean"] > df["noaa_tmax"]),
               "tmin <= temp_mean <= tmax")
    check_rule(df, df["noaa_prcp_sum"] < 0, "precipitation >= 0")


def finalise_dtypes(df):
    """Codes and octas are integers; float storage would print them as 1.0."""
    print("\n[6] Finalising dtypes")
    for column, dtype in [("noaa_weather_code", "Int16"), ("noaa_cldc_mean", "Int8")]:
        if column in df.columns:
            df[column] = df[column].round().astype(dtype)
            print(f"  {column} -> {dtype} (nullable integer)")
    return df


def main():
    print("=" * 60)
    print("CLEANING: NOAA / METEOSTAT (physical station)")
    print("=" * 60)

    df = load_raw("noaa_2000_2026.csv")

    print("\n[1] Structural checks")
    assert_unique_dates(df)
    df = enforce_daily_calendar(df)

    df = drop_empty_columns(df)
    df = consolidate(df)
    df = remove_impossible_values(df)
    validate(df)
    df = finalise_dtypes(df)

    # Keep a stable, readable column order rather than merge order.
    ordered = ["date", "noaa_temp_mean", "noaa_tmin", "noaa_tmax", "noaa_rhum_mean",
               "noaa_prcp_sum", "noaa_wspd_mean", "noaa_wpgt_max", "noaa_wdir_mean",
               "noaa_pres_mean", "noaa_cldc_mean", "noaa_weather_code"]
    df = df[[c for c in ordered if c in df.columns]]

    coverage_report(df, "NOAA cleaned")
    print("\nNo imputation was applied: every remaining value is a real observation.")
    save_interim(df, "noaa_clean.csv")


if __name__ == "__main__":
    main()
