"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useStore } from "zustand";
import type { ProductAppSpec } from "@/lib/product-synthesis/types";
import type { PreviewBrand, PreviewThemeMode } from "@/lib/product-preview/types";
import { Selectable } from "@/components/product-preview/collaboration/Selectable";
import { createProductStore, type ProductStoreApi } from "./store";

export type CollabBind = {
  enabled: boolean;
  selectedId: string | null;
  lockedIds: Set<string>;
  onSelect: (id: string | null) => void;
};

function radius(app: ProductAppSpec): string {
  const r = app.designSystem.radius;
  if (r === "sharp") return "rounded-lg";
  if (r === "pill") return "rounded-full";
  return "rounded-2xl";
}

export function ProductAppRuntime({
  app,
  brand,
  theme,
  device,
  collab,
}: {
  app: ProductAppSpec;
  brand: PreviewBrand;
  theme: PreviewThemeMode;
  device: "desktop" | "tablet" | "mobile";
  collab?: CollabBind;
}) {
  const [store] = useState(() => createProductStore({ app, brand, theme }));

  useEffect(() => {
    store.setState({ brand, theme, layout: app.layout });
  }, [store, brand, theme, app.layout]);

  useEffect(() => {
    store.getState().setViewport(device);
  }, [store, device]);

  return <ProductShell store={store} app={app} collab={collab} />;
}

