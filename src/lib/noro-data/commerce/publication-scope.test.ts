import test from 'node:test';
import assert from 'node:assert/strict';
import {assertWritableCommerceHistory,assertReplayableCommerceHistory} from './publication-scope';
import type {PrismaClient} from '@prisma/client';
test('reference-only publication cannot become a new crawl or replay baseline',()=>{assert.throws(()=>assertWritableCommerceHistory({publicationScope:'EVIDENCE_CHAIN_ONLY',publicationState:'VERIFIED'}),/read-only/);});
test('incomplete publication blocked; legacy/full history unchanged',()=>{for(const publicationState of ['IMPORTING','FAILED','UNKNOWN'])assert.throws(()=>assertWritableCommerceHistory({publicationState}),/not finalized/);assert.doesNotThrow(()=>assertWritableCommerceHistory({}));assert.doesNotThrow(()=>assertWritableCommerceHistory({publicationState:'VERIFIED'}));});
test('replay guard reads only scalar scope metadata, with tenant-bound parameters',async()=>{const db={$queryRaw:async(q:{sql:string;values:unknown[]})=>{assert.ok(q.values.includes('acct_fixture'));assert.ok(q.values.includes('store'));assert.match(q.sql,/->>'publicationScope'/);return [{publicationScope:'EVIDENCE_CHAIN_ONLY',publicationState:'VERIFIED'}];}} as unknown as PrismaClient;await assert.rejects(assertReplayableCommerceHistory(db,'acct_fixture','store'),/read-only/);});
test('missing/wrong tenant store cannot pass replay guard',async()=>{const db={$queryRaw:async()=>[]} as unknown as PrismaClient;await assert.rejects(assertReplayableCommerceHistory(db,'other','store'),/ownership/);});
