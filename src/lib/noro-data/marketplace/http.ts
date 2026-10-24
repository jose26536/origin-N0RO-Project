import { NextRequest, NextResponse } from "next/server";
import { resolveRequestId } from "../http";
import { requireMarketplaceAccount, requireMarketplaceAdmin, requireMarketplaceProfile } from "./authz";
import { getMarketplaceRepository } from "./repository";
import {
  adminReviewDataset,
  attemptPurchase,
  cancelImport,
  completeMarketplaceTestCheckout,
  createDatasetDraft,
  downloadPurchasedDataset,
  fileDatasetComplaint,
  fulfillMarketplacePurchase,
  importDatasetFile,
  importDatasetFromApiSource,
  inviteOrVerifySeller,
  marketplaceRevenueSharePolicy,
  ownerAcceptQualityReport,
  ownerRejectQualityReport,
  publicListingView,
  searchPurchasedRecords,
  createEntitledDownloadGrant,
  sellerDeleteDataset,
  sellerResubmitAfterChanges,
  sellerSalesReport,
  sellerWithdrawDataset,
  submitRightsAttestation,
  takedownDataset,
  updateDatasetProductListing,
  uploadEvidence,
  upsertMarketplaceProfile,
  type MarketplaceDeps,
} from "./service";
import { marketplacePurchaseMode, marketplacePurchasesEnabled } from "./commerce";
import { sellerMayOperate } from "./policy";
import { filterCatalogListings, toCatalogRow } from "./catalog";
import { verifyDownloadGrant } from "./download-grant";
import type { AdminReviewAction } from "./decision";
import {
  MARKETPLACE_MAX_EVIDENCE_BYTES,
  MARKETPLACE_MAX_UPLOAD_BYTES,
} from "./storage";
import type { RightsAttestation } from "./types";
import { assertFileWithinLimit, publicEvidenceView, publicImportView } from "./public-views";

export { assertFileWithinLimit, publicEvidenceView, publicImportView } from "./public-views";

function json(status: number, body: Record<string, unknown>) {
  return NextResponse.json(body, { status });
}

function gateStatus(code: "unauthorized" | "forbidden" | "profile_required") {
  return code === "unauthorized" ? 401 : 403;
}

function gateMessage(code: "unauthorized" | "forbidden" | "profile_required") {
  if (code === "profile_required") {
    return "Create your marketplace profile before using seller or buyer tools.";
  }
  if (code === "forbidden") return "This marketplace role cannot perform that action.";
  return "Sign in required.";
}

function safeErrorMessage(e: unknown): string {
  const msg = e instanceof Error ? e.message : "error";
  // Never echo filesystem paths or connection strings (DB URLs first so /db is not mangled).
  return msg
    .replace(/postgres(ql)?:\/\/\S+/gi, "[database]")
    .replace(/\/(?:tmp|var|home|Users|data|workspace)\/[^\s]+/g, "[path]")
    .replace(/(?:^|\s)(\/[^\s]+)/g, (m) => m.replace(/\/[^\s]+/, "[path]"))
    .slice(0, 400);
}

function isConfigError(e: unknown): boolean {
  const code = (e as { code?: string }).code || "";
  return (
    code === "marketplace_requires_durable_store" ||
    code === "marketplace_database_unconfigured" ||
    code === "marketplace_memory_forbidden" ||
    code === "marketplace_storage_unconfigured"
  );
}

/** Resolve deps or a 503 when durable store is misconfigured in production. */
function resolveDeps(requestId: string): MarketplaceDeps | NextResponse {
  try {
    return { repo: getMarketplaceRepository() };
  } catch (e) {
    if (isConfigError(e)) {
      return json(503, {
        ok: false,
        requestId,
        code: (e as { code: string }).code,
        message: safeErrorMessage(e),
      });
    }
    throw e;
  }
}

export async function handleMarketplaceProfileGet(request: NextRequest) {
  const requestId = resolveRequestId(request.headers.get("x-request-id"));
  const deps = resolveDeps(requestId);
  if (deps instanceof NextResponse) return deps;
  const account = await requireMarketplaceAccount();
  if (!account) return json(401, { ok: false, requestId, code: "unauthorized" });
  const profile = await deps.repo!.getProfileByAccount(account.id);
  return json(200, { ok: true, requestId, profile });
}

export async function handleMarketplaceProfilePut(request: NextRequest) {
  const requestId = resolveRequestId(request.headers.get("x-request-id"));
  const deps = resolveDeps(requestId);
  if (deps instanceof NextResponse) return deps;
  const account = await requireMarketplaceAccount();
  if (!account) return json(401, { ok: false, requestId, code: "unauthorized" });
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const role = body.role;
  if (role !== "seller" && role !== "buyer" && role !== "admin") {
    return json(400, { ok: false, requestId, code: "invalid_role" });
  }
  // Prevent self-elevation to admin via API — only existing admin/operator may create admin profiles.
  if (role === "admin") {
    const admin = await requireMarketplaceAdmin(deps);
    if (!admin) return json(403, { ok: false, requestId, code: "forbidden" });
  }
  try {
    const profile = await upsertMarketplaceProfile(
      account.id,
      {
        role,
        displayName: String(body.displayName || ""),
        organization: String(body.organization || ""),
        country: String(body.country || ""),
        businessContact: String(body.businessContact || ""),
        website: body.website != null ? String(body.website) : null,
        businessType: String(body.businessType || ""),
      },
      deps,
    );
    return json(200, { ok: true, requestId, profile });
  } catch (e) {
    if (isConfigError(e)) {
      return json(503, {
        ok: false,
        requestId,
        code: (e as { code: string }).code,
        message: safeErrorMessage(e),
      });
    }
    return json(400, {
      ok: false,
      requestId,
      code: (e as { code?: string }).code || "invalid_profile",
      message: safeErrorMessage(e),
    });
  }
}

