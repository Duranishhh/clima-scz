"""
The variable catalog: the single source of truth for every daily variable.

Each entry says how the variable is built from the hourly data, how it is
shown (Spanish name, unit, decimals, category, plain-language description) and
how it is resampled to weeks, months or years in the portal. The pipeline and
the web portal both read it, so adding a variable here is all it takes to
publish it.

Aggregation rules (from hourly, local time):
    mean / min / max   of the hourly values of the day
    sum                of hourly amounts (precipitation, ET0)
    kwh                hourly mean W/m2 summed over the day / 1000 -> kWh/m2
    hours              hourly seconds summed / 3600 -> hours
    wet_hours          count of hours with precipitation >= 0.1 mm
    vector_dir         speed-weighted vector mean of the direction
    derived            computed from other daily variables (see `formula`)

Resample rules (daily -> week/month/year in the portal):
    mean       average of the daily values
    sum        total over the period
    circular   vector mean of directions
"""

CATEGORIES = [
    {"id": "temperatura", "name": "Temperatura"},
    {"id": "humedad", "name": "Humedad"},
    {"id": "lluvia", "name": "Lluvia"},
    {"id": "viento", "name": "Viento"},
    {"id": "presion", "name": "Presión"},
    {"id": "nubes", "name": "Nubes"},
    {"id": "sol", "name": "Sol y radiación"},
    {"id": "suelo", "name": "Suelo"},
    {"id": "agro", "name": "Agua y agro"},
    {"id": "atmosfera", "name": "Atmósfera"},
    {"id": "aeropuertos", "name": "Medido en los aeropuertos"},
]


def v(id, name, unit, category, source, agg, decimals, bounds, desc,
      resample="mean", formula=None, kind="numeric"):
    return dict(id=id, name=name, unit=unit, category=category, source=source,
                agg=agg, decimals=decimals, bounds=bounds, desc=desc,
                resample=resample, formula=formula, kind=kind)


