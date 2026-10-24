import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { runCommerceScale } from './scale';
import { testDatabaseUrl } from './test-database';
test('1000 durable jobs across four tenants: zero duplicates/leaks, all processed and median under 500ms',{skip:!testDatabaseUrl,timeout:180000},async()=>{
  const result=await runCommerceScale(testDatabaseUrl!);
  if(process.env.NORO_COMMERCE_SCALE_RESULT_PATH)await writeFile(process.env.NORO_COMMERCE_SCALE_RESULT_PATH,JSON.stringify(result,null,2)+'\n');
  assert.equal(result.pass,true,JSON.stringify(result));
});
