import { z } from "zod";

const Str = z.string().nullable().optional();

const Name = z.object({ name: Str, language: Str }).strip();
const Address = z
  .object({
    addressLines: z.array(z.string()).nullable().optional(),
    city: Str,
    region: Str,
    country: Str,
    postalCode: Str,
    language: Str,
  })
  .strip();

export const GleifRecordAttributesSchema = z
  .object({
    lei: Str,
    entity: z
      .object({
        legalName: Name.nullable().optional(),
        otherNames: z.array(Name).nullable().optional(),
        legalAddress: Address.nullable().optional(),
        headquartersAddress: Address.nullable().optional(),
        registeredAt: z.object({ id: Str, other: Str }).strip().nullable().optional(),
        registeredAs: Str,
        category: Str,
        legalForm: z.object({ id: Str, other: Str }).strip().nullable().optional(),
        status: Str,
        jurisdiction: Str,
      })
      .strip()
      .nullable()
      .optional(),
    registration: z
      .object({
        initialRegistrationDate: Str,
        lastUpdateDate: Str,
        status: Str,
        nextRenewalDate: Str,
      })
      .strip()
      .nullable()
      .optional(),
  })
  .strip();

const RelData = z
  .object({
    data: z.union([z.object({ id: Str, type: Str }).strip(), z.array(z.unknown()), z.null()]).optional(),
    links: z.unknown().optional(),
  })
  .strip();

export const GleifRecordSchema = z
  .object({
    type: Str,
    id: Str,
    attributes: GleifRecordAttributesSchema.optional(),
    relationships: z
      .object({
        "direct-parent": RelData.optional(),
        "ultimate-parent": RelData.optional(),
      })
      .strip()
      .nullable()
      .optional(),
  })
  .strip();

export const GleifOneSchema = z.object({ data: GleifRecordSchema.nullable().optional() }).strip();
export const GleifListSchema = z
  .object({
    data: z.array(z.unknown()).optional(),
    meta: z.unknown().optional(),
  })
  .strip();

export type GleifRecord = z.infer<typeof GleifRecordSchema>;
