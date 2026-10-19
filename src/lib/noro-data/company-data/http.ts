import { NextRequest, NextResponse } from "next/server";
import { parseBearer, resolveRequestId } from "../http";
import { getStore } from "../store";
import { activeLaunchContract } from "../billing-repository";
import { withLaunchQuota, launchQuotaContext } from "../launch-quota";
import { createPrismaRegistryRepository } from "./prisma-repository";
import {
  datasetPurchaseAllowed,
  getCompanyDataDataset,
  listCompanyDataDatasets,
  publicDatasetCatalogEntry,
} from "./datasets";
import { COMPANY_DATA_PRICING_DRAFT } from "./pricing-draft";
import { CORPUS_META, getCompany, parseSearchInput, searchCompanies } from "./service";
import type { RegistryRepository } from "./types";
import { assertLoopbackRegistryUrl, registryUrlRedactedSummary } from "./registry-url";

export type CompanyDataHttpDeps = {
  repo?: RegistryRepository;
  store?: ReturnType<typeof getStore>;
};

function json(status: number, body: Record<string, unknown>) {
  return NextResponse.json(body, { status });
}

async function authorize(request: NextRequest, deps: CompanyDataHttpDeps) {
  const requestId = resolveRequestId(request.headers.get("x-request-id"));
  const store = deps.store ?? getStore();
  const secret = parseBearer(request.headers.get("authorization"));
  if (!secret) {
    return { ok: false as const, response: json(401, { ok: false, requestId, code: "unauthorized", message: "Bearer API key required." }) };
  }
  const key = await store.findKey(secret);
  if (!key || key.revokedAt) {
    return { ok: false as const, response: json(401, { ok: false, requestId, code: "unauthorized", message: "Invalid or revoked API key." }) };
  }
  if (key.scopes.length && !key.scopes.includes("*") && !key.scopes.includes("company-data") && !key.scopes.includes("companies.search")) {
    return { ok: false as const, response: json(403, { ok: false, requestId, code: "forbidden_scope", message: "API key lacks company-data scope." }) };
  }
  if (!(await activeLaunchContract(key.accountId, "api"))) {
    return {
      ok: false as const,
      response: json(402, {
        ok: false,
        requestId,
        code: "trial_required",
        message: "Start the API product trial or manage billing. Live checkout remains gated until explicitly enabled.",
      }),
    };
  }
  return { ok: true as const, requestId, store, key };
}

function registryOr503(requestId: string, deps: CompanyDataHttpDeps) {
  if (deps.repo) return { ok: true as const, repo: deps.repo };
  const gate = assertLoopbackRegistryUrl(process.env.NORO_REGISTRY_DATABASE_URL);
  if (!gate.ok) {
    return {
      ok: false as const,
      response: json(503, {
        ok: false,
        requestId,
        code: "registry_unavailable",
        message: "Local registry database is not configured for this environment.",
        detail: gate.reason,
        // never include credentials — redacted summary only when configured incorrectly elsewhere
        configured: registryUrlRedactedSummary(process.env.NORO_REGISTRY_DATABASE_URL),
      }),
    };
  }
  return { ok: true as const, repo: createPrismaRegistryRepository(gate.url) };
}

