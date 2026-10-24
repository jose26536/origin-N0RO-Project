import { test } from 'node:test';
import assert from 'node:assert/strict';
import { selectPublicationBatch } from './launch-commerce-publication-selection';
const source=JSON.stringify({complete:true,scope:'EVIDENCE_CHAIN_ONLY',sourceStoreCount:1000,records:Array.from({length:1000},(_,i)=>({sourceStoreId:String(i),domain:`store${i}.example`,file:`${i}.gz`,sha256:`original${i}`,compressedBytes:100,logicalBytes:500,counts:{signal:i===0?2:0}}))});
test('TEST_ONLY smaller selection keeps original bundles and full signal evidence scope',()=>{const p=selectPublicationBatch(source,10);assert.equal(p.records.length,10);assert.equal(p.expectedSignals,2);assert.equal(p.records[0].sha256,'original0');assert.equal(p.parentManifestSha256.length,64);assert.match(p.capacityStatus,/UNVERIFIED/);});
test('TEST_ONLY explicit required store included without replacing evidence or inventing a score',()=>{const p=selectPublicationBatch(source,1,['999']);assert.equal(p.records[0].sourceStoreId,'999');assert.equal(p.expectedSignals,0);});
test('TEST_ONLY missing/duplicate stores and unsupported size rejected',()=>{assert.throws(()=>selectPublicationBatch(source,1,['unknown']));assert.throws(()=>selectPublicationBatch(source,0));assert.throws(()=>selectPublicationBatch(source,1,['1','1']));});