export async function handleMarketplaceSellerDatasetsGet(request: NextRequest) {
  const requestId = resolveRequestId(request.headers.get("x-request-id"));
  const deps = resolveDeps(requestId);
  if (deps instanceof NextResponse) return deps;
  const gated = await requireMarketplaceProfile(["seller", "admin"], deps);
  if (!gated.ok) return json(gateStatus(gated.code), { ok: false, requestId, code: gated.code, message: gateMessage(gated.code) });
  const datasets = (await deps.repo!.listDatasetsByOwner(gated.accountId)).filter(
    (d) => d.status !== "DELETED",
  );
  const canOperate = sellerMayOperate(gated.profile);
  return json(200, {
    ok: true,
    requestId,
    datasets,
    sellerApproval: canOperate.ok
      ? { approved: true }
      : { approved: false, code: canOperate.code, message: canOperate.message },
  });
}

export async function handleMarketplaceDatasetCreate(request: NextRequest) {
  const requestId = resolveRequestId(request.headers.get("x-request-id"));
  const deps = resolveDeps(requestId);
  if (deps instanceof NextResponse) return deps;
  const gated = await requireMarketplaceProfile(["seller", "admin"], deps);
  if (!gated.ok) return json(gateStatus(gated.code), { ok: false, requestId, code: gated.code, message: gateMessage(gated.code) });
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  try {
    const dataset = await createDatasetDraft(
      gated.accountId,
      {
        title: String(body.title || ""),
        description: String(body.description || body.represents || ""),
        proposedPriceCents:
          body.proposedPriceCents == null ? null : Number(body.proposedPriceCents),
        onboarding: {
          represents: String(body.represents || body.description || ""),
          origin: String(body.origin || ""),
          hasShareSellRights: Boolean(body.hasShareSellRights),
          licenceName: String(body.licenceName || ""),
          apiConnectionRequested: Boolean(body.apiConnectionRequested),
        },
      },
      deps,
    );
    return json(201, { ok: true, requestId, dataset });
  } catch (e) {
    const code = (e as { code?: string }).code || "error";
    const status =
      code === "forbidden" ||
      code === "seller_not_approved" ||
      code === "seller_uploads_closed" ||
      code === "seller_role_required"
        ? 403
        : code === "seller_dataset_quota" || code === "seller_storage_quota"
          ? 429
          : 400;
    return json(status, {
      ok: false,
      requestId,
      code,
      message: safeErrorMessage(e),
    });
  }
}

export async function handleMarketplaceImportPost(request: NextRequest, datasetId: string) {
  const requestId = resolveRequestId(request.headers.get("x-request-id"));
  const deps = resolveDeps(requestId);
  if (deps instanceof NextResponse) return deps;
  const gated = await requireMarketplaceProfile(["seller", "admin"], deps);
  if (!gated.ok) return json(gateStatus(gated.code), { ok: false, requestId, code: gated.code, message: gateMessage(gated.code) });
  const form = await request.formData().catch(() => null);
  if (!form) return json(400, { ok: false, requestId, code: "invalid_form" });
  const file = form.get("file");
  if (!(file instanceof File)) return json(400, { ok: false, requestId, code: "file_required" });
  try {
    assertFileWithinLimit(file, MARKETPLACE_MAX_UPLOAD_BYTES);
    const buffer = Buffer.from(await file.arrayBuffer());
    const result = await importDatasetFile(
      gated.accountId,
      datasetId,
      { filename: file.name, mimeType: file.type || "application/octet-stream", buffer },
      deps,
    );
    return json(200, {
      ok: true,
      requestId,
      import: result.import ? publicImportView(result.import) : null,
      dataset: result.dataset,
      quality: result.quality,
      pipeline: result.pipeline,
      product: result.product,
      rights: result.rights,
      gate: result.gate,
      revenueShare: marketplaceRevenueSharePolicy(),
    });
  } catch (e) {
    if (isConfigError(e)) {
      return json(503, {
        ok: false,
        requestId,
        code: (e as { code: string }).code,
        message: safeErrorMessage(e),
      });
    }
    const code = (e as { code?: string }).code || "import_failed";
    const status = code === "forbidden" ? 403 : code === "not_found" ? 404 : 400;
    return json(status, { ok: false, requestId, code, message: safeErrorMessage(e) });
  }
}

export async function handleMarketplaceOwnerQualityPost(
  request: NextRequest,
  datasetId: string,
) {
  const requestId = resolveRequestId(request.headers.get("x-request-id"));
  const deps = resolveDeps(requestId);
  if (deps instanceof NextResponse) return deps;
  const gated = await requireMarketplaceProfile(["seller", "admin"], deps);
  if (!gated.ok) return json(gateStatus(gated.code), { ok: false, requestId, code: gated.code, message: gateMessage(gated.code) });
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const decision = String(body.decision || "");
  try {
    if (decision === "accept") {
      const result = await ownerAcceptQualityReport(gated.accountId, datasetId, deps);
      return json(200, { ok: true, requestId, ...result });
    }
    if (decision === "reprocess") {
      const result = await ownerRejectQualityReport(
        gated.accountId,
        datasetId,
        String(body.reason || "Owner requested reprocessing"),
        deps,
      );
      return json(200, { ok: true, requestId, ...result });
    }
    return json(400, { ok: false, requestId, code: "invalid_decision" });
  } catch (e) {
    const code = (e as { code?: string }).code || "error";
    return json(code === "forbidden" ? 403 : 400, {
      ok: false,
      requestId,
      code,
      message: safeErrorMessage(e),
    });
  }
}

