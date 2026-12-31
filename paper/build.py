"""
The manuscript: text, tables and figures, with every number taken from paper/results.

    python -m paper.build      # -> paper/output/manuscrito.html and manuscrito.pdf

ZENODO is filled in once the release with the data and the code has its DOI.
"""

import json
import re
from datetime import date
from pathlib import Path

from paper.analysis import ROOT

RES = ROOT / "paper" / "results"
OUTDIR = ROOT / "paper" / "output"
R = json.load(open(RES / "results.json", encoding="utf-8"))

AUTHOR = "Leonardo Durán Cuenca"
ORCID = "0009-0001-1608-5788"
AFFIL = "Investigador independiente, Santa Cruz de la Sierra, Bolivia"
EMAIL = "leonardodurancuenca@gmail.com"
ZENODO = "[DOI de Zenodo, se asigna al publicar la versión 1.0]"


# ------------------------------------------------------------------ number formatting (Spanish)
def num(x, d=1, sign=False):
    if round(x, d) == 0:   # no "−0,00"
        x, sign = 0.0, False
    s = f"{x:+.{d}f}" if sign else f"{x:.{d}f}"
    return s.replace("-", "−").replace(".", ",")


def big(n):
    return f"{int(n):,}".replace(",", "\u202f")


def pv(p):
    return "p &lt; 0,001" if p < 0.001 else f"p = {num(p, 3)}"


def tr(t, unit="°C", d=2):
    """A trend inside brackets, with its sign: "+40 mm por década; IC 95 %: −65 a +152; p = 0,376"."""
    return f"{num(t['slope'], d, True)} {unit} por década; IC 95 %: {num(t['lo'], d, True)} a {num(t['hi'], d, True)}; {pv(t['p_hr'])}"


def rise(t, unit="°C", d=2):
    """The same trend after a verb that already says it goes up: no plus sign."""
    return f"{num(t['slope'], d)} {unit} por década (IC 95 %: {num(t['lo'], d)} a {num(t['hi'], d)}; {pv(t['p_hr'])})"


def es_date(iso):
    y, m, d = iso.split("-")
    return f"{int(d)} de {['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'][int(m) - 1]} de {y}"


def fall(t, unit, d=1):
    """The same trend after a verb that already says it goes down: no minus sign, interval from small to large."""
    return f"{num(-t['slope'], d)} {unit} por década (IC 95 %: {num(-t['hi'], d)} a {num(-t['lo'], d)}; {pv(t['p_hr'])})"


def doy_date(days_from_july):
    months = ["jul", "ago", "sep", "oct", "nov", "dic", "ene", "feb", "mar", "abr", "may", "jun"]
    lengths = [31, 31, 30, 31, 30, 31, 31, 28, 31, 30, 31, 30]
    d = int(round(days_from_july))
    for m, n in zip(months, lengths):
        if d < n:
            return f"{d + 1} {m}"
        d -= n
    return "30 jun"


T = R["trends"]
E = R["extremes"]
C = R["climate"]
S = R["surazos"]
VV, ET = R["validation"]["Viru Viru"], R["validation"]["El Trompillo"]
OM, OX, BA = R["official_mean"], R["official_maximum"], R["between_airports"]
TH = R["thermometer"]
M = R["multi_dataset"]
RS = R["rainy_season"]
RN = R["rain"]
RP = RN["sources"]
INE = RN["ine"]
SR, SE = R["smoke_record"], R["smoke_effect"]
EN = R["enso"]
MT = R["monthly_trends"]
BM = R["by_month_sources"]["t_max"]
SEPT = R["september_decades"]
AIR = R["airports"]
SOURCES = ["ERA5", "CPC", "MERRA-2", "Viru Viru", "El Trompillo"]
sep_slopes = {k: BM[k][8]["slope"] for k in SOURCES}


# ------------------------------------------------------------------ tables
def table(caption, head, rows, note="", cls=""):
    h = "".join(f"<th>{c}</th>" for c in head)
    b = "".join("<tr>" + "".join(f"<td>{c}</td>" for c in r) + "</tr>" for r in rows)
    return f'<figure class="table {cls}"><figcaption>{caption}</figcaption><table><thead><tr>{h}</tr></thead><tbody>{b}</tbody></table>' + (f'<p class="tnote">{note}</p>' if note else "") + "</figure>"


def cell(t, d=2):
    if not t:
        return "—"
    s = num(t["slope"], d, True)
    return f"<b>{s}</b>" if t["sig"] else s


def table_sources():
    rows = [
        ["ERA5 / ERA5-Land (vía Open-Meteo)", "Reanálisis", "0,25° / 0,1°; horario", "1979–2025", f"{R['n_variables']} variables diarias", "Hersbach et al. (2020); Muñoz-Sabater et al. (2021); Zippenfenig (2023)"],
        ["Viru Viru (OMM 85244)", "Aeropuerto, reportes horarios", "Puntual (17,64° S; 63,14° O; 373 m)", "1985–2025", "Temperatura, humedad, lluvia, visibilidad, humo", "Menne et al. (2023)"],
        ["El Trompillo (OMM 85245)", "Aeropuerto, reportes horarios", "Puntual (17,81° S; 63,17° O; 418 m)", "1979–2025", "Temperatura máxima, lluvia, visibilidad, humo", "Menne et al. (2023)"],
        ["Pluviómetro oficial (SENAMHI, publicado por el INE)", "Estación El Trompillo", "Puntual; mensual", "1990–2025", "Precipitación, temperatura media", "INE (2026)"],
        ["GPCC Full Data v2020", "Análisis de pluviómetros", "0,5°; mensual", "1979–2019", "Precipitación", "Schneider et al. (2020)"],
        ["CPC (NOAA)", "Análisis de pluviómetros y termómetros", "0,5°; diario", "1979–2025", "Precipitación, temperaturas máxima y mínima", "Chen et al. (2008)"],
        ["MERRA-2 (vía NASA POWER)", "Reanálisis", "0,5° × 0,625°; diario", "1981–2025", "Temperaturas, precipitación corregida, AOD", "Gelaro et al. (2017); Reichle et al. (2017)"],
        ["ONI (NOAA CPC)", "Índice El Niño–Oscilación del Sur", "Trimestral", "1979–2025", "Anomalía de TSM en Niño 3.4", "—"],
        ["Prensa boliviana y SENAMHI", "Eventos documentados", "Puntual", "2010–2025", "Récords, lluvias intensas, ráfagas, frentes fríos", "Tabla 7"],
    ]
    return table("Tabla 1. Fuentes de datos.", ["Fuente", "Tipo", "Resolución", "Periodo", "Variables usadas", "Referencia"], rows, cls="small")


def table_trends():
    names = [("t_mean", "Temperatura media (°C)", 2), ("t_max", "Temperatura máxima (°C)", 2), ("t_min", "Temperatura mínima (°C)", 2),
             ("dtr", "Amplitud térmica diaria (°C)", 2), ("p_sum", "Precipitación (mm)", 1), ("et0", "ET<sub>0</sub> FAO-56 (mm)", 1),
             ("wbal", "P − ET<sub>0</sub> (mm)", 1), ("rh", "Humedad relativa (%)", 2), ("vpd", "Déficit de presión de vapor (kPa)", 3),
             ("cloud", "Nubosidad total (%)", 2), ("sw", "Radiación solar (kWh m<sup>−2</sup> día<sup>−1</sup>)", 3), ("dewpoint", "Punto de rocío (°C)", 2),
             ("wind", "Viento a 10 m (km/h)", 2), ("sm_28_100", "Humedad del suelo 28–100 cm (m<sup>3</sup> m<sup>−3</sup>)", 3)]
    rows = []
    for k, label, d in names:
        v = T[k]
        rows.append([label] + [cell(v.get(s), d) for s in ["annual", "DJF", "MAM", "JJA", "SON"]])
    return table("Tabla 2. Tendencias de ERA5 por década, 1979–2025 (pendiente de Theil–Sen). En negrita, las significativas con la prueba de Mann–Kendall corregida por autocorrelación (Hamed y Rao, 1998; p &lt; 0,05). Las variables acumuladas son totales del periodo; las demás, promedios. La baja de la precipitación no se confirma con los pluviómetros (Tabla 4).",
                 ["Variable", "Anual", "DJF", "MAM", "JJA", "SON"], rows)


def table_extremes():
    spec = [("TX90p", "Días con Tmáx sobre el percentil 90 del día (%)", 1), ("TN90p", "Noches con Tmín sobre el percentil 90 (%)", 1),
            ("TX10p", "Días con Tmáx bajo el percentil 10 (%)", 1), ("TN10p", "Noches con Tmín bajo el percentil 10 (%)", 1),
            ("WSDI", "Días en rachas cálidas de 6 días o más", 1), ("CSDI", "Días en rachas frías de 6 días o más", 1),
            ("TXx", "Máxima más alta del año (°C)", 1), ("TNx", "Mínima más alta del año (°C)", 1), ("TNn", "Mínima más baja del año (°C)", 1),
            ("TX35", "Días con Tmáx ≥ 35 °C", 1), ("TR22", "Noches con Tmín > 22 °C", 1), ("TN15", "Noches con Tmín &lt; 15 °C", 1),
            ("PRCPTOT", "Lluvia en días húmedos (mm)", 0), ("wet_days", "Días con lluvia ≥ 1 mm", 1), ("R10mm", "Días con lluvia ≥ 10 mm", 1),
            ("R20mm", "Días con lluvia ≥ 20 mm", 1), ("Rx1day", "Máxima lluvia en un día (mm)", 1), ("Rx5day", "Máxima lluvia en 5 días (mm)", 1),
            ("SDII", "Intensidad media en días húmedos (mm/día)", 2), ("CDD", "Racha seca más larga (días)", 1), ("R95pTOT", f"Lluvia de días sobre el percentil 95 ({num(E['R95_threshold_mm'], 1)} mm)", 0)]
    show = lambda v, d: big(round(v)) if v >= 1000 else num(v, d)
    rows = [[{'wet_days': 'R1mm'}.get(k, k), label] + [show(E[k][w], d) for w in ("first10", "base", "last10")] + [cell(E[k]["trend"], 2)] for k, label, d in spec]
    return table("Tabla 3. Índices de extremos (ETCCDI y umbrales locales) a partir de ERA5. Promedios por periodo y tendencia por década (en negrita si p &lt; 0,05 con la corrección de Hamed y Rao). Los índices de percentil usan una ventana de 5 días centrada en cada fecha y el bootstrap de Zhang et al. (2005) dentro de 1991–2020. Los días de 35 °C o más y las noches sobre 22 °C medidos en Viru Viru están en la Sección 5.2.",
                 ["Índice", "Definición", "1979–1988", "1991–2020", "2016–2025", "Tendencia/década"], rows, cls="small")


def table_rain():
    kind = {"INE": ("Pluviómetro oficial (INE)", "Un pluviómetro"), "GPCC": ("GPCC", "Pluviómetros interpolados"), "CPC": ("CPC", "Pluviómetros interpolados"),
            "MERRA-2": ("MERRA-2", "Reanálisis, corregido con el CPC"), "ERA5": ("ERA5", "Reanálisis, sin pluviómetros")}
    rows = []
    for k, (label, what) in kind.items():
        v = RP[k]
        full = cell(v["trend"], 0) + f" ({v['from']}–{v['to']})" if k != "INE" else "—"
        since = cell(v["trend_since_1990"], 0) + (" (hasta 2019)" if k == "GPCC" else "")
        rows.append([label, what] + ["—" if p is None else big(p) for p in v["periods"]] + [full, since, "—" if k == "INE" else num(v["r_monthly_ine"], 2)])
    return table("Tabla 4. Precipitación anual media por periodo (mm) y tendencias por década (mm; en negrita si p &lt; 0,05, Hamed y Rao) según cada fuente, y correlación de sus anomalías mensuales con las del pluviómetro oficial. El primer periodo de MERRA-2 empieza en 1981.",
                 ["Fuente", "Tipo"] + [f"{a}–{b}" for a, b in RN["periods"]] + ["Tendencia, serie completa", "Tendencia desde 1990", "r mensual"], rows, cls="small")


