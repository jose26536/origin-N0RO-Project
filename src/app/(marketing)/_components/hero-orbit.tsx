"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";

const NODES = [
  { id: "api", label: "API", href: "/data/api", x: "6%", y: "18%" },
  { id: "data", label: "DATA", href: "/data", x: "42%", y: "2%" },
  { id: "intel", label: "INTELLIGENCE", href: "/data/intelligence", x: "70%", y: "16%" },
  { id: "leads", label: "LEADS", href: "/data/leads", x: "0%", y: "52%" },
  { id: "signals", label: "SIGNALS", href: "/data/intelligence?tab=signals", x: "78%", y: "54%" },
  { id: "pay", label: "PAY", href: "#noro-pay", x: "38%", y: "86%" },
] as const;

/** Decorative network nodes around the existing 3D N. Does not modify the N. */
export default function HeroOrbit() {
  const reduce = useReducedMotion();

  return (
    <div className="pointer-events-none absolute inset-0 z-20" aria-hidden={false}>
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
        <defs>
          <linearGradient id="noro-orbit-line" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="rgba(110,168,255,0.0)" />
            <stop offset="50%" stopColor="rgba(168,85,247,0.45)" />
            <stop offset="100%" stopColor="rgba(110,168,255,0.0)" />
          </linearGradient>
        </defs>
        {NODES.map((node) => (
          <line
            key={node.id}
            x1="50"
            y1="48"
            x2={parseFloat(node.x) + 8}
            y2={parseFloat(node.y) + 4}
            stroke="url(#noro-orbit-line)"
            strokeWidth="0.35"
          />
        ))}
      </svg>

      {!reduce ? (
        <motion.div
          className="absolute inset-[10%] rounded-full border border-[rgba(110,168,255,0.12)]"
          animate={{ rotate: 360 }}
          transition={{ duration: 48, repeat: Infinity, ease: "linear" }}
        >
          <span className="absolute left-1/2 top-0 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-[#6ea8ff] shadow-[0_0_10px_#6ea8ff]" />
          <span className="absolute bottom-[18%] right-0 h-1 w-1 rounded-full bg-[#a855f7] shadow-[0_0_8px_#a855f7]" />
        </motion.div>
      ) : null}

      {NODES.map((node, i) => (
        <motion.div
          key={node.id}
          className="pointer-events-auto absolute"
          style={{ left: node.x, top: node.y }}
          animate={reduce ? undefined : { y: [0, i % 2 === 0 ? -6 : 6, 0] }}
          transition={
            reduce
              ? undefined
              : { duration: 4.4 + i * 0.35, repeat: Infinity, ease: "easeInOut", delay: i * 0.2 }
          }
        >
          <Link
            href={node.href}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-[#0e1118]/88 px-2.5 py-1 text-[10px] font-semibold tracking-[0.14em] text-white backdrop-blur-md hover:border-violet-400/50"
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${node.id === "pay" ? "bg-[#6ea8ff]" : "bg-[#a855f7]"} shadow-[0_0_8px_currentColor]`}
            />
            {node.label}
          </Link>
        </motion.div>
      ))}
    </div>
  );
}
