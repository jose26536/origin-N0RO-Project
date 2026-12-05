"use client";

import { useEffect, useRef } from "react";

type Chip = { label: string; detail: string; color: string; pos: string; z: number; delay: string };

/** Capability labels only — no figures, no customer data. */
const CHIPS: Chip[] = [
  { label: "GLEIF", detail: "Legal entity record", color: "#2BD982", pos: "left-[2%] top-[18%]", z: 90, delay: "0s" },
  { label: "SEC EDGAR", detail: "Issuer CIK match", color: "#7FB2FF", pos: "right-[0%] top-[10%]", z: 60, delay: "-2s" },
  { label: "Shopify catalog", detail: "Public observation", color: "#C77DFF", pos: "right-[-2%] bottom-[26%]", z: 110, delay: "-4s" },
  { label: "Confidence", detail: "Per field, inspectable", color: "#00D9FF", pos: "left-[0%] bottom-[18%]", z: 70, delay: "-1s" },
];

export function LogoStage3D({ className = "" }: { className?: string }) {
  const scene = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = scene.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    let tx = 0, ty = 0, cx = 0, cy = 0;
    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      tx = ((e.clientX - (r.left + r.width / 2)) / window.innerWidth) * 2;
      ty = ((e.clientY - (r.top + r.height / 2)) / window.innerHeight) * 2;
    };
    const tick = () => {
      cx += (tx - cx) * 0.06;
      cy += (ty - cy) * 0.06;
      el.style.setProperty("--ry", `${(cx * 10).toFixed(2)}deg`);
      el.style.setProperty("--rx", `${(-cy * 7).toFixed(2)}deg`);
      raf = requestAnimationFrame(tick);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    raf = requestAnimationFrame(tick);
    return () => {
      window.removeEventListener("pointermove", onMove);
      cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <div className={`relative aspect-square w-full select-none [perspective:1400px] ${className}`} aria-hidden>
      {/* ambient light */}
      <div className="absolute inset-[8%] rounded-full opacity-80 blur-[70px]" style={{ background: "radial-gradient(circle at 40% 40%, rgba(194,75,255,0.45), rgba(124,92,255,0.25) 40%, rgba(0,217,255,0.12) 65%, transparent 72%)" }} />

      <div
        ref={scene}
        className="absolute inset-0 [transform-style:preserve-3d]"
        style={{ transform: "rotateX(var(--rx, 0deg)) rotateY(var(--ry, 0deg))", transition: "transform 60ms linear" }}
      >
        {/* floor plane with orbital rings */}
        <div className="absolute inset-0 [transform-style:preserve-3d]" style={{ transform: "translateY(22%) rotateX(74deg)" }}>
          <div className="absolute inset-[6%] rounded-full border border-white/[0.07]" />
          <div className="n-anim absolute inset-[14%] rounded-full" style={{ background: "conic-gradient(from 0deg, transparent 0 62%, rgba(124,92,255,0.75) 72%, rgba(0,217,255,0.9) 78%, transparent 86%)", WebkitMask: "radial-gradient(farthest-side, transparent calc(100% - 2px), #000 calc(100% - 1px))", mask: "radial-gradient(farthest-side, transparent calc(100% - 2px), #000 calc(100% - 1px))", animation: "n-spin-slow 14s linear infinite" }} />
          <div className="absolute inset-[24%] rounded-full border border-dashed border-white/[0.09]" />
          <div className="n-anim absolute inset-[32%] rounded-full" style={{ background: "conic-gradient(from 180deg, transparent 0 70%, rgba(194,75,255,0.85) 80%, transparent 90%)", WebkitMask: "radial-gradient(farthest-side, transparent calc(100% - 2px), #000 calc(100% - 1px))", mask: "radial-gradient(farthest-side, transparent calc(100% - 2px), #000 calc(100% - 1px))", animation: "n-spin-slow 9s linear infinite reverse" }} />
          <div className="absolute inset-[38%] rounded-full" style={{ background: "radial-gradient(circle, rgba(124,92,255,0.55), rgba(46,127,255,0.18) 45%, transparent 70%)" }} />
          {/* grid on the floor */}
          <div className="absolute inset-[-10%] rounded-full opacity-60" style={{ backgroundImage: "linear-gradient(rgba(255,255,255,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.05) 1px, transparent 1px)", backgroundSize: "36px 36px", WebkitMask: "radial-gradient(circle, #000 20%, transparent 62%)", mask: "radial-gradient(circle, #000 20%, transparent 62%)" }} />
        </div>

        {/* the mark */}
        <div className="absolute inset-0 grid place-items-center [transform-style:preserve-3d]" style={{ transform: "translateZ(80px)" }}>
          <div className="n-anim relative w-[78%]" style={{ animation: "n-float 7s ease-in-out infinite" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/nor3.png"
              alt=""
              width={1024}
              height={1024}
              className="relative z-10 h-auto w-full"
              style={{ filter: "drop-shadow(0 30px 40px rgba(0,0,0,0.7)) drop-shadow(0 0 36px rgba(194,75,255,0.35)) drop-shadow(0 0 60px rgba(46,127,255,0.25))" }}
            />
            {/* reflection */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/nor3.png"
              alt=""
              width={1024}
              height={1024}
              className="pointer-events-none absolute left-0 top-[64%] h-auto w-full opacity-[0.18] blur-[2px]"
              style={{ transform: "scaleY(-0.55)", WebkitMask: "linear-gradient(to bottom, transparent 40%, #000)", mask: "linear-gradient(to bottom, transparent 40%, #000)" }}
            />
          </div>
        </div>

        {/* evidence chips at depth */}
        {CHIPS.map((c) => (
          <div key={c.label} className={`absolute ${c.pos} hidden sm:block`} style={{ transform: `translateZ(${c.z}px)` }}>
            <div className="n-anim rounded-xl border border-white/10 bg-[rgba(11,13,23,0.72)] px-3 py-2 shadow-[0_18px_40px_-18px_rgba(0,0,0,0.9)] backdrop-blur-md" style={{ animation: `n-float 8s ease-in-out ${c.delay} infinite` }}>
              <p className="flex items-center gap-1.5 font-mono text-[10.5px] font-medium uppercase tracking-[0.1em]" style={{ color: c.color }}>
                <span className="h-1.5 w-1.5 rounded-[2px]" style={{ background: c.color }} />
                {c.label}
              </p>
              <p className="mt-0.5 text-[11.5px] text-[var(--fg-2)]">{c.detail}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
