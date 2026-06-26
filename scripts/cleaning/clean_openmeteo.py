"""
Cleaning stage for the Open-Meteo (ERA5/ERA5-Land) source.

data/raw/openmeteo_2000_2026.csv -> data/interim/openmeteo_clean.csv

Open-Meteo is reanalysis output, not station readings: it is gap-free and
internally consistent by construction, so there is nothing here to impute.
The work is removing columns that carry no information, fixing encodings that
would mislead an analysis, and confirming that the physics holds.

Deliberately NOT done: statistical outlier removal. A z-score or IQR filter on
a climate series deletes precisely the *surazo* cold snaps and heat extremes
that make the record worth studying. Extreme is not the same as invalid, so
only physical impossibility is treated as an error.
"""

from utils import (assert_unique_dates, check_bounds, check_rule,
                   coverage_report, enforce_daily_calendar, load_raw,
                   save_interim)

# Widest values physically possible at a tropical lowland site (~400 m).
# Anything outside these is a bug or a corrupt record, never real weather.
PHYSICAL_BOUNDS = {
    "om_temp_mean": (-10, 50),
    "om_tmin": (-10, 50),
    "om_tmax": (-10, 50),
    "om_app_temp_mean": (-15, 55),
    "om_app_tmin": (-15, 55),
    "om_app_tmax": (-15, 55),
    "om_prcp_sum": (0, 500),
    "om_prcp_hours": (0, 24),
    "om_wspd_max": (0, 200),
    "om_wpgt_max": (0, 250),
    "om_wdir_dom": (0, 360),
    "om_rad_sum": (0, 45),
    "om_sun_hours": (0, 24),
    "om_daylight_hours": (0, 24),
    "om_et0": (0, 20),
    "om_rhum_mean": (0, 100),
    "om_dew_point_mean": (-20, 35),
    "om_pres_msl_mean": (950, 1060),
    "om_pres_surface_mean": (900, 1020),
    "om_cloud_cover_mean": (0, 100),
    "om_cloud_low_mean": (0, 100),
    "om_cloud_mid_mean": (0, 100),
    "om_cloud_high_mean": (0, 100),
    "om_vpd_mean": (0, 10),
    "om_wspd_100m_max": (0, 250),
    "om_soil_temp_0_7cm_mean": (-5, 60),
    "om_soil_moist_0_7cm_mean": (0, 1),
}


def drop_uninformative_columns(df):
    """
    Remove columns that cannot contribute to any analysis.

    om_snow_sum is 0.0 on all 9,678 days. Santa Cruz sits at ~400 m in the
    tropical lowlands and has never recorded snowfall, so the column has zero
    variance and therefore zero information.

    om_rain_sum is then bit-for-bit identical to om_prcp_sum: total
    precipitation is rain plus snow, and snow is always zero. Keeping both
    would inflate any correlation matrix with a perfect 1.0 pair and double
    count precipitation in a model.
    """
    print("\n[2] Dropping uninformative columns")

    if "om_snow_sum" in df.columns:
        if (df["om_snow_sum"].fillna(0) == 0).all():
            df = df.drop(columns=["om_snow_sum"])
            print("  dropped om_snow_sum (constant 0 - no snowfall at this latitude/elevation)")
        else:
            print("  [FLAG] om_snow_sum is not constant - kept, investigate before dropping")

    if {"om_rain_sum", "om_prcp_sum"} <= set(df.columns):
        if df["om_rain_sum"].equals(df["om_prcp_sum"]):
            df = df.drop(columns=["om_rain_sum"])
            print("  dropped om_rain_sum (identical to om_prcp_sum once snow is zero)")
        else:
            print("  [FLAG] om_rain_sum differs from om_prcp_sum - kept, both retained")

    return df


def normalise_units_and_encodings(df):
    """
    Put values in the form the analysis will actually use.

    Durations arrive in seconds, which is unreadable on a chart axis and
    invites arithmetic slips against the hour-based precipitation column.

    Wind direction arrives on [0, 360] where 0 and 360 are the same bearing.
    Two encodings for one direction split the northerly mode across both ends
    of any histogram and distort circular statistics, so 360 collapses to 0.
    """
    print("\n[3] Normalising units and encodings")

    for seconds_col, hours_col in [("om_sun_sec", "om_sun_hours"),
                                   ("om_daylight_sec", "om_daylight_hours")]:
        if seconds_col in df.columns:
            df[hours_col] = (df[seconds_col] / 3600).round(2)
            df = df.drop(columns=[seconds_col])
            print(f"  {seconds_col} -> {hours_col} (seconds to hours)")

    if "om_wdir_dom" in df.columns:
        wraparound = (df["om_wdir_dom"] == 360).sum()
        df["om_wdir_dom"] = df["om_wdir_dom"].replace(360, 0).astype("int16")
        print(f"  om_wdir_dom: collapsed {wraparound} day(s) encoded as 360 to 0 (same bearing)")

    if "om_weather_code" in df.columns:
        df["om_weather_code"] = df["om_weather_code"].astype("int16")
        print("  om_weather_code -> int16 (WMO code, categorical not continuous)")

    return df


def validate(df):
    """Confirm the physics holds. Nothing is modified here, only reported."""
    print("\n[4] Validity checks")
    check_bounds(df, PHYSICAL_BOUNDS)

    print("  cross-field consistency:")
    check_rule(df, df["om_tmin"] > df["om_tmax"], "tmin <= tmax")
    check_rule(df, (df["om_temp_mean"] < df["om_tmin"]) | (df["om_temp_mean"] > df["om_tmax"]),
               "tmin <= temp_mean <= tmax")
    check_rule(df, df["om_app_tmin"] > df["om_app_tmax"], "app_tmin <= app_tmax")
    check_rule(df, df["om_sun_hours"] > df["om_daylight_hours"],
               "sunshine <= daylight")
    check_rule(df, (df["om_prcp_sum"] > 0) & (df["om_prcp_hours"] == 0),
               "precipitation implies precipitation hours")
    check_rule(df, df["om_cloud_cover_mean"] > 100, "total cloud cover <= 100%")


def main():
    print("=" * 60)
    print("CLEANING: OPEN-METEO (ERA5/ERA5-Land reanalysis)")
    print("=" * 60)

    df = load_raw("openmeteo_2000_2026.csv")

    print("\n[1] Structural checks")
    assert_unique_dates(df)
    df = enforce_daily_calendar(df)

    df = drop_uninformative_columns(df)
    df = normalise_units_and_encodings(df)
    validate(df)

    coverage_report(df, "Open-Meteo cleaned")
    save_interim(df, "openmeteo_clean.csv")


if __name__ == "__main__":
    main()
