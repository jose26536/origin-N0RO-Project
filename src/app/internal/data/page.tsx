import { requireInternalOperator } from "@/lib/auth/guards";
import { OperatorConsole } from "@/components/noro-data/OperatorConsole";
import { operatorPayload } from "@/lib/noro-data/operator";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "NORO Data operator",
};

export default async function InternalDataPage() {
  try {
    await requireInternalOperator();
  } catch {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-[#05060a] px-6">
        <p className="text-[14px] text-[#9b98a8]">DENIED</p>
      </main>
    );
  }
  return <OperatorConsole initial={await operatorPayload()} />;
}
