import { Suspense } from "react";
import { DataChrome } from "@/components/noro-data/DataChrome";

export default function DataLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="nd-root min-h-dvh bg-[#05060a] px-6 py-16 text-[13px] text-[#9b98a8]">Loading NORO Data…</div>}>
      <DataChrome>{children}</DataChrome>
    </Suspense>
  );
}
