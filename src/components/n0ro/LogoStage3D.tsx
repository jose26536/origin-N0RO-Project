"use client";

import { useEffect, useRef } from "react";

type Chip = { label: string; detail: string; color: string; pos: string; z: number };

/** The sources the mark stands on. Capability labels only — no figures, no customer data. */
const CHIPS: Chip[] = [
  { label: "GLEIF", detail: "Legal entity record", color: "#4ee59a", pos: "left-[0%] top-[20%]", z: 90 },
  { label: "SEC EDGAR", detail: "Issuer CIK match", color: "#7fb2ff", pos: "right-[0%] top-[12%]", z: 60 },
  { label: "Shopify catalog", detail: "Public observation", color: "#d9a2ff", pos: "right-[-2%] bottom-[26%]", z: 110 },
  { label: "Confidence", detail: "Per field, inspectable", color: "#b9bccc", pos: "left-[0%] bottom-[18%]", z: 70 },
];

/**
 * The official 3D N0RO mark (public/nor3.png, unaltered) in a perspective scene.
 * Motion has one job: the scene tilts toward the pointer, then settles. No idle animation.
 */
export function LogoStage3D({ className = "" }: { className?: string }) {
  const scene = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = scene.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    let tx = 0, ty = 0, cx = 0, cy = 0;
    const tick = () => {
      cx += (tx - cx) * 0.12;
      cy += (ty - cy) * 0.12;
      el.style.setProperty("--ry", `${(cx * 8).toFixed(2)}deg`);
      el.style.setProperty("--rx", `${(-cy * 5).toFixed(2)}deg`);
      raf = Math.abs(tx - cx) + Math.abs(ty - cy) > 0.001 ? requestAnimationFrame(tick) : 0;
    };
    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      tx = Math.max(-1, Math.min(1, ((e.clientX - (r.left + r.width / 2)) / window.innerWidth) * 2));
      ty = Math.max(-1, Math.min(1, ((e.clientY - (r.top + r.height / 2)) / window.innerHeight) * 2));
      if (!raf) raf = requestAnimationFrame(tick);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <div className={`relative aspect-square w-full select-none [perspective:1400px] ${className}`} aria-hidden>
      <div ref={scene} className="absolute inset-0 [transform-style:preserve-3d]" style={{ transform: "rotateX(var(--rx, 0deg)) rotateY(var(--ry, 0deg))" }}>
        {/* floor: hairline rings and grid, static */}
        <div className="absolute inset-0 [transform-style:preserve-3d]" style={{ transform: "translateY(22%) rotateX(74deg)" }}>
          <div className="absolute inset-[6%] rounded-full border border-white/[0.08]" />
          <div className="absolute inset-[20%] rounded-full border border-white/[0.06]" />
          <div className="absolute inset-[34%] rounded-full border border-dashed border-white/[0.1]" />
          <div
            className="absolute inset-[-10%] rounded-full opacity-60"
            style={{ backgroundImage: "linear-gradient(rgba(255,255,255,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.05) 1px, transparent 1px)", backgroundSize: "36px 36px", WebkitMask: "radial-gradient(circle, #000 20%, transparent 62%)", mask: "radial-gradient(circle, #000 20%, transparent 62%)" }}
          />
        </div>

        {/* the mark */}
        <div className="absolute inset-0 grid place-items-center [transform-style:preserve-3d]" style={{ transform: "translateZ(80px)" }}>
          <div className="relative w-[74%]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/nor3.png" alt="" width={1024} height={1024} className="relative z-10 h-auto w-full" style={{ filter: "drop-shadow(0 28px 36px rgba(0,0,0,0.7))" }} />
            {/* reflection on the floor */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/nor3.png"
              alt=""
              width={1024}
              height={1024}
              className="pointer-events-none absolute left-0 top-[64%] h-auto w-full opacity-[0.14]"
              style={{ transform: "scaleY(-0.55)", WebkitMask: "linear-gradient(to bottom, transparent 40%, #000)", mask: "linear-gradient(to bottom, transparent 40%, #000)" }}
            />
          </div>
        </div>

        {/* evidence sources at depth */}
        {CHIPS.map((c) => (
          <div key={c.label} className={`absolute ${c.pos} hidden sm:block`} style={{ transform: `translateZ(${c.z}px)` }}>
            <div className="rounded-[var(--r-sm)] border border-[var(--line-2)] bg-[var(--ink-2)] px-3 py-2">
              <p className="flex items-center gap-2 font-mono text-[12px] font-medium uppercase tracking-[0.06em]" style={{ color: c.color }}>
                <span className="h-1.5 w-1.5 rounded-[2px]" style={{ background: c.color }} />
                {c.label}
              </p>
              <p className="mt-0.5 text-[12px] text-[var(--fg-2)]">{c.detail}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
