"""
Generate the static data files the portal loads (web/data/).

The portal never downloads the whole dataset at once. Each variable is its own
small JSON array (one value per day, the date implied by its position), and
the browser fetches only the variables a chart needs. Everything heavier
(daily cycle, wind rose) is precomputed here into a few kilobytes. The hourly
readings of the airports go in one small file per month: a page shows one day.

    python -m pipeline.build_web
"""

import csv
import json
import re
import shutil
import zipfile
from datetime import datetime, timezone

import numpy as np
import pandas as pd

from pipeline import airports, config
from pipeline.build_daily import SPEED_BINS
from pipeline.catalog import (
    CATEGORIES, CATEGORY_EN, DIURNAL, DIURNAL_EN, MEASURED, MEASURED_COLUMNS, MEASURED_EN, VARIABLE_EN, VARIABLES,
)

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
    "measured": "Medida: lecturas y anotaciones horarias del aeropuerto",
}
AGG_TEXT_EN = {
    "mean": "Average of the 24 hourly values",
    "min": "Minimum of the 24 hourly values",
    "max": "Maximum of the 24 hourly values",
    "sum": "Sum of the 24 hourly values",
    "kwh": "Sum of the 24 hourly means (W/m²), converted to kWh/m²",
    "hours": "Sum of each hour's seconds of sunshine, in hours",
    "wet_hours": "Number of hours with at least 0.1 mm",
    "vector_dir": "Speed-weighted vector mean of the hourly direction",
    "derived": "Computed from other daily variables",
    "measured": "Measured: the airport's hourly readings and notes",
}


def json_array(values: pd.Series, decimals: int) -> str:
    """Compact JSON array with fixed decimals and null for gaps."""
    fmt = f"{{:.{decimals}f}}"
    parts = ["null" if pd.isna(x) else fmt.format(x) for x in values.to_numpy()]
    if decimals == 0:
        parts = [p if p == "null" else str(int(float(p))) for p in parts]
    return "[" + ",".join(parts) + "]"


# Static texts of the page shell (web/index.html) and their English versions.
# The English page is generated from the Spanish one, so there is only one
# HTML file to maintain; a Spanish string not found here is reported.
SHELL_EN = [
    ('<html lang="es">', '<html lang="en">'),
    ("Clima SCZ · El clima de Santa Cruz de la Sierra desde 1979", "Clima SCZ · The climate of Santa Cruz de la Sierra since 1979"),
    ("Portal abierto con 57 variables climáticas diarias de Santa Cruz de la Sierra, Bolivia, desde 1979 hasta hoy. "
     "Explora, compara y analiza el clima. Se actualiza cada día.",
     "An open portal with 57 daily climate variables for Santa Cruz de la Sierra, Bolivia, from 1979 to today. "
     "Explore, compare and analyse the climate. Updated every day."),
    ("57 variables climáticas diarias desde 1979, actualizadas cada día. Explora, compara y analiza.",
     "57 daily climate variables since 1979, updated every day. Explore, compare and analyse."),
    ('content="https://duranishhh.github.io/clima-scz/">', 'content="https://duranishhh.github.io/clima-scz/en/">'),
    ('content="es_BO"', 'content="en_GB"'),
    ("Saltar al contenido", "Skip to content"),
    ('aria-label="Cambiar a tema claro u oscuro" title="Cambiar tema"',
     'aria-label="Switch between light and dark theme" title="Switch theme"'),
    ('aria-label="Clima SCZ, inicio"', 'aria-label="Clima SCZ, home"'),
    ('aria-label="Secciones"', 'aria-label="Sections"'),
    ('data-icon="house">Inicio<', 'data-icon="house">Home<'),
    ('data-icon="chart-spline">Explorar<', 'data-icon="chart-spline">Explore<'),
    ('data-icon="flask-conical">Laboratorio<', 'data-icon="flask-conical">Lab<'),
    ('data-icon="book-open-text">Análisis<', 'data-icon="book-open-text">Analysis<'),
    ('data-icon="cake">Tu día<', 'data-icon="cake">Your day<'),
    ('data-icon="database">Datos<', 'data-icon="database">Data<'),
    ('<a class="lang-switch" href="en/" hreflang="en" lang="en">EN</a>', '<a class="lang-switch" href="../" hreflang="es" lang="es">ES</a>'),
    ("Cargando…", "Loading…"),
    ("<h1>El clima de Santa Cruz de la Sierra, desde 1979</h1>", "<h1>The climate of Santa Cruz de la Sierra, since 1979</h1>"),
    ("años</strong> de datos horarios convertidos en <strong>57 variables</strong> diarias: temperatura, lluvia, viento, sol, humedad, suelo y más. "
     "Explóralos, compáralos y saca tus propias conclusiones.",
     "years</strong> of hourly data turned into <strong>57 daily variables</strong>: temperature, rain, wind, sun, humidity, soil and more. "
     "Explore them, compare them and draw your own conclusions."),
]


