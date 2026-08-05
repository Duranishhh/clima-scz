**Español** · [English](../en/methodology.md)

# Metodología

Cómo se construyen los datos del portal, qué decisiones se tomaron y por qué, y cómo se calcula cada cifra del análisis.

## 1. Fuente y modelo

| | |
|---|---|
| Proveedor | [Open-Meteo](https://open-meteo.com/), API histórica (`archive-api.open-meteo.com/v1/archive`) |
| Modelo | `era5_seamless`: ERA5-Land (~9 km) para temperatura y humedad, ERA5 (~28 km) para el resto |
| Punto | −17,7833, −63,1833 (centro de Santa Cruz de la Sierra, ~420 m) |
| Período | 1979-01-01 hasta el último día publicado (ERA5 llega con ~5 días de retraso) |
| Resolución descargada | horaria, hora local (`America/La_Paz`, UTC−4) |
| Período de referencia | 1991–2020 (normal climática estándar de la OMM) |

**Por qué un modelo fijo.** La opción por defecto de Open-Meteo (`best_match`) combina ERA5 con el modelo operativo ECMWF IFS, disponible desde 2017. Un cambio de modelo a mitad de la serie introduce un salto artificial que se confunde con un cambio de clima, así que el modelo se fija explícitamente para todo el período. La propia documentación de Open-Meteo recomienda usar solo ERA5 o ERA5-Land para estudiar el clima a lo largo de décadas.

**Por qué desde 1979.** Es el inicio de la era satelital. Antes, el reanálisis sobre el interior de Sudamérica se apoya en pocas observaciones y puede mostrar tendencias que no existieron.

## 2. Variables descargadas

Se probaron más de 60 variables horarias contra el modelo y el punto. Se descargan las 36 que devuelven datos reales y aportan información propia:

temperatura, sensación térmica, temperatura de bulbo húmedo, humedad relativa, punto de rocío, déficit de presión de vapor, agua precipitable, precipitación, viento y dirección a 10 m y 100 m, ráfagas, presión a nivel del mar y en superficie, nubosidad total, baja, media y alta, radiación global, directa, difusa, directa normal y extraterrestre, horas de sol, temperatura y humedad del suelo en cuatro capas (0–7, 7–28, 28–100 y 100–255 cm), altura de la capa límite, evapotranspiración de referencia FAO-56 y probabilidad de mojado foliar.

**Excluidas a propósito:**

| Variable | Motivo |
|---|---|
| `rain` | idéntica a `precipitation` (no nieva) |
| `snowfall`, `snow_depth`, `snowfall_water_equivalent`, `showers` | siempre 0 en Santa Cruz |
| `global_tilted_irradiance` | igual a la radiación global con inclinación 0 |
| variantes `*_instant` de radiación | la misma magnitud, muestreada en vez de promediada |
| `is_day` | reemplazada por la duración astronómica exacta del día |
| `weather_code` | Open-Meteo la deduce solo de nubosidad y lluvia (despejado, nublado, llovizna, lluvia): no agrega información |
| `uv_index`, `cape`, `visibility`, `albedo`, `runoff`, flujos de calor, etc. | vacías para este modelo |

## 3. De horario a diario

Cada variable diaria se define en un catálogo único ([`pipeline/catalog.py`](../../pipeline/catalog.py)) que leen tanto el proceso como el portal. Las reglas son:

| Regla | Ejemplos |
|---|---|
| media, mínimo o máximo de las 24 horas | temperatura media, máxima y mínima; humedad; presión |
| suma de las 24 horas | precipitación, evapotranspiración |
| suma de medias horarias (W/m²) ÷ 1000 → kWh/m² | radiación global, directa, difusa |
| suma de segundos de sol ÷ 3600 → horas | horas de sol |
| horas con ≥ 0,1 mm | horas con lluvia |
| media vectorial ponderada por la velocidad | dirección dominante del viento |
| derivadas | amplitud térmica (máx − mín), índice de claridad (global ÷ extraterrestre), balance hídrico (lluvia − ET0), duración del día (astronómica) |

**Convención horaria.** Open-Meteo registra las cantidades acumuladas o promediadas (lluvia, radiación, sol, evapotranspiración, ráfagas) al final de la hora que cubren: el valor de las 00:00 corresponde a las 23:00–24:00 del día anterior. Esas variables se desplazan una hora antes de agrupar por día local. Las instantáneas (temperatura, humedad, viento) se agrupan por su propia hora.

**Días completos.** Un día solo se guarda si la variable tiene sus 24 horas. Los últimos días, que ERA5 publica de a poco, quedan fuera hasta estar completos.

## 4. Validación de los datos

Antes de guardar o publicar, [`pipeline/validate.py`](../../pipeline/validate.py) comprueba:

- un calendario diario continuo, sin fechas repetidas ni faltantes;
- ningún valor vacío, salvo un vacío conocido de la propia fuente: Open-Meteo no tiene agua precipitable ni altura de la capa límite entre el 31 de diciembre de 2023 y el 30 de junio de 2024 (comprobado con todos sus modelos). Esos días quedan vacíos, no se interpolan, y cualquier otro vacío detiene el proceso;
- cada variable dentro de límites **físicos** (no estadísticos);
- coherencia entre variables: mínima ≤ media ≤ máxima, horas de sol ≤ duración del día, radiación global ≤ extraterrestre, directa + difusa = global.

Si algo falla, la actualización se detiene y no se publica nada. **Nunca se eliminan valores extremos:** un filtro estadístico de atípicos borraría justamente los surazos y las olas de calor.

## 5. Actualización diaria

Una GitHub Action corre cada día a las 07:30 de Santa Cruz:

1. `pipeline.update` vuelve a descargar los últimos 14 días (unas 4 llamadas a la API), agrega los días completos y los integra en `data/daily.csv`. Releer dos semanas recoge las revisiones que publica el ECMWF.
2. Si hay días nuevos, hace commit de `data/daily.csv`.
3. `pipeline.build_web` genera los archivos del portal y `analysis.compute` recalcula el análisis.
4. Publica el sitio en GitHub Pages.

## 6. Cómo se sirven los datos

El portal es un sitio estático, sin servidor. Cada variable es un archivo JSON con un valor por día (la fecha se deduce de la posición), de unos 25 KB comprimido. El navegador descarga solo las variables que muestra un gráfico y las guarda en memoria. Los agregados semanales, mensuales y anuales, las climatologías, las correlaciones y los umbrales se calculan en el navegador.

## 7. Métodos del análisis

- **Años completos.** Las estadísticas anuales solo usan años con todos sus días.
- **Tendencias.** Pendiente de Theil-Sen (robusta a valores extremos) con la prueba de Mann-Kendall. Se dice "significativa" si p < 0,05. El texto del portal cambia según el resultado: una tendencia no significativa nunca se describe como subida o bajada.
- **Normales y anomalías.** Respecto de 1991–2020. Para cada día del año se usa una ventana de ±7 días.
- **Días muy calurosos, noches cálidas, noches frías.** Índices relativos al estilo ETCCDI: máxima por encima del percentil 90 de 1991–2020 para esa fecha (TX90p), mínima por encima del p90 (TN90p) o por debajo del p10 (TN10p). Al ser relativos a cada fecha, no dependen del sesgo absoluto del reanálisis.
- **Surazos.** Un día cuenta como inicio de un surazo cuando, respecto del día anterior, la temperatura media cae al menos 4 °C, el viento dominante viene del sur (112,5° a 247,5°, de sureste a suroeste) y la presión media a nivel del mar sube al menos 2 hPa. Varios días seguidos cuentan como un solo evento. Los umbrales se calibraron sobre este registro: atrapan frentes fríos bruscos con giro del viento y dejan fuera los días simplemente frescos.
- **Inicio de la época de lluvias.** Primer día desde el 1 de septiembre en que la lluvia de 5 días llega a 25 mm, sin una racha de 10 días con menos de 5 mm en los 30 días siguientes.
- **Racha seca.** El mayor número de días seguidos con menos de 1 mm dentro de cada año.

## 8. Comparación con una estación real

[`analysis/validation.py`](../../analysis/validation.py) compara el reanálisis con la estación del aeropuerto **El Trompillo** (OMM 85245, a 1,9 km del punto), con datos diarios de NOAA GHCN-Daily obtenidos con la librería `meteostat`. Se usan solo los días en que ambas fuentes tienen dato. Para las tendencias se compara la anomalía anual de cada fuente respecto de sus propias medias mensuales, en los años con al menos 150 días comparables. Solo se guardan las estadísticas resultantes (`analysis/validation.json`), no los datos de la estación.

Es un estudio único y no forma parte de la actualización diaria. La lluvia no se pudo validar: en GHCN-Daily la estación solo tiene 10 meses con lluvia registrada en al menos 25 días.

## 9. Limitaciones

- Una celda de reanálisis representa varios kilómetros, no un punto. Suaviza los extremos locales y no representa el efecto de isla de calor urbana.
- Los valores absolutos difieren de los de una estación concreta (ver la sección 8). Las variaciones, la estacionalidad y las tendencias son más confiables que el valor exacto de un día.
- ERA5 usa una climatología de aerosoles: el humo de los chaqueos no reduce la radiación en estos datos.
- Los días más recientes pueden ser revisados por el ECMWF durante unas semanas.

## 10. El tiempo ahora

La tarjeta "Ahora en Santa Cruz" de la página de inicio no usa el reanálisis. Muestra la última observación real de los aeropuertos: los reportes METAR horarios de El Trompillo (SLET, en la ciudad) y Viru Viru (SLVR, 17 km al norte, abierto las 24 horas), obtenidos de la API de la [Iowa Environmental Mesonet](https://mesonet.agron.iastate.edu/). Es la única fuente gratuita de METAR que permite consultas desde el navegador (aviationweather.gov y el servidor de NOAA no lo permiten), y el portal no tiene servidor propio.

- Se usa El Trompillo si reportó en los últimos 75 minutos; si no, el reporte más reciente de Viru Viru.
- Si ninguno reportó en 3 horas, se muestra la estimación de la API de pronóstico de Open-Meteo, y la tarjeta lo indica.
- El pronóstico de 24 horas y 7 días viene siempre de Open-Meteo.
- Cada respuesta se guarda 10 minutos en el navegador. La tarjeta se actualiza sola cada 10 minutos mientras la página está abierta.

## 11. Citas

- Zippenfenig, P. (2023). *Open-Meteo.com Weather API* [Computer software]. Zenodo. https://doi.org/10.5281/ZENODO.7970649
- Hersbach, H. et al. (2023). *ERA5 hourly data on single levels from 1940 to present*. ECMWF. https://doi.org/10.24381/cds.adbb2d47
- Muñoz Sabater, J. (2019). *ERA5-Land hourly data from 1950 to present*. ECMWF. https://doi.org/10.24381/cds.e2161bac
- Menne, M. J. et al. (2012). *Global Historical Climatology Network – Daily (GHCN-Daily)*. NOAA National Climatic Data Center. https://doi.org/10.7289/V5D21VHZ

Generado con información del Copernicus Climate Change Service. Ni la Comisión Europea ni el ECMWF son responsables del uso que se haga de ella.
