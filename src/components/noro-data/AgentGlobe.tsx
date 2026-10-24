"use client";

import { useEffect, useRef } from "react";

export type GlobePhase = "idle" | "understand" | "search" | "reflect" | "apply" | "done";

type Vec = [number, number, number];

const POINTS = 1800;
const NODES = 22;
const TILT = 0.38;

const PHASE_RGB: Record<GlobePhase, [number, number, number]> = {
  idle: [169, 155, 255],
  understand: [169, 155, 255],
  search: [94, 234, 212],
  reflect: [134, 239, 172],
  apply: [125, 211, 252],
  done: [169, 155, 255],
};

function lattice(count: number): Vec[] {
  const out: Vec[] = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const y = 1 - (i / (count - 1)) * 2;
    const r = Math.sqrt(1 - y * y);
    const a = golden * i;
    out.push([Math.cos(a) * r, y, Math.sin(a) * r]);
  }
  return out;
}

function hash(i: number) {
  const r = Math.sin(i * 12.9898 + 4.1) * 43758.5453;
  return r - Math.floor(r);
}

function rotate([x, y, z]: Vec, spin: number): Vec {
  const cs = Math.cos(spin), ss = Math.sin(spin);
  const x1 = x * cs + z * ss;
  const z1 = -x * ss + z * cs;
  const ct = Math.cos(TILT), st = Math.sin(TILT);
  return [x1, y * ct - z1 * st, y * st + z1 * ct];
}

function slerp(a: Vec, b: Vec, t: number, lift: number): Vec {
  const dot = Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));
  const om = Math.acos(dot) || 1e-6;
  const s = Math.sin(om);
  const k1 = Math.sin((1 - t) * om) / s, k2 = Math.sin(t * om) / s;
  const h = 1 + lift * Math.sin(Math.PI * t);
  return [(a[0] * k1 + b[0] * k2) * h, (a[1] * k1 + b[1] * k2) * h, (a[2] * k1 + b[2] * k2) * h];
}

