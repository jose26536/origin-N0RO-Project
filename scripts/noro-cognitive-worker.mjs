/** Local-only authenticated scheduling poller. No network destination other than loopback. */
import fs from 'node:fs/promises';
const base='http://127.0.0.1:3252',dir='/private/tmp/noro-ai-native/cognitive';
if(process.env.NORO_AI_NATIVE_LOCAL!=='1')throw Error('Explicit local mode required');
const session=JSON.parse(await fs.readFile('/private/tmp/noro-ai-native/private-browser-state.json','utf8'));
const cookie=session.cookies.filter(c=>c.name==='noro_data_sid'&&['127.0.0.1','localhost'].includes(c.domain)).map(c=>`${c.name}=${c.value}`).join('; ');
if(!cookie)throw Error('Local test session required');
let stopping=false;for(const signal of ['SIGTERM','SIGINT'])process.on(signal,()=>{stopping=true;});
console.log('Local scheduling worker ready; authenticated test account; no external destinations');
while(!stopping){
 try{
  const response=await fetch(base+'/api/ai-native',{headers:{Cookie:cookie}});if(!response.ok)throw Error('local_session_or_server_unavailable');const state=await response.json();
  for(const c of state.cases){const o=c.cognitive?.operations;if(!o||['VERIFIED','ESCALATED','CANCELLED','WAITING_FOR_APPROVAL'].includes(o.status))continue;
   const result=await fetch(base+'/api/ai-native',{method:'POST',headers:{Cookie:cookie,Origin:base,'Content-Type':'application/json'},body:JSON.stringify({command:'schedule_tick',id:c.id,revision:c.revision})});if(!result.ok&&![409,429].includes(result.status))throw Error('local_schedule_denied');
  }
 }catch{await fs.appendFile(dir+'/worker.log',JSON.stringify({at:new Date().toISOString(),event:'LOCAL_SERVER_OR_SESSION_UNAVAILABLE'})+'\n');}
 await new Promise(r=>setTimeout(r,2000));
}
console.log('Local scheduling worker stopped');