VARIABLES = [
    # ---------------------------------------------------------------- temperatura
    v("t_mean", "Temperatura media", "°C", "temperatura", "temperature_2m", "mean", 1, (-5, 45),
      "Promedio de las 24 temperaturas horarias del aire a 2 m del suelo."),
    v("t_max", "Temperatura máxima", "°C", "temperatura", "temperature_2m", "max", 1, (-5, 48),
      "La temperatura horaria más alta del día."),
    v("t_min", "Temperatura mínima", "°C", "temperatura", "temperature_2m", "min", 1, (-8, 40),
      "La temperatura horaria más baja del día, normalmente al amanecer."),
    v("t_range", "Amplitud térmica", "°C", "temperatura", None, "derived", 1, (0, 30),
      "Diferencia entre la máxima y la mínima del día. Es alta en días secos y despejados, y baja en días nublados o lluviosos.",
      formula="t_max - t_min"),
    v("at_mean", "Sensación térmica media", "°C", "temperatura", "apparent_temperature", "mean", 1, (-12, 50),
      "Temperatura aparente: combina temperatura, humedad, viento y radiación para estimar cómo se siente el aire en el cuerpo."),
    v("at_max", "Sensación térmica máxima", "°C", "temperatura", "apparent_temperature", "max", 1, (-12, 55),
      "El valor horario más alto de la sensación térmica en el día."),
    v("at_min", "Sensación térmica mínima", "°C", "temperatura", "apparent_temperature", "min", 1, (-15, 45),
      "El valor horario más bajo de la sensación térmica en el día."),
    v("wb_mean", "Temperatura de bulbo húmedo media", "°C", "temperatura", "wet_bulb_temperature_2m", "mean", 1, (-10, 35),
      "La temperatura más baja a la que el aire puede enfriarse evaporando agua. Mide el estrés por calor húmedo: por encima de ~28 °C el cuerpo transpira con dificultad."),
    v("wb_max", "Temperatura de bulbo húmedo máxima", "°C", "temperatura", "wet_bulb_temperature_2m", "max", 1, (-10, 36),
      "El valor horario más alto de la temperatura de bulbo húmedo."),

    # ---------------------------------------------------------------- humedad
    v("rh_mean", "Humedad relativa media", "%", "humedad", "relative_humidity_2m", "mean", 1, (0, 100),
      "Cuánto vapor de agua tiene el aire respecto del máximo que podría tener a esa temperatura."),
    v("rh_max", "Humedad relativa máxima", "%", "humedad", "relative_humidity_2m", "max", 0, (0, 100),
      "La humedad horaria más alta del día, normalmente de madrugada."),
    v("rh_min", "Humedad relativa mínima", "%", "humedad", "relative_humidity_2m", "min", 0, (0, 100),
      "La humedad horaria más baja del día, normalmente a media tarde."),
    v("dp_mean", "Punto de rocío medio", "°C", "humedad", "dew_point_2m", "mean", 1, (-25, 30),
      "Temperatura a la que el aire se satura y aparece el rocío. A diferencia de la humedad relativa, mide la cantidad real de vapor: por encima de ~20 °C el aire se siente bochornoso."),
    v("dp_max", "Punto de rocío máximo", "°C", "humedad", "dew_point_2m", "max", 1, (-25, 32),
      "El punto de rocío horario más alto del día."),
    v("dp_min", "Punto de rocío mínimo", "°C", "humedad", "dew_point_2m", "min", 1, (-30, 30),
      "El punto de rocío horario más bajo del día. Cae bruscamente con la llegada de aire seco del sur."),
    v("vpd_mean", "Déficit de presión de vapor medio", "kPa", "humedad", "vapour_pressure_deficit", "mean", 2, (0, 8),
      "Cuánta 'sed' tiene el aire: la diferencia entre el vapor que podría contener y el que contiene. Valores altos secan cultivos y suelos."),
    v("vpd_max", "Déficit de presión de vapor máximo", "kPa", "humedad", "vapour_pressure_deficit", "max", 2, (0, 10),
      "El déficit de presión de vapor horario más alto del día."),
    v("tcwv_mean", "Agua precipitable", "mm", "humedad", "total_column_integrated_water_vapour", "mean", 1, (0, 80),
      "Todo el vapor de agua de la columna de aire sobre la ciudad, expresado como la lámina de agua que formaría si se condensara. Sin datos de enero a junio de 2024: Open-Meteo no tiene esta variable para ese período."),

    # ---------------------------------------------------------------- lluvia
    v("p_sum", "Precipitación", "mm", "lluvia", "precipitation", "sum", 1, (0, 400),
      "Lluvia total del día. 1 mm equivale a 1 litro por metro cuadrado.", resample="sum"),
    v("p_hours", "Horas con lluvia", "h", "lluvia", "precipitation", "wet_hours", 0, (0, 24),
      "Número de horas del día con al menos 0,1 mm de lluvia.", resample="sum"),
    v("p_max_1h", "Intensidad máxima de lluvia", "mm/h", "lluvia", "precipitation", "max", 1, (0, 150),
      "La mayor cantidad de lluvia caída en una sola hora del día. Separa los chaparrones de las lloviznas largas."),

    # ---------------------------------------------------------------- viento
    v("ws_mean", "Viento medio", "km/h", "viento", "wind_speed_10m", "mean", 1, (0, 120),
      "Velocidad promedio del viento a 10 m de altura."),
    v("ws_max", "Viento máximo", "km/h", "viento", "wind_speed_10m", "max", 1, (0, 150),
      "La mayor velocidad horaria del viento sostenido a 10 m."),
    v("wg_max", "Ráfaga máxima", "km/h", "viento", "wind_gusts_10m", "max", 1, (0, 200),
      "La ráfaga más fuerte del día a 10 m."),
    v("wd_dom", "Dirección dominante del viento", "°", "viento", "wind_direction_10m", "vector_dir", 0, (0, 360),
      "De dónde sopla el viento en promedio (0° = norte, 90° = este, 180° = sur, 270° = oeste), ponderado por su velocidad.",
      resample="circular", kind="direction"),
    v("ws100_mean", "Viento medio a 100 m", "km/h", "viento", "wind_speed_100m", "mean", 1, (0, 150),
      "Velocidad promedio del viento a 100 m, la altura de un aerogenerador."),
    v("ws100_max", "Viento máximo a 100 m", "km/h", "viento", "wind_speed_100m", "max", 1, (0, 200),
      "La mayor velocidad horaria del viento a 100 m."),
    v("wd100_dom", "Dirección dominante a 100 m", "°", "viento", "wind_direction_100m", "vector_dir", 0, (0, 360),
      "De dónde sopla el viento a 100 m en promedio, ponderado por su velocidad.",
      resample="circular", kind="direction"),

    # ---------------------------------------------------------------- presion
    v("pmsl_mean", "Presión a nivel del mar", "hPa", "presion", "pressure_msl", "mean", 1, (980, 1045),
      "Presión atmosférica corregida al nivel del mar. Sube con la llegada de aire frío del sur y baja antes de las tormentas."),
    v("pmsl_max", "Presión máxima a nivel del mar", "hPa", "presion", "pressure_msl", "max", 1, (980, 1050),
      "La presión horaria más alta del día."),
    v("pmsl_min", "Presión mínima a nivel del mar", "hPa", "presion", "pressure_msl", "min", 1, (975, 1045),
      "La presión horaria más baja del día."),
    v("psfc_mean", "Presión en superficie", "hPa", "presion", "surface_pressure", "mean", 1, (920, 1000),
      "Presión real del aire a la altura de la ciudad (~420 m), sin corregir al nivel del mar."),

    # ---------------------------------------------------------------- nubes
    v("cc_mean", "Nubosidad total", "%", "nubes", "cloud_cover", "mean", 1, (0, 100),
      "Porcentaje del cielo cubierto por nubes de cualquier altura, en promedio."),
    v("ccl_mean", "Nubes bajas", "%", "nubes", "cloud_cover_low", "mean", 1, (0, 100),
      "Nubes por debajo de ~2 km: niebla, estratos y la base de las nubes de lluvia."),
    v("ccm_mean", "Nubes medias", "%", "nubes", "cloud_cover_mid", "mean", 1, (0, 100),
      "Nubes entre ~2 y 6 km."),
    v("cch_mean", "Nubes altas", "%", "nubes", "cloud_cover_high", "mean", 1, (0, 100),
      "Nubes por encima de ~6 km, como los cirros."),

    # ---------------------------------------------------------------- sol
    v("sw_sum", "Radiación solar global", "kWh/m²", "sol", "shortwave_radiation", "kwh", 2, (0, 12),
      "Toda la energía solar que llega al suelo en un día. Es la cifra clave para paneles solares."),
    v("dir_sum", "Radiación directa", "kWh/m²", "sol", "direct_radiation", "kwh", 2, (0, 12),
      "La parte de la radiación que llega en línea recta desde el sol, sin desviarse en nubes ni partículas."),
    v("dif_sum", "Radiación difusa", "kWh/m²", "sol", "diffuse_radiation", "kwh", 2, (0, 12),
      "La parte de la radiación que llega dispersada por nubes y partículas: la luz de un día nublado."),
    v("dni_sum", "Irradiancia directa normal", "kWh/m²", "sol", "direct_normal_irradiance", "kwh", 2, (0, 16),
      "Radiación directa medida sobre una superficie que sigue al sol. Relevante para paneles con seguimiento."),
    v("toa_sum", "Radiación extraterrestre", "kWh/m²", "sol", "terrestrial_radiation", "kwh", 2, (0, 14),
      "La radiación que llega al tope de la atmósfera. Depende solo de la astronomía (fecha y latitud), no del clima."),
    v("kt", "Índice de claridad", "", "sol", None, "derived", 2, (0, 1),
      "Fracción de la radiación extraterrestre que llega al suelo. Cerca de 0,7 es un día muy despejado; por debajo de 0,3, muy nublado.",
      formula="sw_sum / toa_sum"),
    v("sun_hours", "Horas de sol", "h", "sol", "sunshine_duration", "hours", 1, (0, 14),
      "Horas en que el sol brilla con fuerza (radiación directa > 120 W/m²)."),
    v("daylight_hours", "Duración del día", "h", "sol", None, "derived", 2, (10, 14),
      "Horas entre la salida y la puesta del sol. Calculado astronómicamente."),

    # ---------------------------------------------------------------- suelo
    v("st_0_7", "Temperatura del suelo (0–7 cm)", "°C", "suelo", "soil_temperature_0_to_7cm", "mean", 1, (-5, 50),
      "Temperatura media de la capa superficial del suelo."),
    v("st_7_28", "Temperatura del suelo (7–28 cm)", "°C", "suelo", "soil_temperature_7_to_28cm", "mean", 1, (-5, 45),
      "Temperatura media del suelo entre 7 y 28 cm."),
    v("st_28_100", "Temperatura del suelo (28–100 cm)", "°C", "suelo", "soil_temperature_28_to_100cm", "mean", 1, (0, 40),
      "Temperatura media del suelo entre 28 cm y 1 m."),
    v("st_100_255", "Temperatura del suelo (1–2,5 m)", "°C", "suelo", "soil_temperature_100_to_255cm", "mean", 1, (0, 40),
      "Temperatura media del suelo profundo, entre 1 y 2,55 m. Cambia muy lentamente."),
    v("sm_0_7", "Humedad del suelo (0–7 cm)", "m³/m³", "suelo", "soil_moisture_0_to_7cm", "mean", 3, (0, 0.8),
      "Fracción del volumen del suelo ocupada por agua en la capa superficial."),
    v("sm_7_28", "Humedad del suelo (7–28 cm)", "m³/m³", "suelo", "soil_moisture_7_to_28cm", "mean", 3, (0, 0.8),
      "Fracción de agua en el suelo entre 7 y 28 cm: la zona de raíces de muchos cultivos."),
    v("sm_28_100", "Humedad del suelo (28–100 cm)", "m³/m³", "suelo", "soil_moisture_28_to_100cm", "mean", 3, (0, 0.8),
      "Fracción de agua en el suelo entre 28 cm y 1 m."),
    v("sm_100_255", "Humedad del suelo (1–2,5 m)", "m³/m³", "suelo", "soil_moisture_100_to_255cm", "mean", 3, (0, 0.8),
      "Fracción de agua en el suelo profundo. Refleja sequías largas, de meses."),

    # ---------------------------------------------------------------- agro
    v("et0_sum", "Evapotranspiración de referencia", "mm", "agro", "et0_fao_evapotranspiration", "sum", 2, (0, 15),
      "Agua que evaporaría y transpiraría un pasto bien regado (método FAO-56). Es la demanda de agua de la atmósfera.",
      resample="sum"),
    v("wbal", "Balance hídrico", "mm", "agro", None, "derived", 1, (-20, 400),
      "Lluvia menos evapotranspiración de referencia. Positivo: sobra agua. Negativo: la atmósfera pide más agua de la que llueve.",
      resample="sum", formula="p_sum - et0_sum"),
    v("lw_mean", "Probabilidad de mojado foliar", "%", "agro", "leaf_wetness_probability", "mean", 0, (0, 100),
      "Probabilidad de que las hojas estén mojadas por lluvia o rocío. Se usa para anticipar enfermedades de cultivos."),

    # ---------------------------------------------------------------- atmosfera
    v("blh_mean", "Altura de la capa límite media", "m", "atmosfera", "boundary_layer_height", "mean", 0, (0, 6000),
      "Espesor de la capa de aire en contacto con el suelo, donde se mezclan el calor y la contaminación. Una capa baja atrapa el humo. Sin datos de enero a junio de 2024: Open-Meteo no tiene esta variable para ese período."),
    v("blh_max", "Altura de la capa límite máxima", "m", "atmosfera", "boundary_layer_height", "max", 0, (0, 7000),
      "La altura máxima de la capa límite, normalmente a media tarde. Sin datos de enero a junio de 2024: Open-Meteo no tiene esta variable para ese período."),
]

