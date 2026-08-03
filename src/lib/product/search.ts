/** Client-safe search helper (no server imports). */

import type { LiveSearchHit } from "./types";

export function filterLiveSearch(
  index: LiveSearchHit[],
  query: string,
): LiveSearchHit[] {
  const q = query.trim().toLowerCase();
  if (!q) return index.slice(0, 40);
  return index
    .filter(
      (h) =>
        h.label.toLowerCase().includes(q) ||
        h.snippet.toLowerCase().includes(q) ||
        h.kind.includes(q),
    )
    .slice(0, 60);
}