def table_validation():
    rows = []
    brk = lambda b: f"{b['year']} (<b>{pv(b['p'])}</b>)" if b["p"] < 0.05 else f"no ({pv(b['p'])})"
    for label, V, k, name, d in [("Viru Viru", VV, "t_max", "Máxima (°C)", 2), ("Viru Viru", VV, "t_min", "Mínima (°C)", 2), ("Viru Viru", VV, "t_mean", "Media (°C)", 2),
                                 ("Viru Viru", VV, "rh_mean", "Humedad relativa (%)", 1), ("Viru Viru", VV, "vpd_mean", "Déficit de vapor (kPa)", 3), ("El Trompillo", ET, "t_max", "Máxima (°C)", 2)]:
        v = V[k]
        t = v["trend"]
        rows.append([label, name, big(v["n"]) + " d", num(v["bias"], d, True), num(v["rmse"], d), num(v["r"], 2), num(v["r_anom"], 2),
                     f"{t['first']}–{t['last']} ({t['years']})", cell(t["era"], d), cell(t["sta"], d), brk(t["break"])])
    t = OM["trend"]
    rows.append(["El Trompillo", "Media oficial, INE (°C)", f"{OM['n_months']} meses", num(OM["bias"], 2, True), "—", "—", num(OM["r_anom"], 2),
                 f"{t['first']}–{t['last']} ({t['years']})", cell(t["era"], 2), cell(t["sta"], 2), brk(t["break"])])
    return table("Tabla 5. ERA5 frente a las mediciones. Datos: días (d) o meses comparados; sesgo: ERA5 − estación; r_anom: correlación sin el ciclo anual de cada serie; tendencias por década de las anomalías anuales, calculadas en los mismos días en ambas fuentes (años con al menos 200 días comparables; en negrita si p &lt; 0,05, Hamed y Rao); quiebre: prueba de Pettitt sobre la diferencia anual entre la estación y ERA5.",
                 ["Estación", "Variable", "Datos", "Sesgo", "RMSE", "r", "r_anom", "Años de tendencia", "ERA5", "Estación", "Quiebre"], rows, cls="small whole")


def table_sources_trends():
    rows = []
    for var, label in [("t_mean", "Temperatura media (°C)"), ("t_max", "Temperatura máxima (°C)"), ("t_min", "Temperatura mínima (°C)")]:
        r = [label] + [cell(M[var][s]["trend"], 2) for s in ["ERA5", "CPC", "MERRA-2"]]
        r.append(num(M[var]["CPC"]["r_vs_era5"], 2) + " / " + num(M[var]["MERRA-2"]["r_vs_era5"], 2))
        rows.append(r)
    rows.append(["Máxima de septiembre (°C)"] + [cell(BM[s][8], 2) for s in ["ERA5", "CPC", "MERRA-2"]] + ["—"])
    return table("Tabla 6. Tendencias de la temperatura por década en 1981–2025 según ERA5, CPC y MERRA-2 (en negrita si p &lt; 0,05, Hamed y Rao) y correlación de las series anuales con ERA5 (CPC / MERRA-2). La máxima de septiembre se calcula desde 1979 en ERA5 y CPC. Las tendencias medidas están en la Tabla 5, y las de la lluvia, en la Tabla 4.",
                 ["Variable", "ERA5", "CPC", "MERRA-2", "r con ERA5"], rows)


def table_events():
    rows = []
    def both(day, near):
        if day is None and near is None:
            return "—"
        return f"{'—' if day is None else num(day, 1)}" + (f" ({num(near, 1)})" if near is not None and near != day else "")
    for e in R["events"]:
        rows.append([e["date"], e["event"], f"{num(e['reported'], 1)} {e['unit']}", both(e["era5_day"], e["era5_near"]), both(e["Viru Viru_day"], e["Viru Viru_near"]),
                     both(e["El Trompillo_day"], e["El Trompillo_near"]), e["source"]])
    return table("Tabla 7. Eventos documentados en la ciudad por la prensa y SENAMHI, frente a ERA5 y a los reportes horarios de los aeropuertos: valor del día y, entre paréntesis si es distinto, el más extremo entre el día anterior y el siguiente. La lluvia de los aeropuertos va de las 8 h del día indicado a las 8 h del siguiente y falta en el archivo entre 2009 y 2018. SENAMHI informa el mes de los récords; el día proviene de los reportes.",
                 ["Fecha", "Evento", "Reportado", "ERA5", "Viru Viru", "El Trompillo", "Fuente"], rows, cls="small events")


def fig(n, name, caption):
    return f'<figure class="fig"><img src="../figures/{name}.png" alt=""><figcaption><b>Figura {n}.</b> {caption}</figcaption></figure>'


# ------------------------------------------------------------------ text
def en(x, d=2, sign=False):
    return (f"{x:+.{d}f}" if sign else f"{x:.{d}f}").replace("-", "−")


