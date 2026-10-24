import assert from "node:assert/strict";
import { it } from "node:test";
import { buildSourceRegistry, metaStatus } from "./source-registry";
import { socialRegistry } from "./social";
import { licenseForProvider } from "./licensing";
import { historicalTrackingAllowed } from "./intelligence";
import { getRuntime, resetRuntime } from "./runtime";
const rows=(env:NodeJS.ProcessEnv={})=>buildSourceRegistry(env).filter(r=>r.source.startsWith("meta_"));
it("Meta placeholders expose no registered product adapters",()=>{resetRuntime();for(const id of ["meta","facebook","instagram","meta_facebook","meta_instagram"]){assert.equal(getRuntime().router.get(id),undefined);}});
it("absent credentials cannot establish Meta LIVE",()=>{assert.equal(rows().length,3);assert.ok(rows().every(r=>r.status!=="LIVE"));});
it("app identity does not establish Facebook user or Page permission",()=>{const facebook=rows({META_APP_ID:"fixture-app-id",META_APP_SECRET:"fixture-only"}).find(r=>r.source==="meta_facebook")!;assert.equal(facebook.availability,"LEGAL_REVIEW");assert.notEqual(facebook.status,"LIVE");});
it("app credentials do not enable Instagram or Threads",()=>{const r=rows({META_APP_ID:"fixture-app-id",META_APP_SECRET:"fixture-only"});assert.ok(r.filter(v=>v.source!=="meta_facebook").every(v=>v.availability==="CREDENTIAL_BLOCKED"));});
it("Instagram remains blocked in the shared P0.7 registry",()=>{const r=socialRegistry({META_APP_ID:"fixture-app-id"}).find(r=>r.network==="instagram")!;assert.equal(r.STATUS,"BLOCKED");assert.equal(r.live,false);assert.equal(r.PROVIDER_REQUIRED,"YES");});
it("Meta policy prevents social retention and derivative observations",()=>{for(const source of ["meta_facebook","meta_instagram","meta_threads"]){const l=licenseForProvider(source);assert.equal(l.storagePolicy,"do_not_store");assert.equal(historicalTrackingAllowed(source),false);}});
it("Meta status exposes permission dependencies without inferred scopes",()=>{const r=metaStatus();assert.notEqual(r.facebook,"LIVE");assert.notEqual(r.instagram,"LIVE");assert.notEqual(r.threads,"LIVE");});

it("Meta presence reporting reflects the supplied environment without certifying live access",()=>{assert.equal(metaStatus({}).facebook,"CREDENTIAL_BLOCKED");const r=metaStatus({META_APP_ID:"fixture-app-id",META_APP_SECRET:"fixture-only"});assert.equal(r.facebook,"PERMISSION_REQUIRED");assert.notEqual(r.instagram,"LIVE");assert.doesNotMatch(r.detail,/No Meta app id.*Fly/);});
