# ORBIT AI

ORBIT AI is a research prototype for predictive maritime operations. Its Next.js console replays a **synthetic** maritime network from May 18–24, 2025. It is not a live AIS service or a tool for real-world vessel routing. The separate NOAA audit demonstrates ingestion and data quality checks without implying that ETA models have been validated on actual trajectories.

## Run the console

Use Node 22+, npm, and PostgreSQL. Set `DATABASE_URL` in `.env`, install dependencies with `npm ci`, and apply `src/db/schema.ts` with `npx drizzle-kit push`. Run `npm run dev`. The model artifact is committed, so Python is not required to serve the application.

A shared PostgreSQL workspace persists watch flags, alert acknowledgements, and the latest simulation runs. It intentionally has no identity service; provision authentication and workspace isolation before exposing it to multiple operators.

### API

| Endpoint | Purpose |
| --- | --- |
| `GET /api/health` | PostgreSQL connectivity |
| `GET /api/replay?snapshot=2025-05-24` | Replay data and predictions; `export=vessels`, `ports`, or `json` downloads a file |
| `GET /api/models` | Evaluation results and artifact metadata |
| `GET /api/workspace` | Saved flags and recent runs |
| `POST /api/workspace` | Idempotent `{kind: "watch" | "acknowledged", itemId, value: boolean}` |
| `POST /api/simulations` | Evaluate `{snapshot, port, kind, intensity}`; add `save: false` for a temporary run |
| `GET /api/simulations` | Recent persistent runs |

## Retrain or test

Use Python 3.11 on Linux with the pinned CPU package set:

```sh
python -m venv .venv
.venv/bin/pip install -r ml/requirements.txt
OMP_NUM_THREADS=2 OPENBLAS_NUM_THREADS=2 .venv/bin/python ml/train.py
npm exec --yes --package=tsx -- tsx --test tests/engines.test.ts
python -m unittest discover -s tests -p 'test_*.py'
```

The training entry point writes `src/orbit/model-artifact.json`. It exports Python-to-TypeScript parity examples with the tree structures. The web app doesn't load pickle files, require model secrets, or make calls to a third-party AI API.

## Model card

- **ETA:** Two checkpoints per simulated voyage, with the same observed-later berth arrival target. Inputs are available at the prediction checkpoint. Training starts January 2024; the chronological validation, calibration and test windows start December 1, 2024, January 15, 2025, and March 1, 2025 respectively. Voyages whose outcomes cross into the next window are purged. The test window ends May 20, 2025 (exclusive). We compare a distance-adjusted training-only route median, linear regression, random forest and XGBoost. XGBoost wins on validation (3.683 h MAE), not on the test set: linear regression's 3.522 h test MAE is slightly better than XGBoost's 3.615 h. The ETA 80% conformal interval covers 81.9% of synthetic test checkpoints; correlated checkpoints and future shift limit interpretation. Displayed effects are grouped single-reference substitutions, **not SHAP, additive explanations, or evidence of causality**.
- **Congestion:** Four direct gradient-boosting forecasts against persistence, using current, lagged, and trailing synthetic load with calendar features. Future targets are purged from preceding splits. Reported errors are in load-index points; 80% prediction intervals are calibrated on the separate window.
- **Anomalies:** An Isolation Forest scores speed ratio, idle duration, departure from the reference corridor, and sampling gap. Evidence labels are rules, not a learned event classifier. Precision@30 (29 of 30) comes from injected test anomalies only. These scores do not imply wrongdoing, danger, or an operational incident.
- **Simulation:** Approximate corridors form an undirected graph. Dijkstra compares hours (17 kn plus a replay queue proxy) across open routes. Queue surges multiply queue time; capacity loss rescales it by remaining capacity. Weather scales adjacent leg travel; closure removes adjacent edges. Subsequent calls retain 58% of the assumed shift at each hop, and an inaccessible destination is reported as blocked. These assumptions are not learned or validated operational forecasts.

## Real AIS audit

The console records a bounded, timestamp-ordered convenience sample containing the first 10,000 data rows of [NOAA MarineCadastre's January 1, 2024 CSV](https://noaaocm.blob.core.windows.net/ais/csv2/csv2024/ais-2024-01-01.csv.zst). It covers only the first 3 minutes 22 seconds of the archive and is **not representative**. The report is in `data_pipeline/reports/`; raw rows and MMSIs are not committed. Running the auditor on a decompressed CSV (or gzip CSV) validates required fields, treats AIS sentinel speed/course as missing, deduplicates `(MMSI, timestamp)`, normalizes timestamps to UTC, and segments chronologically within each vessel using a configurable gap.

```sh
.venv/bin/pip install zstandard
.venv/bin/python data_pipeline/fetch_noaa_sample.py 2024-01-01 /tmp/orbit-noaa.csv
python data_pipeline/audit_ais.py /tmp/orbit-noaa.csv --limit 10000 --tracks /tmp/orbit-tracks.csv
```

The next research milestone is an unseen-voyage ETA benchmark on coded port calls from the [TU Hamburg Miami research dataset](https://doi.org/10.15480/336.4471), using labels from confirmed port entries or berth events and point-in-time features. Vessel- and route-held-out tests, real trajectory reconstruction at scale, and model registry integration are follow-on work. The NOAA extract audit does not validate any model.

## Assets

Basemap geometry: public-domain [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/), 1:110m admin boundaries projected into a local SVG. Inter font distributed under the SIL Open Font License (in `public/fonts/`).
