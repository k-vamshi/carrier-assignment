# Technical Assessment — Senior Full Stack Developer

**Submission window:** 48 hours from receipt of this document

---

## Overview

You are asked to design and build a small but production-minded full-stack application within 24 hours. The goal is not perfection — it is to demonstrate how you think, structure work, use available tools (including AI assistants), and make engineering trade-offs under a time constraint.

During the follow-up interview we will explore your implementation in depth: the rationale behind every decision, the infrastructure choices you made, and your ability to extend or fix the code on the spot.

> **NOTE:** You are expected and encouraged to use AI coding assistants (Claude, GitHub Copilot, ChatGPT, etc.). Be prepared to explain every line of code you submit as if you wrote it yourself.

---

## Scenario

You are building a lightweight **Device Telemetry** application. The application ingests sensor readings from three building devices, stores them, and serves a dashboard where an operator can inspect trends and aggregates for any one metric at a time.

The platform has two components:

- **A REST API** — the backend service that stores and serves metric data.
- **A Single-Page Application (SPA)** — a React frontend with a device list and a focused detail view.

---

## Devices and Metric Types

The data generator will seed your API with exactly three devices. Design your schema around these — you do not need to support arbitrary device types or dynamic metric discovery.

| Device ID      | Type                  | Metric Types                                                       | Units                              |
| -------------- | --------------------- | ------------------------------------------------------------------ | ---------------------------------- |
| AHU-01         | Air Handling Unit     | `supply_air_temp`, `return_air_temp`, `humidity`, `co2_ppm`        | °C / °C / %RH / ppm                |
| CHILLER-01     | Chiller Unit          | `chilled_water_temp`, `power_kw`, `cop`                            | °C / kW / dimensionless            |
| METER-ELEC-01  | Electrical Sub-meter  | `power_kw`, `power_factor`, `energy_kwh_cumulative`                | kW / PF / kWh (cumulative)         |

---

## Provided Resources

To let you focus on architecture and code quality rather than data setup, a Python script (`data_generator.py`) is included in this package. It populates your API with realistic simulated building-sensor readings across a configurable historical window.

### What the Generator Does

- Seeds exactly the three devices defined in the task (AHU-01, CHILLER-01, METER-ELEC-01) with all their respective metric types.
- Generates readings with realistic daily sinusoidal patterns, occupancy-hour boosts (08:00–18:00 weekdays), and Gaussian noise — `energy_kwh_cumulative` is monotonically increasing.
- Sends readings in configurable batches via `POST /devices/{deviceId}/metrics` with an `X-API-Key` header when `--api-key` is provided.
- `--dry-run` mode prints the exact JSON payload your endpoint will receive — run this before implementing to understand the schema.
- Injects a configurable rate of anomalous readings (default 1%) — useful for the stretch goal.

### Quick Start

```bash
pip install requests

# Without auth (early development)
python data_generator.py --url http://localhost:8000 --days 7

# With authentication enabled
python data_generator.py --url http://localhost:8000 --days 7 --api-key YOUR_KEY
```

### Generator Arguments

| Argument         | Default          | Description                                                                                          |
| ---------------- | ---------------- | ---------------------------------------------------------------------------------------------------- |
| `--url`          | `localhost:8000` | Base URL of your running API                                                                         |
| `--days`         | `7`              | Historical window to generate (days)                                                                 |
| `--interval`     | `5`              | Minutes between readings (default: every 5 min)                                                     |
| `--batch-size`   | `50`             | Readings per POST request                                                                            |
| `--devices`      | all              | Restrict to specific device IDs (space-separated)                                                   |
| `--metrics`      | all              | Restrict to specific metric types                                                                    |
| `--anomaly-rate` | `0.01`           | Probability (0.0–1.0) of injecting an anomalous reading                                             |
| `--dry-run`      | off              | Print payloads to stdout instead of calling the API                                                  |
| `--list-devices` | —                | Print the full device catalogue and exit                                                             |
| `--list-metrics` | —                | Print all metric types with profile details and exit                                                 |
| `--api-key`      | none             | Value sent in the `X-API-Key` header. Omit during early dev before auth is wired up. Also reads from `TELEMETRY_API_KEY` env var. |

