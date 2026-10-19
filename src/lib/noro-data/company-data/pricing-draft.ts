/**
 * Draft commercial tiers for Company Registry API.
 * Not wired to Stripe live prices. Display / proposal only.
 * Niche dataset sales (NYC Active HIC) stay disabled until redistribution rights are confirmed.
 */
export const COMPANY_DATA_PRICING_DRAFT = {
  headline: "How much are you currently spending on contact data?",
  supporting:
    "Compare your current contact-data spend with a company-data API built to help teams find and retrieve company registry information through one integration. Tell us whether your current spend is $250, $500, $1,500 per month, or more. Enterprise API access starts at $599/month, subject to coverage, usage limits, and a tailored agreement.",
  spendOptionsUsd: [250, 500, 1500] as const,
  enterprise: {
    fromMonthlyUsd: 599,
    label: "Enterprise API access — from $599/month",
    contactEmail: "contact@n0ro.com",
    note: "Starting price for a tailored agreement. Not unlimited access.",
  },
  tiers: [
    {
      id: "starter",
      monthlyUsd: 250,
      credits: 25_000,
      ratePerMinute: 60,
      summary: "Registry search + profile with provenance",
    },
    {
      id: "growth",
      monthlyUsd: 500,
      credits: 75_000,
      ratePerMinute: 120,
      summary: "Higher volume registry lookups",
    },
    {
      id: "scale",
      monthlyUsd: 1500,
      credits: 300_000,
      ratePerMinute: 300,
      summary: "Scale tier with fair-use anti-enumeration",
    },
  ],
  inclusions: [
    "US legal-entity registry search (NY, FL, SEC tickers in current local corpus)",
    "Discoverable niche datasets (NYC Active Home Improvement Contractors metadata)",
    "Source URL, licence id, snapshot and updated timestamps on every row",
    "Revocable API keys via existing N0RO console",
    "Explicit field status: SOURCE_ATTRIBUTED / NOT_PRESENT — never mailbox-verified",
  ],
  exclusions: [
    "Public API does not redistribute NYC contact_phone values until counsel clears rights",
    "No SMTP/deliverability verification",
    "No unlimited export or full-database download",
    "No guaranteed savings versus third-party contact vendors",
  ],
  /** Global live Stripe for Company Data — must stay false without explicit operator approval. */
  livePayments: false,
  nicheListings: [
    {
      datasetId: "nyc_active_home_improvement_contractor",
      title: "NYC Active Home Improvement Contractors",
      status: "listing_prepared_sales_disabled" as const,
      purchaseAvailable: false,
      draftOffer:
        "Pilot conversation for ~12.8k–13.0k Active HIC records with SOURCE_CONFIRMED org phone after legal clearance — not a live SKU.",
      contactEmail: "contact@n0ro.com",
    },
  ],
} as const;
