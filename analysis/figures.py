"""
Static figures, the social preview and a LinkedIn carousel.

Reads web/data/analysis.json (run analysis.compute first) and writes:
    analysis/figures/*.png        figures (not versioned)
    analysis/linkedin/*.png       1080x1350 carousel slides (not versioned)
    web/assets/og-image.png       1200x630 link preview

    python -m analysis.figures

Colours follow the portal: categorical slots in fixed order, a blue<->red
diverging scale with a gray midpoint, hairline gray chrome.
"""

import json

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402
from matplotlib.colors import LinearSegmentedColormap  # noqa: E402
from matplotlib.ticker import FuncFormatter  # noqa: E402

from pipeline import config  # noqa: E402

FIG_DIR = config.ROOT / "analysis" / "figures"
LI_DIR = config.ROOT / "analysis" / "linkedin"
OG = config.ROOT / "web" / "assets" / "og-image.png"

INK, INK2, GRID, AXIS, SURFACE = "#191919", "#666666", "#e7e7e7", "#c2c2c2", "#ffffff"
S = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"]
DIVERGING = LinearSegmentedColormap.from_list(
    "div", ["#0f4a96", "#338ced", "#9dc8f7", "#efefef", "#f5aeae", "#ec4647", "#a8222a"])
MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"]
SOURCE = "Datos: Open-Meteo.com (ERA5/ERA5-Land, Copernicus) · clima-scz"


def fmt(x, d=1):
    return f"{x:,.{d}f}".replace(",", "X").replace(".", ",").replace("X", ".")


def signed(x, d=1):
    return ("+" if x > 0 else "−" if x < 0 else "±") + fmt(abs(x), d)


def style():
    plt.rcParams.update({
        "font.family": ["Segoe UI", "DejaVu Sans"],
        "font.size": 11, "text.color": INK, "axes.labelcolor": INK2,
        "axes.edgecolor": AXIS, "axes.linewidth": 0.8, "axes.spines.top": False, "axes.spines.right": False,
        "axes.spines.left": False, "xtick.color": INK2, "ytick.color": INK2, "xtick.major.size": 0,
        "ytick.major.size": 0, "axes.grid": True, "axes.grid.axis": "y", "grid.color": GRID, "grid.linewidth": 0.8,
        "axes.axisbelow": True, "figure.facecolor": SURFACE, "axes.facecolor": SURFACE, "savefig.facecolor": SURFACE,
        "legend.frameon": False,
    })


def header(fig, title, subtitle, y=0.95):
    fig.text(0.06, y, title, fontsize=17, fontweight="bold", ha="left", va="top")
    fig.text(0.06, y - 0.075, subtitle, fontsize=11, color=INK2, ha="left", va="top")


def footer(fig):
    fig.text(0.06, 0.025, SOURCE, fontsize=8.5, color=INK2, ha="left")


def es_axis(ax, decimals=1):
    """Spanish decimal comma on the y axis."""
    ax.yaxis.set_major_formatter(FuncFormatter(lambda x, _: fmt(x, decimals)))


def trend_line(ax, years, tr, **kw):
    ys = [tr["intercept"] + tr["slope"] * y for y in years]
    ax.plot(years, ys, color=INK2, lw=1.5, ls=(0, (6, 4)), **kw)


# ------------------------------------------------------------------ figures
def stripes(ax, a):
    w = a["warming"]
    years = w["annual"]["year"]
    anom = np.array(w["annual"]["t_mean"]) - w["baseline_mean"]["t_mean"]
    lim = np.abs(anom).max()
    ax.bar(years, np.ones(len(years)), width=1.0, color=DIVERGING((anom + lim) / (2 * lim)), linewidth=0)
    ax.set_xlim(years[0] - 0.5, years[-1] + 0.5)
    ax.set_ylim(0, 1)
    ax.axis("off")
    return years, anom


