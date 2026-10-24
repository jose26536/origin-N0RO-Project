import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {planWikidataPeople} from './wikidata-people';

// TEST ONLY: Wikidata-shaped responses with QIDs above the live Wikidata range; no network.
const item=(id:string,extra:Record<string,unknown>={})=>({mainsnak:{datavalue:{value:{id}}},rank:'normal',...extra});
const site=(url:string,rank='normal')=>({mainsnak:{datavalue:{value:url}},rank});
const org={labels:{en:{value:'TEST ONLY Org'}},claims:{P31:[item('Q4830453')],P856:[site('https://www.test-only-org.invalid/')],P169:[item('Q9990000002'),item('Q9990000003',{qualifiers:{P582:[{}]}})],P112:[item('Q9990000004'),item('Q9990000005'),item('Q9990000006',{rank:'deprecated'}),item('Q9990000007')]}};
const people:Record<string,unknown>={Q9990000002:{claims:{P31:[item('Q5')]}},Q9990000004:{claims:{P31:[item('Q5')],P570:[{rank:'normal'}]}},Q9990000005:{claims:{P31:[item('Q5')]}},Q9990000007:{claims:{P31:[item('Q4830453')]}}};
const names:Record<string,string>={Q9990000002:'Test Only Chief',Q9990000005:'Test Only Founder'};

function fakeWikidata(bindings:Record<string,string[]>,organization:unknown=org){
 const urls:string[]=[];
 const fetchImpl=async(url:string)=>{urls.push(url);const u=new URL(url),json=(body:unknown)=>new Response(JSON.stringify(body),{status:200});
  if(u.hostname==='query.wikidata.org'){const q=u.searchParams.get('query')??'';const hits=Object.entries(bindings).filter(([d])=>q.includes(`<https://${d}>`)).flatMap(([,ids])=>ids);return json({head:{vars:['item']},results:{bindings:hits.map(id=>({item:{type:'uri',value:`http://www.wikidata.org/entity/${id}`}}))}});}
  const ids=(u.searchParams.get('ids')??'').split('|'),props=u.searchParams.get('props');
  if(props==='labels|claims')return json({entities:{[ids[0]]:organization}});
  if(props==='claims')return json({entities:Object.fromEntries(ids.filter(id=>people[id]).map(id=>[id,people[id]]))});
  if(props==='labels')return json({entities:{[ids[0]]:{labels:names[ids[0]]?{en:{language:'en',value:names[ids[0]]}}:{}}}});
  return new Response('unexpected',{status:500});};
 return {fetchImpl,urls};
}

test('TEST ONLY Wikidata planner keeps only current, living, human CEOs and founders linked by the exact official website',async()=>{
 const {fetchImpl,urls}=fakeWikidata({'test-only-org.invalid':['Q9990000001']});
 const plan=await planWikidataPeople('https://Test-Only-Org.invalid/shop',{fetchImpl,maxPeople:5});
 assert.equal(plan.status,'FOUND');assert.equal(plan.wikidataId,'Q9990000001');assert.equal(plan.domain,'test-only-org.invalid');
 assert.deepEqual(plan.people.map(p=>[p.qid,p.name,p.role,p.personId]),[['Q9990000002','Test Only Chief','CEO','person:wikidata:Q9990000002'],['Q9990000005','Test Only Founder','Founder','person:wikidata:Q9990000005']]);
 assert.deepEqual(plan.skipped,[{qid:'Q9990000004',reason:'deceased'},{qid:'Q9990000007',reason:'not_a_human'}]);
 for(const p of plan.people){assert.deepEqual(Object.keys(JSON.parse(p.rawBody).entities[p.qid]),['labels']);assert.equal(p.evidenceIds.length,2);}
 for(const e of plan.evidence)assert.match(e.contentHash,/^[a-f0-9]{64}$/);
 assert.equal(plan.organization!.contentHash,createHash('sha256').update(plan.organization!.rawBody).digest('hex'));
 assert.equal(plan.companyLinkEvidenceIds.length,2);
 assert.ok(urls.every(u=>!u.includes('wbsearchentities')&&!/search=/.test(u)),'no name search');
 assert.ok(urls.every(u=>/^https:\/\/(query|www)\.wikidata\.org\//.test(u)));
});

test('TEST ONLY Wikidata planner refuses ambiguous, missing, mismatched and person-shaped matches',async()=>{
 assert.equal((await planWikidataPeople('test-only-org.invalid',{fetchImpl:fakeWikidata({'test-only-org.invalid':['Q9990000001','Q9990000008']}).fetchImpl})).status,'AMBIGUOUS');
 const missing=await planWikidataPeople('test-only-other.invalid',{fetchImpl:fakeWikidata({}).fetchImpl});
 assert.deepEqual([missing.status,missing.people,missing.organization],['NOT_FOUND',[],null]);
 const mismatch=await planWikidataPeople('test-only-org.invalid',{fetchImpl:fakeWikidata({'test-only-org.invalid':['Q9990000001']},{...org,claims:{...org.claims,P856:[site('https://test-only-elsewhere.invalid'),site('https://test-only-org.invalid','deprecated')]}}).fetchImpl});
 assert.deepEqual([mismatch.status,mismatch.organization,mismatch.people],['WEBSITE_MISMATCH',null,[]]);
 const human=await planWikidataPeople('test-only-org.invalid',{fetchImpl:fakeWikidata({'test-only-org.invalid':['Q9990000001']},{...org,claims:{...org.claims,P31:[item('Q5')]}}).fetchImpl});
 assert.equal(human.status,'WEBSITE_MISMATCH');
 const nobody=await planWikidataPeople('test-only-org.invalid',{fetchImpl:fakeWikidata({'test-only-org.invalid':['Q9990000001']},{...org,claims:{P856:org.claims.P856,P169:[item('Q9990000003',{qualifiers:{P582:[{}]}})]}}).fetchImpl});
 assert.deepEqual([nobody.status,nobody.people],['NO_CURRENT_DECISION_MAKERS',[]]);
 await assert.rejects(planWikidataPeople('http://user:pw@test-only-org.invalid',{fetchImpl:fakeWikidata({}).fetchImpl}),/Invalid public domain/);
});
