import type { ComponentRegistryItem } from "./types";

export type InterpretedFeedback = {
  componentId: string;
  instruction: string;
  targets: string[];
  layoutHint?: "sidebar" | "top";
  styleHints: string[];
  summary: string;
};

/** Map natural-language component feedback into a scoped AI patch instruction. */
export function interpretComponentFeedback(input: {
  component: ComponentRegistryItem;
  comment: string;
}): InterpretedFeedback {
  const text = input.comment.trim();
  const lower = text.toLowerCase();
  const styleHints: string[] = [];
  let layoutHint: "sidebar" | "top" | undefined;
  const targets = [input.component.id, ...input.component.dependencies.slice(0, 3)];

  if (/larger|bigger|increase size|scale up/.test(lower)) {
    styleHints.push("increase-size");
  }
  if (/smaller|reduce|compact/.test(lower)) {
    styleHints.push("decrease-size");
  }
  if (/top|header|above/.test(lower) && /button|cta|move/.test(lower)) {
    styleHints.push("move-to-top");
  }
  if (/bottom|footer|below/.test(lower) && /move/.test(lower)) {
    styleHints.push("move-to-bottom");
  }
  if (/blue|green|purple|orange|color|colour/.test(lower)) {
    styleHints.push("recolor");
  }
  if (/minimal|clean|simple/.test(lower)) {
    styleHints.push("minimal");
  }
  if (/premium|luxur|glass|apple|stripe/.test(lower)) {
    styleHints.push("premium");
  }
  if (/sidebar/.test(lower)) layoutHint = "sidebar";
  if (/top nav|top navigation|remove sidebar/.test(lower)) layoutHint = "top";
  if (/crowded|spacing|padding|gap/.test(lower)) {
    styleHints.push("spacing");
  }
  if (/font|typography|type/.test(lower)) {
    styleHints.push("typography");
  }

  const scoped = [
    `Component patch for ${input.component.name} (${input.component.id}).`,
    `Kind: ${input.component.kind}. Module: ${input.component.ownerModule}.`,
    `Customer request: ${text}`,
    styleHints.length ? `Style hints: ${styleHints.join(", ")}.` : "",
    layoutHint ? `Layout hint: ${layoutHint}.` : "",
    `Only regenerate affected component and dependencies: ${targets.join(", ")}.`,
    "Do not regenerate unrelated pages.",
  ]
    .filter(Boolean)
    .join(" ");

  return {
    componentId: input.component.id,
    instruction: scoped,
    targets,
    layoutHint,
    styleHints,
    summary: `Patch ${input.component.name}: ${text.slice(0, 80)}`,
  };
}

export function buildImproveInstructionFromPatch(
  interpreted: InterpretedFeedback,
): string {
  const parts = [interpreted.instruction];
  if (interpreted.styleHints.includes("recolor") && /blue/i.test(interpreted.instruction)) {
    parts.push("Use blue instead of purple.");
  }
  if (interpreted.styleHints.includes("minimal")) {
    parts.push("More minimal.");
  }
  if (interpreted.styleHints.includes("premium")) {
    parts.push("Make it more luxurious and premium.");
  }
  if (interpreted.styleHints.includes("glass") || /glass/i.test(interpreted.instruction)) {
    parts.push("Use glassmorphism.");
  }
  if (interpreted.layoutHint === "top") {
    parts.push("Remove sidebar — use top navigation.");
  }
  if (interpreted.layoutHint === "sidebar") {
    parts.push("Use sidebar navigation.");
  }
  if (interpreted.styleHints.includes("spacing")) {
    parts.push("More modern spacing — less crowded.");
  }
  return parts.join(" ");
}
