import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeStoreDomain, commerceId } from './identity';
import { linkStoreDomain } from './entity-linkage';
test('store domain identities deduplicate scheme/www/case/path/query/trailing slash variations', () => {
  const domains = ['SHOP.EXAMPLE','www.shop.example','http://shop.example/','https://WWW.Shop.Example/a?b=1'];
  assert.equal(new Set(domains.map(normalizeStoreDomain)).size,1);
  assert.equal(new Set(domains.map(d => commerceId('account',normalizeStoreDomain(d)))).size,1);
  assert.notEqual(commerceId('one','shop.example'),commerceId('two','shop.example'));
});
test('Store links only to Domain; Domain company resolution reuses existing deterministic resolver', async () => {
  const relations: any[] = []; const entities: any[] = [];
  const tx = { $executeRaw: async () => {}, noroDataEntity: { upsert: async (args: unknown) => { entities.push(args); }, findMany: async () => [{ id:'real-company',type:'company',storagePolicy:'reusable_attributed',displayName:'Company',attributes:JSON.stringify({domain:'www.shop.example'}) }] }, noroDataRelationship:{upsert:async(args: unknown)=>{relations.push(args);}} };
  const domainId = await linkStoreDomain(tx as never,'one','shop.example','https://shop.example');
  assert.equal(entities[0].create.type,'domain'); assert.equal(relations[0].create.fromId,domainId); assert.equal(relations[0].create.toId,'real-company'); assert.equal(relations[0].create.reason,'same_verified_domain');
});
test('ambiguous and foreign private companies remain unresolved; no fabricated Company is created', async () => {
  for (const companies of [[{id:'foreign',displayName:'Company',attributes:JSON.stringify({domain:'shop.example',accountId:'two'})}], ['a','b'].map(id=>({id,type:'company',storagePolicy:'reusable_attributed',displayName:id,attributes:JSON.stringify({domain:'shop.example'})}))]) {
    let links = 0; const tx = {$executeRaw: async () => {}, noroDataEntity:{upsert:async()=>{},findMany:async()=>companies},noroDataRelationship:{upsert:async()=>{links++;}}};
    await linkStoreDomain(tx as never,'one','shop.example','https://shop.example'); assert.equal(links,0);
  }
});
test('an existing permitted Domain entity is reused without replacing its attributes',async()=>{
  let creates=0;
  const tx={$executeRaw: async () => {},noroDataEntity:{findMany:async(args:{where:{type:string}})=>args.where.type==='domain'?[{id:'existing-domain',type:'domain',canonicalKey:'domain:shop.example',storagePolicy:'reusable_attributed',attributes:JSON.stringify({domain:'shop.example'})}]:[],upsert:async()=>{creates++;}},noroDataRelationship:{upsert:async()=>{}}};
  assert.equal(await linkStoreDomain(tx as never,'one','www.shop.example','https://shop.example'),'existing-domain');assert.equal(creates,0);
});
test('unowned private company records are not reused for Commerce resolution',async()=>{
  let links=0;const tx={$executeRaw: async () => {},noroDataEntity:{findMany:async(args:{where:{type:string}})=>args.where.type==='company'?[{id:'private-company',type:'company',storagePolicy:'ttl_cache_noro_owned',displayName:'Private',attributes:JSON.stringify({domain:'shop.example'})}]:[],upsert:async()=>{}},noroDataRelationship:{upsert:async()=>{links++;}}};
  await linkStoreDomain(tx as never,'one','shop.example','https://shop.example');assert.equal(links,0);
});
