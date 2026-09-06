import { OperatorConsole } from "@/components/noro-data/OperatorConsole";
import { operatorPayload } from "@/lib/noro-data/operator";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "NORO Data operator",
};

export default function InternalDataPage() {
  return <OperatorConsole initial={operatorPayload() as never} />;
}
