import { createHash, randomUUID } from 'node:crypto';
import { mkdir, open, readFile, rename, stat, unlink, readdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { MissionError, time, twinSchema, type Actor, type AuditEvent, type BusinessCase, type Twin, type TwinInput } from './contracts';
import { permission } from './policy';
export const digest=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
export const CASE_LEDGER_SEGMENT_BYTES=32_000_000;
export const CASE_LEDGER_TOTAL_BYTES=512_000_000;
const CASE_LEDGER_ROOTS=['/private/tmp/noro-ai-native/','/data/ai-native/'];
const BOOT_ID=randomUUID();
function processAlive(pid:number){try{process.kill(pid,0);return true;}catch(e){return (e as NodeJS.ErrnoException).code==='EPERM';}}
/** True when a lock file belongs to a dead process or a prior boot of this pid. Unparseable content is never abandoned. */
export function lockAbandoned(content:string,self:{pid:number;boot:string}={pid:process.pid,boot:BOOT_ID},alive:(pid:number)=>boolean=processAlive){
 const [pidText,boot]=content.trim().split(':'),pid=Number(pidText);
 if(!Number.isSafeInteger(pid)||pid<=0)return false;
 if(pid===self.pid)return boot!==self.boot;
 return !alive(pid);
}
let lockRecovery:Promise<void>=Promise.resolve();
export function ledgerAppendPlan(input:{segmentBytes:number;totalBytes:number;recordBytes:number;maximumSegmentBytes?:number;maximumTotalBytes?:number}){
 const segmentLimit=input.maximumSegmentBytes??CASE_LEDGER_SEGMENT_BYTES,totalLimit=input.maximumTotalBytes??CASE_LEDGER_TOTAL_BYTES;
 if(input.recordBytes>segmentLimit||input.totalBytes+input.recordBytes>totalLimit)throw new MissionError('ledger_capacity',503);
 return {rotate:input.segmentBytes+input.recordBytes>segmentLimit};
}
type State={cases:BusinessCase[];events:AuditEvent[]};
type LegacyRecord={sequence:number;at:string;cases:BusinessCase[];event:Omit<AuditEvent,'hash'>;previousHash:string;hash:string};
type DeltaRecord=Omit<LegacyRecord,'cases'>&{version:2;changes:BusinessCase[];caseOrder:string[]};
type Fingerprint={name:string;bytes:number;prefixHash:string};
const validatedReads=new Map<string,{files:Fingerprint[];state:State}>();
const rawHash=(raw:string|Buffer)=>createHash('sha256').update(raw).digest('hex');
const segmentName=(n:number)=>n===0?'cases.jsonl':`cases-${String(n).padStart(6,'0')}.jsonl`;
/** Single-host storage: legacy checkpoints remain intact; new writes contain only changed cases. */
export class CaseLedger {
 private maximumTotalBytes:number;
 constructor(readonly root:string,private maximumBytes=CASE_LEDGER_SEGMENT_BYTES,options:{maximumTotalBytes?:number}={}){
  this.maximumTotalBytes=options.maximumTotalBytes??(maximumBytes===CASE_LEDGER_SEGMENT_BYTES?CASE_LEDGER_TOTAL_BYTES:maximumBytes);
  if(!Number.isSafeInteger(maximumBytes)||maximumBytes<1000||maximumBytes>CASE_LEDGER_SEGMENT_BYTES||!Number.isSafeInteger(this.maximumTotalBytes)||this.maximumTotalBytes<maximumBytes||this.maximumTotalBytes>CASE_LEDGER_TOTAL_BYTES)throw new MissionError('invalid_ledger_capacity');
  const resolved=resolve(/*turbopackIgnore: true*/ root)+'/';
  if(!CASE_LEDGER_ROOTS.some(prefix=>resolved.startsWith(prefix)))throw new MissionError('local_ledger_required',503);
 }
 private dir(actor:Actor){permission(actor,'read');return join(this.root,digest(actor.tenantId));}
 private async init(actor:Actor){const dir=this.dir(actor);await mkdir(dir,{recursive:true,mode:0o700});return dir;}
 private async files(dir:string){
  const names=(await readdir(dir)).filter(n=>n==='cases.jsonl'||/^cases-.*\.jsonl$/.test(n)).sort((a,b)=>a==='cases.jsonl'?-1:b==='cases.jsonl'?1:a.localeCompare(b));
  if(names.some((name,index)=>name!==segmentName(index)))throw new MissionError('ledger_corrupt',503);
  return names;
 }
 private async lock<T>(actor:Actor,run:()=>Promise<T>):Promise<T>{
  const dir=await this.init(actor),path=join(dir,'mutation.lock');let file;
  for(let i=0;i<80;i++){
   try{file=await open(path,'wx',0o600);await file.writeFile(`${process.pid}:${BOOT_ID}`);await file.sync();break;}
   catch(e){if((e as NodeJS.ErrnoException).code!=='EEXIST')throw e;
    // Serialize reclaim so concurrent waiters cannot both unlink a live foreign lock.
    lockRecovery=lockRecovery.then(async()=>{try{const owner=await readFile(path,'utf8');if(lockAbandoned(owner))await unlink(path);}catch{/* busy or already gone */}});
    await lockRecovery;
    await new Promise(r=>setTimeout(r,25));
   }
  }
  if(!file)throw new MissionError('ledger_busy',409);
  try{return await run();}finally{await file.close();await unlink(path);}
 }
 private apply(state:State,raw:Buffer){
  for(const line of raw.toString('utf8').split('\n').filter(Boolean)){
   let row:LegacyRecord|DeltaRecord;try{row=JSON.parse(line);}catch{throw new MissionError('ledger_corrupt',503);}
   if(!row||typeof row!=='object')throw new MissionError('ledger_corrupt',503);
   const {hash,...payload}=row,prior=state.events.at(-1)?.hash??'GENESIS';
   if(row.previousHash!==prior||row.sequence!==state.events.length+1||digest(payload)!==hash||row.event?.sequence!==row.sequence||row.event.previousHash!==prior||row.event.at!==row.at)throw new MissionError('ledger_corrupt',503);
   if('version' in row){
    if(row.version!==2||!Array.isArray(row.changes)||!Array.isArray(row.caseOrder)||new Set(row.caseOrder).size!==row.caseOrder.length||new Set(row.changes.map(c=>c?.id)).size!==row.changes.length)throw new MissionError('ledger_corrupt',503);
    const cases=new Map(state.cases.map(c=>[c.id,c]));for(const c of row.changes){if(!c||typeof c.id!=='string'||!row.caseOrder.includes(c.id))throw new MissionError('ledger_corrupt',503);cases.set(c.id,c);}
    if(row.caseOrder.some(id=>!cases.has(id)))throw new MissionError('ledger_corrupt',503);
    state.cases=row.caseOrder.map(id=>cases.get(id)!);
   }else{if(!Array.isArray(row.cases))throw new MissionError('ledger_corrupt',503);state.cases=row.cases;}
   if(state.cases.length>100||new Set(state.cases.map(c=>c.id)).size!==state.cases.length)throw new MissionError('ledger_corrupt',503);
   state.events.push({...row.event,hash});
  }
 }
 async read(actor:Actor):Promise<State>{
  const dir=await this.init(actor),names=await this.files(dir),cached=validatedReads.get(dir);
  let valid=!!cached&&names.length>=cached.files.length,total=0;const fingerprints:Fingerprint[]=[],additions:Buffer[]=[];
  // Rehash every retained prefix, including closed segments. Never trust mtime or a same-size file.
  for(let i=0;i<names.length;i++){
   const path=join(dir,names[i]);if((await stat(path)).size>this.maximumBytes)throw new MissionError('ledger_capacity',503);
   const raw=await readFile(path);total+=raw.length;if(raw.length>this.maximumBytes||total>this.maximumTotalBytes)throw new MissionError('ledger_capacity',503);
   const old=cached?.files[i];
   if(old){if(old.name!==names[i]||raw.length<old.bytes||(raw.length>old.bytes&&old.bytes>0&&raw[old.bytes-1]!==10)||rawHash(raw.subarray(0,old.bytes))!==old.prefixHash)valid=false;else if(raw.length>old.bytes)additions.push(raw.subarray(old.bytes));}
   else additions.push(raw);
   if(i<names.length-1&&raw.length&&raw.at(-1)!==10)throw new MissionError('ledger_corrupt',503);
   fingerprints.push({name:names[i],bytes:raw.length,prefixHash:rawHash(raw)});
  }
  const state:State=valid?structuredClone(cached!.state):{cases:[],events:[]};
  if(valid)for(const raw of additions)this.apply(state,raw);
  else for(const name of names)this.apply(state,await readFile(join(dir,name)));
  if(validatedReads.size>=20&&!validatedReads.has(dir))validatedReads.delete(validatedReads.keys().next().value!);
  validatedReads.set(dir,{files:fingerprints,state:structuredClone(state)});
  return structuredClone(state);
 }
 async mutate<T>(actor:Actor,type:string,caseId:string|null,detail:string,fn:(s:State)=>T):Promise<T>{
  permission(actor,'write');return this.lock(actor,async()=>{
   const s=await this.read(actor),before=new Map(s.cases.map(c=>[c.id,digest(c)])),eventsHash=digest(s.events);
   const value=fn(s);if(s.cases.length>100)throw new MissionError('case_capacity');
   if(new Set(s.cases.map(c=>c.id)).size!==s.cases.length||digest(s.events)!==eventsHash)throw new MissionError('invalid_ledger_mutation');
   const sequence=s.events.length+1,previousHash=s.events.at(-1)?.hash??'GENESIS',at=time();
   const event={sequence,at,caseId,type,actorRole:actor.role,detail,previousHash};
   const payload={version:2 as const,sequence,at,changes:s.cases.filter(c=>before.get(c.id)!==digest(c)),caseOrder:s.cases.map(c=>c.id),event,previousHash};
   const line=JSON.stringify({...payload,hash:digest(payload)})+'\n',size=Buffer.byteLength(line),dir=this.dir(actor),names=await this.files(dir);
   let total=0,bytes=0;for(const name of names){bytes=(await stat(join(dir,name))).size;total+=bytes;}
   const {rotate}=ledgerAppendPlan({segmentBytes:bytes,totalBytes:total,recordBytes:size,maximumSegmentBytes:this.maximumBytes,maximumTotalBytes:this.maximumTotalBytes});
   let name=names.at(-1)??segmentName(0),fresh=names.length===0;
   if(rotate){name=segmentName(names.length);fresh=true;}
   if(!fresh&&bytes){const tail=await open(join(dir,name),'r');try{const end=Buffer.alloc(1);await tail.read(end,0,1,bytes-1);if(end[0]!==10)throw new MissionError('ledger_corrupt',503);}finally{await tail.close();}}
   const f=await open(join(dir,name),fresh?'wx':'a',0o600);try{await f.writeFile(line);await f.sync();}finally{await f.close();}
   if(fresh){const directory=await open(dir,'r');try{await directory.sync();}finally{await directory.close();}}
   return structuredClone(value);
  });
 }
 async twin(actor:Actor):Promise<Twin|null>{
  try{return JSON.parse(await readFile(join(await this.init(actor),'twin.json'),'utf8')) as Twin;}
  catch(e){if((e as NodeJS.ErrnoException).code==='ENOENT')return null;throw new MissionError('twin_unavailable',503);}
 }
 async saveTwin(actor:Actor,input:TwinInput|null,expectedRevision:number){
  permission(actor,'write');if(input)input=twinSchema.parse(input);
  await this.lock(actor,async()=>{const existing=await this.twin(actor);if((existing?.revision??0)!==expectedRevision)throw new MissionError('revision_conflict');
   if(input){const state=await this.read(actor);const evidence=state.cases.filter(c=>c.state==='VERIFIED').flatMap(c=>c.steps.find(s=>s.id==='sources')?.result?.evidence??[]);
    for(const fact of input.facts.filter(f=>f.status==='SOURCE_RECORDED')){const source=evidence.find(e=>e.id===fact.evidenceRef);if(!source||source.status!=='SOURCE_RECORDED'||fact.statement!==source.claim||fact.source!==source.sourceUrl||fact.observedAt!==source.observedAt)throw new MissionError('memory_provenance_required',403);if(Date.now()-Date.parse(source.observedAt)>30*86400000)throw new MissionError('memory_source_stale');}
   }
   const dir=this.dir(actor),file=join(dir,'twin.json');
   if(!input){if(existing)await unlink(file);return;}
   const temp=join(dir,`twin-${randomUUID()}.tmp`),f=await open(temp,'wx',0o600);
   try{await f.writeFile(JSON.stringify({...input,revision:(existing?.revision??0)+1,updatedAt:time()}));await f.sync();}finally{await f.close();}
   await rename(temp,file);
  });
  await this.mutate(actor,input?'TWIN_UPDATED':'TWIN_REMOVED',null,'Business memory changed; previous memory content is not retained in the audit log.',()=>null);
  return this.twin(actor);
 }
 async get(actor:Actor,id:string){const c=(await this.read(actor)).cases.find(c=>c.id===id);if(!c)throw new MissionError('case_not_found',404);return c;}
}
