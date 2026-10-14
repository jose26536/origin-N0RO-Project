import assert from "node:assert/strict";
import { it } from "node:test";
import { createYoutubeProvider, YOUTUBE_QUOTA } from "./providers/youtube";
import { flattenNormalized } from "./router";
import { normalizeSocialProfile, normalizeSocialPost, socialSignals } from "./social";
import { withNoroCoreResponse } from "./response";
import { historicalTrackingAllowed } from "./intelligence";
import { SOURCE_LICENSES } from "./licensing";
import { capabilityByPath } from "./catalog";
// Synthetic provider responses only; never loaded into runtime configuration or sent upstream.
const observedAt = "2026-10-01T00:00:00.000Z";
const ctx = {network:"youtube" as const,provider:"youtube",observedAt,provenance:{sourceId:"youtube",fixture:true},fixture:true};
function fixtureProvider() {
 const calls: string[]=[];
 const provider=createYoutubeProvider({apiKey:"test-only-not-a-real-credential",fetchImpl:async (url)=>{
  const u=new URL(url);calls.push(u.pathname);
  const snippet={title:"Fixture",channelId:"channel_fixture",publishedAt:observedAt,customUrl:"@fixture",channelTitle:"Fixture"};
  if(u.pathname.endsWith("/search"))return Response.json({items:[{id:{videoId:"video_fixture"},snippet}]});
  if(u.pathname.endsWith("/commentThreads"))return Response.json({items:[{id:"thread_fixture",snippet:{topLevelComment:{id:"comment_fixture",snippet:{authorDisplayName:"Fixture",textDisplay:"fixture only",publishedAt:observedAt,likeCount:2}}}}]});
  if(u.pathname.endsWith("/playlistItems"))return Response.json({items:[{id:"item_fixture",snippet:{...snippet,resourceId:{videoId:"video_fixture"}},contentDetails:{videoId:"video_fixture"}}]});
  return Response.json({items:[{id:u.searchParams.get("id")||"channel_fixture",snippet,statistics:{subscriberCount:"12",videoCount:"3",viewCount:"42",likeCount:"5",commentCount:"2"},contentDetails:{duration:"PT1M",itemCount:1}}]});
 }});return {provider,calls};
}
for(const action of ["search","video","channel","comments","playlist"] as const) it(`existing YouTube ${action} adapter returns sourced fields and tracks zero-cost quota`,async()=>{
 const {provider,calls}=fixtureProvider();const r=await provider.fetch({action,q:"fixture",id:action==="playlist"?"playlist_fixture":"video_fixture",videoId:"video_fixture",maxResults:1});assert.equal(r.ok,true);if(!r.ok)return;assert.equal(r.costUsd,0);assert.equal(r.quotaUnits,YOUTUBE_QUOTA[action].units);assert.equal(calls.length,action==="playlist"?2:1);assert.equal(flattenNormalized(r).data.source,"YouTube");assert.equal(JSON.stringify(r).includes("test-only-not-a-real-credential"),false);
});
it("existing channel normalization preserves sourced counts, provenance and unknown identity",async()=>{const {provider}=fixtureProvider();const r=await provider.fetch({action:"channel",id:"channel_fixture"});assert.equal(r.ok,true);if(!r.ok)return;const p=normalizeSocialProfile(flattenNormalized(r).data,ctx,Date.parse(observedAt));assert.equal(p.profileId,"channel_fixture");assert.equal(p.followers,12);assert.equal(p.postCount,3);assert.equal(p.verified,null);assert.equal(p.confidence,null);assert.equal(p.companyId,null);assert.deepEqual(p.provenance,ctx.provenance);});
it("existing video projection preserves engagement without copied content",async()=>{const {provider}=fixtureProvider();const r=await provider.fetch({action:"video",id:"video_fixture"});if(!r.ok)throw Error(r.code);const p=normalizeSocialPost(flattenNormalized(r).data,ctx,Date.parse(observedAt));assert.equal(p.postId,"video_fixture");assert.equal(p.author,"channel_fixture");assert.equal(p.engagement.views,42);assert.equal(p.engagement.likes,5);assert.equal(p.engagement.comments,2);assert.equal("description" in p,false);assert.equal(p.contentReference,p.url);});
it("canonical YouTube response preserves request, attribution, freshness and quota",async()=>{const {provider}=fixtureProvider();const r=await provider.fetch({action:"video",id:"video_fixture"});if(!r.ok)throw Error(r.code);const flat=flattenNormalized(r);const b=withNoroCoreResponse({ok:true,requestId:"readiness",capability:"youtube.video",data:flat.data,fieldProvenance:flat.fieldProvenance,meta:{provider:"youtube",fetchedAt:observedAt,providerUnits:r.quotaUnits,creditsCharged:1}});assert.equal(b.canonical.metadata.requestId,"readiness");assert.equal(b.canonical.quota.providerUnits,1);assert.equal((b.canonical.data as any).social.post.observedAt,observedAt);assert.match((b.canonical.data as any).attribution,/YouTube/);});
it("missing credentials block without an upstream call",async()=>{let calls=0;const p=createYoutubeProvider({apiKey:null,fetchImpl:async()=>{calls++;throw Error("must not call");}});const r=await p.fetch({action:"channel",id:"fixture"});assert.equal(r.ok,false);if(!r.ok)assert.equal(r.code,"provider_unconfigured");assert.equal(calls,0);});
it("provider restrictions prevent derived history and signal scoring",()=>{assert.equal(historicalTrackingAllowed("youtube"),false);assert.equal(SOURCE_LICENSES.youtube.derivativeNormalizedPermitted,false);assert.equal(SOURCE_LICENSES.youtube.redistributionPermitted,false);assert.deepEqual(socialSignals([],[]),[]);});
it("cache TTL stays inside source retention bounds",()=>{for(const action of ["search","video","channel","comments","playlist"]){const c=capabilityByPath("youtube",action)!;assert.ok(c.cacheTtlSeconds>0&&c.cacheTtlSeconds<=SOURCE_LICENSES.youtube.permittedTtlSeconds);assert.equal(c.commerciallyRedistributable,false);}});
it("invalid-key and quota errors do not claim LIVE or leak provider credentials",async()=>{for(const reason of ["keyInvalid","quotaExceeded"]){const p=createYoutubeProvider({apiKey:"test-only-not-a-real-credential",fetchImpl:async()=>Response.json({error:{errors:[{reason}]}},{status:403})});const r=await p.fetch({action:"channel",id:"fixture"});assert.equal(r.ok,false);if(!r.ok)assert.equal(r.code,reason==="keyInvalid"?"invalid_credential":"provider_quota_exceeded");assert.equal(JSON.stringify(r).includes("test-only-not-a-real-credential"),false);}});
