"use client";

import { TEST_MODE_PAYMENT_NOTICE } from "@/lib/payments/provenance";

export function TestModePaymentNotice({
  className = "text-[12px] font-medium tracking-wide text-amber-200/95",
}: {
  className?: string;
}) {
  return (
    <p role="status" data-payment-mode="test" className={className}>
      {TEST_MODE_PAYMENT_NOTICE}
    </p>
  );
}