BY_ID = {var["id"]: var for var in VARIABLES}

# Hourly variables offered in the "daily cycle" tool, with display names.
DIURNAL = {
    "temperature_2m": ("Temperatura", "°C", 1),
    "apparent_temperature": ("Sensación térmica", "°C", 1),
    "relative_humidity_2m": ("Humedad relativa", "%", 0),
    "dew_point_2m": ("Punto de rocío", "°C", 1),
    "vapour_pressure_deficit": ("Déficit de presión de vapor", "kPa", 2),
    "precipitation": ("Precipitación", "mm/h", 2),
    "wind_speed_10m": ("Viento a 10 m", "km/h", 1),
    "wind_gusts_10m": ("Ráfagas", "km/h", 1),
    "wind_speed_100m": ("Viento a 100 m", "km/h", 1),
    "pressure_msl": ("Presión a nivel del mar", "hPa", 1),
    "cloud_cover": ("Nubosidad total", "%", 0),
    "cloud_cover_low": ("Nubes bajas", "%", 0),
    "shortwave_radiation": ("Radiación solar", "W/m²", 0),
    "sunshine_duration": ("Sol (minutos por hora)", "min", 0),
    "soil_temperature_0_to_7cm": ("Temperatura del suelo (0–7 cm)", "°C", 1),
    "boundary_layer_height": ("Altura de la capa límite", "m", 0),
    "leaf_wetness_probability": ("Probabilidad de mojado foliar", "%", 0),
}


