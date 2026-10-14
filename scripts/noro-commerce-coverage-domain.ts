import { writeFile,mkdir } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { coverDomain } from '../src/lib/noro-data/commerce/coverage-harness';
import { normalizeStoreDomain } from '../src/lib/noro-data/commerce/identity';
async function main(){const domain=normalizeStoreDomain(process.argv[2]);const result=await coverDomain(domain,process.argv[3]);const{evidence,...summary}=result;await mkdir('docs/noro-shopify-evidence/coverage',{recursive:true});await writeFile(`docs/noro-shopify-evidence/coverage/${domain}.json.gz`,gzipSync(JSON.stringify({classification:'REAL',domain,evidence})));console.log(JSON.stringify(summary));}
main().catch(e=>{console.error(e.message);process.exitCode=1});
