#!/usr/bin/env bash
# Restore a pg_dump -Fc registry dump into an empty target database.
# Does NOT touch the app/product DATABASE_URL.
#
# Usage:
#   TARGET_URL='postgresql://…@127.0.0.1:5432/noro_registry_prod' \
#   DUMP=/tmp/registry-rebuild/dumps/noro_registry_test_ny_sec_20261021.dump \
#   ./tools/noro-registry/migrate/restore-dump.sh
set -euo pipefail

DUMP="${DUMP:?Set DUMP=path/to/*.dump}"
TARGET_URL="${TARGET_URL:?Set TARGET_URL=postgresql://… (registry DB only)}"

if [[ "$TARGET_URL" == *"supabase"* ]] || [[ "${ALLOW_PRODUCT_DB:-}" != "1" ]]; then
  case "$TARGET_URL" in
    *noro_registry*|*127.0.0.1*|*localhost*|*.internal*|*.flycast*) ;;
    *)
      echo "Refusing restore to non-registry-looking URL. Set ALLOW_PRODUCT_DB=1 only after review." >&2
      exit 2
      ;;
  esac
fi

echo "Restoring $DUMP → (redacted target)"
pg_restore --clean --if-exists --no-owner --no-acl -d "$TARGET_URL" "$DUMP"
echo "Restore finished. Run: REGISTRY_DATABASE_URL=\$TARGET_URL node tools/noro-registry/migrate/reconcile.mjs"
