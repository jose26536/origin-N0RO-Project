import { NextRequest, NextResponse } from "next/server";
import { resolveRequestId } from "../http";
import { requireMarketplaceAccount, requireMarketplaceAdmin, requireMarketplaceProfile } from "./authz";
import { getMemoryMarketplaceRepository } from "./memory-repository";
import {
  adminReviewDataset,
  attemptPurchase,
  createDatasetDraft,
  importDatasetFile,
  publicListingView,
  submitRightsAttestation,
  uploadEvidence,
  upsertMarketplaceProfile,
  type MarketplaceDeps,
} from "./service";
import type { RightsAttestation } from "./types";

function json(status: number, body: Record<string, unknown>) {
  return NextResponse.json(body, { status });
}

function depsFrom(): MarketplaceDeps {
  return { repo: getMemoryMarketplaceRepository() };
}

export async function handleMarketplaceProfileGet(request: NextRequest) {
  const requestId = resolveRequestId(request.headers.get("x-request-id"));
  const account = await requireMarketplaceAccount();
  if (!account) return json(401, { ok: false, requestId, code: "unauthorized" });
  const profile = await getMemoryMarketplaceRepository().getProfileByAccount(account.id);
  return json(200, { ok: true, requestId, profile });
}

export async function handleMarketplaceProfilePut(request: NextRequest) {
  const requestId = resolveRequestId(request.headers.get("x-request-id"));
  const account = await requireMarketplaceAccount();
  if (!account) return json(401, { ok: false, requestId, code: "unauthorized" });
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const role = body.role;
  if (role !== "seller" && role !== "buyer" && role !== "admin") {
    return json(400, { ok: false, requestId, code: "invalid_role" });
  }
  // Prevent self-elevation to admin via API — only existing admin/operator may create admin profiles.
  if (role === "admin") {
    const admin = await requireMarketplaceAdmin(depsFrom());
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
      depsFrom(),
    );
    return json(200, { ok: true, requestId, profile });
  } catch (e) {
    return json(400, { ok: false, requestId, code: "invalid_profile", message: (e as Error).message });
  }
}

export async function handleMarketplaceSellerDatasetsGet(request: NextRequest) {
  const requestId = resolveRequestId(request.headers.get("x-request-id"));
  const gated = await requireMarketplaceProfile(["seller", "admin"], depsFrom());
  if (!gated) return json(401, { ok: false, requestId, code: "unauthorized" });
  const datasets = await getMemoryMarketplaceRepository().listDatasetsByOwner(gated.accountId);
  return json(200, { ok: true, requestId, datasets });
}

export async function handleMarketplaceDatasetCreate(request: NextRequest) {
  const requestId = resolveRequestId(request.headers.get("x-request-id"));
  const gated = await requireMarketplaceProfile(["seller", "admin"], depsFrom());
  if (!gated) return json(401, { ok: false, requestId, code: "unauthorized" });
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  try {
    const dataset = await createDatasetDraft(
      gated.accountId,
      {
        title: String(body.title || ""),
        description: String(body.description || ""),
        proposedPriceCents:
          body.proposedPriceCents == null ? null : Number(body.proposedPriceCents),
      },
      depsFrom(),
    );
    return json(201, { ok: true, requestId, dataset });
  } catch (e) {
    const code = (e as { code?: string }).code || "error";
    return json(code === "forbidden" ? 403 : 400, { ok: false, requestId, code, message: (e as Error).message });
  }
}

export async function handleMarketplaceImportPost(request: NextRequest, datasetId: string) {
  const requestId = resolveRequestId(request.headers.get("x-request-id"));
  const gated = await requireMarketplaceProfile(["seller", "admin"], depsFrom());
  if (!gated) return json(401, { ok: false, requestId, code: "unauthorized" });
  const form = await request.formData().catch(() => null);
  if (!form) return json(400, { ok: false, requestId, code: "invalid_form" });
  const file = form.get("file");
  if (!(file instanceof File)) return json(400, { ok: false, requestId, code: "file_required" });
  const buffer = Buffer.from(await file.arrayBuffer());
  try {
    const result = await importDatasetFile(
      gated.accountId,
      datasetId,
      { filename: file.name, mimeType: file.type || "application/octet-stream", buffer },
      depsFrom(),
    );
    return json(200, { ok: true, requestId, ...result });
  } catch (e) {
    const code = (e as { code?: string }).code || "import_failed";
    const status = code === "forbidden" ? 403 : code === "not_found" ? 404 : 400;
    return json(status, { ok: false, requestId, code, message: (e as Error).message });
  }
}

export async function handleMarketplaceRightsPost(request: NextRequest, datasetId: string) {
  const requestId = resolveRequestId(request.headers.get("x-request-id"));
  const gated = await requireMarketplaceProfile(["seller", "admin"], depsFrom());
  if (!gated) return json(401, { ok: false, requestId, code: "unauthorized" });
  const body = (await request.json().catch(() => ({}))) as RightsAttestation;
  try {
    const result = await submitRightsAttestation(gated.accountId, datasetId, body, depsFrom());
    return json(200, { ok: true, requestId, ...result });
  } catch (e) {
    const code = (e as { code?: string }).code || "error";
    return json(code === "forbidden" ? 403 : 400, { ok: false, requestId, code, message: (e as Error).message });
  }
}

