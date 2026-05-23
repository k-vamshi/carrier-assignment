# Device Telemetry

Full-stack IoT device telemetry system. Ingests time-series readings from devices, stores them in Postgres, and serves a React dashboard with charts and aggregated stats (min/max/mean/p95).

**Stack:** FastAPI + SQLAlchemy · React + Vite + Tailwind + Recharts · PostgreSQL · AWS CDK (Lambda + Aurora + S3/CloudFront)

---

## Project Layout

```
backend/          FastAPI app, SQLAlchemy models, Alembic migrations, pytest tests
frontend/         React SPA (Vite + Tailwind + Recharts)
infra/            AWS CDK stacks (Lambda, Aurora Serverless v2, S3 + CloudFront)
data_generator.py Seed script for generating test readings
docker-compose.yml All local services + test profile
```

---

## Local Setup

### Option A — Docker (recommended)

Requires Docker. No Python or Node setup needed on your machine.

```bash
docker compose up --build
```

| Service  | URL                   |
|----------|-----------------------|
| Frontend | http://localhost:5173 |
| Backend  | http://localhost:8000 |
| Postgres | localhost:5432        |

On first start, the backend container runs `alembic upgrade head` automatically before launching Uvicorn, so the schema is ready immediately.

**Stopping services:**

```bash
docker compose down        # stop containers
docker compose down -v     # stop and wipe Postgres data volume
```

**Rollback a migration:**

```bash
docker compose exec backend alembic downgrade -1
```

---

### Option B — Without Docker (run each service locally)

You'll need:
- Python 3.12 (`brew install python@3.12` on macOS)
- Node.js 18+
- A running Postgres instance (local install or `brew install postgresql`)

#### 1. Backend

