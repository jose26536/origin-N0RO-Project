"use client";

import { BlueprintView } from "@/components/brain/BlueprintView";
import { StatusPill } from "@/components/product/primitives";
import { TestModePaymentNotice } from "@/components/payments/TestModePaymentNotice";

/**
 * Post-test-payment customer dashboard.
 * Fake mark-paid opens this shell. Operational Blueprint modes stay gated.
 */
export function CustomerBuildDashboard({ projectId }: { projectId: string }) {
  return (
    <div className="min-h-dvh bg-[#05060a]">
      <div className="border-b border-white/[0.08] bg-[#090b11]/90 px-4 py-3 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-2">
          <StatusPill label="Test payment confirmed" tone="ok" />
          <StatusPill label="Execution contract = approved preview" tone="live" />
          <TestModePaymentNotice className="text-[12px] font-medium text-amber-200/95" />
          <p className="text-[12px] text-[#9b98a8]">
            Test mode dashboard — no real payment was processed.
          </p>
        </div>
      </div>
      <BlueprintView projectId={projectId} />
    </div>
  );
}
