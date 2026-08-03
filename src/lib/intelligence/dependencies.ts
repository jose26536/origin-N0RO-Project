import type { BlueprintPayload } from "@/lib/brain/types";
import type { DependencyEdge, DependencyGraph, DependencyNode } from "./types";

export function buildDependencyGraph(
  blueprint: BlueprintPayload,
): DependencyGraph {
  const nodes: DependencyNode[] = [];
  const edges: DependencyEdge[] = [];

  const businessId = "layer-business";
  nodes.push({
    id: businessId,
    label: blueprint.startupName || "Business",
    layer: "business",
    detail: blueprint.business?.businessModel?.slice(0, 120),
  });

  const featureIds: string[] = [];
  for (const feature of (blueprint.technical?.recommendedFeatures ?? []).slice(
    0,
    8,
  )) {
    const id = `feature-${slug(feature.name)}`;
    featureIds.push(id);
    nodes.push({
      id,
      label: feature.name,
      layer: "features",
      detail: feature.priority,
    });
    edges.push({
      id: `e-${businessId}-${id}`,
      from: businessId,
      to: id,
      label: "requires",
    });
  }

  const tableIds: string[] = [];
  for (const table of (blueprint.database?.tables ?? []).slice(0, 8)) {
    const id = `db-${slug(table.name)}`;
    tableIds.push(id);
    nodes.push({
      id,
      label: table.name,
      layer: "database",
      detail: table.purpose.slice(0, 80),
    });
  }

  const apiIds: string[] = [];
  for (const endpoint of (blueprint.api?.endpoints ?? []).slice(0, 10)) {
    const id = `api-${slug(`${endpoint.method}-${endpoint.path}`)}`;
    apiIds.push(id);
    nodes.push({
      id,
      label: `${endpoint.method} ${endpoint.path}`,
      layer: "api",
      detail: endpoint.description.slice(0, 80),
    });
  }

  const pageIds: string[] = [];
  for (const page of (blueprint.product?.applicationPages ?? []).slice(0, 8)) {
    const id = `ui-${slug(page.name)}`;
    pageIds.push(id);
    nodes.push({
      id,
      label: page.name,
      layer: "frontend",
      detail: page.purpose.slice(0, 80),
    });
  }

  const infraId = "layer-infra";
  nodes.push({
    id: infraId,
    label: "Infrastructure",
    layer: "infrastructure",
    detail: [
      blueprint.architecture?.storage,
      blueprint.architecture?.authentication,
    ]
      .filter(Boolean)
      .join(" · ")
      .slice(0, 120),
  });

  const deployId = "layer-deploy";
  nodes.push({
    id: deployId,
    label: "Deployment",
    layer: "deployment",
    detail: blueprint.roadmap?.estimatedTimeline?.slice(0, 100),
  });

  // Connect layers
  for (const fid of featureIds) {
    const matchedTable = tableIds.find((tid) =>
      related(fid, tid, nodes),
    );
    if (matchedTable) {
      edges.push({
        id: `e-${fid}-${matchedTable}`,
        from: fid,
        to: matchedTable,
        label: "persists",
      });
    } else if (tableIds[0]) {
      edges.push({
        id: `e-${fid}-${tableIds[0]}`,
        from: fid,
        to: tableIds[0],
        label: "persists",
      });
    }
  }

  for (let i = 0; i < Math.min(tableIds.length, apiIds.length); i++) {
    edges.push({
      id: `e-${tableIds[i]}-${apiIds[i]}`,
      from: tableIds[i],
      to: apiIds[i],
      label: "exposes",
    });
  }

  for (let i = 0; i < Math.min(apiIds.length, pageIds.length); i++) {
    edges.push({
      id: `e-${apiIds[i]}-${pageIds[i]}`,
      from: apiIds[i],
      to: pageIds[i],
      label: "powers",
    });
  }

  for (const pid of pageIds.slice(0, 3)) {
    edges.push({
      id: `e-${pid}-${infraId}`,
      from: pid,
      to: infraId,
      label: "runs on",
    });
  }

  edges.push({
    id: `e-${infraId}-${deployId}`,
    from: infraId,
    to: deployId,
    label: "ships via",
  });

  if (featureIds.length === 0) {
    nodes.push({
      id: "feature-mvp",
      label: "Core MVP",
      layer: "features",
    });
    edges.push({
      id: "e-business-mvp",
      from: businessId,
      to: "feature-mvp",
    });
  }

  return { nodes, edges };
}

function slug(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
}

function related(
  featureId: string,
  tableId: string,
  nodes: DependencyNode[],
): boolean {
  const feature = nodes.find((n) => n.id === featureId)?.label.toLowerCase() ?? "";
  const table = nodes.find((n) => n.id === tableId)?.label.toLowerCase() ?? "";
  if (!feature || !table) return false;
  const fTokens = feature.split(/\s+/).filter((t) => t.length > 3);
  return fTokens.some((t) => table.includes(t) || t.includes(table));
}
