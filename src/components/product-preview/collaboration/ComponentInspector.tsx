"use client";

import { useMemo, useState } from "react";
import type {
  CollaborationState,
  ComponentComment,
  ComponentRegistryItem,
} from "@/lib/product-preview/collaboration/types";
import { buildCollaborationReport } from "@/lib/product-preview/collaboration";
import {
  GhostButton,
  PrimaryButton,
  StatusPill,
} from "@/components/product/primitives";

type InspectorTab =
  | "inspect"
  | "comments"
  | "history"
  | "diff"
  | "suggestions"
  | "report";

export function ComponentInspector({
  collab,
  busy,
  onComment,
  onApplyFeedback,
  onResolveComment,
  onReviewChange,
  onFreeze,
  onSuggestion,
  onSelectReviewer,
}: {
  collab: CollaborationState;
  busy: boolean;
  onComment: (input: {
    body: string;
    kind: ComponentComment["kind"];
    emoji?: string;
    priority: ComponentComment["priority"];
    attachment?: string | null;
  }) => void;
  onApplyFeedback: (body: string) => void;
  onResolveComment: (commentId: string) => void;
  onReviewChange: (changeId: string, decision: "approved" | "rejected") => void;
  onFreeze: () => void;
  onSuggestion: (
    suggestionId: string,
    decision: "accepted" | "rejected" | "asked",
  ) => void;
  onSelectReviewer: (id: string) => void;
}) {
  const [tab, setTab] = useState<InspectorTab>("inspect");
  const [body, setBody] = useState("");
  const [kind, setKind] = useState<ComponentComment["kind"]>("text");
  const [priority, setPriority] =
    useState<ComponentComment["priority"]>("medium");
  const [drawing, setDrawing] = useState(false);
  const [strokes, setStrokes] = useState<string>("");

  const selected: ComponentRegistryItem | null = useMemo(
    () =>
      collab.registry.find((c) => c.id === collab.selectedComponentId) ?? null,
    [collab],
  );

  const comments = collab.comments.filter(
    (c) => c.componentId === collab.selectedComponentId,
  );
  const versions = collab.versions.filter(
    (v) => v.componentId === collab.selectedComponentId,
  );
  const diffs = collab.diffs.filter(
    (d) => d.componentId === collab.selectedComponentId,
  );
  const changes = collab.changes.filter(
    (c) => c.componentId === collab.selectedComponentId,
  );
  const report = buildCollaborationReport({
    comments: collab.comments,
    changes: collab.changes,
    suggestions: collab.suggestions,
  });

  const tabs: Array<{ id: InspectorTab; label: string }> = [
    { id: "inspect", label: "Inspect" },
    { id: "comments", label: "Comments" },
    { id: "history", label: "History" },
    { id: "diff", label: "Diff" },
    { id: "suggestions", label: "AI" },
    { id: "report", label: "Report" },
  ];

  return (
    <aside className="flex h-full flex-col rounded-2xl border border-white/[0.08] bg-[#0e1118]/95">
      <div className="border-b border-white/[0.08] p-4">
        <p className="text-[11px] uppercase tracking-[0.16em] text-[#a855f7]">
          Collaboration
        </p>
        <div className="mt-2 flex flex-wrap gap-1">
          {collab.reviewers.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => onSelectReviewer(r.id)}
              className={`rounded-full px-2.5 py-1 text-[10px] ${
                collab.activeReviewerId === r.id
                  ? "bg-[#a855f7] text-white"
                  : "border border-white/10 text-[#9b98a8]"
              }`}
            >
              {r.name} · {r.role}
            </button>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap gap-1">
          {collab.presence.map((p) => (
            <StatusPill
              key={p.id}
              label={`${p.name}: ${p.activity}`}
              tone={p.activity === "ai_working" ? "live" : "neutral"}
            />
          ))}
        </div>
      </div>

      <div className="flex flex-wrap gap-1 border-b border-white/[0.08] p-2">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-full px-2.5 py-1 text-[11px] ${
              tab === t.id
                ? "bg-white text-black"
                : "text-[#9b98a8] hover:text-white"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {!selected && tab !== "suggestions" && tab !== "report" ? (
          <p className="text-[13px] text-[#9b98a8]">
            Click any component in the product to inspect and comment — like Figma,
            but AI applies the change.
          </p>
        ) : null}

        {tab === "inspect" && selected ? (
          <div className="space-y-3 text-[12px]">
            <div>
              <p className="text-[15px] font-semibold text-white">{selected.name}</p>
              <p className="mt-1 text-[#9b98a8]">{selected.purpose}</p>
            </div>
            <dl className="space-y-2">
              <Row label="Kind" value={selected.kind} />
              <Row label="Module" value={selected.ownerModule} />
              <Row label="Route" value={selected.routePath} />
              <Row label="Version" value={`v${selected.version}`} />
              <Row label="Workflow" value={selected.workflow} />
              <Row label="Lock" value={selected.locked ? "Locked" : "Editable"} />
              <Row
                label="Dependencies"
                value={selected.dependencies.join(", ") || "—"}
              />
              <Row label="File" value={selected.filePath ?? "runtime"} />
            </dl>
            <div className="flex flex-wrap gap-2 pt-2">
              <GhostButton disabled={busy || selected.locked} onClick={onFreeze}>
                Freeze component
              </GhostButton>
            </div>
            {changes[0] ? (
              <div className="rounded-xl border border-white/[0.08] p-3">
                <p className="text-[11px] text-[#6b7280]">Latest change</p>
                <p className="mt-1 text-white">{changes[0].aiSummary}</p>
                <p className="mt-1 text-[#9b98a8]">{changes[0].status}</p>
                {changes[0].status === "customer_review" ? (
                  <div className="mt-2 flex gap-2">
                    <PrimaryButton
                      disabled={busy}
                      onClick={() => onReviewChange(changes[0]!.id, "approved")}
                    >
                      Approve change
                    </PrimaryButton>
                    <GhostButton
                      disabled={busy}
                      onClick={() => onReviewChange(changes[0]!.id, "rejected")}
                    >
                      Reject
                    </GhostButton>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}

        {tab === "comments" && selected ? (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-1">
              {(
                [
                  "text",
                  "voice",
                  "screenshot",
                  "drawing",
                  "emoji",
                ] as ComponentComment["kind"][]
              ).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setKind(k)}
                  className={`rounded-full px-2 py-1 text-[10px] capitalize ${
                    kind === k ? "bg-[#a855f7] text-white" : "border border-white/10 text-[#9b98a8]"
                  }`}
                >
                  {k}
                </button>
              ))}
            </div>
            {kind === "emoji" ? (
              <div className="flex flex-wrap gap-2">
                {["👍", "🔥", "🎯", "😕", "✨"].map((e) => (
                  <button
                    key={e}
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      onComment({ body: e, kind: "emoji", emoji: e, priority })
                    }
                    className="text-[20px]"
                  >
                    {e}
                  </button>
                ))}
              </div>
            ) : (
              <textarea
                value={body}
                onChange={(e) => setBody(e.target.value)}
                rows={4}
                placeholder={
                  kind === "voice"
                    ? "Voice note transcript / description…"
                    : kind === "screenshot"
                      ? "Describe the screenshot feedback…"
                      : kind === "drawing"
                        ? "Describe your annotation…"
                        : "e.g. Make this larger / Move to the top"
                }
                className="w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-[13px] text-white outline-none"
              />
            )}
            {kind === "drawing" ? (
              <div>
                <button
                  type="button"
                  onClick={() => {
                    setDrawing((v) => !v);
                    setStrokes(
                      JSON.stringify({
                        note: "annotation",
                        at: Date.now(),
                        paths: ["demo-stroke"],
                      }),
                    );
                  }}
                  className="rounded-full border border-white/10 px-3 py-1 text-[11px] text-[#c4c2d0]"
                >
                  {drawing ? "Annotation captured" : "Capture drawing annotation"}
                </button>
              </div>
            ) : null}
            {kind === "screenshot" ? (
              <p className="text-[11px] text-[#6b7280]">
                Attach a frame note — AI uses your description as the patch brief.
              </p>
            ) : null}
            <div className="flex gap-2">
              {(["low", "medium", "high"] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPriority(p)}
                  className={`rounded-full px-2 py-1 text-[10px] capitalize ${
                    priority === p
                      ? "bg-white text-black"
                      : "border border-white/10 text-[#9b98a8]"
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <GhostButton
                disabled={busy || (!body.trim() && kind !== "emoji")}
                onClick={() => {
                  onComment({
                    body: body.trim() || "Annotation",
                    kind,
                    priority,
                    attachment:
                      kind === "drawing" || kind === "screenshot"
                        ? strokes || "annotation://captured"
                        : null,
                  });
                  setBody("");
                }}
              >
                Save comment
              </GhostButton>
              <PrimaryButton
                disabled={busy || !body.trim()}
                onClick={() => {
                  onApplyFeedback(body.trim());
                  setBody("");
                }}
              >
                Ask AI to patch
              </PrimaryButton>
            </div>
            <ul className="space-y-2">
              {comments.map((c) => (
                <li
                  key={c.id}
                  className="rounded-xl border border-white/[0.08] p-3 text-[12px]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-white">
                      {c.authorName} · {c.kind}
                    </span>
                    <StatusPill
                      label={c.status}
                      tone={c.status === "open" ? "warn" : "ok"}
                    />
                  </div>
                  <p className="mt-1 text-[#c4c2d0]">
                    {c.emoji ? `${c.emoji} ` : ""}
                    {c.body}
                  </p>
                  {c.status === "open" ? (
                    <button
                      type="button"
                      className="mt-2 text-[11px] text-[#a855f7]"
                      onClick={() => onResolveComment(c.id)}
                    >
                      Resolve
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {tab === "history" && selected ? (
          <ul className="space-y-2 text-[12px]">
            {versions.length === 0 ? (
              <li className="text-[#9b98a8]">No versions yet for this component.</li>
            ) : (
              versions.map((v) => (
                <li
                  key={v.id}
                  className="rounded-xl border border-white/[0.08] p-3"
                >
                  <p className="font-medium text-white">
                    {v.label} · {v.authorName}
                  </p>
                  <p className="mt-1 text-[#9b98a8]">{v.summary}</p>
                  <p className="mt-1 text-[10px] text-[#6b7280]">
                    {new Date(v.createdAt).toLocaleString()}
                  </p>
                </li>
              ))
            )}
          </ul>
        ) : null}

        {tab === "diff" && selected ? (
          <div className="space-y-3 text-[12px]">
            {diffs.length === 0 ? (
              <p className="text-[#9b98a8]">No diffs yet — ask AI to patch this component.</p>
            ) : (
              diffs.map((d) => (
                <div
                  key={d.id}
                  className="grid gap-2 rounded-xl border border-white/[0.08] p-3 sm:grid-cols-2"
                >
                  <div>
                    <p className="text-[11px] text-[#6b7280]">Before</p>
                    <p className="text-white">{d.beforeLabel}</p>
                    <ul className="mt-2 text-rose-300">
                      {d.removed.map((x) => (
                        <li key={x}>- {x}</li>
                      ))}
                      {d.removed.length === 0 ? (
                        <li className="text-[#6b7280]">No removals</li>
                      ) : null}
                    </ul>
                  </div>
                  <div>
                    <p className="text-[11px] text-[#6b7280]">After</p>
                    <p className="text-white">{d.afterLabel}</p>
                    <ul className="mt-2 text-emerald-300">
                      {d.added.map((x) => (
                        <li key={x}>+ {x}</li>
                      ))}
                      {d.modified.map((x) => (
                        <li key={`m-${x}`} className="text-amber-200">
                          ~ {x}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              ))
            )}
          </div>
        ) : null}

        {tab === "suggestions" ? (
          <ul className="space-y-2 text-[12px]">
            {collab.suggestions.map((s) => (
              <li
                key={s.id}
                className="rounded-xl border border-white/[0.08] p-3"
              >
                <p className="font-medium text-white">{s.title}</p>
                <p className="mt-1 text-[#9b98a8]">{s.detail}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <StatusPill label={s.status} tone="neutral" />
                  {s.status === "open" ? (
                    <>
                      <PrimaryButton
                        disabled={busy}
                        onClick={() => onSuggestion(s.id, "accepted")}
                      >
                        Accept
                      </PrimaryButton>
                      <GhostButton
                        disabled={busy}
                        onClick={() => onSuggestion(s.id, "rejected")}
                      >
                        Reject
                      </GhostButton>
                      <GhostButton
                        disabled={busy}
                        onClick={() => onSuggestion(s.id, "asked")}
                      >
                        Ask AI
                      </GhostButton>
                    </>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        ) : null}

        {tab === "report" ? (
          <div className="space-y-3 text-[12px]">
            <div className="grid grid-cols-2 gap-2">
              <Metric label="Accepted" value={report.accepted} />
              <Metric label="Rejected" value={report.rejected} />
              <Metric label="Pending" value={report.pending} />
              <Metric label="Open comments" value={report.openComments} />
            </div>
            <p className="text-[11px] uppercase tracking-[0.14em] text-[#6b7280]">
              Timeline
            </p>
            <ul className="space-y-1 text-[#c4c2d0]">
              {report.timeline.map((t, i) => (
                <li key={`${t.at}-${i}`}>
                  <span className="text-[#6b7280]">
                    {new Date(t.at).toLocaleString()}
                  </span>{" "}
                  {t.label}
                </li>
              ))}
            </ul>
            {collab.preferences.length ? (
              <>
                <p className="text-[11px] uppercase tracking-[0.14em] text-[#6b7280]">
                  Learned preferences
                </p>
                <ul className="space-y-1 text-[#9b98a8]">
                  {collab.preferences.slice(0, 12).map((p) => (
                    <li key={p.id}>
                      [{p.source}] {p.kind}: {p.value}
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
          </div>
        ) : null}
      </div>
    </aside>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-[#6b7280]">{label}</dt>
      <dd className="text-right text-[#c4c2d0]">{value}</dd>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-white/[0.08] p-3">
      <p className="text-[10px] text-[#6b7280]">{label}</p>
      <p className="mt-1 text-[1.25rem] font-semibold text-white">{value}</p>
    </div>
  );
}
