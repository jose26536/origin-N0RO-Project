import { Suspense } from "react";
import { WorkspaceShell } from "@/components/noro-data/WorkspaceShell";

export default function VerifyLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-[var(--ink-1)]" />}>
      <WorkspaceShell>{children}</WorkspaceShell>
    </Suspense>
  );
}
