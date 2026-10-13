import {createHash} from 'node:crypto';
import {mkdir,open,readFile,rename,rm,writeFile} from 'node:fs/promises';
import {dirname} from 'node:path';
import {normalizeStoreDomain} from '../../commerce/identity';
import {contactRetentionSeconds,licenseForProvider} from '../../licensing';
import type {EmailProvider,EmailVerificationProvider} from './providers';
import {emailSyntax} from './providers';
import type {CompanyContext,EmailCandidate,EmailVerification,PersonCandidate} from './types';

// Hunter.io adapter. Published ("found") addresses only, never generated patterns. Every call is reserved
// against a hard lookup cap before it is made. The key travels only in the X-API-KEY header.
type FetchLike=(url:string,init?:RequestInit)=>Promise<Response>;
export type HunterRequestKind='email-finder'|'email-verifier';
// Worst-case credits per request, from Hunter's pricing page (checked 2026-10-13): 1 per address found, 0.5 per verification.
export const HUNTER_REQUEST_CREDITS:Record<HunterRequestKind,number>={'email-finder':1,'email-verifier':0.5};
export interface HunterBudget{reserve(kind:HunterRequestKind,requestKey:string):Promise<void>}
export type HunterOptions={apiKey:string;budget:HunterBudget;fetchImpl?:FetchLike;now?:()=>Date;sleep?:(ms:number)=>Promise<void>;maxPolls?:number};
type FinderData={email?:string|null;source_type?:string;sources?:{uri?:string;domain?:string;last_seen_on?:string;still_on_page?:boolean}[]};
type VerifierData={email?:string;status?:string;smtp_check?:boolean;accept_all?:boolean;verification?:{date?:string|null}|null};

const API='https://api.hunter.io/v2';
const sha=(s:string)=>createHash('sha256').update(s).digest('hex');
export const HUNTER_SOURCE='hunter';

export function hunterTermsRecorded(){const l=licenseForProvider(HUNTER_SOURCE);return l.accountScopedOnly===true&&l.storagePermitted&&l.cachingPermitted&&contactRetentionSeconds(l)>0&&['CLEARED','CLEARED WITH CONDITIONS'].includes(l.legal);}

async function call(o:HunterOptions,path:string,params:Record<string,string>){
 const url=`${API}/${path}?${new URLSearchParams(params)}`;
 const res=await (o.fetchImpl??fetch)(url,{headers:{accept:'application/json','X-API-KEY':o.apiKey},signal:AbortSignal.timeout(25_000)});
 return {status:res.status,body:await res.text(),url};
}

