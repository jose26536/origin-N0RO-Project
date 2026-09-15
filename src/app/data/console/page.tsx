import { CustomerConsole } from "@/components/noro-data/CustomerConsole";
import { consoleSnapshot, readAccountId } from "@/lib/noro-data/console-session";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "NORO Data console",
};

export default async function DataConsolePage() {
  const id = await readAccountId();
  const snap = id ? await consoleSnapshot(id) : null;
  return (
    <div className="min-h-dvh bg-[#05060a] text-white">
      <CustomerConsole initial={snap} />
    </div>
  );
}
