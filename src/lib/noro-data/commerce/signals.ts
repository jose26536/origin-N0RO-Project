import { Prisma } from '@prisma/client';
import type { Product } from './types';
export const COMMERCE_RULE_ID = 'commerce-product-observed-diff';
export const COMMERCE_RULE_VERSION = '2';
export type SignalType = 'FIRST_OBSERVED_PRODUCT' | 'NEW_PRODUCT' | 'PRICE_CHANGE' | 'PRICE_DROP';
export function productSignals(before: Product | undefined, after: Product, comparablePriorCatalog = false): SignalType[] {
  if (!before) return [comparablePriorCatalog ? 'NEW_PRODUCT' : 'FIRST_OBSERVED_PRODUCT'];
  if (before.price === null || after.price === null || after.currency === null || before.currency !== after.currency || !/^[A-Z]{3}$/.test(after.currency)) return [];
  if (before.currency === after.currency && new Prisma.Decimal(before.price).eq(after.price)) return [];
  return before.currency === after.currency && new Prisma.Decimal(after.price).lt(before.price) ? ['PRICE_CHANGE', 'PRICE_DROP'] : ['PRICE_CHANGE'];
}
