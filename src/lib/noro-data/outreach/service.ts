import { createHash, randomUUID } from "node:crypto";
import type { NoroDataStore } from "../store";
import { listCampaigns, type CampaignRecord } from "../gtm";
import { getOwnedCorpus } from "../owned-network/corpus";
import { listPeople } from "../owned-network/people";
import { storedLeadPeople } from "../leads/discover";
import { licenseForProvider } from "../licensing";
import { assertNotSuppressedForSend, isEmailSuppressed, createUnsubscribeToken, buildUnsubscribeUrl, suppressEmail, getSuppression } from "../unsubscribe";
import { appendBehavior } from "../behavior-events";
import { OutreachRepository } from "./repository";
import { contactUsable } from "./contact-retention";
import type { OutreachMessage, OutreachState, OutreachTarget, OutreachEvent, OutreachReadiness, OutreachTransport } from "./types";
export const digest = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const validEmail = (value: string) => /^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(value) && value.length <= 254;
const content = (m: OutreachMessage) => ({ id:m.id,campaignId:m.campaignId,recipient:m.recipient,subject:m.subject,body:m.body,sender:m.sender,target:m.target,evidence:m.evidence,step:m.step,waitHours:m.waitHours });
const campaignDigest = (c: CampaignRecord) => digest({id:c.id,listId:c.listId,steps:c.steps,timezone:c.timezone,sendWindow:c.sendWindow});
const stopped = new Set(["REPLIED", "UNSUBSCRIBED", "BOUNCED", "FAILED"]);
export class OutreachService {
  constructor(readonly store: NoroDataStore, readonly repository: OutreachRepository, readonly readiness: ()=>Promise<OutreachReadiness>, readonly transport: OutreachTransport, readonly clock: ()=>number = Date.now) {}
  private async account(accountId: string) { const a=await this.store.getAccount(accountId); if(!a)throw Error("unauthorized");if(a.killSwitch||await this.store.isKilled("global")||await this.store.isKilled("outreach"))throw Error("outreach_paused");return a; }
  private async campaign(accountId:string,id:string) { await this.account(accountId);const c=(await listCampaigns(this.store,accountId)).find(c=>c.id===id&&c.accountId===accountId);if(!c)throw Error("campaign_not_found");return c; }
  async target(accountId:string,campaign:CampaignRecord,companyId:string,personId:string):Promise<OutreachTarget> {
    const list=(await this.store.listSavedLists(accountId,"leads")).find(l=>l.id===campaign.listId);
    if(!list || !list.items.some(i=>i.entityId===companyId || i.payload.companyId===companyId))throw Error("lead_not_in_owned_list");
    const company=getOwnedCorpus().listCompanies().find(c=>c.id===companyId);
    if(!company)throw Error("identity_unresolved");
    const person=storedLeadPeople(company).find(p=>p.id===personId&&p.companyId===companyId);
    if(!person||!person.email||!validEmail(person.email))throw Error("contact_unresolved_or_invalid");
    const lic=licenseForProvider(person.source), date=Date.parse(person.freshness??"");
    if(!person.provenance || !person.freshness || !Number.isFinite(date) || date>this.clock() || lic.storagePolicy==="do_not_store" || lic.storagePolicy==="ttl_cache_noro_owned"&&this.clock()-date>lic.permittedTtlSeconds*1000)throw Error("contact_evidence_unavailable_or_expired");
    const sourcedPerson=listPeople().find(p=>p.id===personId&&p.companyId===companyId&&p.sourceId===person.source);
    return {companyId,personId,email:person.email.toLowerCase(),name:person.name,companyName:company.name,title:person.title,source:person.source,provenance:person.provenance,confidence:sourcedPerson?.confidence??person.confidence,freshness:person.freshness};
  }
  private event(state:OutreachState,m:OutreachMessage,kind:OutreachEvent["kind"],eventId:string=randomUUID(),source="noro-outreach",at=new Date(this.clock()).toISOString()) {
    if(state.events.some(e=>e.eventId===eventId))return;
    state.events.push({id:randomUUID(),eventId,accountId:m.accountId,campaignId:m.campaignId,messageId:m.id,contactId:m.contactId,companyId:m.companyId,evidenceHash:digest(m.evidence),kind,at,source,providerId:m.providerId});
  }
  private async telemetry(accountId:string) {
    const state=await this.repository.read(accountId);
    // Existing telemetry is an outbox projection. The durable outreach ledger is authoritative and IDs permit downstream deduplication.
    const pending=state.events.filter(e=>!e.source.endsWith(":telemetry"));
    for(const r of (state.smartleadReceipts??[]).filter(r=>r.eventType==="CAMPAIGN_STATUS_CHANGED"&&!r.telemetryAt)) {
      try {await appendBehavior([{timestamp:r.observedAt,visitorId:null,sessionId:null,accountId,event:"OUTREACH_CAMPAIGN_STATUS_CHANGED",path:"/data/leads",product:"leads",metadata:{action:"outreach",campaignId:r.campaignId,eventId:r.eventId}}]);}catch{return;}
      await this.repository.transaction(accountId,async s=>{const row=s.smartleadReceipts?.find(v=>v.eventId===r.eventId);if(row)row.telemetryAt=new Date(this.clock()).toISOString();});
    }
    for(const e of pending) {
      try { await appendBehavior([{timestamp:e.at,visitorId:null,sessionId:null,accountId,event:e.kind as import("../behavior-events").BehaviorName,path:"/data/leads",product:"leads",metadata:{action:"outreach",campaignId:e.campaignId,companyId:e.companyId,personId:e.contactId,messageId:e.messageId,evidenceHash:e.evidenceHash,eventId:e.id}}]); } catch { return; }
      await this.repository.transaction(accountId,async s=>{const row=s.events.find(v=>v.id===e.id);if(row)row.source += ":telemetry";});
    }
  }
  async targets(accountId:string,campaignId:string) {
    const c=await this.campaign(accountId,campaignId),list=(await this.store.listSavedLists(accountId,"leads")).find(l=>l.id===c.listId);
    if(!list)return [];
    const companies=getOwnedCorpus().listCompanies().filter(c=>list.items.some(i=>i.entityId===c.id||i.payload.companyId===c.id));
    const result:OutreachTarget[]=[];
    for(const company of companies)for(const person of storedLeadPeople(company)) {try{result.push(await this.target(accountId,c,company.id,person.id));}catch{ /* unresolved or expired contacts remain unavailable */ }}
    return result.slice(0,100);
  }
  async draft(accountId:string,input:{campaignId:string;companyId:string;personId:string}) {
    const c=await this.campaign(accountId,input.campaignId),target=await this.target(accountId,c,input.companyId,input.personId),r=await this.readiness();
    const result=await this.repository.transaction(accountId,async state=>{
      const prior=state.messages.filter(m=>m.campaignId===c.id&&m.contactId===target.personId);
      if(prior.length)return prior;
      if(state.messages.some(m=>m.campaignId===c.id&&m.recipient===target.email))throw Error("duplicate_recipient");
      const emails=c.steps.filter(s=>s.type==="email");if(!emails.length||emails.length>3)throw Error("sequence_limit");
      const first=target.name.split(/\s+/)[0],evidence={person:target.provenance,company:getOwnedCorpus().listCompanies().find(v=>v.id===target.companyId)?.sourceProvenance??[]};
      const personalizationStatus=Array.isArray(evidence.company)&&evidence.company.length?"EVIDENCE_BACKED" as const:"LIMITED" as const;
      let emailIndex=0,wait=0;const created:OutreachMessage[]=[];
      for(const step of c.steps) {
        if(step.type==="wait"){if(!Number.isFinite(step.waitHours)||step.waitHours<1||step.waitHours>720)throw Error("invalid_wait");wait+=step.waitHours;continue;}
        const interpolate=(s:string)=>s.replace(/\{\{company\}\}/g,target.companyName).replace(/\{\{first_name\}\}/g,first);
        const subject=interpolate(step.subject.trim() || `${emailIndex?"Following up":"Introduction"} · ${target.companyName}`);
        const body=interpolate(step.body.trim() || `Hi ${first},\n\n${emailIndex?"Following up on my introduction.":`I found ${target.companyName} in NORO's stored records.`}\n\nWould a short conversation be useful?`);
        if(!subject||/[\r\n]/.test(subject)||subject.length>200||body.length>10000||/\{\{/.test(subject+body))throw Error("invalid_draft");
        if(emailIndex&&wait<1)throw Error("followup_wait_required");
        const id=randomUUID(),m:OutreachMessage={id,accountId,campaignId:c.id,contactId:target.personId,companyId:target.companyId,step:emailIndex++,waitHours:wait,subject,body,sender:r.from,recipient:target.email,target,evidence,personalizationStatus:step.body.trim()?"LIMITED":personalizationStatus,explanation:step.body.trim()?"User-authored template with sourced name/company merge fields; additional claims require user review.":"Evidence template uses only the stored person's name and company identity; no AI-generated facts or activity.",status:"DRAFT",createdAt:new Date(this.clock()).toISOString(),approvalId:null,scheduledAt:null,attempt:0,idempotencyKey:`outreach/${accountId}/${id}`,providerId:null,sendingAt:null,sentAt:null,lastError:null,unsubscribeToken:null,wireBody:null,replyAddress:null,conversationId:randomUUID()};
        wait=0;state.messages.push(m);created.push(m);this.event(state,m,"OUTREACH_DRAFT_CREATED");
      }return created;
    });await this.telemetry(accountId);return result;
  }
  async approve(accountId:string,campaignId:string,messageIds:string[],authorizeSend:boolean) {
    const c=await this.campaign(accountId,campaignId);
    if(authorizeSend!==true||!messageIds.length||new Set(messageIds).size!==messageIds.length)throw Error("explicit_approval_required");
    const result=await this.repository.transaction(accountId,async s=>{
      const messages=messageIds.map(id=>s.messages.find(m=>m.id===id&&m.campaignId===campaignId&&m.accountId===accountId));
      if(messages.some(m=>!m||m.status!=="DRAFT"))throw Error("draft_not_found_or_not_draft");
      const selected=messages as OutreachMessage[];
      if(selected.some(m=>!contactUsable(m)))throw Error("contact_expired_refresh_required");
      if(new Set(selected.map(m=>m.recipient)).size>10||selected.length>30)throw Error("approval_batch_limit");
      for(const m of selected)if(m.step>0&&!selected.some(p=>p.contactId===m.contactId&&p.step===m.step-1))throw Error("sequence_approval_incomplete");
      const a={id:randomUUID(),campaignId,accountId,messageIds,digest:digest(selected.map(content)),campaignDigest:campaignDigest(c),approvedAt:new Date(this.clock()).toISOString(),authorizeSend:true as const};
      s.approvals.push(a);for(const m of selected){m.status="APPROVED";m.approvalId=a.id;this.event(s,m,"OUTREACH_APPROVED");}return a;
    });await this.telemetry(accountId);return result;
  }
  async queue(accountId:string,campaignId:string,approvalId:string,scheduledAt:string) {
    const c=await this.campaign(accountId,campaignId),time=Date.parse(scheduledAt);
    if(!Number.isFinite(time)||time<this.clock()-60000||time>this.clock()+30*86400000)throw Error("invalid_schedule");
    const result=await this.repository.transaction(accountId,async s=>{
      const a=s.approvals.find(a=>a.id===approvalId&&a.accountId===accountId&&a.campaignId===campaignId);
      if(!a)throw Error("approval_required");
      const messages=a.messageIds.map(id=>s.messages.find(m=>m.id===id)!);
      if(a.campaignDigest!==campaignDigest(c)||a.digest!==digest(messages.map(content)))throw Error("approval_stale");
      for(const m of messages){if(m.status!=="APPROVED")continue;m.status="QUEUED";m.scheduledAt=m.step===0?scheduledAt:null;this.event(s,m,"OUTREACH_SEND_REQUESTED");}
      return messages;
    });await this.telemetry(accountId);return result;
  }
  private async syncUnsubscribes(accountId:string) {
    const state=await this.repository.read(accountId);
    for(const m of state.messages.filter(m=>m.providerId&&m.unsubscribeToken)) {
      const suppression=await getSuppression(accountId,m.recipient);
      if(suppression?.source=== "unsubscribe_link" && suppression.reason=== "unsubscribed" && (!suppression.campaignId || suppression.campaignId===m.campaignId))
        await this.feedback(accountId,{messageId:m.id,eventId:`unsubscribe/${m.id}/${suppression.suppressedAt}`,kind:"OUTREACH_UNSUBSCRIBED",source:"unsubscribe_verified",at:suppression.suppressedAt});
    }
  }
  async runOne(accountId:string) {
    await this.account(accountId);await this.syncUnsubscribes(accountId);const r=await this.readiness();
    if(!r.enabled||!r.providerUseAllowed||r.blockers.length||!r.from||!r.postalAddress||!r.senderVerified||!r.spf||!r.dkim||!r.dmarc||!r.unsubscribeReady||!r.suppressionReady||!r.durable||!Number.isFinite(Date.parse(r.checkedAt))||this.clock()-Date.parse(r.checkedAt)>3600000||Date.parse(r.checkedAt)>this.clock())return {ok:false,code:"outreach_disabled",blockers:r.blockers};
    if(await this.store.hitRateLimit(`outreach-send:${accountId}`,2))return {ok:false,code:"rate_limited"};
    const result=await this.repository.transaction(accountId,async(s,checkpoint)=>{
      if(new Set(s.events.filter(e=>e.kind==="OUTREACH_SENT"&&Date.parse(e.at)>this.clock()-86400000).map(e=>e.messageId)).size>=10)return {ok:false,code:"daily_send_limit"};
      const m=s.messages.filter(m=>m.provider!=="smartlead"&&m.status==="QUEUED"&&m.scheduledAt&&Date.parse(m.scheduledAt)<=this.clock()).sort((a,b)=>a.scheduledAt!.localeCompare(b.scheduledAt!))[0];
      if(!m)return {ok:true,sent:false};
      if(!contactUsable(m)){m.status="FAILED";m.lastError="contact_expired";return {ok:false,code:"contact_expired"};}
      const stop=(status:OutreachMessage["status"],code:string)=>{m.status=status;m.lastError=code;this.event(s,m,status==="UNSUBSCRIBED"?"OUTREACH_UNSUBSCRIBED":"OUTREACH_FAILED");return {ok:false,code};};
      const siblings=s.messages.filter(p=>p.campaignId===m.campaignId&&p.contactId===m.contactId);
      if(s.disabledCampaigns.includes(m.campaignId)||siblings.some(p=>stopped.has(p.status)))return stop("FAILED","sequence_stopped");
      const c=await this.campaign(accountId,m.campaignId),a=s.approvals.find(a=>a.id===m.approvalId);
      if(!a||a.campaignDigest!==campaignDigest(c)||a.digest!==digest(a.messageIds.map(id=>content(s.messages.find(v=>v.id===id)!))))return stop("FAILED","approval_stale");
      let current:OutreachTarget;try{current=await this.target(accountId,c,m.companyId,m.contactId);}catch{return stop("FAILED","contact_deleted_or_expired");}
      if(digest(current)!==digest(m.target)||m.sender!==r.from)return stop("FAILED","contact_or_sender_changed");
      if(!validEmail(m.recipient))return stop("FAILED","invalid_recipient");
      if(s.suppressions.some(v=>v.email===m.recipient&&(!v.campaignId||v.campaignId===m.campaignId))||!(await assertNotSuppressedForSend(accountId,m.recipient)).ok||await isEmailSuppressed("*",m.recipient))return stop("FAILED","recipient_suppressed");
      if(m.step>0&&!siblings.some(p=>p.step===m.step-1&&["SENT","DELIVERED"].includes(p.status)))return stop("FAILED","previous_email_not_sent");
      if(s.messages.some(p=>p.id!==m.id&&p.campaignId===m.campaignId&&p.recipient===m.recipient&&p.step===m.step&&p.providerId))return stop("FAILED","duplicate_recipient");
      if(m.step===0&&s.messages.some(p=>p.id!==m.id&&p.campaignId!==m.campaignId&&p.recipient===m.recipient&&p.sentAt&&this.clock()-Date.parse(p.sentAt)<86400000))return stop("FAILED","duplicate_recipient_recent_campaign");
      if(m.attempt>=3||m.sendingAt&&this.clock()-Date.parse(m.sendingAt)>=23*3600000)return stop("FAILED","retry_window_expired");
      if(!m.unsubscribeToken){const u=await createUnsubscribeToken({accountId,email:m.recipient,campaignId:m.campaignId});m.unsubscribeToken=u.token;}
      if(!m.wireBody)m.wireBody=`${m.body}\n\n${r.postalAddress}\nUnsubscribe: ${buildUnsubscribeUrl(r.origin,m.unsubscribeToken)}`;
      if(!m.replyAddress&&r.replyDomain&&/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(r.replyDomain))m.replyAddress=`reply+${m.id}@${r.replyDomain}`;
      m.status="SENDING";m.attempt++;m.sendingAt=m.sendingAt||new Date(this.clock()).toISOString();await checkpoint();
      let sent:Awaited<ReturnType<OutreachTransport>>;try{sent=await this.transport(m,r);}catch{sent={ok:false,code:"ambiguous_provider_failure",retryable:false,accepted:"UNKNOWN"};}
      if(sent.ok){m.status="SENT";m.providerId=sent.messageId;m.sentAt=new Date(this.clock()).toISOString();this.event(s,m,"OUTREACH_SENT");const next=siblings.find(p=>p.step===m.step+1&&p.status==="QUEUED");if(next)next.scheduledAt=new Date(this.clock()+next.waitHours*3600000).toISOString();return {ok:true,sent:true,messageId:m.id};}
      m.lastError=sent.code;if(sent.retryable&&sent.accepted===false&&m.attempt<3){m.status="QUEUED";m.scheduledAt=new Date(this.clock()+m.attempt*60000).toISOString();}else{m.status="FAILED";this.event(s,m,"OUTREACH_FAILED");}return {ok:false,code:sent.code};
    });await this.telemetry(accountId);return result;
  }
  private async applyOutcome(s:OutreachState,m:OutreachMessage,type:OutreachEvent["kind"],eventId:string,source:string,at:string) {
    const terminal=stopped.has(m.status);
      if(type==="OUTREACH_DELIVERED"&&!terminal)m.status="DELIVERED";
      if(type==="OUTREACH_REPLIED")m.status="REPLIED";
      if(type==="OUTREACH_UNSUBSCRIBED")m.status="UNSUBSCRIBED";
      if(type==="OUTREACH_BOUNCED")m.status="BOUNCED";
      if(type==="OUTREACH_FAILED"&&!terminal)m.status="FAILED";
      if(["OUTREACH_BOUNCED","OUTREACH_UNSUBSCRIBED"].includes(type)){s.suppressions.push({email:m.recipient,campaignId:null,reason:type});await suppressEmail(m.recipient,{accountId:m.accountId,reason:type,source,campaignId:m.campaignId});}
      this.event(s,m,type,eventId,source,at);
      if(stopped.has(m.status))for(const next of s.messages.filter(p=>p.campaignId===m.campaignId&&p.contactId===m.contactId&&["DRAFT","APPROVED","QUEUED"].includes(p.status))){next.status=m.status;next.lastError="sequence_stopped";}
  }
  async feedback(accountId:string,input:{messageId:string;eventId:string;kind:OutreachEvent["kind"];source:"resend_verified"|"inbound_verified"|"unsubscribe_verified"|"user_reported";at:string}) {
    await this.account(accountId);if(!input.eventId||!Number.isFinite(Date.parse(input.at))||Date.parse(input.at)>this.clock()+60000)throw Error("invalid_event");
    const result=await this.repository.transaction(accountId,async s=>{
      if(s.events.some(e=>e.eventId===input.eventId))return {duplicate:true};
      const m=s.messages.find(m=>m.id===input.messageId&&m.accountId===accountId);if(!m||!m.providerId)throw Error("sent_message_not_found");
      const type=input.kind;
      if(type==="OUTREACH_DELIVERED"&&input.source!=="resend_verified")throw Error("verified_provider_event_required");
      if(type==="OUTREACH_REPLIED"&&input.source!=="inbound_verified"&&input.source!=="user_reported")throw Error("reply_evidence_required");
      await this.applyOutcome(s,m,type,input.eventId,input.source,input.at);
      return {duplicate:false};
    });await this.telemetry(accountId);return result;
  }
  /** Authenticated provider observations only; no remote action or send is performed. */
  async smartleadFeedback(connection:import("./smartlead").SmartleadConnection,observation:import("./smartlead").SmartleadObservation,eventId:string,payloadHash:string) {
    const campaignId=connection.campaignMap[observation.campaignId],accountId=connection.accountId;
    if(!campaignId)throw Error("smartlead_campaign_unmapped");
    if(!await this.store.getAccount(accountId))throw Error("smartlead_account_unmapped");
    const campaign=(await listCampaigns(this.store,accountId)).find(c=>c.id===campaignId&&c.accountId===accountId);
    if(!campaign)throw Error("smartlead_campaign_unmapped");
    const observedAt=new Date(this.clock()).toISOString(),at=observation.occurredAt??observedAt;
    if(Date.parse(at)>this.clock()+60000)throw Error("invalid_event_timestamp");
    const result=await this.repository.transaction(accountId,async s=>{
      const receipts=s.smartleadReceipts??(s.smartleadReceipts=[]);
      const prior=receipts.find(r=>r.connectionId===connection.id&&r.eventId===eventId);
      if(prior&&prior.payloadHash!==payloadHash)throw Error("smartlead_event_id_conflict");
      if(prior||receipts.some(r=>r.connectionId===connection.id&&r.payloadHash===payloadHash))return {duplicate:true};
      let messageId:string|null=null;
      if(observation.eventType==="CAMPAIGN_STATUS_CHANGED") {
        if(observation.campaignStatus!=="ACTIVE"&&!s.disabledCampaigns.includes(campaignId))s.disabledCampaigns.push(campaignId);
        // ACTIVE is an observation, never permission to resume NORO's queue.
      } else {
        const candidates=s.messages.filter(m=>m.accountId===accountId&&m.campaignId===campaignId&&m.recipient===observation.recipient&&(observation.sequence==null||m.step===observation.sequence-1));
        let m:OutreachMessage|undefined;
        if(observation.eventType==="LEAD_UNSUBSCRIBED"&&observation.sequence==null) {
          // Recipient-level unsubscribe correlates to the latest actually sent step; it stops the whole sequence.
          m=candidates.filter(m=>m.provider==="smartlead"&&m.sentAt).sort((a,b)=>b.sentAt!.localeCompare(a.sentAt!))[0];
        } else if(candidates.length===1)m=candidates[0];
        if(!m)throw Error("smartlead_message_unresolved");
        if(observation.occurredAt&&Date.parse(observation.occurredAt)<Date.parse(m.createdAt))throw Error("smartlead_event_predates_draft");
        const a=s.approvals.find(a=>a.id===m!.approvalId&&a.authorizeSend&&a.messageIds.includes(m!.id));
        if(!a||a.campaignDigest!==campaignDigest(campaign)||a.digest!==digest(a.messageIds.map(id=>content(s.messages.find(v=>v.id===id)!))))throw Error("smartlead_approved_message_required");
        if(m.attempt>0&&m.provider!=="smartlead"||m.status==="SENDING"||m.provider&&m.provider!=="smartlead"||m.providerId&&m.provider!=="smartlead"||m.smartleadConnectionId&&m.smartleadConnectionId!==connection.id||m.smartleadCampaignId&&m.smartleadCampaignId!==observation.campaignId)throw Error("smartlead_provider_binding_conflict");
        if(observation.sender&&m.sender?.match(/(?:<)?([^<>\s]+@[^<>\s]+)(?:>)?$/)?.[1]?.toLowerCase()!==observation.sender)throw Error("smartlead_sender_mismatch");
        const remoteId=observation.messageId?`smartlead/${connection.id}/${observation.campaignId}/${observation.messageId}`:null;
        if(remoteId&&m.providerId&&m.providerId!==remoteId)throw Error("smartlead_message_id_mismatch");
        messageId=m.id;
        for(const sibling of s.messages.filter(p=>p.campaignId===campaignId&&p.contactId===m!.contactId)) {
          if(sibling.providerId&&sibling.provider!=="smartlead"||sibling.smartleadConnectionId&&sibling.smartleadConnectionId!==connection.id)throw Error("smartlead_provider_binding_conflict");
          sibling.provider="smartlead";sibling.smartleadConnectionId=connection.id;sibling.smartleadCampaignId=observation.campaignId;
        }
        if(observation.eventType==="EMAIL_SENT") {
          if(remoteId)m.providerId=remoteId;m.sentAt=m.sentAt??at;
          if(!stopped.has(m.status))m.status="SENT";
          this.event(s,m,"OUTREACH_SENT",eventId,"smartlead_verified",at);
        } else {
          const kind=observation.eventType==="EMAIL_REPLY"?"OUTREACH_REPLIED":observation.eventType==="EMAIL_BOUNCE"?"OUTREACH_BOUNCED":"OUTREACH_UNSUBSCRIBED";
          await this.applyOutcome(s,m,kind,eventId,"smartlead_verified",at);
        }
        const recorded=s.events.find(e=>e.eventId===eventId);if(recorded){recorded.occurredAt=observation.occurredAt;recorded.observedAt=observedAt;}
      }
      receipts.push({eventId,payloadHash,connectionId:connection.id,campaignId,eventType:observation.eventType,occurredAt:observation.occurredAt,observedAt,messageId,campaignStatus:observation.campaignStatus});
      return {duplicate:false};
    });await this.telemetry(accountId);return result;
  }
  async suppress(accountId:string,email:string,campaignId:string|null) {await this.account(accountId);if(!validEmail(email))throw Error("invalid_recipient");if(campaignId)await this.campaign(accountId,campaignId);await this.repository.transaction(accountId,async s=>{s.suppressions.push({email:email.toLowerCase(),campaignId,reason:"user_suppression"});});if(!campaignId)await suppressEmail(email,{accountId,source:"outreach_user"});}
  async disable(accountId:string,campaignId:string) {await this.campaign(accountId,campaignId);await this.repository.transaction(accountId,async s=>{if(!s.disabledCampaigns.includes(campaignId))s.disabledCampaigns.push(campaignId);});}
  async analytics(accountId:string,campaignId:string) {
    await this.campaign(accountId,campaignId);await this.syncUnsubscribes(accountId);const state=await this.repository.read(accountId),messages=state.messages.filter(m=>m.campaignId===campaignId),events=state.events.filter(e=>e.campaignId===campaignId);
    const sentIds=new Set(events.filter(e=>e.kind==="OUTREACH_SENT").map(e=>e.messageId));
    const count=(kind:OutreachEvent["kind"])=>new Set(events.filter(e=>e.kind===kind&&(kind==="OUTREACH_FAILED"||sentIds.has(e.messageId))).map(e=>e.messageId)).size;
    const sent=count("OUTREACH_SENT"),delivered=count("OUTREACH_DELIVERED"),bounced=count("OUTREACH_BOUNCED"),replied=count("OUTREACH_REPLIED"),unsubscribed=count("OUTREACH_UNSUBSCRIBED"),failed=count("OUTREACH_FAILED");
    return {sent,delivered,bounced,replied,unsubscribed,failed,delivery_rate:sent?delivered/sent:null,bounce_rate:sent?bounced/sent:null,reply_rate:sent?replied/sent:null,unsubscribe_rate:sent?unsubscribed/sent:null,messages,events,campaignEvents:(state.smartleadReceipts??[]).filter(r=>r.campaignId===campaignId&&r.eventType==="CAMPAIGN_STATUS_CHANGED").map(({payloadHash,...r})=>r),provenance:events.map(e=>({messageId:e.messageId,source:e.source,observedAt:e.at,evidenceHash:e.evidenceHash})),definition:"Distinct messages with observed events. User-reported replies retain that source. No business conversion or inferred delivery."};
  }
}
