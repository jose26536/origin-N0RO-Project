"use client";

import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import type { DependencyGraph } from "@/lib/intelligence/types";
import { StudioCard } from "@/components/brain/studio/ui";

const LAYER_ORDER = [
  "business",
  "features",
  "database",
  "api",
  "frontend",
  "infrastructure",
  "deployment",
] as const;

const LAYER_Y: Record<(typeof LAYER_ORDER)[number], number> = {
  business: 28,
  features: 95,
  database: 165,
  api: 235,
  frontend: 305,
  infrastructure: 375,
  deployment: 445,
};

export function DependencyGraphView({ graph }: { graph: DependencyGraph }) {
  const [active, setActive] = useState<string | null>(null);

  const positioned = useMemo(() => {
    const byLayer = new Map<string, typeof graph.nodes>();
    for (const node of graph.nodes) {
      const list = byLayer.get(node.layer) ?? [];
      list.push(node);
      byLayer.set(node.layer, list);
    }
    const width = 920;
    const result = new Map<string, { x: number; y: number; node: (typeof graph.nodes)[number] }>();
    for (const layer of LAYER_ORDER) {
      const nodes = byLayer.get(layer) ?? [];
      nodes.forEach((node, index) => {
        const x =
          nodes.length === 1
            ? width / 2
            : 80 + (index * (width - 160)) / Math.max(nodes.length - 1, 1);
        result.set(node.id, { x, y: LAYER_Y[layer], node });
      });
    }
    return result;
  }, [graph]);

  const activeNode = active ? positioned.get(active) : null;

  return (
    <StudioCard className="overflow-hidden p-0">
      <div className="border-b border-white/[0.05] px-5 py-4">
        <p className="text-[11px] uppercase tracking-[0.16em] text-stone-500">
          Interactive graph
        </p>
        <p className="mt-1 text-[13px] text-stone-400">
          Business → Features → Database → API → Frontend → Infrastructure →
          Deployment
        </p>
      </div>
      <div className="overflow-x-auto">
        <svg
          viewBox="0 0 920 490"
          className="min-w-[720px] w-full"
          role="img"
          aria-label="Blueprint dependency graph"
        >
          {graph.edges.map((edge) => {
            const from = positioned.get(edge.from);
            const to = positioned.get(edge.to);
            if (!from || !to) return null;
            const highlighted =
              active === edge.from || active === edge.to || !active;
            return (
              <line
                key={edge.id}
                x1={from.x}
                y1={from.y}
                x2={to.x}
                y2={to.y}
                stroke={
                  highlighted
                    ? "rgba(231,229,228,0.28)"
                    : "rgba(231,229,228,0.06)"
                }
                strokeWidth={1.2}
              />
            );
          })}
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
                  {node.label.length > 18
                    ? `${node.label.slice(0, 16)}…`
                    : node.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      {activeNode ? (
        <div className="border-t border-white/[0.05] px-5 py-4">
          <p className="text-[12px] uppercase tracking-[0.14em] text-stone-500">
            {activeNode.node.layer}
          </p>
          <p className="mt-1 text-[15px] text-stone-100">
            {activeNode.node.label}
          </p>
          {activeNode.node.detail ? (
            <p className="mt-2 text-[13px] text-stone-500">
              {activeNode.node.detail}
            </p>
          ) : null}
        </div>
      ) : null}
    </StudioCard>
  );
}

export function HorizontalBar({
  label,
  value,
}: {
  label: string;
  value: number;
}) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between text-[12px]">
        <span className="text-stone-400">{label}</span>
        <span className="text-stone-200">{value}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
        <motion.div
          className="h-full rounded-full bg-stone-200"
          initial={{ width: 0 }}
          animate={{ width: `${value}%` }}
          transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
        />
      </div>
    </div>
  );
}
