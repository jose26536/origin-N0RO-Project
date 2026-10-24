#!/bin/sh
# Fail closed: never serve an image whose required account/billing schema is missing.
set -eu
cd /app
node --import tsx /app/scripts/apply-noro-data-sql.js --check-only

exec npx next start -H 0.0.0.0 -p 8080
