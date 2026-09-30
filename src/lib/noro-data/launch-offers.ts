export const LAUNCH_OFFERS = {
  verify: { name: "NORO Verify", promise: "Verify a company with evidence.", monthlyUsd: 39, limit: 50, free: 3, unit: "checks", href: "/verify" },
  api: { name: "NORO API", promise: "Verified company data through one API, with evidence, provenance and confidence.", monthlyUsd: 59, limit: 5000, free: 100, unit: "requests", href: "/data/api" },
  intelligence: { name: "NORO Intelligence", promise: "Ask a company question. Get the answer with the evidence attached.", monthlyUsd: 39, limit: 100, free: 5, unit: "asks", href: "/data/intelligence" },
  leads: { name: "NORO Leads", promise: "Find companies that match your ICP and see exactly why they qualify.", monthlyUsd: 39, limit: 100, free: 10, unit: "qualified companies", href: "/data/leads" },
} as const;
