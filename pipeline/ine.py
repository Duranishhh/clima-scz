"""
Official monthly rain and mean temperature of the city, from Bolivia's
statistics institute (INE), measured by SENAMHI at El Trompillo.

INE publishes two spreadsheets, one column per city, in "Clima y atmósfera":
https://www.ine.gob.bo/index.php/medio-ambiente/clima-y-atmosfera/
Its terms ask not to scrape the site, so they are downloaded by hand once in a
while (monthly rain and monthly mean temperature "por ciudades capitales"), and
this script turns the Santa Cruz column into data/ine_santa_cruz.csv:

    python -m pipeline.ine precipitacion.xlsx temperatura_media.xlsx

The data may be republished naming the source ("Fuente: Instituto Nacional de
Estadística"), not sold.
"""

import re
import sys
import xml.etree.ElementTree as ET
import zipfile

import pandas as pd

from pipeline import config

CITY = "SANTA CRUZ"
MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"]
NS = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}


def sheet_rows(path):
    """Rows of the first sheet as {column letters: text}. Enough for these files, without another dependency."""
    with zipfile.ZipFile(path) as z:
        shared = ["".join(t.text or "" for t in item.iterfind(".//m:t", NS)) for item in ET.fromstring(z.read("xl/sharedStrings.xml"))]
        sheet = ET.fromstring(z.read("xl/worksheets/sheet1.xml"))
    for row in sheet.iterfind(".//m:row", NS):
        cells = {}
        for c in row.iterfind("m:c", NS):
            value = c.find("m:v", NS)
            if value is not None:
                cells[re.match("[A-Z]+", c.get("r")).group()] = shared[int(value.text)] if c.get("t") == "s" else value.text
        yield cells


def city_series(path):
    """The monthly values of the city: rows are a year, then its twelve months."""
    column = year = None
    out = {}
    for cells in sheet_rows(path):
        if column is None:
            column = next((k for k, v in cells.items() if v.strip().upper() == CITY), None)
            continue
        label = next(iter(cells.values()), "").strip()
        if re.fullmatch(r"\d{4}( ?\(p\))?", label, re.IGNORECASE):  # "(P)" marks preliminary years
            year = int(label[:4])
        elif year and label.lower() in MONTHS:
            out[f"{year}-{MONTHS.index(label.lower()) + 1:02d}"] = pd.to_numeric(cells.get(column), errors="coerce")
    return pd.Series(out, dtype=float)


def load():
    """The saved series, indexed by month."""
    df = pd.read_csv(config.INE_CSV)
    df.index = pd.PeriodIndex(df.pop("month"), freq="M")
    return df


def main():
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    df = pd.DataFrame({"rain": city_series(sys.argv[1]).round(1), "t_mean": city_series(sys.argv[2]).round(1)})
    df = df.dropna(how="all").rename_axis("month")
    expected = pd.period_range(df.index[0], df.index[-1], freq="M").astype(str)
    if list(df.index) != list(expected):
        sys.exit(f"Months are missing or out of order; nothing saved. Check the layout of the files ({len(df)} of {len(expected)} read).")
    df.to_csv(config.INE_CSV, lineterminator="\n")
    print(f"[OK] {config.INE_CSV.relative_to(config.ROOT)}: {len(df)} months, {df.index[0]} .. {df.index[-1]}")


if __name__ == "__main__":
    main()
