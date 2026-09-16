import { PlaygroundClient } from "@/components/noro-data/PlaygroundClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "NORO Data playground",
  description: "Run FX and web endpoints against your NORO Data key.",
};

export default function PlaygroundPage() {
  return <PlaygroundClient />;
}
