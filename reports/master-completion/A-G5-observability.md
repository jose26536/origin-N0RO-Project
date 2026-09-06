# A-G5 minimal observability

No new dependencies. No metrics platform, tracing, dashboards, OpenTelemetry, or vendor.

## What was added

- `src/lib/obs/log.ts` — JSON lines to stdout as `[noro-obs] {...}`
- `src/middleware.ts` — `x-request-id`, method, pathname (no query string), durationMs; errors if middleware throws
- `src/lib/actions/brain.ts` — pipeline failures log `action=brain.pipeline` instead of an unstructured `console.error`

Not logged: passwords, tokens, authorization headers, cookies, API keys. Pathname only (proposal public tokens in query/path: `/p/[token]` path *does* include the token in the URL path). **Risk recorded, not fixed:** middleware logs `/p/<publicToken>` because the token is the pathname segment. Query strings are omitted.

## Proof

Targeted test `deliberateObservabilityProbe`:

```
PROBE /obs/deliberate-error action=obs.deliberate_error
  → throws Error("deliberate observability probe")
  → log line { requestId, action, method, path, durationMs, errorName, errorMessage }
```

Command: `npx tsx --test src/lib/obs/**/*.test.ts` — 2 pass / 0 fail.

This probe is **not** an HTTP route (avoids a customer-reachable error endpoint). Middleware will emit the same log shape for real requests.

## Tests

**Targeted:** 2 pass / 0 fail.

**Full suite:** recorded in the commit notes after `npm test`.
