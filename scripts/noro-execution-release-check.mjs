/** Read-only packaging gate: preserve the deployed baseline except declared runtime changes. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';

const [release, baselineFile, scopeFile] = process.argv.slice(2);
assert.ok(release && baselineFile && scopeFile, 'Required: release directory, baseline hashes, release scope');
const baseline = JSON.parse(await readFile(baselineFile, 'utf8'));
const scope = JSON.parse(await readFile(scopeFile, 'utf8'));
assert.equal(scope.schemaChanged, false);
assert.equal(scope.databaseMigration, false);
const changed = new Map(scope.runtimeFiles.map(row => [row.file, row.after]));
const migrations = Object.keys(baseline).filter(file => file.startsWith('prisma/migrations/'));
assert.ok(migrations.some(file => file.endsWith('/migration.sql')), 'Baseline migration source must be captured');
for (const [file, digest] of Object.entries(baseline)) {
  assert.ok(!path.isAbsolute(file) && !file.split('/').includes('..'), 'Unsafe baseline path');
  assert.ok(!changed.has(file) || file.startsWith('src/'), 'Only declared runtime source changes allowed');
  const actual = createHash('sha256').update(await readFile(path.join(release, file))).digest('hex');
  assert.equal(actual, changed.get(file) ?? digest, `Missing or altered baseline file: ${file}`);
}
for (const [file, digest] of changed) {
  assert.ok(file.startsWith('src/') && !file.split('/').includes('..'), 'Unsafe runtime path');
  assert.equal(createHash('sha256').update(await readFile(path.join(release, file))).digest('hex'), digest);
}
const boot = await readFile(path.join(release, 'scripts/noro-start.sh'), 'utf8');
assert.match(boot, /apply-noro-data-sql\.js --check-only/);
console.log(JSON.stringify({ allFilesMatch: true, baselineFilesChecked: Object.keys(baseline).length, runtimeChanges: changed.size, unchangedMigrationFilesIncluded: migrations.length, startupCheckOnly: true }));
