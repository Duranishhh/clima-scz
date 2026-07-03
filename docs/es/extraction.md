**Español** · [English](../en/extraction.md)

# Extracción

Dos scripts independientes en `scripts/extraction/`, uno por fuente. Ambos apuntan a Santa Cruz de la Sierra (`-17.7833, -63.1833`) para el período 2000-01-01 a 2026-06-30 y escriben un CSV diario consolidado en `data/raw/`.

```bash
pip install -r requirements.txt
python scripts/extraction/download_openmeteo.py
python scripts/extraction/download_noaa_meteostat.py
```

Ambos scripts traen directamente las variables de resolución diaria, más variables de resolución horaria que se agregan a escala diaria (media/máximo, según la variable) y se fusionan. Por eso algunas columnas llevan un sufijo con su intención de agregación (p. ej. `_mean`, `_max`) aunque se originen en datos horarios.

## La extracción extrae, nada más

Las tablas crudas son un registro honesto de lo que devolvió cada API: **en esta etapa no ocurre ninguna imputación, ni eliminación de columnas, ni tratamiento de valores atípicos.** Todo eso le corresponde a `scripts/cleaning/`.

Esto importa porque una versión anterior del script de NOAA rellenaba `noaa_rhum_mean` desde el agregado horario y eliminaba columnas totalmente nulas antes de guardar. El efecto era una tabla cruda que se veía mucho más completa de lo que la estación realmente era: `noaa_rhum_mean` mostraba 0% de faltantes cuando el registro diario tiene en realidad 69,9% de faltantes. Mover esas decisiones a la etapa de limpieza mantiene los faltantes visibles y auditables.

### Agregación circular de la dirección del viento

La dirección del viento es un rumbo de brújula, así que no puede promediarse aritméticamente: la media de 350° y 10° es 0° (norte), pero un promedio simple devuelve 180° (sur). El script de NOAA agrega el `wdir` horario con una media vectorial/circular (`circular_mean_deg`).

La versión aritmética anterior producía un artefacto visible: solo 4 días caían en el rango 0–45° contra 3.138 en 315–360°, una discontinuidad a través de un límite que es físicamente continuo, con la masa desplazada acumulándose cerca de 180°. Después de la corrección esos mismos rangos contienen 166 y 4.409 días, y la distribución se resuelve en el régimen de vientos bimodal real de la región: los nortes predominantes, más un modo del sur que corresponde a las incursiones de frentes fríos conocidas como *surazos*.

## Open-Meteo (`data/raw/openmeteo_2000_2026.csv`)

Fuente: Open-Meteo Archive API (`archive-api.open-meteo.com`) — reanálisis ERA5/ERA5-Land. 9.678 registros diarios, 31 columnas, sin nulos.

| Columna | Descripción | Origen |
|---|---|---|
| `date` | Fecha calendario | — |
| `om_temp_mean` / `om_tmin` / `om_tmax` | Temperatura del aire, 2m — media/mín/máx (°C) | Diario |
| `om_app_temp_mean` / `om_app_tmin` / `om_app_tmax` | Temperatura aparente (sensación térmica) (°C) | Diario |
| `om_prcp_sum` | Precipitación total (mm) | Diario |
| `om_rain_sum` | Solo lluvia (mm) | Diario |
| `om_snow_sum` | Nevada (cm) | Diario |
| `om_prcp_hours` | Horas con precipitación medible | Diario |
| `om_wspd_max` | Velocidad máx. del viento, 10m (km/h) | Diario |
| `om_wpgt_max` | Ráfaga máx. de viento, 10m (km/h) | Diario |
| `om_wdir_dom` | Dirección dominante del viento, 10m (grados) | Diario |
| `om_rad_sum` | Suma de radiación de onda corta (MJ/m²) | Diario |
| `om_sun_sec` | Duración de insolación (segundos) | Diario |
| `om_daylight_sec` | Duración de la luz diurna (segundos) | Diario |
| `om_et0` | Evapotranspiración de referencia, FAO (mm) | Diario |
| `om_weather_code` | Código de condición meteorológica OMM | Diario |
| `om_rhum_mean` | Humedad relativa, 2m (%) | Horario → media |
| `om_dew_point_mean` | Punto de rocío, 2m (°C) | Horario → media |
| `om_pres_msl_mean` | Presión a nivel medio del mar (hPa) | Horario → media |
| `om_pres_surface_mean` | Presión en superficie (hPa) | Horario → media |
| `om_cloud_cover_mean` | Nubosidad total (%) | Horario → media |
| `om_cloud_low_mean` / `om_cloud_mid_mean` / `om_cloud_high_mean` | Nubosidad por banda de altitud (%) | Horario → media |
| `om_vpd_mean` | Déficit de presión de vapor (kPa) | Horario → media |
| `om_wspd_100m_max` | Velocidad máx. del viento, 100m (km/h) | Horario → máx |
| `om_soil_temp_0_7cm_mean` | Temperatura del suelo, 0–7cm (°C) | Horario → media |
| `om_soil_moist_0_7cm_mean` | Humedad del suelo, 0–7cm (m³/m³) | Horario → media |

