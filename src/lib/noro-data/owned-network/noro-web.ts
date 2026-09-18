import { extractMetadata } from "../html";
import { assertPublicHttpUrl } from "../ssrf";
import type { SourceRecord } from "./types";
import { assertAcquirable } from "./sources";
import { OWNED_UA, RateGate, nowIso, normalizeDomain, recordHash } from "./util";

type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

export async function fetchHomepageMetadata(opts: {
  domain: string;
  fetchImpl?: FetchLike;
  gate?: RateGate;
  skipDns?: boolean;
}): Promise<SourceRecord | null> {
  assertAcquirable("noro-fetch", "homepage_metadata");
  const domain = normalizeDomain(opts.domain);
  if (!domain) return null;
  const fetchImpl = opts.fetchImpl ?? fetch;
  await (opts.gate ?? new RateGate(400)).take();
  const target = `https://${domain}/`;
  const parsed = await assertPublicHttpUrl(target, { skipDns: opts.skipDns });
  const res = await fetchImpl(parsed.toString(), {
    redirect: "follow",
    headers: { "user-agent": OWNED_UA, accept: "text/html" },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) return null;
  const buf = new Uint8Array(await res.arrayBuffer());
  const html = new TextDecoder("utf-8", { fatal: false }).decode(buf.slice(0, 400_000));
  const meta = extractMetadata(html);
  const title = meta.title || meta.ogTitle || domain;
  return {
    sourceId: "noro-fetch",
    externalId: domain,
    name: title,
    domain,
    website: parsed.toString(),
    description: meta.description || meta.ogDescription,
    identifiers: { domain },
    observedAt: nowIso(),
    raw: {
      title: meta.title,
      description: meta.description,
      ogTitle: meta.ogTitle,
      canonical: meta.canonical,
      note: "Metadata only. HTML body is not stored as a corpus.",
    },
    costUsd: 0.0002,
    contentHash: recordHash({
      sourceId: "noro-fetch",
      externalId: domain,
      name: title,
      domain,
      identifiers: { domain },
    }),
  };
}