export async function handleMarketplaceProductPut(request: NextRequest, datasetId: string) {
  const requestId = resolveRequestId(request.headers.get("x-request-id"));
  const deps = resolveDeps(requestId);
  if (deps instanceof NextResponse) return deps;
  const gated = await requireMarketplaceProfile(["seller", "admin"], deps);
  if (!gated.ok) return json(gateStatus(gated.code), { ok: false, requestId, code: gated.code, message: gateMessage(gated.code) });
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  try {
    const result = await updateDatasetProductListing(
      gated.accountId,
      datasetId,
      {
        priceCents: body.priceCents == null ? undefined : Number(body.priceCents),
        pricingModel:
          body.pricingModel === "subscription" || body.pricingModel === "one_time"
            ? body.pricingModel
            : undefined,
        deliveryModes: Array.isArray(body.deliveryModes)
          ? (body.deliveryModes as ProductListingModes)
          : undefined,
        licenceName: body.licenceName != null ? String(body.licenceName) : undefined,
        buyerPermissions:
          body.buyerPermissions != null ? String(body.buyerPermissions) : undefined,
      },
      deps,
    );
    return json(200, { ok: true, requestId, ...result, revenueShare: marketplaceRevenueSharePolicy() });
  } catch (e) {
    const code = (e as { code?: string }).code || "error";
    return json(code === "forbidden" ? 403 : 400, {
      ok: false,
      requestId,
      code,
      message: safeErrorMessage(e),
    });
  }
}

type ProductListingModes = Array<"csv_download" | "json_download" | "api">;

export async function handleMarketplaceImportCancel(
  request: NextRequest,
  datasetId: string,
  importId: string,
) {
  const requestId = resolveRequestId(request.headers.get("x-request-id"));
  const deps = resolveDeps(requestId);
  if (deps instanceof NextResponse) return deps;
  const gated = await requireMarketplaceProfile(["seller", "admin"], deps);
  if (!gated.ok) return json(gateStatus(gated.code), { ok: false, requestId, code: gated.code, message: gateMessage(gated.code) });
  try {
    const imp = await cancelImport(gated.accountId, datasetId, importId, deps);
    return json(200, { ok: true, requestId, import: imp ? publicImportView(imp) : null });
  } catch (e) {
    const code = (e as { code?: string }).code || "error";
    const status = code === "forbidden" ? 403 : code === "not_found" ? 404 : code === "conflict" ? 409 : 400;
    return json(status, { ok: false, requestId, code, message: safeErrorMessage(e) });
  }
}

export async function handleMarketplaceRightsPost(request: NextRequest, datasetId: string) {
  const requestId = resolveRequestId(request.headers.get("x-request-id"));
  const deps = resolveDeps(requestId);
  if (deps instanceof NextResponse) return deps;
  const gated = await requireMarketplaceProfile(["seller", "admin"], deps);
  if (!gated.ok) return json(gateStatus(gated.code), { ok: false, requestId, code: gated.code, message: gateMessage(gated.code) });
  const body = (await request.json().catch(() => ({}))) as RightsAttestation;
  try {
    const result = await submitRightsAttestation(gated.accountId, datasetId, body, deps);
    return json(200, { ok: true, requestId, ...result });
  } catch (e) {
    const code = (e as { code?: string }).code || "error";
    return json(code === "forbidden" ? 403 : 400, {
      ok: false,
      requestId,
      code,
      message: safeErrorMessage(e),
    });
  }
}

export async function handleMarketplaceEvidencePost(request: NextRequest, datasetId: string) {
  const requestId = resolveRequestId(request.headers.get("x-request-id"));
  const deps = resolveDeps(requestId);
  if (deps instanceof NextResponse) return deps;
  const gated = await requireMarketplaceProfile(["seller", "admin"], deps);
  if (!gated.ok) return json(gateStatus(gated.code), { ok: false, requestId, code: gated.code, message: gateMessage(gated.code) });
  const form = await request.formData().catch(() => null);
  if (!form) return json(400, { ok: false, requestId, code: "invalid_form" });
  const file = form.get("file");
  if (!(file instanceof File)) return json(400, { ok: false, requestId, code: "file_required" });
  try {
    assertFileWithinLimit(file, MARKETPLACE_MAX_EVIDENCE_BYTES);
    const buffer = Buffer.from(await file.arrayBuffer());
    const evidence = await uploadEvidence(
      gated.accountId,
      datasetId,
      {
        filename: file.name,
        mimeType: file.type || "application/octet-stream",
        buffer,
        label: String(form.get("label") || "evidence"),
      },
      deps,
    );
    return json(201, { ok: true, requestId, evidence: publicEvidenceView(evidence) });
  } catch (e) {
    if (isConfigError(e)) {
      return json(503, {
        ok: false,
        requestId,
        code: (e as { code: string }).code,
        message: safeErrorMessage(e),
      });
    }
    const code = (e as { code?: string }).code || "error";
    return json(code === "forbidden" ? 403 : 400, {
      ok: false,
      requestId,
      code,
      message: safeErrorMessage(e),
    });
  }
}