def body():
    tm, tx, tn = T["t_mean"]["annual"], T["t_max"]["annual"], T["t_min"]["annual"]
    p, et0, wbal = T["p_sum"]["annual"], T["et0"]["annual"], T["wbal"]["annual"]
    pet = R["pettitt"]
    sept_tx, sept_tn = MT["t_max"][8], MT["t_min"][8]
    sep_range = (min(sep_slopes.values()), max(sep_slopes.values()))
    own_trend = {**{k: M["t_max"][k]["trend"]["slope"] for k in ("ERA5", "CPC", "MERRA-2")}, "Viru Viru": VV["t_max"]["trend"]["sta"]["slope"], "El Trompillo": ET["t_max"]["trend"]["sta"]["slope"]}
    ratio = [sep_slopes[k] / own_trend[k] for k in SOURCES]
    dec = R["decades"]
    sc, big5 = S["station_check"], S["strongest"][:4]
    vm, vx, vn = VV["t_mean"]["trend"], VV["t_max"]["trend"], VV["t_min"]["trend"]
    d35, d37, n22 = TH["days35"], TH["days37"], TH["nights22"]
    bet, brk, seg = ET["t_max"]["trend"], ET["t_max"]["trend"]["break"], ET["t_max"]["trend"]["segments"]
    om, alone = OM["trend"], BA["without_1997_98"]
    readings = AIR["Viru Viru"]["readings"] + AIR["El Trompillo"]["readings"]
    rh9, vpd9 = R["by_month_sources"]["rh_mean"], R["by_month_sources"]["vpd_mean"]
    gauge = RP["INE"]["trend"]
    cpc_break, gpcc_break = RP["CPC"]["break_vs_ine"], RP["GPCC"]["break_vs_ine"]
    share = [e / i for e, i in zip(RP["ERA5"]["periods"][1:], RP["INE"]["periods"][1:])]
    vg = RN["viru_viru"]
    n_gauges = RN["cpc_gauges"]["means"]
    old = RN["since_1980s"]
    cpc_rs, m2_rs, era_rs, vv_rs = RS["CPC"], RS["MERRA-2"], RS["ERA5"], RS["Viru Viru"]
    sv, st = SE["Viru Viru"], SE["El Trompillo"]
    down = lambda c: f"{num(-c['diff'], 2)} °C (IC 95 %: {num(-c['ci'][1], 2)} a {num(-c['ci'][0], 2)})"
    hours = SR["annual"]["hours"]
    top = SR["top"]
    storms = [e["era5_near"] / e["reported"] for e in R["events"] if e["var"] == "rain"]
    fronts = [e["era5_day"] - e["Viru Viru_day"] for e in R["events"] if e["var"] == "t_min"]
    record = next(e for e in R["events"] if e["event"] == "Récord absoluto, Viru Viru")
    gust = next(e for e in R["events"] if e["var"] == "gust")
    rain25 = R["events"][-1]
    assert len(storms) == 6 and rain25["date"] == "2025-10-25"
    noted = SR["noted_beyond_5km"]
    vv_normal = {k: sum(v) / 12 for k, v in R["measured_normals"].items()}

    abstract = f"""
<section class="abstract"><h2>Resumen</h2>
<p>Santa Cruz de la Sierra, la ciudad más poblada de Bolivia, está en la transición entre la Amazonía, el bosque chiquitano y el Chaco, y carece de un diagnóstico climático reciente y verificable. Se analizan 47 años (1979–2025) de datos diarios del reanálisis ERA5/ERA5-Land y se contrastan con {big(readings)} lecturas horarias de los dos aeropuertos de la ciudad, con el pluviómetro oficial y con otras tres fuentes (CPC, GPCC y MERRA-2). La temperatura media subió {num(tm['slope'], 2)} °C por década ({num(tm['change'], 1)} °C en el periodo), la máxima {num(tx['slope'], 2)} °C y la mínima {num(tn['slope'], 2)} °C. Los termómetros de Viru Viru lo confirman: desde {vm['first']} su temperatura media subió {num(vm['sta']['slope'], 2)} °C por década, y la de ERA5, en los mismos días, {num(vm['era']['slope'], 2)} °C. El calentamiento se concentra al final de la estación seca: la máxima media de septiembre aumentó entre {num(sep_range[0], 1)} y {num(sep_range[1], 1)} °C por década según la fuente, con un aire cada vez más seco. Los días de 35 °C o más medidos en Viru Viru pasaron de {num(d35['first']['measured'], 0)} por año en {d35['first']['from']}–{d35['first']['to']} a {num(d35['last']['measured'], 0)} en 2016–2025. En cambio, la disminución de la lluvia que muestra ERA5 ({num(-p['slope'], 0)} mm por década) no se confirma con los pluviómetros: ni la serie oficial (1990–2025) ni el GPCC (1979–2019) tienen una tendencia significativa, y el atraso del inicio de las lluvias que sugieren otras fuentes no es concluyente. Los observadores de Viru Viru anotaron en promedio {num(sum(hours) / len(hours), 0)} horas de humo denso por año entre 1985 y 2025, sin tendencia y con grandes diferencias entre años; en los días de humo más espeso, la máxima de los aeropuertos queda cerca de {num(-(sv['both']['diff'] + st['both']['diff']) / 2, 0)} °C por debajo de lo que indica ERA5, que no representa el humo de cada incendio. Se identifican en promedio {num(S['per_year_mean'], 1)} surazos por año, sin cambio significativo. ERA5 es una base adecuada para seguir la temperatura de la ciudad, pero no las tendencias de su lluvia. Los datos y el código son abiertos y se actualizan a diario en un portal público.</p>
<p class="kw"><b>Palabras clave:</b> cambio climático; reanálisis ERA5; tendencias; extremos de temperatura; precipitación; humo de incendios; surazos; Bolivia.</p>
</section>
<section class="abstract en" lang="en"><h2>Abstract</h2>
<p>Santa Cruz de la Sierra, Bolivia's most populous city, lies at the transition between Amazonia, the Chiquitano dry forest and the Chaco, and lacks a recent, verifiable climate assessment. We analyse 47 years (1979–2025) of daily ERA5/ERA5-Land reanalysis data and check them against {readings:,} hourly readings from the city's two airports, the official rain gauge and three other sources (CPC, GPCC and MERRA-2). Mean temperature rose by {en(tm['slope'])} °C per decade ({en(tm['change'], 1)} °C over the period), maximum temperature by {en(tx['slope'])} °C and minimum temperature by {en(tn['slope'])} °C. The thermometers at Viru Viru airport confirm it: since {vm['first']} its mean temperature has risen by {en(vm['sta']['slope'])} °C per decade, against {en(vm['era']['slope'])} °C in ERA5 over the same days. Warming is concentrated at the end of the dry season: mean September maximum temperature increased by {en(sep_range[0], 1)}–{en(sep_range[1], 1)} °C per decade depending on the source, with increasingly dry air. Days of 35 °C or more measured at Viru Viru rose from {en(d35['first']['measured'], 0)} per year in {d35['first']['from']}–{d35['first']['to']} to {en(d35['last']['measured'], 0)} in 2016–2025. By contrast, the decrease in rainfall shown by ERA5 ({en(-p['slope'], 0)} mm per decade) is not confirmed by rain gauges: neither the official series (1990–2025) nor GPCC (1979–2019) has a significant trend, and the later onset of the rainy season suggested by other sources is inconclusive. Observers at Viru Viru recorded on average {en(sum(hours) / len(hours), 0)} hours of dense smoke per year between 1985 and 2025, with no trend and large differences between years; on the days of thickest smoke, the airports' maximum temperature is about {en(-(sv['both']['diff'] + st['both']['diff']) / 2, 0)} °C lower than ERA5 suggests, as the reanalysis does not represent the smoke of individual fires. Cold surges ("surazos") average {en(S['per_year_mean'], 1)} per year with no significant change. ERA5 is a sound basis for tracking the city's temperature, but not its rainfall trends. Data and code are open and updated daily in a public portal.</p>
<p class="kw"><b>Keywords:</b> climate change; ERA5 reanalysis; trends; temperature extremes; rainfall; wildfire smoke; cold surges; Bolivia.</p>
</section>"""

    intro = f"""
<h2>1. Introducción</h2>
<p>Las tierras bajas del oriente boliviano se calientan en un contexto regional de cambios bien documentados: aumento de los extremos cálidos en Sudamérica (Skansi et al., 2013; Seneviratne et al., 2021), prolongación de la estación seca en el sur de la Amazonía (Fu et al., 2013; Arias et al., 2015) y una deforestación extensa, concentrada en el departamento de Santa Cruz (Killeen et al., 2007; Müller et al., 2012). En la ciudad de Santa Cruz de la Sierra, la más poblada del país, estos cambios se perciben en temporadas de calor récord, en episodios de humo que cierran aeropuertos y escuelas, y en el contraste con los surazos, irrupciones de aire frío del sur (Garreaud, 2000; Espinoza et al., 2013) que pueden bajar la temperatura media más de 10 °C en pocos días.</p>
<p>Sin embargo, el diagnóstico cuantitativo del clima de la ciudad es escaso y fragmentario. El estudio de referencia para Bolivia (Seiler et al., 2013) usa estaciones homogeneizadas de 1960–2009 y estima un calentamiento nacional de unos 0,1 °C por década, sin detallar la ciudad. Un informe reciente (Colque et al., 2023) estima en el punto de El Trompillo un aumento de 0,9 °C y una caída de la lluvia del 24 % entre 1981–1990 y 2011–2022, con datos de NASA POWER y sin contraste con mediciones. La isla de calor urbana se ha estudiado con temperatura de superficie satelital (Hinojosa Guzmán et al., 2021), y la única climatología local de surazos data de 1989 (Ronchail, 1989). La validación de reanálisis en Bolivia se limita a la precipitación mensual de ERA5-Land (Salazar et al., 2025), mientras que las series de estaciones de la región tienen problemas de calidad conocidos (Hunziker et al., 2017).</p>
<p>Los reanálisis globales como ERA5 (Hersbach et al., 2020) ofrecen series horarias completas desde 1979 en cualquier punto, pero su uso local requiere verificar que reproducen tanto el clima medio como sus cambios. Este trabajo tiene cuatro objetivos: (i) cuantificar las tendencias 1979–2025 de la temperatura, sus extremos, la precipitación, el balance hídrico y los surazos en Santa Cruz de la Sierra a partir de ERA5/ERA5-Land; (ii) comprobar cuáles de esas tendencias se confirman con lo medido en la ciudad (las lecturas horarias de sus dos aeropuertos y el pluviómetro oficial) y con otras fuentes (CPC, GPCC y MERRA-2), y detectar inhomogeneidades en las series medidas; (iii) reconstruir la historia del humo de incendios con las anotaciones de los observadores y evaluar su efecto sobre la temperatura, ausente en ERA5; y (iv) poner los datos y el código a disposición pública en un portal que se actualiza a diario.</p>"""

    area = f"""
<h2>2. Área de estudio</h2>
<p>Santa Cruz de la Sierra (17,78° S; 63,18° O; unos 420 m s. n. m.) se ubica en la llanura al este de los Andes, a orillas del río Piraí (Figura 1). Su clima es tropical, con una estación lluviosa de noviembre a marzo, que concentra el {num(INE['share_NDJFM'] * 100, 0)} % de los {big(INE['normal'])} mm anuales que midió el pluviómetro oficial en 1991–2020, y una estación seca de mayo a septiembre (Figura 2). En el mismo periodo, la temperatura media fue de {num(vv_normal['t_mean'], 1)} °C en el aeropuerto de Viru Viru, con máximas medias de {num(vv_normal['t_max'], 1)} °C y mínimas de {num(vv_normal['t_min'], 1)} °C. El viento sopla del sector norte el {num(C['wind_from_north'] * 100, 0)} % de los días, alimentado por el chorro de bajo nivel al este de los Andes (Marengo et al., 2012), y del sector sur el {num(C['wind_from_south'] * 100, 0)} %, sobre todo con los frentes fríos del invierno austral.</p>
<p>La ciudad tiene dos aeropuertos con observadores meteorológicos: El Trompillo, dentro de la mancha urbana y a 3,4 km del punto analizado, que cierra de noche desde 1984, y Viru Viru, el aeropuerto internacional, 16 km al norte, en un entorno menos urbanizado, abierto las 24 horas desde julio de 1984.</p>
{fig(1, "fig01_area", "Área de estudio. (a) Ubicación de Santa Cruz de la Sierra. (b) Celdas de cada fuente de datos alrededor del punto analizado, mancha urbana (Natural Earth) y aeropuertos de El Trompillo y Viru Viru.")}
{fig(2, "fig02_climatologia", "Ciclo anual de referencia, 1991–2020. (a) Precipitación mensual según ERA5, CPC y MERRA-2 y según el pluviómetro oficial. (b) Temperaturas máxima, media y mínima de ERA5 (líneas) y medidas en Viru Viru (círculos).")}"""

    data = f"""
<h2>3. Datos</h2>
{table_sources()}
<p><b>Reanálisis ERA5/ERA5-Land.</b> La serie principal proviene de ERA5 (Hersbach et al., 2020) y de su versión de superficie ERA5-Land (Muñoz-Sabater et al., 2021), combinadas por la API de Open-Meteo (Zippenfenig, 2023), que usa ERA5-Land (0,1°) donde está disponible y ERA5 (0,25°) en el resto de las variables. Se descargaron valores horarios para el punto 17,7833° S, 63,1833° O desde el 1 de enero de 1979, y se agregaron a días locales (UTC−4) con {R['n_variables']} variables: temperaturas, humedad, precipitación, viento, presión, nubosidad, radiación, temperatura y humedad del suelo y evapotranspiración de referencia FAO-56 (Allen et al., 1998), entre otras. Las cantidades acumuladas que Open-Meteo asigna al final de cada hora se atribuyeron a la hora anterior antes de agrupar por día, y solo se conservaron días con sus 24 horas. El análisis usa los {big(R['n_days'])} días de 1979–2025. La temperatura a 2 m de ERA5 incorpora reportes de estaciones de superficie (Simmons et al., 2021), que pueden incluir los de estos aeropuertos, por lo que no es del todo independiente de ellos. Su precipitación, en cambio, la calcula el modelo, sin usar los pluviómetros de la región (Hersbach et al., 2020).</p>
<p><b>Aeropuertos.</b> Se usaron los reportes horarios de los dos aeropuertos del archivo GHCNh de la NOAA (Menne et al., 2023): temperatura, humedad, viento, visibilidad, lluvia y las anotaciones del observador sobre humo, niebla y tormentas. Son {big(AIR['Viru Viru']['readings'])} lecturas de temperatura de Viru Viru desde julio de 1984 y {big(AIR['El Trompillo']['readings'])} de El Trompillo desde 1979. Se descartaron las lecturas que la NOAA marca como sospechosas, salvo las que difieren menos de 5 °C de la anterior y de la siguiente: el control automático marca lo que es raro para el lugar y, junto con los errores de tipeo, marca los récords, como toda la tarde del 22 de octubre de 2023, la más calurosa del registro. Se eliminaron además las lecturas aisladas que saltan más de 8 °C respecto de sus dos vecinas. Los valores diarios se construyeron como los de ERA5, con las lecturas del día local: la máxima exige al menos 4 de las 6 horas de la tarde (12 a 17 h); la mínima, 4 de las 6 del amanecer (3 a 8 h), y los promedios, 20 de las 24. De El Trompillo se usa solo la máxima. Entre 1985 y 2025 hay máxima en el {num(VV['t_max']['coverage'] * 100, 0)} % de los días en Viru Viru, y entre 1979 y 2025, en el {num(ET['t_max']['coverage'] * 100, 0)} % en El Trompillo. La lluvia diaria se lee a las 8 de la mañana; sus cantidades faltan casi por completo en el archivo entre 2009 y 2018.</p>
<p>Los mismos reportes traen la máxima oficial de Viru Viru, leída en el termómetro de máxima ({big(OX['n'])} días de {OX['first']}–{OX['last']}): es en promedio {num(OX['mean_above_hourly'], 1)} °C mayor que la lectura horaria más alta. No se usó la máxima diaria de GHCN-Daily (Menne et al., 2012), disponible para las mismas estaciones, porque en Viru Viru corresponde, en el {num(OX['ghcnd']['is_max_of_two_days'] * 100, 0)} % de los días comparables, a la mayor entre la máxima oficial del día y la del anterior, y en el {num(OX['ghcnd']['over_3_degrees'] * 100, 0)} % supera en más de 3 °C a la lectura más alta del día.</p>
<p><b>Pluviómetro oficial.</b> El Instituto Nacional de Estadística (INE, 2026) publica la lluvia y la temperatura media mensuales de la ciudad, medidas por el SENAMHI en El Trompillo. La serie está completa desde enero de 1990. En los {RN['airport_vs_ine']['n_months']} meses en que los reportes del aeropuerto tienen todos sus días de lluvia, las dos fuentes coinciden (r = {num(RN['airport_vs_ine']['r'], 2)}, con la misma cantidad total).</p>
<p><b>GPCC y CPC.</b> Son dos análisis que interpolan pluviómetros en celdas de 0,5°; de ambos se tomó la celda centrada en 17,75° S, 63,25° O, que contiene la ciudad y los dos aeropuertos. El GPCC (Schneider et al., 2020) reúne unas {big(85000)} estaciones de todo el mundo, entre ellas probablemente las de la ciudad, es mensual y termina en 2019. El CPC (Chen et al., 2008) es diario y llega al presente, pero cambia de red: hasta 2005 usa más de {big(30000)} estaciones y desde 2006, en su versión en tiempo real, unas {big(17000)} (Climate Prediction Center, 2010). En la celda de la ciudad, según el conteo que acompaña a los datos (el día 15 de cada mes), pasó de {num(n_gauges['2000-2003'], 1)} pluviómetros en 2000–2003 a {num(n_gauges['2004-2012'], 1)} en 2004–2012 y {num(n_gauges['2013-2018'], 1)} en 2013–2018. Del CPC se usaron también las temperaturas máxima y mínima diarias. Los datos se obtuvieron de NOAA PSL.</p>
<p><b>MERRA-2.</b> Como segundo reanálisis se usó MERRA-2 (Gelaro et al., 2017) a través del servicio NASA POWER (1981–2025): temperaturas a 2 m, precipitación corregida y espesor óptico de aerosoles a 550 nm (AOD), disponible desde 2001. MERRA-2 no asimila directamente la temperatura medida a 2 m (Bosilovich et al., 2025), lo que lo hace más independiente de las estaciones que ERA5. Su precipitación corregida, en cambio, se ajusta sobre los continentes con los pluviómetros del CPC (Reichle et al., 2017), de modo que hereda sus cambios de red.</p>
<p><b>Otros.</b> El índice oceánico de El Niño (ONI) de la NOAA se usó para la relación con ENOS. Los eventos documentados (Tabla 7) se tomaron de los resúmenes climáticos mensuales de SENAMHI y de la prensa boliviana (El Deber, La Razón, Unitel y otros), conservando solo los que indican fecha y valor medido.</p>"""

    methods = f"""
<h2>4. Métodos</h2>
<p><b>Tendencias.</b> Las tendencias se estimaron con la pendiente de Theil–Sen (Theil, 1950; Sen, 1968) y su intervalo de confianza del 95 %, y su significancia con la prueba de Mann–Kendall (Mann, 1945; Kendall, 1975). Dado que la autocorrelación de las series climáticas infla la tasa de falsos positivos (Yue et al., 2002), se aplicó la corrección de la varianza de Hamed y Rao (1998), y una tendencia se considera significativa solo si p &lt; 0,05 con esa corrección. Para que la corrección sea conservadora, el factor de varianza no se reduce por debajo de 1. Se analizaron años calendario completos, estaciones del año (DJF, MAM, JJA, SON) y cada mes por separado. Los cambios de régimen se buscaron con la prueba de Pettitt (1979). El periodo de referencia es 1991–2020 (WMO, 2017).</p>
<p><b>Extremos.</b> Se calcularon los índices del ETCCDI (Zhang et al., 2011) de percentil (TX90p, TX10p, TN90p, TN10p), de duración (WSDI, CSDI), de valores extremos (TXx, TNx, TNn) y de precipitación (PRCPTOT, R10mm, R20mm, Rx1day, Rx5day, SDII, CDD, R95pTOT), más tres umbrales locales: máximas de 35 °C o más, noches con mínima superior a 22 °C y noches con mínima inferior a 15 °C. Los umbrales de percentil se calcularon para cada día del año con una ventana de 5 días, y dentro del periodo base se aplicó el procedimiento de bootstrap de Zhang et al. (2005) para evitar inhomogeneidades en sus bordes. Los días de 35 °C o más y las noches sobre 22 °C se contaron también con el termómetro de Viru Viru, en los años con al menos el 90 % de los días.</p>
<p><b>Comparación con las estaciones y homogeneidad.</b> Cada estación se comparó con ERA5 solo en los días con dato en ambas fuentes. Para las tendencias se calcularon anomalías diarias respecto del ciclo anual de cada serie, se promediaron por año, en los años con al menos 200 días comparables, y se aplicó la prueba de Pettitt a la diferencia anual entre estación y reanálisis, que elimina la variabilidad común y aísla los cambios propios de cada serie (Kalnay y Cai, 2003). Como un termómetro también puede cambiar, se compararon además los dos aeropuertos entre sí, sin usar ERA5. La temperatura media oficial de El Trompillo se comparó con los promedios mensuales de ERA5 y de Viru Viru.</p>
<p><b>Precipitación.</b> Cada fuente se comparó con el pluviómetro oficial mediante los promedios de cinco periodos, la correlación de las anomalías mensuales (sin el ciclo anual) y la prueba de Pettitt sobre la diferencia anual. Las tendencias se calcularon en toda la serie de cada fuente y desde 1990, el periodo común con el pluviómetro. Como segunda comprobación, se comparó ERA5 con la lluvia de Viru Viru en los días en que esta llegó al archivo.</p>
<p><b>Época de lluvias.</b> El inicio y el fin de la época de lluvias de cada año hidrológico (julio a junio) se definieron con el método de acumulación anómala de Liebmann y Marengo (2001): el inicio es el día siguiente al mínimo de la suma acumulada de la diferencia entre la lluvia diaria y su media climatológica, y el fin, el día de su máximo posterior. Se aplicó por separado a ERA5, CPC y MERRA-2, y el inicio, también al pluviómetro de Viru Viru, en las {vv_rs['n']} temporadas con al menos el 93 % de los días.</p>
<p><b>Surazos.</b> Se definió como inicio de un surazo el primer día en que, respecto del anterior, la temperatura media de ERA5 cae al menos 4 °C, la presión media al nivel del mar sube al menos 2 hPa y el viento dominante sopla del sector sureste a suroeste (112,5° a 247,5°). Para cada evento se registró el descenso hasta el día más frío de los tres siguientes, la mínima más baja, el aumento de presión, la ráfaga máxima y la lluvia, y se construyó una composición de los {S['count']} eventos desde tres días antes hasta seis días después de la llegada. La detección se verificó con la temperatura media medida en Viru Viru.</p>
<p><b>Registro de humo.</b> El observador anota el humo junto con la visibilidad. El criterio cambió con los años: en 1985–1992, el {num(noted['1985-1992']['metar'] * 100, 0)} % de las anotaciones de humo de los reportes horarios (METAR) tenía una visibilidad de más de 5 km; en 1993–1998, el {num(noted['1993-1998']['metar'] * 100, 0)} %, y desde 1999, el {num(noted['1999-2025']['metar'] * 100, 0)} %, mientras que los reportes de cada tres horas (SYNOP) lo siguieron anotando. Para que todos los años sean comparables se contó solo el humo denso: humo con visibilidad de 5 km o menos. El registro se contrastó con el del otro aeropuerto y con el AOD de MERRA-2.</p>
<p><b>Efecto del humo en la máxima.</b> Se relacionó la diferencia diaria entre la anomalía de la máxima de cada aeropuerto y la de ERA5, en agosto–noviembre de 2001–2025, con dos señales de humo: el AOD de MERRA-2, que estima con datos de satélites los aerosoles de toda la columna de aire (Gelaro et al., 2017), y las horas de humo denso anotadas entre las 9 y las 17 h. Se promedió la diferencia en los días con mucho aerosol (AOD mayor que 1), en los días con humo denso anotado (5 horas o más) y en los días con ambas señales, y se comparó con la de los días en que la señal correspondiente indica aire limpio (AOD de 0,3 o menos, ninguna hora de humo denso, o ambas cosas). Como los días de una misma temporada no son independientes, los intervalos de confianza se obtuvieron remuestreando años completos (bootstrap, 2000 repeticiones).</p>
<p><b>Reproducibilidad.</b> Todo el procesamiento está escrito en Python (pandas, NumPy, SciPy y Matplotlib) y es abierto. El portal público que acompaña este trabajo recalcula a diario las cifras principales con los datos más recientes.</p>"""

    sept_list = f"{num(sep_slopes['ERA5'], 2)} °C por década en ERA5, " + ", ".join(f"{num(sep_slopes[k], 2)} en {k}" for k in SOURCES[1:-1]) + f" y {num(sep_slopes['El Trompillo'], 2)} en El Trompillo"
    results = f"""
<h2>5. Resultados</h2>
<h3>5.1. Temperatura</h3>
<p>Las tres temperaturas aumentaron de forma sostenida (Figura 3; Tabla 2). La media de ERA5 subió {rise(tm)}, es decir, {num(tm['change'], 2)} °C entre 1979 y 2025; la máxima, {rise(tx)}, y la mínima, {rise(tn)}, por lo que la amplitud térmica diaria aumentó {num(T['dtr']['annual']['slope'], 2)} °C por década. Cada década fue más cálida que la anterior: la temperatura media pasó de {num(dec[0]['t_mean'], 2)} °C en 1979–1988 a {num(dec[-1]['t_mean'], 2)} °C en 2016–2025. La prueba de Pettitt ubica el cambio de régimen en {pet['t_mean']['year']} para la media ({num(pet['t_mean']['before'], 2)} °C antes y {num(pet['t_mean']['after'], 2)} °C después; {pv(pet['t_mean']['p'])}) y en {pet['t_max']['year']} y {pet['t_min']['year']} para la máxima y la mínima. Los termómetros de Viru Viru confirman el ritmo del calentamiento (Sección 5.5).</p>
<p>El calentamiento no es uniforme en el año. Es máximo en primavera austral (SON): {rise(T['t_max']['SON'])} en la máxima y {rise(T['t_min']['SON'])} en la mínima, frente a {num(T['t_max']['MAM']['slope'], 2)} y {num(T['t_min']['MAM']['slope'], 2)} °C por década en otoño (MAM). Mes a mes, septiembre destaca con claridad (Figura 4): la máxima de septiembre subió {rise(sept_tx)} y la mínima, {rise(sept_tn)}. En el mismo mes la humedad relativa bajó {num(-MT['rh'][8]['slope'], 1)} puntos porcentuales por década, la nubosidad {num(-MT['cloud'][8]['slope'], 1)} puntos, y la radiación solar aumentó {num(MT['sw'][8]['slope'], 2)} kWh m<sup>−2</sup> por día por década.</p>
{fig(3, "fig03_temperatura_anual", "Anomalías anuales de temperatura respecto de 1991–2020: (a) máxima, (b) mínima y (c) media. Barras: ERA5; líneas: CPC y MERRA-2; símbolos: lo medido en Viru Viru y en El Trompillo (en c, la media oficial que publica el INE). Líneas rectas: tendencias de Theil–Sen.")}
{table_trends()}
{fig(4, "fig04_tendencias_mensuales", "Tendencias de ERA5 por mes del año, 1979–2025, con intervalos del 95 %: (a) máxima, (b) mínima, (c) humedad relativa, (d) nubosidad, (e) radiación solar y (f) precipitación. Barras llenas: tendencia significativa (p &lt; 0,05, Hamed y Rao). Franja: septiembre a noviembre.")}
<p>Este máximo de septiembre no es un rasgo de ERA5. Las cinco fuentes lo reproducen, todas con una tendencia significativa (Figura 5): la máxima de septiembre sube {sept_list}, entre {num(min(ratio), 1)} y {num(max(ratio), 1)} veces la tendencia anual de la máxima de cada fuente. La máxima media de septiembre de Viru Viru pasó de {num(SEPT['Viru Viru']['1985-1994'], 1)} °C en 1985–1994 a {num(SEPT['Viru Viru']['2015-2025'], 1)} °C en 2015–2025, y la de ERA5, de {num(SEPT['ERA5']['1985-1994'], 1)} °C a {num(SEPT['ERA5']['2015-2025'], 1)} °C. También se midió el secado del aire: desde 1987, la humedad relativa de septiembre bajó en Viru Viru {num(-rh9['Viru Viru'][8]['slope'], 1)} puntos por década ({pv(rh9['Viru Viru'][8]['p_hr'])}) y el déficit de presión de vapor subió {num(vpd9['Viru Viru'][8]['slope'], 2)} kPa ({pv(vpd9['Viru Viru'][8]['p_hr'])}), menos que en ERA5 en el mismo periodo ({num(-rh9['ERA5'][8]['slope'], 1)} puntos y {num(vpd9['ERA5'][8]['slope'], 2)} kPa).</p>
{fig(5, "fig10_septiembre", "(a) Anomalía de la máxima media de septiembre en las cinco fuentes, con sus tendencias de Theil–Sen. (b) Tendencia de la máxima media de cada mes según cada fuente.")}

<h3>5.2. Extremos de temperatura</h3>
<p>Los extremos cálidos aumentaron y los fríos disminuyeron (Figura 6; Tabla 3). En ERA5, los días con máxima sobre el percentil 90 de su fecha (TX90p) pasaron del {num(E['TX90p']['first10'], 1)} % del año en 1979–1988 al {num(E['TX90p']['last10'], 1)} % en 2016–2025, y las noches cálidas (TN90p), del {num(E['TN90p']['first10'], 1)} % al {num(E['TN90p']['last10'], 1)} %. Los días en rachas cálidas de al menos seis días (WSDI) pasaron de {num(E['WSDI']['first10'], 1)} a {num(E['WSDI']['last10'], 1)} por año, y la máxima más alta del año (TXx) subió {num(E['TXx']['trend']['slope'], 2)} °C por década. En cambio, la mínima más baja del año (TNn) y las rachas frías (CSDI) no muestran tendencia significativa: los episodios de frío siguen ocurriendo, aunque las noches frescas son menos frecuentes.</p>
{fig(6, "fig05_extremos", "Extremos de temperatura: (a) índices de percentil y (b) máxima y mínima más altas de cada año en ERA5; (c) días de 35 °C o más y (d) noches con mínima superior a 22 °C, medidos en Viru Viru (barras) y en ERA5 (línea). Líneas discontinuas: tendencias de Theil–Sen.")}
<p>El termómetro de Viru Viru muestra el mismo cambio con cifras más altas. Los días de 35 °C o más pasaron de {num(d35['first']['measured'], 1)} por año en {d35['first']['from']}–{d35['first']['to']} a {num(d35['last']['measured'], 1)} en 2016–2025 ({tr(d35['trend'], 'días', 1)}), con un máximo de {d35['max']['n']} en {d35['max']['year']}, y los de 37 °C o más, de {num(d37['first']['measured'], 1)} a {num(d37['last']['measured'], 1)}. En El Trompillo, los de 35 °C o más pasaron de {num(d35['trompillo']['first'], 1)} por año en {d35['trompillo']['from']}–{d35['trompillo']['from'] + 9} a {num(d35['trompillo']['last'], 1)} en 2016–2025. ERA5, que subestima las máximas, da en los mismos años de Viru Viru solo {num(d35['first']['era5'], 1)} y {num(d35['last']['era5'], 1)} días. Las noches con mínima superior a 22 °C pasaron en Viru Viru de {num(n22['first']['measured'], 0)} a {num(n22['last']['measured'], 0)} por año entre {n22['first']['from']}–{n22['first']['to']} y 2016–2025 ({tr(n22['trend'], 'noches', 1)}); en ERA5, de {num(n22['first']['era5'], 0)} a {num(n22['last']['era5'], 0)}.</p>
{table_extremes()}

<h3>5.3. Precipitación y balance hídrico</h3>
<p>La precipitación anual de ERA5 disminuyó {fall(p, 'mm')}, pero los pluviómetros no lo confirman (Tabla 4; Figura 7a). El pluviómetro oficial no tiene una tendencia significativa entre 1990 y 2025 ({tr(gauge, 'mm', 0)}), mientras que en esos mismos años ERA5 baja {num(-RP['ERA5']['trend_since_1990']['slope'], 0)} mm por década ({pv(RP['ERA5']['trend_since_1990']['p_hr'])}). El GPCC, que además cubre los lluviosos años ochenta, tampoco tiene una tendencia significativa en 1979–2019 ({tr(RP['GPCC']['trend'], 'mm', 0)}). CPC y MERRA-2 sí disminuyen en su serie completa ({num(RP['CPC']['trend']['slope'], 0, True)} y {num(RP['MERRA-2']['trend']['slope'], 0, True)} mm por década; {pv(RP['CPC']['trend']['p_hr'])} y {pv(RP['MERRA-2']['trend']['p_hr'])}), pero no desde 1990, y esa baja depende de dos cosas: que la serie empieza en 1979–1989, el periodo más lluvioso en las tres fuentes basadas en pluviómetros que lo cubren, y que el CPC cambió de red. Respecto del pluviómetro oficial, el CPC pasa de dar {num(cpc_break['before'], 0)} mm más por año a dar {num(-cpc_break['after'], 0)} mm menos desde {cpc_break['year']} ({pv(cpc_break['p'])}), el año en que empieza su versión en tiempo real.</p>
{fig(7, "fig06_agua", "(a) Precipitación anual según el pluviómetro oficial, el GPCC, el CPC, MERRA-2 y ERA5; líneas discontinuas: tendencias de ERA5 y del pluviómetro oficial. (b) Evapotranspiración de referencia FAO-56 y precipitación de ERA5; sombreado: déficit. (c) Fecha de inicio de la época de lluvias (Liebmann y Marengo, 2001) según cada fuente. Líneas: tendencias de Theil–Sen.")}
<p>La distancia entre ERA5 y los pluviómetros crece con el tiempo en los dos aeropuertos. ERA5 da el {num(share[0] * 100, 0)} % de la lluvia oficial en 1990–1998 y el {num(share[-1] * 100, 0)} % en 2019–2025; frente al pluviómetro de Viru Viru, en los mismos días, da el {num(vg[0]['ratio'] * 100, 0)} % en {vg[0]['from']}–{vg[0]['to']}, el {num(vg[1]['ratio'] * 100, 0)} % en {vg[1]['from']}–{vg[1]['to']} y el {num(vg[2]['ratio'] * 100, 0)} % en {vg[2]['from']}–{vg[2]['to']}, mientras que lo medido allí se mantiene entre {big(min(v['gauge'] for v in vg))} y {big(max(v['gauge'] for v in vg))} mm por año. Además, la lluvia de ERA5 se parece poco a la observada mes a mes: la correlación de sus anomalías mensuales con las del pluviómetro oficial es de {num(RP['ERA5']['r_monthly_ine'], 2)}, frente a {num(RP['GPCC']['r_monthly_ine'], 2)} del GPCC, {num(RP['CPC']['r_monthly_ine'], 2)} del CPC y {num(RP['MERRA-2']['r_monthly_ine'], 2)} de MERRA-2. Por estaciones del año, la lluvia oficial aumenta en otoño, cerca del límite de la significancia ({num(INE['seasons']['MAM']['INE']['slope'], 0, True)} mm por década; {pv(INE['seasons']['MAM']['INE']['p_hr'])}), y no cambia de forma significativa en las demás, ni en septiembre ({pv(INE['seasons']['Sep']['INE']['p_hr'])}). El número de días con lluvia, la lluvia máxima diaria y la intensidad media de ERA5 no muestran tendencias significativas (Tabla 3).</p>
{table_rain()}
<p>La demanda de agua de la atmósfera sí aumenta: la evapotranspiración de referencia de ERA5 (Figura 7b) creció {rise(et0, 'mm', 1)}. El aumento se explica por el calentamiento y el aire más seco: el déficit de presión de vapor subió {num(T['vpd']['annual']['slope'], 3)} kPa por década y la humedad relativa bajó {num(-T['rh']['annual']['slope'], 1)} puntos, mientras que el punto de rocío no cambió de forma significativa. Las mediciones de Viru Viru confirman el secado del aire, aunque más débil: desde {VV['vpd_mean']['trend']['first']}, el déficit de presión de vapor subió {num(VV['vpd_mean']['trend']['sta']['slope'], 3)} kPa por década y la humedad relativa bajó {num(-VV['rh_mean']['trend']['sta']['slope'], 1)} puntos, frente a {num(VV['vpd_mean']['trend']['era']['slope'], 3)} kPa y {num(-VV['rh_mean']['trend']['era']['slope'], 1)} puntos de ERA5 en los mismos días (Tabla 5). El balance P − ET<sub>0</sub> de ERA5 empeoró {num(-wbal['slope'], 0)} mm por década y su humedad del suelo entre 28 y 100 cm al final de la estación seca (agosto–octubre) disminuyó {num(-T['sm_dry_ASO']['annual']['slope'], 3)} m<sup>3</sup> m<sup>−3</sup> por década, pero las dos cifras heredan la baja de la lluvia de ERA5 y deben tomarse con la misma cautela.</p>
<p>Con el método de acumulación anómala, la mediana de inicio de la época de lluvias es el {int(era_rs['median_onset_date'].split('-')[0])} de noviembre según ERA5, y el {int(cpc_rs['median_onset_date'].split('-')[0])} y el {int(m2_rs['median_onset_date'].split('-')[0])} de noviembre según CPC y MERRA-2 (Figura 7c). En CPC y MERRA-2 el inicio se atrasa {num(cpc_rs['onset']['trend']['slope'], 1)} y {num(m2_rs['onset']['trend']['slope'], 1)} días por década en la serie completa ({pv(cpc_rs['onset']['trend']['p_hr'])} y {pv(m2_rs['onset']['trend']['p_hr'])}), pero la tendencia no es significativa desde 1990 ({pv(cpc_rs['onset_since_1990']['p_hr'])} en ambas), ni en ERA5 ({num(era_rs['onset']['trend']['slope'], 1, True)} días por década; {pv(era_rs['onset']['trend']['p_hr'])}), ni en el pluviómetro de Viru Viru ({num(vv_rs['trend']['slope'], 1, True)} días por década en {vv_rs['n']} temporadas de {vv_rs['from']}–{vv_rs['to']}; IC 95 %: {num(vv_rs['trend']['lo'], 0, True)} a {num(vv_rs['trend']['hi'], 0, True)}). El atraso no es, por lo tanto, concluyente.</p>

<h3>5.4. Surazos</h3>
<p>Se identificaron {S['count']} surazos entre 1979 y 2025, {num(S['per_year_mean'], 1)} por año en promedio. El {num(S['winter_share'] * 100, 0)} % ocurre entre mayo y septiembre, con el máximo en septiembre (Figura 8a). En promedio, la temperatura media baja {num(S['mean_drop'], 1)} °C hasta el día más frío de los tres siguientes, la mínima llega a {num(S['mean_tmin_low'], 1)} °C, la presión sube {num(S['mean_p_rise'], 1)} hPa y el {num(S['share_with_rain'] * 100, 0)} % de los eventos trae lluvia (Figura 8c). Los más intensos fueron los del {', '.join(es_date(e['date']) for e in big5[:-1])} y {es_date(big5[-1]['date'])}, con descensos de {num(big5[0]['drop'], 1)} a {num(big5[-1]['drop'], 1)} °C. Las lecturas de Viru Viru confirman la detección: en los {sc['n']} eventos con datos, la mediana del descenso medido fue {num(sc['median_drop'], 1)} °C ({num(sc['median_drop_era5'], 1)} °C en ERA5; r = {num(sc['r'], 2)}), y en el {num(sc['share_drop_ge4'] * 100, 0)} % la temperatura media bajó 4 °C o más. La frecuencia pasó de {num(S['first10'], 1)} eventos por año en 1979–1988 a {num(S['last10'], 1)} en 2016–2025, un cambio no significativo ({pv(S['trend']['p_hr'])}), y la intensidad tampoco muestra tendencia.</p>
{fig(8, "fig07_surazos", f"Surazos detectados en ERA5, 1979–2025: (a) número de eventos por mes, (b) eventos por año y su tendencia, y (c) composición de los {S['count']} eventos: temperaturas y presión media al nivel del mar desde tres días antes hasta seis días después de la llegada.")}

<h3>5.5. ERA5 frente a los termómetros</h3>
<p>ERA5 reproduce bien la variabilidad diaria (Tabla 5; Figura 9). En Viru Viru la correlación diaria es de {num(VV['t_max']['r'], 2)} en la máxima, {num(VV['t_min']['r'], 2)} en la mínima y {num(VV['t_mean']['r'], 2)} en la media, y sin el ciclo anual se mantiene entre {num(min(VV[k]['r_anom'] for k in ('t_max', 't_min', 't_mean')), 2)} y {num(max(VV[k]['r_anom'] for k in ('t_max', 't_min', 't_mean')), 2)}. ERA5 da máximas {num(-VV['t_max']['bias'], 1)} °C más bajas que las lecturas horarias de Viru Viru y {num(-ET['t_max']['bias'], 1)} °C más bajas que las de El Trompillo, y mínimas {num(VV['t_min']['bias'], 1)} °C más altas que las de Viru Viru, sobre todo en invierno: amortigua, por lo tanto, el ciclo diario. Frente a la máxima oficial, leída en el termómetro de máxima, su sesgo es de {num(OX['bias_era5_official'], 1)} °C.</p>
<p>Las tendencias medidas en Viru Viru respaldan las de ERA5. En los mismos días, la media sube {num(vm['sta']['slope'], 2)} °C por década (ERA5: {num(vm['era']['slope'], 2)}), la máxima {num(vx['sta']['slope'], 2)} (ERA5: {num(vx['era']['slope'], 2)}) y la mínima {num(vn['sta']['slope'], 2)} (ERA5: {num(vn['era']['slope'], 2)}), sin quiebres significativos en la diferencia. En El Trompillo, en cambio, la máxima sube menos que en ERA5 ({num(bet['sta']['slope'], 2)} frente a {num(bet['era']['slope'], 2)} °C por década), y la diferencia tiene un quiebre en {brk['year']} ({pv(brk['p'])}): en anomalías, la estación pasa de estar {num(brk['before'], 1)} °C por encima de ERA5 a {num(-brk['after'], 1)} °C por debajo. Antes y después de esa fecha las dos series se calientan a ritmos parecidos ({num(seg[0]['sta']['slope'], 2)} y {num(seg[0]['era']['slope'], 2)} °C por década en {seg[0]['from']}–{seg[0]['to']}; {num(seg[1]['sta']['slope'], 2)} y {num(seg[1]['era']['slope'], 2)} en {seg[1]['from']}–{seg[1]['to']}). La temperatura media oficial de la misma estación muestra algo similar: sube {num(om['sta']['slope'], 2)} °C por década, frente a {num(om['era']['slope'], 2)} en ERA5, con un quiebre en {om['break']['year']} ({pv(om['break']['p'])}).</p>
<p>El cambio parece propio de El Trompillo. Viru Viru no se aparta de ERA5, y al comparar los dos aeropuertos entre sí, sin usar el reanálisis, El Trompillo también baja ({BA['break']['year']}; {num(BA['break']['after'] - BA['break']['before'], 1)} °C; {pv(BA['break']['p'])}). La fecha y el tamaño son menos seguros en esta segunda comparación: sin 1997 y 1998, los dos años más apartados, la diferencia se reduce a {num(alone['after'] - alone['before'], 1)} °C y se ubica en {alone['year']} ({pv(alone['p'])}). La causa podría ser un cambio de instrumento, abrigo, ubicación o entorno; sin metadatos no puede confirmarse.</p>
{fig(9, "fig08_validacion", "(a) Diferencia anual entre las mediciones y ERA5, respecto de su media de 1991–2020: máxima de El Trompillo, media oficial de El Trompillo (INE) y máxima de Viru Viru; líneas horizontales: medias antes y después del quiebre de Pettitt, o de toda la serie si no lo hay. (b) Sesgo medio mensual de ERA5 (ERA5 − estación). (c) Máxima diaria de Viru Viru frente a ERA5.")}
{table_validation()}

<h3>5.6. Otras fuentes y eventos documentados</h3>
<p>CPC y MERRA-2 confirman el calentamiento en 1981–2025 (Tabla 6): la temperatura media aumenta {num(M['t_mean']['CPC']['trend']['slope'], 2)} °C por década en CPC y {num(M['t_mean']['MERRA-2']['trend']['slope'], 2)} en MERRA-2, frente a {num(M['t_mean']['ERA5']['trend']['slope'], 2)} en ERA5. La correlación de las series anuales con ERA5 es alta para la temperatura media en el CPC ({num(M['t_mean']['CPC']['r_vs_era5'], 2)}) y menor en MERRA-2 ({num(M['t_mean']['MERRA-2']['r_vs_era5'], 2)}), que tiene un salto conocido hacia temperaturas más bajas sobre los continentes en 2008 (Simmons et al., 2021).</p>
<p>Frente a los eventos documentados (Tabla 7), ERA5 da en los frentes fríos mínimas entre {num(min(fronts), 0)} y {num(max(fronts), 1)} °C más altas que Viru Viru, y se acerca a las ráfagas del 14 de octubre de 2015 ({num(gust['era5_day'], 0)} km/h, frente a {num(gust['El Trompillo_day'], 0)} en El Trompillo). Los dos aeropuertos registraron sus récords absolutos de calor en la tarde del 22 de octubre de 2023, con humo en el aire: 41,4 °C en Viru Viru y 40,2 °C en El Trompillo, según SENAMHI. Ese día ERA5 alcanzó {num(record['era5_day'], 1)} °C, la segunda máxima más alta de su serie. Lo que ERA5 no capta es la magnitud de los aguaceros: en las seis lluvias intensas de la tabla da entre el {num(min(storms) * 100, 0)} % y el {num(max(storms) * 100, 0)} % de lo reportado. El 25 de octubre de 2025, por ejemplo, Viru Viru recibió 169 mm en 24 horas y El Trompillo 102, y ERA5 da {num(rain25['era5_near'], 0)} mm en el día más lluvioso de esas fechas.</p>
{table_sources_trends()}
{table_events()}

<h3>5.7. Humo de incendios</h3>
<p><b>Cuarenta y un años de anotaciones.</b> Los observadores de Viru Viru anotaron en promedio {num(sum(hours) / len(hours), 0)} horas de humo denso por año entre 1985 y 2025 (Figura 10a), el {num(SR['season_share'] * 100, 0)} % entre agosto y octubre, con el máximo en septiembre ({num(SR['monthly_normal'][8], 0)} horas en promedio). La diferencia entre años es enorme: de {SR['quiet'][0]['hours']} horas en {SR['quiet'][0]['year']} y {SR['quiet'][1]['hours']} en {SR['quiet'][1]['year']} a {big(top[0]['hours'])} en {top[0]['year']}, {top[1]['hours']} en {top[1]['year']}, {top[2]['hours']} en {top[2]['year']}, {top[3]['hours']} en {top[3]['year']} y {top[4]['hours']} en {top[4]['year']}. No hay una tendencia significativa ({tr(SR['trend'], 'horas', 0)}). En {SR['whole_days']['total']} días hubo humo denso durante las 24 horas, {SR['whole_days']['n']} de ellos en {SR['whole_days']['year']}, y el episodio más largo, con al menos 6 horas cada día, duró del 1 al 24 de septiembre de 2007. El registro es consistente: los dos aeropuertos, con observadores distintos, coinciden de un año a otro (r = {num(SR['agreement'], 2)} en las lecturas de 7 a 18 h), y las horas de agosto a octubre siguen al AOD de MERRA-2 (r = {num(SR['r_aod'], 2)} en 2001–2025; Figura 10b).</p>
<p><b>Efecto en la temperatura máxima.</b> En los días con mucho aerosol (AOD mayor que 1), la máxima queda, en relación con ERA5, {down(sv['aod_only'])} por debajo de la de los días limpios en Viru Viru y {down(st['aod_only'])} en El Trompillo (Figura 10c). Pero en más de una cuarta parte de esos días ({sv['thick_days']['not_seen']} de {sv['thick_days']['n']} en Viru Viru) los observadores no anotaron humo denso, y en el {num(sv['thick_days']['south_when_not_seen'] * 100, 0)} % de ellos soplaba viento del sur: son, en su mayoría, días de frente frío, cuyo enfriamiento no puede atribuirse al humo. Cuando coinciden mucho aerosol y humo denso anotado, la máxima queda {down(sv['both'])} por debajo en Viru Viru y {down(st['both'])} en El Trompillo. El humo denso anotado por sí solo, con cualquier AOD, no se asocia con una máxima menor ({num(sv['seen_only']['diff'], 2, True)} y {num(st['seen_only']['diff'], 2, True)} °C, sin significancia): lo que cuenta es la cantidad de aerosol en toda la columna, y no la visibilidad en superficie. Entre los días con humo denso anotado, la diferencia baja {num(-sv['slope_when_seen']['slope'], 1)} y {num(-st['slope_when_seen']['slope'], 1)} °C por unidad de AOD. La máxima de ERA5 apenas responde al AOD ({num(SE['ERA5_tmax_per_aod'], 1)} °C por unidad), mientras que la radiación de cielo despejado de MERRA-2 disminuye {num(-SE['MERRA2_clear_sky_sw_per_aod'], 1)} MJ m<sup>−2</sup> por día por unidad de AOD.</p>
{fig(10, "fig09_humo", "(a) Horas de humo denso (humo con visibilidad de 5 km o menos) anotadas cada año por los observadores de Viru Viru; en oscuro, los cinco años con más horas. (b) Horas de humo denso y AOD medio de MERRA-2 en agosto–octubre de cada año, 2001–2025. (c) Diferencia entre la máxima de cada aeropuerto y la de ERA5 en tres grupos de días, respecto de los días limpios, con intervalos del 95 % (agosto–noviembre, 2001–2025). (d) Humo sobre Santa Cruz de la Sierra (círculo) el 7 de septiembre de 2024; imagen MODIS Terra de NASA Worldview.")}

<h3>5.8. Relación con El Niño–Oscilación del Sur</h3>
<p>Con las series sin tendencia, el ONI se correlaciona con la mínima de verano (DJF, r = {num(EN['DJF_t_min']['r'], 2)}; {pv(EN['DJF_t_min']['p'])}) y de primavera (SON, r = {num(EN['SON_t_min']['r'], 2)}): los años de El Niño tienen noches más cálidas. La lluvia de invierno (JJA) aumenta con El Niño en ERA5 (r = {num(EN['JJA_p_era5']['r'], 2)}) y en CPC (r = {num(EN['JJA_p_cpc']['r'], 2)}), mientras que la lluvia de verano no muestra relación significativa con ENOS en ninguna de las dos fuentes.</p>"""

    discussion = f"""
<h2>6. Discusión</h2>
<p><b>Magnitud del calentamiento.</b> La tasa de {num(tm['slope'], 2)} °C por década en la temperatura media es tres veces la estimada para Bolivia con estaciones en 1960–2009 (Seiler et al., 2013), lo que es coherente con que aquí se analiza un periodo más reciente, que incluye los años más cálidos del registro, y es similar a los 0,3 °C por década estimados con NASA POWER para la ciudad (Colque et al., 2023) y a los obtenidos con ERA5 para otras capitales sudamericanas (Rozante et al., 2025). La respaldan los termómetros de Viru Viru, que dan la misma tasa sin quiebres respecto del reanálisis. Las fuentes no son del todo independientes, porque ERA5 incorpora reportes de superficie y el CPC interpola estaciones que pueden incluir a los dos aeropuertos, pero MERRA-2, que no asimila directamente esas mediciones, también se calienta, a {num(M['t_mean']['MERRA-2']['trend']['slope'], 2)} °C por década.</p>
<p><b>Un calentamiento de fin de estación seca.</b> El hallazgo más notable es la concentración del calentamiento en septiembre, al final de la estación seca y en plena temporada de incendios. El conjunto de señales de esos meses (menos nubosidad, aire más seco con un punto de rocío estable, más radiación solar y mayor demanda evaporativa) es compatible con un acoplamiento entre el suelo y la atmósfera, en el que, con menos agua disponible, una mayor parte de la energía se destina a calentar el aire. Es coherente con la prolongación de la estación seca observada en el sur de la Amazonía (Fu et al., 2013; Arias et al., 2015) y con el efecto de la deforestación, que eleva las máximas locales y retrasa el inicio de las lluvias (Cohn et al., 2019; Leite-Filho et al., 2019; Baker y Spracklen, 2019), aunque en la ciudad ese atraso no es concluyente. Este trabajo no permite separar la contribución de la variabilidad regional, el calentamiento global y el cambio de uso del suelo, pero señala septiembre como el mes en que esa atribución es más relevante para la ciudad.</p>
<p><b>La lluvia: varias fuentes de acuerdo no siempre son varias pruebas.</b> ERA5, CPC y MERRA-2 coinciden en que llueve menos, y con ellas solas se concluiría que la ciudad se seca. El contraste con los pluviómetros muestra que la conclusión no se sostiene. La lluvia de ERA5 la calcula el modelo, se aleja cada vez más de lo medido en los dos aeropuertos y reproduce mal las variaciones mensuales. La del CPC cambia cuando cambia su red, y la de MERRA-2 depende de la del CPC, de modo que su acuerdo no es una confirmación independiente. No es un caso aislado: en la cuenca amazónica, los reanálisis muestran un secado del sur y el centro durante la estación seca que no aparece en las fuentes basadas en observaciones (Polasky et al., 2025). El informe de Colque et al. (2023), basado en NASA POWER, estimó que en El Trompillo la lluvia bajó de {big(1466)} mm por año en 1981–1990 a {big(1114)} mm en 2011–2022. En 2011–2022 el pluviómetro oficial midió en promedio {big(old['INE_2011_2022'])} mm por año, y según el GPCC la diferencia con los años ochenta es de {num((1 - old['GPCC'][1] / old['GPCC'][0]) * 100, 0)} % (de {big(old['GPCC'][0])} a {big(old['GPCC'][1])} mm, hasta 2019) y no del 24 %. El pluviómetro oficial tampoco es perfecto: su diferencia con el GPCC también cambia hacia {gpcc_break['year']} ({pv(gpcc_break['p'])}), por lo que puede tener su propia inhomogeneidad. Pero las fuentes basadas en pluviómetros coinciden en lo esencial: no hay evidencia de que la lluvia anual haya disminuido desde 1990, y la baja respecto de los años ochenta es menor de lo que se ha dicho.</p>
<p><b>Lo que ERA5 hace bien y lo que no.</b> ERA5 representa con fidelidad la variabilidad diaria y las tendencias de la temperatura, pero subestima las máximas entre {num(-ET['t_max']['bias'], 1)} y {num(-OX['bias_era5_official'], 1)} °C, según con qué medición se compare, y amortigua el ciclo diario, como se ha observado en Sudamérica y a escala global (Rozante et al., 2022; Lopes et al., 2024). Por ello, los umbrales absolutos dan una idea equivocada del calor extremo: en 2016–2025 hubo {num(d35['last']['measured'], 0)} días de 35 °C o más por año en Viru Viru, y {num(d35['last']['era5'], 0)} en ERA5. Para el monitoreo conviene usar índices de percentil, robustos a ese sesgo, o las propias mediciones. La precipitación diaria de ERA5 es poco fiable en el punto, como en otras regiones tropicales (Lavers et al., 2022), y sus tendencias no deben usarse sin contrastarlas con pluviómetros.</p>
<p><b>La serie de El Trompillo.</b> El quiebre de {brk['year']}–{om['break']['year']} aparece en la máxima de los reportes horarios y en la temperatura media oficial, de modo que la serie oficial de la ciudad probablemente subestima el calentamiento. Usada tal cual, llevaría a concluir que ERA5 lo exagera, cuando Viru Viru y el CPC lo respaldan. Este resultado ilustra el valor de contar con dos estaciones: con una sola no se sabe si el que se equivoca es el modelo o el termómetro. Es un problema frecuente en la región, donde faltan metadatos (Hunziker et al., 2017). Por el mismo motivo, estas series no permiten saber si la isla de calor urbana, que ERA5 no resuelve (Manoli et al., 2019), creció en la ciudad.</p>
<p><b>Humo.</b> Las anotaciones de los observadores forman un registro de 41 años que empieza 16 años antes que el AOD usado aquí. No muestran un aumento sostenido del humo, sino una alternancia de temporadas muy intensas y otras casi limpias. En ese contexto, 2024 tuvo el AOD más alto desde 2001, pero en horas de humo denso ocupa el quinto lugar en 41 años. El enfriamiento de alrededor de 1 °C de las máximas en los días de humo más espeso es coherente con la reducción de la radiación solar por los aerosoles y con que ERA5 no representa los aerosoles de cada incendio. Implica que en esos episodios ({sv['both']['n']} días en 25 años en Viru Viru) el reanálisis sobreestima la máxima. Son pocos días, repartidos en {sv['both']['years']} años, de modo que apenas influyen en los promedios anuales. Al tratarse de una relación estadística, puede incluir otros factores asociados a los días de humo, como la estabilidad atmosférica.</p>
<p><b>Surazos.</b> La frecuencia de {num(S['per_year_mean'], 1)} eventos por año es mayor que las 3 a 4 incursiones anuales que llegan hasta la Amazonía peruana (Espinoza et al., 2013), porque la definición usada aquí incluye eventos más débiles. Su concentración en el invierno austral coincide con la climatología de Ronchail (1989). La ausencia de tendencia en su frecuencia e intensidad indica que el calentamiento de la ciudad no se explica por una reducción de las incursiones frías.</p>
<p><b>Limitaciones.</b> El análisis se basa en un punto de reanálisis y en dos aeropuertos, por lo que no describe la variabilidad dentro de la ciudad ni su isla de calor. Un pluviómetro mide en un punto y las tormentas de la región son de pocos kilómetros, de modo que parte de la diferencia con los productos en celdas es normal. La serie oficial de lluvia empieza en 1990, y para la década de 1980 no se dispone de una serie medida completa: en {' y '.join(str(v['year']) for v in RN['trompillo_1980s'])}, los únicos años de esa década con más del 90 % de los días, los reportes de El Trompillo suman {' y '.join(big(v['airport']) for v in RN['trompillo_1980s'])} mm, menos que el GPCC ({' y '.join(big(v['GPCC']) for v in RN['trompillo_1980s'])} mm), de modo que la magnitud de esos años lluviosos también es incierta. Las cantidades diarias de lluvia de los aeropuertos faltan entre 2009 y 2018, y las lecturas horarias no captan el pico exacto del día. Las anotaciones de humo dependen de personas y de un criterio que cambió en 1993; contar solo el humo denso reduce ese problema, pero no lo elimina. La correlación con ENOS se evaluó para 15 combinaciones de variable y estación del año, por lo que las relaciones más débiles deben tomarse con cautela. Los eventos de prensa dependen de que el medio indique la estación y la fecha.</p>"""

    conclusion = f"""
<h2>7. Conclusiones</h2>
<p>Entre 1979 y 2025 Santa Cruz de la Sierra se calentó {num(tm['change'], 1)} °C en su temperatura media, con un aumento mayor de las máximas que de las mínimas, y los termómetros de Viru Viru confirman el ritmo que da ERA5. El calentamiento se concentra al final de la estación seca: en las cinco fuentes analizadas, la máxima de septiembre sube cerca de 1 °C por década. Los días de 35 °C o más se multiplicaron por {num(d35['last']['measured'] / d35['first']['measured'], 1)} en Viru Viru en tres décadas. No hay evidencia, en cambio, de que la lluvia haya disminuido desde 1990: la baja que muestra ERA5 no aparece en el pluviómetro oficial ni en el GPCC, y el atraso de la época de lluvias no es concluyente. Los surazos se mantienen en unos 13 eventos por año. El humo denso no muestra una tendencia en 41 años de anotaciones, y en sus días más espesos baja la máxima alrededor de 1 °C respecto de lo que indica el reanálisis.</p>
<p>ERA5 es una base adecuada para seguir la temperatura de la ciudad, si se tiene en cuenta que subestima las máximas, pero no para las tendencias de su lluvia. Contrastarlo con dos estaciones, y no con una, permitió distinguir los errores del modelo de los de las propias mediciones, entre ellos un quiebre en la serie oficial de El Trompillo que debe corregirse antes de usarla para tendencias. Todo el procesamiento es abierto y se actualiza a diario en un portal público, lo que permite verificar y ampliar estos resultados a medida que llegan nuevos datos.</p>"""

    back = f"""
<h2>Disponibilidad de datos y código</h2>
<p>Los datos diarios de ERA5/ERA5-Land, las lecturas horarias de los dos aeropuertos (GHCNh, dominio público), la serie mensual oficial (fuente: Instituto Nacional de Estadística) y el código del procesamiento, del análisis, de las figuras y de este manuscrito están en https://github.com/Duranishhh/clima-scz (licencia MIT para el código y CC BY 4.0 para los datos derivados de ERA5; los del INE pueden republicarse nombrando la fuente, sin fines comerciales), archivados en Zenodo con el DOI {ZENODO}. El portal público está en https://duranishhh.github.io/clima-scz/. Los datos del CPC, del GPCC, de NASA POWER, de GHCN-Daily y el ONI son de acceso libre en sus fuentes y el código los descarga automáticamente; no se redistribuyen.</p>
<h2>Contribución del autor</h2>
<p>{AUTHOR}: conceptualización, curación de datos, análisis formal, investigación, metodología, software, visualización y redacción (borrador original, revisión y edición), con la asistencia que se describe en la declaración siguiente.</p>
<h2>Declaración sobre el uso de inteligencia artificial</h2>
<p>Durante la preparación de este trabajo el autor utilizó un asistente de inteligencia artificial (Claude, de Anthropic) para escribir y revisar el código del análisis y de las figuras, buscar y verificar referencias bibliográficas y redactar borradores del texto. El autor leyó y aprobó la versión final, y asume la responsabilidad total por el contenido de la publicación.</p>
<h2>Conflicto de intereses</h2>
<p>El autor declara no tener conflictos de intereses.</p>
<h2>Agradecimientos</h2>
<p>Este trabajo se generó con información del Servicio de Cambio Climático de Copernicus (2025); ni la Comisión Europea ni el ECMWF son responsables del uso que se haga de la información o los datos que contiene. Datos meteorológicos de Open-Meteo.com (CC BY 4.0). Se agradece el trabajo de los observadores meteorológicos de Viru Viru y El Trompillo, cuyos reportes conserva la NOAA (National Centers for Environmental Information), y la serie de la ciudad que mide el SENAMHI y publica el INE. Los datos de CPC Unified Precipitation, CPC Global Temperature y GPCC fueron proporcionados por NOAA PSL, Boulder, Colorado, EE. UU. (https://psl.noaa.gov). Los datos de MERRA-2 se obtuvieron del proyecto POWER del NASA Langley Research Center, financiado por el programa NASA Earth Science/Applied Science. Se agradece el uso de imágenes de la aplicación NASA Worldview (https://worldview.earthdata.nasa.gov), parte del sistema ESDIS de la NASA, los límites de Natural Earth y los resúmenes climáticos de SENAMHI Bolivia.</p>"""
    return abstract + intro + area + data + methods + results + discussion + conclusion + back


