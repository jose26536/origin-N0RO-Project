import { PlaygroundClient } from "@/components/noro-data/PlaygroundClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "N0RO Data playground",
  description: "Run FX and web endpoints against your N0RO Data key.",
};

export default function PlaygroundPage() {
  return <PlaygroundClient />;
}
