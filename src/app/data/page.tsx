import { DataLanding } from "@/components/noro-data/DataLanding";

export const metadata = {
  title: "NORO Data",
  description:
    "One NORO API key. Query NORO's stored FX and web intelligence. 500 free credits.",
};

export default function DataPage() {
  return <DataLanding />;
}
