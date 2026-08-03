import type { FunctionalRequirement } from "@/lib/requirements";
import type { StateMachine } from "./types";

type EntityPattern = {
  entity: string;
  match: RegExp;
  states: string[];
  transitions: Array<{ from: string; to: string; on: string }>;
};

const ENTITIES: EntityPattern[] = [
  {
    entity: "User Account",
    match: /auth|login|register|account|profile|user/i,
    states: ["Guest", "Registered", "Authenticated", "Locked"],
    transitions: [
      { from: "Guest", to: "Registered", on: "Register" },
      { from: "Registered", to: "Authenticated", on: "Login" },
      { from: "Authenticated", to: "Registered", on: "Logout" },
      { from: "Authenticated", to: "Locked", on: "Security lock" },
      { from: "Locked", to: "Registered", on: "Unlock / reset" },
    ],
  },
  {
    entity: "Project",
    match: /project|workspace/i,
    states: ["Draft", "Active", "Archived"],
    transitions: [
      { from: "Draft", to: "Active", on: "Publish / create" },
      { from: "Active", to: "Archived", on: "Archive" },
      { from: "Archived", to: "Active", on: "Restore" },
    ],
  },
  {
    entity: "Payment",
    match: /pay|billing|checkout|invoice|subscription/i,
    states: ["Initiated", "Authorized", "Captured", "Failed", "Refunded"],
    transitions: [
      { from: "Initiated", to: "Authorized", on: "Authorize" },
      { from: "Authorized", to: "Captured", on: "Capture" },
      { from: "Initiated", to: "Failed", on: "Decline" },
      { from: "Captured", to: "Refunded", on: "Refund" },
    ],
  },
  {
    entity: "Notification",
    match: /notif|alert|message/i,
    states: ["Queued", "Sent", "Read", "Failed"],
    transitions: [
      { from: "Queued", to: "Sent", on: "Deliver" },
      { from: "Sent", to: "Read", on: "Open" },
      { from: "Queued", to: "Failed", on: "Delivery error" },
    ],
  },
];

export function buildStateMachines(
  functional: FunctionalRequirement[],
): StateMachine[] {
  const corpus = functional
    .map((r) => `${r.title} ${r.description}`)
    .join("\n");

  return ENTITIES.filter((e) => e.match.test(corpus)).map((e, index) => {
    const relatedRequirementIds = functional
      .filter((r) => e.match.test(`${r.title} ${r.description}`))
      .map((r) => r.id);
    return {
      id: `SM-${String(index + 1).padStart(3, "0")}`,
      entity: e.entity,
      relatedRequirementIds,
      states: e.states,
      transitions: e.transitions,
    };
  });
}