## NOAA / Meteostat (`data/raw/noaa_2000_2026.csv`)

Fuente: la estación física más cercana a Santa Cruz, consultada mediante la librería `meteostat` (respaldada por GHCN). 9.651 registros diarios, 17 columnas. El reporte de la estación es inconsistente — la cobertura varía fuertemente según la variable, que es justamente la razón de ser de la etapa de limpieza.

| Columna | Descripción | Origen | % nulos |
|---|---|---|---|
| `date` | Fecha calendario | — | 0% |
| `noaa_temp_mean` | Temperatura media (°C) | Diario | 14,9% |
| `noaa_tmin` | Temperatura mínima (°C) | Diario | 48,6% |
| `noaa_tmax` | Temperatura máxima (°C) | Diario | 14,9% |
| `noaa_rhum_mean` | Humedad relativa (%) | Diario | 69,9% |
| `noaa_prcp_sum` | Precipitación (mm) | Diario | 73,3% |
| `noaa_wspd_mean` | Velocidad del viento (km/h) | Diario | 69,9% |
| `noaa_wpgt_max` | Ráfaga de viento (km/h) | Diario | 93,7% |
| `noaa_pres_mean` | Presión atmosférica, nivel del mar (hPa) | Diario | 69,9% |
| `noaa_cldc_mean` | Nubosidad (octas, 0–8) | Diario | 85,3% |
| `snwd` | Espesor de nieve (mm) — nunca reportado en esta estación | Diario | 100% |
| `noaa_tsun_min` | Duración de insolación (min) — nunca reportada en esta estación | Diario | 100% |
| `noaa_rhum_from_hourly` | Humedad relativa (%), agregado horario | Horario → media | 0% |
| `noaa_wdir_from_hourly` | Dirección del viento (grados), agregado horario | Horario → media circular | 0% |
| `noaa_wpgt_from_hourly` | Ráfaga de viento (km/h), agregado horario | Horario → máx | 93,7% |
| `noaa_pres_from_hourly` | Presión, nivel del mar (hPa), agregado horario | Horario → media | 0,9% |
| `noaa_weather_code` | Código de condición de Meteostat (1–27) | Horario → máx | 66,4% |

Nótese que varias variables aparecen dos veces — una como el resumen diario propio de la estación y otra re-derivada del registro horario (`_from_hourly`). Las dos discrepan mucho más en cobertura que en valor (p. ej. presión: 69,9% vs. 0,9% de faltantes, correlación 0,99 donde ambas existen), algo que la etapa de limpieza aprovecha para consolidar cada par en una sola columna.

Verificaciones de coherencia sobre la tabla cruda: 0 fechas duplicadas, 0 filas con `tmin > tmax`, 0 filas con `temp_mean` fuera de `[tmin, tmax]`. Veintisiete días calendario están ausentes del archivo por completo, en vez de presentes-y-nulos, y se agrupan (12 días consecutivos en nov–dic de 2004, 3 en jul de 2013), lo que apunta a cortes de la estación y no a pérdida aleatoria.