> **NOTE:** You do not need to modify the generator. You do need to be able to answer questions about the data shape it sends and the batching strategy it uses. Run `--dry-run` and inspect the output before your interview.

---

## Part A — REST API

### Language & Framework

Use **Python**.

### Required Endpoints

| Method   | Path                             | Description                                                                                                          |
| -------- | -------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `POST`   | `/devices/{deviceId}/metrics`    | Ingest one or more metric readings for a device. Each reading has a `metric_type` (string), `value` (float), and an ISO-8601 timestamp. |
| `GET`    | `/devices/{deviceId}/metrics`    | Return paginated metric readings. Support query params: `metric_type`, `from` (ISO-8601), `to` (ISO-8601), `limit`, `cursor`. |
| `GET`    | `/devices/{deviceId}/aggregates` | Return min, max, mean, and p95 for each `metric_type` within a requested time window.                                |
| `GET`    | `/devices`                       | Return a list of all known devices with their last-seen timestamp and the count of readings ingested.                |
| `DELETE` | `/devices/{deviceId}/metrics`    | Purge all metric readings older than a given `before` (ISO-8601) query parameter.                                   |
| `GET`    | `/health`                        | Health check — must respond quickly and include storage connectivity status.                                         |

### Data Model & Storage

#### `POST /devices/{deviceId}/metrics` — Request Body

```json
{
  "readings": [
    { "metric_type": "supply_air_temp", "value": 14.5, "unit": "°C", "timestamp": "2026-05-10T09:00:00Z" },
    { "metric_type": "humidity",        "value": 48.2, "unit": "%RH", "timestamp": "2026-05-10T09:00:00Z" }
  ]
}
```

- `unit` is informational — store it but do not compute with it.
- `timestamp` must be a valid ISO-8601 UTC string. Reject anything else with `400`.
- `value` must be a finite float. Reject NaN, Infinity, and non-numeric strings with `400`.

#### `GET /devices/{deviceId}/aggregates` — Response Body

```json
{
  "device_id": "AHU-01",
  "window": { "from": "2026-05-03T00:00:00Z", "to": "2026-05-10T00:00:00Z" },
  "aggregates": {
    "supply_air_temp": { "min": 12.1, "max": 16.8, "mean": 14.3, "count": 2016 },
    "humidity":        { "min": 31.0, "max": 65.4, "mean": 48.1, "count": 2016 }
  }
}
```

- If a metric type has no readings in the window, return `null` for all four stats rather than omitting the key.

#### `GET /devices` — Response Body

```json
{
  "devices": [
    { "device_id": "AHU-01", "type": "Air Handling Unit", "last_seen": "2026-05-10T09:00:00Z", "reading_count": 20160 }
  ]
}
```

**Storage:** Use any database you are comfortable with (PostgreSQL, SQLite for local dev, DynamoDB, etc.). Persist across restarts — in-memory only is not acceptable. Index for the two primary read patterns: readings by `(device_id, metric_type, timestamp)` and latest timestamp per device.

### Processing Requirements

- The `POST /metrics` endpoint must accept an array of readings in a single request (batch ingest).
- Aggregation across metric types must be computed **concurrently** (async/parallel), not sequentially.
- Implement basic input validation with meaningful HTTP status codes and error bodies.
- All error responses must follow a consistent JSON envelope: `{ "error": "...", "code": "..." }`

### Authentication

The API must implement API key authentication. This is intentionally lightweight given the time constraint — but it must be wired correctly end-to-end, including in the IaC and the data generator.

#### Mechanism

