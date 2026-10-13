import { promises as fs } from "node:fs";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import type { OutreachState } from "./types";
import { enforceContactRetention } from "./contact-retention";
const empty = (): OutreachState => ({ messages: [], approvals: [], events: [], disabledCampaigns: [], suppressions: [] });
/** Atomic durable snapshots and exclusive cross-process account leases. A stranded lease fails closed.
 * Contact retention is enforced on every read and before every transaction, so expired contact data is never served,
 * approved or sent even if the periodic sweep has not run. */
export class OutreachRepository {
  constructor(readonly root = path.join(process.env.NORO_DATA_ROOT || path.join(process.cwd(), ".noro-data"), "outreach"), readonly clock: () => number = Date.now) {}
  private file(accountId: string) { return path.join(this.root, createHash("sha256").update(accountId).digest("hex") + ".json"); }
  async transaction<T>(accountId: string, run: (state: OutreachState, checkpoint: () => Promise<void>) => Promise<T>): Promise<T> {
    if (!accountId) throw Error("unauthorized");
    await fs.mkdir(this.root, { recursive: true, mode: 0o700 });
    const file = this.file(accountId), lock = file + ".lock";
    try { await fs.mkdir(lock, { mode: 0o700 }); } catch (e) { if ((e as NodeJS.ErrnoException).code === "EEXIST") throw Error("outreach_busy"); throw e; }
    try {
      let state: OutreachState;
      try { state = JSON.parse(await fs.readFile(file, "utf8")); } catch (e) { if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e; state = empty(); }
      enforceContactRetention(state, this.clock());
      const checkpoint = async () => {
        const temporary = file + "." + randomUUID() + ".tmp";
        const handle = await fs.open(temporary, "wx", 0o600);
        try { await handle.writeFile(JSON.stringify(state)); await handle.sync(); } finally { await handle.close(); }
        await fs.rename(temporary, file);
        const dir = await fs.open(this.root, "r"); try { await dir.sync(); } finally { await dir.close(); }
      };
      const result = await run(state, checkpoint); await checkpoint(); return result;
    } finally { await fs.rmdir(lock); }
  }
  async locate(query: { providerId?: string; messageId?: string }) {
    let files: string[]; try { files = await fs.readdir(this.root); } catch(e) { if ((e as NodeJS.ErrnoException).code === "ENOENT") return null; throw e; }
    for (const file of files.filter(f=>/^[a-f0-9]{64}\.json$/.test(f))) {
      const state: OutreachState = JSON.parse(await fs.readFile(path.join(this.root,file),"utf8"));
      enforceContactRetention(state, this.clock());
      const message = state.messages.find(m=>query.providerId ? m.providerId===query.providerId : m.id===query.messageId);
      if(message) return message;
    }
    return null;
  }
  async read(accountId: string): Promise<OutreachState> {
    if (!accountId) throw Error("unauthorized");
    let state: OutreachState;
    try { state = JSON.parse(await fs.readFile(this.file(accountId), "utf8")); } catch (e) { if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e; return empty(); }
    enforceContactRetention(state, this.clock()); return state;
  }
  /** Account files present on disk (hashed names). */
  async accountFiles() { try { return (await fs.readdir(this.root)).filter(f=>/^[a-f0-9]{64}\.json$/.test(f)).sort(); } catch (e) { if ((e as NodeJS.ErrnoException).code === "ENOENT") return []; throw e; } }
  /** Retention sweep of one account file by its hashed name, under the same exclusive lease as transactions. */
  async sweepFile(name: string) {
    if (!/^[a-f0-9]{64}\.json$/.test(name)) throw Error("invalid_account_file");
    const file = path.join(this.root, name), lock = file + ".lock";
    try { await fs.mkdir(lock, { mode: 0o700 }); } catch (e) { if ((e as NodeJS.ErrnoException).code === "EEXIST") throw Error("outreach_busy"); throw e; }
    try {
      const state: OutreachState = JSON.parse(await fs.readFile(file, "utf8")), result = enforceContactRetention(state, this.clock());
      if (result.changed) {
        const temporary = file + "." + randomUUID() + ".tmp", handle = await fs.open(temporary, "wx", 0o600);
        try { await handle.writeFile(JSON.stringify(state)); await handle.sync(); } finally { await handle.close(); }
        await fs.rename(temporary, file);
      }
      return result;
    } finally { await fs.rmdir(lock); }
  }
}