export async function handleCompanyDataSearch(request: NextRequest, deps: CompanyDataHttpDeps = {}) {
  const auth = await authorize(request, deps);
  if (!auth.ok) return auth.response;
  const { requestId, store, key } = auth;

  const url = new URL(request.url);
  const input: Record<string, unknown> = Object.fromEntries(url.searchParams.entries());
  const parsed = parseSearchInput(input);
  if (!parsed.ok) {
    return json(400, { ok: false, requestId, code: parsed.code, message: parsed.message });
  }

  const reg = registryOr503(requestId, deps);
  if (!reg.ok) return reg.response;

  const quota = await launchQuotaContext(key.accountId, "api");
  const outcome = await withLaunchQuota(store, quota, async () => {
    try {
      const page = await searchCompanies(reg.repo, parsed.query);
      await store.recordUsage({
        accountId: key.accountId,
        keyId: key.id,
        endpoint: "company-data.search",
        provider: "noro-registry-local",
        credits: 0,
        cogsUsd: 0,
        latencyMs: 0,
        cacheHit: false,
        status: "ok",
        origin: "STORE_HIT",
        errorCode: page.returned ? undefined : "empty_result",
      });
      const datasetMeta = parsed.query.dataset
        ? getCompanyDataDataset(parsed.query.dataset)
        : null;
      return {
        ok: true as const,
        body: {
          ok: true,
          requestId,
          product: "company-data",
          corpus: CORPUS_META,
          ...(datasetMeta
            ? {
                dataset: {
                  id: datasetMeta.id,
                  title: datasetMeta.title,
                  phoneValuesIncluded: false,
                  note: "Business phone values are paid-access-only and are not included until purchase is enabled.",
                },
              }
            : {}),
          pagination: {
            limit: page.limit,
            offset: page.offset,
            returned: page.returned,
            nextOffset: page.nextOffset,
          },
          results: page.results,
        },
      };
    } catch (e) {
      const code = (e as { code?: string }).code === "registry_unavailable" ? "registry_unavailable" : "registry_error";
      await store.recordUsage({
        accountId: key.accountId,
        keyId: key.id,
        endpoint: "company-data.search",
        provider: "noro-registry-local",
        credits: 0,
        cogsUsd: 0,
        latencyMs: 0,
        cacheHit: false,
        status: "error",
        origin: "PROVIDER",
        errorCode: code,
      });
      return {
        ok: false as const,
        status: code === "registry_unavailable" ? 503 : 500,
        body: {
          ok: false,
          requestId,
          code,
          message: "Registry query failed.",
          fabricated: false,
        },
      };
    }
  });

  if (!outcome) {
    return json(429, { ok: false, requestId, code: "quota_exceeded", message: "API request quota exhausted for this period." });
  }
  if (!outcome.ok) {
    return json(outcome.status, outcome.body);
  }
  return json(200, outcome.body);
}

export async function handleCompanyDataDatasets(_request: NextRequest, deps: CompanyDataHttpDeps = {}) {
  void deps;
  const requestId = resolveRequestId(_request.headers.get("x-request-id"));
  const live = COMPANY_DATA_PRICING_DRAFT.livePayments;
  const datasets = listCompanyDataDatasets().map((d) => publicDatasetCatalogEntry(d, live));
  return json(200, {
    ok: true,
    requestId,
    product: "company-data",
    corpus: CORPUS_META,
    commercial: {
      livePayments: live,
      note: "Product listings and pricing are public under N0RO branding. Purchase stays disabled until source terms and redistribution requirements are confirmed; live payments remain off.",
    },
    returned: datasets.length,
    datasets,
  });
}

export async function handleCompanyDataDatasetGet(
  request: NextRequest,
  idOrSlug: string,
  deps: CompanyDataHttpDeps = {},
) {
  void deps;
  const requestId = resolveRequestId(request.headers.get("x-request-id"));
  const dataset = getCompanyDataDataset(idOrSlug);
  if (!dataset) {
    return json(404, { ok: false, requestId, code: "not_found", message: "Dataset not found." });
  }
  return json(200, {
    ok: true,
    requestId,
    product: "company-data",
    corpus: CORPUS_META,
    dataset: publicDatasetCatalogEntry(dataset, COMPANY_DATA_PRICING_DRAFT.livePayments),
  });
}

/**
 * Purchase / checkout intent for a commercial niche dataset.
 * Always refuses until redistribution rights + paidAccess + liveCheckout + global livePayments are enabled.
 */
