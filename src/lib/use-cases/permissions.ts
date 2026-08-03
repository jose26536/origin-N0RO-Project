import type { PermissionRow, UseCase } from "./types";

export function buildPermissionsMatrix(useCases: UseCase[]): PermissionRow[] {
  const rows: PermissionRow[] = [];

  for (const uc of useCases) {
    const role = /^pending|^unknown/i.test(uc.primaryActor)
      ? "Unassigned"
      : uc.primaryActor;
    const resource = uc.name;
    const action = `Execute ${uc.name}`;
    const businessRule =
      uc.businessRules[0] ??
      `${uc.id} may only run when preconditions hold`;

    rows.push({
      role,
      action,
      resource,
      businessRule,
      relatedUseCaseIds: [uc.id],
    });

    for (const secondary of uc.secondaryActors) {
      rows.push({
        role: secondary,
        action: `Assist ${uc.name}`,
        resource,
        businessRule: `${secondary} participates only as secondary actor on ${uc.id}`,
        relatedUseCaseIds: [uc.id],
      });
    }
  }

  // Deterministic de-dupe by role+action+resource
  const seen = new Set<string>();
  return rows.filter((row) => {
    const key = `${row.role}|${row.action}|${row.resource}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