REFS = [
    "Allen, R. G., Pereira, L. S., Raes, D., y Smith, M. (1998). <i>Crop evapotranspiration: Guidelines for computing crop water requirements</i> (FAO Irrigation and Drainage Paper 56). FAO. https://www.fao.org/4/x0490e/x0490e00.htm",
    "Arias, P. A., Fu, R., Vera, C., y Rojas, M. (2015). A correlated shortening of the North and South American monsoon seasons in the past few decades. <i>Climate Dynamics, 45</i>(11–12), 3183–3203. https://doi.org/10.1007/s00382-015-2533-1",
    "Baker, J. C. A., y Spracklen, D. V. (2019). Climate benefits of intact Amazon forests and the biophysical consequences of disturbance. <i>Frontiers in Forests and Global Change, 2</i>, 47. https://doi.org/10.3389/ffgc.2019.00047",
    "Bosilovich, M., Cullather, R., y National Center for Atmospheric Research Staff (Eds.). (2025). <i>The Climate Data Guide: NASA's MERRA2 reanalysis</i>. https://climatedataguide.ucar.edu/climate-data/nasas-merra2-reanalysis",
    "Chen, M., Shi, W., Xie, P., Silva, V. B. S., Kousky, V. E., Higgins, R. W., y Janowiak, J. E. (2008). Assessing objective techniques for gauge-based analyses of global daily precipitation. <i>Journal of Geophysical Research: Atmospheres, 113</i>(D4), D04110. https://doi.org/10.1029/2007JD009132",
    "Climate Prediction Center. (2010). <i>CPC gauge-based analysis of global daily precipitation</i> [archivo README]. NOAA. https://ftp.cpc.ncep.noaa.gov/precip/CPC_UNI_PRCP/GAUGE_GLB/DOCU/PRCP_CU_GAUGE_V1.0GLB_0.50deg_README.txt",
    "Cohn, A. S., Bhattarai, N., Campolo, J., Crompton, O., Dralle, D., Duncan, J., y Thompson, S. (2019). Forest loss in Brazil increases maximum temperatures within 50 km. <i>Environmental Research Letters, 14</i>(8), 084047. https://doi.org/10.1088/1748-9326/ab31fb",
    "Colque, G., Eyzaguirre, J. L., y Tinta, E. (2023). <i>Cambio climático en Santa Cruz: nexos entre clima, agricultura y deforestación</i>. Fundación TIERRA. https://ftierra.org/index.php/publicacion/documentos-de-trabajo/attachment/245/52",
    "Espinoza, J. C., Ronchail, J., Lengaigne, M., Quispe, N., Silva, Y., Bettolli, M. L., Avalos, G., y Llacza, A. (2013). Revisiting wintertime cold air intrusions at the east of the Andes: Propagating features from subtropical Argentina to Peruvian Amazon and relationship with large-scale circulation patterns. <i>Climate Dynamics, 41</i>(7–8), 1983–2002. https://doi.org/10.1007/s00382-012-1639-y",
    "Fu, R., Yin, L., Li, W., Arias, P. A., Dickinson, R. E., Huang, L., … Myneni, R. B. (2013). Increased dry-season length over southern Amazonia in recent decades and its implication for future climate projection. <i>Proceedings of the National Academy of Sciences, 110</i>(45), 18110–18115. https://doi.org/10.1073/pnas.1302584110",
    "Garreaud, R. D. (2000). Cold air incursions over subtropical South America: Mean structure and dynamics. <i>Monthly Weather Review, 128</i>(7), 2544–2559. https://doi.org/10.1175/1520-0493(2000)128&lt;2544:CAIOSS&gt;2.0.CO;2",
    "Gelaro, R., McCarty, W., Suárez, M. J., Todling, R., Molod, A., Takacs, L., … Zhao, B. (2017). The Modern-Era Retrospective Analysis for Research and Applications, Version 2 (MERRA-2). <i>Journal of Climate, 30</i>(14), 5419–5454. https://doi.org/10.1175/JCLI-D-16-0758.1",
    "Hamed, K. H., y Rao, A. R. (1998). A modified Mann-Kendall trend test for autocorrelated data. <i>Journal of Hydrology, 204</i>(1–4), 182–196. https://doi.org/10.1016/S0022-1694(97)00125-X",
    "Hersbach, H., Bell, B., Berrisford, P., Hirahara, S., Horányi, A., Muñoz-Sabater, J., … Thépaut, J.-N. (2020). The ERA5 global reanalysis. <i>Quarterly Journal of the Royal Meteorological Society, 146</i>(730), 1999–2049. https://doi.org/10.1002/qj.3803",
    "Hinojosa Guzmán, B., Maillard, O., y Saucedo, D. (2021). Temperatura de la superficie terrestre y escenarios climáticos por el cambio de uso de suelo en los municipios metropolitanos del departamento de Santa Cruz, Bolivia. <i>Ecología en Bolivia, 56</i>(1), 17–28. http://www.scielo.org.bo/scielo.php?script=sci_abstract&amp;pid=S1605-25282021000100003",
    "Hunziker, S., Gubler, S., Calle, J., Moreno, I., Andrade, M., Velarde, F., … Brönnimann, S. (2017). Identifying, attributing, and overcoming common data quality issues of manned station observations. <i>International Journal of Climatology, 37</i>(11), 4131–4145. https://doi.org/10.1002/joc.5037",
    "Instituto Nacional de Estadística. (2026). <i>Precipitación acumulada y temperatura media ambiente mensual, por ciudades capitales, 1990–2026</i> [cuadros estadísticos, con datos del SENAMHI]. https://www.ine.gob.bo/index.php/medio-ambiente/clima-y-atmosfera/",
    "Kalnay, E., y Cai, M. (2003). Impact of urbanization and land-use change on climate. <i>Nature, 423</i>(6939), 528–531. https://doi.org/10.1038/nature01675",
    "Kendall, M. G. (1975). <i>Rank correlation methods</i> (4.ª ed.). Charles Griffin.",
    "Killeen, T. J., Calderon, V., Soria, L., Quezada, B., Steininger, M. K., Harper, G., Solórzano, L. A., y Tucker, C. J. (2007). Thirty years of land-cover change in Bolivia. <i>Ambio, 36</i>(7), 600–606. https://doi.org/10.1579/0044-7447(2007)36[600:TYOLCI]2.0.CO;2",
    "Lavers, D. A., Simmons, A., Vamborg, F., y Rodwell, M. J. (2022). An evaluation of ERA5 precipitation for climate monitoring. <i>Quarterly Journal of the Royal Meteorological Society, 148</i>(748), 3152–3165. https://doi.org/10.1002/qj.4351",
    "Leite-Filho, A. T., de Sousa Pontes, V. Y., y Costa, M. H. (2019). Effects of deforestation on the onset of the rainy season and the duration of dry spells in southern Amazonia. <i>Journal of Geophysical Research: Atmospheres, 124</i>(10), 5268–5281. https://doi.org/10.1029/2018JD029537",
    "Liebmann, B., y Marengo, J. A. (2001). Interannual variability of the rainy season and rainfall in the Brazilian Amazon Basin. <i>Journal of Climate, 14</i>(22), 4308–4318. https://doi.org/10.1175/1520-0442(2001)014&lt;4308:IVOTRS&gt;2.0.CO;2",
    "Lopes, F. M., Dutra, E., y Boussetta, S. (2024). Evaluation of daily temperature extremes in the ECMWF operational weather forecasts and ERA5 reanalysis. <i>Atmosphere, 15</i>(1), 93. https://doi.org/10.3390/atmos15010093",
    "Manoli, G., Fatichi, S., Schläpfer, M., Yu, K., Crowther, T. W., Meili, N., Burlando, P., Katul, G. G., y Bou-Zeid, E. (2019). Magnitude of urban heat islands largely explained by climate and population. <i>Nature, 573</i>(7772), 55–60. https://doi.org/10.1038/s41586-019-1512-9",
    "Mann, H. B. (1945). Nonparametric tests against trend. <i>Econometrica, 13</i>(3), 245–259. https://doi.org/10.2307/1907187",
    "Marengo, J. A., Liebmann, B., Grimm, A. M., Misra, V., Silva Dias, P. L., Cavalcanti, I. F. A., … Alves, L. M. (2012). Recent developments on the South American monsoon system. <i>International Journal of Climatology, 32</i>(1), 1–21. https://doi.org/10.1002/joc.2254",
    "Menne, M. J., Durre, I., Vose, R. S., Gleason, B. E., y Houston, T. G. (2012). An overview of the Global Historical Climatology Network-Daily database. <i>Journal of Atmospheric and Oceanic Technology, 29</i>(7), 897–910. https://doi.org/10.1175/JTECH-D-11-00103.1",
    "Menne, M. J., Noone, S., Casey, N. W., Dunn, R. H., McNeill, S., Kantor, D., Thorne, P. W., Orcutt, K., Cunningham, S., y Risavi, N. (2023). <i>Global Historical Climatology Network-Hourly (GHCNh), Version 1</i> [conjunto de datos]. NOAA National Centers for Environmental Information. https://doi.org/10.25921/jp3d-3v19",
    "Müller, R., Müller, D., Schierhorn, F., Gerold, G., y Pacheco, P. (2012). Proximate causes of deforestation in the Bolivian lowlands: An analysis of spatial dynamics. <i>Regional Environmental Change, 12</i>(3), 445–459. https://doi.org/10.1007/s10113-011-0259-0",
    "Muñoz-Sabater, J., Dutra, E., Agustí-Panareda, A., Albergel, C., Arduini, G., Balsamo, G., … Thépaut, J.-N. (2021). ERA5-Land: A state-of-the-art global reanalysis dataset for land applications. <i>Earth System Science Data, 13</i>(9), 4349–4383. https://doi.org/10.5194/essd-13-4349-2021",
    "Pettitt, A. N. (1979). A non-parametric approach to the change-point problem. <i>Journal of the Royal Statistical Society: Series C (Applied Statistics), 28</i>(2), 126–135. https://doi.org/10.2307/2346729",
    "Polasky, A., Sapkota, V., Forest, C. E., y Fuentes, J. D. (2025). Discrepancies in precipitation trends between observational and reanalysis datasets in the Amazon Basin. <i>Scientific Reports, 15</i>, 7268. https://doi.org/10.1038/s41598-025-87418-5",
    "Reichle, R. H., Liu, Q., Koster, R. D., Draper, C. S., Mahanama, S. P. P., y Partyka, G. S. (2017). Land surface precipitation in MERRA-2. <i>Journal of Climate, 30</i>(5), 1643–1664. https://doi.org/10.1175/JCLI-D-16-0570.1",
    "Ronchail, J. (1989). Advections polaires en Bolivie: Mise en évidence et caractérisation des effets climatiques. <i>Hydrologie Continentale, 4</i>(1), 49–56. https://www.documentation.ird.fr/hor/fdi:27281",
    "Rozante, J. R., Ramirez, E., y Fernandes, A. de A. (2022). A newly developed South American Mapping of Temperature with estimated lapse rate corrections. <i>International Journal of Climatology, 42</i>(4), 2135–2152. https://doi.org/10.1002/joc.7356",
    "Rozante, J. R., Rozante, G., y Cavalcanti, I. F. A. (2025). Long-term temperature and precipitation trends across South America, urban centers, and Brazilian biomes. <i>Atmosphere, 16</i>(12), 1332. https://doi.org/10.3390/atmos16121332",
    "Salazar, Á., Larrea-Alcázar, D. M., Bertin, A., Gouin, N., Pareja, A., Morales, L., Maillard, O., Ocampo-Melgar, D., y Squeo, F. A. (2025). Spatio-temporal evaluation of MSWEP, CHIRPS and ERA5-Land reveals regional-specific responses across complex topography in Bolivia. <i>Atmosphere, 16</i>(11), 1281. https://doi.org/10.3390/atmos16111281",
    "Schneider, U., Becker, A., Finger, P., Rustemeier, E., y Ziese, M. (2020). <i>GPCC Full Data Monthly Product Version 2020 at 0.5°: Monthly land-surface precipitation from rain-gauges built on GTS-based and historical data</i> [conjunto de datos]. Global Precipitation Climatology Centre, Deutscher Wetterdienst. https://doi.org/10.5676/DWD_GPCC/FD_M_V2020_050",
    "Seiler, C., Hutjes, R. W. A., y Kabat, P. (2013). Climate variability and trends in Bolivia. <i>Journal of Applied Meteorology and Climatology, 52</i>(1), 130–146. https://doi.org/10.1175/JAMC-D-12-0105.1",
    "Sen, P. K. (1968). Estimates of the regression coefficient based on Kendall's tau. <i>Journal of the American Statistical Association, 63</i>(324), 1379–1389. https://doi.org/10.1080/01621459.1968.10480934",
    "Seneviratne, S. I., Zhang, X., Adnan, M., Badi, W., Dereczynski, C., Di Luca, A., … Zhou, B. (2021). Weather and climate extreme events in a changing climate. En V. Masson-Delmotte et al. (Eds.), <i>Climate Change 2021: The Physical Science Basis</i> (pp. 1513–1766). Cambridge University Press. https://doi.org/10.1017/9781009157896.013",
    "Simmons, A., Hersbach, H., Muñoz-Sabater, J., Nicolas, J., Vamborg, F., Berrisford, P., de Rosnay, P., Willett, K., y Woollen, J. (2021). <i>Low frequency variability and trends in surface air temperature and humidity from ERA5 and other datasets</i> (ECMWF Technical Memorandum 881). ECMWF. https://doi.org/10.21957/ly5vbtbfd",
    "Skansi, M. de los M., Brunet, M., Sigró, J., Aguilar, E., Arevalo Groening, J. A., Bentancur, O. J., … Jones, P. D. (2013). Warming and wetting signals emerging from analysis of changes in climate extreme indices over South America. <i>Global and Planetary Change, 100</i>, 295–307. https://doi.org/10.1016/j.gloplacha.2012.11.004",
    "Theil, H. (1950). A rank-invariant method of linear and polynomial regression analysis, I, II, III. <i>Proceedings of the Koninklijke Nederlandse Akademie van Wetenschappen, 53</i>, 386–392, 521–525, 1397–1412.",
    "World Meteorological Organization (2017). <i>WMO guidelines on the calculation of climate normals</i> (WMO-No. 1203). https://library.wmo.int/records/item/55797",
    "Yue, S., Pilon, P., Phinney, B., y Cavadias, G. (2002). The influence of autocorrelation on the ability to detect trend in hydrological series. <i>Hydrological Processes, 16</i>(9), 1807–1829. https://doi.org/10.1002/hyp.1095",
    "Zhang, X., Hegerl, G., Zwiers, F. W., y Kenyon, J. (2005). Avoiding inhomogeneity in percentile-based indices of temperature extremes. <i>Journal of Climate, 18</i>(11), 1641–1651. https://doi.org/10.1175/JCLI3366.1",
    "Zhang, X., Alexander, L., Hegerl, G. C., Jones, P., Klein Tank, A., Peterson, T. C., Trewin, B., y Zwiers, F. W. (2011). Indices for monitoring changes in extremes based on daily temperature and precipitation data. <i>WIREs Climate Change, 2</i>(6), 851–870. https://doi.org/10.1002/wcc.147",
    "Zippenfenig, P. (2023). <i>Open-Meteo.com Weather API</i> [Software]. Zenodo. https://doi.org/10.5281/zenodo.7970649",
]

