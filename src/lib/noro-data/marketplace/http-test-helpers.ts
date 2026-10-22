/** Test-only mirror of http.ts safeErrorMessage (kept private on handlers). */
export function safeErrorMessageForTests(e: unknown): string {
  const msg = e instanceof Error ? e.message : "error";
  return msg
    .replace(/postgres(ql)?:\/\/\S+/gi, "[database]")
    .replace(/\/(?:tmp|var|home|Users|data|workspace)\/[^\s]+/g, "[path]")
    .replace(/(?:^|\s)(\/[^\s]+)/g, (m) => m.replace(/\/[^\s]+/, "[path]"))
    .slice(0, 400);
}
