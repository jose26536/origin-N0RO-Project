import { Suspense } from "react";
import { WorkspaceShell } from "@/components/noro-data/WorkspaceShell";

export default function DataLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="nd-root min-h-dvh bg-[#05060a] px-6 py-16 text-[13px] text-[#9b98a8]">Loading NORO…</div>}>
      <WorkspaceShell>{children}</WorkspaceShell>
    </Suspense>
  );
}
