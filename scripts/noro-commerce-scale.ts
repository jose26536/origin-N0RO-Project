import { runCommerceScale } from '../src/lib/noro-data/commerce/scale';
const url=process.env.NORO_COMMERCE_TEST_DATABASE_URL;
if(!url)throw new Error('Explicit isolated test database required');
runCommerceScale(url).then(result=>{console.log(JSON.stringify(result,null,2));if(!result.pass)process.exitCode=1;}).catch(()=>{console.error('Local scale test failed');process.exitCode=1;});
