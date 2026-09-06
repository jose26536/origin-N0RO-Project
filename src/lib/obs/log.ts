export type ObsLogLine = {
  ts: string;
  requestId: string;
  method?: string;
  path?: string;
  action?: string;
  durationMs?: number;
  errorName?: string;
  errorMessage?: string;
};

export type ObsSink = (line: ObsLogLine) => void;

const SENSITIVE_KEY =
  /pass(word)?|secret|token|authorization|cookie|api[_-]?key|bearer|session/i;

const defaultSink: ObsSink = (line) => {
  console.info(`[noro-obs] ${JSON.stringify(line)}`);
};

let sink: ObsSink = defaultSink;

export function setObsSink(next: ObsSink | null): void {
  sink = next ?? defaultSink;
}

export async function withObsSink<T>(
  next: ObsSink,
  fn: () => Promise<T> | T,
): Promise<T> {
  const prev = sink;
  sink = next;
  try {
    return await fn();
  } finally {
    sink = prev;
  }
}

export function redactValue(key: string, value: unknown): unknown {
  if (SENSITIVE_KEY.test(key)) return "[redacted]";
  if (typeof value === "string" && SENSITIVE_KEY.test(value) && value.length > 16) {
    return "[redacted]";
  }
  return value;
}

function safeError(error: unknown): Pick<ObsLogLine, "errorName" | "errorMessage"> {
  if (error instanceof Error) {
    return {
      errorName: error.name,
      errorMessage: redactErrorMessage(error.message),
    };
  }
  return {
    errorName: "Error",
    errorMessage: redactErrorMessage(String(error)),
  };
}

function redactErrorMessage(message: string): string {
  return message.replace(
    /(password|secret|token|api[_-]?key|bearer)\s*[:=]\s*\S+/gi,
    "$1=[redacted]",
  );
}

export function sanitizeLogPath(path: string): string {
  return path.replace(/^\/p\/[^/]+/i, "/p/[token]");
}

export function logRequest(input: {
  requestId: string;
  method?: string;
  path?: string;
  action?: string;
  durationMs?: number;
  error?: unknown;
}): ObsLogLine {
  const line: ObsLogLine = {
    ts: new Date().toISOString(),
    requestId: input.requestId,
    method: input.method,
    path: input.path ? sanitizeLogPath(input.path) : input.path,
    action: input.action,
    durationMs: input.durationMs,
  };
  if (input.error) {
    Object.assign(line, safeError(input.error));
  }
  sink(line);
  return line;
}

export async function loggedAction<T>(input: {
  requestId?: string;
  action: string;
  method?: string;
  path?: string;
  run: () => Promise<T> | T;
}): Promise<T> {
  const requestId = input.requestId?.trim() || crypto.randomUUID();
  const started = Date.now();
  try {
    const result = await input.run();
    logRequest({
      requestId,
      action: input.action,
      method: input.method,
      path: input.path,
      durationMs: Date.now() - started,
    });
    return result;
  } catch (error) {
    logRequest({
      requestId,
      action: input.action,
      method: input.method,
      path: input.path,
      durationMs: Date.now() - started,
      error,
    });
    throw error;
  }
}

/** Controlled probe used by A-G5 proof. Not an HTTP route. */
export async function deliberateObservabilityProbe(requestId = "obs-probe"): Promise<never> {
  return loggedAction({
    requestId,
    action: "obs.deliberate_error",
    method: "PROBE",
    path: "/obs/deliberate-error",
    run: async () => {
      throw new Error("deliberate observability probe");
    },
  });
}
