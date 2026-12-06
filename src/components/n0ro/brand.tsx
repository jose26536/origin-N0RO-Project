import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { Crosshair, Radar, ShieldCheck, ShoppingBag, Inbox } from "lucide-react";
import type { ProductNavKey } from "@/lib/noro-data/product-nav";
import { productNavByKey } from "@/lib/noro-data/product-nav";

/**
 * Display-only brand spelling for copy that comes from src/lib (product and plan
 * names, notices). The underlying values stay unchanged because some of them are
 * also sent to Stripe Checkout.
 */
export function brandCopy(text: string): string {
  return text.replace(/\bNORO\b/g, "N0RO");
}

export const PRODUCT_GLYPH: Record<ProductNavKey, typeof Crosshair> = {
  leads: Crosshair,
  commerce: ShoppingBag,
  verify: ShieldCheck,
  intelligence: Radar,
};

export function ProductIcon({ product, size = "md", className = "" }: { product: ProductNavKey; size?: "md" | "lg"; className?: string }) {
  const Icon = PRODUCT_GLYPH[product];
  const accent = productNavByKey(product).accent;
  return (
    <span
      className={`n-product-icon ${size === "lg" ? "n-product-icon--lg" : ""} ${className}`}
      style={{ "--accent": accent } as CSSProperties}
      aria-hidden
    >
      <Icon strokeWidth={1.8} />
    </span>
  );
}

/** The official 3D N0RO mark (unaltered asset). */
export function N0roMark({ size = 28, className = "" }: { size?: number; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/nor3.png"
      alt=""
      width={size}
      height={size}
      className={`block shrink-0 object-contain ${className}`}
      style={{ width: size, height: size, transform: "scale(1.55)" }}
    />
  );
}

export function N0roWordmark({ size = 26, className = "", href }: { size?: number; className?: string; href?: string }) {
  const inner = (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <span className="grid place-items-center overflow-hidden" style={{ width: size, height: size }}>
        <N0roMark size={size} />
      </span>
      <span className="text-[16px] font-semibold tracking-[-0.03em] text-[var(--fg-1)]">
        N0RO
      </span>
    </span>
  );
  return href ? (
    <Link href={href} aria-label="N0RO home" className="shrink-0">
      {inner}
    </Link>
  ) : (
    inner
  );
}

/* ---------------- Evidence vocabulary ---------------- */

const STATUS_META: Record<string, { cls: string; label: string }> = {
  OFFICIAL_SOURCE: { cls: "n-status--official", label: "Official source" },
  CROSS_VERIFIED: { cls: "n-status--cross", label: "Cross-verified" },
  SINGLE_SOURCE: { cls: "n-status--single", label: "Single source" },
  CONFLICTING: { cls: "n-status--conflict", label: "Conflicting" },
  REPORTED_NOT_PROVEN: { cls: "n-status--reported", label: "Not proven" },
  NOT_FOUND: { cls: "n-status--missing", label: "Not found" },
  AMBIGUOUS: { cls: "n-status--ambiguous", label: "Ambiguous" },
  HIGH: { cls: "n-status--official", label: "High" },
  MEDIUM: { cls: "n-status--single", label: "Medium" },
  LOW: { cls: "n-status--reported", label: "Low" },
  ACTIVE: { cls: "n-status--official", label: "Active" },
  EXPIRED: { cls: "n-status--missing", label: "Expired" },
  SUPERSEDED: { cls: "n-status--missing", label: "Superseded" },
};

export function StatusBadge({ status, label, className = "" }: { status: string; label?: string; className?: string }) {
  const meta = STATUS_META[status] ?? { cls: "n-status--missing", label: status.replaceAll("_", " ").toLowerCase() };
  return <span className={`n-status ${meta.cls} ${className}`}>{label ?? meta.label}</span>;
}

export function SourceTag({ name, date, href }: { name: string; date?: string | null; href?: string | null }) {
  const body = (
    <>
      <span className="n-source__name">{name}</span>
      {date ? <span>· {date.slice(0, 10)}</span> : null}
    </>
  );
  if (href && /^https?:\/\//i.test(href)) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className="n-source hover:text-[var(--fg-1)]">
        {body}
        <span aria-hidden>↗</span>
      </a>
    );
  }
  return <span className="n-source">{body}</span>;
}

export function ConfidenceMeter({ value, className = "", showLabel = true }: { value: number | null | undefined; className?: string; showLabel?: boolean }) {
  if (value == null || Number.isNaN(value)) {
    return <span className="n-mono text-[12px] text-[var(--fg-4)]">Unknown</span>;
  }
  const pct = Math.max(0, Math.min(100, value <= 1 ? value * 100 : value));
  return (
    <span className={`inline-flex min-w-[96px] items-center gap-2 ${className}`}>
      <span className="n-meter w-16 flex-none" role="meter" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label="Confidence">
        <span style={{ width: `${pct}%` }} />
      </span>
      {showLabel ? <span className="n-mono text-[12px] text-[var(--fg-2)]">{Math.round(pct)}%</span> : null}
    </span>
  );
}

export function EmptyPanel({ title, body, icon, action }: { title: string; body?: ReactNode; icon?: ReactNode; action?: ReactNode }) {
  return (
    <div className="n-empty">
      <span className="n-empty__icon">{icon ?? <Inbox className="h-4 w-4" />}</span>
      <p className="text-[14px] font-semibold text-[var(--fg-1)]">{title}</p>
      {body ? <p className="max-w-md text-[13px] leading-relaxed text-[var(--fg-3)]">{body}</p> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

export function PageHeader({
  product,
  eyebrow,
  title,
  description,
  actions,
}: {
  product?: ProductNavKey;
  eyebrow?: string;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="n-page-head">
      <div className="flex min-w-0 items-start gap-3.5">
        {product ? <ProductIcon product={product} size="lg" className="mt-0.5 hidden sm:grid" /> : null}
        <div className="min-w-0">
          {eyebrow ? <p className="n-eyebrow mb-1.5">{eyebrow}</p> : null}
          <h1 className="n-page-title">{title}</h1>
          {description ? <p className="mt-1.5 max-w-2xl text-[14px] leading-relaxed text-[var(--fg-3)]">{description}</p> : null}
        </div>
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}

export function Kpi({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="n-kpi">
      <p className="n-kpi__label">{label}</p>
      <p className="n-kpi__value">{value}</p>
      {hint ? <p className="n-kpi__hint">{hint}</p> : null}
    </div>
  );
}
