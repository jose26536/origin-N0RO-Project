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
      <div className="relative z-[1] flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 max-w-2xl">
          <div className="flex flex-wrap items-center gap-3">
            <NoroLogoMark size={36} />
            <AiNativeBadge size="sm" />
            <span className="noro-caption" style={{ color: accent }}>
              {product}
            </span>
          </div>
          <h1 className="noro-type-h1 mt-4 text-[1.85rem] sm:text-[2.25rem]">{title}</h1>
          <p className="noro-type-body-l mt-2 max-w-xl text-[1rem] text-[#D4D7E3]">{subtitle}</p>
        </div>
        {children ? <div className="relative z-[1] shrink-0">{children}</div> : null}
      </div>
    </header>
  );
}
