"use client";

import { motion, useReducedMotion } from "framer-motion";
import { useMemo } from "react";

/** Holographic circular platform under the hero logo — neon rings, particles, radial light. */
export default function HeroPlatform() {
  const reduce = useReducedMotion();

  const particles = useMemo(
    () =>
      Array.from({ length: 28 }, (_, i) => ({
        id: i,
        left: `${8 + ((i * 37) % 84)}%`,
        size: 1.5 + (i % 4),
        delay: (i % 10) * 0.35,
        duration: 3.2 + (i % 6) * 0.55,
        opacity: 0.35 + (i % 5) * 0.1,
      })),
    [],
  );

  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden>
      {/* Soft bloom behind everything */}
      <div
        className="absolute inset-[8%] rounded-full blur-3xl"
        style={{
          background:
            "radial-gradient(circle, rgba(168,85,247,0.45) 0%, rgba(255,46,200,0.18) 35%, rgba(110,168,255,0.2) 55%, transparent 72%)",
        }}
      />

      {/* Floor disc / radial light */}
      <div
        className="absolute inset-x-[12%] bottom-[4%] h-[28%] rounded-[100%]"
        style={{
          background:
            "radial-gradient(ellipse at center, rgba(110,168,255,0.55) 0%, rgba(168,85,247,0.35) 35%, transparent 70%)",
          filter: "blur(6px)",
        }}
      />

      {/* Concentric neon rings — elliptical platform */}
      <div className="absolute inset-x-[10%] bottom-[2%] aspect-[2/1]">
        {[0, 1, 2, 3].map((i) => (
          <motion.div
            key={i}
            className="absolute inset-0 rounded-[100%] border"
            style={{
              inset: `${i * 10}%`,
              borderColor:
                i % 2 === 0
                  ? "rgba(110,168,255,0.55)"
                  : "rgba(168,85,247,0.45)",
              boxShadow:
                i === 0
                  ? "0 0 24px rgba(110,168,255,0.45), inset 0 0 18px rgba(168,85,247,0.25)"
                  : "0 0 12px rgba(168,85,247,0.2)",
            }}
            animate={
              reduce
                ? undefined
                : {
                    opacity: [0.45, 0.9, 0.45],
                    scale: [1, 1.02, 1],
                  }
            }
            transition={{
              duration: 3.5 + i * 0.4,
              repeat: Infinity,
              ease: "easeInOut",
              delay: i * 0.25,
            }}
          />
        ))}

        {/* Rotating glow sweep */}
        <motion.div
          className="absolute inset-[8%] rounded-[100%]"
          style={{
            background:
              "conic-gradient(from 0deg, transparent 0deg, rgba(110,168,255,0.55) 50deg, transparent 110deg, rgba(255,46,200,0.4) 200deg, transparent 280deg)",
            maskImage:
              "radial-gradient(ellipse at center, transparent 58%, black 60%, black 72%, transparent 74%)",
            WebkitMaskImage:
              "radial-gradient(ellipse at center, transparent 58%, black 60%, black 72%, transparent 74%)",
          }}
          animate={reduce ? undefined : { rotate: 360 }}
          transition={
            reduce
              ? undefined
              : { duration: 14, repeat: Infinity, ease: "linear" }
          }
        />
      </div>

      {/* Orbital ring around logo */}
      <motion.div
        className="absolute inset-[14%] rounded-full border border-[rgba(110,168,255,0.22)]"
        style={{
          boxShadow:
            "0 0 40px rgba(168,85,247,0.2), inset 0 0 30px rgba(110,168,255,0.08)",
        }}
        animate={reduce ? undefined : { rotate: -360 }}
        transition={
          reduce
            ? undefined
            : { duration: 40, repeat: Infinity, ease: "linear" }
        }
      />

      {/* Rising purple particles */}
      {!reduce
        ? particles.map((p) => (
            <motion.span
              key={p.id}
              className="absolute bottom-[18%] rounded-full bg-[#a855f7]"
              style={{
                left: p.left,
                width: p.size,
                height: p.size,
                boxShadow: "0 0 6px #ff2ec8, 0 0 12px #a855f7",
              }}
              animate={{
                y: [0, -140 - (p.id % 5) * 20],
                opacity: [0, p.opacity, 0],
                x: [0, ((p.id % 3) - 1) * 12],
              }}
              transition={{
                duration: p.duration,
                repeat: Infinity,
                delay: p.delay,
                ease: "easeOut",
              }}
            />
          ))
        : null}

      {/* Vertical light beams */}
      <div
        className="absolute left-1/2 top-[20%] h-[55%] w-px -translate-x-1/2 opacity-40"
        style={{
          background:
            "linear-gradient(to top, rgba(110,168,255,0.6), transparent)",
          boxShadow: "0 0 18px rgba(110,168,255,0.5)",
        }}
      />
      <div
        className="absolute left-[42%] top-[28%] h-[40%] w-px opacity-25"
        style={{
          background:
            "linear-gradient(to top, rgba(168,85,247,0.5), transparent)",
        }}
      />
      <div
        className="absolute left-[58%] top-[28%] h-[40%] w-px opacity-25"
        style={{
          background:
            "linear-gradient(to top, rgba(255,46,200,0.4), transparent)",
        }}
      />
    </div>
  );
}