export async function handleMarketplaceDatasetGet(request: NextRequest, datasetId: string) {
  const requestId = resolveRequestId(request.headers.get("x-request-id"));
  const deps = resolveDeps(requestId);
  if (deps instanceof NextResponse) return deps;
  const account = await requireMarketplaceAccount();
  const repo = deps.repo!;
  const dataset = await repo.getDataset(datasetId);
  if (!dataset) return json(404, { ok: false, requestId, code: "not_found" });

  const isOwner = account && dataset.ownerAccountId === account.id;
  const admin = await requireMarketplaceAdmin(deps);
  const isPublic = dataset.status === "PUBLISHED";
  if (!isOwner && !admin && !isPublic) {
    return json(403, { ok: false, requestId, code: "forbidden" });
  }

  const quality = await repo.getQualityReport(datasetId);
  const pipeline = isOwner || admin ? await repo.getPipelineReport(datasetId) : null;
  const product = await repo.getProductListing(datasetId);
  const rights = isOwner || admin ? await repo.getRightsReport(datasetId) : null;
  const audit = isOwner || admin ? await repo.listAudit(datasetId) : [];
  const evidence = isOwner || admin ? await repo.listEvidence(datasetId) : [];
  const imports = isOwner || admin ? await repo.listImportsForDataset(datasetId) : [];

  if (isPublic && !isOwner && !admin) {
    return json(200, {
      ok: true,
      requestId,
      listing: {
        ...publicListingView(dataset, quality),
        product: product
          ? {
              pricingModel: product.pricingModel,
              deliveryModes: product.deliveryModes,
              licenceName: product.licenceName,
              buyerPermissions: product.buyerPermissions,
              commissionBps: product.commissionBps,
              ownerShareBps: product.ownerShareBps,
            }
          : null,
      },
    });
  }

  return json(200, {
    ok: true,
    requestId,
    dataset,
    quality,
    pipeline,
    product,
    rights,
    audit,
    imports: imports.map(publicImportView),
    evidence: evidence.map(publicEvidenceView),
    revenueShare: marketplaceRevenueSharePolicy(),
  });
}

export async function handleMarketplaceCatalogGet(request: NextRequest) {
  const requestId = resolveRequestId(request.headers.get("x-request-id"));
  const deps = resolveDeps(requestId);
  if (deps instanceof NextResponse) return deps;
  const repo = deps.repo!;
  const url = new URL(request.url);
  const filters = {
    q: url.searchParams.get("q") || undefined,
    minPriceCents: url.searchParams.has("minPriceCents")
      ? Number(url.searchParams.get("minPriceCents"))
      : null,
    maxPriceCents: url.searchParams.has("maxPriceCents")
      ? Number(url.searchParams.get("maxPriceCents"))
      : null,
    qualityMin: url.searchParams.has("qualityMin")
      ? Number(url.searchParams.get("qualityMin"))
      : null,
    format: (url.searchParams.get("format") as "csv" | "json" | "api" | null) || null,
    sellerAccountId: url.searchParams.get("seller") || null,
    category: url.searchParams.get("category") || null,
    updatedAfter: url.searchParams.get("updatedAfter") || null,
  };
  const published = await repo.listPublishedDatasets();
  const rows = [];
  const listings = [];
  for (const d of published) {
    const quality = await repo.getQualityReport(d.id);
    const product = await repo.getProductListing(d.id);
    rows.push(toCatalogRow(d, quality, product));
    listings.push({
      ...publicListingView(d, quality),
      category: toCatalogRow(d, quality, product).category,
      checkoutPriceCents: product?.priceCents ?? d.proposedPriceCents,
      product: product
        ? {
            pricingModel: product.pricingModel,
            deliveryModes: product.deliveryModes,
            licenceName: product.licenceName,
            buyerPermissions: product.buyerPermissions,
            commissionBps: product.commissionBps,
            ownerShareBps: product.ownerShareBps,
            priceCents: product.priceCents,
          }
        : null,
    });
  }
  const matchedIds = new Set(filterCatalogListings(rows, filters).map((r) => r.id));
  const filtered = listings.filter((l) => matchedIds.has(String((l as { id?: string }).id)));
  return json(200, {
    ok: true,
    requestId,
    purchaseEnabled: marketplacePurchasesEnabled(),
    purchaseMode: marketplacePurchaseMode(),
    revenueShare: marketplaceRevenueSharePolicy(),
    filters,
    returned: filtered.length,
    listings: filtered,
  });
}

