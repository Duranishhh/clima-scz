"""
Figures of the article, from paper/results (run paper.analysis first).

    python -m paper.figures     # -> paper/figures/fig*.png (300 dpi) and .pdf

Okabe-Ito colours, readable in grey and by people with colour-vision deficiency.
"""

import json
from pathlib import Path

import matplotlib as mpl
import matplotlib.pyplot as plt
from matplotlib.ticker import FuncFormatter, MultipleLocator, ScalarFormatter
import numpy as np
import pandas as pd
from matplotlib.patches import Rectangle

from paper.analysis import BASE, CACHE, ROOT
from pipeline import airports

RES = ROOT / "paper" / "results"
FIG = ROOT / "paper" / "figures"
C = {"ERA5": "#0072B2", "CPC": "#E69F00", "MERRA-2": "#CC79A7", "tr": "#009E73", "vv": "#D55E00", "INE": "#1f2937", "GPCC": "#8b93a1", "grey": "#6b7280", "ink": "#1f2937",
     "warm": "#D55E00", "cold": "#0072B2", "sky": "#56B4E9"}
W = 6.7   # full text width in inches (17 cm)
MONTHS = ["E", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"]

mpl.rcParams.update({
    "font.family": "Arial", "font.size": 8, "axes.titlesize": 8.5, "axes.labelsize": 8, "xtick.labelsize": 7, "ytick.labelsize": 7,
    "legend.fontsize": 7, "axes.spines.top": False, "axes.spines.right": False, "axes.linewidth": 0.6, "xtick.major.width": 0.6,
    "ytick.major.width": 0.6, "axes.titleweight": "bold", "axes.titlelocation": "left", "legend.frameon": False, "savefig.dpi": 300,
    "axes.grid": True, "grid.color": "#e5e7eb", "grid.linewidth": 0.5, "axes.axisbelow": True, "figure.dpi": 110,
})

R = json.load(open(RES / "results.json", encoding="utf-8"))


def comma(v, _=None):
    """Spanish decimal comma on numeric axes."""
    return f"{v:g}".replace(".", ",").replace("-", "−")


def save(fig, name):
    FIG.mkdir(parents=True, exist_ok=True)
    for ax in fig.axes:
        for axis in (ax.xaxis, ax.yaxis):
            if isinstance(axis.get_major_formatter(), ScalarFormatter):
                axis.set_major_formatter(FuncFormatter(comma))
    fig.savefig(FIG / f"{name}.png", bbox_inches="tight")
    fig.savefig(FIG / f"{name}.pdf", bbox_inches="tight")
    plt.close(fig)
    print("[OK]", name)


def sen_line(ax, s, color, lw=1.0, ls="--"):
    from scipy import stats
    s = s.dropna()
    slope, inter, *_ = stats.theilslopes(s.to_numpy(), s.index.to_numpy(float))
    x = np.array([s.index.min(), s.index.max()], float)
    ax.plot(x, inter + slope * x, color=color, lw=lw, ls=ls)


def panel(ax, letter, x=-0.02):
    ax.text(x, 1.04, letter, transform=ax.transAxes, fontweight="bold", fontsize=9, va="bottom", ha="right")


def coords(geom):
    t = geom["type"]
    polys = geom["coordinates"] if t == "MultiPolygon" else [geom["coordinates"]] if t == "Polygon" else []
    for poly in polys:
        yield np.array(poly[0])


def lines(geom):
    t = geom["type"]
    for line in (geom["coordinates"] if t == "MultiLineString" else [geom["coordinates"]]):
        yield np.array(line)


# ------------------------------------------------------------------ 1. study area
def fig_area():
    countries = json.load(open(CACHE / "ne_50m_admin_0_countries.geojson", encoding="utf-8"))["features"]
    urban = json.load(open(CACHE / "ne_10m_urban_areas.geojson", encoding="utf-8"))["features"]
    rivers = json.load(open(CACHE / "ne_50m_rivers_lake_centerlines.geojson", encoding="utf-8"))["features"]
    fig, (a, b) = plt.subplots(1, 2, figsize=(W, 3.5), gridspec_kw={"width_ratios": [1, 1.15]})
    for f in countries:
        bol = f["properties"].get("ADM0_A3") == "BOL"
        for xy in coords(f["geometry"]):
            a.fill(xy[:, 0], xy[:, 1], color="#dbe4ee" if bol else "#f3f4f6", ec="#6b7280" if bol else "#9ca3af", lw=0.7 if bol else 0.4, zorder=2 if bol else 1)
    for f in rivers:
        for xy in lines(f["geometry"]):
            if xy[:, 0].min() < -40 and xy[:, 1].min() < 5:
                a.plot(xy[:, 0], xy[:, 1], color=C["sky"], lw=0.4, zorder=1.5)
    a.plot(-63.18, -17.78, "o", ms=6, mfc=C["warm"], mec="white", mew=0.8, zorder=5)
    a.annotate("Santa Cruz\nde la Sierra", (-63.18, -17.78), (-56.5, -24.5), fontsize=7.5, arrowprops={"arrowstyle": "-", "lw": 0.6, "color": C["ink"]}, zorder=6)
    a.text(-65.0, -15.0, "BOLIVIA", fontsize=5.4, color="#374151", ha="center", fontweight="bold")
    a.set_xlim(-82, -34); a.set_ylim(-56, 13); a.set_aspect("equal"); a.set_xlabel("Longitud (°)"); a.set_ylabel("Latitud (°)")
    a.set_title("Sudamérica"); panel(a, "a")

    for f in urban:
        for xy in coords(f["geometry"]):
            if -63.5 < xy[:, 0].mean() < -62.8 and -18.1 < xy[:, 1].mean() < -17.4:
                b.fill(xy[:, 0], xy[:, 1], color="#e5e7eb", ec="#9ca3af", lw=0.5, zorder=1, label="Mancha urbana (Natural Earth)")
    for f in rivers:
        for xy in lines(f["geometry"]):
            b.plot(xy[:, 0], xy[:, 1], color=C["sky"], lw=1.0, zorder=1)
    cells = [("CPC y GPCC (0,5°)", -63.25, -17.75, 0.5, 0.5, C["CPC"], "-"), ("MERRA-2 (0,625° × 0,5°)", -63.125, -18.0, 0.625, 0.5, C["MERRA-2"], "-."),
             ("ERA5 (0,25°)", -63.25, -17.75, 0.25, 0.25, C["ERA5"], "-"), ("ERA5-Land (0,1°)", -63.2, -17.8, 0.1, 0.1, C["ERA5"], ":")]
    for name, x, y, dx, dy, col, ls in cells:
        b.add_patch(Rectangle((x - dx / 2, y - dy / 2), dx, dy, fill=False, ec=col, lw=1.2, ls=ls, label=name, zorder=3))
    b.plot(-63.1833, -17.7833, "+", color=C["ink"], ms=8, mew=1.2, zorder=5, label="Punto de la serie (17,78° S; 63,18° O)")
    for code, label, mark, col, size in [("SLET", "El Trompillo (OMM 85245)", "s", C["tr"], 5), ("SLVR", "Viru Viru (OMM 85244)", "^", C["vv"], 6)]:
        b.plot(airports.STATIONS[code]["longitude"], airports.STATIONS[code]["latitude"], mark, color=col, ms=size, zorder=6, label=label)
    b.set_xlim(-63.55, -62.75); b.set_ylim(-18.3, -17.45); b.set_aspect("equal"); b.set_xlabel("Longitud (°)")
    b.set_title("Celdas de cada fuente y estaciones"); panel(b, "b")
    h, l = b.get_legend_handles_labels()
    keep = dict(zip(l, h))
    b.legend(keep.values(), keep.keys(), loc="upper left", bbox_to_anchor=(1.01, 1.0), fontsize=6.5)
    fig.tight_layout()
    save(fig, "fig01_area")


# ------------------------------------------------------------------ 2. climate
def fig_climate():
    era, sta, md = R["climate"]["monthly"], R["measured_normals"], R["multi_dataset"]["p_monthly_clim"]
    x = np.arange(12)
    fig, (a, b) = plt.subplots(1, 2, figsize=(W, 2.6), gridspec_kw={"width_ratios": [1.3, 1]})
    w = 0.27
    for src, off in [("ERA5", -w), ("CPC", 0), ("MERRA-2", w)]:
        a.bar(x + off, md[src], w * 0.92, color=C[src], label=src)
    a.plot(x, md["INE"], "-D", color=C["INE"], ms=3.2, lw=1, label="Pluviómetro oficial (INE)")
    a.set_ylabel("mm por mes"); a.set_xticks(x, MONTHS); a.set_ylim(0, 215); a.set_title("Precipitación"); a.legend(fontsize=6.5, loc="upper center", ncol=2); panel(a, "a")
    for k, col, lab in [("t_max", C["warm"], "Máxima"), ("t_mean", C["ink"], "Media"), ("t_min", C["cold"], "Mínima")]:
        b.plot(x, era[k], "-", color=col, lw=1.2)
        b.plot(x, sta[k], "o", color=col, ms=3.2, mfc="white", mew=1)
        b.text(11.35, era[k][11], lab, fontsize=6.8, va="center", color=C["ink"])
    b.plot([], [], "-", color=C["grey"], lw=1.2, label="ERA5"); b.plot([], [], "o", color=C["grey"], ms=3.2, mfc="white", mew=1, label="Viru Viru (medido)")
    b.set_xlim(-0.5, 13.3); b.set_ylim(12, 36.5); b.set_ylabel("°C"); b.set_xticks(x, MONTHS); b.set_title("Temperatura"); b.legend(fontsize=6.5, loc="upper left", ncol=2); panel(b, "b")
    fig.tight_layout()
    save(fig, "fig02_climatologia")


# ------------------------------------------------------------------ 3. annual temperature, every source
def fig_temperature():
    m = pd.read_csv(RES / "multi_dataset_annual.csv", index_col="year")
    era = pd.read_csv(RES / "annual_era5.csv", index_col="year")
    fig, axes = plt.subplots(3, 1, figsize=(W, 5.3), sharex=True)
    for ax, var, title, letter in zip(axes, ["t_max", "t_min", "t_mean"], ["Temperatura máxima", "Temperatura mínima", "Temperatura media"], "abc"):
        base = lambda s: s - s.loc[BASE[0]:BASE[1]].mean()
        e = base(era[var])
        ax.bar(e.index, e, color=np.where(e > 0, "#f3b0a0", "#a9c6e4"), width=0.8, label="ERA5 (barras)")
        sen_line(ax, e, C["ERA5"], 1.2, "-")
        for src in ["CPC", "MERRA-2"]:
            s = base(m[f"{var}|{src}"])
            ax.plot(s.index, s, "-", color=C[src], lw=1.0, label=src)
            sen_line(ax, s, C[src], 0.9)
        ax.plot(*zip(*base(pd.read_csv(RES / f"paired_viru_viru_{var}.csv", index_col="year")["sta"]).items()), "^", color=C["vv"], ms=3, label="Viru Viru")
        if var != "t_min":   # El Trompillo closes at night: its readings give the maximum, and INE its official mean
            tr = pd.read_csv(RES / "paired_el_trompillo_t_max.csv", index_col="year")["sta"] if var == "t_max" else pd.read_csv(RES / "official_mean_annual.csv", index_col="year")["sta"]
            ax.plot(*zip(*base(tr.dropna()).items()), "s", color=C["tr"], ms=3, label="El Trompillo" + (" (INE)" if var == "t_mean" else ""))
        tr = R["trends"][var]["annual"]
        es = lambda v: f"{v:+.2f}".replace(".", ",")
        ax.text(0.01, 0.93, f"ERA5: {es(tr['slope'])} °C/década [{es(tr['lo'])}; {es(tr['hi'])}]", transform=ax.transAxes, fontsize=7, va="top")
        ax.set_ylabel(f"Anomalía (°C)\nrespecto de {BASE[0]}–{BASE[1]}"); ax.set_title(title); panel(ax, letter)
        ax.axhline(0, color="#9ca3af", lw=0.6)
    axes[0].legend(ncol=5, loc="lower right", fontsize=6.3); own = dict(zip(*axes[2].get_legend_handles_labels()[::-1]))
    axes[2].legend([own["El Trompillo (INE)"]], ["El Trompillo, media oficial (INE)"], loc="lower right", fontsize=6.3)
    axes[-1].set_xlim(1978, 2026)
    fig.tight_layout()
    save(fig, "fig03_temperatura_anual")


# ------------------------------------------------------------------ 4. warming by month (and its companions)
def fig_monthly_trends():
    mt = R["monthly_trends"]
    spec = [("t_max", "Máxima (°C/década)", C["warm"]), ("t_min", "Mínima (°C/década)", C["cold"]),
            ("rh", "Humedad relativa (%/década)", C["sky"]), ("cloud", "Nubosidad (%/década)", C["grey"]),
            ("sw", "Radiación (kWh m$^{-2}$ día$^{-1}$/déc.)", "#E69F00"), ("p_sum", "Precipitación (mm mes$^{-1}$/déc.)", C["ERA5"])]
    fig, axes = plt.subplots(2, 3, figsize=(W, 3.9), sharex=True)
    for ax, (k, title, col), letter in zip(axes.flat, spec, "abcdef"):
        tr = mt[k]
        y = np.array([t["slope"] for t in tr]); lo = np.array([t["lo"] for t in tr]); hi = np.array([t["hi"] for t in tr])
        sig = np.array([t["sig"] for t in tr])
        x = np.arange(12)
        ax.bar(x, y, color=[col if s else "white" for s in sig], ec=col, lw=0.8)
        ax.errorbar(x, y, yerr=[y - lo, hi - y], fmt="none", ecolor="#374151", lw=0.6, capsize=1.5)
        ax.axhline(0, color="#6b7280", lw=0.6)
        ax.axvspan(7.5, 10.5, color="#fef3c7", lw=0, zorder=0)
        ax.set_xticks(x, MONTHS); ax.set_title(title, fontsize=7.5); panel(ax, letter)
    fig.text(0.5, -0.01, "Barras llenas: p < 0,05 (Mann-Kendall corregido por autocorrelación). Franja: septiembre–noviembre. ERA5, 1979–2025.",
             ha="center", fontsize=6.8, color="#374151")
    fig.tight_layout()
    save(fig, "fig04_tendencias_mensuales")


# ------------------------------------------------------------------ 5. extremes
def fig_extremes():
    x, th = pd.read_csv(RES / "extremes_era5.csv", index_col="year"), R["thermometer"]
    fig, axes = plt.subplots(2, 2, figsize=(W, 3.8), sharex=True)
    a, b, c, e = axes.flat
    for k, col, lab in [("TX90p", C["warm"], "TX90p (días cálidos)"), ("TN90p", "#7c2d12", "TN90p (noches cálidas)"),
                        ("TX10p", C["cold"], "TX10p (días frescos)"), ("TN10p", C["sky"], "TN10p (noches frescas)")]:
        a.plot(x.index, x[k], color=col, lw=1, label=lab); sen_line(a, x[k], col, 0.8)
    a.set_ylabel("% de días del año"); a.set_ylim(0, 51); a.set_title("Índices de percentil, ERA5"); a.legend(fontsize=6.1, loc="upper left", ncol=2, columnspacing=1.2, handlelength=1.6); panel(a, "a")
    b.plot(x.index, x["TXx"], color=C["warm"], lw=1, label="TXx (máxima del año)"); sen_line(b, x["TXx"], C["warm"], 0.8)
    b.plot(x.index, x["TNx"], color="#7c2d12", lw=1, label="TNx (mínima más alta)"); sen_line(b, x["TNx"], "#7c2d12", 0.8)
    b.yaxis.set_major_locator(MultipleLocator(5)); b.set_ylabel("°C"); b.set_title("Valores más altos de cada año, ERA5"); b.set_ylim(23, 44); b.legend(fontsize=6.3, loc="upper left", ncol=2); panel(b, "b")
    for ax, key, title, letter, unit in [(c, "days35", "Días de 35 °C o más", "c", "Días por año"), (e, "nights22", "Noches con mínima sobre 22 °C", "d", "Noches por año")]:
        v = th[key]
        m, era = pd.Series(v["measured"], v["years"]), x[{"days35": "TX35", "nights22": "TR22"}[key]]
        ax.bar(m.index, m, color=C["vv"], width=0.75, label="Medido en Viru Viru"); sen_line(ax, m, C["ink"], 0.9)
        ax.plot(era.index, era, color=C["ERA5"], lw=1.1, label="ERA5")
        ax.set_ylabel(unit); ax.set_ylim(0, 1.28 * max(m.max(), era.max())); ax.set_title(title); ax.legend(fontsize=6.3, loc="upper left", ncol=2); panel(ax, letter)
    a.set_xlim(1978, 2026)
    fig.tight_layout()
    save(fig, "fig05_extremos")


# ------------------------------------------------------------------ 6. water
def fig_water():
    rain, era = pd.read_csv(RES / "rain_annual.csv", index_col="year"), pd.read_csv(RES / "annual_era5.csv", index_col="year")
    fig = plt.figure(figsize=(W, 4.5))
    g = fig.add_gridspec(2, 2, height_ratios=[1.1, 1])
    a, b, c = fig.add_subplot(g[0, :]), fig.add_subplot(g[1, 0]), fig.add_subplot(g[1, 1])
    for src, lw in [("MERRA-2", 0.9), ("CPC", 0.9), ("GPCC", 1.6), ("ERA5", 1.3)]:
        a.plot(rain.index, rain[src], color=C[src], lw=lw, label={"GPCC": "GPCC (pluviómetros)", "CPC": "CPC (pluviómetros)"}.get(src, src))
    a.plot(rain.index, rain["INE"], "-o", color=C["INE"], lw=1.5, ms=2.8, label="Pluviómetro oficial (INE)")
    sen_line(a, rain["ERA5"], C["ERA5"], 0.9); sen_line(a, rain["INE"], C["INE"], 0.9)
    a.axvline(2005.5, ymax=0.86, color=C["CPC"], lw=0.9, ls=":")
    a.text(2005.8, 515, "2006: versión en tiempo real del CPC, con menos pluviómetros", fontsize=6.3, va="bottom", color="#374151")
    a.set_ylabel("mm por año"); a.set_ylim(480, 2750); a.set_xlim(1978, 2026); a.set_title("Precipitación anual"); a.legend(fontsize=6.3, loc="upper left", ncol=3); panel(a, "a")
    b.plot(era.index, era["et0"], color=C["warm"], lw=1, label="ET$_0$ FAO-56"); sen_line(b, era["et0"], C["warm"], 0.9)
    b.plot(era.index, era["p_sum"], color=C["ERA5"], lw=1, label="Precipitación"); sen_line(b, era["p_sum"], C["ERA5"], 0.9)
    b.fill_between(era.index, era["p_sum"], era["et0"], where=era["et0"] > era["p_sum"], color=C["warm"], alpha=0.12, lw=0)
    b.set_ylabel("mm por año"); b.set_ylim(750, 2050); b.set_xlim(1978, 2026); b.set_title("Demanda y oferta de agua, ERA5"); b.legend(fontsize=6.3, loc="upper left"); panel(b, "b")
    for src in ["ERA5", "CPC", "MERRA-2"]:
        s = pd.read_csv(RES / f"rainy_season_{src.lower()}.csv", index_col="season")["onset"]
        c.plot(s.index, s, ".", color=C[src], ms=4, alpha=0.75, label=src); sen_line(c, s, C[src], 0.9, "-")
    s = pd.read_csv(RES / "rainy_season_viru_viru.csv", index_col="season")["onset"]
    c.plot(s.index, s, "^", color=C["ink"], ms=3.5, mfc="none", mew=0.9, label="Pluviómetro de Viru Viru")
    ticks = [62, 92, 123, 153, 184, 215]
    c.set_yticks(ticks, ["1 sep", "1 oct", "1 nov", "1 dic", "1 ene", "1 feb"]); c.set_ylim(20, 275); c.set_xlim(1978, 2026); c.set_title("Inicio de las lluvias"); c.legend(fontsize=6.3, loc="upper left", ncol=2); panel(c, "c")
    fig.tight_layout()
    save(fig, "fig06_agua")


# ------------------------------------------------------------------ 7. surazos
def fig_surazos():
    s = R["surazos"]
    py = pd.read_csv(RES / "surazos_per_year.csv", index_col="year")["count"]
    fig = plt.figure(figsize=(W, 2.9))
    g = fig.add_gridspec(2, 3, height_ratios=[1.7, 1], width_ratios=[1, 1.05, 1], hspace=0.14, wspace=0.5)
    a, b, c = fig.add_subplot(g[:, 0]), fig.add_subplot(g[:, 1]), fig.add_subplot(g[0, 2])
    e = fig.add_subplot(g[1, 2], sharex=c)
    a.bar(np.arange(12), s["by_month"], color=C["cold"]); a.set_xticks(np.arange(12), MONTHS); a.set_ylabel("Eventos, 1979–2025")
    a.set_title("Estacionalidad"); panel(a, "a")
    b.bar(py.index, py, color=C["sky"]); sen_line(b, py, C["ink"]); b.yaxis.set_major_locator(MultipleLocator(5)); b.set_ylabel("Eventos por año"); b.set_title("Frecuencia anual"); b.set_xlim(1978, 2026); panel(b, "b")
    comp = s["composite"]; off = comp["offset"]
    for k, col, lab in [("t_max", C["warm"], "Máxima"), ("t_mean", C["ink"], "Media"), ("t_min", C["cold"], "Mínima")]:
        c.plot(off, comp[k], "-o", color=col, ms=2.5, lw=1); c.text(off[-1] + 0.25, comp[k][-1], lab, fontsize=6.3, va="center")
    c.yaxis.set_major_locator(MultipleLocator(5)); c.set_ylabel("°C"); c.set_xlim(-3.4, 9.4); c.set_title(f"Promedio de los {s['count']} eventos"); panel(c, "c")
    e.plot(off, comp["pmsl_mean"], "-o", color=C["MERRA-2"], ms=2.5, lw=1); e.yaxis.set_major_locator(MultipleLocator(4)); e.set_ylabel("hPa"); e.text(0.98, 0.86, "Presión", transform=e.transAxes, fontsize=6.3, ha="right", va="top"); e.set_xlabel("Días desde la llegada"); e.set_xticks(range(-3, 7, 3))
    for ax in (c, e):
        ax.axvline(0, color="#9ca3af", lw=0.6)
    c.tick_params(labelbottom=False)
    save(fig, "fig07_surazos")


# ------------------------------------------------------------------ 8. validation
def fig_validation():
    fig, axes = plt.subplots(1, 3, figsize=(W, 2.7), gridspec_kw={"width_ratios": [1.35, 1, 1]})
    a, b, c = axes
    ine = pd.read_csv(RES / "official_mean_annual.csv", index_col="year")
    gap = lambda name: (lambda p: p["sta"] - p["era"])(pd.read_csv(RES / name, index_col="year"))
    center = lambda s: s - s.loc[BASE[0]:BASE[1]].mean()
    vv, tr, off = center(gap("paired_viru_viru_t_max.csv")), center(gap("paired_el_trompillo_t_max.csv")), center((ine["sta"] - ine["era"]).dropna())
    a.plot(tr.index, tr, "s", color=C["tr"], ms=3, label="El Trompillo, máxima")
    a.plot(off.index, off, "o", color=C["ink"], ms=2.8, mfc="white", mew=0.8, label="El Trompillo, media oficial")
    a.plot(vv.index, vv, "^", color=C["vv"], ms=3, label="Viru Viru, máxima")
    for s, brk, col in [(tr, R["validation"]["El Trompillo"]["t_max"]["trend"]["break"]["year"], C["tr"]), (off, R["official_mean"]["trend"]["break"]["year"], C["ink"])]:
        for part in (s[s.index < brk], s[s.index >= brk]):
            a.hlines(part.mean(), part.index[0] - 0.4, part.index[-1] + 0.4, color=col, lw=1.5, alpha=0.75)
    a.hlines(vv.mean(), vv.index[0], vv.index[-1], color=C["vv"], lw=1.5, alpha=0.75)
    a.axhline(0, color="#9ca3af", lw=0.6); a.set_ylabel(f"Estación − ERA5 (°C),\nrespecto de {BASE[0]}–{BASE[1]}"); a.set_ylim(-2, 1.65); a.set_xlim(1978, 2026)
    a.set_title("¿Se separan con los años?"); a.legend(fontsize=6.2, loc="lower left"); panel(a, "a")
    x = np.arange(12)
    v, t = R["validation"]["Viru Viru"], R["validation"]["El Trompillo"]
    for y, col, mk, lab in [(v["t_min"], C["cold"], "v", "Mínima, Viru Viru"), (v["t_mean"], C["ink"], "o", "Media, Viru Viru"), (t["t_max"], C["tr"], "s", "Máxima, El Trompillo"), (v["t_max"], C["vv"], "^", "Máxima, Viru Viru")]:
        b.plot(x, y["bias_by_month"], "-", color=col, marker=mk, ms=2.8, lw=1, label=lab)
    b.axhline(0, color="#9ca3af", lw=0.6); b.set_xticks(x, MONTHS); b.set_ylabel("ERA5 − estación (°C)"); b.set_ylim(-2.1, 2.9); b.set_title("Sesgo de cada mes"); b.legend(fontsize=6, loc="upper left"); panel(b, "b")
    pairs = pd.read_csv(RES / "daily_pairs_viru_viru_t_max.csv", index_col="date")
    c.hexbin(pairs["sta"], pairs["era"], gridsize=38, cmap="Blues", mincnt=1, linewidths=0)
    lim = [8, 42]
    m = v["t_max"]
    c.plot(lim, lim, color="#6b7280", lw=0.7); c.set_xlim(lim); c.set_ylim(lim)
    c.text(0.04, 0.96, f"r = {comma(round(m['r'], 2))}\nsesgo = {comma(round(m['bias'], 1))} °C\n" + f"{m['n']:,} días".replace(",", " "), transform=c.transAxes, fontsize=6.5, va="top")
    c.set_xlabel("Viru Viru (°C)"); c.set_ylabel("ERA5 (°C)"); c.set_title("Máxima diaria"); panel(c, "c")
    fig.tight_layout()
    save(fig, "fig08_validacion")


# ------------------------------------------------------------------ 9. smoke
def fig_smoke():
    rec, eff = R["smoke_record"], R["smoke_effect"]
    fig = plt.figure(figsize=(W, 4.9))
    g = fig.add_gridspec(2, 3, height_ratios=[1, 1.05], width_ratios=[0.95, 1.2, 1], hspace=0.42, wspace=0.36)
    a, b, c, e = fig.add_subplot(g[0, :]), fig.add_subplot(g[1, 0]), fig.add_subplot(g[1, 1]), fig.add_subplot(g[1, 2])
    h = pd.Series(rec["annual"]["hours"], rec["annual"]["year"])
    top = {t["year"] for t in rec["top"]}
    a.bar(h.index, h, color=["#92400e" if y in top else "#d6a77a" for y in h.index], width=0.78)
    for y in top:
        a.text(y, h[y] + 18, str(y), ha="center", fontsize=6.5)
    a.axhline(h.mean(), color=C["ink"], lw=0.8, ls="--"); a.text(2026.2, h.mean(), f"promedio\n{h.mean():.0f} h", fontsize=6.3, va="center")
    a.set_xlim(1984, 2026); a.set_ylim(0, 1200); a.set_ylabel("Horas por año"); a.set_title("Humo denso anotado por los observadores de Viru Viru"); panel(a, "a")
    x = pd.Series({int(k): v for k, v in rec["aod_ASO"].items()}); y = pd.Series({int(k): v for k, v in rec["hours_ASO"].items()}).reindex(x.index)
    b.plot(x, y, "o", color="#92400e", ms=3.5, mec="white", mew=0.5)
    for yr in (2005, 2007, 2010, 2024):
        b.annotate(str(yr), (x[yr], y[yr]), (-3, 3), textcoords="offset points", fontsize=6, ha="right")
    b.text(0.96, 0.05, f"r = {comma(rec['r_aod'])}", transform=b.transAxes, ha="right", fontsize=7)
    b.set_xlim(0.15, 1.08); b.set_ylim(-30, 1120); b.set_xlabel("AOD de MERRA-2"); b.set_ylabel("Horas de humo denso"); b.set_title("Ago–oct, 2001–2025"); panel(b, "b")
    rows = [("aod_only", "Mucho aerosol (AOD > 1)"), ("both", "Mucho aerosol y humo denso anotado"), ("seen_only", "Humo denso anotado (todos)")]
    for name, col, mk, off in [("Viru Viru", C["vv"], "^", 0.05), ("El Trompillo", C["tr"], "s", -0.17)]:
        for i, (key, label) in enumerate(rows):
            v = eff[name][key]
            c.text(-2.15, 2.27 - i, label, fontsize=6.5, va="center", zorder=5, bbox={"fc": "white", "ec": "none", "pad": 0.8})
            c.plot(v["ci"], [2 - i + off] * 2, color=col, lw=1.3); c.plot(v["diff"], 2 - i + off, mk, color=col, ms=5, mec="white", mew=0.5, label=name if i == 0 else None)
    c.axvline(0, color="#6b7280", lw=0.8); c.set_yticks([]); c.set_ylim(-0.75, 2.5); c.set_xlim(-2.2, 0.75); c.spines["left"].set_visible(False)
    c.set_xlabel("°C respecto de días limpios"); c.set_title("Efecto en la máxima"); c.legend(fontsize=6.3, loc="lower left", ncol=2, handletextpad=0.2, columnspacing=0.8); panel(c, "c")
    e.imshow(plt.imread(ROOT / "paper" / "assets" / "worldview_2024-09-07.jpg"), extent=[-65.5, -60.0, -19.5, -15.0]); e.plot(-63.18, -17.78, "o", mfc="none", mec="white", ms=9, mew=1.2)
    e.set_title("7 sep 2024, MODIS"); e.set_xlabel("Longitud (°)"); e.set_ylabel("Latitud (°)"); e.grid(False); e.tick_params(labelsize=6); panel(e, "d", -0.05)
    save(fig, "fig09_humo")


# ------------------------------------------------------------------ 10. September, every source
def fig_september():
    sp = pd.read_csv(RES / "september_tmax_anomaly.csv", index_col="year")
    bm = R["by_month_sources"]["t_max"]
    fig, (a, b) = plt.subplots(1, 2, figsize=(W, 2.6), gridspec_kw={"width_ratios": [1.6, 1]})
    style = {"ERA5": (C["ERA5"], "-", None), "CPC": (C["CPC"], "-", None), "MERRA-2": (C["MERRA-2"], "-", None),
             "El Trompillo": (C["tr"], "", "s"), "Viru Viru": (C["vv"], "", "^")}
    for k, (col, ls, mk) in style.items():
        s = sp[k]
        a.plot(s.index, s, ls, color=col, marker=mk, ms=3, lw=1, label=k)
        if s.notna().sum() > 15:
            sen_line(a, s, col, 0.9)
    a.set_ylim(-7, 6.2); a.axhline(0, color="#9ca3af", lw=0.6); a.set_xlim(1978, 2026); a.set_ylabel(f"Anomalía (°C) respecto de {BASE[0]}–{BASE[1]}")
    a.set_title("Máxima media de septiembre"); a.legend(ncol=3, fontsize=6.3, loc="upper left"); panel(a, "a")
    x = np.arange(12)
    for k, (col, ls, mk) in style.items():
        y = [t["slope"] if t else np.nan for t in bm[k]]
        b.plot(x, y, "-", color=col, marker=mk or "o", ms=2.5, lw=1, label=k)
    b.axhline(0, color="#9ca3af", lw=0.6); b.axvspan(7.5, 8.5, color="#fef3c7", lw=0, zorder=0)
    b.set_xticks(x, MONTHS); b.set_ylabel("°C por década"); b.set_title("Tendencia de la máxima, mes a mes"); panel(b, "b")
    fig.tight_layout()
    save(fig, "fig10_septiembre")


def main():
    for f in [fig_area, fig_climate, fig_temperature, fig_monthly_trends, fig_extremes, fig_water, fig_surazos, fig_validation, fig_smoke, fig_september]:
        f()


if __name__ == "__main__":
    main()
