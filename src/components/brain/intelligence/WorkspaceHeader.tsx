"use client";

import { useState } from "react";
import type { IntelWorkspaceId, ProjectIntelState } from "./types";
import { StatusBadge } from "@/components/brain/studio/ui";
import { getSectionState } from "./state";

type Props = {
  workspaceId: IntelWorkspaceId;
  title: string;
  description: string;
  state: ProjectIntelState;
  regenerating?: boolean;
  onApprove: () => void;
  onReopen: () => void;
  onRegenerate: () => void;
  onExport: () => void;
  onAddComment: (body: string) => void;
};

export function IntelWorkspaceHeader({
  workspaceId,
  title,
  description,
  state,
  regenerating,
  onApprove,
  onReopen,
  onRegenerate,
  onExport,
  onAddComment,
}: Props) {
  const section = getSectionState(state, workspaceId);
  const [comment, setComment] = useState("");
  const [showHistory, setShowHistory] = useState(false);
  const [showComments, setShowComments] = useState(false);

  const history = state.history.filter((h) => h.section === workspaceId);
  const comments = state.comments.filter((c) => c.section === workspaceId);

  return (
    <div className="mb-8 border-b border-white/[0.06] pb-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 max-w-2xl">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <StatusBadge status={section.status} />
            <span className="rounded-full bg-white/[0.04] px-2.5 py-1 text-[11px] text-stone-400">
              v{section.version}
            </span>
          </div>
          <h2 className="font-display text-[clamp(1.8rem,4vw,2.4rem)] tracking-[-0.035em] text-stone-50">
            {title}
          </h2>
          <p className="mt-2 text-[14px] leading-relaxed text-stone-500">
            {description}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {section.status !== "approved" ? (
            <button
              type="button"
              onClick={onApprove}
              className="rounded-full bg-stone-100 px-4 py-2 text-[13px] font-medium text-stone-950"
            >
              Approve
            </button>
          ) : (
            <button
              type="button"
              onClick={onReopen}
              className="rounded-full px-4 py-2 text-[13px] text-stone-300 ring-1 ring-white/10"
            >
              Reopen
            </button>
          )}
          <button
            type="button"
            disabled={regenerating}
            onClick={onRegenerate}
            className="rounded-full px-4 py-2 text-[13px] text-stone-300 ring-1 ring-white/10 disabled:opacity-50"
          >
            {regenerating ? "Regenerating…" : "Regenerate"}
          </button>
          <button
            type="button"
            onClick={onExport}
            className="rounded-full px-4 py-2 text-[13px] text-stone-300 ring-1 ring-white/10"
          >
            Export
          </button>
          <button
            type="button"
            onClick={() => setShowHistory((v) => !v)}
            className="rounded-full px-4 py-2 text-[13px] text-stone-300 ring-1 ring-white/10"
          >
            History
          </button>
          <button
            type="button"
            onClick={() => setShowComments((v) => !v)}
            className="rounded-full px-4 py-2 text-[13px] text-stone-300 ring-1 ring-white/10"
          >
            Comments
          </button>
        </div>
      </div>

      {showHistory ? (
        <div className="mt-5 space-y-2 rounded-2xl bg-black/30 p-4 ring-1 ring-white/[0.05]">
          {history.length === 0 ? (
            <p className="text-[13px] text-stone-500">No history yet.</p>
          ) : (
            history.slice(0, 8).map((event) => (
              <div
                key={event.id}
                className="flex items-start justify-between gap-3 text-[13px]"
              >
                <p className="text-stone-300">
                  <span className="text-stone-100">{event.action}</span> —{" "}
                  {event.note}
                </p>
                <p className="shrink-0 text-stone-600">
                  {new Date(event.createdAt).toLocaleString()}
                </p>
              </div>
            ))
          )}
        </div>
      ) : null}

      {showComments ? (
        <div className="mt-5 space-y-3 rounded-2xl bg-black/30 p-4 ring-1 ring-white/[0.05]">
          <div className="flex gap-2">
            <input
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Add an internal comment…"
              className="flex-1 rounded-xl border border-white/10 bg-transparent px-3 py-2 text-[13px] text-stone-100 outline-none"
            />
            <button
              type="button"
              onClick={() => {
                if (!comment.trim()) return;
                onAddComment(comment.trim());
                setComment("");
              }}
              className="rounded-full bg-stone-100 px-4 py-2 text-[13px] font-medium text-stone-950"
            >
              Post
            </button>
          </div>
          {comments.length === 0 ? (
            <p className="text-[13px] text-stone-500">No comments yet.</p>
          ) : (
            comments.map((item) => (
              <div key={item.id} className="text-[13px]">
                <p className="text-stone-200">{item.body}</p>
                <p className="mt-1 text-stone-600">
                  {item.author} · {new Date(item.createdAt).toLocaleString()}
                </p>
              </div>
            ))
          )}
        </div>
      ) : null}
    </div>
  );
}
