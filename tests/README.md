# Automated Tests

The test suite verifies the application's core server behaviour against a local
throwaway PostgreSQL 17 database with synthetic test data.

## Running locally

```sh
pnpm test
```

`pnpm test` runs:

1. Unit tests (`pnpm test:unit`) for validation rules, stream state transitions,
   address bucketing, return paths, and the throwaway database guard.
2. A production Next.js build (`next build`) wired to the throwaway database.
3. Parallel integration suites (`pnpm test:integration`), each with its own
   isolated database (`toydrop_test_<suite>`), local Neon HTTP SQL proxy, and
   `next start` server:
   - `picks`: draw fairness, one open pick, double clicks, retries across tabs,
     reveals, undo, drain, lock races, rollback, and missing-table handling.
   - `archive`: episode archiving, live-stream and open-pick guards, 30-second
     post-reveal wait, empty/no-pick confirmation, rollback, and pick/archive races.
   - `go-live`: archive-number check before going live, one live stream at a time,
     planned vs. real start times, stale admin form saves, and concurrent presses.
   - `submit`: input cleaning, validation, duplicate repo/name detection,
     concurrent bursts, per-IP and flood limits, rollback, and queue records.
   - `access-and-voting`: admin page and Server Action access control, security
     response headers, auth origin checks, and hidden voting routes/APIs.

## Database safety

The harness refuses to run unless `TEST_DATABASE_URL` points to `127.0.0.1` or
`localhost` and a database name starting with `toydrop_test`. When
`TEST_DATABASE_URL` is unset locally, `pnpm test` starts and removes a
temporary `postgres:17-alpine` Docker container automatically.
