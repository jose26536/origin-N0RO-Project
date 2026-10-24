import { OutreachRepository } from "./repository";
/** Account-owned operational evidence; never promoted into the shared company graph or buying-intent signals. */
export async function outreachCompanyIntelligence(accountId:string,companyId:string,repository=new OutreachRepository()) {
  if(!accountId)throw Error("unauthorized");
  const state=await repository.read(accountId),events=state.events.filter(e=>e.accountId===accountId&&e.companyId===companyId);
  const sent=new Set(events.filter(e=>e.kind==="OUTREACH_SENT").map(e=>e.messageId));
  const outcomes=events.filter(e=>sent.has(e.messageId)&&["OUTREACH_SENT","OUTREACH_DELIVERED","OUTREACH_BOUNCED","OUTREACH_REPLIED","OUTREACH_UNSUBSCRIBED","OUTREACH_FAILED"].includes(e.kind));
  return {companyId,scope:"ACCOUNT_OUTREACH",STATUS:outcomes.length?"AVAILABLE":"BLOCKED",observations:outcomes,confidence:null,
    provenance:outcomes.map(e=>({source:e.source,eventId:e.eventId,campaignId:e.campaignId,contactId:e.contactId,evidenceHash:e.evidenceHash,observedAt:e.at})),
    freshness:{observedAt:outcomes.map(e=>e.at).sort().at(-1)??null},
    explanation:"Observed events from this account's outreach only. Delivery, a reply or an unsubscribe is not a verified company fact, conversion, or buying intent."};
}
