import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { ShopifyImportDetection } from '../src/lib/noro-data/commerce/discovery';
import { normalizeStoreDomain } from '../src/lib/noro-data/commerce/identity';
async function main(){
 const input=JSON.parse(await readFile(process.argv[2],'utf8')) as Record<string,string[]>;
 const rows=[...new Map(Object.entries(input).flatMap(([source,domains])=>domains.map(d=>[normalizeStoreDomain(d),{domain:normalizeStoreDomain(d),source} ] as const))).values()];
 const results:unknown[]=[]; const accepted:string[]=[]; let index=0;
 await mkdir('docs/noro-shopify-evidence/seed',{recursive:true});
 await Promise.all(Array.from({length:3},async()=>{while(index<rows.length){const row=rows[index++]; const now=new Date().toISOString();try{const detection=await new ShopifyImportDetection().detect(row.domain);await writeFile(`docs/noro-shopify-evidence/seed/${row.domain}.json.gz`,gzipSync(JSON.stringify(detection)));accepted.push(`${row.domain},${row.source},${now}`);results.push({...row,status:'VERIFIED',method:detection.method,evidenceCount:detection.evidence.length});console.log(row.domain,'VERIFIED');}catch(e){results.push({...row,status:'EXCLUDED',reason:e instanceof Error?e.message:'Unknown failure'});console.log(row.domain,'EXCLUDED');}}}));
 await writeFile('docs/noro-shopify-50-domains.csv','domain,discovery_source,discovered_at\n'+accepted.sort().join('\n')+'\n');
 await writeFile('docs/noro-shopify-seed-verification.json',JSON.stringify({classification:'REAL',capturedAt:new Date().toISOString(),verified:accepted.length,attempted:rows.length,results},null,2));
 console.log(JSON.stringify({verified:accepted.length,attempted:rows.length}));
}main().catch(e=>{console.error(e.message);process.exitCode=1});
