import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shopifyCsv } from './lead-export';
import { discoveryProjection } from './lead-discovery';
test('CSV exports source facts and timestamps without account IDs or invented scores, and blocks spreadsheet formulas', () => {
  const result = discoveryProjection([{id:'private-tenant-store-id', name:'=HYPERLINK("evil")',domain:'store.example',canonicalDomain:null,platform:'shopify',sourceUrl:'https://store.example/',lastObservedAt:new Date('2026-10-01'),updatedAt:new Date()}],[],[],new URLSearchParams());
  const csv = shopifyCsv(result);
  assert.ok(csv.startsWith('\uFEFF'));assert.match(csv, /"'=HYPERLINK\(""evil""\)"/);
  assert.match(csv,/2026-10-01T00:00:00.000Z/);assert.match(csv,/https:\/\/store.example/);
  assert.doesNotMatch(csv,/private-tenant-store-id|score|email/i);
});
