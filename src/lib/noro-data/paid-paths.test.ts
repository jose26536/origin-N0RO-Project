import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

test("premium_enrich is closed and paid Apollo UI controls are gone", () => {
  const route = readFileSync(new URL("../../app/api/noro-data/console/route.ts", import.meta.url), "utf8");
  assert.match(route, /contacts_not_included/);
  assert.doesNotMatch(route, /createApolloProvider|runPremiumEnrichment/);
  const icp = readFileSync(new URL("../../components/noro-data/IcpBuilder.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(icp, /confirmPaid|Enrich this person/);
  assert.match(icp, /Show stored people/);
  const workspace = readFileSync(new URL("../../components/noro-data/ProductWorkspace.tsx", import.meta.url), "utf8");
  assert.match(workspace, /Contacts are not included/);
  assert.doesNotMatch(workspace, /function PeoplePanel/);
});
