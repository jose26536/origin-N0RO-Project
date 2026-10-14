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
              className="flex h-12 w-12 items-center justify-center rounded-2xl border"
              style={{
                borderColor: `${accent}40`,
                background: `linear-gradient(145deg, ${accent}20, rgba(5,6,9,0.9))`,
                boxShadow: `0 0 28px ${accent}18`,
              }}
            >
              <NoroLogoMark size={32} />
            </div>
            <span className="text-[15px] font-bold tracking-[-0.03em] text-[#F8F9FB]">NORO</span>
            <AiNativeBadge size="sm" />
            <span
              className="rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em]"
              style={{
                color: accent,
                background: `${accent}14`,
                border: `1px solid ${accent}40`,
              }}
            >
              {product}
            </span>
          </div>
          <h1 className="noro-type-h1 mt-5 text-[1.85rem] sm:text-[2.35rem]">{title}</h1>
          <p className="noro-type-body-l mt-2 max-w-xl text-[1rem] text-[#D4D7E3]">{subtitle}</p>
        </div>
        {children ? <div className="relative z-[1] shrink-0">{children}</div> : null}
      </div>
    </header>
  );
}
