import type { UseCase, UserJourneyMap } from "./types";

export function buildUserJourneyMap(useCases: UseCase[]): UserJourneyMap {
  const roles = [
    ...new Set(
      useCases
        .map((uc) => uc.primaryActor)
        .filter((a) => !/^pending|^unknown/i.test(a)),
    ),
  ];

  const nodes = useCases.map((uc) => ({
    id: `JN-${uc.id}`,
    role: /^pending|^unknown/i.test(uc.primaryActor)
      ? "Unassigned"
      : uc.primaryActor,
    label: uc.name,
    useCaseId: uc.id,
  }));

  const edges: UserJourneyMap["edges"] = [];
  // Connect by use-case dependency order
  for (const uc of useCases) {
    for (const dep of uc.dependencies) {
      const from = nodes.find((n) => n.useCaseId === dep);
      const to = nodes.find((n) => n.useCaseId === uc.id);
      if (from && to) {
        edges.push({
          id: `${from.id}->${to.id}`,
          from: from.id,
          to: to.id,
        });
      }
    }
  }

  // Ensure one connected map: chain remaining nodes per role in stable order
  for (const role of [...roles, "Unassigned"]) {
    const roleNodes = nodes.filter((n) => n.role === role);
    for (let i = 0; i < roleNodes.length - 1; i++) {
      const id = `${roleNodes[i].id}~${roleNodes[i + 1].id}`;
      if (edges.some((e) => e.id === id || (e.from === roleNodes[i].id && e.to === roleNodes[i + 1].id))) {
        continue;
      }
      edges.push({
        id,
        from: roleNodes[i].id,
        to: roleNodes[i + 1].id,
      });
    }
  }

  // Bridge roles: first node of role N → first node of role N+1
  for (let i = 0; i < roles.length - 1; i++) {
    const a = nodes.find((n) => n.role === roles[i]);
    const b = nodes.find((n) => n.role === roles[i + 1]);
    if (a && b) {
      edges.push({
        id: `bridge-${roles[i]}-${roles[i + 1]}`,
        from: a.id,
        to: b.id,
      });
    }
  }

  return { nodes, edges, roles };
}
