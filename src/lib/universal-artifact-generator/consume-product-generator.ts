/**
 * UAG consume surface for Product Generator sessions.
 * Artifact creation still flows exclusively through UAG.
 */
import { prisma } from "@/lib/db";
import type { ProductGenerationSessionPayload } from "@/lib/product-generator";

export async function getApprovedProductGenerationForUag(
  projectId: string,
): Promise<{
  id: string;
  version: number;
  status: string;
  payload: ProductGenerationSessionPayload;
} | null> {
  const row = await prisma.productGenerationSession.findFirst({
    where: {
      projectId,
      status: { in: ["completed", "approved"] },
    },
    orderBy: { version: "desc" },
  });
  if (!row) return null;
  return {
    id: row.id,
    version: row.version,
    status: row.status,
    payload: JSON.parse(row.payload) as ProductGenerationSessionPayload,
  };
}
