/**
 * Customer gating for BlueprintView modes on current main.
 *
 * C0: none of these modes are production-audited for new customers.
 * Modes are not deleted. Internal /internal/proposals does not mount
 * BlueprintView — that existing operator path is unchanged.
 */

export const ALL_BLUEPRINT_MODES = [
  "command_center",
  "studio",
  "intelligence",
  "requirements",
  "use_cases",
  "domain_model",
  "engineering",
  "build_planner",
  "product_generator",
  "universal_artifact",
  "backend_package",
  "database_package",
  "api_package",
  "frontend_package",
  "qa_package",
  "project_specification",
  "cursor_package",
  "claude_package",
  "github_package",
  "package_orchestrator",
  "control_center",
  "knowledge_graph",
  "execution_os",
  "execution_sandbox",
  "build_agent",
  "ai_factory",
  "implementation_factory",
  "production_factory",
] as const;

export type BlueprintMode = (typeof ALL_BLUEPRINT_MODES)[number];

/** Empty until a mode is independently proven for customers. */
export const CUSTOMER_ALLOWED_BLUEPRINT_MODES: readonly BlueprintMode[] = [];

export const CUSTOMER_MODE_GATE_MESSAGE =
  "Operational Blueprint modules are not available on the customer surface yet.";

export function isBlueprintModeAllowedForCustomer(mode: string): boolean {
  return (CUSTOMER_ALLOWED_BLUEPRINT_MODES as readonly string[]).includes(mode);
}

export function filterNavGroupsForCustomer<
  T extends { id: string },
>(groups: Array<{ label: string; items: T[] }>): Array<{
  label: string;
  items: T[];
}> {
  return groups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) =>
        isBlueprintModeAllowedForCustomer(item.id),
      ),
    }))
    .filter((group) => group.items.length > 0);
}
