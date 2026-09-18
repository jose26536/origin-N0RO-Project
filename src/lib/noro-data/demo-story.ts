/**
 * Controlled DEMO content for the unauthenticated product tour.
 * Explicitly not production corpus metrics. Never mix with live counts.
 */
export const DEMO_LABEL = "DEMO";

export type DemoCompany = {
  id: string;
  name: string;
  domain: string;
  city: string;
  country: string;
  industry: string;
  summary: string;
  sources: string[];
  timeline: Array<{ at: string; title: string; detail: string }>;
  signals: Array<{ kind: string; note: string }>;
  people: Array<{ name: string; role: string; verified: false }>;
};

export const DEMO_QUERY = "Find fast-growing cybersecurity companies in London";

export const DEMO_COMPANIES: DemoCompany[] = [
  {
    id: "demo:company:northgate-cyber",
    name: "Northgate Cyber",
    domain: "northgate-cyber.demo",
    city: "London",
    country: "GB",
    industry: "Cybersecurity",
    summary: "DEMO identity. Sample London cybersecurity operator used only in the interactive tour.",
    sources: ["DEMO registry", "DEMO web metadata"],
    timeline: [
      { at: "2026-07-12", title: "Headcount observation", detail: "DEMO: careers page listed 3 new security roles." },
      { at: "2026-04-02", title: "Product page change", detail: "DEMO: added a cloud detection product line." },
    ],
    signals: [
      { kind: "hiring", note: "DEMO signal from sample careers metadata. Not a production signal." },
      { kind: "product", note: "DEMO product-page change. Not derived from the owned corpus." },
    ],
    people: [
      { name: "A. Reid", role: "Founder (DEMO)", verified: false },
      { name: "S. Okonkwo", role: "VP Sales (DEMO)", verified: false },
    ],
  },
  {
    id: "demo:company:thames-shield",
    name: "Thames Shield",
    domain: "thames-shield.demo",
    city: "London",
    country: "GB",
    industry: "Cybersecurity",
    summary: "DEMO identity. Sample MSSP. Not a live NORO canonical company.",
    sources: ["DEMO registry"],
    timeline: [{ at: "2026-06-18", title: "Domain first seen", detail: "DEMO capture only." }],
    signals: [{ kind: "freshness", note: "DEMO freshness marker." }],
    people: [{ name: "M. Pell", role: "Managing director (DEMO)", verified: false }],
  },
  {
    id: "demo:company:lumen-packet",
    name: "Lumen Packet",
    domain: "lumen-packet.demo",
    city: "London",
    country: "GB",
    industry: "Cybersecurity",
    summary: "DEMO identity. Sample API-security vendor for the tour.",
    sources: ["DEMO registry", "DEMO OpenAlex-style org record"],
    timeline: [{ at: "2026-08-01", title: "Office location", detail: "DEMO: Shoreditch listed on sample about page." }],
    signals: [{ kind: "location", note: "DEMO location only." }],
    people: [{ name: "J. Cho", role: "CTO (DEMO)", verified: false }],
  },
];

export const DEMO_SEQUENCE = {
  name: "DEMO · Cybersecurity intro",
  steps: [
    {
      type: "email" as const,
      waitHours: 0,
      subject: "Quick question about {{company}} detection coverage",
      body: "Hi {{first_name}}, I was looking at {{company}}’s public product pages (DEMO data only). Worth a 15-minute comparison on alert noise?",
    },
    { type: "wait" as const, waitHours: 48, subject: "", body: "" },
    {
      type: "email" as const,
      waitHours: 0,
      subject: "Following up · {{company}}",
      body: "Hi {{first_name}}, looping back once. Happy to share a one-pager if useful — this sequence is DEMO copy, not a live send.",
    },
  ],
};

export const DEMO_INBOX = [
  {
    id: "demo-thread-1",
    from: "A. Reid (DEMO)",
    subject: "Re: Quick question about Northgate Cyber",
    preview: "DEMO reply placeholder. No mailbox is connected.",
    at: "2026-09-01T09:12:00.000Z",
  },
];

export const DEMO_API_EXAMPLE = {
  method: "POST",
  path: "/api/v1/noro-data/companies/search",
  request: {
    q: "cybersecurity",
    country: "GB",
  },
  response: {
    ok: true,
    demo: true,
    note: "DEMO response shape. Production search returns owned canonical companies only.",
    results: DEMO_COMPANIES.map((c) => ({
      id: c.id,
      name: c.name,
      domain: c.domain,
      demo: true,
    })),
  },
};

export function isDemoId(id: string) {
  return id.startsWith("demo:");
}
