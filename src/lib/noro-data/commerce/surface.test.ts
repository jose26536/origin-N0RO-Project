import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PLATFORM_NAV, PRODUCT_NAV } from '../product-nav';
import { commerceHttp, type CommerceDependencies } from './http';
test('Commerce is additive: existing product navigation and compatibility routes remain',async()=>{
  for(const key of ['verify','intelligence','leads','commerce'])assert.ok(PRODUCT_NAV.some(p=>p.key===key));
  for(const key of ['api','docs','usage','billing','account'])assert.ok(PLATFORM_NAV.some(p=>p.key===key));
  assert.ok(!PRODUCT_NAV.some(p=>(p.key as string)==='marketplace'));
  for(const path of ['commerce/page.tsx','commerce/stores/page.tsx','commerce/products/page.tsx','commerce/signals/page.tsx','data/stores/page.tsx','data/products/page.tsx','verify/page.tsx','data/leads/page.tsx','intelligence/page.tsx','api/page.tsx'])assert.ok((await readFile(`src/app/${path}`,'utf8')).length>0);
});
test('history and signals reads inherit account isolation and no-store authentication',async()=>{
  const calls:string[]=[];const deps:CommerceDependencies={authenticate:async()=> 'verified-account',rateLimit:async()=>false,provider:{crawl:async()=>{throw new Error('Must not collect');}},repository:{ingest:async()=>{throw new Error('Must not write');},query:async(account)=>{calls.push(account);return[];}}};
  for(const path of [['observations','product'],['signals']]){const response=await commerceHttp(new Request('https://n0ro.com/api?accountId=foreign'),path,deps);assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'private, no-store');}
  assert.deepEqual(calls,['verified-account','verified-account']);
});
test('Commerce worker and pipelines have no sending, activation, billing or paid-provider execution path',async()=>{
  for(const file of ['scripts/noro-commerce-worker.ts','src/lib/noro-data/commerce/scheduler.ts','src/lib/noro-data/commerce/discovery.ts','src/lib/noro-data/commerce/observations.ts']){
    const source=await readFile(file,'utf8');assert.ok(!/from ['"][^'"]*(outreach|smartlead|resend|stripe|dataforseo|tiktok)[^'"]*['"]/.test(source));
  }
  const worker=await readFile('scripts/noro-commerce-worker.ts','utf8');assert.ok(worker.includes("NORO_COMMERCE_WORKER_ENABLED !== 'true'"));
});
