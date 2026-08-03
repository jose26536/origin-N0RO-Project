"use client";

type FlowNode = { id: string; label: string };

export function ArchitectureFlow({ nodes }: { nodes: FlowNode[] }) {
  return (
    <div className="overflow-x-auto">
      <svg
        viewBox={`0 0 240 ${Math.max(nodes.length * 72, 120)}`}
        className="min-w-[220px] w-full max-w-md"
        role="img"
        aria-label="Architecture flow diagram"
      >
        {nodes.map((node, index) => {
          const y = 24 + index * 72;
          return (
            <g key={node.id}>
              {index < nodes.length - 1 ? (
                <line
                  x1="120"
                  y1={y + 28}
                  x2="120"
                  y2={y + 56}
                  stroke="rgba(231,229,228,0.25)"
                  strokeWidth="1.5"
                />
              ) : null}
              <rect
                x="40"
                y={y - 16}
                width="160"
                height="40"
                rx="12"
                fill="#111111"
                stroke="rgba(255,255,255,0.08)"
              />
              <text
                x="120"
                y={y + 8}
                textAnchor="middle"
                fill="#f5f5f4"
                fontSize="12"
                fontFamily="ui-sans-serif, system-ui"
              >
                {node.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function ErDiagram({
  tables,
  relationships,
}: {
  tables: Array<{ name: string; columns: Array<{ name: string; type: string }> }>;
  relationships: Array<{ from: string; to: string; type: string }>;
}) {
  const width = Math.max(tables.length * 180, 360);
  return (
    <div className="overflow-x-auto">
      <svg
        viewBox={`0 0 ${width} 280`}
        className="min-h-[240px] w-full min-w-[320px]"
        role="img"
        aria-label="Entity relationship diagram"
      >
        {relationships.map((rel, index) => {
          const fromIndex = tables.findIndex((t) => t.name === rel.from);
          const toIndex = tables.findIndex((t) => t.name === rel.to);
          if (fromIndex < 0 || toIndex < 0) return null;
          const x1 = 90 + fromIndex * 180;
          const x2 = 90 + toIndex * 180;
          return (
            <g key={`${rel.from}-${rel.to}-${index}`}>
              <path
                d={`M ${x1} 120 C ${x1} 170, ${x2} 170, ${x2} 120`}
                fill="none"
                stroke="rgba(231,229,228,0.2)"
                strokeWidth="1.5"
              />
              <text
                x={(x1 + x2) / 2}
                y="175"
                textAnchor="middle"
                fill="#78716c"
                fontSize="10"
              >
                {rel.type}
              </text>
            </g>
          );
        })}
        {tables.slice(0, 5).map((table, index) => {
          const x = 20 + index * 180;
          return (
            <g key={table.name}>
              <rect
                x={x}
                y="24"
                width="160"
                height="96"
                rx="14"
                fill="#111111"
                stroke="rgba(255,255,255,0.08)"
              />
              <text x={x + 16} y="48" fill="#f5f5f4" fontSize="12">
                {table.name}
              </text>
              {table.columns.slice(0, 3).map((column, cIndex) => (
                <text
                  key={column.name}
                  x={x + 16}
                  y={70 + cIndex * 14}
                  fill="#a8a29e"
                  fontSize="10"
                >
                  {column.name}: {column.type}
                </text>
              ))}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function GanttTimeline({
  phases,
}: {
  phases: Array<{ name: string; durationWeeks: number; deliverables: string[] }>;
}) {
  const total = Math.max(
    phases.reduce((sum, phase) => sum + phase.durationWeeks, 0),
    1,
  );

  const positioned = phases.reduce<
    Array<{
      name: string;
      durationWeeks: number;
      deliverables: string[];
      left: number;
      width: number;
    }>
  >((acc, phase) => {
    const start = acc.reduce((sum, item) => sum + item.durationWeeks, 0);
    acc.push({
      ...phase,
      left: (start / total) * 100,
      width: (phase.durationWeeks / total) * 100,
    });
    return acc;
  }, []);

  return (
    <div className="space-y-4">
      {positioned.map((phase) => (
        <div key={phase.name}>
          <div className="mb-2 flex items-center justify-between gap-3 text-[13px]">
            <p className="text-stone-200">{phase.name}</p>
            <p className="text-stone-500">{phase.durationWeeks}w</p>
          </div>
          <div className="relative h-9 overflow-hidden rounded-full bg-white/[0.04]">
            <div
              className="absolute inset-y-1 rounded-full bg-stone-200/90"
              style={{
                left: `${phase.left}%`,
                width: `${Math.max(phase.width, 8)}%`,
              }}
            />
          </div>
          <p className="mt-2 text-[12px] text-stone-500">
            {phase.deliverables.slice(0, 3).join(" · ")}
          </p>
        </div>
      ))}
    </div>
  );
}
