import type {
  FrontendComponentSpec,
  FrontendScreenSpec,
  FrontendValidationIssue,
  NavigationSpec,
  UserFlowSpec,
} from "./types";

export function validateFrontendPackage(input: {
  screens: FrontendScreenSpec[];
  components: FrontendComponentSpec[];
  navigation: NavigationSpec;
  flows: UserFlowSpec[];
  prerequisitesOk: boolean;
  missingPrerequisites: string[];
}): FrontendValidationIssue[] {
  const issues: FrontendValidationIssue[] = [];

  if (!input.prerequisitesOk) {
    for (const miss of input.missingPrerequisites) {
      issues.push({
        id: crypto.randomUUID(),
        severity: "error",
        type: "missing_prerequisite",
        message: `Missing approved prerequisite: ${miss}`,
        screenId: null,
      });
    }
  }

  const names = new Map<string, string[]>();
  for (const s of input.screens) {
    const key = s.name.toLowerCase();
    const list = names.get(key) ?? [];
    list.push(s.id);
    names.set(key, list);
  }
  for (const [name, ids] of names) {
    if (ids.length > 1) {
      issues.push({
        id: crypto.randomUUID(),
        severity: "error",
        type: "duplicate_view",
        message: `Duplicate screen name "${name}"`,
        screenId: ids[0] ?? null,
      });
    }
  }

  const navScreenIds = new Set(
    input.navigation.tree.map((n) => n.screenId).filter(Boolean),
  );
  for (const s of input.screens) {
    if (!navScreenIds.has(s.id)) {
      issues.push({
        id: crypto.randomUUID(),
        severity: "warning",
        type: "broken_navigation",
        message: `Screen ${s.name} missing from navigation tree`,
        screenId: s.id,
      });
    }
    if (s.permissions.length === 0 && s.requiresAuth) {
      issues.push({
        id: crypto.randomUUID(),
        severity: "warning",
        type: "missing_permission",
        message: `Screen ${s.name} missing permissions`,
        screenId: s.id,
      });
    }
  }

  for (const id of input.navigation.protectedRoutes) {
    if (!input.screens.some((s) => s.id === id)) {
      issues.push({
        id: crypto.randomUUID(),
        severity: "error",
        type: "broken_navigation",
        message: `Protected route references missing screen ${id}`,
        screenId: id,
      });
    }
  }

  const referenced = new Set(input.components.flatMap((c) => c.screenIds));
  for (const s of input.screens) {
    if (!referenced.has(s.id)) {
      issues.push({
        id: crypto.randomUUID(),
        severity: "warning",
        type: "missing_component",
        message: `Screen ${s.name} has no architectural components`,
        screenId: s.id,
      });
    }
  }

  const formScreens = input.screens.filter(
    (s) => s.kind === "form" || s.kind === "auth" || s.kind === "wizard",
  );
  const formComponents = input.components.filter((c) => c.kind === "form");
  if (formScreens.length && formComponents.length === 0) {
    issues.push({
      id: crypto.randomUUID(),
      severity: "warning",
      type: "missing_form",
      message: "Form screens exist but no form components discovered",
      screenId: formScreens[0]?.id ?? null,
    });
  }

  if (input.flows.length === 0 && input.screens.length > 0) {
    issues.push({
      id: crypto.randomUUID(),
      severity: "warning",
      type: "missing_user_flow",
      message: "No user flows generated",
      screenId: null,
    });
  }

  const sidebarOnly = input.navigation.sidebar.filter(
    (id) => !input.screens.some((s) => s.id === id),
  );
  for (const id of sidebarOnly) {
    issues.push({
      id: crypto.randomUUID(),
      severity: "error",
      type: "broken_navigation",
      message: `Sidebar references missing screen ${id}`,
      screenId: id,
    });
  }

  // Unused screens: not in sidebar, top nav, or any flow besides generic navigation
  const used = new Set<string>([
    ...input.navigation.sidebar,
    ...input.navigation.topNavigation,
    ...input.flows
      .filter((f) => f.id !== "FLOW-navigation")
      .flatMap((f) => f.screenIds),
  ]);
  for (const s of input.screens) {
    if (!used.has(s.id) && input.screens.length > 3 && s.kind === "list") {
      issues.push({
        id: crypto.randomUUID(),
        severity: "warning",
        type: "unused_screen",
        message: `Screen ${s.name} not referenced in primary navigation or focused flows`,
        screenId: s.id,
      });
    }
  }

  return issues;
}