def build_english_shell():
    """web/index.html -> web/en/index.html, served at /clima-scz/en/."""
    html = (config.ROOT / "web" / "index.html").read_text(encoding="utf-8")
    missing = []
    for es, en in SHELL_EN:
        if es not in html:
            missing.append(es)
        html = html.replace(es, en)
    # Files live one level up. Relative src/href get "../"; a <base> element is
    # not used because it would also redirect "#/route" links and replaceState
    # to the Spanish page. The scripts resolve their own fetches (data.js siteUrl).
    html = re.sub(r'\b(href|src)="(?![a-z]+:|#|/|\.\./)([^"]+)"', r'\1="../\2"', html)
    # the English page also needs its own catalogs (Spanish stays as the fallback)
    html = re.sub(r'( *<link rel="modulepreload" href="\.\./i18n/)es([/.][^"]*">\n)', r'\1es\2\1en\2', html)
    out = config.ROOT / "web" / "en"
    out.mkdir(exist_ok=True)
    (out / "index.html").write_text(html, encoding="utf-8")
    for es in missing:
        print(f"  [WARN] shell text not found, English page keeps it as is: {es[:60]!r}")
    print(f"[OK] web/en/index.html ({len(SHELL_EN) - len(missing)} shell texts translated)")


def variable_meta(var, english):
    """What the portal needs to know of a variable, in both languages."""
    name_en, desc_en = english.get(var["id"], (var["name"], var["desc"]))
    return {k: var[k] for k in ("id", "name", "unit", "category", "decimals", "desc", "resample", "kind", "source", "formula", "agg")} | {
        "agg_text": AGG_TEXT[var["agg"]], "name_en": name_en, "desc_en": desc_en, "agg_text_en": AGG_TEXT_EN[var["agg"]]}


def build_measured(out, calendar):
    """The daily values measured at the airports, on the same calendar as the rest. Returns their metadata."""
    hourly = airports.load()
    tables = {s: airports.daily(hourly, s).reindex(calendar) for s in airports.STATIONS}
    meta = []
    for var in MEASURED:
        values = tables[var["station"]][var["value"]]
        (out / "daily" / f"{var['id']}.json").write_text(json_array(values, var["decimals"]), encoding="utf-8")
        normal = values[str(config.BASELINE[0]):str(config.BASELINE[1])].notna().mean() >= 0.8
        meta.append(variable_meta(var, MEASURED_EN) | {"station": var["station"], "first": f"{values.first_valid_index():%Y-%m-%d}",
                                                       "has_normal": bool(normal)})
    build_hourly(out / "airports", hourly)
    build_coverage(out / "coverage.json", tables, len(hourly))

    # everything measured, one row per day, to download
    wide = pd.concat({prefix: tables[s] for prefix, s in (("vv", "SLVR"), ("et", "SLET"))}, axis=1)
    wide.columns = [f"{prefix}_{'p_sum' if column == 'rain' else column}" for prefix, column in wide.columns]  # the portal's ids
    wide.round(2).to_csv(out / "clima_scz_aeropuertos.csv", index_label="date", date_format="%Y-%m-%d", float_format="%g", lineterminator="\n")
    return meta


