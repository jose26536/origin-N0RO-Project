/** Focused operator proof: no live billing, enrichment, messaging, or secret output. */
import assert from "node:assert/strict";
import fs from "node:fs";
import crypto from "node:crypto";
import { prisma } from "../src/lib/db";
const origin = "https://n0ro.com";
const statePath = `${process.env.NORO_DATA_ROOT || "/tmp"}/noro-launch-smoke.json`;
async function main() {
 if (process.argv[2] === "metrics") {
  const staff = new Set((process.env.NORO_INTERNAL_ADMINS || "").split(/[,\s]+/).map(x=>x.toLowerCase()));
  const accounts = await prisma.noroDataAccount.findMany({where:{external:true},select:{id:true,email:true}});
  const ids=accounts.filter(a=>!staff.has(a.email.toLowerCase())&&!/example\.(com|org)|test|proof|smoke|audit|localhost/i.test(a.email)).map(a=>a.id);
  const usage=await prisma.noroDataUsage.findMany({where:{accountId:{in:ids},createdAt:{gte:new Date("2026-09-28T21:50:00Z")},status:"ok"},select:{accountId:true,endpoint:true,createdAt:true,errorCode:true}});
  const runs=usage.filter(u=>["ASK_RUNS","LEADS_RUNS","companies.search","VERIFY_RUNS"].includes(u.endpoint)&&u.errorCode!=="empty_result");
  const days=new Map<string,Set<string>>();for(const u of runs){const set=days.get(u.accountId)||new Set();set.add(u.createdAt.toISOString().slice(0,10));days.set(u.accountId,set);}
  const counters=await prisma.noroDataRateWindow.findMany({where:{bucket:{startsWith:"funnel:"}},select:{bucket:true,count:true}});
  const contracts=await prisma.noroDataBillingContract.findMany({where:{mode:"live",accountId:{in:ids}},select:{accountId:true,details:true}});
  const settled=contracts.map(c=>({accountId:c.accountId,...JSON.parse(c.details)})).filter(c=>c.settled?.length);
  console.log(JSON.stringify({window:"Launch observations since 2026-09-28T21:50Z; historical traffic unknown. Staff/test email filtering is conservative, not identity verification.",REACH:null,VISITORS:counters.filter(c=>c.bucket.startsWith("funnel:VISITORS:")).length,VERIFY_RUNS:counters.filter(c=>c.bucket==="funnel:VERIFY_RUNS").reduce((n,c)=>n+c.count,0),API_SIGNUPS:usage.filter(u=>u.endpoint==="API_SIGNUPS").length,ASK_RUNS:usage.filter(u=>u.endpoint==="ASK_RUNS").length,LEADS_RUNS:usage.filter(u=>u.endpoint==="LEADS_RUNS").length,ACTIVATED_USERS:days.size,RETURNING_USERS:[...days.values()].filter(d=>d.size>1).length,CHECKOUT_STARTS:counters.filter(c=>c.bucket==="funnel:CHECKOUT_STARTS").reduce((n,c)=>n+c.count,0),PAID_USERS:new Set(settled.map(c=>c.accountId)).size,MRR:settled.filter(c=>c.product!=="credits"&&!c.terminal&&!c.suspended&&c.periodEnd*1000>Date.now()).reduce((n,c)=>n+c.amountCents/100,0)}));return;
 }
 assert.match(process.env.STRIPE_SECRET_KEY||"",/^(sk|rk)_test_/);
 assert.ok(!/^(true|1|yes)$/i.test(process.env.NORO_STRIPE_LIVE_CHECKOUT_ENABLED||""));
 for(const path of ["/","/verify","/data/api","/data/docs","/data/intelligence","/data/leads","/companies/nvidia","/sitemap.xml"]){const r=await fetch(origin+path,{headers:{"x-noro-proof":"1"}});assert.equal(r.status,200,path);const html=await r.text();if(path==="/")assert.ok(html.includes("evidence attached"));console.log(`PAGE ${path}=PASS`);}
 let state:{cookie:string;accountId:string;key:string};
 if(fs.existsSync(statePath))state=JSON.parse(fs.readFileSync(statePath,"utf8"));
 else {const r=await fetch(origin+"/api/noro-data/console",{method:"POST",headers:{"content-type":"application/json","x-noro-proof":"1"},body:JSON.stringify({action:"signup",product:"api",email:`launch-proof-${crypto.randomUUID()}@example.com`,password:crypto.randomBytes(24).toString("hex")})});const body=await r.json();assert.equal(r.status,200);state={cookie:r.headers.get("set-cookie")!.split(";")[0],accountId:body.account.id,key:body.keys.find((k:{plaintextOnce?:string})=>k.plaintextOnce)?.plaintextOnce};assert.ok(state.key);fs.writeFileSync(statePath,JSON.stringify(state),{mode:0o600});await prisma.noroDataAccount.update({where:{id:state.accountId},data:{external:false}});}
 const api=await fetch(origin+"/api/v1/noro-data/companies/search",{method:"POST",headers:{authorization:`Bearer ${state.key}`,"content-type":"application/json","x-noro-proof":"1"},body:JSON.stringify({q:"Microsoft",limit:5,storeOnly:true})});const data=await api.json();assert.equal(api.status,200);assert.ok(data.ok);assert.ok(data.data.companies.length>0,"API_STORED_MATCH");assert.ok(data.data.companies.every((c:Record<string,unknown>)=>"confidence" in c&&"evidence" in c));console.log("API_COMPANY_REQUEST=PASS");
 for(const product of ["intelligence","leads"]){const r=await fetch(origin+"/api/noro-data/console",{method:"POST",headers:{cookie:state.cookie,"content-type":"application/json","x-noro-proof":"1"},body:JSON.stringify({action:"ask",product,q:product==="leads"?"Find 3 software companies in the United States":"Microsoft"})});const b=await r.json();assert.equal(r.status,200,product);assert.ok(b.result.results.length>0,`${product}_MATCH`);assert.ok(b.result.results[0].evidence.length>0,`${product}_EVIDENCE`);assert.ok(b.launchUsage[product].used>0);console.log(`${product.toUpperCase()}_ASK_AND_USAGE=PASS`);}
 const off=await fetch(origin+"/api/noro-data/console",{method:"POST",headers:{cookie:state.cookie,"content-type":"application/json"},body:JSON.stringify({action:"gtm_send"})});assert.equal(off.status,403);console.log("OUTREACH_OFF=PASS");
 console.log("TEST_KEY_PRESERVED=PASS\nLIVE_CHECKOUT_OFF=PASS");
}
main().catch(e=>{console.error(JSON.stringify({failed:true,message:e instanceof assert.AssertionError?e.message:"operator_check_failed"}));process.exitCode=1;}).finally(()=>prisma.$disconnect());
