# AI Usage Documentation

## 1 — Tools Used

### GitHub Copilot (Claude Haiku 4.5), tried to lower token usage though Opus and other high-end models are available

**Primary purposes:**
- REST API design and endpoint implementation (FastAPI routes, validation, error handling)
- Database migration setup (SQLAlchemy ORM models, Alembic migrations)
- Frontend component architecture
- Test suite creation (pytest unit/integration tests, Jest frontend tests)
- Infrastructure as Code (Stack definitions have type issues which I had to fix, probbaly AI not trained over newer CDK changes)
- Docker Compose orchestration (Had to manually fix or re-prompt to settup seeding, integration test profiles)
- Bug fixes and refactoring

**Other influence:**

- **API logic:** 80% (FastAPI endpoints, aggregation, pagination, auth)
- **Frontend:** 90% (component structure, data binding, chart integration)
- **Tests:** 85% (test design, assertion patterns, fixture setup)
- **IaC:** 60% (CDK stack boilerplate, resource definitions, security groups)
- **DevOps/Docker:** 70% (docker-compose, test profiles, alembic integration)

---

## Section 2 — Conversation Logs

See `docs/ai-sessions/` folder for conversation transcripts copied from copilot
---

## Section 3 — Suggestions Rejected

### Offset Pagination | Re-prompted to Cursor-Based Pagination

AI defaulted to `limit`/`offset` pagination for `GET /devices/{deviceId}/metrics`. Rejected it because the readings table only grows — new rows always come in with newer timestamps, so offset gets slower over time as the database has to skip more and more rows to find the starting point. Cursor-based pagination with a compound index on `(device_metric_map_id, timestamp DESC, id DESC)` keeps it at O(log n) regardless of table size. Also avoids the classic problem where rows shift between pages as new data comes in.

### API Key usage at frontend | Server-Side Proxy Injection

AI's first suggestion was to put the API key in a `VITE_API_KEY` env variable and attach it as a header in the axios client. That would've made the key visible in the browser network tab which is not great. Instead set up a Vite dev proxy that intercepts `/api/*` requests and injects the `X-API-Key` header server-side from `SERVER_API_KEY` before forwarding to the backend. Frontend code just hits `/api/devices` etc and never touches the key at all.

---

## Section 4 — Things AI Got Wrong

### Test Assertion Mismatch: 422 vs 400 Status Codes

AI wrote tests asserting `422` for all validation errors but the API returns `400` via a custom `bad_request_error()` helper. Ran the test profile and saw 12 failures all saying `assert 400 == 422`. Had to go through and update all the assertions manually to match actual behavior.
Some other test assertions went wrong

---

### Jest ESM Configuration Issue

AI created `jest.config.js` but the project has `"type": "module"` in package.json so jest couldn't load it — got `module is not defined in ES module scope`. Fixed by renaming it to `jest.config.cjs`, jest picks it up as commonjs then and works fine.

---

### Missing TypeScript `@types/node` in Frontend

Test files were using `process.env.*` but TypeScript didn't know about `process` since its a node global. Added `"types": ["node"]` to tsconfig and that fixed it. AI should've included this from the start.

---

### Integration Tests Running Outside Docker

AI suggested running `pytest tests/` locally pointing at `localhost:5432` but that doesn't work because `test_db` is only reachable inside the docker network by its hostname. Connecting from host just fails with connection refused. Moved everything into a `--profile test` compose setup that brings up `test_db`, waits for it to be healthy, runs migrations then runs pytest all inside the same network. Command is `docker compose --profile test up --build --abort-on-container-exit backend-tests test_db`.

---

## Summary

Overall copilot was pretty useful for getting things off the ground quickly. Most of the boilerplate — routes, migrations, docker setup, test fixtures — came from it and worked with minor tweaks. Where it struggled was anything that required knowing the specifics of the project like custom error codes or how the docker networking was setup. Those needed re-prompting or manual fixes. IaC was the weakest area, CDK types had changed and the generated code had type errors I had to sort out myself.

Would use it again for a project like this, just with the expectation that you still need to review everything and catch the parts where it makes assumptions that don't match your actual setup.
