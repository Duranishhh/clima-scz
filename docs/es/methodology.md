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

Una GitHub Action está programada cada día a las 00:07 de Santa Cruz. GitHub suele demorar varias horas las tareas programadas, así que los datos nuevos quedan listos por la mañana:

1. `pipeline.update` vuelve a descargar los últimos 14 días (unas 4 llamadas a la API), agrega los días completos y los integra en `data/daily.csv`. Releer dos semanas recoge las revisiones que publica el ECMWF.
2. Si hay días nuevos, hace commit de `data/daily.csv`.
3. `pipeline.build_web` genera los archivos del portal y `analysis.compute` recalcula el análisis.
4. Publica el sitio en GitHub Pages.

## 6. Cómo se sirven los datos

El portal es un sitio estático, sin servidor. Cada variable es un archivo JSON con un valor por día (la fecha se deduce de la posición), de unos 25 KB comprimido. El navegador descarga solo las variables que muestra un gráfico y las guarda en memoria. Los agregados semanales, mensuales y anuales, las climatologías, las correlaciones y los umbrales se calculan en el navegador.

En la página Datos se puede descargar todo. `pipeline.build_web` genera cada archivo con la misma actualización:

| Archivo | Qué trae |
|---|---|
| `clima_scz_completo.csv` | Un día por fila: las variables de ERA5 y, en columnas aparte, lo medido en los aeropuertos (`vv_`, Viru Viru; `et_`, El Trompillo). Las dos fuentes nunca se mezclan en una misma columna |
| `clima_scz_diario.csv` | Solo ERA5 |
| `clima_scz_aeropuertos.csv` | Solo lo medido cada día |
| `clima_scz_aeropuertos_horario.zip` | Las lecturas de los dos aeropuertos hora por hora, en un solo CSV |
| `clima_scz_columnas.csv` | Qué es cada columna, su unidad y su fuente |

## 7. Métodos del análisis

- **Años completos.** Las estadísticas anuales solo usan años con todos sus días.
- **Tendencias.** Pendiente de Theil-Sen (robusta a valores extremos) con la prueba de Mann-Kendall. Se dice "significativa" si p < 0,05. El texto del portal cambia según el resultado: una tendencia no significativa nunca se describe como subida o bajada.
- **Normales y anomalías.** Respecto de 1991–2020. Para cada día del año se usa una ventana de ±7 días.
- **Días muy calurosos, noches cálidas, noches frías.** Índices relativos al estilo ETCCDI: máxima por encima del percentil 90 de 1991–2020 para esa fecha (TX90p), mínima por encima del p90 (TN90p) o por debajo del p10 (TN10p). Al ser relativos a cada fecha, no dependen del sesgo absoluto del reanálisis.
- **Surazos.** Un día cuenta como inicio de un surazo cuando, respecto del día anterior, la temperatura media cae al menos 4 °C, el viento dominante viene del sur (112,5° a 247,5°, de sureste a suroeste) y la presión media a nivel del mar sube al menos 2 hPa. Varios días seguidos cuentan como un solo evento. Los umbrales se calibraron sobre este registro: atrapan frentes fríos bruscos con giro del viento y dejan fuera los días simplemente frescos.
- **Inicio de la época de lluvias.** Primer día desde el 1 de septiembre en que la lluvia de 5 días llega a 25 mm, sin una racha de 10 días con menos de 5 mm en los 30 días siguientes.
- **Racha seca.** El mayor número de días seguidos con menos de 1 mm dentro de cada año.

## 8. Lo medido en la ciudad

ERA5 es un modelo. Para saber cuánto se parece a lo que pasó, y para ver lo que un modelo no ve, el portal usa también dos fuentes de mediciones.

### 8.1. Las lecturas de los aeropuertos

