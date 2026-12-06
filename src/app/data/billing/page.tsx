import { Suspense } from "react";
import { TrialRecoveryNotice } from '@/components/noro-data/TrialRecoveryNotice';
import { AuthGate } from "@/components/noro-data/AuthGate";
import { BillingBoard } from "@/components/noro-data/ProductWorkspace";

export const metadata = { title: "N0RO billing" };

export default function BillingPage() {
  return (
    <main className="mx-auto w-full max-w-[1320px] px-4 py-6 sm:px-8 sm:py-8">
      <header className="n-page-head">
        <div className="min-w-0">
          <p className="n-eyebrow">Platform · Billing</p>
          <h1 className="n-page-title mt-2">Billing</h1>
        </div>
      </header>
      <AuthGate>
        <div className="mt-6 space-y-6">
          <TrialRecoveryNotice />
          <Suspense fallback={<div className="n-card h-64" role="status" aria-label="Loading billing" />}>
            <BillingBoard />
          </Suspense>
        </div>
      </AuthGate>
    </main>
  );
}