# Measured at the airports (pipeline/airports.py): the same kind of entry, plus
# the airport and its daily value. Days without a reading are gaps, never zeros.
def measured(id, station, value, name, unit, decimals, desc, resample="mean"):
    return v(id, name, unit, "aeropuertos", None, "measured", decimals, None, desc, resample) | {"station": station, "value": value}


_GAP = " Sin datos de 2009 a 2018 y en otros tramos cortos: la cantidad no llegó al archivo."
_SMOKE = "Horas del día en que el observador anotó humo con visibilidad de 5 km o menos."
MEASURED = [
    measured("vv_t_max", "SLVR", "t_max", "Máxima medida en Viru Viru", "°C", 1,
             "La lectura horaria más alta del termómetro del aeropuerto Viru Viru, desde julio de 1984."),
    measured("vv_t_min", "SLVR", "t_min", "Mínima medida en Viru Viru", "°C", 1,
             "La lectura horaria más baja del termómetro del aeropuerto Viru Viru."),
    measured("vv_t_mean", "SLVR", "t_mean", "Media medida en Viru Viru", "°C", 1,
             "Promedio de las lecturas horarias del día en Viru Viru, si hay al menos 20 de las 24."),
    measured("vv_rh_mean", "SLVR", "rh_mean", "Humedad medida en Viru Viru", "%", 0,
             "Promedio de la humedad relativa horaria del día en Viru Viru, si hay al menos 20 de las 24 lecturas."),
    measured("vv_p_sum", "SLVR", "rain", "Lluvia medida en Viru Viru", "mm", 1,
             "Lluvia del pluviómetro de Viru Viru, de las 8 de la mañana de ese día a las 8 del siguiente." + _GAP, "sum"),
    measured("vv_smoke", "SLVR", "smoke", "Horas de humo denso en Viru Viru", "h", 0, _SMOKE, "sum"),
    measured("vv_fog", "SLVR", "fog", "Horas de niebla en Viru Viru", "h", 0,
             "Horas del día en que el observador anotó niebla (visibilidad menor a 1 km).", "sum"),
    measured("vv_storm", "SLVR", "storm", "Horas de tormenta en Viru Viru", "h", 0,
             "Horas del día en que el observador anotó una tormenta eléctrica en el aeropuerto.", "sum"),
    measured("et_t_max", "SLET", "t_max", "Máxima medida en El Trompillo", "°C", 1,
             "La lectura horaria más alta del termómetro del aeropuerto El Trompillo. Tiene un salto hacia 2002 que no viene del clima (capítulo 7 del Análisis)."),
    measured("et_p_sum", "SLET", "rain", "Lluvia medida en El Trompillo", "mm", 1,
             "Lluvia del pluviómetro de El Trompillo, de las 8 de la mañana de ese día a las 8 del siguiente." + _GAP, "sum"),
]

