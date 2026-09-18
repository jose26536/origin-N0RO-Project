import { ProductSelector } from "@/components/noro-data/ProductWorkspace";

export const dynamic = "force-dynamic";
export const metadata = { title: "NORO console" };

export default function DataConsolePage() {
  return <ProductSelector />;
}
