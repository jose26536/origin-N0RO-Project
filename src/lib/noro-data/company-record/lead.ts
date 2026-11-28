import { sharedCompanyId } from "./id";

/**
 * The id a lead should store.
 * An existing company id is reused.
 * Otherwise the shared id is used, so the same LEI does not create a second company.
 */
export function leadCompanyId(input: {
  lei?: string | null;
  country?: string | null;
  registry?: string | null;
  companyNumber?: string | null;
  existingIds?: string[];
}): string | null {
  const existing = [...new Set((input.existingIds ?? []).map((id) => id.trim()).filter(Boolean))];
  if (existing.length > 1) return null;
  if (existing.length === 1) return existing[0]!;
  return sharedCompanyId(input);
}
