import type { ArchitectId, CommentThread } from "../types";

export function addComment(
  comments: CommentThread[],
  input: {
    targetType: CommentThread["targetType"];
    targetId: string;
    architectId?: ArchitectId | null;
    body: string;
    kind?: CommentThread["kind"];
  },
): CommentThread[] {
  if (!input.body.trim()) return comments;
  const entry: CommentThread = {
    id: crypto.randomUUID(),
    targetType: input.targetType,
    targetId: input.targetId,
    architectId: input.architectId ?? null,
    body: input.body.trim(),
    kind: input.kind ?? "comment",
    createdAt: new Date().toISOString(),
  };
  return [entry, ...comments].slice(0, 200);
}