def fig_stripes(a):
    fig = plt.figure(figsize=(12, 4.6), dpi=150)
    header(fig, "Santa Cruz de la Sierra se calienta",
           f"Temperatura media de cada año, {a['years'][0]}–{a['years'][1]}, comparada con el promedio "
           f"{a['baseline'][0]}–{a['baseline'][1]}. Azul: más frío; rojo: más cálido.")
    ax = fig.add_axes([0.06, 0.16, 0.88, 0.58])
    years, _ = stripes(ax, a)
    for y in years:
        if y % 10 == 0 or y == years[-1] or (y == years[0] and y % 10 <= 6):
            fig.text(0.06 + 0.88 * (y - years[0] + 0.5) / len(years), 0.115, str(y), ha="center", fontsize=9, color=INK2)
    footer(fig)
    return fig


def fig_annual(a):
    w = a["warming"]
    years, tm, tr = w["annual"]["year"], w["annual"]["t_mean"], w["trend"]["t_mean"]
    fig, ax = plt.subplots(figsize=(10, 5.2), dpi=150)
    fig.subplots_adjust(left=0.08, right=0.96, top=0.78, bottom=0.12)
    header(fig, f"La temperatura media sube {fmt(tr['per_decade'], 2)} °C por década",
           f"Temperatura media anual, {years[0]}–{years[-1]}. Línea discontinua: tendencia (Theil-Sen, p = {fmt(tr['p'], 3)}).")
    ax.axhline(w["baseline_mean"]["t_mean"], color=AXIS, lw=1)
    ax.text(years[0], w["baseline_mean"]["t_mean"] + 0.04, f"promedio {a['baseline'][0]}–{a['baseline'][1]}", color=INK2, fontsize=9)
    ax.plot(years, tm, color=S[0], lw=2, marker="o", ms=4.5, mec=SURFACE, mew=1.5)
    trend_line(ax, years, tr)
    ax.set_ylabel("°C")
    es_axis(ax, 1)
    i = int(np.argmax(tm))
    ax.annotate(f"{years[i]}: {fmt(tm[i], 1)} °C", (years[i], tm[i]), xytext=(0, 10), textcoords="offset points",
                ha="center", fontsize=9, color=INK)
    footer(fig)
    return fig


def fig_warm_nights(a):
    ex = a["warming"]["extremes"]
    years, n, tr = ex["year"], ex["tn90p"], ex["trend"]["tn90p"]
    fig, ax = plt.subplots(figsize=(10, 5.2), dpi=150)
    fig.subplots_adjust(left=0.08, right=0.96, top=0.78, bottom=0.12)
    header(fig, f"Las noches cálidas pasaron de {fmt(ex['first_decade']['tn90p'], 0)} a {fmt(ex['last_decade']['tn90p'], 0)} por año",
           f"Noches con mínima sobre el percentil 90 de {a['baseline'][0]}–{a['baseline'][1]} para esa fecha "
           f"({ex['first_label']} frente a {ex['last_label']}).")
    ax.bar(years, n, width=0.7, color=S[1], linewidth=0)
    trend_line(ax, years, tr)
    ax.set_ylabel("noches por año")
    footer(fig)
    return fig


def fig_rain(a):
    r = a["rain"]
    fig, ax = plt.subplots(figsize=(10, 5.2), dpi=150)
    fig.subplots_adjust(left=0.08, right=0.96, top=0.78, bottom=0.12)
    header(fig, f"El {fmt(r['wet_share'] * 100, 0)} % de la lluvia cae entre noviembre y marzo",
           f"Lluvia de cada mes en un año normal ({a['baseline'][0]}–{a['baseline'][1]}). "
           f"Línea vertical: del 10 % de años más secos al 10 % más lluviosos.")
    x = np.arange(12)
    ax.bar(x, r["monthly_normal"], width=0.6, color=S[0], linewidth=0)
    ax.vlines(x, r["monthly_p10"], r["monthly_p90"], color=INK2, lw=1.5)
    ax.set_xticks(x, MONTHS)
    ax.set_ylabel("mm")
    footer(fig)
    return fig


