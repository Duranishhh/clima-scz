"""Astronomical day length, so it does not depend on an extra API request."""

import numpy as np
import pandas as pd


def daylight_hours(dates: pd.DatetimeIndex, latitude: float) -> np.ndarray:
    """
    Hours between sunrise and sunset (NOAA solar equations, sun centre at
    -0.833 deg to account for refraction and the solar disc). Accurate to
    about a minute, which is far below what any analysis here needs.
    """
    doy = dates.dayofyear.to_numpy()
    gamma = 2 * np.pi / 365.0 * (doy - 1)
    decl = (0.006918 - 0.399912 * np.cos(gamma) + 0.070257 * np.sin(gamma)
            - 0.006758 * np.cos(2 * gamma) + 0.000907 * np.sin(2 * gamma)
            - 0.002697 * np.cos(3 * gamma) + 0.00148 * np.sin(3 * gamma))
    lat = np.deg2rad(latitude)
    cos_h = (np.sin(np.deg2rad(-0.833)) - np.sin(lat) * np.sin(decl)) / (np.cos(lat) * np.cos(decl))
    hour_angle = np.arccos(np.clip(cos_h, -1, 1))
    return np.rad2deg(2 * hour_angle) / 15.0
