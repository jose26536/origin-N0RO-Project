import type { EngineeringSessionPayload } from "@/lib/engineering";
import type {
  FrontendArchitecturePackage,
  FrontendScreenSpec,
  FormsSpec,
  NavigationSpec,
  PermissionsSpec,
  StateManagementSpec,
} from "./types";

export function buildFrontendArchitecture(input: {
  startupName: string;
  screens: FrontendScreenSpec[];
  navigation: NavigationSpec;
  engineeringSession: EngineeringSessionPayload;
}): FrontendArchitecturePackage {
  const patterns =
    input.engineeringSession.softwareArchitecture?.decision?.join(", ") ??
    "Approved software architecture patterns";

  const overview = [
    `# Frontend Architecture — ${input.startupName}`,
    "",
    "This package describes the frontend architecture blueprint only.",
    "It does not contain React, Next.js, Vue, HTML, CSS, Tailwind, or implementation code.",
    "",
    `Software patterns (decision only): ${patterns}`,
    `Screens discovered: ${input.screens.length}`,
    `Protected routes: ${input.navigation.protectedRoutes.length}`,
  ].join("\n");

  const navigationGraphMermaid = [
    "flowchart LR",
    ...input.navigation.tree.map((n) =>
      n.screenId
        ? `  ${safe(n.id)}["${escape(n.label)}"]`
        : `  ${safe(n.id)}["${escape(n.label)}"]`,
    ),
    ...input.navigation.sidebar.slice(0, -1).map((id, i) => {
      const next = input.navigation.sidebar[i + 1];
      return next ? `  ${safe(`NAV-${id}`)} --> ${safe(`NAV-${next}`)}` : "";
    }).filter(Boolean),
  ].join("\n");

  return {
    overview,
    navigationGraphMermaid,
    stateManagement: buildState(input.screens),
    forms: buildForms(input.screens),
    permissions: buildPermissions(input.screens, input.navigation),
  };
}

function buildState(screens: FrontendScreenSpec[]): StateManagementSpec {
  return {
    globalState: [
      "Authenticated principal",
      "Feature flags / entitlements",
      "Theme and locale preferences",
    ],
    sessionState: [
      "Active workspace context",
      "Notification inbox cursor",
      ...screens
        .filter((s) => s.kind === "dashboard")
        .map((s) => `Session context for ${s.name}`),
    ],
    localState: [
      "Form field drafts",
      "Table selection",
      "Transient UI toggles",
    ],
    cache: [
      "Query result cache for list/detail screens",
      "Stale-while-revalidate for dashboard widgets",
    ],
    optimisticUpdates: screens
      .filter((s) => s.sourceCommandIds.length > 0)
      .map((s) => `Optimistic apply on ${s.name} mutations`),
    offlineStrategy:
      "Queue non-critical writes; block auth-critical flows when offline; reconcile on reconnect",
  };
}

function buildForms(screens: FrontendScreenSpec[]): FormsSpec {
  const formScreens = screens.filter(
    (s) => s.kind === "form" || s.kind === "auth" || s.kind === "wizard",
  );
  return {
    validationStrategy:
      "Validate against architectural contracts before submission; surface field and form-level errors",
    wizardStrategy:
      "Step-gated progression with draft persistence between wizard screens",
    errorStrategy:
      "Inline field errors plus summary banner; map API error contracts to UI messages",
    submissionFlow:
      "Draft → Validate → Confirm → Submit intent → Await result contract → Navigate",
    draftSaving: "Autosave drafts for form and wizard screens when authenticated",
    formScreenIds: formScreens.map((s) => s.id),
  };
}

function buildPermissions(
  screens: FrontendScreenSpec[],
  navigation: NavigationSpec,
): PermissionsSpec {
  return {
    roleVisibility: [
      ...new Set(screens.flatMap((s) => s.permissions)),
    ].slice(0, 40),
    routeGuards: navigation.protectedRoutes.map(
      (id) => `Guard route for screen ${id}`,
    ),
    featureAccess: screens
      .filter((s) => s.kind === "admin" || s.kind === "analytics")
      .map((s) => `Feature access for ${s.name}`),
    uiPermissions: screens.map((s) => `UI permission set for ${s.name}`),
  };
}

function safe(id: string): string {
  return id.replace(/[^a-zA-Z0-9]/g, "_");
}

function escape(label: string): string {
  return label.replace(/"/g, "'");
}