def fig_surazos(a):
    s = a["surazos"]
    c = s["composite"]
    fig, ax = plt.subplots(figsize=(10, 5.2), dpi=150)
    fig.subplots_adjust(left=0.08, right=0.84, top=0.78, bottom=0.12)
    header(fig, f"Un surazo baja la temperatura media {fmt(s['mean_drop'], 1)} °C en pocos días",
           f"Promedio de los {s['count']} surazos detectados ({a['years'][0]}–{a['years'][1]}), "
           f"del día −3 al +6 respecto de su llegada.")
    x = c["offset"]
    for key, color, label in (("t_max", S[1], "máxima"), ("t_mean", S[0], "media"), ("t_min", S[2], "mínima")):
        ax.plot(x, c[key], color=color, lw=2, marker="o", ms=5, mec=SURFACE, mew=1.5)
        ax.text(x[-1] + 0.2, c[key][-1], label, color=INK, va="center", fontsize=10)
    ax.axvline(0, color=AXIS, lw=1)
    ax.set_xticks(x, [("llegada" if d == 0 else f"{d:+d}") for d in x])
    ax.set_ylabel("°C")
    footer(fig)
    return fig


def fig_validation(a):
    v = a["validation"]["stations"]["viru_viru"]["variables"]["t_mean"]
    tr = v["trend"]
    fig, ax = plt.subplots(figsize=(10, 5.2), dpi=150)
    fig.subplots_adjust(left=0.08, right=0.84, top=0.78, bottom=0.12)
    header(fig, f"El reanálisis y el termómetro del aeropuerto ven el mismo calentamiento",
           f"Anomalía anual de la temperatura media, solo días con dato en ambos (aeropuerto Viru Viru, NOAA GHCNh). "
           f"Tendencia: {signed(tr['era5_trend']['per_decade'], 2)} y {signed(tr['station_trend']['per_decade'], 2)} °C por década.")
    ax.plot(tr["year"], tr["era5"], color=S[0], lw=2, marker="o", ms=4.5, mec=SURFACE, mew=1.5)
    ax.plot(tr["year"], tr["station"], color=S[1], lw=2, marker="o", ms=4.5, mec=SURFACE, mew=1.5)
    ax.text(tr["year"][-1] + 0.5, tr["era5"][-1], "ERA5", color=INK, va="center", fontsize=10)
    ax.text(tr["year"][-1] + 0.5, tr["station"][-1], "estación", color=INK, va="center", fontsize=10)
    ax.axhline(0, color=AXIS, lw=1)
    ax.set_ylabel("°C")
    es_axis(ax, 1)
    footer(fig)
    return fig


# ------------------------------------------------------------------ social
def og_image(a):
    fig = plt.figure(figsize=(12, 6.3), dpi=100)
    fig.text(0.06, 0.86, "Clima SCZ", fontsize=20, color=INK2, fontweight="bold")
    fig.text(0.06, 0.74, "El clima de Santa Cruz de la Sierra, desde 1979", fontsize=30, fontweight="bold")
    fig.text(0.06, 0.66, "57 variables diarias · se actualiza cada día · explora, compara y analiza", fontsize=16, color=INK2)
    stripes(fig.add_axes([0.06, 0.12, 0.88, 0.44]), a)
    fig.text(0.06, 0.05, "Datos: Open-Meteo.com · ERA5/ERA5-Land (Copernicus)", fontsize=12, color=INK2)
    return fig


def slide(title, body, draw=None, kicker="Clima SCZ"):
    fig = plt.figure(figsize=(10.8, 13.5), dpi=100)
    fig.text(0.08, 0.93, kicker, fontsize=20, color=INK2, fontweight="bold")
    fig.text(0.08, 0.875, title, fontsize=40, fontweight="bold", va="top", wrap=True, linespacing=1.15)
    fig.text(0.08, 0.785 if len(title) <= 34 else 0.72, body, fontsize=21, color=INK2, va="top", wrap=True, linespacing=1.4)
    if draw:
        draw(fig)
    fig.text(0.08, 0.035, SOURCE, fontsize=13, color=INK2)
    return fig