CSS = """
@page { size: A4; margin: 22mm 21mm 20mm; }
html { font-family: Cambria, Georgia, 'Times New Roman', serif; font-size: 10.6pt; line-height: 1.42; color: #111; }
body { margin: 0; hyphens: auto; }
p { margin: 0 0 7pt; text-align: justify; }
h1 { font-family: Arial, sans-serif; font-size: 17pt; line-height: 1.22; margin: 6pt 0 8pt; font-weight: 700; text-align: left; }
h2 { font-family: Arial, sans-serif; font-size: 11.5pt; margin: 14pt 0 5pt; break-after: avoid; }
h3 { font-family: Arial, sans-serif; font-size: 10.5pt; margin: 10pt 0 4pt; font-weight: 700; color: #333; break-after: avoid; }
.preprint { font-family: Arial, sans-serif; font-size: 8pt; color: #7a1f1f; border: 1px solid #d9b3b3; padding: 4pt 7pt; margin-bottom: 8pt; }
.title-en { font-family: Arial, sans-serif; font-size: 11pt; color: #444; font-style: italic; margin: -2pt 0 10pt; }
.authors { font-family: Arial, sans-serif; font-size: 10pt; margin: 0 0 2pt; }
.affil { font-family: Arial, sans-serif; font-size: 8.5pt; color: #444; margin: 0 0 1pt; }
.abstract { background: #f5f6f8; border-left: 3px solid #0072B2; padding: 6pt 10pt 4pt; margin: 10pt 0; box-decoration-break: clone; -webkit-box-decoration-break: clone; }
.abstract h2 { margin-top: 2pt; }
.abstract p { font-size: 9.6pt; }
.kw { font-size: 9pt !important; }
figure { margin: 10pt 0; break-inside: avoid; }
figure.fig img { width: 100%; display: block; }
figcaption { font-family: Arial, sans-serif; font-size: 8.3pt; line-height: 1.35; color: #222; margin-top: 4pt; text-align: justify; }
figure.table figcaption { margin: 0 0 4pt; }
table { width: 100%; border-collapse: collapse; font-family: Arial, sans-serif; font-size: 7.9pt; border-top: 1.2px solid #111; border-bottom: 1.2px solid #111; }
thead th { border-bottom: 0.8px solid #111; text-align: left; padding: 3pt 4pt; font-weight: 700; vertical-align: bottom; }
td { padding: 2.2pt 4pt; vertical-align: top; border-bottom: 0.4px solid #e2e2e2; }
.small table { font-size: 7.2pt; }
.whole td:not(:nth-child(2)), .events td:not(:nth-child(2)):not(:last-child) { white-space: nowrap; }
.tnote { font-family: Arial, sans-serif; font-size: 7.5pt; color: #444; }
.refs p { padding-left: 14pt; text-indent: -14pt; font-size: 8.8pt; text-align: left; margin-bottom: 3.5pt; overflow-wrap: anywhere; }
b { font-weight: 700; }
"""


