import type { FunctionalRequirement } from "@/lib/requirements";
import type { SystemFlow, UseCase } from "./types";

const FLOW_PATTERNS: Array<{
  id: string;
  name: string;
  match: RegExp;
  steps: string[];
}> = [
  {
    id: "FLOW-AUTH",
    name: "Authentication",
    match: /auth|login|sign.?in|session/i,
    steps: ["Open auth entry", "Submit credentials", "Validate", "Establish session", "Land on allowed home"],
  },
  {
    id: "FLOW-REG",
    name: "Registration",
    match: /register|sign.?up|onboard/i,
    steps: ["Open registration", "Submit profile", "Validate uniqueness", "Create account", "Confirm"],
  },
  {
    id: "FLOW-FORGOT",
    name: "Forgot Password",
    match: /forgot|reset password|password recovery/i,
    steps: ["Request reset", "Verify identity", "Set new password", "Confirm"],
  },
  {
    id: "FLOW-DASH",
    name: "Dashboard",
    match: /dashboard|home|overview/i,
    steps: ["Enter dashboard", "Load permitted widgets", "Render summary", "Navigate to detail"],
  },
  {
    id: "FLOW-PROJECT",
    name: "Project Creation",
    match: /project|workspace|create/i,
    steps: ["Start create", "Enter details", "Validate", "Persist", "Open project"],
  },
  {
    id: "FLOW-PAY",
    name: "Payment",
    match: /pay|billing|checkout|subscription|invoice/i,
    steps: ["Initiate payment", "Collect method", "Authorize", "Confirm", "Receipt"],
  },
  {
    id: "FLOW-NOTIF",
    name: "Notification",
    match: /notif|alert|message/i,
    steps: ["Event occurs", "Select recipients", "Deliver", "Mark state"],
  },
  {
    id: "FLOW-ADMIN",
    name: "Administration",
    match: /admin|moderate|manage users|console/i,
    steps: ["Admin authenticates", "Select resource", "Apply action", "Audit outcome"],
  },
];

/**
 * Only emit flows whose capabilities are present in requirements.
 */
export function buildSystemFlows(
  functional: FunctionalRequirement[],
  useCases: UseCase[],
): SystemFlow[] {
  const corpus = functional
    .map((r) => `${r.id} ${r.title} ${r.description}`)
    .join("\n");

  return FLOW_PATTERNS.filter((pattern) => pattern.match.test(corpus)).map(
    (pattern) => {
      const relatedReqs = functional
        .filter((r) => pattern.match.test(`${r.title} ${r.description}`))
        .map((r) => r.id);
      const relatedUseCases = useCases
        .filter((uc) =>
          uc.relatedRequirements.some((id) => relatedReqs.includes(id)),
        )
        .map((uc) => uc.id);

      return {
        id: pattern.id,
        name: pattern.name,
        relatedRequirementIds: relatedReqs,
        relatedUseCaseIds: relatedUseCases,
        steps: pattern.steps.map((label, i) => ({
          id: `${pattern.id}-S${i + 1}`,
          label,
        })),
      };
    },
  );
}
