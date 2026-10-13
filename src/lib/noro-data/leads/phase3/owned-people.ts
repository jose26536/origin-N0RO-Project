import type {PrismaClient} from '@prisma/client';
import type {PeopleProvider} from './providers';
import {realRights,sourceAllowed} from './providers';
import type {CompanyContext,PersonCandidate} from './types';
import {createHash} from 'node:crypto';
import {normalizeStoreDomain} from '../../commerce/identity';
// Existing attributed owned graph only. No paid search, name matching or email-pattern generation.
export class OwnedPublicPeopleProvider implements PeopleProvider{
 readonly reality='REAL';
 constructor(private db:PrismaClient){}
 async findDecisionMakers(c:CompanyContext,roles:string[]):Promise<PersonCandidate[]>{const company=await this.db.noroDataEntity.findUnique({where:{id:c.companyId}});let organization:any;try{const a=JSON.parse(company?.attributes??'{}');if(!a.wikidataRawBody||createHash('sha256').update(a.wikidataRawBody).digest('hex')!==a.wikidataRawHash)return [];organization=JSON.parse(a.wikidataRawBody).entities?.[a.wikidataId];const domains=organization?.claims?.P856?.map((p:any)=>p.mainsnak?.datavalue?.value);if(!domains?.some((d:string)=>{try{return normalizeStoreDomain(d)===normalizeStoreDomain(c.domain);}catch{return false;}}))return [];}catch{return [];}
  const rows=await this.db.noroDataEntity.findMany({where:{type:'person',storagePolicy:'reusable_attributed'}});const out:PersonCandidate[]=[];for(const row of rows){let a:any;try{a=JSON.parse(row.attributes);}catch{continue;}if(a.accountId||a.companyId!==c.companyId||a.guessed!==false||!realRights(row.source,'REAL'))continue;
   // Existing graph rows without an actual source claim/evidence chain remain unavailable.
   if(!a.sourceReference||!/^https:\/\/www\.wikidata\.org\/(?:wiki|entity)\/Q\d+$/.test(a.sourceReference)||!a.evidenceIds?.length||!a.companyLinkEvidenceIds?.length||!a.rawBody||createHash('sha256').update(a.rawBody).digest('hex')!==a.provenance?.contentHash||!a.provenance?.observedAt)continue;let personDocument:any;try{personDocument=JSON.parse(a.rawBody).entities?.[a.externalId];}catch{continue;}const holds=(prop:string)=>organization.claims?.[prop]?.some((p:any)=>p.rank!=='deprecated'&&!p.qualifiers?.P582?.length&&p.mainsnak?.datavalue?.value?.id===a.externalId);const chief=holds('P169');const founder=holds('P112');if(!chief&&!founder||personDocument?.labels?.en?.value!==row.displayName)continue;a.title=chief?'CEO (as recorded by Wikidata)':'Founder (as recorded by Wikidata)';a.roleCategory=chief?'CEO':'Founder';const policy={source:row.source,storagePolicy:row.storagePolicy as 'reusable_attributed',rightsConfirmed:true,customerUsePermitted:true,expiresAt:null,attribution:'Wikidata, CC0'};if(!sourceAllowed(policy))continue;
   const p:PersonCandidate={personId:row.id,companyId:c.companyId,fullName:row.displayName,title:a.title,seniority:a.seniority??null,roleCategory:a.roleCategory??a.title,profileUrl:a.sourceReference,source:row.source,sourceReference:a.sourceReference,retrievedAt:a.provenance.observedAt,confidence:a.confidence??0,storagePolicy:'reusable_attributed',evidenceIds:[...a.evidenceIds,...a.companyLinkEvidenceIds],reality:'REAL',policy};if(!roles.length||roles.includes(p.roleCategory))out.push(p);
  }return out;}
}
