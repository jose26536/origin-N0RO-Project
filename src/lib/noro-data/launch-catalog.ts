import { LAUNCH_OFFERS } from "./launch-offers";
export type LaunchProduct = keyof typeof LAUNCH_OFFERS;
export const LIVE_LAUNCH_CATALOG = {
  verify: { productId: "prod_VKx3DO0f7ZDKCS", priceId: "price_1UKH9mRqPdHqbYeAxUNmQKJP" },
  api: { productId: "prod_VLTnrCTT6JHcac", priceId: "price_1UKmqFRqPdHqbYeAELa6DWNl" },
  intelligence: { productId: "prod_VLToffN5SesqBd", priceId: "price_1UKmqrRqPdHqbYeAcjQxMatp" },
  leads: { productId: "prod_VLTpAMqjRCZ4Wz", priceId: "price_1UKmrdRqPdHqbYeANubS9aIa" },
} as const;
export function isLaunchProduct(value: string): value is LaunchProduct {
  return Object.prototype.hasOwnProperty.call(LIVE_LAUNCH_CATALOG, value);
}
