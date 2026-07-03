**English** · [Español](README.md)

# Santa Cruz de la Sierra Climate Study (2000–2026)

A data analysis project studying the climate of Santa Cruz de la Sierra, Bolivia, over 26 years (January 1, 2000 – June 30, 2026). It builds a clean, documented **master table** from two independent sources, then publishes the findings as a **technical article**, followed by an **interactive web dashboard** built on the article's analysis.

## Why two data sources

The project deliberately combines two very different kinds of data, to contrast a climate model against a real-world measurement:

| Source | What it actually is | Coverage | Accuracy |
|---|---|---|---|
| **Open-Meteo** (`archive-api.open-meteo.com`) | **ERA5 / ERA5-Land reanalysis** (ECMWF) — a gridded climate model, not a physical station | 100% continuous, no gaps | Modeled/estimated, not directly observed |
| **NOAA / Meteostat** (`meteostat` library, GHCN data) | A real physical weather station near Santa Cruz | Gapped, inconsistent | Direct observation, but incomplete |

This lets the project (a) have a gap-free series for long-term trend analysis, and (b) validate/correct that series against real observations instead of trusting a model blindly.

## Roadmap

1. **Extraction** — independent download from each source (`scripts/extraction/`). ✅ Done.
2. **Cleaning** — each source cleaned separately before merging, so any error can be traced to Open-Meteo, NOAA, or the merge step itself (`scripts/cleaning/`). ✅ Done — see [`docs/en/cleaning.md`](docs/en/cleaning.md).
3. **Integration** — merge of both cleaned tables into the master table (`scripts/integration/`). ⬜ Not started.
4. **Analysis** — exploratory and statistical analysis of the master table, answering the questions the article will cover. ⬜ Not started.
5. **Article** — write-up of methodology and findings, published on LinkedIn/Medium. ⬜ Not started.
6. **Web dashboard** — interactive companion site presenting the article's findings, built as a separate project consuming the released master table (see [Repository split](#repository-split)). ⬜ Not started.

## Repository split

This repo (`ClimateProject`) owns the **data pipeline, analysis, and article**. The **web dashboard is a separate repository** that consumes the finished master table as input rather than the whole pipeline (different tooling — Python here, a JS/TS web stack there — and a different deploy target). The dashboard repo will read the master table from a versioned release/export of this project, not from a live dependency on it.

## Repository structure

```
data/
  raw/                  Untouched extraction output, one CSV per source
  interim/              Per-source cleaned tables
  processed/            The master table
docs/
  en/ , es/            Same documents in English and Spanish (identical filenames)
scripts/
  extraction/           Download raw data from Open-Meteo and NOAA/Meteostat
  cleaning/             Per-source cleaning (missing data strategy, dtypes, outliers)
  integration/          Merge of both cleaned sources into the master table
  analysis/             Exploratory analysis feeding the article
```

Data flows strictly one way (`raw → interim → processed`) and each stage is written by exactly one script, so any value in the master table can be traced back to the step that produced it. Data files themselves are gitignored: they're fully reproducible from the pipeline, so versioning them would just bloat the repo. The master table will be published as a release artifact once it stabilizes.

## Data

- Open-Meteo: 9,678 daily records, 31 columns, no nulls (`om_` prefix).
- NOAA/Meteostat: 9,651 daily records, 17 columns, missingness ranging from 0% to 100% depending on the variable (`noaa_` prefix).

Full column dictionaries in [`docs/en/extraction.md`](docs/en/extraction.md); cleaning decisions in [`docs/en/cleaning.md`](docs/en/cleaning.md).

## Reproducing the extraction

```bash
pip install -r requirements.txt
python scripts/extraction/download_openmeteo.py
python scripts/extraction/download_noaa_meteostat.py
```

## Language convention

The project is about Santa Cruz, so **Spanish is the primary documentation language**. English is kept as a full translation so the work stays readable outside Bolivia.

- **Prose** (README, `docs/`) — Spanish and English, in parallel.
- **Everything technical** — English only: variable and column names, file and folder names, code comments and docstrings, console output, and commit messages.

Both languages use **identical filenames** (`docs/es/cleaning.md` ↔ `docs/en/cleaning.md`), the convention i18n tooling (Docusaurus, MkDocs, Hugo) assumes when pairing translations. Every document links to its counterpart in the header.

> Maintenance rule: **both versions ship in the same commit.** Bilingual docs double the editing cost, and letting one version run ahead of the other lets translations drift out of sync silently, at which point they stop being trustworthy.

## License

MIT — see [LICENSE](LICENSE).
