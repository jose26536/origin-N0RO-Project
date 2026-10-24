/**
 * Commercial pricing for Company Data API + niche products.
 * Live Stripe checkout stays off until explicit operator approval.
 */
export const COMPANY_DATA_PRICING_DRAFT = {
  headline: "How much are you currently spending on contact data?",
  supporting:
    "Compare your current contact-data spend with a company-data API built for registry search and curated niche products. Enterprise API access starts at $599/month. N0RO Contractor Intelligence is listed separately.",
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
    "US legal-entity registry search in the local Company Data corpus",
    "N0RO Contractor Intelligence (listing + API search)",
    "Provenance metadata on API rows where applicable",
    "Revocable API keys via the existing N0RO console",
  ],
  exclusions: [
    "Purchase and live checkout stay off until source terms / redistribution are confirmed and you approve launch",
    "Business phones are not publicly redistributed",
    "N0RO does not independently verify every niche record",
    "No unlimited full-database download",
  ],
  /** Global live Stripe for Company Data — false until operator approval. */
  livePayments: false,
  nicheListings: [
    {
      datasetId: "noro_contractor_intelligence",
      title: "N0RO Contractor Intelligence",
      status: "listing_ready_purchase_disabled" as const,
      purchaseAvailable: false,
      monthlyUsd: 299,
      currency: "USD" as const,
      offer:
        "$299/month for curated active home improvement contractor directory API access. Purchase disabled until source terms are confirmed.",
      contactEmail: "contact@n0ro.com",
    },
  ],
} as const;
