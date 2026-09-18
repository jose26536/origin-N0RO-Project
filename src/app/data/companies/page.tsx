import { ProductWorkspace } from "@/components/noro-data/ProductWorkspace";
import { Suspense } from "react";

export const metadata = { title: "NORO companies" };

export default function CompaniesPage() {
  return (
    <Suspense>
      <ProductWorkspace product="intelligence" />
    </Suspense>
  );
}