function ProductShell({
  store,
  app,
  collab,
}: {
  store: ProductStoreApi;
  app: ProductAppSpec;
  collab?: CollabBind;
}) {
  const path = useStore(store, (s) => s.path);
  const theme = useStore(store, (s) => s.theme);
  const layout = useStore(store, (s) => s.layout);
  const viewport = useStore(store, (s) => s.viewport);
  const toast = useStore(store, (s) => s.toast);
  const setToast = useStore(store, (s) => s.setToast);
  const dialog = useStore(store, (s) => s.dialog);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 1600);
    return () => window.clearTimeout(id);
  }, [toast, setToast]);

  const ds = app.designSystem;
  const dark = theme === "dark";
  const colors = {
    ...ds.colors,
    background: dark ? ds.colors.background : "#f6f7fb",
    surface: dark ? ds.colors.surface : "#ffffff",
    elevated: dark ? ds.colors.elevated : "#eef1f7",
    text: dark ? ds.colors.text : "#111827",
    muted: dark ? ds.colors.muted : "#6b7280",
    border: dark ? ds.colors.border : "rgba(15,23,42,0.08)",
  };

  const shellWidth =
    viewport === "mobile" ? "max-w-[390px]" : viewport === "tablet" ? "max-w-[820px]" : "w-full";

  const navItems = app.routes.filter((r) => r.inNav);
  const current = app.routes.find((r) => r.path === path) ?? app.routes.find((r) => r.path === "/app");

  return (
    <div
      className={`relative mx-auto overflow-hidden border shadow-[0_30px_80px_rgba(0,0,0,0.45)] ${radius(app)} ${shellWidth}`}
      style={{
        background: colors.background,
        color: colors.text,
        borderColor: colors.border,
        fontFamily: ds.typography.body,
      }}
    >
      <div
        className="pointer-events-none absolute inset-0"
        style={{ background: ds.gradients[1] }}
        aria-hidden
      />

      {path === "/" || path === "/onboarding" ? (
        <div className="relative min-h-[640px]">
          {path === "/" ? (
            <LandingPage store={store} app={app} colors={colors} collab={collab} />
          ) : (
            <OnboardingPage store={store} app={app} colors={colors} />
          )}
        </div>
      ) : (
        <div
          className={`relative flex min-h-[640px] ${
            layout === "sidebar" && viewport !== "mobile" ? "flex-row" : "flex-col"
          }`}
        >
          {layout === "sidebar" && viewport !== "mobile" ? (
            <Sidebar store={store} items={navItems} colors={colors} app={app} collab={collab} />
          ) : (
            <TopNav store={store} items={navItems} colors={colors} app={app} collab={collab} />
          )}

          <div className="flex min-w-0 flex-1 flex-col">
            <HeaderBar store={store} app={app} colors={colors} title={current?.label ?? "App"} collab={collab} />
            <main className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
              <AnimatePresence mode="wait">
                <motion.div
                  key={path}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: ds.motion.durationMs / 1000 }}
                >
                  <PageRouter store={store} app={app} colors={colors} path={path} collab={collab} />
                </motion.div>
              </AnimatePresence>
            </main>
          </div>

          {viewport === "mobile" ? (
            <MobileTabBar store={store} items={navItems.slice(0, 5)} colors={colors} />
          ) : null}
        </div>
      )}

      {dialog ? <EntityDialog store={store} app={app} colors={colors} collab={collab} /> : null}

      <AnimatePresence>
        {toast ? (
          <motion.div
            className="absolute bottom-4 left-1/2 z-40 -translate-x-1/2 rounded-full px-4 py-2 text-[12px] font-medium text-white shadow-lg"
            style={{ background: colors.primary }}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
          >
            {toast}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

type Colors = ProductAppSpec["designSystem"]["colors"];

function Sel({
  id,
  collab,
  children,
  className,
  label,
}: {
  id: string;
  collab?: CollabBind;
  children: ReactNode;
  className?: string;
  label?: string;
}) {
  return (
    <Selectable
      id={id}
      enabled={Boolean(collab?.enabled)}
      selected={collab?.selectedId === id}
      locked={collab?.lockedIds.has(id)}
      onSelect={collab?.onSelect}
      className={className}
      label={label}
    >
      {children}
    </Selectable>
  );
}

function Sidebar({
  store,
  items,
  colors,
  app,
  collab,
}: {
  store: ProductStoreApi;
  items: ProductAppSpec["routes"];
  colors: Colors;
  app: ProductAppSpec;
  collab?: CollabBind;
}) {
  const path = useStore(store, (s) => s.path);
  const brand = useStore(store, (s) => s.brand);
  const setPath = useStore(store, (s) => s.setPath);
  return (
    <Sel id="shell.sidebar" collab={collab} label="Sidebar">
      <aside
        className="flex h-full w-56 shrink-0 flex-col border-r p-3"
        style={{
          borderColor: colors.border,
          background:
            app.designSystem.elevation === "glass"
              ? "color-mix(in srgb, var(--tw-bg) 70%, transparent)"
              : colors.surface,
          backdropFilter: app.designSystem.elevation === "glass" ? "blur(12px)" : undefined,
        }}
      >
        <button
          type="button"
          onClick={() => setPath("/")}
          className="mb-3 px-2 text-left text-[13px] font-semibold tracking-tight"
        >
          {brand.name}
        </button>
        <nav className="space-y-1" aria-label="App">
          {items.map((item) => {
            const active = path === item.path;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setPath(item.path)}
                className={`w-full rounded-xl px-3 py-2 text-left text-[13px] ${
                  active ? "font-medium" : "opacity-70 hover:opacity-100"
                }`}
                style={{
                  background: active ? colors.elevated : "transparent",
                  boxShadow: active ? `inset 0 0 0 1px ${colors.primary}55` : undefined,
                }}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </aside>
    </Sel>
  );
}

function TopNav({
  store,
  items,
  colors,
  app,
  collab,
}: {
  store: ProductStoreApi;
  items: ProductAppSpec["routes"];
  colors: Colors;
  app: ProductAppSpec;
  collab?: CollabBind;
}) {
  const path = useStore(store, (s) => s.path);
  const brand = useStore(store, (s) => s.brand);
  const setPath = useStore(store, (s) => s.setPath);
  return (
    <Sel id="shell.navbar" collab={collab} label="Top navigation">
      <div
        className="flex flex-wrap items-center gap-2 border-b px-3 py-2"
        style={{ borderColor: colors.border, background: colors.surface }}
      >
        <button type="button" onClick={() => setPath("/")} className="mr-2 text-[13px] font-semibold">
          {brand.name}
        </button>
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setPath(item.path)}
            className={`rounded-full px-3 py-1.5 text-[12px] ${
              path === item.path ? "font-medium text-white" : "opacity-70"
            }`}
            style={{
              background: path === item.path ? colors.primary : "transparent",
            }}
          >
            {item.label}
          </button>
        ))}
        <span className="ml-auto text-[10px] opacity-40">{app.layout}</span>
      </div>
    </Sel>
  );
}

