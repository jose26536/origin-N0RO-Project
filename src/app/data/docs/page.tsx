import Link from "next/link";
import { NdCode } from "@/components/noro-data/ui";
export const metadata = { title: "NORO API docs — company data quickstart", description: "Create a key and search company data with curl, JavaScript or Python. Authentication, errors and trial request limits.", alternates: { canonical: "https://n0ro.com/data/docs" } };
const endpoint = "https://n0ro.com/api/v1/noro-data/companies/search";
export default function Docs() {
 return <article className="mx-auto max-w-4xl space-y-10 px-5 py-12 text-stone-300"><header><p className="text-sm text-violet-300">NORO API</p><h1 className="mt-3 text-4xl font-semibold text-white">Your first company request</h1><p className="mt-4">Company records with source provenance, confidence and observation dates. Coverage varies; missing values remain unknown.</p></header>
 <section id="quickstart"><h2 className="text-2xl text-white">Quickstart</h2><ol className="mt-4 list-decimal space-y-2 pl-5"><li><Link href="/data/billing?product=api#api" className="text-violet-300">Create an account and start the card-required 2-day API trial: $0 today, then $59 every month automatically unless canceled before trial end.</Link></li><li>Open <Link href="/data/api?tab=keys#workspace" className="text-violet-300">API keys</Link> and click Issue key. Copy the secret immediately.</li><li>Set NORO_API_KEY in your server environment, then run an example below.</li><li>Inspect data, source and provenance; a successful empty result means no stored match.</li></ol></section>
 <section id="authentication"><h2 className="text-2xl text-white">Authentication</h2><NdCode>{"Authorization: Bearer noro_YOUR_KEY"}</NdCode><p className="mt-3">Keep keys on your server. Never put them in public frontend code or source control. Keys can be revoked or rotated in your account.</p></section>
 <section><h2 className="mb-4 text-2xl text-white">curl</h2><NdCode>{String.raw`curl --fail-with-body '${endpoint}' \
  -H "Authorization: Bearer $NORO_API_KEY" \
  -H 'Content-Type: application/json' \
  -d '{"q":"Microsoft","limit":5,"storeOnly":true}'`}</NdCode></section>
 <section><h2 className="mb-4 text-2xl text-white">JavaScript (server)</h2><NdCode>{`const response = await fetch("${endpoint}", {
  method: "POST",
  headers: {
    Authorization: "Bearer " + process.env.NORO_API_KEY,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({ q: "Microsoft", limit: 5, storeOnly: true }),
});
const result = await response.json();
if (!response.ok || !result.ok) throw new Error(result.message || result.code);
console.log(result.data);`}</NdCode></section>
 <section><h2 className="mb-4 text-2xl text-white">Python (standard library)</h2><NdCode>{`import json, os, urllib.request
request = urllib.request.Request(
    "${endpoint}",
    data=json.dumps({"q": "Microsoft", "limit": 5, "storeOnly": True}).encode(),
    headers={"Authorization": "Bearer " + os.environ["NORO_API_KEY"],
             "Content-Type": "application/json"},
)
with urllib.request.urlopen(request, timeout=30) as response:
    result = json.load(response)
    if not result.get("ok"):
        raise RuntimeError(result.get("message", result.get("code")))
    print(result["data"])`}</NdCode></section>
 <section id="limits"><h2 className="text-2xl text-white">Usage and limits</h2><p className="mt-4">Trial: 100 API requests after completing card-required Stripe Checkout; trial lasts 2 days. The company search limit is 20 requests per minute per key. The workspace shows USED / LIMIT / REMAINING. Requests admitted after authentication and rate-limit checks count toward the allowance, including empty results. Replayed successful idempotent requests do not count again.</p><p className="mt-3">Launch plan: $59/month for 5,000 requests/month. Stripe automatically starts monthly billing after the 2-day trial unless you cancel before trial end in Manage billing. The launch offer covers stored company data; paid provider collection and contact enrichment are not included. Legacy endpoints may also consume developer credits, shown separately in Usage.</p><p className="mt-3">JSON request bodies: maximum 32 KiB. Start with a small result limit. Use storeOnly: true to avoid provider acquisition.</p></section>
 <section id="errors"><h2 className="text-2xl text-white">Errors</h2><NdCode>{'{"ok":false,"code":"unauthorized","message":"API key is missing, revoked, or unknown.","fabricated":false}'}</NdCode><ul className="mt-4 list-disc space-y-2 pl-5"><li>400: invalid input or unavailable capability. Check code and message.</li><li>401: missing, invalid or revoked key.</li><li>402: trial or paid allowance unavailable/exhausted, or legacy credit balance exhausted. Subscription billing follows your Stripe schedule.</li><li>403: key scope does not allow the operation.</li><li>413: request body too large.</li><li>429: request rate exceeded. Wait at least one minute before retrying.</li><li>5xx: service unavailable. Retry with backoff; do not loop continuously.</li></ul></section>
 <section><h2 className="text-2xl text-white">Evidence and uncertainty</h2><p className="mt-4">Check each record’s source provenance and confidence. A stored observation is dated evidence, not a guarantee that every field is still current. Missing fields and conflicting records require review. Use NORO Verify for a fresh official-registry identity check.</p><Link href="/data/api?tab=usage#workspace" className="mt-4 inline-block text-violet-300">Open usage →</Link></section></article>;
}