def main():
    OUTDIR.mkdir(parents=True, exist_ok=True)
    today = date.today().strftime("%d/%m/%Y")
    html = f"""<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Calentamiento concentrado al final de la estación seca en Santa Cruz de la Sierra, Bolivia (1979–2025)</title><style>{CSS}</style></head><body>
<div class="preprint">Preprint no revisado por pares · versión del {today} · Este manuscrito no ha sido aceptado por ninguna revista.</div>
<h1>Calentamiento concentrado al final de la estación seca en Santa Cruz de la Sierra, Bolivia (1979–2025): el reanálisis ERA5 contrastado con estaciones, pluviómetros y MERRA-2</h1>
<p class="title-en">Warming concentrated at the end of the dry season in Santa Cruz de la Sierra, Bolivia (1979–2025): ERA5 reanalysis checked against stations, gauge analyses and MERRA-2</p>
<p class="authors"><b>{AUTHOR}</b> · ORCID: https://orcid.org/{ORCID}</p>
<p class="affil">{AFFIL}</p>
<p class="affil">Correspondencia: {EMAIL}</p>
{body()}
<h2>Referencias</h2><div class="refs">{''.join(f'<p>{r}</p>' for r in REFS)}</div>
</body></html>"""
    html = re.sub(r"(?<=\d) (?=(?:°C|%|mm|km/h|km|m s|hPa|kPa|MJ|kWh|horas|días|h\\b))", "\u00a0", html)
    html = re.sub(r"\b(p|r) (=|&lt;) (?=[\d−])", "\\1\u00a0\\2\u00a0", html)
    path = OUTDIR / "manuscrito.html"
    path.write_text(html, encoding="utf-8")
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        br = p.chromium.launch(channel="msedge", headless=True)
        pg = br.new_page()
        pg.goto(path.as_uri())
        pg.wait_for_timeout(800)
        pg.pdf(path=str(OUTDIR / "manuscrito.pdf"), format="A4", print_background=True, display_header_footer=True,
               header_template="<span></span>",
               footer_template='<div style="font-family:Arial;font-size:7pt;color:#777;width:100%;text-align:center"><span class="pageNumber"></span> / <span class="totalPages"></span></div>',
               margin={"top": "20mm", "bottom": "18mm", "left": "20mm", "right": "20mm"})
        br.close()
    words = len(__import__("re").sub(r"<[^>]+>", " ", html).split())
    print(f"[OK] paper/output/manuscrito.pdf (~{words} palabras con tablas y referencias)")


if __name__ == "__main__":
    main()