function HeaderBar({
  store,
  app,
  colors,
  title,
  collab,
}: {
  store: ProductStoreApi;
  app: ProductAppSpec;
  colors: Colors;
  title: string;
  collab?: CollabBind;
}) {
  const setGlobalSearch = useStore(store, (s) => s.setGlobalSearch);
  const globalSearch = useStore(store, (s) => s.globalSearch);
  const toggleTheme = useStore(store, (s) => s.toggleTheme);
  const setPath = useStore(store, (s) => s.setPath);
  const unread = useStore(
    store,
    (s) => s.notifications.filter((n) => !n.read).length,
  );

  return (
    <Sel id="shell.header" collab={collab} label="Header">
      <header
        className="flex flex-wrap items-center gap-3 border-b px-4 py-3"
        style={{ borderColor: colors.border, background: colors.surface }}
      >
        <h2 className="text-[14px] font-semibold">{title}</h2>
        {app.features.search ? (
          <input
            aria-label="Global search"
            value={globalSearch}
            onChange={(e) => setGlobalSearch(e.target.value)}
            placeholder="Search workspace…"
            className="min-w-[160px] flex-1 rounded-full border bg-transparent px-3 py-1.5 text-[12px] outline-none"
            style={{ borderColor: colors.border }}
          />
        ) : null}
        <button
          type="button"
          onClick={() => setPath("/app/notifications")}
          className="rounded-full px-3 py-1.5 text-[11px]"
          style={{ background: colors.elevated }}
        >
          Inbox{unread ? ` · ${unread}` : ""}
        </button>
        {app.features.darkModeToggle ? (
          <button
            type="button"
            onClick={() => toggleTheme()}
            className="rounded-full px-3 py-1.5 text-[11px]"
            style={{ background: colors.elevated }}
          >
            Theme
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => setPath("/app/profile")}
          className="rounded-full px-3 py-1.5 text-[11px] font-medium text-white"
          style={{ background: colors.primary }}
        >
          Profile
        </button>
      </header>
    </Sel>
  );
}

function MobileTabBar({
  store,
  items,
  colors,
}: {
  store: ProductStoreApi;
  items: ProductAppSpec["routes"];
  colors: Colors;
}) {
  const path = useStore(store, (s) => s.path);
  const setPath = useStore(store, (s) => s.setPath);
  return (
    <nav
      className="flex justify-around border-t px-1 py-2"
      style={{ borderColor: colors.border, background: colors.surface }}
    >
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          onClick={() => setPath(item.path)}
          className="px-2 py-1 text-[10px]"
          style={{ color: path === item.path ? colors.primary : colors.muted }}
        >
          {item.label}
        </button>
      ))}
    </nav>
  );
}

function PageRouter({
  store,
  app,
  colors,
  path,
  collab,
}: {
  store: ProductStoreApi;
  app: ProductAppSpec;
  colors: Colors;
  path: string;
  collab?: CollabBind;
}) {
  const route = app.routes.find((r) => r.path === path);
  if (!route) return <p style={{ color: colors.muted }}>Page not found</p>;

  switch (route.page) {
    case "dashboard":
      return <DashboardPage store={store} app={app} colors={colors} collab={collab} />;
    case "entity_list":
      return (
        <EntityListPage
          store={store}
          app={app}
          colors={colors}
          entityId={route.entityId!}
          collab={collab}
        />
      );
    case "analytics":
      return <AnalyticsPage store={store} app={app} colors={colors} />;
    case "notifications":
      return <NotificationsPage store={store} colors={colors} collab={collab} />;
    case "settings":
      return <SettingsPage store={store} app={app} colors={colors} collab={collab} />;
    case "billing":
      return <BillingPage store={store} app={app} colors={colors} collab={collab} />;
    case "admin":
      return <AdminPage store={store} colors={colors} />;
    case "profile":
      return <ProfilePage store={store} colors={colors} />;
    case "landing":
      return <LandingPage store={store} app={app} colors={colors} collab={collab} />;
    case "onboarding":
      return <OnboardingPage store={store} app={app} colors={colors} />;
    default:
      return null;
  }
}

