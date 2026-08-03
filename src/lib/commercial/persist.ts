import type { ProposalSectionContent, ProposalSectionData } from "@/lib/proposal/types";
import {
  COMMERCIAL_SECTION_KEY,
  type CommercialWorkspace,
} from "./types";

const PREFIX = "NORO_COMMERCIAL_V1:";

export function encodeCommercialSection(
  workspace: CommercialWorkspace,
): ProposalSectionData {
  return {
    key: COMMERCIAL_SECTION_KEY,
    title: "Commercial Intelligence",
    sortOrder: 99,
    content: {
      headline: `Commercial workspace v${workspace.version}`,
      paragraphs: [`${PREFIX}${JSON.stringify(workspace)}`],
      metrics: [
        { label: "Total", value: String(workspace.total) },
        { label: "Currency", value: workspace.currency },
        { label: "Risk", value: workspace.analysis.riskBand },
        { label: "Confidence", value: `${Math.round(workspace.analysis.confidence * 100)}%` },
      ],
    },
  };
}

export function decodeCommercialWorkspace(
  sections: Array<{ key: string; content: ProposalSectionContent }>,
): CommercialWorkspace | null {
  const section = sections.find((s) => s.key === COMMERCIAL_SECTION_KEY);
  if (!section) return null;
  const blob = section.content.paragraphs?.find((p) => p.startsWith(PREFIX));
  if (!blob) return null;
  try {
    return JSON.parse(blob.slice(PREFIX.length)) as CommercialWorkspace;
  } catch {
    return null;
  }
}

export function upsertCommercialInSections(
  sections: ProposalSectionData[],
  workspace: CommercialWorkspace,
): ProposalSectionData[] {
  const encoded = encodeCommercialSection(workspace);
  const without = sections.filter((s) => s.key !== COMMERCIAL_SECTION_KEY);
  return [...without, encoded];
}