export async function handleMarketplacePurchasePost(request: NextRequest, datasetId: string) {
  const requestId = resolveRequestId(request.headers.get("x-request-id"));
  const deps = resolveDeps(requestId);
  if (deps instanceof NextResponse) return deps;
  const gated = await requireMarketplaceProfile(["buyer", "admin"], deps);
  if (!gated.ok) return json(gateStatus(gated.code), { ok: false, requestId, code: gated.code, message: gateMessage(gated.code) });
  const body = (await request.json().catch(() => ({}))) as { termsAccepted?: boolean };
  try {
    const intent = await attemptPurchase(gated.accountId, datasetId, Boolean(body.termsAccepted), deps);
    const mode = String(intent.mode || "");
    const checkoutUrl = typeof intent.checkoutUrl === "string" ? intent.checkoutUrl : null;
    const message =
      mode === "stripe_test"
        ? checkoutUrl
          ? "Stripe test Checkout Session created. Complete payment to unlock download and Data API."
          : "Purchase pending payment. Stripe test Checkout is not fully configured yet."
        : "Purchase completed (ledger entitlement). Download and Data API are unlocked for this dataset.";
    return json(200, {
      ok: true,
      requestId,
      purchase: intent,
      checkoutUrl,
      message,
    });
  } catch (e) {
    const code = (e as { code?: string }).code || "error";
    const status =
      code === "not_for_sale"
        ? 404
        : code === "purchase_disabled"
          ? 403
          : code === "terms_required" || code === "price_required"
            ? 400
            : 400;
    return json(status, {
      ok: false,
      requestId,
      code,
      message: safeErrorMessage(e),
      intent: (e as { intent?: unknown }).intent,
    });
  }
}

/** Issue short-lived download grant (entitlement-checked). */
export async function handleMarketplaceDownloadGrantPost(request: NextRequest, datasetId: string) {
  const requestId = resolveRequestId(request.headers.get("x-request-id"));
  const deps = resolveDeps(requestId);
  if (deps instanceof NextResponse) return deps;
  const gated = await requireMarketplaceProfile(["buyer", "admin", "seller"], deps);
  if (!gated.ok) {
    return json(gateStatus(gated.code), {
      ok: false,
      requestId,
      code: gated.code,
      message: gateMessage(gated.code),
    });
  }
  const body = (await request.json().catch(() => ({}))) as { format?: string };
  const format = body.format === "json" ? "json" : "csv";
  try {
    const grant = await createEntitledDownloadGrant(gated.accountId, datasetId, format, deps);
    return json(200, {
      ok: true,
      requestId,
      grant: {
        token: grant.token,
        expiresAt: grant.expiresAt,
        ttlSec: grant.ttlSec,
        format,
        redeemPath: `/api/noro-data/marketplace/datasets/${datasetId}/download/redeem`,
      },
      payoutsAvailable: false,
    });
  } catch (e) {
    const code = (e as { code?: string }).code || "error";
    return json(
      code === "purchase_required" || code === "dataset_unavailable" || code === "not_for_sale"
        ? 403
        : 400,
      { ok: false, requestId, code, message: safeErrorMessage(e) },
    );
  }
}

/** Redeem a short-lived signed download grant. */
export async function handleMarketplaceDownloadRedeemPost(request: NextRequest, datasetId: string) {
  const requestId = resolveRequestId(request.headers.get("x-request-id"));
  const deps = resolveDeps(requestId);
  if (deps instanceof NextResponse) return deps;
  const body = (await request.json().catch(() => ({}))) as { token?: string };
  const verified = verifyDownloadGrant(String(body.token || ""));
  if (!verified.ok) {
    return json(403, { ok: false, requestId, code: verified.code, message: "Invalid or expired download grant." });
  }
  if (verified.payload.datasetId !== datasetId) {
    return json(403, { ok: false, requestId, code: "grant_mismatch", message: "Grant does not match dataset." });
  }
  try {
    const file = await downloadPurchasedDataset(
      verified.payload.buyerAccountId,
      datasetId,
      verified.payload.format,
      deps,
    );
    await deps.repo!.appendAudit({
      datasetId,
      actorAccountId: verified.payload.buyerAccountId,
      action: "download_grant_redeemed",
      reason: `format=${verified.payload.format}; jti=${verified.payload.jti}`,
      fromStatus: null,
      toStatus: null,
    });
    return new NextResponse(file.body, {
      status: 200,
      headers: {
        "content-type": file.contentType,
        "content-disposition": `attachment; filename="${file.filename}"`,
        "x-request-id": requestId,
        "x-noro-dataset-id": file.datasetId,
        "cache-control": "no-store",
      },
    });
  } catch (e) {
    const code = (e as { code?: string }).code || "error";
    return json(code === "dataset_unavailable" || code === "purchase_required" ? 403 : 400, {
      ok: false,
      requestId,
      code,
      message: safeErrorMessage(e),
    });
  }
}

/** Buyer download of processed dataset after completed purchase. */
export async function handleMarketplaceDownloadPost(request: NextRequest, datasetId: string) {
  const requestId = resolveRequestId(request.headers.get("x-request-id"));
  const deps = resolveDeps(requestId);
  if (deps instanceof NextResponse) return deps;
  const gated = await requireMarketplaceProfile(["buyer", "admin", "seller"], deps);
  if (!gated.ok) return json(gateStatus(gated.code), { ok: false, requestId, code: gated.code, message: gateMessage(gated.code) });
  const body = (await request.json().catch(() => ({}))) as { format?: string; issueGrant?: boolean };
  const format = body.format === "json" ? "json" : "csv";
  try {
    if (body.issueGrant) {
      const grant = await createEntitledDownloadGrant(gated.accountId, datasetId, format, deps);
      return json(200, { ok: true, requestId, grant });
    }
    const file = await downloadPurchasedDataset(gated.accountId, datasetId, format, deps);
    return new NextResponse(file.body, {
      status: 200,
      headers: {
        "content-type": file.contentType,
        "content-disposition": `attachment; filename="${file.filename}"`,
        "x-request-id": requestId,
        "x-noro-dataset-id": file.datasetId,
        "x-noro-dataset-version": String(file.version),
      },
    });
  } catch (e) {
    const code = (e as { code?: string }).code || "error";
    const status =
      code === "purchase_required" || code === "delivery_mode_not_licensed"
        ? 403
        : code === "not_for_sale"
          ? 404
          : 400;
    return json(status, { ok: false, requestId, code, message: safeErrorMessage(e) });
  }
}

