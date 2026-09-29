/** AI-native star badge — used across marketing + dashboards. */
export function AiNativeBadge({
  size = "md",
  className = "",
}: {
  size?: "sm" | "md";
  className?: string;
}) {
  const pad = size === "sm" ? "px-2 py-0.5 text-[9px]" : "px-2.5 py-1 text-[10px]";
  return (
    <span
      className={`noro-ai-native inline-flex items-center gap-1.5 rounded-full font-semibold uppercase tracking-[0.12em] ${pad} ${className}`}
      aria-label="AI Native"
    >
      <span className="noro-ai-stars" aria-hidden>
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
          <path
            d="M6 1.1l1.2 2.55 2.8.35-2.1 1.9.6 2.75L6 7.3l-2.5 1.35.6-2.75-2.1-1.9 2.8-.35L6 1.1z"
            fill="currentColor"
          />
        </svg>
        <svg width="8" height="8" viewBox="0 0 12 12" fill="none" className="opacity-80">
          <path
            d="M6 1.1l1.2 2.55 2.8.35-2.1 1.9.6 2.75L6 7.3l-2.5 1.35.6-2.75-2.1-1.9 2.8-.35L6 1.1z"
            fill="currentColor"
          />
        </svg>
      </span>
      AI Native
    </span>
  );
}
