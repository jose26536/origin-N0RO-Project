import { TestDeliveryPanel } from "@/components/noro-data/TestDeliveryPanel";

export const dynamic = "force-dynamic";
export const metadata = { title: "N0RO email delivery test", robots: { index: false, follow: false } };

export default function TestDeliveryPage() {
  return <TestDeliveryPanel />;
}
