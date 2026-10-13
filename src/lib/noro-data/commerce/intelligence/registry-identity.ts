import {GleifListSchema,GleifRecordSchema} from '../../v4/acquire/gleif/schema';
import {flattenGleifRecord,normalizeName,type GleifFlat} from '../../v4/acquire/gleif/extract';
import type {LegalFact} from './legal-identity';
import type {Evidence} from '../types';
import {isValidLei} from '../../v4/acquire/gleif/lei';
// Reuses N0RO's existing GLEIF parser. A name search alone never establishes identity.
export function registryCandidates(facts:LegalFact[],e:Evidence):GleifFlat[]{
 if(new URL(e.url).hostname!=='api.gleif.org'||e.status!==200||e.responseCompleteness==='PARTIAL')return [];
 const parsed=GleifListSchema.safeParse(JSON.parse(e.body));if(!parsed.success)return [];
 const names=new Set(facts.filter(f=>f.field==='legalName').map(f=>normalizeName(f.value)));
 return (parsed.data.data??[]).flatMap(row=>{const p=GleifRecordSchema.safeParse(row);const flat=p.success?flattenGleifRecord(p.data):null;return flat&&names.has(normalizeName(flat.name))?[flat]:[];});
}
export function registryMatches(facts:LegalFact[],e:Evidence){
 const numbers=new Set(facts.filter(f=>f.field==='registrationNumber').map(f=>f.value.replace(/\s/g,'').toUpperCase()));const countries=new Set(facts.filter(f=>f.field==='country').map(f=>f.value.toUpperCase()));const names=new Set(facts.filter(f=>f.field==='legalName').map(f=>normalizeName(f.value)));if(numbers.size!==1||countries.size!==1||names.size!==1)return [];
 return registryCandidates(facts,e).filter(c=>isValidLei(c.lei)&&c.companyNumber&&numbers.has(c.companyNumber.replace(/\s/g,'').toUpperCase())&&c.country&&countries.has(c.country)&&c.entityStatus==='ACTIVE'&&c.registrationStatus==='ISSUED'&&c.registrationAuthority);
}