def build_coverage(path, tables, readings):
    """How much of each month was measured (% of its days), for the calendar of the data page."""
    shown = {"t_max": "t_max", "t_min": "t_min", "rain": "rain", "notes": "smoke"}  # smoke, fog and storms come together
    out = {"readings": readings, "airports": {}}
    for station, table in tables.items():
        month = [table.index.year, table.index.month]
        out["airports"][station] = {name: (100 * table[column].notna().groupby(month).mean()).round().astype(int).tolist()
                                    for name, column in shown.items()}
    path.write_text(json.dumps(out, separators=(",", ":")), encoding="utf-8")


def build_hourly(folder, hourly):
    """airports/<year>-<month>.json: {airport: {column: [one value per hour of the month]}}, only the columns with data."""
    folder.mkdir(parents=True, exist_ok=True)
    slot = (hourly["time"].dt.day - 1) * 24 + hourly["time"].dt.hour
    for month, rows in hourly.assign(slot=slot).groupby(hourly["time"].dt.strftime("%Y-%m")):
        hours = pd.Period(month).days_in_month * 24
        parts = []
        for station, r in rows.groupby("station"):
            table = r.set_index("slot").reindex(range(hours))
            cols = [f'"wx":"{"|".join(table["wx"].fillna(""))}"']  # letters of each hour, split by the page
            for c in ("t", "rh", "wd", "ws", "gust", "vis"):
                if table[c].notna().any():
                    cols.append(f'"{c}":[{",".join("null" if x != x else f"{x:g}" for x in table[c].to_numpy())}]')
            parts.append(f'"{station}":{{{",".join(cols)}}}')
        (folder / f"{month}.json").write_text("{" + ",".join(parts) + "}", encoding="utf-8")


HOURLY_README = """CLIMA SCZ. Lecturas hora por hora de los aeropuertos Viru Viru y El Trompillo,
Santa Cruz de la Sierra, Bolivia, desde 1979.

Fuente: archivo GHCNh de NOAA (dominio público). Las lecturas con errores se quitaron:
https://github.com/Duranishhh/clima-scz/blob/main/docs/es/methodology.md

time      fecha y hora local de Santa Cruz (UTC-4)
station   SLVR = Viru Viru (desde julio de 1984), SLET = El Trompillo
t         temperatura, °C
rh        humedad relativa, %
wd        dirección de donde viene el viento, grados (0 y 360 = norte)
ws        velocidad del viento, km/h
gust      ráfaga, km/h (en blanco si no se informó)
vis       visibilidad, km (10 = 10 km o más)
wx        lo que anotó el observador: S humo, D polvo o bruma, F niebla,
          M neblina, T tormenta, R lluvia o llovizna
rain6     lluvia de las 6 horas anteriores, mm
rain24    lluvia de las 24 horas anteriores, mm

----------------------------------------------------------------------------

Hour-by-hour readings of the Viru Viru and El Trompillo airports,
Santa Cruz de la Sierra, Bolivia, since 1979.

Source: NOAA's GHCNh archive (public domain). Wrong readings were removed:
https://github.com/Duranishhh/clima-scz/blob/main/docs/en/methodology.md

time      local date and time in Santa Cruz (UTC-4)
station   SLVR = Viru Viru (since July 1984), SLET = El Trompillo
t         temperature, °C
rh        relative humidity, %
wd        direction the wind comes from, degrees (0 and 360 = north)
ws        wind speed, km/h
gust      gust, km/h (blank if none was reported)
vis       visibility, km (10 = 10 km or more)
wx        what the observer noted: S smoke, D dust or haze, F fog, M mist,
          T thunderstorm, R rain or drizzle
rain6     rain of the previous 6 hours, mm
rain24    rain of the previous 24 hours, mm
"""


