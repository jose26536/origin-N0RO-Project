export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { startContactRetentionSweeper } = await import("./lib/noro-data/outreach/retention-sweep");
  startContactRetentionSweeper();
}
