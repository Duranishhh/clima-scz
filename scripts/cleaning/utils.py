"""
Shared helpers for the per-source cleaning scripts.

Every function here either reports on the data or makes a structural change
that is printed to the console. Nothing modifies values silently: the cleaning
run should read as an auditable log of what was done and why.
"""

from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[2]


# ============================================
# I/O
# ============================================

def load_raw(filename):
    """Read an extraction output and put it in chronological order."""
    path = ROOT / "data" / "raw" / filename
    if not path.exists():
        raise FileNotFoundError(
            f"{path.relative_to(ROOT)} not found. Run the matching script in "
            f"scripts/extraction/ first."
        )
    df = pd.read_csv(path, parse_dates=["date"])
    print(f"Loaded {path.relative_to(ROOT)}: {df.shape[0]} rows x {df.shape[1]} cols")
    return df.sort_values("date").reset_index(drop=True)


def save_interim(df, filename):
    path = ROOT / "data" / "interim" / filename
    path.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(path, index=False)
    print(f"\n[OK] Saved {df.shape[0]} rows x {df.shape[1]} cols "
          f"to {path.relative_to(ROOT)}")


# ============================================
# STRUCTURAL CHECKS
# ============================================

def assert_unique_dates(df):
    """A daily table with a repeated date is broken at the source; fail loudly."""
    duplicates = df["date"].duplicated().sum()
    if duplicates:
        raise ValueError(f"{duplicates} duplicate dates found — cannot clean safely")
    print(f"  no duplicate dates ({len(df)} rows)")


def enforce_daily_calendar(df):
    """
    Reindex onto every calendar day between the first and last date.

    A day the station never reported is absent from the file rather than
    present-and-null, which silently shortens the series. Time-based operations
    (rolling windows, resampling, year-over-year comparison) read row order as
    elapsed time, so a skipped row quietly distorts them. Inserting the day as
    an explicit NaN keeps 'no observation' visible instead of invisible.
    """
    full_range = pd.date_range(df["date"].min(), df["date"].max(), freq="D")
    absent = full_range.difference(pd.DatetimeIndex(df["date"]))

    out = (df.set_index("date")
             .reindex(full_range)
             .rename_axis("date")
             .reset_index())

    if len(absent):
        print(f"  inserted {len(absent)} absent calendar day(s) as explicit NaN rows")
    else:
        print("  calendar already complete, no days inserted")
    return out


# ============================================
# VALIDITY CHECKS
# ============================================

def check_bounds(df, bounds):
    """
    Report values outside physically possible limits.

    These are validity limits, not outlier limits. The bounds are set wide
    enough that any real measurement passes; anything failing them is a coding
    error or a sensor fault, never weather.
    """
    print("  physical range check:")
    flagged = {}
    for column, (low, high) in bounds.items():
        if column not in df.columns:
            continue
        invalid = df[column].notna() & ((df[column] < low) | (df[column] > high))
        count = int(invalid.sum())
        if count:
            flagged[column] = invalid
            observed = df.loc[invalid, column]
            print(f"    [FLAG] {column}: {count} value(s) outside [{low}, {high}] "
                  f"-> observed {observed.min()} .. {observed.max()}")
    if not flagged:
        print("    all variables within physical limits")
    return flagged


def check_rule(df, mask, description):
    """Report rows breaking a cross-field consistency rule (e.g. tmin <= tmax)."""
    count = int(mask.sum())
    status = "[FLAG]" if count else "     "
    print(f"    {status} {description}: {count} violation(s)")
    return count


def coverage_report(df, label):
    """Print per-column missingness, worst first."""
    stats = pd.DataFrame({
        "non_null": df.notna().sum(),
        "null_pct": (df.isna().mean() * 100).round(1),
    }).drop(index="date").sort_values("null_pct", ascending=False)
    print(f"\n--- {label}: coverage ---")
    print(stats.to_string())
    return stats
