/** LOCAL TEST ONLY: fixture session, real existing isolated corpus. Never deploy. */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { PrismaClient } from '@prisma/client';
import { readShopifyDiscovery } from '../src/lib/noro-data/commerce/lead-discovery';
import { discoveryHttp } from '../src/lib/noro-data/commerce/lead-discovery-http';
async function main() {
 const u = new URL((await readFile('/private/tmp/noro-v3-backup/local-restore-url.private','utf8')).trim());
 if(u.hostname!=='127.0.0.1'||u.port!=='55449')throw Error('Exact isolated database required');
 const db=new PrismaClient({datasourceUrl:u.href});
 createServer(async(req,res)=>{ const url=new URL(req.url??'/', 'http://127.0.0.1:3040');
  const response=await discoveryHttp(new Request(url),{authenticate:async()=>url.searchParams.has('otherAccount')?'acct_unrelated_fixture':'acct_owned_publication_rehearsal_v3',entitled:async()=>!url.searchParams.has('denyEntitlement'),limited:async()=>false,query:(account,p)=>readShopifyDiscovery(db,account,p)});
  res.writeHead(response.status,{'content-type':'application/json','cache-control':'no-store'});res.end(await response.text());
 }).listen(3040,'127.0.0.1',()=>console.log('LOCAL_ONLY fixture-auth real-corpus proof server ready'));
}
main().catch(()=>{console.error('Local proof environment unavailable');process.exitCode=1;});
