#!/bin/sh
# Fail-open: additive NoroData DDL must never prevent Next from binding :8080.
cd /app

if [ -f /app/scripts/apply-noro-data-sql.js ]; then
  echo "[noro-start] applying additive NoroData SQL (IF NOT EXISTS)"
  if node /app/scripts/apply-noro-data-sql.js; then
    echo "[noro-start] NoroData SQL ok"
  else
    echo "[noro-start] NoroData SQL skipped (non-fatal); continuing to next start"
  fi
fi

exec npx next start -H 0.0.0.0 -p 8080
