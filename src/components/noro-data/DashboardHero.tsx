import { AiNativeBadge } from "./AiNativeBadge";
import { NoroLogoMark } from "@/app/(marketing)/_components/noro-logo";

export function DashboardHero({
  product,
  title,
  subtitle,
  accent = "#7C5CFF",
  children,
}: {
  product: string;
  title: string;
  subtitle: string;
  accent?: string;
  children?: React.ReactNode;
}) {
  return (
    <header className="noro-dash-hero mb-8">
      <div className="relative z-[1] flex flex-wrap items-start justify-between gap-5">
        <div className="min-w-0 max-w-2xl">
          <div className="flex flex-wrap items-center gap-3">
            <div
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-black/30"
            >
              <NoroLogoMark size={28} />
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)]">N0RO</p>
              <p className="text-[15px] font-semibold tracking-tight text-[var(--text-primary)]" style={{ color: accent }}>
                {product}
              </p>
            </div>
            <AiNativeBadge size="sm" />
          </div>
          <h1 className="noro-type-h1 mt-5 text-[1.85rem] sm:text-[2.35rem]">{title}</h1>
          <p className="noro-type-body-l mt-2 max-w-xl text-[1rem] text-[#D4D7E3]">{subtitle}</p>
        </div>
        {children ? <div className="relative z-[1] shrink-0">{children}</div> : null}
      </div>
    </header>
  );
}