export class HunterEmailProvider implements EmailProvider{
 readonly reality='REAL';
 constructor(private o:HunterOptions){}
 async discover(p:PersonCandidate,c:CompanyContext):Promise<EmailCandidate[]>{
  if(p.reality!=='REAL'||!hunterTermsRecorded())return [];
  const domain=normalizeStoreDomain(c.domain);
  await this.o.budget.reserve('email-finder',sha(`email-finder|${domain}|${p.fullName.trim().toLowerCase()}`));
  const r=await call(this.o,'email-finder/found',{domain,full_name:p.fullName,max_duration:'10'});
  if(r.status===451||r.status===404)return [];
  if(r.status!==200)throw Error(`hunter_email_finder_http_${r.status}`);
  const data=(JSON.parse(r.body) as {data?:FinderData}).data,email=data?.email?.trim().toLowerCase();
  const sources=(data?.sources??[]).filter(s=>typeof s.uri==='string'&&/^https?:\/\//.test(s.uri));
  if(!email||data?.source_type!=='found'||!sources.length||!emailSyntax(email))return [];
  let sameDomain=false;try{sameDomain=normalizeStoreDomain(email.split('@')[1])===domain;}catch{}
  if(!sameDomain)return [];
  const now=(this.o.now??(()=>new Date()))(),ttl=contactRetentionSeconds(licenseForProvider(HUNTER_SOURCE));
  const policy={source:HUNTER_SOURCE,storagePolicy:'ttl_cache_noro_owned' as const,rightsConfirmed:true,customerUsePermitted:true,expiresAt:new Date(now.getTime()+ttl*1000).toISOString(),attribution:licenseForProvider(HUNTER_SOURCE).attributionRequirement};
  return [{email,personId:p.personId,companyId:c.companyId,source:HUNTER_SOURCE,sourceReference:sources[0].uri!,discoveredAt:now.toISOString(),storagePolicy:'ttl_cache_noro_owned',evidenceIds:[`hunter:email-finder:${sha(r.body)}`,...sources.map(s=>`hunter:published-source:${sha(s.uri!)}`)],state:'PUBLICLY_EVIDENCED',reality:'REAL',policy}];
 }
}

export class HunterEmailVerificationProvider implements EmailVerificationProvider{
 readonly reality='REAL';
 constructor(private o:HunterOptions){}
 async verify(e:EmailCandidate):Promise<EmailVerification>{
  const none=(method:string):EmailVerification=>({status:'UNKNOWN',verificationMethod:method,verifiedAt:null,providerReference:null,evidenceHash:null,reality:'REAL'});
  if(e.source!==HUNTER_SOURCE||e.reality!=='REAL')throw Error('hunter_verifier_requires_hunter_contact');
  await this.o.budget.reserve('email-verifier',sha(`email-verifier|${e.email.toLowerCase()}`));
  let r=await call(this.o,'email-verifier',{email:e.email});
  for(let i=0;r.status===202&&i<(this.o.maxPolls??6);i++){await (this.o.sleep??(ms=>new Promise(res=>setTimeout(res,ms))))(3_000);r=await call(this.o,'email-verifier',{email:e.email});}
  if(r.status===202)return none('HUNTER_EMAIL_VERIFIER_PENDING');
  if(r.status===222)return none('HUNTER_EMAIL_VERIFIER_SMTP_UNEXPECTED');
  if(r.status===451)return {...none('HUNTER_CLAIMED_EMAIL'),status:'INVALID'};
  if(r.status!==200)throw Error(`hunter_email_verifier_http_${r.status}`);
  const d=(JSON.parse(r.body) as {data?:VerifierData}).data;
  if(d?.email?.toLowerCase()!==e.email.toLowerCase())return none('HUNTER_EMAIL_VERIFIER_MISMATCH');
  const date=d.verification?.date??null,verifiedAt=date&&Number.isFinite(Date.parse(date))?new Date(date).toISOString():null;
  const status:EmailVerification['status']=d.status==='valid'&&d.smtp_check===true&&d.accept_all!==true&&verifiedAt?'VERIFIED':d.status==='invalid'?'INVALID':d.status==='accept_all'?'CATCH_ALL':d.status==='webmail'||d.status==='disposable'?'RISKY':'UNKNOWN';
  const evidenceHash=sha(r.body);
  return {status,verificationMethod:'HUNTER_EMAIL_VERIFIER_SMTP',verifiedAt,providerReference:`hunter:email-verifier:${evidenceHash.slice(0,16)}`,evidenceHash,reality:'REAL'};
 }
}

// Persistent hard caps shared by every process using the same file. A reservation is written before the call, so a
// crash or retry can never spend twice: the same request key is refused rather than re-sent.
export type HunterBudgetLimits={requestCap:number;creditCap:number;accountCheckMaxAgeMs?:number;now?:()=>number};
type BudgetFile={requestCap:number;creditCap:number;reservations:{at:string;kind:HunterRequestKind;key:string;credits:number}[];account?:{checkedAt:string;creditsRemaining:number}};
async function withBudgetLock<T>(path:string,work:(file:BudgetFile)=>Promise<T>|T,limits:HunterBudgetLimits):Promise<T>{
 await mkdir(dirname(path),{recursive:true});const lock=`${path}.lock`;
 for(let i=0;;i++){try{await (await open(lock,'wx')).close();break;}catch(error){if((error as NodeJS.ErrnoException).code!=='EEXIST'||i>=100)throw Error('hunter_budget_lock_unavailable');await new Promise(r=>setTimeout(r,50));}}
 try{
  let file:BudgetFile={requestCap:limits.requestCap,creditCap:limits.creditCap,reservations:[]};
  try{const raw=JSON.parse(await readFile(path,'utf8'));file={...file,reservations:(raw.reservations??[]).map((r:{at:string;kind:HunterRequestKind;key?:string;credits?:number})=>({...r,key:r.key??'',credits:r.credits??HUNTER_REQUEST_CREDITS[r.kind]??1})),account:raw.account};}catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}
  const result=await work(file);
  await writeFile(`${path}.tmp`,JSON.stringify(file,null,2));await rename(`${path}.tmp`,path);
  return result;
 }finally{await rm(lock,{force:true});}
}
export function fileHunterBudget(path:string,limits:HunterBudgetLimits):HunterBudget&{recordAccountCheck(creditsRemaining:number):Promise<void>}{
 const now=limits.now??Date.now,maxAge=limits.accountCheckMaxAgeMs??86_400_000;
 return {
  async reserve(kind,requestKey){await withBudgetLock(path,file=>{
   const credits=HUNTER_REQUEST_CREDITS[kind];
   if(!requestKey)throw Error('hunter_request_key_required');
   if(file.reservations.some(r=>r.kind===kind&&r.key===requestKey))throw Error('hunter_duplicate_request_refused');
   if(file.reservations.length>=limits.requestCap)throw Error('hunter_lookup_cap_reached');
   const spent=file.reservations.reduce((n,r)=>n+r.credits,0);
   if(spent+credits>limits.creditCap)throw Error('hunter_credit_cap_reached');
   const a=file.account,checked=a?Date.parse(a.checkedAt):NaN;
   if(!a||!Number.isFinite(checked)||now()-checked>maxAge||checked>now())throw Error('hunter_account_check_required');
   const sinceCheck=file.reservations.filter(r=>Date.parse(r.at)>=checked).reduce((n,r)=>n+r.credits,0);
   if(a.creditsRemaining-sinceCheck<credits)throw Error('hunter_account_credits_insufficient');
   file.reservations.push({at:new Date(now()).toISOString(),kind,key:requestKey,credits});
  },limits);},
  async recordAccountCheck(creditsRemaining){if(!Number.isFinite(creditsRemaining)||creditsRemaining<0)throw Error('invalid_account_credits');await withBudgetLock(path,file=>{file.account={checkedAt:new Date(now()).toISOString(),creditsRemaining};},limits);},
 };
}

