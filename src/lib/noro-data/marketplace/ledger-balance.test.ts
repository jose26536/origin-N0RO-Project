import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { calculateCommissionSplit, computeSellerBalance } from "./ledger-balance";

describe("calculateCommissionSplit", () => {
  it("splits 15% platform / 85% seller on $100", () => {
    const split = calculateCommissionSplit(10_000, 1500);
    assert.equal(split.platformFeeCents, 1500);
    assert.equal(split.netAmountCents, 8500);
    assert.equal(split.commissionBps, 1500);
  });

  it("floors fractional cents in favor of consistent totals", () => {
    const split = calculateCommissionSplit(99, 1500);
    assert.equal(split.platformFeeCents + split.netAmountCents, 99);
  });
});

describe("computeSellerBalance", () => {
  it("tracks available, pending, and refunded without enabling payouts", () => {
    const balance = computeSellerBalance([
      {
        status: "COMPLETED",
        amountCents: 10_000,
        platformFeeCents: 1500,
        netAmountCents: 8500,
      },
      {
        status: "PENDING_PAYMENT",
        amountCents: 2000,
        platformFeeCents: 300,
        netAmountCents: 1700,
      },
      {
        status: "REFUNDED",
        amountCents: 5000,
        platformFeeCents: 750,
        netAmountCents: 4250,
      },
    ]);
    assert.equal(balance.availableGrossCents, 10_000);
    assert.equal(balance.availableNetCents, 8500);
    assert.equal(balance.pendingGrossCents, 2000);
    assert.equal(balance.refundedGrossCents, 5000);
    assert.equal(balance.balanceCents, 8500);
    assert.equal(balance.payoutsEnabled, false);
    assert.equal(balance.balanced, true);
  });
});