def carousel(a):
    w, r, s, u = a["warming"], a["rain"], a["surazos"], a["sun"]
    tm = w["trend"]["t_mean"]
    ex = w["extremes"]
    slides = []

    def stripes_draw(fig):
        stripes(fig.add_axes([0.08, 0.12, 0.84, 0.42]), a)
        fig.text(0.08, 0.095, str(a["years"][0]), fontsize=15, color=INK2)
        fig.text(0.92, 0.095, str(a["years"][1]), fontsize=15, color=INK2, ha="right")

    slides.append(slide("¿Santa Cruz se está calentando?",
                        f"Analicé {a['years'][1] - a['years'][0] + 1} años de datos climáticos hora por hora\n"
                        "y armé un portal abierto para que cualquiera\npueda explorarlos.", stripes_draw))

    def annual_draw(fig):
        ax = fig.add_axes([0.1, 0.12, 0.84, 0.45])
        years = w["annual"]["year"]
        ax.plot(years, w["annual"]["t_mean"], color=S[0], lw=3, marker="o", ms=7, mec=SURFACE, mew=2)
        trend_line(ax, years, tm)
        ax.tick_params(labelsize=15)
        ax.set_ylabel("°C", fontsize=15)
        es_axis(ax, 1)

    slides.append(slide(f"Sí: {signed(tm['total'], 1)} °C desde {tm['from']}",
                        f"La temperatura media anual sube {fmt(tm['per_decade'], 2)} °C por década.\n"
                        f"El año más caluroso fue {w['hottest_years'][0]['year']}.", annual_draw))

    def nights_draw(fig):
        ax = fig.add_axes([0.1, 0.12, 0.84, 0.45])
        ax.bar(ex["year"], ex["tn90p"], width=0.7, color=S[1])
        trend_line(ax, ex["year"], ex["trend"]["tn90p"])
        ax.tick_params(labelsize=15)
        ax.set_ylabel("noches por año", fontsize=15)

    slides.append(slide(f"{fmt(ex['first_decade']['tn90p'], 0)} → {fmt(ex['last_decade']['tn90p'], 0)} noches cálidas",
                        f"por año, entre {ex['first_label']} y {ex['last_label']}.\n"
                        "Noche cálida: mínima entre el 10 % más alto\nde lo normal para esa fecha.", nights_draw))

    def rain_draw(fig):
        ax = fig.add_axes([0.1, 0.12, 0.84, 0.45])
        ax.bar(r["annual"]["year"], r["annual"]["total"], width=0.7, color=S[0])
        trend_line(ax, r["annual"]["year"], r["trend"])
        ax.tick_params(labelsize=15)
        ax.set_ylabel("mm por año", fontsize=15)

    rain_title = (f"Llueve {fmt(abs(r['trend']['total']), 0)} mm menos" if r["trend"]["significant"] and r["trend"]["total"] < 0
                  else f"{fmt(r['normal_total'], 0)} mm al año")
    slides.append(slide(rain_title,
                        f"que en {r['trend']['from']}, y la atmósfera pide más agua:\nla evapotranspiración sube "
                        f"{fmt(a['soil']['trend']['et0']['per_decade'], 0)} mm por década.\n"
                        f"El {fmt(r['wet_share'] * 100, 0)} % de la lluvia cae de noviembre a marzo.", rain_draw))

    def sur_draw(fig):
        ax = fig.add_axes([0.1, 0.12, 0.8, 0.45])
        c = s["composite"]
        ax.plot(c["offset"], c["t_mean"], color=S[0], lw=3, marker="o", ms=8, mec=SURFACE, mew=2)
        ax.axvline(0, color=AXIS, lw=1.2)
        ax.set_xticks(c["offset"], [("llega" if d == 0 else f"{d:+d}") for d in c["offset"]])
        ax.tick_params(labelsize=15)
        ax.set_ylabel("temperatura media (°C)", fontsize=15)
        es_axis(ax, 0)

    slides.append(slide(f"{fmt(s['mean_per_year'], 0)} surazos por año",
                        f"El viento gira al sur y la temperatura media\nbaja {fmt(s['mean_drop'], 1)} °C en pocos días. "
                        "La mayoría llega\nentre julio y septiembre.", sur_draw))

    if "validation" in a:
        viru = a["validation"]["stations"]["viru_viru"]["variables"]
        vm, vx = viru["t_mean"], viru["t_max"]

        def valid_draw(fig):
            ax = fig.add_axes([0.1, 0.1, 0.84, 0.3])
            tr = vm["trend"]
            ax.plot(tr["year"], tr["era5"], color=S[0], lw=3, marker="o", ms=6, mec=SURFACE, mew=1.5)
            ax.plot(tr["year"], tr["station"], color=S[1], lw=3, marker="o", ms=6, mec=SURFACE, mew=1.5)
            ax.axhline(0, color=AXIS, lw=1)
            ax.tick_params(labelsize=15)
            ax.set_ylabel("anomalía (°C)", fontsize=15)
            es_axis(ax, 1)
            ax.legend(["modelo (ERA5)", "estación"], fontsize=15, loc="upper left")
        slides.append(slide("¿Y se puede confiar?",
                            f"Lo comparé con el termómetro del aeropuerto\nViru Viru: {fmt(vm['n_days'], 0)} días.\n\n"
                            f"Correlación diaria: {fmt(vm['r'], 2)}. Calentamiento:\n"
                            f"{signed(vm['trend']['era5_trend']['per_decade'], 2)} °C/década en el modelo, "
                            f"{signed(vm['trend']['station_trend']['per_decade'], 2)} en la estación.\n\n"
                            f"Pero las máximas del modelo son {fmt(abs(vx['bias']), 1)} °C más bajas:\n"
                            "por eso uso umbrales relativos, no fijos.", valid_draw))

    slides.append(slide("Explóralo tú",
                        "57 variables, de 1979 a hoy, actualizadas\ncada mañana de forma automática.\n\n"
                        "Correlaciones, comparar años, umbrales,\nrosa de vientos y más, sin programar.\n\n"
                        "Link en los comentarios.", stripes_draw))
    return slides


