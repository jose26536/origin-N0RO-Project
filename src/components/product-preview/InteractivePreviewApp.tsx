"use client";

import { useMemo, useState, type CSSProperties, type Dispatch, type SetStateAction } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type {
  PreviewBrand,
  PreviewScreen,
  PreviewSection,
  ProductPreviewPayload,
} from "@/lib/product-preview/types";

function radiusClass(brand: PreviewBrand): string {
  if (brand.radius === "sharp") return "rounded-lg";
  if (brand.radius === "pill") return "rounded-full";
  return "rounded-2xl";
}

export function InteractivePreviewApp({
  preview,
  device,
}: {
  preview: ProductPreviewPayload;
  device: "desktop" | "mobile";
}) {
  const [screenId, setScreenId] = useState(
    preview.screens.find((s) => s.kind === "landing")?.id ??
      preview.screens[0]?.id ??
      "",
  );
  const [dialogOpen, setDialogOpen] = useState(false);
  const [tabId, setTabId] = useState<string | null>(null);
  const [formValues, setFormValues] = useState<Record<string, string>>({});
  const [toast, setToast] = useState<string | null>(null);

  const screen = preview.screens.find((s) => s.id === screenId) ?? preview.screens[0];
  const brand = preview.brand;
  const isMobile = device === "mobile" || screen?.kind === "mobile";

  const cssVars = useMemo(
    () =>
      ({
        ["--pv-bg" as string]: brand.background,
        ["--pv-surface" as string]: brand.surface,
        ["--pv-elevated" as string]: brand.elevated,
        ["--pv-text" as string]: brand.text,
        ["--pv-muted" as string]: brand.muted,
        ["--pv-border" as string]: brand.border,
        ["--pv-primary" as string]: brand.primary,
        ["--pv-accent" as string]: brand.accent,
      }) as CSSProperties,
    [brand],
  );

  const notify = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 1800);
  };

  if (!screen) {
    return (
      <div className="flex h-[70vh] items-center justify-center text-sm text-[#9b98a8]">
        No screens generated.
      </div>
    );
  }

  return (
    <div
      style={cssVars}
      className={`overflow-hidden border shadow-[0_30px_80px_rgba(0,0,0,0.45)] ${radiusClass(brand)} ${
        isMobile ? "mx-auto max-w-[390px]" : "w-full"
      }`}
    >
      <div
        className="flex min-h-[640px] flex-col"
        style={{ background: "var(--pv-bg)", color: "var(--pv-text)" }}
      >
        {/* Top bar */}
        <header
          className="flex items-center justify-between gap-3 border-b px-4 py-3"
          style={{ borderColor: "var(--pv-border)", background: "var(--pv-surface)" }}
        >
          <div className="min-w-0">
            <p className="truncate text-[14px] font-semibold tracking-tight">
              {brand.name}
            </p>
            <p className="truncate text-[11px]" style={{ color: "var(--pv-muted)" }}>
              {screen.name}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              const next =
                preview.theme === "dark"
                  ? preview.screens[0]
                  : preview.screens[0];
              void next;
              notify(
                preview.theme === "dark"
                  ? "Theme locked to preview palette — use Improve with AI to switch"
                  : "Theme locked to preview palette",
              );
            }}
            className="rounded-full px-3 py-1.5 text-[11px] font-medium"
            style={{
              background: "var(--pv-elevated)",
              color: "var(--pv-text)",
            }}
          >
            {preview.theme === "dark" ? "Dark" : "Light"}
          </button>
        </header>

        <div className={`flex min-h-0 flex-1 ${isMobile ? "flex-col" : ""}`}>
          {!isMobile ? (
            <nav
              className="hidden w-56 shrink-0 flex-col gap-1 border-r p-3 sm:flex"
              style={{
                borderColor: "var(--pv-border)",
                background: "var(--pv-surface)",
              }}
              aria-label="Preview navigation"
            >
              {preview.navigation.map((item) => {
                const active = item.screenId === screenId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setScreenId(item.screenId)}
                    className={`rounded-xl px-3 py-2 text-left text-[13px] transition ${
                      active ? "font-medium" : "opacity-70 hover:opacity-100"
                    }`}
                    style={{
                      background: active ? "var(--pv-elevated)" : "transparent",
                      boxShadow: active
                        ? `inset 0 0 0 1px ${brand.primary}55`
                        : undefined,
                    }}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>
          ) : null}

          <main className="min-w-0 flex-1 overflow-y-auto p-4 sm:p-6">
            <AnimatePresence mode="wait">
              <motion.div
                key={screen.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.28 }}
                className="space-y-5"
              >
                {screen.sections.map((section) => (
                  <SectionView
                    key={section.id}
                    section={section}
                    brand={brand}
                    tabId={tabId}
                    setTabId={setTabId}
                    formValues={formValues}
                    setFormValues={setFormValues}
                    onPrimary={(label) => {
                      if (section.kind === "dialog_demo") setDialogOpen(true);
                      else if (label.toLowerCase().includes("explore") || label.toLowerCase().includes("workspace") || label.toLowerCase().includes("open")) {
                        const dash = preview.screens.find((s) => s.kind === "dashboard");
                        if (dash) setScreenId(dash.id);
                      }
                      notify(label);
                    }}
                  />
                ))}
              </motion.div>
            </AnimatePresence>
          </main>
        </div>

        {isMobile ? (
          <nav
            className="flex justify-around border-t px-2 py-2"
            style={{ borderColor: "var(--pv-border)", background: "var(--pv-surface)" }}
          >
            {preview.navigation.slice(0, 5).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setScreenId(item.screenId)}
                className="px-2 py-1 text-[10px]"
                style={{
                  color:
                    item.screenId === screenId
                      ? "var(--pv-primary)"
                      : "var(--pv-muted)",
                }}
              >
                {item.label}
              </button>
            ))}
          </nav>
        ) : null}

        <AnimatePresence>
          {dialogOpen ? (
            <motion.div
              className="absolute inset-0 z-20 flex items-center justify-center bg-black/50 p-4"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              <motion.div
                initial={{ scale: 0.96, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className={`w-full max-w-sm border p-5 ${radiusClass(brand)}`}
                style={{
                  background: "var(--pv-surface)",
                  borderColor: "var(--pv-border)",
                }}
              >
                <p className="text-[15px] font-semibold">Confirm action</p>
                <p className="mt-2 text-[13px]" style={{ color: "var(--pv-muted)" }}>
                  {screen.primaryActions[0] ?? "Continue"} for {brand.name}?
                </p>
                <div className="mt-4 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setDialogOpen(false)}
                    className="rounded-full px-3 py-1.5 text-[12px]"
                    style={{ background: "var(--pv-elevated)" }}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDialogOpen(false);
                      notify("Confirmed");
                    }}
                    className="rounded-full px-3 py-1.5 text-[12px] font-semibold text-white"
                    style={{ background: "var(--pv-primary)" }}
                  >
                    Confirm
                  </button>
                </div>
              </motion.div>
            </motion.div>
          ) : null}
        </AnimatePresence>

        <AnimatePresence>
          {toast ? (
            <motion.div
              className="pointer-events-none absolute bottom-4 left-1/2 z-30 -translate-x-1/2 rounded-full px-4 py-2 text-[12px] text-white shadow-lg"
              style={{ background: brand.primary }}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
            >
              {toast}
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </div>
  );
}

