import type { ReactNode } from "react";
import { COLOR_HEX } from "@/lib/marketing/pipeline-data";

type IconProps = { className?: string; color?: string };

export function IconChip({
  color,
  children,
  className = "",
}: {
  color: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex h-9 w-9 items-center justify-center rounded-xl ${className}`}
      style={{
        background: `${color}22`,
        color,
        boxShadow: `inset 0 0 0 1px ${color}33`,
      }}
    >
      {children}
    </span>
  );
}

export function PipelineIcon({
  name,
  className = "h-4 w-4",
}: {
  name: string;
  className?: string;
}) {
  const props = {
    className,
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    viewBox: "0 0 24 24",
    "aria-hidden": true,
  };
  switch (name) {
    case "idea":
      return (
        <svg {...props}>
          <path d="M9 18h6" />
          <path d="M10 22h4" />
          <path d="M12 2a7 7 0 0 0-4 12c.6.6 1 1.4 1 2.2V18h6v-1.8c0-.8.4-1.6 1-2.2A7 7 0 0 0 12 2Z" />
        </svg>
      );
    case "blueprint":
      return (
        <svg {...props}>
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
        </svg>
      );
    case "list":
      return (
        <svg {...props}>
          <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />
        </svg>
      );
    case "nodes":
      return (
        <svg {...props}>
          <circle cx="5" cy="6" r="2" />
          <circle cx="19" cy="6" r="2" />
          <circle cx="12" cy="18" r="2" />
          <path d="M7 7.5 10.5 16M17 7.5 13.5 16" />
        </svg>
      );
    case "cube":
      return (
        <svg {...props}>
          <path d="m12 2 9 5v10l-9 5-9-5V7l9-5Z" />
          <path d="m12 12 9-5M12 12v10M12 12 3 7" />
        </svg>
      );
    case "brain":
      return (
        <svg {...props}>
          <path d="M9.5 2a4 4 0 0 0-3.5 6A3.5 3.5 0 0 0 7 15v3a2 2 0 0 0 2 2h1" />
          <path d="M14.5 2a4 4 0 0 1 3.5 6A3.5 3.5 0 0 1 17 15v3a2 2 0 0 1-2 2h-1" />
          <path d="M10 8h4M10 12h4" />
        </svg>
      );
    case "sparkles":
      return (
        <svg {...props}>
          <path d="m12 3 1.5 5.5L19 10l-5.5 1.5L12 17l-1.5-5.5L5 10l5.5-1.5L12 3Z" />
          <path d="m19 15 .8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z" />
        </svg>
      );
    case "code":
      return (
        <svg {...props}>
          <path d="m8 8-5 4 5 4M16 8l5 4-5 4M13 5l-2 14" />
        </svg>
      );
    case "rocket":
      return (
        <svg {...props}>
          <path d="M5 15c1.5 0 3.5-.5 5-2l6-6a4 4 0 0 0-1-6 4 4 0 0 0-6-1l-6 6c-1.5 1.5-2 3.5-2 5v4Z" />
          <path d="M9 15v4l-4 1 1-4Z" />
        </svg>
      );
    default:
      return null;
  }
}

export function FeatureIcon({
  name,
  className = "h-4 w-4",
}: {
  name: "prompt" | "workers" | "pipeline" | "output" | "shield" | "memory";
  className?: string;
}) {
  return (
    <span className={className}>
      <FeatureGlyph name={name} />
    </span>
  );
}

export function StatIcon({ name }: { name: string }) {
  const props = {
    className: "h-3.5 w-3.5",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    viewBox: "0 0 24 24",
    "aria-hidden": true,
  };
  if (name === "workers") {
    return (
      <svg {...props}>
        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
      </svg>
    );
  }
  if (name === "sprints") {
    return (
      <svg {...props}>
        <path d="M4 19V5M4 19h16M8 15l3-4 3 2 4-6" />
      </svg>
    );
  }
  if (name === "output") {
    return (
      <svg {...props}>
        <path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9l-6-6Z" />
        <path d="M14 3v6h6" />
      </svg>
    );
  }
  return (
    <svg {...props}>
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
    </svg>
  );
}

export function WorkerGlyph({ name }: { name: string }) {
  const props = {
    className: "h-4 w-4",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    viewBox: "0 0 24 24",
    "aria-hidden": true,
  };
  switch (name) {
    case "cursor":
      return (
        <svg {...props}>
          <path d="M4 4l7 16 2-7 7-2L4 4Z" />
        </svg>
      );
    case "claude":
      return (
        <svg {...props}>
          <path d="M12 3 4 19h4l1.5-3.5h5L16 19h4L12 3Z" />
        </svg>
      );
    case "qa":
      return (
        <svg {...props}>
          <path d="m9 12 2 2 4-4" />
          <circle cx="12" cy="12" r="9" />
        </svg>
      );
    case "github":
      return (
        <svg {...props} fill="currentColor" stroke="none">
          <path d="M12 2C6.5 2 2 6.6 2 12.2c0 4.5 2.9 8.3 6.9 9.6.5.1.7-.2.7-.5v-1.9c-2.8.6-3.4-1.4-3.4-1.4-.4-1.1-1-1.4-1-1.4-.9-.6.1-.6.1-.6 1 .1 1.5 1 1.5 1 .9 1.5 2.3 1.1 2.9.8.1-.7.3-1.1.6-1.3-2.2-.3-4.6-1.1-4.6-5 0-1.1.4-2 1-2.7-.1-.3-.4-1.3.1-2.7 0 0 .8-.3 2.8 1a9.3 9.3 0 0 1 5 0c2-1.3 2.8-1 2.8-1 .5 1.4.2 2.4.1 2.7.6.7 1 1.6 1 2.7 0 3.9-2.3 4.7-4.6 5 .4.3.7.9.7 1.9v2.8c0 .3.2.6.7.5 4-1.3 6.9-5.1 6.9-9.6C22 6.6 17.5 2 12 2Z" />
        </svg>
      );
    default:
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="3" />
          <path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2" />
        </svg>
      );
  }
}

export function PlayIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M8 5v14l11-7L8 5Z" />
    </svg>
  );
}

export function ArrowIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden
    >
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

export function MenuIcon({ open }: { open: boolean }) {
  return (
    <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      {open ? (
        <path d="M6 6l12 12M18 6 6 18" />
      ) : (
        <path d="M4 7h16M4 12h16M4 17h16" />
      )}
    </svg>
  );
}

export function SendIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="m22 2-7 20-4-9-9-4 20-7Z" />
      <path d="M22 2 11 13" />
    </svg>
  );
}

export function SocialIcon({ id }: { id: string }) {
  const props = {
    className: "h-4 w-4",
    viewBox: "0 0 24 24",
    fill: "currentColor",
    "aria-hidden": true,
  };
  if (id === "x") {
    return (
      <svg {...props}>
        <path d="M18.2 2H21l-6.6 7.5L22 22h-6.2l-4.9-6.4L5.4 22H2.6l7-8L2 2h6.3l4.4 5.8L18.2 2Zm-1.1 18h1.7L7 3.9H5.2L17.1 20Z" />
      </svg>
    );
  }
  if (id === "github") {
    return <WorkerGlyph name="github" />;
  }
  if (id === "linkedin") {
    return (
      <svg {...props}>
        <path d="M6.5 9H3V21h3.5V9ZM4.8 3A2 2 0 1 0 4.8 7a2 2 0 0 0 0-4ZM21 21h-3.5v-6.3c0-1.7-.7-2.5-1.9-2.5-1.2 0-1.9.9-1.9 2.5V21H10V9h3.4v1.6c.6-.9 1.7-1.9 3.6-1.9 2.6 0 4 1.6 4 5V21Z" />
      </svg>
    );
  }
  return (
    <svg {...props}>
      <path d="M23 7.5a3 3 0 0 0-2.1-2.1C19.2 5 12 5 12 5s-7.2 0-8.9.4A3 3 0 0 0 1 7.5 31.5 31.5 0 0 0 1 12a31.5 31.5 0 0 0 .1 4.5 3 3 0 0 0 2.1 2.1C4.8 19 12 19 12 19s7.2 0 8.9-.4a3 3 0 0 0 2.1-2.1A31.5 31.5 0 0 0 23 12a31.5 31.5 0 0 0 0-4.5ZM10 15.2V8.8L15.5 12 10 15.2Z" />
    </svg>
  );
}

export function brandColor(
  key: keyof typeof COLOR_HEX | string,
): string {
  return COLOR_HEX[key as keyof typeof COLOR_HEX] ?? COLOR_HEX.purple;
}

export function FeatureGlyph({
  name,
}: {
  name: "prompt" | "workers" | "pipeline" | "output" | "shield" | "memory";
}) {
  const props = {
    className: "h-4 w-4",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    viewBox: "0 0 24 24",
    "aria-hidden": true,
  };
  switch (name) {
    case "prompt":
      return (
        <svg {...props}>
          <path d="M12 3v3M12 18v3M3 12h3M18 12h3" />
          <circle cx="12" cy="12" r="4" />
        </svg>
      );
    case "workers":
      return (
        <svg {...props}>
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
        </svg>
      );
    case "pipeline":
      return (
        <svg {...props}>
          <path d="M4 12h4l3-7 3 14 3-7h3" />
        </svg>
      );
    case "output":
      return (
        <svg {...props}>
          <path d="m8 8-5 4 5 4M16 8l5 4-5 4" />
        </svg>
      );
    case "shield":
      return (
        <svg {...props}>
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
        </svg>
      );
    default:
      return (
        <svg {...props}>
          <path d="M12 2a7 7 0 0 1 7 7c0 4-3 6-3 9H8c0-3-3-5-3-9a7 7 0 0 1 7-7Z" />
          <path d="M9 21h6" />
        </svg>
      );
  }
}
