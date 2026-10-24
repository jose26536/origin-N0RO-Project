import test from 'node:test';
import assert from 'node:assert/strict';
import { productSignals } from './signals';
import { detectChanges } from './changes';
import { projection } from './repository';
import type { Catalog, Product, Completeness } from './types';
const p=(price='10.00',currency='USD'):Product=>({id:'one',title:'Source product',handle:'one',description:'',category:'',vendor:'',url:'https://shop.example/products/one',price,currency,collections:[],evidenceId:'source'});
const catalog=(products=[p()],c:Completeness='COMPLETE'):Catalog=>({domain:'shop.example',name:'Source store',url:'https://shop.example',provider:'fixture',observedAt:'2026-10-04T00:00:00Z',complete:true,completeness:c,products,evidence:[],pageHash:'same'});
test('NEW_PRODUCT, PRICE_CHANGE and PRICE_DROP are deterministic and exact-decimal safe',()=>{
  assert.deepEqual(productSignals(undefined,p()),['FIRST_OBSERVED_PRODUCT']);
  assert.deepEqual(productSignals(p(),p('12')),['PRICE_CHANGE']);
  assert.deepEqual(productSignals(p(),p('9.99')),['PRICE_CHANGE','PRICE_DROP']);
  assert.deepEqual(productSignals(p(),p('10.0')),[]);
  assert.deepEqual(productSignals(p(),p('1','EUR')),[]);
});
test('PARTIAL/BLOCKED/UNKNOWN observations never generate removal or discard prior facts',()=>{
  for(const c of ['PARTIAL','BLOCKED','UNKNOWN'] as const){
    assert.equal(detectChanges(catalog(),catalog([],c)).length,0);
    assert.equal(projection(catalog(),catalog([],c)).products.length,1);
    assert.equal(detectChanges(catalog([p()],c),catalog([])).length,0);
  }
  assert.equal(detectChanges(catalog(),catalog([]))[0].kind,'removed_product');
});
