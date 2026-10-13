export async function countLaunchEvent(event: "VERIFY_RUNS" | "CHECKOUT_STARTS" | "TRIAL_CHECKOUT_STARTS", test = false) {
  if (test || process.env.NODE_TEST_CONTEXT) return;
  const { prisma } = await import("@/lib/db");
  const bucket = `launch:${event}`;
  const window = Math.floor(Date.now() / 1000);
  try { await prisma.noroDataRateWindow.upsert({ where: { bucket_window: { bucket, window } }, create: { id: `${bucket}:${window}`, bucket, window, count: 1 }, update: { count: { increment: 1 } } }); } catch { /* Telemetry must not break the product. */ }
}

export async function countTrialUsage(accountId: string, product: string, amount: number) {
  if (process.env.NODE_TEST_CONTEXT || amount <= 0) return;
  const { activeLaunchContract } = await import("./billing-repository");
  const c = await activeLaunchContract(accountId, product);
  if (c?.status !== "trialing") return;
  const { prisma } = await import("@/lib/db");
  const bucket = `launch:TRIAL_USAGE:${accountId}:${product}`;
  const window = Math.floor(Date.now() / 1000);
  try { await prisma.noroDataRateWindow.upsert({ where: { bucket_window: { bucket, window } }, create: { id: `${bucket}:${window}`, bucket, window, count: amount }, update: { count: { increment: amount } } }); } catch { /* Product access must not depend on telemetry. */ }
}