export async function handleMarketplaceEvidencePost(request: NextRequest, datasetId: string) {
  const requestId = resolveRequestId(request.headers.get("x-request-id"));
  const gated = await requireMarketplaceProfile(["seller", "admin"], depsFrom());
  if (!gated) return json(401, { ok: false, requestId, code: "unauthorized" });
  const form = await request.formData().catch(() => null);
  if (!form) return json(400, { ok: false, requestId, code: "invalid_form" });
  const file = form.get("file");
  if (!(file instanceof File)) return json(400, { ok: false, requestId, code: "file_required" });
  const buffer = Buffer.from(await file.arrayBuffer());
  try {
    const evidence = await uploadEvidence(
      gated.accountId,
      datasetId,
      {
        filename: file.name,
        mimeType: file.type || "application/octet-stream",
        buffer,
        label: String(form.get("label") || "evidence"),
      },
      depsFrom(),
    );
    return json(201, { ok: true, requestId, evidence });
  } catch (e) {
    const code = (e as { code?: string }).code || "error";
    return json(code === "forbidden" ? 403 : 400, { ok: false, requestId, code, message: (e as Error).message });
  }
}

export async function handleMarketplaceDatasetGet(request: NextRequest, datasetId: string) {
  const requestId = resolveRequestId(request.headers.get("x-request-id"));
  const account = await requireMarketplaceAccount();
  const repo = getMemoryMarketplaceRepository();
  const dataset = await repo.getDataset(datasetId);
  if (!dataset) return json(404, { ok: false, requestId, code: "not_found" });

  const isOwner = account && dataset.ownerAccountId === account.id;
  const admin = await requireMarketplaceAdmin(depsFrom());
  const isPublic = dataset.status === "PUBLISHED";
  if (!isOwner && !admin && !isPublic) {
    return json(403, { ok: false, requestId, code: "forbidden" });
  }

  const quality = await repo.getQualityReport(datasetId);
  const rights = isOwner || admin ? await repo.getRightsReport(datasetId) : null;
  const audit = isOwner || admin ? await repo.listAudit(datasetId) : [];
  const evidence = isOwner || admin ? await repo.listEvidence(datasetId) : [];

  if (isPublic && !isOwner && !admin) {
    return json(200, {
      ok: true,
      requestId,
      listing: publicListingView(dataset, quality),
    });
  }

  return json(200, {
    ok: true,
    requestId,
    dataset,
    quality,
    rights,
    audit,
    evidence: evidence.map((e) => ({
      id: e.id,
      label: e.label,
      originalFilename: e.originalFilename,
      byteSize: e.byteSize,
      createdAt: e.createdAt,
      // no storageKey in client responses for non-download paths
    })),
  });
}

export async function handleMarketplaceCatalogGet(request: NextRequest) {
  const requestId = resolveRequestId(request.headers.get("x-request-id"));
  const repo = getMemoryMarketplaceRepository();
  const published = await repo.listPublishedDatasets();
  const listings = [];
  for (const d of published) {
    listings.push(publicListingView(d, await repo.getQualityReport(d.id)));
  }
  return json(200, {
    ok: true,
    requestId,
    livePayments: false,
    purchaseEnabled: false,
    returned: listings.length,
    listings,
  });
}

export async function handleMarketplacePurchasePost(request: NextRequest, datasetId: string) {
  const requestId = resolveRequestId(request.headers.get("x-request-id"));
  const gated = await requireMarketplaceProfile(["buyer", "admin"], depsFrom());
  if (!gated) return json(401, { ok: false, requestId, code: "unauthorized" });
  const body = (await request.json().catch(() => ({}))) as { termsAccepted?: boolean };
  try {
    const intent = await attemptPurchase(gated.accountId, datasetId, Boolean(body.termsAccepted), depsFrom());
    return json(403, {
      ok: false,
      requestId,
      code: "purchase_disabled",
      message: "Live payments are disabled. Purchase was not completed.",
      intent,
    });
  } catch (e) {
    const code = (e as { code?: string }).code || "error";
    return json(code === "not_for_sale" ? 404 : 400, {
      ok: false,
      requestId,
      code,
      message: (e as Error).message,
    });
  }
}

export async function handleMarketplaceAdminQueueGet(request: NextRequest) {
  const requestId = resolveRequestId(request.headers.get("x-request-id"));
  const admin = await requireMarketplaceAdmin(depsFrom());
  if (!admin) return json(403, { ok: false, requestId, code: "forbidden" });
  const queue = await getMemoryMarketplaceRepository().listReviewQueue();
  const profiles = await getMemoryMarketplaceRepository().listProfiles();
  return json(200, { ok: true, requestId, queue, profiles });
}

export async function handleMarketplaceAdminReviewPost(request: NextRequest, datasetId: string) {
  const requestId = resolveRequestId(request.headers.get("x-request-id"));
  const admin = await requireMarketplaceAdmin(depsFrom());
  if (!admin) return json(403, { ok: false, requestId, code: "forbidden" });
  const body = (await request.json().catch(() => ({}))) as {
    action?: string;
    reason?: string;
  };
  const action = body.action;
  if (
    action !== "approve" &&
    action !== "reject" &&
    action !== "request_evidence" &&
    action !== "publish" &&
    action !== "suspend" &&
    action !== "unpublish"
  ) {
    return json(400, { ok: false, requestId, code: "invalid_action" });
  }
  try {
    const result = await adminReviewDataset(
      admin.accountId,
      datasetId,
      action,
      String(body.reason || ""),
      depsFrom(),
    );
    return json(200, { ok: true, requestId, ...result });
  } catch (e) {
    const code = (e as { code?: string }).code || "error";
    return json(code === "publish_blocked" ? 409 : 400, {
      ok: false,
      requestId,
      code,
      message: (e as Error).message,
    });
  }
}
