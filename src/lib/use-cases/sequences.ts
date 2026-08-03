import type { FunctionalRequirement } from "@/lib/requirements";
import type { SequenceDiagram, UseCase } from "./types";

const SEQUENCE_PATTERNS: Array<{
  id: string;
  name: string;
  match: RegExp;
  actors: string[];
  messages: Array<[string, string, string]>;
}> = [
  {
    id: "SEQ-AUTH",
    name: "Authentication",
    match: /auth|login|sign.?in/i,
    actors: ["Actor", "App", "Auth Service"],
    messages: [
      ["Actor", "App", "Submit credentials"],
      ["App", "Auth Service", "Validate"],
      ["Auth Service", "App", "Session token"],
      ["App", "Actor", "Confirm authenticated state"],
    ],
  },
  {
    id: "SEQ-PAY",
    name: "Payments",
    match: /pay|billing|checkout|invoice/i,
    actors: ["Actor", "App", "Billing"],
    messages: [
      ["Actor", "App", "Start checkout"],
      ["App", "Billing", "Create payment intent"],
      ["Billing", "App", "Authorization result"],
      ["App", "Actor", "Receipt / failure"],
    ],
  },
  {
    id: "SEQ-PROJECT",
    name: "Project Creation",
    match: /project|workspace/i,
    actors: ["Actor", "App", "Project Service"],
    messages: [
      ["Actor", "App", "Submit project details"],
      ["App", "Project Service", "Create project"],
      ["Project Service", "App", "Project id"],
      ["App", "Actor", "Open project"],
    ],
  },
  {
    id: "SEQ-NOTIF",
    name: "Notifications",
    match: /notif|alert|message/i,
    actors: ["System", "Notification Service", "Actor"],
    messages: [
      ["System", "Notification Service", "Enqueue event"],
      ["Notification Service", "Actor", "Deliver notification"],
      ["Actor", "Notification Service", "Mark read (optional)"],
    ],
  },
];

export function buildSequenceDiagrams(
  functional: FunctionalRequirement[],
  useCases: UseCase[],
): SequenceDiagram[] {
  const corpus = functional
    .map((r) => `${r.title} ${r.description}`)
    .join("\n");

  return SEQUENCE_PATTERNS.filter((p) => p.match.test(corpus)).map((p) => {
    const relatedRequirementIds = functional
      .filter((r) => p.match.test(`${r.title} ${r.description}`))
      .map((r) => r.id);
    const relatedUseCaseIds = useCases
      .filter((uc) =>
        uc.relatedRequirements.some((id) => relatedRequirementIds.includes(id)),
      )
      .map((uc) => uc.id);

    const lines = [
      "sequenceDiagram",
      ...p.actors.map((a) => `  participant ${sanitize(a)}`),
      ...p.messages.map(
        ([from, to, msg]) =>
          `  ${sanitize(from)}->>${sanitize(to)}: ${msg}`,
      ),
    ];

    return {
      id: p.id,
      name: p.name,
      relatedRequirementIds,
      relatedUseCaseIds,
      mermaid: lines.join("\n"),
    };
  });
}

function sanitize(label: string) {
  return label.replace(/[^a-zA-Z0-9]/g, "_");
}