function LandingPage({
  store,
  app,
  colors,
  collab,
}: {
  store: ProductStoreApi;
  app: ProductAppSpec;
  colors: Colors;
  collab?: CollabBind;
}) {
  const brand = useStore(store, (s) => s.brand);
  const setPath = useStore(store, (s) => s.setPath);
  return (
    <section className="relative px-6 py-16 sm:px-10">
      <Sel id="landing.hero" collab={collab} label="Landing hero">
        <div>
          <p className="text-[11px] uppercase tracking-[0.18em]" style={{ color: colors.accent }}>
            {brand.industry}
          </p>
          <h1
            className="mt-4 text-[2.6rem] font-bold tracking-[-0.04em]"
            style={{ fontFamily: app.designSystem.typography.display }}
          >
            {brand.name}
          </h1>
          <p className="mt-4 max-w-xl text-[15px] leading-relaxed" style={{ color: colors.muted }}>
            {brand.tagline}
          </p>
        </div>
      </Sel>
      <Sel id="landing.cta" collab={collab} className="mt-8" label="Landing CTA">
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => setPath("/app")}
            className="rounded-full px-5 py-2.5 text-[13px] font-semibold text-white"
            style={{ background: colors.primary }}
          >
            Open workspace
          </button>
          <button
            type="button"
            onClick={() => setPath(app.routes.find((r) => r.page === "entity_list")?.path ?? "/app")}
            className="rounded-full px-5 py-2.5 text-[13px]"
            style={{ boxShadow: `inset 0 0 0 1px ${colors.border}` }}
          >
            Browse {app.entities[0]?.plural ?? "data"}
          </button>
        </div>
      </Sel>
      <Sel id="landing.footer" collab={collab} className="mt-12" label="Landing footer">
        <div className="grid gap-3 sm:grid-cols-3">
          {app.entities.slice(0, 3).map((e) => (
            <div
              key={e.id}
              className="rounded-2xl border p-4"
              style={{ borderColor: colors.border, background: colors.surface }}
            >
              <p className="text-[13px] font-medium">{e.plural}</p>
              <p className="mt-1 text-[12px]" style={{ color: colors.muted }}>
                Live CRUD · search · filters
              </p>
            </div>
          ))}
        </div>
      </Sel>
    </section>
  );
}

function OnboardingPage({
  store,
  app,
  colors,
}: {
  store: ProductStoreApi;
  app: ProductAppSpec;
  colors: Colors;
}) {
  const brand = useStore(store, (s) => s.brand);
  const complete = useStore(store, (s) => s.completeOnboarding);
  return (
    <section className="flex min-h-[640px] flex-col items-center justify-center px-6 text-center">
      <p className="text-[11px] uppercase tracking-[0.18em]" style={{ color: colors.accent }}>
        Onboarding
      </p>
      <h1 className="mt-3 text-[2rem] font-bold">Welcome to {brand.name}</h1>
      <p className="mt-3 max-w-md text-[14px]" style={{ color: colors.muted }}>
        Your workspace includes {app.entities.map((e) => e.plural).join(", ")}, analytics, and
        settings — all interactive.
      </p>
      <button
        type="button"
        onClick={() => complete()}
        className="mt-8 rounded-full px-6 py-2.5 text-[13px] font-semibold text-white"
        style={{ background: colors.primary }}
      >
        Enter product
      </button>
    </section>
  );
}