def main():
    style()
    a = json.loads((config.WEB_DATA_DIR / "analysis.json").read_text(encoding="utf-8"))
    FIG_DIR.mkdir(parents=True, exist_ok=True)
    LI_DIR.mkdir(parents=True, exist_ok=True)

    figures = {"calentamiento_barras.png": fig_stripes, "temperatura_anual.png": fig_annual,
               "noches_calidas.png": fig_warm_nights, "lluvia_mensual.png": fig_rain, "surazos.png": fig_surazos}
    if "validation" in a:
        figures["validacion_estacion.png"] = fig_validation
    for name, make in figures.items():
        fig = make(a)
        fig.savefig(FIG_DIR / name)
        plt.close(fig)
        print(f"[OK] analysis/figures/{name}")

    fig = og_image(a)
    fig.savefig(OG)
    plt.close(fig)
    print("[OK] web/assets/og-image.png")

    for k, fig in enumerate(carousel(a), start=1):
        fig.savefig(LI_DIR / f"{k:02d}.png")
        plt.close(fig)
    print(f"[OK] analysis/linkedin/: {k} slides")

    # LinkedIn takes carousels as a PDF document, one slide per page.
    from PIL import Image
    pages = [Image.open(LI_DIR / f"{i:02d}.png").convert("RGB") for i in range(1, k + 1)]
    pages[0].save(LI_DIR / "carrusel.pdf", save_all=True, append_images=pages[1:], resolution=100)
    print("[OK] analysis/linkedin/carrusel.pdf")


if __name__ == "__main__":
    main()
