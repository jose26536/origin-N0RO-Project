import { TrialRecoveryNotice } from '@/components/noro-data/TrialRecoveryNotice';
import { AuthGate } from "@/components/noro-data/AuthGate";
import { BillingBoard } from "@/components/noro-data/ProductWorkspace";

export const metadata = { title: "NORO billing" };

export default function BillingPage() {
  return (
    <AuthGate>
      <main className="mx-auto max-w-[1180px] px-4 py-8 sm:px-6">
        <TrialRecoveryNotice />
        <BillingBoard />
      </main>
    </AuthGate>
  );
}