[`pipeline/airports.py`](../../pipeline/airports.py) descarga los reportes horarios de los dos aeropuertos del archivo [GHCNh](https://www.ncei.noaa.gov/products/global-historical-climatology-network-hourly) de NOAA (dominio público, CC0) y los guarda en `data/airports/`, un archivo por año, en hora local. NOAA agrega las horas nuevas con unos tres días de retraso.

| | Viru Viru (SLVR) | El Trompillo (SLET) |
|---|---|---|
| Distancia al punto del portal | 16,2 km | 3,4 km |
| Desde | julio de 1984 | 1979 en este portal |
| Horario | las 24 horas | cierra de noche desde 1984 |

- **Limpieza.** Se descartan las lecturas que NOAA marca como sospechosas, salvo las que difieren menos de 5 °C de la anterior y de la siguiente. NOAA marca lo que es raro para el lugar: casi siempre son errores de tipeo (un 2 °C entre 24 y 28), pero también marcó los récords, como la tarde del 22 de octubre de 2023, la más calurosa de todo el registro (41,3 °C a las 14 h en Viru Viru). También se descartan los errores que a NOAA se le escapan: las lecturas que saltan más de 8 °C respecto de sus dos vecinas, como un −5 °C entre 4,6 y 5,0 (unas 100 de 590.000).
- **Valores diarios.** Salen de las lecturas horarias del día local, igual que los de ERA5. Un día cuenta solo si se reportaron las horas que deciden el valor: 4 de las 6 de la tarde (12 a 17 h) para la máxima, 4 de las 6 del amanecer (3 a 8 h) para la mínima y 20 de las 24 para las medias. Lo que falta queda en blanco, nunca se estima.
- **Humo.** Lo anota el observador. Hasta 1992 los reportes horarios (METAR) lo anotaban aunque se viera a 10 km, y desde entonces solo si se ve a 5 km o menos; los que se envían cada tres horas (SYNOP) lo anotaron siempre. Para que todos los años se puedan comparar, se cuenta solo el **humo denso**: humo con visibilidad de 5 km o menos. Un episodio es una racha de días con al menos 6 horas así. Los dos aeropuertos coinciden (correlación de 0,94 entre años, en las lecturas de 7 a 18 h), y desde 2001 las horas de Viru Viru siguen a los aerosoles de julio a noviembre del reanálisis MERRA-2 de la NASA, que asimila satélites (correlación de 0,84 entre años).
- **Lluvia.** El reporte de las 8 de la mañana trae la lluvia de las 24 horas anteriores, pero casi solo cuando llovió. Si no hay cifra y nadie anotó lluvia, el día vale 0; si se anotó lluvia y no hay cifra, queda en blanco. Entre 2009 y 2018 casi ninguna cifra llegó al archivo, así que todo ese tramo queda en blanco. En los meses completos de El Trompillo, la suma coincide con la oficial del INE (157 meses, correlación 0,97, misma cantidad total).

### 8.2. El pluviómetro oficial

`data/ine_santa_cruz.csv` tiene la lluvia y la temperatura media de cada mes desde enero de 1990, sin meses faltantes. Las publica el [Instituto Nacional de Estadística](https://www.ine.gob.bo/index.php/medio-ambiente/clima-y-atmosfera/) con datos del SENAMHI, medidos en El Trompillo. Se descargan a mano y [`pipeline/ine.py`](../../pipeline/ine.py) extrae la columna de la ciudad. Fuente: Instituto Nacional de Estadística. Se pueden republicar nombrando la fuente, no con fines comerciales.

### 8.3. Comparación con ERA5

[`analysis/validation.py`](../../analysis/validation.py) hace la comparación. Es un estudio aparte de la actualización diaria, y sus resultados están en `analysis/validation.json`.

- **Mismos días.** Solo se usan los días con dato en ambas fuentes, en los años con al menos 200.
- **Misma época del año.** El promedio anual se calcula con anomalías respecto del calendario propio de cada fuente, para que un hueco en invierno no parezca un año cálido.
- **Saltos.** A la diferencia anual entre dos series se le aplica la prueba de Pettitt. Un cambio real del clima mueve las dos series; un cambio de instrumento, de lugar o de forma de medir mueve solo una.

Tendencias por década, con su intervalo del 95 %:

| | ERA5, mismos días | Medido | Salto en la diferencia |
|---|---|---|---|
| Viru Viru, media (1987–2025) | +0,29 °C [0,20 a 0,44] | +0,32 °C [0,21 a 0,45] | no (p = 0,81) |
| Viru Viru, máxima (1985–2025) | +0,35 °C [0,20 a 0,54] | +0,32 °C [0,21 a 0,45] | no (p = 0,59) |
| Viru Viru, mínima (1985–2025) | +0,21 °C [0,13 a 0,32] | +0,27 °C [0,18 a 0,36] | no (p = 0,05) |
| Viru Viru, déficit de vapor (1987–2025) | +0,07 kPa [0,04 a 0,11] | +0,05 kPa [0,02 a 0,08] | no (p = 0,07) |
| El Trompillo, máxima (1979–2025) | +0,49 °C [0,36 a 0,61] | +0,28 °C [0,18 a 0,40] | 2002, −0,6 °C (p < 0,001) |

Al comparar los dos aeropuertos entre sí, sin usar ERA5, El Trompillo también baja respecto de Viru Viru (2002, −0,3 °C, p = 0,01). Por eso la diferencia se atribuye a esa estación o a su entorno. Si se quitan 1997 y 1998, sus dos años más apartados, el salto respecto de ERA5 se mantiene (2002, −0,5 °C, p = 0,002); entre aeropuertos queda una diferencia menor y sin fecha clara (−0,2 °C, p = 0,03). No se encontró un registro público que diga qué cambió.

### 8.4. La lluvia

ERA5 da menos lluvia que los pluviómetros, y la diferencia fue creciendo:

| Lluvia media anual | Medido | ERA5 | Diferencia |
|---|---|---|---|
| Pluviómetro oficial, 1990–1998 | 1.332 mm | 1.274 mm | −4 % |
| Pluviómetro oficial, 1999–2008 | 1.267 mm | 1.068 mm | −16 % |
| Pluviómetro oficial, 2009–2018 | 1.583 mm | 1.106 mm | −30 % |
| Pluviómetro oficial, 2019–2025 | 1.302 mm | 1.013 mm | −22 % |
| Viru Viru, mismos días, 1988–1998 | 1.222 mm | 1.145 mm | −6 % |
| Viru Viru, mismos días, 2000–2008 | 1.319 mm | 1.005 mm | −24 % |
| Viru Viru, mismos días, 2019–2025 | 1.263 mm | 970 mm | −23 % |

Entre 1990 y 2025 el pluviómetro oficial no muestra una tendencia clara (+40 mm por década, p = 0,37), mientras ERA5 baja 69 mm por década (p = 0,03). La correlación de los totales mensuales es de 0,57. Desde 1979 ERA5 baja 46 mm por década (p = 0,02); parte de esa baja se debe a que los primeros años ochenta fueron muy lluviosos, y para esos años no hay una serie oficial abierta con la que comprobarla.

### 8.5. Lo que esta comparación no alcanza a decir

- Viru Viru empieza en 1984 y el pluviómetro oficial en 1990. Para los años anteriores la única comprobación es El Trompillo, con huecos.
- ERA5 incorpora reportes de superficie (Simmons et al., 2021), que pueden incluir los de estos aeropuertos. No son fuentes del todo independientes.
- Un pluviómetro mide en un punto y las tormentas de aquí son de pocos kilómetros: parte de la diferencia es normal. Lo que no se explica así es que crezca con los años en los dos aeropuertos.

**Correcciones de diciembre de 2026.** Una versión anterior comparaba solo la máxima de El Trompillo y concluía que ERA5 exagera el calentamiento de las máximas; con Viru Viru se vio que la diferencia viene de esa estación. También decía que llueve cada vez menos, según ERA5; el pluviómetro oficial no lo confirma.

## 9. Limitaciones

- Una celda de reanálisis representa varios kilómetros, no un punto. Suaviza los extremos locales y no representa el efecto de isla de calor urbana.
- Los valores absolutos difieren de los de una estación concreta (ver la sección 8). Las variaciones, la estacionalidad y las tendencias son más confiables que el valor exacto de un día.
- ERA5 usa una climatología de aerosoles: el humo de los chaqueos no reduce la radiación en estos datos.
- Los días más recientes pueden ser revisados por el ECMWF durante unas semanas.

## 10. El tiempo ahora

La tarjeta "Ahora en Santa Cruz" de la página de inicio no usa el reanálisis. Muestra la última observación real de los aeropuertos: los reportes METAR horarios de El Trompillo (SLET, en la ciudad) y Viru Viru (SLVR, 16 km al norte, abierto las 24 horas), obtenidos de la API de la [Iowa Environmental Mesonet](https://mesonet.agron.iastate.edu/). Es la única fuente gratuita de METAR que permite consultas desde el navegador (aviationweather.gov y el servidor de NOAA no lo permiten), y el portal no tiene servidor propio.

- Se usa El Trompillo si reportó en los últimos 75 minutos; si no, el reporte más reciente de Viru Viru.
- Si ninguno reportó en 3 horas, se muestra la estimación de la API de pronóstico de Open-Meteo, y la tarjeta lo indica.
- El pronóstico de 24 horas y 7 días viene siempre de Open-Meteo.
- Cada respuesta se guarda 10 minutos en el navegador. La tarjeta se actualiza sola cada 10 minutos mientras la página está abierta.

## 11. Citas

- Zippenfenig, P. (2023). *Open-Meteo.com Weather API* [Computer software]. Zenodo. https://doi.org/10.5281/ZENODO.7970649
- Hersbach, H. et al. (2023). *ERA5 hourly data on single levels from 1940 to present*. ECMWF. https://doi.org/10.24381/cds.adbb2d47
- Muñoz Sabater, J. (2019). *ERA5-Land hourly data from 1950 to present*. ECMWF. https://doi.org/10.24381/cds.e2161bac
- Instituto Nacional de Estadística (Bolivia). *Precipitación acumulada y temperatura media ambiente mensual, por ciudades capitales, 1990–2026*. Con datos del SENAMHI. https://www.ine.gob.bo
- Menne, M. J. et al. (2023). *Global Historical Climatology Network – Hourly (GHCNh)*. NOAA National Centers for Environmental Information. https://doi.org/10.25921/jp3d-3v19
- Simmons, A. et al. (2021). *Low frequency variability and trends in surface air temperature and humidity from ERA5 and other datasets*. ECMWF Technical Memorandum 881. https://doi.org/10.21957/ly5vbtbfd

Generado con información del Copernicus Climate Change Service. Ni la Comisión Europea ni el ECMWF son responsables del uso que se haga de ella.
