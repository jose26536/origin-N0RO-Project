"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  addComponentComment,
  applyComponentFeedback,
  approveProductPreview,
  ensureProductPreview,
  freezeComponent,
  improveProductPreview,
  resolveComponentComment,
  reviewComponentChange,
  selectCollaborationComponent,
  setActiveReviewer,
  setSuggestionDecision,
} from "@/lib/product-preview/actions";
import type { ProductPreviewPayload } from "@/lib/product-preview/types";
import type { ComponentComment } from "@/lib/product-preview/collaboration/types";
import {
  GhostButton,
  PrimaryButton,
  SectionHeader,
  StatusPill,
} from "@/components/product/primitives";
import { DashboardSkeleton, EmptyState } from "@/components/brain/studio/ui";
import { ComponentInspector } from "./collaboration/ComponentInspector";
import { ProductAppRuntime, type CollabBind } from "./runtime/ProductApp";

const IMPROVE_HINTS = [
  "Make it more luxurious",
  "Use Apple design",
  "Use Stripe style",
  "More modern",
  "More minimal",
  "Change colors to blue",
  "Add onboarding",
  "Remove sidebar — use top navigation",
  "Use glassmorphism",
];

export function ProductPreviewExperience({
  projectId,
  onApproved,
}: {
  projectId: string;
  onApproved: () => void;
}) {
  const [preview, setPreview] = useState<ProductPreviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [instruction, setInstruction] = useState("");
  const [device, setDevice] = useState<"desktop" | "tablet" | "mobile">("desktop");
  const [collabMode, setCollabMode] = useState(true);

  useEffect(() => {
    let cancelled = false;
    void ensureProductPreview(projectId)
      .then((data) => {
        if (cancelled) return;
        setPreview(data);
        setError(null);
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Failed to generate preview");
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  const run = useCallback(
    async (fn: () => Promise<ProductPreviewPayload>) => {
      setBusy(true);
      setError(null);
      try {
        const data = await fn();
        setPreview(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Action failed");
      } finally {
        setBusy(false);
      }
    },
    [],
  );

  const improve = async (text: string) => {
    const next = text.trim();
    if (!next) return;
    await run(() => improveProductPreview(projectId, next));
    setInstruction("");
  };

  const approve = async () => {
    setBusy(true);
    setError(null);
    try {
      await approveProductPreview(projectId);
      onApproved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Approve failed");
    } finally {
      setBusy(false);
    }
  };

  const collab = preview?.collaboration ?? null;

  const lockedIds = useMemo(() => {
    const set = new Set<string>();
    for (const item of collab?.registry ?? []) {
      if (item.locked || item.workflow === "frozen") set.add(item.id);
    }
    return set;
  }, [collab?.registry]);

  const onSelectComponent = useCallback(
    (id: string | null) => {
      setPreview((prev) => {
        if (!prev?.collaboration) return prev;
        return {
          ...prev,
          collaboration: {
            ...prev.collaboration,
            selectedComponentId: id,
          },
        };
      });
      void selectCollaborationComponent({ projectId, componentId: id }).then(
        setPreview,
        (err) =>
          setError(err instanceof Error ? err.message : "Select failed"),
      );
    },
    [projectId],
  );

  const collabBind: CollabBind | undefined = useMemo(() => {
    if (!collabMode || !collab) return undefined;
    return {
      enabled: true,
      selectedId: collab.selectedComponentId,
      lockedIds,
      onSelect: onSelectComponent,
    };
  }, [collab, collabMode, lockedIds, onSelectComponent]);

  if (loading) {
    return (
      <div className="min-h-dvh bg-[#05060a] p-6">
        <DashboardSkeleton />
        <p className="mt-6 text-center text-[13px] text-[#9b98a8]">
          Product synthesis — generating your working application…
        </p>
      </div>
    );
  }

  if (!preview) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#05060a] px-6">
        <EmptyState
          title="Preview unavailable"
          description={error ?? "Could not generate a product preview yet."}
        />
      </div>
    );
  }

  const score = preview.designScore;

  return (
    <div className="min-h-dvh bg-[#05060a] text-white">
      <div
        className="pointer-events-none absolute inset-0"
        aria-hidden
        style={{
          background:
            "radial-gradient(ellipse 50% 35% at 15% 0%, rgba(168,85,247,0.14), transparent 55%), radial-gradient(ellipse 40% 30% at 90% 10%, rgba(110,168,255,0.1), transparent 50%)",
        }}
      />

      <div className="relative mx-auto max-w-[1600px] px-4 py-8 sm:px-6 lg:px-8">
        <SectionHeader
          eyebrow="Client collaboration"
          title="Your working product"
          description="Click any component to comment — AI patches only that piece. Approve when the experience is ready; it becomes the immutable build contract."
          action={
            <div className="flex flex-wrap gap-2">
              <GhostButton onClick={() => setCollabMode((v) => !v)}>
                {collabMode ? "Browse mode" : "Collaborate"}
              </GhostButton>
              <GhostButton
                onClick={() =>
                  setDevice((d) =>
                    d === "desktop" ? "tablet" : d === "tablet" ? "mobile" : "desktop",
                  )
                }
              >
                {device === "desktop" ? "Tablet" : device === "tablet" ? "Mobile" : "Desktop"}
              </GhostButton>
              <PrimaryButton onClick={() => void approve()} disabled={busy || !score.passes}>
                Approve product
              </PrimaryButton>
            </div>
          }
        />

        {error ? (
          <p className="mb-4 text-[13px] text-rose-300" role="alert">
            {error}
          </p>
        ) : null}

        <div className="mb-4 flex flex-wrap items-center gap-2">
          <StatusPill
            label={
              score.passes
                ? `Gate passed ≥${score.threshold}`
                : `Needs ≥${score.threshold}`
            }
            tone={score.passes ? "ok" : "warn"}
          />
          <StatusPill
            label={
              preview.app
                ? `${preview.app.files.length} React files`
                : `${preview.screens.length} screens`
            }
            tone="live"
          />
          <StatusPill label={preview.brand.mood} tone="neutral" />
          <StatusPill label={`v${preview.version}`} tone="neutral" />
          {collab ? (
            <StatusPill
              label={`${collab.registry.length} selectable`}
              tone="live"
            />
          ) : null}
        </div>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
          <motion.div layout>
            {preview.app ? (
              <ProductAppRuntime
                key={`${preview.id}-${preview.version}`}
                app={preview.app}
                brand={preview.brand}
                theme={preview.theme}
                device={device}
                collab={collabBind}
              />
            ) : (
              <p className="rounded-2xl border border-white/[0.08] p-8 text-[13px] text-[#9b98a8]">
                Product synthesis pending — regenerate to create the live application.
              </p>
            )}
          </motion.div>

          <div className="flex min-h-[640px] flex-col gap-4">
            {collab ? (
              <div className="min-h-0 flex-1">
                <ComponentInspector
                  collab={collab}
                  busy={busy}
                  onComment={(input) => {
                    if (!collab.selectedComponentId) return;
                    void run(() =>
                      addComponentComment({
                        projectId,
                        componentId: collab.selectedComponentId!,
                        body: input.body,
                        kind: input.kind as ComponentComment["kind"],
                        priority: input.priority,
                        attachment: input.attachment,
                        emoji: input.emoji,
                      }),
                    );
                  }}
                  onApplyFeedback={(body) => {
                    if (!collab.selectedComponentId) return;
                    void run(() =>
                      applyComponentFeedback({
                        projectId,
                        componentId: collab.selectedComponentId!,
                        comment: body,
                      }),
                    );
                  }}
                  onResolveComment={(commentId) => {
                    void run(() =>
                      resolveComponentComment({ projectId, commentId }),
                    );
                  }}
                  onReviewChange={(changeId, decision) => {
                    void run(() =>
                      reviewComponentChange({ projectId, changeId, decision }),
                    );
                  }}
                  onFreeze={() => {
                    if (!collab.selectedComponentId) return;
                    void run(() =>
                      freezeComponent({
                        projectId,
                        componentId: collab.selectedComponentId!,
                      }),
                    );
                  }}
                  onSuggestion={(suggestionId, decision) => {
                    void run(() =>
                      setSuggestionDecision({
                        projectId,
                        suggestionId,
                        decision,
                      }),
                    );
                  }}
                  onSelectReviewer={(reviewerId) => {
                    void run(() =>
                      setActiveReviewer({ projectId, reviewerId }),
                    );
                  }}
                />
              </div>
            ) : (
              <div className="rounded-2xl border border-white/[0.08] p-4 text-[13px] text-[#9b98a8]">
                Collaboration workspace initializes with the product app.
              </div>
            )}

            <div className="rounded-2xl border border-white/[0.08] bg-[#0e1118]/90 p-4">
              <p className="text-[11px] uppercase tracking-[0.16em] text-[#6b7280]">
                Global improve
              </p>
              <p className="mt-2 text-[12px] text-[#9b98a8]">
                Prefer clicking a component and asking AI — use this for broad style shifts.
              </p>
              <textarea
                value={instruction}
                onChange={(e) => setInstruction(e.target.value)}
                rows={3}
                placeholder='e.g. "Make dashboard more premium"'
                className="mt-3 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-[13px] text-white outline-none placeholder:text-[#6b7280]"
              />
              <div className="mt-2 flex flex-wrap gap-2">
                {IMPROVE_HINTS.slice(0, 4).map((h) => (
                  <button
                    key={h}
                    type="button"
                    disabled={busy}
                    onClick={() => void improve(h)}
                    className="rounded-full border border-white/[0.08] px-2.5 py-1 text-[11px] text-[#c4c2d0] hover:bg-white/[0.04]"
                  >
                    {h}
                  </button>
                ))}
              </div>
              <PrimaryButton
                className="mt-3 w-full"
                disabled={busy || !instruction.trim()}
                onClick={() => void improve(instruction)}
              >
                {busy ? "Working…" : "Regenerate affected"}
              </PrimaryButton>
            </div>

            <div className="rounded-2xl border border-[rgba(168,85,247,0.25)] bg-[rgba(168,85,247,0.08)] p-4">
              <p className="text-[13px] font-medium">Approval = contract</p>
              <p className="mt-2 text-[12px] leading-relaxed text-[#c4c2d0]">
                Frozen components and the approved product become the immutable
                implementation contract for Execution OS.
              </p>
              {!score.passes ? (
                <p className="mt-3 text-[12px] text-amber-200">
                  Score is below {score.threshold}. Improve until the gate turns green.
                </p>
              ) : (
                <PrimaryButton
                  className="mt-4 w-full"
                  disabled={busy}
                  onClick={() => void approve()}
                >
                  Approve product → Proposal
                </PrimaryButton>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