def build_downloads(out):
    """
    The files offered on the data page: everything in one table, each source on
    its own, the airports hour by hour, and what each column is.
    """
    shutil.copyfile(config.DAILY_CSV, out / "clima_scz_diario.csv")
    model, measured = (path.read_text(encoding="utf-8").splitlines() for path in (config.DAILY_CSV, out / "clima_scz_aeropuertos.csv"))
    rows = [(a, b.split(",", 1)) for a, b in zip(model, measured, strict=True)]
    assert all(a.split(",", 1)[0] == date for a, (date, _) in rows), "the two daily files do not have the same dates"
    (out / "clima_scz_completo.csv").write_text("\n".join(f"{a},{b}" for a, (_, b) in rows) + "\n", encoding="utf-8", newline="\n")

    with open(out / "clima_scz_columnas.csv", "w", encoding="utf-8-sig", newline="") as f:  # the mark lets Excel read the accents
        w = csv.writer(f)
        w.writerow(["columna", "unidad", "nombre", "descripcion", "fuente", "name", "description", "source"])
        w.writerow(["date", "", "Fecha", "Día local de Santa Cruz (UTC-4).", "", "Date", "Local day in Santa Cruz (UTC-4).", ""])
        for v in VARIABLES:
            name_en, desc_en = VARIABLE_EN.get(v["id"], (v["name"], v["desc"]))
            w.writerow([v["id"], v["unit"], v["name"], v["desc"], "ERA5, por Open-Meteo", name_en, desc_en, "ERA5, through Open-Meteo"])
        for prefix, station in (("vv", "SLVR"), ("et", "SLET")):
            place = airports.STATIONS[station]["name"]
            for column, (unit, name, desc, name_en, desc_en) in MEASURED_COLUMNS.items():
                w.writerow([f"{prefix}_{column}", unit, f"{name} en {place}", desc, f"NOAA, aeropuerto {place}", f"{name_en} at {place}", desc_en, f"NOAA, {place} airport"])
    listed = {row.split(",", 1)[0] for row in (out / "clima_scz_columnas.csv").read_text(encoding="utf-8-sig").splitlines()}
    missing = set(f"{model[0]},{measured[0]}".split(",")) - listed
    assert not missing, f"columns without a description: {missing}"

    # one file with every hour since 1979: easier to open than one per year
    years = [f.read_text(encoding="utf-8").splitlines() for f in sorted(config.AIRPORTS_DIR.glob("*.csv"))]
    hours = [f"{line[:10]} {line[11:13]}:00{line[13:]}" for year in years for line in year[1:]]
    with zipfile.ZipFile(out / "clima_scz_aeropuertos_horario.zip", "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        z.writestr("clima_scz_aeropuertos_horario.csv", "\n".join([years[0][0], *hours]) + "\n")
        z.writestr("LEEME.txt", "\ufeff" + HOURLY_README.replace("\n", "\r\n"))
    print(f"[OK] downloads: {len(model) - 1} days, {len(hours)} hours")


def main():
    build_english_shell()
    out = config.WEB_DATA_DIR
    (out / "daily").mkdir(parents=True, exist_ok=True)

    daily = pd.read_csv(config.DAILY_CSV, parse_dates=["date"])
    start, end = daily["date"].min(), daily["date"].max()

    for var in VARIABLES:
        (out / "daily" / f"{var['id']}.json").write_text(
            json_array(daily[var["id"]], var["decimals"]), encoding="utf-8")
    measured = build_measured(out, pd.DatetimeIndex(daily["date"]))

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
        "categories": [c | {"name_en": CATEGORY_EN.get(c["id"], c["name"])} for c in CATEGORIES],
        "variables": [variable_meta(var, VARIABLE_EN) for var in VARIABLES],
        "measured": measured,
        "diurnal": [{"id": k, "name": n, "name_en": DIURNAL_EN.get(k, n), "unit": u, "decimals": d}
                    for k, (n, u, d) in DIURNAL.items()],
    }
    (out / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=1), encoding="utf-8")

    build_downloads(out)

    total = sum(f.stat().st_size for f in out.rglob("*") if f.is_file())
    print(f"[OK] web data: {len(VARIABLES)} variables, {len(daily)} days "
          f"({start.date()} .. {end.date()}), {total / 1e6:.1f} MB before compression")


if __name__ == "__main__":
    main()
