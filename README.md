**Español** · [English](README.en.md)

# Clima SCZ — el clima de Santa Cruz de la Sierra, desde 1979

[![Actualizar datos y publicar](https://github.com/Duranishhh/clima-scz/actions/workflows/update.yml/badge.svg)](https://github.com/Duranishhh/clima-scz/actions/workflows/update.yml)
[![Datos: CC BY 4.0](https://img.shields.io/badge/datos-CC%20BY%204.0-blue)](https://creativecommons.org/licenses/by/4.0/)
[![Código: MIT](https://img.shields.io/badge/c%C3%B3digo-MIT-lightgrey)](LICENSE)
[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.25819797.svg)](https://doi.org/10.5281/zenodo.25819797)

**Portal: https://duranishhh.github.io/clima-scz/**

Un portal abierto con **57 variables climáticas diarias** de Santa Cruz de la Sierra, Bolivia, desde 1979 hasta hoy: temperatura, lluvia, viento, sol, humedad, presión, nubes, suelo y más. **Se actualiza solo cada mañana**, y cualquiera puede explorar, comparar y analizar los datos sin programar.

<p align="center">
  <a href="https://duranishhh.github.io/clima-scz/">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/img/portal-dark.webp">
      <img src="docs/img/portal-light.webp" alt="Inicio del portal: mapa de Santa Cruz con sus anillos, el tiempo medido ahora y el pronóstico">
    </picture>
  </a>
</p>

## Qué se puede investigar

- **Calentamiento**: temperatura media, máximas y mínimas, días y noches extremos, siempre comparados con 1991–2020.
- **Lluvia y agua**: cuánto y cuándo llueve, el inicio de la época de lluvias, las rachas secas, la demanda de agua de la atmósfera y la humedad del suelo.
- **Surazos**: cada frente frío del registro, cuándo llegan y cómo cambian la temperatura y la presión.
- **Viento y sol**: de dónde viene el viento en cada época y cuánta energía solar llega mes a mes.
- **¿Qué tan confiable es?**: una comparación del reanálisis con los termómetros de los dos aeropuertos y con el pluviómetro oficial.

Las cifras de cada tema se recalculan solas con cada actualización y están en la sección [Análisis](https://duranishhh.github.io/clima-scz/#/analisis) del portal. Cada capítulo va acompañado de figuras animadas que entran por los costados al llegar a él y se van al terminarlo; algunas las mueve la propia lectura: el helado se derrite a medida que se baja por el capítulo del calentamiento.

<p align="center">
  <a href="https://duranishhh.github.io/clima-scz/#/analisis">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/img/analisis-dark.webp">
      <img src="docs/img/analisis-light.webp" alt="Un capítulo de la sección Análisis, con una figura animada a cada lado del texto">
    </picture>
  </a>
</p>

## Qué hay en el portal

| Sección | Para qué |
|---|---|
| **Inicio** | Un mapa de la ciudad que muestra de dónde vienen los datos, el tiempo medido ahora en los aeropuertos y el pronóstico, las cifras clave, la curva histórica de cualquier variable, las barras del clima, la huella de cada día y el viento |
| **Explorar** | Las 57 variables de ERA5 y las 10 medidas en los aeropuertos, en un solo gráfico: varias a la vez, cada una dibujada como quieras (línea, área, barras, puntos, escalones), diaria, semanal, mensual o anual, como valores o como anomalías. Un botón superpone lo medido en el aeropuerto a lo que dice el modelo |
| **Laboratorio** | Comparar años, matriz de correlación, dispersión, distribución, umbrales y rachas, calendario, ciclo diario y rosa de vientos |
| **Tu día** | El tiempo que hizo en cualquier fecha desde 1979 (un cumpleaños, por ejemplo): cómo se compara con la misma fecha de cada año, qué marcaron los aeropuertos hora por hora, si hubo humo, lluvia o tormenta, si entró un surazo, cuánto cambió el clima desde entonces y una tarjeta para descargar o compartir |
| **Análisis** | Ocho capítulos: calentamiento, lluvia, surazos, viento, sol, suelo, una comparación con lo medido y el humo que anotan los aeropuertos |
| **Datos** | Fuentes, decisiones, limitaciones, un calendario de los días con y sin mediciones, cómo se calcula cada variable y las descargas: todo junto en un CSV, cada fuente por separado o los aeropuertos hora por hora |

<p align="center">
  <a href="https://duranishhh.github.io/clima-scz/#/tu-dia?d=2004-11-05">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/img/tu-dia-dark.webp">
      <img src="docs/img/tu-dia-light.webp" alt="La tarjeta de Tu día con las lecturas de los dos aeropuertos, el viento, la lluvia y la tormenta de cada hora">
    </picture>
  </a>
  <br><sub>El 5 de noviembre de 2004 en Tu día: un frente del sur bajó la temperatura de 30 a 15 °C en dos horas.</sub>
</p>

Cada gráfico se puede descargar como imagen, con su título, su leyenda y la fuente; en Explorar y en el Laboratorio, también sus datos en CSV. Cada vista se puede compartir con su link. El portal está en español e inglés, en tema claro y oscuro, y cambia de uno a otro sin recargar.

**El fondo muestra el tiempo que hace ahora en Santa Cruz**, según el último reporte de sus aeropuertos: sol o luna, nubes, lluvia con la fuerza y la inclinación del viento reales, tormenta, niebla o humo. De día pasan parabas, un tucán y un picaflor, salvo con lluvia fuerte, cuando se refugian; de noche salen cocuyos. Para ver otro clima se agrega `?clima=` a la dirección: [`lluvia`](https://duranishhh.github.io/clima-scz/?clima=lluvia), [`tormenta`](https://duranishhh.github.io/clima-scz/?clima=tormenta), [`despejado,dia`](https://duranishhh.github.io/clima-scz/?clima=despejado,dia), [`despejado,noche`](https://duranishhh.github.io/clima-scz/?clima=despejado,noche), `nublado`, `niebla`, `humo`, `viento` o `surazo`.

## Cómo funciona

```mermaid
flowchart LR
    A[Open-Meteo<br/>ERA5 / ERA5-Land<br/>datos horarios] -->|cada mañana,<br/>últimos 14 días| B[pipeline/update.py<br/>agrega a diario<br/>y valida]
    B --> C[(data/daily.csv<br/>versionado en git)]
    H[NOAA GHCNh<br/>reportes horarios de<br/>los dos aeropuertos] -->|cada mañana,<br/>el año en curso| I[pipeline/airports.py<br/>limpia y pasa<br/>a hora local]
    I --> J[(data/airports/<br/>un CSV por año)]
    J --> D
    J --> E
    C --> D[pipeline/build_web.py<br/>un JSON por variable]
    C --> E[analysis/compute.py<br/>cifras del análisis]
    D --> F[GitHub Pages<br/>sitio estático]
    E --> F
    F --> G[El navegador descarga solo<br/>las variables que muestra]
```

No hay servidor ni base de datos. Una GitHub Action descarga los días nuevos, los valida y vuelve a publicar el sitio. El navegador hace todos los cálculos (agregados, climatologías, correlaciones, umbrales) sobre archivos de ~25 KB por variable.

### Decisiones que importan

- **Un modelo fijo (ERA5-Seamless).** La opción por defecto de Open-Meteo cambia de modelo en 2017, y un cambio de modelo puede parecer un cambio de clima.
- **Desde 1979**, el inicio de la era satelital: antes, el reanálisis de esta región se apoya en muy pocas observaciones.
- **Agregación propia de datos horarios a diarios**, con reglas documentadas y la convención de horas de Open-Meteo corregida.
- **Umbrales relativos** (percentiles de cada fecha) para calor y frío, porque el reanálisis es más fresco que un termómetro en la ciudad.
- **Ningún valor extremo eliminado.** Solo se rechazan valores físicamente imposibles, y si aparece uno, no se publica nada.
- **Comparado con lo medido**: los termómetros de los aeropuertos Viru Viru y El Trompillo (lecturas horarias de NOAA) y el pluviómetro oficial (INE). El calentamiento coincide; la baja de la lluvia que muestra ERA5, no, y el portal lo dice.

Todo el detalle está en la [metodología](docs/es/methodology.md).

## Estructura

```
pipeline/            descarga, agregación, validación y archivos del portal (Python)
  config.py          punto, período, modelo, variables a descargar
  catalog.py         las 57 variables: cómo se calculan y cómo se muestran
  backfill.py        descarga histórica completa (una vez)
  update.py          actualización diaria incremental
  build_daily.py     horario -> data/daily.csv
  build_web.py       data/daily.csv -> web/data/*.json, y la página en inglés web/en/
  airports.py        lecturas horarias de los dos aeropuertos (NOAA) -> data/airports/
  ine.py             lluvia y temperatura oficiales de cada mes (INE) -> data/ine_santa_cruz.csv
  build_map.py       mapa de la ciudad desde OpenStreetMap -> web/assets/scz-map.svg
tools/build_art.py   ilustraciones de fondo (toborochi, sol, luna, nubes, tormenta) -> web/assets/art.svg
tools/check_i18n.mjs revisa que cada texto del portal tenga su traducción al inglés
tools/preload.mjs    lista en web/index.html los módulos de la primera página, para que se pidan todos a la vez
tools/echarts_bundle.mjs  arma la biblioteca de gráficos solo con lo que usa el portal -> web/vendor/
analysis/            el análisis del portal
  compute.py         cifras del análisis (corre cada día)
  validation.py      comparación con lo medido (estudio aparte)
  figures.py         figuras estáticas, imagen para redes y carrusel (no se versionan)
paper/               el artículo: descarga de las fuentes de comparación, análisis, figuras y manuscrito
data/                daily.csv, climatologías horarias, lecturas de los aeropuertos y serie del INE (versionados)
web/                 el portal: HTML, CSS y JavaScript sin dependencias de build
  i18n/es, i18n/en   todos los textos del portal, por sección, en español y en inglés
docs/es, docs/en     metodología en español e inglés
.github/workflows/   actualización diaria y publicación
```

## Reproducir

```bash
python -m venv .venv && source .venv/bin/activate     # en Windows: .venv\Scripts\activate
pip install -r requirements.txt

python -m pipeline.backfill      # ~1 hora: respeta los límites de la API gratuita
python -m pipeline.build_daily   # horario -> data/daily.csv
python -m pipeline.build_web     # archivos del portal
python -m analysis.compute       # análisis
python -m http.server -d web     # abrir http://localhost:8000
```

Para el día a día basta con `python -m pipeline.update`.

## El artículo y cómo citar

El estudio completo está publicado como preprint, sin revisión por pares todavía:

> Durán Cuenca, L. (2026). *Calentamiento concentrado al final de la estación seca en Santa Cruz de la Sierra, Bolivia (1979–2025): el reanálisis ERA5 contrastado con estaciones, pluviómetros y MERRA-2*. Zenodo. https://doi.org/10.5281/zenodo.25820072

Para citar los datos o el código:

> Durán Cuenca, L. (2026). *Clima SCZ: datos y código del clima de Santa Cruz de la Sierra, Bolivia (1979–2026)* (versión 1.0.0). Zenodo. https://doi.org/10.5281/zenodo.25819798

## Fuentes y licencia

Datos meteorológicos de [Open-Meteo.com](https://open-meteo.com/) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)), a partir del reanálisis ERA5 y ERA5-Land del [Copernicus Climate Change Service](https://climate.copernicus.eu/). Los valores horarios se agregaron a escala diaria. Las lecturas de los aeropuertos Viru Viru y El Trompillo son del archivo [GHCNh](https://www.ncei.noaa.gov/products/global-historical-climatology-network-hourly) de NOAA (dominio público). La lluvia y la temperatura oficiales de cada mes: Fuente: Instituto Nacional de Estadística, con datos del SENAMHI; no se pueden usar con fines comerciales sin permiso del INE. El tiempo actual de la página de inicio son los reportes METAR de los aeropuertos El Trompillo y Viru Viru, vía la [Iowa Environmental Mesonet](https://mesonet.agron.iastate.edu/) (Universidad Estatal de Iowa), y el pronóstico viene de la API de pronóstico de Open-Meteo. El mapa de la ciudad usa datos de © [OpenStreetMap](https://www.openstreetmap.org/copyright) (ODbL). Tipografías Unbounded, Bricolage Grotesque, Instrument Serif y UnifrakturCook, esta última solo para las letras de las rosas de los vientos (SIL Open Font License, incluidas en `web/fonts`), íconos de [Lucide](https://lucide.dev) (ISC) e íconos animados del tiempo de [Meteocons](https://github.com/basmilius/weather-icons), de Bas Milius (MIT, licencia en `web/assets/weather`). Los animales del fondo son animaciones de [LottieFiles](https://lottiefiles.com) (Lottie Simple License, en `web/assets/wildlife`): la paraba y el tucán de Summer kc y el picaflor de Ridwan Ridun. También son de LottieFiles las figuras de la sección Análisis; sus autores están en [`web/assets/figures/LICENSE.txt`](web/assets/figures/LICENSE.txt), y las mueve [lottie-web](https://github.com/airbnb/lottie-web) (MIT). Los gráficos usan [Apache ECharts](https://echarts.apache.org) (Apache 2.0).

Los datos se pueden usar y compartir citando la fuente e indicando que fueron transformados (agregados de horario a diario). Las referencias completas están en la [metodología](docs/es/methodology.md#11-citas).

El código es [MIT](LICENSE).

## Convención de idiomas

El portal y la documentación están en español, porque el proyecto es sobre Santa Cruz. Hay una traducción completa al inglés: el portal (botón **EN**), [README.en.md](README.en.md) y [docs/en](docs/en/). El código, los nombres de archivos y variables y los mensajes de commit están en inglés. Las dos versiones de cada documento se actualizan en el mismo commit.

**Cómo se traduce el portal.** El código no contiene textos: cada texto visible tiene una clave en `web/i18n/es/<sección>.js` y se muestra con `tr("clave")`. Para agregar un texto se escribe en español con una clave nueva; si todavía no tiene traducción, la página en inglés muestra el español en ese lugar, así que nunca se rompe. En cada publicación, `tools/check_i18n.mjs` avisa qué claves faltan en `web/i18n/en/` y cuáles sobran. Las fechas y los números se formatean según el idioma (`web/js/format.js`), y los nombres y descripciones de las variables en inglés están en `pipeline/catalog.py`. Cada idioma tiene su propia dirección, enlazada con `hreflang` para los buscadores.
