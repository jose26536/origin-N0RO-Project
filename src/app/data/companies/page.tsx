import { ProductWorkspace } from "@/components/noro-data/ProductWorkspace";
import { Suspense } from "react";

export const metadata = { title: "N0RO companies" };

export default function CompaniesPage() {
  return (
    <Suspense>
      <ProductWorkspace product="intelligence" />
    </Suspense>
  );
}