export async function handleMarketplaceApiSourcePost(request: NextRequest, datasetId: string) {
  const requestId = resolveRequestId(request.headers.get("x-request-id"));
  const deps = resolveDeps(requestId);
  if (deps instanceof NextResponse) return deps;
  const gated = await requireMarketplaceProfile(["seller", "admin"], deps);
  if (!gated.ok) return json(gateStatus(gated.code), { ok: false, requestId, code: gated.code, message: gateMessage(gated.code) });
  const body = (await request.json().catch(() => ({}))) as {
    url?: string;
    bearerToken?: string;
    format?: "json" | "csv" | "auto";
  };
  if (!body.url?.trim()) return json(400, { ok: false, requestId, code: "url_required" });
  try {
    const result = await importDatasetFromApiSource(
      gated.accountId,
      datasetId,
      {
        url: body.url,
        bearerToken: body.bearerToken,
        format: body.format || "auto",
      },
      deps,
    );
    return json(200, {
      ok: true,
      requestId,
      import: result.import ? publicImportView(result.import) : null,
      dataset: result.dataset,
      quality: result.quality,
      pipeline: result.pipeline,
      product: result.product,
      rights: result.rights,
      gate: result.gate,
      apiSource: result.apiSource,
    });
  } catch (e) {
    const code = (e as { code?: string }).code || "api_source_failed";
    return json(code === "forbidden" ? 403 : 400, {
      ok: false,
      requestId,
      code,
      message: safeErrorMessage(e),
    });
  }
}

export async function handleMarketplaceRecordsGet(request: NextRequest, datasetId: string) {
  const requestId = resolveRequestId(request.headers.get("x-request-id"));
  const deps = resolveDeps(requestId);
  if (deps instanceof NextResponse) return deps;
  const gated = await requireMarketplaceProfile(["buyer", "admin", "seller"], deps);
  if (!gated.ok) return json(gateStatus(gated.code), { ok: false, requestId, code: gated.code, message: gateMessage(gated.code) });
  const sp = request.nextUrl.searchParams;
  try {
    const result = await searchPurchasedRecords(
      gated.accountId,
      datasetId,
      {
        q: sp.get("q") || undefined,
        field: sp.get("field") || undefined,
        equals: sp.get("equals") || undefined,
        contains: sp.get("contains") || undefined,
        limit: sp.get("limit") ? Number(sp.get("limit")) : undefined,
        offset: sp.get("offset") ? Number(sp.get("offset")) : undefined,
      },
      deps,
    );
    return json(200, { ok: true, requestId, ...result });
  } catch (e) {
    const code = (e as { code?: string }).code || "error";
    const status =
      code === "purchase_required" || code === "api_not_licensed"
        ? 403
        : code === "not_for_sale"
          ? 404
          : 400;
    return json(status, { ok: false, requestId, code, message: safeErrorMessage(e) });
  }
}

export async function handleMarketplaceAdminQueueGet(request: NextRequest) {
  const requestId = resolveRequestId(request.headers.get("x-request-id"));
  const deps = resolveDeps(requestId);
  if (deps instanceof NextResponse) return deps;
  const admin = await requireMarketplaceAdmin(deps);
  if (!admin) return json(403, { ok: false, requestId, code: "forbidden" });
  const queue = await deps.repo!.listReviewQueue();
  const profiles = await deps.repo!.listProfiles();
  return json(200, { ok: true, requestId, queue, profiles });
}

const ADMIN_ACTIONS: AdminReviewAction[] = [
  "approve",
  "reject",
  "request_evidence",
  "accept_quality_warn",
  "publish",
  "suspend",
  "unpublish",
];

function normalizeAdminAction(action: string | undefined): AdminReviewAction | "takedown" | undefined {
  if (action === "request_changes") return "request_evidence";
  if (action === "takedown") return "takedown";
  if (action && (ADMIN_ACTIONS as string[]).includes(action)) return action as AdminReviewAction;
  return undefined;
}

export async function handleMarketplaceComplaintPost(request: NextRequest, datasetId: string) {
  const requestId = resolveRequestId(request.headers.get("x-request-id"));
  const deps = resolveDeps(requestId);
  if (deps instanceof NextResponse) return deps;
  const gated = await requireMarketplaceProfile(["buyer", "seller", "admin"], deps);
  if (!gated.ok) return json(gateStatus(gated.code), { ok: false, requestId, code: gated.code, message: gateMessage(gated.code) });
  const body = (await request.json().catch(() => ({}))) as { reason?: string };
  try {
    const result = await fileDatasetComplaint(
      gated.accountId,
      datasetId,
      String(body.reason || ""),
      deps,
    );
    return json(201, { ok: true, requestId, ...result });
  } catch (e) {
    const code = (e as { code?: string }).code || "error";
    return json(code === "not_found" ? 404 : 400, {
      ok: false,
      requestId,
      code,
      message: safeErrorMessage(e),
    });
  }
}