# Columns of the measured values in the files to download, for each airport: some
# are not a variable of the portal. Unit, then name and text in both languages.
MEASURED_COLUMNS = {
    "hours": ("h", "Horas con lectura", "Cuántas horas de ese día tienen lectura.",
              "Hours with a reading", "How many hours of that day have a reading."),
    "t_max": ("°C", "Máxima medida", "La lectura horaria más alta del día.",
              "Measured maximum", "The day's highest hourly reading."),
    "t_min": ("°C", "Mínima medida", "La lectura horaria más baja del día.",
              "Measured minimum", "The day's lowest hourly reading."),
    "t_mean": ("°C", "Media medida", "Promedio de las lecturas, si hay al menos 20 de las 24.",
               "Measured mean", "Average of the readings, if there are at least 20 of the 24."),
    "rh_mean": ("%", "Humedad relativa medida", "Promedio de las lecturas, si hay al menos 20 de las 24.",
                "Measured relative humidity", "Average of the readings, if there are at least 20 of the 24."),
    "vpd_mean": ("kPa", "Déficit de presión de vapor medio", "Calculado con la temperatura y la humedad medidas.",
                 "Mean vapour pressure deficit", "Computed from the measured temperature and humidity."),
    "smoke": ("h", "Horas de humo denso", "Horas en que el observador anotó humo con visibilidad de 5 km o menos.",
              "Hours of dense smoke", "Hours in which the observer noted smoke with visibility of 5 km or less."),
    "fog": ("h", "Horas de niebla", "Horas en que el observador anotó niebla.",
            "Hours of fog", "Hours in which the observer noted fog."),
    "storm": ("h", "Horas de tormenta", "Horas en que el observador anotó una tormenta eléctrica.",
              "Hours of storm", "Hours in which the observer noted a thunderstorm."),
    "vis": ("km", "Visibilidad más baja", "La menor del día. 10 significa 10 km o más.",
            "Lowest visibility", "The day's lowest. 10 means 10 km or more."),
    "gust": ("km/h", "Ráfaga más fuerte", "La mayor del día. En blanco si no se informó ninguna.",
             "Strongest gust", "The day's strongest. Blank if none was reported."),
    "p_sum": ("mm", "Lluvia medida", "De las 8 de la mañana de ese día a las 8 del siguiente. En blanco donde la cantidad no llegó al archivo.",
              "Measured rain", "From 8 a.m. of that day to 8 a.m. of the next. Blank where the amount did not reach the archive."),
}

