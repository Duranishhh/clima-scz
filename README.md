**Español** · [English](README.en.md)

# Estudio del clima de Santa Cruz de la Sierra (2000–2026)

Proyecto de análisis de datos sobre el clima de Santa Cruz de la Sierra, Bolivia, a lo largo de 26 años (1 de enero de 2000 – 30 de junio de 2026). Construye una **tabla maestra** limpia y documentada a partir de dos fuentes independientes, para luego publicar los hallazgos como un **artículo técnico** y, después, como un **dashboard web interactivo** apoyado en el análisis del artículo.

## Por qué dos fuentes de datos

El proyecto combina deliberadamente dos tipos de datos muy distintos, para contrastar un modelo climático contra una medición real:

| Fuente | Qué es en realidad | Cobertura | Precisión |
|---|---|---|---|
| **Open-Meteo** (`archive-api.open-meteo.com`) | **Reanálisis ERA5 / ERA5-Land** (ECMWF) — un modelo climático en grilla, no una estación física | 100% continua, sin vacíos | Modelada/estimada, no observada directamente |
| **NOAA / Meteostat** (librería `meteostat`, datos GHCN) | Una estación meteorológica física real cerca de Santa Cruz | Con vacíos, inconsistente | Observación directa, pero incompleta |

Esto permite (a) tener una serie sin vacíos para el análisis de tendencias de largo plazo, y (b) validar y corregir esa serie contra observaciones reales, en lugar de confiar ciegamente en un modelo.

## Hoja de ruta

1. **Extracción** — descarga independiente de cada fuente (`scripts/extraction/`). ✅ Hecho.
2. **Limpieza** — cada fuente se limpia por separado antes de fusionar, para que cualquier error sea rastreable a Open-Meteo, a NOAA o al propio paso de fusión (`scripts/cleaning/`). ✅ Hecho — ver [`docs/es/cleaning.md`](docs/es/cleaning.md).
3. **Integración** — fusión de ambas tablas limpias en la tabla maestra (`scripts/integration/`). ⬜ Sin empezar.
4. **Análisis** — análisis exploratorio y estadístico de la tabla maestra, respondiendo las preguntas que cubrirá el artículo. ⬜ Sin empezar.
5. **Artículo** — redacción de metodología y hallazgos, publicado en LinkedIn/Medium. ⬜ Sin empezar.
6. **Dashboard web** — sitio interactivo complementario que presenta los hallazgos del artículo, construido como proyecto separado que consume la tabla maestra publicada (ver [División de repositorios](#división-de-repositorios)). ⬜ Sin empezar.

## División de repositorios

Este repositorio (`ClimateProject`) es dueño del **pipeline de datos, el análisis y el artículo**. El **dashboard web es un repositorio aparte** que consume la tabla maestra terminada como insumo, en vez de arrastrar el pipeline completo (herramientas distintas — Python acá, un stack web JS/TS allá — y un destino de despliegue distinto). El repositorio del dashboard leerá la tabla maestra desde un *release*/exportación versionada de este proyecto, no desde una dependencia viva.

## Estructura del repositorio

```
data/
  raw/                  Salida de extracción sin tocar, un CSV por fuente
  interim/              Tablas limpias por fuente
  processed/            La tabla maestra
docs/
  en/ , es/             Los mismos documentos en inglés y español (nombres de archivo idénticos)
scripts/
  extraction/           Descarga de datos crudos de Open-Meteo y NOAA/Meteostat
  cleaning/             Limpieza por fuente (estrategia de faltantes, dtypes, atípicos)
  integration/          Fusión de ambas fuentes limpias en la tabla maestra
  analysis/             Análisis exploratorio que alimenta el artículo
```

Los datos fluyen estrictamente en una dirección (`raw → interim → processed`) y cada etapa la escribe exactamente un script, de modo que cualquier valor de la tabla maestra puede rastrearse hasta el paso que lo produjo. Los archivos de datos están en `.gitignore`: son totalmente reproducibles desde el pipeline, así que versionarlos solo inflaría el repositorio. La tabla maestra se publicará como artefacto de *release* una vez que se estabilice.

## Datos

- Open-Meteo: 9.678 registros diarios, 31 columnas, sin nulos (prefijo `om_`).
- NOAA/Meteostat: 9.651 registros diarios, 17 columnas, con faltantes que van del 0% al 100% según la variable (prefijo `noaa_`).

Diccionarios de columnas completos en [`docs/es/extraction.md`](docs/es/extraction.md); decisiones de limpieza en [`docs/es/cleaning.md`](docs/es/cleaning.md).

## Reproducir la extracción

```bash
pip install -r requirements.txt
python scripts/extraction/download_openmeteo.py
python scripts/extraction/download_noaa_meteostat.py
```

## Convención de idiomas

El proyecto es sobre Santa Cruz, así que **el español es el idioma principal de la documentación**. El inglés se mantiene como traducción completa para que el trabajo sea legible fuera de Bolivia.

- **Prosa** (README, `docs/`) — español e inglés, en paralelo.
- **Todo lo técnico** — solo inglés: nombres de variables y columnas, nombres de archivos y carpetas, comentarios y *docstrings* del código, salida de consola y mensajes de commit.

Ambos idiomas usan **nombres de archivo idénticos** (`docs/es/cleaning.md` ↔ `docs/en/cleaning.md`), que es la convención que asumen las herramientas de i18n (Docusaurus, MkDocs, Hugo) para emparejar traducciones. Cada documento enlaza a su equivalente en la cabecera.

> Regla de mantenimiento: **las dos versiones se actualizan en el mismo commit.** Documentación bilingüe duplica el trabajo de edición y, si se permite que una versión se adelante a la otra, las traducciones se desincronizan en silencio y dejan de ser confiables.

## Licencia

MIT — ver [LICENSE](LICENSE).
