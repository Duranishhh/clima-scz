**Español** · [English](../en/data_sources.md)

# Fuentes de datos y decisiones de diseño

## Por qué dos fuentes

El proyecto extrae datos climáticos de Santa Cruz de la Sierra desde dos tipos de fuentes deliberadamente distintos:

- **Open-Meteo** — datos de reanálisis ERA5/ERA5-Land. Es la salida de un modelo climático en grilla, no la lectura de una estación física, por lo que es 100% continua y sin vacíos.
- **NOAA / Meteostat** — una estación meteorológica física real cerca de Santa Cruz. Precisa (observación directa) pero incompleta, con vacíos importantes en varias variables.

Combinar ambas permite tener una serie sin vacíos para el análisis de tendencias de largo plazo (Open-Meteo), a la vez que se valida y contrasta contra un registro de observación real (NOAA), en lugar de confiar ciegamente en la salida de un modelo. Comparar las dos es, por sí solo, uno de los ángulos más interesantes para el eventual artículo: ¿dónde y por qué se aparta el modelo de lo que una estación realmente midió?

## Rango temporal

Del 2000-01-01 al 2026-06-30 (~26 años). No hubo una razón analítica estricta detrás de esta ventana más allá de querer un registro de varias décadas; ambas APIs soportan el rango completo sin restricciones.

## Alcance de la extracción

Se extrajeron todas las variables disponibles de ambas fuentes, sin filtrar de antemano, para que la fase de limpieza tenga el panorama completo al decidir qué es aprovechable y qué es ruido. La lista de columnas resultante por fuente está en [`extraction.md`](extraction.md).

## Limpieza e integración son pasos separados, a propósito

La tabla maestra **no** se construye fusionando ambas fuentes inmediatamente después de la extracción. Primero cada fuente se limpia de forma independiente. El razonamiento: si aparece un error en la tabla maestra, tiene que ser atribuible a Open-Meteo, a NOAA o al paso de fusión — fusionar tablas sucias primero haría eso indiagnosticable. Una vez que cada fuente está limpia por su cuenta, la integración se vuelve un paso mucho más simple y de menor riesgo.

## Volcados de referencia vs. documentación versionada

Los volcados crudos de `df.info()` y conteos de nulos usados mientras se exploraban los datos viven en `docs/*.txt` y son referencia local únicamente (están en `.gitignore`, no se commitean) — quedan obsoletos apenas cambia el pipeline. Los diccionarios de columnas en [`extraction.md`](extraction.md) son el equivalente versionado y mantenido.
