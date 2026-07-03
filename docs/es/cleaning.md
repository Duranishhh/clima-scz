**Español** · [English](../en/cleaning.md)

# Limpieza

Cada fuente se limpia con su propio script, de forma independiente, antes de fusionar nada. Si más adelante un valor de la tabla maestra se ve mal, tiene que ser atribuible a Open-Meteo, a NOAA o a la fusión — limpiar ambas a la vez haría eso indiagnosticable.

```bash
python scripts/cleaning/clean_openmeteo.py   # data/raw/openmeteo_2000_2026.csv -> data/interim/openmeteo_clean.csv
python scripts/cleaning/clean_noaa.py        # data/raw/noaa_2000_2026.csv      -> data/interim/noaa_clean.csv
```

Ambos scripts imprimen un registro auditable de cada cambio que realizan. Las verificaciones compartidas viven en `scripts/cleaning/utils.py`.

## El principio que gobierna todo lo que sigue

Las dos fuentes no son pares. **Open-Meteo es la columna vertebral** — reanálisis sin vacíos que sostiene la serie continua de 26 años. **NOAA es el juez** — el registro instrumental real que dictamina si el modelo coincide con lo que efectivamente se midió en Santa Cruz.

Esa asimetría determina la estrategia de limpieza de cada una:

- Open-Meteo no necesita imputación (no tiene vacíos) y recibe ordenamiento estructural más una auditoría física.
- NOAA **no recibe imputación alguna**. Un juez que inventa evidencia no sirve: si se interpolara un vacío de la estación, la "validación" consistiría en parte en que el reanálisis valide una interpolación de sí mismo. Todo valor que sobrevive en `noaa_clean.csv` es una lectura real, y los días sin ella simplemente no tienen veredicto.

## Lo que deliberadamente no se hizo

**Ninguna eliminación estadística de valores atípicos, en ninguna de las dos fuentes.** Un filtro por puntaje z o rango intercuartílico aplicado a una serie climática borra precisamente las incursiones frías de los *surazos* y los extremos de calor — los días raros que concentran la mayor parte de la señal interesante. Extremo no es lo mismo que inválido. Solo los valores *físicamente imposibles* se tratan como errores, contra límites definidos lo suficientemente amplios como para que cualquier medición genuina pase.

**La precipitación faltante nunca se rellenó con cero.** Es tentador, ya que la mayoría de los días son secos, pero `NaN` significa "la estación no reportó" y `0` significa "no llovió". Colapsar lo primero en lo segundo fabricaría unos 7.100 días secos y sesgaría a la baja toda estadística de lluvia.

**Ninguna interpolación de vacíos, ni siquiera los cortos.** Interpolar vacíos de temperatura de uno o dos días sería defendible de forma aislada, pero no para la serie cuya única función es ser un control independiente.

## Open-Meteo

Resultado: 9.678 filas × 29 columnas, sin nulos, todas las verificaciones de validez limpias.

| Paso | Decisión | Razonamiento |
|---|---|---|
| Eliminada `om_snow_sum` | Constante `0.0` en los 9.678 días | Santa Cruz está a ~400 m en el llano tropical y no registra nevadas. Varianza cero, información cero. |
| Eliminada `om_rain_sum` | Idéntica bit a bit a `om_prcp_sum` | La precipitación total = lluvia + nieve, y la nieve siempre es cero. Conservar ambas mete un par de correlación 1,0 perfecta en toda matriz de correlación y cuenta la lluvia dos veces en cualquier modelo. |
| `om_sun_sec` → `om_sun_hours`, `om_daylight_sec` → `om_daylight_hours` | Divididas entre 3.600 | Los segundos son ilegibles en el eje de un gráfico e invitan a errores aritméticos contra la columna `om_prcp_hours`, que está en horas. |
| `om_wdir_dom`: 360 → 0 | 3 días afectados | 0° y 360° son el mismo rumbo. Dos codificaciones para una sola dirección parten el modo norte entre ambos extremos de un histograma y corrompen la estadística circular. |
| `om_weather_code` → `int16` | — | Un código OMM es categórico; almacenarlo como flotante invita a hacerle aritmética sin sentido. |

Auditoría física — todas pasaron con cero violaciones: cada variable dentro de sus límites físicos, `tmin ≤ temp_mean ≤ tmax`, `app_tmin ≤ app_tmax`, `insolación ≤ luz diurna`, precipitación implica horas de precipitación, y nubosidad ≤ 100%. Esto es lo esperable: la salida de reanálisis es internamente consistente por construcción, y confirmarlo es una verificación del pipeline más que del clima.