```bash
cd backend
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

Create a `.env` file in `backend/`:

```env
DATABASE_URL=postgresql+psycopg://postgres:postgres@localhost:5432/telemetry
API_KEY=localdevkey
```

Run migrations then start the server:

```bash
alembic upgrade head
uvicorn app.main:app --reload
```

Backend runs at http://localhost:8000.

> **Note:** If you hit `asyncpg` build failures, make sure you're using Python 3.12 not 3.13 — `asyncpg` has known build issues on 3.13.

#### 2. Frontend

```bash
cd frontend
npm install
```

Create a `.env` file in `frontend/`:

```env
API_PROXY_TARGET=http://localhost:8000
SERVER_API_KEY=localdevkey
```

```bash
npm run dev
```

Frontend runs at http://localhost:5173. The Vite dev server proxies `/api/*` to the backend and injects `X-API-Key` automatically — you don't need to handle auth in frontend code.

#### 3. Infra (optional, AWS deploy only)

```bash
cd infra
npm install
npm run build
npx cdk synth   # preview CloudFormation templates
```

> CDK uses Docker-based bundling for Lambda assets — Docker must be running for `cdk synth` or `cdk deploy`.

---

## Telemetry Data Generator

Use `data_generator.py` to generate and ingest synthetic telemetry readings.

### Run generator directly (host machine)

```bash
# Dry run — preview payloads without posting
python3 data_generator.py --url http://localhost:8000 --days 7 --dry-run

# Post 7 days of readings to all default devices/metrics
python3 data_generator.py --url http://localhost:8000 --days 7 --api-key localdevkey

# Post 30 days (5-minute interval, 50 readings per request)
python3 data_generator.py --url http://localhost:8000 --days 30 --interval 5 --batch-size 50 --api-key localdevkey

# Scope to specific devices and metrics
python3 data_generator.py --url http://localhost:8000 --days 7 --api-key localdevkey \
  --devices AHU-01 CHILLER-01 \
  --metrics supply_air_temp humidity
```

Useful flags:
- `--list-devices` and `--list-metrics` to inspect valid values
- `--devices ...` / `--metrics ...` to scope generation
- `--interval` to control sample frequency (minutes)
- `--batch-size` to control ingest request size

### Run generator with Docker Compose profile

The repo includes a `data-generator` service under the `seeding` profile.

```bash
# Start app stack first (db + backend + frontend)
docker compose up --build -d db backend frontend

# Run generator container (configured for 30 days by default in docker-compose.yml)
docker compose --profile seeding up --build data-generator
```

Notes:
- `data-generator` posts to `http://backend:8000` from inside the Docker network.
- API key is read from `TELEMETRY_API_KEY` in `docker-compose.yml`.
- Adjust `--days`, `--interval`, and `--batch-size` in the `data-generator` service command if needed.

### Quick verification after seeding

```bash
# Check device list
curl -H "X-API-Key: localdevkey" http://localhost:8000/devices

# Query one metric window
curl -H "X-API-Key: localdevkey" "http://localhost:8000/devices/AHU-01/metrics?metric_type=supply_air_temp&bucket=1h"
```

---

## API Endpoints

All endpoints require `X-API-Key` header.

| Method   | Path                              | Description                          |
|----------|-----------------------------------|--------------------------------------|
| `GET`    | `/health`                         | Health check                         |
| `GET`    | `/devices`                        | List all devices                     |
| `POST`   | `/devices/{id}/metrics`           | Ingest readings (batch)              |
| `GET`    | `/devices/{id}/metrics`           | Query readings (bucketed or cursor)  |
| `GET`    | `/devices/{id}/aggregates`        | Min/max/mean/p95 for a time window   |
| `DELETE` | `/devices/{id}/metrics`           | Purge readings for a metric type     |

### Metrics API drift (graph vs raw)

`GET /devices/{id}/metrics` now supports two access patterns:

1. **Bucketed mode (for charts, full duration):**
   - Send `bucket` (`5m`, `15m`, `1h`, `6h`, `1d`)
   - API returns the **entire selected window** aggregated as AVG per bucket
   - `next_cursor` is `null`

2. **Raw mode (for table/infinite scroll):**
   - Omit `bucket`
   - Use `limit` + `cursor` for cursor pagination
   - API returns newest-first pages and `next_cursor` until exhausted

Examples:

```bash
# Graph/full-window mode (bucketed)
curl -H "X-API-Key: localdevkey" \
  "http://localhost:8000/devices/AHU-01/metrics?metric_type=supply_air_temp&from=2026-05-01T00:00:00Z&to=2026-05-31T00:00:00Z&bucket=6h"

# Raw/infinite-scroll mode (cursor page 1)
curl -H "X-API-Key: localdevkey" \
  "http://localhost:8000/devices/AHU-01/metrics?metric_type=supply_air_temp&from=2026-05-01T00:00:00Z&to=2026-05-31T00:00:00Z&limit=50"

# Raw/infinite-scroll mode (page N)
curl -H "X-API-Key: localdevkey" \
  "http://localhost:8000/devices/AHU-01/metrics?metric_type=supply_air_temp&cursor=<NEXT_CURSOR>&limit=50"
```

---

## Testing

### Backend Tests (pytest)

#### With Docker (recommended — no local Postgres needed)

```bash
docker compose --profile test up --build --abort-on-container-exit backend-tests test_db
```

This spins up a dedicated `test_db` container on port 5433, runs `alembic upgrade head` inside the test runner, then runs the full pytest suite. All 25 tests should pass.

Cleanup:

```bash
docker compose --profile test down -v
```

#### Without Docker (local Postgres required)

```bash
cd backend
source .venv/bin/activate   # activate venv from setup above

export DATABASE_URL=postgresql+psycopg://postgres:postgres@localhost:5432/telemetry_test
export API_KEY=localdevkey

alembic upgrade head
pytest tests/ -v
```

#### Test suite

| File | Tests | What it covers |
|------|-------|----------------|
| `tests/test_aggregation.py` | 7 | Percentile logic — P50/P95/P0, empty list, single value, large dataset |
| `tests/test_ingest_validation.py` | 8 | Input validation — missing fields, bad timestamps, non-numeric values, cursor roundtrip |
| `tests/test_endpoints_integration.py` | 9 | All 5 endpoints — auth, query params, pagination, time window validation |
| `tests/test_health.py` | 1 | Health check |

---

### Frontend Tests (Jest)

```bash
cd frontend
npm install
npm test               # run all tests
npm run test:watch     # watch mode
npm run test:coverage  # with coverage report
```

All 29 tests should pass. No running backend needed — tests validate component data shapes, formatting, and API client URL construction.

| File | Tests | What it covers |
|------|-------|----------------|
| `src/__tests__/DeviceListPage.test.tsx` | ~10 | Data structure, timestamp formatting, reading count display |
| `src/__tests__/DeviceDetailPage.test.tsx` | ~12 | Aggregates shape, null handling (`—`), number precision, time range presets |
| `src/__tests__/apiClient.test.ts` | ~7 | URL construction, query params, ISO-8601 timestamps, error structure |

---

## Linting

```bash
# Backend
cd backend && ruff check . && ruff format .

# Frontend
cd frontend && npm run lint && npm run format
```

---

## AWS Deployment

### Deploy backend (Lambda + Aurora + API Gateway)

```bash
cd infra
npm install && npm run build
npx cdk deploy TelemetryStack
```

Migrations run automatically on deploy via a CloudFormation custom resource that invokes a migration Lambda before the stack completes.

### Deploy frontend (S3 + CloudFront)

```bash
cd frontend
cp .env.production.example .env.production
# set VITE_API_BASE_URL to your API Gateway URL from TelemetryStack outputs

npm run build

cd ../infra
npx cdk deploy FrontendStack
```

CDK outputs after deploy:
- `CloudFrontUrl` — your frontend CDN URL
- `S3BucketName` — bucket storing the built assets
- `DistributionId` — for manual cache invalidation if needed

---

## Architecture Notes

**Metrics query strategy** — `GET /metrics` is dual-mode:
- bucketed mode for charting full time windows (server-side downsampling)
- raw cursor mode for drill-down tables/infinite scroll

Offset pagination is intentionally not used. Cursor mode keeps raw-result scans efficient (O(log n) seek + page fetch) on monotonically growing telemetry data.

**Concurrent aggregation** — `GET /aggregates` uses `asyncio.gather()` to fetch min/max/mean/p95 for all metric types in parallel. Sequential fetches for a device with many metrics would be noticeably slower.

**API key proxy** — The frontend never handles the API key. Vite's dev proxy intercepts `/api/*` and injects `X-API-Key` from `SERVER_API_KEY` server-side. In production a reverse proxy or Lambda@Edge would do the same.

---

## Known Limitations

- **3 fixed devices** — AHU-01, CHILLER-01, METER-ELEC-01. Schema is not designed for arbitrary device registration.
- **No offset pagination** — raw reads use cursor mode; charts use bucketed full-window mode.
- **Single metric view** — frontend shows one metric type at a time.
- **No real-time updates** — no WebSocket; frontend fetches on demand.
- **No multi-tenancy** — all data in one schema; would need row-level security for multi-tenant use.

