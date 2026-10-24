import { Resend } from "resend";
import type { OutreachService } from "./service";
import type { OutreachEvent } from "./types";
export async function handleResendOutreachWebhook(service:OutreachService,raw:string,headers:{id:string;timestamp:string;signature:string},env:NodeJS.ProcessEnv=process.env) {
  if(!env.RESEND_WEBHOOK_SECRET)return {status:503,body:{ok:false,code:"resend_webhook_unconfigured"}};
  let event:ReturnType<Resend["webhooks"]["verify"]>;
  try {event=new Resend(env.RESEND_API_KEY||"webhook-verification-only").webhooks.verify({payload:raw,headers,webhookSecret:env.RESEND_WEBHOOK_SECRET});}catch{return {status:401,body:{ok:false,code:"invalid_webhook_signature"}};}
  const at=event.created_at;
  const mapping:Record<string,OutreachEvent["kind"]>={"email.sent":"OUTREACH_SENT","email.delivered":"OUTREACH_DELIVERED","email.bounced":"OUTREACH_BOUNCED","email.failed":"OUTREACH_FAILED","email.complained":"OUTREACH_FAILED","email.suppressed":"OUTREACH_FAILED","email.opened":"OUTREACH_OPENED","email.clicked":"OUTREACH_CLICKED"};
  try {
    if(event.type==="email.received") {
      const domain=env.NORO_OUTREACH_REPLY_DOMAIN?.trim();
      if(!domain||!env.RESEND_API_KEY)return {status:200,body:{ok:true,ignored:true,reason:"inbound_reply_path_unconfigured"}};
      const recipient=event.data.to.find(v=>v.endsWith(`@${domain}`)&&/^reply\+[a-f0-9-]{36}@/.test(v));
      if(!recipient)return {status:200,body:{ok:true,ignored:true}};
      const m=await service.repository.locate({messageId:recipient.split("@")[0].slice(6)});
      if(!m||m.replyAddress!==recipient)return {status:200,body:{ok:true,ignored:true}};
      const received=await new Resend(env.RESEND_API_KEY).emails.receiving.get(event.data.email_id);
      if(received.error||!received.data)return {status:503,body:{ok:false,code:"inbound_headers_unavailable"}};
      const actual=received.data,from=actual.from.match(/(?:<)?([^<>\s]+@[^<>\s]+)(?:>)?$/)?.[1]?.toLowerCase();
      const refs=Object.entries(actual.headers??{}).filter(([k])=>["in-reply-to","references"].includes(k.toLowerCase())).map(([,v])=>v).join(" ");
      if(from!==m.recipient||!refs.includes(`<${m.id}@n0ro.com>`))return {status:200,body:{ok:true,ignored:true,reason:"reply_not_correlated"}};
      await service.feedback(m.accountId,{messageId:m.id,eventId:headers.id,kind:"OUTREACH_REPLIED",source:"inbound_verified",at});
      return {status:200,body:{ok:true}};
    }
    const kind=mapping[event.type];if(!kind||!("email_id" in event.data))return {status:200,body:{ok:true,ignored:true}};
    if((kind==="OUTREACH_OPENED"||kind==="OUTREACH_CLICKED")) {
      const r=await service.readiness();if(kind==="OUTREACH_OPENED"?!r.openTracking:!r.clickTracking)return {status:200,body:{ok:true,ignored:true,reason:"tracking_not_enabled"}};
    }
    const m=await service.repository.locate({providerId:String(event.data.email_id)});
    // Unknown or racing events are retried rather than acknowledged as processed.
    if(!m)return {status:503,body:{ok:false,code:"outreach_message_not_correlated"}};
    if(event.type==="email.complained"||event.type==="email.suppressed")await service.suppress(m.accountId,m.recipient,null);
    await service.feedback(m.accountId,{messageId:m.id,eventId:headers.id,kind,source:"resend_verified",at});return {status:200,body:{ok:true}};
  }catch{return {status:503,body:{ok:false,code:"outreach_event_retry_required"}};}
}