# --------------------------------------------------------------------------
# English (served at /clima-scz/en/). Kept next to the Spanish catalog so a new
# variable gets both; build_web falls back to Spanish if one is missing.
# --------------------------------------------------------------------------
CATEGORY_EN = {
    "temperatura": "Temperature", "humedad": "Humidity", "lluvia": "Rain", "viento": "Wind", "presion": "Pressure",
    "nubes": "Clouds", "sol": "Sun and radiation", "suelo": "Soil", "agro": "Water and farming", "atmosfera": "Atmosphere",
    "aeropuertos": "Measured at the airports",
}

VARIABLE_EN = {
    "t_mean": ("Mean temperature", "Average of the 24 hourly air temperatures at 2 m above the ground."),
    "t_max": ("Maximum temperature", "The highest hourly temperature of the day."),
    "t_min": ("Minimum temperature", "The lowest hourly temperature of the day, usually at dawn."),
    "t_range": ("Diurnal temperature range", "Difference between the day's maximum and minimum. It is large on dry, clear days and small on cloudy or rainy ones."),
    "at_mean": ("Mean apparent temperature", "Feels-like temperature: combines temperature, humidity, wind and radiation to estimate how the air feels on the body."),
    "at_max": ("Maximum apparent temperature", "The highest hourly feels-like temperature of the day."),
    "at_min": ("Minimum apparent temperature", "The lowest hourly feels-like temperature of the day."),
    "wb_mean": ("Mean wet-bulb temperature", "The lowest temperature air can reach by evaporating water. It measures humid heat stress: above ~28 °C the body struggles to cool by sweating."),
    "wb_max": ("Maximum wet-bulb temperature", "The highest hourly wet-bulb temperature of the day."),
    "rh_mean": ("Mean relative humidity", "How much water vapour the air holds compared with the most it could hold at that temperature."),
    "rh_max": ("Maximum relative humidity", "The highest hourly humidity of the day, usually before dawn."),
    "rh_min": ("Minimum relative humidity", "The lowest hourly humidity of the day, usually mid-afternoon."),
    "dp_mean": ("Mean dew point", "Temperature at which the air saturates and dew forms. Unlike relative humidity it measures the actual amount of vapour: above ~20 °C the air feels muggy."),
    "dp_max": ("Maximum dew point", "The highest hourly dew point of the day."),
    "dp_min": ("Minimum dew point", "The lowest hourly dew point of the day. It drops sharply when dry air arrives from the south."),
    "vpd_mean": ("Mean vapour pressure deficit", "How 'thirsty' the air is: the gap between the vapour it could hold and the vapour it holds. High values dry out crops and soils."),
    "vpd_max": ("Maximum vapour pressure deficit", "The highest hourly vapour pressure deficit of the day."),
    "tcwv_mean": ("Precipitable water", "All the water vapour in the air column over the city, expressed as the layer of water it would form if condensed. No data from January to June 2024: Open-Meteo does not have this variable for that period."),
    "p_sum": ("Precipitation", "Total rain of the day. 1 mm equals 1 litre per square metre."),
    "p_hours": ("Rainy hours", "Number of hours in the day with at least 0.1 mm of rain."),
    "p_max_1h": ("Maximum rain intensity", "The most rain that fell in a single hour of the day. It tells downpours apart from long drizzles."),
    "ws_mean": ("Mean wind", "Average wind speed at 10 m."),
    "ws_max": ("Maximum wind", "The highest hourly sustained wind speed at 10 m."),
    "wg_max": ("Maximum gust", "The strongest gust of the day at 10 m."),
    "wd_dom": ("Dominant wind direction", "Where the wind comes from on average (0° = north, 90° = east, 180° = south, 270° = west), weighted by its speed."),
    "ws100_mean": ("Mean wind at 100 m", "Average wind speed at 100 m, the height of a wind turbine."),
    "ws100_max": ("Maximum wind at 100 m", "The highest hourly wind speed at 100 m."),
    "wd100_dom": ("Dominant direction at 100 m", "Where the wind at 100 m comes from on average, weighted by its speed."),
    "pmsl_mean": ("Sea-level pressure", "Atmospheric pressure reduced to sea level. It rises when cold air arrives from the south and falls before storms."),
    "pmsl_max": ("Maximum sea-level pressure", "The highest hourly pressure of the day."),
    "pmsl_min": ("Minimum sea-level pressure", "The lowest hourly pressure of the day."),
    "psfc_mean": ("Surface pressure", "Actual air pressure at the city's height (~420 m), not reduced to sea level."),
    "cc_mean": ("Total cloud cover", "Share of the sky covered by clouds at any height, on average."),
    "ccl_mean": ("Low clouds", "Clouds below ~2 km: fog, stratus and the base of rain clouds."),
    "ccm_mean": ("Mid-level clouds", "Clouds between ~2 and 6 km."),
    "cch_mean": ("High clouds", "Clouds above ~6 km, such as cirrus."),
    "sw_sum": ("Global solar radiation", "All the solar energy reaching the ground in a day. The key figure for solar panels."),
    "dir_sum": ("Direct radiation", "The part of the radiation that arrives straight from the sun, not scattered by clouds or particles."),
    "dif_sum": ("Diffuse radiation", "The part of the radiation scattered by clouds and particles: the light of an overcast day."),
    "dni_sum": ("Direct normal irradiance", "Direct radiation on a surface that tracks the sun. Relevant for tracking panels."),
    "toa_sum": ("Extraterrestrial radiation", "The radiation reaching the top of the atmosphere. It depends only on astronomy (date and latitude), not on weather."),
    "kt": ("Clearness index", "Share of the extraterrestrial radiation that reaches the ground. Around 0.7 is a very clear day; below 0.3, very cloudy."),
    "sun_hours": ("Sunshine hours", "Hours of strong sunshine (direct radiation above 120 W/m²)."),
    "daylight_hours": ("Day length", "Hours between sunrise and sunset. Computed astronomically."),
    "st_0_7": ("Soil temperature (0–7 cm)", "Mean temperature of the top layer of soil."),
    "st_7_28": ("Soil temperature (7–28 cm)", "Mean soil temperature between 7 and 28 cm."),
    "st_28_100": ("Soil temperature (28–100 cm)", "Mean soil temperature between 28 cm and 1 m."),
    "st_100_255": ("Soil temperature (1–2.5 m)", "Mean temperature of the deep soil, between 1 and 2.55 m. It changes very slowly."),
    "sm_0_7": ("Soil moisture (0–7 cm)", "Share of the soil volume taken by water in the top layer."),
    "sm_7_28": ("Soil moisture (7–28 cm)", "Share of water in the soil between 7 and 28 cm: the root zone of many crops."),
    "sm_28_100": ("Soil moisture (28–100 cm)", "Share of water in the soil between 28 cm and 1 m."),
    "sm_100_255": ("Soil moisture (1–2.5 m)", "Share of water in the deep soil. It reflects long droughts, lasting months."),
    "et0_sum": ("Reference evapotranspiration", "Water that a well-watered grass would evaporate and transpire (FAO-56 method). It is the atmosphere's demand for water."),
    "wbal": ("Water balance", "Rain minus reference evapotranspiration. Positive: water to spare. Negative: the atmosphere asks for more water than falls."),
    "lw_mean": ("Leaf wetness probability", "Chance that leaves are wet from rain or dew. Used to anticipate crop diseases."),
    "blh_mean": ("Mean boundary layer height", "Thickness of the air layer in contact with the ground, where heat and pollution mix. A shallow layer traps smoke. No data from January to June 2024: Open-Meteo does not have this variable for that period."),
    "blh_max": ("Maximum boundary layer height", "The highest boundary layer height of the day, usually mid-afternoon. No data from January to June 2024: Open-Meteo does not have this variable for that period."),
}

