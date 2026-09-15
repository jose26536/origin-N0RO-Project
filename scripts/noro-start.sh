#!/bin/sh
set -e
cd /app
MIGRATE_URL="${NORO_MIGRATE_DATABASE_URL:-$DATABASE_URL}"
if [ -n "$MIGRATE_URL" ]; then
  DATABASE_URL="$MIGRATE_URL" npx prisma db execute --file prisma/migrations/20260915220000_noro_data_persistence/migration.sql
fi
exec npx next start -H 0.0.0.0 -p 8080
