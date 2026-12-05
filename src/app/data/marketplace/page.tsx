import { redirect } from "next/navigation";

// Marketplace is no longer part of the N0RO product line.
export default function MarketplacePage() {
  redirect("/data");
}