export async function handleMarketplaceAdminReviewPost(request: NextRequest, datasetId: string) {
  const requestId = resolveRequestId(request.headers.get("x-request-id"));
  const deps = resolveDeps(requestId);
  if (deps instanceof NextResponse) return deps;
  const admin = await requireMarketplaceAdmin(deps);
  if (!admin) return json(403, { ok: false, requestId, code: "forbidden" });
  const body = (await request.json().catch(() => ({}))) as {
    action?: string;
    reason?: string;
  };
  const action = normalizeAdminAction(body.action);
  if (action === "takedown") {
    try {
      const result = await takedownDataset(
        admin.accountId,
        datasetId,
        String(body.reason || ""),
        deps,
      );
      return json(200, { ok: true, requestId, ...result });
    } catch (e) {
      const code = (e as { code?: string }).code || "error";
      return json(code === "reason_required" ? 400 : 400, {
        ok: false,
        requestId,
        code,
        message: safeErrorMessage(e),
      });
    }
  }
  if (!action || !ADMIN_ACTIONS.includes(action)) {
    return json(400, { ok: false, requestId, code: "invalid_action" });
  }
  try {
    const result = await adminReviewDataset(
      admin.accountId,
      datasetId,
      action,
      String(body.reason || ""),
      deps,
    );
    return json(200, { ok: true, requestId, ...result });
  } catch (e) {
    const code = (e as { code?: string }).code || "error";
    const status =
      code === "publish_blocked" || code === "quality_warn_required"
        ? 409
        : code === "self_review_forbidden"
          ? 403
          : code === "reason_required"
            ? 400
            : 400;
    return json(status, {
      ok: false,
      requestId,
      code,
      message: safeErrorMessage(e),
    });
  }
}

export async function handleMarketplaceLifecyclePost(request: NextRequest, datasetId: string) {
  const requestId = resolveRequestId(request.headers.get("x-request-id"));
  const deps = resolveDeps(requestId);
  if (deps instanceof NextResponse) return deps;
  const gated = await requireMarketplaceProfile(["seller", "admin"], deps);
  if (!gated.ok) {
    return json(gateStatus(gated.code), {
      ok: false,
      requestId,
      code: gated.code,
      message: gateMessage(gated.code),
    });
  }
  const body = (await request.json().catch(() => ({}))) as { action?: string; reason?: string };
  const action = String(body.action || "");
  try {
    if (action === "withdraw") {
      const result = await sellerWithdrawDataset(
        gated.accountId,
        datasetId,
        String(body.reason || ""),
        deps,
      );
      return json(200, { ok: true, requestId, ...result });
    }
    if (action === "delete") {
      const result = await sellerDeleteDataset(
        gated.accountId,
        datasetId,
        String(body.reason || ""),
        deps,
      );
      return json(200, { ok: true, requestId, ...result });
    }
    if (action === "resubmit") {
      const result = await sellerResubmitAfterChanges(
        gated.accountId,
        datasetId,
        String(body.reason || ""),
        deps,
      );
      return json(200, { ok: true, requestId, ...result });
    }
    return json(400, { ok: false, requestId, code: "invalid_action" });
  } catch (e) {
    const code = (e as { code?: string }).code || "error";
    return json(code === "forbidden" ? 403 : 400, {
      ok: false,
      requestId,
      code,
      message: safeErrorMessage(e),
    });
  }
}

export async function handleMarketplaceAdminSellerPost(
  request: NextRequest,
  sellerAccountId: string,
) {
  const requestId = resolveRequestId(request.headers.get("x-request-id"));
  const deps = resolveDeps(requestId);
  if (deps instanceof NextResponse) return deps;
  const admin = await requireMarketplaceAdmin(deps);
  if (!admin) return json(403, { ok: false, requestId, code: "forbidden" });
  const body = (await request.json().catch(() => ({}))) as {
    status?: string;
    reason?: string;
  };
  const status = body.status;
  if (status !== "VERIFIED" && status !== "REJECTED" && status !== "PENDING") {
    return json(400, { ok: false, requestId, code: "invalid_status" });
  }
  try {
    const profile = await inviteOrVerifySeller(
      admin.accountId,
      sellerAccountId,
      status,
      String(body.reason || ""),
      deps,
    );
    return json(200, { ok: true, requestId, profile });
  } catch (e) {
    const code = (e as { code?: string }).code || "error";
    return json(code === "not_found" ? 404 : 400, {
      ok: false,
      requestId,
      code,
      message: safeErrorMessage(e),
    });
  }
}

export async function handleMarketplaceSellerSalesGet(request: NextRequest) {
  const requestId = resolveRequestId(request.headers.get("x-request-id"));
  const deps = resolveDeps(requestId);
  if (deps instanceof NextResponse) return deps;
  const gated = await requireMarketplaceProfile(["seller", "admin"], deps);
  if (!gated.ok) {
    return json(gateStatus(gated.code), {
      ok: false,
      requestId,
      code: gated.code,
      message: gateMessage(gated.code),
    });
  }
  try {
    const report = await sellerSalesReport(gated.accountId, deps);
    const { getSellerConnectStatus } = await import("./connect");
    const connect = await getSellerConnectStatus(gated.accountId, deps);
    return json(200, { ok: true, requestId, ...report, connect });
  } catch (e) {
    const code = (e as { code?: string }).code || "error";
    return json(
      code === "seller_not_approved" || code === "seller_uploads_closed" ? 403 : 400,
      { ok: false, requestId, code, message: safeErrorMessage(e) },
    );
  }
}

