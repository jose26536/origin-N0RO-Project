import { z } from 'zod';
import type { CognitiveState } from './cognitive-contracts';
export const states = ['DRAFT','PLANNED','RUNNING','WAITING_FOR_APPROVAL','BLOCKED','FAILED','COMPLETED','VERIFIED','CANCELLED'] as const;
export type CaseState = typeof states[number];
const text = z.string().trim().min(1).max(2000);
export const twinSchema = z.object({
 company: text, offer: text, targetMarket: z.enum(['UK','EVIDENCED_STOREFRONTS']), objectives: z.array(text).max(10),
 constraints: z.array(text).max(20), capabilities: z.array(z.enum(['shopify.read'])).max(1),
 facts: z.array(z.object({id:z.string().uuid(),statement:text,status:z.enum(['CUSTOMER_ASSERTED','HYPOTHESIS','SOURCE_RECORDED']),source:z.string().max(500),observedAt:z.iso.datetime(),evidenceRef:z.string().max(200).optional()}).strict()).max(40),
}).strict();
export type TwinInput = z.infer<typeof twinSchema>;
export type Twin = TwinInput & { revision:number; updatedAt:string };
export const contractSchema = z.object({objective:text,icpId:z.string().trim().min(1).max(100).optional(),successCriteria:z.array(text).min(1).max(8),horizonDays:z.number().int().min(1).max(90),budgetCents:z.number().int().min(0).max(10000),maxActions:z.number().int().min(1).max(20),deliverables:z.array(text).min(1).max(8)}).strict();
export type OutcomeContract = z.infer<typeof contractSchema> & {allowedTools:string[];forbiddenActions:string[];approvalRequirements:string[];stopConditions:string[];targetMarket:Twin['targetMarket']};
export const planEditSchema = z.array(z.object({id:z.enum(['context','sources','qualify','packet','review']),title:text}).strict()).length(5);
export type Evidence = {id:string;sourceUrl:string;observedAt:string;contentHash:string;claim:string;status:'SOURCE_RECORDED'|'STALE'|'CONTRADICTORY';trust:'UNTRUSTED_DATA'};
export type IcpCheck = {criterion:string;expected:string;observed:string|null;status:'MET'|'NOT_MET'|'UNKNOWN'};
export type Candidate = {name:string;domain:string;country:string|null;identityStatus:string;evidenceIds:string[];signalCount:number;signalTypes:string[];limitations:string[];icpFit?:IcpCheck[]};
export type SkillResult = {summary:string;evidence:Evidence[];candidates:Candidate[];limitations:string[];method:'EXISTING_NORO_READ'|'DETERMINISTIC';billedExternalCostCents:number;blocker?:string;packet?:Packet};
export type Packet = {offerAssessment:string;segment:{statement:string;status:'HYPOTHESIS';validation:string[]};shortlist:Candidate[];strategy:string[];plan30Days:{days:string;action:string;measure:string;approvalRequired:boolean}[];limitations:string[]};
export type Step = {id:string;title:string;skillId:string;dependsOn:string[];state:'PENDING'|'RUNNING'|'DONE'|'FAILED';attempts:number;runId:string|null;startedAt:string|null;result:SkillResult|null;durationMs:number;error:string|null};
export type Decision = {id:string;kind:'PLAN'|'DELIVERABLE';digest:string;status:'PENDING'|'APPROVED'|'REJECTED';reason:string;decidedAt:string|null};
export type Handoff = {status:'PENDING'|'SAVED'|'FAILED';digest:string;attempts:number;requestedAt:string;listId:string|null;listName:string|null;entityIds:string[];verifiedAt:string|null;error:string|null};
export type ShortlistSink = (tenantId:string,c:BusinessCase,shortlist:Candidate[])=>Promise<{listId:string;listName:string;entityIds:string[];verifiedIds:string[]}>;
export type IdentityLink = {entityId:string;domain:string;status:'RESOLVED'|'AMBIGUOUS'|'UNRESOLVED';reason:string;storeIds:string[];companyId:string|null;legalName:string|null;identity:'WEBSITE_CORROBORATED'|'REGISTRY_VERIFIED'|null;identityEvidenceIds:string[];listItemId:string|null;draftPath:{eligibility:string;peopleProvider:string;emailProvider:string;verificationProvider?:string;leads:{leadId:string;status:string;blockers:string[]}[]}|{error:string}|null};
export type IdentityLinking = {status:'PENDING'|'LINKED'|'FAILED';attempts:number;requestedAt:string;completedAt:string|null;links:IdentityLink[];error:string|null};
export type IdentityLinker = (tenantId:string,c:BusinessCase,handoff:Handoff)=>Promise<IdentityLink[]>;
export type BusinessCase = {handoff?:Handoff;identity?:IdentityLinking;cognitive?:CognitiveState;id:string;revision:number;twinRevision:number;twinHash:string;state:CaseState;paused:boolean;contract:OutcomeContract;steps:Step[];decisions:Decision[];costCents:number;actions:number;createdAt:string;updatedAt:string;blocker:string|null;previousPlans?:{contract:OutcomeContract;steps:Step[];archivedAt:string}[];customerValue:{amountCents:number;basis:string;confirmedAt:string}|null};
export type AuditEvent = {sequence:number;at:string;caseId:string|null;type:string;actorRole:Role;detail:string;previousHash:string;hash:string};
export type Role = 'OWNER'|'ANALYST'|'VIEWER';
export type Actor = {tenantId:string;role:Role};
export class MissionError extends Error {constructor(public code:string,public status=409){super(code);}}
export const time = () => new Date().toISOString();
