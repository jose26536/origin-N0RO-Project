#!/usr/bin/env node
/**
 * Encode a Supabase DB password for use inside DATABASE_URL.
 * Usage: node scripts/encode-db-password.mjs 'your-raw-password'
 */
const password = process.argv[2];
if (!password) {
  console.error("Usage: node scripts/encode-db-password.mjs '<password>'");
  process.exit(1);
}
console.log(encodeURIComponent(password));
