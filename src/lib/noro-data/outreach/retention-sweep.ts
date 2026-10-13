import { promises as fs } from "node:fs";
import path from "node:path";
import { OutreachRepository } from "./repository";

export type SweepReport = { startedAt: string; finishedAt: string; files: number; changed: number; leadsPurged: number; messagesRedacted: number; approvalsRevoked: number; copiesScrubbed: number; failures: { file: string; error: string }[] };

// One failing account (busy lease, unreadable file) never stops the others; read- and send-time enforcement in the
// repository still blocks expired contacts for that account until the next successful sweep.
export async function sweepContactRetention(repository = new OutreachRepository()): Promise<SweepReport> {
  const report: SweepReport = { startedAt: new Date(repository.clock()).toISOString(), finishedAt: "", files: 0, changed: 0, leadsPurged: 0, messagesRedacted: 0, approvalsRevoked: 0, copiesScrubbed: 0, failures: [] };
  const files = await repository.accountFiles(); report.files = files.length;
  for (const file of files) {
    try {
      const r = await repository.sweepFile(file);
      if (r.changed) report.changed++;
      report.leadsPurged += r.leadsPurged; report.messagesRedacted += r.messagesRedacted; report.approvalsRevoked += r.approvalsRevoked; report.copiesScrubbed += r.copiesScrubbed;
    } catch (error) {
      report.failures.push({ file: file.slice(0, 12), error: error instanceof SyntaxError ? "unreadable_state" : error instanceof Error ? error.message.slice(0, 80) : "unknown" });
    }
  }
  report.finishedAt = new Date(repository.clock()).toISOString();
  const status = path.join(repository.root, "..", "retention", "last-sweep.json");
  await fs.mkdir(path.dirname(status), { recursive: true, mode: 0o700 });
  await fs.writeFile(status + ".tmp", JSON.stringify(report, null, 2), { mode: 0o600 }); await fs.rename(status + ".tmp", status);
  return report;
}

const state = globalThis as typeof globalThis & { __noroRetentionSweeper?: NodeJS.Timeout };
/** Starts the periodic sweep once per process. NORO_CONTACT_RETENTION_SWEEP_MS=0 disables it (default hourly). */
export function startContactRetentionSweeper(env: NodeJS.ProcessEnv = process.env, run = () => sweepContactRetention()) {
  if (state.__noroRetentionSweeper || env.NODE_TEST_CONTEXT) return false;
  const interval = Number(env.NORO_CONTACT_RETENTION_SWEEP_MS ?? 3_600_000);
  if (!Number.isFinite(interval) || interval <= 0) return false;
  let running = false;
  const tick = async () => { if (running) return; running = true; try { const r = await run(); if (r.failures.length) console.error(JSON.stringify({ product: "outreach", event: "retention_sweep_failures", failures: r.failures.length })); } catch { console.error(JSON.stringify({ product: "outreach", event: "retention_sweep_unavailable" })); } finally { running = false; } };
  state.__noroRetentionSweeper = setInterval(tick, Math.max(60_000, interval));
  state.__noroRetentionSweeper.unref();
  void tick();
  return true;
}
