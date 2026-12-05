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
          <p className="n-body mt-2 max-w-2xl">Each paid product starts with a card-required 2-day trial — $0 today, then monthly unless canceled before the trial ends.</p>
        </div>
      </header>
      <AuthGate>
        <div className="mt-6 space-y-6">
          <TrialRecoveryNotice />
          <BillingBoard />
        </div>
      </AuthGate>
    </main>
  );
}