- All endpoints except `GET /health` must require a valid API key.
- The key is passed by the caller in the request header: `X-API-Key: <key>`
- If the header is absent or the key does not match, the API must return HTTP `401` with the standard error envelope:
  ```json
  { "error": "Unauthorised", "code": "INVALID_API_KEY" }
  ```
- The valid key must be read from an environment variable (`API_KEY`). It must **never** be hardcoded in source code.

#### Key Management in IaC

- Store the API key value in **AWS Secrets Manager** or **Parameter Store** — not in a plain environment variable set in the Lambda or task definition directly.
- The IaC should provision the secret resource and inject its ARN (not its value) into the compute resource. The application retrieves the value at runtime.
- Document in your README how a developer sets the key locally for development (e.g. a `.env` file, excluded from version control via `.gitignore`).

#### Data Generator

The provided `data_generator.py` script includes an `--api-key` argument that sets the `X-API-Key` header on every POST request. Pass it when your API has authentication enabled:

```bash
python data_generator.py --url http://localhost:8000 --api-key YOUR_KEY_HERE
```

If `--api-key` is omitted the generator sends requests without the header — useful during early development before auth is wired up.

---

## Part B — Frontend SPA

### Technology

**React with TypeScript.** Styling is entirely your call — keep it functional over decorative.

### View 1 — Device List

A single-page table or card list fetched from `GET /devices`. Each row/card shows:

- Device ID and type (e.g. `AHU-01 — Air Handling Unit`).
- Last seen timestamp formatted as a human-readable relative time (e.g. "2 minutes ago").
- Total reading count.
- A clickable row/button that navigates to the Detail view for that device.

### View 2 — Device Detail

This is the primary view. It is scoped to one device and one metric type at a time.

#### Controls (top of page)

- **Metric selector** — a single dropdown listing the metric types available for this device (e.g. `supply_air_temp`, `return_air_temp`, `humidity`, `co2_ppm` for AHU-01). Changing the selection reloads the chart and stats without a page navigation.
- **Time range** — four preset buttons: `Last 1 h`, `Last 24 h`, `Last 7 days`, `Last 30 days`. No custom date picker is required.

#### Chart Panel (main content area)

- A line chart plotting `value` (Y-axis, labelled with the metric unit, e.g. `°C`) against `timestamp` (X-axis) for the selected metric and time window.
- Use any charting library you are comfortable with (Recharts, Chart.js, Nivo, etc.).
- Show a loading skeleton while the API call is in flight. Show an error message if the call fails — do not show a blank chart.

#### Aggregate Stats Strip (below the chart)

Four fixed cards in a row, populated from `GET /devices/{deviceId}/aggregates` for the same window and metric type:

| MIN                      | MAX                       | MEAN                   |
| ------------------------ | ------------------------- | ---------------------- |
| Lowest value in window   | Highest value in window   | Arithmetic mean        |

- If the API returns `null` for a stat (no readings in window), display `—` rather than `0` or an error.

### Error & Empty States

- If `GET /devices` returns an empty list, show a message rather than an empty table.
- If the chart data call fails (network error or non-2xx), show an inline error with a **Retry** button.
- The `X-API-Key` header must be sent on all API calls from the frontend. Read the key from a build-time environment variable (e.g. `VITE_API_KEY` or `REACT_APP_API_KEY`) — never hardcode it.

> **SCOPE NOTE:** Styling is secondary. A clean, functional layout that matches this spec exactly scores higher than a polished design that omits the aggregate cards or uses multi-metric selection.

---

## Part C — Infrastructure as Code (IaC)

Provide IaC that would deploy this application to AWS. You do not need to actually deploy it — the code and a clear README are sufficient.

### Minimum Expected Resources

- **API:** AWS Lambda + API Gateway, or an ECS Fargate service.
- **Database:** Choose and justify (DynamoDB, Postgres RDS, Aurora Postgres Serverless, etc.).
- **Backpressure handling**
- **Frontend:** S3 + CloudFront distribution.
- **Secrets & config:** AWS Secrets Manager or Parameter Store (no hardcoded credentials).
- **Observability:** CloudWatch log groups with a retention policy, and at least one CloudWatch Alarm.

