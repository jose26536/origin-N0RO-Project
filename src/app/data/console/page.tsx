import { CustomerConsole } from "@/components/noro-data/CustomerConsole";
import { consoleSnapshot, readAccountId } from "@/lib/noro-data/console-session";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "NORO Data console",
  description: "API keys, credits, usage, and TEST prepaid top-up.",
};

export default async function DataConsolePage() {
  const id = await readAccountId();
  const snap = id ? await consoleSnapshot(id) : null;
  return <CustomerConsole initial={snap} />;
}
