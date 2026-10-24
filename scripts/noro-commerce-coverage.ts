import { readFile,writeFile,mkdir } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { gzipSync } from 'node:zlib';
import { parseDiscovery } from '../src/lib/noro-data/commerce/discovery';
import { coverDomain,summarizeCoverage,type DomainCoverage } from '../src/lib/noro-data/commerce/coverage-harness';
async function main(){
 const rows=parseDiscovery(await readFile('docs/noro-shopify-50-domains.csv','utf8'),'csv');if(new Set(rows.map(r=>r.domain)).size!==rows.length)throw new Error('Duplicate seed domains');
 const output='docs/noro-shopify-coverage-results.json';let done:Omit<DomainCoverage,'evidence'>[]=[];
 if(process.argv.includes('--resume'))try{done=JSON.parse(await readFile(output,'utf8')).results;}catch{/* New run. */}
 const pending=rows.filter(r=>!done.some(d=>d.domain===r.domain));let index=0;const runStartedAt=new Date().toISOString();await mkdir('docs/noro-shopify-evidence/coverage',{recursive:true});let write=Promise.resolve();
 await Promise.all(Array.from({length:3},async()=>{while(index<pending.length){const row=pending[index++];console.log('START',row.domain);const child=await promisify(execFile)(process.execPath,['--import','tsx','scripts/noro-commerce-coverage-domain.ts',row.domain,row.discovery_source],{timeout:300000,maxBuffer:16000000});const summary=JSON.parse(child.stdout) as Omit<DomainCoverage,'evidence'>;done.push(summary);
  write=write.then(()=>writeFile(output,JSON.stringify({runStartedAt,execution:'ISOLATED_DOMAIN_PROCESSES_3_HOSTS',runFinishedAt:new Date().toISOString(),attempted:rows.length,tested:done.length,summary:summarizeCoverage(done),results:done},null,2)));await write;console.log('DONE',row.domain,Object.entries(summary.methods).map(([k,v])=>`${k}:${v.status}`).join(' '));
 }}));console.log('COMPLETE',done.length);}
main().catch(e=>{console.error(e.message);process.exitCode=1});