/** Evidence globe. Pure visual: it never displays data the run did not return. */
export function AgentGlobe({ phase, keptRatio = 1 }: { phase: GlobePhase; keptRatio?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const phaseRef = useRef<GlobePhase>(phase);
  const keptRef = useRef(keptRatio);
  const phaseStart = useRef(0);

  useEffect(() => {
    phaseRef.current = phase;
    phaseStart.current = performance.now();
  }, [phase]);
  useEffect(() => {
    keptRef.current = keptRatio;
  }, [keptRatio]);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const pts = lattice(POINTS);
    const sizeK = pts.map((_, i) => 0.75 + hash(i + 7) * 0.6);
    const tint = pts.map(([, y]) => {
      const k = (y + 1) / 2;
      return `${Math.round(170 + 40 * k)},${Math.round(232 - 40 * k)},255`;
    });

    const nodeIdx: number[] = [];
    for (let i = 0; nodeIdx.length < NODES && i < 400; i++) {
      const idx = Math.floor(hash(i) * POINTS);
      const v = pts[idx]!;
      if (Math.abs(v[1]) > 0.86) continue;
      if (nodeIdx.every(j => { const u = pts[j]!; return u[0] * v[0] + u[1] * v[1] + u[2] * v[2] < 0.93; })) nodeIdx.push(idx);
    }
    const arcs: Array<[number, number, number]> = [];
    const seen = new Set<string>();
    nodeIdx.forEach((a, i) => {
      const A = pts[a]!;
      nodeIdx
        .filter(b => b !== a)
        .map(b => ({ b, d: A[0] * pts[b]![0] + A[1] * pts[b]![1] + A[2] * pts[b]![2] }))
        .sort((x, y) => y.d - x.d)
        .slice(0, 2)
        .forEach(({ b }) => {
          const key = a < b ? `${a}-${b}` : `${b}-${a}`;
          if (!seen.has(key)) { seen.add(key); arcs.push([a, b, (i * 0.137) % 1]); }
        });
    });
    const hub = nodeIdx[0]!;

    const rings: Vec[][] = [];
    for (const lat of [-0.55, 0, 0.55]) {
      const r = Math.sqrt(1 - lat * lat);
      rings.push(Array.from({ length: 97 }, (_, k) => { const a = (k / 96) * Math.PI * 2; return [Math.cos(a) * r, lat, Math.sin(a) * r] as Vec; }));
    }
    for (const lon of [0, Math.PI / 3, (2 * Math.PI) / 3]) {
      rings.push(Array.from({ length: 97 }, (_, k) => { const a = (k / 96) * Math.PI * 2; return [Math.cos(a) * Math.cos(lon), Math.sin(a), Math.cos(a) * Math.sin(lon)] as Vec; }));
    }

    let w = 0, h = 0, raf = 0, spin = 0, last = performance.now(), ringSpin = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let looping = false;
    const host = canvas.parentElement;

    const resize = () => {
      // Absolute canvas can report 0×0 before parent layout — fall back to host / defaults.
      const pw = host?.clientWidth || canvas.clientWidth || 0;
      const ph = host?.clientHeight || canvas.clientHeight || 0;
      w = Math.max(1, pw || 640);
      h = Math.max(1, ph || 360);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = "100%";
      canvas.style.height = "100%";
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    // Define before observers — ResizeObserver may fire synchronously on observe().
    const start = () => {
      if (looping || reduced) return;
      looping = true;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    };

    function frame(now: number) {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const p = phaseRef.current;
      const working = p === "understand" || p === "search" || p === "reflect" || p === "apply";
      spin += dt * (working ? 0.3 : 0.08);
      ringSpin += dt * (working ? 0.5 : 0.06);
      if (w < 2 || h < 2) resize();
      draw(p, (now - phaseStart.current) / 1000, now / 1000);
      raf = requestAnimationFrame(frame);
    }

    function project(v: Vec, cx: number, cy: number, R: number) {
      const persp = 2.8 / (2.8 - v[2]);
      return { x: cx + v[0] * R * persp, y: cy - v[1] * R * persp, z: v[2], s: persp };
    }

    function polyline(points: Vec[], cx: number, cy: number, R: number, rgb: string, front: number, back: number, width = 1) {
      for (let k = 1; k < points.length; k++) {
        const a = project(points[k - 1]!, cx, cy, R), b = project(points[k]!, cx, cy, R);
        const z = (a.z + b.z) / 2;
        const alpha = z >= 0 ? back + (front - back) * Math.min(1, z * 1.6) : back * Math.max(0, 1 + z * 1.4);
        if (alpha < 0.005) continue;
        ctx!.beginPath();
        ctx!.moveTo(a.x, a.y);
        ctx!.lineTo(b.x, b.y);
        ctx!.strokeStyle = `rgba(${rgb},${alpha})`;
        ctx!.lineWidth = width;
        ctx!.stroke();
      }
    }

    function draw(p: GlobePhase, since: number, t: number) {
      const cx = w / 2, cy = h / 2;
      // Larger sphere so the landing hero reads as a real visual, not a dark void.
      const R = Math.min(w, h) * 0.4;
      const [cr, cg, cb] = PHASE_RGB[p];
      const rgb = `${cr},${cg},${cb}`;
      const working = p === "understand" || p === "search" || p === "reflect" || p === "apply";
      ctx!.clearRect(0, 0, w, h);

      const halo = ctx!.createRadialGradient(cx, cy, R * 0.55, cx, cy, R * 2.05);
      halo.addColorStop(0, `rgba(${rgb},${working ? 0.42 : 0.32})`);
      halo.addColorStop(0.45, `rgba(${rgb},0.12)`);
      halo.addColorStop(1, "rgba(0,0,0,0)");
      ctx!.fillStyle = halo;
      ctx!.fillRect(0, 0, w, h);

      const body = ctx!.createRadialGradient(cx - R * 0.4, cy - R * 0.45, R * 0.05, cx, cy, R * 1.05);
      body.addColorStop(0, "rgba(92,96,150,0.85)");
      body.addColorStop(0.45, "rgba(28,32,62,0.88)");
      body.addColorStop(1, "rgba(10,12,28,0.55)");
      ctx!.beginPath();
      ctx!.arc(cx, cy, R * 1.01, 0, Math.PI * 2);
      ctx!.fillStyle = body;
      ctx!.fill();

      const rotated = rings.map(r => r.map(v => rotate(v, spin)));
      rotated.forEach(r => polyline(r, cx, cy, R, "210,216,255", 0.28, 0.08));

      const breathe = p === "understand" ? 1 + Math.sin(t * 3.2) * 0.012 : 1;
      const bandY = p === "search" ? Math.sin(since * 1.3) * 0.92 : 2;
      for (let i = 0; i < POINTS; i++) {
        const v = rotate(pts[i]!, spin);
        const q = project([v[0] * breathe, v[1] * breathe, v[2] * breathe], cx, cy, R);
        let a = q.z > 0 ? 0.28 + Math.pow(q.z, 1.2) * 0.85 : 0.08 + (1 + q.z) * 0.1;
        let size = (0.85 + Math.max(0, q.z) * 1.35) * sizeK[i]!;
        let col = tint[i]!;
        if (p === "search" && q.z > -0.2) {
          const d = Math.abs(pts[i]![1] - bandY);
          if (d < 0.08) {
            const k = 1 - d / 0.08;
            a += k * 0.6;
            size += k * 0.9;
            col = rgb;
          }
        }
        ctx!.fillStyle = `rgba(${col},${Math.min(1, a)})`;
        ctx!.fillRect(q.x - size / 2, q.y - size / 2, size, size);
      }

      const rim = ctx!.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
      rim.addColorStop(0, `rgba(${rgb},0.85)`);
      rim.addColorStop(0.5, "rgba(255,255,255,0.22)");
      rim.addColorStop(1, `rgba(${rgb},0.55)`);
      ctx!.beginPath();
      ctx!.arc(cx, cy, R * 1.015, 0, Math.PI * 2);
      ctx!.strokeStyle = rim;
      ctx!.lineWidth = 1.5;
      ctx!.stroke();

      const RR = R * 1.22;
      for (let k = 0; k < 120; k++) {
        const a = (k / 120) * Math.PI * 2 + ringSpin * 0.25;
        const long = k % 10 === 0;
        const r1 = RR, r2 = RR + (long ? 10 : 5);
        ctx!.beginPath();
        ctx!.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
        ctx!.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
        ctx!.strokeStyle = `rgba(226,229,246,${long ? 0.4 : 0.16})`;
        ctx!.lineWidth = 1;
        ctx!.stroke();
      }
      ctx!.beginPath();
      ctx!.arc(cx, cy, RR - 6, 0, Math.PI * 2);
      ctx!.strokeStyle = "rgba(226,229,246,0.14)";
      ctx!.stroke();
      if (working) {
        const a0 = ringSpin * 1.4;
        ctx!.beginPath();
        ctx!.arc(cx, cy, RR - 6, a0, a0 + Math.PI * 0.35);
        ctx!.strokeStyle = `rgba(${rgb},0.95)`;
        ctx!.lineWidth = 2;
        ctx!.lineCap = "round";
        ctx!.stroke();
        ctx!.lineCap = "butt";
      }

      if (p !== "understand") {
        const arcProgress = p === "idle" || p === "done" ? 1 : Math.min(1, since / 1.4);
        const kept = keptRef.current;
        arcs.forEach(([ia, ib, phase0], k) => {
          if (p === "apply" && ia === hub) return;
          const isKept = k / arcs.length < kept;
          const from = pts[ia]!, to = p === "apply" ? pts[hub]! : pts[ib]!;
          const lift = p === "apply" ? 0.12 : 0.035;
          const travel = p === "search" ? (t * 0.5 + phase0) % 1 : 1;
          const head = Math.min(arcProgress, travel);
          const steps = 28;
          const path: Vec[] = [];
          for (let s = 0; s <= steps; s++) path.push(rotate(slerp(from, to, (s / steps) * head, lift), spin));
          const dim = p === "reflect" && !isKept;
          const strength = dim ? 0.18 : p === "idle" || p === "done" ? 0.55 : 0.85;
          polyline(path, cx, cy, R, dim ? "255,130,160" : rgb, strength, strength * 0.18, p === "apply" ? 1.4 : 1.15);
          if (p === "search" && head > 0.02) {
            const q = project(path[path.length - 1]!, cx, cy, R);
            if (q.z > 0) {
              ctx!.beginPath();
              ctx!.arc(q.x, q.y, 2.2, 0, Math.PI * 2);
              ctx!.fillStyle = `rgba(${rgb},0.95)`;
              ctx!.fill();
            }
          }
        });
      }

      nodeIdx.forEach((idx, k) => {
        const v = rotate(pts[idx]!, spin);
        if (v[2] < 0) return;
        const q = project(v, cx, cy, R);
        const fade = Math.min(1, v[2] * 2.5);
        const isKept = k / NODES < keptRef.current;
        const dim = p === "reflect" && !isKept;
        const pulse = 0.5 + 0.5 * Math.sin(t * 2.2 + k);
        const r = (idx === hub && p === "apply" ? 4.5 : 2.4) * q.s;
        const c = dim ? "255,130,160" : rgb;
        ctx!.beginPath();
        ctx!.arc(q.x, q.y, r + 8 * pulse * (dim ? 0.25 : 1), 0, Math.PI * 2);
        ctx!.fillStyle = `rgba(${c},${(dim ? 0.08 : 0.22) * fade})`;
        ctx!.fill();
        ctx!.beginPath();
        ctx!.arc(q.x, q.y, r, 0, Math.PI * 2);
        ctx!.fillStyle = dim ? `rgba(${c},${0.5 * fade})` : `rgba(244,246,255,${0.98 * fade})`;
        ctx!.fill();
      });
    }

    resize();
    const ro = new ResizeObserver(() => {
      resize();
      if (reduced) draw(phaseRef.current, 1, 0);
      else start();
    });
    // Observe host — absolute canvas size tracks parent, not itself.
    if (host) ro.observe(host);
    else ro.observe(canvas);

    // Always paint on mount. Do not pause on IntersectionObserver — layout /
    // transform parents frequently report non-intersecting and leave a blank stage.
    if (reduced) draw(phaseRef.current, 1, 0);
    else {
      start();
      requestAnimationFrame(() => {
        resize();
        draw(phaseRef.current, 1, performance.now() / 1000);
      });
    }

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  return <canvas ref={ref} className="nx-globe" aria-hidden />;
}