function DashboardPage({
  store,
  app,
  colors,
  collab,
}: {
  store: ProductStoreApi;
  app: ProductAppSpec;
  colors: Colors;
  collab?: CollabBind;
}) {
  const entities = useStore(store, (s) => s.entities);
  const setPath = useStore(store, (s) => s.setPath);

  const stats = useMemo(() => {
    return app.entities.map((e) => {
      const rows = entities[e.id]?.rows ?? [];
      const active = rows.filter((r) => r.status === "Active").length;
      return {
        label: e.plural,
        value: String(rows.length),
        detail: `${active} active`,
        path: `/app/${e.id}`,
      };
    });
  }, [app.entities, entities]);

  const series = useMemo(() => {
    const total = Object.values(entities).reduce((n, b) => n + b.rows.length, 0);
    return [
      { label: "Mon", value: Math.max(2, total - 4) },
      { label: "Tue", value: Math.max(3, total - 2) },
      { label: "Wed", value: Math.max(4, total - 1) },
      { label: "Thu", value: Math.max(5, total) },
      { label: "Fri", value: Math.max(6, total + 1) },
    ];
  }, [entities]);

  const max = Math.max(...series.map((s) => s.value), 1);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[1.4rem] font-semibold">Dashboard</h1>
        <p className="mt-1 text-[12px]" style={{ color: colors.muted }}>
          Live metrics from your workspace state — create records and watch this update.
        </p>
      </div>
      <Sel id="dashboard.stats" collab={collab} label="Dashboard cards">
        <div className="grid gap-3 sm:grid-cols-3">
          {stats.map((s) => (
            <button
              key={s.label}
              type="button"
              onClick={() => setPath(s.path)}
              className="rounded-2xl border p-4 text-left"
              style={{ borderColor: colors.border, background: colors.surface }}
            >
              <p className="text-[11px]" style={{ color: colors.muted }}>
                {s.label}
              </p>
              <p className="mt-2 text-[1.6rem] font-semibold">{s.value}</p>
              <p className="mt-1 text-[11px]" style={{ color: colors.accent }}>
                {s.detail}
              </p>
            </button>
          ))}
        </div>
      </Sel>
      {app.features.charts ? (
        <Sel id="dashboard.chart" collab={collab} label="Dashboard chart">
          <div
            className="rounded-2xl border p-4"
            style={{ borderColor: colors.border, background: colors.surface }}
          >
            <p className="text-[13px] font-medium">Activity</p>
            <div className="mt-4 flex h-36 items-end gap-2">
              {series.map((c) => (
                <div key={c.label} className="flex flex-1 flex-col items-center gap-1">
                  <div
                    className="w-full rounded-t-md"
                    style={{
                      height: `${(c.value / max) * 100}%`,
                      background: app.designSystem.gradients[0],
                    }}
                  />
                  <span className="text-[10px]" style={{ color: colors.muted }}>
                    {c.label}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </Sel>
      ) : null}
    </div>
  );
}

function EntityListPage({
  store,
  app,
  colors,
  entityId,
  collab,
}: {
  store: ProductStoreApi;
  app: ProductAppSpec;
  colors: Colors;
  entityId: string;
  collab?: CollabBind;
}) {
  const entity = app.entities.find((e) => e.id === entityId);
  const bucket = useStore(store, (s) => s.entities[entityId]);
  const globalSearch = useStore(store, (s) => s.globalSearch);
  const setEntityQuery = useStore(store, (s) => s.setEntityQuery);
  const setEntityFilter = useStore(store, (s) => s.setEntityFilter);
  const setPage = useStore(store, (s) => s.setPage);
  const openCreate = useStore(store, (s) => s.openCreate);
  const openEdit = useStore(store, (s) => s.openEdit);
  const openDelete = useStore(store, (s) => s.openDelete);

  if (!entity || !bucket) {
    return <p style={{ color: colors.muted }}>Entity unavailable</p>;
  }

  const q = `${bucket.query} ${globalSearch}`.trim().toLowerCase();
  const filtered = bucket.rows.filter((row) => {
    const statusOk =
      bucket.statusFilter === "all" || row.status === bucket.statusFilter;
    if (!statusOk) return false;
    if (!q) return true;
    return Object.values(row).some((v) => String(v).toLowerCase().includes(q));
  });
  const pages = Math.max(1, Math.ceil(filtered.length / bucket.pageSize));
  const page = Math.min(bucket.page, pages);
  const slice = filtered.slice((page - 1) * bucket.pageSize, page * bucket.pageSize);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[1.35rem] font-semibold">{entity.plural}</h1>
          <p className="text-[12px]" style={{ color: colors.muted }}>
            Search, filter, paginate, create, edit, delete — all live.
          </p>
        </div>
        {app.features.createEditDelete ? (
          <Sel
            id={`entity.${entityId}.create`}
            collab={collab}
            label={`Create ${entity.name}`}
          >
            <button
              type="button"
              onClick={() => openCreate(entityId)}
              className="rounded-full px-4 py-2 text-[12px] font-semibold text-white"
              style={{ background: colors.primary }}
            >
              Create {entity.name}
            </button>
          </Sel>
        ) : null}
      </div>

      <div className="flex flex-wrap gap-2">
        <input
          aria-label={`Search ${entity.plural}`}
          value={bucket.query}
          onChange={(e) => setEntityQuery(entityId, e.target.value)}
          placeholder={`Search ${entity.plural.toLowerCase()}…`}
          className="rounded-full border bg-transparent px-3 py-1.5 text-[12px] outline-none"
          style={{ borderColor: colors.border }}
        />
        {app.features.filters ? (
          <select
            aria-label="Status filter"
            value={bucket.statusFilter}
            onChange={(e) => setEntityFilter(entityId, e.target.value)}
            className="rounded-full border bg-transparent px-3 py-1.5 text-[12px]"
            style={{ borderColor: colors.border, color: colors.text }}
          >
            <option value="all">All statuses</option>
            <option value="Active">Active</option>
            <option value="Pending">Pending</option>
            <option value="Archived">Archived</option>
          </select>
        ) : null}
      </div>

      {slice.length === 0 ? (
        <div
          className="rounded-2xl border border-dashed p-8 text-center"
          style={{ borderColor: colors.border }}
        >
          <p className="text-[14px] font-medium">No {entity.plural.toLowerCase()} yet</p>
          <p className="mt-1 text-[12px]" style={{ color: colors.muted }}>
            Create the first record to populate the dashboard.
          </p>
          <button
            type="button"
            onClick={() => openCreate(entityId)}
            className="mt-4 rounded-full px-4 py-2 text-[12px] font-semibold text-white"
            style={{ background: colors.primary }}
          >
            Create {entity.name}
          </button>
        </div>
      ) : (
        <Sel
          id={`entity.${entityId}.table`}
          collab={collab}
          label={`${entity.plural} table`}
        >
          <div
            className="overflow-hidden rounded-2xl border"
            style={{ borderColor: colors.border, background: colors.surface }}
          >
            <table className="w-full text-left text-[12px]">
              <thead style={{ color: colors.muted }}>
                <tr className="border-b" style={{ borderColor: colors.border }}>
                  <th className="px-3 py-2 font-medium">Name</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                  <th className="px-3 py-2 font-medium">Owner</th>
                  <th className="px-3 py-2 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {slice.map((row) => (
                  <tr key={row.id} className="border-b last:border-0" style={{ borderColor: colors.border }}>
                    <td className="px-3 py-2">
                      <p className="font-medium">{row.name}</p>
                      <p style={{ color: colors.muted }}>{row.email}</p>
                    </td>
                    <td className="px-3 py-2">{row.status}</td>
                    <td className="px-3 py-2">{row.owner}</td>
                    <td className="px-3 py-2">
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => openEdit(entityId, row.id)}
                          className="underline"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => openDelete(entityId, row.id)}
                          style={{ color: colors.danger }}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Sel>
      )}

      {app.features.pagination && pages > 1 ? (
        <div className="flex items-center justify-between text-[12px]">
          <span style={{ color: colors.muted }}>
            Page {page} / {pages} · {filtered.length} results
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage(entityId, page - 1)}
              className="rounded-full px-3 py-1 disabled:opacity-40"
              style={{ background: colors.elevated }}
            >
              Prev
            </button>
            <button
              type="button"
              disabled={page >= pages}
              onClick={() => setPage(entityId, page + 1)}
              className="rounded-full px-3 py-1 disabled:opacity-40"
              style={{ background: colors.elevated }}
            >
              Next
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function AnalyticsPage({
  store,
  app,
  colors,
}: {
  store: ProductStoreApi;
  app: ProductAppSpec;
  colors: Colors;
}) {
  const entities = useStore(store, (s) => s.entities);
  const bars = app.entities.map((e) => ({
    label: e.name,
    value: entities[e.id]?.rows.length ?? 0,
  }));
  const max = Math.max(...bars.map((b) => b.value), 1);
  return (
    <div className="space-y-4">
      <h1 className="text-[1.35rem] font-semibold">Analytics</h1>
      <div
        className="rounded-2xl border p-4"
        style={{ borderColor: colors.border, background: colors.surface }}
      >
        <div className="flex h-40 items-end gap-3">
          {bars.map((b) => (
            <div key={b.label} className="flex flex-1 flex-col items-center gap-1">
              <div
                className="w-full rounded-t-md"
                style={{
                  height: `${(b.value / max) * 100}%`,
                  background: colors.accent,
                }}
              />
              <span className="text-[10px]" style={{ color: colors.muted }}>
                {b.label}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function NotificationsPage({
  store,
  colors,
  collab,
}: {
  store: ProductStoreApi;
  colors: Colors;
  collab?: CollabBind;
}) {
  const notifications = useStore(store, (s) => s.notifications);
  const mark = useStore(store, (s) => s.markNotificationRead);
  const markAll = useStore(store, (s) => s.markAllRead);
  return (
    <Sel id="notifications.center" collab={collab} label="Notification center">
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h1 className="text-[1.35rem] font-semibold">Notifications</h1>
          <button type="button" onClick={() => markAll()} className="text-[12px] underline">
            Mark all read
          </button>
        </div>
        <ul className="space-y-2">
          {notifications.map((n) => (
            <li
              key={n.id}
              className="rounded-2xl border p-3"
              style={{
                borderColor: colors.border,
                background: n.read ? "transparent" : colors.surface,
              }}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[13px] font-medium">{n.title}</p>
                  <p className="text-[12px]" style={{ color: colors.muted }}>
                    {n.body}
                  </p>
                </div>
                {!n.read ? (
                  <button
                    type="button"
                    onClick={() => mark(n.id)}
                    className="text-[11px]"
                    style={{ color: colors.primary }}
                  >
                    Read
                  </button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </Sel>
  );
}

function SettingsPage({
  store,
  app,
  colors,
  collab,
}: {
  store: ProductStoreApi;
  app: ProductAppSpec;
  colors: Colors;
  collab?: CollabBind;
}) {
  const brand = useStore(store, (s) => s.brand);
  const toggleTheme = useStore(store, (s) => s.toggleTheme);
  const setToast = useStore(store, (s) => s.setToast);
  return (
    <div className="space-y-4">
      <h1 className="text-[1.35rem] font-semibold">Settings</h1>
      <Sel id="settings.panel" collab={collab} label="Settings panel">
        <div
          className="space-y-3 rounded-2xl border p-4"
          style={{ borderColor: colors.border, background: colors.surface }}
        >
          <label className="block text-[12px]">
            <span style={{ color: colors.muted }}>Organization</span>
            <input
              defaultValue={brand.name}
              className="mt-1 w-full rounded-xl border bg-transparent px-3 py-2 text-[13px]"
              style={{ borderColor: colors.border }}
            />
          </label>
          <label className="block text-[12px]">
            <span style={{ color: colors.muted }}>Density</span>
            <select
              defaultValue={app.designSystem.spacing.density}
              className="mt-1 w-full rounded-xl border bg-transparent px-3 py-2 text-[13px]"
              style={{ borderColor: colors.border, color: colors.text }}
            >
              <option value="compact">Compact</option>
              <option value="comfortable">Comfortable</option>
              <option value="airy">Airy</option>
            </select>
          </label>
          <div className="flex flex-wrap gap-2 pt-2">
            <button
              type="button"
              onClick={() => toggleTheme()}
              className="rounded-full px-4 py-2 text-[12px]"
              style={{ background: colors.elevated }}
            >
              Toggle theme
            </button>
            <button
              type="button"
              onClick={() => setToast("Settings saved")}
              className="rounded-full px-4 py-2 text-[12px] font-semibold text-white"
              style={{ background: colors.primary }}
            >
              Save
            </button>
          </div>
        </div>
      </Sel>
    </div>
  );
}

function BillingPage({
  store,
  app,
  colors,
  collab,
}: {
  store: ProductStoreApi;
  app: ProductAppSpec;
  colors: Colors;
  collab?: CollabBind;
}) {
  const setToast = useStore(store, (s) => s.setToast);
  const plans = [
    { id: "starter", name: "Starter", price: "Launch" },
    { id: "growth", name: "Growth", price: "Scale" },
    { id: "pro", name: "Pro", price: "Enterprise" },
  ];
  return (
    <div className="space-y-4">
      <h1 className="text-[1.35rem] font-semibold">Billing</h1>
      <Sel id="billing.pricing" collab={collab} label="Pricing cards">
        <div className="grid gap-3 sm:grid-cols-3">
          {plans.map((p) => (
            <div
              key={p.id}
              className="rounded-2xl border p-4"
              style={{ borderColor: colors.border, background: colors.surface }}
            >
              <p className="text-[13px] font-medium">{p.name}</p>
              <p className="mt-2 text-[1.2rem] font-semibold">{p.price}</p>
              <button
                type="button"
                onClick={() => setToast(`${p.name} selected`)}
                className="mt-4 w-full rounded-full py-2 text-[12px] font-semibold text-white"
                style={{ background: colors.primary }}
              >
                Choose
              </button>
            </div>
          ))}
        </div>
      </Sel>
      <p className="text-[11px]" style={{ color: colors.muted }}>
        Layout: {app.layout} · {app.files.length} generated component files in contract
      </p>
    </div>
  );
}

function AdminPage({
  store,
  colors,
}: {
  store: ProductStoreApi;
  colors: Colors;
}) {
  const setToast = useStore(store, (s) => s.setToast);
  return (
    <div className="space-y-4">
      <h1 className="text-[1.35rem] font-semibold">Admin</h1>
      <div
        className="rounded-2xl border p-4"
        style={{ borderColor: colors.border, background: colors.surface }}
      >
        <p className="text-[13px] font-medium">Team access</p>
        <ul className="mt-3 space-y-2 text-[12px]">
          <li className="flex justify-between">
            <span>Owner</span>
            <span style={{ color: colors.muted }}>Admin</span>
          </li>
          <li className="flex justify-between">
            <span>Operator</span>
            <span style={{ color: colors.muted }}>Member</span>
          </li>
        </ul>
        <button
          type="button"
          onClick={() => setToast("Invite sent")}
          className="mt-4 rounded-full px-4 py-2 text-[12px] font-semibold text-white"
          style={{ background: colors.primary }}
        >
          Invite member
        </button>
      </div>
    </div>
  );
}

function ProfilePage({
  store,
  colors,
}: {
  store: ProductStoreApi;
  colors: Colors;
}) {
  const name = useStore(store, (s) => s.profileName);
  const setToast = useStore(store, (s) => s.setToast);
  return (
    <div className="space-y-4">
      <h1 className="text-[1.35rem] font-semibold">Profile</h1>
      <div
        className="rounded-2xl border p-4"
        style={{ borderColor: colors.border, background: colors.surface }}
      >
        <p className="text-[13px]">{name}</p>
        <button
          type="button"
          onClick={() => setToast("Profile updated")}
          className="mt-4 rounded-full px-4 py-2 text-[12px] font-semibold text-white"
          style={{ background: colors.primary }}
        >
          Save profile
        </button>
      </div>
    </div>
  );
}

function EntityDialog({
  store,
  app,
  colors,
  collab,
}: {
  store: ProductStoreApi;
  app: ProductAppSpec;
  colors: Colors;
  collab?: CollabBind;
}) {
  const dialog = useStore(store, (s) => s.dialog);
  const draft = useStore(store, (s) => s.draft);
  const setDraftField = useStore(store, (s) => s.setDraftField);
  const closeDialog = useStore(store, (s) => s.closeDialog);
  const saveDraft = useStore(store, (s) => s.saveDraft);
  const confirmDelete = useStore(store, (s) => s.confirmDelete);
  if (!dialog) return null;
  const entity = app.entities.find((e) => e.id === dialog.entityId);
  const formId =
    dialog.mode === "delete"
      ? "shell.dialog"
      : `entity.${dialog.entityId}.form`;

  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/50 p-4">
      <Sel id={formId} collab={collab} label="Dialog" className="w-full max-w-md">
        <div
          className="w-full rounded-2xl border p-5"
          style={{ background: colors.surface, borderColor: colors.border }}
          role="dialog"
          aria-modal
        >
          {dialog.mode === "delete" ? (
            <>
              <p className="text-[15px] font-semibold">Delete record?</p>
              <p className="mt-2 text-[13px]" style={{ color: colors.muted }}>
                This removes it from the live workspace and updates the dashboard.
              </p>
              <div className="mt-4 flex justify-end gap-2">
                <button type="button" onClick={() => closeDialog()} className="rounded-full px-3 py-1.5 text-[12px]" style={{ background: colors.elevated }}>
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => confirmDelete(dialog.entityId)}
                  className="rounded-full px-3 py-1.5 text-[12px] font-semibold text-white"
                  style={{ background: colors.danger }}
                >
                  Delete
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="text-[15px] font-semibold">
                {dialog.mode === "create" ? "Create" : "Edit"} {entity?.name}
              </p>
              <div className="mt-3 space-y-2">
                {["name", "email", "status", "owner", "notes"].map((key) => (
                  <label key={key} className="block text-[12px]">
                    <span className="capitalize" style={{ color: colors.muted }}>
                      {key}
                    </span>
                    {key === "status" ? (
                      <select
                        value={draft[key] ?? "Active"}
                        onChange={(e) => setDraftField(key, e.target.value)}
                        className="mt-1 w-full rounded-xl border bg-transparent px-3 py-2"
                        style={{ borderColor: colors.border, color: colors.text }}
                      >
                        <option>Active</option>
                        <option>Pending</option>
                        <option>Archived</option>
                      </select>
                    ) : (
                      <input
                        value={draft[key] ?? ""}
                        onChange={(e) => setDraftField(key, e.target.value)}
                        className="mt-1 w-full rounded-xl border bg-transparent px-3 py-2"
                        style={{ borderColor: colors.border }}
                      />
                    )}
                  </label>
                ))}
              </div>
              <div className="mt-4 flex justify-end gap-2">
                <button type="button" onClick={() => closeDialog()} className="rounded-full px-3 py-1.5 text-[12px]" style={{ background: colors.elevated }}>
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => saveDraft(dialog.entityId)}
                  className="rounded-full px-3 py-1.5 text-[12px] font-semibold text-white"
                  style={{ background: colors.primary }}
                >
                  Save
                </button>
              </div>
            </>
          )}
        </div>
      </Sel>
    </div>
  );
}
