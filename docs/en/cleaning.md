**English** · [Español](../es/cleaning.md)

# Cleaning

Each source is cleaned by its own script, independently, before anything is merged. If a value in the master table later looks wrong, it has to be attributable to Open-Meteo, to NOAA, or to the merge — cleaning both at once would make that undiagnosable.

```bash
python scripts/cleaning/clean_openmeteo.py   # data/raw/openmeteo_2000_2026.csv -> data/interim/openmeteo_clean.csv
python scripts/cleaning/clean_noaa.py        # data/raw/noaa_2000_2026.csv      -> data/interim/noaa_clean.csv
```

Both scripts print an auditable log of every change they make. Shared checks live in `scripts/cleaning/utils.py`.

## The principle that drives everything below

The two sources are not peers. **Open-Meteo is the backbone** — gap-free reanalysis that carries the continuous 26-year series. **NOAA is the judge** — the real instrument record that says whether the model matches what was actually measured in Santa Cruz.

That asymmetry decides the cleaning strategy for each:

- Open-Meteo needs no imputation (it has no gaps) and gets structural tidying plus a physics audit.
- NOAA gets **no imputation whatsoever**. A judge that invents evidence is worthless: if a station gap were interpolated, the "validation" would partly be the reanalysis validating an interpolation of itself. Every value surviving in `noaa_clean.csv` is a real reading, and days without one simply have no verdict.

## What was deliberately not done

**No statistical outlier removal, on either source.** A z-score or IQR filter applied to a climate series deletes the *surazo* cold incursions and the heat extremes — the rare days that carry most of the interesting signal. Extreme is not the same as invalid. Only *physically impossible* values are treated as errors, against bounds set wide enough that any genuine measurement passes.

**Missing precipitation was never filled with zero.** It is tempting, since most days are dry, but `NaN` means "the station did not report" and `0` means "it did not rain". Collapsing the first into the second would manufacture ~7,100 dry days and bias every rainfall statistic downward.

**No gap interpolation, not even short ones.** Interpolating one- or two-day temperature gaps would be defensible in isolation, but not for the series whose only job is to be an independent check.

## Open-Meteo

Result: 9,678 rows × 29 columns, no nulls, all validity checks clean.

| Step | Decision | Reasoning |
|---|---|---|
| Dropped `om_snow_sum` | Constant `0.0` on all 9,678 days | Santa Cruz sits at ~400 m in the tropical lowlands and records no snowfall. Zero variance, zero information. |
| Dropped `om_rain_sum` | Bit-for-bit identical to `om_prcp_sum` | Total precipitation = rain + snow, and snow is always zero. Keeping both puts a perfect 1.0 pair in every correlation matrix and double-counts rainfall in any model. |
| `om_sun_sec` → `om_sun_hours`, `om_daylight_sec` → `om_daylight_hours` | Divided by 3,600 | Seconds are unreadable on a chart axis and invite arithmetic slips against the hour-based `om_prcp_hours`. |
| `om_wdir_dom`: 360 → 0 | 3 days affected | 0° and 360° are the same bearing. Two encodings for one direction split the northerly mode across both ends of a histogram and corrupt circular statistics. |
| `om_weather_code` → `int16` | — | A WMO code is categorical; float storage invites meaningless arithmetic on it. |

Physics audit — all passed with zero violations: every variable inside its physical bounds, `tmin ≤ temp_mean ≤ tmax`, `app_tmin ≤ app_tmax`, `sunshine ≤ daylight`, precipitation implies precipitation hours, cloud cover ≤ 100%. This is expected: reanalysis output is internally consistent by construction, and confirming it is a check on the pipeline rather than on the weather.

## NOAA / Meteostat

Result: 9,678 rows × 12 columns (from 9,651 × 17), aligned to the same calendar as Open-Meteo.

| Step | Decision | Reasoning |
|---|---|---|
| Reindexed to the full daily calendar | 27 absent days inserted as explicit `NaN` rows | Those days were missing from the file entirely rather than present-and-null. Rolling windows and resampling read row order as elapsed time, so a skipped row silently distorts them. They cluster (12 consecutive days in Nov–Dec 2004, 3 in Jul 2013), indicating station outages. |
| Dropped `snwd`, `noaa_tsun_min` | 0 non-null values across 26 years | Meteostat returns a fixed schema regardless of what a station actually instruments. |
| Consolidated 3 duplicate pairs | `rhum`, `pres`, `wpgt` each reported twice | See below. |
| Renamed `noaa_wdir_from_hourly` → `noaa_wdir_mean` | — | No daily counterpart to merge; the suffix carried provenance that now lives in these docs. |
| Nulled 1 pressure reading of 980.45 hPa | Bounds `[990, 1040]` | The next-lowest observation is 1000.16 hPa — a 20 hPa gap. The subtropics do not produce cyclones deep enough for a genuine 980 hPa sea-level reading here, so this is instrument error, and a faulty reading must not be allowed to judge the reanalysis. |
| `noaa_weather_code` → `Int16`, `noaa_cldc_mean` → `Int8` | Nullable integers | Condition codes and octas are integers; float storage prints them as `1.0`. |

### On the duplicate pairs

Meteostat exposes both the station's own daily summary and the hourly record, which extraction re-aggregates to daily. They are the same physical quantity and agree closely where they overlap:

| Variable | Overlap | Correlation | Mean abs. difference |
|---|---|---|---|
| Relative humidity | 2,904 days | 0.994 | 0.99 % |
| Sea-level pressure | 2,904 days | 0.991 | 0.43 hPa |
| Wind gust | 608 days | 0.984 | 0.25 km/h |

Since they agree on value and differ only in coverage, each pair collapses into one column: the more complete series is the base, and the sparser one fills any remaining gap.

Worth noting what that recovered — **nothing.** In all three pairs the daily summary turned out to be a strict subset of the hourly-derived coverage, contributing 0 additional days. The station's daily summaries add no information beyond its hourly record, which is a useful thing to know before trusting either.

### Resulting coverage

| Column | Non-null | Null % |
|---|---|---|
| `noaa_rhum_mean` | 9,651 | 0.3% |
| `noaa_wdir_mean` | 9,651 | 0.3% |
| `noaa_pres_mean` | 9,563 | 1.2% |
| `noaa_temp_mean` | 8,211 | 15.2% |
| `noaa_tmax` | 8,209 | 15.2% |
| `noaa_tmin` | 4,957 | 48.8% |
| `noaa_weather_code` | 3,244 | 66.5% |
| `noaa_wspd_mean` | 2,904 | 70.0% |
| `noaa_prcp_sum` | 2,574 | 73.4% |
| `noaa_cldc_mean` | 1,421 | 85.3% |
| `noaa_wpgt_max` | 609 | 93.7% |

**Sparse columns were kept, not dropped.** Under the judge framing, sparse is not the same as useless: 609 gust days and 2,574 precipitation days are still thousands of independent verdicts on the reanalysis. What they cannot support is being a standalone series, which is a question for the integration stage — deciding master-table membership is that stage's job, and cleaning should not pre-empt it by destroying validation data.

## Next stage

Integration merges `openmeteo_clean.csv` and `noaa_clean.csv` on `date` (both now cover an identical 9,678-day calendar) into `data/processed/`. The open decision there is which NOAA columns join the master table as validation fields versus which stay documented-but-excluded.