function SectionView({
  section,
  brand,
  tabId,
  setTabId,
  formValues,
  setFormValues,
  onPrimary,
}: {
  section: PreviewSection;
  brand: PreviewBrand;
  tabId: string | null;
  setTabId: (id: string | null) => void;
  formValues: Record<string, string>;
  setFormValues: Dispatch<SetStateAction<Record<string, string>>>;
  onPrimary: (label: string) => void;
}) {
  const card = `${radiusClass(brand)} border p-4`;
  const cardStyle = {
    background:
      brand.mood.includes("glass")
        ? "color-mix(in srgb, var(--pv-surface) 80%, transparent)"
        : "var(--pv-surface)",
    borderColor: "var(--pv-border)",
    backdropFilter: brand.mood.includes("glass") ? "blur(12px)" : undefined,
  } as CSSProperties;

  if (section.kind === "hero") {
    return (
      <section
        className={`${card} relative overflow-hidden`}
        style={{
          ...cardStyle,
          background: `radial-gradient(ellipse 80% 60% at 20% 0%, ${brand.primary}33, transparent 55%), var(--pv-surface)`,
        }}
      >
        <p className="text-[11px] uppercase tracking-[0.18em]" style={{ color: brand.accent }}>
          Product
        </p>
        <h3 className="mt-3 text-[2rem] font-bold tracking-[-0.04em]">{section.title}</h3>
        {section.body ? (
          <p className="mt-3 max-w-xl text-[14px] leading-relaxed" style={{ color: "var(--pv-muted)" }}>
            {section.body}
          </p>
        ) : null}
        <div className="mt-5 flex flex-wrap gap-2">
          {section.actions?.map((a) => (
            <ActionButton key={a.id} action={a} brand={brand} onClick={() => onPrimary(a.label)} />
          ))}
        </div>
      </section>
    );
  }

  if (section.kind === "chart") {
    const max = Math.max(...(section.chart?.map((c) => c.value) ?? [1]));
    return (
      <section className={card} style={cardStyle}>
        <p className="text-[13px] font-medium">{section.title}</p>
        {section.body ? (
          <p className="mt-1 text-[12px]" style={{ color: "var(--pv-muted)" }}>
            {section.body}
          </p>
        ) : null}
        <div className="mt-4 flex h-32 items-end gap-2">
          {section.chart?.map((c) => (
            <div key={c.label} className="flex flex-1 flex-col items-center gap-1">
              <div
                className="w-full rounded-t-md"
                style={{
                  height: `${(c.value / max) * 100}%`,
                  background: `linear-gradient(180deg, ${brand.primary}, ${brand.accent})`,
                }}
              />
              <span className="text-[10px]" style={{ color: "var(--pv-muted)" }}>
                {c.label}
              </span>
            </div>
          ))}
        </div>
      </section>
    );
  }

  if (section.kind === "form" || section.kind === "settings_group") {
    return (
      <section className={card} style={cardStyle}>
        <p className="text-[13px] font-medium">{section.title}</p>
        <div className="mt-3 space-y-3">
          {section.fields?.map((field) => (
            <label key={field.id} className="block text-[12px]">
              <span style={{ color: "var(--pv-muted)" }}>{field.label}</span>
              {field.type === "toggle" ? (
                <button
                  type="button"
                  className="mt-1 flex h-7 w-12 items-center rounded-full px-1"
                  style={{ background: "var(--pv-elevated)" }}
                  onClick={() =>
                    setFormValues((v) => ({
                      ...v,
                      [field.id]: v[field.id] === "on" ? "off" : "on",
                    }))
                  }
                >
                  <span
                    className="h-5 w-5 rounded-full bg-white transition"
                    style={{
                      transform:
                        formValues[field.id] === "on"
                          ? "translateX(20px)"
                          : "translateX(0)",
                      background: formValues[field.id] === "on" ? brand.primary : "#fff",
                    }}
                  />
                </button>
              ) : field.type === "select" ? (
                <select
                  className="mt-1 w-full rounded-xl border bg-transparent px-3 py-2 text-[13px]"
                  style={{ borderColor: "var(--pv-border)", color: "var(--pv-text)" }}
                  value={formValues[field.id] ?? field.options?.[0] ?? ""}
                  onChange={(e) =>
                    setFormValues((v) => ({ ...v, [field.id]: e.target.value }))
                  }
                >
                  {field.options?.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  className="mt-1 w-full rounded-xl border bg-transparent px-3 py-2 text-[13px] outline-none"
                  style={{ borderColor: "var(--pv-border)" }}
                  placeholder={field.placeholder}
                  type={field.type === "email" ? "email" : "text"}
                  value={formValues[field.id] ?? ""}
                  onChange={(e) =>
                    setFormValues((v) => ({ ...v, [field.id]: e.target.value }))
                  }
                />
              )}
            </label>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {section.actions?.map((a) => (
            <ActionButton key={a.id} action={a} brand={brand} onClick={() => onPrimary(a.label)} />
          ))}
        </div>
      </section>
    );
  }

  if (section.kind === "tabs") {
    const active = tabId ?? section.items?.[0]?.id ?? null;
    return (
      <section className={card} style={cardStyle}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[15px] font-semibold">{section.title}</p>
            {section.body ? (
              <p className="mt-1 text-[12px]" style={{ color: "var(--pv-muted)" }}>
                {section.body}
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2">
            {section.actions?.map((a) => (
              <ActionButton key={a.id} action={a} brand={brand} onClick={() => onPrimary(a.label)} />
            ))}
          </div>
        </div>
        <div className="mt-4 flex gap-1 rounded-full p-1" style={{ background: "var(--pv-elevated)" }}>
          {section.items?.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTabId(item.id)}
              className="rounded-full px-3 py-1.5 text-[12px]"
              style={{
                background: active === item.id ? brand.primary : "transparent",
                color: active === item.id ? "#fff" : "var(--pv-muted)",
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      </section>
    );
  }

  return (
    <section className={card} style={cardStyle}>
      <p className="text-[13px] font-medium">{section.title}</p>
      {section.body ? (
        <p className="mt-1 text-[12px]" style={{ color: "var(--pv-muted)" }}>
          {section.body}
        </p>
      ) : null}
      {section.items?.length ? (
        <ul className="mt-3 space-y-2">
          {section.items.map((item) => (
            <li
              key={item.id}
              className="flex items-start justify-between gap-3 rounded-xl px-3 py-2"
              style={{ background: "var(--pv-elevated)" }}
            >
              <div className="min-w-0">
                <p className="text-[13px]">{item.label}</p>
                {item.detail ? (
                  <p className="text-[11px]" style={{ color: "var(--pv-muted)" }}>
                    {item.detail}
                  </p>
                ) : null}
              </div>
              {item.value ? (
                <span className="text-[12px] font-medium" style={{ color: brand.accent }}>
                  {item.value}
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      <div className="mt-4 flex flex-wrap gap-2">
        {section.actions?.map((a) => (
          <ActionButton key={a.id} action={a} brand={brand} onClick={() => onPrimary(a.label)} />
        ))}
      </div>
    </section>
  );
}

function ActionButton({
  action,
  brand,
  onClick,
}: {
  action: { id: string; label: string; style: "primary" | "ghost" };
  brand: PreviewBrand;
  onClick: () => void;
}) {
  const primary = action.style === "primary";
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-full px-4 py-2 text-[12px] font-semibold transition hover:-translate-y-0.5"
      style={{
        background: primary ? brand.primary : "transparent",
        color: primary ? "#fff" : "var(--pv-text)",
        boxShadow: primary ? undefined : `inset 0 0 0 1px ${brand.border}`,
      }}
    >
      {action.label}
    </button>
  );
}

export function ScreenThumbnails({
  screens,
  activeId,
  onSelect,
}: {
  screens: PreviewScreen[];
  activeId: string;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="flex gap-2 overflow-x-auto pb-1">
      {screens.map((s) => (
        <button
          key={s.id}
          type="button"
          onClick={() => onSelect(s.id)}
          className={`shrink-0 rounded-full px-3 py-1.5 text-[11px] ${
            s.id === activeId
              ? "bg-white text-black"
              : "border border-white/10 text-[#9b98a8]"
          }`}
        >
          {s.name}
        </button>
      ))}
    </div>
  );
}