export async function handleCompanyDataDatasetPurchase(
  request: NextRequest,
  idOrSlug: string,
  deps: CompanyDataHttpDeps = {},
) {
  const requestId = resolveRequestId(request.headers.get("x-request-id"));
  const dataset = getCompanyDataDataset(idOrSlug);
  if (!dataset) {
    return json(404, { ok: false, requestId, code: "not_found", message: "Dataset not found." });
  }

  // Auth optional for the refuse path so the commercial gate is visible; still accept keys when present.
  const secret = parseBearer(request.headers.get("authorization"));
  if (secret) {
    const store = deps.store ?? getStore();
    const key = await store.findKey(secret);
    if (!key || key.revokedAt) {
      return json(401, {
        ok: false,
        requestId,
        code: "unauthorized",
        message: "Invalid or revoked API key.",
      });
    }
  }

  if (!datasetPurchaseAllowed(dataset, COMPANY_DATA_PRICING_DRAFT.livePayments)) {
    return json(403, {
      ok: false,
      requestId,
      code: "purchase_disabled",
      message: dataset.commercial.blockedReason,
      datasetId: dataset.id,
      commercial: {
        listingReady: dataset.commercial.listingReady,
        paidAccessEnabled: dataset.commercial.paidAccessEnabled,
        publicDistributionEnabled: dataset.commercial.publicDistributionEnabled,
        liveCheckoutEnabled: dataset.commercial.liveCheckoutEnabled,
        redistributionRightsConfirmed: dataset.commercial.redistributionRightsConfirmed,
        livePaymentsGlobal: COMPANY_DATA_PRICING_DRAFT.livePayments,
        purchaseContactEmail: dataset.commercial.purchaseContactEmail,
      },
    });
  }

  // Intentionally unreachable while livePayments / liveCheckout remain false — no Stripe session here.
  return json(501, {
    ok: false,
    requestId,
    code: "checkout_not_implemented",
    message: "Checkout session creation is reserved until operator enables live payments.",
  });
}

export async function handleCompanyDataGet(request: NextRequest, id: string, deps: CompanyDataHttpDeps = {}) {
  const auth = await authorize(request, deps);
  if (!auth.ok) return auth.response;
  const { requestId, store, key } = auth;

  const reg = registryOr503(requestId, deps);
  if (!reg.ok) return reg.response;

  const quota = await launchQuotaContext(key.accountId, "api");
  const outcome = await withLaunchQuota(store, quota, async () => {
    try {
      const company = await getCompany(reg.repo, id);
      if (!company) {
        await store.recordUsage({
          accountId: key.accountId,
          keyId: key.id,
          endpoint: "company-data.get",
          provider: "noro-registry-local",
          credits: 0,
          cogsUsd: 0,
          latencyMs: 0,
          cacheHit: false,
          status: "ok",
          origin: "STORE_HIT",
          errorCode: "not_found",
        });
        return {
          ok: true as const,
          status: 404,
          body: { ok: false, requestId, code: "not_found", message: "Company not found." },
        };
      }
      await store.recordUsage({
        accountId: key.accountId,
        keyId: key.id,
        endpoint: "company-data.get",
        provider: "noro-registry-local",
        credits: 0,
        cogsUsd: 0,
        latencyMs: 0,
        cacheHit: false,
        status: "ok",
        origin: "STORE_HIT",
      });
      return {
        ok: true as const,
        status: 200,
        body: {
          ok: true,
          requestId,
          product: "company-data",
          corpus: CORPUS_META,
          company,
        },
      };
    } catch (e) {
      const code = (e as { code?: string }).code === "registry_unavailable" ? "registry_unavailable" : "registry_error";
      return {
        ok: false as const,
        status: code === "registry_unavailable" ? 503 : 500,
        body: { ok: false, requestId, code, message: "Registry query failed." },
      };
    }
  });

  if (!outcome) {
    return json(429, { ok: false, requestId, code: "quota_exceeded", message: "API request quota exhausted for this period." });
  }
  return json(outcome.status, outcome.body);
}
