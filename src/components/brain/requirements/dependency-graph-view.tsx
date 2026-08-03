"use client";

import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import type { RequirementDependencyGraph } from "@/lib/requirements";
import { StudioCard } from "@/components/brain/studio/ui";

export function RequirementDependencyGraphView({
  graph,
}: {
  graph: RequirementDependencyGraph;
}) {
  const [active, setActive] = useState<string | null>(null);

  const positioned = useMemo(() => {
    const width = 920;
    const functional = graph.nodes.filter((n) => n.kind === "functional");
    const nfr = graph.nodes.filter((n) => n.kind === "non_functional");
    const map = new Map<
      string,
      { x: number; y: number; node: (typeof graph.nodes)[number] }
    >();

    functional.forEach((node, index) => {
      const x =
        functional.length === 1
          ? width / 2
          : 70 + (index * (width - 140)) / Math.max(functional.length - 1, 1);
      map.set(node.id, { x, y: 110, node });
    });
    nfr.forEach((node, index) => {
      const x =
        nfr.length === 1
          ? width / 2
          : 70 + (index * (width - 140)) / Math.max(nfr.length - 1, 1);
      map.set(node.id, { x, y: 280, node });
    });
    return map;
  }, [graph]);

  const activeNode = active ? positioned.get(active) : null;

  return (
    <StudioCard className="overflow-hidden p-0">
      <div className="border-b border-white/[0.05] px-5 py-4">
        <p className="text-[11px] uppercase tracking-[0.16em] text-stone-500">
          Interactive dependency graph
        </p>
        <p className="mt-1 text-[13px] text-stone-400">
          Edges follow `dependencies` on functional requirements. Cycles:{" "}
          {graph.cycles.length}.
        </p>
      </div>
      <div className="overflow-x-auto">
        <svg
          viewBox="0 0 920 360"
          className="min-w-[720px] w-full"
          role="img"
          aria-label="Requirements dependency graph"
        >
          {graph.edges.map((edge) => {
            const from = positioned.get(edge.from);
            const to = positioned.get(edge.to);
            if (!from || !to) return null;
            const highlighted =
              !active || active === edge.from || active === edge.to;
            return (
              <line
                key={edge.id}
                x1={from.x}
                y1={from.y}
                x2={to.x}
                y2={to.y}
                stroke={
                  highlighted
                    ? "rgba(231,229,228,0.3)"
                    : "rgba(231,229,228,0.06)"
                }
                strokeWidth={1.2}
                markerEnd="url(#arrow)"
              />
            );
          })}
          <defs>
            <marker
              id="arrow"
              markerWidth="8"
              markerHeight="8"
              refX="6"
              refY="3"
              orient="auto"
            >
              <path d="M0,0 L6,3 L0,6 Z" fill="rgba(231,229,228,0.35)" />
            </marker>
          </defs>
          {[...positioned.values()].map(({ x, y, node }) => {
            const isActive = active === node.id;
            return (
              <g
                key={node.id}
                transform={`translate(${x}, ${y})`}
                className="cursor-pointer"
                onClick={() =>
                  setActive((curr) => (curr === node.id ? null : node.id))
                }
              >
                <motion.circle
                  r={isActive ? 18 : 14}
                  fill={isActive ? "#e7e5e4" : "#1c1917"}
                  stroke="rgba(255,255,255,0.18)"
                  strokeWidth={1}
                  initial={false}
                  animate={{ r: isActive ? 18 : 14 }}
                />
                <text
                  y={36}
                  textAnchor="middle"
                  className="fill-stone-400"
                  style={{ fontSize: 10 }}
                >
                  {node.id}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      {activeNode ? (
        <div className="border-t border-white/[0.05] px-5 py-4">
          <p className="text-[12px] uppercase tracking-[0.14em] text-stone-500">
            {activeNode.node.kind} · {activeNode.node.priority}
          </p>
          <p className="mt-1 text-[15px] text-stone-100">
            {activeNode.node.id} — {activeNode.node.label}
          </p>
          <p className="mt-2 text-[12px] text-stone-500">
            Depends on:{" "}
            {graph.edges
              .filter((e) => e.to === activeNode.node.id)
              .map((e) => e.from)
              .join(", ") || "—"}
          </p>
        </div>
      ) : null}
    </StudioCard>
  );
}
