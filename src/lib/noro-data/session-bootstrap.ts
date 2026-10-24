export type SessionBootstrap<T> = { kind: 'authenticated'; snapshot: T } | { kind: 'anonymous' } | { kind: 'unavailable' };

/** A temporary transport/server failure is not evidence that the customer signed out. */
export async function loadSessionSnapshot<T>(read: (signal: AbortSignal) => Promise<{ ok: boolean; status: number; account?: unknown }>, timeoutMs = 15000): Promise<SessionBootstrap<T>> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const response = await Promise.race([
      read(controller.signal),
      new Promise<never>((_, reject) => { timer = setTimeout(() => { controller.abort(); reject(new Error('session_timeout')); }, timeoutMs); }),
    ]);
    if (response.status === 401) return { kind: 'anonymous' };
    if (!response.ok || !response.account || typeof response.account !== 'object' || !('id' in response.account) || typeof response.account.id !== 'string') return { kind: 'unavailable' };
    return { kind: 'authenticated', snapshot: response as T };
  } catch { return { kind: 'unavailable' }; }
  finally { if (timer) clearTimeout(timer); }
}
