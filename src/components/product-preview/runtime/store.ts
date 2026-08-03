"use client";

import { create } from "zustand";
import type { ProductAppSpec } from "@/lib/product-synthesis/types";
import type { PreviewBrand, PreviewThemeMode } from "@/lib/product-preview/types";

export type EntityRow = Record<string, string> & { id: string };

export type AppNotification = {
  id: string;
  title: string;
  body: string;
  read: boolean;
  at: string;
};

type EntityBucket = {
  rows: EntityRow[];
  query: string;
  statusFilter: string;
  page: number;
  pageSize: number;
};

type ProductStore = {
  brand: PreviewBrand;
  theme: PreviewThemeMode;
  path: string;
  layout: "sidebar" | "top";
  viewport: "desktop" | "tablet" | "mobile";
  entities: Record<string, EntityBucket>;
  notifications: AppNotification[];
  dialog: null | {
    mode: "create" | "edit" | "delete";
    entityId: string;
    rowId?: string;
  };
  draft: Record<string, string>;
  globalSearch: string;
  profileName: string;
  onboardingDone: boolean;
  toast: string | null;
  setPath: (path: string) => void;
  setViewport: (v: "desktop" | "tablet" | "mobile") => void;
  toggleTheme: () => void;
  setGlobalSearch: (q: string) => void;
  setEntityQuery: (entityId: string, q: string) => void;
  setEntityFilter: (entityId: string, status: string) => void;
  setPage: (entityId: string, page: number) => void;
  openCreate: (entityId: string) => void;
  openEdit: (entityId: string, rowId: string) => void;
  openDelete: (entityId: string, rowId: string) => void;
  closeDialog: () => void;
  setDraftField: (key: string, value: string) => void;
  saveDraft: (entityId: string) => void;
  confirmDelete: (entityId: string) => void;
  markNotificationRead: (id: string) => void;
  markAllRead: () => void;
  setToast: (msg: string | null) => void;
  completeOnboarding: () => void;
};

function emptyBucket(rows: EntityRow[]): EntityBucket {
  return {
    rows,
    query: "",
    statusFilter: "all",
    page: 1,
    pageSize: 5,
  };
}

export function createProductStore(input: {
  app: ProductAppSpec;
  brand: PreviewBrand;
  theme: PreviewThemeMode;
}) {
  const entities: Record<string, EntityBucket> = {};
  for (const e of input.app.entities) {
    entities[e.id] = emptyBucket(e.seedRows as EntityRow[]);
  }

  const notifications: AppNotification[] = [
    {
      id: "n1",
      title: "Welcome",
      body: `${input.brand.name} is ready to explore.`,
      read: false,
      at: new Date().toISOString(),
    },
    {
      id: "n2",
      title: "Tip",
      body: "Create, edit, and filter records — dashboard stats update live.",
      read: false,
      at: new Date().toISOString(),
    },
  ];

  return create<ProductStore>((set, get) => ({
    brand: input.brand,
    theme: input.theme,
    path: input.app.features.onboarding ? "/onboarding" : "/app",
    layout: input.app.layout,
    viewport: "desktop",
    entities,
    notifications,
    dialog: null,
    draft: {},
    globalSearch: "",
    profileName: "You",
    onboardingDone: !input.app.features.onboarding,
    toast: null,
    setPath: (path) => set({ path }),
    setViewport: (viewport) => set({ viewport }),
    toggleTheme: () =>
      set((s) => ({
        theme: s.theme === "dark" ? "light" : "dark",
        toast: s.theme === "dark" ? "Light mode" : "Dark mode",
      })),
    setGlobalSearch: (globalSearch) => set({ globalSearch }),
    setEntityQuery: (entityId, q) =>
      set((s) => ({
        entities: {
          ...s.entities,
          [entityId]: {
            ...s.entities[entityId]!,
            query: q,
            page: 1,
          },
        },
      })),
    setEntityFilter: (entityId, status) =>
      set((s) => ({
        entities: {
          ...s.entities,
          [entityId]: {
            ...s.entities[entityId]!,
            statusFilter: status,
            page: 1,
          },
        },
      })),
    setPage: (entityId, page) =>
      set((s) => ({
        entities: {
          ...s.entities,
          [entityId]: { ...s.entities[entityId]!, page },
        },
      })),
    openCreate: (entityId) =>
      set({
        dialog: { mode: "create", entityId },
        draft: { name: "", email: "", status: "Active", owner: "", notes: "" },
      }),
    openEdit: (entityId, rowId) => {
      const row = get().entities[entityId]?.rows.find((r) => r.id === rowId);
      set({
        dialog: { mode: "edit", entityId, rowId },
        draft: { ...(row ?? {}) },
      });
    },
    openDelete: (entityId, rowId) =>
      set({ dialog: { mode: "delete", entityId, rowId }, draft: {} }),
    closeDialog: () => set({ dialog: null, draft: {} }),
    setDraftField: (key, value) =>
      set((s) => ({ draft: { ...s.draft, [key]: value } })),
    saveDraft: (entityId) => {
      const { dialog, draft, entities } = get();
      if (!dialog) return;
      const bucket = entities[entityId];
      if (!bucket) return;
      if (dialog.mode === "create") {
        const row: EntityRow = {
          id: `${entityId}-${Date.now()}`,
          name: draft.name || "Untitled",
          email: draft.email || "",
          status: draft.status || "Active",
          owner: draft.owner || "You",
          notes: draft.notes || "",
        };
        set({
          entities: {
            ...entities,
            [entityId]: { ...bucket, rows: [row, ...bucket.rows] },
          },
          dialog: null,
          draft: {},
          toast: "Created",
          notifications: [
            {
              id: `n-${Date.now()}`,
              title: "Record created",
              body: row.name,
              read: false,
              at: new Date().toISOString(),
            },
            ...get().notifications,
          ],
        });
      } else if (dialog.mode === "edit" && dialog.rowId) {
        set({
          entities: {
            ...entities,
            [entityId]: {
              ...bucket,
              rows: bucket.rows.map((r) =>
                r.id === dialog.rowId ? { ...r, ...draft, id: r.id } : r,
              ),
            },
          },
          dialog: null,
          draft: {},
          toast: "Saved",
        });
      }
    },
    confirmDelete: (entityId) => {
      const { dialog, entities } = get();
      if (!dialog?.rowId) return;
      const bucket = entities[entityId];
      if (!bucket) return;
      set({
        entities: {
          ...entities,
          [entityId]: {
            ...bucket,
            rows: bucket.rows.filter((r) => r.id !== dialog.rowId),
          },
        },
        dialog: null,
        toast: "Deleted",
      });
    },
    markNotificationRead: (id) =>
      set((s) => ({
        notifications: s.notifications.map((n) =>
          n.id === id ? { ...n, read: true } : n,
        ),
      })),
    markAllRead: () =>
      set((s) => ({
        notifications: s.notifications.map((n) => ({ ...n, read: true })),
      })),
    setToast: (toast) => set({ toast }),
    completeOnboarding: () =>
      set({ onboardingDone: true, path: "/app", toast: "You're in" }),
  }));
}

export type ProductStoreApi = ReturnType<typeof createProductStore>;
