"""
Generate the static data files the portal loads (web/data/).

The portal never downloads the whole dataset at once. Each variable is its own
small JSON array (one value per day, the date implied by its position), and
the browser fetches only the variables a chart needs. Everything heavier
(daily cycle, wind rose) is precomputed here into a few kilobytes.

    python -m pipeline.build_web
"""

import json
import shutil
from datetime import datetime, timezone

import numpy as np
import pandas as pd

from pipeline import config
from pipeline.build_daily import SPEED_BINS
from pipeline.catalog import CATEGORIES, DIURNAL, VARIABLES

AGG_TEXT = {
    "mean": "Promedio de los 24 valores horarios",
    "min": "Mínimo de los 24 valores horarios",
    "max": "Máximo de los 24 valores horarios",
    "sum": "Suma de los 24 valores horarios",
    "kwh": "Suma de las 24 medias horarias (W/m²), convertida a kWh/m²",
    "hours": "Suma de los segundos de sol de cada hora, en horas",
    "wet_hours": "Cantidad de horas con al menos 0,1 mm",
    "vector_dir": "Media vectorial de la dirección horaria, ponderada por la velocidad",
    "derived": "Calculada a partir de otras variables diarias",
}


def json_array(values: pd.Series, decimals: int) -> str:
    """Compact JSON array with fixed decimals and null for gaps."""
    fmt = f"{{:.{decimals}f}}"
    parts = ["null" if pd.isna(x) else fmt.format(x) for x in values.to_numpy()]
    if decimals == 0:
        parts = [p if p == "null" else str(int(float(p))) for p in parts]
    return "[" + ",".join(parts) + "]"


def main():
    out = config.WEB_DATA_DIR
    (out / "daily").mkdir(parents=True, exist_ok=True)

    daily = pd.read_csv(config.DAILY_CSV, parse_dates=["date"])
    start, end = daily["date"].min(), daily["date"].max()

    for var in VARIABLES:
        (out / "daily" / f"{var['id']}.json").write_text(
            json_array(daily[var["id"]], var["decimals"]), encoding="utf-8")

    # Daily cycle: {var: [[24 hourly means] x 12 months]}
    diurnal = pd.read_csv(config.DIURNAL_CSV)
    cycle = {}
    for var, (_, _, decimals) in DIURNAL.items():
        table = diurnal.pivot(index="month", columns="hour", values=var).sort_index()
        cycle[var] = np.round(table.to_numpy(), decimals + 1).tolist()
    (out / "diurnal.json").write_text(json.dumps(cycle, separators=(",", ":")), encoding="utf-8")

    # Wind rose: hours[month-1][sector][speed_bin]
    rose = pd.read_csv(config.WINDROSE_CSV)
    cube = np.zeros((12, 16, len(SPEED_BINS) - 1), dtype=int)
    for row in rose.itertuples():
        cube[row.month - 1, row.sector, row.speed_bin] = row.hours
    (out / "windrose.json").write_text(json.dumps({
        "speed_bins": [b if b != float("inf") else None for b in SPEED_BINS],
        "hours": cube.tolist(),
    }, separators=(",", ":")), encoding="utf-8")

    meta = {
        "place": config.PLACE_NAME,
        "latitude": config.LATITUDE,
        "longitude": config.LONGITUDE,
        "timezone": config.TIMEZONE,
        "model": config.MODEL,
        "start": start.strftime("%Y-%m-%d"),
        "end": end.strftime("%Y-%m-%d"),
        "n_days": len(daily),
        "baseline": list(config.BASELINE),
        "updated": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%MZ"),
        "categories": CATEGORIES,
        "variables": [
            {k: var[k] for k in ("id", "name", "unit", "category", "decimals", "desc",
                                 "resample", "kind", "source", "formula")}
            | {"agg_text": AGG_TEXT[var["agg"]], "agg": var["agg"]}
            for var in VARIABLES
        ],
        "diurnal": [{"id": k, "name": n, "unit": u, "decimals": d} for k, (n, u, d) in DIURNAL.items()],
    }
    (out / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=1), encoding="utf-8")

    shutil.copyfile(config.DAILY_CSV, out / "clima_scz_diario.csv")

    total = sum(f.stat().st_size for f in out.rglob("*") if f.is_file())
    print(f"[OK] web data: {len(VARIABLES)} variables, {len(daily)} days "
          f"({start.date()} .. {end.date()}), {total / 1e6:.1f} MB before compression")


if __name__ == "__main__":
    main()
