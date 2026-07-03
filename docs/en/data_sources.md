**English** · [Español](../es/data_sources.md)

# Data Sources & Design Decisions

## Why two sources

The project pulls climate data for Santa Cruz de la Sierra from two deliberately different kinds of sources:

- **Open-Meteo** — ERA5/ERA5-Land reanalysis data. This is a gridded climate model output, not a physical station reading, so it is 100% continuous with no gaps.
- **NOAA / Meteostat** — a real physical weather station near Santa Cruz. Accurate (direct observation) but incomplete, with significant gaps in several variables.

Combining both makes it possible to have a gap-free series for long-term trend analysis (Open-Meteo), while validating and cross-checking it against a real observation record (NOAA) instead of trusting a model output blindly. Comparing the two is also, on its own, one of the more interesting angles for the eventual article: where and why does the model diverge from what a station actually measured?

## Date range

2000-01-01 to 2026-06-30 (~26 years). No strict analytical reason drove this window beyond wanting a multi-decade record; both APIs support the full range without restriction.

## Scope of extraction

All available variables were pulled from both sources at extraction time, without pre-filtering, so the cleaning phase has the full picture to decide what's usable versus noise. See [`extraction.md`](extraction.md) for the resulting column list per source.

## Cleaning and integration are separate steps, on purpose

The master table is **not** built by merging both sources immediately after extraction. Each source is cleaned independently first. Reasoning: if an error shows up in the master table, it needs to be traceable to Open-Meteo, to NOAA, or to the merge step itself — merging dirty tables first would make that undiagnosable. Once each source is clean on its own, integration becomes a much simpler, lower-risk step.

## Reference dumps vs. versioned docs

Raw `df.info()` / null-count dumps used while exploring the data live in `docs/*.txt` and are local reference only (gitignored, not committed) — they go stale the moment the pipeline changes. The column dictionaries in [`extraction.md`](extraction.md) are the versioned, maintained equivalent.