export async function handleMarketplaceSellerPayoutPost(request: NextRequest) {
  const requestId = resolveRequestId(request.headers.get("x-request-id"));
  const deps = resolveDeps(requestId);
  if (deps instanceof NextResponse) return deps;
  const gated = await requireMarketplaceProfile(["seller", "admin"], deps);
  if (!gated.ok) {
    return json(gateStatus(gated.code), {
      ok: false,
      requestId,
      code: gated.code,
      message: gateMessage(gated.code),
    });
  }
  const body = (await request.json().catch(() => ({}))) as { amountCents?: number };
  try {
    const { attemptSellerPayout } = await import("./payouts");
    const result = await attemptSellerPayout(
      gated.accountId,
      Number(body.amountCents || 0),
      deps,
    );
    if (!result.ok) {
      const status = result.code === "payouts_disabled" ? 403 : 400;
      return json(status, {
        ok: false,
        requestId,
        code: result.code,
        message: result.message,
      });
    }
    return json(200, { ok: true, requestId, payout: result });
  } catch (e) {
    const code = (e as { code?: string }).code || "error";
    return json(400, { ok: false, requestId, code, message: safeErrorMessage(e) });
  }
}

export async function handleMarketplaceSellerConnectPost(request: NextRequest) {
  const requestId = resolveRequestId(request.headers.get("x-request-id"));
  const deps = resolveDeps(requestId);
  if (deps instanceof NextResponse) return deps;
  const gated = await requireMarketplaceProfile(["seller", "admin"], deps);
  if (!gated.ok) {
    return json(gateStatus(gated.code), {
      ok: false,
      requestId,
      code: gated.code,
      message: gateMessage(gated.code),
    });
  }
  const body = (await request.json().catch(() => ({}))) as { action?: string };
  const action = String(body.action || "start").toLowerCase();
  try {
    const { startSellerConnectOnboarding, refreshSellerConnectStatus, getSellerConnectStatus } =
      await import("./connect");
    if (action === "refresh" || action === "status") {
      const status =
        action === "refresh"
          ? await refreshSellerConnectStatus(gated.accountId, deps)
          : await getSellerConnectStatus(gated.accountId, deps);
      return json(200, { ok: true, requestId, connect: status, payoutsEnabled: false });
    }
    const started = await startSellerConnectOnboarding(gated.accountId, deps);
    return json(200, {
      ok: true,
      requestId,
      ...started,
      message:
        "Stripe Connect test onboarding link created. N0RO payouts remain disabled until explicit A7/A8 approval.",
    });
  } catch (e) {
    const code = (e as { code?: string }).code || "error";
    const status =
      code === "seller_not_approved" || code === "seller_uploads_closed"
        ? 403
        : code === "platform_live_key_refused_for_marketplace" ||
            code === "marketplace_live_key_refused" ||
            code === "stripe_unconfigured"
          ? 503
          : 400;
    return json(status, { ok: false, requestId, code, message: safeErrorMessage(e) });
  }
}

export async function handleMarketplaceTestCheckoutComplete(request: NextRequest) {
  const requestId = resolveRequestId(request.headers.get("x-request-id"));
  const deps = resolveDeps(requestId);
  if (deps instanceof NextResponse) return deps;
  const gated = await requireMarketplaceProfile(["buyer", "admin"], deps);
  if (!gated.ok) {
    return json(gateStatus(gated.code), {
      ok: false,
      requestId,
      code: gated.code,
      message: gateMessage(gated.code),
    });
  }
  const body = (await request.json().catch(() => ({}))) as { purchaseId?: string };
  try {
    const purchase = await completeMarketplaceTestCheckout(
      gated.accountId,
      String(body.purchaseId || ""),
      deps,
    );
    return json(200, { ok: true, requestId, purchase });
  } catch (e) {
    const code = (e as { code?: string }).code || "error";
    return json(code === "test_checkout_forbidden" || code === "forbidden" ? 403 : 400, {
      ok: false,
      requestId,
      code,
      message: safeErrorMessage(e),
    });
  }
}

/** Operator fulfillment adapter (webhook signature verified by dedicated webhook route). */
export async function handleMarketplaceFulfillmentPost(request: NextRequest) {
  const requestId = resolveRequestId(request.headers.get("x-request-id"));
  const deps = resolveDeps(requestId);
  if (deps instanceof NextResponse) return deps;
  const admin = await requireMarketplaceAdmin(deps);
  if (!admin) return json(403, { ok: false, requestId, code: "forbidden" });
  const body = (await request.json().catch(() => ({}))) as {
    purchaseId?: string;
    buyerAccountId?: string;
    eventId?: string;
    amountCents?: number | null;
    outcome?: "completed" | "cancelled" | "refunded";
  };
  try {
    const purchase = await fulfillMarketplacePurchase({
      purchaseId: String(body.purchaseId || ""),
      buyerAccountId: String(body.buyerAccountId || ""),
      eventId: String(body.eventId || ""),
      amountCents: body.amountCents,
      outcome:
        body.outcome === "cancelled" || body.outcome === "refunded" ? body.outcome : "completed",
      deps,
    });
    return json(200, { ok: true, requestId, purchase });
  } catch (e) {
    const code = (e as { code?: string }).code || "error";
    return json(code === "price_tamper" ? 409 : code === "forbidden" ? 403 : 400, {
      ok: false,
      requestId,
      code,
      message: safeErrorMessage(e),
    });
  }
}
