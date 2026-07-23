**Español** · [English](README.en.md)

# Clima SCZ — el clima de Santa Cruz de la Sierra, desde 1979

[![Actualizar datos y publicar](https://github.com/Duranzzz/clima-scz/actions/workflows/update.yml/badge.svg)](https://github.com/Duranzzz/clima-scz/actions/workflows/update.yml)
[![Datos: CC BY 4.0](https://img.shields.io/badge/datos-CC%20BY%204.0-blue)](https://creativecommons.org/licenses/by/4.0/)
[![Código: MIT](https://img.shields.io/badge/c%C3%B3digo-MIT-lightgrey)](LICENSE)

**Portal: https://duranzzz.github.io/clima-scz/**

Un portal abierto con **57 variables climáticas diarias** de Santa Cruz de la Sierra, Bolivia, desde 1979 hasta hoy: temperatura, lluvia, viento, sol, humedad, presión, nubes, suelo y más. **Se actualiza solo cada mañana**, y cualquiera puede explorar, comparar y analizar los datos sin programar.

![Temperatura media de cada año en Santa Cruz de la Sierra, 1979 a hoy, comparada con 1991–2020](analysis/figures/calentamiento_barras.png)

## Lo que muestran los datos

Cifras de 1979 a 2025 (años completos), calculadas con datos hasta diciembre de 2026. En el portal se recalculan solas cada día.

- **Santa Cruz se calentó 1,5 °C** en temperatura media: +0,33 °C por década, una tendencia significativa (p < 0,001). El termómetro del aeropuerto El Trompillo mide casi lo mismo: +0,31 °C por década. Cada década fue más cálida que la anterior, y los tres años más calurosos son 2020, 2024 y 2023.
- **Las noches cálidas se triplicaron**: de 20 por año en 1979–1988 a 66 en 2016–2025 (mínimas entre el 10 % más alto de lo normal para cada fecha).
- **La lluvia se concentra y disminuye**: un año normal trae 1.131 mm, el 63 % entre noviembre y marzo. La lluvia anual baja unos 46 mm por década, la época seca es cada vez más seca y las lluvias regulares empiezan unos 6 días más tarde por década. Son tendencias indicativas: la lluvia es lo menos preciso del reanálisis.
- **La atmósfera pide más agua**: la evapotranspiración de referencia sube 58 mm por década y el balance hídrico empeora unos 106 mm por década. Cuatro de los cinco años con el suelo más seco al final de la época seca son de la última década.
- **Unos 13 surazos por año**, sobre todo de julio a septiembre, sin un cambio claro en su frecuencia. Con su llegada, la temperatura media baja en promedio 7 °C.
- **Qué tan confiable es todo esto**: el reanálisis sigue al termómetro del aeropuerto día a día (correlación de 0,93 en la media). Las mínimas coinciden, pero las máximas del modelo son 1,9 °C más bajas y suben más rápido que en la estación. Por eso el análisis se apoya en la media y en las noches, y todos los umbrales son relativos.

<p>
  <img src="analysis/figures/temperatura_anual.png" width="49%" alt="Temperatura media anual de Santa Cruz, 1979 a 2025, con su tendencia">
  <img src="analysis/figures/validacion_estacion.png" width="49%" alt="Anomalía anual de la temperatura media: reanálisis ERA5 frente a la estación El Trompillo">
</p>

El análisis completo, con gráficos interactivos, está en la sección [Análisis](https://duranzzz.github.io/clima-scz/#/analisis) del portal.

## Qué hay en el portal

| Sección | Para qué |
|---|---|
| **Inicio** | El tiempo ahora y el pronóstico de 7 días, las cifras clave, un gráfico de barras por año y cómo viene el año frente a lo normal |
| **Explorar** | Cualquiera de las 57 variables en el tiempo, varias a la vez, diaria, semanal, mensual o anual, como valores o como anomalías frente a 1991–2020 |
| **Laboratorio** | Comparar años, matriz de correlación, dispersión, distribución, umbrales y rachas, calendario, ciclo diario y rosa de vientos |
| **Análisis** | Siete capítulos: calentamiento, lluvia, surazos, viento, sol, suelo y una validación contra la estación del aeropuerto |
| **Datos** | Fuente, decisiones, limitaciones, cómo se calcula cada variable y descarga completa en CSV |

Cada gráfico tiene su tabla de datos y su botón de descarga, y cada vista se puede compartir con su link.

## Cómo funciona

```mermaid
flowchart LR
    A[Open-Meteo<br/>ERA5 / ERA5-Land<br/>datos horarios] -->|cada mañana,<br/>últimos 14 días| B[pipeline/update.py<br/>agrega a diario<br/>y valida]
    B --> C[(data/daily.csv<br/>versionado en git)]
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
- **Validado contra una estación real** (El Trompillo, NOAA GHCN-Daily).

Todo el detalle está en la [metodología](docs/es/methodology.md).

## Estructura

```
pipeline/            descarga, agregación, validación y archivos del portal (Python)
  config.py          punto, período, modelo, variables a descargar
  catalog.py         las 57 variables: cómo se calculan y cómo se muestran
  backfill.py        descarga histórica completa (una vez)
  update.py          actualización diaria incremental
  build_daily.py     horario -> data/daily.csv
  build_web.py       data/daily.csv -> web/data/*.json
analysis/            el análisis del portal
  compute.py         cifras del análisis (corre cada día)
  validation.py      comparación con la estación (estudio único)
  figures.py         figuras estáticas, imagen para redes y carrusel
data/                daily.csv y climatologías horarias (versionados)
web/                 el portal: HTML, CSS y JavaScript sin dependencias de build
docs/es, docs/en     metodología en español e inglés
.github/workflows/   actualización diaria y publicación
```

## Reproducir

```bash
python -m venv .venv && source .venv/bin/activate     # en Windows: .venv\Scripts\activate
pip install -r requirements-extra.txt

python -m pipeline.backfill      # ~1 hora: respeta los límites de la API gratuita
python -m pipeline.build_daily   # horario -> data/daily.csv
python -m pipeline.build_web     # archivos del portal
python -m analysis.compute       # análisis
python -m http.server -d web     # abrir http://localhost:8000
```

Para el día a día basta con `pip install -r requirements.txt` y `python -m pipeline.update`.

## Fuentes y licencia

Datos meteorológicos de [Open-Meteo.com](https://open-meteo.com/) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)), a partir del reanálisis ERA5 y ERA5-Land del [Copernicus Climate Change Service](https://climate.copernicus.eu/). Los valores horarios se agregaron a escala diaria. La validación usa datos de la estación El Trompillo de NOAA GHCN-Daily, obtenidos con [Meteostat](https://meteostat.net/); solo se publican estadísticas derivadas. El pronóstico de la página de inicio se consulta en vivo a la API de pronóstico de Open-Meteo.

El código es [MIT](LICENSE).

## Convención de idiomas

El portal y la documentación están en español, porque el proyecto es sobre Santa Cruz. Hay una traducción completa al inglés ([README.en.md](README.en.md), [docs/en](docs/en/)). El código, los nombres de archivos y variables y los mensajes de commit están en inglés. Las dos versiones de cada documento se actualizan en el mismo commit.
