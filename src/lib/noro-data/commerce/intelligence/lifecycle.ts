import {DEFAULT_POLICY,type Policy} from './signals';
import {signalTypes} from './types';
export function readLifecyclePolicy(raw?:string):Policy{
 if(!raw)return DEFAULT_POLICY;
 const p=JSON.parse(raw);if(!p||typeof p.version!=='string'||!p.version.trim()||p.version===DEFAULT_POLICY.version||typeof p.ttlSeconds!=='object'||!p.ttlSeconds||Array.isArray(p.ttlSeconds)||Object.keys(p).some(k=>!['version','ttlSeconds'].includes(k)))throw Error('Invalid versioned lifecycle policy');
 for(const [k,v] of Object.entries(p.ttlSeconds))if(!signalTypes.includes(k as never)||typeof v!=='number'||!Number.isSafeInteger(v)||v<=0)throw Error('Invalid lifecycle policy expiry');
 return p;
}