export const hunterBudgetPath=(root:string)=>`${root}/providers/hunter-budget.json`;
export type HunterEnvResult={emails:EmailProvider;verification:EmailVerificationProvider;reason:null}|{emails:undefined;verification:undefined;reason:string};
export function hunterProvidersFromEnv(env:Record<string,string|undefined>=process.env):HunterEnvResult{
 const off=(reason:string):HunterEnvResult=>({emails:undefined,verification:undefined,reason});
 if(env.NORO_HUNTER_ENABLED!=='1')return off('hunter_disabled');
 const apiKey=env.HUNTER_API_KEY?.trim(),cap=Number(env.NORO_HUNTER_LOOKUP_CAP),credits=Number(env.NORO_HUNTER_CREDIT_CAP),root=env.NORO_DATA_ROOT;
 if(!apiKey)return off('hunter_api_key_missing');
 if(!Number.isInteger(cap)||cap<1||cap>10_000)return off('hunter_lookup_cap_required');
 if(!Number.isFinite(credits)||credits<0.5||credits>10_000)return off('hunter_credit_cap_required');
 if(!root)return off('hunter_budget_root_required');
 if(!hunterTermsRecorded())return off('hunter_terms_not_recorded');
 const o:HunterOptions={apiKey,budget:fileHunterBudget(hunterBudgetPath(root),{requestCap:cap,creditCap:credits})};
 return {emails:new HunterEmailProvider(o),verification:new HunterEmailVerificationProvider(o),reason:null};
}