MEASURED_EN = {
    "vv_t_max": ("Maximum measured at Viru Viru", "The highest hourly reading of the thermometer at Viru Viru airport, since July 1984."),
    "vv_t_min": ("Minimum measured at Viru Viru", "The lowest hourly reading of the thermometer at Viru Viru airport."),
    "vv_t_mean": ("Mean measured at Viru Viru", "Average of the day's hourly readings at Viru Viru, if there are at least 20 of the 24."),
    "vv_rh_mean": ("Humidity measured at Viru Viru", "Average hourly relative humidity of the day at Viru Viru, if there are at least 20 of the 24 readings."),
    "vv_p_sum": ("Rain measured at Viru Viru", "Rain in the Viru Viru gauge from 8 a.m. of that day to 8 a.m. of the next. No data from 2009 to 2018 and in other short stretches: the amounts did not reach the archive."),
    "vv_smoke": ("Hours of dense smoke at Viru Viru", "Hours of the day in which the observer noted smoke with visibility of 5 km or less."),
    "vv_fog": ("Hours of fog at Viru Viru", "Hours of the day in which the observer noted fog (visibility under 1 km)."),
    "vv_storm": ("Hours of storm at Viru Viru", "Hours of the day in which the observer noted a thunderstorm at the airport."),
    "et_t_max": ("Maximum measured at El Trompillo", "The highest hourly reading of the thermometer at El Trompillo airport. It has a step around 2002 that does not come from the climate (chapter 7 of the Analysis)."),
    "et_p_sum": ("Rain measured at El Trompillo", "Rain in the El Trompillo gauge from 8 a.m. of that day to 8 a.m. of the next. No data from 2009 to 2018 and in other short stretches: the amounts did not reach the archive."),
}

DIURNAL_EN = {
    "temperature_2m": "Temperature", "apparent_temperature": "Apparent temperature", "relative_humidity_2m": "Relative humidity",
    "dew_point_2m": "Dew point", "vapour_pressure_deficit": "Vapour pressure deficit", "precipitation": "Precipitation",
    "wind_speed_10m": "Wind at 10 m", "wind_gusts_10m": "Gusts", "wind_speed_100m": "Wind at 100 m",
    "pressure_msl": "Sea-level pressure", "cloud_cover": "Total cloud cover", "cloud_cover_low": "Low clouds",
    "shortwave_radiation": "Solar radiation", "sunshine_duration": "Sun (minutes per hour)",
    "soil_temperature_0_to_7cm": "Soil temperature (0–7 cm)", "boundary_layer_height": "Boundary layer height",
    "leaf_wetness_probability": "Leaf wetness probability",
}