### Tooling

Use **AWS SAM**, **AWS CDK** (TypeScript preferred), **CloudFormation**, or a shell script.

---

## Part D — Testing

Write a minimum of **three** unit / integration tests. We care about coverage of the interesting paths, not 100% line coverage.

- At least **two tests** must cover the aggregation logic (happy path and an edge case — e.g. a single reading, or readings spanning a day boundary).
- At least **one test** must cover input validation (bad payload, missing field, invalid timestamp format).

---

## Part E — AI Usage Documentation

Documenting how you used AI tools is a **first-class deliverable**, not an afterthought. It tells us how you think about AI-assisted development as a professional practice.

### Required File: `AI_USAGE.md`

Include a file named `AI_USAGE.md` at the root of your repository. It must contain the four sections below. Brief, honest entries are preferred over polished ones.

#### Section 1 — Tools Used

List every AI tool you used during this task. For each one, state:

- Tool name and model or version (e.g. Claude Sonnet 3.7, GitHub Copilot GPT-4o, ChatGPT-4o).
- Primary purpose in this project (e.g. architecture design, boilerplate generation, debugging, IaC authoring).
- Approximate percentage of the codebase it influenced.

> **Example:** Claude Sonnet 3.7 — used for initial schema design Q&A and CDK boilerplate. Influenced ~40% of the IaC code. Modified output significantly for IAM roles.

#### Section 2 — Conversation Logs (`docs/ai-sessions/` folder)

Save the key AI conversations you had as Markdown files inside a `docs/ai-sessions/` folder. Name each file to describe its purpose. You must include at least **three sessions** covering different concerns:

- **Architecture & design** — e.g. `docs/ai-sessions/architecture-design.md`: the conversation where you asked AI to help you choose a DB, design the schema, or reason about the AWS topology.
- **API or algorithm logic** — e.g. `docs/ai-sessions/aggregation-logic.md`: where you asked AI to help implement or review the concurrent aggregation or pagination.

#### Section 3 — Suggestions Rejected

For at least **one** AI suggestion rejected, document:

- What the AI proposed.
- Why you rejected it.

> **Example:** AI suggested offset pagination; I switched to cursor-based because the readings table will grow monotonically and offset performance degrades at scale.

#### Section 4 — Things AI Got Wrong

List at least one case where an AI tool produced incorrect, unsafe, or suboptimal output — and how you caught and corrected it. If you cannot find one, that is itself a signal worth noting in your write-up.

---

## Deliverables

Submit a zip of your entire project or a link to a Git repository containing:

1. **`README.md`** — with local setup instructions (Docker Compose), a high-level architecture description, and a list of known limitations or shortcuts taken.
2. **API source code** — with test suite. Tests must be runnable with a single command.
3. **Frontend source code** — React + TypeScript SPA.
4. **IaC code** — with deployment instructions and any prerequisite configuration.
5. **`AI_USAGE.md`** — at the repository root. See Part E for required structure.
6. **`docs/ai-sessions/`** folder — containing at least three conversation-log Markdown files as described in Part E.

> **IMPORTANT:** A working app with honest trade-off documentation outperforms a polished README with incomplete code. We value transparency.

---

## What We Will Evaluate

The interview is as important as the code. We will walk through your repository together and ask you to make live changes. We specifically look for:

- **Code clarity and consistency** — not cleverness for its own sake.
- **Error handling discipline** — what happens when things go wrong.
- **Understanding of async concurrency** — not just using `async`/`await` syntactically.
- **Data modelling decisions** — why you structured the schema the way you did.
- **IaC reasoning** — security posture, cost awareness, and operational concerns.
- **Honest awareness of trade-offs** — what you would do differently with more time.
