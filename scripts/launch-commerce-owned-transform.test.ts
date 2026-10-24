import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {ownedTables,validateBundle,transformBundle,type Bundle} from './launch-commerce-owned-transform';
import {digest,EVENT_VERSION} from '../src/lib/noro-data/commerce/intelligence/events';
import {fingerprintFor} from '../src/lib/noro-data/commerce/intelligence/signals';
// Explicit synthetic fixtures; these are never included in real cohort metrics.
function fixture():Bundle {
 const b=Object.fromEntries(ownedTables.map(t=>[t,[]])) as Bundle;
 const scope={accountId:'fixture-source',storeId:'store-original'},date='2026-10-01T00:00:00.000Z',body='TEST ONLY immutable source';
 b.store=[{id:scope.storeId,accountId:scope.accountId,domain:'fixture.invalid',monitoringStatus:'ACTIVE',current:{evidenceIds:['proof']}}];
 b.snapshot=[{...scope,id:'snapshot',observedAt:date,catalog:{sourceId:'provider-product-id'}}];
 b.evidence=[{...scope,id:'proof',snapshotId:'snapshot',sourceUrl:'https://fixture.invalid/products.json',fetchedAt:date,body,contentHash:createHash('sha256').update(body).digest('hex')}];
 b.product=[{...scope,id:'product',sourceId:'provider-product-id',current:{evidenceIds:['proof']}}];
 b.observation=[{...scope,id:'obs-before',snapshotId:'snapshot',entityId:'product',evidenceIds:['proof'],observedAt:date},{...scope,id:'obs-after',snapshotId:'snapshot',entityId:'product',evidenceIds:['proof'],observedAt:date}];
 const event={...scope,id:'event',entityId:'product',eventType:'PRICE_CHANGED',ruleVersion:EVENT_VERSION,beforeObservationId:'obs-before',afterObservationId:'obs-after',previousValue:{price:'1',currency:'USD'},newValue:{price:'2',currency:'USD'},evidenceIds:['proof']};
 event.id=digest([scope.accountId,scope.storeId,event.eventType,EVENT_VERSION,event.beforeObservationId,event.afterObservationId,event.previousValue,event.newValue]);b.change=[event];
 const signal:any={...scope,signalId:'',signalType:'PRICING_ACTIVITY',ruleVersion:'commerce-signals-v1',policyVersion:'policy',windowStart:date,windowEnd:date,eventIds:[event.id],observationIds:['obs-before','obs-after'],evidenceIds:['proof'],featureValues:{changes:1},validUntil:null,domainId:'public-domain',companyId:'public-company',confidence:'HIGH',severity:'LOW',explanationFacts:['fixture only']};
 signal.signalFingerprint=fingerprintFor(signal);signal.signalId=digest(['signal',signal.signalFingerprint]);b.signal=[signal];return b;
}
test('source tenant mismatch rejected',()=>{const b=fixture();b.evidence[0].accountId='other';assert.throws(()=>validateBundle(b),/Tenant/);});
test('orphan evidence rejected',()=>{const b=fixture();b.observation[0].evidenceIds=['missing'];assert.throws(()=>validateBundle(b),/Orphan/);});
test('modified raw evidence rejected',()=>{const b=fixture();b.evidence[0].body='changed';assert.throws(()=>validateBundle(b),/hash/);});
test('explicit destination required',()=>assert.throws(()=>transformBundle(fixture(),'operator@example.com'),/account/));
test('remapping retains source bytes hashes timestamps provider IDs and confidence',()=>{const b=fixture(),r=transformBundle(b,'acct_fixture_destination').bundle;assert.equal(r.evidence[0].body,b.evidence[0].body);assert.equal(r.evidence[0].contentHash,b.evidence[0].contentHash);assert.equal(r.evidence[0].fetchedAt,b.evidence[0].fetchedAt);assert.equal(r.product[0].sourceId,b.product[0].sourceId);assert.equal(r.signal[0].confidence,b.signal[0].confidence);assert.equal(r.signal[0].severity,b.signal[0].severity);assert.equal(r.signal[0].companyId,'public-company');assert.equal(r.observation[0].entityId,r.product[0].id);});
test('deterministic replay produces identical package and valid fingerprint',()=>{const a=transformBundle(fixture(),'acct_fixture_destination'),b=transformBundle(fixture(),'acct_fixture_destination');assert.deepEqual(a,b);assert.equal(fingerprintFor(a.bundle.signal[0] as any),a.bundle.signal[0].signalFingerprint);assert.notEqual(a.bundle.signal[0].signalFingerprint,fixture().signal[0].signalFingerprint);});
test('different destinations cannot share owned IDs',()=>{const a=transformBundle(fixture(),'acct_fixture_a'),b=transformBundle(fixture(),'acct_fixture_b');assert.notEqual(a.bundle.store[0].id,b.bundle.store[0].id);assert.notEqual(a.bundle.signal[0].signalId,b.bundle.signal[0].signalId);});
test('source unchanged and imported stores never start background jobs',()=>{const b=fixture(),before=JSON.stringify(b);const r=transformBundle(b,'acct_fixture_destination');assert.equal(JSON.stringify(b),before);assert.equal(r.bundle.store[0].monitoringStatus,'PAUSED');assert.equal(r.bundle.store[0].crawlStatus,'IDLE');});
test('broken factual signal identity rejected',()=>{const b=fixture();b.signal[0].confidence='LOW';b.signal[0].signalFingerprint='invalid';assert.throws(()=>transformBundle(b,'acct_fixture_destination'),/signal identity/);});
test('supersession lineage must remain in package',()=>{const b=fixture();b.signal[0].supersedesId='absent';assert.throws(()=>validateBundle(b),/predecessor/);});