## NOAA / Meteostat

Resultado: 9.678 filas × 12 columnas (desde 9.651 × 17), alineadas al mismo calendario que Open-Meteo.

| Paso | Decisión | Razonamiento |
|---|---|---|
| Reindexado al calendario diario completo | 27 días ausentes insertados como filas `NaN` explícitas | Esos días faltaban del archivo por completo, en vez de estar presentes-y-nulos. Las ventanas móviles y el remuestreo leen el orden de filas como tiempo transcurrido, así que una fila saltada los distorsiona en silencio. Se agrupan (12 días consecutivos en nov–dic de 2004, 3 en jul de 2013), lo que indica cortes de la estación. |
| Eliminadas `snwd`, `noaa_tsun_min` | 0 valores no nulos en 26 años | Meteostat devuelve un esquema fijo sin importar qué instrumenta realmente cada estación. |
| Consolidados 3 pares duplicados | `rhum`, `pres`, `wpgt` reportadas dos veces cada una | Ver abajo. |
| Renombrada `noaa_wdir_from_hourly` → `noaa_wdir_mean` | — | No tiene contraparte diaria con la cual fusionar; el sufijo cargaba una procedencia que ahora vive en esta documentación. |
| Anulada 1 lectura de presión de 980,45 hPa | Límites `[990, 1040]` | La siguiente observación más baja es 1000,16 hPa — una brecha de 20 hPa. El subtrópico no produce ciclones lo bastante profundos para una lectura genuina de 980 hPa a nivel del mar acá, así que es error instrumental, y una lectura defectuosa no puede tener permiso de juzgar al reanálisis. |
| `noaa_weather_code` → `Int16`, `noaa_cldc_mean` → `Int8` | Enteros nulables | Los códigos de condición y las octas son enteros; almacenarlos como flotantes los imprime como `1.0`. |

### Sobre los pares duplicados

Meteostat expone tanto el resumen diario propio de la estación como el registro horario, que la extracción re-agrega a escala diaria. Son la misma magnitud física y coinciden estrechamente donde se solapan:

| Variable | Solapamiento | Correlación | Diferencia abs. media |
|---|---|---|---|
| Humedad relativa | 2.904 días | 0,994 | 0,99 % |
| Presión a nivel del mar | 2.904 días | 0,991 | 0,43 hPa |
| Ráfaga de viento | 608 días | 0,984 | 0,25 km/h |

Dado que coinciden en valor y solo difieren en cobertura, cada par colapsa en una sola columna: la serie más completa es la base, y la más escasa rellena cualquier vacío restante.

Vale la pena notar qué recuperó eso: **nada.** En los tres pares, el resumen diario resultó ser un subconjunto estricto de la cobertura derivada del registro horario, aportando 0 días adicionales. Los resúmenes diarios de la estación no agregan información más allá de su registro horario, lo cual es útil saber antes de confiar en cualquiera de los dos.

### Cobertura resultante

| Columna | No nulos | % nulos |
|---|---|---|
| `noaa_rhum_mean` | 9.651 | 0,3% |
| `noaa_wdir_mean` | 9.651 | 0,3% |
| `noaa_pres_mean` | 9.563 | 1,2% |
| `noaa_temp_mean` | 8.211 | 15,2% |
| `noaa_tmax` | 8.209 | 15,2% |
| `noaa_tmin` | 4.957 | 48,8% |
| `noaa_weather_code` | 3.244 | 66,5% |
| `noaa_wspd_mean` | 2.904 | 70,0% |
| `noaa_prcp_sum` | 2.574 | 73,4% |
| `noaa_cldc_mean` | 1.421 | 85,3% |
| `noaa_wpgt_max` | 609 | 93,7% |

**Las columnas escasas se conservaron, no se eliminaron.** Bajo el marco del juez, escaso no es lo mismo que inútil: 609 días de ráfaga y 2.574 días de precipitación siguen siendo miles de veredictos independientes sobre el reanálisis. Lo que no pueden sostener es ser una serie autónoma, y esa es una pregunta para la etapa de integración — decidir la membresía en la tabla maestra le corresponde a esa etapa, y la limpieza no debería anticiparse destruyendo datos de validación.

## Etapa siguiente

La integración fusiona `openmeteo_clean.csv` y `noaa_clean.csv` por `date` (ambas cubren ahora un calendario idéntico de 9.678 días) hacia `data/processed/`. La decisión abierta allí es cuáles columnas de NOAA se suman a la tabla maestra como campos de validación y cuáles quedan documentadas pero excluidas.
