// Operator-directed public research only; no production route/provider changes.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {PublicReader} from '../src/lib/noro-data/commerce/public-fetch';
import {pinnedPublicFetch} from '../src/lib/noro-data/leads/phase3/pinned-fetch';
import {htmlToText} from '../src/lib/noro-data/html';
const root='/private/tmp/noro-phase3-1';
const extra:Record<string,string[]>={
 'aloyoga.com':['https://www.aloyoga.com/pages/founders','https://www.aloyoga.com/pages/help-center','https://www.aloyoga.com/pages/frequently-asked-questions'],
 'awaytravel.com':['https://www.awaytravel.com/blogs/the-away-pages/travel-products-designed-for-real-travelers'],
 'dekbed-discounter.nl':['https://www.dekbed-discounter.nl/pages/over-ons','https://www.dekbed-discounter.nl/pages/general-terms-conditions'],
 'cahoot.in':['https://cahoot.in/pages/contact-us-1','https://cahoot.in/policies/contact-information'],
 'extremerestraints.com':['https://extremerestraints.com/pages/about-us'],
 'goodr.com':['https://goodr.com/pages/our-pricing-is-changing-in-2026-and-heres-why','https://goodr.com/pages/life-goodr'],
 'plushiedreadfuls.com':['https://plushiedreadfuls.com/pages/japan-disclosure','https://plushiedreadfuls.com/pages/media-coverage'],
 'gamersupps.gg':['https://gamersupps.gg/pages/partnerships'],
 'moonmagic.com':['https://moonmagic.com/pages/about-us','https://moonmagic.com/pages/contact-us'],
 'jokerandwitch.com':['https://jokerandwitch.com/collections/about-us'],
 'lucyandyak.com':['https://lucyandyak.com/pages/tfbc','https://lucyandyak.com/pages/positive-change-hub'],
 'mottandbow.com':['https://www.mottandbow.com/pages/about-us','https://www.mottandbow.com/pages/brand'],
 'loveshackfancy.com':['https://www.loveshackfancy.com/pages/about'],
};
async function main(){await mkdir(root,{recursive:true});const leads=JSON.parse(await readFile('docs/noro-leads-phase3-qualified-leads.json','utf8')).records;if(leads.length!==13||new Set(leads.map((x:any)=>x.companyId)).size!==13)throw Error('13-company cohort required');const supplemental=process.argv[2]?JSON.parse(await readFile(process.argv[2],'utf8')):null;const records:any[]=[];
await Promise.all(Array.from({length:3},async(_,worker)=>{for(let i=worker;i<leads.length;i+=3){const lead=leads[i];const reader=new PublicReader(pinnedPublicFetch,undefined,undefined,1200,4_000_000,24_000_000);const urls=supplemental?(supplemental[lead.domain]??[]):[...new Set([...(extra[lead.domain]??[]),`https://${lead.domain}/`,`https://${lead.domain}/pages/about-us`,`https://${lead.domain}/pages/contact-us`])];const attempts:any[]=[];
for(const url of urls){try{const e=await reader.read(url);const text=htmlToText(e.body);const mailto=[...e.body.matchAll(/href=["']mailto:([^"'?<>\s]+)[^"']*["']/gi)].map(m=>decodeURIComponent(m[1]));const emails=[...new Set([...mailto,...text.matchAll(/[A-Z0-9._%+\-]+@[A-Z0-9.\-]+\.[A-Z]{2,}/gi)].map((x:any)=>typeof x==='string'?x:x[0]))];const path=`${root}/${e.id}.json`;await writeFile(path,JSON.stringify({evidence:e,text,cacheExpiresAt:new Date(Date.now()+300000).toISOString()}));attempts.push({url,finalUrl:e.url,status:e.status,observedAt:e.fetchedAt,evidenceId:e.id,evidenceHash:e.sha256,completeness:e.responseCompleteness,cachePath:path,emails,rights:'OPERATOR_RESEARCH_ONLY; commercial reuse NOT CLEARED; source TTL 300s',result:'OBSERVED'});}catch(e){attempts.push({url,result:'FAILED_OR_BLOCKED',reason:(e as Error).message,observedAt:new Date().toISOString(),evidence:reader.allEvidence().map(e=>({url:e.url,status:e.status,evidenceId:e.id,evidenceHash:e.sha256,observedAt:e.fetchedAt}))});}console.log(JSON.stringify({domain:lead.domain,url,result:attempts.at(-1).result}));}
records.push({companyId:lead.companyId,accountId:lead.accountId,domain:lead.domain,signalIds:lead.signalIds,whyNow:lead.whyNow,attempts,accessEvidence:reader.allEvidence().filter(e=>new URL(e.url).pathname==='/robots.txt').map(e=>({url:e.url,status:e.status,observedAt:e.fetchedAt,evidenceId:e.id,evidenceHash:e.sha256}))});await writeFile(`${root}/checkpoint.json`,JSON.stringify(records,null,2));}}));records.sort((a,b)=>leads.findIndex((l:any)=>l.companyId===a.companyId)-leads.findIndex((l:any)=>l.companyId===b.companyId));if(supplemental){const previous=JSON.parse(await readFile('docs/noro-leads-phase3-1-research.json','utf8'));for(const r of records){const old=previous.records.find((p:any)=>p.companyId===r.companyId);r.attempts=[...old.attempts,...r.attempts];r.accessEvidence=[...(old.accessEvidence??[]),...r.accessEvidence];}}await writeFile('docs/noro-leads-phase3-1-research.json',JSON.stringify({classification:'REAL_OPERATOR_DIRECTED_RESEARCH_NOT_LICENSED_LEAD_CORPUS',executedAt:new Date().toISOString(),records},null,2));}
main().catch(e=>{console.error(e);process.exitCode=1;});
